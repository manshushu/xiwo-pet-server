'use strict';

// 45位默认学生姓名库
const DEFAULT_STUDENT_NAMES = [
    '张晨', '李子涵', '王宇轩', '赵梓晴', '刘俊杰', '陈雨桐', '杨浩宇', '黄欣怡', '周博文', '吴若曦',
    '徐泽宇', '孙梦琪', '马天佑', '朱诗涵', '胡逸飞', '郭嘉欣', '何锦程', '高雅楠', '林子墨', '罗思源',
    '郑凯文', '梁晓峰', '谢佳怡', '宋子恒', '唐语嫣', '许振轩', '韩依诺', '冯嘉豪', '邓雅婷', '曹煜晨',
    '彭宇辰', '曾楚涵', '萧天逸', '田雨馨', '董子轩', '袁若水', '潘俊宇', '于梦瑶', '蒋浩然', '蔡佳颖',
    '余明轩', '叶梓涵', '杜宇飞', '苏若琳', '魏宏远'
];

function createDefaultPet() {
    return {
        level: 0,
        exp: 0,
        fullness: 80,
        coins: 60,
        currentSkin: 'default_cat',
        currentBackground: null,
        currentFrame: 'default_wood',
        currentTitle: 'classroom_rookie',
        currentBase: 'base_none',
        currentFloater: 'float_none',
        currentAura: 'aura_none',
        currentPalette: 'palette_original',
        currentThemeSkin: null,
        yardDecor: { left: 'decor_left_plant', right: null, top: null },
        currentOutfitId: null,
        unlockedSkins: ['default_cat'],
        unlockedBackgrounds: ['sunny_courtyard'],
        unlockedFrames: ['default_wood'],
        unlockedTitles: ['classroom_rookie'],
        unlockedAccessories: [],
        unlockedBases: ['base_none'],
        unlockedFloaters: ['float_none', 'float_book'],
        unlockedAuras: ['aura_none', 'aura_stars', 'aura_sakura', 'aura_notes', 'aura_fire', 'aura_snow'],
        unlockedPalettes: ['palette_original'],
        unlockedThemeSkins: [],
        unlockedYardDecor: ['decor_left_plant'],
        outfitPresets: [null, null, null],
        gachaShards: 0,
        gachaTickets: 0,
        firstSetRewardClaimed: false,
        dailyGachaDate: '',
        dailyGachaCount: 0,
        checkinDays: 0,
        hasChosenStarter: false,
        drawChances: 3,
        dex: [],
        generation: 1,
        isCracked: false,
        accessories: [],
        colorHue: 0,
        lastTouchTime: 0,
        lastFeedTime: 0,
        totalEarnedScore: 0,
        periodScore: 0,
        periodKey: '',
        popularity: 0,
        lastCheckinDate: '',
        lastHighfiveRewardDate: ''
    };
}

function normalizePetCosmetics(pet = {}) {
    const legacyAura = Array.isArray(pet.accessories)
        ? pet.accessories.find(a => typeof a === 'string' && a.startsWith('aura_'))
        : null;
    return {
        ...pet,
        currentBase: pet.currentBase || 'base_none',
        currentFloater: pet.currentFloater || 'float_none',
        currentAura: pet.currentAura || legacyAura || 'aura_none',
        currentPalette: pet.currentPalette || 'palette_original',
        currentThemeSkin: pet.currentThemeSkin || null,
        yardDecor: (pet.yardDecor && typeof pet.yardDecor === 'object')
            ? { left: pet.yardDecor.left || 'decor_left_plant', right: pet.yardDecor.right || null, top: pet.yardDecor.top || null }
            : { left: 'decor_left_plant', right: null, top: null },
        unlockedBases: Array.isArray(pet.unlockedBases) ? pet.unlockedBases : ['base_none'],
        unlockedFloaters: Array.isArray(pet.unlockedFloaters) ? pet.unlockedFloaters : ['float_none', 'float_book'],
        unlockedAuras: Array.isArray(pet.unlockedAuras)
            ? pet.unlockedAuras
            : ['aura_none', 'aura_stars', 'aura_sakura', 'aura_notes', 'aura_fire', 'aura_snow'],
        unlockedPalettes: Array.isArray(pet.unlockedPalettes) ? pet.unlockedPalettes : ['palette_original'],
        unlockedThemeSkins: Array.isArray(pet.unlockedThemeSkins) ? pet.unlockedThemeSkins : [],
        unlockedYardDecor: Array.isArray(pet.unlockedYardDecor) ? pet.unlockedYardDecor : ['decor_left_plant'],
        outfitPresets: Array.isArray(pet.outfitPresets) ? pet.outfitPresets : [null, null, null],
        gachaShards: Number(pet.gachaShards) || 0,
        gachaTickets: Number(pet.gachaTickets) || 0,
        firstSetRewardClaimed: Boolean(pet.firstSetRewardClaimed),
        dailyGachaDate: pet.dailyGachaDate || '',
        dailyGachaCount: Number(pet.dailyGachaCount) || 0,
        checkinDays: Number(pet.checkinDays) || (pet.lastCheckinDate ? 1 : 0)
    };
}

module.exports = {
    DEFAULT_STUDENT_NAMES,
    createDefaultPet,
    normalizePetCosmetics
};
