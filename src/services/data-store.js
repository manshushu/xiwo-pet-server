'use strict';

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { writeJsonAtomic } = require('./json-storage');
const { DEFAULT_STUDENT_NAMES, createDefaultPet, normalizePetCosmetics } = require('./store/pet-defaults');
const { createLogStore } = require('./store/log-store');
const { createSeatTrustManager } = require('./store/seat-trust');
const { createPermissionsStore } = require('./store/permissions-store');

// 统一数据文件存储路径（支持环境变量覆盖、开发环境与 pkg 打包后的可执行文件同级目录）
const getDataDir = () => {
    let dir;
    if (process.env.XIWO_DATA_DIR || process.env.PET_DATA_DIR) {
        dir = path.resolve(process.env.XIWO_DATA_DIR || process.env.PET_DATA_DIR);
    } else if (process.pkg) {
        dir = path.join(path.dirname(process.execPath), 'data');
    } else {
        dir = path.join(__dirname, '../../data');
    }
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    return dir;
};

const DATA_DIR = getDataDir();
const STUDENTS_FILE = path.join(DATA_DIR, 'students.json');
const OUTFITS_FILE = path.join(DATA_DIR, 'outfits.json');
const LOGS_FILE = path.join(DATA_DIR, 'logs.json');
const LOGS_ARCHIVE_DIR = path.join(DATA_DIR, 'logs_archive');
const ACTIVE_LOG_LIMIT = 2000;
const ACTIVE_LOG_ARCHIVE_BATCH = 200;
const PERMISSIONS_FILE = path.join(DATA_DIR, 'permissions.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const ROSTER_FILE = path.join(DATA_DIR, 'roster.json');
const CLASSES_DIR = path.join(DATA_DIR, 'classes');

function normalizeClassKey(name) {
    return String(name || '').replace(/[\s()（）【】[\]]+/g, '').trim();
}

function getLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function getClassFilePath(className) {
    if (!fs.existsSync(CLASSES_DIR)) {
        fs.mkdirSync(CLASSES_DIR, { recursive: true });
    }
    const safeName = String(className || '默认班级').replace(/[\\/:*?"<>|]/g, '_').trim() || '默认班级';
    return path.join(CLASSES_DIR, `${safeName}.json`);
}

let rosterCache = null;
function loadRosterData() {
    if (rosterCache) return rosterCache;
    if (fs.existsSync(ROSTER_FILE)) {
        try {
            rosterCache = JSON.parse(fs.readFileSync(ROSTER_FILE, 'utf-8'));
            return rosterCache;
        } catch (e) {
            console.error('[DataStore] 读取 roster.json 失败', e);
        }
    }
    return { classes: [], students: [] };
}

let studentsCache = [];
let outfitsCache = [];
let configCache = {
    port: 3001,
    className: '七年级(1)班',
    adoptionMode: 'choose', // 'choose' | 'draw'
    visibleBoards: ['honor', 'darkhorse', 'collection', 'popularity'],
    darkhorsePeriodKey: null,
    teacherPasswordHash: '', // 默认 teacher123
    defaultStudentPassword: '123',
    aiReview: {
        mode: 'rule', // 'rule' or 'llm'
        llmEndpoint: '',
        llmApiKey: '',
        llmModel: 'gpt-3.5-turbo'
    }
};

const logStore = createLogStore({
    logsFile: LOGS_FILE,
    logsArchiveDir: LOGS_ARCHIVE_DIR,
    activeLimit: ACTIVE_LOG_LIMIT,
    archiveBatch: ACTIVE_LOG_ARCHIVE_BATCH
});

const permissionsStore = createPermissionsStore({
    permissionsFile: PERMISSIONS_FILE,
    getLocalDateKey
});

class DataStore {
    constructor() {
        this.seatTrust = createSeatTrustManager({
            getStudents: () => studentsCache,
            getStudentById: id => this.getStudentById(id),
            saveStudents: () => this.saveStudents()
        });
        this.init();
    }

    init() {
        console.log(`[DataStore] 数据目录位置: ${DATA_DIR}`);

        // 1. 初始化系统配置
        if (fs.existsSync(CONFIG_FILE)) {
            try {
                configCache = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
            } catch (e) {
                console.error('[DataStore] 读取 config.json 错误，重新生成', e);
            }
        }
        if (!configCache.adoptionMode) configCache.adoptionMode = 'choose';
        if (!Array.isArray(configCache.visibleBoards)) {
            configCache.visibleBoards = ['honor', 'darkhorse', 'collection', 'popularity'];
        }
        if (configCache.darkhorsePeriodKey === undefined) configCache.darkhorsePeriodKey = null;
        if (!configCache.teacherPasswordHash) {
            configCache.teacherPasswordHash = bcrypt.hashSync('teacher123', 8);
            writeJsonAtomic(CONFIG_FILE, configCache);
        }

        // 2. 初始化权限状态
        permissionsStore.initPermissions();

        // 3. 初始化学生数据
        if (fs.existsSync(STUDENTS_FILE)) {
            try {
                const data = JSON.parse(fs.readFileSync(STUDENTS_FILE, 'utf-8'));
                studentsCache = Array.isArray(data) ? data : (data.students || []);
            } catch (e) {
                console.error('[DataStore] 读取 students.json 错误', e);
                studentsCache = [];
            }
        }

        if (!studentsCache || studentsCache.length === 0) {
            console.log('[DataStore] 初始化 45 名默认学生数据...');
            const defaultHash = bcrypt.hashSync(configCache.defaultStudentPassword || '123', 8);
            studentsCache = [];
            for (let i = 1; i <= 45; i++) {
                const noStr = i < 10 ? `0${i}` : `${i}`;
                const name = DEFAULT_STUDENT_NAMES[i - 1] || `学生${noStr}`;
                studentsCache.push({
                    id: i,
                    username: `s${noStr}`,
                    displayName: `${noStr}号 ${name}`,
                    passwordHash: defaultHash,
                    role: 'student',
                    status: 'active',
                    pet: createDefaultPet(),
                    createdAt: new Date().toISOString()
                });
            }
            this.saveStudents();
        } else {
            let migrated = false;
            studentsCache.forEach(s => {
                if (!s.pet) return;
                if (!Array.isArray(s.pet.unlockedAccessories)) {
                    s.pet.unlockedAccessories = [];
                    migrated = true;
                }
                if (typeof s.pet.hasChosenStarter !== 'boolean') {
                    const hasCustomSkin = s.pet.currentSkin && s.pet.currentSkin !== 'default_cat';
                    const hasExtraSkins = Array.isArray(s.pet.unlockedSkins) && s.pet.unlockedSkins.some(id => id !== 'default_cat');
                    s.pet.hasChosenStarter = Boolean(hasCustomSkin || hasExtraSkins);
                    migrated = true;
                }
                if (typeof s.pet.drawChances !== 'number') {
                    s.pet.drawChances = 3;
                    migrated = true;
                }
                if (!Array.isArray(s.pet.dex)) {
                    s.pet.dex = [];
                    migrated = true;
                }
                if (typeof s.pet.generation !== 'number') {
                    s.pet.generation = 1;
                    migrated = true;
                }
                if (typeof s.pet.isCracked !== 'boolean') {
                    s.pet.isCracked = false;
                    migrated = true;
                }
            });
            if (migrated) this.saveStudents();
        }

        // 4. 初始化装扮数据
        if (fs.existsSync(OUTFITS_FILE)) {
            try {
                const data = JSON.parse(fs.readFileSync(OUTFITS_FILE, 'utf-8'));
                outfitsCache = Array.isArray(data) ? data : (data.outfits || []);
            } catch (e) {
                console.error('[DataStore] 读取 outfits.json 错误', e);
                outfitsCache = [];
            }
        } else {
            writeJsonAtomic(OUTFITS_FILE, outfitsCache);
        }

        // 5. 初始化日志数据
        logStore.initLogs();
    }

    // ── 学生存取 ────────────────────────────────────────────────
    createDefaultPet() {
        return createDefaultPet();
    }

    getAllStudents() {
        return studentsCache;
    }

    normalizePetCosmetics(pet = {}) {
        return normalizePetCosmetics(pet);
    }

    getSafeStudent(student) {
        if (!student) return null;
        const { passwordHash, recoveryDeviceProof, trainingCompleted, adventureState, ...safe } = student;
        if (safe.pet) {
            safe.pet = this.normalizePetCosmetics(safe.pet);
        }
        safe.checkedInToday = Boolean(safe.pet?.lastCheckinDate && safe.pet.lastCheckinDate === getLocalDateKey());
        return safe;
    }

    getSafeStudentById(id) {
        return this.getSafeStudent(this.getStudentById(id));
    }

    getAllSafeStudents() {
        return studentsCache.map(s => this.getSafeStudent(s));
    }

    getSameGradeClassStudents() {
        const curClassName = String(configCache.className || '');
        const gradeMatch = curClassName.match(/^([一二三四五六七八九十高初\d]+年级|高[一二三]|初[一二三])/);
        const gradeName = gradeMatch ? gradeMatch[1] : curClassName;
        const currentKey = normalizeClassKey(curClassName);

        const combined = studentsCache.map(s => ({
            ...this.getSafeStudent(s),
            className: curClassName
        }));
        let classCount = 1;

        if (fs.existsSync(CLASSES_DIR)) {
            const files = fs.readdirSync(CLASSES_DIR).filter(f => f.endsWith('.json'));
            for (const file of files) {
                try {
                    const parsed = JSON.parse(fs.readFileSync(path.join(CLASSES_DIR, file), 'utf-8'));
                    const cName = parsed.className || path.basename(file, '.json');
                    if (normalizeClassKey(cName) === currentKey) continue;
                    const cMatch = String(cName).match(/^([一二三四五六七八九十高初\d]+年级|高[一二三]|初[一二三])/);
                    const cGrade = cMatch ? cMatch[1] : '';
                    if (gradeName && cGrade === gradeName && Array.isArray(parsed.students)) {
                        classCount += 1;
                        parsed.students.forEach(st => {
                            combined.push({
                                ...this.getSafeStudent(st),
                                className: cName
                            });
                        });
                    }
                } catch (e) {
                    console.error(`[DataStore] 读取同年级班级 ${file} 失败`, e);
                }
            }
        }

        return { gradeName, classCount, students: combined };
    }

    getStudentById(id) {
        const numId = Number(id);
        return studentsCache.find(s => s.id === numId) || null;
    }

    getStudentByUsername(username) {
        if (!username) return null;
        return studentsCache.find(s => s.username.toLowerCase() === username.toLowerCase().trim()) || null;
    }

    getDataDirectory() { return DATA_DIR; }

    // Keep the reward and the completion marker in the same atomic active-class record.
    // Commit adventure progress and coins as one persisted student snapshot.
    commitAdventureMutation(id, updater) {
        const index = studentsCache.findIndex(s => s.id === Number(id));
        if (index < 0) return null;
        const original = studentsCache[index];
        const student = JSON.parse(JSON.stringify(original));
        if (updater(student) === false) return original;
        const next = studentsCache.slice();
        next[index] = student;
        writeJsonAtomic(STUDENTS_FILE, { students: next }, true);
        studentsCache = next;
        if (configCache.className) {
            writeJsonAtomic(getClassFilePath(configCache.className), { className: configCache.className, students: next });
        }
        return student;
    }

    commitTrainingReward(id, challengeId, updater) {
        const index = studentsCache.findIndex(s => s.id === Number(id));
        if (index < 0) return null;
        const original = studentsCache[index];
        if (Object.hasOwn(original.trainingCompleted || {}, challengeId)) return { student: original, first: false };
        const student = JSON.parse(JSON.stringify(original));
        updater(student);
        const next = studentsCache.slice();
        next[index] = student;
        writeJsonAtomic(STUDENTS_FILE, { students: next }, true);
        studentsCache = next;
        if (configCache.className) {
            writeJsonAtomic(getClassFilePath(configCache.className), { className: configCache.className, students: next });
        }
        return { student, first: true };
    }

    updateStudent(id, updater) {
        const student = this.getStudentById(id);
        if (!student) return null;
        const res = updater(student);
        if (res !== false) {
            this.saveStudents();
        }
        return student;
    }

    updateStudentsBatch(ids, updater) {
        if (!Array.isArray(ids) || ids.length === 0) return [];
        const updated = [];
        let changed = false;
        const seen = new Set();
        for (const rawId of ids) {
            const numId = Number(rawId);
            if (!numId || seen.has(numId)) continue;
            seen.add(numId);
            const student = this.getStudentById(numId);
            if (!student) continue;
            const res = updater(student);
            if (res !== false) {
                changed = true;
            }
            updated.push(student);
        }
        if (changed) {
            this.saveStudents();
        }
        return updated;
    }

    resetStudentPassword(id, newPassword = '123') {
        const student = this.getStudentById(id);
        if (!student) return false;
        student.passwordHash = bcrypt.hashSync(newPassword, 8);
        delete student.recoveryDeviceProof;
        this.saveStudents();
        return true;
    }

    recordStudentSeat(studentId, opts) {
        return this.seatTrust.recordStudentSeat(studentId, opts);
    }

    evaluateSeatTrust(studentId, opts) {
        return this.seatTrust.evaluateSeatTrust(studentId, opts);
    }

    saveStudents() {
        writeJsonAtomic(STUDENTS_FILE, { students: studentsCache });
        if (configCache.className) {
            writeJsonAtomic(getClassFilePath(configCache.className), {
                className: configCache.className,
                students: studentsCache
            });
        }
    }

    getAvailableClasses() {
        const roster = loadRosterData();
        const classList = Array.isArray(roster.classes) ? roster.classes.map(c => c.name) : [];
        const current = configCache.className;
        if (current && !classList.some(c => normalizeClassKey(c) === normalizeClassKey(current))) {
            classList.unshift(current);
        }
        return classList;
    }

    buildStudentsForClass(className) {
        const roster = loadRosterData();
        const targetKey = normalizeClassKey(className);
        const defaultHash = bcrypt.hashSync(configCache.defaultStudentPassword || '123', 8);
        const matched = (roster.students || [])
            .filter(s => normalizeClassKey(s.class_name) === targetKey)
            .sort((a, b) => Number(a.student_no) - Number(b.student_no));

        if (matched.length > 0) {
            return matched.map((st, idx) => {
                const noNum = Number(st.student_no) || (idx + 1);
                const noStr = noNum < 10 ? `0${noNum}` : `${noNum}`;
                return {
                    id: noNum,
                    username: `s${noStr}`,
                    displayName: `${noStr}号 ${st.student_name}`,
                    passwordHash: defaultHash,
                    role: 'student',
                    status: 'active',
                    pet: createDefaultPet(),
                    createdAt: new Date().toISOString()
                };
            });
        }

        const fallback = [];
        for (let i = 1; i <= 45; i++) {
            const noStr = i < 10 ? `0${i}` : `${i}`;
            const name = DEFAULT_STUDENT_NAMES[i - 1] || `学生${noStr}`;
            fallback.push({
                id: i,
                username: `s${noStr}`,
                displayName: `${noStr}号 ${name}`,
                passwordHash: defaultHash,
                role: 'student',
                status: 'active',
                pet: createDefaultPet(),
                createdAt: new Date().toISOString()
            });
        }
        return fallback;
    }

    switchClass(targetClassName) {
        const nextName = String(targetClassName || '').trim();
        if (!nextName) return null;

        this.saveStudents();
        configCache.className = nextName;
        writeJsonAtomic(CONFIG_FILE, configCache);

        const targetFile = getClassFilePath(nextName);
        if (fs.existsSync(targetFile)) {
            try {
                const data = JSON.parse(fs.readFileSync(targetFile, 'utf-8'));
                studentsCache = Array.isArray(data) ? data : (data.students || []);
            } catch (e) {
                console.error('[DataStore] 读取目标班级存档失败，重新从名单生成', e);
                studentsCache = this.buildStudentsForClass(nextName);
            }
        } else {
            studentsCache = this.buildStudentsForClass(nextName);
        }

        this.clearAllStudentUnlocks();
        this.clearAllStudentHomeworkStates();
        this.saveStudents();
        this.addLog('class_switch', `切换当前上课班级为「${nextName}」（共 ${studentsCache.length} 名学生）`, null, null, '教师');
        return { className: nextName, studentCount: studentsCache.length };
    }

    // ── 权限与课堂模式（委托 permissionsStore） ──────────────────
    getPermissions() { return permissionsStore.getPermissions(); }
    setMode(mode, durationSeconds = null) { return permissionsStore.setMode(mode, durationSeconds); }
    updatePermissions(partial) { return permissionsStore.updatePermissions(partial); }
    getActiveStudentUnlock(studentId) { return permissionsStore.getActiveStudentUnlock(studentId); }
    getStudentHomeworkState(studentId) { return permissionsStore.getStudentHomeworkState(studentId); }
    setStudentHomeworkState(studentId, opts) { return permissionsStore.setStudentHomeworkState(studentId, opts); }
    clearAllStudentHomeworkStates() { return permissionsStore.clearAllStudentHomeworkStates(); }
    grantStudentUnlock(studentId, opts) { return permissionsStore.grantStudentUnlock(studentId, opts); }
    revokeStudentUnlock(studentId, nextState = null) { return permissionsStore.revokeStudentUnlock(studentId, nextState); }
    clearAllStudentUnlocks(opts) { return permissionsStore.clearAllStudentUnlocks(opts); }
    isStudentFreeActivityUnlocked(studentId) { return permissionsStore.isStudentFreeActivityUnlocked(studentId); }

    // ── 系统配置 ────────────────────────────────────────────────
    getConfig() {
        const { teacherPasswordHash, ...safeConfig } = configCache;
        if (safeConfig.aiReview && !safeConfig.aiConfig) {
            safeConfig.aiConfig = safeConfig.aiReview;
        } else if (safeConfig.aiConfig && !safeConfig.aiReview) {
            safeConfig.aiReview = safeConfig.aiConfig;
        }
        return safeConfig;
    }

    getTeacherPasswordHash() { return configCache.teacherPasswordHash || ''; }

    verifyTeacherPassword(password) {
        if (!configCache.teacherPasswordHash) return false;
        return bcrypt.compareSync(password, configCache.teacherPasswordHash);
    }

    setTeacherPassword(newPassword) {
        configCache.teacherPasswordHash = bcrypt.hashSync(newPassword, 8);
        writeJsonAtomic(CONFIG_FILE, configCache);
        return true;
    }

    updateConfig(partial) {
        if (partial.aiConfig && !partial.aiReview) {
            partial.aiReview = partial.aiConfig;
        } else if (partial.aiReview && !partial.aiConfig) {
            partial.aiConfig = partial.aiReview;
        }
        Object.assign(configCache, partial);
        writeJsonAtomic(CONFIG_FILE, configCache);
        return this.getConfig();
    }

    // ── 装扮广场 ────────────────────────────────────────────────
    getAllOutfits() { return outfitsCache; }
    getApprovedOutfits() { return outfitsCache.filter(o => o.status === 'approved'); }
    getPendingOutfits() { return outfitsCache.filter(o => o.status === 'pending'); }
    getOutfitById(id) { return outfitsCache.find(o => o.id === id) || null; }

    addOutfit(outfit) {
        outfitsCache.unshift(outfit);
        this.saveOutfits();
        return outfit;
    }

    updateOutfit(id, updater) {
        const outfit = this.getOutfitById(id);
        if (!outfit) return null;
        updater(outfit);
        this.saveOutfits();
        return outfit;
    }

    saveOutfits() {
        writeJsonAtomic(OUTFITS_FILE, { outfits: outfitsCache });
    }

    // ── 操作日志（委托 logStore） ───────────────────────────────
    readArchiveMonth(monthKey) { return logStore.readArchiveMonth(monthKey); }
    writeArchiveMonth(monthKey, entries) { return logStore.writeArchiveMonth(monthKey, entries); }
    archiveOverflowLogs(entries) { return logStore.archiveOverflowLogs(entries); }
    getAvailableLogMonths() { return logStore.getAvailableLogMonths(); }
    getLogsByScope(scope = 'recent') { return logStore.getLogsByScope(scope); }
    buildLogEntry(type, detail, studentId = null, studentName = null, operator = '系统', meta = null) {
        return logStore.buildLogEntry(type, detail, studentId, studentName, operator, meta);
    }
    flushLogOverflowIfNeeded() { return logStore.flushLogOverflowIfNeeded(); }
    addLog(type, detail, studentId = null, studentName = null, operator = '系统', meta = null) {
        return logStore.addLog(type, detail, studentId, studentName, operator, meta);
    }
    addLogsBatch(items = []) { return logStore.addLogsBatch(items); }
    flushPendingSaves() { return logStore.flushPendingSaves(); }
    getLogById(logId) { return logStore.getLogById(logId); }
    updateLogById(logId, updater) { return logStore.updateLogById(logId, updater); }
    getAllLogs() { return logStore.getAllLogs(); }
    getLogs(limit = 100, studentId = null) { return logStore.getLogs(limit, studentId); }
}

module.exports = new DataStore();
