// 学生端捏脸配饰工坊与 Mind+ 导出模块
Object.assign(StudentApp.prototype, {
    openOutfitEditor() {
        if (this.permissions.currentMode !== 'outfit_create') {
            alert('当前未在装扮创作开放时间内，请等待任课老师开启「装扮时间」！');
            return;
        }

        const pet = this.student.pet || {};
        const skinCfg = this.getSkinConfig(pet.currentSkin || 'default_cat');
        const skinId = pet.currentSkin || 'default_cat';
        const is3DStarter = Boolean(window.PetRenderer?.isStarterSpecies?.(skinId));
        this.editorTemp = {
            skinId,
            accessories: Array.from(pet.accessories || []),
            colorHue: pet.colorHue || 0,
            activeTab: is3DStarter ? 'head' : 'face'
        };

        const faceTabBtn = document.querySelector('#editor-category-tabs .editor-tab[data-cat="face"]');
        if (faceTabBtn) {
            faceTabBtn.style.display = is3DStarter ? 'none' : '';
        }

        document.getElementById('editor-preview-skinname').textContent = `${skinCfg.icon} ${this.getSkinStageName(skinCfg, pet.level || 1)}`;
        document.getElementById('editor-preview-evotext').textContent = this.getEvoStageLabel(pet.level || 1);
        document.getElementById('input-hue-range').value = this.editorTemp.colorHue;
        document.getElementById('hue-val-display').textContent = `${this.editorTemp.colorHue}°`;
        document.getElementById('input-outfit-name').value = this.lastOutfitName || '';
        document.getElementById('ai-review-feedback').style.display = 'none';

        const editorExportBtn = document.getElementById('btn-editor-export');
        if (editorExportBtn) {
            editorExportBtn.style.display = this.hasSavedOutfit ? 'inline-flex' : 'none';
        }

        this.switchEditorTab(this.editorTemp.activeTab);
        this.updateEditorPreview();
        this.openModal('modal-editor');
    },

    switchEditorTab(category) {
        this.editorTemp.activeTab = category;
        document.querySelectorAll('#editor-category-tabs .editor-tab').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.cat === category);
        });
        this.renderEditorCategoryItems();
    },

    renderEditorCategoryItems() {
        const container = document.getElementById('editor-acc-grid');
        const cat = this.editorTemp.activeTab;

        if (cat === 'face') {
            if (window.PetRenderer?.isStarterSpecies?.(this.editorTemp.skinId)) {
                container.innerHTML = `<div style="padding:18px 14px; text-align:center; background:#FFFBEB; border:2px dashed #F59E0B; border-radius:16px; color:#92400E; font-size:13px; line-height:1.7;">
                    <strong>3D 潮玩伙伴已自带立体五官与高光眼神 ✨</strong><br>
                    可在上方选择「头饰帽冠」「眼饰面具」「颈饰背翼」「手持道具」「伴生光效」为它穿戴立体配饰；<br>
                    （其他经典手绘物种仍支持五官捏脸切换）
                </div>`;
                return;
            }
            // 渲染五官捏脸三大模块（眼神、嘴型、腮红面纹）
            const faces = window.FACES_CATALOG || {};
            const curEye = this.editorTemp.accessories.find(a => a.startsWith('face_eye_')) || 'face_eye_round';
            const curMouth = this.editorTemp.accessories.find(a => a.startsWith('face_mouth_')) || 'face_mouth_cat';
            const curCheek = this.editorTemp.accessories.find(a => a.startsWith('face_cheek_')) || 'face_cheek_peach';

            let html = `<div class="face-section-title">👀 眼部神态</div><div class="acc-grid">`;
            (faces.eyes || []).forEach(item => {
                const active = curEye === item.id;
                html += `
                    <div class="acc-card ${active ? 'active' : ''}" onclick="window.studentApp.selectFacePart('face_eye_', '${item.id}')">
                        <span style="font-size:20px;">${item.icon}</span>
                        <span>${item.name}</span>
                    </div>
                `;
            });
            html += `</div><div class="face-section-title">😺 嘴型表情</div><div class="acc-grid">`;
            (faces.mouth || []).forEach(item => {
                const active = curMouth === item.id;
                html += `
                    <div class="acc-card ${active ? 'active' : ''}" onclick="window.studentApp.selectFacePart('face_mouth_', '${item.id}')">
                        <span style="font-size:20px;">${item.icon}</span>
                        <span>${item.name}</span>
                    </div>
                `;
            });
            html += `</div><div class="face-section-title">🍑 腮红与面纹</div><div class="acc-grid">`;
            (faces.cheeks || []).forEach(item => {
                const active = curCheek === item.id;
                html += `
                    <div class="acc-card ${active ? 'active' : ''}" onclick="window.studentApp.selectFacePart('face_cheek_', '${item.id}')">
                        <span style="font-size:20px;">${item.icon}</span>
                        <span>${item.name}</span>
                    </div>
                `;
            });
            html += `</div>`;
            container.innerHTML = html;
            return;
        }

        // 渲染对应分类的穿戴饰品（同槽位自动互斥，支持进阶饰品金币解锁）
        const ownedSet = new Set(this.student?.pet?.unlockedAccessories || []);
        const list = (window.ACCESSORIES_CATALOG || []).filter(a => a.category === cat);
        let html = `<div class="acc-grid">`;
        const is3DStarter = Boolean(window.PetRenderer?.isStarterSpecies?.(this.editorTemp.skinId));
        const curLevel = Number(this.student?.pet?.level) || 1;
        list.forEach(acc => {
            const isPremium = (acc.price || 0) > 0;
            const isOwned = !isPremium || ownedSet.has(acc.id);
            const conflictReason = window.PetRenderer?.getStarterAccConflict?.(this.editorTemp.skinId, curLevel, acc.id);
            const isSelected = !conflictReason && this.editorTemp.accessories.includes(acc.id);
            const styleBadge = acc.styleTag ? `<span class="acc-style-tag">${acc.styleTag}</span>` : '';
            let priceBadge = isPremium
                ? (isOwned
                    ? `<span class="acc-price-tag owned">✓ 已解锁</span>`
                    : `<span class="acc-price-tag" onclick="event.stopPropagation(); window.studentApp.buyAccessory('${acc.id}')" title="点击购买解锁">${isSelected ? '试穿·' : ''}💰 ${acc.price}</span>`)
                : '';
            if (conflictReason) {
                priceBadge = `<span class="acc-conflict-tag">${conflictReason}</span>`;
            }
            const clickHandler = conflictReason
                ? `window.studentApp.notifyAccConflict('${acc.name.replace(/'/g, "\\'")}', '${conflictReason.replace(/'/g, "\\'")}')`
                : `window.studentApp.toggleAccessory('${acc.id}')`;
            const use3DThumb = is3DStarter && window.PetRenderer?.has3DAsset?.(acc.id);
            const iconHtml = use3DThumb
                ? `<img class="acc-thumb-3d" src="/shared/assets/acc/${acc.id}.png" alt="${acc.name}" loading="lazy">`
                : `<span style="font-size:24px;">${acc.icon}</span>`;

            html += `
                <div class="acc-card ${isSelected ? 'active' : ''} ${!isOwned ? 'locked' : ''} ${conflictReason ? 'incompatible' : ''}" onclick="${clickHandler}" title="${conflictReason ? `当前形态暂不穿戴：${conflictReason}` : ''}">
                    ${iconHtml}
                    <span>${acc.name}</span>
                    ${styleBadge}
                    ${priceBadge}
                </div>
            `;
        });
        html += `</div>`;
        container.innerHTML = html;
    },

    selectFacePart(prefix, partId) {
        this.editorTemp.accessories = this.editorTemp.accessories.filter(a => !a.startsWith(prefix));
        this.editorTemp.accessories.push(partId);
        this.renderEditorCategoryItems();
        this.updateEditorPreview();
    },

    notifyAccConflict(accName, reason) {
        const feedback = document.getElementById('ai-review-feedback');
        if (feedback) {
            feedback.style.display = 'block';
            feedback.style.background = '#FFFBEB';
            feedback.style.color = '#92400E';
            feedback.textContent = `ℹ️ 「${accName}」暂不适配当前形态（${reason}），已为你自动避让穿模。`;
        }
    },

    toggleAccessory(accId) {
        const targetAcc = (window.ACCESSORIES_CATALOG || []).find(a => a.id === accId);
        if (!targetAcc) return;
        const curLevel = Number(this.student?.pet?.level) || 1;
        const conflictReason = window.PetRenderer?.getStarterAccConflict?.(this.editorTemp.skinId, curLevel, accId);
        if (conflictReason) {
            this.notifyAccConflict(targetAcc.name, conflictReason);
            return;
        }

        const alreadyHas = this.editorTemp.accessories.includes(accId);
        if (alreadyHas) {
            this.editorTemp.accessories = this.editorTemp.accessories.filter(id => id !== accId);
        } else {
            // 移除同一互斥槽位 (slot) 的旧饰品，防止帽子叠皇冠穿模
            const sameSlotIds = (window.ACCESSORIES_CATALOG || [])
                .filter(a => a.slot === targetAcc.slot)
                .map(a => a.id);
            this.editorTemp.accessories = this.editorTemp.accessories.filter(id => !sameSlotIds.includes(id));
            this.editorTemp.accessories.push(accId);
        }

        const ownedSet = new Set(this.student?.pet?.unlockedAccessories || []);
        const isLockedPreview = !alreadyHas && (targetAcc.price || 0) > 0 && !ownedSet.has(accId);
        const feedback = document.getElementById('ai-review-feedback');
        if (feedback) {
            if (isLockedPreview) {
                feedback.style.display = 'block';
                feedback.style.background = '#EFF6FF';
                feedback.style.color = '#1E40AF';
                feedback.textContent = `✨ 正在试穿「${targetAcc.name}」（需 ${targetAcc.price} 课堂币，点击卡片金币标签解锁后可保存穿戴）`;
            } else if (feedback.textContent.includes('正在试穿') || feedback.textContent.includes('尚未解锁')) {
                feedback.style.display = 'none';
            }
        }

        this.renderEditorCategoryItems();
        this.updateEditorPreview();
    },

    async buyAccessory(accId) {
        const acc = (window.ACCESSORIES_CATALOG || []).find(a => a.id === accId);
        if (!acc) return;
        const coins = this.student?.pet?.coins || 0;
        if (coins < (acc.price || 0)) {
            alert(`课堂币不足！解锁「${acc.name}」需要 ${acc.price} 课堂币，你当前只有 ${coins} 枚。多完成课堂互动赚金币吧！`);
            return;
        }
        if (!confirm(`确定花费 ${acc.price} 课堂币永久解锁「${acc.name}」吗？（解锁后可随时自由穿戴，并可导出到 Mind+）`)) {
            return;
        }
        try {
            const res = await fetch('/api/student/accessories/buy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ accId })
            });
            const data = await res.json();
            if (data.success) {
                this.applyStudentUpdate(data.student);
                const sameSlotIds = (window.ACCESSORIES_CATALOG || [])
                    .filter(a => a.slot === acc.slot)
                    .map(a => a.id);
                this.editorTemp.accessories = this.editorTemp.accessories.filter(id => !sameSlotIds.includes(id));
                this.editorTemp.accessories.push(accId);
                this.playAudioReward();
                this.updateUi();
                this.renderEditorCategoryItems();
                this.updateEditorPreview();
            } else {
                alert(data.message || '解锁饰品失败');
            }
        } catch (e) {
            console.error('解锁饰品失败', e);
        }
    },

    resetEditorAccessories() {
        this.editorTemp.accessories = [];
        this.editorTemp.colorHue = 0;
        document.getElementById('input-hue-range').value = 0;
        document.getElementById('hue-val-display').textContent = '原色 0°';
        this.renderEditorCategoryItems();
        this.updateEditorPreview();
    },

    onHueChange(val) {
        this.editorTemp.colorHue = Number(val);
        document.getElementById('input-hue-range').value = val;
        document.getElementById('hue-val-display').textContent = `${val}°`;
        this.updateEditorPreview();
    },

    updateEditorPreview() {
        const stage = document.getElementById('editor-preview-stage');
        const level = this.student?.pet?.level || 1;
        stage.innerHTML = window.PetRenderer.renderSvg(
            this.editorTemp.skinId,
            this.editorTemp.accessories,
            this.editorTemp.colorHue,
            165,
            { level }
        );
    },

    getUnownedPreviewNames() {
        const ownedSet = new Set(this.student?.pet?.unlockedAccessories || []);
        return this.editorTemp.accessories
            .map(id => (window.ACCESSORIES_CATALOG || []).find(a => a.id === id))
            .filter(acc => acc && (acc.price || 0) > 0 && !ownedSet.has(acc.id))
            .map(acc => acc.name);
    },

    async saveOutfitLocal() {
        const unowned = this.getUnownedPreviewNames();
        if (unowned.length > 0) {
            const feedback = document.getElementById('ai-review-feedback');
            if (feedback) {
                feedback.style.display = 'block';
                feedback.style.background = '#FFFBEB';
                feedback.style.color = '#92400E';
                feedback.textContent = `🔒 试穿中的「${unowned.join('、')}」尚未解锁，请先点击金币标签购买，或再次点击取消试穿后再保存。`;
            }
            return;
        }
        const inputName = (document.getElementById('input-outfit-name')?.value || '').trim();
        if (inputName) {
            this.lastOutfitName = inputName;
        }
        try {
            const res = await fetch('/api/student/accessories/equip', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    accessories: this.editorTemp.accessories,
                    colorHue: this.editorTemp.colorHue
                })
            });
            const data = await res.json();
            if (data.success) {
                this.student.pet = data.pet;
                this.hasSavedOutfit = true;
                this.updateUi();
                this.closeModal('modal-editor');
                this.triggerPetJump();
                this.highlightExportButton();
                this.triggerBubble('✨ 新造型穿戴成功！点底部「🎮 导出Mind+」即可导入编程~');
            } else {
                alert(data.message);
            }
        } catch (e) {
            console.error('保存装扮失败', e);
        }
    },

    async submitOutfitToPlaza() {
        const unowned = this.getUnownedPreviewNames();
        if (unowned.length > 0) {
            const feedback = document.getElementById('ai-review-feedback');
            if (feedback) {
                feedback.style.display = 'block';
                feedback.style.background = '#FFFBEB';
                feedback.style.color = '#92400E';
                feedback.textContent = `🔒 试穿中的「${unowned.join('、')}」尚未解锁，请先购买或取消试穿后再投稿。`;
            }
            return;
        }
        const name = document.getElementById('input-outfit-name').value.trim();
        const feedback = document.getElementById('ai-review-feedback');
        const btn = document.getElementById('btn-submit-outfit');

        if (!name) {
            alert('请先为你的作品起一个好听的造型名称！');
            return;
        }

        if (!this.canTriggerAction()) return;
        this.startActionCooldown(2000);

        this.lastOutfitName = name;
        this.hasSavedOutfit = true;

        feedback.style.display = 'block';
        feedback.style.background = '#EFF6FF';
        feedback.style.color = '#1D4ED8';
        feedback.textContent = '🤖 AI审核员正在对造型名称与搭配进行合规预审...';
        btn.disabled = true;

        try {
            const res = await fetch('/api/outfits/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name,
                    components: {
                        skinId: this.editorTemp.skinId,
                        accessories: this.editorTemp.accessories,
                        colorHue: this.editorTemp.colorHue
                    }
                })
            });
            const data = await res.json();
            btn.disabled = false;

            if (data.success) {
                if (data.student) {
                    this.applyStudentUpdate(data.student);
                    this.updateUi();
                } else {
                    await this.fetchMe();
                }
                feedback.style.background = '#ECFDF5';
                feedback.style.color = '#047857';
                feedback.textContent = `✅ ${data.message}`;
                setTimeout(() => {
                    this.closeModal('modal-editor');
                    this.highlightExportButton();
                    this.triggerBubble('🚀 造型已保存并送审！可点击「🎮 导出Mind+」带入编程舞台~');
                }, 900);
            } else {
                feedback.style.background = '#FEF2F2';
                feedback.style.color = '#B91C1C';
                feedback.textContent = `❌ ${data.message}`;
            }
        } catch (e) {
            btn.disabled = false;
            feedback.style.background = '#FEF2F2';
            feedback.style.color = '#B91C1C';
            feedback.textContent = '❌ 提交失败，请检查网络连接';
        }
    },

    highlightExportButton() {
        const btnExport = document.getElementById('btn-action-export');
        if (!btnExport) return;
        btnExport.classList.remove('export-ready');
        void btnExport.offsetWidth;
        btnExport.classList.add('export-ready');
        setTimeout(() => btnExport.classList.remove('export-ready'), 4500);
    },

    async exportFromEditor() {
        const inputName = (document.getElementById('input-outfit-name')?.value || '').trim();
        if (inputName) {
            this.lastOutfitName = inputName;
        }
        try {
            const res = await fetch('/api/student/accessories/equip', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    accessories: this.editorTemp.accessories,
                    colorHue: this.editorTemp.colorHue
                })
            });
            const data = await res.json();
            if (!data.success) {
                alert(data.message || '保存装扮失败，请重试');
                return;
            }
            this.student.pet = data.pet;
            this.hasSavedOutfit = true;
            this.updateUi();
            this.exportPetToMindPlus(inputName);
        } catch (e) {
            console.error('保存并导出失败', e);
            alert('保存装扮失败，请检查网络连接');
        }
    },

    exportPetToMindPlus(customNickname = '') {
        const mode = this.getEffectiveMode();
        if (mode !== 'interactive' && mode !== 'outfit_create') {
            alert('当前课堂模式尚未开放导出功能，请等待任课老师开启「自由互动」或「装扮时间」！');
            return;
        }
        if (mode === 'outfit_create' && !this.hasSavedOutfit) {
            alert('请先进入「装扮与捏脸」完成搭配并保存穿戴，再导出为 Mind+ 角色包！');
            return;
        }
        if (!window.Sprite3Exporter) {
            alert('导出组件正在加载中，请稍后再试');
            return;
        }

        const pet = this.student?.pet || {};
        const skinId = pet.currentSkin || 'default_cat';
        const skinCfg = this.getSkinConfig(skinId);
        const rawDisplay = (this.student?.displayName || '').replace(/^\d+号\s*/, '').trim();
        const petNickname = (customNickname || this.lastOutfitName || rawDisplay || skinCfg.name).trim();

        try {
            const pkg = window.Sprite3Exporter.exportAndDownload({
                studentUsername: this.student?.username || 'student',
                petNickname,
                speciesName: skinCfg.name || '我的萌宠',
                skinId,
                accessories: pet.accessories || [],
                colorHue: pet.colorHue || 0,
                level: pet.level || 1
            });

            this.playAudioReward();
            this.triggerPetJump();
            this.triggerBubble(`🎮 已导出 ${pkg.filename}！在 Mind+ 点「上传角色」即可使用~`);
        } catch (err) {
            console.error('导出 .sprite3 失败', err);
            alert(`导出失败: ${err.message}`);
        }
    }

    // ── 互动 3：班级邻里街串门与装扮广场 ──────────────────────
});
