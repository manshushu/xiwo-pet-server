'use strict';
const test=require('node:test'), assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),express=require('express');
const {createHomeworkRewardLedger}=require('../src/services/homework-reward-ledger');
const stamp=(d,h=8)=>new Date(2026,11,d,h).toISOString();
const base=(id,name,type='homework_reward',meta,fullTime=stamp(23))=>({studentId:id,studentName:name,type,meta,fullTime});
const sw=(name,fullTime=stamp(23))=>({type:'class_switch',detail:'切换当前上课班级为「'+name+'」（共 45 名学生）',fullTime});
test('legacy switch chronology differentiates identical names and numbers',()=>{
    const entries=[base(1,'01号 同名',undefined,undefined,stamp(23,9)),sw('六年级2班',stamp(23,8)),base(1,'01号 同名',undefined,undefined,stamp(22,9)),sw('六年级3班',stamp(22,8))];
    const seen=createHomeworkRewardLedger({getLogsByScope:()=>entries},()=>new Date(2026,11,23,12));
    assert(seen.has('六年级(2)班',{id:1,displayName:'01号 同名'},'homework_reward'));
    assert(!seen.has('六年级3班',{id:1,displayName:'01号 同名'},'homework_reward'));
});
test('explicit tagged class wins over switch, no matching cross-class duplicate; day invalidates monthly cache',()=>{
    let calls=0,now=new Date(2026,11,23,12);
    const entries=[base(1,'01号 同名','homework_reward',{className:'六年级3班'}),sw('六年级2班')];
    const seen=createHomeworkRewardLedger({getLogsByScope:()=>{calls++;return entries;}},()=>now);
    assert(seen.has('六年级3班',{id:1,displayName:'01号 同名'},'homework_reward'));
    assert(!seen.has('六年级2班',{id:1,displayName:'01号 同名'},'homework_reward'));
    seen.record('六年级2班',{id:1},'homework_reward');
    assert(seen.has('六年级2班',{id:1},'homework_reward'));
    assert.equal(calls,1);
    now=new Date(2026,11,24,8);
    assert(!seen.has('六年级2班',{id:1},'homework_reward'));
    assert.equal(calls,2);
});
test('legacy without switch uses exact name, not shared number',()=>{
    const seen=createHomeworkRewardLedger({getLogsByScope:()=>[base(1,'01号 A')]},()=>new Date(2026,11,23,12));
    assert(seen.has('六年级2班',{id:1,displayName:'01号 A'},'homework_reward'));
    assert(!seen.has('六年级3班',{id:1,displayName:'01号 B'},'homework_reward'));
});
test('actual HTTP integration: cross-class same ID, retries, tier upgrades, wrong class and old logs',async()=>{
    const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'xiwo-reward-ledger-test-'));
    process.env.XIWO_DATA_DIR=tmp;
    const dataStore=require('../src/services/data-store');
    const app=express();app.use(express.json());app.use('/api/internal',require('../src/routes/internal'));let server;
    try {
        server=http.createServer(app);await new Promise(r=>server.listen(0,'127.0.0.1',r));
        const url='http://127.0.0.1:'+server.address().port+'/api/internal';
        const req=async(route,body)=>{const r=await fetch(url+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json();};
        const a='六年级2班',b='六年级3班',c='七年级4班';
        // Real HTTP exam unlock: permissions only, wrong-class isolation and repeat safety.
        dataStore.switchClass(a);
        dataStore.setStudentHomeworkState(1,{status:'rejected',feedback:'preserve'});
        const beforeExam = JSON.stringify(dataStore.getStudentById(1).pet);
        const priorState = JSON.stringify(dataStore.getStudentHomeworkState(1));
        const exam = className => req('/exam-submitted',{className,studentNo:1});
        assert.equal((await exam(b)).reason,'class_mismatch');
        assert.equal(dataStore.getActiveStudentUnlock(1),null);
        assert.equal((await exam(a)).unlocked,true);
        assert.equal(dataStore.getActiveStudentUnlock(1).source,'exam_submission');
        assert.equal(JSON.stringify(dataStore.getStudentById(1).pet),beforeExam);
        assert.equal(JSON.stringify(dataStore.getStudentHomeworkState(1)),priorState);
        assert.equal(dataStore.getActiveStudentUnlock(2),null);
        assert.equal((await exam(a)).alreadyUnlocked,true);
        dataStore.clearAllStudentUnlocks();
        dataStore.clearAllStudentHomeworkStates();
        // Same default name and ID across mock classes, stronger than real roster.
        dataStore.switchClass(a);const initial=dataStore.getStudentById(1);dataStore.addLog('homework_reward','历史合格',1,initial.displayName,'作业平台');
        const grade=(className,status)=>req('/homework-status',{className,studentNo:1,status});
        let r=await grade(a,'passed');assert.equal(r.coinsAdded,0,'legacy same-class reward must not duplicate');
        r=await grade(a,'good');assert.equal(r.coinsAdded,5);
        r=await grade(a,'excellent');assert.equal(r.coinsAdded,10);
        assert.equal((await grade(a,'excellent')).coinsAdded,0);
        dataStore.switchClass(b);r=await grade(b,'passed');assert.equal(r.coinsAdded,10);
        assert.equal((await grade(b,'passed')).coinsAdded,0);
        assert.equal((await grade(b,'good')).coinsAdded,5);
        assert.equal((await grade(b,'excellent')).coinsAdded,10);
        assert.equal((await grade(b,'excellent')).coinsAdded,0);
        assert.equal((await grade(a,'excellent')).reason,'class_mismatch');
        dataStore.switchClass(c);assert.equal((await grade(c,'excellent')).coinsAdded,25);
        assert.equal((await grade(c,'good')).coinsAdded,0);
        dataStore.switchClass(b);assert.equal((await grade(b,'excellent')).coinsAdded,0);
        const actual=dataStore.getLogsByScope('recent').filter(l=>l.type.startsWith('homework_')&&l.meta?.className);
        assert.equal(actual.filter(l=>l.meta.className===b&&l.type==='homework_reward').length,1);
        assert.equal(actual.filter(l=>l.meta.className===c&&l.type==='homework_reward').length,1);
        const restart=createHomeworkRewardLedger(dataStore);assert(restart.has(b,dataStore.getStudentById(1),'homework_reward'));assert(restart.has(c,dataStore.getStudentById(1),'homework_excellent_reward'));
    } finally {
        dataStore.flushPendingSaves?.(); // legacy production store writes synchronously
        if(server)await new Promise(r=>server.close(r));
        fs.rmSync(tmp,{recursive:true,force:true});
    }
});
