/* =====================================================================
   10. MOTOR DE RAYCASTING DDA 2.5D + Z-BUFFER + SPRITES (60 FPS)
   ===================================================================== */

import {
    state, LEVELS, ENEMY_SPECS, Assets, TEX_SIZE,
    canvas, ctx, RENDER_W, RENDER_H, fbCanvas, fbCtx, fbImage, fbPixels, zBuffer
} from '../core/context.js';

export function render3DWorld() {
    const lvl = LEVELS[state.levelIndex];
    const p = state.player;
    const halfH = RENDER_H >> 1;

    const dirX = Math.cos(p.angle);
    const dirY = Math.sin(p.angle);
    const fovPlane = 0.66;
    const planeX = -dirY * fovPlane;
    const planeY = dirX * fovPlane;

    const [cR, cG, cB] = lvl.ceilingColor;
    const [fR, fG, fB] = lvl.floorColor;
    const [fogR, fogG, fogB] = lvl.fogColor;

    // --- 1. Suelo y techo con sombreado suave por distancia (niebla sci-fi) ---
    for (let y = 0; y < RENDER_H; y++) {
        const isCeiling = y < halfH;
        const distFactor = Math.abs(y - halfH) / halfH; // 0 en horizonte, 1 en bordes
        const shade = Math.min(1, Math.pow(distFactor, 0.72) * 1.15);

        const r = (fogR + ((isCeiling ? cR : fR) - fogR) * shade) | 0;
        const g = (fogG + ((isCeiling ? cG : fG) - fogG) * shade) | 0;
        const b = (fogB + ((isCeiling ? cB : fB) - fogB) * shade) | 0;

        let idx = y * RENDER_W * 4;
        for (let x = 0; x < RENDER_W; x++) {
            fbPixels[idx]     = r;
            fbPixels[idx + 1] = g;
            fbPixels[idx + 2] = b;
            fbPixels[idx + 3] = 255;
            idx += 4;
        }
    }

    // --- 2. Raycasting DDA por columna ---
    for (let x = 0; x < RENDER_W; x++) {
        const cameraX = (2 * x) / RENDER_W - 1;
        const rayDirX = dirX + planeX * cameraX;
        const rayDirY = dirY + planeY * cameraX;

        let mapX = Math.floor(p.x);
        let mapY = Math.floor(p.y);

        const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
        const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);

        let stepX, stepY, sideDistX, sideDistY;
        if (rayDirX < 0) {
            stepX = -1;
            sideDistX = (p.x - mapX) * deltaDistX;
        } else {
            stepX = 1;
            sideDistX = (mapX + 1.0 - p.x) * deltaDistX;
        }
        if (rayDirY < 0) {
            stepY = -1;
            sideDistY = (p.y - mapY) * deltaDistY;
        } else {
            stepY = 1;
            sideDistY = (mapY + 1.0 - p.y) * deltaDistY;
        }

        let hit = 0;
        let side = 0;
        let steps = 0;
        while (hit === 0 && steps < 48) {
            if (sideDistX < sideDistY) {
                sideDistX += deltaDistX;
                mapX += stepX;
                side = 0;
            } else {
                sideDistY += deltaDistY;
                mapY += stepY;
                side = 1;
            }
            if (mapX < 0 || mapY < 0 || mapX >= state.mapW || mapY >= state.mapH) {
                hit = 1;
                break;
            }
            if (state.map[mapY][mapX] > 0) {
                hit = state.map[mapY][mapX];
            }
            steps++;
        }

        const perpWallDist = Math.max(0.08, side === 0 ? (sideDistX - deltaDistX) : (sideDistY - deltaDistY));
        zBuffer[x] = perpWallDist;

        const lineHeight = Math.floor(RENDER_H / perpWallDist);
        let drawStart = Math.floor(-lineHeight / 2 + halfH);
        let drawEnd = Math.floor(lineHeight / 2 + halfH);
        if (drawStart < 0) drawStart = 0;
        if (drawEnd >= RENDER_H) drawEnd = RENDER_H - 1;

        // Coordenada X en la textura
        let wallX = side === 0 ? (p.y + perpWallDist * rayDirY) : (p.x + perpWallDist * rayDirX);
        wallX -= Math.floor(wallX);

        let texX = Math.floor(wallX * TEX_SIZE);
        if (side === 0 && rayDirX > 0) texX = TEX_SIZE - texX - 1;
        if (side === 1 && rayDirY < 0) texX = TEX_SIZE - texX - 1;
        texX = Math.max(0, Math.min(TEX_SIZE - 1, texX));

        const tex = Assets.wallTextures[hit] || Assets.wallTextures[1];
        const texData = tex.data;

        // Factor de sombreado lateral + niebla por distancia (el portal brilla en la oscuridad)
        const isPortal = hit === 6;
        const fogFactor = isPortal ? 1.0 : Math.max(0.14, 1 - perpWallDist / 13.5);
        const sideShade = (side === 1 && !isPortal) ? 0.72 : 1.0;
        const light = fogFactor * sideShade;

        const stepTex = TEX_SIZE / lineHeight;
        let texPos = (drawStart - halfH + lineHeight / 2) * stepTex;

        for (let y = drawStart; y <= drawEnd; y++) {
            const texY = Math.floor(texPos) & (TEX_SIZE - 1);
            texPos += stepTex;
            const tIdx = (texY * TEX_SIZE + texX) * 4;
            const pIdx = (y * RENDER_W + x) * 4;

            fbPixels[pIdx]     = (texData[tIdx]     * light + fogR * (1 - fogFactor)) | 0;
            fbPixels[pIdx + 1] = (texData[tIdx + 1] * light + fogG * (1 - fogFactor)) | 0;
            fbPixels[pIdx + 2] = (texData[tIdx + 2] * light + fogB * (1 - fogFactor)) | 0;
            fbPixels[pIdx + 3] = 255;
        }
    }

    // --- 3. Recolectar y ordenar Sprites (Enemigos, Proyectiles, Recolectables) ---
    const renderList = [];

    for (const e of state.enemies) {
        const spec = ENEMY_SPECS[e.type];
        let spriteKey;
        if (e.state === 'dead') {
            spriteKey = `${e.type}_die2`;
        } else if (e.state === 'dying') {
            spriteKey = e.deathTimer > 0.22 ? `${e.type}_die1` : `${e.type}_die2`;
        } else if (e.attackFlash > 0) {
            spriteKey = `${e.type}_attack`;
        } else {
            spriteKey = Math.floor(e.animTime) % 2 === 0 ? `${e.type}_walk1` : `${e.type}_walk2`;
        }

        renderList.push({
            x: e.x,
            y: e.y,
            distSq: (e.x - p.x) ** 2 + (e.y - p.y) ** 2,
            sprite: Assets.sprites[spriteKey],
            scale: spec.scale,
            vMove: e.state === 'dead' ? 20 : 0,
            hitFlash: e.hitFlash > 0,
            emissive: false
        });
    }

    for (const item of state.pickups) {
        if (item.collected) continue;
        const bob = Math.sin(state.time * 4.5 + item.bobOffset) * 14;
        renderList.push({
            x: item.x,
            y: item.y,
            distSq: (item.x - p.x) ** 2 + (item.y - p.y) ** 2,
            sprite: Assets.sprites['pickup_' + item.type],
            scale: 0.55,
            vMove: 58 + bob,
            hitFlash: false,
            emissive: true
        });
    }

    for (const pr of state.projectiles) {
        renderList.push({
            x: pr.x,
            y: pr.y,
            distSq: (pr.x - p.x) ** 2 + (pr.y - p.y) ** 2,
            sprite: Assets.sprites[pr.sprite],
            scale: pr.fromPlayer ? 0.52 : 0.36,
            vMove: 8,
            hitFlash: false,
            emissive: true
        });
    }

    // Ordenar de más lejano a más cercano (algoritmo del pintor)
    renderList.sort((a, b) => b.distSq - a.distSq);

    // Proyectar cada sprite con Z-buffer
    const invDet = 1.0 / (planeX * dirY - dirX * planeY);

    for (const sp of renderList) {
        if (!sp.sprite) continue;
        const sx = sp.x - p.x;
        const sy = sp.y - p.y;

        const transformX = invDet * (dirY * sx - dirX * sy);
        const transformY = invDet * (-planeY * sx + planeX * sy);
        if (transformY <= 0.12) continue;

        const screenX = Math.floor((RENDER_W / 2) * (1 + transformX / transformY));
        const vMoveScreen = Math.floor(sp.vMove / transformY);

        const spriteH = Math.abs(Math.floor((RENDER_H / transformY) * sp.scale));
        const spriteW = spriteH;

        let drawStartY = Math.floor(-spriteH / 2 + halfH + vMoveScreen);
        let drawEndY = Math.floor(spriteH / 2 + halfH + vMoveScreen);
        const clampStartY = Math.max(0, drawStartY);
        const clampEndY = Math.min(RENDER_H - 1, drawEndY);

        let drawStartX = Math.floor(-spriteW / 2 + screenX);
        let drawEndX = Math.floor(spriteW / 2 + screenX);
        const clampStartX = Math.max(0, drawStartX);
        const clampEndX = Math.min(RENDER_W - 1, drawEndX);

        const sW = sp.sprite.width;
        const sH = sp.sprite.height;
        const sData = sp.sprite.data;
        const fog = sp.emissive ? 1.0 : Math.max(0.18, 1 - transformY / 13.5);

        for (let stripe = clampStartX; stripe <= clampEndX; stripe++) {
            if (transformY >= zBuffer[stripe]) continue;
            const texX = Math.floor(((stripe - drawStartX) * sW) / spriteW);
            if (texX < 0 || texX >= sW) continue;

            for (let y = clampStartY; y <= clampEndY; y++) {
                const texY = Math.floor(((y - drawStartY) * sH) / spriteH);
                if (texY < 0 || texY >= sH) continue;
                const sIdx = (texY * sW + texX) * 4;
                if (sData[sIdx + 3] < 80) continue; // transparencia

                const pIdx = (y * RENDER_W + stripe) * 4;
                if (sp.hitFlash) {
                    // Destello blanco brillante al recibir daño
                    fbPixels[pIdx]     = 255;
                    fbPixels[pIdx + 1] = 255;
                    fbPixels[pIdx + 2] = 255;
                } else {
                    fbPixels[pIdx]     = (sData[sIdx]     * fog + fogR * (1 - fog)) | 0;
                    fbPixels[pIdx + 1] = (sData[sIdx + 1] * fog + fogG * (1 - fog)) | 0;
                    fbPixels[pIdx + 2] = (sData[sIdx + 2] * fog + fogB * (1 - fog)) | 0;
                }
                fbPixels[pIdx + 3] = 255;
            }
        }
    }

    // Volcar framebuffer al canvas visible con escalado nítido
    fbCtx.putImageData(fbImage, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const shakeX = state.player.screenShake > 0 ? (Math.random() - 0.5) * 12 * state.player.screenShake : 0;
    const shakeY = state.player.screenShake > 0 ? (Math.random() - 0.5) * 12 * state.player.screenShake : 0;
    ctx.drawImage(fbCanvas, shakeX, shakeY, canvas.width, canvas.height);
}
