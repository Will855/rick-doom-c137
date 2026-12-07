/* =====================================================================
   4. ESTADO GLOBAL DEL JUEGO
   ===================================================================== */

export const state = {
    mode: 'menu', // 'menu' | 'playing' | 'paused' | 'transition' | 'gameover' | 'victory'
    difficulty: 'normal',
    levelIndex: 0,
    map: [],
    mapW: 0,
    mapH: 0,
    portalPos: { x: 0, y: 0 },
    portalOpen: false,
    showMinimap: true,

    // Bonus de Extracción Rápida: cuenta atrás desde que se abre el portal
    extraction: {
        active: false,
        timer: 0,
        maxTime: 12,  // segundos para llegar al portal
        bonusMax: 300 // puntos con el tiempo intacto (decae linealmente hasta 0)
    },

    player: {
        x: 1.5,
        y: 1.5,
        angle: 0,
        health: 100,
        maxHealth: 100,
        weaponIndex: 0,
        ammo: { batteries: 10, portalFluid: 6 },
        fireTimer: 0,
        recoil: 0,
        muzzleFlash: 0,
        bobPhase: 0,
        bobAmount: 0,
        switchAnim: 0,
        hitFlash: 0,
        pickupFlash: 0,
        hitmarkerTimer: 0,
        hitmarkerKind: 'normal', // 'normal' | 'crit' | 'kill'
        shootFaceTimer: 0,
        hurtFaceTimer: 0,
        screenShake: 0
    },

    enemies: [],
    projectiles: [],
    pickups: [],
    beams: [], // rayos láser efímeros en pantalla
    particles: [], // partículas 2D en pantalla al impactar

    stats: {
        kills: 0,
        score: 0,
        shotsFired: 0,
        shotsHit: 0,
        // Combo / Frenesí C-137
        comboCount: 0,        // bajas encadenadas dentro de la ventana
        comboTimer: 0,        // segundos que le quedan a la racha
        comboMaxTime: 4.5,    // ventana de la racha (s)
        comboMultiplier: 1.0, // x1.0 ... x3.0
        bestCombo: 0,         // mayor racha de la partida
        extractionBonus: 0    // último bonus de extracción rápida concedido
    },

    time: 0,
    transitionTimer: 0,
    keys: {},
    mouseDown: false,
    pointerLocked: false
};

// Reinicia la racha del combo (al empezar partida y al cargar una dimensión)
export function resetCombo() {
    const st = state.stats;
    st.comboCount = 0;
    st.comboTimer = 0;
    st.comboMultiplier = 1.0;
}
