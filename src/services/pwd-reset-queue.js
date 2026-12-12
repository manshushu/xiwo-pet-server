const crypto = require('crypto');
const dataStore = require('./data-store');
const { clearLoginFailure } = require('./security-helper');

const APPROVED_TTL_MS = 10 * 60 * 1000;
const REJECTED_TTL_MS = 2 * 60 * 1000;

class PwdResetQueue {
    constructor() {
        this.currentClassName = null;
        this.pendingMap = new Map();
        this.approvedMap = new Map();
        this.rejectedMap = new Map();
    }

    syncClassScope() {
        const className = String(dataStore.getConfig().className || '');
        if (this.currentClassName !== null && this.currentClassName !== className) {
            this.pendingMap.clear();
            this.approvedMap.clear();
            this.rejectedMap.clear();
        }
        this.currentClassName = className;
        this.cleanupExpired();
    }

    cleanupExpired(now = Date.now()) {
        for (const [id, grant] of this.approvedMap.entries()) {
            if (!grant || grant.expiresAt <= now) {
                this.approvedMap.delete(id);
            }
        }
        for (const [id, rej] of this.rejectedMap.entries()) {
            if (!rej || rej.expiresAt <= now) {
                this.rejectedMap.delete(id);
            }
        }
    }

    isSameRequester(record, { ip = '', deviceId = '' } = {}) {
        if (!record) return false;
        const cleanIp = String(ip || '').trim();
        const cleanDeviceId = String(deviceId || '').trim();
        if (record.deviceId && cleanDeviceId && record.deviceId === cleanDeviceId) {
            return true;
        }
        if (record.ip && cleanIp && record.ip === cleanIp) {
            return true;
        }
        if ((!record.deviceId && !record.ip) || (!cleanDeviceId && !cleanIp)) {
            return true;
        }
        return false;
    }

    submitRequest(student, { ip = '', deviceId = '' } = {}) {
        this.syncClassScope();
        if (!student) {
            return { ok: false, message: '学生不存在' };
        }
        const numId = Number(student.id);
        const existing = this.pendingMap.get(numId);
        if (existing) {
            return {
                ok: true,
                alreadyPending: true,
                request: this.enrichRequest(existing)
            };
        }

        this.rejectedMap.delete(numId);
        this.approvedMap.delete(numId);

        const cleanIp = String(ip || '').trim();
        const cleanDeviceId = String(deviceId || '').trim();
        const trust = dataStore.evaluateSeatTrust(numId, { ip: cleanIp, deviceId: cleanDeviceId });
        const record = {
            studentId: numId,
            username: student.username,
            displayName: student.displayName,
            ip: cleanIp,
            deviceId: cleanDeviceId,
            shortDeviceId: cleanDeviceId ? cleanDeviceId.slice(0, 6).toUpperCase() : '',
            trustLevel: trust.trustLevel,
            isTrusted: trust.isTrusted,
            trustLabel: trust.trustLabel,
            conflictOwner: trust.conflictOwner,
            requestedAt: Date.now()
        };

        this.pendingMap.set(numId, record);
        return {
            ok: true,
            alreadyPending: false,
            request: this.enrichRequest(record)
        };
    }

    enrichRequest(record) {
        const trust = dataStore.evaluateSeatTrust(record.studentId, {
            ip: record.ip,
            deviceId: record.deviceId
        });
        return {
            ...record,
            trustLevel: trust.trustLevel,
            isTrusted: trust.isTrusted,
            trustLabel: trust.trustLabel,
            conflictOwner: trust.conflictOwner
        };
    }

    getPendingList() {
        this.syncClassScope();
        const requests = Array.from(this.pendingMap.values())
            .map(rec => this.enrichRequest(rec))
            .sort((a, b) => b.requestedAt - a.requestedAt);

        const trustedCount = requests.filter(r => r.isTrusted).length;
        const reviewCount = requests.length - trustedCount;

        return {
            requests,
            trustedCount,
            reviewCount,
            totalCount: requests.length
        };
    }

    getStatusForStudent(student, { ip = '', deviceId = '' } = {}) {
        this.syncClassScope();
        if (!student) return { status: 'none' };
        const numId = Number(student.id);

        const grant = this.approvedMap.get(numId);
        if (grant && grant.expiresAt > Date.now() && this.isSameRequester(grant, { ip, deviceId })) {
            return {
                status: 'approved',
                resetToken: grant.resetToken
            };
        }

        const pending = this.pendingMap.get(numId);
        if (pending) {
            return {
                status: 'pending',
                requestedAt: pending.requestedAt
            };
        }

        const rejected = this.rejectedMap.get(numId);
        if (rejected && rejected.expiresAt > Date.now() && this.isSameRequester(rejected, { ip, deviceId })) {
            return {
                status: 'rejected'
            };
        }

        return { status: 'none' };
    }

