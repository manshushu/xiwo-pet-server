'use strict';

const express=require('express');
const store=require('../services/data-store');
const bank=require('../services/training-bank');
const {SERIES,MODES,labels,prepare,evaluate}=require('../services/training-engine');
const {applyTrainingReward,SCORE_TO_COIN_RATE}=require('../services/score-helper');
const {checkStudentCooldown}=require('../services/action-limiter');

const student=express.Router();
const teacher=express.Router();
const bad=(res,e)=>res.status(400).json({success:false,message:e.message});
const fail=(res,e)=>{console.error('[Training]',e);res.status(503).json({success:false,message:'没能保存或读取训练营，请稍后重试。'});};
student.use((req,res,next)=>{
    res.set('Cache-Control','no-store');
    if (!req.student || req.session.role!=='student') return res.status(401).json({message:'请先登录学生账号。'});
    if (req.session.trainingClass!==String(store.getConfig().className||'') || req.session.username!==req.student.username) {
        return res.status(409).json({message:'班级已切换，请重新登录。',code:'TRAINING_CLASS_CHANGED'});
    }
    next();
});
student.get('/',(req,res)=>{
    try {
        const completed=req.student.trainingCompleted||{};
        const entries=bank.all().filter(d=>d.published).map(d=>({
            id:d.id,series:d.series,mode:d.mode,title:d.title,points:d.points,difficulty:bank.difficulty(d),done:Object.hasOwn(completed,d.id)
        }));
        res.json({series:SERIES,modes:MODES,entries,coins:Number(req.student.pet.coins)||0,coinRate:SCORE_TO_COIN_RATE});
    } catch(e) { fail(res,e); }
});
student.get('/:id',(req,res)=>{
    try {
        const d=bank.get(req.params.id);
        if (!d?.published) return res.status(404).json({message:'这道题已下架。'});
        const draftKey=[req.session.trainingClass,req.student.id,req.student.createdAt||'',d.id,d.revision].join(':');
        const prior=req.student.trainingCompleted?.[d.id];
        res.json({...bank.card(d,prepare(d)),done:!!prior,draftKey,prior:prior?.version===d.revision?prior.program:null});
    } catch(e) { fail(res,e); }
});
student.post('/:id/check',(req,res)=>{
    const key=req.session.trainingClass+':'+req.student.id;
    if (!checkStudentCooldown(key,450,'training').allowed) return res.status(429).json({message:'慢一点，再试一次。'});
    try {
        const d=bank.get(req.params.id);
        if (!d?.published) return res.status(404).json({message:'这道题已下架。'});
        if (req.body?.revision!==d.revision) return res.status(409).json({message:'这道题刚更新，重新打开再试。'});
        let result;
        try { result=evaluate(d,prepare(d),req.body); } catch(e) { return bad(res,e); }
        const reward=result.passed?applyTrainingReward(req.student.id,d,{program:result.program,evidence:result.evidence}):null;
        res.json({...result,earned:reward?.earned||0,coinsAdded:reward?.coinsAdded||0,
            coins:reward?.coins??(Number(req.student.pet.coins)||0)});
    } catch (e) { fail(res,e); }
});
teacher.use((req,res,next)=>{
    res.set('Cache-Control','no-store');
    if (req.session.role!=='teacher') return res.status(403).json({message:'请登录教师端。'});
    if (req.method==='POST' && !req.is('application/json')) return res.status(415).json({message:'请从题库页面操作。'});
    next();
});
teacher.get('/',(req,res)=>{
    try { res.json({entries:bank.all(),series:SERIES,modes:MODES,labels}); } catch(e) { fail(res,e); }
});
teacher.get('/work',(req,res)=>{
    const list=store.getAllSafeStudents().flatMap(({id,displayName})=>Object.entries(store.getStudentById(id)?.trainingCompleted||{}).filter(([,r])=>r.program).map(([id,r])=>({
        student:displayName,id,at:r.at,version:r.version,title:r.title,program:r.program,evidence:r.evidence
    })));
    list.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
    res.json({entries:list.slice(0,600)});
});
teacher.post('/preview',(req,res)=>{
    try {
        const {d,spec}=bank.clean(req.body?.draft);
        if (!req.body.answer) return res.json(bank.card(d,spec));
        res.json({...evaluate(d,spec,req.body.answer),preview:true,earned:0,coinsAdded:0});
    } catch(e) { bad(res,e); }
});
teacher.post('/save',(req,res)=>{
    try { res.json({item:bank.save(req.body)}); } catch(e) { if(e.code||e instanceof SyntaxError) fail(res,e); else bad(res,e); }
});

module.exports={student,teacher};
