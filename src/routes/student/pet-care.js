'use strict';

const express = require('express');
const router = express.Router();
const dataStore = require('../../services/data-store');
const broadcaster = require('../../ws/broadcaster');
const { getClientIp, getClientDeviceId } = require('../../services/security-helper');
const { addPetExpWithEvolution, broadcastPetLevelUpIfNeeded } = require('../../services/score-helper');
const {
    OFFICIAL_SKINS,
    OFFICIAL_FOODS,
    SKINS_CATALOG,
    hasFreeActivityAccess
} = require('./shared');

// 抚摸互动（支持摸头/挠肚皮/拍拍等部位互动）
router.post('/touch', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();

    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '当前模式下暂停抚摸互动' });
    }

    const part = typeof req.body?.part === 'string' ? req.body.part : 'head';
    const partMessages = {
        head: '摸摸小脑袋~ 呼噜呼噜好舒服！❤️',
        belly: '挠挠软肚皮~ 开心得打滚啦！✨',
        tail: '拍拍小尾巴~ 元气满满跳起来！🐾'
    };

    const student = dataStore.updateStudent(studentId, s => {
        s.pet.lastTouchTime = Date.now();
    });

    if (!student) {
        return res.status(404).json({ success: false, message: '学生未找到' });
    }

    broadcaster.broadcastAll('pet_animation', {
        studentId: student.id,
        animation: 'purr',
        message: partMessages[part] || partMessages.head
    });

    res.json({ success: true, student: dataStore.getSafeStudent(student) });
});

// 喂食（支持8款官方美食货架，服务端绝对控制消费金额、饱腹度与经验增量）
router.post('/feed', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();

    if (!hasFreeActivityAccess(studentId, permissions, { allowInOutfitCreate: false })) {
        return res.status(403).json({ success: false, message: '当前课堂模式未开放喂食功能' });
    }

    const student = dataStore.getStudentById(studentId);
    if (!student) {
        return res.status(404).json({ success: false, message: '学生未找到' });
    }

    // 查表匹配美食配置，兼容旧版仅传 foodName 的请求
    const rawFoodId = typeof req.body?.foodId === 'string' ? req.body.foodId : 'dried_fish';
    const foodItem = OFFICIAL_FOODS[rawFoodId] || OFFICIAL_FOODS['dried_fish'];
    const cost = foodItem.cost;
    const fullnessBoost = foodItem.fullnessBoost;
    const expBoost = foodItem.expBoost;
    const foodName = foodItem.name;

    if (student.pet.coins < cost) {
        return res.status(400).json({ success: false, message: `课堂币不足（需 ${cost} 币），请在课堂上积极发言争取奖励！` });
    }

    if (student.pet.fullness >= 100) {
        return res.status(400).json({ success: false, message: '宠物肚子圆滚滚的，已经吃得很饱啦！' });
    }

    let evoResult = null;
    dataStore.updateStudent(studentId, s => {
        s.pet.coins -= cost;
        s.pet.fullness = Math.min(100, s.pet.fullness + fullnessBoost);
        s.pet.lastFeedTime = Date.now();
        evoResult = addPetExpWithEvolution(s.pet, expBoost);
    });
    const leveledUp = Boolean(evoResult?.leveledUp);
    broadcastPetLevelUpIfNeeded(student, evoResult);

    dataStore.addLog(
        'feed',
        `品尝了「${foodName}」，消耗 ${cost} 课堂币，饱腹+${fullnessBoost}%`,
        student.id,
        student.displayName,
        student.displayName,
        {
            ip: getClientIp(req),
            deviceId: getClientDeviceId(req),
            coinsSpent: cost,
            fullnessGain: fullnessBoost,
            expGain: expBoost,
            itemType: 'food',
            itemId: rawFoodId,
            itemName: foodName
        }
    );
    broadcaster.broadcastScoreUpdate(student, `品尝${foodName}`, -cost, fullnessBoost, 'self');
    broadcaster.broadcastAll('pet_animation', {
        studentId: student.id,
        animation: 'eat',
        message: `大口享用 ${foodName}~ 饱腹+${fullnessBoost}%`
    });

    res.json({
        success: true,
        leveledUp,
        food: foodItem,
        student: dataStore.getSafeStudentById(studentId)
    });
});

// 初次登录领养御三家首发伙伴（仅允许领取一次，不受上课模式锁定限制）
router.post('/starter/choose', (req, res) => {
    const studentId = req.session.studentId;
    const { skinId } = req.body;

    if (!skinId || typeof skinId !== 'string') {
        return res.status(400).json({ success: false, message: '请选择一只御三家首发伙伴' });
    }

    const skinConfig = OFFICIAL_SKINS[skinId];
    if (!skinConfig || !skinConfig.isStarter) {
        return res.status(400).json({ success: false, message: '该角色不在初始领养御三家范围内' });
    }

    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });

    if (student.pet.hasChosenStarter) {
        return res.status(400).json({ success: false, message: '你已经完成过初始伙伴领养，请在物种图鉴中切换或解锁其他伙伴' });
    }

    dataStore.updateStudent(studentId, s => {
        if (!Array.isArray(s.pet.unlockedSkins)) s.pet.unlockedSkins = ['default_cat'];
        if (!s.pet.unlockedSkins.includes(skinId)) {
            s.pet.unlockedSkins.push(skinId);
        }
        s.pet.currentSkin = skinId;
        s.pet.hasChosenStarter = true;
    });

    dataStore.addLog(
        'starter_choose',
        `领养了首发伙伴「${skinConfig.name}」`,
        student.id,
        student.displayName,
        student.displayName,
        { ip: getClientIp(req), deviceId: getClientDeviceId(req), skinId }
    );
    broadcaster.broadcastStudentUpdate(studentId);

    res.json({ success: true, student: dataStore.getSafeStudentById(studentId) });
});

