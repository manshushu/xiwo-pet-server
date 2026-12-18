'use strict';

const studio=document.querySelector('#studio');
const teacher=document.body.dataset.role==='teacher';
const root='/api/'+(teacher?'teacher':'student')+'/training';
const labels={move:'前进 1 格',take:'拿 1 个',right:'右转 90°',left:'左转 90°',ifItem:'如果脚下有饼干',repeat:'重复',ifWall:'如果前面有墙'};
const arrows=['→','↓','←','↑'];
const copy=v=>JSON.parse(JSON.stringify(v));
let bank, draft, screen=0, animation, activeEditor, chosenLevel=0;
const levels=['全部难度','入门','练习','应用','进阶','挑战'];
const rank=q=>q.difficulty||({2:1,3:2,4:3,5:4}[q.points]||1);
const scratchUI=()=>import('./training-scratch.mjs?v=20261216-bank50');
const el=(tag,cls,txt)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(txt!==undefined)n.textContent=txt;
    return n;
};
const button=(text,fn,cls)=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;};
const status=()=>{const n=el('p','feedback');n.setAttribute('role','status');return n;};
function notify(n,text,good=false){n.textContent=text;n.classList.toggle('good',good);}
function start(){screen++;clearTimeout(animation);activeEditor?.dispose();activeEditor=null;studio.replaceChildren();return screen;}
function setWallet(coins){
    const n=document.querySelector('#wallet');
    if(!n||!Number.isFinite(coins))return;
    n.querySelector('#wallet-value').textContent=coins;
    n.hidden=false;
}
async function api(path='',body){
    const opts=body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};
    const res=await fetch(root+path,opts);
    const data=await res.json();
    if(!res.ok){const err=Error(data.message||'暂时没打开，请再试一次。');err.status=res.status;err.code=data.code;throw err;}
    return data;
}
function heading(title,sub,kicker){
    const h=el('div','mast');if(kicker)h.append(el('div','kicker',kicker)); h.append(el('h1','',title));if(sub)h.append(el('p','muted',sub));return h;
}
function showError(err, retry){
    start();
    const p=el('div','panel');p.append(el('p','',err.message));
    if(err.status===401||err.status===403||err.code==='TRAINING_CLASS_CHANGED'){
        const a=el('a','back','去登录');a.href=teacher?'/teacher/login.html':'/student/login.html';p.append(a);
    }else p.append(button('重试',retry,'primary'));
    studio.append(p);
}
async function load(){
    const view=start();
    studio.append(el('p','muted','正在打开训练营…'));
    try{
        bank=await api();
        if(view!==screen)return;
        if(teacher) teacherHome();else{setWallet(bank.coins); studentHome();}
    }catch(e){if(view===screen)showError(e,load);}
}
const coinRate=()=>bank?.coinRate||5;
const amount=p=>Number(p)*coinRate();
const coinLabel=n=>n+' 课堂币';

