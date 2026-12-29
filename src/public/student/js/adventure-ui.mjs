import {renderMap} from './adventure-map-ui.mjs';
import {renderChallenge} from './adventure-challenge-ui.mjs';
const studio=document.getElementById('studio');let current=null,cleanup=null,version=0;
async function api(route='',body){const r=await fetch('/api/student/adventure'+route,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok||!d.success)throw Error(d.message||'暂时无法打开探险。');return d;}
function showError(e){studio.replaceChildren();const p=document.createElement('div');p.className='panel';p.textContent=e.message;const b=document.createElement('button');b.textContent='返回编程挑战';b.style.marginLeft='12px';b.onclick=()=>location.assign('/student/training.html');p.append(b);studio.append(p);}
function reset(){version++;cleanup?.();cleanup=null;studio.replaceChildren();studio.classList.remove('adventure-studio');return version;}
function update(d){current={...current,...d,pet:current.pet,rewardCoins:current.rewardCoins};document.getElementById('adventure-coins').textContent=current.coins;}
async function home(){const v=reset();try{current=await api();if(v!==version)return;update(current);renderMap(studio,current,choose);}catch(e){if(v===version)showError(e);}}
async function choose(region){const v=version;const map=await api('/map',{region});if(v!==version)return;reset();cleanup=renderChallenge(studio,map,current,api,{home,next:async r=>{try{await choose(r);}catch(e){reset();showError(e);}},update});}
home();
