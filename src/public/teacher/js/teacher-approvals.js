// 教师机改密审批队列与桌面/标题提醒模块
Object.assign(TeacherApp.prototype, {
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
    },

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
