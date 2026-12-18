'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xiwo-core-test-'));
process.env.XIWO_DATA_DIR = tmpDataDir;

const dataStore = require('../src/services/data-store');
const jsonStorage = require('../src/services/json-storage');
const scoreHelper = require('../src/services/score-helper');
const actionLimiter = require('../src/services/action-limiter');
const recoveryHelper = require('../src/services/recovery-helper');

test.after(() => {
    fs.rmSync(tmpDataDir, { recursive: true, force: true });
});

function pickTestStudent(index = 0) {
    const list = dataStore.getAllStudents();
    assert.ok(list.length > index, '测试数据目录应至少初始化默认学生');
    return list[index];
}

test('data-store uses isolated temp directory and writes atomic JSON without leftover .tmp files', () => {
    assert.equal(path.resolve(dataStore.getDataDirectory()), path.resolve(tmpDataDir));

    const stu = pickTestStudent(0);
    const updated = dataStore.updateStudent(stu.id, s => {
        s.pet.nickname = '单元测试宠物';
    });
    assert.equal(updated.pet.nickname, '单元测试宠物');

    dataStore.saveStudents();
    const log = dataStore.addLog('test_event', '写入测试日志', stu.id, stu.displayName, '测试员');
    assert.ok(log && log.id);

    const studentsJson = JSON.parse(fs.readFileSync(path.join(tmpDataDir, 'students.json'), 'utf8'));
    assert.ok(Array.isArray(studentsJson.students) && studentsJson.students.length > 0);
    assert.equal(studentsJson.students.find(s => s.id === stu.id).pet.nickname, '单元测试宠物');

    const leftovers = fs.readdirSync(tmpDataDir).filter(name => name.includes('.tmp.'));
    assert.deepEqual(leftovers, []);

    dataStore.flushPendingSaves();
    const logsJson = JSON.parse(fs.readFileSync(path.join(tmpDataDir, 'logs.json'), 'utf8'));
    assert.ok(Array.isArray(logsJson.logs) && logsJson.logs.some(l => l.id === log.id));
});

test('json-storage cleans up temp files on failure and honors strict boolean option', () => {
    const validFile = path.join(tmpDataDir, 'storage-check.json');
    jsonStorage.writeJsonAtomic(validFile, { ok: true });
    assert.deepEqual(JSON.parse(fs.readFileSync(validFile, 'utf8')), { ok: true });

    const missingParentTarget = path.join(tmpDataDir, 'missing-subdir', 'fail.json');
    assert.throws(() => {
        jsonStorage.writeJsonAtomic(missingParentTarget, { ok: false }, true);
    });
    const leftovers = fs.readdirSync(tmpDataDir).filter(name => name.includes('.tmp.'));
    assert.deepEqual(leftovers, []);
});

test('score-helper handles score-to-coin conversion, hatching, evolution, Lv10 dex, deduction, and batch updates', () => {
    const stu = pickTestStudent(1);
    dataStore.updateStudent(stu.id, s => {
        s.pet.level = 0;
        s.pet.exp = 0;
        s.pet.coins = 0;
        s.pet.fullness = 50;
        s.pet.isCracked = false;
        s.pet.gachaTickets = 0;
        s.pet.dex = [];
        s.pet.currentSkin = 'starter_fire_fox';
        s.pet.generation = 1;
    });

    // Deducting when Lv0 and coins=0 cracks the egg and floors coins at 0
    const deductRes = scoreHelper.applyStudentScoreChange(stu.id, {
        coinsDelta: -2,
        fullnessDelta: -10,
        reason: '测试扣分'
    });
    assert.equal(deductRes.student.pet.coins, 0);
    assert.equal(deductRes.student.pet.isCracked, true);
    assert.equal(deductRes.student.pet.fullness, 40);

    // Adding 3 points => +15 coins, +30 exp => hatches Lv0 -> Lv1, repairs crack, awards 1 gacha ticket
    const hatchRes = scoreHelper.applyStudentScoreChange(stu.id, {
        coinsDelta: 3,
        fullnessDelta: 20,
        reason: '测试孵化'
    });
    assert.equal(hatchRes.coinsDelta, 3 * scoreHelper.SCORE_TO_COIN_RATE);
    assert.equal(hatchRes.leveledUp, true);
    assert.equal(hatchRes.student.pet.level, 1);
    assert.equal(hatchRes.student.pet.exp, 0);
    assert.equal(hatchRes.student.pet.coins, 15);
    assert.equal(hatchRes.student.pet.isCracked, false);
    assert.equal(hatchRes.student.pet.gachaTickets, 1);

    // Evolve all the way to Lv10 and verify dex entry & exp cap
    // Lv1..Lv9 required exp = 100+200+...+900 = 4500 => 450 points
    const maxRes = scoreHelper.applyStudentScoreChange(stu.id, {
        coinsDelta: 450,
        reason: '测试满级入图鉴'
    });
    assert.equal(maxRes.student.pet.level, 10);
    assert.equal(maxRes.student.pet.exp, 0);
    assert.equal(scoreHelper.getEvolutionStage(10), 4);
    assert.equal(maxRes.student.pet.gachaTickets, 10);
    assert.equal(maxRes.student.pet.dex.length, 1);
    assert.equal(maxRes.student.pet.dex[0].skinId, 'starter_fire_fox');

    // Batch update across two students
    const stuA = pickTestStudent(2);
    const stuB = pickTestStudent(3);
    const beforeA = stuA.pet.coins || 0;
    const beforeB = stuB.pet.coins || 0;
    const batch = scoreHelper.applyBatchStudentScoreChange([stuA.id, stuB.id], {
        coinsDelta: 2,
        reason: '全班测试加分'
    });
    assert.equal(batch.count, 2);
    assert.equal(batch.coinsDelta, 2 * scoreHelper.SCORE_TO_COIN_RATE);
    assert.equal(dataStore.getStudentById(stuA.id).pet.coins, beforeA + 10);
    assert.equal(dataStore.getStudentById(stuB.id).pet.coins, beforeB + 10);
});

