const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const dataStore = require('../services/data-store');
const broadcaster = require('../ws/broadcaster');
const wsServer = require('../ws/ws-server');
const { applyStudentScoreChange, applyBatchStudentScoreChange } = require('../services/score-helper');
const { getCurrentPeriodKey, computeStudentMetrics, computeClassHonorBadges, buildLeaderboard } = require('../services/ranking-helper');
const { LEADERBOARD_TYPES } = require('../public/shared/js/skins-catalog');
const { buildAuditLogs, revertSingleLog } = require('../services/recovery-helper');
const pwdResetQueue = require('../services/pwd-reset-queue');
const {
    hasValidTeacherCookie,
    setTeacherAuthCookie,
    isLocalhostRequest,
    clearLoginFailure,
    clearAllLoginFailures
} = require('../services/security-helper');

function enrichStudentsWithHonors(safeStudents, cfg) {
    const periodKey = getCurrentPeriodKey(cfg);
    const badgeMap = computeClassHonorBadges(safeStudents, periodKey);
    return safeStudents.map(s => {
        const metrics = computeStudentMetrics(s, periodKey);
        return {
            ...s,
            rankInfo: metrics.rank,
            honorScore: metrics.honorScore,
            honorBadges: badgeMap.get(s.id) || [],
            homeworkUnlock: dataStore.getActiveStudentUnlock(s.id)
        };
    });
}

// 教师鉴权中间件
function requireTeacher(req, res, next) {
    if (req.session && req.session.role === 'teacher') {
        return next();
    }

    if (hasValidTeacherCookie(req, dataStore.getTeacherPasswordHash())) {
        if (req.session && !req.session.role) {
            req.session.role = 'teacher';
            req.session.displayName = '教师机控制台';
        }
        return next();
    }

    // 本机 localhost 访问时提供便携通道
    if (isLocalhostRequest(req)) {
        if (req.session && !req.session.role) {
            req.session.role = 'teacher';
            req.session.displayName = '教师机控制台';
        }
        return next();
    }

    return res.status(403).json({
        success: false,
        code: 'TEACHER_AUTH_REQUIRED',
        message: '登录状态已失效，请重新登录教师端'
    });
}

router.use('/student-preview', require('./teacher-student-preview'));
router.use(requireTeacher);
router.use('/training', require('./training').teacher);

// 获取所有学生全量数据（脱敏下发，杜绝泄露密码哈希）
router.get('/students', (req, res) => {
    const cfg = dataStore.getConfig();
    const students = enrichStudentsWithHonors(dataStore.getAllSafeStudents(), cfg);
    res.json({
        success: true,
        students,
        permissions: dataStore.getPermissions(),
        config: cfg
    });
});

// 获取可选班级列表（来自全校真实名单）
router.get('/classes', (req, res) => {
    res.json({
        success: true,
        currentClassName: dataStore.getConfig().className,
        classes: dataStore.getAvailableClasses()
    });
});

// 切换当前上课班级（自动加载或初始化该班真实学生名单）
router.post('/switch-class', (req, res) => {
    const { className } = req.body || {};
    if (!className || !String(className).trim()) {
        return res.status(400).json({ success: false, message: '请选择有效班级名称' });
    }
    const result = dataStore.switchClass(String(className).trim());
    if (!result) {
        return res.status(400).json({ success: false, message: '切换班级失败' });
    }
    broadcaster.broadcastClassState();
    const cfg = dataStore.getConfig();
    res.json({
        success: true,
        ...result,
        students: enrichStudentsWithHonors(dataStore.getAllSafeStudents(), cfg),
        config: cfg
    });
});

// 加分/扣分 (单人/多选/全班)
router.post('/score', (req, res) => {
    const { studentIds, coinsDelta = 0, fullnessDelta = 0, reason = '课堂表现优异' } = req.body;
    if (!studentIds || !Array.isArray(studentIds) || studentIds.length === 0) {
        return res.status(400).json({ success: false, message: '请选择至少一名学生' });
    }

    const cDelta = Number(coinsDelta) || 0;
    const fDelta = Number(fullnessDelta) || 0;
    const batchRes = applyBatchStudentScoreChange(studentIds, {
        coinsDelta: cDelta,
        fullnessDelta: fDelta,
        reason,
        operator: '教师',
        source: 'teacher'
    });

    res.json({ success: true, count: batchRes.count });
});

