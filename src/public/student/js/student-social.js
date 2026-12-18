// 学生端邻里串门、装扮广场与排行榜模块
Object.assign(StudentApp.prototype, {
    async praiseNeighborStyle(targetStudentId) {
        if (!this.canTriggerAction()) return;
        this.startActionCooldown(2000);
        try {
            const res = await fetch('/api/student/visit-interact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ targetStudentId, actionType: 'praise_style' })
            });
            const data = await res.json();
            if (data.success) {
                this.playAudioReward();
                alert(data.message);
            } else {
                alert(data.message || '夸赞失败');
            }
        } catch (e) {
            console.error('夸夸穿搭失败', e);
        }
    },

    openPlaza(defaultTab = 'neighbors') {
        this.openModal('modal-plaza');
        this.switchPlazaTab(defaultTab);
    },

    switchPlazaTab(tab) {
        const btnNeighbors = document.getElementById('tab-btn-neighbors');
        const btnOutfits = document.getElementById('tab-btn-outfits');
        const neighborsGrid = document.getElementById('neighbors-items-container');
        const outfitsGrid = document.getElementById('plaza-items-container');

        if (tab === 'neighbors') {
            if (btnNeighbors) btnNeighbors.classList.add('active');
            if (btnOutfits) btnOutfits.classList.remove('active');
            if (neighborsGrid) neighborsGrid.style.display = 'grid';
            if (outfitsGrid) outfitsGrid.style.display = 'none';
            this.loadNeighborsList();
        } else {
            if (btnNeighbors) btnNeighbors.classList.remove('active');
            if (btnOutfits) btnOutfits.classList.add('active');
            if (neighborsGrid) neighborsGrid.style.display = 'none';
            if (outfitsGrid) outfitsGrid.style.display = 'grid';
            this.loadOutfitsPlaza();
        }
    },

    async loadNeighborsList() {
        const container = document.getElementById('neighbors-items-container');
        container.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:30px;">正在加载班级同学的小窝...</div>';

        try {
            const res = await fetch('/api/student/classmates');
            const data = await res.json();
            this.classmates = data.classmates || [];

            let html = '';
            this.classmates.forEach(c => {
                if (c.id === this.student.id) return;
                const pet = c.pet || {};
                const skinCfg = this.getSkinConfig(pet.currentSkin || 'default_cat');
                const sceneInfo = this.resolvePetScene(pet);
                const frameId = pet.currentFrame || 'default_wood';
                const titleCfg = this.getTitleConfig(pet.currentTitle);
                const titleHtml = titleCfg
                    ? `<span class="title-badge ${titleCfg.style || 'cozy'}">${titleCfg.icon} ${titleCfg.name}</span>`
                    : '';
                const rankHtml = c.rankInfo
                    ? `<span class="rank-badge" style="background:${c.rankInfo.bg}; color:${c.rankInfo.color};">${c.rankInfo.icon} ${c.rankInfo.name}</span>`
                    : '';
                const ribbonsHtml = Array.isArray(c.honorBadges) && c.honorBadges.length > 0
                    ? `<div class="honor-ribbons">${c.honorBadges.map(b => `<span class="honor-ribbon top-${b.rank}">${this.escapeHtml(b.label)}</span>`).join('')}</div>`
                    : '';
                html += `
                    <div class="plaza-card frame-${frameId}">
                        <div class="plaza-pet-box" style="background-image: linear-gradient(rgba(255,255,255,0.16), rgba(255,255,255,0.16)), url('${sceneInfo.bgUrl}'); background-size: cover; background-position: center; border-radius: 14px;">
                            ${window.PetRenderer.renderSvg(pet.currentSkin, pet.accessories, pet.colorHue, 100, this.getPetRenderOptions(pet, { level: pet.level || 1 }))}
                        </div>
                        <div class="plaza-card-name" style="font-weight:800; font-size:15px;">${this.escapeHtml(c.displayName)}</div>
                        <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:4px;">${rankHtml}${titleHtml}${c.activeSet ? `<span class="set-bonus-badge" style="background:${c.activeSet.bg}; color:${c.activeSet.color};">${c.activeSet.icon} ${c.activeSet.badgeText}</span>` : ''}</div>
                        ${ribbonsHtml}
                        <div style="font-size:12px; color:var(--ink-sub);">
                            ${skinCfg.icon} ${skinCfg.name} · <strong>Lv.${pet.level || 1}</strong>
                        </div>
                        <div style="font-size:11px; color:var(--ink-muted);">${sceneInfo.icon} ${sceneInfo.sceneName} · 饱腹度 ${pet.fullness ?? 80}%</div>
                        <div style="display:flex; gap:6px; width:100%; margin-top:6px;">
                            <button class="btn-visit" style="flex:1;" onclick="window.studentApp.enterVisitMode(${c.id})">
                                🏡 串门
                            </button>
                            <button class="btn-visit" style="background:#FEF3C7; color:#92400E; border-color:#F59E0B;" onclick="window.studentApp.praiseNeighborStyle(${c.id})" title="免费夸赞TA的穿搭，对方+2币">
                                ✨ 夸夸
                            </button>
                        </div>
                    </div>
                `;
            });
            container.innerHTML = html || '<div style="grid-column:1/-1; text-align:center; padding:30px;">暂无其他同学在线</div>';
        } catch (e) {
            container.innerHTML = '<div style="grid-column:1/-1; text-align:center; color:#DC2626;">加载同学列表失败</div>';
        }
    },

    enterVisitMode(targetStudentId) {
        const target = this.classmates.find(c => c.id === Number(targetStudentId));
        if (!target) return;
        this.visitingHost = target;
        this.closeModal('modal-plaza');
        this.updateUi();
        this.playAudioPurr();
    },

    exitVisitMode() {
        this.visitingHost = null;
        this.updateUi();
    },

    async handleVisitInteract(actionType = 'highfive') {
        if (!this.visitingHost) return;
        if (!this.canTriggerAction()) return;
        this.startActionCooldown(2000);

        try {
            const res = await fetch('/api/student/visit-interact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    targetStudentId: this.visitingHost.id,
                    actionType
                })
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

            this.applyStudentUpdate(data.student);
            this.visitingHost = data.targetStudent;

            const hostWrap = document.getElementById('pet-hero-wrap');
            const visitorWrap = document.getElementById('visitor-pet-wrap');

            if (actionType === 'highfive') {
                this.updateUi();
                // 两只小宠物向中间靠拢并同时欢呼跃起
                hostWrap.style.left = '56%';
                visitorWrap.style.left = '44%';
                hostWrap.classList.add('is-jumping');
                visitorWrap.classList.add('is-jumping');
                this.triggerBubble(data.message || '🤝 贴贴击掌成功！');
                this.playAudioReward();
                setTimeout(() => {
                    hostWrap.classList.remove('is-jumping');
                    visitorWrap.classList.remove('is-jumping');
                }, 900);
            } else if (actionType === 'praise_style') {
                this.updateUi();
                hostWrap.classList.add('is-jumping');
                this.triggerBubble(data.message || '✨ 夸夸穿搭成功！对方获得 +2 课堂币');
                this.playAudioReward();
                setTimeout(() => hostWrap.classList.remove('is-jumping'), 900);
            } else {
                // 投喂爱心零食
                this.launchFoodProjectile('🎁', () => {
                    this.updateUi();
                    hostWrap.classList.add('is-eating');
                    this.triggerBubble('🎁 谢谢你的美味零食！太开心啦~');
                    this.playAudioEat();
                    setTimeout(() => hostWrap.classList.remove('is-eating'), 1100);
                });
            }
        } catch (e) {
            console.error('串门互动失败', e);
        }
    },

    async loadOutfitsPlaza() {
        const container = document.getElementById('plaza-items-container');
        container.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:30px;">正在加载装扮展廊...</div>';

        try {
            const res = await fetch('/api/outfits/plaza');
            const data = await res.json();
            const outfits = data.outfits || [];

            if (outfits.length === 0) {
                container.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:30px; color:var(--ink-sub);">展廊暂无已上架作品，快在装扮时间提交第一个创意造型吧！</div>';
                return;
            }

            let html = '';
            outfits.forEach(o => {
                const comp = o.components || {};
                const hasLiked = o.likedUserIds && o.likedUserIds.includes(this.student.id);

                html += `
                    <div class="plaza-card">
                        <div class="plaza-pet-box">
                            ${window.PetRenderer.renderSvg(comp.skinId, comp.accessories, comp.colorHue, 105)}
                        </div>
                        <div style="font-weight:800; font-size:15px;">${this.escapeHtml(o.name)}</div>
                        <div style="font-size:12px; color:var(--ink-sub);">
                            设计师: <strong>${this.escapeHtml(o.authorName)}</strong>
                        </div>
                        <div style="display:flex; justify-content:space-between; width:100%; align-items:center; margin-top:6px;">
                            <span style="font-size:12px; font-weight:800; color:#D97706;">❤️ ${o.likes || 0} 赞</span>
                            <button class="btn-like" onclick="window.studentApp.likeOutfit('${this.escapeHtml(o.id)}')" ${hasLiked ? 'disabled style="opacity:0.55;"' : ''}>
                                ${hasLiked ? '已赞赏' : '👍 赞赏(+2币)'}
                            </button>
                        </div>
                    </div>
                `;
            });
            container.innerHTML = html;
        } catch (e) {
            container.innerHTML = '<div style="grid-column:1/-1; text-align:center; color:#DC2626;">广场加载失败</div>';
        }
    },

    async likeOutfit(outfitId) {
        if (!this.canTriggerAction()) return;
        this.startActionCooldown(2000);

        try {
            const res = await fetch('/api/outfits/like', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ outfitId })
            });
            const data = await res.json();
            if (data.success) {
                this.playAudioPurr();
                this.loadOutfitsPlaza();
            } else if (res.status === 429) {
                this.triggerBubble(data.message);
            } else {
                alert(data.message);
            }
        } catch (e) {
            console.error('点赞失败', e);
        }
    },

    // ── 修改密码与成长日志 ────────────────────────────────────

    openLeaderboardModal(boardId = null) {
        this.openModal('modal-leaderboard');
        const visible = Array.isArray(this.config?.visibleBoards)
            ? this.config.visibleBoards
            : ['honor', 'darkhorse', 'collection', 'popularity'];
        const target = boardId || this.activeStudentLbBoard || visible[0] || 'honor';
        this.loadStudentLeaderboard(target);
    },

    async loadStudentLeaderboard(boardId = 'honor') {
        const tabsEl = document.getElementById('student-lb-tabs');
        const descEl = document.getElementById('student-lb-desc');
        const listEl = document.getElementById('student-lb-list');
        const myBarEl = document.getElementById('student-lb-mybar');
        if (!listEl) return;

        listEl.innerHTML = '<div style="text-align:center; padding:26px; color:#64748b;">正在加载荣耀榜单...</div>';

        try {
            const res = await fetch(`/api/student/leaderboard?board=${encodeURIComponent(boardId)}`);
            const data = await res.json();
            if (!data.success) return;

            if (data.closed || !Array.isArray(data.visibleBoards) || data.visibleBoards.length === 0) {
                if (tabsEl) tabsEl.innerHTML = '';
                if (descEl) descEl.innerHTML = '';
                listEl.innerHTML = '<div style="text-align:center; padding:34px; color:#64748b;">老师暂未开放榜单展示</div>';
                if (myBarEl) myBarEl.style.display = 'none';
                return;
            }

            const activeId = data.board?.id || data.visibleBoards[0];
            this.activeStudentLbBoard = activeId;
            if (!this.config) this.config = {};
            this.config.visibleBoards = data.visibleBoards;

            const allTypes = window.LEADERBOARD_TYPES || [];
            if (tabsEl) {
                tabsEl.innerHTML = data.visibleBoards.map(id => {
                    const meta = allTypes.find(t => t.id === id) || { id, name: id, icon: '🏆' };
                    return `<button class="lb-tab-btn ${id === activeId ? 'active' : ''}" onclick="window.studentApp.loadStudentLeaderboard('${id}')">${meta.icon} ${meta.name}</button>`;
                }).join('');
            }

            if (descEl && data.board) {
                const extra = data.gradeInfo
                    ? `<span>覆盖同年级 ${data.gradeInfo.classCount} 个班级</span>`
                    : (activeId === 'darkhorse' ? `<span>当前冲刺周期：${this.escapeHtml(data.currentPeriodKey)}</span>` : '');
                descEl.innerHTML = `<span>${data.board.icon} ${this.escapeHtml(data.board.desc)}</span>${extra}`;
            }

            const topList = Array.isArray(data.topList) ? data.topList : [];
            if (topList.length === 0) {
                listEl.innerHTML = '<div style="text-align:center; padding:30px; color:#64748b;">暂无上榜数据</div>';
            } else {
                listEl.innerHTML = topList.map(row => {
                    const pet = row.pet || {};
                    const scene = this.resolvePetScene(pet);
                    const frameId = pet.currentFrame || 'default_wood';
                    const titleCfg = this.getTitleConfig(pet.currentTitle);
                    const titleHtml = titleCfg
                        ? `<span class="title-badge ${titleCfg.style || 'cozy'}">${titleCfg.icon} ${titleCfg.name}</span>`
                        : '';
                    const rankHtml = row.rankInfo
                        ? `<span class="rank-badge" style="background:${row.rankInfo.bg}; color:${row.rankInfo.color};">${row.rankInfo.icon} ${row.rankInfo.name}</span>`
                        : '';
                    const ribbonsHtml = Array.isArray(row.honorBadges) && row.honorBadges.length > 0
                        ? row.honorBadges.slice(0, 2).map(b => `<span class="honor-ribbon top-${b.rank}">${this.escapeHtml(b.label)}</span>`).join('')
                        : '';
                    const classTag = row.className ? `<span style="font-size:11px; color:#64748B;">[${this.escapeHtml(row.className)}]</span>` : '';
                    const topClass = row.rank <= 3 ? `lb-top-${row.rank}` : '';

                    return `
                        <div class="lb-row frame-${frameId} ${topClass}">
                            <div class="lb-rank-num">${row.rank <= 3 ? ['🥇', '🥈', '🥉'][row.rank - 1] : row.rank}</div>
                            <div class="lb-avatar-mini" style="background-image: url('${scene.bgUrl}');">
                                ${window.PetRenderer.renderSvg(pet.currentSkin, pet.accessories, pet.colorHue, 40, this.getPetRenderOptions(pet, { level: pet.level || 1 }))}
                            </div>
                            <div class="lb-info">
                                <div class="lb-name-line">
                                    <span class="card-name" style="max-width:none;">${this.escapeHtml(row.displayName)}</span>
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

            if (myBarEl) {
                if (data.myRank) {
                    const m = data.myRank;
                    const gapText = m.rank === 1
                        ? '🎉 当前你就是本榜第 1 名！继续保持！'
                        : `距离第 ${m.rank - 1} 名还差 <strong>${m.gapToPrev}</strong> ${data.board?.unit || '分'}`;
                    const tierText = m.nextRankInfo
                        ? `距「${m.nextRankInfo.icon} ${m.nextRankInfo.name}」还差 <strong>${m.gapToNextTier}</strong> 荣耀值`
                        : '👑 已达成最高段位「荣耀王者」！';
                    myBarEl.style.display = 'flex';
                    myBarEl.innerHTML = `
                        <div style="display:flex; flex-direction:column; gap:4px;">
                            <div style="font-weight:900; font-size:14px; color:#0F172A;">
                                我的当前名次：第 <span style="color:#D97706; font-size:17px;">${m.rank}</span> 名（当前 ${m.score} ${data.board?.unit || '分'}）
                            </div>
                            <div style="font-size:12px; color:#475569;">${gapText} · ${tierText}</div>
                        </div>
                        <span class="rank-badge" style="background:${m.rankInfo.bg}; color:${m.rankInfo.color}; font-size:12px; padding:4px 12px;">
                            ${m.rankInfo.icon} ${m.rankInfo.name}
                        </span>
                    `;
                } else {
                    myBarEl.style.display = 'none';
                }
            }
        } catch (e) {
            console.error('加载排行榜失败', e);
            listEl.innerHTML = '<div style="text-align:center; padding:26px; color:#DC2626;">加载榜单失败</div>';
        }
    }
});
