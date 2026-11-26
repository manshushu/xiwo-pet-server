const dataStore = require('./data-store');
const {
    SKINS_CATALOG,
    ACCESSORIES_CATALOG,
    FOODS_CATALOG,
    BACKGROUNDS_CATALOG,
    FRAMES_CATALOG,
    TITLES_CATALOG
} = require('../public/shared/js/skins-catalog');

const RECOVERABLE_TYPES = new Set([
    'visit_treat',
    'outfit_like',
    'feed',
    'skin_buy',
    'bg_buy',
    'frame_buy',
    'title_buy',
    'acc_buy'
]);

function getReqExpForLevel(level) {
    return level === 0 ? 30 : level * 100;
}

function getTotalExpBeforeLevel(level) {
    const lv = Math.max(0, Math.min(10, Number(level) || 0));
    let total = 0;
    for (let i = 0; i < lv; i++) {
        total += getReqExpForLevel(i);
    }
    return total;
}

function deductPetExp(pet, expLoss) {
    if (!pet) return;
    const loss = Math.max(0, Number(expLoss) || 0);
    if (loss <= 0) return;

    const currentLevel = Math.max(0, Math.min(10, Number(pet.level) || 0));
    const currentExp = currentLevel >= 10 ? 0 : Math.max(0, Number(pet.exp) || 0);
    let totalExp = Math.max(0, getTotalExpBeforeLevel(currentLevel) + currentExp - loss);

    let nextLevel = 0;
    while (nextLevel < 10) {
        const req = getReqExpForLevel(nextLevel);
        if (totalExp >= req) {
            totalExp -= req;
            nextLevel += 1;
        } else {
            break;
        }
    }

    pet.level = nextLevel;
    pet.exp = nextLevel >= 10 ? 0 : totalExp;
}

function deductPeriodGrowth(pet, growthLoss) {
    if (!pet) return;
    const loss = Math.max(0, Number(growthLoss) || 0);
    if (loss <= 0) return;
    pet.totalEarnedScore = Math.max(0, (Number(pet.totalEarnedScore) || 0) - loss);
    pet.periodScore = Math.max(0, (Number(pet.periodScore) || 0) - loss);
}

function findStudentByDisplayName(displayName) {
    if (!displayName) return null;
    const target = String(displayName).trim();
    return dataStore.getAllStudents().find(s => String(s.displayName || '').trim() === target) || null;
}

function findItemByName(catalog, itemName) {
    if (!itemName) return null;
    const clean = String(itemName).trim();
    return catalog.find(item => String(item.name || '').trim() === clean) || null;
}