// 切换课堂模式
router.post('/mode', (req, res) => {
    const { mode, durationSeconds = 0 } = req.body;
    const validModes = ['class', 'break', 'interactive', 'outfit_create', 'dismissed'];
    if (!validModes.includes(mode)) {
        return res.status(400).json({ success: false, message: '无效的课堂模式' });
    }

    const updatedPermissions = dataStore.setMode(mode, durationSeconds);
    const modeNames = {
        'class': '上课专注模式（学生端锁定）',
        'break': '课间休息模式',
        'interactive': '自由互动模式（开放喂食与抚摸）',
        'outfit_create': '装扮创作时间（开放编辑器与投稿）',
        'dismissed': '下课归档模式'
    };

    dataStore.addLog('mode_change', `切换课堂模式为「${modeNames[mode]}」${durationSeconds > 0 ? `，限时${durationSeconds}秒` : ''}`, null, null, '教师');
    broadcaster.broadcastModeChange(mode, updatedPermissions.modeEndTime);
    if (mode === 'dismissed') {
        broadcaster.broadcastClassState();
    }

    res.json({ success: true, permissions: updatedPermissions });
});

// 一键收回全班或单个学生的作业自由活动解锁
router.post('/homework-unlock/revoke', (req, res) => {
    const { studentId, all = false } = req.body || {};

    if (all) {
        const currentUnlocks = Object.keys(dataStore.getPermissions().studentUnlocks || {});
        dataStore.clearAllStudentUnlocks({ markRevoked: true });
        currentUnlocks.forEach(sid => {
            broadcaster.sendToStudent(Number(sid), 'personal_unlock_update', {
                unlocked: false,
                level: 'revoked',
                unlock: null,
                feedback: '老师已结束本次自由活动',
                message: '📚 教师已收回本次作业个人自由活动权限'
            });
        });
        dataStore.addLog('homework_unlock_clear', '一键收回了全班作业个人自由活动权限', null, null, '教师');
        broadcaster.broadcastClassState();
        return res.json({ success: true, clearedCount: currentUnlocks.length });
    }

    const numId = Number(studentId);
    if (!numId) {
        return res.status(400).json({ success: false, message: '缺少有效 studentId' });
    }
    const student = dataStore.getStudentById(numId);
    if (!student) {
        return res.status(404).json({ success: false, message: '学生未找到' });
    }

    const existed = dataStore.revokeStudentUnlock(numId, {
        status: 'revoked',
        feedback: '老师已结束本次自由活动',
        source: 'teacher'
    });
    broadcaster.sendToStudent(numId, 'personal_unlock_update', {
        unlocked: false,
        level: 'revoked',
        unlock: null,
        feedback: '老师已结束本次自由活动',
        message: '📚 教师已收回你的个人自由活动权限'
    });
    dataStore.addLog('homework_unlock_revoke', `收回了 ${student.displayName} 的作业个人自由活动权限`, student.id, student.displayName, '教师');
    broadcaster.broadcastClassState();
    return res.json({ success: true, revoked: existed });
});

// 随机提问抽选学生
router.post('/random-pick', (req, res) => {
    const activeStudents = dataStore.getAllStudents().filter(s => s.status === 'active');
    if (activeStudents.length === 0) {
        return res.status(400).json({ success: false, message: '暂无可用学生' });
    }
    const chosen = activeStudents[Math.floor(Math.random() * activeStudents.length)];
    dataStore.addLog('random_pick', `随机点名抽取了 ${chosen.displayName}`, chosen.id, chosen.displayName, '教师');

    broadcaster.broadcastAll('random_picked', {
        studentId: chosen.id,
        displayName: chosen.displayName
    });

    const cfg = dataStore.getConfig();
    const enrichedList = enrichStudentsWithHonors(dataStore.getAllSafeStudents(), cfg);
    const enrichedChosen = enrichedList.find(s => s.id === chosen.id) || dataStore.getSafeStudent(chosen);

    res.json({ success: true, student: enrichedChosen });
});

