const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const dataStore = require('../services/data-store');
const broadcaster = require('../ws/broadcaster');
const pwdResetQueue = require('../services/pwd-reset-queue');
const recoveryDevice = require('../services/recovery-device-proof');
const {
    getClientIp,
    getClientDeviceId,
    isDefaultStudentPassword,
    primeDefaultPasswordCache,
    validateNewStudentPassword,
    checkLoginBlocked,
    recordLoginFailure,
    clearLoginFailure,
    hasValidTeacherCookie,
    setTeacherAuthCookie,
    clearTeacherAuthCookie
} = require('../services/security-helper');

// 教师登录
router.post('/teacher/login', (req, res) => {
    const { password } = req.body;
    if (!password) {
        return res.status(400).json({ success: false, message: '请输入教师管理密码' });
    }

    if (dataStore.verifyTeacherPassword(password)) {
        req.session.role = 'teacher';
        req.session.displayName = '教师机控制台';
        setTeacherAuthCookie(res, dataStore.getTeacherPasswordHash());
        dataStore.addLog('login', '教师端登录成功', null, null, '教师');
        return res.json({
            success: true,
            role: 'teacher',
            displayName: '教师机控制台'
        });
    } else {
        return res.status(401).json({ success: false, message: '管理密码错误，默认密码为 teacher123' });
    }
});

// 学生登录
router.post('/student/login', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ success: false, message: '请输入账号和密码' });
    }

    const clientIp = getClientIp(req);
    const deviceId = getClientDeviceId(req);
    const defaultPwd = dataStore.getConfig().defaultStudentPassword || '123';
    const blockState = checkLoginBlocked(clientIp, username);
    if (blockState.blocked) {
        return res.status(429).json({ success: false, locked: true, remainSec: blockState.remainSec, message: '稍后再试' });
    }

    const student = dataStore.getStudentByUsername(username);
    if (!student) {
        return res.status(404).json({ success: false, message: '未找到该账号，请确认学号格式（如 s01）' });
    }

    if (student.status === 'frozen') {
        return res.status(403).json({ success: false, message: '该账号今日已被暂停使用，请联系任课教师' });
    }

    const trainingClass = String(dataStore.getConfig().className || '');
    const valid = await bcrypt.compare(password, student.passwordHash);
    if (trainingClass !== String(dataStore.getConfig().className || '')) {
        return res.status(409).json({ success: false, message: '班级刚切换，请重新登录' });
    }
    if (!valid) {
        const failInfo = recordLoginFailure(clientIp, username);
        dataStore.addLog('login_fail', '学生端登录密码错误', student.id, student.displayName, student.displayName, { ip: clientIp, deviceId });
        return res.status(failInfo.locked ? 429 : 401).json({
            success: false,
            message: failInfo.locked ? '稍后再试' : '密码不对',
            locked: failInfo.locked,
            remainSec: failInfo.locked ? failInfo.lockSec : 0
        });
    }
    if (String(password) === String(defaultPwd)) {
        return res.status(403).json({ success: false, message: '请点「忘记密码？」设置个人密码' });
    }

    clearLoginFailure(clientIp, username);
    recoveryDevice.enrollVerifiedDevice(dataStore, res, student, { ip: clientIp, deviceId, className: trainingClass });
    const mustChangePassword = false;
    primeDefaultPasswordCache(student.passwordHash, defaultPwd, mustChangePassword);

    req.session.role = 'student';
    req.session.studentId = student.id;
    req.session.username = student.username;
    req.session.displayName = student.displayName;
    req.session.mustChangePassword = mustChangePassword;
    req.session.trainingClass = trainingClass;

    dataStore.addLog(
        'login',
        `学生端登录成功（IP: ${clientIp || '未知'}${mustChangePassword ? '，未改初始密码' : ''}）`,
        student.id,
        student.displayName,
        student.displayName,
        { ip: clientIp, deviceId, mustChangePassword }
    );

    return res.json({
        success: true,
        role: 'student',
        mustChangePassword,
        student: {
            id: student.id,
            username: student.username,
            displayName: student.displayName,
            pet: student.pet
        }
    });
});

