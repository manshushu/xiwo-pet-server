'use strict';

const express = require('express');
const router = express.Router();
const dataStore = require('../../services/data-store');
const broadcaster = require('../../ws/broadcaster');
const { getClientIp, getClientDeviceId } = require('../../services/security-helper');
const { recordPeriodGrowth, addPetExpWithEvolution, broadcastPetLevelUpIfNeeded } = require('../../services/score-helper');
const { getCurrentPeriodKey, computeClassHonorBadges, buildLeaderboard } = require('../../services/ranking-helper');
const {
    DAILY_HIGHFIVE_EXP_LIMIT,
    DAILY_TREAT_LIMIT,
    DAILY_TREAT_PER_TARGET_LIMIT,
    getTodayKey,
    syncStudentMilestones,
    attachStudentHonors,
    hasFreeActivityAccess
} = require('./shared');

// 获取本人数据（脱敏下发，杜绝泄露密码哈希）
router.get('/me', (req, res) => {
    const studentId = req.session.studentId;
    if (!studentId) {
        return res.status(400).json({ success: false, message: '未关联学生ID' });
    }
    const safeStudent = dataStore.getSafeStudentById(studentId);
    if (!safeStudent) {
        return res.status(404).json({ success: false, message: '未找到学生档案' });
    }
    const permissions = dataStore.getPermissions();
    const personalUnlock = dataStore.getActiveStudentUnlock(studentId);
    const effectiveMode = (permissions.currentMode === 'class' && personalUnlock)
        ? 'interactive'
        : (permissions.currentMode || 'class');
    const cfg = dataStore.getConfig();
    const periodKey = getCurrentPeriodKey(cfg);
    const newlyUnlocked = syncStudentMilestones(studentId, periodKey);
    const freshSafe = dataStore.getSafeStudentById(studentId) || safeStudent;
    const badgeMap = computeClassHonorBadges(dataStore.getAllSafeStudents(), periodKey);
    const enriched = attachStudentHonors(freshSafe, badgeMap, periodKey);
    enriched.checkedInToday = freshSafe.pet?.lastCheckinDate === getTodayKey();
    enriched.personalUnlock = personalUnlock;

    res.json({
        success: true,
        student: enriched,
        newlyUnlocked,
        permissions,
        personalUnlock,
        homeworkState: dataStore.getStudentHomeworkState(studentId),
        effectiveMode,
        config: {
            className: cfg.className || '班级',
            adoptionMode: cfg.adoptionMode || 'choose',
            visibleBoards: Array.isArray(cfg.visibleBoards) ? cfg.visibleBoards : ['honor', 'darkhorse', 'collection', 'popularity']
        }
    });
});

// 获取全班同学宠物列表（供串门社交与邻里街展示，已脱敏）
router.get('/classmates', (req, res) => {
    const cfg = dataStore.getConfig();
    const periodKey = getCurrentPeriodKey(cfg);
    const allSafe = dataStore.getAllSafeStudents();
    const badgeMap = computeClassHonorBadges(allSafe, periodKey);
    const list = allSafe.map(s => {
        const enriched = attachStudentHonors(s, badgeMap, periodKey);
        return {
            id: enriched.id,
            username: enriched.username,
            displayName: enriched.displayName,
            status: enriched.status,
            rankInfo: enriched.rankInfo,
            honorBadges: enriched.honorBadges,
            pet: enriched.pet
        };
    });
    res.json({ success: true, classmates: list });
});

