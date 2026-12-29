'use strict';
const express=require('express'),crypto=require('crypto'),store=require('../services/data-store');
const {checkStudentCooldown}=require('../services/action-limiter');
const {generate,evaluateMap,PALETTE}=require('../services/adventure-map');
const {summary,recordWin,dateKey,REWARD_COINS}=require('../services/adventure-rewards');
const router=express.Router(),secret=crypto.randomBytes(32);
function sign(raw){return crypto.createHmac('sha256',secret).update(raw).digest('base64url');}
function bind(req){return [String(req.session.trainingClass),String(req.student.id),String(req.student.username),String(req.student.createdAt||'')].join('|');}
function tokenFor(req,region,seed,day){const raw=Buffer.from(JSON.stringify({owner:bind(req),region,seed,day})).toString('base64url');return raw+'.'+sign(raw);}
function verify(req,token,day){
 if(typeof token!=='string'||token.length>1024)throw Error('地图已失效，请换一张。');
 const [raw,sig,...other]=token.split('.');if(!raw||!sig||other.length)throw Error('地图已失效，请换一张。');
 const a=Buffer.from(sig),b=Buffer.from(sign(raw));if(a.length!==b.length||!crypto.timingSafeEqual(a,b))throw Error('地图已失效，请换一张。');
 const data=JSON.parse(Buffer.from(raw,'base64url').toString('utf8'));
 if(data.owner!==bind(req)||data.day!==day)throw Error('地图已失效，请换一张。');
 return data;
}
function petView(p){return {currentSkin:p.currentSkin||'default_cat',accessories:p.accessories||[],colorHue:Number(p.colorHue)||0,level:Number(p.level)||0,isCracked:Boolean(p.isCracked),currentBase:p.currentBase,currentFloater:p.currentFloater,currentAura:p.currentAura,currentPalette:p.currentPalette,currentThemeSkin:p.currentThemeSkin};}
router.use((req,res,next)=>{
 res.set('Cache-Control','no-store');
 if(req.session?.role!=='student'||!req.student)return res.status(401).json({message:'请先登录学生账号。'});
 if(req.session.trainingClass!==String(store.getConfig().className||'')||req.session.username!==req.student.username||req.session.displayName!==req.student.displayName)return res.status(409).json({message:'班级已切换，请重新登录。'});
 const mode=store.getPermissions().currentMode||'class',free=['interactive','break'].includes(mode)||(['class','outfit_create'].includes(mode)&&Boolean(store.getActiveStudentUnlock(req.student.id)));
 if(!free)return res.status(403).json({message:'完成课堂作业并解锁自由活动后，就可以开始探险啦！'});
 if(req.method==='POST'&&!req.is('application/json'))return res.status(415).json({message:'请从探险页面操作。'});
 next();
});
router.get('/',(req,res)=>res.json({success:true,...summary(req.student),pet:petView(req.student.pet||{}),rewardCoins:REWARD_COINS}));
router.post('/map',(req,res)=>{
 const k=bind(req);if(!checkStudentCooldown(k,300,'adventure-map').allowed)return res.status(429).json({message:'慢一点，再试一次。'});
 try{
  const region=summary(req.student).regions.find(r=>r.id===req.body?.region);
  if(!region?.unlocked)return res.status(403).json({message:'先解锁这个区域。'});
  const seed=crypto.randomBytes(12).toString('hex'),day=dateKey(Date.now()),{board}=generate(region.id,seed);
  return res.json({success:true,token:tokenFor(req,region.id,seed,day),region,board,palette:PALETTE,starter:[]});
 }catch(e){return res.status(400).json({message:e.message});}
});
router.post('/check',(req,res)=>{
 const k=bind(req);if(!checkStudentCooldown(k,300,'adventure-check').allowed)return res.status(429).json({message:'慢一点，再试一次。'});
 try{
  const day=dateKey(Date.now()),data=verify(req,req.body?.token,day);
  if(!summary(req.student,day).regions.some(r=>r.id===data.region&&r.unlocked))return res.status(403).json({message:'先解锁这个区域。'});
  const {board}=generate(data.region,data.seed),result=evaluateMap(board,req.body?.program);
  const info=result.passed&&req.body?.submit===true?recordWin(req.student.id,data.seed,data.region,day):{first:false,coinsAdded:0,...summary(req.student,day)};
  return res.json({success:true,...result,...info,submitted:result.passed&&req.body?.submit===true});
 }catch(e){return res.status(400).json({message:e.message});}
});
module.exports=router;
