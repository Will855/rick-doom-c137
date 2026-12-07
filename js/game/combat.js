/* =====================================================================
   8. SISTEMA DE DISPARO, ARMAS Y DAÑO A ENEMIGOS
   ===================================================================== */

import { state, WEAPONS, ENEMY_SPECS, audio } from '../core/context.js';
import { castWallRay } from './collision.js';
import { addEventMessage, showBanner, updateHUD } from '../ui/hud.js';
import { triggerGameOver } from '../ui/screens.js';

export function selectWeapon(idx) {
    if (idx < 0 || idx >= WEAPONS.length) return;
    if (state.player.weaponIndex === idx) return;
    state.player.weaponIndex = idx;
    state.player.switchAnim = 1.0;
    audio.playWeaponSwitch();
    addEventMessage(`Arma equipada: ${WEAPONS[idx].name}`);
    updateHUD();
}

export function fireWeapon() {
    const p = state.player;
    if (p.fireTimer > 0) return;

    const w = WEAPONS[p.weaponIndex];
    if (w.ammoType !== 'infinite') {
        if (p.ammo[w.ammoType] <= 0) {
            addEventMessage(`¡Sin munición para ${w.name}! Cambiando a Pistola Láser`, 'danger');
            selectWeapon(0);
            return;
        }
        p.ammo[w.ammoType]--;
    }

    p.fireTimer = w.cooldown;
    p.recoil = 1.0;
    p.muzzleFlash = 0.11;
    p.shootFaceTimer = 0.35;
    state.stats.shotsFired++;

    // Alertar enemigos cercanos por el ruido del disparo
    state.enemies.forEach(e => {
        if (e.state === 'idle' && Math.hypot(e.x - p.x, e.y - p.y) < 7.5) {
            e.alerted = true;
            e.state = 'chase';
        }
    });

    if (w.id === 0) {
        // Pistola Láser de Rick (Hitscan)
        audio.playLaser();
        performHitscan(w.damage, w.spread, w.beamColor);
    } else if (w.id === 1) {
        // Escopeta de Materia Oscura (5 perdigones)
        audio.playShotgun();
        p.screenShake = 0.22;
        let anyHit = false;
        for (let i = 0; i < w.pellets; i++) {
            const offset = (i - (w.pellets - 1) / 2) * (w.spread / 2) + (Math.random() - 0.5) * 0.03;
            if (performHitscan(w.damage, 0, w.beamColor, offset)) anyHit = true;
        }
        if (anyHit) {
            p.hitmarkerTimer = 0.18;
            audio.playHitmarker();
        }
    } else if (w.id === 2) {
        // Cañón de Portal Inestable (Proyectil físico explosivo)
        audio.playPortalCannon();
        p.screenShake = 0.25;
        state.projectiles.push({
            fromPlayer: true,
            x: p.x + Math.cos(p.angle) * 0.35,
            y: p.y + Math.sin(p.angle) * 0.35,
            vx: Math.cos(p.angle) * 11.5,
            vy: Math.sin(p.angle) * 11.5,
            damage: w.damage,
            splashRadius: w.splashRadius,
            splashDamage: w.splashDamage,
            sprite: 'proj_portal',
            life: 3.0
        });
    }

    updateHUD();
}

export function performHitscan(damage, randomSpread, beamColor, fixedAngleOffset = 0) {
    const p = state.player;
    const spread = fixedAngleOffset + (Math.random() - 0.5) * randomSpread;
    const rayAngle = p.angle + spread;
    const wallDist = castWallRay(p.x, p.y, rayAngle, 22);

    // Buscar enemigo vivo más cercano intersectado por el rayo
    let hitEnemy = null;
    let bestDist = wallDist;

    for (const e of state.enemies) {
        if (e.state === 'dead' || e.state === 'dying') continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= bestDist || dist < 0.1) continue;

        let angDiff = Math.atan2(dy, dx) - rayAngle;
        while (angDiff > Math.PI) angDiff -= Math.PI * 2;
        while (angDiff < -Math.PI) angDiff += Math.PI * 2;

        const spec = ENEMY_SPECS[e.type];
        const hitHalfWidth = (0.38 * spec.scale) / dist;
        if (Math.abs(angDiff) <= hitHalfWidth) {
            bestDist = dist;
            hitEnemy = e;
        }
    }

    // Añadir efecto visual de rayo hacia el centro/desviación en pantalla
    state.beams.push({
        offsetX: spread * 620,
        color: beamColor,
        life: 0.085,
        maxLife: 0.085
    });

    if (hitEnemy) {
        // Ligera atenuación de escopeta a larga distancia
        const finalDmg = state.player.weaponIndex === 1
            ? Math.max(7, Math.round(damage * Math.min(1.15, 3.2 / Math.max(1.2, bestDist))))
            : damage;
        damageEnemy(hitEnemy, finalDmg);
        if (state.player.weaponIndex === 0) {
            state.stats.shotsHit++;
            p.hitmarkerTimer = 0.16;
            audio.playHitmarker();
        } else {
            state.stats.shotsHit += 0.25;
        }
        return true;
    }
    return false;
}

export function damageEnemy(enemy, amount) {
    if (enemy.state === 'dead' || enemy.state === 'dying') return;
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    enemy.alerted = true;
    if (enemy.state === 'idle') enemy.state = 'chase';

    if (enemy.hp <= 0) {
        enemy.hp = 0;
        enemy.state = 'dying';
        enemy.deathTimer = 0.45;
        const spec = ENEMY_SPECS[enemy.type];
        state.stats.kills++;
        state.stats.score += spec.score;
        audio.playEnemyDeath(spec.isBoss);
        addEventMessage(`¡${spec.name} derretido! (+${spec.score} pts)`);

        // Probabilidad de soltar botín al morir
        const dropRoll = Math.random();
        if (dropRoll < 0.28) {
            state.pickups.push({
                type: 'ammo',
                x: enemy.x,
                y: enemy.y,
                collected: false,
                bobOffset: Math.random() * Math.PI * 2
            });
        } else if (dropRoll < 0.52) {
            state.pickups.push({
                type: 'health',
                x: enemy.x,
                y: enemy.y,
                collected: false,
                bobOffset: Math.random() * Math.PI * 2
            });
        }

        checkLevelCleared();
        updateHUD();
    } else {
        audio.playEnemyHurt();
    }
}

export function checkLevelCleared() {
    if (state.portalOpen) return;
    const alive = state.enemies.filter(e => e.state !== 'dead' && e.state !== 'dying').length;
    if (alive === 0) {
        state.portalOpen = true;
        // Activar la celda del portal en el mapa (5 -> 6)
        if (state.portalPos.gx !== undefined) {
            state.map[state.portalPos.gy][state.portalPos.gx] = 6;
        }
        audio.playPortalOpen();
        showBanner('¡PORTAL INTERDIMENSIONAL ABIERTO!', 3600);
        addEventMessage('¡Wubba Lubba Dub-Dub! ¡Portal abierto! Entra al portal verde.', 'alert');
    }
}

export function damagePlayer(amount) {
    const p = state.player;
    if (state.mode !== 'playing') return;
    p.health = Math.max(0, p.health - amount);
    p.hitFlash = 0.35;
    p.hurtFaceTimer = 0.55;
    p.screenShake = 0.28;
    audio.playPlayerHurt();
    updateHUD();

    if (p.health <= 0) {
        triggerGameOver();
    }
}
