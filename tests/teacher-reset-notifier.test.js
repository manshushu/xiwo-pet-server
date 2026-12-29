'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'../tools/teacher-reset-notifier');
function event(){return {listener:null,addListener(f){this.listener=f;}};}
function worker(){
  const messages=event(),removed=event(),clicked=event(),action=event(),calls=[],store={};
  let now=100000,allowed=true,missing=false;
  const chrome={
    runtime:{onMessage:messages},storage:{session:{get:async()=>({...store}),set:async o=>Object.assign(store,o)}},
    notifications:{getPermissionLevel:async()=>allowed?'granted':'denied',create:async(id,o)=>{calls.push(['notice',id,o]);return id;},clear:async id=>calls.push(['clear',id]),onClicked:clicked},
    action:{onClicked:action,setBadgeText:async o=>calls.push(['badge',o.text]),setBadgeBackgroundColor:async()=>{}},
    tabs:{onRemoved:removed,get:async id=>{if(missing)throw Error('gone');return{id,windowId:9}},update:async(id,o)=>calls.push(['focus',id,o]),sendMessage:async(id,m)=>{calls.push(['open',id,m]);return{opened:true}},create:async o=>calls.push(['create',o])},
    windows:{update:async()=>{}}
  };
  const c=vm.createContext({chrome,URL,Date:{now:()=>now}});vm.runInContext(fs.readFileSync(path.join(root,'worker.js'),'utf8'),c);
  const send=(n,id=1,url='http://localhost:3001/teacher/')=>new Promise(resolve=>{const handled=messages.listener({type:'reset-count',count:n},{url,frameId:0,tab:{id}},resolve);if(!handled)resolve(null);});
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  return{send,store,calls,action,clicked,removed,flush,advance:x=>now+=x,deny:()=>allowed=false,missing:()=>missing=true};
}
test('manifest scoped to teacher paths, only notifications and session storage',()=>{const m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));assert.deepEqual(m.permissions,['notifications','storage']);assert(m.content_scripts.every(x=>x.matches.every(y=>y.includes('/teacher'))));assert(!m.host_permissions);assert(fs.statSync(path.join(root,'icon.png')).size>100);});
test('zero, rise, duplicate, partial approval, new request, cleared',async()=>{const w=worker();await w.send(0);await w.send(1);await w.send(1);await w.send(3);await w.send(2);await w.send(3);await w.send(0);const notices=w.calls.filter(x=>x[0]==='notice');assert.equal(notices.length,3);assert(notices.every(x=>x[1]==='pet-reset-pending'));assert.equal(w.store.state.count,0);assert.equal(w.calls.filter(x=>x[0]==='clear').length,2);});
test('no student or other port or unauthorized messages',async()=>{const w=worker();for(const u of ['http://localhost:3001/student/','http://localhost:3000/teacher/','http://localhost:3001/teacher/login.html','https://elsewhere/teacher/'])assert.equal(await w.send(1,1,u),null);assert.equal(await w.send(-1),null);assert.equal(w.calls.length,0);});
test('duplicate tabs ignored, closed tab hands over without duplicate',async()=>{const w=worker();await w.send(2,1);await w.send(0,2);await w.send(2,2);assert.equal(w.store.state.count,2);w.removed.listener(1);await w.flush();await w.send(2,2);await w.send(3,2);assert.equal(w.calls.filter(x=>x[0]==='notice').length,2);assert.equal(w.store.state.tab,2);});
test('leader lease expires after missed heartbeat',async()=>{const w=worker();await w.send(1);w.advance(66000);await w.send(2,2);assert.equal(w.store.state.tab,2);assert.equal(w.calls.filter(x=>x[0]==='notice').length,2);});
test('notification permission denied leaves correct badge and no notification',async()=>{const w=worker();w.deny();await w.send(4);assert.equal(w.store.state.count,4);assert.equal(w.calls.filter(x=>x[0]==='notice').length,0);assert.deepEqual(w.calls.at(-1),['badge','4']);});
test('click notification focuses correct teacher tab and opens queue',async()=>{const w=worker();await w.send(1);w.clicked.listener('pet-reset-pending');await w.flush();assert(w.calls.some(x=>x[0]==='open'&&x[1]===1&&x[2].type==='open-reset'));assert(!w.calls.some(x=>x[0]==='create'));});
test('closed tab click opens teacher page; test toast never opens approval',async()=>{const w=worker();await w.send(1);w.missing();w.clicked.listener('pet-reset-pending');await w.flush();assert(w.calls.some(x=>x[0]==='create'&&x[1].url==='http://localhost:3001/teacher/'));w.action.listener();await w.flush();assert(w.calls.some(x=>x[0]==='notice'&&x[1]==='pet-reset-test'));w.clicked.listener('pet-reset-test');await w.flush();assert.equal(w.calls.filter(x=>x[0]==='create').length,1);});
function content(origin='http://localhost:3001',pathname='/teacher/'){
  let badge={textContent:'0'},clicked=0,cb,observer,seq=0,timers=new Map(),sent=[],onMessage=event();
  const win={addEventListener:()=>{}};
  vm.runInContext(fs.readFileSync(path.join(root,'content.js'),'utf8'),vm.createContext({location:{origin,pathname},document:{getElementById:id=>id==='pwd-reset-badge'?badge:id==='btn-pwd-reset-queue'?{click:()=>clicked++}:null},window:win,MutationObserver:class{constructor(f){cb=f;observer=this;}observe(){}disconnect(){}},chrome:{runtime:{sendMessage:m=>{sent.push(m);return Promise.resolve()},onMessage}},setTimeout:f=>{timers.set(++seq,f);return seq},clearTimeout:id=>timers.delete(id),setInterval:()=>99,clearInterval:()=>{}}));
  return{badge,sent,onMessage,mutate:()=>cb?.(),flush:()=>{for(const [id,f] of timers){timers.delete(id);f();}},clicked:()=>clicked,hasObserver:()=>!!observer};
}
test('content observes only badge, coalesces three successive changes, clicks existing button',()=>{const c=content();c.flush();assert.equal(c.sent[0].count,0);for(const n of [1,2,3]){c.badge.textContent=String(n);c.mutate();}c.flush();assert.equal(c.sent.length,2);assert.equal(c.sent[1].count,3);c.onMessage.listener({type:'open-reset'},null,()=>{});assert.equal(c.clicked(),1);});
test('student and wrong port never create observer',()=>{assert(!content('http://localhost:3001','/student/').hasObserver());assert(!content('http://localhost:3000').hasObserver());});
