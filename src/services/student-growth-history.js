'use strict';
const {normalizeClassName}=require('./homework-reward-ledger');
const dateKey=(date)=>new Date(date).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
const tiers={homework_reward:1,homework_good_reward:2,homework_excellent_reward:3};
const labels=['','获得作业奖励','作业获评良好','作业获评优秀'];
function semesterRange(now=new Date()){
    const d=dateKey(now),y=Number(d.slice(0,4)),m=Number(d.slice(5,7));
    if(m>=9)return {start:y+'-09-01',end:(y+1)+'-03-01',label:y+'学年第一学期'};
    if(m<3)return {start:(y-1)+'-09-01',end:y+'-03-01',label:(y-1)+'学年第一学期'};
    return {start:y+'-03-01',end:y+'-09-01',label:(y-1)+'学年第二学期'};
}
function scopedLogs(logs,className,student,initialClass=''){
    const target=normalizeClassName(className),own=[],seen=new Set();
    let active=normalizeClassName(initialClass);
    const ordered=[...logs].sort((a,b)=>Date.parse(a.fullTime)-Date.parse(b.fullTime));
    for(const l of ordered){
        if(!l||!Number.isFinite(Date.parse(l.fullTime)))continue;
        if(l.id&&seen.has(l.id))continue;if(l.id)seen.add(l.id);
        if(l.type==='class_switch'){
            const m=String(l.detail||'').match(/切换当前上课班级为「([^」]+)」/);if(m)active=normalizeClassName(m[1]);continue;
        }
        if(Number(l.studentId)!==Number(student.id)||String(l.studentName||'').trim()!==String(student.displayName||'').trim())continue;
        if((normalizeClassName(l.meta?.className)||active)!==target)continue;
        own.push(l);
    }
    return own;
}
function summarizeGrowth({logs,className,student,initialClass='',now=new Date()}){
    const sem=semesterRange(now),inTerm=d=>typeof d==='string'&&d>=sem.start&&d<sem.end&&d<=dateKey(now);
    const own=scopedLogs(logs,className,student,initialClass);const pet=student.pet||{},events=[],homework=new Map();
    let firstAdoption=null;
    for(const l of own){
        const date=dateKey(l.fullTime);
        if(l.type==='starter_choose'&&(!firstAdoption||date<firstAdoption))firstAdoption=date;
        const original=l.meta?.originalRewardType,kind=tiers[original]||tiers[l.type]||0;
        const originalDate=l.meta?.originalDate;
        const d=/^\d{4}-\d{2}-\d{2}$/.test(originalDate||'')?originalDate:date;
        if(kind&&inTerm(d)){
            const prior=homework.get(d)||0;if(kind>prior)homework.set(d,kind);
        }
        if(l.type==='starter_choose'&&inTerm(date))events.push({kind:'adopt',date,title:'领养了宠物伙伴',detail:'成长旅程开始'});
    }
    for(const [date,level] of homework)events.push({kind:'homework',date,title:labels[level],detail:'课堂学习任务获得奖励'});
    let trainingCount=0;
    for(const entry of Object.values(student.trainingCompleted||{})){
        if(!entry?.at||!Number.isFinite(Date.parse(entry.at)))continue;
        const date=dateKey(entry.at);if(!inTerm(date))continue;
        trainingCount++;
        events.push({kind:'training',date,title:'编程挑战：'+String(entry.title||'完成关卡').slice(0,60),detail:'关卡已通过'});
    }
    for(const item of Array.isArray(pet.dex)?pet.dex:[]){
        if(!item?.completedAt||!Number.isFinite(Date.parse(item.completedAt)))continue;
        const date=dateKey(item.completedAt);
        if(inTerm(date))events.push({kind:'evolution',date,title:'宠物达到满级',detail:'已收录图鉴'});
    }
    const level=Math.max(0,Math.min(10,Number(pet.level)||0)),exp=Math.max(0,Number(pet.exp)||0),needed=level===0?30:level<10?level*100:0;
    if(pet.hasChosenStarter)events.push({kind:'current',date:null,title:'当前成长至 Lv.'+level,detail:level===10?'已达到满级':'继续和宠物一起学习'});
    events.sort((a,b)=>a.date===null?-1:b.date===null?1:b.date.localeCompare(a.date));
    const days=firstAdoption?Math.max(1,Math.round((Date.parse(dateKey(now))-Date.parse(firstAdoption))/86400000)+1):null;
    const recentLogs=own.slice(-50).reverse().map(l=>({detail:String(l.detail||''),time:String(l.time||''),date:dateKey(l.fullTime)}));
    return {semester:sem.label,homeworkDays:homework.size,trainingCount,level,exp,needed,days,adopted:Boolean(pet.hasChosenStarter),events:events.slice(0,100),eventCount:events.length,logs:recentLogs};
}
module.exports={semesterRange,scopedLogs,summarizeGrowth};
