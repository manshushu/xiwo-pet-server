'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),http=require('http'),{spawn}=require('child_process'),assert=require('assert/strict'),express=require('express'),session=require('express-session');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'xiwo-adventure-browser-'));process.env.XIWO_DATA_DIR=path.join(tmp,'data');
const root=path.resolve(__dirname,'..'),store=require('../src/services/data-store'),{generate}=require('../src/services/adventure-map');
let proc,server,closed=false,seq=0,buf='',pending=new Map();
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=15000){let end=Date.now()+ms,last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await delay(150);}throw Error('timeout: '+String(last));}
function send(method,params={},sessionId){return new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},10000);pending.set(id,{resolve:v=>{clearTimeout(timer);resolve(v)},reject:e=>{clearTimeout(timer);reject(e)}});proc.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');});}
function chain(program){let next;for(const b of [...program].reverse()){let n;if(b.op==='repeat')n={type:'control_repeat',inputs:{TIMES:{shadow:{type:'math_whole_number',fields:{NUM:b.count}}},SUBSTACK:{block:chain(b.body)}}};else n={type:{move:'pet_move',take:'pet_take',right:'pet_right',left:'pet_left'}[b.op]};if(next)n.next={block:next};next=n;}return next;}
(async()=>{
 store.resetStudentPassword(1,'Adventure-Test-2026');store.setMode('interactive');store.updateStudent(1,s=>{s.pet.hasChosenStarter=true;s.pet.currentSkin='default_cat';s.pet.level=4;});
 const initial=store.getStudentById(1).pet.coins;
 const app=express();app.use(express.json());const sm=session({secret:'local-adventure-fixture',resave:false,saveUninitialized:false});app.use(sm);
 for(const f of ['shared','student'])app.use('/'+f,express.static(path.join(root,'src/public',f)));
 app.use('/api/auth',require('../src/routes/auth'));app.use('/api/student',require('../src/routes/student'));
 server=http.createServer(app);require('../src/ws/ws-server').init(server,require('../src/ws/broadcaster'),sm);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const chrome=process.env.ADVENTURE_BROWSER||'C:/Program Files/Google/Chrome/Application/chrome.exe';
 proc=spawn(chrome,['--headless=new','--remote-debugging-pipe','--user-data-dir='+path.join(tmp,'profile'),'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-gpu','about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
 proc.stdio[4].on('data',chunk=>{buf+=chunk.toString();let i;while((i=buf.indexOf('\0'))>=0){let msg;try{msg=JSON.parse(buf.slice(0,i));}catch{}buf=buf.slice(i+1);if(msg?.id&&pending.has(msg.id)){const p=pending.get(msg.id);pending.delete(msg.id);if(msg.error)p.reject(Error(JSON.stringify(msg.error)));else p.resolve(msg.result);}}});
 proc.on('exit',()=>{if(!closed)for(const [,p]of pending)p.reject(Error('Chrome exited'));});
 await send('Browser.getVersion');const page=(await send('Target.createTarget',{url:base+'/student/login.html'})).targetId;
 const sid=(await send('Target.attachToTarget',{targetId:page,flatten:true})).sessionId;
 await send('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false},sid);
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sid);if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await until(()=>ev('!!document.querySelector("#username") && document.querySelector("#username").options.length>1'));
 await ev('document.querySelector("#username").value="s01";document.querySelector("#username").dispatchEvent(new Event("change",{bubbles:true}));document.querySelector("#password").value="Adventure-Test-2026";document.querySelector("#password").dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#btn-submit").click();true');
 await until(()=>ev('!!window.studentApp?.student'));
 await ev('document.querySelector("button[onclick*=training]").click();true');
 await until(()=>ev('location.pathname.endsWith("training.html") && !!document.querySelector("a[href*=adventure]")'));
 await ev('document.querySelector("a[href*=adventure]").click();true');
 await until(()=>ev('!!document.getElementById("adventure-start")'));
 assert.equal(await ev('document.querySelectorAll(".map-node:disabled").length'),4);
 await ev('(()=>{const f=window.fetch;window.fetch=async(...a)=>{const r=await f(...a);if(String(a[0]).endsWith("/map"))window.__testMap=await r.clone().json();return r;};document.getElementById("adventure-start").click();return true})()');
 await until(()=>ev('!!document.querySelector(".blocklySvg") && !!window.__testMap?.token'));
 const map=await ev('window.__testMap');assert(!map.reference);const seed=JSON.parse(Buffer.from(map.token.split('.')[0],'base64url').toString()).seed;
 const program=generate(map.region.id,seed).reference,config={type:'event_whenflagclicked',x:380,y:25,next:{block:chain(program)}};
 await ev('import("/shared/vendor/scratch-blocks-2.2.21/main.mjs").then(S=>{const w=S.getMainWorkspace();w.clear();S.serialization.blocks.append('+JSON.stringify(config)+',w);return w.getAllBlocks(false).length})');
 await delay(500);
 if(process.env.ADVENTURE_SCREENSHOT)fs.writeFileSync(process.env.ADVENTURE_SCREENSHOT,Buffer.from((await send('Page.captureScreenshot',{format:'png'},sid)).data,'base64'));
 await ev('document.getElementById("adventure-run").click();true');
 await until(()=>ev('!document.getElementById("adventure-submit").disabled'),20000);
 assert.equal(store.getStudentById(1).pet.coins,initial);
 await ev('document.getElementById("adventure-submit").click();true');
 await until(()=>ev('document.getElementById("adventure-coins").textContent==="'+(initial+15)+'"'));
 assert.equal(store.getStudentById(1).pet.coins,initial+15);assert.equal(store.getStudentById(1).adventureState.wins,1);assert(await ev('"今日首胜已领取"===document.querySelector(".adventure-badge .coin").textContent'));
 await ev('document.getElementById("adventure-reroll").click();true');
 await until(()=>ev('!!document.querySelector(".blocklySvg") && window.__testMap.token!=='+JSON.stringify(map.token)));
 assert.equal(store.getStudentById(1).pet.coins,initial+15);
 store.setMode('dismissed');
 assert.equal(await ev('fetch("/api/student/adventure").then(r=>r.status)'),403);
 console.log('PASS: existing student login/training entry, random map, real Scratch blocks compiled and animated, submit +15, reroll no duplicate, classroom mode respected');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
 closed=true;try{if(proc)await send('Browser.close');}catch{}if(proc&&proc.exitCode===null){try{proc.kill();}catch{}}
 const wss=require('../src/ws/ws-server').wss;if(wss){for(const c of wss.clients)c.terminate();wss.close();}
 if(server)await new Promise(r=>server.close(r));store.flushPendingSaves?.();await delay(500);
 for(let i=0;i<5;i++){try{fs.rmSync(tmp,{recursive:true,force:true});break;}catch{await delay(500);}}
});
