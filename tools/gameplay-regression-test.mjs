#!/usr/bin/env node
// =============================================================================
// gameplay-regression-test.mjs
// -----------------------------------------------------------------------------
// Suite de verificacion determinista del comportamiento NUEVO del juego tras el
// Top 5 de docs/propuesta-recompensa-dopamina.md:
//
//   1. Combo / Frenesí C-137: sube a x3.0 y decae a x1.0 tras 4,5 s.
//   2. Particulas: se crean al impactar y al morir, respetan el tope y desaparecen.
//   3. Bonus de Extracción Rápida: se concede al entrar al portal.
//   4. Munición inicial nueva (6 baterías / 2 fluido de portal).
//   5. Meeseeks con 58 HP (y 3,45 de velocidad).
//   6. Auto-daño del Cañón de Portal (40 % del splash a menos de 1,8 unidades).
//   7. Paridad modular <-> build: los mismos hashes de canvas y de estado.
//
// Reutiliza de tools/parity-test.mjs EXACTAMENTE la misma inyeccion
// determinista (INIT_SCRIPT: reloj virtual con __stepFrames, Math.random con
// semilla xorshift32, pointer lock simulado y audio desactivado), el servidor
// estatico, el navegador y las utilidades de captura.
//
// Cada comprobacion se ejecuta dos veces: contra la version MODULAR
// (index.html + css/ + js/) y contra el BUILD (dist/rick-doom-c137.html), y al
// final se comparan los hashes de ambas.
//
// Uso:  node tools/gameplay-regression-test.mjs
// Sale con codigo 1 si alguna comprobacion no se cumple.
// =============================================================================

import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

import {
    ROOT, BUILD_FILE, VIEWPORT, CANVAS_IDS, INIT_SCRIPT,
    startServer, launchBrowser, sha256, short, step, captureCanvases,
    snapshotState, runScenario, checkFileProtocol
} from './parity-test.mjs';

// ---------------------------------------------------------------------------
// Comprobaciones dentro de la pagina (se ejecutan igual en modular y en build)
// ---------------------------------------------------------------------------

/**
 * Devuelve un array de { nombre, ok, detalle }. Usa el gancho de depuracion
 * window.__rickDoom (js/main.js) para leer el estado y llamar a las funciones
 * reales del juego; el tiempo solo avanza con __stepFrames (1/60 s por frame).
 */