function studentHome(){
    start();
    const total=bank.entries.reduce((n,q)=>n+q.points,0), earned=bank.entries.filter(q=>q.done).length;
    const intro=heading('宠物编程训练营','改好程序，带宠物闯关。每关首次通关才发课堂币。');
    const summary=el('div','training-prize');
    summary.append(el('span','pill','已通关 '+earned+' / '+bank.entries.length),
        el('span','pill coin','通关奖励共 '+coinLabel(amount(total))));
    const filters=el('div','flex training-levels');filters.setAttribute('aria-label','按难度选题');
    for(const [i,name] of levels.entries()){
        const select=button(name,()=>{chosenLevel=i;studentHome();studio.querySelector('.training-levels button[aria-pressed=true]')?.focus();});
        select.setAttribute('aria-pressed',String(chosenLevel===i));filters.append(select);
    }
    intro.append(summary,filters);studio.append(intro);
    const grid=el('div','double');
    for(const s of bank.series){
        const seriesQuests=bank.entries.filter(q=>q.series===s.id);
        const quests=seriesQuests.filter(q=>!chosenLevel||rank(q)===chosenLevel);
        if(!quests.length)continue;
        const panel=el('section','panel series-card'), cover=el('div','series-cover'), head=el('div','series-head');
        const img=el('img','series-photo');img.alt='';
        img.src='/shared/assets/scenes/'+s.scene;
        const pet=el('img','series-pet');pet.alt='';
        pet.src='/shared/assets/pets/'+s.pet;
        const caption=el('div','series-caption');
        caption.append(el('span','scene-badge',s.icon+' '+s.title),el('span','series-skill',s.skill));
        cover.append(img,pet,caption);
        const list=el('div','series-quests');
        head.append(el('h2','series-label','关卡'),el('span','pill',seriesQuests.filter(q=>q.done).length+' / '+seriesQuests.length+' 已通关'));
        list.append(head);panel.append(cover,list);
        quests.forEach((q,i)=>{
            const b=button('',()=>openStudent(q.id),'quest'+(q.done?' done':''));
            const level=levels[rank(q)];
            const text=el('span','quest-name');text.append(el('strong','',q.title),el('small','',level+' · '+bank.modes[q.mode]));
            const order=el('span','quest-order',String(seriesQuests.indexOf(q)+1).padStart(2,'0'));order.setAttribute('aria-hidden','true');
            const arrow=el('span','quest-arrow','›');arrow.setAttribute('aria-hidden','true');
            b.append(order,text,el('mark','',q.done?'✓ 已通关':'+'+coinLabel(amount(q.points))),arrow);list.append(b);
        });
        grid.append(panel);
    }
    if(!grid.children.length)grid.append(el('p','muted','老师还没发布挑战。'));
    studio.append(grid);
}
async function openStudent(id){
    const view=start();studio.append(el('p','muted','正在打开挑战…'));
    try {
        const q=await api('/'+encodeURIComponent(id));
        if(view===screen) challenge(q,load,answer=>api('/'+encodeURIComponent(id)+'/check',{revision:q.revision,...answer}));
    }catch(e){if(view===screen)showError(e,load);}
}

