// 教师机管控台核心驱动逻辑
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
        this.pwdResetQueue = { requests: [], trustedCount: 0, reviewCount: 0, totalCount: 0 };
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
                const label = data.unlock.level === 'excellent' ? '作业优秀并解锁自由活动' : '作业合格并解锁自由活动';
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

    renderStudentCardHtml(student) {
        const isSelected = this.selectedStudentIds.has(student.id);
        const isFrozen = student.status === 'frozen';
        const pet = student.pet || {};
        const skinId = pet.currentSkin || 'default_cat';
        const accessories = pet.accessories || [];
        const colorHue = pet.colorHue || 0;
        const frameId = pet.currentFrame || 'default_wood';
        const sceneInfo = this.resolvePetScene(pet);
        const titleCfg = this.getTitleConfig(pet.currentTitle);
        const titleHtml = titleCfg
            ? `<span class="title-badge ${titleCfg.style || 'cozy'}">${titleCfg.icon} ${titleCfg.name}</span>`
            : '';
        const rankHtml = student.rankInfo
            ? `<span class="rank-badge" style="background:${student.rankInfo.bg}; color:${student.rankInfo.color};">${student.rankInfo.icon} ${student.rankInfo.name}</span>`
            : '';
        const ribbonsHtml = Array.isArray(student.honorBadges) && student.honorBadges.length > 0
            ? `<div class="honor-ribbons">${student.honorBadges.slice(0, 2).map(b => `<span class="honor-ribbon top-${b.rank}">${b.label}</span>`).join('')}</div>`
            : '';
        const unlock = student.homeworkUnlock;
        const hwUnlockHtml = unlock
            ? `<span class="hw-unlock-badge ${unlock.level === 'excellent' ? 'excellent' : ''}" title="${this.escapeHtml(unlock.reason || '作业已检查通过')}">${unlock.level === 'excellent' ? '🌟 作业优秀' : '✅ 作业解锁'}</span>`
            : '';

        let fullnessColor = '#10b981';
        if (pet.fullness < 25) fullnessColor = '#ef4444';
        else if (pet.fullness < 60) fullnessColor = '#f59e0b';

        const activeSet = student.activeSet || (typeof window.resolveActiveOutfitSet === 'function' ? window.resolveActiveOutfitSet(pet).activeSet : null);
        const setBadgeHtml = activeSet
            ? `<span class="set-bonus-badge" style="background:${activeSet.bg}; color:${activeSet.color};">${activeSet.icon} ${activeSet.badgeText}</span>`
            : '';

        const lv = pet.level !== undefined && pet.level !== null ? Number(pet.level) : 1;
        return `
            <div class="student-card frame-${frameId} ${activeSet ? 'card-has-set' : ''} ${isSelected ? 'selected' : ''} ${isFrozen ? 'frozen' : ''}"
                 id="student-card-${student.id}"
                 onclick="window.teacherApp.toggleSelectStudent(${student.id}, event)"
                 ondblclick="window.teacherApp.openSingleStudentModal(${student.id}, event)">
                <div class="card-top">
                    <span class="card-no">${student.username}</span>
                    <span class="card-name" title="${student.displayName}">${student.displayName.replace(/^\d+号\s*/, '')}</span>
                    <span class="card-lvl">Lv.${lv}</span>
                </div>

                <div class="card-stage skin-${skinId}" id="pet-stage-${student.id}" style="background-image: url('${sceneInfo.bgUrl}');" title="${sceneInfo.sceneName}">
                    <div class="stage-shadow"></div>
                    <div class="pet-rig">
                        ${window.PetRenderer.renderSvg(skinId, accessories, colorHue, 74, this.getPetRenderOptions(pet, { level: lv, isCracked: Boolean(pet.isCracked) }))}
                    </div>
                </div>

                <div class="card-title-row" style="flex-direction:column; align-items:center; gap:3px;">
                    <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:3px;">${rankHtml}${titleHtml}${setBadgeHtml}${hwUnlockHtml}</div>
                    ${ribbonsHtml}
                </div>

                <div class="card-bottom">
                    <div class="bar-wrap" title="饱腹度: ${pet.fullness || 80}%">
                        <div class="bar-fill" style="width: ${pet.fullness || 80}%; background: ${fullnessColor};"></div>
                    </div>
                    <div class="info-row">
                        <span class="card-coins">💰 ${pet.coins || 0}</span>
                        <span style="font-size:10px; cursor:pointer;" onclick="window.teacherApp.openSingleStudentModal(${student.id}, event); event.stopPropagation();">⚙️管理</span>
                    </div>
                </div>
            </div>
        `;
    }

    renderGrid() {
        const container = document.getElementById('students-grid-container');
        if (!container) return;

        container.innerHTML = this.students.map(student => this.renderStudentCardHtml(student)).join('');
        this.updateSelectionBar();
    }

    updateStudentCardDom(student) {
        const card = document.getElementById(`student-card-${student.id}`);
        if (!card) return;

        const pet = student.pet || {};
        const lv = pet.level !== undefined && pet.level !== null ? Number(pet.level) : 1;
        const lvlEl = card.querySelector('.card-lvl');
        if (lvlEl) lvlEl.textContent = `Lv.${lv}`;

        const coinsEl = card.querySelector('.card-coins');
        if (coinsEl) coinsEl.textContent = `💰 ${pet.coins || 0}`;

        const barFill = card.querySelector('.bar-fill');
        if (barFill) {
            barFill.style.width = `${pet.fullness || 80}%`;
            if (pet.fullness < 25) barFill.style.background = '#ef4444';
            else if (pet.fullness < 60) barFill.style.background = '#f59e0b';
            else barFill.style.background = '#10b981';
        }
    }

    // ── 选择与打分 ──────────────────────────────────────────────
    toggleSelectStudent(id, event) {
        if (event) event.stopPropagation();
        if (this.selectedStudentIds.has(id)) {
            this.selectedStudentIds.delete(id);
        } else {
            this.selectedStudentIds.add(id);
        }

        const card = document.getElementById(`student-card-${id}`);
        if (card) {
            card.classList.toggle('selected', this.selectedStudentIds.has(id));
        }
        this.updateSelectionBar();
    }

    selectAllStudents() {
        this.students.forEach(s => this.selectedStudentIds.add(s.id));
        document.querySelectorAll('.student-card').forEach(c => c.classList.add('selected'));
        this.updateSelectionBar();
    }

    clearSelection() {
        this.selectedStudentIds.clear();
        document.querySelectorAll('.student-card').forEach(c => c.classList.remove('selected'));
        this.updateSelectionBar();
    }

    updateSelectionBar() {
        const bar = document.getElementById('floating-scoring-bar');
        const countEl = document.getElementById('selected-students-count');
        const count = this.selectedStudentIds.size;

        if (count > 0) {
            bar.classList.add('active');
            countEl.textContent = `已选 ${count} 人`;
        } else {
            bar.classList.remove('active');
        }
    }

    async applyBatchScore(coinsDelta, fullnessDelta, reason) {
        const ids = Array.from(this.selectedStudentIds);
        if (ids.length === 0) return;

        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/score', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                studentIds: ids,
                coinsDelta,
                fullnessDelta,
                reason
            })
        });
        if (ok && data.success) {
            this.setTicker(`成功为 ${data.count} 名学生记录表现: ${reason} (${coinsDelta > 0 ? '+' : ''}${coinsDelta}币)`);
            this.clearSelection();
            if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
                await this.syncLatestState();
            }
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '操作失败，请重试', 'error');
        }
    }

    // ── 模式切换 ──────────────────────────────────────────────
    async switchMode(mode, durationSeconds = 0) {
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/mode', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode, durationSeconds })
        });
        if (ok && data.success) {
            this.permissions = data.permissions;
            this.updateHeaderState();
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '切换模式失败，请重试', 'error');
        }
    }

    startCountdown(seconds) {
        this.stopCountdown();
        this.remainingSeconds = seconds;
        const el = document.getElementById('mode-countdown-timer');
        if (!el) return;

        el.style.display = 'inline-block';
        const updateText = () => {
            const m = Math.floor(this.remainingSeconds / 60);
            const s = this.remainingSeconds % 60;
            el.textContent = `⏳ ${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
        };
        updateText();

        this.countdownTimer = setInterval(() => {
            this.remainingSeconds--;
            if (this.remainingSeconds <= 0) {
                this.stopCountdown();
                this.permissions.currentMode = 'class';
                this.updateHeaderState();
            } else {
                updateText();
            }
        }, 1000);
    }

    stopCountdown() {
        if (this.countdownTimer) {
            clearInterval(this.countdownTimer);
            this.countdownTimer = null;
        }
        const el = document.getElementById('mode-countdown-timer');
        if (el) el.style.display = 'none';
    }

    // ── 装扮审核 ──────────────────────────────────────────────
    updatePendingOutfitsBadge(count) {
        const nextCount = Math.max(0, Number(count) || 0);
        this.pendingOutfitsCount = nextCount;
        this.updateTitleAlertState();
        const badge = document.getElementById('pending-outfits-badge');
        if (!badge) return;
        if (nextCount > 0) {
            badge.textContent = nextCount;
            badge.style.display = 'inline-block';
        } else {
            badge.style.display = 'none';
        }
    }

    async fetchPendingOutfitsCount() {
        const { ok, data } = await this.apiFetch('/api/teacher/outfits/pending', { silentError: true });
        if (ok && data?.success && Array.isArray(data.outfits)) {
            this.updatePendingOutfitsBadge(data.outfits.length);
        }
    }

    async openOutfitReviewModal() {
        this.openModal('modal-outfit-review');
        const container = document.getElementById('outfit-review-list');
        container.innerHTML = '<div style="text-align:center; padding:20px;">加载待审装扮中...</div>';

        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/outfits/pending', { silentError: true });
        if (!ok || !data.success) {
            if (!authExpired) {
                container.innerHTML = `<div style="color:var(--danger); text-align:center;">${this.escapeHtml(data?.message || (networkError ? '网络异常，加载失败' : '加载失败'))}</div>`;
            }
            return;
        }
        const outfits = data.outfits || [];

        this.updatePendingOutfitsBadge(outfits.length);

        if (outfits.length === 0) {
            container.innerHTML = '<div style="text-align:center; color:var(--text-muted); padding:30px;">暂无待审核装扮作品</div>';
            return;
        }

        let html = '';
        outfits.forEach(o => {
            const comp = o.components || {};
            const aiResult = o.aiReviewResult || {};
            html += `
                <div class="outfit-review-item" id="review-item-${o.id}">
                    <div class="outfit-preview-box">
                        ${window.PetRenderer.renderSvg(comp.skinId, comp.accessories, comp.colorHue, 90)}
                    </div>
                    <div class="outfit-detail-box">
                        <div style="font-weight:800; font-size:15px; color:var(--text-main);">${o.name}</div>
                        <div style="font-size:12px; color:var(--text-muted);">
                            作者: <strong>${o.authorName}</strong> (${o.authorUsername}) · 提交时间: ${new Date(o.publishedAt).toLocaleTimeString()}
                        </div>
                        <div class="ai-badge">
                            🤖 AI预审: ${aiResult.reason || '合规'} (${aiResult.score || 90}分)
                        </div>
                        <div style="display:flex; gap:8px; margin-top:8px;">
                            <button class="score-btn btn-plus" onclick="window.teacherApp.submitOutfitReview('${o.id}', 'approve')">
                                ✓ 批准上架
                            </button>
                            <button class="score-btn btn-minus" onclick="window.teacherApp.submitOutfitReview('${o.id}', 'reject')">
                                ✗ 退回修改
                            </button>
                        </div>
                    </div>
                </div>
            `;
        });
        container.innerHTML = html;
    }

    async submitOutfitReview(outfitId, action) {
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/outfits/review', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ outfitId, action })
        });
        if (ok && data.success) {
            const item = document.getElementById(`review-item-${outfitId}`);
            if (item) item.remove();
            this.openOutfitReviewModal();
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '审核处理失败，请重试', 'error');
        }
    }

    // ── 随机点名 ──────────────────────────────────────────────
    openRandomPicker() {
        this.openModal('modal-random-picker');
        this.startRandomRoll();
    }

    renderRandomStage(student, size = 135, isFinal = false) {
        const nameEl = document.getElementById('random-student-name');
        const titleEl = document.getElementById('random-student-title');
        const petStage = document.getElementById('random-pet-stage');
        const pet = student.pet || {};
        const sceneInfo = this.resolvePetScene(pet);
        const frameId = pet.currentFrame || 'default_wood';
        const titleCfg = this.getTitleConfig(pet.currentTitle);

        if (nameEl) {
            nameEl.textContent = isFinal ? `🎯 ${student.displayName}` : student.displayName;
        }
        if (titleEl) {
            const rankHtml = student.rankInfo
                ? `<span class="rank-badge" style="background:${student.rankInfo.bg}; color:${student.rankInfo.color}; font-size:12px; padding:3px 10px;">${student.rankInfo.icon} ${student.rankInfo.name}</span>`
                : '';
            const titleHtml = titleCfg
                ? `<span class="title-badge ${titleCfg.style || 'cozy'}" style="font-size:12px; padding:3px 12px;">${titleCfg.icon} ${titleCfg.name}</span>`
                : '';
            const ribbonsHtml = Array.isArray(student.honorBadges) && student.honorBadges.length > 0
                ? `<div class="honor-ribbons" style="margin-top:4px;">${student.honorBadges.map(b => `<span class="honor-ribbon top-${b.rank}">${b.label}</span>`).join('')}</div>`
                : '';
            titleEl.innerHTML = `<div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px;">${rankHtml}${titleHtml}</div>${ribbonsHtml}`;
        }
        if (petStage) {
            petStage.className = `random-pet-box frame-${frameId}`;
            petStage.style.backgroundImage = `url('${sceneInfo.bgUrl}')`;
            petStage.innerHTML = window.PetRenderer.renderSvg(
                pet.currentSkin || 'default_cat',
                pet.accessories || [],
                pet.colorHue || 0,
                size,
                this.getPetRenderOptions(pet, { level: pet.level || 1, isCracked: Boolean(pet.isCracked) })
            );
        }
    }

    startRandomRoll() {
        const activeList = this.students.filter(s => s.status === 'active');
        if (activeList.length === 0) return;

        let rolls = 0;
        const interval = setInterval(() => {
            const temp = activeList[Math.floor(Math.random() * activeList.length)];
            this.renderRandomStage(temp, 128, false);
            rolls++;
            if (rolls > 15) {
                clearInterval(interval);
                this.pickFinalRandomStudent();
            }
        }, 100);
    }

    async pickFinalRandomStudent() {
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/random-pick', { method: 'POST' });
        if (ok && data.success) {
            this.randomSelectedStudent = data.student;
            this.renderRandomStage(data.student, 138, true);
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '随机抽取失败，请重试', 'error');
        }
    }

    async rewardRandomPick(coins = 2) {
        if (!this.randomSelectedStudent) return;
        const ok = await this.applySingleScore(this.randomSelectedStudent.id, coins, 5, '随机提问精彩作答');
        if (ok) {
            this.closeModal('modal-random-picker');
        }
    }

    async applySingleScore(studentId, coinsDelta, fullnessDelta, reason) {
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/score', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                studentIds: [studentId],
                coinsDelta,
                fullnessDelta,
                reason
            })
        });
        if (ok && data.success) {
            if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
                await this.syncLatestState();
            }
            return true;
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '打分失败，请重试', 'error');
        }
        return false;
    }

    // ── 单个学生操作 ──────────────────────────────────────────
    openSingleStudentModal(id, event) {
        if (event) event.stopPropagation();
        const student = this.students.find(s => s.id === id);
        if (!student) return;

        this.currentActiveStudent = student;
        const lv = student.pet?.level !== undefined && student.pet?.level !== null ? Number(student.pet.level) : 1;
        document.getElementById('single-student-title').textContent = `${student.displayName} 管理操作`;
        document.getElementById('single-student-name').textContent = student.displayName;
        document.getElementById('single-student-info').textContent = `账号: ${student.username} · 等级: Lv.${lv}`;
        document.getElementById('single-student-coins').textContent = `💰 ${student.pet?.coins || 0} 课堂币 · 饱腹度: ${student.pet?.fullness || 80}%`;
        document.getElementById('input-edit-name').value = student.displayName;

        const switchSelect = document.getElementById('select-switch-pet');
        if (switchSelect) {
            const catalog = window.SKINS_CATALOG || [];
            switchSelect.innerHTML = catalog.map(s => `<option value="${s.id}">${s.icon || '🐾'} ${s.name}</option>`).join('');
            switchSelect.value = student.pet?.currentSkin || 'default_cat';
        }

        const petStage = document.getElementById('single-student-pet');
        petStage.innerHTML = window.PetRenderer.renderSvg(student.pet?.currentSkin, [], student.pet?.colorHue, 100, { level: lv, isCracked: Boolean(student.pet?.isCracked) });

        const freezeBtn = document.getElementById('btn-toggle-freeze');
        freezeBtn.textContent = student.status === 'frozen' ? '▶️ 恢复账号' : '⏸️ 暂停账号';

        const unlockRow = document.getElementById('single-student-unlock-row');
        const unlockText = document.getElementById('single-student-unlock-text');
        if (unlockRow && unlockText) {
            if (student.homeworkUnlock) {
                unlockRow.style.display = 'block';
                const label = student.homeworkUnlock.level === 'excellent' ? '🌟 作业优秀（已解锁自由活动）' : '✅ 作业合格（已解锁自由活动）';
                unlockText.textContent = label;
            } else {
                unlockRow.style.display = 'none';
            }
        }

        this.openModal('modal-single-student');
    }

    async revokeSingleHomeworkUnlock() {
        if (!this.currentActiveStudent) return;
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/homework-unlock/revoke', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId: this.currentActiveStudent.id })
        });
        if (ok && data.success) {
            this.currentActiveStudent.homeworkUnlock = null;
            this.closeModal('modal-single-student');
            this.renderGrid();
            this.showToast(`已收回 ${this.currentActiveStudent.displayName} 的作业解锁权限`);
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '收回作业解锁失败，请重试', 'error');
        }
    }

    async revokeAllHomeworkUnlocks() {
        if (!confirm('确定收回全班通过作业检查解锁的个人自由活动权限吗？')) return;
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/homework-unlock/revoke', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ all: true })
        });
        if (ok && data.success) {
            this.students.forEach(s => { s.homeworkUnlock = null; });
            this.renderGrid();
            this.setTicker(`🔒 已收回全班作业个人自由活动权限（涉及 ${data.clearedCount || 0} 人）`);
            this.showToast(`已收回全班作业解锁权限（${data.clearedCount || 0} 人）`);
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '一键收回作业解锁失败，请重试', 'error');
        }
    }

    async saveStudentName() {
        if (!this.currentActiveStudent) return;
        const newName = document.getElementById('input-edit-name').value;
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/student/update-name', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId: this.currentActiveStudent.id, displayName: newName })
        });
        if (ok && data.success) {
            this.currentActiveStudent.displayName = data.student.displayName;
            this.closeModal('modal-single-student');
            this.renderGrid();
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '修改姓名失败，请重试', 'error');
        }
    }

    async switchStudentPet() {
        if (!this.currentActiveStudent) return;
        const switchSelect = document.getElementById('select-switch-pet');
        const skinId = switchSelect ? switchSelect.value : '';
        if (!skinId) return;
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/student/switch-pet', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId: this.currentActiveStudent.id, skinId })
        });
        if (ok && data.success) {
            const idx = this.students.findIndex(s => s.id === this.currentActiveStudent.id);
            if (idx !== -1) this.students[idx] = data.student;
            this.currentActiveStudent = data.student;
            this.renderGrid();
            this.openSingleStudentModal(data.student.id);
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '更换宠物失败，请重试', 'error');
        }
    }

    async resetPassword() {
        if (!this.currentActiveStudent) return;
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/student/reset-pwd', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId: this.currentActiveStudent.id, newPassword: '123' })
        });
        if (ok && data.success) {
            alert(`已将密码重置为 123`);
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '重置密码失败，请重试', 'error');
        }
    }

    async toggleFreeze() {
        if (!this.currentActiveStudent) return;
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/student/toggle-freeze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId: this.currentActiveStudent.id })
        });
        if (ok && data.success) {
            this.currentActiveStudent.status = data.status;
            this.closeModal('modal-single-student');
            this.renderGrid();
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '冻结状态变更失败，请重试', 'error');
        }
    }

    // ── 名单导入 ──────────────────────────────────────────────
    openRosterModal() {
        this.openModal('modal-roster');
    }

    async submitRosterImport() {
        const text = document.getElementById('textarea-roster').value;
        const resetAll = document.getElementById('checkbox-reset-all').checked;

        if (!text.trim()) {
            alert('请在文本框中粘贴学生姓名');
            return;
        }

        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/batch-create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rosterText: text, resetAll })
        });
        if (ok && data.success) {
            alert(`名单导入成功，班级现有 ${data.total} 名学生！`);
            this.closeModal('modal-roster');
            await this.fetchData();
            this.renderGrid();
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '导入失败，请重试', 'error');
        }
    }

    // ── 日志查看与资产追缴 ─────────────────────────────────────
    async openLogsModal() {
        this.openModal('modal-logs');
        this.selectedAuditLogIds = new Set();

        const studentSelect = document.getElementById('audit-filter-student');
        if (studentSelect && Array.isArray(this.students)) {
            const currentVal = studentSelect.value;
            let opts = '<option value="">全部学生</option>';
            this.students.forEach(s => {
                opts += `<option value="${s.id}">${this.escapeHtml(s.displayName)}</option>`;
            });
            studentSelect.innerHTML = opts;
            studentSelect.value = currentVal || '';
        }

        await this.loadAuditLogs();
    }

    updateAuditSelectedCount() {
        const el = document.getElementById('audit-selected-count');
        if (el) el.textContent = String(this.selectedAuditLogIds ? this.selectedAuditLogIds.size : 0);
    }

    toggleAuditLogSelect(logId, checked) {
        if (!this.selectedAuditLogIds) this.selectedAuditLogIds = new Set();
        if (checked) {
            this.selectedAuditLogIds.add(logId);
        } else {
            this.selectedAuditLogIds.delete(logId);
        }
        this.updateAuditSelectedCount();
    }

    toggleSelectAllRecoverable() {
        const boxes = document.querySelectorAll('.audit-log-checkbox');
        if (!boxes.length) return;
        const allChecked = Array.from(boxes).every(cb => cb.checked);
        if (!this.selectedAuditLogIds) this.selectedAuditLogIds = new Set();
        boxes.forEach(cb => {
            cb.checked = !allChecked;
            if (!allChecked) {
                this.selectedAuditLogIds.add(cb.dataset.logId);
            } else {
                this.selectedAuditLogIds.delete(cb.dataset.logId);
            }
        });
        this.updateAuditSelectedCount();
    }

    populateAuditMonthOptions(months = []) {
        const select = document.getElementById('audit-filter-month');
        if (!select) return;
        const prevVal = select.value || 'recent';
        const options = ['<option value="recent">近期记录（主日志）</option>'];
        for (const m of (months || [])) {
            const safeM = this.escapeHtml(m);
            options.push(`<option value="${safeM}">${safeM} 归档</option>`);
        }
        options.push('<option value="all">全部历史</option>');
        select.innerHTML = options.join('');
        const exists = Array.from(select.options).some(opt => opt.value === prevVal);
        select.value = exists ? prevVal : 'recent';
    }

    populateAuditDeviceOptions(deviceSummary = {}) {
        const select = document.getElementById('audit-filter-device');
        if (!select) return;
        const prevVal = select.value || '';
        const devices = Array.isArray(deviceSummary.devices) ? deviceSummary.devices : [];
        const noDeviceCount = Number(deviceSummary.noDeviceCount) || 0;
        const multiDeviceCount = Number(deviceSummary.multiDeviceCount) || 0;
        const multiLogTotal = Number(deviceSummary.multiLogTotal) || 0;

        const options = ['<option value="">全部设备码</option>'];
        if (multiDeviceCount > 0) {
            options.push(`<option value="__multi_student__">多人共用设备 (${multiDeviceCount}台·${multiLogTotal}条)</option>`);
        }
        for (const dev of devices) {
            const label = `${dev.shortId} (${dev.studentCount}人·${dev.logCount}条)${dev.isMultiStudent ? ' [同机多号]' : ''}`;
            options.push(`<option value="${this.escapeHtml(dev.deviceId)}">${this.escapeHtml(label)}</option>`);
        }
        if (noDeviceCount > 0) {
            options.push(`<option value="__no_device__">无设备码 (${noDeviceCount}条)</option>`);
        }
        select.innerHTML = options.join('');
        const exists = Array.from(select.options).some(opt => opt.value === prevVal);
        select.value = exists ? prevVal : '';
    }

    toggleAuditDeviceFilter(deviceId) {
        const select = document.getElementById('audit-filter-device');
        if (!select || !deviceId) return;
        select.value = select.value === deviceId ? '' : deviceId;
        this.loadAuditLogs();
    }

    async loadAuditLogs() {
        const container = document.getElementById('logs-container');
        container.innerHTML = '<div>正在读取审计流水...</div>';
        this.selectedAuditLogIds = new Set();
        this.updateAuditSelectedCount();

        const month = document.getElementById('audit-filter-month')?.value || 'recent';
        const studentId = document.getElementById('audit-filter-student')?.value || '';
        const deviceId = document.getElementById('audit-filter-device')?.value || '';
        const type = document.getElementById('audit-filter-type')?.value || 'all';
        const onlyRecoverable = Boolean(document.getElementById('audit-only-recoverable')?.checked);
        const onlySuspicious = Boolean(document.getElementById('audit-only-suspicious')?.checked);

        const params = new URLSearchParams({
            limit: '200',
            month,
            type,
            onlyRecoverable: String(onlyRecoverable),
            onlySuspicious: String(onlySuspicious)
        });
        if (studentId) params.set('studentId', studentId);
        if (deviceId) params.set('deviceId', deviceId);

        const { ok, authExpired, networkError, data } = await this.apiFetch(`/api/teacher/audit-logs?${params.toString()}`, { silentError: true });
        if (!ok || !data.success) {
            if (!authExpired) {
                container.innerHTML = `<div style="color:var(--danger);">${this.escapeHtml(data?.message || (networkError ? '网络异常，读取失败' : '读取失败'))}</div>`;
            }
            return;
        }
        this.populateAuditMonthOptions(data.availableMonths || []);
        this.populateAuditDeviceOptions(data.deviceSummary || {});

        const logs = data.logs || [];

        if (logs.length === 0) {
            container.innerHTML = '<div style="color:var(--text-muted); text-align:center; padding:24px;">暂无符合条件的日志记录</div>';
            return;
        }

        const activeDeviceFilter = document.getElementById('audit-filter-device')?.value || '';
        let html = '';
        logs.forEach(l => {
            const safeId = this.escapeHtml(l.id);
            const safeTime = this.escapeHtml(l.time);
            const safeDate = l.fullTime ? this.escapeHtml(l.fullTime.slice(5, 10)) : '';
            const safeDetail = this.escapeHtml(l.detail);
            const safeOperator = this.escapeHtml(l.operator || '系统');
            const safeIp = l.ip ? this.escapeHtml(l.ip) : '';
            const rawDeviceId = String(l.deviceId || '').trim();
            const safeDeviceId = this.escapeHtml(rawDeviceId);
            const shortDeviceId = rawDeviceId ? this.escapeHtml(l.shortDeviceId || rawDeviceId.slice(0, 6).toUpperCase()) : '';
            const isHighFreq = Boolean(l.isHighFreq ?? l.isSuspicious);
            const isMultiDevice = Boolean(l.isMultiDevice);

            const rowBorder = isHighFreq && !l.reverted
                ? '#FCA5A5'
                : (isMultiDevice && !l.reverted
                    ? '#FCD34D'
                    : (l.reverted ? '#E2E8F0' : 'var(--border-card)'));
            const rowBg = isHighFreq && !l.reverted
                ? '#FEF2F2'
                : (isMultiDevice && !l.reverted
                    ? '#FFFBEB'
                    : (l.reverted ? '#F8FAFC' : '#FFFFFF'));

            const studentNamesTip = Array.isArray(l.deviceStudentNames) && l.deviceStudentNames.length > 0
                ? `：${l.deviceStudentNames.join('、')}`
                : '';
            const deviceTitle = rawDeviceId
                ? `浏览器设备码: ${safeDeviceId}${l.deviceStudentCount ? `（当前范围 ${l.deviceStudentCount} 人${this.escapeHtml(studentNamesTip)}）` : ''}，点击按此设备筛选`
                : '';
            const isDeviceActive = Boolean(rawDeviceId && activeDeviceFilter === rawDeviceId);
            const deviceChip = shortDeviceId
                ? `<button type="button" class="device-filter-chip${isMultiDevice ? ' is-multi' : ''}${isDeviceActive ? ' is-active' : ''}" onclick="window.teacherApp.toggleAuditDeviceFilter('${safeDeviceId}')" title="${deviceTitle}">${shortDeviceId}${isMultiDevice ? ` · ${l.deviceStudentCount}人` : ''}</button>`
                : '';

            const ipBadge = safeIp
                ? `<span style="background:#EFF6FF; color:#1D4ED8; border:1px solid #BFDBFE; padding:1px 6px; border-radius:6px; font-size:11px; font-weight:700; margin-left:6px;">IP:${safeIp}</span>`
                : '';
            const suspBadge = isHighFreq && !l.reverted
                ? `<span style="background:#FEE2E2; color:#B91C1C; padding:1px 6px; border-radius:6px; font-size:11px; font-weight:800; margin-left:6px;">高频异常</span>`
                : '';
            const multiBadge = isMultiDevice && !l.reverted
                ? `<span style="background:#FEF3C7; color:#B45309; border:1px solid #FCD34D; padding:1px 6px; border-radius:6px; font-size:11px; font-weight:800; margin-left:6px;">同机多号</span>`
                : '';

            let actionHtml = `<span style="font-size:11px; font-weight:700; color:var(--text-muted);">${safeOperator}</span>`;
            if (l.reverted) {
                actionHtml = `<span style="font-size:11px; font-weight:700; color:#64748B; background:#E2E8F0; padding:3px 8px; border-radius:6px;">已追缴撤销</span>`;
            } else if (l.recoverable) {
                actionHtml = `
                    <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                        <span style="font-size:11px; font-weight:700; color:var(--text-muted);">${safeOperator}</span>
                        <button class="btn-secondary" style="padding:3px 10px; font-size:11px; color:#DC2626; border-color:#FCA5A5; background:#FFF;" onclick="window.teacherApp.revertSingleAuditLog('${safeId}')">撤销追缴</button>
                    </div>
                `;
            }

            const checkboxHtml = l.recoverable
                ? `<input type="checkbox" class="audit-log-checkbox" data-log-id="${safeId}" onchange="window.teacherApp.toggleAuditLogSelect('${safeId}', this.checked)" style="cursor:pointer; flex-shrink:0;">`
                : `<span style="width:14px; display:inline-block; flex-shrink:0;"></span>`;

            html += `
                <div style="background:${rowBg}; border:1.5px solid ${rowBorder}; padding:9px 12px; border-radius:10px; display:flex; justify-content:space-between; align-items:center; gap:10px;">
                    <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                        ${checkboxHtml}
                        <div style="line-height:1.45; ${l.reverted ? 'text-decoration:line-through; color:#94A3B8;' : ''}">
                            <span style="color:#D97706; font-weight:800; margin-right:6px;">[${safeDate ? safeDate + ' ' : ''}${safeTime}]</span>
                            <span style="font-weight:600;">${safeDetail}</span>
                            ${deviceChip}${ipBadge}${suspBadge}${multiBadge}
                        </div>
                    </div>
                    ${actionHtml}
                </div>
            `;
        });
        container.innerHTML = html;
    }

    async revertSingleAuditLog(logId) {
        if (!confirm('确认撤销该记录并原路追缴资产吗？')) return;
        await this.executeRevertLogs([logId]);
    }

    async batchRevertSelectedLogs() {
        const ids = Array.from(this.selectedAuditLogIds || []);
        if (ids.length === 0) {
            alert('请先勾选需要追缴撤销的消费或互动记录');
            return;
        }
        if (!confirm(`确认批量追缴并撤销选中的 ${ids.length} 条记录吗？`)) return;
        await this.executeRevertLogs(ids);
    }

    async executeRevertLogs(logIds) {
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/logs/revert', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ logIds })
        });
        if (ok && data.success) {
            alert(data.message || '追缴成功');
            await this.loadAuditLogs();
            await this.fetchData();
            this.renderGrid();
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '追缴失败，请重试', 'error');
        }
    }

    // ── 系统设置 ──────────────────────────────────────────────
    openSettingsModal() {
        document.getElementById('settings-class-name').value = this.config.className || '七年级(1)班';
        const adoptSelect = document.getElementById('settings-adoption-mode');
        if (adoptSelect) adoptSelect.value = this.config.adoptionMode || 'choose';
        this.openModal('modal-settings');
    }

    async saveSettings() {
        const className = document.getElementById('settings-class-name').value;
        const newTeacherPassword = document.getElementById('settings-teacher-pwd').value;
        const adoptSelect = document.getElementById('settings-adoption-mode');
        const adoptionMode = adoptSelect ? adoptSelect.value : 'choose';

        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                className,
                adoptionMode,
                newTeacherPassword: newTeacherPassword || undefined
            })
        });
        if (ok && data.success) {
            this.config = data.config;
            this.updateHeaderState();
            this.closeModal('modal-settings');
            alert('设置保存成功');
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '保存设置失败，请重试', 'error');
        }
    }

    // ── 数据备份导出 ──────────────────────────────────────────
    exportData() {
        const link = document.createElement('a');
        link.href = '/api/teacher/export';
        link.download = `xiwo_pet_backup_${Date.now()}.json`;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    // ── 弹窗控制 ──────────────────────────────────────────────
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

    async giveClassBonus(coins = 10) {
        if (!confirm(`确定为全班活跃学生发放「+${coins} 课堂币」的基础专注奖励吗？`)) return;
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/class-bonus', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ coins, reason: '全班守纪与专注基础奖励' })
        });
        if (ok && data.success) {
            this.setTicker(`🌟 已为全班 ${data.count} 位同学发放基础奖励 +${data.coins}💰！`);
            await this.fetchData();
            this.renderGrid();
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '发放失败，请重试', 'error');
        }
    }

    openTeacherLeaderboard(boardId = null) {
        this.openModal('modal-teacher-leaderboard');
        this.loadTeacherLeaderboard(boardId || this.activeTeacherLbBoard || 'honor');
    }

    async loadTeacherLeaderboard(boardId = 'honor') {
        const tabsEl = document.getElementById('teacher-lb-tabs');
        const visEl = document.getElementById('teacher-lb-visibility-controls');
        const descEl = document.getElementById('teacher-lb-desc');
        const listEl = document.getElementById('teacher-lb-list');
        if (!listEl) return;

        listEl.innerHTML = '<div style="text-align:center; padding:26px; color:#64748b;">正在生成荣耀榜单...</div>';

        const { ok, authExpired, networkError, data } = await this.apiFetch(`/api/teacher/leaderboard?board=${encodeURIComponent(boardId)}`, { silentError: true });
        if (!ok || !data.success) {
            if (!authExpired) {
                listEl.innerHTML = `<div style="text-align:center; padding:26px; color:#DC2626;">${this.escapeHtml(data?.message || (networkError ? '网络异常，加载排行榜失败' : '加载排行榜失败'))}</div>`;
            }
            return;
        }

        const activeId = data.board?.id || 'honor';
        this.activeTeacherLbBoard = activeId;
        this.teacherVisibleBoards = Array.isArray(data.visibleBoards) ? data.visibleBoards : ['honor', 'darkhorse', 'collection', 'popularity'];

        const allTypes = window.LEADERBOARD_TYPES || [];
        if (tabsEl) {
            tabsEl.innerHTML = allTypes.map(t =>
                `<button class="lb-tab-btn ${t.id === activeId ? 'active' : ''}" onclick="window.teacherApp.loadTeacherLeaderboard('${t.id}')">${t.icon} ${t.name}</button>`
            ).join('');
        }

        if (visEl) {
            visEl.innerHTML = allTypes.map(t => {
                const checked = this.teacherVisibleBoards.includes(t.id) ? 'checked' : '';
                return `
                    <label style="display:inline-flex; align-items:center; gap:4px; cursor:pointer; font-weight:700; color:#1E293B;">
                        <input type="checkbox" ${checked} onchange="window.teacherApp.toggleBoardVisibility('${t.id}', this.checked)">
                        ${t.icon} ${t.name}
                    </label>
                `;
            }).join('');
        }

        if (descEl && data.board) {
            const extra = data.gradeInfo
                ? `<span>同年级共 ${data.gradeInfo.classCount} 个班参与排行</span>`
                : (activeId === 'darkhorse' ? `<span>当前冲刺周期：${data.currentPeriodKey}</span>` : '');
            descEl.innerHTML = `<span>${data.board.icon} ${data.board.desc}（展示前 10 名）</span>${extra}`;
        }

        const topList = Array.isArray(data.topList) ? data.topList : [];
        if (topList.length === 0) {
            listEl.innerHTML = '<div style="text-align:center; padding:30px; color:#64748b;">暂无上榜数据</div>';
            return;
        }

        listEl.innerHTML = topList.map(row => {
            const pet = row.pet || {};
            const scene = this.resolvePetScene(pet);
            const frameId = pet.currentFrame || 'default_wood';
            const titleCfg = (window.TITLES_CATALOG || []).find(t => t.id === pet.currentTitle);
            const titleHtml = titleCfg
                ? `<span class="title-badge ${titleCfg.style || 'cozy'}">${titleCfg.icon} ${titleCfg.name}</span>`
                : '';
            const rankHtml = row.rankInfo
                ? `<span class="rank-badge" style="background:${row.rankInfo.bg}; color:${row.rankInfo.color};">${row.rankInfo.icon} ${row.rankInfo.name}</span>`
                : '';
            const ribbonsHtml = Array.isArray(row.honorBadges) && row.honorBadges.length > 0
                ? row.honorBadges.slice(0, 2).map(b => `<span class="honor-ribbon top-${b.rank}">${b.label}</span>`).join('')
                : '';
            const classTag = row.className ? `<span style="font-size:11px; color:#64748B;">[${row.className}]</span>` : '';
            const topClass = row.rank <= 3 ? `lb-top-${row.rank}` : '';

            return `
                <div class="lb-row frame-${frameId} ${topClass}">
                    <div class="lb-rank-num">${row.rank <= 3 ? ['🥇', '🥈', '🥉'][row.rank - 1] : row.rank}</div>
                    <div class="lb-avatar-mini" style="background-image: url('${scene.bgUrl}');">
                        ${window.PetRenderer.renderSvg(pet.currentSkin, pet.accessories, pet.colorHue, 40, this.getPetRenderOptions(pet, { level: pet.level || 1 }))}
                    </div>
                    <div class="lb-info">
                        <div class="lb-name-line">
                            <span class="card-name" style="max-width:none;">${row.displayName}</span>
                            ${classTag}
                            ${rankHtml}
                            ${titleHtml}
                        </div>
                        <div style="display:flex; align-items:center; flex-wrap:wrap; gap:4px;">
                            <span class="card-no" style="font-size:11px;">Lv.${pet.level || 0}</span>
                            ${ribbonsHtml}
                        </div>
                    </div>
                    <div class="lb-score-val">${row.score}<div style="font-size:10px; font-weight:700; opacity:0.8;">${data.board?.unit || '分'}</div></div>
                </div>
            `;
        }).join('');
    }

    async toggleBoardVisibility(boardId, checked) {
        const current = new Set(this.teacherVisibleBoards || []);
        if (checked) current.add(boardId);
        else current.delete(boardId);
        const nextList = Array.from(current);

        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/leaderboard/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ visibleBoards: nextList })
        });
        if (ok && data.success) {
            this.teacherVisibleBoards = data.visibleBoards;
            this.setTicker(`已更新学生端可见榜单（共 ${data.visibleBoards.length} 个开放）`);
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '更新榜单可见配置失败', 'error');
        }
    }

    async resetDarkhorseBoard() {
        if (!confirm('确定立即重置「黑马进步榜」吗？重置后将从现在起重新统计本节课/本轮新增积分！')) return;
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/leaderboard/reset-darkhorse', { method: 'POST' });
        if (ok && data.success) {
            this.setTicker('🔄 已开启新一轮「黑马进步榜」冲刺！');
            await this.fetchData();
            this.renderGrid();
            this.loadTeacherLeaderboard('darkhorse');
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '重置黑马榜失败，请重试', 'error');
        }
    }

    // ── 密码重置聚合审批 ──────────────────────────────────────────
    applyPwdResetQueueState(data) {
        const next = {
            requests: Array.isArray(data?.requests) ? data.requests : [],
            trustedCount: Number(data?.trustedCount) || 0,
            reviewCount: Number(data?.reviewCount) || 0,
            totalCount: Number(data?.totalCount) || 0
        };
        this.pwdResetQueue = next;
        this.updatePwdResetBadge();

        const modal = document.getElementById('modal-pwd-reset-requests');
        if (modal && modal.classList.contains('active')) {
            this.renderPwdResetModal();
        }
    }

    updatePwdResetBadge() {
        const total = this.pwdResetQueue?.totalCount || 0;
        const badge = document.getElementById('pwd-reset-badge');
        const btn = document.getElementById('btn-pwd-reset-queue');
        if (badge) {
            badge.textContent = String(total);
            badge.style.display = total > 0 ? 'inline-flex' : 'none';
        }
        if (btn) {
            btn.classList.toggle('has-pending', total > 0);
        }
        this.updateTitleAlertState();
    }

    initApprovalAlerts() {
        this.updateNotifyButtonState();
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
            document.addEventListener('click', () => {
                if (this.notifyEnabled && Notification.permission === 'default') {
                    this.requestNotificationPermission(true);
                }
            }, { once: true });
        }
    }

    updateNotifyButtonState() {
        const btn = document.getElementById('btn-notify-toggle');
        const iconEl = document.getElementById('notify-toggle-icon');
        const textEl = document.getElementById('notify-toggle-text');
        if (!btn || !iconEl || !textEl) return;

        const supported = typeof window !== 'undefined' && 'Notification' in window;
        const perm = supported ? Notification.permission : 'unsupported';

        btn.classList.remove('is-notify-on', 'is-notify-off');

        if (!supported) {
            iconEl.textContent = '🔕';
            textEl.textContent = '不支持提醒';
            btn.classList.add('is-notify-off');
            btn.title = '当前浏览器不支持系统桌面通知，仍会保留标签页标题闪烁提醒';
            return;
        }

        if (perm === 'denied') {
            iconEl.textContent = '🔕';
            textEl.textContent = '提醒被拦截';
            btn.classList.add('is-notify-off');
            btn.title = '浏览器已拦截通知权限，请在地址栏左侧网站设置中允许“通知”';
            return;
        }

        if (perm === 'granted' && this.notifyEnabled) {
            iconEl.textContent = '🔔';
            textEl.textContent = '提醒已开';
            btn.classList.add('is-notify-on');
            btn.title = '桌面审批提醒已开启，点击可发送测试通知或暂停提醒';
            return;
        }

        if (perm === 'granted' && !this.notifyEnabled) {
            iconEl.textContent = '🔕';
            textEl.textContent = '提醒已暂停';
            btn.classList.add('is-notify-off');
            btn.title = '点击重新开启桌面审批提醒';
            return;
        }

        iconEl.textContent = '🔔';
        textEl.textContent = '开启提醒';
        btn.title = '点击授权浏览器系统桌面通知';
    }

    async requestNotificationPermission(silent = false) {
        if (typeof window === 'undefined' || !('Notification' in window)) {
            if (!silent) this.showToast('当前浏览器不支持系统桌面通知', 'error');
            this.updateNotifyButtonState();
            return 'unsupported';
        }
        try {
            const result = await Notification.requestPermission();
            this.updateNotifyButtonState();
            if (result === 'granted' && !silent) {
                this.notifyEnabled = true;
                localStorage.setItem('xiwo_teacher_notify_enabled', 'true');
                this.updateNotifyButtonState();
                this.sendDesktopNotification(
                    '西沃智慧宠物 · 提醒已开启',
                    '有新的学生密码重置或装扮审批时，将在桌面右下角通知你。',
                    'xiwo-pet-notify-test',
                    () => window.focus()
                );
                this.showToast('浏览器桌面提醒已开启');
            } else if (result === 'denied' && !silent) {
                this.showToast('通知权限被拒绝，请在浏览器地址栏左侧网站设置中允许通知', 'error');
            }
            return result;
        } catch (err) {
            console.warn('[TeacherApp] 请求通知权限失败:', err);
            return 'default';
        }
    }

    async handleNotifyButtonClick() {
        if (typeof window === 'undefined' || !('Notification' in window)) {
            this.showToast('当前浏览器不支持系统桌面通知，将使用标签页标题闪烁提醒', 'error');
            return;
        }
        const perm = Notification.permission;
        if (perm === 'default') {
            await this.requestNotificationPermission(false);
            return;
        }
        if (perm === 'denied') {
            this.showToast('浏览器已拦截通知，请点击地址栏左侧图标，将“通知”改为“允许”', 'error');
            return;
        }
        // perm === 'granted'
        this.notifyEnabled = !this.notifyEnabled;
        localStorage.setItem('xiwo_teacher_notify_enabled', this.notifyEnabled ? 'true' : 'false');
        this.updateNotifyButtonState();
        if (this.notifyEnabled) {
            this.sendDesktopNotification(
                '西沃智慧宠物 · 提醒已开启',
                '有新的审批申请时，将在桌面通知你。',
                'xiwo-pet-notify-test',
                () => window.focus()
            );
            this.showToast('桌面审批提醒已开启');
        } else {
            this.showToast('已暂停桌面弹窗提醒（标签页标题仍会闪烁）');
        }
    }

    sendDesktopNotification(title, body, tag, onClick) {
        if (!this.notifyEnabled) return false;
        if (typeof window === 'undefined' || !('Notification' in window)) return false;
        if (Notification.permission !== 'granted') return false;

        try {
            const notification = new Notification(title, {
                body,
                tag,
                renotify: true,
                requireInteraction: false
            });
            notification.onclick = () => {
                try {
                    window.focus();
                    if (typeof onClick === 'function') onClick();
                } finally {
                    notification.close();
                }
            };
            setTimeout(() => {
                try { notification.close(); } catch (_) {}
            }, 8000);
            return true;
        } catch (err) {
            console.warn('[TeacherApp] 发送系统通知失败:', err);
            return false;
        }
    }

    notifyNewApproval({ kind, count, latestName = '' }) {
        const isPageInBackground = document.hidden || !document.hasFocus();
        if (isPageInBackground) {
            if (kind === 'pwd_reset') {
                const who = latestName ? `${latestName} 等 ` : '';
                this.sendDesktopNotification(
                    '电子宠物 · 新的密码重置审批',
                    `${who}当前共有 ${count} 条密码重置申请待处理，点击前往审批。`,
                    'xiwo-pet-pwd-reset',
                    () => this.openPwdResetModal()
                );
            } else if (kind === 'outfit') {
                const detail = latestName
                    ? `学生提交了新装扮「${latestName}」，当前共 ${count} 个待审核。`
                    : `当前有 ${count} 个学生装扮待审核，点击前往处理。`;
                this.sendDesktopNotification(
                    '电子宠物 · 新的装扮审核',
                    detail,
                    'xiwo-pet-outfit-review',
                    () => this.openOutfitReviewModal()
                );
            }
        }
        this.updateTitleAlertState();
    }

    stopTitleFlashing() {
        if (this.titleFlashTimer) {
            clearInterval(this.titleFlashTimer);
            this.titleFlashTimer = null;
        }
        this.titleFlashFlag = false;
    }

    updateTitleAlertState() {
        const pwdCount = this.pwdResetQueue?.totalCount || 0;
        const outfitCount = this.pendingOutfitsCount || 0;
        const totalPending = pwdCount + outfitCount;

        if (totalPending <= 0) {
            this.stopTitleFlashing();
            document.title = this.basePageTitle;
            return;
        }

        const isBackground = document.hidden || !document.hasFocus();
        if (!isBackground) {
            this.stopTitleFlashing();
            document.title = `(${totalPending}条待审批) ${this.basePageTitle}`;
            return;
        }

        if (!this.titleFlashTimer) {
            const applyFlash = () => {
                const latestTotal = (this.pwdResetQueue?.totalCount || 0) + (this.pendingOutfitsCount || 0);
                if (latestTotal <= 0) {
                    this.stopTitleFlashing();
                    document.title = this.basePageTitle;
                    return;
                }
                this.titleFlashFlag = !this.titleFlashFlag;
                document.title = this.titleFlashFlag
                    ? `🔴【待审批(${latestTotal})】${this.basePageTitle}`
                    : `⚠️【请及时处理】${this.basePageTitle}`;
            };
            applyFlash();
            this.titleFlashTimer = setInterval(applyFlash, 800);
        }
    }

    async fetchPwdResetQueue() {
        const { ok, data } = await this.apiFetch('/api/teacher/pwd-reset-requests', { silentError: true });
        if (ok && data?.success) {
            this.applyPwdResetQueueState(data);
        }
    }

    async openPwdResetModal() {
        await this.fetchPwdResetQueue();
        this.renderPwdResetModal();
        const modal = document.getElementById('modal-pwd-reset-requests');
        if (modal) modal.classList.add('active');
    }

    renderPwdResetModal() {
        const body = document.getElementById('pwd-reset-modal-body');
        if (!body) return;
        const list = this.pwdResetQueue?.requests || [];
        if (list.length === 0) {
            body.innerHTML = '<div style="text-align:center; color:var(--text-muted); padding:28px;">暂无待审批的密码重置申请</div>';
            return;
        }

        const renderRow = (item) => {
            const safeName = this.escapeHtml(item.displayName || item.username || '');
            const shortDev = item.shortDeviceId ? this.escapeHtml(item.shortDeviceId) : '无设备码';
            const ipText = item.ip ? this.escapeHtml(item.ip) : '未知IP';
            const timeText = item.requestedAt ? new Date(item.requestedAt).toLocaleTimeString('zh-CN', { hour12: false }) : '';

            const tagClass='is-unbound';
            const seatLabel = item.isTrusted ? '常用机位记录' : item.shortDeviceId ? '机位记录仅供参考' : '暂无机位记录';
            const approveLabel = '批准设密';
            return `
                <div class="pwd-reset-item">
                    <div class="pwd-reset-info">
                        <div class="pwd-reset-name">
                            <span>${safeName}</span>
                            <span class="pwd-reset-tag ${tagClass}">${this.escapeHtml(seatLabel)}</span>
                        </div>
                        <div class="pwd-reset-meta">机器码 ${shortDev} · IP ${ipText} · ${timeText}</div>
                    </div>
                    <div class="pwd-reset-actions">
                        <button class="score-btn btn-plus" style="padding:6px 12px; font-size:12px;" onclick="window.teacherApp.approvePwdReset(${Number(item.studentId)})">${approveLabel}</button>
                        <button class="score-btn btn-minus" style="padding:6px 12px; font-size:12px;" onclick="window.teacherApp.rejectPwdReset(${Number(item.studentId)})">拒绝</button>
                    </div>
                </div>
            `;
        };

        body.innerHTML = '<div class="pwd-reset-section"><div class="pwd-reset-section-head"><span>核对学生后批准，机位只作记录</span><button type="button" class="score-btn btn-plus" id="btn-approve-listed-resets">一键批准</button></div><div class="pwd-reset-list">' + list.map(renderRow).join('') + '</div></div>';
        const bulkButton = body.querySelector('#btn-approve-listed-resets');
        const studentIds = list.map(item => Number(item.studentId));
        if (bulkButton) {
            bulkButton.disabled = Boolean(this.pwdBulkApproving);
            bulkButton.addEventListener('click', () => this.approveListedPwdResets(studentIds, bulkButton));
        }
    }

    async approveListedPwdResets(studentIds, button) {
        const ids = [...new Set(studentIds)].filter(id => Number.isSafeInteger(id) && id > 0);
        if (this.pwdBulkApproving || button.disabled || !ids.length ||
            !window.confirm('已核对这 ' + ids.length + ' 位学生本人？')) return;
        this.pwdBulkApproving = true;
        button.disabled = true;
        let succeeded = 0;
        let completed = 0;
        try {
            for (const studentId of ids) {
                let reply;
                try {
                    reply = await this.apiFetch('/api/teacher/pwd-reset-requests/approve', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId })
                    });
                } catch {
                    break;
                }
                if (reply.authExpired || reply.networkError) break;
                completed++;
                if (reply.ok && reply.data?.success) succeeded++;
            }
        } finally {
            try { await this.fetchPwdResetQueue(); } catch {}
            this.pwdBulkApproving = false;
            button.disabled = false;
            this.renderPwdResetModal();
        }
        this.showToast('已确认批准 ' + succeeded + '/' + ids.length + ' 条' +
            (completed < ids.length ? '，有未确认的申请，请刷新核对' : ''),
            succeeded === ids.length ? 'success' : 'info');
    }

    async approvePwdReset(studentId) {
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/pwd-reset-requests/approve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId })
        });
        if (ok && data?.success) {
            this.applyPwdResetQueueState(data);
            this.showToast(data.message || '已批准重置', 'success');
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '操作失败', 'error');
        }
    }

    async approveAllTrustedPwdResets() {
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/pwd-reset-requests/approve-trusted', {
            method: 'POST'
        });
        if (ok && data?.success) {
            this.applyPwdResetQueueState(data);
            this.showToast(data.message || '已一键批准可信申请', 'success');
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '批量批准失败', 'error');
        }
    }

    async rejectPwdReset(studentId) {
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/pwd-reset-requests/reject', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId })
        });
        if (ok && data?.success) {
            this.applyPwdResetQueueState(data);
            this.showToast(data.message || '已拒绝申请', 'info');
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '操作失败', 'error');
        }
    }

    async rejectAllUntrustedPwdResets() {
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/pwd-reset-requests/reject-untrusted', {
            method: 'POST'
        });
        if (ok && data?.success) {
            this.applyPwdResetQueueState(data);
            this.showToast(data.message || '已拒绝异常申请', 'info');
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '批量拒绝失败', 'error');
        }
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

window.teacherApp = new TeacherApp();