// 每日课堂签到（不受上课锁定限制，固定 +10 币、+10 经验、+10 成长分）
router.post('/checkin', (req, res) => {
    const studentId = req.session.studentId;
    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });

    const today = getTodayKey();
    if (student.pet?.lastCheckinDate === today) {
        return res.status(400).json({ success: false, message: '今天已经签过到啦，明天再来领奖励吧！' });
    }

    const cfg = dataStore.getConfig();
    const periodKey = getCurrentPeriodKey(cfg);
    let evoResult = null;

    const updated = dataStore.updateStudent(studentId, s => {
        s.pet.lastCheckinDate = today;
        s.pet.checkinDays = (Number(s.pet.checkinDays) || 0) + 1;
        s.pet.coins = (s.pet.coins || 0) + 10;
        s.pet.isCracked = false;
        recordPeriodGrowth(s.pet, 10, periodKey);
        if ((Number(s.pet.level) || 0) < 10) {
            evoResult = addPetExpWithEvolution(s.pet, 10);
        }
    });
    const newlyUnlocked = syncStudentMilestones(studentId, periodKey);
    const latestSafe = dataStore.getSafeStudentById(studentId);

    broadcastPetLevelUpIfNeeded(updated, evoResult);
    dataStore.addLog(
        'daily_checkin',
        `每日课堂签到领取奖励 (+10币, +10经验)`,
        updated.id,
        updated.displayName,
        updated.displayName,
        { ip: getClientIp(req), deviceId: getClientDeviceId(req) }
    );
    broadcaster.broadcastScoreUpdate(updated, '每日签到', 10, 0, 'checkin');

    const badgeMap = computeClassHonorBadges(dataStore.getAllSafeStudents(), periodKey);
    const enriched = attachStudentHonors(latestSafe, badgeMap, periodKey);
    enriched.checkedInToday = true;

    res.json({
        success: true,
        message: '📅 签到成功！获得 +10 课堂币、+10 成长值！',
        leveledUp: Boolean(evoResult?.leveledUp),
        newlyUnlocked,
        student: enriched
    });
});

// 学生端查看多维荣耀排行榜（仅显示教师开放的榜单与 Top 10 + 个人排名）
router.get('/leaderboard', (req, res) => {
    const studentId = req.session.studentId;
    const cfg = dataStore.getConfig();
    const visibleBoards = Array.isArray(cfg.visibleBoards) ? cfg.visibleBoards : ['honor', 'darkhorse', 'collection', 'popularity'];

    if (visibleBoards.length === 0) {
        return res.json({
            success: true,
            closed: true,
            visibleBoards: [],
            topList: [],
            myRank: null
        });
    }

    const reqBoard = typeof req.query.board === 'string' ? req.query.board : visibleBoards[0];
    const activeBoard = visibleBoards.includes(reqBoard) ? reqBoard : visibleBoards[0];
    const periodKey = getCurrentPeriodKey(cfg);
    const students = dataStore.getAllSafeStudents();
    const gradeData = activeBoard === 'grade' ? dataStore.getSameGradeClassStudents() : null;

    const result = buildLeaderboard({
        board: activeBoard,
        students,
        currentPeriodKey: periodKey,
        selfStudentId: studentId,
        selfClassName: cfg.className,
        gradeData
    });

    res.json({
        success: true,
        closed: false,
        visibleBoards,
        ...result
    });
});

// 获取个人流水日志
router.get('/logs', (req, res) => {
    const studentId = req.session.studentId;
    res.json({ success: true, logs: dataStore.getLogs(50, studentId) });
});

