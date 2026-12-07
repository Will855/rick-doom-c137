/* =====================================================================
   ARRANQUE DE LA APLICACION (PUNTO DE ENTRADA)
   ===================================================================== */

import { generateAllAssets } from './assets/assets.js';
import { handleResize, bindEvents } from './core/input.js';
import { renderRickPortrait } from './ui/portrait.js';
import { syncAudioButtons } from './ui/screens.js';
import { startLoop } from './core/loop.js';

// Inicialización segura al cargar la ventana
window.onload = function () {
    generateAllAssets();
    handleResize();
    bindEvents();
    syncAudioButtons();
    renderRickPortrait();
    startLoop();
};
