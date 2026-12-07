/* =====================================================================
   5. REFERENCIAS AL DOM Y BUFFERS DE RENDERIZADO
   ===================================================================== */

import { createOffscreen } from '../assets/assets.js';

export const canvas = document.getElementById('game-canvas');
export const ctx = canvas.getContext('2d', { alpha: false });
export const rickCanvas = document.getElementById('rick-canvas');
export const rickCtx = rickCanvas.getContext('2d');
export const portalBgCanvas = document.getElementById('portal-bg-canvas');
export const portalBgCtx = portalBgCanvas.getContext('2d');

// Framebuffer interno optimizado para el motor DDA 3D (60 FPS garantizados)
export const RENDER_W = 480;
export const RENDER_H = 270;
export const fbCanvas = createOffscreen(RENDER_W, RENDER_H);
export const fbCtx = fbCanvas.getContext('2d');
export const fbImage = fbCtx.createImageData(RENDER_W, RENDER_H);
export const fbPixels = fbImage.data;
export const zBuffer = new Float32Array(RENDER_W);

// Referencias HUD y pantallas
export const hudHealth = document.getElementById('hud-health');
export const hudWeaponName = document.getElementById('hud-weapon-name');
export const hudAmmo = document.getElementById('hud-ammo');
export const hudEnemies = document.getElementById('hud-enemies');
export const hudScore = document.getElementById('hud-score');
export const hudLevel = document.getElementById('hud-level');
export const hudDimName = document.getElementById('hud-dim-name');
export const hudCombo = document.getElementById('hud-combo');
export const hudComboText = document.getElementById('hud-combo-text');
export const hudComboBar = document.getElementById('hud-combo-bar');
export const extractionBonus = document.getElementById('extraction-bonus');
export const extractionBonusText = document.getElementById('extraction-bonus-text');
export const rickPortraitBox = document.getElementById('rick-portrait-box');
export const eventLog = document.getElementById('event-log');
export const centerBanner = document.getElementById('center-banner');
export const centerBannerText = document.getElementById('center-banner-text');

export const startScreen = document.getElementById('start-screen');
export const pauseScreen = document.getElementById('pause-screen');
export const endScreen = document.getElementById('end-screen');

// Agregado de todas las referencias al DOM en un unico objeto.
export const dom = {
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
};
