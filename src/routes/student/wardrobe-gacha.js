'use strict';

const express = require('express');
const router = express.Router();
const dataStore = require('../../services/data-store');
const broadcaster = require('../../ws/broadcaster');
const { getClientIp, getClientDeviceId } = require('../../services/security-helper');
const { getCurrentPeriodKey, computeClassHonorBadges } = require('../../services/ranking-helper');
const {
    OFFICIAL_ACCESSORIES,
    WARDROBE_CATEGORIES,
    THEME_SKINS_CATALOG,
    GACHA_CONFIG,
    resolveActiveOutfitSet,
    getTodayKey,
    tryGrantFirstSetBonus,
    attachStudentHonors,
    hasFreeActivityAccess
} = require('./shared');

// ── 统一装扮中心：购买 / 一键穿戴 / 方案槽 / 潮玩盲盒机 ─────────────
router.post('/wardrobe/buy', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();
    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '当前课堂模式下禁止购买装扮' });
    }

    const { category, itemId } = req.body || {};
    const catCfg = WARDROBE_CATEGORIES[category];
    if (!catCfg) {
        return res.status(400).json({ success: false, message: '无效的装扮分类' });
    }
    const item = catCfg.catalog.find(x => x.id === itemId);
    if (!item) {
        return res.status(400).json({ success: false, message: `未找到该${catCfg.label}` });
    }
    if (item.unlockType === 'milestone') {
        return res.status(400).json({ success: false, message: `该${catCfg.label}为里程碑限定，达成「${item.milestoneDesc}」即可免费解锁！` });
    }

    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });

    const unlocked = Array.isArray(student.pet[catCfg.unlockedField]) ? student.pet[catCfg.unlockedField] : [...catCfg.defaults];
    if (item.price === 0 || unlocked.includes(itemId)) {
        return res.status(400).json({ success: false, message: `已拥有该${catCfg.label}，无需重复购买` });
    }

    const reqLv = Number(item.reqLevel) || 1;
    if (reqLv > 1 && (Number(student.pet.level) || 0) < reqLv) {
        return res.status(400).json({ success: false, message: `该${catCfg.label}需宠物达到 Lv.${reqLv} 才能解锁！` });
    }
    if (category === 'themeSkin' && item.forSpecies && student.pet.currentSkin !== item.forSpecies) {
        return res.status(400).json({ success: false, message: '该手办皮肤仅限对应御三家物种穿戴，请先切换对应物种！' });
    }
    if ((Number(student.pet.coins) || 0) < item.price) {
        return res.status(400).json({ success: false, message: `课堂币不足，购买「${item.name}」需要 ${item.price} 课堂币` });
    }

    dataStore.updateStudent(studentId, s => {
        s.pet.coins -= item.price;
        if (!Array.isArray(s.pet[catCfg.unlockedField])) s.pet[catCfg.unlockedField] = [...catCfg.defaults];
        if (!s.pet[catCfg.unlockedField].includes(itemId)) s.pet[catCfg.unlockedField].push(itemId);
        if (category === 'yardDecor') {
            if (!s.pet.yardDecor || typeof s.pet.yardDecor !== 'object') {
                s.pet.yardDecor = { left: 'decor_left_plant', right: null, top: null };
            }
            s.pet.yardDecor[item.slot] = itemId;
        } else if (catCfg.currentField) {
            s.pet[catCfg.currentField] = itemId;
        }
    });

    dataStore.addLog(
        catCfg.logType,
        `购买并装扮了${catCfg.label}「${item.name}」，消耗 ${item.price} 课堂币`,
        student.id,
        student.displayName,
        student.displayName,
        { ip: getClientIp(req), deviceId: getClientDeviceId(req), coinsSpent: item.price, itemType: category, itemId, itemName: item.name }
    );
    broadcaster.broadcastScoreUpdate(student, `兑换${catCfg.label}`, -item.price, 0, 'self');

    const firstSetBonusCoins = tryGrantFirstSetBonus(studentId, req);
    const periodKey = getCurrentPeriodKey(dataStore.getConfig());
    const badgeMap = computeClassHonorBadges(dataStore.getAllSafeStudents(), periodKey);
    res.json({ success: true, firstSetBonusCoins, student: attachStudentHonors(dataStore.getSafeStudentById(studentId), badgeMap, periodKey) });
});

