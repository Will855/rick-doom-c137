/* =====================================================================
   8. SISTEMA DE DISPARO, ARMAS Y DAÑO A ENEMIGOS
   ===================================================================== */

import { state, WEAPONS, ENEMY_SPECS, audio, canvas } from '../core/context.js';
import { castWallRay } from './collision.js';
import { addEventMessage, showBanner, updateHUD } from '../ui/hud.js';
import { triggerGameOver } from '../ui/screens.js';

// Tope de partículas 2D en pantalla para no degradar móviles
const MAX_PARTICLES = 80;

// Color de la salpicadura al morir según el arquetipo del enemigo
const ENEMY_PARTICLE_COLORS = {
    gromflomite: '#7dff5a',
    zigerion: '#c86bff',
    meeseeks: '#4fd8ff',
    cronenberg: '#b6ff3c'
};

// Proyecta un punto del mundo a píxeles del canvas con la misma transformación
// de cámara que el motor de raycasting (js/render/raycaster.js).
function projectToScreen(wx, wy) {
    const p = state.player;
    const dirX = Math.cos(p.angle);
    const dirY = Math.sin(p.angle);
    const planeX = -dirY * 0.66;
    const planeY = dirX * 0.66;
    const sx = wx - p.x;
    const sy = wy - p.y;
    const invDet = 1.0 / (planeX * dirY - dirX * planeY);
    const transformX = invDet * (dirY * sx - dirX * sy);
    const transformY = invDet * (-planeY * sx + planeX * sy);
    if (transformY <= 0.12) return null; // detrás del jugador
    return {
        x: (canvas.width / 2) * (1 + transformX / transformY),
        y: canvas.height / 2,
        scale: Math.min(3, 1 / transformY)
    };
}

// Crea partículas 2D en pantalla alrededor de un punto del mundo (chispas de
// impacto, salpicadura al morir u onda de portal). Nunca supera MAX_PARTICLES.
export function spawnImpactParticles(x, y, color, count, speed) {
    const pos = projectToScreen(x, y);
    if (!pos) return;

    const unit = canvas.height / 270; // px de referencia del render interno
    for (let i = 0; i < count; i++) {
        if (state.particles.length >= MAX_PARTICLES) state.particles.shift();
        const ang = Math.random() * Math.PI * 2;
        const v = speed * (0.35 + Math.random() * 0.65) * unit * pos.scale;
        const life = 0.22 + Math.random() * 0.33;
        state.particles.push({
            x: pos.x,
            y: pos.y,
            vx: Math.cos(ang) * v,
            vy: Math.sin(ang) * v * 0.7 - 25 * unit,
            zOffset: (Math.random() - 0.5) * 8 * unit * pos.scale,
            vz: 0, // velocidad vertical extra que va sumando la gravedad
            color: color,
            size: (1.5 + Math.random() * 2) * unit * pos.scale,
            life: life,
            maxLife: life
        });
    }
}

export function selectWeapon(idx) {
    if (idx < 0 || idx >= WEAPONS.length) return;
    if (state.player.weaponIndex === idx) return;

    // No se equipa un arma sin munición: se avisa con un clic de error y se
    // mantiene el arma actual (el slot vacío se marca en el HUD).
    const w = WEAPONS[idx];
    if (w.ammoType !== 'infinite' && state.player.ammo[w.ammoType] <= 0) {
        addEventMessage(`Sin munición: ${w.name}`, 'danger');
        audio.playEmptyClick();
        updateHUD();
        return;
    }

    state.player.weaponIndex = idx;
    state.player.switchAnim = 1.0;
    audio.playWeaponSwitch();
    addEventMessage(`Arma equipada: ${WEAPONS[idx].name}`);
    updateHUD();
}

// Devuelve el índice de la siguiente arma CON munición en el ciclo (o -1 si no
// hay ninguna otra disponible). Lo usa el botón táctil de cambio de arma.
export function nextWeaponWithAmmo(from, dir = 1) {
    const n = WEAPONS.length;
    for (let step = 1; step < n; step++) {
        const idx = (((from + dir * step) % n) + n) % n;
        const w = WEAPONS[idx];
        if (w.ammoType === 'infinite' || state.player.ammo[w.ammoType] > 0) return idx;
    }
    return -1;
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
        // Precisión: un disparo de escopeta cuenta como UN acierto si al
        // menos un perdigón impacta (antes sumaba 0,25 por perdigón).
        if (anyHit) state.stats.shotsHit++;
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

        let angDiff = Math.atan2(dy, dx) - rayAngle;
        while (angDiff > Math.PI) angDiff -= Math.PI * 2;
        while (angDiff < -Math.PI) angDiff += Math.PI * 2;

        // Ancho angular del enemigo. Si está pegado al jugador (dist ~ 0) vale
        // PI: así no se divide por cero y sigue siendo alcanzable (bug #7).
        const spec = ENEMY_SPECS[e.type];
        const hitHalfWidth = dist > 0.01 ? (0.38 * spec.scale) / dist : Math.PI;
        if (Math.abs(angDiff) > hitHalfWidth) continue;

        // Distancia del enemigo proyectada sobre el rayo: es la que hay que
        // comparar con la distancia a la pared para no golpear a través de
        // las esquinas (bug #1).
        const alongRay = dist * Math.cos(angDiff);
        if (alongRay >= bestDist) continue;

        bestDist = alongRay;
        hitEnemy = e;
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
        // Chispas del color del rayo sobre el enemigo impactado
        spawnImpactParticles(hitEnemy.x, hitEnemy.y, beamColor, 4, 80);
        if (state.player.weaponIndex === 0) state.stats.shotsHit++;
        return true;
    }

    // Sin enemigo: chispas en el punto de la pared donde termina el rayo
    spawnImpactParticles(
        p.x + Math.cos(rayAngle) * wallDist,
        p.y + Math.sin(rayAngle) * wallDist,
        beamColor, 4, 60
    );
    return false;
}

