/* =====================================================================
   13. FONDO ANIMADO DEL PORTAL VERDE EN LA PANTALLA DE INICIO
   ===================================================================== */

import { portalBgCanvas, portalBgCtx, startScreen } from '../core/context.js';

export function renderMenuPortalBg(t) {
    if (startScreen.classList.contains('hidden')) return;
    const w = portalBgCanvas.width;
    const h = portalBgCanvas.height;
    const g = portalBgCtx;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.hypot(cx, cy);

    const grad = g.createRadialGradient(cx, cy, 10, cx, cy, maxR * 0.9);
    grad.addColorStop(0, '#e3ff73');
    grad.addColorStop(0.28, '#39ff14');
    grad.addColorStop(0.65, '#094f11');
    grad.addColorStop(1, '#020b04');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // Espirales giratorias
    for (let arm = 0; arm < 7; arm++) {
        g.strokeStyle = arm % 2 === 0 ? 'rgba(220, 255, 80, 0.55)' : 'rgba(4, 35, 8, 0.65)';
        g.lineWidth = arm % 2 === 0 ? 12 : 16;
        g.beginPath();
        const a0 = t * 1.15 + (arm * Math.PI * 2) / 7;
        for (let r = 6; r < maxR; r += 18) {
            const a = a0 + r * 0.0085;
            const px = cx + Math.cos(a) * r;
            const py = cy + Math.sin(a) * r;
            if (r === 6) g.moveTo(px, py);
            else g.lineTo(px, py);
        }
        g.stroke();
    }
}