// 串门社交互动（去同学家贴贴击掌 / 投喂爱心零食 / 夸赞穿搭）
router.post('/visit-interact', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();

    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '上课或归档期间暂停串门互动哦' });
    }

    const visitor = dataStore.getStudentById(studentId);
    const targetId = Number(req.body?.targetStudentId);
    const rawAction = req.body?.actionType;
    const actionType = rawAction === 'treat' ? 'treat' : (rawAction === 'praise_style' ? 'praise_style' : 'highfive');

    if (!visitor) return res.status(404).json({ success: false, message: '未找到本人信息' });
    if (!targetId || targetId === visitor.id) {
        return res.status(400).json({ success: false, message: '请选择一位同学的宠物小窝进行串门互动' });
    }

    const host = dataStore.getStudentById(targetId);
    if (!host) {
        return res.status(404).json({ success: false, message: '未找到目标同学的小窝' });
    }

    if (actionType === 'treat') {
        const today = getTodayKey();
        const prevTreatDate = visitor.pet.dailyTreatDate;
        const treatTargets = prevTreatDate === today && visitor.pet.dailyTreatTargets && typeof visitor.pet.dailyTreatTargets === 'object'
            ? visitor.pet.dailyTreatTargets
            : {};
        const totalTreatToday = prevTreatDate === today ? (Number(visitor.pet.dailyTreatCount) || 0) : 0;
        const targetTreatToday = Number(treatTargets[String(host.id)]) || 0;

        if (totalTreatToday >= DAILY_TREAT_LIMIT) {
            return res.status(400).json({
                success: false,
                message: `每天最多串门投喂 ${DAILY_TREAT_LIMIT} 次哦，明天再来吧！`
            });
        }
        if (targetTreatToday >= DAILY_TREAT_PER_TARGET_LIMIT) {
            return res.status(400).json({
                success: false,
                message: `今天已经给 ${host.displayName} 投喂过 ${DAILY_TREAT_PER_TARGET_LIMIT} 次啦，换位同学串门吧！`
            });
        }

        const giftCost = 3;
        if (visitor.pet.coins < giftCost) {
            return res.status(400).json({ success: false, message: `赠送爱心小零食需要 ${giftCost} 课堂币，当前余额不足` });
        }

        let visitorEvo = null;
        let hostEvo = null;
        const periodKey = getCurrentPeriodKey(dataStore.getConfig());
        dataStore.updateStudent(visitor.id, v => {
            if (v.pet.dailyTreatDate !== today) {
                v.pet.dailyTreatDate = today;
                v.pet.dailyTreatCount = 0;
                v.pet.dailyTreatTargets = {};
            } else if (!v.pet.dailyTreatTargets || typeof v.pet.dailyTreatTargets !== 'object') {
                v.pet.dailyTreatTargets = {};
            }
            v.pet.dailyTreatCount = (Number(v.pet.dailyTreatCount) || 0) + 1;
            v.pet.dailyTreatTargets[String(host.id)] = (Number(v.pet.dailyTreatTargets[String(host.id)]) || 0) + 1;
            v.pet.coins -= giftCost;
            recordPeriodGrowth(v.pet, 5, periodKey);
            visitorEvo = addPetExpWithEvolution(v.pet, 5);
        });

        dataStore.updateStudent(host.id, h => {
            h.pet.fullness = Math.min(100, (h.pet.fullness || 80) + 10);
            h.pet.popularity = (Number(h.pet.popularity) || 0) + 3;
            recordPeriodGrowth(h.pet, 5, periodKey);
            hostEvo = addPetExpWithEvolution(h.pet, 8);
        });

        broadcastPetLevelUpIfNeeded(visitor, visitorEvo);
        broadcastPetLevelUpIfNeeded(host, hostEvo);
        broadcaster.broadcastScoreUpdate(visitor, `串门投喂${host.displayName}`, -giftCost, 0, 'self');
        broadcaster.broadcastScoreUpdate(host, `${visitor.displayName}串门投喂`, 0, 10, 'social');

        dataStore.addLog(
            'visit_treat',
            `到 ${host.displayName} 的小窝串门并投喂了爱心零食(-${giftCost}币)`,
            visitor.id,
            visitor.displayName,
            visitor.displayName,
            {
                ip: getClientIp(req),
                deviceId: getClientDeviceId(req),
                coinsSpent: giftCost,
                visitorExpGain: 5,
                visitorPeriodGain: 5,
                targetStudentId: host.id,
                targetStudentName: host.displayName,
                targetFullnessGain: 10,
                targetPopularityGain: 3,
                targetExpGain: 8,
                targetPeriodGain: 5
            }
        );
        broadcaster.broadcastAll('praise_bullet', {
            fromName: visitor.displayName,
            toName: host.displayName,
            emoji: '🎁 串门投喂了爱心小零食'
        });
        broadcaster.sendToStudent(host.id, 'received_praise', {
            fromName: visitor.displayName,
            outfitName: '串门投喂零食',
            rewardCoins: 0,
            customText: `🎁 ${visitor.displayName} 来你家串门并喂了零食（饱腹+10%）！`
        });

        return res.json({
            success: true,
            expGained: true,
            leveledUp: Boolean(visitorEvo?.leveledUp),
            message: `已向 ${host.displayName} 的宠物投喂爱心零食！对方饱腹度+10%`,
            student: dataStore.getSafeStudentById(visitor.id),
            targetStudent: dataStore.getSafeStudentById(host.id)
        });
    } else if (actionType === 'praise_style') {
        const today = getTodayKey();
        const prevDate = visitor.pet.dailyStylePraiseDate;
        const targets = (prevDate === today && Array.isArray(visitor.pet.dailyStylePraiseTargets))
            ? visitor.pet.dailyStylePraiseTargets
            : [];
        const praiseCount = prevDate === today ? (Number(visitor.pet.dailyStylePraiseCount) || 0) : 0;

        if (praiseCount >= 5) {
            return res.status(400).json({ success: false, message: '每天最多可夸夸 5 位同学的穿搭哦，明天再来吧！' });
        }
        if (targets.includes(host.id)) {
            return res.status(400).json({ success: false, message: `今天已经夸赞过 ${host.displayName} 的穿搭啦！` });
        }

        const periodKey = getCurrentPeriodKey(dataStore.getConfig());
        dataStore.updateStudent(visitor.id, v => {
            if (v.pet.dailyStylePraiseDate !== today) {
                v.pet.dailyStylePraiseDate = today;
                v.pet.dailyStylePraiseTargets = [];
                v.pet.dailyStylePraiseCount = 0;
            }
            if (!Array.isArray(v.pet.dailyStylePraiseTargets)) v.pet.dailyStylePraiseTargets = [];
            v.pet.dailyStylePraiseTargets.push(host.id);
            v.pet.dailyStylePraiseCount = (Number(v.pet.dailyStylePraiseCount) || 0) + 1;
        });

        dataStore.updateStudent(host.id, h => {
            h.pet.coins = (Number(h.pet.coins) || 0) + 2;
            h.pet.popularity = (Number(h.pet.popularity) || 0) + 1;
            recordPeriodGrowth(h.pet, 2, periodKey);
        });

        broadcaster.broadcastScoreUpdate(host, `${visitor.displayName}夸夸穿搭`, 2, 0, 'social');
        dataStore.addLog(
            'visit_praise_style',
            `夸赞了 ${host.displayName} 的宠物穿搭，对方获得 +2 课堂币与 +1 人气值`,
            visitor.id,
            visitor.displayName,
            visitor.displayName,
            {
                ip: getClientIp(req),
                deviceId: getClientDeviceId(req),
                targetStudentId: host.id,
                targetStudentName: host.displayName,
                targetCoinsGain: 2,
                targetPopularityGain: 1
            }
        );
        broadcaster.broadcastAll('praise_bullet', {
            fromName: visitor.displayName,
            toName: host.displayName,
            emoji: '✨ 穿搭超赞'
        });
        broadcaster.sendToStudent(host.id, 'received_praise', {
            fromName: visitor.displayName,
            outfitName: '今日时尚穿搭',
            rewardCoins: 2,
            customText: `✨ ${visitor.displayName} 夸赞了你的宠物穿搭！获得 +2 课堂币、+1 人气值！`
        });

        return res.json({
            success: true,
            message: `✨ 已夸赞 ${host.displayName} 的穿搭！对方获得 +2 课堂币、+1 人气值`,
            student: dataStore.getSafeStudentById(visitor.id),
            targetStudent: dataStore.getSafeStudentById(host.id)
        });
    } else {
        // 贴贴击掌：对同一位同学每天限 1 次获经验，每人每天总计限 5 次获经验；超限后仍可互动发弹幕但不加经验
        const today = getTodayKey();
        const prevDate = visitor.pet.dailyHighfiveDate;
        const currentTargets = prevDate === today && Array.isArray(visitor.pet.dailyHighfiveTargets)
            ? visitor.pet.dailyHighfiveTargets
            : [];
        const currentCount = prevDate === today ? (Number(visitor.pet.dailyHighfiveCount) || 0) : 0;

        const alreadyVisitedHostToday = currentTargets.includes(host.id);
        const reachedDailyCap = currentCount >= DAILY_HIGHFIVE_EXP_LIMIT;
        const canGainExp = !alreadyVisitedHostToday && !reachedDailyCap;

        let visitorEvo = null;
        let hostEvo = null;
        let nextCount = currentCount;
        let gotFirstCoinBonus = false;
        const periodKey = getCurrentPeriodKey(dataStore.getConfig());

        dataStore.updateStudent(visitor.id, v => {
            if (v.pet.dailyHighfiveDate !== today) {
                v.pet.dailyHighfiveDate = today;
                v.pet.dailyHighfiveTargets = [];
                v.pet.dailyHighfiveCount = 0;
            } else {
                if (!Array.isArray(v.pet.dailyHighfiveTargets)) v.pet.dailyHighfiveTargets = [];
                v.pet.dailyHighfiveCount = Number(v.pet.dailyHighfiveCount) || 0;
            }

            if (canGainExp) {
                v.pet.dailyHighfiveTargets.push(host.id);
                v.pet.dailyHighfiveCount += 1;
                nextCount = v.pet.dailyHighfiveCount;
                visitorEvo = addPetExpWithEvolution(v.pet, 3);
            }

            if (v.pet.lastHighfiveRewardDate !== today) {
                v.pet.lastHighfiveRewardDate = today;
                v.pet.coins = (v.pet.coins || 0) + 5;
                recordPeriodGrowth(v.pet, 5, periodKey);
                gotFirstCoinBonus = true;
            }
        });

        if (canGainExp) {
            dataStore.updateStudent(host.id, h => {
                h.pet.popularity = (Number(h.pet.popularity) || 0) + 1;
                hostEvo = addPetExpWithEvolution(h.pet, 3);
            });
            broadcastPetLevelUpIfNeeded(visitor, visitorEvo);
            broadcastPetLevelUpIfNeeded(host, hostEvo);
            broadcaster.broadcastScoreUpdate(visitor, `与${host.displayName}贴贴`, gotFirstCoinBonus ? 5 : 0, 0, 'self');
            broadcaster.broadcastScoreUpdate(host, `与${visitor.displayName}贴贴`, 0, 0, 'social');
        } else if (gotFirstCoinBonus) {
            broadcaster.broadcastScoreUpdate(visitor, `今日首次串门贴贴`, 5, 0, 'self');
        }

        const logDesc = canGainExp
            ? `带着宠物去 ${host.displayName} 的小窝贴贴击掌（双方经验+3${gotFirstCoinBonus ? '，每日首访+5币' : ''}）`
            : `带着宠物去 ${host.displayName} 的小窝贴贴击掌（今日经验已达上限，仅互动）`;
        dataStore.addLog(
            'visit_highfive',
            logDesc,
            visitor.id,
            visitor.displayName,
            visitor.displayName,
            {
                ip: getClientIp(req),
                deviceId: getClientDeviceId(req),
                targetStudentId: host.id,
                targetStudentName: host.displayName,
                expGained: canGainExp,
                firstCoinBonus: gotFirstCoinBonus
            }
        );
        broadcaster.broadcastAll('praise_bullet', {
            fromName: visitor.displayName,
            toName: host.displayName,
            emoji: '🤝 两只宠物开心地贴贴击掌'
        });
        broadcaster.sendToStudent(host.id, 'received_praise', {
            fromName: visitor.displayName,
            outfitName: '串门贴贴',
            rewardCoins: 0,
            customText: `🐾 ${visitor.displayName} 带着宠物来你家小窝贴贴击掌啦！`
        });

        let msg = `🤝 贴贴击掌成功！双方经验+3${gotFirstCoinBonus ? '，每日首次串门额外奖励 +5💰' : ''}（今日贴贴获经验 ${nextCount}/${DAILY_HIGHFIVE_EXP_LIMIT}）`;
        if (!canGainExp) {
            msg = reachedDailyCap
                ? `🤝 贴贴互动成功！今日贴贴获经验次数已满（${DAILY_HIGHFIVE_EXP_LIMIT}/${DAILY_HIGHFIVE_EXP_LIMIT}），本次不加经验`
                : `🤝 贴贴互动成功！今天已经和 ${host.displayName} 贴贴过啦，本次不加经验`;
        }

        return res.json({
            success: true,
            expGained: canGainExp,
            leveledUp: Boolean(visitorEvo?.leveledUp),
            dailyHighfiveCount: nextCount,
            dailyHighfiveLimit: DAILY_HIGHFIVE_EXP_LIMIT,
            message: msg,
            student: dataStore.getSafeStudentById(visitor.id),
            targetStudent: dataStore.getSafeStudentById(host.id)
        });
    }
});

module.exports = router;