function staticBlocks(blocks){
    const box=el('ul','blocks');
    for(const b of blocks){
        const control=b.op==='repeat'||b.op==='ifWall'||b.op==='ifItem';
        const row=el('li','block '+(control?'control':b.op),labels[b.op]+(b.op==='repeat'?' '+b.count+' 次':''));
        if(b.op==='repeat')row.append(staticBlocks(b.body));
        if(b.op==='ifWall'||b.op==='ifItem'){
            row.append(el('div','lane-label',b.op==='ifWall'?'有墙':'有饼干'),staticBlocks(b.yes),el('div','lane-label','否则'),staticBlocks(b.no));
        }
        box.append(row);
    }
    return box;
}
function challenge(q,back,check,preview=false){
    const view=start();
    const header=el('div','lesson-head');
    const titleRow=el('div','lesson-title');
    titleRow.append(button('‹ '+(preview?'返回编辑':'返回选题'),back,'lesson-back'),el('h1','',q.title),
        el('span','pill',bank.modes[q.mode]));
    const coin=el('span','pill coin',q.done?'✓ 已通关':'首次通关 +'+coinLabel(amount(q.points)));
    if(preview)titleRow.append(el('span','pill','教师预览 · 不发课堂币'));else titleRow.append(coin);
    header.append(titleRow,el('p','lesson-prompt',q.prompt));
    if(['route','collect','logic'].includes(q.series))header.append(el('p','mission-rule',q.rule));
    studio.append(header);

    const work=el('div','studio-work'), editorPanel=el('section','panel studio-editor'), boardPanel=el('section','panel studio-stage');
    const editorHeader=el('div','studio-panel-head');
    editorHeader.append(el('h2','',q.mode==='predict'?'程序':'Scratch 积木'));
    const content=el('div','studio-editor-body');editorPanel.append(editorHeader,content);
    const stageHeader=el('div','studio-panel-head');
    const buttons=el('div','stage-controls');
    const go=button('',submit,'stage-run');
    go.title='运行作品';go.setAttribute('aria-label','运行作品');
    const flag=el('img','stage-flag');flag.src='/shared/vendor/scratch-blocks-2.2.21/media/green-flag.svg';flag.alt='';
    go.append(flag,el('span','','运行'));
    const pause=button('Ⅱ',togglePlayback,'stage-pause');pause.disabled=true;pause.title='暂停播放';pause.setAttribute('aria-label','暂停播放');
    buttons.append(go,pause);
    const heading=el('div','stage-title');heading.append(el('h2','','舞台'));
    stageHeader.append(heading,buttons);
    const picture=el('div','pet-stage courtyard-frame');
    const theme=bank.series.find(s=>s.id===q.series);
    const scene=window.PetTrainingStage(picture,q.board,theme);
    const sceneTag=el('div','scene-badge stage-location',theme.icon+' '+theme.title);
    picture.append(sceneTag);
    const note=el('div','stage-caption');
    const actionLabel=el('span','stage-action');
    const countLabel=el('span','stage-count');
    note.append(actionLabel,countLabel);
    const player=el('div','stage-player');player.hidden=true;
    const slider=el('input','');slider.type='range';slider.min='0';slider.value='0';slider.setAttribute('aria-label','查看运行步骤');
    const frameIndex=el('output','stage-index');
    const replay=button('↻ 重播',()=>play(frames,lastResult),'stage-replay');
    player.append(replay,slider,frameIndex);
    const feedback=status(), evidence=el('div','evidence stage-evidence');
    boardPanel.append(stageHeader,picture,note,player,feedback,evidence);
    work.append(editorPanel,boardPanel);studio.append(work);

    const initial={...q.board.start,count:0,items:q.board.items,action:'准备就绪'};
    let frames=[initial], busy=false, submitted=false, playing=false, index=0, option=-1, lastResult=null;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    function emptyEvidence(){
        const names=q.series==='loop'?['拿够数量、停到旗子','用循环收集']:
            q.series==='branch'?['不撞墙、动作正确','按有墙／没墙走不同分支']:[q.collecting?'拿齐饼干、停到旗子':'无碰撞、完成任务'];
        if(q.transfer)names.push('换图仍能完成');
        evidence.replaceChildren(...names.map(n=>el('span','waiting','○ '+n)));
    }
    if(q.mode!=='predict')emptyEvidence();
    function paint(i,animate=false){
        index=i;
        const frame=frames[i]||initial;
        const trail=new Set(frames.slice(0,i+1).map(f=>f.y*9+f.x));
        scene.paint(frame,trail,animate&&!reduced.matches);
        actionLabel.textContent=frame.action;
        countLabel.textContent=q.collecting?'已拿 '+frame.count+' 个':'朝向 '+arrows[frame.d];
        slider.value=i;frameIndex.textContent=(i+1)+' / '+frames.length;
    }
    function playbackState(running){
        playing=running;
        const text=running?'暂停播放':'继续播放';
        pause.disabled=frames.length<2 || (!running&&index>=frames.length-1);
        pause.textContent=running?'Ⅱ':'▶';pause.title=text;pause.setAttribute('aria-label',text);
        picture.classList.toggle('playing',running);
    }
    function reveal(){
        const result=lastResult;
        playbackState(false);
        if(!result)return;
        const award=result.coinsAdded>0?' · +'+coinLabel(result.coinsAdded):'';
        notify(feedback,(result.passed?(preview?'✓ 预览通过':'✓ 通关'+award):'再试试')+'。'+result.feedback,result.passed);
        evidence.replaceChildren(...(result.evidence||[]).map(e=>el('span',e.ok?'met':'not-met',(e.ok?'✓ ':'○ ')+e.label)));
    }
    function tick(){
        if(view!==screen||!playing)return;
        if(index+1>=frames.length){reveal();return;}
        paint(index+1,true);
        animation=setTimeout(tick,270);
    }
    function play(sequence,result){
        clearTimeout(animation);frames=sequence.length?sequence:[initial];lastResult=result;
        slider.max=String(frames.length-1);slider.disabled=frames.length<2;player.hidden=false;
        notify(feedback,'');paint(0);
        if(reduced.matches||frames.length<2){paint(frames.length-1);reveal();return;}
        playbackState(true);animation=setTimeout(tick,300);
    }
    function togglePlayback(){
        if(playing){clearTimeout(animation);playbackState(false);return;}
        if(index<frames.length-1){playbackState(true);animation=setTimeout(tick,120);}
    }
    slider.oninput=()=>{
        clearTimeout(animation);paint(Number(slider.value));playbackState(false);
        if(index===frames.length-1)reveal();
    };
    paint(0);playbackState(false);
    function resetResult(){
        if(!submitted)return;
        submitted=false;lastResult=null;clearTimeout(animation);frames=[initial];paint(0);playbackState(false);player.hidden=true;
        notify(feedback,'');if(q.mode!=='predict')emptyEvidence();
    }
    if(q.mode==='predict'){
        content.append(staticBlocks(q.starter));
        const opts=el('div','options');content.append(opts);
        q.choices.forEach((c,i)=>{
            const entry=el('label','choice'),field=el('input','');field.type='radio';field.name='answer';field.value=i;
            field.onchange=()=>{resetResult();option=i;};
            entry.append(field,el('span','',c.label));opts.append(entry);
        });
    }else{
        const workspace=el('div','scratch-space');workspace.setAttribute('aria-label','Scratch 拖拽积木区');
        content.append(workspace);go.disabled=true;
        scratchUI().then(mod=>{
            if(view!==screen)return;
            activeEditor=mod.mount(workspace,q,{onChange:resetResult,program:q.prior||undefined,draftKey:preview?null:q.draftKey});
            const reset=button('恢复初始积木',()=>{if(confirm('清掉这次搭的积木，恢复题目的初始程序？'))activeEditor.reset();},'stage-reset');
            editorHeader.append(reset);go.disabled=false;
        }).catch(err=>{if(view===screen){notify(feedback,'积木没打开，请刷新重试。');console.error(err);}});
    }
    async function submit(){
        if(busy)return;
        if(q.mode==='predict'&&option<0){notify(feedback,'先选一个答案。');return;}
        let answer;
        try{answer=q.mode==='predict'?{option}:{program:activeEditor.compile()};}
        catch(e){notify(feedback,e.message);return;}
        clearTimeout(animation);playbackState(false);
        busy=true;go.disabled=true;content.inert=true;
        notify(feedback,'');
        try{
            const result=await check(answer);
            if(view!==screen)return;
            submitted=true;setWallet(result.coins);
            if(result.passed&&!preview&&result.earned)coin.textContent='✓ 已通关';
            play(result.frames,result);
        }catch(e){if(view===screen){notify(feedback,e.message);if(e.code==='TRAINING_CLASS_CHANGED'){const a=el('a','back',' 重新登录');a.href='/student/login.html';feedback.append(a);}}}
        finally{busy=false;go.disabled=false;content.inert=false;}
    }
}


