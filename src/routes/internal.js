const express = require('express');
const router = express.Router();
const dataStore = require('../services/data-store');
const broadcaster = require('../ws/broadcaster');
const { applyStudentScoreChange } = require('../services/score-helper');
const { createHomeworkRewardLedger, normalizeClassName } = require('../services/homework-reward-ledger');
const rewardLedger = createHomeworkRewardLedger(dataStore);

// 仅允许本机回环地址调用内部联动接口，防止局域网学生机伪造发奖
function requireLocalhost(req, res, next) {
    const ip = req.ip || req.connection?.remoteAddress || '';
    if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') {
        return next();
    }
    return res.status(403).json({ success: false, message: '内部接口仅允许本机调用' });
}

function hasHomeworkLogToday(studentId, logType) {
    const student = dataStore.getStudentById(studentId);
    return rewardLedger.has(dataStore.getConfig().className, student, logType);
}
function hasHomeworkRewardToday(studentId) {
    return hasHomeworkLogToday(studentId, 'homework_reward');
}
function hasHomeworkGoodRewardToday(studentId) {
    return hasHomeworkLogToday(studentId, 'homework_good_reward');
}
function hasHomeworkExcellentRewardToday(studentId) {
    return hasHomeworkLogToday(studentId, 'homework_excellent_reward');
}
function grantHomeworkReward(studentId, options) {
    const className = dataStore.getConfig().className;
    const result = applyStudentScoreChange(studentId, {...options, logMeta:{className}});
    if (result?.student) rewardLedger.record(className, result.student, options.logType);
    return result;
}

function resolveCurrentClassStudent(className, studentNo) {
    const numNo = parseInt(studentNo, 10);
    if (!className || !numNo || Number.isNaN(numNo) || numNo <= 0) {
        return { errorStatus: 400, errorMessage: '缺少有效的 className 或 studentNo' };
    }

    const currentClassName = dataStore.getConfig().className;
    if (normalizeClassName(className) !== normalizeClassName(currentClassName)) {
        return { reason: 'class_mismatch', currentClassName };
    }

    const username = `s${String(numNo).padStart(2, '0')}`;
    const student = dataStore.getStudentByUsername(username);
    if (!student) {
        return { reason: 'student_not_found', username };
    }

    if (student.status === 'frozen') {
        return { reason: 'student_frozen', username };
    }

    return { student, username, numNo };
}

router.use(requireLocalhost);

// Successful exam submission permits activity only; never grant coins or homework grade.
router.post('/exam-submitted', (req, res) => {
    const { className, studentNo } = req.body || {};
    const resolved = resolveCurrentClassStudent(className, studentNo);
    if (resolved.errorStatus) return res.status(resolved.errorStatus).json({ success: false, message: resolved.errorMessage });
    if (resolved.reason) return res.json({ success: true, applied: false, ...resolved });
    const { student } = resolved;
    const existing = dataStore.getActiveStudentUnlock(student.id);
    if (existing) return res.json({ success: true, applied: true, unlocked: true, alreadyUnlocked: true });
    const unlock = dataStore.grantStudentUnlock(student.id, { reason: '考试已交卷', source: 'exam_submission', updateHomeworkState: false });
    broadcaster.sendToStudent(student.id, 'personal_unlock_update', { unlocked: true, unlock, source: 'exam_submission', message: '考试已交卷，小宠物已开放自由活动！' });
    broadcaster.broadcastToTeachers('homework_unlock_update', { studentId: student.id, displayName: student.displayName, unlock });
    return res.json({ success: true, applied: true, unlocked: true });
});

// 作业收发平台提交成功后的自动发奖接口（兼容旧版调用）
router.post('/homework-reward', (req, res) => {
    const { className, studentNo, isUpdate = false } = req.body || {};
    if (Boolean(isUpdate)) {
        return res.json({
            success: true,
            rewarded: false,
            reason: 'duplicate_update'
        });
    }

    const resolved = resolveCurrentClassStudent(className, studentNo);
    if (resolved.errorStatus) {
        return res.status(resolved.errorStatus).json({ success: false, message: resolved.errorMessage });
    }
    if (resolved.reason) {
        return res.json({
            success: true,
            rewarded: false,
            ...resolved
        });
    }

    const { student, username } = resolved;
    if (hasHomeworkRewardToday(student.id)) {
        return res.json({
            success: true,
            rewarded: false,
            reason: 'already_rewarded_today',
            username
        });
    }

    const coinsReward = 2;
    const result = grantHomeworkReward(student.id, {
        coinsDelta: coinsReward,
        fullnessDelta: 0,
        reason: '课堂作业提交奖励',
        logType: 'homework_reward',
        operator: '作业平台',
        source: 'homework'
    });

    return res.json({
        success: true,
        rewarded: true,
        username,
        displayName: student.displayName,
        coinsDelta: result?.coinsDelta ?? coinsReward,
        leveledUp: Boolean(result?.leveledUp),
        pet: result?.student?.pet || null
    });
});

