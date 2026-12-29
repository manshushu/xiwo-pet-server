'use strict';
const express=require('express'),store=require('../services/data-store');
const {hasValidTeacherCookie}=require('../services/security-helper');
const {normalizeClassName}=require('../services/homework-reward-ledger');
const {summarizeGrowth}=require('../services/student-growth-history');
const router=express.Router();
const str=v=>typeof v==='string'?v:'';
const ids=v=>Array.isArray(v)?v.filter(x=>typeof x==='string').slice(0,400):[];
function projectPet(p={}){
    const out={};
    for(const k of ['level','exp','coins','fullness','colorHue','generation'])out[k]=Number.isFinite(Number(p[k]))?Number(p[k]):0;
    for(const k of ['currentSkin','currentBackground','currentFrame','currentTitle','currentBase','currentFloater','currentAura','currentPalette','currentThemeSkin'])out[k]=str(p[k]);
    for(const k of ['accessories','unlockedSkins','unlockedAccessories','unlockedBackgrounds','unlockedFrames','unlockedTitles','unlockedBases','unlockedFloaters','unlockedAuras','unlockedPalettes','unlockedThemeSkins','unlockedYardDecor'])out[k]=ids(p[k]);
    out.hasChosenStarter=Boolean(p.hasChosenStarter);out.isCracked=Boolean(p.isCracked);
    out.yardDecor={left:str(p.yardDecor?.left),right:str(p.yardDecor?.right),top:str(p.yardDecor?.top)};
    out.dex=(Array.isArray(p.dex)?p.dex:[]).slice(0,100).map(x=>({skinId:str(x.skinId),generation:Number(x.generation)||1,level:Number(x.level)||10,completedAt:str(x.completedAt)}));
    return out;
}
let cache=null;
router.get('/',(req,res)=>{
    // Keep this middleware ahead of the general localhost teacher shortcut:
    // an authenticated student can never use the teacher preview, even on localhost.
    const role=req.session?.role;
    if(role==='student'||(role!=='teacher'&&!hasValidTeacherCookie(req,store.getTeacherPasswordHash())))return res.status(403).json({success:false,message:'请在教师端登录后查看'});
    const current=store.getConfig().className,requested=String(req.query.className||'');
    if(!requested||normalizeClassName(current)!==normalizeClassName(requested))return res.status(409).json({success:false,message:'当前班级已切换，请返回班级大屏'});
    const id=Number(req.query.id);if(!Number.isSafeInteger(id)||id<=0)return res.status(400).json({success:false,message:'无效学生编号'});
    const roster=store.getAllSafeStudents().map(s=>Number(s.id)).sort((a,b)=>a-b);
    const at=roster.indexOf(id);if(at<0)return res.status(404).json({success:false,message:'当前班级找不到该学生'});
    const student=store.getStudentById(id);if(!student)return res.status(404).json({success:false,message:'学生档案不存在'});
    if(!cache||cache.className!==current||Date.now()-cache.at>2000)cache={className:current,at:Date.now(),logs:store.getLogsByScope('all')};
    const logs=cache.logs,initialClass=logs.some(l=>l.type==='class_switch')?'':current;
    const {logs:ignored,...growth}=summarizeGrowth({logs,className:current,student,initialClass});
    res.set('Cache-Control','no-store');
    res.json({success:true,className:current,previousId:roster[at-1]??null,nextId:roster[at+1]??null,
        student:{id:student.id,username:student.username,displayName:student.displayName,status:student.status,pet:projectPet(student.pet)},growth});
});
module.exports=router;
module.exports.projectPet=projectPet;
