// 宠物渲染器 - SVG 光环、背饰、颈饰、眼饰、头饰与手持配饰
Object.assign(PetRenderer, {
    renderAuraLayer(accSet, uid) {
        let html = '';
        const drawSparkle = (cx, cy, r = 5, fill = '#FDE047') =>
            `<path d="M${cx},${cy - r} Q${cx},${cy} ${cx + r},${cy} Q${cx},${cy} ${cx},${cy + r} Q${cx},${cy} ${cx - r},${cy} Q${cx},${cy} ${cx},${cy - r} Z" fill="${fill}" stroke="#F59E0B" stroke-width="0.6" />`;
        const drawSakura = (cx, cy, s = 1) => `
            <g transform="translate(${cx},${cy}) scale(${s})">
                <ellipse cx="0" cy="-4.5" rx="2.4" ry="3.8" fill="#F9A8D4" stroke="#EC4899" stroke-width="0.6" />
                <ellipse cx="4.2" cy="-1.4" rx="2.4" ry="3.8" transform="rotate(72 4.2 -1.4)" fill="#FBCFE8" stroke="#EC4899" stroke-width="0.6" />
                <ellipse cx="2.6" cy="3.6" rx="2.4" ry="3.8" transform="rotate(144 2.6 3.6)" fill="#F9A8D4" stroke="#EC4899" stroke-width="0.6" />
                <ellipse cx="-2.6" cy="3.6" rx="2.4" ry="3.8" transform="rotate(-144 -2.6 3.6)" fill="#FBCFE8" stroke="#EC4899" stroke-width="0.6" />
                <ellipse cx="-4.2" cy="-1.4" rx="2.4" ry="3.8" transform="rotate(-72 -4.2 -1.4)" fill="#F9A8D4" stroke="#EC4899" stroke-width="0.6" />
                <circle cx="0" cy="0" r="1.8" fill="#FEF08A" />
            </g>`;
        const drawNote = (cx, cy, color = '#8B5CF6') => `
            <g transform="translate(${cx},${cy})">
                <ellipse cx="-2.5" cy="4" rx="3" ry="2.2" transform="rotate(-20 -2.5 4)" fill="${color}" />
                <path d="M0,4 L0,-6 L6,-4 L6,-1 L0,-3" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </g>`;
        const drawSnow = (cx, cy, r = 5) => `
            <g transform="translate(${cx},${cy})" stroke="#7DD3FC" stroke-width="1.5" stroke-linecap="round">
                <line x1="0" y1="${-r}" x2="0" y2="${r}" />
                <line x1="${-r * 0.86}" y1="${-r * 0.5}" x2="${r * 0.86}" y2="${r * 0.5}" />
                <line x1="${-r * 0.86}" y1="${r * 0.5}" x2="${r * 0.86}" y2="${-r * 0.5}" />
                <circle cx="0" cy="0" r="1.6" fill="#E0F2FE" stroke="none" />
            </g>`;

        if (accSet.has('aura_stars')) {
            html += `
                <g class="acc-aura-layer">
                    <ellipse cx="70" cy="74" rx="56" ry="20" transform="rotate(-16 70 74)" fill="none" stroke="#FFD54F" stroke-width="2" stroke-dasharray="10 6" />
                    ${drawSparkle(20, 38, 6.5, '#FDE047')}
                    ${drawSparkle(116, 36, 5.5, '#FEF08A')}
                    ${drawSparkle(118, 96, 5, '#FDE047')}
                </g>
            `;
        }
        if (accSet.has('aura_sakura')) {
            html += `
                <g class="acc-aura-layer">
                    ${drawSakura(20, 36, 0.95)}
                    ${drawSakura(118, 42, 0.85)}
                    ${drawSakura(22, 98, 0.8)}
                    ${drawSakura(116, 100, 0.9)}
                </g>
            `;
        }
        if (accSet.has('aura_notes')) {
            html += `
                <g class="acc-aura-layer">
                    ${drawNote(20, 40, '#8B5CF6')}
                    ${drawNote(118, 36, '#EC4899')}
                    ${drawNote(116, 94, '#3B82F6')}
                </g>
            `;
        }
        if (accSet.has('aura_fire')) {
            html += `
                <g class="acc-aura-layer">
                    <path d="M22,102 Q10,70 28,44 Q24,72 34,94 Z" fill="#FF7043" fill-opacity="0.7" />
                    <path d="M118,102 Q130,70 112,44 Q116,72 106,94 Z" fill="#FFCA28" fill-opacity="0.7" />
                    <path d="M22,42 C18,50 20,56 24,56 C28,56 30,50 26,44 C25,47 23,46 22,42 Z" fill="#FF5722" stroke="#FBBF24" stroke-width="0.8" />
                    <path d="M116,42 C112,50 114,56 118,56 C122,56 124,50 120,44 C119,47 117,46 116,42 Z" fill="#FF5722" stroke="#FBBF24" stroke-width="0.8" />
                </g>
            `;
        }
        if (accSet.has('aura_snow')) {
            html += `
                <g class="acc-aura-layer">
                    ${drawSnow(20, 38, 6)}
                    ${drawSnow(118, 42, 5.5)}
                    ${drawSnow(22, 96, 4.8)}
                    ${drawSnow(116, 98, 5.5)}
                </g>
            `;
        }
        if (accSet.has('aura_cyber_ring')) {
            html += `
                <g class="acc-aura-layer">
                    <ellipse class="aura-spin-slow" cx="70" cy="74" rx="58" ry="22" transform="rotate(-14 70 74)" fill="none" stroke="#22D3EE" stroke-width="2.2" stroke-dasharray="12 6 4 6" />
                    <ellipse class="aura-pulse-glow" cx="70" cy="74" rx="52" ry="52" fill="none" stroke="#818CF8" stroke-width="1.4" stroke-dasharray="5 7" opacity="0.7" />
                    <circle cx="18" cy="62" r="3.2" fill="#22D3EE" />
                    <circle cx="122" cy="84" r="3.2" fill="#A855F7" />
                    <polygon points="22,34 26,38 22,42 18,38" fill="#38BDF8" />
                </g>
            `;
        }
        if (accSet.has('aura_guofeng_cloud')) {
            html += `
                <g class="acc-aura-layer">
                    <path d="M12,92 Q18,82 26,88 Q32,80 38,90 Q24,96 12,92 Z" fill="#FDE68A" stroke="#D97706" stroke-width="1.2" opacity="0.9" />
                    <path d="M102,42 Q108,32 116,38 Q122,30 128,40 Q114,46 102,42 Z" fill="#FCA5A5" stroke="#DC2626" stroke-width="1.2" opacity="0.9" />
                    ${drawSparkle(24, 38, 5.5, '#FBBF24')}
                    ${drawSparkle(116, 98, 5.5, '#F59E0B')}
                </g>
            `;
        }
        if (accSet.has('aura_rainbow_halo')) {
            html += `
                <g class="acc-aura-layer">
                    <defs>
                        <linearGradient id="rainbowHalo-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="#F43F5E" />
                            <stop offset="33%" stop-color="#FBBF24" />
                            <stop offset="66%" stop-color="#34D399" />
                            <stop offset="100%" stop-color="#60A5FA" />
                        </linearGradient>
                    </defs>
                    <circle class="aura-spin-slow" cx="70" cy="70" r="57" fill="none" stroke="url(#rainbowHalo-${uid})" stroke-width="2.6" stroke-dasharray="14 6" opacity="0.88" />
                    <circle class="aura-pulse-glow" cx="70" cy="70" r="49" fill="none" stroke="#FDE047" stroke-width="1.4" stroke-dasharray="4 8" opacity="0.7" />
                    ${drawSparkle(19, 34, 6.5, '#F472B6')}
                    ${drawSparkle(120, 34, 6.5, '#38BDF8')}
                    ${drawSparkle(19, 104, 5.5, '#34D399')}
                    ${drawSparkle(121, 104, 5.5, '#FDE047')}
                </g>
            `;
        }
        return html;
    },

    renderBackAccessories(accSet, uid) {
        let html = '';
        if (accSet.has('wings')) {
            html += `
                <g class="acc-wings">
                    <path d="M36,72 C10,56 6,32 22,28 C32,26 36,44 40,58 Z" fill="#FFFFFF" stroke="#90A4AE" stroke-width="1.8" />
                    <path d="M104,72 C130,56 134,32 118,28 C108,26 104,44 100,58 Z" fill="#FFFFFF" stroke="#90A4AE" stroke-width="1.8" />
                </g>
            `;
        }
        if (accSet.has('wings_fairy')) {
            html += `
                <g class="acc-wings">
                    <path d="M38,68 C6,42 12,18 32,32 C22,52 14,76 38,82 Z" fill="#F472B6" fill-opacity="0.75" stroke="#DB2777" stroke-width="1.8" />
                    <path d="M102,68 C134,42 128,18 108,32 C118,52 126,76 102,82 Z" fill="#38BDF8" fill-opacity="0.75" stroke="#0284C7" stroke-width="1.8" />
                </g>
            `;
        }
        if (accSet.has('cape_royal')) {
            html += `
                <g class="acc-cape">
                    <path d="M38,70 L20,110 Q70,118 120,110 L102,70 Z" fill="#E11D48" stroke="#881337" stroke-width="2" />
                    <path d="M20,106 Q70,114 120,106" fill="none" stroke="#FFD700" stroke-width="3" />
                </g>
            `;
        }
        if (accSet.has('back_mecha_jet')) {
            html += `
                <g class="acc-wings">
                    <path d="M22,52 L42,60 L38,88 L18,80 Z" fill="#475569" stroke="#1E293B" stroke-width="1.8" />
                    <path d="M118,52 L98,60 L102,88 L122,80 Z" fill="#475569" stroke="#1E293B" stroke-width="1.8" />
                    <rect x="23" y="56" width="12" height="10" rx="2" fill="#94A3B8" />
                    <rect x="105" y="56" width="12" height="10" rx="2" fill="#94A3B8" />
                    <path d="M20,82 L25,103 L35,86 Z" fill="#38BDF8" stroke="#0284C7" stroke-width="1" />
                    <path d="M23,84 L26,96 L32,86 Z" fill="#FEF08A" />
                    <path d="M120,82 L115,103 L105,86 Z" fill="#38BDF8" stroke="#0284C7" stroke-width="1" />
                    <path d="M117,84 L114,96 L108,86 Z" fill="#FEF08A" />
                </g>
            `;
        }
        if (accSet.has('back_fairy_butterfly')) {
            html += `
                <g class="acc-wings">
                    <path d="M40,66 C8,22 2,52 24,68 C10,78 16,102 42,84 Z" fill="#F0ABFC" fill-opacity="0.78" stroke="#C026D3" stroke-width="1.8" />
                    <path d="M100,66 C132,22 138,52 116,68 C130,78 124,102 98,84 Z" fill="#7DD3FC" fill-opacity="0.78" stroke="#0284C7" stroke-width="1.8" />
                    <circle cx="23" cy="52" r="4" fill="#FEF08A" fill-opacity="0.85" />
                    <circle cx="117" cy="52" r="4" fill="#FEF08A" fill-opacity="0.85" />
                    <path d="M36,68 Q22,52 16,46 M104,68 Q118,52 124,46" fill="none" stroke="#FFFFFF" stroke-width="1.2" opacity="0.75" />
                </g>
            `;
        }
        if (accSet.has('back_knight_cape')) {
            html += `
                <g class="acc-cape">
                    <path d="M36,68 L14,112 Q45,104 70,114 Q95,104 126,112 L104,68 Z" fill="#B91C1C" stroke="#450A0A" stroke-width="2" stroke-linejoin="round" />
                    <path d="M24,106 Q70,113 116,106" fill="none" stroke="#FBBF24" stroke-width="2.6" />
                    <circle cx="42" cy="70" r="4.5" fill="#FBBF24" stroke="#92400E" stroke-width="1.2" />
                    <circle cx="98" cy="70" r="4.5" fill="#FBBF24" stroke="#92400E" stroke-width="1.2" />
                </g>
            `;
        }
        if (accSet.has('back_school_bag')) {
            html += `
                <g class="acc-cape">
                    <rect x="26" y="60" width="88" height="44" rx="12" fill="#3B82F6" stroke="#1E3A8A" stroke-width="2" />
                    <rect x="30" y="62" width="80" height="16" rx="8" fill="#60A5FA" stroke="#1E3A8A" stroke-width="1.5" />
                    <circle cx="34" cy="70" r="4" fill="#FACC15" stroke="#B45309" stroke-width="1" />
                    <circle cx="106" cy="70" r="4" fill="#FACC15" stroke="#B45309" stroke-width="1" />
                </g>
            `;
        }
        return html;
    },

    renderNeckAccessories(accSet, uid) {
        let html = '';
        if (accSet.has('scarf')) {
            html += `
                <g class="acc-scarf">
                    <path d="M44,74 Q70,84 96,74 Q98,83 70,89 Q42,83 44,74 Z" fill="#EF4444" stroke="#991B1B" stroke-width="1.5" />
                    <rect x="78" y="78" width="11" height="20" rx="4" fill="#DC2626" stroke="#991B1B" stroke-width="1.5" />
                    <line x1="80" y1="93" x2="87" y2="93" stroke="#FEF08A" stroke-width="2" />
                </g>
            `;
        }
        if (accSet.has('bow_tie')) {
            html += `
                <g class="acc-bowtie">
                    <polygon points="58,76 58,86 70,81" fill="#F43F5E" stroke="#9F1239" stroke-width="1.2" />
                    <polygon points="82,76 82,86 70,81" fill="#F43F5E" stroke="#9F1239" stroke-width="1.2" />
                    <circle cx="70" cy="81" r="3.5" fill="#FFE4E6" stroke="#9F1239" stroke-width="1.2" />
                </g>
            `;
        }
        if (accSet.has('bell_collar')) {
            html += `
                <g class="acc-collar">
                    <path d="M46,75 Q70,84 94,75" fill="none" stroke="#10B981" stroke-width="4.5" stroke-linecap="round" />
                    <circle cx="70" cy="81" r="6" fill="url(#goldGrad-${uid})" stroke="#B45309" stroke-width="1.5" />
                    <circle cx="70" cy="82" r="1.5" fill="#78350F" />
                </g>
            `;
        }
        return html;
    },

    renderEyeAccessories(accSet, uid) {
        let html = '';
        if (accSet.has('glasses_round')) {
            html += `
                <g class="acc-glasses">
                    <circle cx="54" cy="57" r="10" fill="#FFFFFF" fill-opacity="0.15" stroke="#F59E0B" stroke-width="2.5" />
                    <circle cx="86" cy="57" r="10" fill="#FFFFFF" fill-opacity="0.15" stroke="#F59E0B" stroke-width="2.5" />
                    <line x1="64" y1="57" x2="76" y2="57" stroke="#F59E0B" stroke-width="2.5" />
                </g>
            `;
        }
        if (accSet.has('glasses_sun')) {
            html += `
                <g class="acc-glasses">
                    <rect x="42" y="50" width="24" height="13" rx="3" fill="#1E293B" stroke="#0F172A" stroke-width="2" />
                    <rect x="74" y="50" width="24" height="13" rx="3" fill="#1E293B" stroke="#0F172A" stroke-width="2" />
                    <line x1="66" y1="54" x2="74" y2="54" stroke="#0F172A" stroke-width="3" />
                    <line x1="46" y1="53" x2="52" y2="60" stroke="#FFFFFF" stroke-width="2" opacity="0.6" />
                    <line x1="78" y1="53" x2="84" y2="60" stroke="#FFFFFF" stroke-width="2" opacity="0.6" />
                </g>
            `;
        }
        if (accSet.has('glasses_cyber')) {
            html += `
                <g class="acc-glasses">
                    <path d="M40,51 L100,51 L96,63 L74,63 L70,58 L66,63 L44,63 Z" fill="#00E5FF" fill-opacity="0.55" stroke="#00B8D4" stroke-width="2" />
                    <line x1="46" y1="55" x2="94" y2="55" stroke="#FFFFFF" stroke-width="1.5" opacity="0.8" />
                </g>
            `;
        }
        if (accSet.has('glasses_star')) {
            html += `
                <g class="acc-glasses">
                    <polygon points="54,45 57,53 65,53 59,58 61,66 54,61 47,66 49,58 43,53 51,53" fill="#F43F5E" fill-opacity="0.5" stroke="#FFE4E6" stroke-width="2" />
                    <polygon points="86,45 89,53 97,53 91,58 93,66 86,61 79,66 81,58 75,53 83,53" fill="#F43F5E" fill-opacity="0.5" stroke="#FFE4E6" stroke-width="2" />
                    <line x1="62" y1="56" x2="78" y2="56" stroke="#FFE4E6" stroke-width="2" />
                </g>
            `;
        }
        if (accSet.has('mask_sleep')) {
            html += `
                <g class="acc-glasses">
                    <rect x="42" y="34" width="56" height="14" rx="7" fill="#93C5FD" stroke="#2563EB" stroke-width="1.8" />
                    <path d="M48,41 Q54,45 60,41 M80,41 Q86,45 92,41" fill="none" stroke="#1E3A8A" stroke-width="1.8" stroke-linecap="round" />
                </g>
            `;
        }
        if (accSet.has('eye_holo_visor')) {
            html += `
                <g class="acc-glasses">
                    <path d="M39,49 L101,49 L97,64 L76,64 L70,58 L64,64 L43,64 Z" fill="#06B6D4" fill-opacity="0.45" stroke="#67E8F9" stroke-width="2" />
                    <line x1="45" y1="53" x2="62" y2="53" stroke="#ECFEFF" stroke-width="1.8" />
                    <circle cx="88" cy="56" r="4.5" fill="none" stroke="#FEF08A" stroke-width="1.3" />
                    <line x1="88" y1="50" x2="88" y2="62" stroke="#FEF08A" stroke-width="1" />
                </g>
            `;
        }
        if (accSet.has('eye_star_gold')) {
            html += `
                <g class="acc-glasses">
                    <polygon points="54,44 57.5,52 66,52 59.5,57.5 61.5,66 54,61 46.5,66 48.5,57.5 42,52 50.5,52" fill="#FDE047" fill-opacity="0.4" stroke="#F59E0B" stroke-width="2" />
                    <polygon points="86,44 89.5,52 98,52 91.5,57.5 93.5,66 86,61 78.5,66 80.5,57.5 74,52 82.5,52" fill="#FDE047" fill-opacity="0.4" stroke="#F59E0B" stroke-width="2" />
                    <line x1="62" y1="56" x2="78" y2="56" stroke="#F59E0B" stroke-width="2.2" />
                </g>
            `;
        }
        if (accSet.has('eye_heart_tint')) {
            html += `
                <g class="acc-glasses">
                    <path d="M54,64 C44,58 42,48 49,48 C52,48 54,51 54,51 C54,51 56,48 59,48 C66,48 64,58 54,64 Z" fill="#FB7185" fill-opacity="0.5" stroke="#E11D48" stroke-width="2" />
                    <path d="M86,64 C76,58 74,48 81,48 C84,48 86,51 86,51 C86,51 88,48 91,48 C98,48 96,58 86,64 Z" fill="#FB7185" fill-opacity="0.5" stroke="#E11D48" stroke-width="2" />
                    <line x1="63" y1="53" x2="77" y2="53" stroke="#E11D48" stroke-width="2" />
                </g>
            `;
        }
        if (accSet.has('eye_battle_patch')) {
            html += `
                <g class="acc-glasses">
                    <path d="M36,46 L67,63 M62,48 L36,57" stroke="#0F172A" stroke-width="2.2" stroke-linecap="round" />
                    <path d="M44,51 L63,51 Q64,63 54,64 Q44,63 44,51 Z" fill="#1E293B" stroke="#64748B" stroke-width="1.8" />
                    <path d="M51,54 L57,60 M57,54 L51,60" stroke="#38BDF8" stroke-width="1.6" stroke-linecap="round" />
                </g>
            `;
        }
        return html;
    },

    renderHeadAccessories(accSet, uid) {
        let html = '';
        if (accSet.has('halo')) {
            html += `<ellipse cx="70" cy="14" rx="24" ry="6.5" fill="none" stroke="#FFD700" stroke-width="4" />`;
        }
        if (accSet.has('crown')) {
            html += `
                <g class="acc-crown">
                    <path d="M52,35 L56,17 L70,27 L84,17 L88,35 Z" fill="url(#goldGrad-${uid})" stroke="#B45309" stroke-width="1.8" stroke-linejoin="round" />
                    <circle cx="56" cy="17" r="2.5" fill="#F43F5E" />
                    <circle cx="70" cy="26" r="2.8" fill="#38BDF8" />
                    <circle cx="84" cy="17" r="2.5" fill="#10B981" />
                </g>
            `;
        }
        if (accSet.has('hat_cap')) {
            html += `
                <g class="acc-hat">
                    <path d="M45,36 C45,20 95,20 95,36 Z" fill="#3B82F6" stroke="#1D4ED8" stroke-width="1.8" />
                    <path d="M42,35 Q70,40 104,33 Q96,29 70,32 Z" fill="#1E40AF" />
                    <circle cx="70" cy="23" r="3" fill="#FBBF24" />
                </g>
            `;
        }
        if (accSet.has('hat_wizard')) {
            html += `
                <g class="acc-hat">
                    <ellipse cx="70" cy="34" rx="32" ry="7" fill="#4C1D95" stroke="#2E1065" stroke-width="1.8" />
                    <path d="M48,33 L68,6 L82,12 L74,18 L92,33 Z" fill="#6D28D9" stroke="#2E1065" stroke-width="1.8" stroke-linejoin="round" />
                    <path d="M50,31 Q70,36 90,31" fill="none" stroke="#FBBF24" stroke-width="3.5" />
                    <polygon points="69,18 70.6,21.3 74.2,21.8 71.6,24.3 72.2,27.9 69,26.2 65.8,27.9 66.4,24.3 63.8,21.8 67.4,21.3" fill="#FDE047" stroke="#D97706" stroke-width="0.6" />
                </g>
            `;
        }
        if (accSet.has('hat_beret')) {
            html += `
                <g class="acc-hat">
                    <ellipse cx="73" cy="28" rx="25" ry="10" transform="rotate(-10 73 28)" fill="#F43F5E" stroke="#9F1239" stroke-width="1.8" />
                    <path d="M72,18 L75,13" stroke="#9F1239" stroke-width="2.5" stroke-linecap="round" />
                </g>
            `;
        }
        if (accSet.has('head_sprout')) {
            html += `
                <g class="acc-hat">
                    <path d="M70,34 Q70,20 68,16" fill="none" stroke="#16A34A" stroke-width="2.5" stroke-linecap="round" />
                    <path d="M68,17 C58,12 56,22 68,21 Z" fill="#4ADE80" stroke="#16A34A" stroke-width="1.2" />
                    <path d="M68,17 C78,10 82,20 68,21 Z" fill="#22C55E" stroke="#16A34A" stroke-width="1.2" />
                </g>
            `;
        }
        if (accSet.has('head_headphone')) {
            html += `
                <g class="acc-hat">
                    <path d="M33,60 C33,24 107,24 107,60" fill="none" stroke="#F472B6" stroke-width="5" stroke-linecap="round" />
                    <ellipse cx="33" cy="60" rx="6" ry="10" fill="#EC4899" stroke="#9D174D" stroke-width="1.5" />
                    <ellipse cx="107" cy="60" rx="6" ry="10" fill="#EC4899" stroke="#9D174D" stroke-width="1.5" />
                </g>
            `;
        }
        if (accSet.has('head_cyber_helmet')) {
            html += `
                <g class="acc-hat">
                    <path d="M37,43 C38,18 102,18 103,43 L96,38 Q70,33 44,38 Z" fill="#334155" stroke="#0F172A" stroke-width="2" />
                    <path d="M54,26 L86,26 L82,33 L58,33 Z" fill="#00E5FF" stroke="#0284C7" stroke-width="1.2" />
                    <line x1="94" y1="24" x2="104" y2="12" stroke="#64748B" stroke-width="2.2" stroke-linecap="round" />
                    <circle cx="104" cy="12" r="2.8" fill="#00E5FF" />
                </g>
            `;
        }
        if (accSet.has('head_sakura_crown')) {
            const drawFlower = (cx, cy, s = 1) => `
                <g transform="translate(${cx},${cy}) scale(${s})">
                    <circle cx="0" cy="-4.5" r="3.2" fill="#FBCFE8" stroke="#EC4899" stroke-width="0.9" />
                    <circle cx="4.2" cy="-1.4" r="3.2" fill="#F9A8D4" stroke="#EC4899" stroke-width="0.9" />
                    <circle cx="2.6" cy="3.6" r="3.2" fill="#FBCFE8" stroke="#EC4899" stroke-width="0.9" />
                    <circle cx="-2.6" cy="3.6" r="3.2" fill="#F9A8D4" stroke="#EC4899" stroke-width="0.9" />
                    <circle cx="-4.2" cy="-1.4" r="3.2" fill="#FBCFE8" stroke="#EC4899" stroke-width="0.9" />
                    <circle cx="0" cy="0" r="2" fill="#FDE047" />
                </g>`;
            html += `
                <g class="acc-hat">
                    <path d="M44,36 Q70,27 96,36" fill="none" stroke="#16A34A" stroke-width="3.2" stroke-linecap="round" />
                    <path d="M52,31 Q46,24 54,24 Z M88,31 Q94,24 86,24 Z" fill="#4ADE80" stroke="#15803D" stroke-width="0.8" />
                    ${drawFlower(52, 31, 0.85)}
                    ${drawFlower(70, 28, 1.05)}
                    ${drawFlower(88, 31, 0.85)}
                </g>
            `;
        }
        if (accSet.has('head_bamboo_hat')) {
            html += `
                <g class="acc-hat">
                    <path d="M24,38 L70,13 L116,38 Q70,44 24,38 Z" fill="#FDE68A" stroke="#B45309" stroke-width="2" stroke-linejoin="round" />
                    <path d="M36,34 Q70,39 104,34 M48,27 Q70,31 92,27" fill="none" stroke="#D97706" stroke-width="1.3" />
                    <path d="M52,25 L70,13 L88,25" fill="none" stroke="#DC2626" stroke-width="2.4" />
                </g>
            `;
        }
        if (accSet.has('head_cat_headphones')) {
            html += `
                <g class="acc-hat">
                    <path d="M32,60 C32,22 108,22 108,60" fill="none" stroke="#1E293B" stroke-width="5.5" stroke-linecap="round" />
                    <polygon points="44,30 48,14 60,26" fill="#1E293B" stroke="#A855F7" stroke-width="1.8" stroke-linejoin="round" />
                    <polygon points="48,27 50,18 57,25" fill="#F472B6" />
                    <polygon points="96,30 92,14 80,26" fill="#1E293B" stroke="#A855F7" stroke-width="1.8" stroke-linejoin="round" />
                    <polygon points="92,27 90,18 83,25" fill="#F472B6" />
                    <ellipse cx="32" cy="60" rx="6.5" ry="10.5" fill="#334155" stroke="#A855F7" stroke-width="2" />
                    <ellipse cx="108" cy="60" rx="6.5" ry="10.5" fill="#334155" stroke="#A855F7" stroke-width="2" />
                </g>
            `;
        }
        return html;
    },

    renderHandAccessories(accSet, uid) {
        let html = '';
        if (accSet.has('hand_wand')) {
            html += `
                <g class="acc-hand">
                    <line x1="104" y1="84" x2="120" y2="56" stroke="#F59E0B" stroke-width="3" stroke-linecap="round" />
                    <polygon points="120,46 123,53 130,53 124,57 126,64 120,60 114,64 116,57 110,53 117,53" fill="#FDE047" stroke="#CA8A04" stroke-width="1.2" />
                </g>
            `;
        }
        if (accSet.has('hand_book')) {
            html += `
                <g class="acc-hand">
                    <rect x="94" y="72" width="18" height="22" rx="3" transform="rotate(10 103 83)" fill="#3B82F6" stroke="#1E3A8A" stroke-width="1.5" />
                    <text x="103" y="87" font-family="Arial, Helvetica, sans-serif" font-size="9" fill="#FFFFFF" font-weight="bold" text-anchor="middle">A+</text>
                </g>
            `;
        }
        if (accSet.has('hand_bamboo')) {
            html += `
                <g class="acc-hand">
                    <line x1="100" y1="90" x2="118" y2="54" stroke="#16A34A" stroke-width="3.5" stroke-linecap="round" />
                    <path d="M114,62 Q126,58 122,66 Z" fill="#4ADE80" />
                    <path d="M108,72 Q96,66 102,75 Z" fill="#22C55E" />
                </g>
            `;
        }
        if (accSet.has('hand_balloon')) {
            html += `
                <g class="acc-hand">
                    <path d="M104,78 Q114,56 114,38" fill="none" stroke="#94A3B8" stroke-width="1.5" />
                    <ellipse cx="114" cy="26" rx="11" ry="13" fill="#FB7185" stroke="#E11D48" stroke-width="1.5" />
                    <ellipse cx="110" cy="22" rx="3" ry="5" fill="#FFFFFF" opacity="0.5" />
                </g>
            `;
        }
        if (accSet.has('hand_boba')) {
            html += `
                <g class="acc-hand">
                    <line x1="108" y1="64" x2="112" y2="76" stroke="#EC4899" stroke-width="2.5" stroke-linecap="round" />
                    <path d="M98,74 L116,74 L113,94 L101,94 Z" fill="#FDE68A" stroke="#92400E" stroke-width="1.5" />
                    <path d="M96,74 L118,74" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" />
                    <circle cx="104" cy="90" r="1.8" fill="#451A03" />
                    <circle cx="108" cy="91" r="1.8" fill="#451A03" />
                    <circle cx="111" cy="89" r="1.8" fill="#451A03" />
                </g>
            `;
        }
        if (accSet.has('hand_energy_sword')) {
            html += `
                <g class="acc-hand">
                    <line x1="100" y1="90" x2="106" y2="78" stroke="#334155" stroke-width="4.5" stroke-linecap="round" />
                    <line x1="101" y1="77" x2="110" y2="81" stroke="#FBBF24" stroke-width="3" stroke-linecap="round" />
                    <path d="M106,77 L125,40 L127,45 L110,79 Z" fill="#00E5FF" stroke="#0284C7" stroke-width="1.2" />
                    <line x1="108" y1="77" x2="124" y2="44" stroke="#ECFEFF" stroke-width="1.8" stroke-linecap="round" />
                </g>
            `;
        }
        if (accSet.has('hand_moon_wand')) {
            html += `
                <g class="acc-hand">
                    <line x1="101" y1="92" x2="118" y2="56" stroke="#F472B6" stroke-width="3.2" stroke-linecap="round" />
                    <path d="M123,41 A9,9 0 1,0 123,58 A7,7 0 1,1 123,41 Z" fill="#FDE047" stroke="#D97706" stroke-width="1.3" />
                    <circle cx="122" cy="49" r="2.2" fill="#F43F5E" />
                    <polygon points="113,62 118,65 111,67" fill="#EC4899" />
                    <polygon points="119,65 125,62 122,68" fill="#EC4899" />
                </g>
            `;
        }
        if (accSet.has('hand_jade_fan')) {
            html += `
                <g class="acc-hand">
                    <path d="M104,84 L100,56 Q118,52 128,70 Z" fill="#A7F3D0" stroke="#059669" stroke-width="1.6" stroke-linejoin="round" />
                    <line x1="104" y1="84" x2="108" y2="58" stroke="#047857" stroke-width="1" />
                    <line x1="104" y1="84" x2="118" y2="62" stroke="#047857" stroke-width="1" />
                    <line x1="104" y1="84" x2="101" y2="91" stroke="#92400E" stroke-width="2.5" stroke-linecap="round" />
                    <path d="M100,91 L98,98 M102,91 L104,97" stroke="#EF4444" stroke-width="1.5" stroke-linecap="round" />
                </g>
            `;
        }
        if (accSet.has('hand_gamepad_boba')) {
            html += `
                <g class="acc-hand">
                    <path d="M92,76 C92,72 120,72 120,76 L123,88 C123,92 117,93 114,88 L98,88 C95,93 89,92 89,88 Z" fill="#6366F1" stroke="#312E81" stroke-width="1.6" stroke-linejoin="round" />
                    <path d="M97,79 L101,79 M99,77 L99,81" stroke="#22D3EE" stroke-width="2" stroke-linecap="round" />
                    <circle cx="111" cy="78" r="1.6" fill="#FDE047" />
                    <circle cx="115" cy="81" r="1.6" fill="#F472B6" />
                </g>
            `;
        }
        return html;
    }

    // ── 以下为 Mind+ / Scratch 3.0 导出专用矢量渲染扩展 ──────────────────

    /**
     * 基于 W3C feColorMatrix hueRotate 矩阵精确转换 Hex 颜色，
     * 保证导出的静态 SVG 颜色与浏览器 CSS filter: hue-rotate() 一致
     */
});
