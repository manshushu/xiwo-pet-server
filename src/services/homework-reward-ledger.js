'use strict';
const TYPES = new Set(['homework_reward','homework_good_reward','homework_excellent_reward']);
function normalizeClassName(name) {
    return String(name || '').replace(/[\s()（）【】[\]]+/g, '').trim();
}
function localDateKey(date = new Date()) {
    return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
function classKey(className, studentId, type) {
    return JSON.stringify([normalizeClassName(className), Number(studentId), type]);
}
function legacyKey(studentId, displayName, type) {
    return JSON.stringify([Number(studentId), String(displayName || '').trim(), type]);
}
// The monthly archive is loaded at most once per day/process. All new rewards
// are recorded after the authoritative grant, keeping the index valid even
// if the active log rolls over during a busy lesson.
function createHomeworkRewardLedger(store, now = () => new Date()) {
    let day = '', known = new Set(), legacy = new Set();
    function init() {
        const current = localDateKey(now());
        if (day === current) return;
        const nextKnown = new Set(), nextLegacy = new Set();
        const monthLogs = store.getLogsByScope(current.slice(0,7));
        let activeClass = '';
        // Log-store returns newest first, including archived records.
        for (const entry of [...monthLogs].reverse()) {
            if (!entry?.fullTime) continue;
            const stamp = new Date(entry.fullTime);
            if (!Number.isFinite(stamp.getTime())) continue;
            if (entry.type === 'class_switch') {
                const match = String(entry.detail || '').match(/切换当前上课班级为「([^」]+)」/);
                if (match) activeClass = normalizeClassName(match[1]);
                continue;
            }
            if (!TYPES.has(entry.type) || !entry.studentId || localDateKey(stamp) !== current) continue;
            const entryClass = normalizeClassName(entry.meta?.className) || activeClass;
            if (entryClass) nextKnown.add(classKey(entryClass,entry.studentId,entry.type));
            else if (entry.studentName) nextLegacy.add(legacyKey(entry.studentId,entry.studentName,entry.type));
        }
        known = nextKnown; legacy = nextLegacy; day = current;
    }
    return {
        has(className, student, type) {
            if (!student || !TYPES.has(type)) return false;
            init();
            return known.has(classKey(className,student.id,type))
                || legacy.has(legacyKey(student.id,student.displayName,type));
        },
        record(className, student, type) {
            if (!student || !TYPES.has(type)) return;
            init();
            known.add(classKey(className,student.id,type));
        }
    };
}
module.exports = {createHomeworkRewardLedger,normalizeClassName,localDateKey};
