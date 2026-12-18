// 宠物渲染器 - 3D 潮玩手办锚点、底座/随从/庭院摆件与导出套装
Object.assign(PetRenderer, {
    ACC_META_3D: {"back_fairy_butterfly":{"w":512,"h":388},"back_knight_cape":{"w":512,"h":476},"back_mecha_jet":{"w":512,"h":344},"back_school_bag":{"w":488,"h":512},"bell_collar":{"w":512,"h":486},"bow_tie":{"w":512,"h":287},"cape_royal":{"w":509,"h":512},"crown":{"w":512,"h":439},"eye_battle_patch":{"w":512,"h":323},"eye_heart_tint":{"w":512,"h":212},"eye_holo_visor":{"w":512,"h":253},"eye_star_gold":{"w":512,"h":213},"glasses_cyber":{"w":512,"h":290},"glasses_round":{"w":512,"h":236},"glasses_star":{"w":512,"h":233},"glasses_sun":{"w":512,"h":181},"halo":{"w":512,"h":287},"hand_balloon":{"w":396,"h":512},"hand_bamboo":{"w":294,"h":512},"hand_boba":{"w":290,"h":512},"hand_book":{"w":470,"h":512},"hand_energy_sword":{"w":203,"h":512},"hand_gamepad_boba":{"w":430,"h":512},"hand_jade_fan":{"w":512,"h":431},"hand_moon_wand":{"w":213,"h":512},"hand_wand":{"w":183,"h":512},"hat_beret":{"w":512,"h":412},"hat_cap":{"w":512,"h":404},"hat_wizard":{"w":512,"h":362},"head_bamboo_hat":{"w":512,"h":412},"head_cat_headphones":{"w":512,"h":498},"head_cyber_helmet":{"w":512,"h":428},"head_headphone":{"w":503,"h":512},"head_sakura_crown":{"w":512,"h":428},"head_sprout":{"w":512,"h":489},"mask_sleep":{"w":512,"h":297},"scarf":{"w":511,"h":512},"wings":{"w":512,"h":269},"wings_fairy":{"w":512,"h":326}},

    ACC_SPECS_3D: {
        head_cyber_helmet:   { slot: 'head', w: 52, ax: 0.50, ay: 0.52, dy: 4 },
        head_sakura_crown:   { slot: 'head', w: 46, ax: 0.50, ay: 0.58, dy: 0 },
        head_bamboo_hat:     { slot: 'head', w: 66, ax: 0.50, ay: 0.72, dy: 2 },
        head_cat_headphones: { slot: 'head', w: 80, sy: 0.58, ax: 0.50, ay: 0.20, dy: -3 },
        hat_cap:             { slot: 'head', w: 48, ax: 0.50, ay: 0.84, dy: 2 },
        crown:               { slot: 'head', w: 38, ax: 0.50, ay: 0.86, dy: 2 },
        halo:                { slot: 'head', w: 42, ax: 0.50, ay: 1.06, dy: 0, cls: 'acc-aura-layer' },
        hat_wizard:          { slot: 'head', w: 50, ax: 0.50, ay: 0.82, dy: 2 },
        hat_beret:           { slot: 'head', w: 44, ax: 0.50, ay: 0.76, dy: 4 },
        head_sprout:         { slot: 'head', w: 22, ax: 0.48, ay: 0.92, dy: 2 },
        head_headphone:      { slot: 'head', w: 78, sy: 0.58, ax: 0.50, ay: 0.20, dy: -3 },

        eye_holo_visor:      { slot: 'eyes', w: 40, ax: 0.50, ay: 0.50, dy: 0 },
        eye_star_gold:       { slot: 'eyes', w: 40, ax: 0.50, ay: 0.50, dy: 0 },
        eye_heart_tint:      { slot: 'eyes', w: 40, ax: 0.50, ay: 0.50, dy: 0 },
        eye_battle_patch:    { slot: 'eyes', w: 18, ax: 0.50, ay: 0.50, dx: -10.5, dy: 0 },
        glasses_round:       { slot: 'eyes', w: 40, ax: 0.50, ay: 0.50, dy: 0 },
        glasses_sun:         { slot: 'eyes', w: 40, ax: 0.50, ay: 0.50, dy: 0 },
        glasses_cyber:       { slot: 'eyes', w: 42, ax: 0.50, ay: 0.50, dy: 0 },
        glasses_star:        { slot: 'eyes', w: 40, ax: 0.50, ay: 0.50, dy: 0 },
        mask_sleep:          { slot: 'eyes', w: 42, ax: 0.50, ay: 0.50, dy: -12 },

        wings:                { slot: 'back', w: 100, ax: 0.50, ay: 0.50, dy: 2, cls: 'acc-wings' },
        wings_fairy:          { slot: 'back', w: 96,  ax: 0.50, ay: 0.50, dy: 0, cls: 'acc-wings' },
        back_fairy_butterfly: { slot: 'back', w: 100, ax: 0.50, ay: 0.50, dy: -2, cls: 'acc-wings' },
        back_mecha_jet:       { slot: 'back', w: 94,  ax: 0.50, ay: 0.45, dy: 2, cls: 'acc-wings' },
        back_knight_cape:     { slot: 'back', w: 68, sy: 0.74, ax: 0.50, ay: 0.10, dy: -12 },
        cape_royal:           { slot: 'back', w: 68, sy: 0.69, ax: 0.50, ay: 0.10, dy: -12 },
        back_school_bag:      { slot: 'back', w: 48,  ax: 0.50, ay: 0.48, dx: -22, dy: 2, rot: -10, flipX: true },

        bow_tie:             { slot: 'neck', w: 22, ax: 0.50, ay: 0.45, dy: 2 },
        scarf:               { slot: 'neck', w: 46, sy: 0.78, ax: 0.50, ay: 0.34, dy: 0, splitY: 0.34 },
        bell_collar:         { slot: 'neck', w: 34, sy: 0.80, ax: 0.50, ay: 0.28, dy: 0, splitY: 0.32 },

        hand_wand:           { slot: 'hand', fixH: 40, ax: 0.50, ay: 0.85, rot: 12, cls: 'pet-3d-hand' },
        hand_moon_wand:      { slot: 'hand', fixH: 42, ax: 0.50, ay: 0.85, rot: 12, cls: 'pet-3d-hand' },
        hand_energy_sword:   { slot: 'hand', fixH: 44, ax: 0.50, ay: 0.84, rot: 14, cls: 'pet-3d-hand' },
        hand_bamboo:         { slot: 'hand', fixH: 40, ax: 0.50, ay: 0.85, rot: 10, cls: 'pet-3d-hand' },
        hand_balloon:        { slot: 'hand', fixH: 46, ax: 0.50, ay: 0.88, rot: 6,  cls: 'pet-3d-hand' },
        hand_jade_fan:       { slot: 'hand', w: 34,    ax: 0.50, ay: 0.88, rot: 12, cls: 'pet-3d-hand' },
        hand_book:           { slot: 'hand', w: 23,    ax: 0.35, ay: 0.55, rot: 6,  cls: 'pet-3d-hand' },
        hand_gamepad_boba:   { slot: 'hand', w: 24,    ax: 0.35, ay: 0.55, rot: 6,  cls: 'pet-3d-hand' },
        hand_boba:           { slot: 'hand', fixH: 30, ax: 0.45, ay: 0.65, rot: 4,  cls: 'pet-3d-hand' }
    },

    PET_ANCHORS_3D: {
        // [x, y, scale, rotDeg?]
        starter_fire_fox_1:      { head: [66, 25, 0.86], eye: [58, 55, 0.94, -1], neck: [63, 77, 0.96], back: [68, 86, 1.00], hand: [80, 88, 0.84] },
        starter_fire_fox_2:      { head: [65, 25, 0.86], eye: [57, 53, 0.91, -2], neck: [64, 77, 0.96], back: [68, 86, 1.05], hand: [81, 88, 0.84] },
        starter_fire_fox_3:      { head: [67, 25, 0.85], eye: [61, 54, 0.92, -1], neck: [65, 80, 0.98], back: [69, 86, 1.18], hand: [83, 89, 0.84] },

        starter_water_penguin_1: { head: [65, 28, 0.96], eye: [58, 55, 0.91, -1], neck: [61, 75, 0.96], back: [67, 86, 0.98], hand: [79, 86, 0.84] },
        starter_water_penguin_2: { head: [64, 27, 0.94], eye: [58, 54, 0.90, -1], neck: [60, 75, 0.96], back: [66, 86, 1.02], hand: [80, 86, 0.84] },
        starter_water_penguin_3: { head: [66, 25, 0.95], eye: [60, 54, 0.90, -1], neck: [63, 77, 0.96], back: [67, 86, 1.08], hand: [82, 87, 0.84] },

        starter_grass_dino_1:    { head: [57, 35, 0.88], eye: [54, 56, 0.86, -3], neck: [56, 74, 0.94], back: [65, 86, 0.98], hand: [78, 86, 0.82] },
        starter_grass_dino_2:    { head: [55, 31, 0.88, -10], eye: [58, 57, 0.86, -3], neck: [60, 75, 0.94], back: [66, 86, 1.00], hand: [79, 86, 0.82] },
        starter_grass_dino_3:    { head: [65, 28, 0.95], eye: [63, 56, 0.86, -3], neck: [65, 76, 0.96], back: [68, 86, 1.06], hand: [80, 87, 0.82] }
    },

    /**
     * 判断指定御三家形态与配饰是否存在造型冲突（返回冲突提示文案，无冲突返回 null）
     */

    getStarterAccConflict(skinId, levelOrStage, accId, isStage = false) {
        if (!this.isStarterSpecies(skinId) || !accId) return null;
        const stage = isStage ? (Number(levelOrStage) || 1) : this.getEvolutionStage(levelOrStage);

        if (skinId === 'starter_fire_fox') {
            if (['head_cyber_helmet', 'head_bamboo_hat', 'head_cat_headphones', 'head_headphone', 'hat_wizard', 'hat_beret'].includes(accId)) {
                return '与双尖耳穿模';
            }
            if (accId === 'scarf') {
                return '已有自带围巾';
            }
            if (stage === 3) {
                if (this.ACC_SPECS_3D[accId]?.slot === 'neck') return '与三阶立领冲突';
                if (['back_knight_cape', 'cape_royal', 'back_school_bag'].includes(accId)) return '被九尾灵狐尾部遮挡';
            }
        }

        if (skinId === 'starter_water_penguin') {
            if (stage === 2 && ['head_cyber_helmet', 'head_sprout', 'head_cat_headphones', 'head_headphone', 'head_sakura_crown'].includes(accId)) {
                return '与二阶水花冠冲突';
            }
            if (stage === 3) {
                if (this.ACC_SPECS_3D[accId]?.slot === 'head' && accId !== 'halo') return '与三阶冰冠冲突';
                if (this.ACC_SPECS_3D[accId]?.slot === 'neck') return '与三阶冰晶领饰冲突';
            }
        }

        if (skinId === 'starter_grass_dino') {
            if (stage === 1) {
                if (accId === 'head_sprout') return '已有头顶小嫩芽';
                if (accId === 'head_cyber_helmet' || accId === 'eye_holo_visor') return '与幼龙头部轮廓不贴合';
            }
            if (stage === 2 && this.ACC_SPECS_3D[accId]?.slot === 'head' && accId !== 'halo') {
                return '与二阶叶冠冲突';
            }
            if (stage === 3) {
                if (this.ACC_SPECS_3D[accId]?.slot === 'head' && accId !== 'halo') return '与三阶叶冠冲突';
                if (this.ACC_SPECS_3D[accId]?.slot === 'neck') return '与三阶叶领冲突';
                if (this.ACC_SPECS_3D[accId]?.slot === 'back') return '与三阶背棘叶翼冲突';
            }
        }

        return null;
    },

    has3DAsset(accId) {
        return Boolean(this.ACC_SPECS_3D[accId] && this.ACC_META_3D[accId]);
    },

    renderSingle3DAcc(id, anchor, uid, layerRole = 'all') {
        const sp = this.ACC_SPECS_3D[id];
        const m = this.ACC_META_3D[id];
        if (!sp || !m || !anchor) return '';
        const base = (typeof window !== 'undefined' && window.__PET_ASSET_BASE__) ? window.__PET_ASSET_BASE__ : '/shared/assets/';
        const ratio = m.h / m.w;
        const sc = anchor[2] || 1;
        let w, h;
        if (sp.fixH) {
            h = sp.fixH * sc;
            w = h / ratio;
        } else {
            w = sp.w * sc;
            h = w * ratio * (sp.sy || 1);
        }
        const x = anchor[0] + (sp.dx || 0) * sc;
        const y = anchor[1] + (sp.dy || 0) * sc;
        const ix = -w * sp.ax;
        const iy = -h * sp.ay;
        // 光环和耳麦不跟随头冠旋转
        const anchorRot = (id !== 'halo' && anchor[3]) ? anchor[3] : 0;
        const totalRot = (sp.rot || 0) + anchorRot;
        const rot = totalRot ? ` rotate(${totalRot})` : '';
        const flip = sp.flipX ? ' scale(-1,1)' : '';
        const clsAttr = sp.cls ? ` class="${sp.cls}"` : '';
        const img = `<image${clsAttr} href="${base}acc/${id}.png" x="${ix.toFixed(2)}" y="${iy.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" preserveAspectRatio="none"/>`;

        if (!sp.splitY || layerRole === 'all') {
            return `<g transform="translate(${x.toFixed(2)},${y.toFixed(2)})${rot}${flip}">${img}</g>`;
        }
        const cid = `acc-clip-${uid}-${id}-${layerRole}`;
        const splitPx = h * sp.splitY;
        const rectY = layerRole === 'backHalf' ? iy : (iy + splitPx);
        const rectH = layerRole === 'backHalf' ? (splitPx + 2) : (h - splitPx + 2);
        return `
            <g transform="translate(${x.toFixed(2)},${y.toFixed(2)})${rot}${flip}">
                <defs><clipPath id="${cid}"><rect x="${(ix - 2).toFixed(2)}" y="${rectY.toFixed(2)}" width="${(w + 4).toFixed(2)}" height="${rectH.toFixed(2)}"/></clipPath></defs>
                <g clip-path="url(#${cid})">${img}</g>
            </g>
        `;
    },

    resolvePaletteFilter(paletteId, fallbackHue = 0) {
        if (paletteId && paletteId !== 'palette_original') {
            const list = (typeof window !== 'undefined' && window.PALETTES_CATALOG)
                ? window.PALETTES_CATALOG
                : [];
            const found = list.find(p => p.id === paletteId);
            if (found && found.filter) return found.filter;
        }
        const h = Number(fallbackHue) || 0;
        return h ? `hue-rotate(${h}deg)` : '';
    },

    renderBasePedestal(baseId, uid) {
        if (!baseId || baseId === 'base_none') return '';
        if (baseId === 'base_wood_moss') {
            return `
                <g class="pet-base-pedestal">
                    <ellipse cx="70" cy="126" rx="44" ry="11" fill="#5D4037" stroke="#3E2723" stroke-width="1.6" />
                    <ellipse cx="70" cy="120" rx="44" ry="10" fill="#A1887F" stroke="#5D4037" stroke-width="1.5" />
                    <ellipse cx="70" cy="119" rx="34" ry="6.5" fill="#86EFAC" opacity="0.85" />
                    <circle cx="38" cy="120" r="3" fill="#4ADE80" />
                    <circle cx="101" cy="121" r="2.6" fill="#F87171" />
                </g>
            `;
        }
        if (baseId === 'base_sakura_pad') {
            return `
                <g class="pet-base-pedestal">
                    <ellipse cx="70" cy="126" rx="46" ry="11" fill="#F472B6" stroke="#DB2777" stroke-width="1.5" />
                    <ellipse cx="70" cy="120" rx="46" ry="10" fill="#FCE7F3" stroke="#F472B6" stroke-width="1.5" />
                    <ellipse cx="70" cy="119" rx="33" ry="6" fill="#FBCFE8" />
                    <circle cx="34" cy="121" r="3.5" fill="#F9A8D4" stroke="#EC4899" stroke-width="0.8" />
                    <circle cx="106" cy="120" r="3.5" fill="#F9A8D4" stroke="#EC4899" stroke-width="0.8" />
                </g>
            `;
        }
        if (baseId === 'base_cyber_holo') {
            return `
                <g class="pet-base-pedestal">
                    <ellipse cx="70" cy="126" rx="46" ry="11" fill="#0F172A" stroke="#22D3EE" stroke-width="1.8" />
                    <ellipse cx="70" cy="121" rx="40" ry="8.5" fill="#1E293B" stroke="#38BDF8" stroke-width="1.4" />
                    <ellipse class="aura-pulse-glow" cx="70" cy="120" rx="30" ry="5.5" fill="none" stroke="#00E5FF" stroke-width="1.8" stroke-dasharray="8 4" />
                </g>
            `;
        }
        if (baseId === 'base_aurora_ice') {
            return `
                <g class="pet-base-pedestal">
                    <polygon points="24,122 44,112 96,112 116,122 98,133 42,133" fill="#BAE6FD" stroke="#0284C7" stroke-width="1.6" stroke-linejoin="round" />
                    <polygon points="32,120 48,113 92,113 108,120 92,127 48,127" fill="#E0F2FE" opacity="0.9" />
                </g>
            `;
        }
        if (baseId === 'base_gold_pedestal') {
            return `
                <g class="pet-base-pedestal">
                    <ellipse cx="70" cy="127" rx="46" ry="11" fill="#B45309" stroke="#78350F" stroke-width="1.5" />
                    <ellipse cx="70" cy="121" rx="46" ry="10" fill="url(#goldGrad-${uid})" stroke="#B45309" stroke-width="1.5" />
                    <ellipse cx="70" cy="120" rx="34" ry="6" fill="#FEF08A" opacity="0.7" />
                    <polygon points="70,125 72,128 75,128 72.5,130 73.5,133 70,131 66.5,133 67.5,130 65,128 68,128" fill="#FFFBEB" />
                </g>
            `;
        }
        if (baseId === 'base_mythic_lotus') {
            return `
                <g class="pet-base-pedestal">
                    <ellipse cx="70" cy="125" rx="46" ry="10" fill="#FDE68A" stroke="#D97706" stroke-width="1.5" />
                    <path d="M26,123 Q34,110 46,120 Q56,108 70,118 Q84,108 94,120 Q106,110 114,123 Q94,132 70,132 Q46,132 26,123 Z" fill="#FBCFE8" stroke="#EC4899" stroke-width="1.4" />
                    <ellipse cx="70" cy="121" rx="28" ry="5.5" fill="#FEF9C3" />
                </g>
            `;
        }
        return '';
    },

    renderFloaterLayer(floaterId, uid) {
        if (!floaterId || floaterId === 'float_none') return '';
        if (floaterId === 'float_star_drone') {
            return `
                <g transform="translate(114, 28)">
                    <g class="pet-floater-orbit">
                        <line x1="-10" y1="-7" x2="10" y2="-7" stroke="#38BDF8" stroke-width="2" stroke-linecap="round" />
                        <ellipse cx="-10" cy="-9" rx="5" ry="1.8" fill="#BAE6FD" opacity="0.85" />
                        <ellipse cx="10" cy="-9" rx="5" ry="1.8" fill="#BAE6FD" opacity="0.85" />
                        <rect x="-9" y="-5" width="18" height="11" rx="5" fill="#1E293B" stroke="#38BDF8" stroke-width="1.5" />
                        <circle cx="0" cy="0.5" r="3" fill="#22D3EE" />
                        <circle cx="0" cy="0.5" r="1.2" fill="#FFFFFF" />
                    </g>
                </g>
            `;
        }
        const list = (typeof window !== 'undefined' && window.FLOATERS_CATALOG) ? window.FLOATERS_CATALOG : [];
        const item = list.find(f => f.id === floaterId);
        if (!item || !item.imgUrl) return '';
        const base = (typeof window !== 'undefined' && window.__PET_ASSET_BASE__) ? window.__PET_ASSET_BASE__ : '/shared/assets/';
        const href = item.imgUrl.startsWith('/shared/assets/')
            ? `${base}${item.imgUrl.slice('/shared/assets/'.length)}`
            : item.imgUrl;
        return `
            <g transform="translate(103, 12)">
                <g class="pet-floater-orbit">
                    <circle cx="15" cy="15" r="15" fill="#FFFFFF" opacity="0.22" />
                    <image href="${href}" x="0" y="0" width="30" height="30" preserveAspectRatio="xMidYMid meet" />
                </g>
            </g>
        `;
    },

    renderYardDecorHtml(yardDecor = {}) {
        if (!yardDecor || typeof yardDecor !== 'object') return '';
        const svgs = {
            decor_left_plant: `<svg viewBox="0 0 80 80"><ellipse cx="40" cy="70" rx="22" ry="6" fill="#000" opacity="0.14"/><polygon points="24,48 56,48 50,70 30,70" fill="#D97706" stroke="#78350F" stroke-width="2"/><rect x="21" y="42" width="38" height="8" rx="3" fill="#F59E0B" stroke="#78350F" stroke-width="2"/><path d="M40,42 C32,26 16,24 20,14 C28,16 36,26 40,42 Z" fill="#22C55E" stroke="#14532D" stroke-width="1.6"/><path d="M40,42 C48,24 64,22 60,12 C52,14 44,24 40,42 Z" fill="#4ADE80" stroke="#14532D" stroke-width="1.6"/><path d="M40,42 C36,22 40,10 43,8 C47,16 44,28 40,42 Z" fill="#16A34A" stroke="#14532D" stroke-width="1.6"/></svg>`,
            decor_left_bookshelf: `<svg viewBox="0 0 80 80"><rect x="14" y="14" width="52" height="58" rx="4" fill="#B45309" stroke="#78350F" stroke-width="2"/><rect x="18" y="18" width="44" height="20" fill="#FEF3C7"/><rect x="18" y="44" width="44" height="22" fill="#FEF3C7"/><rect x="21" y="22" width="8" height="16" fill="#3B82F6"/><rect x="30" y="20" width="9" height="18" fill="#EF4444"/><rect x="40" y="24" width="8" height="14" fill="#10B981"/><rect x="22" y="48" width="10" height="18" fill="#8B5CF6"/><rect x="34" y="50" width="9" height="16" fill="#F59E0B"/><circle cx="54" cy="58" r="5" fill="#34D399"/></svg>`,
            decor_left_holo_globe: `<svg viewBox="0 0 80 80"><ellipse cx="40" cy="68" rx="20" ry="6" fill="#1E293B" stroke="#22D3EE" stroke-width="2"/><rect x="36" y="52" width="8" height="14" fill="#334155"/><circle cx="40" cy="34" r="18" fill="#0EA5E9" fill-opacity="0.35" stroke="#22D3EE" stroke-width="2"/><ellipse cx="40" cy="34" rx="18" ry="6" fill="none" stroke="#67E8F9" stroke-width="1.4"/><ellipse cx="40" cy="34" rx="7" ry="18" fill="none" stroke="#67E8F9" stroke-width="1.4"/><circle cx="40" cy="34" r="3" fill="#A5F3FC"/></svg>`,
            decor_left_sakura_tea: `<svg viewBox="0 0 80 80"><rect x="16" y="44" width="48" height="8" rx="4" fill="#FBCFE8" stroke="#DB2777" stroke-width="2"/><line x1="26" y1="52" x2="22" y2="70" stroke="#DB2777" stroke-width="4" stroke-linecap="round"/><line x1="54" y1="52" x2="58" y2="70" stroke="#DB2777" stroke-width="4" stroke-linecap="round"/><path d="M24,44 C24,33 38,33 38,44 Z" fill="#FFFFFF" stroke="#EC4899" stroke-width="1.6"/><circle cx="50" cy="39" r="6" fill="#F472B6" stroke="#BE185D" stroke-width="1.5"/><circle cx="50" cy="33" r="2.2" fill="#EF4444"/></svg>`,
            decor_right_trophy: `<svg viewBox="0 0 80 80"><rect x="20" y="54" width="40" height="16" rx="3" fill="#92400E" stroke="#451A03" stroke-width="2"/><path d="M28,20 L52,20 L48,40 Q40,48 32,40 Z" fill="#FBBF24" stroke="#B45309" stroke-width="2"/><path d="M28,24 C18,24 18,35 28,35" fill="none" stroke="#F59E0B" stroke-width="2.5"/><path d="M52,24 C62,24 62,35 52,35" fill="none" stroke="#F59E0B" stroke-width="2.5"/><rect x="37" y="42" width="6" height="12" fill="#D97706"/></svg>`,
            decor_right_pc: `<svg viewBox="0 0 80 80"><rect x="12" y="48" width="56" height="8" rx="2" fill="#334155" stroke="#0F172A" stroke-width="1.8"/><rect x="20" y="56" width="6" height="16" fill="#475569"/><rect x="54" y="56" width="6" height="16" fill="#475569"/><rect x="14" y="20" width="24" height="22" rx="3" fill="#0F172A" stroke="#22D3EE" stroke-width="2"/><rect x="42" y="20" width="24" height="22" rx="3" fill="#0F172A" stroke="#A855F7" stroke-width="2"/><line x1="18" y1="28" x2="32" y2="28" stroke="#38BDF8" stroke-width="2"/><line x1="46" y1="32" x2="60" y2="32" stroke="#E879F9" stroke-width="2"/></svg>`,
            decor_right_lantern_stand: `<svg viewBox="0 0 80 80"><rect x="36" y="24" width="8" height="46" fill="#78350F"/><rect x="24" y="64" width="32" height="8" rx="3" fill="#57534E"/><rect x="22" y="16" width="36" height="6" rx="2" fill="#44403C"/><rect x="27" y="22" width="26" height="22" rx="4" fill="#FEF08A" stroke="#D97706" stroke-width="2"/><line x1="40" y1="22" x2="40" y2="44" stroke="#B45309" stroke-width="1.6"/></svg>`,
            decor_right_cake_cart: `<svg viewBox="0 0 80 80"><rect x="16" y="34" width="46" height="22" rx="4" fill="#FBCFE8" stroke="#DB2777" stroke-width="2"/><path d="M12,26 Q40,14 66,26 Z" fill="#F472B6" stroke="#BE185D" stroke-width="1.8"/><circle cx="26" cy="62" r="7" fill="#FFFFFF" stroke="#DB2777" stroke-width="2"/><circle cx="52" cy="62" r="7" fill="#FFFFFF" stroke="#DB2777" stroke-width="2"/><circle cx="34" cy="31" r="5" fill="#FEF08A" stroke="#D97706" stroke-width="1.2"/><circle cx="48" cy="31" r="5" fill="#A7F3D0" stroke="#059669" stroke-width="1.2"/></svg>`,
            decor_top_flags: `<svg viewBox="0 0 240 54"><path d="M0,10 Q120,28 240,10" fill="none" stroke="#94A3B8" stroke-width="2.2"/><polygon points="24,14 44,16 34,38" fill="#F43F5E"/><polygon points="68,18 88,19 78,42" fill="#FBBF24"/><polygon points="112,20 132,20 122,43" fill="#34D399"/><polygon points="156,19 176,18 166,42" fill="#38BDF8"/><polygon points="198,16 218,14 208,38" fill="#A855F7"/></svg>`,
            decor_top_neon_sign: `<svg viewBox="0 0 240 54"><rect x="46" y="8" width="148" height="36" rx="12" fill="#0F172A" stroke="#22D3EE" stroke-width="2.5"/><text x="120" y="32" font-family="Microsoft YaHei, sans-serif" font-size="15" font-weight="900" fill="#67E8F9" text-anchor="middle">AI MAKER LAB</text></svg>`,
            decor_top_star_lights: `<svg viewBox="0 0 240 54"><path d="M0,10 Q120,26 240,10" fill="none" stroke="#F59E0B" stroke-width="2"/><circle cx="36" cy="24" r="6" fill="#FEF08A" stroke="#F59E0B" stroke-width="1.5"/><circle cx="84" cy="28" r="7" fill="#FDE047" stroke="#F59E0B" stroke-width="1.5"/><circle cx="120" cy="30" r="8" fill="#FFFBEB" stroke="#F59E0B" stroke-width="1.5"/><circle cx="156" cy="28" r="7" fill="#FDE047" stroke="#F59E0B" stroke-width="1.5"/><circle cx="204" cy="24" r="6" fill="#FEF08A" stroke="#F59E0B" stroke-width="1.5"/></svg>`,
            decor_top_red_lantern: `<svg viewBox="0 0 240 54"><line x1="74" y1="0" x2="74" y2="12" stroke="#B45309" stroke-width="2"/><ellipse cx="74" cy="26" rx="16" ry="13" fill="#EF4444" stroke="#B91C1C" stroke-width="2"/><rect x="66" y="11" width="16" height="4" fill="#FBBF24"/><rect x="66" y="38" width="16" height="4" fill="#FBBF24"/><line x1="166" y1="0" x2="166" y2="12" stroke="#B45309" stroke-width="2"/><ellipse cx="166" cy="26" rx="16" ry="13" fill="#EF4444" stroke="#B91C1C" stroke-width="2"/><rect x="158" y="11" width="16" height="4" fill="#FBBF24"/><rect x="158" y="38" width="16" height="4" fill="#FBBF24"/></svg>`
        };
        let html = '';
        if (yardDecor.top && svgs[yardDecor.top]) {
            html += `<div class="yard-decor-slot slot-top">${svgs[yardDecor.top]}</div>`;
        }
        if (yardDecor.left && svgs[yardDecor.left]) {
            html += `<div class="yard-decor-slot slot-left">${svgs[yardDecor.left]}</div>`;
        }
        if (yardDecor.right && svgs[yardDecor.right]) {
            html += `<div class="yard-decor-slot slot-right">${svgs[yardDecor.right]}</div>`;
        }
        return html;
    },

    /**
     * 三大御三家 3D 潮玩手办级分层渲染管线（支持底座、光效、肩侧随从、异色与限定皮肤，零头颈穿模）
     */

    renderStarter3DRig(skinId, stage, accList, colorHue, level, uid, options = {}) {
        const base = (typeof window !== 'undefined' && window.__PET_ASSET_BASE__) ? window.__PET_ASSET_BASE__ : '/shared/assets/';
        const petKey = `${skinId}_${stage}`;
        const accSet = new Set(accList || []);
        if (options && options.aura && options.aura !== 'aura_none') {
            accSet.add(options.aura);
        }
        const filterStr = this.resolvePaletteFilter(options && options.palette, colorHue);
        const hueStyle = filterStr ? `filter: ${filterStr};` : '';

        const auraSvg = this.renderAuraLayer(accSet, uid);
        const baseSvg = this.renderBasePedestal(options && options.base, uid);
        const floaterSvg = this.renderFloaterLayer(options && options.floater, uid);

        let imgHref = `${base}pets/${petKey}.png`;
        if (options && options.themeSkin) {
            const themeList = (typeof window !== 'undefined' && window.THEME_SKINS_CATALOG) ? window.THEME_SKINS_CATALOG : [];
            const matched = themeList.find(s => s.id === options.themeSkin && s.forSpecies === skinId);
            if (matched) {
                imgHref = `${base}skins/${matched.id}.png`;
            }
        }

        return `
            <svg class="pet-svg pet-svg-3d skin-${skinId} evo-stage-${stage}" viewBox="0 0 140 140" style="width: 100%; height: 100%; overflow: visible;">
                <defs>
                    <linearGradient id="goldGrad-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#FFE57F" />
                        <stop offset="50%" stop-color="#FFD740" />
                        <stop offset="100%" stop-color="#FF8F00" />
                    </linearGradient>
                </defs>
                ${auraSvg}
                ${baseSvg}
                <g class="pet-body-tint-group" style="${hueStyle}">
                    <image class="pet-3d-body" href="${imgHref}" x="0" y="0" width="140" height="140" />
                </g>
                <g class="pet-accessories-front">
                    ${floaterSvg}
                </g>
            </svg>
        `;
    },

    /**
     * 批量生成全套 5 帧动作造型，供 .sprite3 打包使用
     */

    renderExportCostumes(skinId = 'default_cat', accessories = [], colorHue = 0, options = {}) {
        const poses = [
            { id: 'idle', name: '01_待机_idle' },
            { id: 'walk', name: '02_行走_walk' },
            { id: 'jump', name: '03_跳跃_jump' },
            { id: 'cheer', name: '04_欢呼_cheer' },
            { id: 'hurt', name: '05_受击_hurt' }
        ];
        return poses.map(p => ({
            id: p.id,
            name: p.name,
            svg: this.renderExportPoseSvg(skinId, accessories, colorHue, p.id, options)
        }));
    }
});
