'use strict';

const express = require('express');
const router = express.Router();
const dataStore = require('../../services/data-store');
const broadcaster = require('../../ws/broadcaster');
const { getClientIp, getClientDeviceId } = require('../../services/security-helper');
const {
    OFFICIAL_SKINS,
    OFFICIAL_ACCESSORIES,
    OFFICIAL_BACKGROUNDS,
    OFFICIAL_FRAMES,
    OFFICIAL_TITLES,
    hasFreeActivityAccess
} = require('./shared');

// 佩戴已解锁皮肤
router.post('/skin/equip', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();

    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '当前课堂模式下禁止更换形象' });
    }

    const { skinId } = req.body;
    if (!skinId || typeof skinId !== 'string') {
        return res.status(400).json({ success: false, message: '缺少皮肤ID' });
    }

    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });

    if (!student.pet.unlockedSkins.includes(skinId)) {
        return res.status(400).json({ success: false, message: '尚未解锁此款皮肤' });
    }

    dataStore.updateStudent(studentId, s => {
        s.pet.currentSkin = skinId;
    });

    broadcaster.broadcastStudentUpdate(studentId);
    res.json({ success: true, currentSkin: skinId });
});

// 购买新皮肤（由服务端查表决定价格和等级条件，严禁信任客户端传入的 price）
router.post('/skin/buy', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();

    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '当前课堂模式下禁止兑换形象' });
    }

    const { skinId } = req.body;
    if (!skinId || typeof skinId !== 'string') {
        return res.status(400).json({ success: false, message: '皮肤ID参数不正确' });
    }

    const skinConfig = OFFICIAL_SKINS[skinId];
    if (!skinConfig) {
        return res.status(400).json({ success: false, message: '商城中不存在该皮肤形象' });
    }

    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });

    if (student.pet.unlockedSkins.includes(skinId)) {
        return res.status(400).json({ success: false, message: '已拥有该皮肤，无需重复兑换' });
    }

    if (student.pet.level < (skinConfig.reqLevel || 1)) {
        return res.status(400).json({ success: false, message: `该形象需要达到 Lv.${skinConfig.reqLevel} 才能兑换！` });
    }

    const officialPrice = skinConfig.price;

    if (student.pet.coins < officialPrice) {
        return res.status(400).json({ success: false, message: '课堂币不足以兑换此皮肤' });
    }

    dataStore.updateStudent(studentId, s => {
        s.pet.coins -= officialPrice;
        s.pet.unlockedSkins.push(skinId);
        s.pet.currentSkin = skinId;
    });

    dataStore.addLog(
        'skin_buy',
        `兑换并佩戴了形象「${skinConfig.name}」，消耗 ${officialPrice} 课堂币`,
        student.id,
        student.displayName,
        student.displayName,
        {
            ip: getClientIp(req),
            deviceId: getClientDeviceId(req),
            coinsSpent: officialPrice,
            itemType: 'skin',
            itemId: skinId,
            itemName: skinConfig.name
        }
    );
    broadcaster.broadcastScoreUpdate(student, '兑换形象', -officialPrice, 0, 'self');

    res.json({ success: true, student: dataStore.getSafeStudentById(studentId) });
});

