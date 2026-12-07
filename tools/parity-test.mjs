#!/usr/bin/env node
// =============================================================================
// parity-test.mjs
// -----------------------------------------------------------------------------
// Comprueba que la version MODULAR del juego y el BUILD de un solo fichero
// renderizan EXACTAMENTE igual que el ORIGINAL monolítico.
//
// Se levantan tres servidores http estáticos (localhost, puertos distintos):
//   1. el ORIGINAL, servido tal cual desde /home/parz7val/Downloads
//   2. la versión MODULAR del repo (index.html + css/ + js/)
//   3. el BUILD (dist/rick-doom-c137.html)
//
// Para que la comparación sea píxel a píxel hace falta DETERMINISMO, y eso se
// consigue inyectando el mismo script de inicialización en las tres variantes
// (page.addInitScript) antes de que se cargue nada:
//
//   * reloj virtual: performance.now() y requestAnimationFrame() reescritos
//     para que cada frame avance EXACTAMENTE 1/60 s. Las frames se avanzan a
//     mano con window.__stepFrames(n), así que el número de frames renderizados
//     es idéntico en las tres variantes.
//   * Math.random() con semilla fija (xorshift32): la generación procedural de
//     texturas y sprites y el spawn de enemigos consumen aleatorios en el mismo
//     orden en las tres variantes.
//   * pointer lock simulado: en headless no es fiable, y el giro con el ratón
//     depende de él. Se simula document.pointerLockElement.
//   * audio desactivado: WebAudio en headless introduce ruido no determinista.
//
// En cada variante se: cargan, se capturan los canvas del menú, se pulsa el
// botón de inicio, se simula entrada (W/A/S/D, espacio, cambio de arma, giro
// con el ratón), se avanzan frames y se capturan los canvas otra vez. Se
// comparan los sha256 de los PNG y un snapshot del estado del DOM.
//
// Uso:  node tools/parity-test.mjs
// Sale con codigo 0 solo si las tres variantes coinciden y no hay errores.
// =============================================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGINAL_FILE = '/home/parz7val/Downloads/rick_doom_dimensi_n_c_137.html';
const BUILD_FILE = path.join(ROOT, 'dist', 'rick-doom-c137.html');

const VIEWPORT = { width: 1280, height: 720 };
const CANVAS_IDS = ['game-canvas', 'portal-bg-canvas', 'rick-canvas'];

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

// ---------------------------------------------------------------------------
// Script de inicialización (idéntico para las tres variantes)
// ---------------------------------------------------------------------------

const INIT_SCRIPT = `(() => {
    // ---- reloj virtual: cada frame avanza exactamente 1/60 s ----
    let vnow = 0;
    let pending = [];
    let seq = 0;

    Object.defineProperty(performance, 'now', {
        configurable: true, writable: true,
        value: function () { return vnow; }
    });

    window.requestAnimationFrame = function (cb) {
        const id = ++seq;
        pending.push({ id: id, cb: cb });
        return id;
    };
    window.cancelAnimationFrame = function (id) {
        pending = pending.filter(function (p) { return p.id !== id; });
    };
    window.__stepFrames = function (n) {
        for (let i = 0; i < n; i++) {
            vnow += 1000 / 60;
            const batch = pending;
            pending = [];
            for (let j = 0; j < batch.length; j++) batch[j].cb(vnow);
        }
        return vnow;
    };
    window.__virtualNow = function () { return vnow; };

    // ---- Math.random determinista (xorshift32, semilla fija) ----
    let seed = 0x9e3779b9 | 0;
    Math.random = function () {
        seed ^= seed << 13; seed |= 0;
        seed ^= seed >>> 17;
        seed ^= seed << 5; seed |= 0;
        return (seed >>> 0) / 4294967296;
    };

    // ---- pointer lock simulado (headless no lo implementa de forma fiable) ----
    Element.prototype.requestPointerLock = function () { return Promise.resolve(); };
    document.exitPointerLock = function () {};
    Object.defineProperty(document, 'pointerLockElement', {
        configurable: true,
        get: function () { return document.getElementById('game-canvas'); }
    });

    // ---- audio desactivado: WebAudio en headless mete ruido no determinista ----
    window.AudioContext = undefined;
    window.webkitAudioContext = undefined;

    // ---- animaciones CSS congeladas en t=0 para que las capturas sejam estables ----
    window.__freezeAnimations = function () {
        if (!document.getAnimations) return;
        const anims = document.getAnimations();
        for (let i = 0; i < anims.length; i++) {
            try { anims[i].pause(); anims[i].currentTime = 0; } catch (e) { /* ignora */ }
        }
    };
})();`;

