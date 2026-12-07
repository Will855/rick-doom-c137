/* =====================================================================
   6. GESTIÓN DE MENSAJES, HUD Y CARGA DE NIVELES
   ===================================================================== */

import {
    state, resetCombo, LEVELS, DIFFICULTIES, ENEMY_SPECS, WEAPONS,
    hudHealth, hudWeaponName, hudAmmo, hudEnemies, hudScore, hudLevel,
    hudDimName, hudCombo, hudComboText, hudComboBar,
    extractionBonus, extractionBonusText, rickPortraitBox,
    eventLog, centerBanner, centerBannerText
} from '../core/context.js';

export function addEventMessage(text, type = 'normal') {
    const div = document.createElement('div');
    div.className = 'event-msg' + (type !== 'normal' ? ' ' + type : '');
    div.textContent = text;
    eventLog.appendChild(div);
    while (eventLog.children.length > 3) {
        eventLog.removeChild(eventLog.firstChild);
    }
    setTimeout(() => {
        if (div.parentNode) div.parentNode.removeChild(div);
    }, 4200);
}

export function showBanner(text, duration = 2600) {
    centerBannerText.textContent = text;
    centerBanner.style.display = 'block';
    clearTimeout(showBanner._t);
    showBanner._t = setTimeout(() => {
        centerBanner.style.display = 'none';
    }, duration);
}

export function loadLevel(idx, keepPlayerStats = true) {
    const tpl = LEVELS[idx];
    const diff = DIFFICULTIES[state.difficulty];
    state.levelIndex = idx;
    state.map = tpl.map.map(row => row.slice());
    state.mapH = state.map.length;
    state.mapW = state.map[0].length;
    state.portalOpen = false;

    // Localizar portal de salida (celda 5)
    for (let y = 0; y < state.mapH; y++) {
        for (let x = 0; x < state.mapW; x++) {
            if (state.map[y][x] === 5) {
                state.portalPos = { x: x + 0.5, y: y + 0.5, gx: x, gy: y };
            }
        }
    }

    // Posicionar jugador
    state.player.x = tpl.start.x;
    state.player.y = tpl.start.y;
    state.player.angle = tpl.start.angle;
    state.player.fireTimer = 0;
    state.player.recoil = 0;
    state.player.muzzleFlash = 0;
    state.player.hitFlash = 0;

    if (!keepPlayerStats) {
        state.player.health = 100;
        state.player.weaponIndex = 0;
        state.player.ammo = { batteries: 6, portalFluid: 2 };
        state.stats = {
            kills: 0,
            score: 0,
            shotsFired: 0,
            shotsHit: 0,
            comboCount: 0,
            comboTimer: 0,
            comboMaxTime: 4.5,
            comboMultiplier: 1.0,
            bestCombo: 0,
            extractionBonus: 0
        };
    } else {
        // Pequeña bonificación al saltar de dimensión
        state.player.health = Math.min(100, state.player.health + 25);
        state.player.ammo.batteries += 2;
        state.player.ammo.portalFluid += 1;
    }

    // La racha del combo no se arrastra de una dimensión a otra
    resetCombo();

    // Crear enemigos
    state.enemies = tpl.enemies.map((e, i) => {
        const spec = ENEMY_SPECS[e.type];
        // hpMult permite reforzar un enemigo concreto del nivel (jefe guardián)
        const hp = Math.round(spec.hp * diff.enemyHpMult * (e.hpMult || 1));
        return {
            id: i,
            type: e.type,
            x: e.x,
            y: e.y,
            hp: hp,
            maxHp: hp,
            state: 'idle', // idle | chase | attack | dying | dead
            animTime: Math.random() * 5,
            attackTimer: 0.5 + Math.random() * 0.8,
            attackFlash: 0,
            hitFlash: 0,
            deathTimer: 0,
            alerted: false
        };
    });

    // Crear recolectables
    state.pickups = tpl.pickups.map(p => ({
        type: p.type,
        x: p.x,
        y: p.y,
        collected: false,
        bobOffset: Math.random() * Math.PI * 2
    }));

    state.projectiles = [];
    state.beams = [];
    state.particles = [];

    // La cuenta atrás del bonus de extracción no se arrastra al nuevo nivel
    state.extraction.active = false;
    state.extraction.timer = 0;

    updateHUD();
    updateExtractionHUD();
    showBanner(tpl.fullTitle, 2800);
    addEventMessage(`Dimensión ${tpl.id}: ${tpl.name}. ¡Acaba con todos los aliens!`, 'alert');
}

export function updateHUD() {
    const p = state.player;
    const w = WEAPONS[p.weaponIndex];
    const alive = state.enemies.filter(e => e.state !== 'dead' && e.state !== 'dying').length;

    hudHealth.textContent = `${Math.max(0, Math.ceil(p.health))}%`;
    hudHealth.classList.toggle('low', p.health <= 30);

    hudWeaponName.textContent = w.name;
    if (w.ammoType === 'infinite') {
        hudAmmo.textContent = '∞';
    } else {
        hudAmmo.textContent = p.ammo[w.ammoType];
    }

    hudEnemies.textContent = alive;
    hudScore.textContent = `PUNTOS: ${state.stats.score}`;
    hudLevel.textContent = `NVL ${state.levelIndex + 1}/${LEVELS.length}`;
    hudDimName.textContent = LEVELS[state.levelIndex].name;

    document.querySelectorAll('.weapon-slot').forEach(el => {
        const idx = Number(el.dataset.w);
        el.classList.toggle('active', idx === p.weaponIndex);
        // Marcar en el HUD las armas sin munición para que se vea antes de pulsar
        const sw = WEAPONS[idx];
        el.classList.toggle('empty', sw.ammoType !== 'infinite' && p.ammo[sw.ammoType] <= 0);
    });

    updateComboHUD();
}

// Indicador del combo / Frenesí C-137: multiplicador + barra de decaimiento.
// Se llama también cada frame mientras hay racha para animar la barra.
export function updateComboHUD() {
    const st = state.stats;
    const active = st.comboCount > 0 && st.comboTimer > 0;

    hudCombo.classList.toggle('active', active);
    if (!active) {
        hudComboText.textContent = 'x1.0';
        hudComboBar.style.width = '0%';
    } else {
        hudComboText.textContent = 'x' + st.comboMultiplier.toFixed(1);
        hudComboBar.style.width = ((st.comboTimer / st.comboMaxTime) * 100).toFixed(1) + '%';
    }

    // El retrato de Rick se enciende cuando la racha llega a x2.0
    rickPortraitBox.classList.toggle('frenzy', active && st.comboMultiplier >= 2.0);
}

// Cuenta atrás del Bonus de Extracción Rápida: visible mientras el portal está
// abierto y queda tiempo. Se llama cada frame mientras la cuenta corre.
export function updateExtractionHUD() {
    const ext = state.extraction;
    const visible = ext.active && ext.timer > 0;

    extractionBonus.classList.toggle('active', visible);
    if (!visible) {
        extractionBonusText.textContent = '';
        return;
    }
    const bonus = Math.round(ext.bonusMax * ext.timer / ext.maxTime);
    extractionBonusText.textContent =
        `EXTRACCIÓN RÁPIDA: +${bonus} pts · ${ext.timer.toFixed(1)} s`;
}
