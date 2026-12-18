'use strict';

const fs = require('fs');
const path = require('path');
const { writeJsonAtomic, createDebouncedJsonWriter } = require('../json-storage');

function getLogMonthKey(entry) {
    const raw = entry && entry.fullTime ? new Date(entry.fullTime) : new Date();
    const d = Number.isNaN(raw.getTime()) ? new Date() : raw;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
}

function sortLogsDesc(list) {
    return [...list].sort((a, b) => {
        const ta = a && a.fullTime ? new Date(a.fullTime).getTime() : 0;
        const tb = b && b.fullTime ? new Date(b.fullTime).getTime() : 0;
        const va = Number.isNaN(ta) ? 0 : ta;
        const vb = Number.isNaN(tb) ? 0 : tb;
        return vb - va;
    });
}

function mergeLogsById(primary = [], secondary = []) {
    const map = new Map();
    for (const item of [...primary, ...secondary]) {
        if (!item) continue;
        const key = item.id || `${item.fullTime || ''}_${item.type || ''}_${item.studentId || ''}_${item.detail || ''}`;
        if (!map.has(key)) {
            map.set(key, item);
        }
    }
    return sortLogsDesc(Array.from(map.values()));
}

function createLogStore({ logsFile, logsArchiveDir, activeLimit = 2000, archiveBatch = 200 }) {
    let logsCache = [];
    const logsWriter = createDebouncedJsonWriter(logsFile, () => ({ logs: logsCache }), 200);

    function initLogs() {
        if (fs.existsSync(logsFile)) {
            try {
                const data = JSON.parse(fs.readFileSync(logsFile, 'utf-8'));
                logsCache = Array.isArray(data) ? data : (data.logs || []);
            } catch (e) {
                console.error('[DataStore] 读取 logs.json 错误', e);
                logsCache = [];
            }
        } else {
            writeJsonAtomic(logsFile, logsCache);
        }
    }

    function readArchiveMonth(monthKey) {
        if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return [];
        const filePath = path.join(logsArchiveDir, `${monthKey}.json`);
        if (!fs.existsSync(filePath)) return [];
        try {
            const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
            return Array.isArray(data) ? data : (Array.isArray(data?.logs) ? data.logs : []);
        } catch (e) {
            console.error(`[DataStore] 读取归档日志失败: ${filePath}`, e);
            return [];
        }
    }

    function writeArchiveMonth(monthKey, entries) {
        if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return;
        if (!fs.existsSync(logsArchiveDir)) {
            fs.mkdirSync(logsArchiveDir, { recursive: true });
        }
        const filePath = path.join(logsArchiveDir, `${monthKey}.json`);
        writeJsonAtomic(filePath, { month: monthKey, logs: entries });
    }

    function archiveOverflowLogs(entries) {
        if (!Array.isArray(entries) || entries.length === 0) return;
        const grouped = new Map();
        for (const entry of entries) {
            if (!entry) continue;
            const monthKey = getLogMonthKey(entry);
            const bucket = grouped.get(monthKey) || [];
            bucket.push(entry);
            grouped.set(monthKey, bucket);
        }
        for (const [monthKey, newEntries] of grouped.entries()) {
            const existing = readArchiveMonth(monthKey);
            const merged = mergeLogsById(newEntries, existing);
            writeArchiveMonth(monthKey, merged);
        }
    }

    function getAvailableLogMonths() {
        const months = new Set();
        for (const entry of logsCache) {
            if (!entry) continue;
            months.add(getLogMonthKey(entry));
        }
        if (fs.existsSync(logsArchiveDir)) {
            try {
                const files = fs.readdirSync(logsArchiveDir);
                for (const file of files) {
                    const match = file.match(/^(\d{4}-\d{2})\.json$/);
                    if (match) {
                        months.add(match[1]);
                    }
                }
            } catch (e) {
                console.error('[DataStore] 读取归档目录失败', e);
            }
        }
        return Array.from(months).sort((a, b) => b.localeCompare(a));
    }

    function getLogsByScope(scope = 'recent') {
        const cleanScope = String(scope || 'recent').trim();
        if (!cleanScope || cleanScope === 'recent') {
            return logsCache;
        }
        if (cleanScope === 'all') {
            let archived = [];
            if (fs.existsSync(logsArchiveDir)) {
                try {
                    const files = fs.readdirSync(logsArchiveDir)
                        .filter(f => /^\d{4}-\d{2}\.json$/.test(f))
                        .sort((a, b) => b.localeCompare(a));
                    for (const file of files) {
                        const monthKey = file.slice(0, 7);
                        archived = archived.concat(readArchiveMonth(monthKey));
                    }
                } catch (e) {
                    console.error('[DataStore] 汇总全部归档日志失败', e);
                }
            }
            return mergeLogsById(logsCache, archived);
        }
        if (/^\d{4}-\d{2}$/.test(cleanScope)) {
            const fromCache = logsCache.filter(entry => getLogMonthKey(entry) === cleanScope);
            const fromArchive = readArchiveMonth(cleanScope);
            return mergeLogsById(fromCache, fromArchive);
        }
        return logsCache;
    }

    function buildLogEntry(type, detail, studentId = null, studentName = null, operator = '系统', meta = null) {
        const now = new Date();
        const entry = {
            id: `log_${now.getTime()}_${Math.random().toString(36).substring(2, 6)}`,
            time: now.toLocaleTimeString('zh-CN', { hour12: false }),
            fullTime: now.toISOString(),
            type,
            detail,
            studentId,
            studentName,
            operator
        };
        if (meta && typeof meta === 'object') {
            if (meta.ip) {
                entry.ip = meta.ip;
            }
            if (meta.deviceId) {
                entry.deviceId = String(meta.deviceId).trim();
            }
            entry.meta = meta;
        }
        return entry;
    }

    function flushLogOverflowIfNeeded() {
        if (logsCache.length > activeLimit + archiveBatch) {
            const overflow = logsCache.slice(activeLimit);
            archiveOverflowLogs(overflow);
            logsCache = logsCache.slice(0, activeLimit);
        }
    }

    function addLog(type, detail, studentId = null, studentName = null, operator = '系统', meta = null) {
        const entry = buildLogEntry(type, detail, studentId, studentName, operator, meta);
        logsCache.unshift(entry);
        flushLogOverflowIfNeeded();
        logsWriter.schedule();
        return entry;
    }

    function addLogsBatch(items = []) {
        if (!Array.isArray(items) || items.length === 0) return [];
        const entries = [];
        for (const item of items) {
            if (!item || !item.type) continue;
            entries.push(buildLogEntry(
                item.type,
                item.detail,
                item.studentId ?? null,
                item.studentName ?? null,
                item.operator ?? '系统',
                item.meta ?? null
            ));
        }
        if (entries.length === 0) return [];
        for (let i = 0; i < entries.length; i++) {
            logsCache.unshift(entries[i]);
        }
        flushLogOverflowIfNeeded();
        logsWriter.schedule();
        return entries;
    }

    function flushPendingSaves() {
        logsWriter.flush();
    }

    function getLogById(logId) {
        if (!logId) return null;
        const foundInCache = logsCache.find(l => l.id === logId);
        if (foundInCache) return foundInCache;
        if (fs.existsSync(logsArchiveDir)) {
            try {
                const files = fs.readdirSync(logsArchiveDir)
                    .filter(f => /^\d{4}-\d{2}\.json$/.test(f))
                    .sort((a, b) => b.localeCompare(a));
                for (const file of files) {
                    const monthLogs = readArchiveMonth(file.slice(0, 7));
                    const found = monthLogs.find(l => l.id === logId);
                    if (found) return found;
                }
            } catch (e) {
                console.error('[DataStore] 在归档中查找日志失败', e);
            }
        }
        return null;
    }

    function updateLogById(logId, updater) {
        if (!logId) return null;
        const entry = logsCache.find(l => l.id === logId);
        if (entry) {
            updater(entry);
            logsWriter.flush();
            writeJsonAtomic(logsFile, { logs: logsCache });
            return entry;
        }
        if (fs.existsSync(logsArchiveDir)) {
            try {
                const files = fs.readdirSync(logsArchiveDir)
                    .filter(f => /^\d{4}-\d{2}\.json$/.test(f))
                    .sort((a, b) => b.localeCompare(a));
                for (const file of files) {
                    const monthKey = file.slice(0, 7);
                    const monthLogs = readArchiveMonth(monthKey);
                    const archivedEntry = monthLogs.find(l => l.id === logId);
                    if (archivedEntry) {
                        updater(archivedEntry);
                        writeArchiveMonth(monthKey, monthLogs);
                        return archivedEntry;
                    }
                }
            } catch (e) {
                console.error('[DataStore] 更新归档日志失败', e);
            }
        }
        return null;
    }

    function getAllLogs() {
        return logsCache;
    }

    function getLogs(limit = 100, studentId = null) {
        let list = logsCache;
        if (studentId !== null && studentId !== undefined) {
            const numId = Number(studentId);
            list = list.filter(l => l.studentId === numId);
        }
        return list.slice(0, limit);
    }

    return {
        initLogs,
        readArchiveMonth,
        writeArchiveMonth,
        archiveOverflowLogs,
        getAvailableLogMonths,
        getLogsByScope,
        buildLogEntry,
        flushLogOverflowIfNeeded,
        addLog,
        addLogsBatch,
        flushPendingSaves,
        getLogById,
        updateLogById,
        getAllLogs,
        getLogs
    };
}

module.exports = {
    createLogStore
};
