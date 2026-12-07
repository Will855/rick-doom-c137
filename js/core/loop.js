/* =====================================================================
   16. BUCLE PRINCIPAL (60 FPS CON DELTA-TIME)
   ===================================================================== */

import { state } from './context.js';
import { updateGame } from '../game/update.js';
import { render3DWorld } from '../render/raycaster.js';
import { renderOverlay2D } from '../render/viewmodel.js';
import { renderRickPortrait } from '../ui/portrait.js';
import { renderMenuPortalBg } from '../ui/portalbg.js';

let lastTime = 0;

export function mainLoop(timestamp) {
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000 || 0.016);
    lastTime = timestamp;

    if (state.mode === 'menu') {
        state.time += dt;
        renderMenuPortalBg(state.time);
    } else {
        updateGame(dt);
        render3DWorld();
        renderOverlay2D();
        renderRickPortrait();
    }

    requestAnimationFrame(mainLoop);
}

// Arranca el bucle de render en requestAnimationFrame.
export function startLoop() {
    lastTime = performance.now();
    requestAnimationFrame(mainLoop);
}
