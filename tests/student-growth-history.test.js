'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),express=require('express');
const {scopedLogs,summarizeGrowth,semesterRange}=require('../src/services/student-growth-history');
const t=(day,hour='08')=>'2026-12-'+day+'T'+hour+':00:00+08:00';
const sw=(c,day,hour)=>({type:'class_switch',detail:'切换当前上课班级为「'+c+'」',fullTime:t(day,hour)});
const make=(n,type,day,hour,meta={})=>({studentId:1,studentName:n,type,detail:'test',fullTime:t(day,hour),meta});
const A='六年级1班',B='六年级2班',student={id:1,username:'s01',displayName:'01号 同名',pet:{hasChosenStarter:true,level:4,exp:220,dex:[]},trainingCompleted:{a:{title:'木桥',at:t('20'),program:{secret:'DO_NOT_RETURN'},points:2}}};
test('semester boundaries and class-scoped same-name records',()=>{
 assert.equal(semesterRange(new Date('2027-01-01T08:00:00+08:00')).label,'2026学年第一学期');
 assert.equal(semesterRange(new Date('2027-03-01T08:00:00+08:00')).label,'2026学年第二学期');
 const logs=[make(student.displayName,'homework_reward','14','07'),sw(A,'14','08'),make(student.displayName,'homework_reward','14','09'),sw(B,'14','10'),make(student.displayName,'homework_good_reward','14','11'),make(student.displayName,'homework_excellent_reward','23','12',{className:A,originalDate:'2026-12-14',originalRewardType:'homework_excellent_reward'}),make('其他同学','homework_reward','23','13',{className:A})];
 const a=summarizeGrowth({logs,className:A,student,now:new Date(t('23','18'))});
 assert.equal(a.homeworkDays,1);assert.equal(a.trainingCount,1);assert.equal(a.level,4);assert.equal(a.days,null);assert.equal(a.logs.length,2);assert(a.events.some(e=>e.title==='作业获评优秀'&&e.date==='2026-12-14'));assert(!JSON.stringify(a).includes('DO_NOT_RETURN'));
 const b=summarizeGrowth({logs,className:B,student,now:new Date(t('23','18'))});assert.equal(b.logs.length,1);assert(b.events.some(e=>e.title==='作业获评良好'));
});
test('dedup compensation and preserve no invented historical evolution date',()=>{
 const logs=[sw(A,'17','08'),make(student.displayName,'starter_choose','17','09'),make(student.displayName,'homework_reward','17','10'),make(student.displayName,'homework_reward_compensation','23','12',{className:A,originalDate:'2026-12-17',originalRewardType:'homework_good_reward'})];
 const a=summarizeGrowth({logs,className:A,student,now:new Date(t('23','18'))});
 assert.equal(a.homeworkDays,1);assert.equal(a.days,7);assert.equal(a.events.find(e=>e.kind==='current').date,null);assert.equal(a.events.filter(e=>e.kind==='homework').length,1);
});
test('empty records are zero, not fabricated; exact class and name required',()=>{
 const s={id:1,displayName:'01号 同名',pet:{level:0},trainingCompleted:{}};
 const res=summarizeGrowth({logs:[make(s.displayName,'homework_reward','20','08')],className:A,student:s,now:new Date(t('23','18'))});
 assert.equal(res.events.length,0);assert.equal(res.homeworkDays,0);assert.equal(res.needed,30);assert.equal(res.trainingCount,0);
 assert.equal(scopedLogs([sw(A,'20','08'),make('其他人','homework_reward','20','09')],A,s).length,0);
});
test('HTTP session class and identity enforced; no arbitrary student query; legacy log view scoped',async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'xiwo-growth-test-'));process.env.XIWO_DATA_DIR=tmp;
 const store=require('../src/services/data-store');const cls=store.getConfig().className;const self=store.getStudentById(1);
 store.addLog('class_switch','切换当前上课班级为「'+cls+'」');
 store.addLog('homework_reward','my reward',1,self.displayName,'作业平台',{className:cls});
 store.addLog('homework_reward','other class reward',1,self.displayName,'作业平台',{className:B});
 const app=express();app.use((req,res,next)=>{req.session=req.headers['x-test-user']==='none'?{}:{role:'student',studentId:1,trainingClass:req.headers['x-test-user']==='wrong'?B:cls,username:self.username,displayName:self.displayName};next();});app.use(require('../src/routes/student/growth-history'));const server=app.listen(0,'127.0.0.1');
 try{
  await new Promise(r=>server.once('listening',r));const u='http://127.0.0.1:'+server.address().port;
  assert.equal((await fetch(u+'/growth-history',{headers:{'x-test-user':'none'}})).status,401);
  assert.equal((await fetch(u+'/growth-history',{headers:{'x-test-user':'wrong'}})).status,409);
  const a=await(await fetch(u+'/growth-history?studentId=2')).json();assert(a.success);assert.equal(a.logs.length,1);assert.equal(a.logs[0].detail,'my reward');
  const b=await(await fetch(u+'/logs')).json();assert.equal(b.logs.length,1);assert(!JSON.stringify(b).includes('other class'));
 }finally{await new Promise(r=>server.close(r));store.flushPendingSaves?.();fs.rmSync(tmp,{recursive:true,force:true});}
});
