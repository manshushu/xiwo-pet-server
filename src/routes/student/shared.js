'use strict';

const dataStore = require('../../services/data-store');
const broadcaster = require('../../ws/broadcaster');
const { getClientIp, getClientDeviceId, isDefaultStudentPassword } = require('../../services/security-helper');
const { computeStudentMetrics, evaluateMilestoneUnlocks } = require('../../services/ranking-helper');
const {
    SKINS_CATALOG,
    ACCESSORIES_CATALOG,
    FOODS_CATALOG,
    BACKGROUNDS_CATALOG,
    FRAMES_CATALOG,
    TITLES_CATALOG,
    BASES_CATALOG,
    FLOATERS_CATALOG,
    AURAS_CATALOG,
    PALETTES_CATALOG,
    THEME_SKINS_CATALOG,
    YARD_DECOR_CATALOG,
    GACHA_CONFIG,
    resolveActiveOutfitSet
} = require('../../public/shared/js/skins-catalog');

const DAILY_HIGHFIVE_EXP_LIMIT = 5;
const DAILY_TREAT_LIMIT = 5;
const DAILY_TREAT_PER_TARGET_LIMIT = 2;

function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

// 从全局共享目录自动构建服务端官方查表（前后端单一数据源，防篡改）
const OFFICIAL_SKINS = Object.fromEntries(
    SKINS_CATALOG.map(s => [s.id, { name: s.name, price: s.price, reqLevel: s.reqLevel || 1, isStarter: Boolean(s.isStarter) }])
);

const OFFICIAL_ACCESSORIES = Object.fromEntries(
    ACCESSORIES_CATALOG.map(a => [a.id, { name: a.name, price: Number(a.price) || 0, slot: a.slot, isPremium: Boolean(a.isPremium) }])
);

const OFFICIAL_FOODS = Object.fromEntries(
    FOODS_CATALOG.map(f => [f.id, { name: f.name, cost: f.cost, fullnessBoost: f.fullnessBoost, expBoost: f.expBoost }])
);

const OFFICIAL_BACKGROUNDS = Object.fromEntries(
    BACKGROUNDS_CATALOG.map(b => [b.id, { name: b.name, price: Number(b.price) || 0, reqLevel: b.reqLevel || 1 }])
);

const OFFICIAL_FRAMES = Object.fromEntries(
    FRAMES_CATALOG.map(f => [f.id, { name: f.name, price: Number(f.price) || 0, reqLevel: f.reqLevel || 1 }])
);

const OFFICIAL_TITLES = Object.fromEntries(
    TITLES_CATALOG.map(t => [t.id, { name: t.name, price: Number(t.price) || 0, reqLevel: t.reqLevel || 1 }])
);

const WARDROBE_CATEGORIES = {
    base: { catalog: BASES_CATALOG, unlockedField: 'unlockedBases', currentField: 'currentBase', defaults: ['base_none'], label: '展台底座', logType: 'wardrobe_buy' },
    floater: { catalog: FLOATERS_CATALOG, unlockedField: 'unlockedFloaters', currentField: 'currentFloater', defaults: ['float_none', 'float_book'], label: '悬浮随从', logType: 'wardrobe_buy' },
    aura: { catalog: AURAS_CATALOG, unlockedField: 'unlockedAuras', currentField: 'currentAura', defaults: ['aura_none', 'aura_stars', 'aura_sakura', 'aura_notes', 'aura_fire', 'aura_snow'], label: '伴生光效', logType: 'wardrobe_buy' },
    palette: { catalog: PALETTES_CATALOG, unlockedField: 'unlockedPalettes', currentField: 'currentPalette', defaults: ['palette_original'], label: '异色涂装', logType: 'wardrobe_buy' },
    themeSkin: { catalog: THEME_SKINS_CATALOG, unlockedField: 'unlockedThemeSkins', currentField: 'currentThemeSkin', defaults: [], label: '主题手办皮肤', logType: 'wardrobe_buy' },
    yardDecor: { catalog: YARD_DECOR_CATALOG, unlockedField: 'unlockedYardDecor', currentField: null, defaults: ['decor_left_plant'], label: '庭院摆件', logType: 'wardrobe_buy' },
    bg: { catalog: BACKGROUNDS_CATALOG, unlockedField: 'unlockedBackgrounds', currentField: 'currentBackground', defaults: ['sunny_courtyard'], label: '庭院背景', logType: 'bg_buy' },
    frame: { catalog: FRAMES_CATALOG, unlockedField: 'unlockedFrames', currentField: 'currentFrame', defaults: ['default_wood'], label: '名片边框', logType: 'frame_buy' },
    title: { catalog: TITLES_CATALOG, unlockedField: 'unlockedTitles', currentField: 'currentTitle', defaults: ['classroom_rookie'], label: '荣誉称号', logType: 'title_buy' }
};

