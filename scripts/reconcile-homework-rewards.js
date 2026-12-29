'use strict';
// Read-only reconciliation plan; writes only to a separately supplied staging data directory.
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto');
const {normalizeClassName}=require('../src/services/homework-reward-ledger');
const TYPES=['homework_reward','homework_good_reward','homework_excellent_reward'];
const rank={passed:1,good:2,excellent:3};
const values={passed:10,good:15,excellent:25};
const name=s=>String(s||'').replace(/^\d+号\s*/,'').trim();
const day=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
const time=t=>Date.parse(String(t).replace(' ','T')+'+08:00');
const key=(d,c,id)=>JSON.stringify([d,normalizeClassName(c),Number(id)]);
function plan({logs,rows,classes,start='2026-12-14',today}){
  const byKey=new Map(),otherByDayId=new Map(),unknown=new Set(),receipts=new Set(),events=[];
  let current='';
  for(const l of [...logs].sort((a,b)=>Date.parse(a.fullTime)-Date.parse(b.fullTime))){
    const t=Date.parse(l.fullTime);if(!Number.isFinite(t))continue;
    if(l.type==='class_switch'){const m=String(l.detail||'').match(/切换当前上课班级为「([^」]+)」/);if(m){current=normalizeClassName(m[1]);events.push([t,current]);}continue;}
    if(l.meta?.compensationKey)receipts.add(l.meta.compensationKey);
    if(!TYPES.includes(l.type)||!l.studentId)continue;
    const d=day(t),c=normalizeClassName(l.meta?.className)||current,id=Number(l.studentId),di=d+'|'+id;
    const s=classes.get(c)?.students.find(s=>Number(s.id)===id);
    const m=String(l.detail||'').match(/([+]\d+)币/),coins=Number(m?.[1]);
    if(!s||!name(l.studentName)||name(l.studentName)!==name(s.displayName)||!Number.isFinite(coins)){unknown.add(di);continue;}
    const k=key(d,c,id),record={type:l.type,t,c,coins};
    if(!byKey.has(k))byKey.set(k,[]);byKey.get(k).push(record);
    if(!otherByDayId.has(di))otherByDayId.set(di,[]);otherByDayId.get(di).push(record);
  }
  const candidates=new Map();let ignored=0;
  for(const r of rows){
    if(!rank[r.check_status]||!r.checked_at)continue;
    const t=time(r.checked_at),d=String(r.checked_at).slice(0,10),c=normalizeClassName(r.class_name),id=Number(r.student_no),k=key(d,c,id);
    if(!Number.isFinite(t)||d<start||d>today)continue;
    const s=classes.get(c)?.students.find(s=>Number(s.id)===id);
    const active=events.findLast(e=>e[0]<=t)?.[1];
    if(!s?.pet||s.status==='frozen'||name(s.displayName)!==name(r.student_name)||active!==c){ignored++;continue;}
    const old=candidates.get(k);
    if(!old||rank[r.check_status]>rank[old.status]||(rank[r.check_status]===rank[old.status]&&t<old.t))candidates.set(k,{k,d,c,id,t,status:r.check_status});
  }
  const grants=[];let ambiguous=0,unproven=0;
  for(const x of candidates.values()){
    if(receipts.has(x.k))continue;
    const di=x.d+'|'+x.id,own=byKey.get(x.k)||[];
    if(unknown.has(di)){ambiguous++;continue;}
    const paid=own.reduce((sum,l)=>sum+l.coins,0),due=values[x.status]-paid;
    if(due<=0)continue;
    // Only make good rewards demonstrably suppressed by same-number records
    // in another class before the actual grade was assigned.
    const other=(otherByDayId.get(di)||[]).filter(l=>l.c!==x.c&&l.t<=x.t+999);
    if(!other.length){unproven++;continue;}
    const has=type=>own.some(l=>l.type===type), blocked=type=>other.some(l=>l.type===type);
    const parts=[];
    if(!has(TYPES[0])&&blocked(TYPES[0])) parts.push({type:TYPES[0],coins:10});
    if(x.status==='good'&&!has(TYPES[1])&&!has(TYPES[2])&&(blocked(TYPES[1])||blocked(TYPES[2])))parts.push({type:TYPES[1],coins:5});
    if(x.status==='excellent'&&!has(TYPES[2])&&blocked(TYPES[2]))parts.push({type:TYPES[2],coins:has(TYPES[1])?10:15});
    if(x.status==='excellent'&&has(TYPES[2])&&!has(TYPES[1])&&blocked(TYPES[1])&&own.filter(l=>l.type===TYPES[2]).reduce((n,l)=>n+l.coins,0)===10)parts.push({type:'homework_reward_compensation',coins:5});
    // Do not award an unsupported component, or exceed the normal daily entitlement.
    const coins=parts.reduce((n,l)=>n+l.coins,0);
    if(!coins||coins>due){unproven++;continue;}
    grants.push({...x,parts,coins,paid});
  }
  return {grants,ignored,ambiguous,unproven,candidates:candidates.size};
}
function read(file){return JSON.parse(fs.readFileSync(file,'utf8'));}
function load(data,dbPath){
 const {DatabaseSync}=require('node:sqlite');
 const db=new DatabaseSync(dbPath,{readOnly:true});
 const sql=t=>"SELECT class_name,student_no,student_name,checked_at,check_status FROM "+t+" WHERE check_status IN ('passed','good','excellent') AND checked_at IS NOT NULL";
 const rows=[...db.prepare(sql('submissions')).all(),...db.prepare(sql('classroom_attempts')).all()];db.close();
 const classes=new Map(),config=read(path.join(data,'config.json')),active=normalizeClassName(config.className);
 for(const f of fs.readdirSync(path.join(data,'classes')).filter(f=>f.endsWith('.json'))){const doc=read(path.join(data,'classes',f));classes.set(normalizeClassName(doc.className),{...doc,file:f});}
 const live=read(path.join(data,'students.json'));
 assert.deepEqual(classes.get(active).students,live.students,'active class snapshot differs');
 const archive=path.join(data,'logs_archive'),logDoc=read(path.join(data,'logs.json'));
 const allLogs=[...(logDoc.logs||logDoc)];
 for(const f of fs.readdirSync(archive).filter(f=>/^\d{4}-\d\d\.json$/.test(f))){const doc=read(path.join(archive,f));allLogs.push(...(doc.logs||doc));}
 const logs=[...new Map(allLogs.map(l=>[l.id,l])).values()];
 return {rows,classes,config,active,live,logDoc,logs};
}
function summarize(p){const byDate={},byClass={};for(const g of p.grants){byDate[g.d]=(byDate[g.d]||0)+1;byClass[g.c]=(byClass[g.c]||0)+1;}
 return {entries:p.grants.length,students:new Set(p.grants.map(g=>g.c+'|'+g.id)).size,coins:p.grants.reduce((n,g)=>n+g.coins,0),byDate,byClass,ignored:p.ignored,ambiguous:p.ambiguous,unproven:p.unproven,candidates:p.candidates};}
