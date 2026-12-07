/* =====================================================================
   11. RENDERIZADO DE VIEWMODEL DE ARMAS, RAYOS, CROSSHAIR Y MINIMAPA
   ===================================================================== */

import { state, WEAPONS, canvas, ctx } from '../core/context.js';

export function renderOverlay2D() {
    const w = canvas.width;
    const h = canvas.height;
    const p = state.player;
    const weapon = WEAPONS[p.weaponIndex];

    // 1. Rayos láser activos (desde cañón al centro)
    for (const b of state.beams) {
        const alpha = b.life / b.maxLife;
        ctx.save();
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.max(2, w * 0.005);
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + w * 0.03, h * 0.78);
        ctx.lineTo(w * 0.5 + b.offsetX, h * 0.5);
        ctx.stroke();

        // Núcleo blanco
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, w * 0.002);
        ctx.stroke();
        ctx.restore();
    }

    // 1b. Partículas 2D de impacto (chispas, salpicaduras y ondas de portal)
    if (state.particles.length) {
        ctx.save();
        for (const pt of state.particles) {
            ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife) * 0.9;
            ctx.fillStyle = pt.color;
            ctx.fillRect(pt.x - pt.size / 2, pt.y + pt.zOffset - pt.size / 2, pt.size, pt.size);
        }
        ctx.restore();
    }

    // 2. Viewmodel del Arma en Primera Persona
    drawWeaponViewmodel(w, h, p, weapon);

    // 3. Crosshair dinámico + Hitmarker
    const cx = w * 0.5;
    const cy = h * 0.5;
    const spreadPx = 7 + p.recoil * 12;

    ctx.save();
    ctx.strokeStyle = '#39ff14';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#39ff14';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(cx - spreadPx - 8, cy); ctx.lineTo(cx - spreadPx, cy);
    ctx.moveTo(cx + spreadPx, cy);     ctx.lineTo(cx + spreadPx + 8, cy);
    ctx.moveTo(cx, cy - spreadPx - 8); ctx.lineTo(cx, cy - spreadPx);
    ctx.moveTo(cx, cy + spreadPx);     ctx.lineTo(cx, cy + spreadPx + 8);
    ctx.stroke();

    // Punto central
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3);

    // Hitmarker diagonal al acertar, graduado según el golpe:
    //   normal -> cruz amarilla de 12 px
    //   crit   -> cruz naranja de 15 px (golpe fuerte o escopeta a quemarropa)
    //   kill   -> cruz roja de 18 px con halo blanco y anillo verde (baja confirmada)
    if (p.hitmarkerTimer > 0) {
        const kind = p.hitmarkerKind;
        const hm = kind === 'kill' ? 18 : kind === 'crit' ? 15 : 12;
        ctx.strokeStyle = kind === 'kill' ? '#ff2e55' : kind === 'crit' ? '#ff8800' : '#ffea00';
        ctx.lineWidth = kind === 'kill' ? 4 : kind === 'crit' ? 3.5 : 3;
        ctx.shadowColor = kind === 'kill' ? '#39ff14' : '#ff3855';
        ctx.shadowBlur = kind === 'kill' ? 16 : 10;
        ctx.beginPath();
        ctx.moveTo(cx - hm, cy - hm); ctx.lineTo(cx - 4, cy - 4);
        ctx.moveTo(cx + hm, cy - hm); ctx.lineTo(cx + 4, cy - 4);
        ctx.moveTo(cx - hm, cy + hm); ctx.lineTo(cx - 4, cy + 4);
        ctx.moveTo(cx + hm, cy + hm); ctx.lineTo(cx + 4, cy + 4);
        ctx.stroke();

        if (kind === 'kill') {
            // Núcleo blanco de la cruz
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Anillo verde que se abre durante la confirmación
            const ring = 12 + (0.24 - p.hitmarkerTimer) * 70;
            ctx.strokeStyle = 'rgba(57, 255, 20, 0.85)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, ring, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
    ctx.restore();

    // 4. Destello rojo de daño en bordes
    if (p.hitFlash > 0) {
        const grad = ctx.createRadialGradient(cx, cy, h * 0.25, cx, cy, Math.max(w, h) * 0.72);
        grad.addColorStop(0, 'rgba(255, 0, 30, 0)');
        grad.addColorStop(1, `rgba(255, 10, 45, ${Math.min(0.7, p.hitFlash * 1.4)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
    }

    // 5. Destello verde suave al recoger objetos
    if (p.pickupFlash > 0) {
        ctx.fillStyle = `rgba(57, 255, 20, ${p.pickupFlash * 0.25})`;
        ctx.fillRect(0, 0, w, h);
    }

    // 6. Efecto de teletransporte por Portal Verde entre dimensiones
    if (state.mode === 'transition') {
        const progress = 1 - state.transitionTimer / 1.25;
        drawPortalTeleportEffect(w, h, progress);
    }

    // 7. Minimapa en esquina superior derecha
    if (state.showMinimap && state.mode !== 'menu') {
        drawMinimap(w, h);
    }
}

export function drawWeaponViewmodel(w, h, p, weapon) {
    const scale = Math.min(w, h) / 480;
    const bobX = Math.cos(p.bobPhase) * 14 * p.bobAmount * scale;
    const bobY = Math.abs(Math.sin(p.bobPhase)) * 12 * p.bobAmount * scale;
    const recoilY = p.recoil * 34 * scale;
    const switchDrop = p.switchAnim * 130 * scale;

    const baseX = w * 0.5 + bobX;
    const baseY = h + 12 * scale + bobY + recoilY + switchDrop;

    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.scale(scale, scale);

    // Destello de disparo (Muzzle Flash)
    if (p.muzzleFlash > 0) {
        const flashY = weapon.id === 0 ? -158 : weapon.id === 1 ? -152 : -168;
        const grad = ctx.createRadialGradient(0, flashY, 5, 0, flashY, 72);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, weapon.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, flashY, 72, 0, Math.PI * 2);
        ctx.fill();
    }

    // Mano y manga de bata blanca de Rick
    ctx.fillStyle = '#e8f1f5';
    ctx.fillRect(-34, -46, 68, 60);
    ctx.fillStyle = '#f2c6a0';
    ctx.beginPath();
    ctx.ellipse(0, -52, 26, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    if (weapon.id === 0) {
        // [1] PISTOLA LÁSER DE RICK (Estética sci-fi metálica con bulbo cian/verde)
        ctx.fillStyle = '#4a5a66';
        ctx.fillRect(-18, -148, 36, 98);
        ctx.fillStyle = '#738999';
        ctx.fillRect(-12, -146, 14, 92);

        // Anillos aceleradores
        ctx.fillStyle = '#1f2830';
        ctx.fillRect(-24, -138, 48, 9);
        ctx.fillRect(-22, -118, 44, 9);

        // Cámara de plasma verde/cian brillante
        ctx.fillStyle = '#092421';
        ctx.fillRect(-13, -102, 26, 36);
        ctx.fillStyle = '#00ffd5';
        ctx.shadowColor = '#39ff14';
        ctx.shadowBlur = 12;
        ctx.fillRect(-9, -98, 18, 28);
        ctx.shadowBlur = 0;

        // Punta del cañón
        ctx.fillStyle = '#39ff14';
        ctx.beginPath();
        ctx.arc(0, -152, 10, 0, Math.PI * 2);
        ctx.fill();
    } else if (weapon.id === 1) {
        // [2] ESCOPETA DE MATERIA OSCURA (Doble cañón ancho con energía morada)
        ctx.fillStyle = '#2a2233';
        ctx.fillRect(-44, -142, 88, 92);

        // Doble cañón pesado
        ctx.fillStyle = '#4c3d5e';
        ctx.fillRect(-38, -155, 30, 88);
        ctx.fillRect(8, -155, 30, 88);

        // Bocas incandescentes
        ctx.fillStyle = '#0f0617';
        ctx.fillRect(-32, -152, 18, 10);
        ctx.fillRect(14, -152, 18, 10);

        // Núcleo de materia oscura pulsante
        const pulse = 0.75 + Math.sin(state.time * 12) * 0.25;
        ctx.fillStyle = `rgba(217, 56, 255, ${pulse})`;
        ctx.shadowColor = '#d938ff';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(0, -96, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#39ff14';
        ctx.beginPath();
        ctx.arc(0, -96, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    } else {
        // [3] CAÑÓN DE PORTAL INESTABLE (Estilo pistola de portales sobredimensionada con cúpula verde)
        ctx.fillStyle = '#c8d6df';
        ctx.fillRect(-38, -135, 76, 86);
        ctx.fillStyle = '#92a5b2';
        ctx.fillRect(-38, -80, 76, 30);

        // 3 emisores frontales clásicos de la pistola de portales
        ctx.fillStyle = '#142916';
        ctx.fillRect(-36, -152, 72, 22);
        ctx.fillStyle = '#39ff14';
        ctx.shadowColor = '#39ff14';
        ctx.shadowBlur = 14;
        [-22, 0, 22].forEach(ex => {
            ctx.beginPath();
            ctx.arc(ex, -141, 7, 0, Math.PI * 2);
            ctx.fill();
        });

        // Cúpula superior de Fluido de Portal burbujeante
        const grad = ctx.createRadialGradient(0, -104, 4, 0, -104, 28);
        grad.addColorStop(0, '#eeff88');
        grad.addColorStop(0.6, '#39ff14');
        grad.addColorStop(1, '#085c0e');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, -102, 25, 0, Math.PI * 2);
        ctx.fill();

        // Pantalla digital "C-137" en la parte trasera
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#071409';
        ctx.fillRect(-26, -72, 52, 20);
        ctx.fillStyle = '#39ff14';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('C-137', 0, -57);
    }

    ctx.restore();
}

export function drawPortalTeleportEffect(w, h, progress) {
    ctx.save();
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.hypot(cx, cy);
    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, maxR * (0.2 + progress * 1.1));
    grad.addColorStop(0, '#f0ff80');
    grad.addColorStop(0.4, '#39ff14');
    grad.addColorStop(0.8, '#0b7013');
    grad.addColorStop(1, 'rgba(0, 20, 5, 0.95)');
    ctx.globalAlpha = Math.min(1, progress * 1.4);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Remolinos giratorios
    ctx.strokeStyle = '#d9ff4d';
    ctx.lineWidth = 6;
    for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        const a0 = state.time * 8 + (i * Math.PI * 2) / 6;
        for (let r = 10; r < maxR; r += 16) {
            const a = a0 + r * 0.015;
            const px = cx + Math.cos(a) * r;
            const py = cy + Math.sin(a) * r;
            if (r === 10) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.stroke();
    }
    ctx.restore();
}

export function drawMinimap(w, h) {
    const tile = Math.max(5, Math.min(9, Math.floor(Math.min(w, h) * 0.016)));
    const mapPxW = state.mapW * tile;
    const mapPxH = state.mapH * tile;
    const pad = 12;
    const ox = w - mapPxW - pad;
    const oy = 54;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 12, 10, 0.8)';
    ctx.strokeStyle = '#39ff14';
    ctx.lineWidth = 2;
    ctx.fillRect(ox - 4, oy - 4, mapPxW + 8, mapPxH + 8);
    ctx.strokeRect(ox - 4, oy - 4, mapPxW + 8, mapPxH + 8);

    // Paredes
    for (let y = 0; y < state.mapH; y++) {
        for (let x = 0; x < state.mapW; x++) {
            const cell = state.map[y][x];
            if (cell === 0) continue;
            if (cell === 6) {
                // Portal abierto parpadeante
                ctx.fillStyle = Math.floor(state.time * 6) % 2 === 0 ? '#39ff14' : '#f0ff66';
            } else if (cell === 5) {
                ctx.fillStyle = '#ff3855';
            } else {
                ctx.fillStyle = '#2d4d3e';
            }
            ctx.fillRect(ox + x * tile, oy + y * tile, tile - 0.5, tile - 0.5);
        }
    }

    // Recolectables (cian/verde)
    for (const item of state.pickups) {
        if (item.collected) continue;
        ctx.fillStyle = item.type === 'health' ? '#39ff14' : '#00f2ff';
        ctx.fillRect(ox + item.x * tile - 1.5, oy + item.y * tile - 1.5, 3, 3);
    }

    // Enemigos vivos (puntos rojos)
    for (const e of state.enemies) {
        if (e.state === 'dead' || e.state === 'dying') continue;
        ctx.fillStyle = e.type === 'cronenberg' ? '#ff9900' : '#ff2a4b';
        ctx.beginPath();
        ctx.arc(ox + e.x * tile, oy + e.y * tile, e.type === 'cronenberg' ? 3.2 : 2.3, 0, Math.PI * 2);
        ctx.fill();
    }

    // Jugador y cono de visión
    const px = ox + state.player.x * tile;
    const py = oy + state.player.y * tile;

    ctx.fillStyle = 'rgba(57, 255, 20, 0.28)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, tile * 2.6, state.player.angle - 0.55, state.player.angle + 0.55);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}
