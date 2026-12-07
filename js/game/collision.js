/* =====================================================================
   7. COLISIONES, LÍNEA DE VISIÓN Y FÍSICA DE MOVIMIENTO
   ===================================================================== */

import { state } from '../core/context.js';

export function isWall(gx, gy) {
    if (gx < 0 || gy < 0 || gx >= state.mapW || gy >= state.mapH) return true;
    return state.map[gy][gx] > 0;
}

export function canMoveTo(nx, ny, radius = 0.24) {
    return !(
        isWall(Math.floor(nx - radius), Math.floor(ny - radius)) ||
        isWall(Math.floor(nx + radius), Math.floor(ny - radius)) ||
        isWall(Math.floor(nx - radius), Math.floor(ny + radius)) ||
        isWall(Math.floor(nx + radius), Math.floor(ny + radius))
    );
}

// Comprueba línea de visión libre de paredes entre dos puntos
export function hasLineOfSight(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.ceil(dist * 6);
    if (steps <= 1) return true;
    for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const cx = x1 + dx * t;
        const cy = y1 + dy * t;
        if (isWall(Math.floor(cx), Math.floor(cy))) return false;
    }
    return true;
}

// Raycast 2D simple para distancia a pared desde un ángulo
export function castWallRay(ox, oy, angle, maxDist = 20) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let mapX = Math.floor(ox);
    let mapY = Math.floor(oy);

    const deltaDistX = Math.abs(1 / (dx || 1e-6));
    const deltaDistY = Math.abs(1 / (dy || 1e-6));

    let stepX, stepY, sideDistX, sideDistY;
    if (dx < 0) {
        stepX = -1;
        sideDistX = (ox - mapX) * deltaDistX;
    } else {
        stepX = 1;
        sideDistX = (mapX + 1.0 - ox) * deltaDistX;
    }
    if (dy < 0) {
        stepY = -1;
        sideDistY = (oy - mapY) * deltaDistY;
    } else {
        stepY = 1;
        sideDistY = (mapY + 1.0 - oy) * deltaDistY;
    }

    let dist = 0;
    while (dist < maxDist) {
        if (sideDistX < sideDistY) {
            dist = sideDistX;
            sideDistX += deltaDistX;
            mapX += stepX;
        } else {
            dist = sideDistY;
            sideDistY += deltaDistY;
            mapY += stepY;
        }
        if (isWall(mapX, mapY)) return dist;
    }
    return maxDist;
}
