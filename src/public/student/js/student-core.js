// 学生端核心控制逻辑：认证、状态同步、WebSocket、弹窗与基础交互
class StudentApp {
    constructor() {
        this.student = null;
        this.permissions = {};
        this.personalUnlock = null;
        this.config = { className: '班级', adoptionMode: 'choose' };
        this.classmates = [];
        this.ws = null;

        // 装扮与捏脸工坊临时状态
        this.editorTemp = {
            accessories: [],
            colorHue: 0,
            skinId: 'default_cat',
            activeTab: 'face'
        };

        // 庭院内宠物漫步坐标与定时器
        this.petPos = { x: 52, y: 68 };
        this.walkTimeout = null;
        this.roamInterval = null;

        // 串门状态
        this.visitingHost = null;

        // 装扮保存与 Mind+ 导出状态
        this.hasSavedOutfit = false;
        this.lastOutfitName = '';

        this.countdownTimer = null;
        this.actionCooldownUntil = 0;
        this.actionCooldownTimer = null;
        this.remainingSeconds = null;
        this.homeworkState = null;
        this.hasWsConnectedOnce = false;
        this.wsDisconnected = false;
        this.wsReconnectTimer = null;

        this.init();
    }

    async init() {
        await this.checkAuth();
        this.initWebSocket();
        this.bindEvents();
        this.startAutonomousRoaming();
    }

    // ── 会话检查与个人档案拉取 ────────────────────────────────

    async checkAuth() {
        try {
            const res = await fetch('/api/auth/current');
            const data = await res.json();
            if (!data.loggedIn || data.role !== 'student') {
                window.location.replace('/student/login.html');
                return;
            }
            this.applyStudentUpdate(data.student);
            this.mustChangePassword = Boolean(data.mustChangePassword);
            await this.fetchMe();
            if (this.mustChangePassword) {
                this.openPasswordModal(true);
            }
        } catch (err) {
            window.location.replace('/student/login.html');
        }
    }