// 切换已解锁庭院背景（支持 'auto' 或 null 恢复跟随当前物种默认背景）
router.post('/background/equip', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();

    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '当前课堂模式下禁止更换庭院背景' });
    }

    const { bgId } = req.body;
    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });

    if (!bgId || bgId === 'auto') {
        dataStore.updateStudent(studentId, s => {
            s.pet.currentBackground = null;
        });
        broadcaster.broadcastStudentUpdate(studentId);
        return res.json({ success: true, currentBackground: null });
    }

    if (typeof bgId !== 'string' || !OFFICIAL_BACKGROUNDS[bgId]) {
        return res.status(400).json({ success: false, message: '商城中不存在该庭院背景' });
    }

    const bgConfig = OFFICIAL_BACKGROUNDS[bgId];
    const unlocked = Array.isArray(student.pet.unlockedBackgrounds) ? student.pet.unlockedBackgrounds : ['sunny_courtyard'];
    if (bgConfig.price > 0 && !unlocked.includes(bgId)) {
        return res.status(400).json({ success: false, message: '尚未解锁此款庭院背景' });
    }

    dataStore.updateStudent(studentId, s => {
        if (!Array.isArray(s.pet.unlockedBackgrounds)) {
            s.pet.unlockedBackgrounds = ['sunny_courtyard'];
        }
        if (bgConfig.price === 0 && !s.pet.unlockedBackgrounds.includes(bgId)) {
            s.pet.unlockedBackgrounds.push(bgId);
        }
        s.pet.currentBackground = bgId;
    });

    broadcaster.broadcastStudentUpdate(studentId);
    res.json({ success: true, currentBackground: bgId });
});

// 购买新庭院背景（由服务端查表决定价格和等级条件）
router.post('/background/buy', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();

    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '当前课堂模式下禁止兑换庭院背景' });
    }

    const { bgId } = req.body;
    if (!bgId || typeof bgId !== 'string') {
        return res.status(400).json({ success: false, message: '背景ID参数不正确' });
    }

    const bgConfig = OFFICIAL_BACKGROUNDS[bgId];
    if (!bgConfig) {
        return res.status(400).json({ success: false, message: '商城中不存在该庭院背景' });
    }

    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });

    const unlocked = Array.isArray(student.pet.unlockedBackgrounds) ? student.pet.unlockedBackgrounds : ['sunny_courtyard'];
    if (unlocked.includes(bgId)) {
        return res.status(400).json({ success: false, message: '已拥有该庭院背景，无需重复兑换' });
    }

    const reqLv = Number(bgConfig.reqLevel) || 1;
    if (reqLv > 1 && student.pet.level < reqLv) {
        return res.status(400).json({ success: false, message: `该背景需要达到 Lv.${reqLv} 才能兑换！` });
    }

    const officialPrice = bgConfig.price;
    if (student.pet.coins < officialPrice) {
        return res.status(400).json({ success: false, message: '课堂币不足以兑换此庭院背景' });
    }

    dataStore.updateStudent(studentId, s => {
        if (!Array.isArray(s.pet.unlockedBackgrounds)) {
            s.pet.unlockedBackgrounds = ['sunny_courtyard'];
        }
        s.pet.coins -= officialPrice;
        s.pet.unlockedBackgrounds.push(bgId);
        s.pet.currentBackground = bgId;
    });

    dataStore.addLog(
        'bg_buy',
        `兑换并装扮了庭院背景「${bgConfig.name}」，消耗 ${officialPrice} 课堂币`,
        student.id,
        student.displayName,
        student.displayName,
        {
            ip: getClientIp(req),
            deviceId: getClientDeviceId(req),
            coinsSpent: officialPrice,
            itemType: 'background',
            itemId: bgId,
            itemName: bgConfig.name
        }
    );
    broadcaster.broadcastScoreUpdate(student, '兑换背景', -officialPrice, 0, 'self');

    res.json({ success: true, student: dataStore.getSafeStudentById(studentId) });
});

