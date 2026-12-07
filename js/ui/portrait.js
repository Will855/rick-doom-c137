/* =====================================================================
   12. RETRATO ANIMADO DE RICK SÁNCHEZ EN EL HUD
   ===================================================================== */

import { state, rickCtx } from '../core/context.js';

export function renderRickPortrait() {
    const g = rickCtx;
    const p = state.player;
    g.clearRect(0, 0, 64, 64);

    // Euforia por combo: a partir de x2.0 Rick sonríe con los ojos brillantes
    const frenzied = p.health > 0 && state.stats.comboMultiplier >= 2.0;

    // Fondo radial
    g.fillStyle = p.hurtFaceTimer > 0 ? '#4d0c19' : frenzied ? '#145c1f' : '#0d2419';
    g.fillRect(0, 0, 64, 64);

    // Cuello y bata de laboratorio
    g.fillStyle = '#e6f0f5';
    g.fillRect(10, 48, 44, 16);
    g.fillStyle = '#73d7ff'; // camiseta celeste interior
    g.fillRect(23, 48, 18, 16);
    g.fillStyle = '#d4b59e'; // cuello
    g.fillRect(27, 43, 10, 8);

    // Pelo puntiagudo celeste icónico de Rick
    g.fillStyle = '#8ce0ff';
    g.beginPath();
    g.moveTo(14, 34);
    g.lineTo(5, 24);  g.lineTo(14, 21);
    g.lineTo(7, 11);  g.lineTo(19, 13);
    g.lineTo(22, 2);  g.lineTo(31, 10);
    g.lineTo(38, 1);  g.lineTo(42, 12);
    g.lineTo(55, 9);  g.lineTo(48, 20);
    g.lineTo(58, 25); g.lineTo(49, 34);
    g.closePath();
    g.fill();
    g.strokeStyle = '#1b5066';
    g.lineWidth = 1.5;
    g.stroke();

    // Cabeza alargada
    g.fillStyle = '#e5c6b0';
    g.beginPath();
    g.ellipse(32, 30, 14, 17, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#3d2a20';
    g.lineWidth = 1.5;
    g.stroke();

    // Heridas / rasguños según salud
    if (p.health < 65) {
        g.strokeStyle = '#b31b37';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(21, 34); g.lineTo(26, 37);
        g.stroke();
    }
    if (p.health < 35) {
        g.fillStyle = 'rgba(170, 20, 45, 0.7)';
        g.fillRect(38, 20, 4, 6);
        g.fillStyle = '#ffffff';
        g.fillRect(36, 34, 7, 3); // tirita
    }

    // Uniceja celeste de Rick
    g.fillStyle = '#73d7ff';
    g.fillRect(21, 20, 22, 3.5);

    // Ojos expresivos
    const lookX = Math.sin(state.time * 1.4) > 0.5 ? 1.5 : Math.sin(state.time * 1.4) < -0.5 ? -1.5 : 0;
    if (p.health <= 0) {
        // Ojos en X (muerto)
        g.strokeStyle = '#000';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(23, 24); g.lineTo(29, 30); g.moveTo(29, 24); g.lineTo(23, 30);
        g.moveTo(35, 24); g.lineTo(41, 30); g.moveTo(41, 24); g.lineTo(35, 30);
        g.stroke();
    } else if (p.hurtFaceTimer > 0) {
        // Mueca de dolor (ojos apretados > <)
        g.strokeStyle = '#000';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(22, 24); g.lineTo(28, 27); g.lineTo(22, 30);
        g.moveTo(42, 24); g.lineTo(36, 27); g.lineTo(42, 30);
        g.stroke();
    } else if (frenzied) {
        // Ojos de euforia: pupilas dilatadas con brillo verde
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(26, 27, 4.8, 0, Math.PI * 2);
        g.arc(38, 27, 4.8, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#222';
        g.lineWidth = 1;
        g.stroke();

        g.fillStyle = '#000';
        g.beginPath();
        g.arc(26, 27, 3.1, 0, Math.PI * 2);
        g.arc(38, 27, 3.1, 0, Math.PI * 2);
        g.fill();

        g.fillStyle = '#39ff14';
        g.fillRect(24.5 + lookX * 0.5, 25, 1.6, 1.6);
        g.fillRect(36.5 + lookX * 0.5, 25, 1.6, 1.6);
    } else {
        // Ojos blancos con pupilas estilo Rick & Morty
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(26, 27, 4.3, 0, Math.PI * 2);
        g.arc(38, 27, 4.3, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#222';
        g.lineWidth = 1;
        g.stroke();

        // Pupilas oscuras (se mueven)
        g.fillStyle = '#000';
        g.fillRect(25 + lookX, 26, 2, 2);
        g.fillRect(37 + lookX, 26, 2, 2);
    }

    // Nariz
    g.strokeStyle = '#705141';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(32, 29); g.lineTo(30, 34); g.lineTo(33, 34);
    g.stroke();

    // Boca (sonrisa al disparar, grito al recibir daño, gesto cínico normal)
    if (p.hurtFaceTimer > 0) {
        g.fillStyle = '#380912';
        g.fillRect(26, 37, 12, 6);
        g.fillStyle = '#fff';
        g.fillRect(27, 37, 10, 2);
    } else if (p.shootFaceTimer > 0 || frenzied) {
        // Sonrisa maníaca (al disparar o en pleno frenesí)
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(32, 37, 6.5, 0, Math.PI);
        g.fill();
        g.strokeStyle = '#000';
        g.lineWidth = 1.2;
        g.stroke();
    } else {
        g.strokeStyle = '#261812';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(26, 39);
        g.lineTo(38, 38);
        g.stroke();
    }

    // Baba verde característica en el labio
    g.fillStyle = '#62ff33';
    g.beginPath();
    g.arc(36, 41, 2.2, 0, Math.PI * 2);
    g.fill();
    g.fillRect(35, 41, 2, 3.5);
}