// Añade un recolectable suelto en el mapa (botín de un enemigo)
function dropPickup(type, x, y) {
    state.pickups.push({
        type: type,
        x: x,
        y: y,
        collected: false,
        bobOffset: Math.random() * Math.PI * 2
    });
}

export function damageEnemy(enemy, amount) {
    if (enemy.state === 'dead' || enemy.state === 'dying') return;
    const p = state.player;
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    enemy.alerted = true;
    if (enemy.state === 'idle') enemy.state = 'chase';

    if (enemy.hp <= 0) {
        enemy.hp = 0;
        enemy.state = 'dying';
        enemy.deathTimer = 0.45;
        const spec = ENEMY_SPECS[enemy.type];

        // Combo / Frenesí C-137: cada baja renueva la ventana de 4,5 s y sube
        // el multiplicador (baja 1: x1.0; 2-3: x1.5; 4-5: x2.0; 6-7: x2.5; 8+: x3.0)
        const st = state.stats;
        const prevMultiplier = st.comboMultiplier;
        st.comboCount++;
        st.comboTimer = st.comboMaxTime;
        st.comboMultiplier = Math.min(3.0, 1 + Math.floor(st.comboCount / 2) * 0.5);
        if (st.comboCount > st.bestCombo) st.bestCombo = st.comboCount;
        const points = Math.round(spec.score * st.comboMultiplier);

        st.kills++;
        st.score += points;
        audio.playEnemyDeath(spec.isBoss);

        // Kill-confirm: hitmarker rojo, sonido propio, salpicadura y sacudida
        // si es un jefe (sin destellos a pantalla completa)
        p.hitmarkerKind = 'kill';
        p.hitmarkerTimer = 0.24;
        audio.playKillConfirm();
        if (spec.isBoss) p.screenShake = Math.max(p.screenShake, 0.24);
        spawnImpactParticles(
            enemy.x, enemy.y,
            ENEMY_PARTICLE_COLORS[enemy.type] || '#ffffff',
            spec.isBoss ? 18 : 12,
            spec.isBoss ? 150 : 110
        );
        if (st.comboMultiplier > prevMultiplier) audio.playComboUp(st.comboMultiplier);
        addEventMessage(`¡${spec.name} derretido! (+${points} pts)`);

        // Botín al morir (drop adaptativo): con menos del 35 % de HP la
        // probabilidad de salud sube del 24 % al 35 %; un cronenberg deja caer
        // siempre una Semilla Mega o munición + salud.
        if (spec.isBoss) {
            if (Math.random() < 0.5) {
                dropPickup('mega', enemy.x, enemy.y);
            } else {
                dropPickup('ammo', enemy.x, enemy.y);
                dropPickup('health', enemy.x, enemy.y);
            }
        } else {
            const ammoChance = 0.28;
            const healthChance = p.health < p.maxHealth * 0.35 ? 0.35 : 0.24;
            const dropRoll = Math.random();
            if (dropRoll < ammoChance) {
                dropPickup('ammo', enemy.x, enemy.y);
            } else if (dropRoll < ammoChance + healthChance) {
                dropPickup('health', enemy.x, enemy.y);
            }
        }

        checkLevelCleared();
        updateHUD();
    } else {
        audio.playEnemyHurt();

        // Hitmarker graduado: naranja si el golpe es fuerte (> 60) o la escopeta
        // está a quemarropa (perdigón de 20 o más). No pisa un kill-confirm vivo.
        if (p.hitmarkerKind !== 'kill' || p.hitmarkerTimer <= 0) {
            const crit = amount > 60 || (p.weaponIndex === 1 && amount >= 20);
            p.hitmarkerKind = crit ? 'crit' : 'normal';
            p.hitmarkerTimer = Math.max(p.hitmarkerTimer, p.weaponIndex === 1 ? 0.18 : 0.16);
            audio.playHitmarker(crit);
        }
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
        // Arranca la cuenta atrás del Bonus de Extracción Rápida
        state.extraction.active = true;
        state.extraction.timer = state.extraction.maxTime;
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
