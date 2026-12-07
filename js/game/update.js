/* =====================================================================
   9. BUCLE DE ACTUALIZACIÓN (JUGADOR, IA ENEMIGA, PROYECTILES, PORTAL)
   ===================================================================== */

import { state, Assets, DIFFICULTIES, LEVELS, ENEMY_SPECS, audio, canvas } from '../core/context.js';
import { isWall, canMoveTo, hasLineOfSight } from './collision.js';
import { fireWeapon, damageEnemy, damagePlayer, spawnImpactParticles } from './combat.js';
import {
    addEventMessage, showBanner, loadLevel, updateHUD, updateComboHUD, updateExtractionHUD
} from '../ui/hud.js';
import { triggerVictory } from '../ui/screens.js';

export function updateGame(dt) {
    state.time += dt;

    // Actualizar textura animada del portal (8 frames)
    const pFrame = Math.floor(state.time * 10) % Assets.portalFrames.length;
    Assets.wallTextures[6] = Assets.portalFrames[pFrame];

    if (state.mode === 'transition') {
        state.transitionTimer -= dt;
        if (state.transitionTimer <= 0) {
            if (state.levelIndex + 1 < LEVELS.length) {
                state.mode = 'playing';
                loadLevel(state.levelIndex + 1, true);
            } else {
                triggerVictory();
            }
        }
        return;
    }

    if (state.mode !== 'playing') return;

    const p = state.player;
    const diff = DIFFICULTIES[state.difficulty];

    // --- Controles de giro por teclado ---
    const rotSpeed = 2.45;
    if (state.keys['arrowleft'] || state.keys['q']) p.angle -= rotSpeed * dt;
    if (state.keys['arrowright'] || state.keys['e']) p.angle += rotSpeed * dt;

    // --- Movimiento y Strafing ---
    const moveSpeed = 3.9;
    let moveX = 0;
    let moveY = 0;
    const cosA = Math.cos(p.angle);
    const sinA = Math.sin(p.angle);

    if (state.keys['w'] || state.keys['arrowup']) {
        moveX += cosA;
        moveY += sinA;
    }
    if (state.keys['s'] || state.keys['arrowdown']) {
        moveX -= cosA;
        moveY -= sinA;
    }
    if (state.keys['a']) {
        moveX += sinA;
        moveY -= cosA;
    }
    if (state.keys['d']) {
        moveX -= sinA;
        moveY += cosA;
    }

    const moveLen = Math.hypot(moveX, moveY);
    if (moveLen > 0.01) {
        moveX = (moveX / moveLen) * moveSpeed * dt;
        moveY = (moveY / moveLen) * moveSpeed * dt;

        // Deslizamiento suave en ejes X e Y por separado
        if (canMoveTo(p.x + moveX, p.y, 0.26)) p.x += moveX;
        if (canMoveTo(p.x, p.y + moveY, 0.26)) p.y += moveY;

        p.bobPhase += dt * 11.5;
        p.bobAmount = Math.min(1, p.bobAmount + dt * 7);
    } else {
        p.bobAmount = Math.max(0, p.bobAmount - dt * 6);
    }

    // --- Disparo continuo si se mantiene ratón o espacio ---
    if (state.mouseDown || state.keys[' ']) {
        fireWeapon();
    }

    // --- Temporizadores del jugador ---
    p.fireTimer = Math.max(0, p.fireTimer - dt);
    p.recoil = Math.max(0, p.recoil - dt * 5.2);
    p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);
    p.switchAnim = Math.max(0, p.switchAnim - dt * 4.5);
    p.hitFlash = Math.max(0, p.hitFlash - dt * 1.4);
    p.pickupFlash = Math.max(0, p.pickupFlash - dt * 2.2);
    p.hitmarkerTimer = Math.max(0, p.hitmarkerTimer - dt);
    p.shootFaceTimer = Math.max(0, p.shootFaceTimer - dt);
    p.hurtFaceTimer = Math.max(0, p.hurtFaceTimer - dt);
    p.screenShake = Math.max(0, p.screenShake - dt * 1.8);

    // --- Combo / Frenesí C-137: la racha decae con el tiempo ---
    if (state.stats.comboTimer > 0) {
        state.stats.comboTimer -= dt;
        if (state.stats.comboTimer <= 0) {
            state.stats.comboTimer = 0;
            state.stats.comboCount = 0;
            state.stats.comboMultiplier = 1.0;
            updateHUD();
        }
        updateComboHUD();
    }

    // --- Bonus de Extracción Rápida: la cuenta atrás corre con el portal abierto ---
    if (state.extraction.active) {
        state.extraction.timer = Math.max(0, state.extraction.timer - dt);
        updateExtractionHUD();
    }

    // --- Comprobar entrada al Portal Verde de salida ---
    if (state.portalOpen) {
        const distToPortal = Math.hypot(p.x - state.portalPos.x, p.y - state.portalPos.y);
        if (distToPortal < 1.15) {
            // Bonus según lo que quede de la cuenta atrás (de +300 a +0)
            const ext = state.extraction;
            const bonus = ext.active ? Math.round(ext.bonusMax * ext.timer / ext.maxTime) : 0;
            ext.active = false;
            state.stats.extractionBonus = bonus;
            state.stats.score += 500 + bonus;
            if (bonus > 0) {
                addEventMessage(`¡Extracción rápida! +${bonus} pts`, 'alert');
            }
            audio.playPortalEnter();
            state.mode = 'transition';
            state.transitionTimer = 1.25;
            showBanner('SALTANDO DE DIMENSIÓN...', 1200);
            updateHUD();
            updateExtractionHUD();
            return;
        }
    }

    // --- Recolectables ---
    for (const item of state.pickups) {
        if (item.collected) continue;
        const d = Math.hypot(item.x - p.x, item.y - p.y);
        if (d < 0.62) {
            if (item.type === 'health') {
                if (p.health >= p.maxHealth) continue;
                p.health = Math.min(p.maxHealth, p.health + 25);
                addEventMessage('Recogiste Frasco de Fluido Curativo (+25 Salud)');
            } else if (item.type === 'ammo') {
                p.ammo.batteries += 4;
                p.ammo.portalFluid += 1;
                addEventMessage('¡Wubba Lubba Dub-Dub! Recogiste Batería de Microverso (+Munición)');
            } else if (item.type === 'mega') {
                p.health = Math.min(p.maxHealth, p.health + 15);
                p.ammo.batteries += 2;
                p.ammo.portalFluid += 2;
                state.stats.score += 300;
                addEventMessage('¡Semilla Mega absorbida! (+300 pts y energía)', 'alert');
            }
            item.collected = true;
            p.pickupFlash = 0.35;
            audio.playPickup();
            updateHUD();
        }
    }

    // --- Actualizar partículas 2D (chispas, salpicaduras y ondas de portal) ---
    const particleUnit = canvas.height / 270;
    for (let i = state.particles.length - 1; i >= 0; i--) {
        const pt = state.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
            state.particles.splice(i, 1);
            continue;
        }
        pt.vz += 320 * particleUnit * dt; // gravedad
        pt.x += pt.vx * dt;
        pt.y += (pt.vy + pt.vz) * dt;
    }

    // --- Actualizar rayos visuales ---
    for (let i = state.beams.length - 1; i >= 0; i--) {
        state.beams[i].life -= dt;
        if (state.beams[i].life <= 0) state.beams.splice(i, 1);
    }

    // --- Actualizar Proyectiles ---
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
        const pr = state.projectiles[i];
        pr.life -= dt;
        const nx = pr.x + pr.vx * dt;
        const ny = pr.y + pr.vy * dt;

        // Impacto con pared
        if (pr.life <= 0 || isWall(Math.floor(nx), Math.floor(ny))) {
            if (pr.fromPlayer && pr.splashRadius) {
                explodePortalOrb(pr);
            }
            state.projectiles.splice(i, 1);
            continue;
        }

        pr.x = nx;
        pr.y = ny;

        if (pr.fromPlayer) {
            // Colisión contra enemigos
            let hit = false;
            for (const e of state.enemies) {
                if (e.state === 'dead' || e.state === 'dying') continue;
                if (Math.hypot(e.x - pr.x, e.y - pr.y) < 0.52) {
                    damageEnemy(e, pr.damage);
                    state.stats.shotsHit++;
                    pr.hitCounted = true;
                    explodePortalOrb(pr, e.id);
                    hit = true;
                    break;
                }
            }
            if (hit) {
                state.projectiles.splice(i, 1);
            }
        } else {
            // Proyectil enemigo contra jugador
            if (Math.hypot(p.x - pr.x, p.y - pr.y) < 0.42) {
                damagePlayer(pr.damage);
                state.projectiles.splice(i, 1);
            }
        }
    }

    // --- IA de Enemigos ---
    for (const e of state.enemies) {
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        e.attackFlash = Math.max(0, e.attackFlash - dt);

        if (e.state === 'dead') continue;
        if (e.state === 'dying') {
            e.deathTimer -= dt;
            if (e.deathTimer <= 0) e.state = 'dead';
            continue;
        }

        const spec = ENEMY_SPECS[e.type];
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const dist = Math.hypot(dx, dy);
        const canSee = dist < 12.5 && hasLineOfSight(e.x, e.y, p.x, p.y);

        if (e.state === 'idle') {
            if (canSee || dist < 4.5) {
                e.alerted = true;
                e.state = 'chase';
            }
            continue;
        }

        e.animTime += dt * (spec.speed * 2.2);
        e.attackTimer -= dt;

        // Movimiento de persecución (evitando paredes y manteniendo distancia óptima si dispara)
        const desiredDist = spec.melee ? 0.65 : 3.2;
        if (!canSee || dist > desiredDist) {
            const spd = spec.speed * diff.enemySpeedMult * dt;
            let dirX = dx / (dist || 1);
            let dirY = dy / (dist || 1);

            // Repulsión suave entre enemigos para evitar que se apilen
            for (const other of state.enemies) {
                if (other === e || other.state === 'dead' || other.state === 'dying') continue;
                const odx = e.x - other.x;
                const ody = e.y - other.y;
                const od = Math.hypot(odx, ody);
                if (od > 0.01 && od < 0.7) {
                    dirX += (odx / od) * 0.6;
                    dirY += (ody / od) * 0.6;
                }
            }

            const dLen = Math.hypot(dirX, dirY) || 1;
            const stepX = (dirX / dLen) * spd;
            const stepY = (dirY / dLen) * spd;

            let moved = false;
            if (canMoveTo(e.x + stepX, e.y, 0.28)) { e.x += stepX; moved = true; }
            if (canMoveTo(e.x, e.y + stepY, 0.28)) { e.y += stepY; moved = true; }

            // Pequeño rodeo lateral si queda frenado en una esquina
            if (!moved) {
                const perpX = -stepY;
                const perpY = stepX;
                if (canMoveTo(e.x + perpX, e.y + perpY, 0.28)) {
                    e.x += perpX;
                    e.y += perpY;
                }
            }
        }

        // Ataque enemigo
        if (e.attackTimer <= 0 && canSee && dist <= spec.range) {
            e.attackTimer = spec.attackCooldown * (0.85 + Math.random() * 0.3);
            e.attackFlash = 0.28;
            const dmg = Math.round(spec.damage * diff.enemyDmgMult);

            if (spec.melee) {
                if (dist <= spec.range + 0.2) {
                    damagePlayer(dmg);
                }
            } else {
                // Disparar proyectil hacia el jugador con mínima imprecisión
                const aimAngle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.08;
                audio.playEnemyShoot();
                state.projectiles.push({
                    fromPlayer: false,
                    x: e.x + Math.cos(aimAngle) * 0.3,
                    y: e.y + Math.sin(aimAngle) * 0.3,
                    vx: Math.cos(aimAngle) * spec.projSpeed,
                    vy: Math.sin(aimAngle) * spec.projSpeed,
                    damage: dmg,
                    sprite: spec.projSprite,
                    life: 3.5
                });
            }
        }
    }
}

