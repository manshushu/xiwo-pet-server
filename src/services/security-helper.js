const crypto = require('crypto');
const bcrypt = require('bcryptjs');

// 登录失败锁定配置：按账号（缺省账号时按 IP）连续输错 5 次触发阶梯冷却（30s -> 60s -> 120s）
const MAX_LOGIN_FAILURES = 5;
const LOGIN_LOCK_STEPS_MS = [30 * 1000, 60 * 1000, 120 * 1000];
const LOGIN_LOCK_MS = LOGIN_LOCK_STEPS_MS[0];
const LOGIN_FAIL_RESET_WINDOW_MS = 10 * 60 * 1000;
const loginFailureMap = new Map();

const TEACHER_COOKIE_NAME = 'xiwo_teacher_token';
const TEACHER_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function parseCookies(cookieHeader) {
    const cookies = {};
    if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
    cookieHeader.split(';').forEach(part => {
        const idx = part.indexOf('=');
        if (idx <= 0) return;
        const key = part.slice(0, idx).trim();
        const rawVal = part.slice(idx + 1).trim();
        if (!key) return;
        try {
            cookies[key] = decodeURIComponent(rawVal);
        } catch {
            cookies[key] = rawVal;
        }
    });
    return cookies;
}

function signTeacherPayload(payloadB64, passwordHash) {
    const key = `xiwo_pet_teacher_token_v1:${passwordHash || ''}`;
    return crypto.createHmac('sha256', key).update(payloadB64).digest('hex');
}

