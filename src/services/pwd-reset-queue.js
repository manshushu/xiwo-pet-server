const crypto = require('crypto');
const dataStore = require('./data-store');
const { verifiedProofHash, storedProofMatches } = require('./recovery-device-proof');

const APPROVED_TTL_MS = 10 * 60 * 1000;
const REJECTED_TTL_MS = 2 * 60 * 1000;
const AUTO_APPROVE_WINDOW_MS = 30 * 60 * 1000;
const MAX_AUTO_APPROVE_PER_STUDENT = 1;
const RECENT_AUTO_APPROVED_LIMIT = 30;

class PwdResetQueue {
    constructor() {
        this.currentClassName = null;
        this.pendingMap = new Map();
        this.approvedMap = new Map();
        this.rejectedMap = new Map();
        this.autoApproveHistory = new Map();
        this.recentAutoApproved = [];
    }

    syncClassScope() {
        const className = String(dataStore.getConfig().className || '');
        if (this.currentClassName !== null && this.currentClassName !== className) {
            this.pendingMap.clear();
            this.approvedMap.clear();
            this.rejectedMap.clear();
            this.autoApproveHistory.clear();
            this.recentAutoApproved = [];
        }
        this.currentClassName = className;
        this.cleanupExpired();
    }

    isAutoApproveEnabled() {
        return Boolean(dataStore.getConfig().pwdResetAutoApprove);
    }

    evaluateAutoApproveEligibility(student, trust, now = Date.now(), proofVerified = false) {
        if (!this.isAutoApproveEnabled()) {
            return { eligible: false, reason: '' };
        }
        if (!student || student.status === 'frozen') {
            return { eligible: false, reason: '账号已冻结' };
        }
        if (trust.deviceConflict) {
            return { eligible: false, reason: '设备码同时绑定同班其他学生，转人工审批' };
        }
        if (!trust.deviceMatched) {
            return { eligible: false, reason: trust.trustLevel === 'mismatch' ? '换机位，转人工审批' : '首次或设备未验证，转人工审批' };
        }
        if (!proofVerified) {
            return { eligible: false, reason: '常用设备凭证未验证，转人工审批' };
        }

        const numId = Number(student.id);
        const recent = (this.autoApproveHistory.get(numId) || [])
            .filter(ts => now - ts < AUTO_APPROVE_WINDOW_MS);
        this.autoApproveHistory.set(numId, recent);
        if (recent.length >= MAX_AUTO_APPROVE_PER_STUDENT) {
            return { eligible: false, reason: '30分钟内已自动通过，转人工审批' };
        }

        return { eligible: true, reason: '' };
    }