function parseLogRecoveryPlan(log) {
    if (!log || !RECOVERABLE_TYPES.has(log.type)) return null;
    const meta = log.meta && typeof log.meta === 'object' ? log.meta : {};
    const detail = String(log.detail || '');

    if (log.type === 'visit_treat') {
        let targetStudentId = meta.targetStudentId || null;
        if (!targetStudentId) {
            const m = detail.match(/^到\s+(.+?)\s+的小窝串门并投喂/);
            if (m && m[1]) {
                const found = findStudentByDisplayName(m[1]);
                if (found) targetStudentId = found.id;
            }
        }
        const coinsMatch = detail.match(/\(-(\d+)币\)/);
        const coinsSpent = Number(meta.coinsSpent ?? (coinsMatch ? coinsMatch[1] : 3)) || 3;
        return {
            type: 'visit_treat',
            studentId: log.studentId,
            coinsRefund: coinsSpent,
            visitorExpLoss: Number(meta.visitorExpGain ?? 5) || 5,
            visitorPeriodLoss: Number(meta.visitorPeriodGain ?? 5) || 5,
            targetStudentId,
            targetFullnessLoss: Number(meta.targetFullnessGain ?? 10) || 10,
            targetPopularityLoss: Number(meta.targetPopularityGain ?? 3) || 3,
            targetExpLoss: Number(meta.targetExpGain ?? 8) || 8,
            targetPeriodLoss: Number(meta.targetPeriodGain ?? 5) || 5
        };
    }

    if (log.type === 'outfit_like') {
        let targetStudentId = meta.targetStudentId || null;
        let outfitId = meta.outfitId || null;
        let outfitName = meta.outfitName || null;
        if (!targetStudentId || !outfitName) {
            const m = detail.match(/^为\s+(.+?)\s+的装扮「(.+?)」点赞/);
            if (m) {
                if (!targetStudentId) {
                    const found = findStudentByDisplayName(m[1]);
                    if (found) targetStudentId = found.id;
                }
                if (!outfitName) outfitName = m[2];
            }
        }
        if (!outfitId && outfitName) {
            const matchedOutfit = dataStore.getAllOutfits().find(o => o.name === outfitName && (!targetStudentId || o.authorId === targetStudentId));
            if (matchedOutfit) outfitId = matchedOutfit.id;
        }
        return {
            type: 'outfit_like',
            studentId: log.studentId,
            targetStudentId,
            targetCoinsLoss: Number(meta.targetCoinsGain ?? 2) || 2,
            outfitId
        };
    }

    if (log.type === 'feed') {
        const nameMatch = detail.match(/品尝了「(.+?)」/);
        const coinsMatch = detail.match(/消耗\s*(\d+)\s*课堂币/);
        const fullMatch = detail.match(/饱腹\+(\d+)%/);
        const foodName = meta.itemName || (nameMatch ? nameMatch[1] : null);
        const foodCfg = meta.itemId
            ? FOODS_CATALOG.find(f => f.id === meta.itemId)
            : findItemByName(FOODS_CATALOG, foodName);

        return {
            type: 'feed',
            studentId: log.studentId,
            coinsRefund: Number(meta.coinsSpent ?? (coinsMatch ? coinsMatch[1] : (foodCfg?.cost || 0))) || 0,
            fullnessLoss: Number(meta.fullnessGain ?? (fullMatch ? fullMatch[1] : (foodCfg?.fullnessBoost || 0))) || 0,
            expLoss: Number(meta.expGain ?? (foodCfg?.expBoost || 0)) || 0
        };
    }

    const itemMap = {
        skin_buy: { catalog: SKINS_CATALOG, unlockedField: 'unlockedSkins', currentField: 'currentSkin', fallbackId: 'default_cat', isArray: false },
        bg_buy: { catalog: BACKGROUNDS_CATALOG, unlockedField: 'unlockedBackgrounds', currentField: 'currentBackground', fallbackId: null, isArray: false },
        frame_buy: { catalog: FRAMES_CATALOG, unlockedField: 'unlockedFrames', currentField: 'currentFrame', fallbackId: 'default_wood', isArray: false },
        title_buy: { catalog: TITLES_CATALOG, unlockedField: 'unlockedTitles', currentField: 'currentTitle', fallbackId: 'classroom_rookie', isArray: false },
        acc_buy: { catalog: ACCESSORIES_CATALOG, unlockedField: 'unlockedAccessories', currentField: 'accessories', fallbackId: null, isArray: true }
    };

    const cfg = itemMap[log.type];
    if (!cfg) return null;

    const nameMatch = detail.match(/「(.+?)」/);
    const coinsMatch = detail.match(/(?:消耗|花费)\s*(\d+)\s*课堂币/);
    const itemName = meta.itemName || (nameMatch ? nameMatch[1] : null);
    const matchedItem = meta.itemId
        ? cfg.catalog.find(i => i.id === meta.itemId)
        : findItemByName(cfg.catalog, itemName);

    return {
        type: log.type,
        studentId: log.studentId,
        coinsRefund: Number(meta.coinsSpent ?? (coinsMatch ? coinsMatch[1] : (matchedItem?.price || 0))) || 0,
        itemId: meta.itemId || matchedItem?.id || null,
        itemName: itemName || matchedItem?.name || '',
        ...cfg
    };
}