// 抽蛋模式：随机抽取宠物（每位学生每轮最多 3 次机会）
router.post('/starter/draw', (req, res) => {
    const studentId = req.session.studentId;
    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });
    if (student.pet.hasChosenStarter) {
        return res.status(400).json({ success: false, message: '本轮已完成宠物领养' });
    }

    const chances = typeof student.pet.drawChances === 'number' ? student.pet.drawChances : 3;
    if (chances <= 0) {
        return res.status(400).json({ success: false, message: '抽蛋次数已用完' });
    }

    const pool = SKINS_CATALOG.filter(s => s.isStarter || (s.reqLevel || 1) <= 1);
    const candidates = pool.filter(s => s.id !== student.pet.currentSkin);
    const finalPool = candidates.length > 0 ? candidates : pool;
    const drawn = finalPool[Math.floor(Math.random() * finalPool.length)];

    const remain = chances - 1;
    const autoConfirmed = remain <= 0;

    dataStore.updateStudent(studentId, s => {
        if (!Array.isArray(s.pet.unlockedSkins)) s.pet.unlockedSkins = ['default_cat'];
        if (!s.pet.unlockedSkins.includes(drawn.id)) {
            s.pet.unlockedSkins.push(drawn.id);
        }
        s.pet.currentSkin = drawn.id;
        s.pet.drawChances = remain;
        if (autoConfirmed) {
            s.pet.hasChosenStarter = true;
        }
    });

    dataStore.addLog(
        'starter_draw',
        `抽蛋唤醒了「${drawn.name}」（剩余${remain}次）`,
        student.id,
        student.displayName,
        student.displayName,
        { ip: getClientIp(req), deviceId: getClientDeviceId(req), drawnSkinId: drawn.id }
    );
    broadcaster.broadcastStudentUpdate(studentId);

    res.json({
        success: true,
        drawnSkinId: drawn.id,
        drawChances: remain,
        autoConfirmed,
        student: dataStore.getSafeStudentById(studentId)
    });
});

// 抽蛋模式：确认领养当前抽到的宠物
router.post('/starter/confirm', (req, res) => {
    const studentId = req.session.studentId;
    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });
    if (student.pet.hasChosenStarter) {
        return res.status(400).json({ success: false, message: '已完成领养' });
    }
    const chances = typeof student.pet.drawChances === 'number' ? student.pet.drawChances : 3;
    if (chances === 3 && !student.pet.currentSkin) {
        return res.status(400).json({ success: false, message: '请先抽一次宠物蛋再确认领养' });
    }

    dataStore.updateStudent(studentId, s => {
        s.pet.hasChosenStarter = true;
    });

    const skinCfg = OFFICIAL_SKINS[student.pet.currentSkin] || { name: student.pet.currentSkin };
    dataStore.addLog(
        'starter_choose',
        `确认领养了「${skinCfg.name}」`,
        student.id,
        student.displayName,
        student.displayName,
        { ip: getClientIp(req), deviceId: getClientDeviceId(req), skinId: student.pet.currentSkin }
    );
    broadcaster.broadcastStudentUpdate(studentId);

    res.json({ success: true, student: dataStore.getSafeStudentById(studentId) });
});

// 满级后开启下一轮新宠领养（原满级宠物保留在个人图鉴中）
router.post('/pet/next-round', (req, res) => {
    const studentId = req.session.studentId;
    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });
    if ((student.pet.level || 0) < 10) {
        return res.status(400).json({ success: false, message: '当前宠物达到 Lv.10 满级后才能开启下一轮领养' });
    }

    dataStore.updateStudent(studentId, s => {
        if (!Array.isArray(s.pet.dex)) s.pet.dex = [];
        const gen = s.pet.generation || 1;
        if (!s.pet.dex.some(item => item.skinId === s.pet.currentSkin && item.generation === gen)) {
            s.pet.dex.push({
                skinId: s.pet.currentSkin,
                generation: gen,
                level: 10,
                completedAt: new Date().toISOString()
            });
        }
        s.pet.generation = gen + 1;
        s.pet.level = 0;
        s.pet.exp = 0;
        s.pet.isCracked = false;
        s.pet.hasChosenStarter = false;
        s.pet.drawChances = 3;
    });

    dataStore.addLog(
        'next_round',
        `满级入驻图鉴，开启第 ${student.pet.generation} 轮新伙伴领养`,
        student.id,
        student.displayName,
        student.displayName,
        { ip: getClientIp(req), deviceId: getClientDeviceId(req), generation: student.pet.generation }
    );
    broadcaster.broadcastStudentUpdate(studentId);

    res.json({ success: true, student: dataStore.getSafeStudentById(studentId) });
});

module.exports = router;
