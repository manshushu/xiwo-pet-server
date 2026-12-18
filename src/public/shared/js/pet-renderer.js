// 宠物渲染核心引擎（SVG/3D 混排、色相烘焙与动作姿势导出）
const PetRenderer = {
    uidCounter: 0,

    /**
     * 生成完整的宠物 SVG
     * @param {string} skinId 物种皮肤ID
     * @param {Array<string>} accessories 饰品与五官ID数组
     * @param {number} colorHue 本体毛色色相微调 (0-360，仅作用于身体层，不影响配饰)
     * @param {number} size 容器尺寸
     * @param {Object} options 附加参数 { level: 1, mood: 'normal' }
     */

    renderSvg(skinId = 'default_cat', accessories = [], colorHue = 0, size = 120, options = {}) {
        const uid = ++this.uidCounter;
        const accList = Array.isArray(accessories) ? accessories : [];
        const accSet = new Set(accList);
        if (options && options.aura && options.aura !== 'aura_none') {
            accSet.add(options.aura);
        }
        const rawLv = options && options.level !== undefined && options.level !== null ? Number(options.level) : 1;
        const level = isNaN(rawLv) ? 1 : rawLv;
        const filterStr = this.resolvePaletteFilter(options && options.palette, colorHue);
        const hueStyle = filterStr ? `filter: ${filterStr};` : '';

        // 1. 解析物种配色与特征方案
        const species = this.getSpeciesTheme(skinId);
        const stage = this.getEvolutionStage(level);

        if (stage === 0) {
            return this.renderEggSvg(species, size, Boolean(options && options.isCracked), uid);
        }

        // 三大御三家启用 3D 潮玩手办分层渲染管线（支持底座、光效、肩侧随从、异色与限定整套皮肤，零头颈穿模）
        if (this.isStarterSpecies(skinId) && (!options || !options.forceVector)) {
            return this.renderStarter3DRig(skinId, stage, Array.from(accSet), colorHue, level, uid, options);
        }

        // 2. 解析五官捏脸配置（支持装扮工坊自由定制）
        const eyeType = accList.find(a => a.startsWith('face_eye_')) || species.defaultEye || 'face_eye_round';
        const mouthType = accList.find(a => a.startsWith('face_mouth_')) || species.defaultMouth || 'face_mouth_cat';
        const cheekType = accList.find(a => a.startsWith('face_cheek_')) || species.defaultCheek || 'face_cheek_peach';

        // 3. 等级进化视觉层 (Lv.4+ 进阶星纹, Lv.7+ 觉醒神环)
        const evolutionBack = this.renderEvolutionBack(level, species, uid);
        const evolutionFront = this.renderEvolutionFront(level, species, uid);

        // 4. 伴生光效、展台底座、肩侧随从与背部饰品
        const auraSvg = this.renderAuraLayer(accSet, uid);
        const baseSvg = this.renderBasePedestal(options && options.base, uid);
        const floaterSvg = this.renderFloaterLayer(options && options.floater, uid);
        const backAccSvg = this.renderBackAccessories(accSet, uid);

        // 5. 物种专属尾部、耳朵/角、身体纹理、四肢
        let tailSvg;
        let headBackSvg;
        let torsoInnerSvg;
        let limbsSvg;
        let headTopSpeciesSvg;
        let anchors = null;

        if (this.isStarterSpecies(skinId)) {
            const parts = this.renderStarterParts(skinId, stage, species, uid, 'idle');
            tailSvg = parts.tailSvg;
            headBackSvg = parts.headBackSvg;
            torsoInnerSvg = parts.torsoSvg;
            limbsSvg = parts.limbsSvg;
            headTopSpeciesSvg = parts.headTopSvg;
            anchors = parts.anchors;
        } else {
            tailSvg = this.renderSpeciesTail(skinId, species, uid);
            headBackSvg = this.renderSpeciesHeadBack(skinId, species, uid);
            const bodyDecorSvg = this.renderSpeciesBodyDecor(skinId, species, uid);
            torsoInnerSvg = `
                        <!-- 身体底座圆润胶囊形 -->
                        <path class="svg-body" d="M36,72 C34,44 47,33 70,33 C93,33 106,44 104,72 C103,98 91,110 70,110 C49,110 37,98 36,72 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                        <!-- 手办顶部柔和高光 -->
                        <ellipse cx="58" cy="43" rx="16" ry="6" fill="#ffffff" opacity="0.28" transform="rotate(-10 58 43)" />
                        <!-- 肚皮 -->
                        <ellipse class="svg-belly" cx="70" cy="84" rx="22" ry="19" fill="url(#bellyGrad-${uid})" />
                        <!-- 物种专属身体花纹/装甲/斑纹 -->
                        ${bodyDecorSvg}
            `;
            limbsSvg = this.renderSpeciesLimbs(skinId, species, uid);
            headTopSpeciesSvg = this.renderSpeciesHeadTop(skinId, species, uid);
        }

        const wrapAnchor = (svg, tf) => (svg && tf ? `<g transform="${tf}">${svg}</g>` : (svg || ''));

        // 6. 捏脸五官层
        const eyesSvg = this.renderEyes(eyeType, skinId, species, uid);
        const noseMouthSvg = this.renderNoseAndMouth(mouthType, skinId, species, uid);
        const cheeksSvg = this.renderCheeks(cheekType, skinId, species, uid);

        // 7. 颈饰、眼饰、头饰、手持物（处于色相滤镜之外，保持纯正色彩）
        const neckAccSvg = wrapAnchor(this.renderNeckAccessories(accSet, uid), anchors?.neck);
        const eyeAccSvg = wrapAnchor(this.renderEyeAccessories(accSet, uid), anchors?.face);
        const headAccSvg = wrapAnchor(this.renderHeadAccessories(accSet, uid), anchors?.headAcc);
        const handAccSvg = wrapAnchor(this.renderHandAccessories(accSet, uid), anchors?.hand);
        const alignedBackAccSvg = wrapAnchor(backAccSvg, anchors?.back);
        const alignedEvoFront = wrapAnchor(evolutionFront, anchors?.evoFront);

        return `
            <svg class="pet-svg skin-${skinId} evo-stage-${stage}" viewBox="0 0 140 140" style="width: 100%; height: 100%; overflow: visible;">
                <defs>
                    <!-- 3D 潮玩手办立体渐变 -->
                    <radialGradient id="bodyGrad-${uid}" cx="38%" cy="28%" r="70%">
                        <stop offset="0%" stop-color="${species.bodyLight}" />
                        <stop offset="55%" stop-color="${species.bodyMain}" />
                        <stop offset="100%" stop-color="${species.bodyDark}" />
                    </radialGradient>
                    <linearGradient id="bellyGrad-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="${species.bellyLight}" />
                        <stop offset="100%" stop-color="${species.bellyDark}" />
                    </linearGradient>
                    <linearGradient id="earInner-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="${species.earInnerLight}" />
                        <stop offset="100%" stop-color="${species.earInnerDark}" />
                    </linearGradient>
                    <linearGradient id="goldGrad-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#FFE57F" />
                        <stop offset="50%" stop-color="#FFD740" />
                        <stop offset="100%" stop-color="#FF8F00" />
                    </linearGradient>
                    <radialGradient id="blushGrad-${uid}" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stop-color="#FF6B8B" stop-opacity="0.65" />
                        <stop offset="100%" stop-color="#FF6B8B" stop-opacity="0" />
                    </radialGradient>
                </defs>

                <!-- 0. 伴生光效、展台底座与觉醒背景环 -->
                ${auraSvg}
                ${baseSvg}
                ${evolutionBack}

                <!-- 1. 背部饰品（翅膀/披风，不随毛色变色） -->
                ${alignedBackAccSvg}

                <!-- 2. 宠物本体染色层（仅此层应用毛色色相调节） -->
                <g class="pet-body-tint-group" style="${hueStyle}">
                    <!-- 尾巴组 -->
                    <g class="pet-tail-group">
                        ${tailSvg}
                    </g>

                    <!-- 后置耳朵/鹿角/龙角 -->
                    ${headBackSvg}

                    <!-- 躯干与头部立体手办主体 -->
                    <g class="pet-torso-group">
                        ${torsoInnerSvg}
                    </g>

                    <!-- 四肢与小爪子（支持行走摆动动画） -->
                    ${limbsSvg}

                    <!-- 物种头顶自带特征（如水豚的小橘子、宇航猫面罩、招财猫金纹） -->
                    ${headTopSpeciesSvg}
                </g>

                <!-- 3. 五官表情层（独立于色相，保证眼神明亮自然） -->
                <g class="pet-face-group">
                    ${anchors?.face ? `<g transform="${anchors.face}">${cheeksSvg}${eyesSvg}${noseMouthSvg}</g>` : `${cheeksSvg}${eyesSvg}${noseMouthSvg}`}
                    ${alignedEvoFront}
                </g>

                <!-- 4. 前景穿戴配饰层（颈饰、眼镜、帽子、手持道具、悬浮随从） -->
                <g class="pet-accessories-front">
                    ${neckAccSvg}
                    ${eyeAccSvg}
                    ${headAccSvg}
                    ${handAccSvg}
                    ${floaterSvg}
                </g>
            </svg>
        `;
    },

    rotateHexHue(hex, deg = 0) {
        const angle = Number(deg) || 0;
        if (angle % 360 === 0) return hex;
        let clean = String(hex).replace('#', '').trim();
        if (clean.length === 3) {
            clean = clean.split('').map(c => c + c).join('');
        }
        if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;

        const r = parseInt(clean.slice(0, 2), 16);
        const g = parseInt(clean.slice(2, 4), 16);
        const b = parseInt(clean.slice(4, 6), 16);

        const rad = (angle * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        const rOut = r * (0.213 + 0.787 * cos - 0.213 * sin)
            + g * (0.715 - 0.715 * cos - 0.715 * sin)
            + b * (0.072 - 0.072 * cos + 0.928 * sin);
        const gOut = r * (0.213 - 0.213 * cos + 0.143 * sin)
            + g * (0.715 + 0.285 * cos + 0.140 * sin)
            + b * (0.072 - 0.072 * cos - 0.283 * sin);
        const bOut = r * (0.213 - 0.213 * cos - 0.787 * sin)
            + g * (0.715 - 0.715 * cos + 0.715 * sin)
            + b * (0.072 + 0.928 * cos + 0.072 * sin);

        const clampHex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
        return `#${clampHex(rOut)}${clampHex(gOut)}${clampHex(bOut)}`;
    },

    bakeHueInFragment(fragment, deg = 0) {
        const angle = Number(deg) || 0;
        if (angle % 360 === 0 || !fragment) return fragment;
        return fragment.replace(/#[0-9a-fA-F]{3,6}\b/g, (match) => this.rotateHexHue(match, angle));
    },

    renderPoseHurtEyes(species) {
        const stroke = species.eyeColor || '#1E1E1E';
        return `
            <g class="pet-eye">
                <line x1="48" y1="52" x2="60" y2="62" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
                <line x1="60" y1="52" x2="48" y2="62" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
                <line x1="80" y1="52" x2="92" y2="62" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
                <line x1="92" y1="52" x2="80" y2="62" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
            </g>
        `;
    },

    renderPoseHurtMouth(skinId) {
        if (skinId === 'chubby_penguin' || skinId === 'starter_water_penguin') {
            return `
                <g class="pet-mouth">
                    <ellipse cx="70" cy="65" rx="6" ry="3.5" fill="#FFB300" stroke="#E65100" stroke-width="1.2" />
                    <path d="M64,67 Q67,70 70,67 Q73,70 76,67" fill="none" stroke="#5D4037" stroke-width="1.4" stroke-linecap="round" />
                </g>
            `;
        }
        return `
            <g class="pet-mouth">
                <polygon points="67,63 73,63 70,66" fill="#FF7043" />
                <path d="M61,70 Q64,66 67,70 Q70,74 73,70 Q76,66 79,70" fill="none" stroke="#5D4037" stroke-width="2" stroke-linecap="round" />
            </g>
        `;
    },

    renderPoseOverlay(pose) {
        if (pose === 'cheer') {
            return `
                <g class="pose-cheer-fx">
                    <path d="M18,46 Q18,52 24,52 Q18,52 18,58 Q18,52 12,52 Q18,52 18,46 Z" fill="#FDE047" stroke="#F59E0B" stroke-width="0.8" />
                    <path d="M122,42 Q122,48 128,48 Q122,48 122,54 Q122,48 116,48 Q122,48 122,42 Z" fill="#FDE047" stroke="#F59E0B" stroke-width="0.8" />
                </g>
            `;
        }
        if (pose === 'hurt') {
            return `
                <g class="pose-hurt-fx">
                    <path d="M56,14 C56,8 84,8 84,14 C84,19 60,19 60,14 C60,11 76,11 76,14" fill="none" stroke="#FBBF24" stroke-width="2" stroke-linecap="round" />
                    <line x1="16" y1="54" x2="26" y2="59" stroke="#FB7185" stroke-width="2.2" stroke-linecap="round" />
                    <line x1="14" y1="65" x2="25" y2="66" stroke="#FB7185" stroke-width="2.2" stroke-linecap="round" />
                </g>
            `;
        }
        return '';
    },

    /**
     * 渲染单个独立可用、兼容 Scratch 3.0 / Mind+ 的纯矢量动作造型 SVG
     * 画布尺寸固定 120x120，几何中心对齐 (60, 60)
     */

    renderExportPoseSvg(skinId = 'default_cat', accessories = [], colorHue = 0, pose = 'idle', options = {}) {
        const uid = `exp-${pose}`;
        const accList = Array.isArray(accessories) ? accessories : [];
        const accSet = new Set(accList);
        const level = Number(options.level) || 1;
        const hueDeg = Number(colorHue) || 0;

        // 1. 解析基础配色并烘焙色相旋转（用于本体渐变与线稿）
        const rawSpecies = this.getSpeciesTheme(skinId);
        const bakedSpecies = {
            ...rawSpecies,
            bodyLight: this.rotateHexHue(rawSpecies.bodyLight, hueDeg),
            bodyMain: this.rotateHexHue(rawSpecies.bodyMain, hueDeg),
            bodyDark: this.rotateHexHue(rawSpecies.bodyDark, hueDeg),
            bellyLight: this.rotateHexHue(rawSpecies.bellyLight, hueDeg),
            bellyDark: this.rotateHexHue(rawSpecies.bellyDark, hueDeg),
            earInnerLight: this.rotateHexHue(rawSpecies.earInnerLight, hueDeg),
            earInnerDark: this.rotateHexHue(rawSpecies.earInnerDark, hueDeg),
            outline: this.rotateHexHue(rawSpecies.outline, hueDeg)
        };

        // 2. 五官配置（欢呼与受击动作对应表情变化）
        let eyeType = accList.find(a => a.startsWith('face_eye_')) || rawSpecies.defaultEye || 'face_eye_round';
        let mouthType = accList.find(a => a.startsWith('face_mouth_')) || rawSpecies.defaultMouth || 'face_mouth_cat';
        const cheekType = accList.find(a => a.startsWith('face_cheek_')) || rawSpecies.defaultCheek || 'face_cheek_peach';

        if (pose === 'jump' && eyeType === 'face_eye_cool') {
            eyeType = 'face_eye_sparkle';
        } else if (pose === 'cheer') {
            eyeType = 'face_eye_happy';
            mouthType = 'face_mouth_grin';
        }

        // 3. 伴生与进化层（不受色相影响）
        const stage = this.getEvolutionStage(level);
        const evolutionBack = this.renderEvolutionBack(level, rawSpecies, uid);
        const evolutionFront = this.renderEvolutionFront(level, rawSpecies, uid);
        const auraSvg = this.renderAuraLayer(accSet, uid);
        const backAccSvg = this.renderBackAccessories(accSet, uid);

        // 4. 宠物本体染色层（烘焙颜色变化，去掉 CSS filter）
        let tailSvg;
        let headBackSvg;
        let torsoInnerSvg;
        let limbsSvg;
        let headTopSpeciesSvg;
        let anchors = null;

        if (this.isStarterSpecies(skinId)) {
            const parts = this.renderStarterParts(skinId, stage, rawSpecies, uid, pose);
            tailSvg = this.bakeHueInFragment(parts.tailSvg, hueDeg);
            headBackSvg = this.bakeHueInFragment(parts.headBackSvg, hueDeg);
            torsoInnerSvg = this.bakeHueInFragment(parts.torsoSvg, hueDeg);
            limbsSvg = this.bakeHueInFragment(parts.limbsSvg, hueDeg);
            headTopSpeciesSvg = this.bakeHueInFragment(parts.headTopSvg, hueDeg);
            anchors = parts.anchors;
        } else {
            tailSvg = this.bakeHueInFragment(this.renderSpeciesTail(skinId, rawSpecies, uid), hueDeg);
            headBackSvg = this.bakeHueInFragment(this.renderSpeciesHeadBack(skinId, rawSpecies, uid), hueDeg);
            const bodyDecorSvg = this.bakeHueInFragment(this.renderSpeciesBodyDecor(skinId, rawSpecies, uid), hueDeg);
            torsoInnerSvg = `
                    <path d="M36,72 C34,44 47,33 70,33 C93,33 106,44 104,72 C103,98 91,110 70,110 C49,110 37,98 36,72 Z" fill="url(#bodyGrad-${uid})" stroke="${bakedSpecies.outline}" stroke-width="2" />
                    <ellipse cx="58" cy="43" rx="16" ry="6" fill="#FFFFFF" opacity="0.28" transform="rotate(-10 58 43)" />
                    <ellipse cx="70" cy="84" rx="22" ry="19" fill="url(#bellyGrad-${uid})" />
                    ${bodyDecorSvg}
            `;
            limbsSvg = this.bakeHueInFragment(this.renderSpeciesLimbs(skinId, rawSpecies, uid, pose), hueDeg);
            headTopSpeciesSvg = this.bakeHueInFragment(this.renderSpeciesHeadTop(skinId, rawSpecies, uid), hueDeg);
        }

        const wrapAnchor = (svg, tf) => (svg && tf ? `<g transform="${tf}">${svg}</g>` : (svg || ''));

        // 5. 五官与前景配饰（不随毛色变色）
        const eyesSvg = pose === 'hurt'
            ? this.renderPoseHurtEyes(rawSpecies)
            : this.renderEyes(eyeType, skinId, rawSpecies, uid);
        const noseMouthSvg = pose === 'hurt'
            ? this.renderPoseHurtMouth(skinId)
            : this.renderNoseAndMouth(mouthType, skinId, rawSpecies, uid);
        const cheeksSvg = this.renderCheeks(cheekType, skinId, rawSpecies, uid);

        const neckAccSvg = wrapAnchor(this.renderNeckAccessories(accSet, uid), anchors?.neck);
        const eyeAccSvg = wrapAnchor(this.renderEyeAccessories(accSet, uid), anchors?.face);
        const headAccSvg = wrapAnchor(this.renderHeadAccessories(accSet, uid), anchors?.headAcc);
        const handAccRaw = wrapAnchor(this.renderHandAccessories(accSet, uid), anchors?.hand);
        const alignedBackAccSvg = wrapAnchor(backAccSvg, anchors?.back);
        const alignedEvoFront = wrapAnchor(evolutionFront, anchors?.evoFront);

        // 手持道具随动作手臂同步摆动
        const handTransform = pose === 'walk'
            ? ' transform="rotate(14 102 78)"'
            : (pose === 'cheer' ? ' transform="translate(-8, -22) rotate(-25 102 78)"' : (pose === 'hurt' ? ' transform="rotate(-24 102 78)"' : ''));
        const handAccSvg = handAccRaw ? `<g${handTransform}>${handAccRaw}</g>` : '';

        // 6. 全身动作姿势骨架变换（以中心 70,70 为基准）
        const bodyPoseTransformMap = {
            idle: '',
            walk: ' transform="translate(0, -2) rotate(4 70 85)"',
            jump: ' transform="translate(0, -11) scale(0.97 1.04)"',
            cheer: ' transform="translate(0, -5)"',
            hurt: ' transform="translate(-3, 2) rotate(-11 70 85)"'
        };
        const rootTransform = bodyPoseTransformMap[pose] || '';
        const tailTransform = pose === 'walk' ? ' transform="rotate(10 36 88)"' : '';
        const poseFxSvg = this.renderPoseOverlay(pose);

        const jumpShadow = pose === 'jump'
            ? '<ellipse cx="70" cy="116" rx="22" ry="4" fill="#334155" fill-opacity="0.18" />'
            : '';

        return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="120" height="120" viewBox="0 0 120 120">
    <defs>
        <radialGradient id="bodyGrad-${uid}" cx="38%" cy="28%" r="70%">
            <stop offset="0%" stop-color="${bakedSpecies.bodyLight}" />
            <stop offset="55%" stop-color="${bakedSpecies.bodyMain}" />
            <stop offset="100%" stop-color="${bakedSpecies.bodyDark}" />
        </radialGradient>
        <linearGradient id="bellyGrad-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${bakedSpecies.bellyLight}" />
            <stop offset="100%" stop-color="${bakedSpecies.bellyDark}" />
        </linearGradient>
        <linearGradient id="earInner-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${bakedSpecies.earInnerLight}" />
            <stop offset="100%" stop-color="${bakedSpecies.earInnerDark}" />
        </linearGradient>
        <linearGradient id="goldGrad-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFE57F" />
            <stop offset="50%" stop-color="#FFD740" />
            <stop offset="100%" stop-color="#FF8F00" />
        </linearGradient>
        <radialGradient id="blushGrad-${uid}" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#FF6B8B" stop-opacity="0.65" />
            <stop offset="100%" stop-color="#FF6B8B" stop-opacity="0" />
        </radialGradient>
    </defs>
    <g transform="translate(60, 60) scale(0.75) translate(-70, -70)">
        ${jumpShadow}
        <g${rootTransform}>
            ${auraSvg}
            ${evolutionBack}
            ${alignedBackAccSvg}
            <g>
                <g${tailTransform}>${tailSvg}</g>
                ${headBackSvg}
                <g>
                    ${torsoInnerSvg}
                </g>
                ${limbsSvg}
                ${headTopSpeciesSvg}
            </g>
            <g>
                ${anchors?.face ? `<g transform="${anchors.face}">${cheeksSvg}${eyesSvg}${noseMouthSvg}</g>` : `${cheeksSvg}${eyesSvg}${noseMouthSvg}`}
                ${alignedEvoFront}
            </g>
            <g>
                ${neckAccSvg}
                ${eyeAccSvg}
                ${headAccSvg}
                ${handAccSvg}
            </g>
            ${poseFxSvg}
        </g>
    </g>
</svg>`;
    }
};

if (typeof window !== 'undefined') {
    window.PetRenderer = PetRenderer;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PetRenderer;
}
