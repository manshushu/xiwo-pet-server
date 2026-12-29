// 教师机管控台核心逻辑：认证、请求封装、WebSocket 心跳与基础工具
class TeacherApp {
    constructor() {
        this.students = [];
        this.permissions = {};
        this.config = {};
        this.selectedStudentIds = new Set();
        this.currentActiveStudent = null;
        this.ws = null;
        this.wsReconnectTimer = null;
        this.wsHeartbeatTimer = null;
        this.wsPongTimeout = null;
        this.hasConnectedWsOnce = false;
        this.isRedirectingToLogin = false;
        this.lastResumeSyncAt = 0;
        this.isSyncingState = false;
        this.countdownTimer = null;
        this.remainingSeconds = null;
        this.basePageTitle = document.title || '西沃智慧宠物 · 教师机管控台';
        this.titleFlashTimer = null;
        this.titleFlashFlag = false;
        this.pendingOutfitsCount = 0;
        this.notifyEnabled = localStorage.getItem('xiwo_teacher_notify_enabled') !== 'false';

        this.init();
    }

    async init() {
        this.pwdResetQueue = {
            requests: [],
            trustedCount: 0,
            reviewCount: 0,
            totalCount: 0,
            autoApproveEnabled: false,
            autoApprovedCount: 0,
            recentAutoApproved: []
        };
        this.initApprovalAlerts();
        this.bindLifecycleEvents();
        this.bindShortcuts();
        await Promise.all([
            this.fetchData(),
            this.fetchClasses(),
            this.fetchPwdResetQueue(),
            this.fetchPendingOutfitsCount()
        ]);
        if (this.isRedirectingToLogin) return;
        this.initWebSocket();
        this.renderGrid();
    }

    handleAuthExpired(message) {
        if (this.isRedirectingToLogin) return;
        this.isRedirectingToLogin = true;
        this.stopWsHeartbeat();
        if (this.wsReconnectTimer) {
            clearTimeout(this.wsReconnectTimer);
            this.wsReconnectTimer = null;
        }
        this.showToast(message || '登录状态已失效，正在前往登录页...', 'error');
        setTimeout(() => {
            window.location.replace('/teacher/login.html');
        }, 400);
    }