function teacherHome(){
    start();studio.append(heading('编程题库','复制现有题，改完先预览，再发布给学生。','宠物编程训练营'));
    const workBtn=button('本班已通关作品',showWorks);workBtn.style.marginBottom='14px';studio.append(workBtn);
    const work=el('div','teacher-work'), list=el('section','panel'), editorPanel=el('section','panel');
    list.append(el('h2','','已发布 '+bank.entries.filter(q=>q.published).length+' 题'));
    for(const s of bank.series){
        list.append(el('h3','teacher-meta',s.icon+' '+s.title));
        for(const q of bank.entries.filter(x=>x.series===s.id)){
            const b=button('',()=>{draft=copy(q);teacherHome();},'bank-row'+(draft?.id===q.id?' active-row':''));
            const label=el('span','');label.append(el('strong','',q.title),el('small','',levels[rank(q)]+' · '+bank.modes[q.mode]+' · '+(q.published?'已发布':'草稿')));
            b.append(label);list.append(b);
        }
    }
    work.append(list,editorPanel);studio.append(work);
    if(!draft){editorPanel.append(el('p','muted','从左边选一道题。'));return;}
    const form=el('div','fields'), message=status();
    const title=el('h2','',draft.id?'编辑题目':'复制出的新题');
    const field=(name,label,type='text')=>{
        const wrap=el('label','field',label);
        const input=el(type==='textarea'?'textarea':'input','');
        if(type==='number'){input.type=type;input.min=name==='target'||name==='firstLeg'?2:1;input.max=name==='target'?7:5;}
        input.value=draft[name]??'';
        input.oninput=()=>draft[name]=type==='number'?Number(input.value):input.value;
        wrap.append(input);return wrap;
    };
    const reward=el('label','field','首次通关奖励（课堂币）');
    const rewardSelect=el('select','');
    for(let points=1;points<=5;points++){
        const o=el('option','',coinLabel(amount(points)));o.value=points;rewardSelect.append(o);
    }
    rewardSelect.value=draft.points;rewardSelect.onchange=()=>{draft.points=Number(rewardSelect.value);};
    reward.append(rewardSelect);
    const flex=el('div','flex');
    flex.append(button('复制这道题',()=>{draft={...draft,id:undefined,revision:undefined,published:false,title:('新题：'+draft.title).slice(0,28)};teacherHome();}));
    form.append(title,el('p','muted',bank.series.find(s=>s.id===draft.series).title+' · '+bank.modes[draft.mode]),flex,
        field('title','题目名称'),field('prompt','给学生的一句话','textarea'),
        field('explanation','通关时的讲解','textarea'),reward);
    if(draft.series==='loop')form.append(field('target','要拿几个（2–7）','number'));
    if(draft.variant==='corner')form.append(field('firstLeg','拐弯前要拿几个','number'));
    const details=el('details','');
    details.append(el('summary','','修改地图'),el('p','muted','选一种格子，再点地图放上去。'));
    details.append(mapEditor('map','学生看的地图'));
    if(draft.mode==='build'||draft.templateId||(draft.series==='branch'&&draft.mode==='repair'))details.append(mapEditor('extraMap','换图测试（学生看不到）'));

    function mapEditor(key,caption){
        const panel=el('section','map-editor'), canvas=el('div',''), tools=el('div','flex map-tools');
        const ink={'.':['·','空地'],'#':['■','墙'],o:['🍪','物品'],G:['🚩','旗子'],O:['🚩🍪','旗子和物品'],
            '>':['→','起点向右'],v:['↓','起点向下'],'<':['←','起点向左'],'^':['↑','起点向上']};
        let selected='#';
        const raw=field(key,'地图符号（也可直接改）','textarea'), rawInput=raw.querySelector('textarea');
        const rawPanel=el('details','');rawPanel.append(el('summary','','直接编辑地图符号'),raw);
        const parse=()=>String(draft[key]||'').trim().split(String.fromCharCode(10)).map(r=>Array.from(r.trim()));
        function write(rows){draft[key]=rows.map(r=>r.join('')).join('\n');rawInput.value=draft[key];paint();}
        function paint(){
            const rows=parse();
            canvas.replaceChildren();
            if(!rows[0].length||rows.length>7||rows[0].length>9||rows.some(row=>row.length!==rows[0].length||row.some(ch=>!ink[ch]))){
                canvas.append(el('p','muted','地图还没画好，可用符号修正。'));return;
            }
            const g=el('div','grid map-grid');g.style.setProperty('--cols',rows[0].length);
            rows.forEach((row,y)=>row.forEach((ch,x)=>{
                const b=button(ink[ch][0],()=>{
                    if('>v<^'.includes(selected))rows.forEach(row=>row.forEach((v,i)=>{if('>v<^'.includes(v))row[i]='.';}));
                    if('GO'.includes(selected))rows.forEach(row=>row.forEach((v,i)=>{if(v==='G')row[i]='.';if(v==='O')row[i]='o';}));
                    rows[y][x]=selected;write(rows);
                    canvas.querySelectorAll('button')[y*rows[0].length+x]?.focus();
                },'cell'+(ch==='#'?' wall': 'GO'.includes(ch)?' goal':''));
                b.setAttribute('aria-label','第 '+(y+1)+' 行第 '+(x+1)+' 列，'+ink[ch][1]);g.append(b);
            }));
            canvas.append(g);
        }
        rawInput.addEventListener('input',paint);
        const palette=el('div','flex map-tools');
        for(const [ch,[symbol,name]] of Object.entries(ink)){
            const b=button(symbol+' '+name,()=>{
                selected=ch;
                for(const x of palette.children)x.setAttribute('aria-pressed',String(x===b));
            });
            b.setAttribute('aria-pressed',String(ch===selected));palette.append(b);
        }
        function resize(byRows,change){
            const rows=parse();
            if(!rows[0].length||rows.some(r=>r.length!==rows[0].length))return;
            const before=byRows?rows.length:rows[0].length, after=before+change;
            if(after<1||after>(byRows?7:9))return;
            if(byRows){if(change>0)rows.push(Array(rows[0].length).fill('.'));else rows.pop();}
            else for(const row of rows){if(change>0)row.push('.');else row.pop();}
            write(rows);
        }
        tools.append(button('+ 一行',()=>resize(true,1)),button('− 一行',()=>resize(true,-1)),
            button('+ 一列',()=>resize(false,1)),button('− 一列',()=>resize(false,-1)));
        panel.append(el('h3','',caption),palette,canvas,tools,rawPanel);paint();return panel;
    }
    form.append(details);
    const controls=el('div','flex actions');let waiting=false;
    async function action(which){
        if(waiting)return;waiting=true;for(const b of controls.children)b.disabled=true;
        const captured=copy(draft), view=screen;
        try{
            if(which==='preview'){
                const q=await api('/preview',{draft:captured});
                if(view===screen)challenge(q,teacherHome,answer=>api('/preview',{draft:captured,answer}),true);
            }else{
                const {item}=await api('/save',{...captured,published:which==='publish'});
                if(view===screen){draft=item;bank=await api();teacherHome();const ok=status();editorPanelFor().append(ok);notify(ok,which==='publish'?'✓ 已发布，学生刷新就能看到。':'✓ 草稿已保存，学生看不到。',true);}
            }
        }catch(e){if(view===screen)notify(message,e.message);}
        finally{waiting=false;for(const b of controls.children)b.disabled=false;}
    }
    function editorPanelFor(){return studio.querySelector('.teacher-work>.panel:last-child');}
    controls.append(button('预览',()=>action('preview')),button(draft.published?'下架为草稿':'保存草稿',()=>action('draft')),button('发布',()=>action('publish'),'primary'));
    editorPanel.append(form,controls,message);
}

async function showWorks(){
    const view=start();studio.append(button('‹ 回题库',teacherHome),heading('本班已通关作品','点开作品看学生的积木和判定。','编程训练营'));
    const panel=el('section','panel');studio.append(panel);
    try{
        const {entries}=await api('/work');if(view!==screen)return;
        if(!entries.length)panel.append(el('p','muted','这个班还没有通关作品。'));
        for(const w of entries){
            const detail=el('details','');
            detail.append(el('summary','',w.student+' · '+w.title),...w.evidence.map(e=>el('div','', (e.ok?'✓ ':'○ ')+e.label)));
            detail.append(staticBlocks(w.program));panel.append(detail);
        }
    }catch(e){if(view===screen)panel.append(el('p','feedback',e.message));}
}

load();
