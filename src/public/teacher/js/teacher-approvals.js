// 教师机改密审批队列与桌面/标题提醒模块
Object.assign(TeacherApp.prototype, {
    applyPwdResetQueueState(data) {
        const next = {
            requests: Array.isArray(data?.requests) ? data.requests : [],
            trustedCount: Number(data?.trustedCount) || 0,
            reviewCount: Number(data?.reviewCount) || 0,
            totalCount: Number(data?.totalCount) || 0,
            autoApproveEnabled: Boolean(data?.autoApproveEnabled),
            autoApprovedCount: Number(data?.autoApprovedCount) || 0,
            recentAutoApproved: Array.isArray(data?.recentAutoApproved) ? data.recentAutoApproved : []
        };
        this.pwdResetQueue = next;
        this.updatePwdResetBadge();

        const modal = document.getElementById('modal-pwd-reset-requests');
        if (modal && modal.classList.contains('active')) {
            this.renderPwdResetModal();
        }
    },

    updatePwdResetBadge() {
        const total = this.pwdResetQueue?.totalCount || 0;
        const autoEnabled = Boolean(this.pwdResetQueue?.autoApproveEnabled);
        const badge = document.getElementById('pwd-reset-badge');
        const btn = document.getElementById('btn-pwd-reset-queue');
        if (badge) {
            badge.textContent = String(total);
            badge.style.display = total > 0 ? 'inline-flex' : 'none';
        }
        if (btn) {
            btn.classList.toggle('has-pending', total > 0);
            btn.title = autoEnabled
                ? '当前为自动审批模式（点击查看拦截项或切换为手动审批）'
                : '当前为手动审批模式（点击查看并审批学生密码重置申请）';
        }
        this.updateTitleAlertState();
    },

    initApprovalAlerts() {
        this.updateNotifyButtonState();
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
            document.addEventListener('click', () => {
                if (this.notifyEnabled && Notification.permission === 'default') {
                    this.requestNotificationPermission(true);
                }
            }, { once: true });
        }
    },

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
    },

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
    },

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
    },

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
    },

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
    },

    stopTitleFlashing() {
        if (this.titleFlashTimer) {
            clearInterval(this.titleFlashTimer);
            this.titleFlashTimer = null;
        }
        this.titleFlashFlag = false;
    },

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
    },

    async fetchPwdResetQueue() {
        const { ok, data } = await this.apiFetch('/api/teacher/pwd-reset-requests', { silentError: true });
        if (ok && data?.success) {
            this.applyPwdResetQueueState(data);
        }
    },

    async openPwdResetModal() {
        await this.fetchPwdResetQueue();
        this.renderPwdResetModal();
        const modal = document.getElementById('modal-pwd-reset-requests');
        if (modal) modal.classList.add('active');
    },

    async togglePwdResetAutoApprove(enabled) {
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/pwd-reset-requests/auto-approve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled: Boolean(enabled) })
        });
        if (ok && data?.success) {
            this.applyPwdResetQueueState(data);
            this.showToast(data.message || (enabled ? '已开启自动审批' : '已切换为手动审批'), 'success');
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '切换审批模式失败', 'error');
        }
    },

    renderPwdResetModal() {
        const body = document.getElementById('pwd-reset-modal-body');
        if (!body) return;
        const autoEnabled = Boolean(this.pwdResetQueue?.autoApproveEnabled);
        const list = this.pwdResetQueue?.requests || [];
        const recentAuto = this.pwdResetQueue?.recentAutoApproved || [];
        const autoCount = this.pwdResetQueue?.autoApprovedCount || recentAuto.length;

        const modeBarHtml = `
            <div class="pwd-reset-mode-bar">
                <div class="pwd-reset-mode-info">
                    <div class="pwd-reset-mode-title">审批模式：${autoEnabled ? '自动审批' : '手动审批'}</div>
                    <div class="pwd-reset-mode-desc">${
                        autoEnabled
                            ? '已验证且唯一的常用设备自动通过；共享 IP 仅作记录。首次验证、换机、重复设备及 30 分钟内重复申请由老师审批。'
                            : '所有学生的密码重置申请均进入下方队列，等待老师核对后手动批准。'
                    }</div>
                </div>
                <div class="pwd-reset-mode-switch" role="group" aria-label="密码重置审批模式">
                    <button type="button" class="pwd-reset-mode-btn${!autoEnabled ? ' is-active' : ''}" onclick="window.teacherApp.togglePwdResetAutoApprove(false)">手动审批</button>
                    <button type="button" class="pwd-reset-mode-btn${autoEnabled ? ' is-active is-auto' : ''}" onclick="window.teacherApp.togglePwdResetAutoApprove(true)">自动审批</button>
                </div>
            </div>
        `;

        const renderRow = (item) => {
            const safeName = this.escapeHtml(item.displayName || item.username || '');
            const shortDev = item.shortDeviceId ? this.escapeHtml(item.shortDeviceId) : '无设备码';
            const ipText = item.ip ? this.escapeHtml(item.ip) : '未知IP';
            const timeText = item.requestedAt ? new Date(item.requestedAt).toLocaleTimeString('zh-CN', { hour12: false }) : '';

            const trustLevel = item.trustLevel || 'unbound';
            const tagClass = trustLevel === 'conflict'
                ? 'is-conflict'
                : trustLevel === 'mismatch'
                    ? 'is-mismatch'
                    : trustLevel === 'trusted'
                        ? 'is-trusted'
                        : 'is-unbound';
            const rowClass = trustLevel === 'conflict' ? ' is-conflict' : '';
            const seatLabel = item.trustLabel || (item.isTrusted ? '本人常用机位' : '待核验');
            const interceptHtml = item.interceptReason
                ? `<div class="pwd-reset-warning">拦截原因：${this.escapeHtml(item.interceptReason)}</div>`
                : '';
            const approveLabel = '批准设密';
            return `
                <div class="pwd-reset-item${rowClass}">
                    <div class="pwd-reset-info">
                        <div class="pwd-reset-name">
                            <span>${safeName}</span>
                            <span class="pwd-reset-tag ${tagClass}">${this.escapeHtml(seatLabel)}</span>
                        </div>
                        <div class="pwd-reset-meta">机器码 ${shortDev} · IP ${ipText} · ${timeText}</div>
                        ${interceptHtml}
                    </div>
                    <div class="pwd-reset-actions">
                        <button class="score-btn btn-plus" style="padding:6px 12px; font-size:12px;" onclick="window.teacherApp.approvePwdReset(${Number(item.studentId)})">${approveLabel}</button>
                        <button class="score-btn btn-minus" style="padding:6px 12px; font-size:12px;" onclick="window.teacherApp.rejectPwdReset(${Number(item.studentId)})">拒绝</button>
                    </div>
                </div>
            `;
        };

        const queueHtml = list.length === 0
            ? '<div style="text-align:center; color:var(--text-muted); padding:28px;">暂无待手动审批的密码重置申请</div>'
            : '<div class="pwd-reset-section"><div class="pwd-reset-section-head"><span>核对学生后批准，机位只作记录</span><button type="button" class="score-btn btn-plus" id="btn-approve-listed-resets">一键批准</button></div><div class="pwd-reset-list">' + list.map(renderRow).join('') + '</div></div>';

        const autoHistoryHtml = recentAuto.length > 0
            ? `
                <details class="pwd-reset-auto-history">
                    <summary>本节课已自动通过（${autoCount}）</summary>
                    <div class="pwd-reset-list">
                        ${recentAuto.map(item => {
                            const safeName = this.escapeHtml(item.displayName || item.username || '');
                            const label = this.escapeHtml(item.trustLabel || '自动通过');
                            const ipText = item.ip ? this.escapeHtml(item.ip) : '未知IP';
                            const timeText = item.approvedAt ? new Date(item.approvedAt).toLocaleTimeString('zh-CN', { hour12: false }) : '';
                            return `
                                <div class="pwd-reset-item">
                                    <div class="pwd-reset-info">
                                        <div class="pwd-reset-name">
                                            <span>${safeName}</span>
                                            <span class="pwd-reset-tag is-trusted">${label}</span>
                                        </div>
                                        <div class="pwd-reset-meta">IP ${ipText} · ${timeText}</div>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </details>
            `
            : '';

        body.innerHTML = modeBarHtml + queueHtml + autoHistoryHtml;
        const bulkButton = body.querySelector('#btn-approve-listed-resets');
        const studentIds = list.map(item => Number(item.studentId));
        if (bulkButton) {
            bulkButton.disabled = Boolean(this.pwdBulkApproving);
            bulkButton.addEventListener('click', () => this.approveListedPwdResets(studentIds, bulkButton));
        }
    },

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
    },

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
    },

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
    },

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
    },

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
});
