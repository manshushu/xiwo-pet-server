'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),express=require('express');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'xiwo-teacher-preview-test-'));process.env.XIWO_DATA_DIR=tmp;
const store=require('../src/services/data-store');
const app=express();app.use((req,res,next)=>{const role=req.headers['x-test-role'];req.session=role?{role}:{};next();});
app.use('/api/teacher',require('../src/routes/teacher'));
let server,url;
test.before(async()=>{server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));url='http://127.0.0.1:'+server.address().port;});
test.after(async()=>{await new Promise(r=>server.close(r));store.flushPendingSaves?.();fs.rmSync(tmp,{recursive:true,force:true});});
const req=(cls,id,role)=>fetch(url+'/api/teacher/student-preview?className='+encodeURIComponent(cls)+'&id='+encodeURIComponent(id),{headers:role?{'x-test-role':role}:{}});
test('teacher preview rejects students and anonymous localhost before general teacher shortcut',async()=>{
 const cls=store.getConfig().className;
 assert.equal((await req(cls,1,'student')).status,403);assert.equal((await req(cls,1)).status,403);
});
test('teacher reads only projected student data, actual growth and adjacent IDs; no data writes',async()=>{
 const cls=store.getConfig().className,s=store.getStudentById(1);
 store.updateStudent(1,x=>{x.pet.hasChosenStarter=true;x.pet.level=4;x.pet.coins=27;x.pet.colorHue=123;x.pet.yardDecor={left:'decor_left_plant'};x.trainingCompleted={one:{title:'测试木桥',program:{secret:'PRIVATE_PROGRAM'},at:new Date().toISOString()}}});
 store.addLog('class_switch','切换当前上课班级为「'+cls+'」');
 store.addLog('homework_reward','作业奖励',1,s.displayName,'作业平台',{className:cls});
 store.addLog('homework_excellent_reward','另班作业',1,s.displayName,'作业平台',{className:'不同班'});
 store.flushPendingSaves?.();const before=JSON.stringify(store.getStudentById(1)),a=await req(cls,1,'teacher');assert.equal(a.status,200);const d=await a.json();assert(d.success);assert.equal(d.student.pet.coins,27);assert.equal(d.student.pet.colorHue,123);assert.equal(d.student.pet.yardDecor.left,'decor_left_plant');assert.equal(d.previousId,null);assert.equal(d.nextId,2);assert.equal(d.growth.homeworkDays,1);assert.equal(d.growth.trainingCount,1);assert(!JSON.stringify(d).includes('passwordHash'));assert(!JSON.stringify(d).includes('PRIVATE_PROGRAM'));assert(!Object.hasOwn(d.growth,'logs'));assert.equal(JSON.stringify(store.getStudentById(1)),before);
 const b=await(await req(cls,2,'teacher')).json();assert.equal(b.previousId,1);assert.equal(b.student.id,2);
});
test('wrong class and invalid IDs do not fall through to another class; changing class invalidates old URL',async()=>{
 const cls=store.getConfig().className;assert.equal((await req('错误班级',1,'teacher')).status,409);assert.equal((await req(cls,'NaN','teacher')).status,400);assert.equal((await req(cls,999,'teacher')).status,404);store.switchClass('六年级9班');assert.equal((await req(cls,1,'teacher')).status,409);
});
