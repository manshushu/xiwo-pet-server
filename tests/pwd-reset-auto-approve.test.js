'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const express = require('express');
const session = require('express-session');
const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xiwo-pwd-auto-test-'));
process.env.XIWO_DATA_DIR = tmpDataDir;

const dataStore = require('../src/services/data-store');
const pwdResetQueue = require('../src/services/pwd-reset-queue');
const authRoutes = require('../src/routes/auth');
const teacherRoutes = require('../src/routes/teacher');
const proof = require('../src/services/recovery-device-proof');

function createCookieClient(baseUrl) {
    const cookies = new Map();
    const request = async (method, urlPath, body = null, extraHeaders = {}) => {
        const headers = { ...extraHeaders };
        if (cookies.size) headers.cookie = [...cookies].map(([k,v])=>k+'='+v).join('; ');
        if (body !== null) headers['content-type'] = 'application/json';
        const res = await fetch(baseUrl+urlPath, { method, headers, body: body !== null ? JSON.stringify(body) : undefined });
        const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
        for (const c of setCookies) {
            const pair = c.split(';')[0], i = pair.indexOf('=');
            if (i>0) { const name=pair.slice(0,i), value=pair.slice(i+1); if(value)cookies.set(name,value);else cookies.delete(name); }
        }
        return { status: res.status, json: await res.json().catch(()=>null), cookies:setCookies };
    };
    request.cookies = cookies;
    return request;
}

let server, baseUrl;
test.before(async () => {
    dataStore.setTeacherPassword('teacher-test-pwd');
    const app=express();
    app.use(express.json({limit:'1mb'}));
    app.use(session({secret:'test-pwd-reset-auto-approve-secret',resave:false,saveUninitialized:false}));
    app.use('/api/auth',authRoutes);
    app.use('/api/teacher',teacherRoutes);
    server=http.createServer(app);
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    baseUrl='http://127.0.0.1:'+server.address().port;
});
test.after(async () => {
    pwdResetQueue.clearAll();dataStore.flushPendingSaves();
    await new Promise(resolve=>server.close(resolve));
    fs.rmSync(tmpDataDir,{recursive:true,force:true});
});
test.beforeEach(() => {
    pwdResetQueue.clearAll();
    dataStore.updateConfig({pwdResetAutoApprove:false});
    for(const s of dataStore.getAllStudents()){
        s.boundIp='';s.boundDeviceId='';s.boundUpdatedAt='';s.status='active';delete s.recoveryDeviceProof;
    }
    dataStore.saveStudents();
});

const cls=()=>String(dataStore.getConfig().className||'');
const student=n=>dataStore.getStudentByUsername('s'+String(n).padStart(2,'0'));
function bind(s,deviceId,ip='10.0.0.5'){
    dataStore.recordStudentSeat(s.id,{ip,deviceId,forceUpdate:true});
    const token=crypto.randomBytes(32).toString('hex');
    s.recoveryDeviceProof={hash:crypto.createHash('sha256').update(token).digest('hex'),deviceId,className:cls(),expiresAt:Date.now()+60000};
    dataStore.saveStudents();
    return token;
}
const reset=(s,deviceId,binding,deviceProof='',ip='10.0.0.5')=>pwdResetQueue.submitRequest(s,{ip,deviceId,binding,deviceProof});

test('manual mode never auto-approves; independent proof allows one-click trusted only',()=>{
    const s1=student(1),s2=student(2);const token=bind(s2,'device_s02');
    const a=reset(s1,'device_s01','a'),b=reset(s2,'device_s02','b',token);
    assert.equal(a.status,'pending');assert.equal(b.status,'pending');
    assert.equal(pwdResetQueue.getPendingList().trustedCount,1);
    assert.equal(pwdResetQueue.approveAllTrusted().approvedCount,1);
    assert.equal(pwdResetQueue.getPendingList().totalCount,1);
});

