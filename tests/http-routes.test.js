'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const express = require('express');
const session = require('express-session');

const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xiwo-http-test-'));
process.env.XIWO_DATA_DIR = tmpDataDir;

const dataStore = require('../src/services/data-store');
const authRoutes = require('../src/routes/auth');
const studentRoutes = require('../src/routes/student');
const teacherRoutes = require('../src/routes/teacher');

function createCookieClient(baseUrl) {
    let cookieHeader = '';
    return async function request(method, urlPath, body = null) {
        const headers = {};
        if (cookieHeader) headers.cookie = cookieHeader;
        if (body !== null) headers['content-type'] = 'application/json';
        const res = await fetch(`${baseUrl}${urlPath}`, {
            method,
            headers,
            body: body !== null ? JSON.stringify(body) : undefined
        });
        const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
        if (setCookie.length > 0) {
            cookieHeader = setCookie.map(c => c.split(';')[0]).join('; ');
        }
        const json = await res.json().catch(() => null);
        return { status: res.status, json };
    };
}

let server;
let baseUrl;

test.before(async () => {
    dataStore.setTeacherPassword('teacher-test-pwd');
    dataStore.setMode('interactive');

    const app = express();
    app.use(express.json({ limit: '1mb' }));
    app.use(session({
        secret: 'test-http-routes-secret',
        resave: false,
        saveUninitialized: false
    }));
    app.use('/api/auth', authRoutes);
    app.use('/api/student', studentRoutes);
    app.use('/api/teacher', teacherRoutes);

    await new Promise(resolve => {
        server = http.createServer(app);
        server.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            baseUrl = `http://127.0.0.1:${addr.port}`;
            resolve();
        });
    });
});

test.after(async () => {
    dataStore.flushPendingSaves();
    if (server) {
        await new Promise(resolve => server.close(resolve));
    }
    fs.rmSync(tmpDataDir, { recursive: true, force: true });
});

test('HTTP routes enforce auth, student login, password change, checkin, cooldown, teacher score, feed, and negative-coin guard', async () => {
    const stuClient = createCookieClient(baseUrl);
    const teacherClient = createCookieClient(baseUrl);

    // 1. Unauthenticated access rejected
    const unauth = await stuClient('GET', '/api/student/me');
    assert.equal(unauth.status, 401);

    // 2. Teacher login & verify students list
    const tLogin = await teacherClient('POST', '/api/auth/teacher/login', { password: 'teacher-test-pwd' });
    assert.equal(tLogin.status, 200);
    assert.equal(tLogin.json.success, true);

    const tList = await teacherClient('GET', '/api/teacher/students');
    assert.equal(tList.status, 200);
    assert.ok(Array.isArray(tList.json.students) && tList.json.students.length > 0);
    const targetStudent = tList.json.students[0];

    // 3. Default password '123' is blocked at login (403); non-default password logs in cleanly
    const defaultPwdLogin = await stuClient('POST', '/api/auth/student/login', {
        username: targetStudent.username,
        password: '123'
    });
    assert.equal(defaultPwdLogin.status, 403);

    dataStore.resetStudentPassword(targetStudent.id, 'stu-custom-pwd');
    const sLogin = await stuClient('POST', '/api/auth/student/login', {
        username: targetStudent.username,
        password: 'stu-custom-pwd'
    });
    assert.equal(sLogin.status, 200);
    assert.equal(sLogin.json.success, true);

    // 4. GET /me & POST /checkin
    const meRes = await stuClient('GET', '/api/student/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json.student.id, targetStudent.id);

    const checkinRes = await stuClient('POST', '/api/student/checkin', {});
    assert.equal(checkinRes.status, 200);
    assert.equal(checkinRes.json.success, true);

    // 5. Touch & rapid duplicate touch => 429 ACTION_COOLDOWN
    const touch1 = await stuClient('POST', '/api/student/touch', { part: 'head' });
    assert.equal(touch1.status, 200);
    const touch2 = await stuClient('POST', '/api/student/touch', { part: 'head' });
    assert.equal(touch2.status, 429);
    assert.equal(touch2.json.code, 'ACTION_COOLDOWN');

    // 6. Teacher awards score => student feeds pet => coins deducted & logs recorded
    const scoreRes = await teacherClient('POST', '/api/teacher/score', {
        studentIds: [targetStudent.id],
        coinsDelta: 5,
        fullnessDelta: -20,
        reason: 'HTTP集成测试加分'
    });
    assert.equal(scoreRes.status, 200);
    assert.equal(scoreRes.json.success, true);

    const beforeFeed = await stuClient('GET', '/api/student/me');
    const coinsBeforeFeed = beforeFeed.json.student.pet.coins;
    assert.ok(coinsBeforeFeed >= 25);

    const feedRes = await stuClient('POST', '/api/student/feed', { foodId: 'dried_fish' });
    assert.equal(feedRes.status, 200);
    assert.equal(feedRes.json.success, true);
    assert.ok(feedRes.json.student.pet.coins < coinsBeforeFeed);

    const logsRes = await stuClient('GET', '/api/student/logs');
    assert.equal(logsRes.status, 200);
    assert.ok(Array.isArray(logsRes.json.logs) && logsRes.json.logs.length > 0);

    // 7. Buying expensive skin with insufficient coins fails with 400 and never makes coins negative
    dataStore.updateStudent(targetStudent.id, s => {
        s.pet.coins = 1;
        s.pet.level = 10;
    });
    const buyFail = await stuClient('POST', '/api/student/skin/buy', { skinId: 'cyber_mecha' });
    assert.equal(buyFail.status, 400);
    assert.equal(buyFail.json.success, false);
    assert.equal(dataStore.getStudentById(targetStudent.id).pet.coins, 1);
});
