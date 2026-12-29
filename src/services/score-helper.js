const dataStore = require('./data-store');
const broadcaster = require('../ws/broadcaster');
const { getCurrentPeriodKey } = require('./ranking-helper');

const SCORE_TO_COIN_RATE = 5;

function recordPeriodGrowth(pet, growthDelta, periodKey) {
    if (!pet) return;
    const delta = Number(growthDelta) || 0;
    if (delta <= 0) return;
    pet.totalEarnedScore = (Number(pet.totalEarnedScore) || 0) + delta;
    if (pet.periodKey !== periodKey) {
        pet.periodKey = periodKey;
        pet.periodScore = 0;
    }
    pet.periodScore = (Number(pet.periodScore) || 0) + delta;
}

function getEvolutionStage(level) {
    const lv = Number(level) || 0;
    if (lv <= 0) return 0;
    if (lv >= 10) return 4;
    if (lv >= 7) return 3;
    if (lv >= 4) return 2;
    return 1;
}

function addPetExpWithEvolution(pet, expDelta) {
    if (!pet) {
        return { leveledUp: false, oldLevel: 0, newLevel: 0, oldStage: 0, newStage: 0, evolved: false, reachedMax: false };
    }
    const oldLevel = Number(pet.level) || 0;
    const oldStage = getEvolutionStage(oldLevel);
    let leveledUp = false;
    const delta = Number(expDelta) || 0;

    if (delta > 0 && oldLevel < 10) {
        pet.exp = (Number(pet.exp) || 0) + delta;
        while ((Number(pet.level) || 0) < 10) {
            const curLevel = Number(pet.level) || 0;
            const reqExp = curLevel === 0 ? 30 : curLevel * 100;
            if (pet.exp >= reqExp) {
                pet.exp -= reqExp;
                pet.level = curLevel + 1;
                leveledUp = true;
            } else {
                break;
            }
        }
        if ((Number(pet.level) || 0) >= 10) {
            pet.level = 10;
            pet.exp = 0;
            if (!Array.isArray(pet.dex)) pet.dex = [];
            const gen = pet.generation || 1;
            const alreadyRecorded = pet.dex.some(item => item.skinId === pet.currentSkin && item.generation === gen);
            if (!alreadyRecorded) {
                pet.dex.push({
                    skinId: pet.currentSkin,
                    generation: gen,
                    level: 10,
                    completedAt: new Date().toISOString()
                });
            }
        }
    }

    const newLevel = Number(pet.level) || 0;
    const newStage = getEvolutionStage(newLevel);
    const gachaTicketsGained = newLevel > oldLevel ? (newLevel - oldLevel) : 0;
    if (gachaTicketsGained > 0) {
        pet.gachaTickets = (Number(pet.gachaTickets) || 0) + gachaTicketsGained;
    }
    return {
        leveledUp,
        oldLevel,
        newLevel,
        oldStage,
        newStage,
        evolved: newStage > oldStage,
        reachedMax: newLevel === 10 && oldLevel < 10,
        gachaTicketsGained
    };
}

function broadcastPetLevelUpIfNeeded(student, evoResult) {
    if (!student || !evoResult || !evoResult.leveledUp) return;
    broadcaster.broadcastAll('pet_level_up', {
        studentId: student.id,
        displayName: student.displayName,
        oldLevel: evoResult.oldLevel,
        newLevel: evoResult.newLevel,
        oldStage: evoResult.oldStage,
        newStage: evoResult.newStage,
        evolved: evoResult.evolved,
        reachedMax: evoResult.reachedMax,
        gachaTicketsGained: evoResult.gachaTicketsGained || 0,
        skinId: student.pet?.currentSkin
    });
}

function resolveScoreChangeParams({
    coinsDelta = 0,
    rawCoinsDelta = null,
    fullnessDelta = 0,
    reason = '课堂表现优异',
    logType = null,
    operator = '教师',
    applyMultiplier = true,
    source = null
} = {}) {
    const isRawMode = rawCoinsDelta !== null && rawCoinsDelta !== undefined;
    const basePoints = Number(coinsDelta) || 0;
    const actualCoins = isRawMode
        ? (Number(rawCoinsDelta) || 0)
        : (applyMultiplier ? basePoints * SCORE_TO_COIN_RATE : basePoints);
    const expGain = isRawMode
        ? Math.max(0, actualCoins * 2)
        : Math.max(0, basePoints * 10);
    const growthGain = actualCoins > 0 ? actualCoins : 0;
    const fDelta = Number(fullnessDelta) || 0;
    const resolvedLogType = logType || (actualCoins >= 0 ? 'score_add' : 'score_deduct');
    const scoreDesc = (!isRawMode && applyMultiplier && basePoints !== 0)
        ? `${basePoints > 0 ? '+' : ''}${basePoints}分 / ${actualCoins >= 0 ? '+' : ''}${actualCoins}币`
        : `${actualCoins >= 0 ? '+' : ''}${actualCoins}币`;
    const resolvedSource = source || (operator === '作业平台' ? 'homework' : 'teacher');
    return {
        actualCoins,
        expGain,
        growthGain,
        fDelta,
        reason,
        resolvedLogType,
        scoreDesc,
        operator,
        resolvedSource
    };
}