test('shared IP alone never identifies a student, verified unique device ignores IP sharing',()=>{
    dataStore.updateConfig({pwdResetAutoApprove:true});
    const s1=student(1),s2=student(2),s3=student(3);
    const tok=bind(s1,'device_s01');bind(s2,'device_s02');
    const t=dataStore.evaluateSeatTrust(s1.id,{ip:'10.0.0.5',deviceId:'device_s01'});
    assert.equal(t.deviceMatched,true);assert.equal(t.ipConflict,true);assert.equal(t.deviceConflict,false);
    const r=reset(s1,'device_s01','x',tok);
    assert.equal(r.autoApproved,true);assert.ok(r.resetToken);
    const unbound=reset(s3,'device_s03','y');assert.equal(unbound.status,'pending');assert.match(unbound.request.interceptReason,/首次|未验证/);
    const grant=pwdResetQueue.consumeResetToken(s1,r.resetToken,{binding:'x',deviceId:'device_s01',deviceProof:tok});
    assert.equal(grant.valid,true);assert.equal(grant.autoApproved,true);
    const repeat=reset(s1,'device_s01','repeat',tok);assert.equal(repeat.status,'pending');assert.match(repeat.request.interceptReason,/30分钟/);
});

test('copied device ID, shared IP, wrong cookie, expiry, new browser and duplicate device cannot auto-approve',()=>{
    dataStore.updateConfig({pwdResetAutoApprove:true});
    const s1=student(1),s2=student(2),s3=student(3),s4=student(4),s5=student(5),s6=student(6);
    const t1=bind(s1,'device_s01'),t2=bind(s2,'device_s02'),t3=bind(s3,'device_s03'),t4=bind(s4,'device_s04');
    assert.equal(reset(s1,'device_s01','spoof').status,'pending');
    assert.equal(reset(s2,'device_s02','wrong-cookie',t1).status,'pending');
    assert.equal(reset(s3,'new_browse','restore',t3).status,'pending');
    s4.recoveryDeviceProof.expiresAt=Date.now()-1;
    assert.equal(reset(s4,'device_s04','expired',t4).status,'pending');
    const t5=bind(s5,'duplicate_device');bind(s6,'duplicate_device');
    const dup=reset(s5,'duplicate_device','dup',t5);
    assert.equal(dup.status,'pending');assert.match(dup.request.interceptReason,/设备码同时绑定/);
    assert.equal(pwdResetQueue.approveAllTrusted().approvedCount,0);
    assert.equal(proof.verifiedProofHash(s2,t2,'device_s02',cls()+'other'),'');
});
test('reset token is one-time, bound to requester and device, and rechecks proof at completion',()=>{
    dataStore.updateConfig({pwdResetAutoApprove:true});
    const s=student(1),token=bind(s,'unique_device');
    const r=reset(s,'unique_device','owner',token);
    assert.equal(r.autoApproved,true);
    assert.equal(pwdResetQueue.consumeResetToken(s,r.resetToken,{binding:'other',deviceId:'unique_device',deviceProof:token}).valid,false);
    assert.equal(pwdResetQueue.consumeResetToken(s,r.resetToken,{binding:'owner',deviceId:'changed_device',deviceProof:token}).valid,false);
    assert.equal(pwdResetQueue.consumeResetToken(s,r.resetToken,{binding:'owner',deviceId:'unique_device',deviceProof:token}).valid,true);
    assert.equal(pwdResetQueue.consumeResetToken(s,r.resetToken,{binding:'owner',deviceId:'unique_device',deviceProof:token}).valid,false);
    pwdResetQueue.clearAll();
    const again=reset(s,'unique_device','owner',token);
    bind(student(2),'unique_device');
    assert.equal(pwdResetQueue.consumeResetToken(s,again.resetToken,{binding:'owner',deviceId:'unique_device',deviceProof:token}).valid,false);
    s.status='frozen';
    assert.equal(pwdResetQueue.evaluateAutoApproveEligibility(s,dataStore.evaluateSeatTrust(s.id,{deviceId:'unique_device'})).eligible,false);
});