// 一键全班基础分（直接给全班未冻结学生发放固定课堂币与经验，无需先全选）
router.post('/class-bonus', (req, res) => {
    const coins = Math.max(1, Math.min(50, Number(req.body?.coins) || 10));
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : '全班守纪与专注基础奖励';

    const activeIds = dataStore.getAllStudents()
        .filter(s => s.status === 'active')
        .map(s => s.id);
    const batchRes = applyBatchStudentScoreChange(activeIds, {
        rawCoinsDelta: coins,
        fullnessDelta: 2,
        reason,
        logType: 'class_bonus',
        operator: '教师',
        source: 'teacher'
    });

    broadcaster.broadcastClassState();
    res.json({ success: true, count: batchRes.count, coins });
});

// 教师端查看多维荣耀排行榜（开放全部 5 大分榜，支持投屏结算）
router.get('/leaderboard', (req, res) => {
    const cfg = dataStore.getConfig();
    const validIds = LEADERBOARD_TYPES.map(b => b.id);
    const reqBoard = typeof req.query.board === 'string' ? req.query.board : 'honor';
    const activeBoard = validIds.includes(reqBoard) ? reqBoard : 'honor';
    const periodKey = getCurrentPeriodKey(cfg);
    const students = dataStore.getAllSafeStudents();
    const gradeData = activeBoard === 'grade' ? dataStore.getSameGradeClassStudents() : null;

    const result = buildLeaderboard({
        board: activeBoard,
        students,
        currentPeriodKey: periodKey,
        selfClassName: cfg.className,
        gradeData
    });

    res.json({
        success: true,
        visibleBoards: Array.isArray(cfg.visibleBoards) ? cfg.visibleBoards : ['honor', 'darkhorse', 'collection', 'popularity'],
        darkhorsePeriodKey: cfg.darkhorsePeriodKey || null,
        ...result
    });
});

// 教师控制学生端可见榜单范围
router.post('/leaderboard/settings', (req, res) => {
    const validIds = LEADERBOARD_TYPES.map(b => b.id);
    const incoming = Array.isArray(req.body?.visibleBoards) ? req.body.visibleBoards : [];
    const filtered = validIds.filter(id => incoming.includes(id));

    const updated = dataStore.updateConfig({ visibleBoards: filtered });
    dataStore.addLog('leaderboard_settings', `更新学生可见榜单配置：${filtered.length > 0 ? filtered.join(', ') : '全部隐藏'}`, null, null, '教师');
    broadcaster.broadcastAll('leaderboard_config_update', { visibleBoards: filtered });

    res.json({ success: true, visibleBoards: updated.visibleBoards });
});

// 教师手动重置黑马进步榜（开启新课堂或新周期冲刺）
router.post('/leaderboard/reset-darkhorse', (req, res) => {
    const newKey = `custom_${Date.now()}`;
    dataStore.updateConfig({ darkhorsePeriodKey: newKey });
    dataStore.addLog('darkhorse_reset', `教师开启了新一轮黑马进步榜冲刺 (${newKey})`, null, null, '教师');
    broadcaster.broadcastAll('leaderboard_config_update', { darkhorsePeriodKey: newKey });

    res.json({ success: true, darkhorsePeriodKey: newKey });
});

// 重置学生密码
router.post('/student/reset-pwd', (req, res) => {
    const { studentId, newPassword = '123' } = req.body;
    const ok = dataStore.resetStudentPassword(studentId, newPassword);
    if (ok) {
        const student = dataStore.getStudentById(studentId);
        if (student) {
            clearLoginFailure(null, student.username);
            dataStore.addLog('pwd_reset', `重置了 ${student.displayName} 的登录密码并解除登录锁定`, student.id, student.displayName, '教师');
        }
        return res.json({ success: true, message: `密码已成功重置为 ${newPassword}，登录锁定已同步解除` });
    }
    res.status(404).json({ success: false, message: '学生未找到' });
});

// 获取待审批的密码重置申请列表
router.get('/pwd-reset-requests', (req, res) => {
    const queue = pwdResetQueue.getPendingList();
    res.json({ success: true, ...queue });
});

// 切换密码重置自动审批 / 手动审批模式
router.post('/pwd-reset-requests/auto-approve', (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    dataStore.updateConfig({ pwdResetAutoApprove: enabled });
    dataStore.addLog(
        'settings_update',
        enabled ? '开启了学生密码重置自动审批' : '将学生密码重置切换为手动审批',
        null,
        null,
        '教师'
    );
    const queue = pwdResetQueue.getPendingList();
    broadcaster.broadcastToTeachers('pwd_reset_queue_update', queue);
    res.json({
        success: true,
        message: enabled
            ? '已开启自动审批（仅已验证的独占常用设备自动通过；共享IP只记录，首次、换机或重复设备转人工）'
            : '已切换为手动审批',
        ...queue
    });
});

