'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { execFile } = require('node:child_process');
const run = require('node:util').promisify(execFile);

test('Windows watchdog records failed probes before kill and preserves spontaneous exits', {
    skip: process.platform !== 'win32', timeout: 55000
}, async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pet-watchdog-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
    const diagnostics = path.join(root, 'logs', 'diagnostics');
    for (const dir of ['scripts', 'src', 'data', 'logs/diagnostics']) {
        fs.mkdirSync(path.join(root, dir), { recursive: true });
    }
    const listener = net.createServer();
    await new Promise(resolve => listener.listen(0, 'localhost', resolve));
    const port = listener.address().port;
    await new Promise(resolve => listener.close(resolve));
    fs.writeFileSync(path.join(root, 'data/config.json'), JSON.stringify({ port }));
    fs.writeFileSync(path.join(diagnostics, 'perf-2001-01-01.jsonl'), 'expired');
    fs.writeFileSync(path.join(diagnostics, 'perf-keep.jsonl'), 'unrelated');
    for (let i = 0; i < 20; i++) {
        fs.writeFileSync(path.join(diagnostics, 'incident-20010101-000000-000-' + i + '.json'), '{}');
    }
    for (const name of ['run_service.ps1', 'watchdog-diagnostics.ps1', 'watchdog-sampler.ps1']) {
        let text = fs.readFileSync(path.join(__dirname, '../scripts', name), 'utf8');
        assert.ok(text.startsWith('\uFEFF'));
        assert.doesNotMatch(text, /(?<!\r)\n/);
        if (name === 'run_service.ps1') {
            // Run only the isolated test server. Never discover or stop a host process.
            text = text.replace(/    # Only consider[^]*?    \$bundledNode =/, '    $bundledNode =')
                .replace('Global\\XiwoPetWatchdogMutex', 'PetWatchdogTest' + process.pid)
                .replaceAll('Start-Sleep -Seconds 15', 'Start-Sleep -Milliseconds 500')
                .replace('$graceRemaining = 15', '$graceRemaining = 3')
                .replace('$proc.Dispose()', '$proc.Dispose(); if (-not $forced) { break }');
            assert.doesNotMatch(text, /Stop-Process|Get-NetTCPConnection|XiwoPetWatchdogMutex/);
        }
        fs.writeFileSync(path.join(root, 'scripts', name), text);
    }
    fs.writeFileSync(path.join(root, 'src/server.js'), `
        const fs = require('node:fs');
        const http = require('node:http');
        if (fs.existsSync('started')) {
            console.error('exit-marker');
            setTimeout(() => process.exit(37), 500);
        } else {
            fs.writeFileSync('started', '1');
            console.log('first-stdout');
            console.error('first-stderr');
            let requests = 0;
            http.createServer((req, res) => {
                requests++;
                if (requests === 4) return; // Let one actual HTTP probe time out.
                res.statusCode = requests === 2 ? 200 : 503;
                res.end();
            }).listen(${port});
            setTimeout(() => process.exit(99), 30000);
        }
    `);
    const file = path.join(root, 'scripts/run_service.ps1');
    const { stderr } = await run('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file
    ], { cwd: root, windowsHide: true, timeout: 45000 });
    const service = fs.readFileSync(path.join(root, 'logs/service.log'), 'utf8');
    const files = fs.readdirSync(diagnostics);
    const incidents = files.filter(f => f.startsWith('incident-')).sort();
    assert.equal(incidents.length, 20, service + stderr);
    const [hang, exit] = incidents.slice(-2).map(f => JSON.parse(fs.readFileSync(path.join(diagnostics, f), 'utf8')));
    assert.equal(hang.reason, 'unresponsive', service + stderr);
    assert.equal(hang.exited, false);
    assert.equal(hang.failures.length, 3);
    assert.deepEqual(hang.failures.map(p => p.status), [503, null, 503]);
    assert.match(hang.failures[1].error, /Timeout/);
    assert.ok(hang.failures[1].elapsedMs >= 4500);
    assert.match(hang.serviceTail, /recovered after 1 failure/);
    assert.match(hang.stdoutTail, /first-stdout/);
    assert.match(hang.stderrTail, /first-stderr/);
    assert.ok(hang.samples.length > 0, JSON.stringify(hang.samplerError) + service + stderr);
    assert.equal(hang.samples[0].nodeId, hang.nodeId);
    assert.equal(hang.samples[0].processes.pet.id, hang.nodeId);
    assert.equal(exit.reason, 'process-exit');
    assert.match(exit.stderrTail, /exit-marker/);
    assert.equal(exit.exitCode, 37);
    assert.ok(!files.includes('perf-2001-01-01.jsonl'));
    assert.ok(files.includes('perf-keep.jsonl'));
    assert.ok(files.some(f => /^perf-\d{4}-/.test(f)));
    assert.match(service, /Captured unresponsive[^]*Killing PID/);
});
