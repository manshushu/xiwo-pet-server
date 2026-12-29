// 教师机课堂管控：学生网格、加减分、模式切换、随机点名与设置导入导出
Object.assign(TeacherApp.prototype, {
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
            ? `<div class="honor-ribbons">${student.honorBadges.slice(0, 2).map(b => `<span class="honor-ribbon top-${b.rank}">${this.escapeHtml(b.label)}</span>`).join('')}</div>`
            : '';
        const unlock = student.homeworkUnlock;
        const hwUnlockHtml = unlock
            ? `<span class="hw-unlock-badge ${unlock.level === 'excellent' ? 'excellent' : ''}" title="${this.escapeHtml(unlock.reason || '作业已检查通过')}">${unlock.source === 'exam_submission' ? '✅ 交卷解锁' : unlock.level === 'excellent' ? '🌟 作业优秀' : '✅ 作业解锁'}</span>`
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
                    <span class="card-no">${this.escapeHtml(student.username)}</span>
                    <span class="card-name" title="${this.escapeHtml(student.displayName)}">${this.escapeHtml(String(student.displayName || '').replace(/^\d+号\s*/, ''))}</span>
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
    },

    renderGrid() {
        const container = document.getElementById('students-grid-container');
        if (!container) return;

        container.innerHTML = this.students.map(student => this.renderStudentCardHtml(student)).join('');
        this.updateSelectionBar();
    },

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
    },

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
    },

    selectAllStudents() {
        this.students.forEach(s => this.selectedStudentIds.add(s.id));
        document.querySelectorAll('.student-card').forEach(c => c.classList.add('selected'));
        this.updateSelectionBar();
    },

    clearSelection() {
        this.selectedStudentIds.clear();
        document.querySelectorAll('.student-card').forEach(c => c.classList.remove('selected'));
        this.updateSelectionBar();
    },

    updateSelectionBar() {
        const bar = document.getElementById('floating-scoring-bar');
        const countEl = document.getElementById('selected-students-count');
        const count = this.selectedStudentIds.size;

        countEl.textContent = `已选 ${count} 人`;
        if (count > 0) {
            bar.classList.add('active');
        } else {
            bar.classList.remove('active');
        }
    },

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
    },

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
    },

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
    },

    stopCountdown() {
        if (this.countdownTimer) {
            clearInterval(this.countdownTimer);
            this.countdownTimer = null;
        }
        const el = document.getElementById('mode-countdown-timer');
        if (el) el.style.display = 'none';
    },

    // ── 装扮审核 ──────────────────────────────────────────────

    openRandomPicker() {
        this.openModal('modal-random-picker');
        this.startRandomRoll();
    },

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
    },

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
    },

    async pickFinalRandomStudent() {
        const { ok, authExpired, networkError, data } = await this.apiFetch('/api/teacher/random-pick', { method: 'POST' });
        if (ok && data.success) {
            this.randomSelectedStudent = data.student;
            this.renderRandomStage(data.student, 138, true);
        } else if (!authExpired && !networkError) {
            this.showToast(data?.message || '随机抽取失败，请重试', 'error');
        }
    },

    async rewardRandomPick(coins = 2) {
        if (!this.randomSelectedStudent) return;
        const ok = await this.applySingleScore(this.randomSelectedStudent.id, coins, 5, '随机提问精彩作答');
        if (ok) {
            this.closeModal('modal-random-picker');
        }
    },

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
    },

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
                const label = student.homeworkUnlock.source === 'exam_submission' ? '✅ 考试已交卷（已解锁自由活动）' : student.homeworkUnlock.level === 'excellent' ? '🌟 作业优秀（已解锁自由活动）' : '✅ 作业合格（已解锁自由活动）';
                unlockText.textContent = label;
            } else {
                unlockRow.style.display = 'none';
            }
        }

        this.openModal('modal-single-student');
    },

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
    },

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
    },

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
    },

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
    },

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
    },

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
    },

    // ── 名单导入 ──────────────────────────────────────────────

    openRosterModal() {
        this.openModal('modal-roster');
    },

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
    },

    // ── 日志查看与资产追缴 ─────────────────────────────────────

    openSettingsModal() {
        document.getElementById('settings-class-name').value = this.config.className || '七年级(1)班';
        const adoptSelect = document.getElementById('settings-adoption-mode');
        if (adoptSelect) adoptSelect.value = this.config.adoptionMode || 'choose';
        this.openModal('modal-settings');
    },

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
    },

    // ── 数据备份导出 ──────────────────────────────────────────

    exportData() {
        const link = document.createElement('a');
        link.href = '/api/teacher/export';
        link.download = `xiwo_pet_backup_${Date.now()}.json`;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    },

    // ── 弹窗控制 ──────────────────────────────────────────────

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
});
