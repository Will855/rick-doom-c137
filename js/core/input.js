/* =====================================================================
   15. EVENTOS DE ENTRADA (TECLADO, RATÓN, POINTER LOCK, TÁCTIL, RESIZE)
   ===================================================================== */

import { audio, WEAPONS, state, canvas, portalBgCanvas } from './context.js';
import { addEventMessage } from '../ui/hud.js';
import { selectWeapon, fireWeapon, nextWeaponWithAmmo } from '../game/combat.js';
import {
    startGame, pauseGame, resumeGame, returnToMenu,
    requestPointerLockSafe, syncAudioButtons
} from '../ui/screens.js';

export function handleResize() {
    const wrapper = document.getElementById('viewport-wrapper');
    canvas.width = Math.max(320, wrapper.clientWidth);
    canvas.height = Math.max(200, wrapper.clientHeight);
    portalBgCanvas.width = window.innerWidth;
    portalBgCanvas.height = window.innerHeight;
}

export function bindEvents() {
    window.addEventListener('resize', handleResize);
    window.addEventListener('blur', () => {
        state.keys = {};
        state.mouseDown = false;
    });

    // Pointer Lock listeners
    document.addEventListener('pointerlockchange', () => {
        state.pointerLocked = document.pointerLockElement === canvas;
    });

    // Click en lienzo -> activar Pointer Lock y disparar
    canvas.addEventListener('mousedown', (e) => {
        if (state.mode !== 'playing') return;
        audio.init();
        if (!state.pointerLocked) {
            requestPointerLockSafe();
        }
        if (e.button === 0) {
            state.mouseDown = true;
            fireWeapon();
        }
    });

    window.addEventListener('mouseup', (e) => {
        if (e.button === 0) state.mouseDown = false;
    });

    // Movimiento de ratón con Pointer Lock
    window.addEventListener('mousemove', (e) => {
        if (state.mode !== 'playing' || !state.pointerLocked) return;
        state.player.angle += e.movementX * 0.0024;
    });

    // Rueda del ratón para cambiar de arma
    window.addEventListener('wheel', (e) => {
        if (state.mode !== 'playing') return;
        const dir = e.deltaY > 0 ? 1 : -1;
        const next = (state.player.weaponIndex + dir + WEAPONS.length) % WEAPONS.length;
        selectWeapon(next);
    }, { passive: true });

    // Teclado
    window.addEventListener('keydown', (e) => {
        const k = e.key.toLowerCase();

        if (k === 'escape' || k === 'p') {
            if (state.mode === 'playing') {
                e.preventDefault();
                pauseGame();
            } else if (state.mode === 'paused') {
                e.preventDefault();
                resumeGame();
            }
            return;
        }

        if (state.mode !== 'playing') return;

        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
            e.preventDefault();
        }

        state.keys[k] = true;

        if (k === '1') selectWeapon(0);
        else if (k === '2') selectWeapon(1);
        else if (k === '3') selectWeapon(2);
        else if (k === 'm') {
            state.showMinimap = !state.showMinimap;
            addEventMessage(state.showMinimap ? 'Minimapa activado' : 'Minimapa oculto');
        }
    });

    window.addEventListener('keyup', (e) => {
        state.keys[e.key.toLowerCase()] = false;
    });

    // Selector de dificultad en menú inicio
    document.querySelectorAll('.diff-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            state.difficulty = btn.dataset.diff;
        });
    });

    // Botones de interfaz
    document.getElementById('btn-start-game').addEventListener('click', startGame);
    document.getElementById('btn-resume').addEventListener('click', resumeGame);
    document.getElementById('btn-pause').addEventListener('click', () => {
        if (state.mode === 'playing') pauseGame();
        else if (state.mode === 'paused') resumeGame();
    });
    document.getElementById('btn-pause-restart').addEventListener('click', startGame);
    document.getElementById('btn-pause-menu').addEventListener('click', returnToMenu);
    document.getElementById('btn-play-again').addEventListener('click', startGame);
    document.getElementById('btn-end-menu').addEventListener('click', returnToMenu);

    document.getElementById('btn-map').addEventListener('click', () => {
        state.showMinimap = !state.showMinimap;
    });

    const toggleSfx = () => {
        audio.init();
        audio.sfxEnabled = !audio.sfxEnabled;
        syncAudioButtons();
    };
    const toggleMusic = () => {
        audio.init();
        audio.musicEnabled = !audio.musicEnabled;
        if (audio.musicEnabled && state.mode === 'playing') audio.startMusic();
        syncAudioButtons();
    };

    document.getElementById('btn-audio').addEventListener('click', toggleSfx);
    document.getElementById('btn-pause-sfx').addEventListener('click', toggleSfx);
    document.getElementById('btn-music').addEventListener('click', toggleMusic);
    document.getElementById('btn-pause-music').addEventListener('click', toggleMusic);

    // Click directo en slots de arma del HUD
    document.querySelectorAll('.weapon-slot').forEach(el => {
        el.addEventListener('click', () => {
            if (state.mode === 'playing') selectWeapon(Number(el.dataset.w));
        });
    });

    // Activar controles táctiles automáticamente si hay soporte touch
    const isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    if (isTouchDevice) {
        document.getElementById('touch-controls').style.display = 'flex';
        document.querySelectorAll('.touch-btn[data-key]').forEach(btn => {
            const k = btn.dataset.key;
            const press = (ev) => { ev.preventDefault(); state.keys[k] = true; };
            const release = (ev) => { ev.preventDefault(); state.keys[k] = false; };
            btn.addEventListener('touchstart', press, { passive: false });
            btn.addEventListener('touchend', release, { passive: false });
            btn.addEventListener('touchcancel', release, { passive: false });
        });

        const tFire = document.getElementById('touch-fire');
        tFire.addEventListener('touchstart', (ev) => {
            ev.preventDefault();
            audio.init();
            state.mouseDown = true;
            fireWeapon();
        }, { passive: false });
        tFire.addEventListener('touchend', (ev) => {
            ev.preventDefault();
            state.mouseDown = false;
        }, { passive: false });

        document.getElementById('touch-weapon').addEventListener('touchstart', (ev) => {
            ev.preventDefault();
            // El ciclo táctil salta las armas sin munición
            const next = nextWeaponWithAmmo(state.player.weaponIndex, 1);
            if (next >= 0) selectWeapon(next);
        }, { passive: false });

        // Deslizar en el lienzo para girar la cámara en pantallas táctiles
        let lastTouchX = null;
        canvas.addEventListener('touchstart', (ev) => {
            if (ev.touches.length === 1) lastTouchX = ev.touches[0].clientX;
        }, { passive: true });
        canvas.addEventListener('touchmove', (ev) => {
            if (state.mode !== 'playing' || lastTouchX === null) return;
            const cx = ev.touches[0].clientX;
            state.player.angle += (cx - lastTouchX) * 0.008;
            lastTouchX = cx;
        }, { passive: true });
        canvas.addEventListener('touchend', () => { lastTouchX = null; });
    }
}