// 批准单条密码重置申请（自动重置为初始密码并更新常用机位）
router.post('/pwd-reset-requests/approve', (req, res) => {
    const { studentId } = req.body || {};
    const result = pwdResetQueue.approveOne(studentId);
    const queue = pwdResetQueue.getPendingList();
    broadcaster.broadcastToTeachers('pwd_reset_queue_update', queue);
    if (!result.ok) {
        return res.status(404).json({ success: false, message: result.message, ...queue });
    }
    res.json({
        success: true,
        message: `已批准 ${result.displayName} 的密码重置申请`,
        ...queue
    });
});

// 一键批准全部可信申请（本人常用机位）
router.post('/pwd-reset-requests/approve-trusted', (req, res) => {
    const result = pwdResetQueue.approveAllTrusted();
    const queue = pwdResetQueue.getPendingList();
    broadcaster.broadcastToTeachers('pwd_reset_queue_update', queue);
    res.json({
        success: true,
        approvedCount: result.approvedCount,
        approvedNames: result.approvedNames,
        message: result.approvedCount > 0
            ? `已一键批准 ${result.approvedCount} 条本人常用机位申请`
            : '当前没有可一键批准的可信申请',
        ...queue
    });
});

// 拒绝单条密码重置申请
router.post('/pwd-reset-requests/reject', (req, res) => {
    const { studentId } = req.body || {};
    const result = pwdResetQueue.rejectOne(studentId);
    const queue = pwdResetQueue.getPendingList();
    broadcaster.broadcastToTeachers('pwd_reset_queue_update', queue);
    if (!result.ok) {
        return res.status(404).json({ success: false, message: result.message, ...queue });
    }
    res.json({
        success: true,
        message: `已拒绝 ${result.displayName} 的重置申请`,
        ...queue
    });
});

// 一键拒绝全部异常/非本人常用机位申请
router.post('/pwd-reset-requests/reject-untrusted', (req, res) => {
    const result = pwdResetQueue.rejectAllUntrusted();
    const queue = pwdResetQueue.getPendingList();
    broadcaster.broadcastToTeachers('pwd_reset_queue_update', queue);
    res.json({
        success: true,
        rejectedCount: result.rejectedCount,
        message: result.rejectedCount > 0
            ? `已拒绝 ${result.rejectedCount} 条异常/非本机位申请`
            : '当前没有异常或非本机位申请',
        ...queue
    });
});

// 冻结/解冻学生
router.post('/student/toggle-freeze', (req, res) => {
    const { studentId } = req.body;
    let newStatus = 'active';
    const student = dataStore.updateStudent(studentId, s => {
        s.status = s.status === 'active' ? 'frozen' : 'active';
        newStatus = s.status;
    });

    if (student) {
        if (newStatus === 'frozen') {
            wsServer.forceLogoutStudent(student.id);
            broadcaster.sendToStudent(student.id, 'account_frozen', { reason: '今日账号已被教师暂停' });
        }
        dataStore.addLog('status_change', `${newStatus === 'frozen' ? '暂停冻结' : '恢复激活'}了 ${student.displayName} 的账号`, student.id, student.displayName, '教师');
        broadcaster.broadcastClassState();
        return res.json({ success: true, status: newStatus });
    }
    res.status(404).json({ success: false, message: '学生未找到' });
});

// 强制下线
router.post('/student/kick', (req, res) => {
    const { studentId } = req.body;
    wsServer.forceLogoutStudent(Number(studentId));
    res.json({ success: true });
});

// 修改学生姓名
router.post('/student/update-name', (req, res) => {
    const { studentId, displayName } = req.body;
    if (!displayName || !displayName.trim()) {
        return res.status(400).json({ success: false, message: '姓名不能为空' });
    }
    const student = dataStore.updateStudent(studentId, s => {
        s.displayName = displayName.trim();
    });
    if (student) {
        dataStore.addLog('name_change', `更新了学号 ${student.username} 的姓名为 ${student.displayName}`, student.id, student.displayName, '教师');
        broadcaster.broadcastClassState();
        return res.json({ success: true, student });
    }
    res.status(404).json({ success: false, message: '学生未找到' });
});