function main(){
 const [mode,data,dbPath]=process.argv.slice(2);assert(['--plan','--apply-stage'].includes(mode)&&data&&dbPath);
 const snapshot=load(data,dbPath),today=day(Date.now()),p=plan({...snapshot,today});
 console.log(JSON.stringify(summarize(p)));
 if(mode==='--plan')return;
 // Never run against the production path. The caller snapshots while service is stopped.
 assert(path.basename(path.resolve(data))==='staged-data','apply requires staged-data directory');
 assert(path.basename(path.dirname(path.resolve(data))).startsWith('pet-reward-repair-'),'apply requires dedicated repair staging directory');
 process.env.XIWO_DATA_DIR=data;
 const {recordPeriodGrowth,addPetExpWithEvolution}=require('../src/services/score-helper');
 const {getCurrentPeriodKey}=require('../src/services/ranking-helper');
 const {writeJsonAtomic}=require('../src/services/json-storage');
 const period=getCurrentPeriodKey(snapshot.config),changed=new Set(),fresh=[];
 for(const g of p.grants){
   const doc=snapshot.classes.get(g.c),s=doc.students.find(s=>Number(s.id)===g.id);
   const pet=s.pet;pet.coins=(Number(pet.coins)||0)+g.coins;pet.isCracked=false;
   recordPeriodGrowth(pet,g.coins,period);addPetExpWithEvolution(pet,g.coins*2);
   changed.add(g.c);
   for(const part of g.parts){
     const now=new Date(),type=g.d===today?part.type:'homework_reward_compensation';
     fresh.push({id:'reward_repair_'+crypto.randomUUID(),time:now.toLocaleTimeString('zh-CN',{hour12:false}),fullTime:now.toISOString(),type,detail:'跨班作业奖励补发（'+g.d+'，+'+part.coins+'币，+'+part.coins*2+'经验）',studentId:g.id,studentName:s.displayName,operator:'系统补发',meta:{className:doc.className,originalDate:g.d,compensationKey:g.k,originalRewardType:part.type}});
   }
 }
 for(const c of changed){const {file,...doc}=snapshot.classes.get(c);writeJsonAtomic(path.join(data,'classes',file),doc,{strict:true});if(c===snapshot.active)writeJsonAtomic(path.join(data,'students.json'),{...snapshot.live,students:doc.students},{strict:true});}
 const activeLogs=snapshot.logDoc.logs||snapshot.logDoc;
 if(fresh.length)writeJsonAtomic(path.join(data,'logs.json'),Array.isArray(snapshot.logDoc)?[...fresh.reverse(),...activeLogs]:{...snapshot.logDoc,logs:[...fresh.reverse(),...activeLogs]},{strict:true});
 const again=plan({...load(data,dbPath),today});assert.equal(again.grants.length,0,'second reconciliation must be idempotent');
 console.log(JSON.stringify({changedClasses:changed.size,logs:fresh.length,repeat:again.grants.length}));
}
if(require.main===module)main();
module.exports={plan,summarize};
