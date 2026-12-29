'use strict';
const store=require('./data-store'),broadcaster=require('../ws/broadcaster');
const {recordPeriodGrowth,addPetExpWithEvolution,broadcastPetLevelUpIfNeeded}=require('./score-helper');
const {getCurrentPeriodKey}=require('./ranking-helper');
const {REGIONS}=require('./adventure-map');
const REWARD_COINS=15,DAILY_PROGRESS_LIMIT=128;
const dateKey=now=>new Date(now).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
function readState(student,day=dateKey(Date.now())){
 const s=student.adventureState||{};
 return {wins:Math.max(0,Number(s.wins)||0),rewardDay:String(s.rewardDay||''),day,solved:s.day===day&&Array.isArray(s.solved)?s.solved.filter(x=>typeof x==='string').slice(0,DAILY_PROGRESS_LIMIT):[]};
}
function summary(student,day=dateKey(Date.now())){
 const s=readState(student,day);
 return {wins:s.wins,claimed:s.rewardDay===day,regions:REGIONS.map(r=>({...r,unlocked:s.wins>=r.threshold})),coins:Number(student.pet?.coins)||0};
}
function recordWin(studentId,mapId,regionId,day=dateKey(Date.now())){
 let award=0,first=false,evolution=null;const period=getCurrentPeriodKey(store.getConfig());
 const result=store.commitAdventureMutation(studentId,student=>{
   const state=readState(student,day);
   if(state.solved.includes(mapId)||state.solved.length>=DAILY_PROGRESS_LIMIT)return false;
   first=true;state.solved.push(mapId);state.wins++;
   if(state.rewardDay!==day){state.rewardDay=day;award=REWARD_COINS;const pet=student.pet;pet.coins=(Number(pet.coins)||0)+award;pet.isCracked=false;recordPeriodGrowth(pet,award,period);evolution=addPetExpWithEvolution(pet,award*2);}
   student.adventureState=state;return true;
 });
 if(!result)throw Error('学生档案不存在。');
 if(first){
   const cls=store.getConfig().className;
   store.addLog(award?'adventure_reward':'adventure_win','宠物探险通关：'+(REGIONS.find(r=>r.id===regionId)?.title||'随机路线')+(award?'（+'+award+'币）':''),result.id,result.displayName,'宠物探险',{className:cls,regionId,day,mapId});
   if(award){broadcastPetLevelUpIfNeeded(result,evolution);broadcaster.broadcastScoreUpdate(result,'宠物探险今日首胜',award,0,'training');}
 }
 return {first,coinsAdded:award,...summary(result,day)};
}
module.exports={REWARD_COINS,readState,summary,recordWin,dateKey};
