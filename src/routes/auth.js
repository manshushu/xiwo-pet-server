const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const dataStore = require('../services/data-store');
const {
    MAX_LOGIN_FAILURES,
    getClientIp,
    getClientDeviceId,
    isDefaultStudentPassword,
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
router.post('/student/login', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ success: false, message: '请输入账号和密码' });
    }

    const clientIp = getClientIp(req);
    const deviceId = getClientDeviceId(req);
    const defaultPwd = dataStore.getConfig().defaultStudentPassword || '123';
    const blockState = checkLoginBlocked(clientIp, username);
    if (blockState.blocked) {
        const blockedStudent = dataStore.getStudentByUsername(username);
        const isUsingDefault = blockedStudent ? isDefaultStudentPassword(blockedStudent, defaultPwd) : false;
        const blockMsg = isUsingDefault
            ? `密码连续错误次数过多，请 ${blockState.remainSec} 秒后再试。提示：你是第一次登录，还没改过密码，倒计时结束后请直接输入初始密码 ${defaultPwd} 登录。`
            : `密码连续错误次数过多，请 ${blockState.remainSec} 秒后再试`;
        return res.status(429).json({
            success: false,
            locked: true,
            remainSec: blockState.remainSec,
            isDefaultPassword: isUsingDefault,
            defaultPassword: isUsingDefault ? defaultPwd : undefined,
            message: blockMsg
        });
    }

    const student = dataStore.getStudentByUsername(username);
    if (!student) {
        return res.status(404).json({ success: false, message: '未找到该账号，请确认学号格式（如 s01）' });
    }

    if (student.status === 'frozen') {
        return res.status(403).json({ success: false, message: '该账号今日已被暂停使用，请联系任课教师' });
    }

    const valid = bcrypt.compareSync(password, student.passwordHash);
    if (!valid) {
        const isUsingDefault = isDefaultStudentPassword(student, defaultPwd);
        const failInfo = recordLoginFailure(clientIp, username);
        dataStore.addLog(
            'login_fail',
            `学生端登录密码错误（IP: ${clientIp || '未知'}）`,
            student.id,
            student.displayName,
            student.displayName,
            { ip: clientIp, deviceId, isDefaultPassword: isUsingDefault }
        );

        let msg;
        if (failInfo.locked && isUsingDefault) {
            msg = `密码连续输错 ${MAX_LOGIN_FAILURES} 次，请 ${failInfo.lockSec} 秒后再试。提示：你是第一次登录，还没改过密码，请直接输入初始密码 ${defaultPwd} 登录（进去后再改自己的密码）。`;
        } else if (failInfo.locked) {
            msg = `密码连续输错 ${MAX_LOGIN_FAILURES} 次，该账号已暂时锁定 ${failInfo.lockSec} 秒，请稍后再试或联系老师重置密码`;
        } else if (isUsingDefault) {
            msg = `你是第一次登录，还没改过密码，请直接输入初始密码 ${defaultPwd} 登录（进去后再改自己的密码）。还可尝试 ${failInfo.remaining} 次。`;
        } else {
            msg = `密码错误（还可尝试 ${failInfo.remaining} 次）；如忘记密码可请老师重置`;
        }

        return res.status(401).json({
            success: false,
            message: msg,
            locked: failInfo.locked,
            remainSec: failInfo.locked ? failInfo.lockSec : 0,
            remaining: failInfo.remaining,
            isDefaultPassword: isUsingDefault,
            defaultPassword: isUsingDefault ? defaultPwd : undefined
        });
    }

    clearLoginFailure(clientIp, username);
    const mustChangePassword = isDefaultStudentPassword(student, defaultPwd);

    req.session.role = 'student';
    req.session.studentId = student.id;
    req.session.username = student.username;
    req.session.displayName = student.displayName;
    req.session.mustChangePassword = mustChangePassword;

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
router.post('/student/change-password', (req, res) => {
    if (!req.session || req.session.role !== 'student') {
        return res.status(401).json({ success: false, message: '未登录' });
    }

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

    const valid = bcrypt.compareSync(String(oldPassword || ''), student.passwordHash);
    if (!valid) {
        return res.status(400).json({ success: false, message: '原密码不正确' });
    }

    const clientIp = getClientIp(req);
    const deviceId = getClientDeviceId(req);
    student.passwordHash = bcrypt.hashSync(pwdCheck.password, 8);
    req.session.mustChangePassword = false;
    dataStore.saveStudents();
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
        defaultPassword: config.defaultStudentPassword || '123',
        students
    });
});

module.exports = router;
