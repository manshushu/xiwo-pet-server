'use strict';
const express=require('express'),dataStore=require('../../services/data-store');
const {normalizeClassName}=require('../../services/homework-reward-ledger');
const {summarizeGrowth}=require('../../services/student-growth-history');
const router=express.Router();
let memo=null;
function readLogs(className){
    if(!memo||memo.className!==className||Date.now()-memo.at>2000)memo={className,at:Date.now(),logs:dataStore.getLogsByScope('all')};
    return memo.logs;
}
// Explicit session class and personal identity; never accept IDs in query parameters.
function ownHistory(req,res){
    const className=normalizeClassName(dataStore.getConfig().className);
    const session=req.session;
    if(session?.role!=='student'||!session.studentId)return res.status(401).json({success:false,message:'请先登录学生账号'});
    if(!session.trainingClass||normalizeClassName(session.trainingClass)!==className)return res.status(409).json({success:false,message:'班级已切换，请重新登录'});
    const s=dataStore.getStudentById(session.studentId);
    if(!s||s.status==='frozen'||s.username!==session.username||s.displayName!==session.displayName)return res.status(403).json({success:false,message:'请重新登录当前班级'});
    const logs=readLogs(className);
    // A new single-class installation has no switch record; only infer the initial class when there have been no switches anywhere in retained logs.
    const initialClass=logs.some(l=>l.type==='class_switch')?'':className;
    const result=summarizeGrowth({logs,className,student:s,initialClass});
    res.set('Cache-Control','no-store');
    return res.json(req.path==='/logs'?{success:true,logs:result.logs}:{success:true,...result});
}
router.get('/growth-history',ownHistory);
router.get('/logs',ownHistory);
module.exports=router;
