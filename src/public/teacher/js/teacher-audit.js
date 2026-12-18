// 教师机审核与审计：装扮审核、审计流水追缴撤销与荣耀排行榜
Object.assign(TeacherApp.prototype, {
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
    },

    async fetchPendingOutfitsCount() {
        const { ok, data } = await this.apiFetch('/api/teacher/outfits/pending', { silentError: true });
        if (ok && data?.success && Array.isArray(data.outfits)) {
            this.updatePendingOutfitsBadge(data.outfits.length);
        }
    },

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
                        <div style="font-weight:800; font-size:15px; color:var(--text-main);">${this.escapeHtml(o.name)}</div>
                        <div style="font-size:12px; color:var(--text-muted);">
                            作者: <strong>${this.escapeHtml(o.authorName)}</strong> (${this.escapeHtml(o.authorUsername)}) · 提交时间: ${new Date(o.publishedAt).toLocaleTimeString()}
                        </div>
                        <div class="ai-badge">
                            🤖 AI预审: ${this.escapeHtml(aiResult.reason || '合规')} (${aiResult.score || 90}分)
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
    },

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
    },

    // ── 随机点名 ──────────────────────────────────────────────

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
    },

    updateAuditSelectedCount() {
        const el = document.getElementById('audit-selected-count');
        if (el) el.textContent = String(this.selectedAuditLogIds ? this.selectedAuditLogIds.size : 0);
    },

    toggleAuditLogSelect(logId, checked) {
        if (!this.selectedAuditLogIds) this.selectedAuditLogIds = new Set();
        if (checked) {
            this.selectedAuditLogIds.add(logId);
        } else {
            this.selectedAuditLogIds.delete(logId);
        }
        this.updateAuditSelectedCount();
    },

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
    },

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
    },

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
    },

    toggleAuditDeviceFilter(deviceId) {
        const select = document.getElementById('audit-filter-device');
        if (!select || !deviceId) return;
        select.value = select.value === deviceId ? '' : deviceId;
        this.loadAuditLogs();
    },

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
    },

    async revertSingleAuditLog(logId) {
        if (!confirm('确认撤销该记录并原路追缴资产吗？')) return;
        await this.executeRevertLogs([logId]);
    },

    async batchRevertSelectedLogs() {
        const ids = Array.from(this.selectedAuditLogIds || []);
        if (ids.length === 0) {
            alert('请先勾选需要追缴撤销的消费或互动记录');
            return;
        }
        if (!confirm(`确认批量追缴并撤销选中的 ${ids.length} 条记录吗？`)) return;
        await this.executeRevertLogs(ids);
    },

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
    },

    // ── 系统设置 ──────────────────────────────────────────────

    openTeacherLeaderboard(boardId = null) {
        this.openModal('modal-teacher-leaderboard');
        this.loadTeacherLeaderboard(boardId || this.activeTeacherLbBoard || 'honor');
    },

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
                : (activeId === 'darkhorse' ? `<span>当前冲刺周期：${this.escapeHtml(data.currentPeriodKey)}</span>` : '');
            descEl.innerHTML = `<span>${data.board.icon} ${this.escapeHtml(data.board.desc)}（展示前 10 名）</span>${extra}`;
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
    },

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
    },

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
});
