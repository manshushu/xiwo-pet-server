'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PUBLIC_DIR = path.join(__dirname, '..', 'src', 'public');

function extractScriptPaths(htmlPath, prefix) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    const regex = /<script\s+src="([^"]+)"/g;
    const list = [];
    let m;
    while ((m = regex.exec(html)) !== null) {
        const clean = m[1].split('?')[0];
        if (clean.startsWith(prefix)) {
            list.push(clean);
        }
    }
    return list;
}

function loadFrontendAppPrototype({ htmlRel, prefix, className }) {
    const htmlPath = path.join(PUBLIC_DIR, htmlRel);
    const scripts = extractScriptPaths(htmlPath, prefix);
    assert.ok(scripts.length >= 2, `${htmlRel} 应加载拆分后的模块化脚本`);

    const ctx = vm.createContext({
        window: {},
        document: { title: '' },
        localStorage: { getItem: () => null, setItem: () => {} }
    });

    const seenMethods = new Map();
    for (const srcUrl of scripts) {
        const filePath = path.join(PUBLIC_DIR, srcUrl.replace(/^\//, ''));
        assert.ok(fs.existsSync(filePath), `脚本文件不存在: ${filePath}`);
        let code = fs.readFileSync(filePath, 'utf8');
        // Syntax check
        new vm.Script(code, { filename: srcUrl });

        if (srcUrl.endsWith('/student.js') || srcUrl.endsWith('/teacher.js')) {
            // Skip instantiation during prototype audit
            continue;
        }

        const getProto = () => {
            try {
                return vm.runInContext(`${className}.prototype`, ctx);
            } catch (_) {
                return null;
            }
        };

        const beforeProto = getProto();
        const beforeNames = beforeProto
            ? new Set(Object.getOwnPropertyNames(beforeProto))
            : new Set();

        vm.runInContext(code, ctx, { filename: srcUrl });

        const afterProto = getProto();
        assert.ok(afterProto, `${className} 原型未定义`);
        const afterNames = Object.getOwnPropertyNames(afterProto);
        for (const name of afterNames) {
            if (name === 'constructor') continue;
            if (!beforeNames.has(name)) {
                assert.ok(!seenMethods.has(name), `方法 ${name} 在 ${srcUrl} 重复定义`);
                seenMethods.set(name, srcUrl);
            }
        }
    }

    const finalProto = vm.runInContext(`${className}.prototype`, ctx);
    return Object.getOwnPropertyNames(finalProto).filter(n => n !== 'constructor');
}

test('student app.html loads modular StudentApp scripts with full method parity', () => {
    const methods = loadFrontendAppPrototype({
        htmlRel: 'student/app.html',
        prefix: '/student/js/',
        className: 'StudentApp'
    });
    assert.equal(methods.length, 114);
    for (const expected of [
        'init', 'checkAuth', 'escapeHtml', 'updateUi', 'renderOwnCourtyard', 'handleDailyCheckin',
        'openBackgroundShop', 'renderWardrobePreview', 'openOutfitEditor', 'exportPetToMindPlus',
        'openPlaza', 'handleVisitInteract', 'openLeaderboardModal'
    ]) {
        assert.ok(methods.includes(expected), `StudentApp 缺少方法 ${expected}`);
    }
});

test('teacher index.html loads modular TeacherApp scripts with full method parity', () => {
    const methods = loadFrontendAppPrototype({
        htmlRel: 'teacher/index.html',
        prefix: '/teacher/js/',
        className: 'TeacherApp'
    });
    assert.equal(methods.length, 97);
    for (const expected of [
        'init', 'apiFetch', 'initWebSocket', 'renderGrid', 'applyBatchScore',
        'switchMode', 'openRandomPicker', 'openOutfitReviewModal', 'loadAuditLogs',
        'openTeacherLeaderboard', 'fetchPwdResetQueue', 'approvePwdReset'
    ]) {
        assert.ok(methods.includes(expected), `TeacherApp 缺少方法 ${expected}`);
    }
});

test('StudentApp and TeacherApp escapeHtml sanitize HTML special characters', () => {
    const sample = `<img src=x onerror="alert('xss')"> & "test"`;
    const expected = '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt; &amp; &quot;test&quot;';

    for (const cfg of [
        { htmlRel: 'student/app.html', prefix: '/student/js/', className: 'StudentApp' },
        { htmlRel: 'teacher/index.html', prefix: '/teacher/js/', className: 'TeacherApp' }
    ]) {
        const htmlPath = path.join(PUBLIC_DIR, cfg.htmlRel);
        const scripts = extractScriptPaths(htmlPath, cfg.prefix).filter(s => !s.endsWith('/student.js') && !s.endsWith('/teacher.js'));
        const ctx = vm.createContext({
            window: {},
            document: { title: '' },
            localStorage: { getItem: () => null, setItem: () => {} }
        });
        for (const srcUrl of scripts) {
            const code = fs.readFileSync(path.join(PUBLIC_DIR, srcUrl.replace(/^\//, '')), 'utf8');
            vm.runInContext(code, ctx, { filename: srcUrl });
        }
        const escaped = vm.runInContext(`${cfg.className}.prototype.escapeHtml(${JSON.stringify(sample)})`, ctx);
        assert.equal(escaped, expected);
    }
});
