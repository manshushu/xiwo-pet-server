'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),http=require('http'),{spawn}=require('child_process'),assert=require('assert/strict'),express=require('express'),session=require('express-session');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'xiwo-teacher-preview-browser-'));process.env.XIWO_DATA_DIR=path.join(tmp,'data');
const root=path.resolve(__dirname,'..'),store=require('../src/services/data-store');
let proc,server,closed=false,seq=0,buf='',pending=new Map();
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=15000){let end=Date.now()+ms,last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await delay(150);}throw Error('timeout: '+String(last));}
function send(method,params={},sessionId){return new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},10000);pending.set(id,{resolve:v=>{clearTimeout(timer);resolve(v)},reject:e=>{clearTimeout(timer);reject(e)}});proc.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');});}
(async()=>{
 const cls=store.getConfig().className;store.setTeacherPassword('Preview-Test-Teacher');
 store.updateStudent(2,s=>{s.pet.hasChosenStarter=true;s.pet.level=4;s.pet.coins=57;s.pet.exp=220;s.pet.fullness=80;s.pet.colorHue=0;s.pet.currentBackground='sunny_courtyard';s.pet.yardDecor={left:'decor_left_plant'};s.trainingCompleted={sample:{title:'木桥测试',at:new Date().toISOString()}};});
 const app=express();app.use((req,res,next)=>{if(req.url.startsWith('/api/')||req.url==='/teacher/'||req.url.includes('login.html'))res.on('finish',()=>console.log('HTTP',req.method,req.url,res.statusCode));next()});app.use(express.json());const sm=session({secret:'local-preview-fixture',resave:false,saveUninitialized:false});app.use(sm);app.get('/fixture-login',(req,res)=>res.send('<html>fixture</html>'));
 for(const f of ['shared','student','teacher'])app.use('/'+f,express.static(path.join(root,'src/public',f)));
 app.use('/api/auth',require('../src/routes/auth'));app.use('/api/teacher',require('../src/routes/teacher'));app.use('/api/outfits',require('../src/routes/outfits'));
 server=http.createServer(app);require('../src/ws/ws-server').init(server,require('../src/ws/broadcaster'),sm);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const chrome=process.env.PREVIEW_BROWSER||'C:/Program Files/Google/Chrome/Application/chrome.exe';
 proc=spawn(chrome,['--headless=new','--remote-debugging-pipe','--user-data-dir='+path.join(tmp,'profile'),'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-gpu','about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
 proc.stdio[4].on('data',chunk=>{buf+=chunk.toString();let i;while((i=buf.indexOf('\0'))>=0){let msg;try{msg=JSON.parse(buf.slice(0,i));}catch{}buf=buf.slice(i+1);if(msg?.id&&pending.has(msg.id)){const p=pending.get(msg.id);pending.delete(msg.id);if(msg.error)p.reject(Error(JSON.stringify(msg.error)));else p.resolve(msg.result);}}});
 proc.on('exit',()=>{if(!closed)for(const [,p]of pending)p.reject(Error('Chrome exited'));});
 await send('Browser.getVersion');
 const attach=async targetId=>{const sid=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;await send('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false},sid);return sid;};
 const page=(await send('Target.createTarget',{url:base+'/fixture-login'})).targetId,main=await attach(page);
 const ev= sid=>async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sid);if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const teacher=ev(main);
 await until(()=>teacher('location.pathname==="/fixture-login" && document.readyState==="complete"'));
 assert.equal(await teacher('fetch("/api/auth/teacher/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:"Preview-Test-Teacher"})}).then(r=>r.status)'),200);
 await send('Page.navigate',{url:base+'/teacher/'},main);
 await until(()=>teacher('!!window.teacherApp?.students?.length && !!document.querySelector("#student-card-2 .student-view-entry")'));
 console.log('BEFORE',await teacher('({url:location.href,ready:!!window.teacherApp,sel:[...window.teacherApp.selectedStudentIds]})'));console.log('AFTER',await teacher('document.querySelector("#student-card-1").click();({url:location.href,app:!!window.teacherApp,sel:[...(window.teacherApp?.selectedStudentIds||[])]})'));assert.equal(await teacher('window.teacherApp?.selectedStudentIds.has(1)'),true);
 const pos=await teacher('(()=>{const r=document.querySelector("#student-card-2 .student-view-entry").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...pos},main);await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...pos},main);
 const target=await until(async()=>{const t=await send('Target.getTargets');return t.targetInfos.find(x=>x.type==='page'&&x.url.includes('/teacher/student-preview.html'));});
 const pv=await attach(target.targetId),preview=ev(pv);
 await until(()=>preview('!!document.getElementById("preview-stage")&&!document.getElementById("preview-stage").hidden'));
 assert.equal(await teacher('window.teacherApp.selectedStudentIds.size'),1);
 assert.equal(await preview('document.getElementById("preview-coins").textContent'),'57');
 assert.equal(await preview('document.getElementById("preview-level").textContent'),'Lv.4');
 assert.equal(await preview('!!document.querySelector("#preview-pet svg")'),true);
 await preview('document.getElementById("preview-growth").click();true');
 assert.equal(await preview('document.getElementById("preview-modal-body").innerText.includes("木桥测试")'),true);
 await preview('document.getElementById("preview-modal-close").click();document.getElementById("preview-collection").click();true');
 assert.equal(await preview('document.getElementById("preview-modal-body").innerText.includes("物种")'),true);
 await preview('document.getElementById("preview-modal-close").click();document.getElementById("preview-dex").click();true');
 assert.equal(await preview('document.getElementById("preview-modal-body").innerText.includes("尚未收录")'),true);
 await preview('document.getElementById("preview-modal-close").click();document.getElementById("preview-next").click();true');
 await until(()=>preview('new URLSearchParams(location.search).get("id")==="3"&&!document.getElementById("preview-stage").hidden'));
 await preview('document.getElementById("preview-previous").click();true');await until(()=>preview('new URLSearchParams(location.search).get("id")==="2"&&!document.getElementById("preview-stage").hidden'));
 if(process.env.PREVIEW_SCREENSHOT)fs.writeFileSync(process.env.PREVIEW_SCREENSHOT,Buffer.from((await send('Page.captureScreenshot',{format:'png'},pv)).data,'base64'));
 await preview('document.getElementById("preview-manage").click();true');await until(()=>teacher('document.getElementById("modal-single-student").classList.contains("active")'));
 assert.equal(await teacher('window.teacherApp.currentActiveStudent.id'),2);assert.equal(await teacher('window.teacherApp.selectedStudentIds.has(1)'),true);
 assert.equal(store.getStudentById(2).pet.coins,57);
 console.log('PASS: teacher card selection preserved, one-click preview, real pet and growth, collection/dex, previous/next, original management, no reward changes');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
 closed=true;try{if(proc)await send('Browser.close');}catch{}if(proc&&proc.exitCode===null){try{proc.kill();}catch{}}
 const wss=require('../src/ws/ws-server').wss;if(wss){for(const c of wss.clients)c.terminate();wss.close();}if(server)await new Promise(r=>server.close(r));store.flushPendingSaves?.();await delay(500);
 for(let i=0;i<5;i++){try{fs.rmSync(tmp,{recursive:true,force:true});break;}catch{await delay(500);}}
});
