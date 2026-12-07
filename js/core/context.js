/* =====================================================================
   CONTEXTO COMPARTIDO (ESTADO, DOM, AUDIO, ASSETS Y DEFINICIONES)
   ===================================================================== */

// Barrel de todo lo que hoy comparten varios modulos del antiguo IIFE.
// Existe para que ningun modulo tenga que importar a otro y crear
// cadenas de imports circulares.

export { state, resetCombo } from './state.js';

export {
    dom,
    canvas,
    ctx,
    rickCanvas,
    rickCtx,
    portalBgCanvas,
    portalBgCtx,
    RENDER_W,
    RENDER_H,
    fbCanvas,
    fbCtx,
    fbImage,
    fbPixels,
    zBuffer,
    hudHealth,
    hudWeaponName,
    hudAmmo,
    hudEnemies,
    hudScore,
    hudLevel,
    hudDimName,
    hudCombo,
    hudComboText,
    hudComboBar,
    extractionBonus,
    extractionBonusText,
    rickPortraitBox,
    eventLog,
    centerBanner,
    centerBannerText,
    startScreen,
    pauseScreen,
    endScreen
} from './dom.js';

export { audio } from '../audio/sound-engine.js';
export { Assets, TEX_SIZE } from '../assets/assets.js';
export { LEVELS, ENEMY_SPECS, WEAPONS, DIFFICULTIES } from '../game/levels.js';