router.post('/wardrobe/equip', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();
    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '当前课堂模式下禁止更换装扮' });
    }

    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });

    const payload = req.body || {};
    const normPet = dataStore.normalizePetCosmetics(student.pet);

    const checkOwned = (category, itemId) => {
        if (!itemId || itemId === 'none' || itemId === 'auto') return { ok: true, id: null };
        const catCfg = WARDROBE_CATEGORIES[category];
        const item = catCfg.catalog.find(x => x.id === itemId);
        if (!item) return { ok: false, message: `无效的${catCfg.label}: ${itemId}` };
        const unlocked = Array.isArray(normPet[catCfg.unlockedField]) ? normPet[catCfg.unlockedField] : catCfg.defaults;
        if ((item.price > 0 || item.unlockType === 'milestone') && !unlocked.includes(itemId)) {
            return { ok: false, message: `${catCfg.label}「${item.name}」尚未解锁` };
        }
        return { ok: true, id: itemId, item };
    };

    const checks = [
        ['base', payload.currentBase],
        ['floater', payload.currentFloater],
        ['aura', payload.currentAura],
        ['palette', payload.currentPalette],
        ['themeSkin', payload.currentThemeSkin],
        ['bg', payload.currentBackground],
        ['frame', payload.currentFrame],
        ['title', payload.currentTitle]
    ];
    for (const [cat, val] of checks) {
        if (val !== undefined) {
            const r = checkOwned(cat, val);
            if (!r.ok) return res.status(403).json({ success: false, message: r.message });
        }
    }

    if (payload.yardDecor && typeof payload.yardDecor === 'object') {
        for (const slot of ['left', 'right', 'top']) {
            const did = payload.yardDecor[slot];
            if (did) {
                const r = checkOwned('yardDecor', did);
                if (!r.ok) return res.status(403).json({ success: false, message: r.message });
                if (r.item.slot !== slot) return res.status(400).json({ success: false, message: '庭院摆件槽位不匹配' });
            }
        }
    }

    if (Array.isArray(payload.accessories)) {
        const unlockedAccs = Array.isArray(student.pet.unlockedAccessories) ? student.pet.unlockedAccessories : [];
        for (const accId of payload.accessories) {
            if (typeof accId !== 'string' || accId.startsWith('face_')) continue;
            const cfg = OFFICIAL_ACCESSORIES[accId];
            if (!cfg) return res.status(400).json({ success: false, message: `无效的配饰ID: ${accId}` });
            if (cfg.price > 0 && !unlockedAccs.includes(accId)) {
                return res.status(403).json({ success: false, message: `配饰「${cfg.name}」尚未购买解锁` });
            }
        }
    }

    dataStore.updateStudent(studentId, s => {
        if (payload.currentBase !== undefined) s.pet.currentBase = payload.currentBase || 'base_none';
        if (payload.currentFloater !== undefined) s.pet.currentFloater = payload.currentFloater || 'float_none';
        if (payload.currentAura !== undefined) s.pet.currentAura = payload.currentAura || 'aura_none';
        if (payload.currentPalette !== undefined) s.pet.currentPalette = payload.currentPalette || 'palette_original';
        if (payload.currentThemeSkin !== undefined) s.pet.currentThemeSkin = payload.currentThemeSkin || null;
        if (payload.currentBackground !== undefined) {
            s.pet.currentBackground = (payload.currentBackground === 'auto' || !payload.currentBackground) ? null : payload.currentBackground;
        }
        if (payload.currentFrame !== undefined) s.pet.currentFrame = payload.currentFrame || 'default_wood';
        if (payload.currentTitle !== undefined) s.pet.currentTitle = (payload.currentTitle === 'none' || !payload.currentTitle) ? null : payload.currentTitle;
        if (payload.yardDecor && typeof payload.yardDecor === 'object') {
            s.pet.yardDecor = {
                left: payload.yardDecor.left || null,
                right: payload.yardDecor.right || null,
                top: payload.yardDecor.top || null
            };
        }
        if (Array.isArray(payload.accessories)) {
            s.pet.accessories = payload.accessories.filter(a => typeof a === 'string').slice(0, 15);
        }
        if (typeof payload.colorHue === 'number' && !isNaN(payload.colorHue)) {
            s.pet.colorHue = Math.max(0, Math.min(360, payload.colorHue));
        }
    });

    broadcaster.broadcastStudentUpdate(studentId);
    const firstSetBonusCoins = tryGrantFirstSetBonus(studentId, req);
    const periodKey = getCurrentPeriodKey(dataStore.getConfig());
    const badgeMap = computeClassHonorBadges(dataStore.getAllSafeStudents(), periodKey);
    res.json({ success: true, firstSetBonusCoins, student: attachStudentHonors(dataStore.getSafeStudentById(studentId), badgeMap, periodKey) });
});

