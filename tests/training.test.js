'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const net=require('node:net');
const {spawn,spawnSync}=require('node:child_process');
const {once}=require('node:events');
const {validateProgram,simulate,parseMap}=require('../src/services/training-engine');

const loop=(count,...body)=>({op:'repeat',count,body});
const move={op:'move'}, take={op:'take'}, right={op:'right'}, turn={op:'ifWall',yes:[right],no:[move]};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

test('interpreter bounds input, changes direction and records positive evidence',()=>{
    assert.throws(()=>validateProgram([loop(99,move)],['repeat','move']),/1 到 8/);
    assert.throws(()=>validateProgram([loop(2)],['repeat']),/至少一块/);
    assert.throws(()=>validateProgram([loop(3,loop(3,loop(3,loop(3,move))))],['repeat','move']),/三层/);
    assert.throws(()=>parseMap('>>\n..'),/起点/);
    const r=simulate(parseMap('>.#\n.G#'),[loop(8,turn)],true);
    assert.equal(r.reached,true);assert.equal(r.yes,true);assert.equal(r.no,true);
    assert.equal(r.bumps,0);assert.ok(r.frames.some(f=>f.action.includes('否则')));
    assert.equal(simulate(parseMap('>o.'),[loop(8,loop(8,loop(8,right)))]).limit,true);
});

