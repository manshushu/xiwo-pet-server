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
    assert.equal(methods.length, 98);
    for (const expected of [
        'init', 'apiFetch', 'initWebSocket', 'renderGrid', 'applyBatchScore',
        'switchMode', 'openRandomPicker', 'openOutfitReviewModal', 'loadAuditLogs',
        'openTeacherLeaderboard', 'fetchPwdResetQueue', 'approvePwdReset',
        'togglePwdResetAutoApprove'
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

test('all HTML pages load modular PetRenderer scripts with full key parity and valid SVG render', () => {
    const expectedFiles = [
        '/shared/js/pet-renderer.js',
        '/shared/js/pet-renderer-species.js',
        '/shared/js/pet-renderer-parts.js',
        '/shared/js/pet-renderer-accessories.js',
        '/shared/js/pet-renderer-3d.js'
    ];

    for (const htmlRel of ['student/app.html', 'student/login.html', 'teacher/index.html']) {
        const htmlPath = path.join(PUBLIC_DIR, htmlRel);
        const loaded = extractScriptPaths(htmlPath, '/shared/js/pet-renderer');
        assert.deepEqual(loaded, expectedFiles, `${htmlRel} 应按序加载 5 个 pet-renderer 模块`);
    }

    const ctx = vm.createContext({ window: {} });
    const catalogCode = fs.readFileSync(path.join(PUBLIC_DIR, 'shared/js/skins-catalog.js'), 'utf8');
    vm.runInContext(catalogCode, ctx, { filename: '/shared/js/skins-catalog.js' });

    const seenKeys = new Map();
    for (const srcUrl of expectedFiles) {
        const filePath = path.join(PUBLIC_DIR, srcUrl.replace(/^\//, ''));
        assert.ok(fs.existsSync(filePath), `脚本文件不存在: ${filePath}`);
        const code = fs.readFileSync(filePath, 'utf8');
        new vm.Script(code, { filename: srcUrl });

        const beforeKeys = (() => {
            try {
                return new Set(vm.runInContext('Object.keys(PetRenderer)', ctx));
            } catch (_) {
                return new Set();
            }
        })();

        vm.runInContext(code, ctx, { filename: srcUrl });

        const afterKeys = vm.runInContext('Object.keys(PetRenderer)', ctx);
        for (const k of afterKeys) {
            if (!beforeKeys.has(k)) {
                assert.ok(!seenKeys.has(k), `PetRenderer 属性 ${k} 在 ${srcUrl} 重复定义`);
                seenKeys.set(k, srcUrl);
            }
        }
    }

    const finalKeys = vm.runInContext('Object.keys(PetRenderer)', ctx);
    assert.equal(finalKeys.length, 41);

    const rendered = vm.runInContext("PetRenderer.renderSvg('starter_fire_fox', ['hat_cap'], 0, 120, { level: 3 })", ctx);
    assert.equal(typeof rendered, 'string');
    assert.ok(rendered.includes('<svg') || rendered.includes('<div'), 'renderSvg 应返回有效的 SVG/HTML 片段');
});