test('action-limiter enforces per-group cooldowns and middleware bypass rules', async () => {
    const sid = `limiter-stu-${Date.now()}`;

    const first = actionLimiter.checkStudentCooldown(sid, 120, 'feed');
    assert.equal(first.allowed, true);
    assert.equal(first.retryAfterMs, 0);

    const blocked = actionLimiter.checkStudentCooldown(sid, 120, 'feed');
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterMs > 0);

    // Different action group is independent
    const otherGroup = actionLimiter.checkStudentCooldown(sid, 120, 'touch');
    assert.equal(otherGroup.allowed, true);

    await new Promise(resolve => setTimeout(resolve, 140));
    const afterWait = actionLimiter.checkStudentCooldown(sid, 120, 'feed');
    assert.equal(afterWait.allowed, true);

    // Middleware tests
    const mw = actionLimiter.studentActionCooldownMiddleware(500);
    const makeRes = () => {
        const out = { statusCode: 200, body: null };
        return {
            out,
            status(code) { out.statusCode = code; return this; },
            json(payload) { out.body = payload; return this; }
        };
    };

    // GET bypasses cooldown
    let nextCalled = false;
    mw({ method: 'GET', path: '/feed', session: { role: 'student', studentId: sid } }, makeRes(), () => { nextCalled = true; });
    assert.equal(nextCalled, true);

    // /starter/confirm bypasses cooldown
    nextCalled = false;
    mw({ method: 'POST', path: '/starter/confirm', session: { role: 'student', studentId: sid } }, makeRes(), () => { nextCalled = true; });
    assert.equal(nextCalled, true);

    // Rapid POST on /touch triggers 429 on second call
    nextCalled = false;
    const res1 = makeRes();
    mw({ method: 'POST', path: '/touch', session: { role: 'student', studentId: `${sid}-mw` } }, res1, () => { nextCalled = true; });
    assert.equal(nextCalled, true);

    nextCalled = false;
    const res2 = makeRes();
    mw({ method: 'POST', path: '/touch', session: { role: 'student', studentId: `${sid}-mw` } }, res2, () => { nextCalled = true; });
    assert.equal(nextCalled, false);
    assert.equal(res2.out.statusCode, 429);
    assert.equal(res2.out.body.code, 'ACTION_COOLDOWN');
});

test('recovery-helper reverts a feed log once, restores assets, and blocks duplicate revert', () => {
    const stu = pickTestStudent(4);
    dataStore.updateStudent(stu.id, s => {
        s.pet.level = 2;
        s.pet.exp = 50;
        s.pet.coins = 40;
        s.pet.fullness = 75;
    });

    const feedLog = dataStore.addLog(
        'feed',
        '品尝了「能量果」，消耗 10 课堂币，饱腹+20%',
        stu.id,
        stu.displayName,
        stu.displayName,
        { coinsSpent: 10, fullnessGain: 20, expGain: 15 }
    );

    const firstRevert = recoveryHelper.revertSingleLog(feedLog.id, '测试教师');
    assert.equal(firstRevert.success, true);

    const after = dataStore.getStudentById(stu.id);
    assert.equal(after.pet.coins, 50);
    assert.equal(after.pet.fullness, 55);
    assert.equal(after.pet.exp, 35);

    const updatedLog = dataStore.getLogById(feedLog.id);
    assert.equal(updatedLog.reverted, true);

    const duplicateRevert = recoveryHelper.revertSingleLog(feedLog.id, '测试教师');
    assert.equal(duplicateRevert.success, false);
});