// ---------------------------------------------------------------------------
// Servidor http estático
// ---------------------------------------------------------------------------

function startServer(root, indexFile, preferredPort) {
    return new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            let urlPath;
            try {
                urlPath = decodeURIComponent(req.url.split('?')[0]);
            } catch (e) {
                urlPath = '/';
            }
            if (urlPath === '/') urlPath = '/' + indexFile;
            if (urlPath === '/favicon.ico') {
                res.writeHead(204);
                res.end();
                return;
            }
            const file = path.resolve(root, '.' + urlPath);
            if (!file.startsWith(path.resolve(root))) {
                res.writeHead(403);
                res.end('prohibido');
                return;
            }
            fs.readFile(file, (err, buf) => {
                if (err) {
                    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                    res.end('no encontrado: ' + urlPath);
                    return;
                }
                res.writeHead(200, {
                    'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
                    'Cache-Control': 'no-store'
                });
                res.end(buf);
            });
        });
        server.on('error', (err) => {
            if (err.code === 'EADDRINUSE' && preferredPort) {
                server.listen(0, '127.0.0.1');
            } else {
                reject(err);
            }
        });
        server.listen(preferredPort, '127.0.0.1', () => {
            resolve({ server, port: server.address().port });
        });
    });
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

function sha256(data) {
    return crypto.createHash('sha256').update(data).digest('hex');
}

function short(hash) {
    return hash.slice(0, 16);
}

function step(page, frames) {
    return page.evaluate((n) => window.__stepFrames(n), frames);
}

/** Captura el contenido real de los canvas como PNG (toDataURL). */
async function captureCanvases(page) {
    return await page.evaluate((ids) => {
        const out = {};
        for (const id of ids) {
            const c = document.getElementById(id);
            out[id] = c ? c.toDataURL('image/png') : null;
        }
        return out;
    }, CANVAS_IDS);
}

/** Captura PNG del elemento #game-canvas tal y como se ve en pantalla. */
async function captureElement(page) {
    await page.evaluate(() => window.__freezeAnimations());
    const buf = await page.locator('#game-canvas').screenshot({ animations: 'disabled' });
    return buf;
}

/** Snapshot del estado del juego expuesto en el DOM. */
async function snapshotState(page) {
    return await page.evaluate(() => {
        const t = (id) => {
            const e = document.getElementById(id);
            return e ? e.textContent : null;
        };
        const cls = (id) => {
            const e = document.getElementById(id);
            return e ? e.className : null;
        };
        const log = document.getElementById('event-log');
        return {
            hud: {
                health: t('hud-health'),
                weapon: t('hud-weapon-name'),
                ammo: t('hud-ammo'),
                enemies: t('hud-enemies'),
                score: t('hud-score'),
                level: t('hud-level'),
                dim: t('hud-dim-name')
            },
            pantallas: {
                inicio: cls('start-screen'),
                pausa: cls('pause-screen'),
                fin: cls('end-screen')
            },
            banner: t('center-banner-text'),
            registroEventos: log ? Array.from(log.children).map(e => e.textContent) : [],
            slotsArma: Array.from(document.querySelectorAll('.weapon-slot')).map(e => e.className),
            fin: {
                titulo: t('end-title'),
                subtitulo: t('end-subtitle'),
                cita: t('end-quote'),
                bajas: t('stat-kills'),
                puntos: t('stat-score'),
                precision: t('stat-accuracy'),
                nivel: t('stat-level')
            }
        };
    });
}