// 批量导入学生名单
router.post('/batch-create', (req, res) => {
    const { rosterText, resetAll = false } = req.body;
    if (!rosterText || !rosterText.trim()) {
        return res.status(400).json({ success: false, message: '请输入名单文本' });
    }

    const lines = rosterText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) {
        return res.status(400).json({ success: false, message: '未解析到有效姓名' });
    }

    const defaultHash = bcrypt.hashSync('123', 8);
    let students = dataStore.getAllStudents();

    if (resetAll) {
        students.length = 0;
        lines.forEach((name, idx) => {
            const no = idx + 1;
            const noStr = no < 10 ? `0${no}` : `${no}`;
            students.push({
                id: no,
                username: `s${noStr}`,
                displayName: `${noStr}号 ${name}`,
                passwordHash: defaultHash,
                role: 'student',
                status: 'active',
                pet: dataStore.createDefaultPet(),
                createdAt: new Date().toISOString()
            });
        });
    } else {
        // 追加模式
        let maxId = students.reduce((max, s) => Math.max(max, s.id), 0);
        lines.forEach(name => {
            maxId++;
            const noStr = maxId < 10 ? `0${maxId}` : `${maxId}`;
            students.push({
                id: maxId,
                username: `s${noStr}`,
                displayName: `${noStr}号 ${name}`,
                passwordHash: defaultHash,
                role: 'student',
                status: 'active',
                pet: dataStore.createDefaultPet(),
                createdAt: new Date().toISOString()
            });
        });
    }

    if (resetAll) {
        clearAllLoginFailures();
    }
    dataStore.saveStudents();
    dataStore.addLog('roster_import', `批量更新了学生名单，共 ${students.length} 名学生`, null, null, '教师');
    broadcaster.broadcastClassState();

    res.json({ success: true, total: students.length });
});

// 获取待审核装扮
router.get('/outfits/pending', (req, res) => {
    const pending = dataStore.getPendingOutfits();
    res.json({ success: true, outfits: pending });
});

// 审核装扮（批准或拒绝）
router.post('/outfits/review', (req, res) => {
    const { outfitId, action, reason = '' } = req.body;
    if (!outfitId || (action !== 'approve' && action !== 'reject')) {
        return res.status(400).json({ success: false, message: '参数有误' });
    }

    const outfit = dataStore.updateOutfit(outfitId, o => {
        o.status = action === 'approve' ? 'approved' : 'rejected';
        o.teacherNote = reason || (action === 'approve' ? '教师审核通过' : '装扮需进一步调整');
        o.reviewedAt = new Date().toISOString();
    });

    if (!outfit) {
        return res.status(404).json({ success: false, message: '未找到该装扮' });
    }

    dataStore.addLog(
        'outfit_review',
        `${action === 'approve' ? '批准' : '拒绝'}了 ${outfit.authorName} 的装扮「${outfit.name}」`,
        outfit.authorId,
        outfit.authorName,
        '教师'
    );

    // 通知作者
    broadcaster.sendToStudent(outfit.authorId, 'outfit_review_done', {
        outfitId: outfit.id,
        outfitName: outfit.name,
        status: outfit.status,
        reason: outfit.teacherNote
    });

    // 若通过，向全班广播新作品上架
    if (action === 'approve') {
        broadcaster.broadcastAll('outfit_approved', {
            outfitId: outfit.id,
            authorName: outfit.authorName,
            outfitName: outfit.name
        });
    }

    res.json({ success: true, outfit });
});

// 获取操作日志
router.get('/logs', (req, res) => {
    const limit = Number(req.query.limit) || 100;
    const studentId = req.query.studentId ? Number(req.query.studentId) : null;
    res.json({ success: true, logs: dataStore.getLogs(limit, studentId) });
});

