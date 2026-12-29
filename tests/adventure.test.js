'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),express=require('express');
const {REGIONS,generate,evaluateMap}=require('../src/services/adventure-map');
test('1000 random maps are genuinely solvable within existing Scratch constraints',()=>{
 for(const region of REGIONS){const variants=new Set();for(let i=0;i<200;i++){
  const d=generate(region.id,'seed-'+i);const r=evaluateMap(d.board,d.reference);assert(r.passed);assert.equal(r.count,region.items);assert(r.reached);variants.add(d.board.rows.join('\n'));
 }assert(variants.size>20);}
});
test('valid path required, no fake flags, and malformed program bounded',()=>{
 const {board,reference}=generate('forest','fixture');assert(evaluateMap(board,reference).passed);assert(!evaluateMap(board,[{op:'right'}]).passed);assert.throws(()=>evaluateMap(board,[{op:'fake'}]));assert.throws(()=>evaluateMap(board,Array(25).fill({op:'move'})));
});
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'xiwo-adventure-test-'));process.env.XIWO_DATA_DIR=tmp;
const store=require('../src/services/data-store'),{recordWin,summary}=require('../src/services/adventure-rewards');
let server,base;
test.before(async()=>{store.switchClass('六年级1班');store.setMode('interactive');const app=express();app.use(express.json());app.use((req,res,next)=>{const id=Number(req.headers['x-id']||1),s=store.getStudentById(id);req.session={role:req.headers['x-role']||'student',studentId:id,trainingClass:req.headers['x-class']||store.getConfig().className,username:s?.username,displayName:s?.displayName};req.student=s;next();});app.use('/adventure',require('../src/routes/adventure'));server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));base='http://127.0.0.1:'+server.address().port+'/adventure';});
test.after(async()=>{await new Promise(r=>server.close(r));store.flushPendingSaves?.();fs.rmSync(tmp,{recursive:true,force:true});});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const req=async(route,body,headers={})=>{const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{'content-type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,...await r.json()};};
function referenceFromToken(token){const p=JSON.parse(Buffer.from(token.split('.')[0],'base64url').toString('utf8'));return generate(p.region,p.seed).reference;}
test('daily reward and progress are atomic, scoped to a class, no training records touched',()=>{
 const s=store.getStudentById(2),before=s.pet.coins,training=JSON.stringify(s.trainingCompleted||{});
 let r=recordWin(2,'day1map','home','2026-12-20');assert.equal(r.coinsAdded,15);assert.equal(r.wins,1);
 r=recordWin(2,'day1map','home','2026-12-20');assert.equal(r.coinsAdded,0);assert.equal(r.wins,1);
 r=recordWin(2,'day1map2','home','2026-12-20');assert.equal(r.coinsAdded,0);assert.equal(r.wins,2);assert(r.regions[1].unlocked);
 r=recordWin(2,'day2map','forest','2026-12-21');assert.equal(r.coinsAdded,15);assert.equal(r.coins,before+30);assert.equal(JSON.stringify(store.getStudentById(2).trainingCompleted||{}),training);
 store.switchClass('六年级2班');r=recordWin(2,'day2map','home','2026-12-21');assert.equal(r.coinsAdded,15);assert.equal(r.wins,1);store.switchClass('六年级1班');assert.equal(summary(store.getStudentById(2),'2026-12-21').wins,3);
});
test('HTTP validates classroom mode, signed owner token, replay, unlock and submit separately',async()=>{
 assert.equal((await req('/',undefined,{'x-role':'teacher'})).status,401);
 store.setMode('class');assert.equal((await req('/')).status,403);store.setMode('interactive');
 assert.equal((await req('/',undefined,{'x-class':'different-class'})).status,409);
 let r=await req('/');const initial=r.coins;assert.equal(r.wins,0);
 assert.equal((await req('/map',{region:'space'})).status,403);await delay(320);
 const a=await req('/map',{region:'home'});assert.equal(a.status,200);assert(a.token);assert(!a.reference);const program=referenceFromToken(a.token);
 let c=await req('/check',{token:a.token,program});assert(c.passed);assert.equal(c.coins,initial);assert.equal(c.wins,0);await delay(320);
 c=await req('/check',{token:a.token,program,submit:true});assert(c.passed);assert(c.submitted);assert.equal(c.coinsAdded,15);assert.equal(c.coins,initial+15);assert.equal(c.wins,1);const persisted=JSON.parse(fs.readFileSync(path.join(tmp,'students.json'),'utf8')).students.find(s=>s.id===1);assert.equal(persisted.pet.coins,initial+15);assert.equal(persisted.adventureState.wins,1);assert(!Object.hasOwn(store.getSafeStudentById(1),"adventureState"));await delay(320);
 c=await req('/check',{token:a.token,program,submit:true});assert.equal(c.coinsAdded,0);assert.equal(c.wins,1);await delay(320);
 assert.equal((await req('/check',{token:a.token+'x',program,submit:true})).status,400);
 assert.equal((await req('/check',{token:a.token,program,submit:true},{'x-id':'3'})).status,400);await delay(320);
 const b=await req('/map',{region:'home'});await delay(320);c=await req('/check',{token:b.token,program:referenceFromToken(b.token),submit:true});assert.equal(c.coinsAdded,0);assert.equal(c.wins,2);assert(c.regions[1].unlocked);
 store.switchClass('六年级2班');assert.equal((await req('/check',{token:a.token,program,submit:true})).status,400);store.switchClass('六年级1班');assert.equal(summary(store.getStudentById(1)).coins,initial+15);
});