async function runChecks(page) {
    return await page.evaluate(() => {
        const G = window.__rickDoom;
        const st = G.state;
        const p = st.player;
        const out = [];
        // Cada bloque agrupa varias comprobaciones; si una revienta, se registra
        // como fallo en lugar de abortar el test entero.
        const block = (titulo, fn) => {
            try { fn(); } catch (e) { out.push({ nombre: titulo, ok: false, detalle: 'excepcion: ' + e.message }); }
        };
        const check = (nombre, ok, detalle) => out.push({ nombre, ok: !!ok, detalle: detalle || '' });
        const near = (a, b, eps) => Math.abs(a - b) <= eps;
        const text = (id) => document.getElementById(id).textContent;
        const hasClass = (id, cls) => document.getElementById(id).classList.contains(cls);
        const slotClass = (w) => document.querySelector('.weapon-slot[data-w="' + w + '"]').className;

        // --- Preparacion: menu -> partida ---
        window.__stepFrames(60);
        document.getElementById('btn-start-game').click();
        document.dispatchEvent(new Event('pointerlockchange'));
        window.__stepFrames(2);

        // =====================================================================
        // 1. Munición inicial nueva (6 baterías / 2 fluido de portal)
        // =====================================================================
        check('municion inicial 6 bat / 2 fl',
            p.ammo.batteries === 6 && p.ammo.portalFluid === 2,
            'baterias=' + p.ammo.batteries + ' fluido=' + p.ammo.portalFluid);

        block('2. selectWeapon no equipa armas vacías y el HUD marca el slot', () => {
G.loadLevel(0, false);
            const saved = { b: p.ammo.batteries, f: p.ammo.portalFluid };
            p.ammo.batteries = 0;
            G.updateHUD();
            G.selectWeapon(1);
            const siguePistola = p.weaponIndex === 0;
            const slotVacio = slotClass(1).indexOf('empty') >= 0;
            const saltaVacias = G.nextWeaponWithAmmo(0, 1) === 2; // salta la escopeta
            p.ammo.portalFluid = 0;
            const sinAlternativas = G.nextWeaponWithAmmo(0, 1) === -1;
            p.ammo.batteries = saved.b;
            p.ammo.portalFluid = saved.f;
            G.updateHUD();
            const slotLleno = slotClass(1).indexOf('empty') < 0;
            check('selectWeapon ignora el arma sin municion', siguePistola,
                'weaponIndex=' + p.weaponIndex);
            check('el HUD marca el slot vacio (.empty) y lo quita al reponer', slotVacio && slotLleno,
                'vacio=' + slotVacio + ' repuesto=' + slotLleno);
            check('el ciclo tactil salta las armas vacias', saltaVacias && sinAlternativas,
                'con escopeta vacia -> ' + saltaVacias + '; sin alternativas -> ' + sinAlternativas);
        });

        block('3. Reequilibrio de niveles y economía de munición', () => {
// N1: 8 enemigos y una sola Semilla Mega, custodiada por un zigerion
            G.loadLevel(0, false);
            const n1 = st.enemies.length;
            const megasN1 = st.pickups.filter(i => i.type === 'mega');
            const mega = megasN1[0];
            const custodio = mega
                ? st.enemies.some(e => e.type === 'zigerion' && Math.hypot(e.x - mega.x, e.y - mega.y) < 2.5)
                : false;
            check('N1: 8 enemigos, 1 mega custodiada por un zigerion',
                n1 === 8 && megasN1.length === 1 && custodio,
                'enemigos=' + n1 + ' megas=' + megasN1.length + ' custodiada=' + custodio);

            // N2: 12 enemigos, 1 cronenberg en la sala central
            G.loadLevel(1, false);
            const n2 = st.enemies.length;
            const cronosN2 = st.enemies.filter(e => e.type === 'cronenberg');
            const hpN2 = st.enemies.reduce((a, e) => a + e.maxHp, 0);
            const central = cronosN2.length === 1 &&
                Math.abs(cronosN2[0].x - 9) <= 2 && Math.abs(cronosN2[0].y - 8.5) <= 2;
            check('N2: 12 enemigos con 1 cronenberg en la sala central',
                n2 === 12 && central,
                'enemigos=' + n2 + ' cronenberg=' + cronosN2.length + ' hpTotal=' + hpN2);

            // N3: 2 cronenberg, guardián en (14.5, 13.5) con +40 % de HP
            G.loadLevel(2, false);
            const cronosN3 = st.enemies.filter(e => e.type === 'cronenberg');
            const guardian = cronosN3.find(e => e.x === 14.5 && e.y === 13.5);
            const hpN3 = st.enemies.reduce((a, e) => a + e.maxHp, 0);
            const meeseeksN3 = st.enemies.filter(e => e.type === 'meeseeks').length;
            check('N3: 2 cronenberg, guardian en (14.5, 13.5) con 294 HP (210 x 1,4)',
                cronosN3.length === 2 && !!guardian && guardian.maxHp === 294,
                'cronenberg=' + cronosN3.length + ' guardianHP=' + (guardian ? guardian.maxHp : 'n/d'));
            check('N3: escolta de meeseeks reforzada y HP total ~980-1.020',
                meeseeksN3 >= 4 && hpN3 >= 960 && hpN3 <= 1040,
                'meeseeks=' + meeseeksN3 + ' hpTotal=' + hpN3);

            // Meeseeks: 58 HP y 3,45 de velocidad
            const meeseeks58 = st.enemies.filter(e => e.type === 'meeseeks').every(e => e.maxHp === 58);
            check('meeseeks: 58 HP y velocidad 3,45',
                meeseeks58 && G.ENEMY_SPECS.meeseeks.hp === 58 && G.ENEMY_SPECS.meeseeks.speed === 3.45,
                'hp=' + G.ENEMY_SPECS.meeseeks.hp + ' speed=' + G.ENEMY_SPECS.meeseeks.speed);

            // Transición entre niveles: +2 baterías / +1 fluido
            G.loadLevel(0, false);
            p.ammo.batteries = 3;
            p.ammo.portalFluid = 1;
            G.loadLevel(1, true);
            check('la transicion entre niveles da +2 bat / +1 fl',
                p.ammo.batteries === 5 && p.ammo.portalFluid === 2,
                'baterias=' + p.ammo.batteries + ' fluido=' + p.ammo.portalFluid);

            // Pickup de munición: +4 / +1
            G.loadLevel(0, false);
            const ammo = st.pickups.find(i => i.type === 'ammo');
            p.x = ammo.x; p.y = ammo.y;
            window.__stepFrames(1);
            check('el pickup de municion da +4 bat / +1 fl',
                ammo.collected && p.ammo.batteries === 10 && p.ammo.portalFluid === 3,
                'baterias=' + p.ammo.batteries + ' fluido=' + p.ammo.portalFluid);

            // Semilla Mega: +2 / +2
            G.loadLevel(0, false);
            const megaP = st.pickups.find(i => i.type === 'mega');
            p.health = 50;
            p.x = megaP.x; p.y = megaP.y;
            window.__stepFrames(1);
            check('la Semilla Mega da +2 bat / +2 fl',
                megaP.collected && p.ammo.batteries === 8 && p.ammo.portalFluid === 4,
                'baterias=' + p.ammo.batteries + ' fluido=' + p.ammo.portalFluid);
        });

        block('4. Hitscan a quemarropa (bug #7) y precisión por disparo (bug #3)', () => {
G.loadLevel(0, false);
            st.enemies.forEach(e => { e.state = 'dead'; });
            const e = st.enemies[0];
            e.state = 'chase';
            e.hp = 1000;
            e.maxHp = 1000;
            e.x = p.x + Math.cos(p.angle) * 0.05;
            e.y = p.y + Math.sin(p.angle) * 0.05;
            G.selectWeapon(0);
            const hp0 = e.hp;
            const hits0 = st.stats.shotsHit;
            G.fireWeapon();
            check('un enemigo pegado al jugador (dist 0,05) recibe el hitscan',
                e.hp === hp0 - 24 && st.stats.shotsHit === hits0 + 1,
                'hp ' + hp0 + ' -> ' + e.hp);

            // Escopeta a quemarropa: un disparo = 1 acierto (antes 1,25)
            p.fireTimer = 0;
            G.selectWeapon(1);
            const fired0 = st.stats.shotsFired;
            const hits1 = st.stats.shotsHit;
            G.fireWeapon();
            check('un disparo de escopeta que impacta suma 1 a shotsHit',
                st.stats.shotsFired === fired0 + 1 && st.stats.shotsHit === hits1 + 1,
                'shotsFired +' + (st.stats.shotsFired - fired0) + ' shotsHit +' + (st.stats.shotsHit - hits1));

            // Salpicadura del cañón de portal: un disparo que solo daña por área
            // también cuenta como acierto. El orbe pasa a 0,6 del enemigo (sin
            // impacto directo) y explota contra la pared que hay a 2,5 unidades.
            G.loadLevel(0, false);
            st.enemies.forEach(e => { e.state = 'dead'; });
            const e2 = st.enemies[1];
            e2.state = 'chase';
            e2.hp = 1000;
            e2.maxHp = 1000;
            e2.x = 3.6; e2.y = 2.1;
            p.x = 1.5; p.y = 1.5; p.angle = 0;
            G.selectWeapon(2);
            const fired2 = st.stats.shotsFired;
            const hits2 = st.stats.shotsHit;
            G.fireWeapon();
            window.__stepFrames(20);
            check('la salpicadura del canon de portal suma 1 a shotsHit',
                st.stats.shotsHit === hits2 + 1 && st.stats.shotsFired === fired2 + 1 && e2.hp < 1000,
                'shotsFired +' + (st.stats.shotsFired - fired2) + ' shotsHit +' + (st.stats.shotsHit - hits2));

            const acc = Math.min(100, Math.round((st.stats.shotsHit / st.stats.shotsFired) * 100));
            check('la precision nunca supera el 100 %', st.stats.shotsHit <= st.stats.shotsFired && acc <= 100,
                'shotsHit=' + st.stats.shotsHit + ' shotsFired=' + st.stats.shotsFired);
        });

        block('5. Combo / Frenesí C-137', () => {
G.loadLevel(0, false);
            const enemigos = st.enemies.slice();

            // Dos bajas seguidas: 150 + round(150 x 1,5) = 375
            G.damageEnemy(enemigos[0], 99999);
            G.damageEnemy(enemigos[1], 99999);
            check('2 bajas seguidas: 150 + round(150 x 1,5) = 375 y HUD x1.5',
                st.stats.score === 375 && st.stats.comboMultiplier === 1.5 &&
                text('hud-score') === 'PUNTOS: 375' && text('hud-combo-text') === 'x1.5',
                'score=' + st.stats.score + ' mult=' + st.stats.comboMultiplier +
                ' hud=' + text('hud-combo-text'));

            // El resto: 8 bajas -> x3.0
            for (let i = 2; i < enemigos.length; i++) G.damageEnemy(enemigos[i], 99999);
            check('8 bajas encadenadas: multiplicador x3.0 y retrato en frenesi',
                st.stats.comboMultiplier === 3.0 && st.stats.comboCount === 8 &&
                st.stats.bestCombo === 8 && text('hud-combo-text') === 'x3.0' &&
                hasClass('rick-portrait-box', 'frenzy') && hasClass('hud-combo', 'active'),
                'mult=' + st.stats.comboMultiplier + ' hud=' + text('hud-combo-text'));

            // 4,0 s después la racha sigue viva; a los 4,5 s expira
            window.__stepFrames(240);
            const viva = st.stats.comboMultiplier === 3.0 && st.stats.comboTimer > 0;
            window.__stepFrames(60);
            check('el combo decae a x1.0 tras 4,5 s sin bajas',
                viva && st.stats.comboMultiplier === 1.0 && st.stats.comboCount === 0 &&
                st.stats.comboTimer === 0 && text('hud-combo-text') === 'x1.0' &&
                !hasClass('rick-portrait-box', 'frenzy'),
                'a los 4,0 s=' + viva + ' mult=' + st.stats.comboMultiplier +
                ' timer=' + st.stats.comboTimer);
        });

        block('6. Partículas: se crean, respetan el tope y desaparecen', () => {
G.loadLevel(0, false);
            st.enemies.forEach(e => { e.state = 'dead'; });
            st.particles.length = 0;
            p.angle = 0; // mirando a la pared
            G.fireWeapon();
            const trasDisparo = st.particles.length;
            check('las particulas se crean al disparar contra una pared',
                trasDisparo > 0, 'particulas=' + trasDisparo);

            let maximo = trasDisparo;
            for (let i = 0; i < 60; i++) {
                p.fireTimer = 0;
                G.fireWeapon();
                window.__stepFrames(1);
                if (st.particles.length > maximo) maximo = st.particles.length;
            }
            check('las particulas nunca superan el tope de 80', maximo > 0 && maximo <= 80,
                'maximo=' + maximo);

            window.__stepFrames(150);
            check('las particulas desaparecen al expirar', st.particles.length === 0,
                'particulas=' + st.particles.length);

            // Al morir un enemigo también se generan
            const e = st.enemies[0];
            e.state = 'chase';
            G.damageEnemy(e, 99999);
            check('las particulas se crean al morir un enemigo', st.particles.length > 0,
                'particulas=' + st.particles.length);
        });

        block('7. Bonus de Extracción Rápida', () => {
G.loadLevel(0, false);
            st.enemies.forEach(e => G.damageEnemy(e, 99999));
            const abierto = st.portalOpen === true && st.extraction.active === true &&
                near(st.extraction.timer, 12, 0.02);
            check('al morir el ultimo enemigo se abre el portal y arranca la cuenta atras (12 s)',
                abierto, 'portalOpen=' + st.portalOpen + ' timer=' + st.extraction.timer);
            window.__stepFrames(1); // el HUD se refresca en el siguiente frame
            check('el HUD muestra la cuenta atras del bonus de extraccion',
                hasClass('extraction-bonus', 'active') &&
                text('extraction-bonus-text').indexOf('EXTRACCIÓN RÁPIDA') === 0,
                'texto="' + text('extraction-bonus-text') + '"');

            window.__stepFrames(120); // 2 s de caminata
            const trasCaminar = st.extraction.timer;
            st.extraction.timer = 6;
            const score0 = st.stats.score;
            p.x = st.portalPos.x;
            p.y = st.portalPos.y;
            window.__stepFrames(1);
            // 1 frame = 1/60 s: el bonus es round(300 x (6 - 1/60) / 12) = 150
            check('entrar al portal con 6 s restantes da +500 + 150 de bonus de extraccion',
                st.mode === 'transition' && st.stats.extractionBonus === 150 &&
                st.stats.score === score0 + 650 && st.extraction.active === false &&
                !hasClass('extraction-bonus', 'active'),
                'bonus=' + st.stats.extractionBonus + ' score +' + (st.stats.score - score0) +
                ' timerTrasCaminar=' + trasCaminar.toFixed(2));

            // Con la cuenta agotada no hay bonus
            st.mode = 'playing'; // la entrada anterior dejo el juego en transicion
            G.loadLevel(0, false);
            st.enemies.forEach(e => G.damageEnemy(e, 99999));
            st.extraction.timer = 0.01;
            const score1 = st.stats.score;
            p.x = st.portalPos.x;
            p.y = st.portalPos.y;
            window.__stepFrames(1);
            check('con la cuenta agotada el bonus es 0 (solo +500)',
                st.stats.extractionBonus === 0 && st.stats.score === score1 + 500,
                'bonus=' + st.stats.extractionBonus);
        });

        block('8. Auto-daño del Cañón de Portal', () => {
            st.mode = 'playing'; // el bloque anterior termino entrando al portal
            G.loadLevel(0, false);
            st.enemies.forEach(e => { e.state = 'dead'; });
            p.health = 100;
            p.x = 3.3; p.y = 1.5; p.angle = 0; // pared a 0,7 unidades
            G.selectWeapon(2);
            G.fireWeapon();
            window.__stepFrames(4);
            check('el canon de portal se auto-dana con el 40 % del splash (18) a menos de 1,8',
                p.health === 82, 'salud=' + p.health);

            // A 2,5 unidades de la pared no hay auto-daño
            G.loadLevel(0, false);
            st.enemies.forEach(e => { e.state = 'dead'; });
            p.health = 100;
            p.x = 1.5; p.y = 1.5; p.angle = 0;
            G.selectWeapon(2);
            G.fireWeapon();
            window.__stepFrames(20);
            check('a mas de 1,8 unidades de la explosion no hay auto-dano', p.health === 100,
                'salud=' + p.health);

            // Nunca es letal: deja al menos 1 HP
            G.loadLevel(0, false);
            st.enemies.forEach(e => { e.state = 'dead'; });
            p.health = 5;
            p.x = 3.3; p.y = 1.5; p.angle = 0;
            G.selectWeapon(2);
            G.fireWeapon();
            window.__stepFrames(4);
            check('el auto-dano no es letal (deja 1 HP como minimo)',
                p.health === 1 && st.mode === 'playing', 'salud=' + p.health);
        });

        block('9. Drops adaptativos', () => {
// Un cronenberg muerto deja caer mega o ammo + health
            G.loadLevel(2, false);
            const antes = st.pickups.length;
            const crono = st.enemies.find(e => e.type === 'cronenberg');
            G.damageEnemy(crono, 99999);
            const nuevos = st.pickups.slice(antes).map(i => i.type).sort().join('+');
            check('un cronenberg deja caer mega o ammo + health',
                nuevos === 'mega' || nuevos === 'ammo+health', 'drops=' + nuevos);

            // Con < 35 % de HP la probabilidad de salud sube al 35 %
            const medir = (salud) => {
                G.loadLevel(0, false);
                st.enemies.forEach(e => { e.state = 'dead'; });
                p.health = salud;
                let health = 0;
                const total = 400;
                for (let i = 0; i < total; i++) {
                    const fake = {
                        id: 1000 + i, type: 'gromflomite', x: 1.5, y: 1.5,
                        hp: 1, maxHp: 1, state: 'chase', hitFlash: 0, deathTimer: 0
                    };
                    st.enemies.push(fake);
                    const n = st.pickups.length;
                    G.damageEnemy(fake, 99999);
                    for (let k = n; k < st.pickups.length; k++) {
                        if (st.pickups[k].type === 'health') health++;
                    }
                }
                return health / total;
            };
            const normal = medir(100);
            const bajo = medir(20);
            check('drop adaptativo: con < 35 % de HP la salud sube al 35 % (y 24 % normal)',
                near(normal, 0.24, 0.06) && near(bajo, 0.35, 0.06),
                'normal=' + normal.toFixed(3) + ' bajo=' + bajo.toFixed(3));
        });

        // =====================================================================
        // 10. Estado final determinista para comparar hashes entre variantes
        // =====================================================================
        G.loadLevel(0, false);
        window.__stepFrames(20);
        p.angle = 0.4;
        window.__stepFrames(10);
        st.enemies.slice(0, 3).forEach(e => G.damageEnemy(e, 99999));
        window.__stepFrames(8);
        p.fireTimer = 0;
        G.fireWeapon();
        window.__stepFrames(3);

        return out;
    });
}