// 获取当前登录会话
router.get('/current', (req, res) => {
    if (!req.session || !req.session.role) {
        if (hasValidTeacherCookie(req, dataStore.getTeacherPasswordHash())) {
            if (req.session) {
                req.session.role = 'teacher';
                req.session.displayName = '教师机控制台';
            }
            return res.json({
                loggedIn: true,
                role: 'teacher',
                displayName: '教师机控制台'
            });
        }
        return res.json({ loggedIn: false });
    }

    if (req.session.role === 'teacher') {
        return res.json({
            loggedIn: true,
            role: 'teacher',
            displayName: req.session.displayName
        });
    }

    if (req.session.role === 'student') {
        const student = dataStore.getStudentById(req.session.studentId);
        if (!student) {
            req.session.destroy();
            return res.json({ loggedIn: false });
        }
        const defaultPwd = dataStore.getConfig().defaultStudentPassword || '123';
        const mustChangePassword = isDefaultStudentPassword(student, defaultPwd);
        req.session.mustChangePassword = mustChangePassword;
        return res.json({
            loggedIn: true,
            role: 'student',
            mustChangePassword,
            student: {
                id: student.id,
                username: student.username,
                displayName: student.displayName,
                status: student.status,
                pet: student.pet
            }
        });
    }

    return res.json({ loggedIn: false });
});

// 修改学生自身密码
router.post('/student/change-password', async (req, res) => {
    if (!req.session || req.session.role !== 'student') {
        return res.status(401).json({ success: false, message: '未登录' });
    }

    const trainingClass = String(dataStore.getConfig().className || '');
    if (req.session.trainingClass !== trainingClass) return res.status(409).json({ success: false, message: '班级刚切换，请重新登录' });
    const { oldPassword, newPassword } = req.body;
    const defaultPwd = dataStore.getConfig().defaultStudentPassword || '123';
    const pwdCheck = validateNewStudentPassword(newPassword, defaultPwd);
    if (!pwdCheck.valid) {
        return res.status(400).json({ success: false, message: pwdCheck.message });
    }

    const student = dataStore.getStudentById(req.session.studentId);
    if (!student) {
        return res.status(404).json({ success: false, message: '用户不存在' });
    }

    const valid = await bcrypt.compare(String(oldPassword || ''), student.passwordHash);
    if (!valid) {
        return res.status(400).json({ success: false, message: '原密码不正确' });
    }

    const clientIp = getClientIp(req);
    const deviceId = getClientDeviceId(req);
    const nextPasswordHash = await bcrypt.hash(pwdCheck.password, 8);
    if (trainingClass !== String(dataStore.getConfig().className || '')) return res.status(409).json({ success: false, message: '班级刚切换，请重新登录' });
    student.passwordHash = nextPasswordHash;
    primeDefaultPasswordCache(student.passwordHash, defaultPwd, false);
    req.session.mustChangePassword = false;
    dataStore.saveStudents();
    recoveryDevice.enrollVerifiedDevice(dataStore, res, student, { ip: clientIp, deviceId, className: trainingClass });
    dataStore.addLog(
        'pwd_change',
        `学生自行修改了登录密码（IP: ${clientIp || '未知'}）`,
        student.id,
        student.displayName,
        student.displayName,
        { ip: clientIp, deviceId }
    );

    return res.json({ success: true, mustChangePassword: false, message: '密码修改成功' });
});

// 学生申请密码重置
router.post('/student/reset-request', (req, res) => {
    const { username } = req.body || {};
    if (!username) {
        return res.status(400).json({ success: false, message: '请先选择你的姓名/学号' });
    }

    const student = dataStore.getStudentByUsername(username);
    if (!student) {
        return res.status(404).json({ success: false, message: '未找到该账号，请确认姓名/学号' });
    }
    if (student.status === 'frozen') {
        return res.status(403).json({ success: false, message: '该账号今日已被暂停使用，请联系任课教师' });
    }

    const clientIp = getClientIp(req);
    const deviceId = getClientDeviceId(req);
    req.session.recoveryBinding ||= crypto.randomBytes(32).toString('hex');
    const className = String(dataStore.getConfig().className || '');
    const deviceProof = recoveryDevice.readDeviceProof(req, className);
    const result = pwdResetQueue.submitRequest(student, { ip: clientIp, deviceId, binding: req.session.recoveryBinding, deviceProof });
    if (!result.ok) {
        return res.status(400).json({ success: false, message: result.message || '提交申请失败' });
    }

    broadcaster.broadcastToTeachers('pwd_reset_queue_update', pwdResetQueue.getPendingList());
    if (result.autoApproved && result.resetToken) {
        return res.json({
            success: true,
            autoApproved: true,
            status: 'approved',
            resetToken: result.resetToken,
            alreadyPending: Boolean(result.alreadyPending),
            message: '已自动通过验证，请直接设置新密码'
        });
    }
    return res.json({
        success: true,
        alreadyPending: result.alreadyPending,
        status: result.status || 'pending',
        message: result.alreadyPending
            ? '已提交过重置申请，请等待老师在控制台批准'
            : '已向老师发送重置申请，请稍候，老师批准后本页会自动弹出设密窗口'
    });
});

