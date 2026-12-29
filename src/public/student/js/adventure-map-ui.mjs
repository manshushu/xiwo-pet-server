import {renderPet} from './adventure-pet.mjs';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
export function renderMap(studio,data,choose){
 studio.classList.add('adventure-studio');
 const intro=el('div','mast-adventure'),title=el('div');title.append(el('h1','','🗺️ 宠物探险'),el('p','muted','带着伙伴寻找宝藏，解锁新的探险区域。'));intro.append(title,el('span','pill coin','🎒 探险手册　'+data.regions.filter(r=>r.unlocked).length+' / '+data.regions.length+' 区域'));studio.append(intro);
 const layout=el('div','adventure-layout'),mapCard=el('section','panel map-card'),scene=el('div','map-scene');
 scene.insertAdjacentHTML('beforeend','<svg class="map-path" viewBox="0 0 870 495" preserveAspectRatio="none"><path d="M145 355 C235 355 255 255 330 271 S440 340 492 212 S590 85 660 125 S720 180 768 95" stroke="#76563c" stroke-opacity=".55" stroke-width="25" fill="none" stroke-linecap="round"/><path d="M145 355 C235 355 255 255 330 271 S440 340 492 212 S590 85 660 125 S720 180 768 95" stroke="#fff0c4" stroke-width="18" fill="none" stroke-linecap="round"/></svg>');
 const label=el('div','map-label');label.append(el('b','','🌿 萌宠探险地图'),el('div','muted','森林 · 樱花谷 · 星际遗迹'));scene.append(label);
 const positions=[[17,72],[38,55],[57,43],[76,25],[88,19]];
 const sidebar=el('aside','adventure-side'),hero=el('section','panel quest-hero'),record=el('section','panel');
 let selected=data.regions.filter(r=>r.unlocked).at(-1)||data.regions[0],nodes=[];
 function show(){
    hero.replaceChildren();const cover=el('div','quest-cover');cover.style.backgroundImage='url("/shared/assets/scenes/'+selected.scene+'")';const avatar=el('div','quest-pet');renderPet(avatar,data.pet||{});cover.append(avatar,el('span','scene-badge',selected.icon+' 当前区域'));
    const info=el('div','quest-info');info.append(el('h2','',selected.title),el('p','muted','每次进入都有新的路线。收集 '+selected.items+' 块能量饼干，找到出口。'));
    const lines=el('div','quest-lines');lines.append(el('span','pill',selected.skill),el('span','pill','随机地图'));info.append(lines);
    const prize=el('div','quest-reward');prize.append(el('span','',data.claimed?'今日奖励已领取':'今日首胜奖励'),el('strong','',data.claimed?'可继续自由探险':'+'+data.rewardCoins+' 课堂币'));info.append(prize);
    const go=el('button','primary big-enter','▶ 开始探险');go.type='button';go.id='adventure-start';go.onclick=()=>{go.disabled=true;choose(selected.id).catch(e=>{go.disabled=false;const n=el('p','feedback',e.message);info.append(n);});};info.append(go);hero.append(cover,info);
    nodes.forEach(([button,region])=>button.classList.toggle('active',region.id===selected.id));
 }
 for(const [i,r] of data.regions.entries()){const b=el('button','map-node'+(r.unlocked?'':' locked'));b.type='button';b.style.left=positions[i][0]+'%';b.style.top=positions[i][1]+'%';b.disabled=!r.unlocked;b.title=r.unlocked?r.title:'累计成功探险 '+r.threshold+' 次解锁';b.append(el('span','node-icon',r.icon),el('span','node-name',r.title+(r.unlocked?'':' 🔒')));b.onclick=()=>{selected=r;show();};nodes.push([b,r]);scene.append(b);}
 const figure=el('div','map-pet');renderPet(figure,data.pet||{});scene.append(figure);mapCard.append(scene);
 const h=el('div','sidebar-title');h.append(el('h2','','🏆 探险记录'),el('span','pill','自由挑战'));const metrics=el('div','small-metrics');
 for(const [n,t] of [[data.wins,'成功探险'],[data.regions.filter(r=>r.unlocked).length,'解锁区域']]){const box=el('div');box.append(el('b','',n),el('span','',t));metrics.append(box);}
 record.append(h,metrics,el('p','muted','每天首胜领奖，其余随机路线仍可继续挑战。'));sidebar.append(hero,record);layout.append(mapCard,sidebar);studio.append(layout);show();
}