router.post('/wardrobe/preset', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();
    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '当前课堂模式下禁止操作穿搭方案' });
    }
    const slotIndex = Number(req.body?.slotIndex);
    const action = req.body?.action;
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 2) {
        return res.status(400).json({ success: false, message: '方案槽位必须为 0~2' });
    }

    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });
    const normPet = dataStore.normalizePetCosmetics(student.pet);

    if (action === 'delete') {
        dataStore.updateStudent(studentId, s => {
            if (!Array.isArray(s.pet.outfitPresets)) s.pet.outfitPresets = [null, null, null];
            s.pet.outfitPresets[slotIndex] = null;
        });
        return res.json({ success: true, student: dataStore.getSafeStudentById(studentId) });
    }

    if (action === 'apply') {
        const preset = normPet.outfitPresets[slotIndex];
        if (!preset) return res.status(404).json({ success: false, message: '该方案槽暂无保存的穿搭' });
        dataStore.updateStudent(studentId, s => {
            s.pet.currentBase = preset.currentBase || 'base_none';
            s.pet.currentFloater = preset.currentFloater || 'float_none';
            s.pet.currentAura = preset.currentAura || 'aura_none';
            s.pet.currentPalette = preset.currentPalette || 'palette_original';
            s.pet.currentThemeSkin = preset.currentThemeSkin || null;
            s.pet.currentBackground = preset.currentBackground || null;
            s.pet.currentFrame = preset.currentFrame || 'default_wood';
            s.pet.currentTitle = preset.currentTitle || null;
            s.pet.yardDecor = preset.yardDecor || { left: 'decor_left_plant', right: null, top: null };
        });
        const firstSetBonusCoins = tryGrantFirstSetBonus(studentId, req);
        broadcaster.broadcastStudentUpdate(studentId);
        const periodKey = getCurrentPeriodKey(dataStore.getConfig());
        const badgeMap = computeClassHonorBadges(dataStore.getAllSafeStudents(), periodKey);
        return res.json({ success: true, firstSetBonusCoins, student: attachStudentHonors(dataStore.getSafeStudentById(studentId), badgeMap, periodKey) });
    }

    if (action === 'save') {
        const snapshot = req.body?.snapshot && typeof req.body.snapshot === 'object' ? req.body.snapshot : normPet;
        const setInfo = resolveActiveOutfitSet(snapshot);
        const safeName = setInfo.activeSet ? `${setInfo.activeSet.name}风` : `方案 ${slotIndex + 1}`;
        dataStore.updateStudent(studentId, s => {
            if (!Array.isArray(s.pet.outfitPresets)) s.pet.outfitPresets = [null, null, null];
            s.pet.outfitPresets[slotIndex] = {
                name: safeName,
                currentBase: snapshot.currentBase || 'base_none',
                currentFloater: snapshot.currentFloater || 'float_none',
                currentAura: snapshot.currentAura || 'aura_none',
                currentPalette: snapshot.currentPalette || 'palette_original',
                currentThemeSkin: snapshot.currentThemeSkin || null,
                currentBackground: snapshot.currentBackground || null,
                currentFrame: snapshot.currentFrame || 'default_wood',
                currentTitle: snapshot.currentTitle || null,
                yardDecor: snapshot.yardDecor || { left: 'decor_left_plant', right: null, top: null },
                savedAt: new Date().toISOString()
            };
        });
        return res.json({ success: true, student: dataStore.getSafeStudentById(studentId) });
    }

    return res.status(400).json({ success: false, message: '无效的方案操作' });
});

