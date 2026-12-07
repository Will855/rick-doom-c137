/* =====================================================================
   14. FLUJO DE PANTALLAS (INICIO, PAUSA, GAME OVER, VICTORIA)
   ===================================================================== */

import { audio, LEVELS, state, canvas, startScreen, pauseScreen, endScreen } from '../core/context.js';
import { loadLevel } from './hud.js';

export function startGame() {
    audio.init();
    audio.playPortalEnter();
    audio.startMusic();
    startScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    endScreen.classList.add('hidden');
    state.mode = 'playing';
    loadLevel(0, false);
    requestPointerLockSafe();
}

export function pauseGame() {
    if (state.mode !== 'playing') return;
    state.mode = 'paused';
    state.mouseDown = false;
    state.keys = {};
    exitPointerLockSafe();
    syncAudioButtons();
    pauseScreen.classList.remove('hidden');
}

export function resumeGame() {
    if (state.mode !== 'paused') return;
    pauseScreen.classList.add('hidden');
    state.mode = 'playing';
    requestPointerLockSafe();
}

export function showEndScreen(isVictory) {
    state.mode = isVictory ? 'victory' : 'gameover';
    audio.stopMusic(); // la música de combate no debe seguir sonando en el resumen
    state.mouseDown = false;
    state.keys = {};
    exitPointerLockSafe();

    document.getElementById('end-title').textContent = isVictory
        ? '¡VICTORIA INTERDIMENSIONAL!'
        : '¡HAS SIDO ELIMINADO!';
    document.getElementById('end-subtitle').textContent = isVictory
        ? 'SOBREVIVISTE A LAS 3 DIMENSIONES'
        : 'DIMENSIÓN C-137 COMPROMETIDA';
    document.getElementById('end-quote').textContent = isVictory
        ? '"¡Wubba Lubba Dub-Dub! ¡Eso sí que es ciencia, Morty!"'
        : '"Oh vaya, Rick... creo que deberíamos haber usado otro portal."';

    const acc = state.stats.shotsFired > 0
        ? Math.min(100, Math.round((state.stats.shotsHit / state.stats.shotsFired) * 100))
        : 0;

    document.getElementById('stat-kills').textContent = state.stats.kills;
    document.getElementById('stat-score').textContent = state.stats.score;
    document.getElementById('stat-accuracy').textContent = `${acc}%`;
    document.getElementById('stat-level').textContent = `${state.levelIndex + 1}/${LEVELS.length}`;

    endScreen.classList.remove('hidden');
}

export function triggerGameOver() {
    audio.playGameOverSting();
    showEndScreen(false);
}

export function triggerVictory() {
    audio.playVictoryFanfare();
    showEndScreen(true);
}

export function returnToMenu() {
    audio.stopMusic();
    exitPointerLockSafe();
    pauseScreen.classList.add('hidden');
    endScreen.classList.add('hidden');
    startScreen.classList.remove('hidden');
    state.mode = 'menu';
}

export function requestPointerLockSafe() {
    try {
        if (canvas.requestPointerLock && window.matchMedia('(pointer: fine)').matches) {
            const promise = canvas.requestPointerLock();
            if (promise && promise.catch) promise.catch(() => {});
        }
    } catch (_) {}
}

export function exitPointerLockSafe() {
    try {
        if (document.pointerLockElement && document.exitPointerLock) {
            document.exitPointerLock();
        }
    } catch (_) {}
}

export function syncAudioButtons() {
    const btnAudio = document.getElementById('btn-audio');
    const btnMusic = document.getElementById('btn-music');
    const pSfx = document.getElementById('btn-pause-sfx');
    const pMus = document.getElementById('btn-pause-music');

    btnAudio.textContent = audio.sfxEnabled ? '🔊 SFX' : '🔇 SFX';
    btnAudio.classList.toggle('muted', !audio.sfxEnabled);
    pSfx.textContent = audio.sfxEnabled ? '🔊 EFECTOS: ACTIVADOS' : '🔇 EFECTOS: SILENCIADOS';

    btnMusic.textContent = audio.musicEnabled ? '🎵 MÚSICA' : '🔇 MÚSICA';
    btnMusic.classList.toggle('muted', !audio.musicEnabled);
    pMus.textContent = audio.musicEnabled ? '🎵 MÚSICA: ACTIVADA' : '🔇 MÚSICA: SILENCIADA';
}
