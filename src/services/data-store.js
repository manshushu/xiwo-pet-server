const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

// 统一数据文件存储路径（支持环境变量覆盖、开发环境与 pkg 打包后的可执行文件同级目录）
const getDataDir = () => {
    let dir;
    if (process.env.XIWO_DATA_DIR || process.env.PET_DATA_DIR) {
        dir = path.resolve(process.env.XIWO_DATA_DIR || process.env.PET_DATA_DIR);
    } else if (process.pkg) {
        // pkg 打包运行模式：保存在 exe 文件同级 data 目录下
        dir = path.join(path.dirname(process.execPath), 'data');
    } else {
        // 源码运行模式：保存在项目根目录下的 data 目录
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

function mergeLogsById(primary, secondary) {
    const map = new Map();
    for (const item of [...(primary || []), ...(secondary || [])]) {
        if (!item) continue;
        if (item.id) {
            if (!map.has(item.id)) {
                map.set(item.id, item);
            }
        } else {
            map.set(`__anon_${map.size}_${Math.random()}`, item);
        }
    }
    return sortLogsDesc(Array.from(map.values()));
}

function getClassFilePath(className) {
    if (!fs.existsSync(CLASSES_DIR)) {
        fs.mkdirSync(CLASSES_DIR, { recursive: true });
    }
    const safeName = normalizeClassKey(className) || 'default_class';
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

// 内存高速缓存
let studentsCache = [];
let outfitsCache = [];
let logsCache = [];
let permissionsCache = {
    currentMode: 'class', // 'class' | 'break' | 'interactive' | 'dismissed'
    modeEndTime: null,
    decayEnabled: true,
    allowOutfitPublish: false,
    studentUnlocks: {},
    studentHomeworkStates: {}
};
let configCache = {
    port: 3000,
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

// 45位默认学生姓名库
const DEFAULT_STUDENT_NAMES = [
    '张晨', '李子涵', '王宇轩', '赵梓晴', '刘俊杰', '陈雨桐', '杨浩宇', '黄欣怡', '周博文', '吴若曦',
    '徐泽宇', '孙梦琪', '马天佑', '朱诗涵', '胡逸飞', '郭嘉欣', '何锦程', '高雅楠', '林子墨', '罗思源',
    '郑凯文', '梁晓峰', '谢佳怡', '宋子恒', '唐语嫣', '许振轩', '韩依诺', '冯嘉豪', '邓雅婷', '曹煜晨',
    '彭宇辰', '曾楚涵', '萧天逸', '田雨馨', '董子轩', '袁若水', '潘俊宇', '于梦瑶', '蒋浩然', '蔡佳颖',
    '余明轩', '叶梓涵', '杜宇飞', '苏若琳', '魏宏远'
];

// 安全写入 JSON 文件
function writeJsonAtomic(filePath, data, strict = false) {
    try {
        const tempPath = `${filePath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}`;
        fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
        fs.renameSync(tempPath, filePath);
    } catch (err) {
        console.error('[DataStore] 写入文件失败:', filePath, err);
        if (strict) throw err;
    }
}

class DataStore {
    constructor() {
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
        if (!configCache.adoptionMode) {
            configCache.adoptionMode = 'choose';
        }
        if (!Array.isArray(configCache.visibleBoards)) {
            configCache.visibleBoards = ['honor', 'darkhorse', 'collection', 'popularity'];
        }
        if (configCache.darkhorsePeriodKey === undefined) {
            configCache.darkhorsePeriodKey = null;
        }
        if (!configCache.teacherPasswordHash) {
            configCache.teacherPasswordHash = bcrypt.hashSync('teacher123', 8);
            writeJsonAtomic(CONFIG_FILE, configCache);
        }

        // 2. 初始化权限状态
        if (fs.existsSync(PERMISSIONS_FILE)) {
            try {
                permissionsCache = JSON.parse(fs.readFileSync(PERMISSIONS_FILE, 'utf-8'));
            } catch (e) {
                console.error('[DataStore] 读取 permissions.json 错误，使用默认设置', e);
            }
        } else {
            writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
        }

        if (!permissionsCache.studentUnlocks || typeof permissionsCache.studentUnlocks !== 'object' || Array.isArray(permissionsCache.studentUnlocks)) {
            permissionsCache.studentUnlocks = {};
            writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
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
                writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
            }
        }

        if (!permissionsCache.studentHomeworkStates || typeof permissionsCache.studentHomeworkStates !== 'object' || Array.isArray(permissionsCache.studentHomeworkStates)) {
            permissionsCache.studentHomeworkStates = {};
            writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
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
                writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
            }
        }

        if (permissionsCache.currentMode === 'outfit_create') {
            permissionsCache.currentMode = 'interactive';
            permissionsCache.modeEndTime = null;
            writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
        }

        // 启动时检查临时课堂模式是否已过期，若已过期立即恢复为标准上课模式
        if (permissionsCache.modeEndTime && Date.now() >= permissionsCache.modeEndTime) {
            console.log('[DataStore] 检测到过期的临时课堂模式，启动时已即时重置为上课模式');
            permissionsCache.currentMode = 'class';
            permissionsCache.modeEndTime = null;
            writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
        }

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
                    status: 'active', // 'active' | 'frozen'
                    pet: createDefaultPet(),
                    createdAt: new Date().toISOString()
                });
            }
            this.saveStudents();
        } else {
            // 兼容老学生档案补全御三家领养、图鉴与多周目字段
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
        if (fs.existsSync(LOGS_FILE)) {
            try {
                const data = JSON.parse(fs.readFileSync(LOGS_FILE, 'utf-8'));
                logsCache = Array.isArray(data) ? data : (data.logs || []);
            } catch (e) {
                console.error('[DataStore] 读取 logs.json 错误', e);
                logsCache = [];
            }
        } else {
            writeJsonAtomic(LOGS_FILE, logsCache);
        }
    }

    // ── 学生存取 ────────────────────────────────────────────────
    createDefaultPet() {
        return createDefaultPet();
    }

    getAllStudents() {
        return studentsCache;
    }

    normalizePetCosmetics(pet = {}) {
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

    getSafeStudent(student) {
        if (!student) return null;
        const { passwordHash, trainingCompleted, ...safe } = student;
        if (safe.pet) {
            safe.pet = this.normalizePetCosmetics(safe.pet);
        }
        safe.checkedInToday = Boolean(safe.pet?.lastCheckinDate && safe.pet.lastCheckinDate === getLocalDateKey());
        return safe;
    }

    getSafeStudentById(id) {
        const student = this.getStudentById(id);
        return this.getSafeStudent(student);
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
        this.saveStudents();
        return true;
    }

    recordStudentSeat(studentId, { ip = '', deviceId = '', forceUpdate = false } = {}) {
        const student = this.getStudentById(studentId);
        if (!student) return false;

        const cleanIp = String(ip || '').trim();
        const cleanDeviceId = String(deviceId || '').trim();
        if (!cleanIp && !cleanDeviceId) return false;

        let changed = false;

        if (forceUpdate) {
            if (cleanDeviceId && student.boundDeviceId !== cleanDeviceId) {
                student.boundDeviceId = cleanDeviceId;
                changed = true;
            }
            if (cleanIp && student.boundIp !== cleanIp) {
                student.boundIp = cleanIp;
                changed = true;
            }
        } else {
            if (!student.boundDeviceId && cleanDeviceId) {
                student.boundDeviceId = cleanDeviceId;
                changed = true;
            }
            if (!student.boundIp && cleanIp) {
                student.boundIp = cleanIp;
                changed = true;
            }

            // 还原卡重启会清空浏览器 localStorage/cookie 中的 deviceId：
            // 若内网 IP 与该生已绑定 IP 一致，则自动把设备码刷新为当前新码；反之亦然
            if (student.boundIp && cleanIp && student.boundIp === cleanIp && cleanDeviceId && student.boundDeviceId !== cleanDeviceId) {
                student.boundDeviceId = cleanDeviceId;
                changed = true;
            } else if (student.boundDeviceId && cleanDeviceId && student.boundDeviceId === cleanDeviceId && cleanIp && student.boundIp !== cleanIp) {
                student.boundIp = cleanIp;
                changed = true;
            }
        }

        if (changed) {
            student.boundUpdatedAt = new Date().toISOString();
            this.saveStudents();
        }
        return changed;
    }

    evaluateSeatTrust(studentId, { ip = '', deviceId = '' } = {}) {
        const student = this.getStudentById(studentId);
        const cleanIp = String(ip || '').trim();
        const cleanDeviceId = String(deviceId || '').trim();

        if (!student) {
            return {
                trustLevel: 'unbound',
                isTrusted: false,
                trustLabel: '未找到学生',
                conflictOwner: null
            };
        }

        let conflictByDevice = null;
        let conflictByIp = null;
        for (const other of studentsCache) {
            if (other.id === student.id) continue;
            if (!conflictByDevice && cleanDeviceId && other.boundDeviceId && other.boundDeviceId === cleanDeviceId) {
                conflictByDevice = other;
            }
            if (!conflictByIp && cleanIp && other.boundIp && other.boundIp === cleanIp) {
                conflictByIp = other;
            }
        }
        const conflictOwnerRaw = conflictByDevice || conflictByIp;
        const conflictOwner = conflictOwnerRaw
            ? {
                id: conflictOwnerRaw.id,
                username: conflictOwnerRaw.username,
                displayName: conflictOwnerRaw.displayName
            }
            : null;

        const deviceMatched = Boolean(cleanDeviceId && student.boundDeviceId && student.boundDeviceId === cleanDeviceId);
        const ipMatched = Boolean(cleanIp && student.boundIp && student.boundIp === cleanIp);
        const ipTrusted = ipMatched && !(conflictByDevice && conflictByDevice.id !== student.id);

        if (deviceMatched || ipTrusted) {
            return {
                trustLevel: 'trusted',
                isTrusted: true,
                trustLabel: '本人常用机位',
                conflictOwner: null
            };
        }

        if (conflictOwner) {
            return {
                trustLevel: 'conflict',
                isTrusted: false,
                trustLabel: '异常机位',
                conflictOwner
            };
        }

        if (student.boundIp || student.boundDeviceId) {
            return {
                trustLevel: 'mismatch',
                isTrusted: false,
                trustLabel: '换机位',
                conflictOwner: null
            };
        }

        return {
            trustLevel: 'unbound',
            isTrusted: false,
            trustLabel: '未绑定常用机位',
            conflictOwner: null
        };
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

        // 先保存当前班级数据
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

    // ── 权限与课堂模式 ──────────────────────────────────────────
    getPermissions() {
        return permissionsCache;
    }

    setMode(mode, durationSeconds = null) {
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
        writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
        return permissionsCache;
    }

    updatePermissions(partial) {
        Object.assign(permissionsCache, partial);
        writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
        return permissionsCache;
    }

    getActiveStudentUnlock(studentId) {
        if (studentId === undefined || studentId === null) return null;
        const map = permissionsCache.studentUnlocks;
        if (!map || typeof map !== 'object') return null;
        const key = String(studentId);
        const rec = map[key];
        if (!rec) return null;
        if (rec.dateKey !== getLocalDateKey()) {
            delete map[key];
            writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
            return null;
        }
        return rec;
    }

    getStudentHomeworkState(studentId) {
        if (studentId === undefined || studentId === null) return null;
        const map = permissionsCache.studentHomeworkStates;
        if (!map || typeof map !== 'object') return null;
        const key = String(studentId);
        const rec = map[key];
        if (!rec) return null;
        if (rec.dateKey !== getLocalDateKey()) {
            delete map[key];
            writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
            return null;
        }
        return rec;
    }

    setStudentHomeworkState(studentId, { status, feedback = '', source = 'auto' } = {}) {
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
        writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
        return record;
    }

    clearAllStudentHomeworkStates() {
        const hadAny = permissionsCache.studentHomeworkStates && Object.keys(permissionsCache.studentHomeworkStates).length > 0;
        permissionsCache.studentHomeworkStates = {};
        if (hadAny) {
            writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
        }
        return permissionsCache.studentHomeworkStates;
    }

    grantStudentUnlock(studentId, { level = 'passed', reason = '作业检查通过', source = 'auto' } = {}) {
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
        permissionsCache.studentHomeworkStates[key] = {
            studentId: Number(studentId),
            status: normalizedLevel,
            feedback: record.reason,
            source: record.source,
            dateKey: todayKey,
            updatedAt: nowIso
        };
        writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
        return record;
    }

    revokeStudentUnlock(studentId, nextState = null) {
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
            writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
        }
        return existed;
    }

    clearAllStudentUnlocks({ markRevoked = false } = {}) {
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
            writeJsonAtomic(PERMISSIONS_FILE, permissionsCache);
        }
        return permissionsCache.studentUnlocks;
    }

    isStudentFreeActivityUnlocked(studentId) {
        const mode = permissionsCache.currentMode || 'class';
        if (mode === 'dismissed') return false;
        if (mode === 'interactive' || mode === 'break') return true;
        return Boolean(this.getActiveStudentUnlock(studentId));
    }

    // ── 系统配置 ────────────────────────────────────────────────
    getConfig() {
        // 排除密码哈希后返回，并兼容 aiReview 与 aiConfig
        const { teacherPasswordHash, ...safeConfig } = configCache;
        if (safeConfig.aiReview && !safeConfig.aiConfig) {
            safeConfig.aiConfig = safeConfig.aiReview;
        } else if (safeConfig.aiConfig && !safeConfig.aiReview) {
            safeConfig.aiReview = safeConfig.aiConfig;
        }
        return safeConfig;
    }

    getTeacherPasswordHash() {
        return configCache.teacherPasswordHash || '';
    }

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
        // 双向同步 aiConfig 和 aiReview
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
    getAllOutfits() {
        return outfitsCache;
    }

    getApprovedOutfits() {
        return outfitsCache.filter(o => o.status === 'approved');
    }

    getPendingOutfits() {
        return outfitsCache.filter(o => o.status === 'pending');
    }

    getOutfitById(id) {
        return outfitsCache.find(o => o.id === id) || null;
    }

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

    // ── 操作日志 ────────────────────────────────────────────────
    readArchiveMonth(monthKey) {
        if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return [];
        const filePath = path.join(LOGS_ARCHIVE_DIR, `${monthKey}.json`);
        if (!fs.existsSync(filePath)) return [];
        try {
            const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
            return Array.isArray(data) ? data : (Array.isArray(data?.logs) ? data.logs : []);
        } catch (e) {
            console.error(`[DataStore] 读取归档日志失败: ${filePath}`, e);
            return [];
        }
    }

    writeArchiveMonth(monthKey, entries) {
        if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return;
        if (!fs.existsSync(LOGS_ARCHIVE_DIR)) {
            fs.mkdirSync(LOGS_ARCHIVE_DIR, { recursive: true });
        }
        const filePath = path.join(LOGS_ARCHIVE_DIR, `${monthKey}.json`);
        writeJsonAtomic(filePath, { month: monthKey, logs: entries });
    }

    archiveOverflowLogs(entries) {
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
            const existing = this.readArchiveMonth(monthKey);
            const merged = mergeLogsById(newEntries, existing);
            this.writeArchiveMonth(monthKey, merged);
        }
    }

    getAvailableLogMonths() {
        const months = new Set();
        for (const entry of logsCache) {
            if (!entry) continue;
            months.add(getLogMonthKey(entry));
        }
        if (fs.existsSync(LOGS_ARCHIVE_DIR)) {
            try {
                const files = fs.readdirSync(LOGS_ARCHIVE_DIR);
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

    getLogsByScope(scope = 'recent') {
        const cleanScope = String(scope || 'recent').trim();
        if (!cleanScope || cleanScope === 'recent') {
            return logsCache;
        }
        if (cleanScope === 'all') {
            let archived = [];
            if (fs.existsSync(LOGS_ARCHIVE_DIR)) {
                try {
                    const files = fs.readdirSync(LOGS_ARCHIVE_DIR)
                        .filter(f => /^\d{4}-\d{2}\.json$/.test(f))
                        .sort((a, b) => b.localeCompare(a));
                    for (const file of files) {
                        const monthKey = file.slice(0, 7);
                        archived = archived.concat(this.readArchiveMonth(monthKey));
                    }
                } catch (e) {
                    console.error('[DataStore] 汇总全部归档日志失败', e);
                }
            }
            return mergeLogsById(logsCache, archived);
        }
        if (/^\d{4}-\d{2}$/.test(cleanScope)) {
            const fromCache = logsCache.filter(entry => getLogMonthKey(entry) === cleanScope);
            const fromArchive = this.readArchiveMonth(cleanScope);
            return mergeLogsById(fromCache, fromArchive);
        }
        return logsCache;
    }

    buildLogEntry(type, detail, studentId = null, studentName = null, operator = '系统', meta = null) {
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

    flushLogOverflowIfNeeded() {
        if (logsCache.length > ACTIVE_LOG_LIMIT + ACTIVE_LOG_ARCHIVE_BATCH) {
            const overflow = logsCache.slice(ACTIVE_LOG_LIMIT);
            this.archiveOverflowLogs(overflow);
            logsCache = logsCache.slice(0, ACTIVE_LOG_LIMIT);
        }
    }

    addLog(type, detail, studentId = null, studentName = null, operator = '系统', meta = null) {
        const entry = this.buildLogEntry(type, detail, studentId, studentName, operator, meta);
        logsCache.unshift(entry);
        this.flushLogOverflowIfNeeded();
        writeJsonAtomic(LOGS_FILE, { logs: logsCache });
        return entry;
    }

    addLogsBatch(items = []) {
        if (!Array.isArray(items) || items.length === 0) return [];
        const entries = [];
        for (const item of items) {
            if (!item || !item.type) continue;
            entries.push(this.buildLogEntry(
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
        this.flushLogOverflowIfNeeded();
        writeJsonAtomic(LOGS_FILE, { logs: logsCache });
        return entries;
    }

    getLogById(logId) {
        if (!logId) return null;
        const foundInCache = logsCache.find(l => l.id === logId);
        if (foundInCache) return foundInCache;
        if (fs.existsSync(LOGS_ARCHIVE_DIR)) {
            try {
                const files = fs.readdirSync(LOGS_ARCHIVE_DIR)
                    .filter(f => /^\d{4}-\d{2}\.json$/.test(f))
                    .sort((a, b) => b.localeCompare(a));
                for (const file of files) {
                    const monthLogs = this.readArchiveMonth(file.slice(0, 7));
                    const found = monthLogs.find(l => l.id === logId);
                    if (found) return found;
                }
            } catch (e) {
                console.error('[DataStore] 在归档中查找日志失败', e);
            }
        }
        return null;
    }

    updateLogById(logId, updater) {
        if (!logId) return null;
        const entry = logsCache.find(l => l.id === logId);
        if (entry) {
            updater(entry);
            writeJsonAtomic(LOGS_FILE, { logs: logsCache });
            return entry;
        }
        if (fs.existsSync(LOGS_ARCHIVE_DIR)) {
            try {
                const files = fs.readdirSync(LOGS_ARCHIVE_DIR)
                    .filter(f => /^\d{4}-\d{2}\.json$/.test(f))
                    .sort((a, b) => b.localeCompare(a));
                for (const file of files) {
                    const monthKey = file.slice(0, 7);
                    const monthLogs = this.readArchiveMonth(monthKey);
                    const archivedEntry = monthLogs.find(l => l.id === logId);
                    if (archivedEntry) {
                        updater(archivedEntry);
                        this.writeArchiveMonth(monthKey, monthLogs);
                        return archivedEntry;
                    }
                }
            } catch (e) {
                console.error('[DataStore] 更新归档日志失败', e);
            }
        }
        return null;
    }

    getAllLogs() {
        return logsCache;
    }

    getLogs(limit = 100, studentId = null) {
        let list = logsCache;
        if (studentId !== null && studentId !== undefined) {
            const numId = Number(studentId);
            list = list.filter(l => l.studentId === numId);
        }
        return list.slice(0, limit);
    }
}

module.exports = new DataStore();
