'use strict';

const fs = require('fs');
const { writeJsonAtomic } = require('../json-storage');

function createPermissionsStore({ permissionsFile, getLocalDateKey }) {
    let permissionsCache = {
        currentMode: 'class', // 'class' | 'break' | 'interactive' | 'dismissed'
        modeEndTime: null,
        decayEnabled: true,
        allowOutfitPublish: false,
        studentUnlocks: {},
        studentHomeworkStates: {}
    };

    function initPermissions() {
        if (fs.existsSync(permissionsFile)) {
            try {
                permissionsCache = JSON.parse(fs.readFileSync(permissionsFile, 'utf-8'));
            } catch (e) {
                console.error('[DataStore] 读取 permissions.json 错误，使用默认设置', e);
            }
        } else {
            writeJsonAtomic(permissionsFile, permissionsCache);
        }

        if (!permissionsCache.studentUnlocks || typeof permissionsCache.studentUnlocks !== 'object' || Array.isArray(permissionsCache.studentUnlocks)) {
            permissionsCache.studentUnlocks = {};
            writeJsonAtomic(permissionsFile, permissionsCache);
        } else {
            const todayKey = getLocalDateKey();
            let pruned = false;
            for (const [sid, info] of Object.entries(permissionsCache.studentUnlocks)) {
                if (!info || info.dateKey !== todayKey) {
                    delete permissionsCache.studentUnlocks[sid];
                    pruned = true;
                }
            }
            if (pruned) {
                writeJsonAtomic(permissionsFile, permissionsCache);
            }
        }

        if (!permissionsCache.studentHomeworkStates || typeof permissionsCache.studentHomeworkStates !== 'object' || Array.isArray(permissionsCache.studentHomeworkStates)) {
            permissionsCache.studentHomeworkStates = {};
            writeJsonAtomic(permissionsFile, permissionsCache);
        } else {
            const todayKey = getLocalDateKey();
            let prunedStates = false;
            for (const [sid, info] of Object.entries(permissionsCache.studentHomeworkStates)) {
                if (!info || info.dateKey !== todayKey) {
                    delete permissionsCache.studentHomeworkStates[sid];
                    prunedStates = true;
                }
            }
            if (prunedStates) {
                writeJsonAtomic(permissionsFile, permissionsCache);
            }
        }

        if (permissionsCache.currentMode === 'outfit_create') {
            permissionsCache.currentMode = 'interactive';
            permissionsCache.modeEndTime = null;
            writeJsonAtomic(permissionsFile, permissionsCache);
        }

        // 启动时检查临时课堂模式是否已过期，若已过期立即恢复为标准上课模式
        if (permissionsCache.modeEndTime && Date.now() >= permissionsCache.modeEndTime) {
            console.log('[DataStore] 检测到过期的临时课堂模式，启动时已即时重置为上课模式');
            permissionsCache.currentMode = 'class';
            permissionsCache.modeEndTime = null;
            writeJsonAtomic(permissionsFile, permissionsCache);
        }
    }

    function getPermissions() {
        return permissionsCache;
    }

    function setMode(mode, durationSeconds = null) {
        permissionsCache.currentMode = mode;
        if (durationSeconds && durationSeconds > 0) {
            permissionsCache.modeEndTime = Date.now() + durationSeconds * 1000;
        } else {
            permissionsCache.modeEndTime = null;
        }
        if (mode === 'dismissed') {
            permissionsCache.studentUnlocks = {};
            permissionsCache.studentHomeworkStates = {};
        }
        writeJsonAtomic(permissionsFile, permissionsCache);
        return permissionsCache;
    }

    function updatePermissions(partial) {
        Object.assign(permissionsCache, partial);
        writeJsonAtomic(permissionsFile, permissionsCache);
        return permissionsCache;
    }

    function getActiveStudentUnlock(studentId) {
        if (studentId === undefined || studentId === null) return null;
        const map = permissionsCache.studentUnlocks;
        if (!map || typeof map !== 'object') return null;
        const key = String(studentId);
        const rec = map[key];
        if (!rec) return null;
        if (rec.dateKey !== getLocalDateKey()) {
            delete map[key];
            writeJsonAtomic(permissionsFile, permissionsCache);
            return null;
        }
        return rec;
    }

    function getStudentHomeworkState(studentId) {
        if (studentId === undefined || studentId === null) return null;
        const map = permissionsCache.studentHomeworkStates;
        if (!map || typeof map !== 'object') return null;
        const key = String(studentId);
        const rec = map[key];
        if (!rec) return null;
        if (rec.dateKey !== getLocalDateKey()) {
            delete map[key];
            writeJsonAtomic(permissionsFile, permissionsCache);
            return null;
        }
        return rec;
    }

    function setStudentHomeworkState(studentId, { status, feedback = '', source = 'auto' } = {}) {
        if (studentId === undefined || studentId === null || !status) return null;
        if (!permissionsCache.studentHomeworkStates || typeof permissionsCache.studentHomeworkStates !== 'object' || Array.isArray(permissionsCache.studentHomeworkStates)) {
            permissionsCache.studentHomeworkStates = {};
        }
        const key = String(studentId);
        const record = {
            studentId: Number(studentId),
            status: String(status),
            feedback: String(feedback || ''),
            source: String(source || 'auto'),
            dateKey: getLocalDateKey(),
            updatedAt: new Date().toISOString()
        };
        permissionsCache.studentHomeworkStates[key] = record;
        writeJsonAtomic(permissionsFile, permissionsCache);
        return record;
    }

    function clearAllStudentHomeworkStates() {
        const hadAny = permissionsCache.studentHomeworkStates && Object.keys(permissionsCache.studentHomeworkStates).length > 0;
        permissionsCache.studentHomeworkStates = {};
        if (hadAny) {
            writeJsonAtomic(permissionsFile, permissionsCache);
        }
        return permissionsCache.studentHomeworkStates;
    }

    function grantStudentUnlock(studentId, { level = 'passed', reason = '作业检查通过', source = 'auto', updateHomeworkState = true } = {}) {
        if (studentId === undefined || studentId === null) return null;
        if (!permissionsCache.studentUnlocks || typeof permissionsCache.studentUnlocks !== 'object' || Array.isArray(permissionsCache.studentUnlocks)) {
            permissionsCache.studentUnlocks = {};
        }
        if (!permissionsCache.studentHomeworkStates || typeof permissionsCache.studentHomeworkStates !== 'object' || Array.isArray(permissionsCache.studentHomeworkStates)) {
            permissionsCache.studentHomeworkStates = {};
        }
        const key = String(studentId);
        const normalizedLevel = ['excellent', 'good', 'passed'].includes(level) ? level : 'passed';
        const nowIso = new Date().toISOString();
        const todayKey = getLocalDateKey();
        const record = {
            studentId: Number(studentId),
            dateKey: todayKey,
            level: normalizedLevel,
            reason: String(reason || '作业检查通过'),
            source: String(source || 'auto'),
            unlockedAt: nowIso
        };
        permissionsCache.studentUnlocks[key] = record;
        if (updateHomeworkState) permissionsCache.studentHomeworkStates[key] = {
            studentId: Number(studentId),
            status: normalizedLevel,
            feedback: record.reason,
            source: record.source,
            dateKey: todayKey,
            updatedAt: nowIso
        };
        writeJsonAtomic(permissionsFile, permissionsCache);
        return record;
    }

    function revokeStudentUnlock(studentId, nextState = null) {
        if (studentId === undefined || studentId === null) return false;
        const map = permissionsCache.studentUnlocks;
        const key = String(studentId);
        let existed = false;
        if (map && typeof map === 'object' && Object.prototype.hasOwnProperty.call(map, key)) {
            delete map[key];
            existed = true;
        }
        let stateUpdated = false;
        if (nextState && typeof nextState === 'object' && nextState.status) {
            if (!permissionsCache.studentHomeworkStates || typeof permissionsCache.studentHomeworkStates !== 'object' || Array.isArray(permissionsCache.studentHomeworkStates)) {
                permissionsCache.studentHomeworkStates = {};
            }
            permissionsCache.studentHomeworkStates[key] = {
                studentId: Number(studentId),
                status: String(nextState.status),
                feedback: String(nextState.feedback || ''),
                source: String(nextState.source || 'auto'),
                dateKey: getLocalDateKey(),
                updatedAt: new Date().toISOString()
            };
            stateUpdated = true;
        }
        if (existed || stateUpdated) {
            writeJsonAtomic(permissionsFile, permissionsCache);
        }
        return existed;
    }

    function clearAllStudentUnlocks({ markRevoked = false } = {}) {
        const currentKeys = permissionsCache.studentUnlocks ? Object.keys(permissionsCache.studentUnlocks) : [];
        const hadAny = currentKeys.length > 0;
        let stateChanged = false;
        if (markRevoked) {
            if (!permissionsCache.studentHomeworkStates || typeof permissionsCache.studentHomeworkStates !== 'object' || Array.isArray(permissionsCache.studentHomeworkStates)) {
                permissionsCache.studentHomeworkStates = {};
            }
            const todayKey = getLocalDateKey();
            const nowIso = new Date().toISOString();
            for (const sid of currentKeys) {
                permissionsCache.studentHomeworkStates[sid] = {
                    studentId: Number(sid),
                    status: 'revoked',
                    feedback: '老师已结束本次自由活动',
                    source: 'teacher',
                    dateKey: todayKey,
                    updatedAt: nowIso
                };
                stateChanged = true;
            }
        } else if (permissionsCache.studentHomeworkStates && Object.keys(permissionsCache.studentHomeworkStates).length > 0) {
            permissionsCache.studentHomeworkStates = {};
            stateChanged = true;
        }
        permissionsCache.studentUnlocks = {};
        if (hadAny || stateChanged) {
            writeJsonAtomic(permissionsFile, permissionsCache);
        }
        return permissionsCache.studentUnlocks;
    }

    function isStudentFreeActivityUnlocked(studentId) {
        const mode = permissionsCache.currentMode || 'class';
        if (mode === 'dismissed') return false;
        if (mode === 'interactive' || mode === 'break') return true;
        return Boolean(getActiveStudentUnlock(studentId));
    }

    return {
        initPermissions,
        getPermissions,
        setMode,
        updatePermissions,
        getActiveStudentUnlock,
        getStudentHomeworkState,
        setStudentHomeworkState,
        clearAllStudentHomeworkStates,
        grantStudentUnlock,
        revokeStudentUnlock,
        clearAllStudentUnlocks,
        isStudentFreeActivityUnlocked
    };
}

module.exports = {
    createPermissionsStore
};
