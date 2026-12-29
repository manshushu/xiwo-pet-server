'use strict';

// 45位默认学生姓名库
const DEFAULT_STUDENT_NAMES = ['学生01', '学生02', '学生03', '学生04', '学生05', '学生06', '学生07', '学生08', '学生09', '学生10', '学生11', '学生12', '学生13', '学生14', '学生15', '学生16', '学生17', '学生18', '学生19', '学生20', '学生21', '学生22', '学生23', '学生24', '学生25', '学生26', '学生27', '学生28', '学生29', '学生30', '学生31', '学生32', '学生33', '学生34', '学生35', '学生36', '学生37', '学生38', '学生39', '学生40', '学生41', '学生42', '学生43', '学生44', '学生45'];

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
