/* =====================================================================
   ARRANQUE DE LA APLICACION (PUNTO DE ENTRADA)
   ===================================================================== */

import { generateAllAssets } from './assets/assets.js';
import { handleResize, bindEvents } from './core/input.js';
import { renderRickPortrait } from './ui/portrait.js';
import { syncAudioButtons } from './ui/screens.js';
import { startLoop } from './core/loop.js';
import { state, LEVELS, ENEMY_SPECS, WEAPONS, audio } from './core/context.js';
import {
    selectWeapon, fireWeapon, damageEnemy, checkLevelCleared, nextWeaponWithAmmo
} from './game/combat.js';
import { updateGame, explodePortalOrb } from './game/update.js';
import { loadLevel, updateHUD } from './ui/hud.js';
import { showEndScreen } from './ui/screens.js';

// Inicialización segura al cargar la ventana
window.onload = function () {
    generateAllAssets();
    handleResize();
    bindEvents();
    syncAudioButtons();
    renderRickPortrait();
    startLoop();

    // Gancho de depuración: los tests deterministas (tools/gameplay-regression-test.mjs)
    // lo usan para leer el estado y llamar a las funciones reales del juego.
    window.__rickDoom = {
        state, LEVELS, ENEMY_SPECS, WEAPONS, audio,
        selectWeapon, fireWeapon, damageEnemy, checkLevelCleared,
        explodePortalOrb, nextWeaponWithAmmo, updateGame, loadLevel, updateHUD, showEndScreen
    };
};
