'use strict';

const fs = require('fs');

const TRANSIENT_LOCK_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4));

function sleepSync(ms) {
    if (!ms || ms <= 0) return;
    Atomics.wait(SLEEP_BUFFER, 0, 0, ms);
}

/**
 * 原子写入 JSON 文件：先写临时文件再 renameSync 替换，
 * 针对 Windows 下杀软/句柄短占导致的 EPERM/EBUSY/EACCES 进行短重试，
 * 并在异常时清理残留临时文件。
 *
 * @param {string} filePath
 * @param {*} data
 * @param {boolean|{strict?: boolean, retries?: number, retryDelayMs?: number}} [options]
 */
function writeJsonAtomic(filePath, data, options = {}) {
    const normalized = typeof options === 'boolean' ? { strict: options } : (options || {});
    const strict = Boolean(normalized.strict);
    const retries = Number.isInteger(normalized.retries) ? normalized.retries : 4;
    const retryDelayMs = Number(normalized.retryDelayMs) || 25;

    const payload = JSON.stringify(data, null, 2);
    const tempPath = `${filePath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}`;

    try {
        fs.writeFileSync(tempPath, payload, 'utf-8');
        let lastErr = null;
        for (let attempt = 0; attempt <= retries; attempt++) {
            try {
                fs.renameSync(tempPath, filePath);
                lastErr = null;
                break;
            } catch (err) {
                lastErr = err;
                if (!TRANSIENT_LOCK_CODES.has(err && err.code) || attempt === retries) {
                    throw err;
                }
                sleepSync(retryDelayMs * (attempt + 1));
            }
        }
        if (lastErr) throw lastErr;
    } catch (err) {
        console.error('[JsonStorage] 写入文件失败:', filePath, err);
        if (strict) throw err;
    } finally {
        try {
            if (fs.existsSync(tempPath)) {
                fs.unlinkSync(tempPath);
            }
        } catch (_) {
            // 清理临时文件失败时忽略，避免掩盖主错误
        }
    }
}

/**
 * 创建防抖合并写入器，用于高频日志等非强实时单条落盘场景。
 * 定时器调用 unref()，避免阻止 Node 进程或测试进程正常退出。
 */
function createDebouncedJsonWriter(filePath, getPayload, delayMs = 200) {
    let timer = null;
    let pending = false;

    function flush() {
        if (timer) {
            clearTimeout(timer);
            timer = null;
        }
        if (!pending) return;
        pending = false;
        writeJsonAtomic(filePath, getPayload());
    }

    function schedule() {
        pending = true;
        if (timer) return;
        timer = setTimeout(() => {
            timer = null;
            if (!pending) return;
            pending = false;
            writeJsonAtomic(filePath, getPayload());
        }, delayMs);
        if (typeof timer.unref === 'function') {
            timer.unref();
        }
    }

    function hasPending() {
        return pending;
    }

    return { schedule, flush, hasPending };
}

module.exports = {
    writeJsonAtomic,
    createDebouncedJsonWriter
};