router.post('/gacha/draw', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();
    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '当前课堂模式下禁止开启潮玩盲盒机' });
    }

    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });
    const normPet = dataStore.normalizePetCosmetics(student.pet);

    const today = getTodayKey();
    const tickets = Number(normPet.gachaTickets) || 0;
    const useTicket = tickets > 0;
    const todayCount = normPet.dailyGachaDate === today ? (Number(normPet.dailyGachaCount) || 0) : 0;
    if (!useTicket) {
        if (todayCount >= GACHA_CONFIG.dailyLimit) {
            return res.status(400).json({ success: false, message: `付费盲盒每天最多抽 ${GACHA_CONFIG.dailyLimit} 次哦（升级送的免费盲盒券不限次数）！` });
        }
        if ((Number(student.pet.coins) || 0) < GACHA_CONFIG.cost) {
            return res.status(400).json({ success: false, message: `开启盲盒需要 ${GACHA_CONFIG.cost} 课堂币，当前余额不足` });
        }
    }

    const normalPool = [];
    for (const catKey of ['base', 'floater', 'aura', 'palette', 'yardDecor']) {
        const cfg = WARDROBE_CATEGORIES[catKey];
        for (const item of cfg.catalog) {
            if (item.price > 0 && item.unlockType !== 'milestone') {
                normalPool.push({ category: catKey, item, unlockedField: cfg.unlockedField, defaults: cfg.defaults });
            }
        }
    }

    const skinPool = THEME_SKINS_CATALOG.map(item => ({
        category: 'themeSkin',
        item,
        unlockedField: 'unlockedThemeSkins',
        defaults: []
    }));
    const preferredSkins = skinPool.filter(x => x.item.forSpecies === student.pet.currentSkin);
    const hitSkin = Math.random() < 0.08 && skinPool.length > 0;
    const chosenPool = hitSkin ? (preferredSkins.length > 0 ? preferredSkins : skinPool) : normalPool;
    const picked = chosenPool[Math.floor(Math.random() * chosenPool.length)];

    const ownedList = Array.isArray(normPet[picked.unlockedField]) ? normPet[picked.unlockedField] : picked.defaults;
    const isDuplicate = ownedList.includes(picked.item.id);

    dataStore.updateStudent(studentId, s => {
        if (useTicket) {
            s.pet.gachaTickets = Math.max(0, (Number(s.pet.gachaTickets) || 0) - 1);
        } else {
            s.pet.coins -= GACHA_CONFIG.cost;
            if (s.pet.dailyGachaDate !== today) {
                s.pet.dailyGachaDate = today;
                s.pet.dailyGachaCount = 0;
            }
            s.pet.dailyGachaCount = (Number(s.pet.dailyGachaCount) || 0) + 1;
        }
        if (!Array.isArray(s.pet[picked.unlockedField])) s.pet[picked.unlockedField] = [...picked.defaults];
        if (isDuplicate) {
            s.pet.coins += GACHA_CONFIG.duplicateRefundCoins;
            s.pet.gachaShards = (Number(s.pet.gachaShards) || 0) + GACHA_CONFIG.duplicateShards;
        } else {
            s.pet[picked.unlockedField].push(picked.item.id);
        }
    });

    const costLabel = useTicket ? '使用1张免费盲盒券' : `花费${GACHA_CONFIG.cost}币`;
    dataStore.addLog(
        'gacha_draw',
        isDuplicate
            ? `${costLabel}开启潮玩盲盒抽到重复「${picked.item.name}」，返还 ${GACHA_CONFIG.duplicateRefundCoins} 币 + ${GACHA_CONFIG.duplicateShards} 幸运碎片`
            : `${costLabel}开启潮玩盲盒惊喜解锁「${picked.item.name}」！`,
        student.id,
        student.displayName,
        student.displayName,
        { ip: getClientIp(req), deviceId: getClientDeviceId(req), category: picked.category, itemId: picked.item.id, isDuplicate, usedTicket: useTicket }
    );
    const netCoinsDelta = (useTicket ? 0 : -GACHA_CONFIG.cost) + (isDuplicate ? GACHA_CONFIG.duplicateRefundCoins : 0);
    if (netCoinsDelta !== 0) {
        broadcaster.broadcastScoreUpdate(student, '潮玩盲盒', netCoinsDelta, 0, 'self');
    }

    const periodKey = getCurrentPeriodKey(dataStore.getConfig());
    const badgeMap = computeClassHonorBadges(dataStore.getAllSafeStudents(), periodKey);
    res.json({
        success: true,
        usedTicket: useTicket,
        isDuplicate,
        reward: { category: picked.category, id: picked.item.id, name: picked.item.name, icon: picked.item.icon || '🎁' },
        refundCoins: isDuplicate ? GACHA_CONFIG.duplicateRefundCoins : 0,
        shardsGained: isDuplicate ? GACHA_CONFIG.duplicateShards : 0,
        student: attachStudentHonors(dataStore.getSafeStudentById(studentId), badgeMap, periodKey)
    });
});