// ---------------------------------------------------------------------------
// Escenario (idéntico para las tres variantes)
// ---------------------------------------------------------------------------

const PHASES = [
    { name: 'avanzar (W)', keys: ['w'], frames: 24 },
    { name: 'strafe izquierda (A)', keys: ['a'], frames: 24 },
    { name: 'strafe derecha (D)', keys: ['d'], frames: 24 },
    { name: 'retroceder (S)', keys: ['s'], frames: 24 },
    { name: 'girar con el raton', mouse: 6, frames: 24 },
    { name: 'disparar (espacio)', keys: [' '], frames: 24 },
    { name: 'cambiar de arma (2)', keys: ['2'], frames: 24 },
    { name: 'girar con teclado (Q)', keys: ['q'], frames: 24 }
];

async function runScenario(browser, variant) {
    const context = await browser.newContext({
        viewport: VIEWPORT,
        deviceScaleFactor: 1,
        reducedMotion: 'reduce'
    });
    const page = await context.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (m) => {
        if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.addInitScript(INIT_SCRIPT);
    await page.goto(variant.url, { waitUntil: 'load' });

    // El arranque del juego cuelga de window.onload.
    await page.waitForFunction(() => typeof window.onload === 'function');

    // --- MENU ---
    await step(page, 60);
    const menuCanvases = await captureCanvases(page);
    const menuElement = await captureElement(page);
    const menuState = await snapshotState(page);

    // --- PARTIDA ---
    await page.click('#btn-start-game');

    // El pointer lock simulado necesita su evento para que el juego sepa
    // que el puntero esta capturado (lo usa el giro con el raton).
    await page.evaluate(() => document.dispatchEvent(new Event('pointerlockchange')));

    for (const phase of PHASES) {
        if (phase.keys) {
            for (const k of phase.keys) await page.keyboard.down(k);
        }
        if (phase.mouse) {
            const n = phase.mouse;
            await page.evaluate((count) => {
                for (let i = 0; i < count; i++) {
                    window.dispatchEvent(new MouseEvent('mousemove', {
                        movementX: 37, movementY: 0, bubbles: true
                    }));
                }
            }, n);
        }
        await step(page, phase.frames);
        if (phase.keys) {
            for (const k of phase.keys) await page.keyboard.up(k);
        }
    }

    await step(page, 30);
    const gameCanvases = await captureCanvases(page);
    const gameElement = await captureElement(page);
    const gameState = await snapshotState(page);

    await context.close();

    return { menuCanvases, gameCanvases, menuElement, gameElement, menuState, gameState, consoleErrors, pageErrors };
}

// ---------------------------------------------------------------------------
// Navegador
// ---------------------------------------------------------------------------

/**
 * Localiza un Chromium ya instalado en la cache de Playwright.
 * Se usa como respaldo cuando la version que pide la libreria no esta
 * instalada (no se descarga nada: el test no instala dependencias).
 */
function findInstalledChromium() {
    const cache = path.join(process.env.HOME || '/root', '.cache', 'ms-playwright');
    if (!fs.existsSync(cache)) return null;
    const patterns = [
        { dir: /^chromium-(\d+)$/, bin: 'chrome-linux64/chrome' },
        { dir: /^chromium_headless_shell-(\d+)$/, bin: 'chrome-headless-shell-linux64/chrome-headless-shell' },
        { dir: /^chromium-(\d+)$/, bin: 'chrome-linux/chrome' },
        { dir: /^chromium_headless_shell-(\d+)$/, bin: 'chrome-headless-shell-linux/chrome-headless-shell' }
    ];
    const found = [];
    for (const entry of fs.readdirSync(cache)) {
        for (const p of patterns) {
            const m = p.dir.exec(entry);
            if (!m) continue;
            const bin = path.join(cache, entry, p.bin);
            if (fs.existsSync(bin)) found.push({ version: Number(m[1]), bin });
        }
    }
    if (!found.length) return null;
    // el mas reciente
    found.sort((a, b) => b.version - a.version);
    return found[0].bin;
}

async function launchBrowser(chromium) {
    const opts = {
        headless: true,
        args: [
            '--force-device-scale-factor=1',
            '--disable-lcd-text',
            '--font-render-hinting=none',
            '--hide-scrollbars',
            '--mute-audio',
            '--disable-gpu'
        ]
    };
    try {
        return await chromium.launch(opts);
    } catch (e) {
        const bin = findInstalledChromium();
        if (!bin) throw e;
        console.log('   (la version de chromium que pide playwright no esta instalada; ' +
            'se usa ' + bin + ')');
        return await chromium.launch({ ...opts, executablePath: bin });
    }
}

// ---------------------------------------------------------------------------
// Comprobación extra: el BUILD tiene que funcionar con file:// (doble clic)
// ---------------------------------------------------------------------------

/**
 * Los módulos ES se cargan con fetch, y fetch sobre file:// está bloqueado
 * por CORS. El build deshace esa dependencia, así que el fichero generado
 * tiene que arrancar con doble clic. Esta comprobación lo verifica.
 */
async function checkFileProtocol(browser) {
    const problems = [];
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errs = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push(e.message));

    await page.goto('file://' + BUILD_FILE, { waitUntil: 'load' });
    try {
        await page.waitForFunction(() => typeof window.onload === 'function', { timeout: 10000 });
        await page.click('#btn-start-game');
        await page.waitForFunction(
            () => document.getElementById('hud-level').textContent.indexOf('NVL 1/') === 0,
            { timeout: 10000 }
        );
    } catch (e) {
        problems.push('el build no arranca con file:// (doble clic): ' + e.message.split('\n')[0]);
    }
    if (errs.length) problems.push('el build da ' + errs.length + ' error(es) con file://: ' + errs.join(' | '));
    await context.close();
    return problems;
}

