// 宠物渲染器 - 部位组件（尾巴、耳廓、身体花纹、四肢、五官与进化特效）
Object.assign(PetRenderer, {
    renderSpeciesTail(skinId, species, uid) {
        switch (skinId) {
            case 'shiba_sunny':
                // 柴犬卷卷甜甜圈尾巴
                return `<path class="pet-tail" d="M36,88 C18,84 14,62 28,56 C38,52 42,66 34,72 C28,76 26,68 32,65" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" stroke-linecap="round" />`;
            case 'capybara_zen':
                // 卡皮巴拉呆萌小短圆臀（几乎无尾，有个小圆球）
                return `<circle class="pet-tail" cx="35" cy="94" r="5" fill="${species.bodyDark}" stroke="${species.outline}" stroke-width="1.5" />`;
            case 'mech_dog':
                // 赛博机械闪电能量尾
                return `
                    <g class="pet-tail">
                        <polyline points="36,88 20,76 26,68 14,54" fill="none" stroke="#00E5FF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
                        <circle cx="14" cy="54" r="4" fill="#80DEEA" stroke="#00838F" stroke-width="1.5" />
                    </g>
                `;
            case 'bamboo_panda':
                // 熊猫黑色小圆球尾
                return `<circle class="pet-tail" cx="34" cy="92" r="7" fill="#1E293B" />`;
            case 'chubby_penguin':
                // 企鹅小短三角尾
                return `<polygon class="pet-tail" points="36,92 24,96 36,102" fill="${species.bodyDark}" stroke="${species.outline}" stroke-width="1.5" />`;
            case 'fire_dragon':
                // 飞龙火焰尾
                return `
                    <g class="pet-tail">
                        <path d="M38,92 C20,90 12,74 18,58 C22,68 28,76 38,82 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                        <path d="M18,58 C10,50 14,36 22,42 C26,34 32,44 26,54 Z" fill="#FFEB3B" stroke="#F57F17" stroke-width="1.2" />
                    </g>
                `;
            case 'ice_spirit':
                // 雪鹿蓬松雪花尾
                return `
                    <g class="pet-tail">
                        <path d="M36,88 Q16,78 22,64 Q32,68 38,80 Z" fill="#E0F7FA" stroke="${species.outline}" stroke-width="1.5" />
                        <circle cx="21" cy="65" r="3" fill="#FFFFFF" />
                    </g>
                `;
            case 'magic_fox':
                // 九尾狐华丽三瓣蓬松灵尾
                return `
                    <g class="pet-tail">
                        <path d="M38,92 C12,84 6,56 22,48 C30,44 36,60 38,76 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.5" />
                        <path d="M36,96 C8,96 4,74 18,66 C26,62 34,74 36,88 Z" fill="#F472B6" stroke="${species.outline}" stroke-width="1.5" />
                        <path d="M22,48 C16,52 16,60 24,60 C28,56 26,50 22,48 Z" fill="#FFF1F2" />
                        <path d="M18,66 C12,70 14,78 20,76 C24,72 22,68 18,66 Z" fill="#FFF1F2" />
                    </g>
                `;
            case 'sky_dragon':
                // 圣霄龙云纹修长龙尾
                return `
                    <g class="pet-tail">
                        <path d="M36,90 C14,86 8,60 22,46 C28,40 34,50 28,64 C24,72 30,80 36,84 Z" fill="url(#goldGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                        <path d="M22,46 C14,38 22,28 28,36 C34,30 36,42 26,48 Z" fill="#80D8FF" />
                    </g>
                `;
            default:
                // 猫咪家族经典灵动翘尾
                return `<path class="pet-tail svg-tail" d="M36,90 C18,84 12,62 24,54 C30,50 36,58 32,70 C30,76 32,82 36,86 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />`;
        }
    },

    renderSpeciesHeadBack(skinId, species, uid) {
        switch (skinId) {
            case 'capybara_zen':
                // 卡皮巴拉圆润小侧耳
                return `
                    <ellipse class="ear-left" cx="42" cy="42" rx="7" ry="5" transform="rotate(-25 42 42)" fill="${species.bodyDark}" stroke="${species.outline}" stroke-width="1.8" />
                    <ellipse class="ear-right" cx="98" cy="42" rx="7" ry="5" transform="rotate(25 98 42)" fill="${species.bodyDark}" stroke="${species.outline}" stroke-width="1.8" />
                `;
            case 'bamboo_panda':
                // 大熊猫标志性黑圆耳
                return `
                    <circle class="ear-left" cx="44" cy="36" r="11" fill="#1E293B" stroke="#0F172A" stroke-width="2" />
                    <circle class="ear-left" cx="44" cy="36" r="5" fill="#475569" />
                    <circle class="ear-right" cx="96" cy="36" r="11" fill="#1E293B" stroke="#0F172A" stroke-width="2" />
                    <circle class="ear-right" cx="96" cy="36" r="5" fill="#475569" />
                `;
            case 'chubby_penguin':
                // 企鹅没有外耳，两侧有可爱的小翅膀拍动
                return `
                    <path class="ear-left" d="M36,64 C22,70 20,90 30,94 C36,96 38,82 38,72 Z" fill="${species.bodyDark}" stroke="${species.outline}" stroke-width="1.8" />
                    <path class="ear-right" d="M104,64 C118,70 120,90 110,94 C104,96 102,82 102,72 Z" fill="${species.bodyDark}" stroke="${species.outline}" stroke-width="1.8" />
                `;
            case 'mech_dog':
                // 赛博机械犬装甲折耳与信号天线
                return `
                    <g class="ear-left">
                        <polygon points="38,48 34,20 56,36" fill="#455A64" stroke="${species.outline}" stroke-width="2" />
                        <polygon points="40,44 38,26 52,36" fill="#00E5FF" />
                    </g>
                    <g class="ear-right">
                        <polygon points="102,48 106,20 84,36" fill="#455A64" stroke="${species.outline}" stroke-width="2" />
                        <polygon points="100,44 102,26 88,36" fill="#00E5FF" />
                    </g>
                `;
            case 'fire_dragon':
                // 炽焰飞龙：弯曲金龙角 + 背部小火翼
                return `
                    <path d="M36,68 C16,52 12,72 26,82 C20,88 30,94 38,86 Z" fill="#FFAB00" stroke="${species.outline}" stroke-width="1.6" />
                    <path d="M104,68 C124,52 128,72 114,82 C120,88 110,94 102,86 Z" fill="#FFAB00" stroke="${species.outline}" stroke-width="1.6" />
                    <path class="ear-left" d="M48,38 C40,22 44,12 54,18 C52,26 56,32 58,36 Z" fill="url(#goldGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                    <path class="ear-right" d="M92,38 C100,22 96,12 86,18 C88,26 84,32 82,36 Z" fill="url(#goldGrad-${uid})" stroke="${species.outline}" stroke-width="1.8" />
                `;
            case 'ice_spirit':
                // 极光雪鹿姬：珊瑚冰晶鹿角 + 修长精灵耳
                return `
                    <ellipse class="ear-left" cx="36" cy="46" rx="10" ry="4.5" transform="rotate(-20 36 46)" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.6" />
                    <ellipse class="ear-right" cx="104" cy="46" rx="10" ry="4.5" transform="rotate(20 104 46)" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="1.6" />
                    <path class="ear-left" d="M54,36 L44,14 M48,24 L38,20 M50,18 L56,12" fill="none" stroke="#E0F7FA" stroke-width="4" stroke-linecap="round" />
                    <path class="ear-right" d="M86,36 L96,14 M92,24 L102,20 M90,18 L84,12" fill="none" stroke="#E0F7FA" stroke-width="4" stroke-linecap="round" />
                `;
            case 'magic_fox':
                // 九尾狐修长高耸狐耳
                return `
                    <g class="ear-left">
                        <path d="M36,48 C32,24 42,10 60,36 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                        <path d="M40,44 C38,28 44,18 56,36 Z" fill="url(#earInner-${uid})" />
                    </g>
                    <g class="ear-right">
                        <path d="M104,48 C108,24 98,10 80,36 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" />
                        <path d="M100,44 C102,28 96,18 84,36 Z" fill="url(#earInner-${uid})" />
                    </g>
                `;
            case 'sky_dragon':
                // 云端圣霄龙：神圣龙角与流云耳翼
                return `
                    <path class="ear-left" d="M40,46 C22,38 20,26 36,32 C32,40 38,44 42,46 Z" fill="#FFF8E1" stroke="${species.outline}" stroke-width="1.6" />
                    <path class="ear-right" d="M100,46 C118,38 120,26 104,32 C108,40 102,44 98,46 Z" fill="#FFF8E1" stroke="${species.outline}" stroke-width="1.6" />
                    <path d="M56,35 L46,12 L54,20 L60,14 L62,34 Z" fill="url(#goldGrad-${uid})" stroke="${species.outline}" stroke-width="1.5" />
                    <path d="M84,35 L94,12 L86,20 L80,14 L78,34 Z" fill="url(#goldGrad-${uid})" stroke="${species.outline}" stroke-width="1.5" />
                `;
            default:
                // 猫咪/柴犬圆润三角耳
                return `
                    <g class="ear-left">
                        <path d="M38,48 Q42,16 48,18 Q60,22 64,36 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" stroke-linejoin="round" />
                        <path d="M42,44 Q45,24 49,25 Q57,28 60,36 Z" fill="url(#earInner-${uid})" />
                    </g>
                    <g class="ear-right">
                        <path d="M102,48 Q98,16 92,18 Q80,22 76,36 Z" fill="url(#bodyGrad-${uid})" stroke="${species.outline}" stroke-width="2" stroke-linejoin="round" />
                        <path d="M98,44 Q95,24 91,25 Q83,28 80,36 Z" fill="url(#earInner-${uid})" />
                    </g>
                `;
        }
    },

    renderSpeciesBodyDecor(skinId, species, uid) {
        switch (skinId) {
            case 'default_cat':
                // 橘猫额头王字虎斑纹
                return `
                    <path d="M63,38 L77,38 M65,42 L75,42 M70,35 L70,45" stroke="#D84315" stroke-width="2.2" stroke-linecap="round" opacity="0.65" />
                `;
            case 'shiba_sunny':
                // 柴犬标志性白脸颊与圆豆眉
                return `
                    <path d="M38,68 Q52,58 62,68 Q70,74 78,68 Q88,58 102,68 C100,94 88,108 70,108 C52,108 40,94 38,68 Z" fill="#FFFDF7" opacity="0.92" />
                    <ellipse cx="55" cy="46" rx="4.5" ry="2.5" fill="#FFFDF7" />
                    <ellipse cx="85" cy="46" rx="4.5" ry="2.5" fill="#FFFDF7" />
                `;
            case 'capybara_zen':
                // 卡皮巴拉大鼻子嘴巴敦实区域
                return `
                    <ellipse cx="70" cy="64" rx="16" ry="12" fill="#8D5B34" opacity="0.45" />
                `;
            case 'mech_dog':
                // 赛博机械犬胸口能量核心与机甲装甲线
                return `
                    <path d="M44,50 L56,44 M96,50 L84,44" stroke="#00E5FF" stroke-width="2" stroke-linecap="round" />
                    <circle cx="70" cy="84" r="9" fill="#00E5FF" stroke="#FFFFFF" stroke-width="2" />
                    <circle cx="70" cy="84" r="4" fill="#FFFFFF" />
                `;
            case 'bamboo_panda':
                // 大熊猫肩部黑挂带与黑眼圈基底
                return `
                    <path d="M37,68 Q70,78 103,68 L104,78 Q70,88 36,78 Z" fill="#1E293B" />
                    <ellipse cx="54" cy="57" rx="9" ry="11" transform="rotate(-15 54 57)" fill="#1E293B" />
                    <ellipse cx="86" cy="57" rx="9" ry="11" transform="rotate(15 86 57)" fill="#1E293B" />
                `;
            case 'chubby_penguin':
                // 企鹅心形白脸膛
                return `
                    <path d="M44,58 C44,44 58,44 70,54 C82,44 96,44 96,58 C96,86 86,106 70,106 C54,106 44,86 44,58 Z" fill="#FFFFFF" />
                `;
            case 'fire_dragon':
                // 小飞龙肚皮横纹
                return `
                    <path d="M54,78 Q70,82 86,78 M52,86 Q70,90 88,86 M56,94 Q70,98 84,94" fill="none" stroke="#F57F17" stroke-width="1.6" stroke-linecap="round" opacity="0.6" />
                `;
            case 'ice_spirit':
                // 雪鹿额头冰晶棱镜与梅花雪点
                return `
                    <polygon points="70,37 74,43 70,49 66,43" fill="#E0F7FA" stroke="#00BCD4" stroke-width="1.2" />
                    <circle cx="44" cy="80" r="2.5" fill="#FFFFFF" opacity="0.8" />
                    <circle cx="50" cy="86" r="2" fill="#FFFFFF" opacity="0.8" />
                    <circle cx="96" cy="80" r="2.5" fill="#FFFFFF" opacity="0.8" />
                    <circle cx="90" cy="86" r="2" fill="#FFFFFF" opacity="0.8" />
                `;
            case 'magic_fox':
                // 九尾狐额间红梅花钿
                return `
                    <path d="M70,38 C72,42 74,44 70,48 C66,44 68,42 70,38 Z" fill="#E11D48" />
                    <circle cx="65" cy="43" r="1.5" fill="#FB7185" />
                    <circle cx="75" cy="43" r="1.5" fill="#FB7185" />
                `;
            case 'lucky_cat':
                // 招财猫额头金判与红金项圈
                return `
                    <ellipse cx="70" cy="41" rx="6" ry="3.5" fill="#FFD700" stroke="#B45309" stroke-width="1.2" />
                    <path d="M42,74 Q70,82 98,74" fill="none" stroke="#DC2626" stroke-width="4" stroke-linecap="round" />
                    <circle cx="70" cy="78" r="5" fill="#FFD700" stroke="#B45309" stroke-width="1.2" />
                `;
            case 'sky_dragon':
                // 圣霄龙额头龙珠与祥云纹
                return `
                    <circle cx="70" cy="41" r="4.5" fill="#80D8FF" stroke="#0288D1" stroke-width="1.2" />
                    <path d="M56,82 Q70,76 84,82 M54,90 Q70,84 86,90" fill="none" stroke="#F59E0B" stroke-width="1.8" stroke-linecap="round" opacity="0.5" />
                `;
            default:
                return '';
        }
    },

    renderSpeciesLimbs(skinId, species, uid, pose = 'idle') {
        const pawFill = skinId === 'bamboo_panda' ? '#1E293B' : (skinId === 'chubby_penguin' ? '#FF9800' : `url(#bodyGrad-${uid})`);
        const pawStroke = skinId === 'bamboo_panda' ? '#0F172A' : species.outline;

        // 招财猫左爪高举摇动
        const leftArm = skinId === 'lucky_cat'
            ? `<ellipse class="pet-arm-left" cx="36" cy="64" rx="7" ry="10" transform="rotate(-25 36 64)" fill="${pawFill}" stroke="${pawStroke}" stroke-width="1.8" />`
            : `<ellipse class="pet-arm-left" cx="38" cy="78" rx="6" ry="9" transform="rotate(15 38 78)" fill="${pawFill}" stroke="${pawStroke}" stroke-width="1.8" />`;

        const rightArm = `<ellipse class="pet-arm-right" cx="102" cy="78" rx="6" ry="9" transform="rotate(-15 102 78)" fill="${pawFill}" stroke="${pawStroke}" stroke-width="1.8" />`;

        const poseTransforms = {
            idle: { la: '', ra: '', ll: '', rl: '' },
            walk: {
                la: ' transform="rotate(-24 38 72)"',
                ra: ' transform="rotate(24 102 72)"',
                ll: ' transform="translate(-4, -5) rotate(18 54 108)"',
                rl: ' transform="translate(5, 2) rotate(-18 86 108)"'
            },
            jump: {
                la: ' transform="rotate(42 38 72) translate(-2, -6)"',
                ra: ' transform="rotate(-42 102 72) translate(2, -6)"',
                ll: ' transform="translate(-2, 4) rotate(-12 54 108)"',
                rl: ' transform="translate(2, 4) rotate(12 86 108)"'
            },
            cheer: {
                la: ' transform="rotate(115 38 72) translate(2, -4)"',
                ra: ' transform="rotate(-115 102 72) translate(-2, -4)"',
                ll: ' transform="translate(0, -3)"',
                rl: ' transform="translate(0, -3)"'
            },
            hurt: {
                la: ' transform="rotate(55 38 72)"',
                ra: ' transform="rotate(-55 102 72)"',
                ll: ' transform="rotate(-10 54 108)"',
                rl: ' transform="rotate(15 86 108)"'
            }
        }[pose] || { la: '', ra: '', ll: '', rl: '' };

        return `
            <g${poseTransforms.la}>${leftArm}</g>
            <g${poseTransforms.ra}>${rightArm}</g>
            <g class="pet-leg-left"${poseTransforms.ll}>
                <ellipse class="pet-paw-front" cx="54" cy="108" rx="9" ry="5.5" fill="${pawFill}" stroke="${pawStroke}" stroke-width="1.8" />
                <ellipse cx="54" cy="109" rx="4" ry="2.2" fill="#FFCDD2" opacity="0.6" />
            </g>
            <g class="pet-leg-right"${poseTransforms.rl}>
                <ellipse class="pet-paw-back" cx="86" cy="108" rx="9" ry="5.5" fill="${pawFill}" stroke="${pawStroke}" stroke-width="1.8" />
                <ellipse cx="86" cy="109" rx="4" ry="2.2" fill="#FFCDD2" opacity="0.6" />
            </g>
        `;
    },

    renderSpeciesHeadTop(skinId, species, uid) {
        if (skinId === 'capybara_zen') {
            // 卡皮巴拉头顶标志性温泉小橘子
            return `
                <g class="capy-orange">
                    <ellipse cx="70" cy="27" rx="9" ry="7" fill="#FF9800" stroke="#E65100" stroke-width="1.5" />
                    <path d="M70,20 Q76,15 78,20 Q74,23 70,20 Z" fill="#4CAF50" stroke="#2E7D32" stroke-width="1" />
                </g>
            `;
        }
        if (skinId === 'astro_cat') {
            // 星际领航喵透明宇航头罩高光环
            return `
                <g class="astro-helmet" pointer-events="none">
                    <circle cx="70" cy="56" r="39" fill="#E0F7FA" fill-opacity="0.14" stroke="#80DEEA" stroke-width="2.2" stroke-dasharray="180 20" />
                    <path d="M44,36 Q56,24 76,26" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.65" />
                </g>
            `;
        }
        return '';
    },

    renderEyes(eyeType, skinId, species, uid) {
        const eyeFill = species.eyeColor || '#1E1E1E';
        switch (eyeType) {
            case 'face_eye_star':
                return `
                    <g class="pet-eye">
                        <ellipse cx="54" cy="57" rx="6.5" ry="7.5" fill="${eyeFill}" />
                        <polygon points="54,51 55.5,55 59.5,55 56.5,57.5 57.5,61.5 54,59 50.5,61.5 51.5,57.5 48.5,55 52.5,55" fill="#FFD740" />
                        <circle cx="51" cy="53" r="1.8" fill="#FFFFFF" />
                    </g>
                    <g class="pet-eye">
                        <ellipse cx="86" cy="57" rx="6.5" ry="7.5" fill="${eyeFill}" />
                        <polygon points="86,51 87.5,55 91.5,55 88.5,57.5 89.5,61.5 86,59 82.5,61.5 83.5,57.5 80.5,55 84.5,55" fill="#FFD740" />
                        <circle cx="83" cy="53" r="1.8" fill="#FFFFFF" />
                    </g>
                `;
            case 'face_eye_happy':
                return `
                    <g class="pet-eye">
                        <path d="M47,58 Q54,49 61,58" fill="none" stroke="${eyeFill}" stroke-width="3.2" stroke-linecap="round" />
                    </g>
                    <g class="pet-eye">
                        <path d="M79,58 Q86,49 93,58" fill="none" stroke="${eyeFill}" stroke-width="3.2" stroke-linecap="round" />
                    </g>
                `;
            case 'face_eye_wink':
                return `
                    <g class="pet-eye">
                        <ellipse cx="54" cy="57" rx="6" ry="7" fill="${eyeFill}" />
                        <circle cx="52" cy="54" r="2.4" fill="#FFFFFF" />
                        <circle cx="56" cy="59" r="1.2" fill="#FFFFFF" />
                    </g>
                    <g class="pet-eye">
                        <path d="M79,55 L88,58 L79,61" fill="none" stroke="${eyeFill}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
                    </g>
                `;
            case 'face_eye_cool':
                return `
                    <g class="pet-eye">
                        <path d="M47,55 L61,55" stroke="${eyeFill}" stroke-width="3.2" stroke-linecap="round" />
                        <path d="M49,55 A5,5 0 0,0 59,55 Z" fill="${eyeFill}" />
                    </g>
                    <g class="pet-eye">
                        <path d="M79,55 L93,55" stroke="${eyeFill}" stroke-width="3.2" stroke-linecap="round" />
                        <path d="M81,55 A5,5 0 0,0 91,55 Z" fill="${eyeFill}" />
                    </g>
                `;
            case 'face_eye_sparkle':
                return `
                    <g class="pet-eye">
                        <ellipse cx="54" cy="57" rx="7" ry="8" fill="${eyeFill}" />
                        <circle cx="51.5" cy="53.5" r="3" fill="#FFFFFF" />
                        <circle cx="56.5" cy="59.5" r="1.8" fill="#FFFFFF" />
                        <circle cx="52" cy="60" r="1" fill="#80D8FF" />
                    </g>
                    <g class="pet-eye">
                        <ellipse cx="86" cy="57" rx="7" ry="8" fill="${eyeFill}" />
                        <circle cx="83.5" cy="53.5" r="3" fill="#FFFFFF" />
                        <circle cx="88.5" cy="59.5" r="1.8" fill="#FFFFFF" />
                        <circle cx="84" cy="60" r="1" fill="#80D8FF" />
                    </g>
                `;
            default:
                return `
                    <g class="pet-eye">
                        <ellipse cx="54" cy="57" rx="5.8" ry="6.8" fill="${eyeFill}" />
                        <circle cx="52" cy="54.5" r="2.2" fill="#FFFFFF" />
                        <circle cx="56" cy="59" r="1.1" fill="#FFFFFF" opacity="0.8" />
                    </g>
                    <g class="pet-eye">
                        <ellipse cx="86" cy="57" rx="5.8" ry="6.8" fill="${eyeFill}" />
                        <circle cx="84" cy="54.5" r="2.2" fill="#FFFFFF" />
                        <circle cx="88" cy="59" r="1.1" fill="#FFFFFF" opacity="0.8" />
                    </g>
                `;
        }
    },

    renderNoseAndMouth(mouthType, skinId, species, uid) {
        // 企鹅专属黄扁嘴喙
        if (skinId === 'chubby_penguin' || skinId === 'starter_water_penguin') {
            return `
                <g class="pet-mouth">
                    <ellipse cx="70" cy="64" rx="6" ry="3.5" fill="#FFB300" stroke="#E65100" stroke-width="1.2" />
                    ${mouthType === 'face_mouth_grin' || mouthType === 'face_mouth_blep' ? '<path d="M66,66 Q70,71 74,66 Z" fill="#FF5252" />' : ''}
                </g>
            `;
        }

        const nose = skinId === 'starter_grass_dino'
            ? `<circle cx="66.5" cy="64" r="1.3" fill="#14532D" /><circle cx="73.5" cy="64" r="1.3" fill="#14532D" />`
            : `<polygon points="67,63 73,63 70,66" fill="${skinId === 'starter_fire_fox' ? '#431407' : '#FF7043'}" />`;
        switch (mouthType) {
            case 'face_mouth_grin':
                return `
                    <g class="pet-mouth">
                        ${nose}
                        <path d="M63,67 Q70,75 77,67 Z" fill="#FF5252" stroke="#5D4037" stroke-width="1.5" stroke-linejoin="round" />
                        <path d="M66,70 Q70,73 74,70" fill="#FF8A80" />
                    </g>
                `;
            case 'face_mouth_blep':
                return `
                    <g class="pet-mouth">
                        ${nose}
                        <path d="M63,67 Q66.5,70 70,67 Q73.5,70 77,67" fill="none" stroke="#5D4037" stroke-width="1.8" stroke-linecap="round" />
                        <path d="M68,68 C68,74 74,74 74,68 Z" fill="#FF6B8B" stroke="#C2185B" stroke-width="1.2" />
                    </g>
                `;
            case 'face_mouth_owo':
                return `
                    <g class="pet-mouth">
                        ${nose}
                        <ellipse cx="70" cy="70" rx="3.5" ry="4" fill="#FF5252" stroke="#5D4037" stroke-width="1.5" />
                    </g>
                `;
            case 'face_mouth_fang':
                return `
                    <g class="pet-mouth">
                        ${nose}
                        <path d="M63,67 Q70,71 77,66" fill="none" stroke="#5D4037" stroke-width="1.8" stroke-linecap="round" />
                        <polygon points="73,68 75,72 76.5,67.5" fill="#FFFFFF" stroke="#5D4037" stroke-width="1" />
                    </g>
                `;
            case 'face_mouth_calm':
                return `
                    <g class="pet-mouth">
                        ${nose}
                        <path d="M65,68 Q70,70 75,68" fill="none" stroke="#5D4037" stroke-width="1.8" stroke-linecap="round" />
                    </g>
                `;
            default:
                return `
                    <g class="pet-mouth">
                        ${nose}
                        <path d="M63,67 Q66.5,71 70,67 Q73.5,71 77,67" fill="none" stroke="#5D4037" stroke-width="1.8" stroke-linecap="round" />
                    </g>
                `;
        }
    },

    renderCheeks(cheekType, skinId, species, uid) {
        const baseBlush = `
            <ellipse cx="44" cy="65" rx="6" ry="3.5" fill="url(#blushGrad-${uid})" />
            <ellipse cx="96" cy="65" rx="6" ry="3.5" fill="url(#blushGrad-${uid})" />
        `;
        switch (cheekType) {
            case 'face_cheek_whiskers':
                return `
                    ${baseBlush}
                    <path d="M32,62 L41,64 M31,67 L41,67 M108,62 L99,64 M109,67 L99,67" stroke="${species.outline}" stroke-width="1.5" stroke-linecap="round" opacity="0.65" />
                `;
            case 'face_cheek_stars':
                return `
                    ${baseBlush}
                    <polygon points="41,61 42.3,63.7 45.2,64.1 43.1,66.1 43.6,69 41,67.6 38.4,69 38.9,66.1 36.8,64.1 39.7,63.7" fill="#FBBF24" stroke="#D97706" stroke-width="0.6" />
                    <polygon points="99,61 100.3,63.7 103.2,64.1 101.1,66.1 101.6,69 99,67.6 96.4,69 96.9,66.1 94.8,64.1 97.7,63.7" fill="#FBBF24" stroke="#D97706" stroke-width="0.6" />
                `;
            case 'face_cheek_hearts':
                return `
                    ${baseBlush}
                    <path d="M44,64 C42,62 40,64 44,67 C48,64 46,62 44,64 Z" fill="#EC407A" />
                    <path d="M96,64 C94,62 92,64 96,67 C100,64 98,62 96,64 Z" fill="#EC407A" />
                `;
            case 'face_cheek_bandaid':
                return `
                    ${baseBlush}
                    <rect x="78" y="61" width="12" height="5" rx="2" transform="rotate(-18 84 63.5)" fill="#FFCCBC" stroke="#D84315" stroke-width="1" />
                    <line x1="82" y1="61" x2="83" y2="65" stroke="#D84315" stroke-width="0.8" />
                `;
            case 'face_cheek_bolt':
                return `
                    ${baseBlush}
                    <polyline points="41,62 45,65 42,66 46,69" fill="none" stroke="#00E5FF" stroke-width="1.6" stroke-linecap="round" />
                    <polyline points="99,62 95,65 98,66 94,69" fill="none" stroke="#00E5FF" stroke-width="1.6" stroke-linecap="round" />
                `;
            default:
                return baseBlush;
        }
    },

    renderEvolutionBack(level, species, uid) {
        if (level < 7) return '';
        // Lv.7~10 觉醒期神圣星环
        return `
            <g class="evo-awakened-halo" opacity="0.85">
                <circle cx="70" cy="70" r="56" fill="none" stroke="url(#goldGrad-${uid})" stroke-width="2" stroke-dasharray="8 6" />
                <circle cx="70" cy="70" r="50" fill="none" stroke="#FFF59D" stroke-width="1" opacity="0.6" />
            </g>
        `;
    },

    renderEvolutionFront(level, species, uid) {
        if (level < 4) return '';
        // Lv.4+ 进阶荣耀星芒印记（位于胸前小勋章）
        return `
            <g class="evo-crest" title="进阶成长印记">
                <polygon points="70,92 72,96 76,96 73,99 74,103 70,100.5 66,103 67,99 64,96 68,96" fill="url(#goldGrad-${uid})" stroke="#B45309" stroke-width="0.8" />
            </g>
        `;
    }
});
