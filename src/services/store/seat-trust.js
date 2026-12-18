'use strict';

function createSeatTrustManager({ getStudents, getStudentById, saveStudents }) {
    function recordStudentSeat(studentId, { ip = '', deviceId = '', forceUpdate = false } = {}) {
        const student = getStudentById(studentId);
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
            saveStudents();
        }
        return changed;
    }

    function evaluateSeatTrust(studentId, { ip = '', deviceId = '' } = {}) {
        const student = getStudentById(studentId);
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
        for (const other of getStudents()) {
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

    return {
        recordStudentSeat,
        evaluateSeatTrust
    };
}

module.exports = {
    createSeatTrustManager
};