test('authenticated teacher approval enrolls a browser, later self-service resets work behind shared IP; spoofing fails',async()=>{
    const tc=createCookieClient(baseUrl),sc=createCookieClient(baseUrl),attacker=createCookieClient(baseUrl);
    const s=student(1),other=student(2);
    bind(other,'other_device','10.0.0.5');
    const headers={'x-device-id':'device_http_s01','x-forwarded-for':'10.0.0.5'};
    assert.equal((await tc('POST','/api/auth/teacher/login',{password:'teacher-test-pwd'})).status,200);
    assert.equal((await tc('POST','/api/teacher/pwd-reset-requests/auto-approve',{enabled:true})).status,200);
    let r=await sc('POST','/api/auth/student/reset-request',{username:'s01'},headers);
    assert.equal(r.json.status,'pending');assert.equal(r.json.resetToken,undefined);
    assert.equal((await tc('POST','/api/teacher/pwd-reset-requests/approve',{studentId:s.id})).status,200);
    let st=await sc('GET','/api/auth/student/reset-status?username=s01');
    assert.equal(st.json.status,'approved');assert.ok(st.json.resetToken);
    let done=await sc('POST','/api/auth/student/complete-reset',{username:'s01',resetToken:st.json.resetToken,newPassword:'safePwd001'},headers);
    assert.equal(done.status,200);assert.ok(done.cookies.some(c=>c.startsWith(proof.cookieName(cls())+'=')&&/HttpOnly/i.test(c)&&/SameSite=Strict/i.test(c)));
    assert.equal(s.boundDeviceId,'device_http_s01');assert.ok(s.recoveryDeviceProof?.hash);
    const stolen=await attacker('POST','/api/auth/student/reset-request',{username:'s01'},headers);
    assert.equal(stolen.json.status,'pending');assert.equal(stolen.json.resetToken,undefined);
    assert.equal(pwdResetQueue.getPendingList().trustedCount,0);
    pwdResetQueue.rejectOne(s.id);
    r=await sc('POST','/api/auth/student/reset-request',{username:'s01'},headers);
    assert.equal(r.json.autoApproved,true);assert.ok(r.json.resetToken);
    const bad=await attacker('POST','/api/auth/student/complete-reset',{username:'s01',resetToken:r.json.resetToken,newPassword:'badPwd999'},headers);
    assert.equal(bad.status,400);
    done=await sc('POST','/api/auth/student/complete-reset',{username:'s01',resetToken:r.json.resetToken,newPassword:'safePwd002'},headers);
    assert.equal(done.status,200);
    const q=await tc('GET','/api/teacher/pwd-reset-requests');
    assert.equal(q.json.autoApprovedCount,1);assert.equal(q.json.totalCount,0);
    assert.ok(!JSON.stringify(q.json).includes(s.recoveryDeviceProof.hash));
    dataStore.resetStudentPassword(s.id,'teacherResetPwd');
    assert.equal(s.recoveryDeviceProof,undefined);
    pwdResetQueue.clearAll();
    r=await sc('POST','/api/auth/student/reset-request',{username:'s01'},headers);
    assert.equal(r.json.status,'pending');
});

test('successful personal password login on a new seat safely replaces old binding and only that browser is trusted',async()=>{
    dataStore.updateConfig({pwdResetAutoApprove:true});
    const s=student(1);dataStore.resetStudentPassword(s.id,'knownPersonPwd');bind(s,'old_device','10.0.0.9');
    const sc=createCookieClient(baseUrl),before=s.recoveryDeviceProof.hash;
    const h={'x-device-id':'new_verified_device','x-forwarded-for':'10.0.0.5'};
    const login=await sc('POST','/api/auth/student/login',{username:'s01',password:'knownPersonPwd'},h);
    assert.equal(login.status,200);assert.equal(s.boundDeviceId,'new_verified_device');assert.notEqual(s.recoveryDeviceProof.hash,before);
    assert.equal((await sc('POST','/api/auth/student/reset-request',{username:'s01'},h)).json.autoApproved,true);
});
