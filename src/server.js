const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const session = require('express-session');
const os = require('os');
const { version: APP_VERSION } = require('../package.json');

const dataStore = require('./services/data-store');
const decayService = require('./services/decay');
const broadcaster = require('./ws/broadcaster');
const wsServerManager = require('./ws/ws-server');

const authRoutes = require('./routes/auth');
const teacherRoutes = require('./routes/teacher');
const studentRoutes = require('./routes/student');
const outfitsRoutes = require('./routes/outfits');
const internalRoutes = require('./routes/internal');

const app = express();
const server = http.createServer(app);

// 获取本地局域网所有 IPv4 地址
function getLocalIpAddresses() {
    const interfaces = os.networkInterfaces();
    const addresses = [];
    for (const k in interfaces) {
        for (const k2 of interfaces[k]) {
            if (k2.family === 'IPv4' && !k2.internal) {
                addresses.push(k2.address);
            }
        }
    }
    return addresses;
}

// 静态文件目录适配（开发环境与 pkg 打包兼容）
const getPublicDir = () => {
    return path.join(__dirname, 'public');
};

const PUBLIC_DIR = getPublicDir();

// 解析或持久化本地会话密钥（避免源码硬编码密钥）
function resolveSessionSecret() {
    const envSecret = String(process.env.XIWO_SESSION_SECRET || '').trim();
    if (envSecret) return envSecret;

    const secretPath = path.join(dataStore.getDataDirectory(), '.session_secret');
    try {
        if (fs.existsSync(secretPath)) {
            const saved = fs.readFileSync(secretPath, 'utf-8').trim();
            if (saved) return saved;
        }
        const generated = crypto.randomBytes(32).toString('hex');
        fs.writeFileSync(secretPath, generated, { encoding: 'utf-8', mode: 0o600 });
        return generated;
    } catch (err) {
        console.warn('[Server] 持久化会话密钥失败，回退为进程临时密钥:', err.message);
        return crypto.randomBytes(32).toString('hex');
    }
}

// 解析 JSON 与 URL 编码
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// 会话管理（纯内存会话，轻量且适合机房离线环境）
const sessionMiddleware = session({
    secret: resolveSessionSecret(),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
        maxAge: 12 * 60 * 60 * 1000, // 12 小时有效
        httpOnly: true,
        sameSite: 'lax'
    }
});
app.use(sessionMiddleware);

// 静态资源路由
app.use('/shared', express.static(path.join(PUBLIC_DIR, 'shared')));
app.use('/teacher', express.static(path.join(PUBLIC_DIR, 'teacher')));
app.use('/student', express.static(path.join(PUBLIC_DIR, 'student')));

// 根路由导航：默认重定向到学生端，本机可直接通过 /teacher 进入控制台
app.get('/', (req, res) => {
    res.redirect('/student/');
});

// API 路由
app.use('/api/auth', authRoutes);
app.use('/api/teacher', teacherRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/outfits', outfitsRoutes);
app.use('/api/internal', internalRoutes);

// 全局错误处理中间件
app.use((err, req, res, next) => {
    console.error('[Server] Unhandled error:', err);
    if (res.headersSent) return next(err);
    res.status(err.status || 500).json({ success: false, message: '服务器内部错误，请稍后重试' });
});

// 初始化 WebSocket 服务与饱腹度衰减服务
wsServerManager.init(server, broadcaster, sessionMiddleware);
decayService.setBroadcaster(broadcaster);
decayService.start();

const PORT = Number(process.env.PORT) || Number(dataStore.getConfig().port) || 3001;
server.listen(PORT, process.env.XIWO_BIND_HOST || '0.0.0.0', () => {
    const ips = getLocalIpAddresses();
    console.log('====================================================');
    console.log(`🐾 西沃智慧宠物 v${APP_VERSION} · 班级双端交互系统已成功启动！`);
    console.log(`💻 教师机管理控制台:  http://localhost:${PORT}/teacher`);
    console.log('----------------------------------------------------');
    console.log('📡 机房学生端访问地址（可写在黑板或投屏）:');
    if (ips.length > 0) {
        ips.forEach(ip => {
            console.log(`   👉 http://${ip}:${PORT}/student`);
        });
    } else {
        console.log(`   👉 http://127.0.0.1:${PORT}/student`);
    }
    console.log('====================================================');
});

function flushAndSaveAll() {
    decayService.stop();
    dataStore.flushPendingSaves();
    dataStore.saveStudents();
    dataStore.saveOutfits();
}

// 优雅退出处理
process.on('SIGINT', () => {
    console.log('[Server] 正在保存数据并关闭服务...');
    flushAndSaveAll();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('[Server] 收到终止信号，正在保存数据并关闭服务...');
    flushAndSaveAll();
    process.exit(0);
});

process.on('unhandledRejection', (reason) => {
    console.error('[Server] Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (err) => {
    console.error('[Server] Uncaught Exception, saving data before exit:', err);
    try {
        flushAndSaveAll();
    } catch (saveErr) {
        console.error('[Server] 保存数据失败:', saveErr);
    }
    process.exit(1);
});