// 统一注册名片边框与称号的购买/佩戴接口
function registerCosmeticRoutes({ routePrefix, catalogMap, currentField, unlockedField, defaultId, label, logType }) {
    router.post(`/${routePrefix}/equip`, (req, res) => {
        const studentId = req.session.studentId;
        const permissions = dataStore.getPermissions();
        if (!hasFreeActivityAccess(studentId, permissions)) {
            return res.status(403).json({ success: false, message: `当前课堂模式下禁止更换${label}` });
        }

        const itemId = req.body?.itemId;
        const student = dataStore.getStudentById(studentId);
        if (!student) return res.status(404).json({ success: false, message: '学生未找到' });

        if (!itemId || itemId === 'none') {
            dataStore.updateStudent(studentId, s => {
                s.pet[currentField] = null;
            });
            broadcaster.broadcastStudentUpdate(studentId);
            return res.json({ success: true, [currentField]: null });
        }

        if (typeof itemId !== 'string' || !catalogMap[itemId]) {
            return res.status(400).json({ success: false, message: `商城中不存在该${label}` });
        }

        const cfg = catalogMap[itemId];
        const unlocked = Array.isArray(student.pet[unlockedField]) ? student.pet[unlockedField] : [defaultId];
        if (cfg.price > 0 && !unlocked.includes(itemId)) {
            return res.status(400).json({ success: false, message: `尚未解锁该${label}` });
        }

        dataStore.updateStudent(studentId, s => {
            if (!Array.isArray(s.pet[unlockedField])) s.pet[unlockedField] = [defaultId];
            if (cfg.price === 0 && !s.pet[unlockedField].includes(itemId)) s.pet[unlockedField].push(itemId);
            s.pet[currentField] = itemId;
        });

        broadcaster.broadcastStudentUpdate(studentId);
        res.json({ success: true, [currentField]: itemId });
    });

    router.post(`/${routePrefix}/buy`, (req, res) => {
        const studentId = req.session.studentId;
        const permissions = dataStore.getPermissions();
        if (!hasFreeActivityAccess(studentId, permissions)) {
            return res.status(403).json({ success: false, message: `当前课堂模式下禁止兑换${label}` });
        }

        const itemId = req.body?.itemId;
        if (!itemId || typeof itemId !== 'string' || !catalogMap[itemId]) {
            return res.status(400).json({ success: false, message: `商城中不存在该${label}` });
        }

        const cfg = catalogMap[itemId];
        const student = dataStore.getStudentById(studentId);
        if (!student) return res.status(404).json({ success: false, message: '学生未找到' });

        const unlocked = Array.isArray(student.pet[unlockedField]) ? student.pet[unlockedField] : [defaultId];
        if (unlocked.includes(itemId) || cfg.price === 0) {
            return res.status(400).json({ success: false, message: `已拥有该${label}，无需重复兑换` });
        }

        const reqLv = Number(cfg.reqLevel) || 1;
        if (reqLv > 1 && student.pet.level < reqLv) {
            return res.status(400).json({ success: false, message: `该${label}需要达到 Lv.${reqLv} 才能兑换！` });
        }

        if (student.pet.coins < cfg.price) {
            return res.status(400).json({ success: false, message: `课堂币不足以兑换该${label}` });
        }

        dataStore.updateStudent(studentId, s => {
            if (!Array.isArray(s.pet[unlockedField])) s.pet[unlockedField] = [defaultId];
            s.pet.coins -= cfg.price;
            s.pet[unlockedField].push(itemId);
            s.pet[currentField] = itemId;
        });

        dataStore.addLog(
            logType,
            `兑换并佩戴了${label}「${cfg.name}」，消耗 ${cfg.price} 课堂币`,
            student.id,
            student.displayName,
            student.displayName,
            {
                ip: getClientIp(req),
                deviceId: getClientDeviceId(req),
                coinsSpent: cfg.price,
                itemType: routePrefix,
                itemId,
                itemName: cfg.name
            }
        );
        broadcaster.broadcastScoreUpdate(student, `兑换${label}`, -cfg.price, 0, 'self');

        res.json({ success: true, student: dataStore.getSafeStudentById(studentId) });
    });
}

registerCosmeticRoutes({
    routePrefix: 'frame',
    catalogMap: OFFICIAL_FRAMES,
    currentField: 'currentFrame',
    unlockedField: 'unlockedFrames',
    defaultId: 'default_wood',
    label: '名片边框',
    logType: 'frame_buy'
});

registerCosmeticRoutes({
    routePrefix: 'title',
    catalogMap: OFFICIAL_TITLES,
    currentField: 'currentTitle',
    unlockedField: 'unlockedTitles',
    defaultId: 'classroom_rookie',
    label: '荣誉称号',
    logType: 'title_buy'
});