// ---------------------------------------------------------------------------
// Programa principal
// ---------------------------------------------------------------------------

async function runVariant(browser, variant) {
    const context = await browser.newContext({
        viewport: VIEWPORT,
        deviceScaleFactor: 1,
        reducedMotion: 'reduce'
    });
    const page = await context.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.addInitScript(INIT_SCRIPT);
    await page.goto(variant.url, { waitUntil: 'load' });
    await page.waitForFunction(() => typeof window.onload === 'function');

    const checks = await runChecks(page);
    const canvases = await captureCanvases(page);
    const state = await snapshotState(page);

    await context.close();
    return { ...variant, checks, canvases, state, consoleErrors, pageErrors };
}

function hashRow(label, r) {
    const row = { variante: label };
    for (const id of CANVAS_IDS) {
        row[id] = r.canvases[id] ? short(sha256(Buffer.from(r.canvases[id], 'base64'))) : 'n/d';
    }
    row.estado = short(sha256(JSON.stringify(r.state)));
    return row;
}

async function main() {
    console.log('Generando el build de un solo fichero...');
    const buildRun = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'build-single-file.mjs')],
        { stdio: 'inherit' });
    if (buildRun.status !== 0) {
        console.error('ERROR: el build fallo');
        return 1;
    }
    console.log('');

    let chromium;
    try {
        ({ chromium } = await import('playwright'));
    } catch (e) {
        console.error('ERROR: no se encuentra el modulo "playwright".');
        console.error('       Instálalo (npm i -D playwright) o ejecuta el test donde esté disponible.');
        return 1;
    }

    const s1 = await startServer(ROOT, 'index.html', 8794);
    const s2 = await startServer(path.join(ROOT, 'dist'), 'rick-doom-c137.html', 8795);
    const variants = [
        { key: 'modular', nombre: 'MODULAR (index.html + css/ + js/)', url: 'http://127.0.0.1:' + s1.port + '/' },
        { key: 'build', nombre: 'BUILD (dist/rick-doom-c137.html)', url: 'http://127.0.0.1:' + s2.port + '/' }
    ];

    const browser = await launchBrowser(chromium);
    const results = [];
    const scenarios = [];
    let fileProblems = [];
    try {
        for (const v of variants) {
            console.log('Ejecutando comprobaciones: ' + v.nombre + ' ...');
            results.push(await runVariant(browser, v));
            // Mismo escenario que el test de paridad (entrada simulada + capturas)
            scenarios.push({ key: v.key, ...(await runScenario(browser, v)) });
        }
        console.log('Comprobando que el build arranca con file:// (doble clic) ...');
        fileProblems = await checkFileProtocol(browser);
        console.log('   ' + (fileProblems.length ? 'FALLO: ' + fileProblems.join(' | ') : 'OK'));
    } finally {
        await browser.close();
        s1.server.close();
        s2.server.close();
    }

    // --- Informe de comprobaciones ---
    const problems = [];
    for (const r of results) {
        console.log('\n=== ' + r.nombre + ' ===');
        for (const c of r.checks) {
            console.log('  [' + (c.ok ? 'OK   ' : 'FALLO') + '] ' + c.nombre +
                (c.detalle ? '  (' + c.detalle + ')' : ''));
            if (!c.ok) problems.push(r.key + ': ' + c.nombre + ' (' + c.detalle + ')');
        }
        if (r.consoleErrors.length) {
            problems.push(r.key + ': ' + r.consoleErrors.length + ' error(es) de consola: ' +
                r.consoleErrors.join(' | '));
        }
        if (r.pageErrors.length) {
            problems.push(r.key + ': ' + r.pageErrors.length + ' error(es) de pagina: ' +
                r.pageErrors.join(' | '));
        }
        console.log('  errores de consola: ' + r.consoleErrors.length +
            ' | errores de pagina: ' + r.pageErrors.length);
    }

    // Las dos variantes tienen que dar exactamente los mismos resultados
    const mod = results.find(r => r.key === 'modular');
    const bld = results.find(r => r.key === 'build');
    if (mod.checks.length !== bld.checks.length) {
        problems.push('el numero de comprobaciones difiere entre modular y build');
    } else {
        for (let i = 0; i < mod.checks.length; i++) {
            if (mod.checks[i].ok !== bld.checks[i].ok) {
                problems.push('resultado distinto entre modular y build en "' + mod.checks[i].nombre + '"');
            }
        }
    }

    // --- Paridad modular <-> build ---
    const cols = [...CANVAS_IDS, 'estado'];
    const rows = results.map(r => hashRow(r.key, r));
    console.log('\n=== HASHES TRAS LAS COMPROBACIONES (sha256, 16 primeros hex) ===\n');
    const w = cols.map(c => Math.max(c.length, ...rows.map(r => String(r[c]).length)));
    const line = (cells) => '  ' + cells.map((c, i) => String(c).padEnd(w[i])).join(' | ');
    console.log(line(['variante', ...cols]));
    console.log('  ' + ['variante', ...cols].map((c, i) => '-'.repeat(Math.max(c.length, w[i - 1] || 0))).join('-+-'));
    for (const r of rows) console.log(line([r.variante, ...cols.map(c => r[c])]));
    for (const c of cols) {
        if (rows[0][c] !== rows[1][c]) {
            problems.push('hash distinto entre modular y build en "' + c + '": modular=' +
                rows[0][c] + ', build=' + rows[1][c]);
        }
    }

    const scenCols = [
        ...CANVAS_IDS.map(c => 'menu:' + c), 'menu:elemento', 'menu:estado',
        ...CANVAS_IDS.map(c => 'juego:' + c), 'juego:elemento', 'juego:estado'
    ];
    const scenRows = scenarios.map(s => {
        const row = { variante: s.key };
        for (const id of CANVAS_IDS) {
            row['menu:' + id] = s.menuCanvases[id] ? short(sha256(Buffer.from(s.menuCanvases[id], 'base64'))) : 'n/d';
            row['juego:' + id] = s.gameCanvases[id] ? short(sha256(Buffer.from(s.gameCanvases[id], 'base64'))) : 'n/d';
        }
        row['menu:elemento'] = short(sha256(s.menuElement));
        row['juego:elemento'] = short(sha256(s.gameElement));
        row['menu:estado'] = short(sha256(JSON.stringify(s.menuState)));
        row['juego:estado'] = short(sha256(JSON.stringify(s.gameState)));
        return row;
    });
    console.log('\n=== HASHES DEL ESCENARIO DE PARIDAD (modular vs build) ===\n');
    const w2 = scenCols.map(c => Math.max(c.length, ...scenRows.map(r => String(r[c]).length)));
    const line2 = (cells) => '  ' + cells.map((c, i) => String(c).padEnd(w2[i])).join(' | ');
    console.log(line2(['variante', ...scenCols]));
    console.log('  ' + ['variante', ...scenCols].map((c, i) => '-'.repeat(Math.max(c.length, w2[i - 1] || 0))).join('-+-'));
    for (const r of scenRows) console.log(line2([r.variante, ...scenCols.map(c => r[c])]));
    for (const c of scenCols) {
        if (scenRows[0][c] !== scenRows[1][c]) {
            problems.push('hash de escenario distinto entre modular y build en "' + c + '": modular=' +
                scenRows[0][c] + ', build=' + scenRows[1][c]);
        }
    }

    for (const p of fileProblems) problems.push(p);

    const total = mod.checks.length;
    const fallos = mod.checks.filter(c => !c.ok).length;
    console.log('');
    if (problems.length) {
        console.log('=== RESULTADO: FALLO ===');
        for (const p of problems) console.log('  - ' + p);
        return 1;
    }

    console.log('=== RESULTADO: OK ===');
    console.log('  ' + total + ' comprobaciones en verde en modular y en build;');
    console.log('  modular y build dan los mismos hashes y el build arranca con file://.');
    return 0;
}

main().then((code) => process.exit(code)).catch((err) => {
    console.error('ERROR EN EL TEST DE REGRESION:');
    console.error(err && err.stack ? err.stack : err);
    process.exit(1);
});