router.post('/gacha/exchange', (req, res) => {
    const studentId = req.session.studentId;
    const permissions = dataStore.getPermissions();
    if (!hasFreeActivityAccess(studentId, permissions)) {
        return res.status(403).json({ success: false, message: '当前课堂模式下禁止兑换盲盒碎片' });
    }

    const { category, itemId } = req.body || {};
    const catCfg = WARDROBE_CATEGORIES[category];
    if (!catCfg || !['base', 'floater', 'aura', 'palette', 'yardDecor', 'themeSkin'].includes(category)) {
        return res.status(400).json({ success: false, message: '该分类不支持碎片兑换' });
    }
    const item = catCfg.catalog.find(x => x.id === itemId);
    if (!item || item.unlockType === 'milestone' || item.price === 0) {
        return res.status(400).json({ success: false, message: '该物品不可通过碎片兑换' });
    }
    if (category !== 'themeSkin' && item.price > GACHA_CONFIG.normalMaxPrice) {
        return res.status(400).json({ success: false, message: `常规装扮碎片兑换仅限 ${GACHA_CONFIG.normalMaxPrice} 币以内款` });
    }

    const needShards = category === 'themeSkin' ? GACHA_CONFIG.themeSkinExchangeShards : GACHA_CONFIG.normalExchangeShards;
    const student = dataStore.getStudentById(studentId);
    if (!student) return res.status(404).json({ success: false, message: '学生未找到' });
    const normPet = dataStore.normalizePetCosmetics(student.pet);
    if (normPet.gachaShards < needShards) {
        return res.status(400).json({ success: false, message: `幸运碎片不足，需要 ${needShards} 个碎片（当前 ${normPet.gachaShards} 个）` });
    }
    const unlocked = Array.isArray(normPet[catCfg.unlockedField]) ? normPet[catCfg.unlockedField] : catCfg.defaults;
    if (unlocked.includes(itemId)) {
        return res.status(400).json({ success: false, message: '已拥有该装扮，无需重复兑换' });
    }

    dataStore.updateStudent(studentId, s => {
        s.pet.gachaShards = (Number(s.pet.gachaShards) || 0) - needShards;
        if (!Array.isArray(s.pet[catCfg.unlockedField])) s.pet[catCfg.unlockedField] = [...catCfg.defaults];
        s.pet[catCfg.unlockedField].push(itemId);
    });

    dataStore.addLog(
        'gacha_exchange',
        `消耗 ${needShards} 幸运碎片兑换了「${item.name}」`,
        student.id,
        student.displayName,
        student.displayName,
        { ip: getClientIp(req), deviceId: getClientDeviceId(req), category, itemId, shardsSpent: needShards }
    );

    const firstSetBonusCoins = tryGrantFirstSetBonus(studentId, req);
    const periodKey = getCurrentPeriodKey(dataStore.getConfig());
    const badgeMap = computeClassHonorBadges(dataStore.getAllSafeStudents(), periodKey);
    res.json({ success: true, firstSetBonusCoins, student: attachStudentHonors(dataStore.getSafeStudentById(studentId), badgeMap, periodKey) });
});

module.exports = router;
