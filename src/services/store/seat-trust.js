'use strict';

function createSeatTrustManager({ getStudents, getStudentById, saveStudents }) {
    function recordStudentSeat(studentId, { ip = '', deviceId = '', forceUpdate = false } = {}) {
        const student = getStudentById(studentId);
        if (!student) return false;
        const cleanIp = String(ip || '').trim();
        const cleanDeviceId = String(deviceId || '').trim();
        if (!cleanIp && !cleanDeviceId) return false;
        let changed = false;
        // IP is auxiliary metadata, never proof that a new browser belongs to this student.
        if (cleanDeviceId && (forceUpdate || !student.boundDeviceId) && student.boundDeviceId !== cleanDeviceId) {
            student.boundDeviceId = cleanDeviceId;
            delete student.recoveryDeviceProof;
            changed = true;
        }
        if (cleanIp && (forceUpdate || !student.boundIp || (cleanDeviceId && student.boundDeviceId === cleanDeviceId)) && student.boundIp !== cleanIp) {
            student.boundIp = cleanIp;
            changed = true;
        }
        if (changed) {
            student.boundUpdatedAt = new Date().toISOString();
            saveStudents();
        }
        return changed;
    }

    function evaluateSeatTrust(studentId, { ip = '', deviceId = '' } = {}) {
        const student = getStudentById(studentId);
        const cleanIp = String(ip || '').trim();
        const cleanDeviceId = String(deviceId || '').trim();
        if (!student) return { trustLevel: 'unbound', isTrusted: false, trustLabel: '未找到学生', conflictOwner: null, deviceMatched: false, deviceConflict: false, ipConflict: false, ipUniqueTrusted: false };

        let conflictByDevice = null, conflictByIp = null;
        for (const other of getStudents()) {
            if (other.id === student.id) continue;
            if (!conflictByDevice && cleanDeviceId && other.boundDeviceId === cleanDeviceId) conflictByDevice = other;
            if (!conflictByIp && cleanIp && other.boundIp === cleanIp) conflictByIp = other;
        }
        const deviceMatched = Boolean(cleanDeviceId && student.boundDeviceId === cleanDeviceId);
        const deviceConflict = Boolean(conflictByDevice);
        const ipConflict = Boolean(conflictByIp);
        const base = { deviceMatched, deviceConflict, ipConflict, ipUniqueTrusted: false };
        // Duplicate device IDs are ambiguous even when one of the owners matches.
        if (deviceConflict) return {
            ...base, trustLevel: 'conflict', isTrusted: false, trustLabel: '设备码重复',
            conflictOwner: { id: conflictByDevice.id, username: conflictByDevice.username, displayName: conflictByDevice.displayName }
        };
        if (deviceMatched) return { ...base, trustLevel: 'trusted', isTrusted: true, trustLabel: '本人常用设备', conflictOwner: null };
        if (student.boundDeviceId) return { ...base, trustLevel: 'mismatch', isTrusted: false, trustLabel: '换机位', conflictOwner: null };
        return { ...base, trustLevel: 'unbound', isTrusted: false, trustLabel: '未验证常用设备', conflictOwner: null };
    }

    return { recordStudentSeat, evaluateSeatTrust };
}

module.exports = { createSeatTrustManager };