// 学生查询密码重置审批状态
router.get('/student/reset-status', (req, res) => {
    const username = req.query.username ? String(req.query.username).trim() : '';
    if (!username) {
        return res.json({ success: true, status: 'none' });
    }
    const student = dataStore.getStudentByUsername(username);
    if (!student) {
        return res.json({ success: true, status: 'none' });
    }
    const statusInfo = pwdResetQueue.getStatusForStudent(student, { binding: req.session.recoveryBinding });
    return res.json({
        success: true,
        ...statusInfo
    });
});

// 学生在老师批准后直接设置新密码并登录
router.post('/student/complete-reset', (req, res) => {
    const { username, resetToken, newPassword } = req.body || {};
    if (!username || !resetToken || !newPassword) {
        return res.status(400).json({ success: false, message: '请完整填写新密码' });
    }

    const student = dataStore.getStudentByUsername(username);
    if (!student) {
        return res.status(404).json({ success: false, message: '未找到该学生账号' });
    }
    if (student.status === 'frozen') {
        return res.status(403).json({ success: false, message: '该账号今日已被暂停使用，请联系任课教师' });
    }

    const defaultPwd = dataStore.getConfig().defaultStudentPassword || '123';
    const pwdCheck = validateNewStudentPassword(newPassword, defaultPwd);
    if (!pwdCheck.valid) {
        return res.status(400).json({ success: false, message: pwdCheck.message });
    }

    const clientIp = getClientIp(req);
    const deviceId = getClientDeviceId(req);
    const className = String(dataStore.getConfig().className || '');
    const deviceProof = recoveryDevice.readDeviceProof(req, className);
    const tokenCheck = pwdResetQueue.consumeResetToken(student, resetToken, { binding: req.session.recoveryBinding, deviceId, deviceProof });
    if (!tokenCheck.valid) {
        return res.status(400).json({ success: false, message: tokenCheck.message });
    }

    student.passwordHash = bcrypt.hashSync(pwdCheck.password, 8);
    dataStore.saveStudents();
    clearLoginFailure(clientIp, student.username);
    if (tokenCheck.approvedDeviceId && tokenCheck.approvedDeviceId === deviceId) {
        recoveryDevice.enrollVerifiedDevice(dataStore, res, student, { ip: clientIp, deviceId, className });
    } else {
        delete student.recoveryDeviceProof;
        dataStore.saveStudents();
    }

    req.session.role = 'student';
    req.session.studentId = student.id;
    req.session.username = student.username;
    req.session.displayName = student.displayName;
    req.session.mustChangePassword = false;
    req.session.trainingClass = String(dataStore.getConfig().className || '');

    dataStore.addLog(
        'pwd_change',
        tokenCheck.autoApproved
            ? `学生经系统自动批准重置后设置了新密码并登录（IP: ${clientIp || '未知'}）`
            : `学生经老师批准重置后设置了新密码并登录（IP: ${clientIp || '未知'}）`,
        student.id,
        student.displayName,
        student.displayName,
        { ip: clientIp, deviceId, autoApproved: Boolean(tokenCheck.autoApproved) }
    );

    return res.json({
        success: true,
        role: 'student',
        mustChangePassword: false,
        message: '新密码设置成功，正在进入庭院...'
    });
});

// 退出登录
router.post('/logout', (req, res) => {
    const shouldClearTeacher = req.session?.role === 'teacher' || req.body?.scope === 'teacher';
    if (shouldClearTeacher) {
        clearTeacherAuthCookie(res);
    }
    if (!req.session) {
        return res.json({ success: true });
    }
    req.session.destroy(() => {
        res.json({ success: true });
    });
});

// 获取当前上课班级与脱敏学生选择列表（方便学生点选姓名登录）
router.get('/class-roster', (req, res) => {
    const config = dataStore.getConfig();
    const students = dataStore.getAllSafeStudents().map(s => ({
        id: s.id,
        username: s.username,
        displayName: s.displayName
    }));
    res.json({
        success: true,
        className: config.className,
        students
    });
});

module.exports = router;