// 使用课堂币购买并解锁精品配饰
router.post('/accessories/buy', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();

    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '当前课堂模式下禁止购买配饰' });
    }

    const { accId } = req.body;
    if (!accId || typeof accId !== 'string') {
        return res.status(400).json({ success: false, message: '缺少配饰ID参数' });
    }

    const accConfig = OFFICIAL_ACCESSORIES[accId];
    if (!accConfig) {
        return res.status(400).json({ success: false, message: '配饰商城中不存在该配饰' });
    }

    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });

    const unlocked = Array.isArray(student.pet.unlockedAccessories) ? student.pet.unlockedAccessories : [];
    if (accConfig.price <= 0 || unlocked.includes(accId)) {
        return res.status(400).json({ success: false, message: '已拥有该配饰，无需重复购买' });
    }

    if (student.pet.coins < accConfig.price) {
        return res.status(400).json({ success: false, message: `课堂币不足，购买「${accConfig.name}」需要 ${accConfig.price} 课堂币` });
    }

    dataStore.updateStudent(studentId, s => {
        s.pet.coins -= accConfig.price;
        if (!Array.isArray(s.pet.unlockedAccessories)) s.pet.unlockedAccessories = [];
        s.pet.unlockedAccessories.push(accId);

        // 自动替换同槽位旧配饰并穿戴新购买配饰
        const sameSlotIds = Object.entries(OFFICIAL_ACCESSORIES)
            .filter(([, cfg]) => cfg.slot === accConfig.slot)
            .map(([id]) => id);
        const currentAccs = Array.isArray(s.pet.accessories) ? s.pet.accessories : [];
        s.pet.accessories = currentAccs.filter(id => !sameSlotIds.includes(id));
        s.pet.accessories.push(accId);
    });

    dataStore.addLog(
        'acc_buy',
        `花费 ${accConfig.price} 课堂币解锁配饰「${accConfig.name}」`,
        student.id,
        student.displayName,
        student.displayName,
        {
            ip: getClientIp(req),
            deviceId: getClientDeviceId(req),
            coinsSpent: accConfig.price,
            itemType: 'accessory',
            itemId: accId,
            itemName: accConfig.name
        }
    );
    broadcaster.broadcastScoreUpdate(student, `解锁配饰:${accConfig.name}`, -accConfig.price, 0, 'self');

    res.json({ success: true, student: dataStore.getSafeStudentById(studentId) });
});

// 配戴饰品与捏脸部件
router.post('/accessories/equip', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();

    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '当前课堂模式下禁止更换饰品' });
    }

    const { accessories, colorHue } = req.body;
    const studentRecord = dataStore.getStudentById(studentId);
    if (!studentRecord) return res.status(404).json({ success: false, message: '学生未找到' });

    const unlockedAccs = Array.isArray(studentRecord.pet.unlockedAccessories) ? studentRecord.pet.unlockedAccessories : [];

    if (Array.isArray(accessories)) {
        for (const accId of accessories) {
            if (typeof accId !== 'string') continue;
            if (accId.startsWith('face_')) continue;
            const cfg = OFFICIAL_ACCESSORIES[accId];
            if (!cfg) {
                return res.status(400).json({ success: false, message: `无效的配饰ID: ${accId}` });
            }
            if (cfg.price > 0 && !unlockedAccs.includes(accId)) {
                return res.status(403).json({ success: false, message: `配饰「${cfg.name}」尚未购买解锁` });
            }
        }
    }

    const student = dataStore.updateStudent(studentId, s => {
        if (Array.isArray(accessories)) {
            s.pet.accessories = accessories.filter(a => typeof a === 'string').slice(0, 15);
        }
        if (typeof colorHue === 'number' && !isNaN(colorHue)) {
            s.pet.colorHue = Math.max(0, Math.min(360, colorHue));
        }
    });

    broadcaster.broadcastStudentUpdate(studentId);
    res.json({ success: true, pet: student.pet });
});

module.exports = router;
