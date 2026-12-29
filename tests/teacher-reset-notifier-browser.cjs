'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),http=require('http'),{spawn}=require('child_process'),assert=require('assert/strict');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pet-reset-notifier-qa-'));
const ext=path.join(tmp,'extension'),profile=path.join(tmp,'profile');
const root=path.resolve(__dirname,'../tools/teacher-reset-notifier');
let proc,server,closing=false,seq=0,buf='',pending=new Map();
const timeout=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=10000){let end=Date.now()+ms,last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await timeout(200);}throw Error('timeout: '+String(last));}
function send(method,params={},sessionId){return new Promise((resolve,reject)=>{let id=++seq;let timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},10000);pending.set(id,{resolve:v=>{clearTimeout(timer);resolve(v)},reject:e=>{clearTimeout(timer);reject(e)}});proc.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');});}
(async()=>{
  server=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end('<button id="btn-pwd-reset-queue" onclick="document.body.dataset.opened=\'yes\'">审批</button><span id="pwd-reset-badge">0</span>');});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  fs.cpSync(root,ext,{recursive:true});
  const m=JSON.parse(fs.readFileSync(path.join(ext,'manifest.json')));m.content_scripts[0].matches=['http://127.0.0.1/teacher','http://127.0.0.1/teacher/*'];fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify(m));
  for(const f of ['content.js','worker.js']){let p=path.join(ext,f);fs.writeFileSync(p,fs.readFileSync(p,'utf8').replaceAll('http://localhost:3001',base));}
  const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe';
  proc=spawn(chrome,['--headless=new','--remote-debugging-pipe','--enable-unsafe-extension-debugging','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
  proc.stdio[4].on('data',chunk=>{buf+=chunk.toString();let i;while((i=buf.indexOf('\0'))>=0){let msg;try{msg=JSON.parse(buf.slice(0,i))}catch{}buf=buf.slice(i+1);if(msg?.id&&pending.has(msg.id)){let p=pending.get(msg.id);pending.delete(msg.id);if(msg.error)p.reject(Error(JSON.stringify(msg.error)));else p.resolve(msg.result);}}});
  proc.on('exit',()=>{if(!closing)for(const [,p]of pending)p.reject(Error('Chrome exited'));});
  console.log('Chrome',await send('Browser.getVersion'));
  const loaded=await send('Extensions.loadUnpacked',{path:ext});console.log('extension loaded',loaded.id);assert(loaded.id);
  const pageId=(await send('Target.createTarget',{url:base+'/teacher/'})).targetId;const sid=(await send('Target.attachToTarget',{targetId:pageId,flatten:true})).sessionId;
  const evalPage=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sid)).result.value;
  await until(()=>evalPage('!!document.getElementById("pwd-reset-badge")'));
  const workerInfo=await until(async()=>{const t=await send('Target.getTargets');return t.targetInfos.find(x=>x.type==='service_worker'&&x.url.includes(loaded.id));});
  const wid=(await send('Target.attachToTarget',{targetId:workerInfo.targetId,flatten:true})).sessionId;
  const ev=async expression=>{let r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},wid);if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const state=()=>ev('chrome.storage.session.get("state").then(r=>r.state)');
  await until(async()=> (await state())?.count===0);
  await evalPage('document.getElementById("pwd-reset-badge").textContent="3"');
  await until(async()=> (await state())?.count===3);
  const notificationState=await ev('chrome.notifications.getAll()');console.log('actual native notification API state',JSON.stringify(notificationState));
  const permission=await ev('chrome.notifications.getPermissionLevel()');console.log('permission',permission);
  assert.equal(permission,'granted'); assert(Object.hasOwn(notificationState,'pet-reset-pending'),'native notification not registered');
  const tabState=await state();
  assert.equal((await ev('chrome.tabs.sendMessage('+tabState.tab+', {type:"open-reset"})')).opened,true);
  assert.equal(await evalPage('document.body.dataset.opened'),'yes');
  await evalPage('document.getElementById("pwd-reset-badge").textContent="0"');
  await until(async()=> (await state())?.count===0);
  await until(async()=> !Object.hasOwn(await ev('chrome.notifications.getAll()'),'pet-reset-pending'));
  const student=(await send('Target.createTarget',{url:base+'/student/'})).targetId;const ss=(await send('Target.attachToTarget',{targetId:student,flatten:true})).sessionId;await until(async()=> (await send('Runtime.evaluate',{expression:'!!document.getElementById("pwd-reset-badge")',returnByValue:true},ss)).result.value);
  await send('Runtime.evaluate',{expression:'document.getElementById("pwd-reset-badge").textContent="9"',returnByValue:true},ss);await timeout(3000);assert.equal((await state()).count,0);
  console.log('PASS actual browser extension, HTTP teacher badge trigger, native notification API, cleared, student isolation');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{closing=true;if(proc&&!proc.killed){try{await Promise.race([send('Browser.close'),timeout(1000)])}catch{};await timeout(700);if(proc.exitCode===null)proc.kill();}if(server)server.close();for(let i=0;i<5;i++){try{fs.rmSync(tmp,{recursive:true,force:true});break;}catch{await timeout(300);}}console.log('temporary dir removed:',!fs.existsSync(tmp));});