function mutateStudentScoreInMemory(s, params, currentPeriodKey) {
    const oldLevel = Number(s.pet.level) || 0;
    const rawCoins = (s.pet.coins || 0) + params.actualCoins;
    if (params.actualCoins < 0 && rawCoins < 0 && oldLevel === 0) {
        s.pet.isCracked = true;
    } else if (params.actualCoins > 0) {
        s.pet.isCracked = false;
    }

    s.pet.coins = Math.max(0, rawCoins);
    s.pet.fullness = Math.min(100, Math.max(0, (s.pet.fullness || 0) + params.fDelta));

    if (params.growthGain > 0) {
        recordPeriodGrowth(s.pet, params.growthGain, currentPeriodKey);
    }

    let evoResult = null;
    if (params.expGain > 0 && oldLevel < 10) {
        evoResult = addPetExpWithEvolution(s.pet, params.expGain);
    }
    return evoResult;
}

/**
 * 给指定学生应用积分/饱腹度变更，统一处理孵化、进化、满级入库与 WebSocket 广播
 */
function applyStudentScoreChange(studentId, options = {}) {
    const params = resolveScoreChangeParams(options);
    const currentPeriodKey = getCurrentPeriodKey(dataStore.getConfig());
    let evoResult = null;

    const student = dataStore.updateStudent(studentId, s => {
        evoResult = mutateStudentScoreInMemory(s, params, currentPeriodKey);
    });

    if (!student) return null;

    broadcastPetLevelUpIfNeeded(student, evoResult);

    dataStore.addLog(
        params.resolvedLogType,
        `${params.reason} (${params.scoreDesc}, ${params.fDelta >= 0 ? '+' : ''}${params.fDelta}%饱腹)`,
        student.id,
        student.displayName,
        params.operator,
        options.logMeta || null
    );
    broadcaster.broadcastScoreUpdate(student, params.reason, params.actualCoins, params.fDelta, params.resolvedSource);

    return { student, coinsDelta: params.actualCoins, leveledUp: Boolean(evoResult?.leveledUp) };
}

/**
 * 批量给多名学生应用相同的积分/饱腹度变更（内存中一次性计算，统一落盘与记录日志）
 */
function applyBatchStudentScoreChange(studentIds = [], options = {}) {
    if (!Array.isArray(studentIds) || studentIds.length === 0) {
        return { count: 0, results: [], coinsDelta: 0 };
    }
    const params = resolveScoreChangeParams(options);
    const currentPeriodKey = getCurrentPeriodKey(dataStore.getConfig());
    const results = [];

    dataStore.updateStudentsBatch(studentIds, s => {
        const evoResult = mutateStudentScoreInMemory(s, params, currentPeriodKey);
        results.push({ student: s, evoResult });
    });

    if (results.length === 0) {
        return { count: 0, results: [], coinsDelta: params.actualCoins };
    }

    const logDetail = `${params.reason} (${params.scoreDesc}, ${params.fDelta >= 0 ? '+' : ''}${params.fDelta}%饱腹)`;
    dataStore.addLogsBatch(results.map(({ student }) => ({
        type: params.resolvedLogType,
        detail: logDetail,
        studentId: student.id,
        studentName: student.displayName,
        operator: params.operator
    })));

    for (const { student, evoResult } of results) {
        broadcastPetLevelUpIfNeeded(student, evoResult);
        broadcaster.broadcastScoreUpdate(student, params.reason, params.actualCoins, params.fDelta, params.resolvedSource);
    }

    return {
        count: results.length,
        results,
        coinsDelta: params.actualCoins
    };
}

function applyTrainingReward(studentId, challenge, artifact = {}) {
    const params = resolveScoreChangeParams({
        coinsDelta: challenge.points, reason: '编程训练营：'+challenge.title,
        logType: 'training_reward', operator: '编程训练营', source: 'training'
    });
    const periodKey = getCurrentPeriodKey(dataStore.getConfig());
    let evoResult;
    const result = dataStore.commitTrainingReward(studentId, challenge.id, student => {
        evoResult = mutateStudentScoreInMemory(student, params, periodKey);
        student.trainingCompleted = { ...(student.trainingCompleted || {}),
            [challenge.id]: { points: challenge.points, at: new Date().toISOString(), version:challenge.revision,
                title:challenge.title, program:artifact.program||null, evidence:artifact.evidence||[] } };
    });
    if (!result) return null;
    const {student,first} = result;
    if (first) {
        dataStore.addLog('training_reward', params.reason+' ('+params.scoreDesc+')', student.id, student.displayName, params.operator);
        broadcastPetLevelUpIfNeeded(student, evoResult);
        broadcaster.broadcastScoreUpdate(student, params.reason, params.actualCoins, 0, params.resolvedSource);
    }
    return { earned:first?challenge.points:0, coinsAdded:first?params.actualCoins:0, coins:student.pet.coins };
}

module.exports = {
    applyTrainingReward,
    SCORE_TO_COIN_RATE,
    recordPeriodGrowth,
    applyStudentScoreChange,
    applyBatchStudentScoreChange,
    getEvolutionStage,
    addPetExpWithEvolution,
    broadcastPetLevelUpIfNeeded
};
