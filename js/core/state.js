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
        shotsHit: 0
    },

    time: 0,
    transitionTimer: 0,
    keys: {},
    mouseDown: false,
    pointerLocked: false
};
