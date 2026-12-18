// 学生端装扮中心、皮肤衣橱、穿搭方案与盲盒机模块
Object.assign(StudentApp.prototype, {
    openSkinCloset() {
        this.openModal('modal-closet');
        const container = document.getElementById('closet-skins-container');
        const state = this.student.pet || {};
        const unlocked = state.unlockedSkins || ['default_cat'];
        const current = state.currentSkin || 'default_cat';
        const myLevel = state.level || 1;

        let html = '';
        window.SKINS_CATALOG.forEach(skin => {
            const isUnlocked = unlocked.includes(skin.id);
            const isCurrent = current === skin.id;
            const levelLocked = (skin.reqLevel || 1) > myLevel;
            const stageTitle = this.getSkinStageName(skin, myLevel);
            const evoHint = Array.isArray(skin.stages)
                ? `<div style="font-size:10px; color:#EA580C; font-weight:700;">进化路线: ${skin.stages.join(' → ')}</div>`
                : '';

            let btnText = '';
            let btnAction = '';
            let disabledAttr = '';

            if (isCurrent) {
                btnText = '✓ 使用中';
                disabledAttr = 'disabled';
            } else if (isUnlocked) {
                btnText = '切换';
                btnAction = `window.studentApp.equipSkin('${skin.id}')`;
            } else if (levelLocked) {
                btnText = `🔒 Lv.${skin.reqLevel}`;
                disabledAttr = 'disabled';
            } else {
                btnText = `💰 ${skin.price}`;
                btnAction = `window.studentApp.buySkin('${skin.id}')`;
            }

            html += `
                <div class="plaza-card" style="border-color:${isCurrent ? 'var(--primary)' : 'var(--border-soft)'};">
                    <div class="plaza-pet-box">
                        ${window.PetRenderer.renderSvg(skin.id, [], 0, 105, { level: myLevel })}
                    </div>
                    <div style="font-weight:800; font-size:15px;">${skin.icon} ${stageTitle}</div>
                    <div style="font-size:11px; font-weight:700; color:var(--primary); background:#ECFDF5; padding:2px 8px; border-radius:99px;">
                        🏡 ${skin.sceneName}
                    </div>
                    <button class="btn-dock ${isUnlocked && !isCurrent ? 'highlight' : ''}" style="margin-top:6px; font-size:12px; padding:6px 14px;" ${disabledAttr} onclick="${btnAction}">
                        ${btnText}
                    </button>
                </div>
            `;
        });
        container.innerHTML = html;
    },

    async equipSkin(skinId) {
        try {
            const res = await fetch('/api/student/skin/equip', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ skinId })
            });
            const data = await res.json();
            if (data.success) {
                this.student.pet.currentSkin = skinId;
                this.exitVisitMode();
                this.updateUi();
                this.openSkinCloset();
            } else {
                alert(data.message);
            }
        } catch (e) {
            console.error('切换皮肤失败', e);
        }
    },

    async buySkin(skinId) {
        try {
            const res = await fetch('/api/student/skin/buy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ skinId })
            });
            const data = await res.json();
            if (data.success) {
                this.applyStudentUpdate(data.student);
                this.exitVisitMode();
                this.updateUi();
                this.openSkinCloset();
                this.playAudioReward();
                alert('🎉 恭喜解锁新物种伙伴与专属主题庭院！');
            } else {
                alert(data.message);
            }
        } catch (e) {
            console.error('兑换皮肤失败', e);
        }
    },

    // ── 统一潮玩装扮中心（左实景预览 + 右10分类 + 方案槽 + 盲盒） ──

    openBackgroundShop(filterStyle = null, category = null) {
        const pet = this.student?.pet || {};
        this.wardrobeDraft = {
            currentBase: pet.currentBase || 'base_none',
            currentFloater: pet.currentFloater || 'float_none',
            currentAura: pet.currentAura || 'aura_none',
            currentPalette: pet.currentPalette || 'palette_original',
            currentThemeSkin: pet.currentThemeSkin || null,
            currentBackground: pet.currentBackground || null,
            currentFrame: pet.currentFrame || 'default_wood',
            currentTitle: pet.currentTitle || null,
            yardDecor: {
                left: pet.yardDecor?.left || 'decor_left_plant',
                right: pet.yardDecor?.right || null,
                top: pet.yardDecor?.top || null
            },
            accessories: Array.from(pet.accessories || [])
        };
        this.lastGachaResult = null;
        if (category) {
            this.shopCategory = category;
        } else if (!this.shopCategory) {
            this.shopCategory = window.PetRenderer?.isStarterSpecies?.(pet.currentSkin) ? 'themeSkin' : 'base';
        }
        this.bgShopFilter = filterStyle || this.bgShopFilter || 'all';
        this.openModal('modal-bg-shop');
        this.renderBackgroundShop();
    },

    resetWardrobeDraft() {
        const pet = this.student?.pet || {};
        this.wardrobeDraft = {
            currentBase: pet.currentBase || 'base_none',
            currentFloater: pet.currentFloater || 'float_none',
            currentAura: pet.currentAura || 'aura_none',
            currentPalette: pet.currentPalette || 'palette_original',
            currentThemeSkin: pet.currentThemeSkin || null,
            currentBackground: pet.currentBackground || null,
            currentFrame: pet.currentFrame || 'default_wood',
            currentTitle: pet.currentTitle || null,
            yardDecor: {
                left: pet.yardDecor?.left || 'decor_left_plant',
                right: pet.yardDecor?.right || null,
                top: pet.yardDecor?.top || null
            },
            accessories: Array.from(pet.accessories || [])
        };
        this.renderBackgroundShop();
    },

    switchShopCategory(category) {
        this.shopCategory = category || 'themeSkin';
        this.renderBackgroundShop();
    },

    filterBackgroundShop(style) {
        this.bgShopFilter = style || 'all';
        this.renderBackgroundShop();
    },

    resetCurrentCategoryItem() {
        if (!this.wardrobeDraft) return;
        const cat = this.shopCategory || 'themeSkin';
        if (cat === 'themeSkin') this.wardrobeDraft.currentThemeSkin = null;
        else if (cat === 'base') this.wardrobeDraft.currentBase = 'base_none';
        else if (cat === 'floater') this.wardrobeDraft.currentFloater = 'float_none';
        else if (cat === 'aura') this.wardrobeDraft.currentAura = 'aura_none';
        else if (cat === 'palette') this.wardrobeDraft.currentPalette = 'palette_original';
        else if (cat === 'yardDecor') this.wardrobeDraft.yardDecor = { left: 'decor_left_plant', right: null, top: null };
        else if (cat === 'bg') this.wardrobeDraft.currentBackground = null;
        else if (cat === 'frame') this.wardrobeDraft.currentFrame = 'default_wood';
        else if (cat === 'title') this.wardrobeDraft.currentTitle = null;
        this.renderBackgroundShop();
    },

    getWardrobeCategoryMeta(cat) {
        const pet = this.student?.pet || {};
        const map = {
            themeSkin: { catalog: window.THEME_SKINS_CATALOG || [], unlocked: pet.unlockedThemeSkins || [], draftKey: 'currentThemeSkin', noneId: null },
            base: { catalog: window.BASES_CATALOG || [], unlocked: pet.unlockedBases || ['base_none'], draftKey: 'currentBase', noneId: 'base_none' },
            floater: { catalog: window.FLOATERS_CATALOG || [], unlocked: pet.unlockedFloaters || ['float_none', 'float_book'], draftKey: 'currentFloater', noneId: 'float_none' },
            aura: { catalog: window.AURAS_CATALOG || [], unlocked: pet.unlockedAuras || ['aura_none', 'aura_stars', 'aura_sakura', 'aura_notes', 'aura_fire', 'aura_snow'], draftKey: 'currentAura', noneId: 'aura_none' },
            palette: { catalog: window.PALETTES_CATALOG || [], unlocked: pet.unlockedPalettes || ['palette_original'], draftKey: 'currentPalette', noneId: 'palette_original' },
            yardDecor: { catalog: window.YARD_DECOR_CATALOG || [], unlocked: pet.unlockedYardDecor || ['decor_left_plant'], draftKey: 'yardDecor', noneId: null },
            bg: { catalog: window.BACKGROUNDS_CATALOG || [], unlocked: pet.unlockedBackgrounds || ['sunny_courtyard'], draftKey: 'currentBackground', noneId: null },
            frame: { catalog: window.FRAMES_CATALOG || [], unlocked: pet.unlockedFrames || ['default_wood'], draftKey: 'currentFrame', noneId: 'default_wood' },
            title: { catalog: window.TITLES_CATALOG || [], unlocked: pet.unlockedTitles || ['classroom_rookie'], draftKey: 'currentTitle', noneId: null }
        };
        return map[cat] || null;
    },

    getDraftUnownedItems() {
        const d = this.wardrobeDraft;
        if (!d) return [];
        const unowned = [];
        const check = (cat, id) => {
            if (!id || id === 'base_none' || id === 'float_none' || id === 'aura_none' || id === 'palette_original' || id === 'default_wood') return;
            const meta = this.getWardrobeCategoryMeta(cat);
            const item = meta?.catalog.find(x => x.id === id);
            if (!item) return;
            const isOwned = (item.price === 0 && item.unlockType !== 'milestone') || meta.unlocked.includes(id);
            if (!isOwned) unowned.push(item.name);
        };
        check('themeSkin', d.currentThemeSkin);
        check('base', d.currentBase);
        check('floater', d.currentFloater);
        check('aura', d.currentAura);
        check('palette', d.currentPalette);
        check('bg', d.currentBackground);
        check('frame', d.currentFrame);
        check('title', d.currentTitle);
        ['left', 'right', 'top'].forEach(slot => check('yardDecor', d.yardDecor?.[slot]));
        return unowned;
    },

    renderWardrobePreview() {
        const pet = this.student?.pet || {};
        const d = this.wardrobeDraft || pet;
        const previewCard = document.getElementById('wardrobe-preview-card');
        const stage = document.getElementById('wardrobe-preview-stage');
        const petEl = document.getElementById('wardrobe-preview-pet');
        const nameEl = document.getElementById('wardrobe-preview-name');
        const badgesEl = document.getElementById('wardrobe-preview-badges');
        const setTipEl = document.getElementById('wardrobe-set-tip');
        const noticeEl = document.getElementById('wardrobe-preview-notice');
        if (!previewCard || !stage || !petEl) return;

        const frameId = d.currentFrame || 'default_wood';
        previewCard.className = `wardrobe-preview-card frame-${frameId}`;

        const scene = this.resolvePetScene({ currentSkin: pet.currentSkin || 'default_cat', currentBackground: d.currentBackground });
        stage.style.backgroundImage = `url('${scene.bgUrl}')`;
        this.renderYardDecor('wardrobe-preview-decor', d.yardDecor);

        petEl.innerHTML = window.PetRenderer.renderSvg(
            pet.currentSkin || 'default_cat',
            d.accessories || pet.accessories || [],
            pet.colorHue || 0,
            145,
            this.getPetRenderOptions({ ...pet, ...d }, { level: pet.level || 1, isCracked: Boolean(pet.isCracked) })
        );

        if (nameEl) nameEl.textContent = this.student.displayName;
        const setRes = typeof window.resolveActiveOutfitSet === 'function' ? window.resolveActiveOutfitSet(d) : { activeSet: null, counts: {} };
        const titleCfg = this.getTitleConfig(d.currentTitle);
        const rankInfo = this.student.rankInfo;
        if (badgesEl) {
            const rankHtml = rankInfo ? `<span class="rank-badge" style="background:${rankInfo.bg}; color:${rankInfo.color};">${rankInfo.icon} ${rankInfo.name}</span>` : '';
            const titleHtml = titleCfg ? `<span class="title-badge ${titleCfg.style || 'cozy'}">${titleCfg.icon} ${titleCfg.name}</span>` : '';
            const setHtml = setRes.activeSet ? `<span class="set-bonus-badge" style="background:${setRes.activeSet.bg}; color:${setRes.activeSet.color};">${setRes.activeSet.icon} ${setRes.activeSet.badgeText}</span>` : '';
            badgesEl.innerHTML = `${rankHtml}${titleHtml}${setHtml}`;
        }

        if (setTipEl) {
            if (setRes.activeSet) {
                setTipEl.innerHTML = `✨ 已激活 <strong>${setRes.activeSet.name}套装</strong>（${setRes.activeSet.count}件）：大屏流光角标 + 收藏度额外 +3！`;
                setTipEl.style.background = '#ECFDF5';
                setTipEl.style.color = '#047857';
            } else {
                const topPair = Object.entries(setRes.counts || {}).sort((a, b) => b[1] - a[1])[0];
                const topSet = (window.OUTFIT_SETS_CATALOG || []).find(s => s.id === topPair?.[0]);
                setTipEl.innerHTML = topSet && topPair[1] > 0
                    ? `再搭 <strong>${Math.max(1, 3 - topPair[1])}</strong> 件「${topSet.icon} ${topSet.name}」即可激活套装流光！`
                    : '凑齐任意 3 件同主题装扮可激活大屏流光套装！';
                setTipEl.style.background = '#EFF6FF';
                setTipEl.style.color = '#0369A1';
            }
        }

        const unowned = this.getDraftUnownedItems();
        if (noticeEl) {
            if (unowned.length > 0) {
                noticeEl.style.display = 'block';
                noticeEl.textContent = `🔒 正在试穿未解锁装扮：${unowned.join('、')}（先购买或取消试穿后才能保存）`;
            } else {
                noticeEl.style.display = 'none';
            }
        }

        this.renderWardrobePresets();
    },

    renderWardrobePresets() {
        const row = document.getElementById('wardrobe-presets-row');
        if (!row) return;
        const presets = Array.isArray(this.student?.pet?.outfitPresets) ? this.student.pet.outfitPresets : [null, null, null];
        row.innerHTML = [0, 1, 2].map(idx => {
            const p = presets[idx];
            if (p) {
                return `
                    <div class="preset-slot-card">
                        <div class="preset-slot-name" title="${this.escapeHtml(p.name)}">${this.escapeHtml(p.name)}</div>
                        <div class="preset-slot-btns">
                            <button type="button" class="preset-mini-btn" onclick="window.studentApp.handlePresetSlot(${idx}, 'apply')">穿戴</button>
                            <button type="button" class="preset-mini-btn save" onclick="window.studentApp.handlePresetSlot(${idx}, 'save')">覆盖</button>
                            <button type="button" class="preset-mini-btn del" onclick="window.studentApp.handlePresetSlot(${idx}, 'delete')">删</button>
                        </div>
                    </div>
                `;
            }
            return `
                <div class="preset-slot-card">
                    <div class="preset-slot-name" style="color:#94A3B8;">空方案 ${idx + 1}</div>
                    <div class="preset-slot-btns">
                        <button type="button" class="preset-mini-btn save" onclick="window.studentApp.handlePresetSlot(${idx}, 'save')">💾 存当前</button>
                    </div>
                </div>
            `;
        }).join('');
    },

    renderBackgroundShop() {
        const container = document.getElementById('bg-shop-container');
        if (!container) return;

        const pet = this.student?.pet || {};
        const coinsEl = document.getElementById('bg-modal-coins');
        if (coinsEl) coinsEl.textContent = pet.coins || 0;
        const shardsEl = document.getElementById('bg-modal-shards');
        if (shardsEl) shardsEl.textContent = pet.gachaShards || 0;
        const ticketsEl = document.getElementById('bg-modal-tickets');
        if (ticketsEl) ticketsEl.textContent = pet.gachaTickets || 0;

        const cat = this.shopCategory || 'themeSkin';
        const activeStyle = this.bgShopFilter || 'all';

        document.querySelectorAll('#shop-cat-tabs .shop-cat-tab').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.cat === cat);
        });
        document.querySelectorAll('#bg-filter-group .bg-filter-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.style === activeStyle);
        });

        const toolbar = document.getElementById('wardrobe-toolbar');
        if (toolbar) toolbar.style.display = cat === 'gacha' ? 'none' : 'flex';

        this.renderWardrobePreview();

        if (cat === 'gacha') {
            this._renderGachaPanel(container, pet);
            return;
        }
        if (cat === 'yardDecor') {
            this._renderYardDecorGrid(container, pet, activeStyle);
            return;
        }
        this._renderWardrobeGrid(container, pet, cat, activeStyle);
    },

    _renderWardrobeGrid(container, pet, cat, activeStyle) {
        const meta = this.getWardrobeCategoryMeta(cat);
        if (!meta) return;
        const d = this.wardrobeDraft || {};
        const myLevel = Number(pet.level) || 0;
        const myCoins = Number(pet.coins) || 0;
        const isStarter = Boolean(window.PetRenderer?.isStarterSpecies?.(pet.currentSkin));
        let list = meta.catalog.filter(item => activeStyle === 'all' || !item.style || item.style === activeStyle);

        const getSortTier = (item) => {
            const isOwned = (item.price === 0 && item.unlockType !== 'milestone') || meta.unlocked.includes(item.id);
            const isEquipped = pet[meta.draftKey] === item.id;
            const reqLv = Number(item.reqLevel) || 1;
            const levelLocked = reqLv > 1 && reqLv > myLevel;
            const speciesMismatch = cat === 'themeSkin' && item.forSpecies && item.forSpecies !== pet.currentSkin;
            if (isEquipped) return 0;
            if (isOwned) return 1;
            if (!levelLocked && !speciesMismatch && item.unlockType !== 'milestone') {
                return myCoins >= (Number(item.price) || 0) ? 2 : 3;
            }
            return 4;
        };

        list = list.slice().sort((a, b) => {
            const ta = getSortTier(a);
            const tb = getSortTier(b);
            if (ta !== tb) return ta - tb;
            if (ta === 2 || ta === 3) {
                return (Number(a.price) || 0) - (Number(b.price) || 0);
            }
            if (ta === 4) {
                const sa = (cat === 'themeSkin' && a.forSpecies === pet.currentSkin) ? 0 : 1;
                const sb = (cat === 'themeSkin' && b.forSpecies === pet.currentSkin) ? 0 : 1;
                if (sa !== sb) return sa - sb;
                return (Number(a.reqLevel) || 1) - (Number(b.reqLevel) || 1);
            }
            return 0;
        });

        let extraHtml = '';
        if (cat === 'themeSkin' && !isStarter) {
            extraHtml = `<div style="margin-bottom:10px; padding:10px 12px; border-radius:12px; background:#FFFBEB; border:1px dashed #F59E0B; font-size:12px; color:#92400E;">
                💡 整套 3D 手办皮肤专为「火狐 / 企鹅 / 恐龙」御三家定制；你当前使用的是经典手绘物种，可去「🎨 异色」里体验五官捏脸，或切换御三家物种后穿戴！
            </div>`;
        }

        const cardsHtml = list.map(item => {
            const isOwned = (item.price === 0 && item.unlockType !== 'milestone') || meta.unlocked.includes(item.id);
            const isPreviewing = d[meta.draftKey] === item.id;
            const isEquipped = pet[meta.draftKey] === item.id;
            const reqLv = Number(item.reqLevel) || 1;
            const levelLocked = reqLv > 1 && reqLv > myLevel;
            const speciesMismatch = cat === 'themeSkin' && item.forSpecies && item.forSpecies !== pet.currentSkin;

            let thumbHtml = `<span style="font-size:30px;">${item.icon || '✨'}</span>`;
            if (cat === 'themeSkin' && item.imgUrl) {
                thumbHtml = `<img src="${item.imgUrl}" alt="${item.name}">`;
            } else if (cat === 'floater' && item.imgUrl) {
                thumbHtml = `<img src="${item.imgUrl}" alt="${item.name}">`;
            } else if (cat === 'palette') {
                thumbHtml = `<div style="width:44px; height:44px; border-radius:50%; background:${item.swatch || '#ff9800'}; border:3px solid #fff; box-shadow:0 3px 10px rgba(0,0,0,0.18);"></div>`;
            } else if (cat === 'bg' && item.bgUrl) {
                thumbHtml = `<div style="position:absolute; inset:0; background:url('${item.bgUrl}') center/cover;"></div>`;
            } else if (cat === 'frame') {
                thumbHtml = `<div class="frame-${item.id}" style="width:92%; height:56px; border-radius:10px; border:2px solid #cbd5e1; display:flex; align-items:center; justify-content:center; font-size:20px;">${item.icon}</div>`;
            }

            const setObj = (window.OUTFIT_SETS_CATALOG || []).find(s => s.id === item.themeSet);
            const setTag = setObj ? `<span style="font-size:10px; font-weight:800; color:${setObj.color};">${setObj.icon} ${setObj.name}</span>` : '';

            let actionBtn = '';
            if (isOwned) {
                actionBtn = `<span style="font-size:11px; font-weight:800; color:${isPreviewing ? '#D97706' : '#059669'};">${isEquipped ? '✓ 佩戴中' : (isPreviewing ? '👁️ 预览中' : '已拥有')}</span>`;
            } else if (item.unlockType === 'milestone') {
                actionBtn = `<span style="font-size:10px; font-weight:800; color:#7C3AED;">🔒 ${item.milestoneDesc}</span>`;
            } else if (levelLocked) {
                actionBtn = `<span style="font-size:11px; font-weight:800; color:#64748B;">🔒 需 Lv.${reqLv}</span>`;
            } else if (speciesMismatch) {
                actionBtn = `<span style="font-size:10px; font-weight:800; color:#64748B;">仅限对应御三家</span>`;
            } else {
                actionBtn = `<button type="button" class="btn-dock highlight" style="font-size:11px; padding:4px 10px;" onclick="event.stopPropagation(); window.studentApp.buyWardrobeItem('${cat}', '${item.id}')">💰 ${item.price}</button>`;
            }

            return `
                <div class="wardrobe-card ${isEquipped ? 'is-active' : ''} ${isPreviewing ? 'is-previewing' : ''}" onclick="window.studentApp.previewWardrobeItem('${cat}', '${item.id}')">
                    <div class="wardrobe-thumb">${thumbHtml}</div>
                    <div class="wardrobe-card-title">${item.name}</div>
                    <div class="wardrobe-card-desc">${item.desc || ''}</div>
                    <div class="wardrobe-card-footer">
                        ${setTag}
                        ${actionBtn}
                    </div>
                </div>
            `;
        }).join('');

        let faceHtml = '';
        if (cat === 'palette' && !isStarter) {
            faceHtml = this._renderFaceSubSection();
        }
        container.innerHTML = `${extraHtml}<div class="wardrobe-grid">${cardsHtml}</div>${faceHtml}`;
    },

    _renderFaceSubSection() {
        const faces = window.FACES_CATALOG || {};
        const accs = this.wardrobeDraft?.accessories || [];
        const curEye = accs.find(a => a.startsWith('face_eye_')) || 'face_eye_round';
        const curMouth = accs.find(a => a.startsWith('face_mouth_')) || 'face_mouth_cat';
        const curCheek = accs.find(a => a.startsWith('face_cheek_')) || 'face_cheek_peach';
        const renderGroup = (title, prefix, items, cur) => `
            <div class="face-section-title" style="margin-top:12px;">${title}</div>
            <div style="display:flex; flex-wrap:wrap; gap:6px;">
                ${(items || []).map(it => `
                    <button type="button" class="bg-filter-btn ${cur === it.id ? 'active' : ''}" onclick="window.studentApp.selectWardrobeFacePart('${prefix}', '${it.id}')">${it.icon} ${it.name}</button>
                `).join('')}
            </div>
        `;
        return `<div style="margin-top:14px; padding-top:12px; border-top:2px dashed #E2E8F0;">
            <div style="font-weight:800; font-size:13px; color:#334155;">😊 经典物种五官捏脸（免费）</div>
            ${renderGroup('眼神', 'face_eye_', faces.eyes, curEye)}
            ${renderGroup('嘴型', 'face_mouth_', faces.mouth, curMouth)}
            ${renderGroup('腮红面纹', 'face_cheek_', faces.cheeks, curCheek)}
        </div>`;
    },

    selectWardrobeFacePart(prefix, partId) {
        if (!this.wardrobeDraft) return;
        this.wardrobeDraft.accessories = (this.wardrobeDraft.accessories || []).filter(a => !a.startsWith(prefix));
        this.wardrobeDraft.accessories.push(partId);
        this.renderBackgroundShop();
    },

    _renderYardDecorGrid(container, pet, activeStyle) {
        const unlocked = pet.unlockedYardDecor || ['decor_left_plant'];
        const dYard = this.wardrobeDraft?.yardDecor || {};
        const list = (window.YARD_DECOR_CATALOG || []).filter(item => activeStyle === 'all' || !item.style || item.style === activeStyle);

        container.innerHTML = `<div class="wardrobe-grid">${list.map(item => {
            const isOwned = item.price === 0 || unlocked.includes(item.id);
            const isPreviewing = dYard[item.slot] === item.id;
            const isEquipped = pet.yardDecor?.[item.slot] === item.id;
            const setObj = (window.OUTFIT_SETS_CATALOG || []).find(s => s.id === item.themeSet);
            const actionBtn = isOwned
                ? `<span style="font-size:11px; font-weight:800; color:${isPreviewing ? '#D97706' : '#059669'};">${isEquipped ? '✓ 摆放中' : (isPreviewing ? '👁️ 预览中' : '已拥有')}</span>`
                : `<button type="button" class="btn-dock highlight" style="font-size:11px; padding:4px 10px;" onclick="event.stopPropagation(); window.studentApp.buyWardrobeItem('yardDecor', '${item.id}')">💰 ${item.price}</button>`;
            return `
                <div class="wardrobe-card ${isEquipped ? 'is-active' : ''} ${isPreviewing ? 'is-previewing' : ''}" onclick="window.studentApp.previewWardrobeItem('yardDecor', '${item.id}')">
                    <div class="wardrobe-thumb"><span style="font-size:32px;">${item.icon}</span></div>
                    <div class="wardrobe-card-title">${item.name}</div>
                    <div style="font-size:10px; font-weight:800; color:#6366F1;">[${item.slotLabel}]</div>
                    <div class="wardrobe-card-desc">${item.desc}</div>
                    <div class="wardrobe-card-footer">
                        <span style="font-size:10px; font-weight:800; color:${setObj?.color || '#64748B'};">${setObj ? `${setObj.icon} ${setObj.name}` : ''}</span>
                        ${actionBtn}
                    </div>
                </div>
            `;
        }).join('')}</div>`;
    },

    _renderGachaPanel(container, pet) {
        const cfg = window.GACHA_CONFIG || { cost: 8, dailyLimit: 5, duplicateRefundCoins: 4, duplicateShards: 1, normalExchangeShards: 4, normalMaxPrice: 20, themeSkinExchangeShards: 8 };
        const today = new Date().toISOString().slice(0, 10);
        const usedToday = pet.dailyGachaDate === today ? (Number(pet.dailyGachaCount) || 0) : 0;
        const remain = Math.max(0, cfg.dailyLimit - usedToday);
        const shards = Number(pet.gachaShards) || 0;
        const tickets = Number(pet.gachaTickets) || 0;
        const canDraw = tickets > 0 || remain > 0;
        const drawBtnText = tickets > 0 ? `🎟️ 免费开启盲盒 (余${tickets}张)` : `🎲 开启盲盒 (${cfg.cost}💰)`;

        const resultBanner = this.lastGachaResult
            ? `<div class="gacha-result-banner">${this.lastGachaResult}</div>`
            : '';

        const exchangeItems = [];
        const addEx = (cat, catalog, unlocked, need) => {
            (catalog || []).forEach(it => {
                if (it.price > 0 && it.unlockType !== 'milestone' && (cat === 'themeSkin' || it.price <= cfg.normalMaxPrice)) {
                    const owned = (unlocked || []).includes(it.id);
                    if (!owned) exchangeItems.push({ cat, item: it, need });
                }
            });
        };
        addEx('themeSkin', window.THEME_SKINS_CATALOG, pet.unlockedThemeSkins, cfg.themeSkinExchangeShards);
        addEx('base', window.BASES_CATALOG, pet.unlockedBases, cfg.normalExchangeShards);
        addEx('floater', window.FLOATERS_CATALOG, pet.unlockedFloaters, cfg.normalExchangeShards);
        addEx('aura', window.AURAS_CATALOG, pet.unlockedAuras, cfg.normalExchangeShards);
        addEx('palette', window.PALETTES_CATALOG, pet.unlockedPalettes, cfg.normalExchangeShards);
        addEx('yardDecor', window.YARD_DECOR_CATALOG, pet.unlockedYardDecor, cfg.normalExchangeShards);

        container.innerHTML = `
            <div class="gacha-hero-box">
                <div style="flex:1; min-width:220px;">
                    <div style="font-size:18px; font-weight:900; color:#1E1B4B;">🎁 潮玩盲盒扭蛋机</div>
                    <div style="font-size:12px; color:#475569; margin-top:4px; line-height:1.55;">
                        每次仅需 <strong>${cfg.cost} 课堂币</strong>（今日付费剩余 <strong>${remain}/${cfg.dailyLimit}</strong> 次，宠物每升 1 级送 <strong>1 张免费券</strong>！）<br>
                        随机开出底座、随从、光效、异色、庭院摆件，更有机会直出 <strong>35币御三家限定手办皮肤</strong>！<br>
                        抽到重复款式自动返还 <strong>+${cfg.duplicateRefundCoins} 课堂币</strong> 并赠送 <strong>+${cfg.duplicateShards} 幸运碎片</strong>！
                    </div>
                </div>
                <div style="display:flex; flex-direction:column; align-items:flex-end; gap:6px;">
                    <div style="font-size:13px; font-weight:800; color:#7C3AED;">🎟️ 免费券 ${tickets} 张 · 🧩 碎片 ${shards}</div>
                    <button type="button" class="btn-dock highlight" style="padding:10px 20px; font-size:14px;" ${!canDraw ? 'disabled' : ''} onclick="window.studentApp.drawGachaBox()">
                        ${drawBtnText}
                    </button>
                </div>
            </div>
            ${resultBanner}
            <div style="font-weight:800; font-size:13px; color:#334155; margin-bottom:8px;">🧩 幸运碎片保底兑换（${cfg.normalExchangeShards}碎片换常规款 / ${cfg.themeSkinExchangeShards}碎片换限定3D皮肤）</div>
            <div class="wardrobe-grid">
                ${exchangeItems.length > 0 ? exchangeItems.map(({ cat, item, need }) => {
                    let thumb = `<span style="font-size:28px;">${item.icon || '🎁'}</span>`;
                    if (cat === 'palette' || item.swatch) {
                        thumb = `<div style="width:44px; height:44px; border-radius:50%; background:${item.swatch || '#ff9800'}; border:3px solid #fff; box-shadow:0 3px 10px rgba(0,0,0,0.18);"></div>`;
                    } else if (item.imgUrl) {
                        thumb = `<img src="${item.imgUrl}" alt="${item.name}">`;
                    }
                    return `
                    <div class="wardrobe-card">
                        <div class="wardrobe-thumb">${thumb}</div>
                        <div class="wardrobe-card-title">${item.name}</div>
                        <div class="wardrobe-card-footer">
                            <span style="font-size:11px; color:#64748B;">原价 ${item.price}💰</span>
                            <button type="button" class="btn-dock ${shards >= need ? 'highlight' : ''}" style="font-size:11px; padding:4px 10px;" ${shards < need ? 'disabled' : ''} onclick="window.studentApp.exchangeGachaItem('${cat}', '${item.id}')">🧩 ${need} 兑换</button>
                        </div>
                    </div>
                `;
                }).join('') : '<div style="grid-column:1/-1; text-align:center; padding:24px; color:#059669; font-weight:800;">🎉 盲盒池所有可兑换装扮已全部集齐！</div>'}
            </div>
        `;
    },

    previewWardrobeItem(cat, itemId) {
        if (!this.wardrobeDraft) return;
        if (cat === 'yardDecor') {
            const item = (window.YARD_DECOR_CATALOG || []).find(x => x.id === itemId);
            if (!item) return;
            const cur = this.wardrobeDraft.yardDecor[item.slot];
            this.wardrobeDraft.yardDecor[item.slot] = cur === itemId ? (item.slot === 'left' ? 'decor_left_plant' : null) : itemId;
        } else {
            const meta = this.getWardrobeCategoryMeta(cat);
            if (!meta) return;
            this.wardrobeDraft[meta.draftKey] = (this.wardrobeDraft[meta.draftKey] === itemId && meta.noneId !== itemId)
                ? meta.noneId
                : itemId;
        }
        this.renderBackgroundShop();
    },

    async buyWardrobeItem(category, itemId) {
        try {
            const res = await fetch('/api/student/wardrobe/buy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ category, itemId })
            });
            const data = await res.json();
            if (data.success && data.student) {
                this.applyStudentUpdate(data.student);
                if (category === 'yardDecor') {
                    const item = (window.YARD_DECOR_CATALOG || []).find(x => x.id === itemId);
                    if (item && this.wardrobeDraft?.yardDecor) this.wardrobeDraft.yardDecor[item.slot] = itemId;
                } else {
                    const meta = this.getWardrobeCategoryMeta(category);
                    if (meta && this.wardrobeDraft) this.wardrobeDraft[meta.draftKey] = itemId;
                }
                this.playAudioReward();
                this.updateUi();
                this.renderBackgroundShop();
                if (data.firstSetBonusCoins > 0) {
                    this.triggerBubble(`🎉 首次激活主题套装！获赠 +${data.firstSetBonusCoins} 课堂币！`);
                }
            } else {
                alert(data.message || '购买失败');
            }
        } catch (e) {
            console.error('购买装扮失败', e);
        }
    },

    async applyWardrobeDraft() {
        const unowned = this.getDraftUnownedItems();
        if (unowned.length > 0) {
            alert(`试穿中的「${unowned.join('、')}」尚未解锁，请先购买或点击取消试穿后再保存穿戴！`);
            return;
        }
        try {
            const res = await fetch('/api/student/wardrobe/equip', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(this.wardrobeDraft || {})
            });
            const data = await res.json();
            if (data.success && data.student) {
                this.applyStudentUpdate(data.student);
                this.playAudioReward();
                this.updateUi();
                this.closeModal('modal-bg-shop');
                this.triggerPetJump();
                this.triggerBubble(data.firstSetBonusCoins > 0
                    ? `🎉 首次激活主题套装获赠 +${data.firstSetBonusCoins} 币！大屏同步更新！`
                    : '✨ 新穿搭已保存，全班大屏同步更新啦！');
            } else {
                alert(data.message || '保存穿搭失败');
            }
        } catch (e) {
            console.error('保存穿搭失败', e);
        }
    },

    async handlePresetSlot(slotIndex, action) {
        try {
            const res = await fetch('/api/student/wardrobe/preset', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slotIndex, action, snapshot: this.wardrobeDraft })
            });
            const data = await res.json();
            if (data.success && data.student) {
                this.applyStudentUpdate(data.student);
                if (action === 'apply') {
                    this.resetWardrobeDraft();
                    this.playAudioReward();
                } else {
                    this.renderWardrobePresets();
                }
                this.updateUi();
            } else {
                alert(data.message || '方案操作失败');
            }
        } catch (e) {
            console.error('穿搭方案操作失败', e);
        }
    },

    async drawGachaBox() {
        try {
            const res = await fetch('/api/student/gacha/draw', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
            const data = await res.json();
            if (data.success && data.student) {
                this.applyStudentUpdate(data.student);
                const prefix = data.usedTicket ? '🎟️ 使用免费盲盒券！' : '🎲 ';
                this.lastGachaResult = data.isDuplicate
                    ? `${prefix}抽到重复「${data.reward.icon} ${data.reward.name}」，自动返还 +${data.refundCoins}💰 并获得 +${data.shardsGained}🧩 幸运碎片！`
                    : `${prefix}欧气爆棚！解锁全新装扮「${data.reward.icon} ${data.reward.name}」！`;
                this.playAudioReward();
                this.updateUi();
                this.renderBackgroundShop();
            } else {
                alert(data.message || '开启盲盒失败');
            }
        } catch (e) {
            console.error('盲盒抽卡失败', e);
        }
    },

    async exchangeGachaItem(category, itemId) {
        try {
            const res = await fetch('/api/student/gacha/exchange', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ category, itemId })
            });
            const data = await res.json();
            if (data.success && data.student) {
                this.applyStudentUpdate(data.student);
                this.lastGachaResult = '🧩 幸运碎片兑换成功！快去对应分类试穿佩戴吧~';
                this.playAudioReward();
                this.updateUi();
                this.renderBackgroundShop();
            } else {
                alert(data.message || '碎片兑换失败');
            }
        } catch (e) {
            console.error('碎片兑换失败', e);
        }
    },

    async equipCosmetic(type, itemId) {
        try {
            const res = await fetch(`/api/student/${type}/equip`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itemId })
            });
            const data = await res.json();
            if (data.success) {
                if (type === 'frame') this.student.pet.currentFrame = data.currentFrame || null;
                if (type === 'title') this.student.pet.currentTitle = data.currentTitle || null;
                this.updateUi();
                this.renderBackgroundShop();
            } else {
                alert(data.message);
            }
        } catch (e) {
            console.error('切换个性化装扮失败', e);
        }
    },

    async buyCosmetic(type, itemId) {
        try {
            const res = await fetch(`/api/student/${type}/buy`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itemId })
            });
            const data = await res.json();
            if (data.success) {
                this.applyStudentUpdate(data.student);
                this.updateUi();
                this.renderBackgroundShop();
                this.playAudioReward();
                alert('🎉 恭喜解锁并佩戴新个性化装扮！大屏与串门卡片已同步亮出！');
            } else {
                alert(data.message);
            }
        } catch (e) {
            console.error('购买个性化装扮失败', e);
        }
    },

    async equipBackground(bgId) {
        try {
            const res = await fetch('/api/student/background/equip', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ bgId })
            });
            const data = await res.json();
            if (data.success) {
                this.student.pet.currentBackground = data.currentBackground || null;
                this.exitVisitMode();
                this.updateUi();
                this.renderBackgroundShop();
            } else {
                alert(data.message);
            }
        } catch (e) {
            console.error('切换庭院背景失败', e);
        }
    },

    async buyBackground(bgId) {
        try {
            const res = await fetch('/api/student/background/buy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ bgId })
            });
            const data = await res.json();
            if (data.success) {
                this.applyStudentUpdate(data.student);
                this.exitVisitMode();
                this.updateUi();
                this.renderBackgroundShop();
                this.playAudioReward();
                alert('🎉 恭喜解锁并换上新庭院背景！同学们来串门时也能看到哦！');
            } else {
                alert(data.message);
            }
        } catch (e) {
            console.error('兑换庭院背景失败', e);
        }
    }

    // ── 装扮与五官捏脸工坊 ────────────────────────────────────
});