function createTeacherAuthToken(passwordHash, ttlMs = TEACHER_COOKIE_MAX_AGE_MS) {
    const payload = {
        role: 'teacher',
        exp: Date.now() + ttlMs
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = signTeacherPayload(payloadB64, passwordHash);
    return `${payloadB64}.${sig}`;
}

function verifyTeacherAuthToken(token, passwordHash) {
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [payloadB64, sigHex] = parts;
    if (!payloadB64 || !sigHex || !/^[0-9a-f]+$/i.test(sigHex)) return false;

    const expectedHex = signTeacherPayload(payloadB64, passwordHash);
    if (sigHex.length !== expectedHex.length) return false;
    const sigBuf = Buffer.from(sigHex, 'hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (sigBuf.length !== expectedBuf.length) return false;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

    try {
        const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
        return Boolean(
            payload &&
            payload.role === 'teacher' &&
            typeof payload.exp === 'number' &&
            payload.exp > Date.now()
        );
    } catch {
        return false;
    }
}

function hasValidTeacherCookie(req, passwordHash) {
    const cookies = parseCookies(req?.headers?.cookie);
    return verifyTeacherAuthToken(cookies[TEACHER_COOKIE_NAME], passwordHash);
}

function setTeacherAuthCookie(res, passwordHash) {
    const token = createTeacherAuthToken(passwordHash);
    res.cookie(TEACHER_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: TEACHER_COOKIE_MAX_AGE_MS
    });
    return token;
}

function clearTeacherAuthCookie(res) {
    res.clearCookie(TEACHER_COOKIE_NAME, { path: '/' });
}

function isLocalhostRequest(req) {
    const ip = req?.ip || req?.socket?.remoteAddress || req?.connection?.remoteAddress || '';
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function getClientIp(req) {
    if (!req) return '';
    const forwarded = req.headers?.['x-forwarded-for'];
    let raw = '';
    if (typeof forwarded === 'string' && forwarded.trim()) {
        raw = forwarded.split(',')[0].trim();
    } else {
        raw = req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || '';
    }
    raw = String(raw || '').trim();
    if (raw.startsWith('::ffff:')) {
        raw = raw.slice(7);
    }
    if (raw === '::1') {
        raw = '127.0.0.1';
    }
    return raw;
}

function getClientDeviceId(req) {
    if (!req) return '';
    const cookies = parseCookies(req.headers?.cookie);
    const raw =
        req.headers?.['x-device-id'] ||
        req.body?.deviceId ||
        req.body?.device_id ||
        cookies?.hw_device_id ||
        '';
    const cleaned = String(raw || '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 32);
    return cleaned.length >= 6 ? cleaned : '';
}

const defaultPwdCache = new Map();
const MAX_DEFAULT_PWD_CACHE = 2000;

function primeDefaultPasswordCache(passwordHash, defaultPwd = '123', isDefault = false) {
    if (!passwordHash) return;
    if (defaultPwdCache.size >= MAX_DEFAULT_PWD_CACHE) {
        defaultPwdCache.clear();
    }
    const pwd = String(defaultPwd || '123');
    defaultPwdCache.set(`${passwordHash}::${pwd}`, Boolean(isDefault));
}

function isDefaultStudentPassword(student, defaultPwd = '123') {
    if (!student || !student.passwordHash) return false;
    const pwd = String(defaultPwd || '123');
    const cacheKey = `${student.passwordHash}::${pwd}`;
    if (defaultPwdCache.has(cacheKey)) {
        return defaultPwdCache.get(cacheKey);
    }
    try {
        const result = bcrypt.compareSync(pwd, student.passwordHash);
        primeDefaultPasswordCache(student.passwordHash, pwd, result);
        return result;
    } catch {
        return false;
    }
}

function validateNewStudentPassword(newPassword, defaultPwd = '123') {
    const pwd = String(newPassword || '').trim();
    if (pwd.length < 4) {
        return { valid: false, message: '新密码至少需要 4 位字符' };
    }
    if (pwd === String(defaultPwd || '123')) {
        return { valid: false, message: '新密码不能与初始密码相同' };
    }
    return { valid: true, password: pwd };
}

function getFailureKeys(ip, username) {
    const keys = [];
    const cleanIp = String(ip || '').trim();
    const cleanUser = String(username || '').trim().toLowerCase();
    if (cleanUser) {
        keys.push(`user:${cleanUser}`);
    } else if (cleanIp) {
        keys.push(`ip:${cleanIp}`);
    }
    return keys;
}

function checkLoginBlocked(ip, username, now = Date.now()) {
    for (const key of getFailureKeys(ip, username)) {
        const rec = loginFailureMap.get(key);
        if (!rec) continue;
        if (rec.lockedUntil && rec.lockedUntil > now) {
            const remainSec = Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000));
            return { blocked: true, remainSec, lockLevel: rec.lockLevel || 1 };
        }
        if (now - rec.lastFailAt >= LOGIN_FAIL_RESET_WINDOW_MS) {
            loginFailureMap.delete(key);
            continue;
        }
        if (rec.lockedUntil && rec.lockedUntil <= now) {
            rec.lockedUntil = 0;
            rec.count = 0;
        }
    }
    return { blocked: false, remainSec: 0, lockLevel: 0 };
}

function recordLoginFailure(ip, username, now = Date.now()) {
    let maxCount = 0;
    let locked = false;
    let lockSec = 0;
    let lockLevel = 0;

    for (const key of getFailureKeys(ip, username)) {
        const prev = loginFailureMap.get(key);
        const isExpired = !prev || (
            now - prev.lastFailAt >= LOGIN_FAIL_RESET_WINDOW_MS &&
            (!prev.lockedUntil || prev.lockedUntil <= now)
        );
        const prevCount = isExpired || (prev.lockedUntil && prev.lockedUntil <= now) ? 0 : (prev.count || 0);
        const prevLevel = isExpired ? 0 : (prev.lockLevel || 0);
        const count = prevCount + 1;

        if (count >= MAX_LOGIN_FAILURES) {
            const nextLevel = prevLevel + 1;
            const stepIdx = Math.min(nextLevel - 1, LOGIN_LOCK_STEPS_MS.length - 1);
            const lockMs = LOGIN_LOCK_STEPS_MS[stepIdx];
            loginFailureMap.set(key, {
                count: 0,
                lockLevel: nextLevel,
                lastFailAt: now,
                lockedUntil: now + lockMs
            });
            locked = true;
            maxCount = MAX_LOGIN_FAILURES;
            lockSec = Math.max(lockSec, Math.ceil(lockMs / 1000));
            lockLevel = Math.max(lockLevel, nextLevel);
        } else {
            loginFailureMap.set(key, {
                count,
                lockLevel: prevLevel,
                lastFailAt: now,
                lockedUntil: 0
            });
            if (count > maxCount) maxCount = count;
            if (prevLevel > lockLevel) lockLevel = prevLevel;
        }
    }

    return {
        count: maxCount,
        remaining: locked ? 0 : Math.max(0, MAX_LOGIN_FAILURES - maxCount),
        locked,
        lockSec,
        lockLevel
    };
}

function clearLoginFailure(ip, username) {
    for (const key of getFailureKeys(ip, username)) {
        loginFailureMap.delete(key);
    }
}

function clearAllLoginFailures() {
    loginFailureMap.clear();
}

module.exports = {
    MAX_LOGIN_FAILURES,
    LOGIN_LOCK_STEPS_MS,
    LOGIN_LOCK_MS,
    LOGIN_FAIL_RESET_WINDOW_MS,
    TEACHER_COOKIE_NAME,
    TEACHER_COOKIE_MAX_AGE_MS,
    getClientIp,
    getClientDeviceId,
    isDefaultStudentPassword,
    primeDefaultPasswordCache,
    validateNewStudentPassword,
    checkLoginBlocked,
    recordLoginFailure,
    clearLoginFailure,
    clearAllLoginFailures,
    parseCookies,
    createTeacherAuthToken,
    verifyTeacherAuthToken,
    hasValidTeacherCookie,
    setTeacherAuthCookie,
    clearTeacherAuthCookie,
    isLocalhostRequest
};