test('test server: 50 Scratch tasks, tiered rewards, evidence, persistence and question publishing',async t=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xiwo-training-test-'));
    const tempServer=net.createServer();tempServer.listen(0,'127.0.0.1');await once(tempServer,'listening');
    const port=tempServer.address().port;await new Promise(r=>tempServer.close(r));
    const env={...process.env,XIWO_DATA_DIR:dir,XIWO_BIND_HOST:'127.0.0.1',PORT:String(port)};
    const loginName='s01', password='Training-Test-716';
    const seed=spawnSync(process.execPath,['-e',
        "const s=require('./src/services/data-store');const b=require('bcryptjs');s.updateStudent('1',x=>{x.passwordHash=b.hashSync(process.argv[1],4);x.pet.hasChosenStarter=true;x.pet.level=1;});",password],{env,encoding:'utf8'});
    assert.equal(seed.status,0,seed.stderr);
    const base='http://127.0.0.1:'+port;
    let proc, event, bootLog='';
    async function boot(){
        proc=spawn(process.execPath,['src/server.js'],{env,stdio:['ignore','pipe','pipe'],windowsHide:true});
        event=once(proc,'exit'); proc.stdout.on('data',b=>bootLog+=b);proc.stderr.on('data',b=>bootLog+=b);
        for(let i=0;i<70;i++){if(proc.exitCode!==null)break;try{if((await fetch(base+'/student/training.html')).ok)return;}catch{} await sleep(100);}
        throw Error(bootLog);
    }
    async function stop(){if(proc&&proc.exitCode===null){proc.kill();await event;}}
    t.after(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true});});
    await boot();
    function client(){
        const cookies=new Map();
        return async (url,body)=>{
            const headers=cookies.size?{Cookie:[...cookies].map(([name,value])=>name+'='+value).join('; ')}:{};
            if(body!==undefined) headers['Content-Type']='application/json';
            const response=await fetch(base+url,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)});
            for(const header of response.headers.getSetCookie()){
                const pair=header.split(';')[0], eq=pair.indexOf('=');
                if(eq>0){const name=pair.slice(0,eq), value=pair.slice(eq+1);if(value)cookies.set(name,value);else cookies.delete(name);}
            }
            return {status:response.status,data:await response.json()};
        };
    }
    const stu=client(),teacher=client();
    const s='/api/student/training',a='/api/teacher/training';
    assert.equal((await stu(s)).status,401);
    assert.equal((await stu('/api/auth/student/login',{username:loginName,password})).status,200);
    assert.equal((await stu(a)).status,403);
    let list=(await stu(s)).data, initial=list.coins;
    assert.equal(list.entries.length,50);
    assert.equal(list.entries.filter(q=>['loop','branch'].includes(q.series)).reduce((n,q)=>n+q.points,0),38);
    assert.deepEqual([...new Set(list.entries.map(q=>q.difficulty))].sort(),[1,2,3,4,5]);
    assert.equal(new Set(list.entries.map(q=>q.id)).size,50);
    assert.equal(list.coinRate,5);
    const library=(await teacher(a)).data.entries.filter(q=>q.published);
    const {prepare,evaluate}=require('../src/services/training-engine');
    for(const q of library){
        assert.notEqual(q.mode,'predict',q.id);
        const spec=prepare(q);
        assert.equal(evaluate(q,spec,{program:spec.reference}).passed,true,q.id);
        if(q.mode==='repair') assert.equal(evaluate(q,spec,{program:spec.starter}).passed,false,q.id+' starter');
        assert.equal(evaluate(q,spec,{program:[move]}).passed,false,q.id+' one move');
        if(q.series==='collect')assert.equal(evaluate(q,spec,{program:[loop(7,move,take)]}).passed,false,q.id+' no condition');
    }
    assert.equal((await stu(s+'/loop-01')).status,404);
    assert.equal((await stu(s+'/branch-01')).status,404);
    assert.equal(list.entries.filter(q=>q.done).length,0);
    const final=library.find(q=>q.id==='branch-07'), spec=prepare(final);
    const fixedRoute=evaluate(final,spec,workAround());
    assert.equal(fixedRoute.evidence[0].ok,true);
    assert.equal(fixedRoute.evidence[2].ok,false);
    function workAround(){return {program:[move,move,right,move,move,right,move,move]};}
    let checks=0;
    async function check(id,answer,expectedStatus=200){
        if(checks++)await sleep(470);
        const {data:q}=await stu(s+'/'+id);
        assert.equal(q.extraMap,undefined);assert.equal(q.explanation,undefined);assert.equal(q.expected,undefined);
        const r=await stu(s+'/'+id+'/check',{revision:q.revision,...answer});
        assert.equal(r.status,expectedStatus,JSON.stringify(r));return r.data;
    }
    const work=(...program)=>({program});
    let result=await check('loop-02',work(loop(5,move,take)));
    assert.equal(result.passed,false);assert.equal(result.coins,initial);assert.ok(result.frames.length>3);
    result=await check('loop-02',{...work(loop(3,move,take)),earned:10000,coins:200});
    assert.equal(result.passed,true);assert.equal(result.coinsAdded,10);assert.equal(result.coins,initial+10);
    assert.ok(result.evidence.every(e=>e.ok));
    assert.equal((await check('loop-02',work(loop(3,move,take)))).earned,0);
    assert.equal((await check('loop-02',{...work(loop(3,move,take)),revision:0},409)).message.includes('更新'),true);
    assert.equal((await check('loop-02',{option:1},400)).message.includes('积木'),true);
    result=await check('loop-03',work(move,take,move,take,move,take,move,take));
    assert.equal(result.passed,false);assert.equal(result.evidence[0].ok,true);assert.equal(result.evidence[1].ok,false);
    assert.equal((await check('loop-03',work(loop(2,loop(2,move,take))))).passed,true);
    assert.equal((await check('branch-02',work({op:'ifWall',yes:[right],no:[right]}))).passed,false);
    assert.equal((await check('branch-02',work(turn))).passed,true);
    const fixed=await check('branch-03',{program:[move,move,move]});
    assert.equal(fixed.passed,false);assert.match(fixed.feedback,/换一张/);
    assert.equal((await check('branch-03',{program:[loop(7,turn)]})).passed,true);
    list=(await stu(s)).data;
    assert.equal(list.entries.filter(q=>q.done).length,4);
    assert.equal(list.coins,initial+55);
    const solution=(await stu(s+'/loop-03')).data.prior;
    assert.deepEqual(solution,[loop(2,loop(2,move,take))]);
    const gradebook=(await teacher(a+'/work')).data.entries;
    assert.equal(gradebook.length,4);
    assert.equal((await stu(a+'/work')).status,403);

    const built=(await teacher(a)).data.entries.find(x=>x.id==='loop-03');
    const draft={...built,id:undefined,revision:undefined,title:'给花浇水',prompt:'给 3 盆花浇水。',target:3,points:5,map:'>ooO.',extraMap:'#v#\n#o#\n#o#\n#O#'};
    assert.equal((await teacher(a+'/save',{...draft,map:'>.....',published:true})).status,400);
    assert.equal((await teacher(a+'/preview',{draft,answer:{program:[loop(3,move,take)]}})).data.passed,true);
    const newDraft=(await teacher(a+'/save',{...draft,published:false})).data.item;
    assert.ok(newDraft.id);
    assert.equal((await stu(s+'/'+newDraft.id)).status,404);
    const publish=(await teacher(a+'/save',{...newDraft,published:true})).data.item;
    assert.equal((await stu(s+'/'+publish.id)).status,200);
    assert.equal((await teacher(a+'/save',{...newDraft,published:true})).status,400);
    const mission=library.find(q=>q.id==='collect-05');
    const mDraft={...mission,id:undefined,revision:undefined,title:'饼干接力副本'};
    assert.equal((await teacher(a+'/preview',{draft:mDraft,answer:{program:prepare(mission).reference}})).data.passed,true);
    assert.equal((await teacher(a+'/save',{...mDraft,templateId:undefined,published:false})).status,400);
    assert.equal((await teacher(a+'/save',{...mDraft,published:false})).data.item.published,false);
    const renamed=(await teacher(a+'/save',{...built,title:'沿路收饼干（改名）',published:true})).data.item;
    assert.equal(renamed.id,built.id);
    assert.equal((await check(renamed.id,{program:[loop(4,move,take)]})).earned,0);

    // Simulate a failed active save before first completion; retry must not be lost or duplicated.
    const studentsFile=path.join(dir,'students.json'), save=studentsFile+'.test-original';
    fs.renameSync(studentsFile,save);fs.mkdirSync(studentsFile);
    try{
        assert.equal((await check(publish.id,{program:[loop(3,move,take)]},503)).message.includes('没能保存'),true);
        const pending=(await stu(s)).data;
        assert.equal(pending.entries.find(q=>q.id===publish.id).done,false);
        assert.equal(pending.coins,initial+55);
    } finally {fs.rmdirSync(studentsFile);fs.renameSync(save,studentsFile);}
    // Submit twice concurrently. Server must award at most once.
    await sleep(470);
    const submitted=await Promise.all([1,2].map(()=>stu(s+'/'+publish.id+'/check',{revision:publish.revision,program:[loop(3,move,take)]})));
    assert.equal(submitted.filter(r=>r.data.earned===5).length,1);
    assert.ok(submitted.every(r=>[200,429].includes(r.status)));
    assert.equal((await stu(s)).data.coins,initial+80);
    for(const q of library.filter(d=>!list.entries.find(row=>row.id===d.id).done)){
        const r=await check(q.id,work(...prepare(q).reference));
        assert.equal(r.earned,q.points,q.id);
        assert.equal(r.coinsAdded,q.points*5);
    }
    const fullCoins=initial+(library.reduce((n,q)=>n+q.points,0)+5)*5;
    assert.equal((await stu(s)).data.coins,fullCoins);
    assert.equal((await teacher('/api/teacher/switch-class',{className:'训练营测试乙班'})).status,200);
    assert.equal((await stu(s)).status,409);
    assert.equal((await teacher('/api/teacher/switch-class',{className:'七年级(1)班'})).status,200);
    await stop();await boot();
    const again=client();
    const logged=await again('/api/auth/student/login',{username:loginName,password});
    assert.equal(logged.status,200);
    list=(await again(s)).data;
    assert.equal(list.entries.filter(q=>q.done).length,51);
    assert.equal(list.coins,fullCoins);
});