function revertSingleLog(logId, operatorName = '教师') {
    const log = dataStore.getLogById(logId);
    if (!log) {
        return { success: false, logId, message: '未找到该日志记录' };
    }
    if (log.reverted) {
        return { success: false, logId, message: '该记录已追缴撤销，请勿重复操作' };
    }

    const plan = parseLogRecoveryPlan(log);
    if (!plan) {
        return { success: false, logId, message: '该类型日志不支持资产追缴' };
    }

    const student = dataStore.getStudentById(plan.studentId);
    if (!student) {
        return { success: false, logId, message: '未找到原操作学生（可能不属于当前切换的班级）' };
    }

    let summaryParts = [];

    if (plan.type === 'visit_treat') {
        dataStore.updateStudent(student.id, s => {
            s.pet.coins = (Number(s.pet.coins) || 0) + plan.coinsRefund;
            deductPetExp(s.pet, plan.visitorExpLoss);
            deductPeriodGrowth(s.pet, plan.visitorPeriodLoss);
        });
        summaryParts.push(`退回 ${student.displayName} ${plan.coinsRefund}币`);

        if (plan.targetStudentId) {
            const target = dataStore.getStudentById(plan.targetStudentId);
            if (target) {
                dataStore.updateStudent(target.id, h => {
                    h.pet.fullness = Math.max(0, (Number(h.pet.fullness) || 0) - plan.targetFullnessLoss);
                    h.pet.popularity = Math.max(0, (Number(h.pet.popularity) || 0) - plan.targetPopularityLoss);
                    deductPetExp(h.pet, plan.targetExpLoss);
                    deductPeriodGrowth(h.pet, plan.targetPeriodLoss);
                });
                summaryParts.push(`扣回 ${target.displayName} 饱腹/经验/人气`);
            }
        }
    } else if (plan.type === 'outfit_like') {
        if (plan.targetStudentId) {
            const author = dataStore.getStudentById(plan.targetStudentId);
            if (author) {
                dataStore.updateStudent(author.id, a => {
                    a.pet.coins = Math.max(0, (Number(a.pet.coins) || 0) - plan.targetCoinsLoss);
                });
                summaryParts.push(`扣回作者 ${author.displayName} ${plan.targetCoinsLoss}币`);
            }
        }
        if (plan.outfitId) {
            dataStore.updateOutfit(plan.outfitId, o => {
                o.likes = Math.max(0, (Number(o.likes) || 0) - 1);
                if (Array.isArray(o.likedUserIds)) {
                    o.likedUserIds = o.likedUserIds.filter(id => id !== student.id);
                }
            });
            summaryParts.push('撤回装扮点赞');
        }
    } else if (plan.type === 'feed') {
        dataStore.updateStudent(student.id, s => {
            s.pet.coins = (Number(s.pet.coins) || 0) + plan.coinsRefund;
            s.pet.fullness = Math.max(0, (Number(s.pet.fullness) || 0) - plan.fullnessLoss);
            deductPetExp(s.pet, plan.expLoss);
        });
        summaryParts.push(`退回 ${student.displayName} ${plan.coinsRefund}币，扣回饱腹与经验`);
    } else {
        // skin_buy, bg_buy, frame_buy, title_buy, acc_buy
        dataStore.updateStudent(student.id, s => {
            s.pet.coins = (Number(s.pet.coins) || 0) + plan.coinsRefund;
            if (plan.itemId) {
                if (Array.isArray(s.pet[plan.unlockedField])) {
                    s.pet[plan.unlockedField] = s.pet[plan.unlockedField].filter(id => id !== plan.itemId);
                }
                if (plan.isArray) {
                    if (Array.isArray(s.pet[plan.currentField])) {
                        s.pet[plan.currentField] = s.pet[plan.currentField].filter(id => id !== plan.itemId);
                    }
                } else if (s.pet[plan.currentField] === plan.itemId) {
                    s.pet[plan.currentField] = plan.fallbackId;
                }
            }
        });
        summaryParts.push(`退回 ${student.displayName} ${plan.coinsRefund}币，收回「${plan.itemName || plan.itemId || '商品'}」`);
    }

    const summary = summaryParts.join('；');
    dataStore.updateLogById(logId, entry => {
        entry.reverted = true;
        entry.revertedAt = new Date().toISOString();
        entry.revertedBy = operatorName;
        entry.revertSummary = summary;
    });

    dataStore.addLog(
        'asset_recover',
        `追缴撤销原记录(${log.time})：${summary}`,
        student.id,
        student.displayName,
        operatorName,
        { revertedLogId: logId }
    );

    return { success: true, logId, summary };
}