function syncStudentMilestones(studentId, periodKey) {
    const raw = dataStore.getStudentById(studentId);
    if (!raw || !raw.pet) return [];
    let unlocked = [];
    dataStore.updateStudent(studentId, s => {
        const hadMissing =
            !Array.isArray(s.pet.unlockedBases) ||
            !Array.isArray(s.pet.unlockedFloaters) ||
            !Array.isArray(s.pet.unlockedAuras) ||
            !Array.isArray(s.pet.unlockedPalettes);
        unlocked = evaluateMilestoneUnlocks(s, periodKey);
        if (!hadMissing && unlocked.length === 0) {
            return false;
        }
    });
    return unlocked;
}

function tryGrantFirstSetBonus(studentId, req) {
    const raw = dataStore.getStudentById(studentId);
    if (!raw || !raw.pet || raw.pet.firstSetRewardClaimed) return 0;
    const { activeSet } = resolveActiveOutfitSet(raw.pet);
    if (!activeSet) return 0;

    let granted = 0;
    const updated = dataStore.updateStudent(studentId, s => {
        if (!s.pet.firstSetRewardClaimed && resolveActiveOutfitSet(s.pet).activeSet) {
            s.pet.firstSetRewardClaimed = true;
            s.pet.coins = (Number(s.pet.coins) || 0) + 10;
            granted = 10;
        }
    });
    if (granted > 0 && updated) {
        dataStore.addLog(
            'first_set_bonus',
            `首次激活「${activeSet.name}」主题套装，获赠 +${granted} 课堂币！`,
            updated.id,
            updated.displayName,
            '系统奖励',
            { ip: getClientIp(req), deviceId: getClientDeviceId(req), setId: activeSet.id, coinsGain: granted }
        );
        broadcaster.broadcastScoreUpdate(updated, `首次激活${activeSet.name}套装`, granted, 0, 'system');
    }
    return granted;
}

// 学生鉴权中间件（增加账号冻结即时拦截与安全注入）
function requireStudent(req, res, next) {
    if (!req.session || (!req.session.role)) {
        return res.status(401).json({ success: false, message: '请先登录学生账号' });
    }

    if (req.session.role === 'teacher') {
        return next();
    }

    if (req.session.role === 'student') {
        const studentId = req.session.studentId;
        const student = dataStore.getStudentById(studentId);
        if (!student) {
            req.session.destroy();
            return res.status(401).json({ success: false, message: '学生档案不存在或已被注销' });
        }
        if (student.status === 'frozen') {
            return res.status(403).json({ success: false, message: '该账号今日已被任课教师暂停使用' });
        }
        if (req.method === 'POST') {
            const defaultPwd = dataStore.getConfig().defaultStudentPassword || '123';
            if (isDefaultStudentPassword(student, defaultPwd)) {
                return res.status(403).json({
                    success: false,
                    code: 'MUST_CHANGE_PASSWORD',
                    message: '请先修改初始密码后再进行宠物操作'
                });
            }
        }
        req.student = student;
        return next();
    }

    return res.status(401).json({ success: false, message: '请先登录学生账号' });
}

function attachStudentHonors(safeStudent, badgeMap, periodKey) {
    if (!safeStudent) return safeStudent;
    const metrics = computeStudentMetrics(safeStudent, periodKey);
    const setInfo = resolveActiveOutfitSet(safeStudent.pet || {});
    return {
        ...safeStudent,
        rankInfo: metrics.rank,
        nextRankInfo: metrics.nextRank,
        honorScore: metrics.honorScore,
        activeSet: setInfo.activeSet,
        setProgress: setInfo.counts,
        honorBadges: badgeMap ? (badgeMap.get(safeStudent.id) || []) : []
    };
}

function hasFreeActivityAccess(studentId, permissions, { allowInOutfitCreate = true } = {}) {
    const mode = permissions?.currentMode || 'class';
    if (mode === 'dismissed') return false;
    if (mode === 'interactive' || mode === 'break') return true;
    if (mode === 'outfit_create') {
        return allowInOutfitCreate || Boolean(dataStore.getActiveStudentUnlock(studentId));
    }
    if (mode === 'class') {
        return Boolean(dataStore.getActiveStudentUnlock(studentId));
    }
    return false;
}

module.exports = {
    DAILY_HIGHFIVE_EXP_LIMIT,
    DAILY_TREAT_LIMIT,
    DAILY_TREAT_PER_TARGET_LIMIT,
    OFFICIAL_SKINS,
    OFFICIAL_ACCESSORIES,
    OFFICIAL_FOODS,
    OFFICIAL_BACKGROUNDS,
    OFFICIAL_FRAMES,
    OFFICIAL_TITLES,
    WARDROBE_CATEGORIES,
    SKINS_CATALOG,
    THEME_SKINS_CATALOG,
    GACHA_CONFIG,
    resolveActiveOutfitSet,
    getTodayKey,
    syncStudentMilestones,
    tryGrantFirstSetBonus,
    requireStudent,
    attachStudentHonors,
    hasFreeActivityAccess
};