    async apiFetch(url, options = {}) {
        const { timeoutMs = 12000, silentError = false, ...fetchOpts } = options;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const res = await fetch(url, {
                ...fetchOpts,
                credentials: 'same-origin',
                cache: 'no-store',
                signal: controller.signal
            });
            clearTimeout(timer);

            const data = await res.json().catch(() => ({}));
            if (res.status === 401 || res.status === 403) {
                this.handleAuthExpired(data?.message);
                return { ok: false, status: res.status, authExpired: true, data };
            }
            return { ok: res.ok, status: res.status, data };
        } catch (error) {
            clearTimeout(timer);
            console.error(`[TeacherApp] 请求失败 (${url}):`, error);
            if (!silentError) {
                this.showToast('网络连接异常或响应超时，请稍后重试', 'error');
            }
            return { ok: false, networkError: true, error };
        }
    }

    async fetchClasses() {
        const { ok, data } = await this.apiFetch('/api/teacher/classes', { silentError: true });
        if (ok && data.success && Array.isArray(data.classes)) {
            this.availableClasses = data.classes;
            this.renderClassOptions(data.currentClassName);
        }
    }

    renderClassOptions(currentName) {
        const sel = document.getElementById('class-switch-select');
        if (!sel) return;
        const list = Array.isArray(this.availableClasses) && this.availableClasses.length > 0
            ? this.availableClasses
            : [currentName || '七年级(1)班'];
        sel.innerHTML = list.map(name => `<option value="${name}">${name}</option>`).join('');
        if (currentName) sel.value = currentName;
    }

    async switchClass(className) {
        if (!className || className === this.config?.className) return;
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/switch-class', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ className })
        });
        if (ok && data.success) {
            this.students = data.students || [];
            this.config = data.config || this.config;
            this.selectedStudentIds.clear();
            this.updateHeaderState();
            this.updateTotalCount();
            this.renderGrid();
            this.fetchPwdResetQueue();
            this.showToast(`已切换至 ${data.className}（${this.students.length}人）`);
        } else {
            if (!authExpired && !networkError) {
                this.showToast(data?.message || '切换班级失败', 'error');
            }
            this.renderClassOptions(this.config?.className);
        }
    }

    // ── 数据拉取 ──────────────────────────────────────────────

    async fetchData(options = {}) {
        const { ok, data } = await this.apiFetch('/api/teacher/students', {
            silentError: Boolean(options.silentError)
        });
        if (ok && data.success) {
            this.students = data.students || [];
            this.permissions = data.permissions || {};
            this.config = data.config || {};
            this.updateHeaderState();
            this.updateTotalCount();
            return true;
        }
        return false;
    }

    updateTotalCount() {
        const el = document.getElementById('total-students-count');
        if (el) el.textContent = this.students.length;
    }

    updateHeaderState() {
        // 更新班级名称
        const sel = document.getElementById('class-switch-select');
        if (sel && this.config.className) {
            this.renderClassOptions(this.config.className);
        }

        // 更新模式按钮高亮
        const currentMode = this.permissions.currentMode || 'class';
        document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));

        const modeMap = {
            'class': 'btn-mode-class',
            'break': 'btn-mode-break',
            'interactive': 'btn-mode-interactive',
            'outfit_create': 'btn-mode-outfit',
            'dismissed': 'btn-mode-dismissed'
        };
        const activeBtn = document.getElementById(modeMap[currentMode]);
        if (activeBtn) activeBtn.classList.add('active');

        // 处理倒计时
        if (this.permissions.modeEndTime && this.permissions.modeEndTime > Date.now()) {
            this.startCountdown(Math.floor((this.permissions.modeEndTime - Date.now()) / 1000));
        } else {
            this.stopCountdown();
        }
    }

    // ── WebSocket 实时通信 ──────────────────────────────────────

    initWebSocket() {
        if (this.isRedirectingToLogin) return;
        if (this.wsReconnectTimer) {
            clearTimeout(this.wsReconnectTimer);
            this.wsReconnectTimer = null;
        }
        if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
            return;
        }

        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${location.host}/ws?role=teacher`;
        const ws = new WebSocket(wsUrl);
        this.ws = ws;

        ws.onopen = () => {
            if (this.ws !== ws) return;
            console.log('[WebSocket] 教师端连接成功');
            if (this.wsPongTimeout) {
                clearTimeout(this.wsPongTimeout);
                this.wsPongTimeout = null;
            }
            this.startWsHeartbeat();
            this.setTicker('教师机连接成功 · 局域网实时交互链路就绪');
            if (this.hasConnectedWsOnce) {
                this.syncLatestState();
            }
            this.hasConnectedWsOnce = true;
        };

        ws.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data);
                if (msg.type === 'pong') {
                    if (this.wsPongTimeout) {
                        clearTimeout(this.wsPongTimeout);
                        this.wsPongTimeout = null;
                    }
                    return;
                }
                this.handleWsMessage(msg);
            } catch (e) {
                console.error('[WebSocket] 解析消息异常', e);
            }
        };

        ws.onclose = () => {
            if (this.ws !== ws) return;
            this.stopWsHeartbeat();
            if (this.wsPongTimeout) {
                clearTimeout(this.wsPongTimeout);
                this.wsPongTimeout = null;
            }
            console.warn('[WebSocket] 连接断开，3秒后重连...');
            if (!this.isRedirectingToLogin && !this.wsReconnectTimer) {
                this.wsReconnectTimer = setTimeout(() => {
                    this.wsReconnectTimer = null;
                    this.initWebSocket();
                }, 3000);
            }
        };

        ws.onerror = (err) => {
            console.warn('[WebSocket] 连接异常:', err);
            try {
                if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
                    ws.close();
                }
            } catch {}
        };
    }

    startWsHeartbeat() {
        this.stopWsHeartbeat();
        this.wsHeartbeatTimer = setInterval(() => {
            if (document.visibilityState !== 'visible') return;
            this.sendWsPing(5000);
        }, 25000);
    }

    stopWsHeartbeat() {
        if (this.wsHeartbeatTimer) {
            clearInterval(this.wsHeartbeatTimer);
            this.wsHeartbeatTimer = null;
        }
    }

    sendWsPing(timeoutMs = 5000) {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
        try {
            this.ws.send(JSON.stringify({ type: 'ping' }));
            if (this.wsPongTimeout) clearTimeout(this.wsPongTimeout);
            const targetWs = this.ws;
            this.wsPongTimeout = setTimeout(() => {
                this.wsPongTimeout = null;
                if (this.ws === targetWs) {
                    console.warn('[WebSocket] 心跳超时，主动断开重连');
                    try { targetWs.close(); } catch {}
                }
            }, timeoutMs);
            return true;
        } catch {
            try { this.ws.close(); } catch {}
            return false;
        }
    }

    probeWsLiveness() {
        if (this.isRedirectingToLogin) return;
        if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
            this.initWebSocket();
            return;
        }
        if (this.ws.readyState === WebSocket.OPEN) {
            this.sendWsPing(3000);
        }
    }

    async syncLatestState() {
        if (this.isRedirectingToLogin || this.isSyncingState) return;
        this.isSyncingState = true;
        try {
            const ok = await this.fetchData({ silentError: true });
            this.fetchPwdResetQueue();
            this.fetchPendingOutfitsCount();
            if (ok && !this.isRedirectingToLogin) {
                this.renderGrid();
            }
        } finally {
            this.isSyncingState = false;
        }
    }

    handlePageResume() {
        if (this.isRedirectingToLogin) return;
        const now = Date.now();
        if (now - this.lastResumeSyncAt < 1500) return;
        this.lastResumeSyncAt = now;
        this.probeWsLiveness();
        this.syncLatestState();
    }

    bindLifecycleEvents() {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                this.handlePageResume();
            }
            this.updateTitleAlertState();
        });
        window.addEventListener('pageshow', () => {
            this.handlePageResume();
            this.updateTitleAlertState();
        });
        window.addEventListener('focus', () => {
            if (document.visibilityState === 'visible') {
                this.handlePageResume();
            }
            this.updateTitleAlertState();
        });
        window.addEventListener('blur', () => {
            this.updateTitleAlertState();
        });
        window.addEventListener('online', () => {
            this.handlePageResume();
        });
    }

    handleWsMessage(msg) {
        const { type, data } = msg;

        if (type === 'mode_change') {
            this.permissions.currentMode = data.mode;
            this.permissions.modeEndTime = data.modeEndTime;
            this.updateHeaderState();
            this.setTicker(`课堂模式已切换为「${this.getModeName(data.mode)}」`);
        }

        if (type === 'score_update') {
            const student = this.students.find(s => s.id === data.studentId);
            if (student) {
                student.pet.coins = data.coins;
                student.pet.fullness = data.fullness;
                student.pet.level = data.level;
                student.pet.exp = data.exp;
                this.updateStudentCardDom(student);
            }
        }

        if (type === 'student_update' && data?.student) {
            const updated = data.student;
            const idx = this.students.findIndex(s => s.id === updated.id);
            if (idx >= 0) {
                this.students[idx] = { ...this.students[idx], ...updated };
            } else {
                this.students.push(updated);
            }
            const card = document.getElementById(`student-card-${updated.id}`);
            if (card) {
                card.outerHTML = this.renderStudentCardHtml(this.students[idx >= 0 ? idx : this.students.length - 1]);
                this.updateSelectionBar();
            } else {
                this.renderGrid();
            }
        }

        if (type === 'class_state') {
            const prevClassName = this.config?.className;
            if (data.students) {
                this.students = data.students;
                this.renderGrid();
                this.updateTotalCount();
            }
            if (data.permissions) {
                this.permissions = data.permissions;
                this.updateHeaderState();
            }
            if (data.className && data.className !== prevClassName) {
                this.config = { ...(this.config || {}), className: data.className };
                if (Array.isArray(this.availableClasses) && !this.availableClasses.includes(data.className)) {
                    this.availableClasses.push(data.className);
                }
                this.renderClassOptions(data.className);
                this.selectedStudentIds.clear();
                this.fetchPwdResetQueue();
                this.showToast(`已随上课平台切换至 ${data.className}（${this.students.length}人）`);
                this.setTicker(`🏫 已随上课平台切换班级为 ${data.className}`);
            }
        }

        if (type === 'pending_outfits_count') {
            const prevCount = this.pendingOutfitsCount || 0;
            const nextCount = Number(data?.count) || 0;
            this.updatePendingOutfitsBadge(nextCount);
            if (data.latestName) {
                this.setTicker(`学生提交了新装扮「${data.latestName}」，等待审核`);
            }
            if (nextCount > prevCount) {
                this.notifyNewApproval({
                    kind: 'outfit',
                    count: nextCount,
                    latestName: data.latestName || ''
                });
            }
        }

        if (type === 'praise_bullet') {
            this.setTicker(`🌟 ${data.fromName} 向 ${data.toName} 送出了鼓励: ${data.emoji}`);
        }

        if (type === 'homework_unlock_update') {
            const student = this.students.find(s => s.id === Number(data.studentId));
            if (student) {
                student.homeworkUnlock = data.unlock || null;
                this.renderGrid();
            }
            if (data.unlock && data.displayName) {
                const label = data.unlock.source === 'exam_submission' ? '考试交卷并解锁自由活动' : data.unlock.level === 'excellent' ? '作业优秀并解锁自由活动' : '作业合格并解锁自由活动';
                this.setTicker(`✅ ${data.displayName} ${label}`);
            }
        }

        if (type === 'homework_excellent') {
            const name = data?.displayName || '同学';
            const tip = data?.feedback ? `（${data.feedback}）` : '';
            this.setTicker(`🌟 表扬 ${name} 作业获评优秀！${tip}`);
            this.showToast(`🌟 作业优秀表扬：${name} ${tip}`, 'excellent');
        }

        if (type === 'pwd_reset_queue_update') {
            const prevTotal = this.pwdResetQueue?.totalCount || 0;
            this.applyPwdResetQueueState(data);
            if ((data?.totalCount || 0) > prevTotal) {
                this.setTicker(`🔑 收到学生密码重置申请（当前待审批 ${data.totalCount} 条），请点击右上角「重置审批」处理`);
                const latestReq = Array.isArray(data.requests) ? data.requests[data.requests.length - 1] : null;
                this.notifyNewApproval({
                    kind: 'pwd_reset',
                    count: data.totalCount,
                    latestName: latestReq?.displayName || latestReq?.username || ''
                });
            }
        }

        if (type === 'pet_animation') {
            const card = document.getElementById(`student-card-${data.studentId}`);
            if (card) {
                const stage = card.querySelector('.card-stage');
                if (stage) {
                    const animClass = data.animation === 'eat' ? 'is-eating' : (data.animation === 'purr' ? 'is-purring' : 'is-jumping');
                    stage.classList.remove('is-eating', 'is-purring', 'is-jumping');
                    void stage.offsetWidth;
                    stage.classList.add(animClass);
                    setTimeout(() => stage.classList.remove(animClass), 1200);

                    const bubble = document.createElement('div');
                    bubble.className = 'pet-floating-bubble';
                    bubble.textContent = data.message || '✨';
                    stage.appendChild(bubble);
                    setTimeout(() => bubble.remove(), 2000);
                }
            }
        }
    }

    setTicker(text) {
        const ticker = document.getElementById('bullet-ticker-text');
        if (ticker) ticker.textContent = text;
    }

    getModeName(mode) {
        const names = {
            'class': '上课专注',
            'break': '课间休息',
            'interactive': '自由互动',
            'outfit_create': '装扮创作',
            'dismissed': '下课归档'
        };
        return names[mode] || mode;
    }

    // ── 网格渲染与交互 ──────────────────────────────────────────

    resolvePetScene(pet = {}) {
        const skinCfg = (window.SKINS_CATALOG || []).find(s => s.id === (pet.currentSkin || 'default_cat'))
            || (window.SKINS_CATALOG || [])[0]
            || { sceneBg: '/shared/assets/scenes/sunny_courtyard.png', sceneName: '阳光木屋庭院' };
        const customBg = pet.currentBackground
            ? (window.BACKGROUNDS_CATALOG || []).find(b => b.id === pet.currentBackground)
            : null;
        if (customBg) {
            return { bgUrl: customBg.bgUrl, sceneName: customBg.name };
        }
        return { bgUrl: skinCfg.sceneBg, sceneName: skinCfg.sceneName };
    }

    openTeacherGuidesModal(guideKey = 'score') {
        this.switchTeacherGuidePoster(guideKey);
        this.openModal('modal-teacher-guides');
    }

    switchTeacherGuidePoster(guideKey = 'score') {
        const map = {
            score: '/shared/assets/score_rules_poster.png?v=251',
            wardrobe: '/shared/assets/guides/guide_01_wardrobe.png',
            sets: '/shared/assets/guides/guide_02_sets_gacha.png',
            yard: '/shared/assets/guides/guide_03_yard_social.png'
        };
        const img = document.getElementById('teacher-guide-poster-img');
        if (img) img.src = map[guideKey] || map.score;
        document.querySelectorAll('#teacher-guides-tabs .btn-tool').forEach(btn => {
            const active = btn.dataset.guide === guideKey;
            btn.style.background = active ? '#2563EB' : '';
            btn.style.color = active ? '#FFFFFF' : '';
        });
    }

    getTitleConfig(titleId) {
        if (!titleId) return null;
        return (window.TITLES_CATALOG || []).find(t => t.id === titleId) || null;
    }

    getPetRenderOptions(pet = {}, overrides = {}) {
        return {
            level: pet.level !== undefined && pet.level !== null ? Number(pet.level) : 1,
            isCracked: Boolean(pet.isCracked),
            base: pet.currentBase || 'base_none',
            floater: pet.currentFloater || 'float_none',
            aura: pet.currentAura || 'aura_none',
            palette: pet.currentPalette || 'palette_original',
            themeSkin: pet.currentThemeSkin || null,
            ...overrides
        };
    }

    openModal(id) {
        const el = document.getElementById(id);
        if (el) el.classList.add('active');
    }

    closeModal(id) {
        const el = document.getElementById(id);
        if (el) el.classList.remove('active');
    }

    escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    showToast(message, type = 'info') {
        let wrap = document.getElementById('teacher-toast-wrap');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'teacher-toast-wrap';
            wrap.className = 'teacher-toast-wrap';
            document.body.appendChild(wrap);
        }
        const el = document.createElement('div');
        el.className = `teacher-toast ${type}`;
        el.textContent = message;
        wrap.appendChild(el);
        setTimeout(() => {
            el.remove();
        }, 4200);
    }

    bindShortcuts() {
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('active'));
                this.clearSelection();
            }
        });
    }
}