    approveOne(studentId) {
        this.syncClassScope();
        const numId = Number(studentId);
        const reqRecord = this.pendingMap.get(numId);
        if (!reqRecord) {
            return { ok: false, message: '该学生当前没有待审批的重置申请' };
        }

        const student = dataStore.getStudentById(numId);
        if (!student) {
            this.pendingMap.delete(numId);
            return { ok: false, message: '学生不存在' };
        }

        const defaultPwd = dataStore.getConfig().defaultStudentPassword || '123';
        dataStore.resetStudentPassword(numId, defaultPwd);
        clearLoginFailure(null, student.username);
        dataStore.recordStudentSeat(numId, {
            ip: reqRecord.ip,
            deviceId: reqRecord.deviceId,
            forceUpdate: true
        });

        const resetToken = crypto.randomBytes(16).toString('hex');
        this.approvedMap.set(numId, {
            studentId: numId,
            username: student.username,
            resetToken,
            ip: reqRecord.ip,
            deviceId: reqRecord.deviceId,
            expiresAt: Date.now() + APPROVED_TTL_MS
        });

        this.pendingMap.delete(numId);
        this.rejectedMap.delete(numId);

        const trustNote = reqRecord.isTrusted ? '本人常用机位' : `${reqRecord.trustLabel}，已同步更新常用机位`;
        dataStore.addLog(
            'pwd_reset',
            `批准了 ${student.displayName} 的密码重置申请（${trustNote}）`,
            student.id,
            student.displayName,
            '教师',
            { ip: reqRecord.ip, deviceId: reqRecord.deviceId }
        );

        return {
            ok: true,
            studentId: numId,
            displayName: student.displayName
        };
    }

    approveAllTrusted() {
        this.syncClassScope();
        const trustedIds = [];
        for (const rec of this.pendingMap.values()) {
            const enriched = this.enrichRequest(rec);
            if (enriched.isTrusted) {
                trustedIds.push(enriched.studentId);
            }
        }

        const approvedNames = [];
        for (const id of trustedIds) {
            const res = this.approveOne(id);
            if (res.ok) {
                approvedNames.push(res.displayName);
            }
        }

        return {
            ok: true,
            approvedCount: approvedNames.length,
            approvedNames
        };
    }

    rejectOne(studentId) {
        this.syncClassScope();
        const numId = Number(studentId);
        const reqRecord = this.pendingMap.get(numId);
        if (!reqRecord) {
            return { ok: false, message: '该学生当前没有待审批的重置申请' };
        }

        this.pendingMap.delete(numId);
        this.rejectedMap.set(numId, {
            ip: reqRecord.ip,
            deviceId: reqRecord.deviceId,
            expiresAt: Date.now() + REJECTED_TTL_MS
        });

        dataStore.addLog(
            'pwd_reset_reject',
            `拒绝了 ${reqRecord.displayName} 的密码重置申请（${reqRecord.trustLabel}）`,
            reqRecord.studentId,
            reqRecord.displayName,
            '教师',
            { ip: reqRecord.ip, deviceId: reqRecord.deviceId }
        );

        return {
            ok: true,
            studentId: numId,
            displayName: reqRecord.displayName
        };
    }

    rejectAllUntrusted() {
        this.syncClassScope();
        const untrustedIds = [];
        for (const rec of this.pendingMap.values()) {
            const enriched = this.enrichRequest(rec);
            if (!enriched.isTrusted) {
                untrustedIds.push(enriched.studentId);
            }
        }

        let rejectedCount = 0;
        for (const id of untrustedIds) {
            const res = this.rejectOne(id);
            if (res.ok) rejectedCount += 1;
        }

        return {
            ok: true,
            rejectedCount
        };
    }

    consumeResetToken(student, resetToken, { ip = '', deviceId = '' } = {}) {
        this.syncClassScope();
        if (!student || !resetToken) {
            return { valid: false, message: '重置凭证无效，请重新申请或使用初始密码登录' };
        }
        const numId = Number(student.id);
        const grant = this.approvedMap.get(numId);
        if (!grant || grant.expiresAt <= Date.now()) {
            this.approvedMap.delete(numId);
            return { valid: false, message: '重置凭证已过期，请直接用初始密码登录或重新申请' };
        }
        if (grant.resetToken !== String(resetToken).trim()) {
            return { valid: false, message: '重置凭证不匹配，请重新申请' };
        }
        if (!this.isSameRequester(grant, { ip, deviceId })) {
            return { valid: false, message: '当前设备与申请重置的设备不一致，请重新申请' };
        }
        this.approvedMap.delete(numId);
        return { valid: true };
    }

    clearAll() {
        this.pendingMap.clear();
        this.approvedMap.clear();
        this.rejectedMap.clear();
    }
}

module.exports = new PwdResetQueue();