test('merges curriculum by stable ID without writing the existing teacher bank',()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xiwo-training-merge-'));
    try{
        const make=spawnSync(process.execPath,['-e', [
            "const assert=require('assert/strict'),path=require('path'),fs=require('fs'),b=require('./src/services/training-bank');",
            "const file=path.join(process.env.XIWO_DATA_DIR,'training-bank.json');",
            "const source=b.all().filter(q=>q.series==='loop'||q.series==='branch');assert.equal(source.filter(q=>q.published).length,12);",
            "const old=source.find(q=>q.id==='loop-02');old.title='fixture teacher title';old.published=false;old.points=5;old.revision=4;",
            "source.push({...source[2],id:'teacher-private-test',revision:1,published:false});",
            "const original=JSON.stringify(source);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,original);",
            "const rows=b.all();assert.equal(rows.filter(q=>q.published).length,49);",
            "assert.equal(rows.find(q=>q.id==='loop-02').title,'fixture teacher title');",
            "assert.equal(rows.find(q=>q.id==='loop-02').points,5);assert.equal(rows.find(q=>q.id==='loop-02').revision,4);",
            "assert.equal(rows.find(q=>q.id==='loop-02').published,false);",
            "assert(rows.find(q=>q.id==='teacher-private-test'));assert.equal(fs.readFileSync(file,'utf8'),original);"
        ].join('')],{env:{...process.env,XIWO_DATA_DIR:dir},encoding:'utf8'});
        assert.equal(make.status,0,make.stderr);
    }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