// 作业检查状态同步接口（支持合格/良好/优秀自动解锁与梯度奖励，以及打回收回权限）
router.post('/homework-status', (req, res) => {
    const {
        className,
        studentNo,
        status,
        feedback = '',
        source = 'auto',
        unlockFreeActivity = true
    } = req.body || {};

    const validStatuses = ['passed', 'good', 'excellent', 'rejected'];
    if (!validStatuses.includes(status)) {
        return res.status(400).json({ success: false, message: '无效的作业状态 status，仅支持 passed / good / excellent / rejected' });
    }

    const resolved = resolveCurrentClassStudent(className, studentNo);
    if (resolved.errorStatus) {
        return res.status(resolved.errorStatus).json({ success: false, message: resolved.errorMessage });
    }
    if (resolved.reason) {
        return res.json({
            success: true,
            applied: false,
            ...resolved
        });
    }

    const { student, username } = resolved;
    const cleanFeedback = String(feedback || '').trim();
    const shouldUnlock = Boolean(unlockFreeActivity);

    if (status === 'passed') {
        let unlockRecord = null;
        if (shouldUnlock) {
            unlockRecord = dataStore.grantStudentUnlock(student.id, {
                level: 'passed',
                reason: cleanFeedback || '作业检查合格',
                source
            });
        }

        let coinsAdded = 0;
        let latestPet = student.pet;
        if (!hasHomeworkRewardToday(student.id)) {
            const rewardRes = grantHomeworkReward(student.id, {
                coinsDelta: 2,
                fullnessDelta: 0,
                reason: '课堂作业检查合格奖励',
                logType: 'homework_reward',
                operator: '作业平台',
                source: 'homework'
            });
            coinsAdded = rewardRes?.coinsDelta ?? 10;
            latestPet = rewardRes?.student?.pet || latestPet;
        }

        if (shouldUnlock) {
            broadcaster.sendToStudent(student.id, 'personal_unlock_update', {
                unlocked: true,
                level: 'passed',
                unlock: unlockRecord,
                feedback: cleanFeedback,
                message: '🎉 作业检查合格！小宠物已开放自由活动！'
            });
            broadcaster.broadcastToTeachers('homework_unlock_update', {
                studentId: student.id,
                displayName: student.displayName,
                unlock: unlockRecord
            });
        }

        return res.json({
            success: true,
            applied: true,
            status: 'passed',
            username,
            displayName: student.displayName,
            unlocked: shouldUnlock,
            coinsAdded,
            unlock: unlockRecord,
            pet: latestPet
        });
    }

    if (status === 'good') {
        let unlockRecord = null;
        if (shouldUnlock) {
            unlockRecord = dataStore.grantStudentUnlock(student.id, {
                level: 'good',
                reason: cleanFeedback || '作业检查良好',
                source
            });
        }

        let coinsAdded = 0;
        let latestPet = student.pet;
        if (!hasHomeworkRewardToday(student.id)) {
            const baseRes = grantHomeworkReward(student.id, {
                coinsDelta: 2,
                fullnessDelta: 0,
                reason: '课堂作业检查合格奖励',
                logType: 'homework_reward',
                operator: '作业平台',
                source: 'homework'
            });
            coinsAdded += baseRes?.coinsDelta ?? 10;
            latestPet = baseRes?.student?.pet || latestPet;
        }
        if (!hasHomeworkGoodRewardToday(student.id) && !hasHomeworkExcellentRewardToday(student.id)) {
            const goodRes = grantHomeworkReward(student.id, {
                coinsDelta: 1,
                fullnessDelta: 0,
                reason: '课堂作业良好奖励',
                logType: 'homework_good_reward',
                operator: '作业平台',
                source: 'homework'
            });
            coinsAdded += goodRes?.coinsDelta ?? 5;
            latestPet = goodRes?.student?.pet || latestPet;
        }

        if (shouldUnlock) {
            broadcaster.sendToStudent(student.id, 'personal_unlock_update', {
                unlocked: true,
                level: 'good',
                unlock: unlockRecord,
                feedback: cleanFeedback,
                message: '👍 做得不错！作业获评良好，小宠物已开放自由活动！'
            });
            broadcaster.broadcastToTeachers('homework_unlock_update', {
                studentId: student.id,
                displayName: student.displayName,
                unlock: unlockRecord
            });
        }

        return res.json({
            success: true,
            applied: true,
            status: 'good',
            username,
            displayName: student.displayName,
            unlocked: shouldUnlock,
            coinsAdded,
            unlock: unlockRecord,
            pet: latestPet
        });
    }

    if (status === 'excellent') {
        let unlockRecord = null;
        if (shouldUnlock) {
            unlockRecord = dataStore.grantStudentUnlock(student.id, {
                level: 'excellent',
                reason: cleanFeedback || '作业检查优秀',
                source
            });
        }

        let coinsAdded = 0;
        let latestPet = student.pet;
        if (!hasHomeworkRewardToday(student.id)) {
            const baseRes = grantHomeworkReward(student.id, {
                coinsDelta: 2,
                fullnessDelta: 0,
                reason: '课堂作业检查合格奖励',
                logType: 'homework_reward',
                operator: '作业平台',
                source: 'homework'
            });
            coinsAdded += baseRes?.coinsDelta ?? 10;
            latestPet = baseRes?.student?.pet || latestPet;
        }
        if (!hasHomeworkExcellentRewardToday(student.id)) {
            const alreadyGood = hasHomeworkGoodRewardToday(student.id);
            const bonusPoints = alreadyGood ? 2 : 3;
            const bonusRes = grantHomeworkReward(student.id, {
                coinsDelta: bonusPoints,
                fullnessDelta: 0,
                reason: '课堂作业优秀奖励',
                logType: 'homework_excellent_reward',
                operator: '作业平台',
                source: 'homework'
            });
            coinsAdded += bonusRes?.coinsDelta ?? (bonusPoints * 5);
            latestPet = bonusRes?.student?.pet || latestPet;
        }

        if (shouldUnlock) {
            broadcaster.sendToStudent(student.id, 'personal_unlock_update', {
                unlocked: true,
                level: 'excellent',
                unlock: unlockRecord,
                feedback: cleanFeedback,
                message: '🌟 太棒了！作业获评优秀，小宠物已开放自由活动！'
            });
            broadcaster.broadcastToTeachers('homework_unlock_update', {
                studentId: student.id,
                displayName: student.displayName,
                unlock: unlockRecord
            });
        }

        broadcaster.broadcastAll('homework_excellent', {
            studentId: student.id,
            displayName: student.displayName,
            feedback: cleanFeedback || '作业表现优秀！'
        });

        return res.json({
            success: true,
            applied: true,
            status: 'excellent',
            username,
            displayName: student.displayName,
            unlocked: shouldUnlock,
            coinsAdded,
            unlock: unlockRecord,
            pet: latestPet
        });
    }

    // status === 'rejected'
    const revoked = dataStore.revokeStudentUnlock(student.id, {
        status: 'rejected',
        feedback: cleanFeedback || '作业需要修改后重新提交',
        source
    });
    dataStore.addLog(
        'homework_rejected',
        `作业被打回修改，收回个人自由活动权限${cleanFeedback ? `（原因：${cleanFeedback}）` : ''}`,
        student.id,
        student.displayName,
        source === 'teacher' ? '教师' : '作业平台'
    );

    broadcaster.sendToStudent(student.id, 'personal_unlock_update', {
        unlocked: false,
        level: 'rejected',
        unlock: null,
        feedback: cleanFeedback,
        message: cleanFeedback
            ? `⚠️ 作业需修改：${cleanFeedback}（自由活动已暂时收回）`
            : '⚠️ 作业被打回修改，小宠物自由活动已暂时收回'
    });
    broadcaster.broadcastToTeachers('homework_unlock_update', {
        studentId: student.id,
        displayName: student.displayName,
        unlock: null
    });

    return res.json({
        success: true,
        applied: true,
        status: 'rejected',
        username,
        displayName: student.displayName,
        unlocked: false,
        revoked
    });
});

// 联动切换当前上课班级（仅允许本机回环调用）
router.post('/switch-class', (req, res) => {
    const rawName = String(req.body?.className || '').trim();
    const source = String(req.body?.source || 'homework_platform').trim();
    if (!rawName) {
        return res.status(400).json({ success: false, message: '缺少有效班级名称 className' });
    }

    const available = dataStore.getAvailableClasses();
    const matched = available.find(c => normalizeClassName(c) === normalizeClassName(rawName));
    const targetName = matched || rawName;

    const currentClassName = dataStore.getConfig().className;
    if (normalizeClassName(targetName) === normalizeClassName(currentClassName)) {
        return res.json({
            success: true,
            switched: false,
            reason: 'already_current',
            className: currentClassName
        });
    }

    const result = dataStore.switchClass(targetName);
    if (!result) {
        return res.status(400).json({ success: false, message: '切换班级失败' });
    }

    broadcaster.broadcastClassState();
    return res.json({
        success: true,
        switched: true,
        source,
        className: result.className,
        studentCount: result.studentCount
    });
});

module.exports = router;
