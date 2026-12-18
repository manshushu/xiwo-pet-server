// 宠物渲染器 - 物种主题、孵化蛋与御三家/经典物种基础轮廓
Object.assign(PetRenderer, {
    getSpeciesTheme(skinId) {
        const themes = {
            default_cat: {
                bodyLight: '#FFB74D', bodyMain: '#FF9800', bodyDark: '#E65100',
                bellyLight: '#FFFDF7', bellyDark: '#FFE0B2',
                earInnerLight: '#FFCDD2', earInnerDark: '#F48FB1',
                outline: '#8D4004', eyeColor: '#2B1E16',
                defaultEye: 'face_eye_round', defaultMouth: 'face_mouth_cat', defaultCheek: 'face_cheek_whiskers'
            },
            shiba_sunny: {
                bodyLight: '#FFD54F', bodyMain: '#F59E0B', bodyDark: '#B45309',
                bellyLight: '#FFFFFF', bellyDark: '#FEF3C7',
                earInnerLight: '#FDE68A', earInnerDark: '#D97706',
                outline: '#78350F', eyeColor: '#27170A',
                defaultEye: 'face_eye_happy', defaultMouth: 'face_mouth_grin', defaultCheek: 'face_cheek_peach'
            },
            capybara_zen: {
                bodyLight: '#D7A172', bodyMain: '#B47B44', bodyDark: '#7C4D25',
                bellyLight: '#E6BE9A', bellyDark: '#C89263',
                earInnerLight: '#8D5B34', earInnerDark: '#5D3A1A',
                outline: '#4E2F14', eyeColor: '#23160C',
                defaultEye: 'face_eye_cool', defaultMouth: 'face_mouth_calm', defaultCheek: 'face_cheek_peach'
            },
            mech_dog: {
                bodyLight: '#E0F7FA', bodyMain: '#78909C', bodyDark: '#37474F',
                bellyLight: '#80DEEA', bellyDark: '#00ACC1',
                earInnerLight: '#00E5FF', earInnerDark: '#00838F',
                outline: '#263238', eyeColor: '#00E5FF',
                defaultEye: 'face_eye_round', defaultMouth: 'face_mouth_cat', defaultCheek: 'face_cheek_bolt'
            },
            bamboo_panda: {
                bodyLight: '#FFFFFF', bodyMain: '#F8FAFC', bodyDark: '#CBD5E1',
                bellyLight: '#FFFFFF', bellyDark: '#F1F5F9',
                earInnerLight: '#334155', earInnerDark: '#0F172A',
                outline: '#1E293B', eyeColor: '#0F172A',
                defaultEye: 'face_eye_sparkle', defaultMouth: 'face_mouth_blep', defaultCheek: 'face_cheek_peach'
            },
            chubby_penguin: {
                bodyLight: '#7DD3FC', bodyMain: '#38BDF8', bodyDark: '#0284C7',
                bellyLight: '#FFFFFF', bellyDark: '#E0F2FE',
                earInnerLight: '#BAE6FD', earInnerDark: '#0369A1',
                outline: '#0C4A6E', eyeColor: '#0F172A',
                defaultEye: 'face_eye_round', defaultMouth: 'face_mouth_owo', defaultCheek: 'face_cheek_peach'
            },
            fire_dragon: {
                bodyLight: '#FF8A65', bodyMain: '#FF5722', bodyDark: '#BF360C',
                bellyLight: '#FFF59D', bellyDark: '#FBC02D',
                earInnerLight: '#FFD54F', earInnerDark: '#F57F17',
                outline: '#7F1D1D', eyeColor: '#B71C1C',
                defaultEye: 'face_eye_star', defaultMouth: 'face_mouth_fang', defaultCheek: 'face_cheek_bolt'
            },
            ice_spirit: {
                bodyLight: '#E0F7FA', bodyMain: '#80DEEA', bodyDark: '#0097A7',
                bellyLight: '#FFFFFF', bellyDark: '#B2EBF2',
                earInnerLight: '#B388FF', earInnerDark: '#4DD0E1',
                outline: '#006064', eyeColor: '#00695C',
                defaultEye: 'face_eye_sparkle', defaultMouth: 'face_mouth_cat', defaultCheek: 'face_cheek_stars'
            },
            magic_fox: {
                bodyLight: '#FBCFE8', bodyMain: '#F472B6', bodyDark: '#BE185D',
                bellyLight: '#FFF1F2', bellyDark: '#FCE7F3',
                earInnerLight: '#FEF08A', earInnerDark: '#F43F5E',
                outline: '#831843', eyeColor: '#881337',
                defaultEye: 'face_eye_wink', defaultMouth: 'face_mouth_cat', defaultCheek: 'face_cheek_hearts'
            },
            astro_cat: {
                bodyLight: '#F3E8FF', bodyMain: '#C084FC', bodyDark: '#6B21A8',
                bellyLight: '#FFFFFF', bellyDark: '#E9D5FF',
                earInnerLight: '#38BDF8', earInnerDark: '#7C3AED',
                outline: '#4C1D95', eyeColor: '#3B0764',
                defaultEye: 'face_eye_star', defaultMouth: 'face_mouth_grin', defaultCheek: 'face_cheek_stars'
            },
            lucky_cat: {
                bodyLight: '#FFF8E1', bodyMain: '#FFD54F', bodyDark: '#EF6C00',
                bellyLight: '#FFFFFF', bellyDark: '#FFECB3',
                earInnerLight: '#EF5350', earInnerDark: '#B71C1C',
                outline: '#9A3412', eyeColor: '#3E2723',
                defaultEye: 'face_eye_happy', defaultMouth: 'face_mouth_grin', defaultCheek: 'face_cheek_whiskers'
            },
            sky_dragon: {
                bodyLight: '#FFFDE7', bodyMain: '#FFD740', bodyDark: '#FF8F00',
                bellyLight: '#FFFFFF', bellyDark: '#FFF59D',
                earInnerLight: '#80D8FF', earInnerDark: '#00B0FF',
                outline: '#B45309', eyeColor: '#D97706',
                defaultEye: 'face_eye_star', defaultMouth: 'face_mouth_cat', defaultCheek: 'face_cheek_stars'
            },
            starter_fire_fox: {
                bodyLight: '#FFB38A', bodyMain: '#FF6B35', bodyDark: '#C2410C',
                bellyLight: '#FFFBEB', bellyDark: '#FDE68A',
                earInnerLight: '#FFF3E0', earInnerDark: '#FDBA74',
                outline: '#7C2D12', eyeColor: '#9A3412',
                defaultEye: 'face_eye_sparkle', defaultMouth: 'face_mouth_fang', defaultCheek: 'face_cheek_peach'
            },
            starter_water_penguin: {
                bodyLight: '#7DD3FC', bodyMain: '#0EA5E9', bodyDark: '#0369A1',
                bellyLight: '#FFFFFF', bellyDark: '#E0F2FE',
                earInnerLight: '#E0F2FE', earInnerDark: '#38BDF8',
                outline: '#0C4A6E', eyeColor: '#0F172A',
                defaultEye: 'face_eye_round', defaultMouth: 'face_mouth_grin', defaultCheek: 'face_cheek_peach'
            },
            starter_grass_dino: {
                bodyLight: '#86EFAC', bodyMain: '#22C55E', bodyDark: '#15803D',
                bellyLight: '#FEFCE8', bellyDark: '#D9F99D',
                earInnerLight: '#DCFCE7', earInnerDark: '#4ADE80',
                outline: '#14532D', eyeColor: '#14532D',
                defaultEye: 'face_eye_round', defaultMouth: 'face_mouth_grin', defaultCheek: 'face_cheek_peach'
            }
        };
        return themes[skinId] || themes.default_cat;
    },

    isStarterSpecies(skinId) {
        return skinId === 'starter_fire_fox' || skinId === 'starter_water_penguin' || skinId === 'starter_grass_dino';
    },

    getEvolutionStage(level = 1) {
        const lv = Number(level);
        if (isNaN(lv)) return 1;
        if (lv <= 0) return 0;
        return lv >= 7 ? 3 : (lv >= 4 ? 2 : 1);
    },

    renderEggSvg(species, size = 120, isCracked = false, uid = 1) {
        const mainColor = (species && species.bodyMain) || '#F59E0B';
        const lightColor = (species && species.bodyLight) || '#FDE68A';
        const darkColor = (species && species.bodyDark) || '#D97706';
        const outline = (species && species.outline) || '#78350F';
        const crackSvg = isCracked
            ? `<path d="M58,42 L68,55 L60,68 L74,82 L66,94" fill="none" stroke="${outline}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
               <path d="M68,55 L79,59" fill="none" stroke="${outline}" stroke-width="2.4" stroke-linecap="round" />`
            : '';
        return `
        <svg viewBox="0 0 140 140" width="${size}" height="${size}" class="pet-egg-svg">
            <defs>
                <radialGradient id="eggGrad-${uid}" cx="38%" cy="32%" r="68%">
                    <stop offset="0%" stop-color="#FFFBEB" />
                    <stop offset="55%" stop-color="${lightColor}" />
                    <stop offset="100%" stop-color="${mainColor}" />
                </radialGradient>
            </defs>
            <ellipse cx="70" cy="118" rx="34" ry="8" fill="#000000" opacity="0.14" />
            <path d="M70,26 C92,26 106,58 106,84 C106,105 90,116 70,116 C50,116 34,105 34,84 C34,58 48,26 70,26 Z"
                  fill="url(#eggGrad-${uid})" stroke="${outline}" stroke-width="3" />
            <circle cx="54" cy="56" r="7" fill="${darkColor}" opacity="0.32" />
            <circle cx="84" cy="70" r="9" fill="${darkColor}" opacity="0.28" />
            <circle cx="58" cy="92" r="5" fill="${darkColor}" opacity="0.26" />
            <ellipse cx="56" cy="46" rx="10" ry="5" fill="#FFFFFF" opacity="0.45" transform="rotate(-28 56 46)" />
            ${crackSvg}
        </svg>`;
    },

    /**
     * 三大初始伙伴 1~3 阶完全独立形态骨骼渲染器
     * 严格使用纯矢量路径与 Hex 配色，无 CSS filter / rgba / emoji，兼容 Mind+ .sprite3 导出
     */

    renderStarterParts(skinId, stage, species, uid, pose = 'idle') {
        const poseTf = {
            idle: { la: '', ra: '', ll: '', rl: '' },
            walk: {
                la: ' transform="rotate(-22 40 74)"',
                ra: ' transform="rotate(22 100 74)"',
                ll: ' transform="translate(-4, -5) rotate(16 55 108)"',
                rl: ' transform="translate(5, 2) rotate(-16 85 108)"'
            },
            jump: {
                la: ' transform="rotate(38 40 74) translate(-2, -5)"',
                ra: ' transform="rotate(-38 100 74) translate(2, -5)"',
                ll: ' transform="translate(-2, 4) rotate(-12 55 108)"',
                rl: ' transform="translate(2, 4) rotate(12 85 108)"'
            },
            cheer: {
                la: ' transform="rotate(110 40 74) translate(2, -4)"',
                ra: ' transform="rotate(-110 100 74) translate(-2, -4)"',
                ll: ' transform="translate(0, -3)"',
                rl: ' transform="translate(0, -3)"'
            },
            hurt: {
                la: ' transform="rotate(50 40 74)"',
                ra: ' transform="rotate(-50 100 74)"',
                ll: ' transform="rotate(-10 55 108)"',
                rl: ' transform="rotate(15 85 108)"'
            }
        }[pose] || { la: '', ra: '', ll: '', rl: '' };

        if (skinId === 'starter_fire_fox') {
            if (stage === 1) {
                return {
                    anchors: {
                        face: 'translate(0, 2)',
                        headAcc: 'translate(0, 2)',
                        neck: 'translate(0, 3)',
                        back: 'translate(0, 4)',
                        hand: 'translate(-2, 4)',
                        evoFront: 'translate(0, 6)'
                    },
                    tailSvg: `
                        <g class="pet-tail">
                            <path d="M38,94 C18,92 10,72 22,56 C27,63 32,74 42,83 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.9" />
                            <path d="M22,56 C14,48 16,37 24,43 C27,36 33,43 29,54 Z" fill="#FDE047" stroke="#EA580C" stroke-width="1.3" />
                        </g>`,
                    headBackSvg: `
                        <g class="pet-head-ears">
                            <path class="ear-left" d="M37,48 L27,13 L56,33 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" stroke-linejoin="round" />
                            <path d="M40,44 L32,20 L51,35 Z" fill="url(#earInner-${uid})" />
                            <polygon points="27,13 31,23 39,20" fill="#EF4444" />
                            <path class="ear-right" d="M103,48 L113,13 L84,33 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" stroke-linejoin="round" />
                            <path d="M100,44 L108,20 L89,35 Z" fill="url(#earInner-${uid})" />
                            <polygon points="113,13 109,23 101,20" fill="#EF4444" />
                        </g>`,
                    torsoSvg: `
                        <path class="svg-body" d="M37,72 C34,44 46,33 70,33 C94,33 106,44 103,72 L106,66 L101,80 C102,99 90,109 70,109 C50,109 38,99 39,80 L34,66 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" stroke-linejoin="round" />
                        <ellipse cx="58" cy="43" rx="15" ry="5.5" fill="#FFFFFF" opacity="0.26" transform="rotate(-10 58 43)" />
                        <path d="M51,74 Q58,82 70,77 Q82,82 89,74 C92,89 83,104 70,104 C57,104 48,89 51,74 Z" fill="url(#bellyGrad-${uid})" stroke="${species.outline}" stroke-width="1.3" />`,
                    limbsSvg: `
                        <g${poseTf.la}><ellipse class="pet-arm-left" cx="38" cy="80" rx="6.5" ry="9" transform="rotate(18 38 80)" fill="#EA580C" stroke="${species.outline}" stroke-width="1.8" /></g>
                        <g${poseTf.ra}><ellipse class="pet-arm-right" cx="102" cy="80" rx="6.5" ry="9" transform="rotate(-18 102 80)" fill="#EA580C" stroke="${species.outline}" stroke-width="1.8" /></g>
                        <g class="pet-leg-left"${poseTf.ll}><ellipse cx="55" cy="108" rx="9" ry="5.5" fill="#C2410C" stroke="${species.outline}" stroke-width="1.8" /></g>
                        <g class="pet-leg-right"${poseTf.rl}><ellipse cx="85" cy="108" rx="9" ry="5.5" fill="#C2410C" stroke="${species.outline}" stroke-width="1.8" /></g>`,
                    headTopSvg: `<path d="M66,35 C65,24 70,19 72,27 C75,21 79,25 75,35 Z" fill="#FDE047" stroke="#EA580C" stroke-width="1.2" />`
                };
            }
            if (stage === 2) {
                return {
                    anchors: {
                        face: 'translate(70, 46) scale(0.86) translate(-70, -57)',
                        headAcc: 'translate(70, 46) scale(0.86) translate(-70, -57)',
                        neck: 'translate(70, 66) scale(0.84) translate(-70, -78)',
                        back: 'translate(70, 76) scale(0.88) translate(-70, -74)',
                        hand: 'translate(-4, -2)',
                        evoFront: 'translate(0, 2)'
                    },
                    tailSvg: `
                        <g class="pet-tail">
                            <path d="M48,88 C20,86 8,62 18,40 C26,52 34,62 50,78 Z" fill="#FF6B35" stroke="${species.outline}" stroke-width="1.9" />
                            <path d="M18,40 C12,32 18,22 25,30 C28,23 35,30 29,42 Z" fill="#FDE047" stroke="#EA580C" stroke-width="1.2" />
                            <path d="M92,88 C118,86 128,64 118,44 C112,56 104,66 90,78 Z" fill="#FF6B35" stroke="${species.outline}" stroke-width="1.9" />
                            <path d="M118,44 C124,36 118,26 111,34 C108,28 101,34 107,46 Z" fill="#FDE047" stroke="#EA580C" stroke-width="1.2" />
                        </g>`,
                    headBackSvg: `
                        <g class="pet-head-ears">
                            <path class="ear-left" d="M44,39 L24,10 L60,26 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" stroke-linejoin="round" />
                            <path d="M46,36 L32,16 L56,28 Z" fill="#FEF3C7" />
                            <polygon points="24,10 30,21 38,16" fill="#DC2626" />
                            <path class="ear-right" d="M96,39 L116,10 L80,26 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" stroke-linejoin="round" />
                            <path d="M94,36 L108,16 L84,28 Z" fill="#FEF3C7" />
                            <polygon points="116,10 110,21 102,16" fill="#DC2626" />
                        </g>`,
                    torsoSvg: `
                        <path class="svg-body" d="M48,66 C45,84 48,104 70,104 C92,104 95,84 92,66 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                        <path d="M52,66 Q60,79 70,73 Q80,79 88,66 L83,96 Q70,101 57,96 Z" fill="url(#bellyGrad-${uid})" />
                        <path d="M49,85 Q70,91 91,85 L90,91 Q70,96 50,91 Z" fill="#DC2626" stroke="${species.outline}" stroke-width="1.2" />
                        <path d="M42,46 C42,27 54,22 70,22 C86,22 98,27 98,46 L103,50 L96,55 C92,65 82,69 70,69 C58,69 48,65 44,55 L37,50 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" stroke-linejoin="round" />
                        <ellipse cx="60" cy="30" rx="12" ry="4" fill="#FFFFFF" opacity="0.25" transform="rotate(-10 60 30)" />`,
                    limbsSvg: `
                        <g${poseTf.la}>
                            <path class="pet-arm-left" d="M49,68 C37,72 34,84 40,90 C44,92 49,84 50,76 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                            <circle cx="40" cy="87" r="4" fill="#B91C1C" stroke="${species.outline}" stroke-width="1.2" />
                        </g>
                        <g${poseTf.ra}>
                            <path class="pet-arm-right" d="M91,68 C103,72 106,84 100,90 C96,92 91,84 90,76 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                            <circle cx="100" cy="87" r="4" fill="#B91C1C" stroke="${species.outline}" stroke-width="1.2" />
                        </g>
                        <g class="pet-leg-left"${poseTf.ll}>
                            <path d="M54,99 L51,113 L62,113 L64,101 Z" fill="#9A3412" stroke="${species.outline}" stroke-width="1.8" />
                            <ellipse cx="55" cy="114" rx="8" ry="4" fill="#FEF3C7" stroke="${species.outline}" stroke-width="1.4" />
                        </g>
                        <g class="pet-leg-right"${poseTf.rl}>
                            <path d="M86,99 L89,113 L78,113 L76,101 Z" fill="#9A3412" stroke="${species.outline}" stroke-width="1.8" />
                            <ellipse cx="85" cy="114" rx="8" ry="4" fill="#FEF3C7" stroke="${species.outline}" stroke-width="1.4" />
                        </g>`,
                    headTopSvg: `<path d="M62,25 L68,12 L72,22 L77,11 L80,25 Z" fill="#FDE047" stroke="#DC2626" stroke-width="1.3" stroke-linejoin="round" />`
                };
            }
            // Stage 3: 炽天九曜灵狐
            return {
                anchors: {
                    face: 'translate(70, 40) scale(0.79) translate(-70, -57)',
                    headAcc: 'translate(70, 40) scale(0.79) translate(-70, -57)',
                    neck: 'translate(70, 60) scale(0.82) translate(-70, -78)',
                    back: 'translate(70, 70) scale(0.88) translate(-70, -74)',
                    hand: 'translate(-3, -4)',
                    evoFront: 'translate(0, -4)'
                },
                tailSvg: `
                    <g class="pet-tail">
                        <path d="M56,90 C22,96 8,70 16,52 C28,58 42,74 56,84 Z" fill="#EF4444" stroke="${species.outline}" stroke-width="1.6" />
                        <path d="M56,84 C16,74 10,44 26,28 C34,42 46,62 58,80 Z" fill="#FF6B35" stroke="${species.outline}" stroke-width="1.6" />
                        <path d="M62,78 C36,52 34,24 52,16 C56,34 62,56 66,76 Z" fill="#F97316" stroke="${species.outline}" stroke-width="1.6" />
                        <path d="M78,78 C104,52 106,24 88,16 C84,34 78,56 74,76 Z" fill="#F97316" stroke="${species.outline}" stroke-width="1.6" />
                        <path d="M84,84 C124,74 130,44 114,28 C106,42 94,62 82,80 Z" fill="#FF6B35" stroke="${species.outline}" stroke-width="1.6" />
                        <path d="M84,90 C118,96 132,70 124,52 C112,58 98,74 84,84 Z" fill="#EF4444" stroke="${species.outline}" stroke-width="1.6" />
                        <circle cx="19" cy="54" r="4" fill="#FDE047" /><circle cx="28" cy="31" r="4.5" fill="#FDE047" />
                        <circle cx="51" cy="19" r="4" fill="#FDE047" /><circle cx="89" cy="19" r="4" fill="#FDE047" />
                        <circle cx="112" cy="31" r="4.5" fill="#FDE047" /><circle cx="121" cy="54" r="4" fill="#FDE047" />
                    </g>`,
                headBackSvg: `
                    <g class="pet-head-ears">
                        <path class="ear-left" d="M48,34 L30,7 L60,22 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.9" stroke-linejoin="round" />
                        <path d="M49,31 L36,13 L57,24 Z" fill="#FEF3C7" />
                        <polygon points="30,7 35,17 42,13" fill="#FDE047" stroke="#DC2626" stroke-width="0.9" />
                        <path class="ear-right" d="M92,34 L110,7 L80,22 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.9" stroke-linejoin="round" />
                        <path d="M91,31 L104,13 L83,24 Z" fill="#FEF3C7" />
                        <polygon points="110,7 105,17 98,13" fill="#FDE047" stroke="#DC2626" stroke-width="0.9" />
                    </g>`,
                torsoSvg: `
                    <path class="svg-body" d="M47,58 C44,82 47,104 70,104 C93,104 96,82 93,58 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                    <path d="M43,60 Q56,74 70,66 Q84,74 97,60 L90,78 Q70,84 50,78 Z" fill="#FFFBEB" stroke="#D97706" stroke-width="1.4" />
                    <path d="M53,82 Q70,89 87,82 L85,91 Q70,96 55,91 Z" fill="#B91C1C" stroke="#7C2D12" stroke-width="1.2" />
                    <circle cx="70" cy="87" r="4.5" fill="url(#goldGrad-${uid})" stroke="#92400E" stroke-width="1" />
                    <path d="M45,40 C45,23 56,18 70,18 C84,18 95,23 95,40 L100,45 L93,49 C89,58 80,62 70,62 C60,62 51,58 47,49 L40,45 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" stroke-linejoin="round" />`,
                limbsSvg: `
                    <g${poseTf.la}>
                        <path class="pet-arm-left" d="M48,62 C36,68 33,82 39,88 C43,90 48,80 49,71 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                        <rect x="35" y="81" width="9" height="4" rx="2" fill="#FDE047" stroke="#B45309" stroke-width="1" />
                    </g>
                    <g${poseTf.ra}>
                        <path class="pet-arm-right" d="M92,62 C104,68 107,82 101,88 C97,90 92,80 91,71 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                        <rect x="96" y="81" width="9" height="4" rx="2" fill="#FDE047" stroke="#B45309" stroke-width="1" />
                    </g>
                    <g class="pet-leg-left"${poseTf.ll}>
                        <path d="M55,100 L52,115 L63,115 L65,102 Z" fill="#9A3412" stroke="${species.outline}" stroke-width="1.8" />
                        <ellipse cx="56" cy="116" rx="8" ry="4" fill="#FDE047" stroke="#92400E" stroke-width="1.3" />
                    </g>
                    <g class="pet-leg-right"${poseTf.rl}>
                        <path d="M85,100 L88,115 L77,115 L75,102 Z" fill="#9A3412" stroke="${species.outline}" stroke-width="1.8" />
                        <ellipse cx="84" cy="116" rx="8" ry="4" fill="#FDE047" stroke="#92400E" stroke-width="1.3" />
                    </g>`,
                headTopSvg: `
                    <polygon points="70,19 74,25 70,31 66,25" fill="#FDE047" stroke="#B91C1C" stroke-width="1.1" />
                    <path d="M62,21 L67,10 L70,18 L73,10 L78,21 Z" fill="#F97316" stroke="#7C2D12" stroke-width="1.1" />`
            };
        }

        if (skinId === 'starter_water_penguin') {
            if (stage === 1) {
                return {
                    anchors: {
                        face: 'translate(0, 3)',
                        headAcc: 'translate(0, 3)',
                        neck: 'translate(0, 3)',
                        back: 'translate(0, 4)',
                        hand: 'translate(-2, 4)',
                        evoFront: 'translate(0, 7)'
                    },
                    tailSvg: `
                        <g class="pet-tail">
                            <polygon points="37,92 24,96 37,102" fill="#0369A1" stroke="${species.outline}" stroke-width="1.6" />
                            <circle cx="20" cy="78" r="5.5" fill="#E0F2FE" stroke="#38BDF8" stroke-width="1.4" />
                            <circle cx="18.5" cy="76.5" r="1.5" fill="#FFFFFF" />
                            <circle cx="14" cy="64" r="3.5" fill="#E0F2FE" stroke="#38BDF8" stroke-width="1.2" />
                        </g>`,
                    headBackSvg: `<g class="pet-head-ears"></g>`,
                    torsoSvg: `
                        <path class="svg-body" d="M36,74 C35,44 48,34 70,34 C92,34 105,44 104,74 C104,98 92,108 70,108 C48,108 36,98 36,74 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                        <path class="svg-belly" d="M44,58 C44,47 54,44 63,48 L70,53 L77,48 C86,44 96,47 96,58 C96,67 91,72 88,75 C94,81 95,94 88,101 C83,106 57,106 52,101 C45,94 46,81 52,75 C49,72 44,67 44,58 Z" fill="url(#bellyGrad-${uid})" stroke="#7DD3FC" stroke-width="1" />
                        <ellipse cx="58" cy="40" rx="13" ry="4.5" fill="#FFFFFF" opacity="0.28" transform="rotate(-8 58 40)" />`,
                    limbsSvg: `
                        <g${poseTf.la}><ellipse class="pet-arm-left" cx="35" cy="77" rx="7" ry="13" transform="rotate(24 35 77)" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" /></g>
                        <g${poseTf.ra}><ellipse class="pet-arm-right" cx="105" cy="77" rx="7" ry="13" transform="rotate(-24 105 77)" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" /></g>
                        <g class="pet-leg-left"${poseTf.ll}><ellipse cx="54" cy="109" rx="10" ry="5" fill="#F59E0B" stroke="#B45309" stroke-width="1.6" /></g>
                        <g class="pet-leg-right"${poseTf.rl}><ellipse cx="86" cy="109" rx="10" ry="5" fill="#F59E0B" stroke="#B45309" stroke-width="1.6" /></g>`,
                    headTopSvg: `<path d="M64,36 C61,27 67,23 70,30 C74,23 80,26 76,36 Z" fill="#38BDF8" stroke="${species.outline}" stroke-width="1.4" />`
                };
            }
            if (stage === 2) {
                return {
                    anchors: {
                        face: 'translate(70, 46) scale(0.86) translate(-70, -57)',
                        headAcc: 'translate(70, 46) scale(0.86) translate(-70, -57)',
                        neck: 'translate(70, 67) scale(0.84) translate(-70, -78)',
                        back: 'translate(70, 76) scale(0.88) translate(-70, -74)',
                        hand: 'translate(-4, -2)',
                        evoFront: 'translate(0, 2)'
                    },
                    tailSvg: `
                        <g class="pet-tail">
                            <path d="M46,90 C20,90 12,72 22,58 C27,68 35,76 48,82 Z" fill="#0284C7" stroke="${species.outline}" stroke-width="1.8" />
                            <path d="M22,58 C17,51 24,45 28,53 C32,46 37,53 33,61 Z" fill="#E0F2FE" stroke="#0EA5E9" stroke-width="1.2" />
                        </g>`,
                    headBackSvg: `
                        <g class="pet-head-ears">
                            <path d="M44,44 L31,34 L46,36 Z" fill="#0284C7" stroke="${species.outline}" stroke-width="1.5" />
                            <path d="M96,44 L109,34 L94,36 Z" fill="#0284C7" stroke="${species.outline}" stroke-width="1.5" />
                        </g>`,
                    torsoSvg: `
                        <path class="svg-body" d="M46,64 C41,84 46,105 70,105 C94,105 99,84 94,64 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                        <path class="svg-belly" d="M52,66 Q70,74 88,66 L85,99 Q70,104 55,99 Z" fill="url(#bellyGrad-${uid})" />
                        <path d="M46,84 Q70,91 94,84 L92,90 Q70,96 48,90 Z" fill="#38BDF8" stroke="#0369A1" stroke-width="1.2" />
                        <path d="M45,47 C45,28 56,22 70,22 C84,22 95,28 95,47 C95,60 85,68 70,68 C55,68 45,60 45,47 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                        <path d="M49,49 C49,38 58,36 65,40 L70,45 L75,40 C82,36 91,38 91,49 C91,58 82,65 70,65 C58,65 49,58 49,49 Z" fill="#FFFFFF" />`,
                    limbsSvg: `
                        <g${poseTf.la}>
                            <path class="pet-arm-left" d="M47,66 C32,74 26,90 34,94 C39,96 46,84 48,74 Z" fill="#0369A1" stroke="${species.outline}" stroke-width="1.8" />
                            <path d="M35,88 L42,76" stroke="#E0F2FE" stroke-width="1.8" stroke-linecap="round" />
                        </g>
                        <g${poseTf.ra}>
                            <path class="pet-arm-right" d="M93,66 C108,74 114,90 106,94 C101,96 94,84 92,74 Z" fill="#0369A1" stroke="${species.outline}" stroke-width="1.8" />
                            <path d="M105,88 L98,76" stroke="#E0F2FE" stroke-width="1.8" stroke-linecap="round" />
                        </g>
                        <g class="pet-leg-left"${poseTf.ll}><ellipse cx="55" cy="110" rx="10" ry="5" fill="#F59E0B" stroke="#B45309" stroke-width="1.6" /></g>
                        <g class="pet-leg-right"${poseTf.rl}><ellipse cx="85" cy="110" rx="10" ry="5" fill="#F59E0B" stroke="#B45309" stroke-width="1.6" /></g>`,
                    headTopSvg: `
                        <path d="M58,27 L55,14 L67,22 L70,10 L75,22 L85,15 L81,27 Z" fill="#38BDF8" stroke="${species.outline}" stroke-width="1.5" stroke-linejoin="round" />
                        <path d="M58,33 Q70,29 82,33" fill="none" stroke="#FBBF24" stroke-width="2.4" stroke-linecap="round" />`
                };
            }
            // Stage 3: 极光苍翼皇企鹅
            return {
                anchors: {
                    face: 'translate(70, 40) scale(0.80) translate(-70, -57)',
                    headAcc: 'translate(70, 40) scale(0.80) translate(-70, -57)',
                    neck: 'translate(70, 61) scale(0.82) translate(-70, -78)',
                    back: 'translate(70, 70) scale(0.88) translate(-70, -74)',
                    hand: 'translate(-2, -4)',
                    evoFront: 'translate(0, -3)'
                },
                tailSvg: `
                    <g class="pet-tail">
                        <polygon points="48,88 18,74 34,94 14,104 48,102" fill="#67E8F9" stroke="#0369A1" stroke-width="1.5" stroke-linejoin="round" />
                        <polygon points="92,88 122,74 106,94 126,104 92,102" fill="#67E8F9" stroke="#0369A1" stroke-width="1.5" stroke-linejoin="round" />
                    </g>`,
                headBackSvg: `
                    <g class="pet-head-ears">
                        <path d="M56,28 C44,18 30,14 22,20 C34,24 44,29 52,35 Z" fill="#FBBF24" stroke="#B45309" stroke-width="1.4" stroke-linejoin="round" />
                        <path d="M84,28 C96,18 110,14 118,20 C106,24 96,29 88,35 Z" fill="#FBBF24" stroke="#B45309" stroke-width="1.4" stroke-linejoin="round" />
                    </g>`,
                torsoSvg: `
                    <path class="svg-body" d="M45,58 C38,84 44,107 70,107 C96,107 102,84 95,58 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                    <path class="svg-belly" d="M52,61 L88,61 L84,102 Q70,106 56,102 Z" fill="url(#bellyGrad-${uid})" />
                    <path d="M44,59 Q58,72 70,64 Q82,72 96,59 L91,72 Q70,79 49,72 Z" fill="#075985" stroke="#FBBF24" stroke-width="1.5" />
                    <polygon points="70,66 75,73 70,81 65,73" fill="#22D3EE" stroke="#0C4A6E" stroke-width="1.2" />
                    <path d="M47,42 C47,23 57,18 70,18 C83,18 93,23 93,42 C93,54 84,61 70,61 C56,61 47,54 47,42 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                    <path d="M51,43 C51,33 59,31 66,35 L70,39 L74,35 C81,31 89,33 89,43 C89,51 81,58 70,58 C59,58 51,51 51,43 Z" fill="#FFFFFF" />`,
                limbsSvg: `
                    <g${poseTf.la}>
                        <path class="pet-arm-left" d="M47,60 C24,66 12,86 24,96 C32,102 44,86 48,72 Z" fill="#0284C7" stroke="${species.outline}" stroke-width="1.8" />
                        <path d="M22,90 C30,82 38,74 44,68" fill="none" stroke="#E0F2FE" stroke-width="2" stroke-linecap="round" />
                    </g>
                    <g${poseTf.ra}>
                        <path class="pet-arm-right" d="M93,60 C116,66 128,86 116,96 C108,102 96,86 92,72 Z" fill="#0284C7" stroke="${species.outline}" stroke-width="1.8" />
                        <path d="M118,90 C110,82 102,74 96,68" fill="none" stroke="#E0F2FE" stroke-width="2" stroke-linecap="round" />
                    </g>
                    <g class="pet-leg-left"${poseTf.ll}><ellipse cx="55" cy="112" rx="10" ry="5" fill="#F59E0B" stroke="#92400E" stroke-width="1.6" /></g>
                    <g class="pet-leg-right"${poseTf.rl}><ellipse cx="85" cy="112" rx="10" ry="5" fill="#F59E0B" stroke="#92400E" stroke-width="1.6" /></g>`,
                headTopSvg: `
                    <path d="M62,21 L65,10 L70,16 L75,10 L78,21 Z" fill="url(#goldGrad-${uid})" stroke="#B45309" stroke-width="1.2" />
                    <polygon points="70,19 73,24 70,29 67,24" fill="#38BDF8" stroke="#0C4A6E" stroke-width="0.9" />`
            };
        }

        // starter_grass_dino
        if (stage === 1) {
            return {
                anchors: {
                    face: 'translate(0, 3)',
                    headAcc: 'translate(0, 3)',
                    neck: 'translate(0, 3)',
                    back: 'translate(0, 4)',
                    hand: 'translate(-3, 4)',
                    evoFront: 'translate(0, 6)'
                },
                tailSvg: `
                    <g class="pet-tail">
                        <path d="M38,94 C20,94 14,82 22,72 C27,77 33,82 40,86 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                        <path d="M22,72 C14,66 19,58 26,65 C29,60 34,66 28,74 Z" fill="#4ADE80" stroke="#15803D" stroke-width="1.2" />
                    </g>`,
                headBackSvg: `<g class="pet-head-ears"></g>`,
                torsoSvg: `
                    <path class="svg-body" d="M36,74 C36,44 48,34 70,34 C92,34 104,44 104,74 C106,99 93,109 70,109 C47,109 34,99 36,74 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                    <ellipse cx="58" cy="43" rx="14" ry="5" fill="#FFFFFF" opacity="0.25" transform="rotate(-10 58 43)" />
                    <ellipse class="svg-belly" cx="70" cy="86" rx="22" ry="18" fill="url(#bellyGrad-${uid})" stroke="#A3E635" stroke-width="1.1" />
                    <path d="M55,81 Q70,84 85,81 M53,90 Q70,93 87,90" fill="none" stroke="#84CC16" stroke-width="1.4" opacity="0.7" />`,
                limbsSvg: `
                    <g${poseTf.la}><ellipse class="pet-arm-left" cx="38" cy="80" rx="6" ry="8.5" transform="rotate(16 38 80)" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" /></g>
                    <g${poseTf.ra}><ellipse class="pet-arm-right" cx="102" cy="80" rx="6" ry="8.5" transform="rotate(-16 102 80)" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" /></g>
                    <g class="pet-leg-left"${poseTf.ll}>
                        <ellipse cx="54" cy="108" rx="9.5" ry="5.5" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                        <polygon points="48,111 50,115 53,111" fill="#FEFCE8" /><polygon points="55,112 57,115 59,112" fill="#FEFCE8" />
                    </g>
                    <g class="pet-leg-right"${poseTf.rl}>
                        <ellipse cx="86" cy="108" rx="9.5" ry="5.5" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                        <polygon points="81,112 83,115 85,112" fill="#FEFCE8" /><polygon points="87,111 90,115 92,111" fill="#FEFCE8" />
                    </g>`,
                headTopSvg: `
                    <g class="dino-sprout">
                        <path d="M70,35 Q70,22 70,18" fill="none" stroke="#15803D" stroke-width="2.6" stroke-linecap="round" />
                        <path d="M70,20 C56,12 52,25 69,24 Z" fill="#4ADE80" stroke="#15803D" stroke-width="1.3" />
                        <path d="M70,20 C84,12 88,25 71,24 Z" fill="#22C55E" stroke="#15803D" stroke-width="1.3" />
                    </g>`
            };
        }
        if (stage === 2) {
            return {
                anchors: {
                    face: 'translate(70, 46) scale(0.86) translate(-70, -57)',
                    headAcc: 'translate(70, 46) scale(0.86) translate(-70, -57)',
                    neck: 'translate(70, 67) scale(0.84) translate(-70, -78)',
                    back: 'translate(70, 76) scale(0.88) translate(-70, -74)',
                    hand: 'translate(-4, -2)',
                    evoFront: 'translate(0, 2)'
                },
                tailSvg: `
                    <g class="pet-tail">
                        <path d="M48,92 C24,92 12,72 18,52 C26,64 34,74 50,82 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.9" />
                        <path d="M18,52 C10,44 16,32 24,42 C28,34 36,42 26,54 Z" fill="#84CC16" stroke="#14532D" stroke-width="1.3" />
                        <path d="M48,68 Q34,58 30,44" fill="none" stroke="#15803D" stroke-width="2.6" stroke-linecap="round" />
                        <path d="M92,68 Q106,58 110,44" fill="none" stroke="#15803D" stroke-width="2.6" stroke-linecap="round" />
                    </g>`,
                headBackSvg: `
                    <g class="pet-head-ears">
                        <polygon class="ear-left" points="45,42 30,24 53,28" fill="#16A34A" stroke="${species.outline}" stroke-width="1.6" stroke-linejoin="round" />
                        <polygon class="ear-right" points="95,42 110,24 87,28" fill="#16A34A" stroke="${species.outline}" stroke-width="1.6" stroke-linejoin="round" />
                    </g>`,
                torsoSvg: `
                    <path class="svg-body" d="M47,64 C43,84 47,104 70,104 C93,104 97,84 93,64 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                    <path class="svg-belly" d="M55,68 L85,68 L82,99 Q70,103 58,99 Z" fill="url(#bellyGrad-${uid})" />
                    <path d="M45,64 L54,74 L63,66 L70,75 L77,66 L86,74 L95,64 Q70,60 45,64 Z" fill="#4ADE80" stroke="#15803D" stroke-width="1.4" stroke-linejoin="round" />
                    <path d="M45,46 C45,27 56,22 70,22 C84,22 95,27 95,46 C95,58 85,66 70,66 C55,66 45,58 45,46 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />`,
                limbsSvg: `
                    <g${poseTf.la}>
                        <path class="pet-arm-left" d="M48,68 C36,73 34,84 40,89 C44,91 48,83 50,76 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                        <polygon points="38,87 36,92 41,89" fill="#FEFCE8" />
                    </g>
                    <g${poseTf.ra}>
                        <path class="pet-arm-right" d="M92,68 C104,73 106,84 100,89 C96,91 92,83 90,76 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                        <polygon points="102,87 104,92 99,89" fill="#FEFCE8" />
                    </g>
                    <g class="pet-leg-left"${poseTf.ll}>
                        <path d="M53,99 L51,113 L63,113 L64,101 Z" fill="#15803D" stroke="${species.outline}" stroke-width="1.8" />
                        <ellipse cx="55" cy="114" rx="8" ry="4" fill="#22C55E" stroke="${species.outline}" stroke-width="1.5" />
                    </g>
                    <g class="pet-leg-right"${poseTf.rl}>
                        <path d="M87,99 L89,113 L77,113 L76,101 Z" fill="#15803D" stroke="${species.outline}" stroke-width="1.8" />
                        <ellipse cx="85" cy="114" rx="8" ry="4" fill="#22C55E" stroke="${species.outline}" stroke-width="1.5" />
                    </g>`,
                headTopSvg: `<path d="M62,25 L66,11 L70,19 L76,10 L79,25 Z" fill="#84CC16" stroke="#14532D" stroke-width="1.3" stroke-linejoin="round" />`
            };
        }
        // Stage 3: 森之翼龙王
        return {
            anchors: {
                face: 'translate(70, 40) scale(0.79) translate(-70, -57)',
                headAcc: 'translate(70, 40) scale(0.79) translate(-70, -57)',
                neck: 'translate(70, 60) scale(0.82) translate(-70, -78)',
                back: 'translate(70, 70) scale(0.88) translate(-70, -74)',
                hand: 'translate(-3, -4)',
                evoFront: 'translate(0, -3)'
            },
            tailSvg: `
                <g class="pet-tail">
                    <path d="M46,66 L10,28 Q12,62 24,84 L48,78 Z" fill="#4ADE80" stroke="#14532D" stroke-width="1.8" stroke-linejoin="round" />
                    <path d="M44,68 L14,34 M38,73 L18,56 M38,76 L24,74" stroke="#FDE047" stroke-width="1.4" stroke-linecap="round" />
                    <path d="M94,66 L130,28 Q128,62 116,84 L92,78 Z" fill="#4ADE80" stroke="#14532D" stroke-width="1.8" stroke-linejoin="round" />
                    <path d="M96,68 L126,34 M102,73 L122,56 M102,76 L116,74" stroke="#FDE047" stroke-width="1.4" stroke-linecap="round" />
                    <path d="M48,94 C20,96 10,74 20,56 C27,68 37,78 52,86 Z" fill="#16A34A" stroke="${species.outline}" stroke-width="1.8" />
                    <polygon points="20,56 16,46 24,49 28,42 30,52" fill="#FDE047" stroke="#B45309" stroke-width="1" />
                </g>`,
            headBackSvg: `
                <g class="pet-head-ears">
                    <path d="M54,24 C45,12 32,8 26,15 C36,19 44,24 50,31 Z" fill="#84CC16" stroke="#14532D" stroke-width="1.6" />
                    <path d="M86,24 C95,12 108,8 114,15 C104,19 96,24 90,31 Z" fill="#84CC16" stroke="#14532D" stroke-width="1.6" />
                </g>`,
            torsoSvg: `
                <path class="svg-body" d="M46,58 C41,84 46,105 70,105 C94,105 99,84 94,58 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                <path class="svg-belly" d="M55,63 L85,63 L82,100 Q70,104 58,100 Z" fill="url(#bellyGrad-${uid})" />
                <path d="M43,58 L54,70 L64,61 L70,71 L76,61 L86,70 L97,58 Q70,54 43,58 Z" fill="#15803D" stroke="#FDE047" stroke-width="1.3" />
                <polygon points="70,68 75,75 70,82 65,75" fill="#FDE047" stroke="#92400E" stroke-width="1.1" />
                <path d="M46,41 C46,23 56,18 70,18 C84,18 94,23 94,41 C94,53 84,60 70,60 C56,60 46,53 46,41 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />`,
            limbsSvg: `
                <g${poseTf.la}>
                    <path class="pet-arm-left" d="M48,63 C35,69 34,82 40,88 C44,90 48,80 50,71 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                    <rect x="35" y="79" width="9" height="4" rx="2" fill="#84CC16" stroke="#14532D" stroke-width="1" />
                </g>
                <g${poseTf.ra}>
                    <path class="pet-arm-right" d="M92,63 C105,69 106,82 100,88 C96,90 92,80 90,71 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                    <rect x="96" y="79" width="9" height="4" rx="2" fill="#84CC16" stroke="#14532D" stroke-width="1" />
                </g>
                <g class="pet-leg-left"${poseTf.ll}>
                    <path d="M54,99 L51,115 L63,115 L65,101 Z" fill="#15803D" stroke="${species.outline}" stroke-width="1.8" />
                    <ellipse cx="55" cy="116" rx="8.5" ry="4" fill="#84CC16" stroke="#14532D" stroke-width="1.4" />
                </g>
                <g class="pet-leg-right"${poseTf.rl}>
                    <path d="M86,99 L89,115 L77,115 L75,101 Z" fill="#15803D" stroke="${species.outline}" stroke-width="1.8" />
                    <ellipse cx="85" cy="116" rx="8.5" ry="4" fill="#84CC16" stroke="#14532D" stroke-width="1.4" />
                </g>`,
            headTopSvg: `
                <path d="M62,21 L66,9 L70,15 L74,9 L78,21 Z" fill="url(#goldGrad-${uid})" stroke="#14532D" stroke-width="1.2" />
                <polygon points="70,18 73,23 70,28 67,23" fill="#A3E635" stroke="#14532D" stroke-width="0.9" />`
        };
    }
});
