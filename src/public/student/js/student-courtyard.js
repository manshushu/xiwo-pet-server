// 学生端庭院漫步、签到、抚摸喂食、领养与图鉴模块
Object.assign(StudentApp.prototype, {
    renderOwnCourtyard() {
        const pet = this.student.pet || {};
        const level = pet.level !== undefined && pet.level !== null ? Number(pet.level) : 1;
        const skinCfg = this.getSkinConfig(pet.currentSkin || 'default_cat');
        const sceneInfo = this.resolvePetScene(pet);
        const stageName = level <= 0 ? `${skinCfg.name}（孵化中）` : this.getSkinStageName(skinCfg, level);

        // 切换专属庭院背景图与3槽摆件
        const bgEl = document.getElementById('courtyard-bg');
        if (bgEl && sceneInfo.bgUrl) {
            bgEl.style.backgroundImage = `url('${sceneInfo.bgUrl}')`;
        }
        this.renderYardDecor('courtyard-decor-layer', pet.yardDecor);

        const sceneTitle = document.getElementById('courtyard-scene-title');
        if (sceneTitle) sceneTitle.textContent = `${sceneInfo.sceneName} · ${stageName}`;

        document.getElementById('visit-banner-bar').style.display = 'none';
        document.getElementById('quick-pet-actions').style.display = 'flex';
        document.getElementById('visitor-pet-wrap').style.display = 'none';

        const rig = document.getElementById('pet-hero-rig');
        if (rig) {
            rig.innerHTML = window.PetRenderer.renderSvg(
                pet.currentSkin || 'default_cat',
                pet.accessories || [],
                pet.colorHue || 0,
                175,
                this.getPetRenderOptions(pet, { level, isCracked: Boolean(pet.isCracked) })
            );
            rig.classList.toggle('pet-max-mythic', level >= 10);
        }
    },

    renderVisitCourtyard() {
        if (!this.visitingHost) return;
        const hostPet = this.visitingHost.pet || {};
        const myPet = this.student.pet || {};
        const hostScene = this.resolvePetScene(hostPet);

        // 庭院切换为被拜访同学当前布置的庭院背景与摆件
        const bgEl = document.getElementById('courtyard-bg');
        if (bgEl && hostScene.bgUrl) {
            bgEl.style.backgroundImage = `url('${hostScene.bgUrl}')`;
        }
        this.renderYardDecor('courtyard-decor-layer', hostPet.yardDecor);

        const sceneTitle = document.getElementById('courtyard-scene-title');
        if (sceneTitle) sceneTitle.textContent = `${this.visitingHost.displayName} 的 ${hostScene.sceneName}`;

        document.getElementById('visit-banner-bar').style.display = 'flex';
        document.getElementById('visit-host-label').textContent = `🏡 串门中：${this.visitingHost.displayName}`;
        document.getElementById('quick-pet-actions').style.display = 'none';

        // 渲染主人宠物 (右侧)
        const hostWrap = document.getElementById('pet-hero-wrap');
        hostWrap.style.left = '64%';
        hostWrap.style.top = '68%';
        const hostRig = document.getElementById('pet-hero-rig');
        hostRig.innerHTML = window.PetRenderer.renderSvg(
            hostPet.currentSkin || 'default_cat',
            hostPet.accessories || [],
            hostPet.colorHue || 0,
            175,
            this.getPetRenderOptions(hostPet, { level: hostPet.level || 1 })
        );
        this.setDialogue(`欢迎来我家小窝做客呀！✨`);

        // 渲染我方随行宠物 (左侧)
        const visitorWrap = document.getElementById('visitor-pet-wrap');
        visitorWrap.style.display = 'flex';
        visitorWrap.style.left = '34%';
        visitorWrap.style.top = '71%';
        const visitorRig = document.getElementById('visitor-pet-rig');
        visitorRig.innerHTML = window.PetRenderer.renderSvg(
            myPet.currentSkin || 'default_cat',
            myPet.accessories || [],
            myPet.colorHue || 0,
            155,
            this.getPetRenderOptions(myPet, { level: myPet.level || 1 })
        );
    },

    // ── 庭院内自主漫步与点击地面走动引擎 ───────────────────────

    handleCourtyardGroundClick(event) {
        if (this.visitingHost) return;
        const mode = this.permissions.currentMode || 'class';
        if (mode === 'dismissed') return;

        const frame = document.getElementById('courtyard-frame');
        if (!frame) return;
        const rect = frame.getBoundingClientRect();
        const clickX = ((event.clientX - rect.left) / rect.width) * 100;
        const clickY = ((event.clientY - rect.top) / rect.height) * 100;

        // 限制在前景草坪/露台可行走区域内 (X: 16%~84%, Y: 54%~82%)
        const targetX = Math.max(16, Math.min(84, clickX));
        const targetY = Math.max(54, Math.min(82, clickY));

        // 生成点击波纹
        const ripple = document.createElement('div');
        ripple.className = 'courtyard-ripple';
        ripple.style.left = `${targetX}%`;
        ripple.style.top = `${targetY}%`;
        frame.appendChild(ripple);
        setTimeout(() => ripple.remove(), 700);

        this.walkPetTo(targetX, targetY);

        const stepLines = [
            '哒哒哒~ 我走过来啦！🐾',
            '这片草坪真舒服呀~ ✨',
            '主人叫我有什么好事吗？🌟',
            '散步时间到咯~ 🎵'
        ];
        this.setDialogue(stepLines[Math.floor(Math.random() * stepLines.length)]);
    },

    walkPetTo(targetX, targetY, customDuration = null) {
        const wrap = document.getElementById('pet-hero-wrap');
        const flipBox = document.getElementById('pet-flip-box');
        if (!wrap || !flipBox) return;

        const dx = targetX - this.petPos.x;
        const dy = targetY - this.petPos.y;
        const dist = Math.hypot(dx, dy);

        // 根据移动方向翻转朝向
        if (Math.abs(dx) > 1.5) {
            flipBox.style.transform = dx < 0 ? 'scaleX(-1)' : 'scaleX(1)';
        }

        const durationMs = customDuration || Math.max(450, Math.min(1800, Math.round(dist * 26)));
        wrap.style.transition = `left ${durationMs}ms linear, top ${durationMs}ms linear`;
        wrap.classList.remove('is-sleeping');
        wrap.classList.add('is-walking');

        this.petPos = { x: targetX, y: targetY };
        wrap.style.left = `${targetX}%`;
        wrap.style.top = `${targetY}%`;

        if (this.walkTimeout) clearTimeout(this.walkTimeout);
        this.walkTimeout = setTimeout(() => {
            wrap.classList.remove('is-walking');
        }, durationMs);
    },

    startAutonomousRoaming() {
        if (this.roamInterval) clearInterval(this.roamInterval);
        this.roamInterval = setInterval(() => {
            if (this.visitingHost) return;
            // 若有弹窗打开则暂停后台漫步
            if (document.querySelector('.modal-overlay.active')) return;

            const mode = this.getEffectiveMode();
            const wrap = document.getElementById('pet-hero-wrap');
            if (!wrap) return;

            if (mode === 'dismissed') {
                wrap.classList.add('is-sleeping');
                return;
            }
            wrap.classList.remove('is-sleeping');

            // 上课模式下小幅度安静漫步，课间/互动模式下欢快走动
            const randX = mode === 'class'
                ? 42 + Math.random() * 18
                : 20 + Math.random() * 60;
            const randY = 58 + Math.random() * 20;

            this.walkPetTo(randX, randY);
        }, 5500);
    },

    triggerPetJump(event) {
        if (event) event.stopPropagation();
        const wrap = document.getElementById('pet-hero-wrap');
        if (!wrap) return;
        wrap.classList.remove('is-jumping');
        void wrap.offsetWidth;
        wrap.classList.add('is-jumping');
        setTimeout(() => wrap.classList.remove('is-jumping'), 900);
        this.triggerBubble('好耶！跳得高高的~ 🤸✨');
        this.playAudioPurr();
    },

    async handleDailyCheckin() {
        try {
            const res = await fetch('/api/student/checkin', { method: 'POST' });
            const data = await res.json();
            if (data.success) {
                this.applyStudentUpdate(data.student);
                this.updateUi();
                this.playAudioReward();
                this.triggerBubble('📅 每日签到成功！+10💰 +10成长值');
                this.triggerPetJump();
                this.notifyMilestoneUnlocks(data.newlyUnlocked);
            } else {
                alert(data.message || '今日已完成签到');
            }
        } catch (e) {
            console.error('每日签到失败', e);
        }
    },

    // ── 全局动作冷却（2 秒防连点） ───────────────────────────

    canTriggerAction() {
        const now = Date.now();
        if (now < this.actionCooldownUntil) {
            const waitSec = Math.max(1, Math.ceil((this.actionCooldownUntil - now) / 1000));
            this.triggerBubble(`⏳ 操作太快啦，请 ${waitSec} 秒后再试~`);
            return false;
        }
        return true;
    },

    startActionCooldown(ms = 2000) {
        this.actionCooldownUntil = Date.now() + ms;
        const selectors = ['#btn-action-touch', '#btn-action-feed', '.btn-visit-action', '.btn-mini-act'];
        document.querySelectorAll(selectors.join(',')).forEach(el => {
            el.disabled = true;
        });

        if (this.actionCooldownTimer) clearTimeout(this.actionCooldownTimer);
        this.actionCooldownTimer = setTimeout(() => {
            this.actionCooldownTimer = null;
            document.querySelectorAll('.btn-visit-action, .btn-mini-act').forEach(el => {
                el.disabled = false;
            });
            this.updateModeBanner();
        }, ms);
    },

    // ── 互动 1：多部位抚摸与撒娇 ──────────────────────────────

    async handlePetTouch(part = 'head', event = null) {
        if (event) event.stopPropagation();
        const mode = this.getEffectiveMode();
        if (mode === 'class' || mode === 'dismissed') {
            this.triggerBubble('📚 上课专注时间，下课再摸我哟~');
            return;
        }
        if (!this.canTriggerAction()) return;
        this.startActionCooldown(2000);

        try {
            const res = await fetch('/api/student/touch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ part })
            });
            const data = await res.json();
            if (data.success) {
                const wrap = document.getElementById('pet-hero-wrap');
                wrap.classList.remove('is-purring', 'is-jumping');
                void wrap.offsetWidth;
                wrap.classList.add(part === 'belly' ? 'is-jumping' : 'is-purring');
                setTimeout(() => wrap.classList.remove('is-purring', 'is-jumping'), 1200);

                const bubbles = {
                    head: '呼噜呼噜~ 最喜欢主人摸摸头啦！❤️',
                    belly: '哈哈哈好痒呀~ 肚皮软乎乎！✨',
                    tail: '喵呜~ 精神百倍！🐾'
                };
                this.triggerBubble(bubbles[part] || bubbles.head);
                this.playAudioPurr();
            } else if (res.status === 429) {
                this.triggerBubble(data.message);
            } else {
                alert(data.message);
            }
        } catch (e) {
            console.error('抚摸交互失败', e);
        }
    },

    // ── 互动 2：多品类美食工坊与抛投动画 ──────────────────────

    openFoodShop() {
        const mode = this.getEffectiveMode();
        if (mode !== 'interactive' && mode !== 'break') {
            alert('当前课堂模式未开放喂食功能，请等待课间或自由互动时间！');
            return;
        }

        const coinsEl = document.getElementById('food-modal-coins');
        if (coinsEl) coinsEl.textContent = this.student?.pet?.coins || 0;

        const container = document.getElementById('food-items-container');
        let html = '';
        (window.FOODS_CATALOG || []).forEach(food => {
            html += `
                <div class="food-card" onclick="window.studentApp.feedFoodItem('${food.id}')">
                    <div class="food-icon">${food.icon}</div>
                    <div class="food-name">${food.name}</div>
                    <div class="food-tags">
                        <span class="food-tag">+${food.fullnessBoost}% 🍖</span>
                        <span class="food-tag exp">+${food.expBoost} ⭐</span>
                    </div>
                    <button class="btn-dock food-btn" style="margin-top:6px; padding:6px 14px; font-size:12px;">
                        💰 ${food.cost}
                    </button>
                </div>
            `;
        });
        container.innerHTML = html;
        this.openModal('modal-food-shop');
    },

    async feedFoodItem(foodId) {
        if (!this.canTriggerAction()) return;
        this.startActionCooldown(2000);

        const foodCfg = (window.FOODS_CATALOG || []).find(f => f.id === foodId) || window.FOODS_CATALOG[0];
        this.closeModal('modal-food-shop');

        try {
            const res = await fetch('/api/student/feed', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ foodId: foodCfg.id, foodName: foodCfg.name })
            });
            const data = await res.json();
            if (!data.success) {
                if (res.status === 429) {
                    this.triggerBubble(data.message);
                } else {
                    alert(data.message);
                }
                return;
            }

            // 触发食物抛物线飞向宠物当前庭院位置动画
            this.launchFoodProjectile(foodCfg.icon, () => {
                this.applyStudentUpdate(data.student);
                this.updateUi();

                const wrap = document.getElementById('pet-hero-wrap');
                wrap.classList.remove('is-eating');
                void wrap.offsetWidth;
                wrap.classList.add('is-eating');
                setTimeout(() => wrap.classList.remove('is-eating'), 1200);

                this.triggerBubble(foodCfg.reaction || `美味 ${foodCfg.name}！饱腹+${foodCfg.fullnessBoost}%`);
                this.playAudioEat();

                if (data.leveledUp) {
                    setTimeout(() => {
                        this.triggerPetJump();
                        this.triggerBubble(`🎉 恭喜升级到 Lv.${this.student.pet.level}！`);
                        this.playAudioReward();
                    }, 900);
                }
            });
        } catch (e) {
            console.error('投喂失败', e);
        }
    },

    launchFoodProjectile(emoji, onArrive) {
        const frame = document.getElementById('courtyard-frame');
        if (!frame) {
            if (onArrive) onArrive();
            return;
        }

        const flyer = document.createElement('div');
        flyer.className = 'flying-food-item';
        flyer.textContent = emoji || '🍖';
        flyer.style.left = '50%';
        flyer.style.top = '92%';
        flyer.style.transform = 'translate(-50%, -50%) scale(0.6)';
        frame.appendChild(flyer);

        requestAnimationFrame(() => {
            flyer.style.left = `${this.petPos.x}%`;
            flyer.style.top = `${this.petPos.y - 6}%`;
            flyer.style.transform = 'translate(-50%, -50%) scale(1.25) rotate(360deg)';
        });

        setTimeout(() => {
            flyer.remove();
            if (onArrive) onArrive();
        }, 550);
    },

    // ── 初始/新轮宠物领养仪式（支持自选与3次抽蛋双模式） ─────────

    openStarterAdoptModal() {
        if (this.mustChangePassword || this.forcePasswordModal) return;
        const modal = document.getElementById('modal-starter-adopt');
        if (!modal) return;

        const grid = document.getElementById('starter-adopt-grid');
        const drawPanel = document.getElementById('starter-draw-panel');
        const titleEl = document.getElementById('starter-adopt-title');
        const mode = (this.config && this.config.adoptionMode) || 'choose';

        if (mode === 'draw' && drawPanel && grid) {
            grid.style.display = 'none';
            drawPanel.style.display = 'block';
            if (titleEl) titleEl.textContent = '🥚 随机抽蛋领养伙伴';
            this.renderDrawEggPanel();
            this.openModal('modal-starter-adopt');
            return;
        }

        if (drawPanel) drawPanel.style.display = 'none';
        if (grid) grid.style.display = 'grid';
        if (titleEl) titleEl.textContent = '🌟 选择你的成长伙伴';
        if (!grid || modal.classList.contains('active')) return;

        const starters = (window.SKINS_CATALOG || []).filter(s => s.isStarter);
        const elemMap = {
            starter_fire_fox: { cls: 'fire', badge: '🔥 火系 · 烈焰灵狐' },
            starter_water_penguin: { cls: 'water', badge: '💧 水系 · 苍翼企鹅' },
            starter_grass_dino: { cls: 'grass', badge: '🌿 草系 · 森翼恐龙' }
        };

        grid.innerHTML = starters.map(skin => {
            const meta = elemMap[skin.id] || { cls: 'grass', badge: skin.icon };
            const stages = skin.stages || [skin.name, skin.name, skin.name];
            return `
                <div class="starter-adopt-card ${meta.cls}">
                    <span class="starter-badge ${meta.cls}">${meta.badge}</span>
                    <div class="starter-main-preview">
                        ${window.PetRenderer.renderSvg(skin.id, [], 0, 116, { level: 1 })}
                    </div>
                    <div class="starter-name">${stages[0]}</div>
                    <div class="starter-desc">${skin.desc}</div>
                    <div class="starter-evo-strip">
                        <div class="starter-evo-mini">
                            <div class="mini-svg">${window.PetRenderer.renderSvg(skin.id, [], 0, 44, { level: 1 })}</div>
                            <span>Lv.1 ${stages[0]}</span>
                        </div>
                        <div class="starter-evo-mini">
                            <div class="mini-svg">${window.PetRenderer.renderSvg(skin.id, [], 0, 44, { level: 4 })}</div>
                            <span>Lv.4 ${stages[1]}</span>
                        </div>
                        <div class="starter-evo-mini">
                            <div class="mini-svg">${window.PetRenderer.renderSvg(skin.id, [], 0, 44, { level: 7 })}</div>
                            <span>Lv.7 ${stages[2]}</span>
                        </div>
                    </div>
                    <button class="btn-dock highlight" style="width:100%; justify-content:center; margin-top:4px;" onclick="window.studentApp.chooseStarter('${skin.id}')">
                        选择它作为成长伙伴
                    </button>
                </div>
            `;
        }).join('');

        this.openModal('modal-starter-adopt');
    },

    renderDrawEggPanel() {
        const pet = (this.student && this.student.pet) || {};
        const chances = typeof pet.drawChances === 'number' ? pet.drawChances : 3;
        const hasDrawnOnce = chances < 3;
        const previewEl = document.getElementById('starter-draw-preview');
        const nameEl = document.getElementById('starter-draw-name');
        const descEl = document.getElementById('starter-draw-desc');
        const drawBtn = document.getElementById('btn-draw-egg');
        const confirmBtn = document.getElementById('btn-confirm-egg');

        if (hasDrawnOnce && pet.currentSkin) {
            const cfg = this.getSkinConfig(pet.currentSkin);
            if (previewEl) previewEl.innerHTML = window.PetRenderer.renderSvg(cfg.id, [], 0, 150, { level: 1 });
            if (nameEl) nameEl.textContent = `${cfg.icon || '🐾'} ${cfg.name}`;
            if (descEl) descEl.textContent = cfg.desc || '已唤醒的神秘伙伴！';
            if (confirmBtn) confirmBtn.style.display = 'inline-flex';
        } else {
            if (previewEl) previewEl.innerHTML = window.PetRenderer.renderSvg('default_cat', [], 0, 145, { level: 0 });
            if (nameEl) nameEl.textContent = '神秘宠物蛋';
            if (descEl) descEl.textContent = '点击下方按钮唤醒你的专属伙伴（每轮最多 3 次抽蛋机会）';
            if (confirmBtn) confirmBtn.style.display = 'none';
        }

        if (drawBtn) {
            drawBtn.textContent = chances > 0 ? `🥚 随机抽蛋 (剩余 ${chances} 次)` : '抽蛋次数已用完';
            drawBtn.disabled = chances <= 0;
        }
    },

    async drawStarterEgg() {
        try {
            const res = await fetch('/api/student/starter/draw', { method: 'POST' });
            const data = await res.json();
            if (!data.success) {
                alert(data.message || '抽蛋失败');
                return;
            }
            this.applyStudentUpdate(data.student);
            this.playAudioReward();
            if (data.autoConfirmed) {
                this.closeModal('modal-starter-adopt');
                this.updateUi();
                this.triggerBubble('🎉 3次抽蛋结束，已自动锁定最终伙伴！');
            } else {
                this.renderDrawEggPanel();
            }
        } catch (err) {
            console.error('抽蛋失败', err);
        }
    },

    async confirmStarterEgg() {
        try {
            const res = await fetch('/api/student/starter/confirm', { method: 'POST' });
            const data = await res.json();
            if (data.success) {
                this.applyStudentUpdate(data.student);
                this.closeModal('modal-starter-adopt');
                this.playAudioReward();
                this.updateUi();
            } else {
                alert(data.message || '确认领养失败');
            }
        } catch (err) {
            console.error('确认领养失败', err);
        }
    },

    // ── 个人满级图鉴、A4 奖状与进化庆祝 ───────────────────────────

    openDexModal() {
        const container = document.getElementById('dex-items-container');
        const emptyTip = document.getElementById('dex-empty-tip');
        if (!container) return;

        const dex = (this.student && this.student.pet && Array.isArray(this.student.pet.dex)) ? this.student.pet.dex : [];
        if (dex.length === 0) {
            container.innerHTML = '';
            if (emptyTip) emptyTip.style.display = 'block';
        } else {
            if (emptyTip) emptyTip.style.display = 'none';
            container.innerHTML = dex.map(item => {
                const cfg = this.getSkinConfig(item.skinId);
                const stageName = this.getSkinStageName(cfg, 10);
                const dateStr = item.completedAt ? new Date(item.completedAt).toLocaleDateString('zh-CN') : '';
                return `
                    <div class="plaza-card" style="text-align:center;">
                        <div style="font-size:12px; color:#d97706; font-weight:700;">第 ${item.generation || 1} 轮 · Lv.10 满级</div>
                        <div style="display:flex; justify-content:center; margin:8px 0;">
                            ${window.PetRenderer.renderSvg(item.skinId, [], 0, 105, { level: 10 })}
                        </div>
                        <div style="font-weight:700; font-size:15px;">${stageName}</div>
                        <div style="font-size:12px; color:#64748b; margin:4px 0 10px;">达成日期：${dateStr}</div>
                        <button class="btn-dock highlight" style="width:100%; justify-content:center;" onclick="window.studentApp.openCertificateModal('${item.skinId}', '${item.completedAt || ''}')">
                            📜 查看并打印奖状
                        </button>
                    </div>
                `;
            }).join('');
        }
        this.openModal('modal-dex');
    },

    openCertificateModal(skinId, completedAt) {
        const cfg = this.getSkinConfig(skinId);
        const stageName = this.getSkinStageName(cfg, 10);
        const classEl = document.getElementById('cert-class-name');
        const stuEl = document.getElementById('cert-student-name');
        const petEl = document.getElementById('cert-pet-name');
        const previewEl = document.getElementById('cert-pet-preview');
        const dateEl = document.getElementById('cert-date-text');

        if (classEl) classEl.textContent = (this.config && this.config.className) || '班级';
        if (stuEl) stuEl.textContent = (this.student && this.student.displayName) || '同学';
        if (petEl) petEl.textContent = stageName;
        if (previewEl) previewEl.innerHTML = window.PetRenderer.renderSvg(skinId, [], 0, 150, { level: 10 });
        if (dateEl) {
            const d = completedAt ? new Date(completedAt) : new Date();
            dateEl.textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
        }
        this.openModal('modal-certificate');
    },

    openEvolutionModal(data) {
        const cfg = this.getSkinConfig(data.skinId || (this.student && this.student.pet && this.student.pet.currentSkin));
        const newLv = Number(data.newLevel) || 1;
        const stageName = this.getSkinStageName(cfg, newLv);
        const badgeEl = document.getElementById('evo-celebrate-badge');
        const titleEl = document.getElementById('evo-celebrate-title');
        const petEl = document.getElementById('evo-celebrate-pet');
        const descEl = document.getElementById('evo-celebrate-desc');

        if (data.reachedMax) {
            if (badgeEl) badgeEl.textContent = '👑 满级荣耀 · 图鉴点亮 👑';
            if (titleEl) titleEl.textContent = `${stageName} 达成 Lv.10 满级！`;
            if (descEl) descEl.textContent = '已永久收录至个人荣誉图鉴，可随时打印满级奖状并开启下一轮新伙伴领养！';
        } else if (data.oldLevel === 0) {
            if (badgeEl) badgeEl.textContent = '🥚 破壳而出 ✨';
            if (titleEl) titleEl.textContent = `你的 ${stageName} 孵化啦！`;
            if (descEl) descEl.textContent = `当前等级 Lv.${newLv}，继续保持课堂好习惯让它变得更强大吧！`;
        } else {
            if (badgeEl) badgeEl.textContent = '✨ 形态突破 · 进化成功 ✨';
            if (titleEl) titleEl.textContent = `进化为「${stageName}」！`;
            if (descEl) descEl.textContent = `等级突破至 Lv.${newLv}，解锁全新高阶形态！`;
        }
        if (petEl) petEl.innerHTML = window.PetRenderer.renderSvg(cfg.id, [], 0, 165, { level: newLv });
        this.playAudioReward();
        this.openModal('modal-evolution');
    },

    async startNextRound() {
        if (!confirm('当前满级伙伴已保存在【图鉴】中，确定要开启新一轮宠物领养吗？')) return;
        try {
            const res = await fetch('/api/student/pet/next-round', { method: 'POST' });
            const data = await res.json();
            if (data.success) {
                this.applyStudentUpdate(data.student);
                this.updateUi();
            } else {
                alert(data.message || '开启下一轮失败');
            }
        } catch (err) {
            console.error('开启下一轮失败', err);
        }
    },

    async chooseStarter(skinId) {
        try {
            const res = await fetch('/api/student/starter/choose', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ skinId })
            });
            const data = await res.json();
            if (data.success) {
                this.applyStudentUpdate(data.student);
                this.closeModal('modal-starter-adopt');
                this.playAudioReward();
                this.updateUi();
                const cfg = this.getSkinConfig(skinId);
                this.triggerBubble(`太棒啦！${cfg.name}的宠物蛋加入庭院啦，攒够 30 经验就能破壳孵化！`);
                this.triggerPetJump();
            } else {
                alert(data.message || '领养失败');
            }
        } catch (e) {
            console.error('领养初始伙伴失败', e);
        }
    }

    // ── 物种图鉴与衣橱 ──────────────────────────────────────
});