function buildAuditLogs({
    limit = 200,
    studentId = null,
    type = null,
    deviceId = null,
    month = 'recent',
    onlyRecoverable = false,
    onlySuspicious = false
} = {}) {
    const allLogs = dataStore.getLogsByScope(month || 'recent');

    // 统计同一学生在 60 秒内连续触发消费/互动的高频记录
    const suspiciousIds = new Set();
    const byStudent = new Map();
    for (const l of allLogs) {
        if (!RECOVERABLE_TYPES.has(l.type) || !l.studentId) continue;
        const arr = byStudent.get(l.studentId) || [];
        arr.push(l);
        byStudent.set(l.studentId, arr);
    }

    for (const arr of byStudent.values()) {
        // allLogs 默认按时间倒序，转为升序做滑动窗口
        const sorted = [...arr].sort((a, b) => new Date(a.fullTime).getTime() - new Date(b.fullTime).getTime());
        let left = 0;
        for (let right = 0; right < sorted.length; right++) {
            const rightTs = new Date(sorted[right].fullTime).getTime();
            while (rightTs - new Date(sorted[left].fullTime).getTime() > 60 * 1000) {
                left++;
            }
            if (right - left + 1 >= 3) {
                for (let k = left; k <= right; k++) {
                    suspiciousIds.add(sorted[k].id);
                }
            }
        }
    }

    // 统计设备维度分布与“同机多号”设备
    const deviceMap = new Map();
    let noDeviceCount = 0;
    for (const l of allLogs) {
        const devId = String(l.deviceId || l.meta?.deviceId || '').trim();
        if (!devId) {
            noDeviceCount += 1;
            continue;
        }
        let stat = deviceMap.get(devId);
        if (!stat) {
            stat = {
                deviceId: devId,
                shortId: devId.slice(0, 6).toUpperCase(),
                students: new Set(),
                studentNames: new Set(),
                logCount: 0,
                ips: new Set()
            };
            deviceMap.set(devId, stat);
        }
        stat.logCount += 1;
        if (l.studentId !== null && l.studentId !== undefined && l.studentId !== '') {
            stat.students.add(String(l.studentId));
            if (l.studentName) {
                stat.studentNames.add(String(l.studentName));
            }
        }
        const ip = String(l.ip || l.meta?.ip || '').trim();
        if (ip) {
            stat.ips.add(ip);
        }
    }

    const devices = Array.from(deviceMap.values()).map(stat => {
        const studentCount = stat.students.size;
        return {
            deviceId: stat.deviceId,
            shortId: stat.shortId,
            studentCount,
            studentNames: Array.from(stat.studentNames),
            logCount: stat.logCount,
            ips: Array.from(stat.ips),
            isMultiStudent: studentCount >= 2
        };
    }).sort((a, b) => {
        const aMulti = a.isMultiStudent ? 1 : 0;
        const bMulti = b.isMultiStudent ? 1 : 0;
        if (bMulti !== aMulti) return bMulti - aMulti;
        if (b.studentCount !== a.studentCount) return b.studentCount - a.studentCount;
        if (b.logCount !== a.logCount) return b.logCount - a.logCount;
        return a.shortId.localeCompare(b.shortId);
    });

    const multiDevices = devices.filter(d => d.isMultiStudent);
    const multiDeviceCount = multiDevices.length;
    const multiLogTotal = multiDevices.reduce((sum, d) => sum + d.logCount, 0);

    let list = allLogs.map(l => {
        const recoverable = RECOVERABLE_TYPES.has(l.type) && !l.reverted;
        const devId = String(l.deviceId || l.meta?.deviceId || '').trim();
        const devStat = devId ? deviceMap.get(devId) : null;
        const deviceStudentCount = devStat ? devStat.students.size : 0;
        const isMultiDevice = deviceStudentCount >= 2;
        const isHighFreq = suspiciousIds.has(l.id);
        const isSuspicious = isHighFreq || isMultiDevice;
        const reasons = [];
        if (isHighFreq) reasons.push('60秒内高频消费/互动');
        if (isMultiDevice) reasons.push(`同机多号（${deviceStudentCount}人共用）`);

        return {
            ...l,
            ip: l.ip || l.meta?.ip || '',
            deviceId: devId,
            shortDeviceId: devId ? devId.slice(0, 6).toUpperCase() : '',
            isMultiDevice,
            deviceStudentCount,
            deviceStudentNames: devStat ? Array.from(devStat.studentNames) : [],
            isHighFreq,
            isSuspicious,
            suspiciousReason: reasons.join('；')
        };
    });

    if (studentId !== null && studentId !== undefined && studentId !== '') {
        const numId = Number(studentId);
        list = list.filter(l => l.studentId === numId);
    }
    if (type && type !== 'all') {
        list = list.filter(l => l.type === type);
    }
    const cleanDeviceFilter = String(deviceId || '').trim();
    if (cleanDeviceFilter === '__multi_student__') {
        list = list.filter(l => l.isMultiDevice);
    } else if (cleanDeviceFilter === '__no_device__') {
        list = list.filter(l => !l.deviceId);
    } else if (cleanDeviceFilter) {
        list = list.filter(l => l.deviceId === cleanDeviceFilter);
    }
    if (onlyRecoverable) {
        list = list.filter(l => RECOVERABLE_TYPES.has(l.type));
    }
    if (onlySuspicious) {
        list = list.filter(l => l.isSuspicious);
    }

    const totalMatched = list.length;
    const cappedLimit = Math.max(1, Math.min(1000, Number(limit) || 200));

    return {
        logs: list.slice(0, cappedLimit),
        totalMatched,
        availableMonths: dataStore.getAvailableLogMonths(),
        deviceSummary: {
            devices,
            noDeviceCount,
            multiDeviceCount,
            multiLogTotal
        }
    };
}

module.exports = {
    RECOVERABLE_TYPES,
    deductPetExp,
    parseLogRecoveryPlan,
    revertSingleLog,
    buildAuditLogs
};
