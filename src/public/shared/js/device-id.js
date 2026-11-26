(function (global) {
    const STORAGE_KEY = 'hw_device_id';
    const COOKIE_MAX_AGE_SEC = 365 * 24 * 60 * 60;

    function readCookieDeviceId() {
        try {
            const raw = document.cookie || '';
            const parts = raw.split(';');
            for (const part of parts) {
                const idx = part.indexOf('=');
                if (idx <= 0) continue;
                const k = part.slice(0, idx).trim();
                if (k !== STORAGE_KEY) continue;
                const val = decodeURIComponent(part.slice(idx + 1).trim());
                if (val && val.length >= 6) return val;
            }
        } catch (e) {}
        return '';
    }

    function persistDeviceId(id) {
        if (!id) return;
        try {
            localStorage.setItem(STORAGE_KEY, id);
        } catch (e) {}
        try {
            document.cookie = `${STORAGE_KEY}=${encodeURIComponent(id)}; path=/; max-age=${COOKIE_MAX_AGE_SEC}; SameSite=Lax`;
        } catch (e) {}
    }

    function generateDeviceId() {
        try {
            if (global.crypto && typeof global.crypto.randomUUID === 'function') {
                return global.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
            }
        } catch (e) {}
        const rand = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 8)}`;
        return rand.slice(0, 16);
    }

    function getOrCreateDeviceId() {
        let id = '';
        try {
            id = String(localStorage.getItem(STORAGE_KEY) || '').trim();
        } catch (e) {}
        if (!id || id.length < 6) {
            id = readCookieDeviceId();
        }
        if (!id || id.length < 6) {
            id = generateDeviceId();
        }
        persistDeviceId(id);
        return id;
    }

    function isSameOriginApiRequest(input) {
        try {
            const rawUrl = typeof input === 'string'
                ? input
                : (input && typeof input.url === 'string' ? input.url : '');
            if (!rawUrl) return false;
            if (rawUrl.startsWith('/api/')) return true;
            const parsed = new URL(rawUrl, global.location ? global.location.origin : 'http://localhost');
            if (global.location && parsed.origin !== global.location.origin) {
                return false;
            }
            return parsed.pathname.startsWith('/api/');
        } catch (e) {
            return false;
        }
    }

    function mergeDeviceHeader(init, deviceId) {
        const nextInit = init ? { ...init } : {};
        if (!deviceId) return nextInit;

        if (nextInit.headers instanceof Headers) {
            const headers = new Headers(nextInit.headers);
            if (!headers.has('X-Device-Id')) {
                headers.set('X-Device-Id', deviceId);
            }
            nextInit.headers = headers;
            return nextInit;
        }

        if (Array.isArray(nextInit.headers)) {
            const hasHeader = nextInit.headers.some(
                pair => Array.isArray(pair) && String(pair[0] || '').toLowerCase() === 'x-device-id'
            );
            nextInit.headers = hasHeader
                ? [...nextInit.headers]
                : [...nextInit.headers, ['X-Device-Id', deviceId]];
            return nextInit;
        }

        const headersObj = (nextInit.headers && typeof nextInit.headers === 'object')
            ? { ...nextInit.headers }
            : {};
        const hasKey = Object.keys(headersObj).some(k => k.toLowerCase() === 'x-device-id');
        if (!hasKey) {
            headersObj['X-Device-Id'] = deviceId;
        }
        nextInit.headers = headersObj;
        return nextInit;
    }

    global.getOrCreateDeviceId = getOrCreateDeviceId;

    if (typeof global.fetch === 'function' && !global.__petDeviceFetchWrapped) {
        const nativeFetch = global.fetch.bind(global);
        global.__petDeviceFetchWrapped = true;
        global.fetch = function (input, init) {
            if (isSameOriginApiRequest(input)) {
                const deviceId = getOrCreateDeviceId();
                return nativeFetch(input, mergeDeviceHeader(init, deviceId));
            }
            return nativeFetch(input, init);
        };
    }

    // 页面加载时即确保设备码落盘
    getOrCreateDeviceId();
})(window);
