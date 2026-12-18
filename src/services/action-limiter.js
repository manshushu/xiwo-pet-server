// 学生端按动作类别独立冷却限制（内存级，防止同类连点刷接口，同时不阻塞跨任务切换）
const DEFAULT_COOLDOWN_MS = 2000;
const lastActionMap = new Map();

function resolveActionGroup(reqPath = '') {
    const p = String(reqPath || '').toLowerCase();
    if (p === '/touch') return 'touch';
    if (p === '/feed') return 'feed';
    if (p === '/checkin') return 'checkin';
    if (p === '/visit-interact') return 'visit';
    if (p.startsWith('/starter/')) return 'starter';
    if (p.startsWith('/pet/')) return 'pet';
    if (p.endsWith('/buy') || p.startsWith('/gacha/')) return 'shop';
    if (p.endsWith('/equip') || p.endsWith('/preset')) return 'wardrobe';
    return p || 'default';
}

function checkStudentCooldown(studentId, cooldownMs = DEFAULT_COOLDOWN_MS, group = 'default') {
    const key = `${studentId}:${group}`;
    const now = Date.now();
    const last = lastActionMap.get(key) || 0;
    const elapsed = now - last;

    if (elapsed < cooldownMs) {
        return {
            allowed: false,
            retryAfterMs: cooldownMs - elapsed
        };
    }

    lastActionMap.set(key, now);
    return { allowed: true, retryAfterMs: 0 };
}

function studentActionCooldownMiddleware(cooldownMs = DEFAULT_COOLDOWN_MS) {
    return (req, res, next) => {
        if (req.method !== 'POST') return next();
        if (req.path === '/starter/confirm') return next();
        if (!req.session || req.session.role !== 'student' || !req.session.studentId) {
            return next();
        }

        const group = resolveActionGroup(req.path);
        const result = checkStudentCooldown(req.session.studentId, cooldownMs, group);
        if (!result.allowed) {
            const waitSec = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
            return res.status(429).json({
                success: false,
                code: 'ACTION_COOLDOWN',
                retryAfterMs: result.retryAfterMs,
                message: `操作太快啦，请 ${waitSec} 秒后再试！`
            });
        }

        return next();
    };
}

module.exports = {
    DEFAULT_COOLDOWN_MS,
    checkStudentCooldown,
    studentActionCooldownMiddleware
};