// ---------------------------------------------------------------------------
// Programa principal
// ---------------------------------------------------------------------------

async function main() {
    // El build se regenera siempre: asi la variante "build" reflects el estado
    // actual de los fuentes y el test no puede pasar con un dist/ obsoleto.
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

    const variants = [
        { key: 'original', nombre: 'ORIGINAL (monolito)', url: null },
        { key: 'modular', nombre: 'MODULAR (index.html + css/ + js/)', url: null },
        { key: 'build', nombre: 'BUILD (dist/rick-doom-c137.html)', url: null }
    ];

    const s1 = await startServer('/home/parz7val/Downloads', 'rick_doom_dimensi_n_c_137.html', 8791);
    const s2 = await startServer(ROOT, 'index.html', 8792);
    const s3 = await startServer(path.join(ROOT, 'dist'), 'rick-doom-c137.html', 8793);

    variants[0].url = 'http://127.0.0.1:' + s1.port + '/';
    variants[1].url = 'http://127.0.0.1:' + s2.port + '/';
    variants[2].url = 'http://127.0.0.1:' + s3.port + '/';

    console.log('Servidores levantados:');
    console.log('  original -> ' + variants[0].url + '  (puerto ' + s1.port + ')');
    console.log('  modular  -> ' + variants[1].url + '  (puerto ' + s2.port + ')');
    console.log('  build    -> ' + variants[2].url + '  (puerto ' + s3.port + ')');
    console.log('');

    const browser = await launchBrowser(chromium);

    const results = [];
    const fileProblems = [];
    try {
        for (const v of variants) {
            console.log('Ejecutando escenario: ' + v.nombre + ' ...');
            const r = await runScenario(browser, v);
            results.push({ ...v, ...r });
            console.log('   errores de consola: ' + r.consoleErrors.length +
                ' | errores de pagina: ' + r.pageErrors.length);
        }
        console.log('Comprobando que el build arranca con file:// (doble clic) ...');
        fileProblems.push(...await checkFileProtocol(browser));
        console.log('   ' + (fileProblems.length ? 'FALLO: ' + fileProblems.join(' | ') : 'OK'));
    } finally {
        await browser.close();
        s1.server.close();
        s2.server.close();
        s3.server.close();
    }

    // --- Construir la tabla de hashes ---
    const rows = [];
    for (const r of results) {
        const row = { variante: r.key };
        for (const id of CANVAS_IDS) {
            row['menu:' + id] = r.menuCanvases[id]
                ? short(sha256(Buffer.from(r.menuCanvases[id], 'base64'))) : 'n/d';
            row['juego:' + id] = r.gameCanvases[id]
                ? short(sha256(Buffer.from(r.gameCanvases[id], 'base64'))) : 'n/d';
        }
        row['menu:elemento'] = short(sha256(r.menuElement));
        row['juego:elemento'] = short(sha256(r.gameElement));
        row['menu:estado'] = short(sha256(JSON.stringify(r.menuState)));
        row['juego:estado'] = short(sha256(JSON.stringify(r.gameState)));
        row.erroresConsola = r.consoleErrors.length;
        row.erroresPagina = r.pageErrors.length;
        rows.push(row);
    }

    console.log('\n=== TABLA DE HASHES (sha256, 16 primeros hex) ===\n');
    const cols = ['variante', ...CANVAS_IDS.map(c => 'menu:' + c), 'menu:elemento', 'menu:estado',
        ...CANVAS_IDS.map(c => 'juego:' + c), 'juego:elemento', 'juego:estado'];
    const w = cols.map(c => Math.max(c.length, ...rows.map(r => String(r[c] ?? '').length)));
    const line = (cells) => '  ' + cells.map((c, i) => String(c).padEnd(w[i])).join(' | ');
    console.log(line(cols));
    console.log('  ' + w.map(x => '-'.repeat(x)).join('-+-'));
    for (const r of rows) console.log(line(cols.map(c => r[c] ?? '')));

    // --- Comparacion ---
    const problems = [];
    for (const col of cols.slice(1)) {
        const values = rows.map(r => r[col]);
        const unicos = new Set(values);
        if (unicos.size !== 1) {
            problems.push('hashes distintos en "' + col + '": ' + values.map((v, i) =>
                rows[i].variante + '=' + v).join(', '));
        }
    }
    for (const p of fileProblems) problems.push(p);
    for (const r of results) {
        if (r.consoleErrors.length) {
            problems.push(r.key + ': ' + r.consoleErrors.length + ' error(es) de consola: ' +
                r.consoleErrors.join(' | '));
        }
        if (r.pageErrors.length) {
            problems.push(r.key + ': ' + r.pageErrors.length + ' error(es) de pagina: ' +
                r.pageErrors.join(' | '));
        }
    }

    // Detalle del snapshot si no coincide
    const ref = results[0];
    for (const r of results.slice(1)) {
        const a = JSON.stringify(ref.gameState, null, 2);
        const b = JSON.stringify(r.gameState, null, 2);
        if (a !== b) {
            problems.push('el snapshot de estado difiere entre ' + ref.key + ' y ' + r.key);
            console.log('\n--- diferencia de estado (' + ref.key + ' vs ' + r.key + ') ---');
            const al = a.split('\n');
            const bl = b.split('\n');
            for (let i = 0; i < Math.max(al.length, bl.length); i++) {
                if (al[i] !== bl[i]) console.log('  ' + (al[i] ?? '') + '\n  ' + (bl[i] ?? ''));
            }
        }
    }

    console.log('');
    if (problems.length) {
        console.log('=== RESULTADO: FALLO ===');
        for (const p of problems) console.log('  - ' + p);
        return 1;
    }

    console.log('=== RESULTADO: OK ===');
    console.log('  Las tres variantes (original, modular y build) renderizan identico,');
    console.log('  comparten el mismo estado y no producen ningun error de consola.');
    return 0;
}

main().then((code) => process.exit(code)).catch((err) => {
    console.error('ERROR EN EL TEST DE PARIDAD:');
    console.error(err && err.stack ? err.stack : err);
    process.exit(1);
});