    getLocalDateKey() {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    applyStudentUpdate(nextStudent) {
        if (!nextStudent) return;
        const prev = this.student || {};
        const merged = {
            ...prev,
            ...nextStudent,
            pet: nextStudent.pet ? { ...(prev.pet || {}), ...nextStudent.pet } : prev.pet
        };
        if (typeof nextStudent.checkedInToday === 'boolean') {
            merged.checkedInToday = nextStudent.checkedInToday;
        } else {
            merged.checkedInToday = Boolean(merged.pet?.lastCheckinDate && merged.pet.lastCheckinDate === this.getLocalDateKey());
        }
        this.student = merged;
    }

    async fetchMe() {
        try {
            const res = await fetch('/api/student/me');
            const data = await res.json();
            if (data.success) {
                this.applyStudentUpdate(data.student);
                this.permissions = data.permissions || {};
                this.personalUnlock = data.personalUnlock || data.student?.personalUnlock || null;
                this.homeworkState = data.homeworkState || null;
                if (data.config) this.config = data.config;
                this.updateUi();
                this.notifyMilestoneUnlocks(data.newlyUnlocked);
            }
        } catch (e) {
            console.error('获取个人档案失败', e);
        }
    }

    notifyMilestoneUnlocks(newlyUnlocked) {
        if (!Array.isArray(newlyUnlocked) || newlyUnlocked.length === 0) return;
        const names = newlyUnlocked.map(x => `${x.icon || '🎁'} ${x.name}`).join('、');
        this.playAudioReward();
        this.triggerBubble(`🏆 达成里程碑！免费解锁新装扮：${names}`);
    }

    getSkinConfig(skinId) {
        return (window.SKINS_CATALOG || []).find(s => s.id === skinId) || window.SKINS_CATALOG[0];
    }

    getBackgroundConfig(bgId) {
        if (!bgId) return null;
        return (window.BACKGROUNDS_CATALOG || []).find(b => b.id === bgId) || null;
    }

    getFrameConfig(frameId) {
        const list = window.FRAMES_CATALOG || [];
        return list.find(f => f.id === frameId) || list[0] || { id: 'default_wood', name: '原木基础框', style: 'cozy', icon: '🪵' };
    }

    getTitleConfig(titleId) {
        if (!titleId) return null;
        return (window.TITLES_CATALOG || []).find(t => t.id === titleId) || null;
    }

    resolvePetScene(pet = {}) {
        const skinCfg = this.getSkinConfig(pet.currentSkin || 'default_cat');
        const customBg = this.getBackgroundConfig(pet.currentBackground);
        if (customBg) {
            return {
                bgUrl: customBg.bgUrl,
                sceneName: customBg.name,
                icon: customBg.icon || '🏡',
                isCustom: true,
                bgId: customBg.id
            };
        }
        return {
            bgUrl: skinCfg.sceneBg,
            sceneName: skinCfg.sceneName,
            icon: '🏡',
            isCustom: false,
            bgId: null
        };
    }

    getSkinStageName(skinCfg, level = 1) {
        if (skinCfg && Array.isArray(skinCfg.stages) && skinCfg.stages.length >= 3) {
            const idx = level >= 7 ? 2 : (level >= 4 ? 1 : 0);
            return skinCfg.stages[idx] || skinCfg.name;
        }
        return skinCfg ? skinCfg.name : '伙伴';
    }

    getEvoStageLabel(level = 1) {
        const lv = Number(level);
        if (lv <= 0) return '待孵化蛋 🥚';
        if (lv >= 10) return '满级神话 👑';
        if (lv >= 7) return '觉醒期 ✨';
        if (lv >= 4) return '成长期 🌟';
        return '幼年期 🌱';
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

    renderYardDecor(containerId, yardDecor) {
        const el = document.getElementById(containerId);
        if (!el || !window.PetRenderer?.renderYardDecorHtml) return;
        el.innerHTML = window.PetRenderer.renderYardDecorHtml(yardDecor || {});
    }

    // ── 界面与庭院状态渲染 ────────────────────────────────────

    updateUi() {
        if (!this.student) return;

        const pet = this.student.pet || {};
        const level = pet.level !== undefined && pet.level !== null ? Number(pet.level) : 1;
        const currentSkinCfg = this.getSkinConfig(pet.currentSkin || 'default_cat');
        const sceneInfo = this.resolvePetScene(pet);
        const stageName = level <= 0 ? `${currentSkinCfg.name}（孵化中）` : this.getSkinStageName(currentSkinCfg, level);

        // 顶部个人信息与物种图标
        document.getElementById('user-display-name').textContent = this.student.displayName;
        document.getElementById('user-sub-info').textContent = `学号: ${this.student.username} · ${stageName} (${sceneInfo.sceneName})`;
        const titleEl = document.getElementById('user-title-badge');
        const titleCfg = this.getTitleConfig(pet.currentTitle);
        if (titleEl) {
            if (titleCfg) {
                titleEl.textContent = `${titleCfg.icon} ${titleCfg.name}`;
                titleEl.className = `title-badge ${titleCfg.style || 'cozy'}`;
                titleEl.style.display = 'inline-flex';
            } else {
                titleEl.style.display = 'none';
            }
        }
        const rankEl = document.getElementById('user-rank-badge');
        if (rankEl && this.student.rankInfo) {
            const rk = this.student.rankInfo;
            rankEl.textContent = `${rk.icon} ${rk.name}`;
            rankEl.style.background = rk.bg || '#FEF3C7';
            rankEl.style.color = rk.color || '#92400E';
            rankEl.style.display = 'inline-flex';
        }
        const checkinBtn = document.getElementById('btn-daily-checkin');
        if (checkinBtn) {
            const checkedIn = Boolean(this.student.checkedInToday);
            checkinBtn.disabled = checkedIn;
            checkinBtn.textContent = checkedIn ? '✓ 今日已签到' : '📅 签到(+10💰)';
        }
        const lbBtn = document.getElementById('btn-action-leaderboard');
        if (lbBtn) {
            const visibleBoards = Array.isArray(this.config?.visibleBoards)
                ? this.config.visibleBoards
                : ['honor', 'darkhorse', 'collection', 'popularity'];
            lbBtn.style.display = visibleBoards.length > 0 ? 'inline-flex' : 'none';
        }
        const navIcon = document.getElementById('nav-species-icon');
        if (navIcon) navIcon.textContent = level <= 0 ? '🥚' : (currentSkinCfg.icon || '🐾');

        // 课堂币、等级与进化阶段
        document.getElementById('stat-coins').textContent = pet.coins || 0;
        document.getElementById('stat-level').textContent = `Lv.${level}`;
        const evoTag = document.getElementById('stat-evo-tag');
        if (evoTag) evoTag.textContent = this.getEvoStageLabel(level);

        const nextRoundBtn = document.getElementById('btn-action-next-round');
        if (nextRoundBtn) {
            nextRoundBtn.style.display = level >= 10 ? 'inline-flex' : 'none';
        }

        // 庭院经验与孵化进度条
        const exp = Number(pet.exp) || 0;
        const growthTitle = document.getElementById('pet-growth-title');
        const expText = document.getElementById('pet-exp-text');
        const expFill = document.getElementById('pet-exp-fill');
        if (growthTitle && expText && expFill) {
            if (level <= 0) {
                const reqExp = 30;
                const pct = Math.min(100, Math.max(0, Math.round((exp / reqExp) * 100)));
                const remain = Math.max(0, reqExp - exp);
                growthTitle.textContent = `🥚 ${currentSkinCfg.name} · 孵化中`;
                expText.textContent = remain > 0
                    ? `孵化进度 ${exp} / ${reqExp} · 还差 ${remain} 经验孵化（签到/作业/喂食可得）`
                    : `孵化进度 ${exp} / ${reqExp} · 即将破壳！`;
                expFill.style.width = `${pct}%`;
            } else if (level >= 10) {
                growthTitle.textContent = `👑 ${currentSkinCfg.name} · Lv.10 满级神话`;
                expText.textContent = '已达最高等级！可开启下一周目领养新伙伴';
                expFill.style.width = '100%';
            } else {
                const reqExp = level * 100;
                const pct = Math.min(100, Math.max(0, Math.round((exp / reqExp) * 100)));
                const remain = Math.max(0, reqExp - exp);
                growthTitle.textContent = `⭐ ${stageName} · Lv.${level}`;
                expText.textContent = `成长经验 ${exp} / ${reqExp} · 还差 ${remain} 点升级`;
                expFill.style.width = `${pct}%`;
            }
        }

        // 饱腹度
        const fullness = pet.fullness ?? 80;
        document.getElementById('stat-fullness-text').textContent = `${fullness}%`;
        const fillBar = document.getElementById('stat-fullness-fill');
        fillBar.style.width = `${fullness}%`;
        if (fullness < 25) fillBar.style.background = '#EF4444';
        else if (fullness < 60) fillBar.style.background = '#F59E0B';
        else fillBar.style.background = 'linear-gradient(90deg, #34D399, #10B981)';

        // 渲染庭院场景与宠物实体（区分自家模式 vs 串门模式）
        if (this.visitingHost) {
            this.renderVisitCourtyard();
        } else {
            this.renderOwnCourtyard();
        }

        // 更新课堂模式提示与按键锁
        this.updateModeBanner();

        // 首次进入尚未领养三系初始伙伴时，弹出领养仪式弹窗（若需强制改密码，先改密码再领养）
        if (pet.hasChosenStarter !== true && !this.mustChangePassword && !this.forcePasswordModal) {
            this.openStarterAdoptModal();
        }
    }

    getEffectiveMode() {
        const rawMode = this.permissions?.currentMode || 'class';
        if (rawMode === 'class' && this.personalUnlock) {
            return 'interactive';
        }
        return rawMode;
    }

    // ── 课堂模式横幅与按键控制 ────────────────────────────────

    updateModeBanner() {
        const rawMode = this.permissions.currentMode || 'class';
        const mode = this.getEffectiveMode();
        const isPersonalHomeworkUnlock = rawMode === 'class' && Boolean(this.personalUnlock);
        const banner = document.getElementById('mode-banner');
        const icon = document.getElementById('mode-banner-icon');
        const text = document.getElementById('mode-banner-text');
        const wrap = document.getElementById('pet-hero-wrap');

        banner.className = 'mode-banner';

        const btnTouch = document.getElementById('btn-action-touch');
        const btnFeed = document.getElementById('btn-action-feed');
        const btnCloset = document.getElementById('btn-action-closet');
        const btnBg = document.getElementById('btn-action-bg');
        const btnEditor = document.getElementById('btn-action-editor');
        const btnPlaza = document.getElementById('btn-action-plaza');
        const btnExport = document.getElementById('btn-action-export');

        if (mode === 'class') {
            const hwStatus = this.homeworkState?.status;
            if (hwStatus === 'rejected') {
                banner.classList.add('mode-warning');
                icon.textContent = '⚠️';
                const fb = this.homeworkState?.feedback ? `：${this.homeworkState.feedback}` : '';
                text.textContent = `作业还需要修改${fb}，修改并重新提交合格后即可自由活动！`;
            } else if (hwStatus === 'revoked') {
                banner.classList.add('mode-class');
                icon.textContent = '📚';
                text.textContent = '老师已结束本次自由活动，请回到课堂认真听讲！';
            } else {
                banner.classList.add('mode-class');
                icon.textContent = '📚';
                text.textContent = '上课专注模式进行中：完成并提交合格作业即可解锁自由活动！';
            }
            if (btnTouch) btnTouch.disabled = true;
            if (btnFeed) btnFeed.disabled = true;
            if (btnCloset) btnCloset.disabled = true;
            if (btnBg) btnBg.disabled = true;
            if (btnEditor) btnEditor.disabled = true;
            if (btnPlaza) btnPlaza.disabled = true;
            if (btnExport) {
                btnExport.disabled = true;
                btnExport.style.display = 'none';
            }
            if (!this.visitingHost) this.setDialogue('嘘~ 上课认真听讲，交完合格作业就可以陪我玩啦！📘');
        } else if (mode === 'break') {
            banner.classList.add('mode-interactive');
            icon.textContent = '☕';
            text.textContent = '课间休息时间：快来庭院遛宠、去美食工坊投喂零食，或者去同学家串门吧！';
            if (btnTouch) btnTouch.disabled = false;
            if (btnFeed) btnFeed.disabled = false;
            if (btnCloset) btnCloset.disabled = false;
            if (btnBg) btnBg.disabled = false;
            if (btnEditor) btnEditor.disabled = true;
            if (btnPlaza) btnPlaza.disabled = false;
            if (btnExport) {
                btnExport.disabled = true;
                btnExport.style.display = 'none';
            }
            if (!this.visitingHost) this.setDialogue('下课休息啦！点击草坪带我散步吧~ 🐾');
        } else if (mode === 'interactive') {
            banner.classList.add('mode-interactive');
            if (isPersonalHomeworkUnlock) {
                const unlockLevel = this.personalUnlock?.level || 'passed';
                if (this.personalUnlock?.source === 'exam_submission') {
                    icon.textContent = '✅';
                    text.textContent = '考试已交卷！你的小宠物已专属开放自由活动！';
                } else if (unlockLevel === 'excellent') {
                    icon.textContent = '🌟';
                    text.textContent = '作业获评优秀！你的小宠物已专属开放自由活动（喂食、抚摸、换装与串门）！';
                } else if (unlockLevel === 'good') {
                    icon.textContent = '👍';
                    text.textContent = '作业获评良好！你的小宠物已专属开放自由活动（喂食、抚摸、换装与串门）！';
                } else {
                    icon.textContent = '✅';
                    text.textContent = '作业检查合格！你的小宠物已专属开放自由活动（喂食、抚摸、换装与串门）！';
                }
            } else {
                icon.textContent = '🎮';
                text.textContent = '自由互动时间开放！美食工坊、物种图鉴、邻里串门与 Mind+ 角色导出已解锁！';
            }
            if (btnTouch) btnTouch.disabled = false;
            if (btnFeed) btnFeed.disabled = false;
            if (btnCloset) btnCloset.disabled = false;
            if (btnBg) btnBg.disabled = false;
            if (btnEditor) btnEditor.disabled = true;
            if (btnPlaza) btnPlaza.disabled = false;
            if (btnExport) {
                btnExport.disabled = false;
                btnExport.style.display = 'inline-flex';
            }
            if (!this.visitingHost) {
                this.setDialogue(isPersonalHomeworkUnlock
                    ? '主人作业真棒！我已经解锁自由活动啦，快来喂我吧！🎉'
                    : '主人，我想吃美食工坊里的好吃的！🍱');
            }
        } else if (mode === 'outfit_create') {
            banner.classList.add('mode-outfit');
            icon.textContent = '🎨';
            text.textContent = '装扮与捏脸工坊开放中！定制造型并保存后，即可一键导出为 Mind+ 角色包！';
            if (btnTouch) btnTouch.disabled = false;
            if (btnFeed) btnFeed.disabled = false;
            if (btnCloset) btnCloset.disabled = false;
            if (btnBg) btnBg.disabled = false;
            if (btnEditor) btnEditor.disabled = false;
            if (btnPlaza) btnPlaza.disabled = false;
            if (btnExport) {
                btnExport.disabled = !this.hasSavedOutfit;
                btnExport.style.display = this.hasSavedOutfit ? 'inline-flex' : 'none';
            }
            if (!this.visitingHost) this.setDialogue('快打开「装扮与捏脸」给我换新造型吧！🎩');
        } else if (mode === 'dismissed') {
            banner.classList.add('mode-class');
            icon.textContent = '🔔';
            text.textContent = '今日课程圆满结束，宠物正在庭院打盹休眠，请整理好桌面有序离开。';
            if (btnTouch) btnTouch.disabled = true;
            if (btnFeed) btnFeed.disabled = true;
            if (btnCloset) btnCloset.disabled = true;
            if (btnBg) btnBg.disabled = true;
            if (btnEditor) btnEditor.disabled = true;
            if (btnPlaza) btnPlaza.disabled = false;
            if (btnExport) {
                btnExport.disabled = true;
                btnExport.style.display = 'none';
            }
            if (wrap) wrap.classList.add('is-sleeping');
            if (!this.visitingHost) this.setDialogue('呼噜呼噜... 明天课堂再见咯~ 💤');
        }

        if (this.permissions.modeEndTime && this.permissions.modeEndTime > Date.now()) {
            this.startCountdown(Math.floor((this.permissions.modeEndTime - Date.now()) / 1000));
        } else {
            this.stopCountdown();
        }

        if (Date.now() < this.actionCooldownUntil) {
            if (btnTouch) btnTouch.disabled = true;
            if (btnFeed) btnFeed.disabled = true;
        }

        if (this.wsDisconnected) {
            banner.classList.add('mode-warning');
            icon.textContent = '🔌';
            text.textContent = `${text.textContent}（与服务器连接已断开，正在自动重连...）`;
        }
    }

    startCountdown(seconds) {
        this.stopCountdown();
        this.remainingSeconds = seconds;
        const el = document.getElementById('mode-banner-timer');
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
        const el = document.getElementById('mode-banner-timer');
        if (el) el.style.display = 'none';
    }

    setDialogue(text) {
        const d = document.getElementById('pet-dialogue');
        if (d) d.textContent = text;
    }

    // ── WebSocket 实时联动 ────────────────────────────────────

    initWebSocket() {
        if (!this.student) return;
        if (this.wsReconnectTimer) {
            clearTimeout(this.wsReconnectTimer);
            this.wsReconnectTimer = null;
        }
        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${location.host}/ws?role=student&studentId=${this.student.id}`;
        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
            const isReconnect = this.hasWsConnectedOnce;
            this.hasWsConnectedOnce = true;
            this.wsDisconnected = false;
            if (isReconnect) {
                this.fetchMe().then(() => {
                    this.triggerBubble('🔌 已重新连上课堂服务器，状态已同步！');
                });
            }
        };

        this.ws.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data);
                this.handleWsMessage(msg);
            } catch (e) {
                console.error('WS解析异常', e);
            }
        };

        this.ws.onclose = () => {
            this.wsDisconnected = true;
            this.updateModeBanner();
            this.wsReconnectTimer = setTimeout(() => this.initWebSocket(), 3000);
        };
    }

    handleWsMessage(msg) {
        const { type, data } = msg;

        if (type === 'mode_change') {
            this.permissions.currentMode = data.mode;
            this.permissions.modeEndTime = data.modeEndTime;
            if (data.mode === 'dismissed') {
                this.personalUnlock = null;
            }
            if (this.getEffectiveMode() === 'class' && this.visitingHost) {
                this.exitVisitMode();
            }
            this.updateModeBanner();
        }

        if (type === 'personal_unlock_update') {
            this.personalUnlock = data?.unlocked
                ? (data.unlock || { level: data.level || 'passed', reason: data.feedback || '' })
                : null;
            if (data?.source !== 'exam_submission') this.homeworkState = data?.unlocked
                ? { status: data.level || 'passed', feedback: data.feedback || '' }
                : { status: data?.level || 'revoked', feedback: data?.feedback || '' };
            if (!data?.unlocked && this.getEffectiveMode() === 'class' && this.visitingHost) {
                this.exitVisitMode();
            }
            this.updateModeBanner();
            if (data?.message) {
                this.triggerBubble(data.message);
                if (data.unlocked) {
                    this.triggerPetJump();
                    this.playAudioReward();
                }
            }
        }

        if (type === 'homework_excellent') {
            if (data?.studentId === this.student.id) {
                this.triggerBubble('🌟 作业获评优秀！全班大屏为你点赞~');
            } else if (data?.displayName) {
                this.triggerBubble(`🌟 ${data.displayName} 作业获评优秀！`);
            }
        }

        if (type === 'score_update') {
            if (data.studentId === this.student.id) {
                const oldLevel = this.student.pet.level !== undefined ? this.student.pet.level : 1;
                this.student.pet.coins = data.coins;
                this.student.pet.fullness = data.fullness;
                this.student.pet.level = data.level;
                if (typeof data.exp === 'number') {
                    this.student.pet.exp = data.exp;
                }
                if (data.deltaCoins > 0) this.student.pet.isCracked = false;
                this.updateUi();

                if (data.deltaCoins > 0) {
                    const src = data.source || '';
                    const isSelfTriggered = src === 'checkin' || src === 'self' || data.reason === '每日签到';
                    if (!isSelfTriggered) {
                        const isHomework = src === 'homework' || String(data.reason || '').includes('作业');
                        const isSystemOrSocial = src === 'system' || src === 'social';
                        const prefix = isHomework ? '🎉 作业奖励' : (isSystemOrSocial ? '🎁 获得' : '🎉 老师奖励');
                        this.triggerBubble(`${prefix} +${data.deltaCoins} 课堂币 (${data.reason})`);
                        this.triggerPetJump();
                        this.playAudioReward();
                    }
                }
                if (data.level > oldLevel) {
                    this.triggerBubble(`🌟 恭喜升级到 Lv.${data.level}！`);
                }
            }
        }

        if (type === 'pet_level_up') {
            if (data.studentId === this.student.id && (data.evolved || data.reachedMax)) {
                this.fetchMe().then(() => {
                    this.openEvolutionModal(data);
                });
            }
        }

        if (type === 'outfit_review_done') {
            if (data.status === 'approved') {
                alert(`🎉 恭喜！你的装扮作品「${data.outfitName}」已通过老师审核，现已上架班级广场！`);
            } else {
                alert(`⚠️ 你的装扮作品「${data.outfitName}」未获批准: ${data.reason || '需进一步调整'}`);
            }
        }

        if (type === 'received_praise') {
            const tip = data.customText || `🌟 收到 ${data.fromName} 的点赞！(+${data.rewardCoins || 2}币)`;
            this.triggerBubble(tip);
            this.playAudioReward();
            this.fetchMe();
        }

        if (type === 'force_logout') {
            alert('账号已被教师端暂停或下线');
            window.location.replace('/student/login.html');
        }

        if (type === 'leaderboard_config_update') {
            if (Array.isArray(data?.visibleBoards)) {
                if (!this.config) this.config = {};
                this.config.visibleBoards = data.visibleBoards;
                this.updateUi();
            }
            const lbModal = document.getElementById('modal-leaderboard');
            if (lbModal && lbModal.classList.contains('active')) {
                this.loadStudentLeaderboard(this.activeStudentLbBoard);
            }
        }
    }

    // ── 每日课堂签到（不受上课模式锁定限制） ───────────────────

    openRulesModal(guideKey = 'score') {
        this.switchRulesPoster(guideKey);
        this.openModal('modal-rules');
    }

    switchRulesPoster(guideKey = 'score') {
        const map = {
            score: '/shared/assets/score_rules_poster.png?v=251',
            wardrobe: '/shared/assets/guides/guide_01_wardrobe.png',
            sets: '/shared/assets/guides/guide_02_sets_gacha.png',
            yard: '/shared/assets/guides/guide_03_yard_social.png'
        };
        const img = document.getElementById('student-rules-poster-img');
        if (img) img.src = map[guideKey] || map.score;
        document.querySelectorAll('#student-rules-tabs .shop-cat-tab').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.guide === guideKey);
        });
    }

    openPasswordModal(force = false) {
        this.forcePasswordModal = Boolean(force || this.mustChangePassword);
        const oldInput = document.getElementById('pwd-old');
        const newInput = document.getElementById('pwd-new');
        const fb = document.getElementById('pwd-feedback');
        const notice = document.getElementById('pwd-force-notice');
        const closeBtn = document.getElementById('modal-password-close');
        const titleEl = document.getElementById('modal-password-title');

        oldInput.value = this.forcePasswordModal ? '123' : '';
        newInput.value = '';
        fb.style.display = 'none';
        if (notice) notice.style.display = this.forcePasswordModal ? 'block' : 'none';
        if (closeBtn) closeBtn.style.display = this.forcePasswordModal ? 'none' : '';
        if (titleEl) titleEl.textContent = this.forcePasswordModal ? '🔒 请先修改初始密码' : '🔑 修改个人登录密码';
        this.openModal('modal-password');
        setTimeout(() => (this.forcePasswordModal ? newInput : oldInput).focus(), 80);
    }

    async submitChangePassword() {
        const oldPassword = document.getElementById('pwd-old').value.trim();
        const newPassword = document.getElementById('pwd-new').value.trim();
        const fb = document.getElementById('pwd-feedback');

        if (!oldPassword || !newPassword) {
            fb.textContent = '请完整填写原密码与新密码';
            fb.style.color = '#DC2626';
            fb.style.display = 'block';
            return;
        }

        try {
            const res = await fetch('/api/auth/student/change-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ oldPassword, newPassword })
            });
            const data = await res.json();
            if (data.success) {
                this.mustChangePassword = false;
                this.forcePasswordModal = false;
                const closeBtn = document.getElementById('modal-password-close');
                const notice = document.getElementById('pwd-force-notice');
                if (closeBtn) closeBtn.style.display = '';
                if (notice) notice.style.display = 'none';
                alert('密码修改成功，下次登录请使用新密码！');
                this.closeModal('modal-password');
                if (this.student?.pet?.hasChosenStarter !== true) {
                    this.openStarterAdoptModal();
                }
            } else {
                fb.textContent = data.message || '修改失败';
                fb.style.color = '#DC2626';
                fb.style.display = 'block';
            }
        } catch (e) {
            fb.textContent = '网络异常';
            fb.style.color = '#DC2626';
            fb.style.display = 'block';
        }
    }

    async openLogsModal() {
        this.openModal('modal-logs');
        const container = document.getElementById('student-logs-list');
        container.innerHTML = '<div style="text-align:center; padding:20px;">正在获取成长足迹...</div>';

        try {
            const res = await fetch('/api/student/logs');
            const data = await res.json();
            const logs = data.logs || [];

            if (logs.length === 0) {
                container.innerHTML = '<div style="text-align:center; color:var(--ink-sub); padding:20px;">暂无足迹记录</div>';
                return;
            }

            let html = '';
            logs.forEach(l => {
                html += `
                    <div style="background:#FFFFFF; border:2px solid var(--border-soft); padding:10px 14px; border-radius:12px; display:flex; justify-content:space-between; align-items:center;">
                        <span style="font-size:13px; font-weight:600;">${this.escapeHtml(l.detail)}</span>
                        <span style="font-size:11px; font-weight:700; color:#D97706;">${this.escapeHtml(l.time)}</span>
                    </div>
                `;
            });
            container.innerHTML = html;
        } catch (e) {
            container.innerHTML = '<div style="color:#DC2626; text-align:center;">加载失败</div>';
        }
    }

    async handleLogout() {
        try {
            await fetch('/api/auth/logout', { method: 'POST' });
        } catch (e) {}
        window.location.replace('/student/login.html');
    }

    // ── 动效气泡与合成音效 ────────────────────────────────────

    triggerBubble(text) {
        const wrap = document.getElementById('pet-hero-wrap');
        if (!wrap) return;

        const bubble = document.createElement('div');
        bubble.className = 'pet-floating-bubble';
        bubble.textContent = text;
        wrap.appendChild(bubble);
        setTimeout(() => bubble.remove(), 2200);
    }

    playAudioPurr() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(160, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(240, ctx.currentTime + 0.28);
            gain.gain.setValueAtTime(0.18, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.32);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.32);
        } catch (e) {}
    }

    playAudioEat() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(360, ctx.currentTime);
            osc.frequency.setValueAtTime(520, ctx.currentTime + 0.1);
            gain.gain.setValueAtTime(0.16, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.25);
        } catch (e) {}
    }

    playAudioReward() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const notes = [523.25, 659.25, 783.99, 1046.50];
            notes.forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.08);
                gain.gain.setValueAtTime(0.15, ctx.currentTime + idx * 0.08);
                gain.gain.linearRampToValueAtTime(0, ctx.currentTime + (idx + 1) * 0.08 + 0.1);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(ctx.currentTime + idx * 0.08);
                osc.stop(ctx.currentTime + (idx + 1) * 0.08 + 0.1);
            });
        } catch (e) {}
    }

    // ── 多维荣耀排行榜（仅渲染教师开放榜单 + Top 10 + 个人排名） ────

    escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    openModal(id) {
        const el = document.getElementById(id);
        if (el) el.classList.add('active');
    }

    closeModal(id) {
        if (id === 'modal-password' && this.forcePasswordModal) {
            return;
        }
        const el = document.getElementById(id);
        if (el) el.classList.remove('active');
    }

    bindEvents() {
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.querySelectorAll('.modal-overlay').forEach(m => {
                    if (m.id === 'modal-password' && this.forcePasswordModal) return;
                    m.classList.remove('active');
                });
            }
        });
    }
}
