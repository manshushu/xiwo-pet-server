import {mount} from '/shared/js/training-scratch.mjs';
import {stagePet} from './adventure-pet.mjs';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const button=(text,cls,fn,id)=>{const b=el('button',cls,text);b.type='button';if(id)b.id=id;b.onclick=fn;return b;};
export function renderChallenge(studio,map,data,api,navigate){
 const region=map.region,board=map.board,initial={...board.start,count:0,items:board.items,action:'准备就绪'};
 let disposed=false,busy=false,editor=null,timer=null,frames=[initial],index=0,playing=false,last=null;
 const head=el('div','lesson-head'),title=el('div','lesson-title'),extras=el('div','adventure-badge');
 title.append(button('‹ 探险地图','lesson-back',()=>navigate.home()),el('h1','',region.icon+' '+region.title+' · 随机路线'),el('span','pill',region.skill));const prize=el('span','pill coin',data.claimed?'今日首胜已领取':'首胜 +'+data.rewardCoins+' 课堂币');extras.append(prize,button('↻ 换一张地图','',()=>navigate.next(region.id),'adventure-reroll'));title.append(extras);head.append(title,el('p','lesson-prompt','收集 '+board.items.length+' 块能量饼干，再到达出口。使用积木指挥你的宠物！'));studio.append(head);
 const work=el('div','studio-work'),left=el('section','panel studio-editor'),leftHead=el('div','studio-panel-head'),content=el('div','studio-editor-body'),workspace=el('div','scratch-space');workspace.id='adventure-scratch';workspace.setAttribute('aria-label','Scratch拖拽积木区');leftHead.append(el('h2','','Scratch 积木'),el('span','muted','拖动积木，设计自己的探险路线'));content.append(workspace);left.append(leftHead,content);
 const right=el('section','panel studio-stage task-stage'),rightHead=el('div','studio-panel-head'),stageTitle=el('div','stage-title'),controls=el('div','stage-controls');stageTitle.append(el('h2','','探险舞台'),el('span','pill',region.title));
 const run=button('','stage-run',()=>execute(false),'adventure-run'),flag=el('img','stage-flag');flag.src='/shared/vendor/scratch-blocks-2.2.21/media/green-flag.svg';flag.alt='';run.append(flag,el('span','','运行'));
 const pause=button('Ⅱ','stage-pause',()=>{playing?stop():playFrom(index);},'adventure-pause'),reset=button('↺ 重置','stage-reset',()=>clearResult(),'adventure-reset');pause.disabled=true;controls.append(run,pause,reset);rightHead.append(stageTitle,controls);
 const picture=el('div','pet-stage courtyard-frame');picture.id='adventure-stage';const stage=window.PetTrainingStage(picture,board,region);stagePet(picture,data.pet||{}).catch(()=>{});
 const progress=el('div','quest-progress'),count=el('b','','0 / '+board.items.length),end=el('b','','未到达'),step=el('span','muted','准备就绪');
 count.id='adventure-count';end.id='adventure-goal';const countBox=el('span','','🍪 饼干 ');countBox.append(count);const endBox=el('span','','🚩 出口 ');endBox.append(end);progress.append(countBox,el('span','sep'),endBox,el('span','sep'),step);
 const player=el('div','stage-player'),slider=el('input'),frameIndex=el('output','stage-index');slider.type='range';slider.min='0';slider.value='0';slider.setAttribute('aria-label','运行步骤');player.hidden=true;player.append(slider,frameIndex);
 const feedback=el('div','stage-task-note','先运行程序，观察宠物行动。'),foot=el('div','quest-footer');
 const submit=button('提交探险结果','primary',()=>execute(true),'adventure-submit');submit.disabled=true;foot.append(button('查看路线提示','',()=>{feedback.textContent='先数到下一块饼干需要走几格；转弯后再数下一段，遇到墙可使用条件积木。';}),submit);
 right.append(rightHead,picture,progress,player,feedback,foot);work.append(left,right);studio.append(work);
 function stop(){clearTimeout(timer);playing=false;pause.textContent='▶';pause.disabled=index>=frames.length-1;}
 function paint(i,animated=false){index=i;const f=frames[i]||initial;stage.paint(f,new Set(frames.slice(0,i+1).map(x=>x.y*9+x.x)),animated);count.textContent=f.count+' / '+board.items.length;end.textContent=f.x===board.goal.x&&f.y===board.goal.y?'已到达':'未到达';step.textContent=f.action;slider.value=i;frameIndex.textContent=(i+1)+' / '+frames.length;}
 function reveal(){stop();if(last){feedback.textContent=last.feedback;submit.disabled=!last.passed||Boolean(last.submitted);}}
 function playFrom(i){if(disposed||i>=frames.length-1){reveal();return;}playing=true;pause.disabled=false;pause.textContent='Ⅱ';const tick=()=>{if(disposed||!playing)return;if(index+1>=frames.length){reveal();return;}paint(index+1,true);timer=setTimeout(tick,165);};timer=setTimeout(tick,120);}
 function clearResult(){stop();last=null;frames=[initial];index=0;player.hidden=true;paint(0);feedback.textContent='修改积木后，重新运行。';submit.disabled=true;}
 slider.oninput=()=>{stop();paint(Number(slider.value));if(index===frames.length-1)reveal();};
 async function execute(shouldSubmit){
    if(busy||disposed)return;
    let program;try{program=editor.compile();}catch(e){feedback.textContent=e.message;return;}
    if(shouldSubmit&&(!last?.passed||last.submitted||JSON.stringify(last.program)!==JSON.stringify(program))){feedback.textContent='先运行当前程序，通过后再提交。';return;}
    stop();busy=true;run.disabled=true;submit.disabled=true;content.inert=true;
    try{const result=await api('/check',{token:map.token,program,submit:shouldSubmit});if(disposed)return;
       last=result;frames=result.frames?.length?result.frames:[initial];slider.max=String(frames.length-1);player.hidden=false;
       if(shouldSubmit){paint(frames.length-1);feedback.textContent=result.coinsAdded?'🎉 通关！获得 '+result.coinsAdded+' 课堂币。':result.first?'✓ 探险成功，今天的课堂币已经领取。':'✓ 探险成功，这张地图已计入记录。';navigate.update(result);if(result.claimed)prize.textContent='今日首胜已领取';stop();}
       else{paint(0);feedback.textContent='正在运行...';if(matchMedia('(prefers-reduced-motion: reduce)').matches){paint(frames.length-1);reveal();}else playFrom(0);}
    }catch(e){if(!disposed){feedback.textContent=e.message;submit.disabled=true;}}
    finally{if(!disposed){busy=false;run.disabled=false;content.inert=false;}}
 }
 editor=mount(workspace,map,{onChange:clearResult,program:[],draftKey:null});
 paint(0);pause.disabled=true;
 return ()=>{disposed=true;stop();editor?.dispose();};
}