    cleanupExpired(now = Date.now()) {
        for (const [id, pending] of this.pendingMap.entries()) {
            if (!pending || now - pending.requestedAt >= APPROVED_TTL_MS) {
                this.pendingMap.delete(id);
            }
        }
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

    isSameRequester(record, { binding = '' } = {}) {
        return Boolean(record?.binding && binding && record.binding === binding);
    }

    submitRequest(student, { ip = '', deviceId = '', binding = '', deviceProof = '' } = {}) {
        this.syncClassScope();
        if (!student) {
            return { ok: false, message: '学生不存在' };
        }
        const numId = Number(student.id);
        if (!binding) return { ok: false, message: '请刷新页面再申请' };
        const activeGrant = this.approvedMap.get(numId);
        if (activeGrant) {
            return this.isSameRequester(activeGrant, { binding })
                ? {
                    ok: true,
                    alreadyPending: true,
                    autoApproved: Boolean(activeGrant.autoApproved),
                    status: 'approved',
                    resetToken: activeGrant.resetToken
                }
                : { ok: false, message: '已有找回申请，请在原浏览器继续或向老师说明' };
        }
        const existing = this.pendingMap.get(numId);
        if (existing) {
            if (!this.isSameRequester(existing, { binding })) {
                return { ok: false, message: '已有找回申请，请在原浏览器继续或向老师说明' };
            }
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
        const now = Date.now();
        const proofHash = verifiedProofHash(student, deviceProof, cleanDeviceId, this.currentClassName, now);
        const eligibility = this.evaluateAutoApproveEligibility(student, trust, now, Boolean(proofHash));
        const record = {
            studentId: numId,
            username: student.username,
            displayName: student.displayName,
            ip: cleanIp,
            deviceId: cleanDeviceId,
            binding,
            proofHash,
            shortDeviceId: cleanDeviceId ? cleanDeviceId.slice(0, 6).toUpperCase() : '',
            trustLevel: trust.trustLevel,
            isTrusted: trust.isTrusted && Boolean(proofHash),
            trustLabel: trust.isTrusted && !proofHash ? '设备待验证' : trust.trustLabel,
            conflictOwner: trust.conflictOwner,
            interceptReason: eligibility.eligible ? '' : eligibility.reason,
            requestedAt: now
        };

        if (eligibility.eligible) {
            const resetToken = crypto.randomBytes(16).toString('hex');
            this.approvedMap.set(numId, {
                studentId: numId,
                username: student.username,
                resetToken,
                binding,
                ip: cleanIp,
                deviceId: cleanDeviceId,
                autoApproved: true,
                expiresAt: now + APPROVED_TTL_MS
            });
            this.pendingMap.delete(numId);
            this.rejectedMap.delete(numId);

            const history = (this.autoApproveHistory.get(numId) || [])
                .filter(ts => now - ts < AUTO_APPROVE_WINDOW_MS);
            history.push(now);
            this.autoApproveHistory.set(numId, history);

            this.recentAutoApproved.unshift({
                studentId: numId,
                username: student.username,
                displayName: student.displayName,
                ip: cleanIp,
                shortDeviceId: record.shortDeviceId,
                trustLevel: trust.trustLevel,
                trustLabel: trust.trustLabel,
                approvedAt: now
            });
            if (this.recentAutoApproved.length > RECENT_AUTO_APPROVED_LIMIT) {
                this.recentAutoApproved.length = RECENT_AUTO_APPROVED_LIMIT;
            }

            dataStore.addLog(
                'pwd_reset',
                `系统自动批准了 ${student.displayName} 的密码重置申请（${trust.trustLabel}）`,
                student.id,
                student.displayName,
                '系统自动',
                { ip: cleanIp, deviceId: cleanDeviceId, autoApproved: true, trustLevel: trust.trustLevel }
            );

            return {
                ok: true,
                alreadyPending: false,
                autoApproved: true,
                status: 'approved',
                resetToken,
                request: this.enrichRequest(record)
            };
        }

        this.pendingMap.set(numId, record);
        return {
            ok: true,
            alreadyPending: false,
            autoApproved: false,
            status: 'pending',
            request: this.enrichRequest(record)
        };
    }

    enrichRequest(record) {
        const trust = dataStore.evaluateSeatTrust(record.studentId, {
            ip: record.ip,
            deviceId: record.deviceId
        });
        const { binding, proofHash, ...publicRecord } = record;
        const proofValid = storedProofMatches(dataStore.getStudentById(record.studentId), proofHash, record.deviceId, this.currentClassName);
        return {
            ...publicRecord,
            trustLevel: trust.trustLevel,
            isTrusted: trust.isTrusted && proofValid,
            trustLabel: trust.isTrusted && !proofValid ? '设备待验证' : trust.trustLabel,
            conflictOwner: trust.conflictOwner,
            interceptReason: record.interceptReason || ''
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
            totalCount: requests.length,
            autoApproveEnabled: this.isAutoApproveEnabled(),
            autoApprovedCount: this.recentAutoApproved.length,
            recentAutoApproved: this.recentAutoApproved.slice(0, 20)
        };
    }

    getStatusForStudent(student, { binding = '' } = {}) {
        this.syncClassScope();
        if (!student) return { status: 'none' };
        const numId = Number(student.id);

        const grant = this.approvedMap.get(numId);
        if (grant && grant.expiresAt > Date.now() && this.isSameRequester(grant, { binding })) {
            return {
                status: 'approved',
                resetToken: grant.resetToken
            };
        }

        const pending = this.pendingMap.get(numId);
        if (pending && this.isSameRequester(pending, { binding })) {
            return {
                status: 'pending',
                requestedAt: pending.requestedAt
            };
        }

        const rejected = this.rejectedMap.get(numId);
        if (rejected && rejected.expiresAt > Date.now() && this.isSameRequester(rejected, { binding })) {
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

        if (student.status === 'frozen') {
            this.pendingMap.delete(numId);
            return { ok: false, message: '此账号目前暂停使用' };
        }

        const resetToken = crypto.randomBytes(16).toString('hex');
        this.approvedMap.set(numId, {
            studentId: numId,
            username: student.username,
            resetToken,
            binding: reqRecord.binding,
            ip: reqRecord.ip,
            deviceId: reqRecord.deviceId,
            expiresAt: Date.now() + APPROVED_TTL_MS
        });

        this.pendingMap.delete(numId);
        this.rejectedMap.delete(numId);

        const trustNote = reqRecord.isTrusted ? '本人常用机位' : `${reqRecord.trustLabel}，尚未修改密码`;
        dataStore.addLog(
            'pwd_reset',
            `批准了 ${student.displayName} 的密码重置申请（${trustNote}）`,
            student.id,
            student.displayName,
            '教师',
            { ip: reqRecord.ip, deviceId: reqRecord.deviceId, autoApproved: false, trustLevel: reqRecord.trustLevel, interceptReason: reqRecord.interceptReason }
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
            binding: reqRecord.binding,
            expiresAt: Date.now() + REJECTED_TTL_MS
        });

        dataStore.addLog(
            'pwd_reset_reject',
            `拒绝了 ${reqRecord.displayName} 的密码重置申请（${reqRecord.trustLabel}）`,
            reqRecord.studentId,
            reqRecord.displayName,
            '教师',
            { ip: reqRecord.ip, deviceId: reqRecord.deviceId, autoApproved: false, trustLevel: reqRecord.trustLevel, interceptReason: reqRecord.interceptReason }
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

    consumeResetToken(student, resetToken, { binding = '', deviceId = '', deviceProof = '' } = {}) {
        this.syncClassScope();
        if (!student || !resetToken) {
            return { valid: false, message: '重置凭证无效，请重新申请' };
        }
        const numId = Number(student.id);
        const grant = this.approvedMap.get(numId);
        if (!grant || grant.expiresAt <= Date.now()) {
            this.approvedMap.delete(numId);
            return { valid: false, message: '重置凭证已过期，请重新申请' };
        }
        if (grant.resetToken !== String(resetToken).trim()) {
            return { valid: false, message: '重置凭证不匹配，请重新申请' };
        }
        if (!this.isSameRequester(grant, { binding })) {
            return { valid: false, message: '请回到刚才申请时用的浏览器页面继续；换过浏览器时请重新申请' };
        }
        if (grant.deviceId && grant.deviceId !== deviceId) {
            return { valid: false, message: '设备发生变化，请回到原设备继续或重新申请' };
        }
        if (grant.autoApproved) {
            const trust = dataStore.evaluateSeatTrust(student.id, { ip: grant.ip, deviceId });
            if (!trust.deviceMatched || trust.deviceConflict ||
                !verifiedProofHash(student, deviceProof, deviceId, this.currentClassName)) {
                this.approvedMap.delete(numId);
                return { valid: false, message: '常用设备已变化，请重新申请并由老师确认' };
            }
        }
        this.approvedMap.delete(numId);
        return { valid: true, autoApproved: Boolean(grant.autoApproved), approvedDeviceId: grant.deviceId || '' };
    }

    clearAll() {
        this.pendingMap.clear();
        this.approvedMap.clear();
        this.rejectedMap.clear();
        this.autoApproveHistory.clear();
        this.recentAutoApproved = [];
    }
}

module.exports = new PwdResetQueue();
