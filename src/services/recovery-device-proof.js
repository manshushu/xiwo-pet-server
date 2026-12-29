'use strict';

const crypto = require('node:crypto');
const COOKIE_PREFIX = 'xiwo_recovery_';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const COOKIE_PATH = '/api/auth/student';
const sha = value => crypto.createHash('sha256').update(value).digest('hex');

function cookieName(className) {
    return COOKIE_PREFIX + sha(String(className || '')).slice(0, 16);
}

function readDeviceProof(req, className) {
    const name = cookieName(className);
    for (const pair of String(req?.headers?.cookie || '').split(';')) {
        const eq = pair.indexOf('=');
        if (eq >= 0 && pair.slice(0, eq).trim() === name) {
            const token = pair.slice(eq + 1).trim();
            return /^[a-f0-9]{64}$/.test(token) ? token : '';
        }
    }
    return '';
}

function storedProofMatches(student, digest, deviceId, className, now = Date.now()) {
    const proof = student?.recoveryDeviceProof;
    if (!proof || !deviceId || student.boundDeviceId !== deviceId ||
        proof.deviceId !== deviceId || proof.className !== String(className || '') ||
        !Number.isFinite(proof.expiresAt) || proof.expiresAt <= now ||
        !/^[a-f0-9]{64}$/.test(digest || '') || !/^[a-f0-9]{64}$/.test(proof.hash || '')) return false;
    return crypto.timingSafeEqual(Buffer.from(digest, 'hex'), Buffer.from(proof.hash, 'hex'));
}

function verifiedProofHash(student, token, deviceId, className, now = Date.now()) {
    if (!/^[a-f0-9]{64}$/.test(token || '')) return '';
    const digest = sha(token);
    return storedProofMatches(student, digest, deviceId, className, now) ? digest : '';
}

// Only call after a successful personal-password check, or a completed, approved reset.
function enrollVerifiedDevice(dataStore, res, student, { ip = '', deviceId = '', className = '' } = {}) {
    if (!student || student.status === 'frozen' ||
        String(dataStore.getConfig().className || '') !== String(className || '')) return false;
    dataStore.recordStudentSeat(student.id, { ip, deviceId, forceUpdate: true });
    const trust = dataStore.evaluateSeatTrust(student.id, { ip, deviceId });
    const options = { httpOnly: true, sameSite: 'strict', path: COOKIE_PATH };
    if (!deviceId || !trust.deviceMatched || trust.deviceConflict) {
        delete student.recoveryDeviceProof;
        dataStore.saveStudents();
        res.clearCookie(cookieName(className), options);
        return false;
    }
    const token = crypto.randomBytes(32).toString('hex');
    student.recoveryDeviceProof = {
        hash: sha(token),
        deviceId,
        className: String(className || ''),
        expiresAt: Date.now() + MAX_AGE_MS
    };
    dataStore.saveStudents();
    res.cookie(cookieName(className), token, { ...options, maxAge: MAX_AGE_MS });
    return true;
}

module.exports = { cookieName, readDeviceProof, storedProofMatches, verifiedProofHash, enrollVerifiedDevice };
