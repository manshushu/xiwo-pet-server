'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),http=require('http'),{spawn}=require('child_process'),assert=require('assert/strict'),express=require('express'),session=require('express-session');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'xiwo-growth-browser-'));process.env.XIWO_DATA_DIR=path.join(tmp,'data');
const root=path.resolve(__dirname,'..'),store=require('../src/services/data-store');
let proc,server,closed=false,seq=0,buf='',pending=new Map();
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=12000){const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await delay(150);}throw Error('timeout: '+String(last));}
function send(method,params={},sessionId){return new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},10000);pending.set(id,{resolve:v=>{clearTimeout(timer);resolve(v)},reject:e=>{clearTimeout(timer);reject(e)}});proc.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');});}
(async()=>{
 const cls=store.getConfig().className,self=store.getStudentById(1);
 store.resetStudentPassword(1,'Growth-Test-2026');store.setMode('interactive');
 store.updateStudent(1,s=>{s.pet.hasChosenStarter=true;s.pet.level=4;s.pet.exp=220;s.trainingCompleted={mock:{title:'木桥测试',at:new Date().toISOString(),points:3,program:{private:true}}};});
 store.addLog('class_switch','切换当前上课班级为「'+cls+'」');
 store.addLog('starter_choose','测试领养',1,self.displayName,'系统',{className:cls});
 store.addLog('homework_reward','点数测试',1,self.displayName,'作业平台',{className:cls});
 store.addLog('homework_excellent_reward','测试优秀',1,self.displayName,'作业平台',{className:cls});
 store.addLog('homework_reward','OTHER_CLASS_REWARD',1,self.displayName,'作业平台',{className:'另一个班'});
 const app=express();app.use(express.json());app.use(session({secret:'local-growth-browser-fixture',resave:false,saveUninitialized:false}));
 app.use('/shared',express.static(path.join(root,'src/public/shared')));app.use('/student',express.static(path.join(root,'src/public/student')));
 app.use('/api/auth',require('../src/routes/auth'));app.use('/api/student',require('../src/routes/student'));
 server=http.createServer(app);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 assert.equal((await fetch(base+'/api/student/growth-history')).status,401);
 const chrome=process.env.GROWTH_BROWSER||'C:/Program Files/Google/Chrome/Application/chrome.exe';
 const profile=path.join(tmp,'profile'),downloads=path.join(tmp,'downloads');fs.mkdirSync(downloads);
 proc=spawn(chrome,['--headless=new','--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-gpu','about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
 proc.stdio[4].on('data',chunk=>{buf+=chunk.toString();let i;while((i=buf.indexOf('\0'))>=0){let msg;try{msg=JSON.parse(buf.slice(0,i));}catch{}buf=buf.slice(i+1);if(msg?.id&&pending.has(msg.id)){const p=pending.get(msg.id);pending.delete(msg.id);if(msg.error)p.reject(Error(JSON.stringify(msg.error)));else p.resolve(msg.result);}}});
 proc.on('exit',()=>{if(!closed)for(const [,p]of pending)p.reject(Error('Chrome exited'));});
 await send('Browser.getVersion');await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
 const page=(await send('Target.createTarget',{url:base+'/student/login.html'})).targetId;
 const sid=(await send('Target.attachToTarget',{targetId:page,flatten:true})).sessionId;
 await send('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false},sid);
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sid);if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await until(()=>ev('!!document.querySelector("#username") && document.querySelector("#username").options.length>1'));
 await ev('document.querySelector("#username").value="s01";document.querySelector("#username").dispatchEvent(new Event("change",{bubbles:true}));document.querySelector("#password").value="Growth-Test-2026";document.querySelector("#password").dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#btn-submit").click();true');
 await until(()=>ev('!!window.studentApp?.student && !!document.getElementById("growth-tab")'));
 if(process.env.GROWTH_HOME)fs.writeFileSync(process.env.GROWTH_HOME,Buffer.from((await send('Page.captureScreenshot',{format:'png'},sid)).data,'base64'));
 await ev('document.querySelector("button[onclick*=openLogsModal]").click();true');await until(()=>ev('!!document.getElementById("growth-export")'));
 assert.equal(await ev('document.querySelector("#growth-panel .growth-stat b").textContent'),'1');
 assert.equal(await ev('document.querySelectorAll("#growth-panel .growth-stat b")[1].textContent'),'1');
 assert.equal(await ev('document.querySelector("#growth-panel").innerText.includes("作业获评优秀")'),true);
 assert.equal(await ev('document.querySelector("#growth-panel").innerText.includes("木桥测试")'),true);
 assert.equal(await ev('document.querySelector("#growth-export").getBoundingClientRect().bottom<innerHeight'),true);
 const screenshot=(await send('Page.captureScreenshot',{format:'png'},sid)).data;if(process.env.GROWTH_SCREENSHOT)fs.writeFileSync(process.env.GROWTH_SCREENSHOT,Buffer.from(screenshot,'base64'));
 await ev('document.getElementById("growth-logs-tab").click();true');
 assert.equal(await ev('document.getElementById("growth-panel").hidden'),true);
 assert.equal(await ev('document.getElementById("student-logs-list").innerText.includes("OTHER_CLASS_REWARD")'),false);
 assert.equal(await ev('document.getElementById("student-logs-list").innerText.includes("测试优秀")'),true);
 await ev('document.getElementById("growth-tab").click();document.getElementById("growth-export").click();true');
 const downloaded=await until(()=>fs.readdirSync(downloads).find(x=>x.endsWith('.png')),15000);
 const png=fs.readFileSync(path.join(downloads,downloaded));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(png.readUInt32BE(16),1200);assert.equal(png.readUInt32BE(20),760);
 if(process.env.GROWTH_CARD)fs.copyFileSync(path.join(downloads,downloaded),process.env.GROWTH_CARD);
 await ev('document.querySelector("#modal-logs .modal-close").click();true');assert.equal(await ev('document.getElementById("modal-logs").classList.contains("active")'),false);
 store.switchClass('另一测试班');await delay(2100);assert.equal(await ev('fetch("/api/student/growth-history").then(r=>r.status)'),409);
 console.log('PASS: actual desktop login / growth timeline / existing log tab / 1200x760 PNG download / close modal / cross-class denial');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
 closed=true;try{if(proc)await send('Browser.close');}catch{}if(proc&&proc.exitCode===null){try{proc.kill();}catch{}}
 if(server)await new Promise(r=>server.close(r));store.flushPendingSaves?.();await delay(500);
 for(let i=0;i<5;i++){try{fs.rmSync(tmp,{recursive:true,force:true});break;}catch{await delay(500);}}
});