export function explodePortalOrb(pr, directHitId = -1) {
    audio.playPortalBlast();
    // Onda expansiva verde neón
    spawnImpactParticles(pr.x, pr.y, '#39ff14', 20, 170);
    let splashHit = false;
    for (const e of state.enemies) {
        if (e.id === directHitId || e.state === 'dead' || e.state === 'dying') continue;
        const d = Math.hypot(e.x - pr.x, e.y - pr.y);
        if (d < pr.splashRadius) {
            const dmg = Math.round(pr.splashDamage * (1 - d / pr.splashRadius));
            if (dmg > 4) {
                damageEnemy(e, dmg);
                splashHit = true;
            }
        }
    }

    // Auto-daño controlado: 40 % del splash si el jugador está a menos de 1,8
    // unidades de la explosión. Nunca es letal: deja al menos 1 HP.
    const pl = state.player;
    if (Math.hypot(pl.x - pr.x, pl.y - pr.y) < 1.8 && pl.health > 1) {
        damagePlayer(Math.min(Math.round(pr.splashDamage * 0.4), pl.health - 1));
    }

    // Precisión: el disparo de cañón cuenta como acertado si dañó a algún
    // enemigo por salpicadura, y solo una vez por proyectil (el impacto
    // directo ya lo contó en updateGame).
    if (splashHit && !pr.hitCounted) {
        state.stats.shotsHit++;
        pr.hitCounted = true;
    }
}