// 获取带追缴标记、设备码溯源与高频异常高亮的审计日志
router.get('/audit-logs', (req, res) => {
    const limit = Number(req.query.limit) || 200;
    const studentId = req.query.studentId ? Number(req.query.studentId) : null;
    const type = req.query.type || 'all';
    const deviceId = req.query.deviceId ? String(req.query.deviceId).trim() : '';
    const month = req.query.month ? String(req.query.month).trim() : 'recent';
    const onlyRecoverable = req.query.onlyRecoverable === 'true';
    const onlySuspicious = req.query.onlySuspicious === 'true';
    const result = buildAuditLogs({ limit, studentId, type, deviceId, month, onlyRecoverable, onlySuspicious });
    res.json({
        success: true,
        logs: result.logs,
        totalMatched: result.totalMatched,
        availableMonths: result.availableMonths,
        deviceSummary: result.deviceSummary
    });
});

// 单条或批量撤销消费/互动并原路追缴资产
router.post('/logs/revert', (req, res) => {
    const rawIds = Array.isArray(req.body?.logIds)
        ? req.body.logIds
        : (req.body?.logId ? [req.body.logId] : []);

    const logIds = [...new Set(rawIds.map(id => String(id || '').trim()).filter(Boolean))];
    if (logIds.length === 0) {
        return res.status(400).json({ success: false, message: '请选择需要追缴撤销的日志记录' });
    }

    const operatorName = req.session?.displayName || '教师';
    const results = [];
    let successCount = 0;
    let failCount = 0;

    for (const logId of logIds) {
        const result = revertSingleLog(logId, operatorName);
        results.push(result);
        if (result.success) {
            successCount++;
        } else {
            failCount++;
        }
    }

    if (successCount > 0) {
        broadcaster.broadcastClassState();
    }

    res.json({
        success: successCount > 0,
        successCount,
        failCount,
        results,
        message: failCount === 0
            ? `已成功追缴并撤销 ${successCount} 条消费记录`
            : `成功追缴 ${successCount} 条，跳过/失败 ${failCount} 条`
    });
});

// 导出系统数据快照
router.get('/export', (req, res) => {
    const payload = {
        exportTime: new Date().toISOString(),
        config: dataStore.getConfig(),
        permissions: dataStore.getPermissions(),
        students: dataStore.getAllStudents(),
        outfits: dataStore.getAllOutfits(),
        logs: dataStore.getLogs(500)
    };
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=xiwo_pet_backup_${Date.now()}.json`);
    res.send(JSON.stringify(payload, null, 2));
});

// 更新系统设置
router.post('/settings', (req, res) => {
    const { className, newTeacherPassword, aiConfig, aiReview, adoptionMode } = req.body;
    if (className) {
        dataStore.updateConfig({ className });
    }
    if (adoptionMode === 'choose' || adoptionMode === 'draw') {
        dataStore.updateConfig({ adoptionMode });
    }
    if (newTeacherPassword && newTeacherPassword.length >= 4) {
        dataStore.setTeacherPassword(newTeacherPassword);
        setTeacherAuthCookie(res, dataStore.getTeacherPasswordHash());
    }
    const finalAi = aiConfig || aiReview;
    if (finalAi) {
        dataStore.updateConfig({ aiConfig: finalAi, aiReview: finalAi });
    }
    dataStore.addLog('settings_update', '更新了系统设置参数', null, null, '教师');
    res.json({ success: true, config: dataStore.getConfig() });
});

// 教师为学生更换宠物（保留当前等级与经验）
router.post('/student/switch-pet', (req, res) => {
    const { studentId, skinId } = req.body;
    if (!studentId || !skinId || typeof skinId !== 'string') {
        return res.status(400).json({ success: false, message: '缺少学生ID或目标宠物ID' });
    }
    const updated = dataStore.updateStudent(studentId, s => {
        if (!Array.isArray(s.pet.unlockedSkins)) s.pet.unlockedSkins = ['default_cat'];
        if (!s.pet.unlockedSkins.includes(skinId)) {
            s.pet.unlockedSkins.push(skinId);
        }
        s.pet.currentSkin = skinId;
        s.pet.hasChosenStarter = true;
    });
    if (!updated) {
        return res.status(404).json({ success: false, message: '学生未找到' });
    }
    dataStore.addLog('teacher_switch_pet', `教师为其更换宠物为「${skinId}」（保留 Lv.${updated.pet.level}）`, updated.id, updated.displayName, '教师');
    broadcaster.broadcastClassState();
    res.json({ success: true, student: dataStore.getSafeStudentById(updated.id) });
});

module.exports = router;
