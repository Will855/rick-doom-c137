#!/usr/bin/env node
// =============================================================================
// bench.mjs  (BENCH DE RENDIMIENTO, NO TOCA EL JUEGO)
//
// Banco de pruebas independiente para auditar el rendimiento de
// "RICK & DOOM: DIMENSION C-137".
//
// Este script NO modifica ni una linea del juego. Solo:
//   * sirve el repo por http (localhost),
//   * abre paginas con Playwright/Chromium,
//   * INSTRUMENTA el navegador (requestAnimationFrame, AudioContext,
//     CanvasRenderingContext2D) mediante addInitScript,
//   * llama a los modulos del juego por import dinamico (mismas instancias
//     que usa el juego: import('/js/render/raycaster.js') devuelve el modulo
//     ya cargado con el mismo estado),
//   * hace ABLA CION en vivo (anular una llamada de la API de canvas) para
//     medir cuanto del frame real depende de cada operacion,
//   * mide un PROTOTIPO OPTIMIZADO escrito aqui mismo (no en el juego) para
//     cuantificar con MEDIDAS el ahorro de cada idea de optimizacion.
//
// Limitaciones honestas del banco:
//   * Chromium headless rasteriza por software (SwiftShader): los tiempos de
//     Paint/Raster son indicativos, no representativos de una GPU real.
//   * performance.now() tiene resolucion de 100 us: las fases sub-milisegundo
//     se miden por AMORTIZACION (N ejecuciones / N) y, cuando importa, con un
//     FLUSH forzado (getImageData de 1 px) que hace que el navegador ejecute
//     de verdad el worklist de canvas.
//
// Uso:  node tools/bench.mjs [--out results.json]
// =============================================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '/home/parz7val/node_modules/playwright/index.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = (() => {
    const i = process.argv.indexOf('--out');
    return i >= 0 ? process.argv[i + 1] : '/tmp/rick-doom-bench.json';
})();

const MIME = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml'
};

// ---------------------------------------------------------------------------
function startServer(root) {
    return new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            let urlPath;
            try { urlPath = decodeURIComponent(req.url.split('?')[0]); } catch (e) { urlPath = '/'; }
            if (urlPath === '/') urlPath = '/index.html';
            if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
            const file = path.resolve(root, '.' + urlPath);
            if (!file.startsWith(path.resolve(root))) { res.writeHead(403); res.end('no'); return; }
            fs.readFile(file, (err, buf) => {
                if (err) { res.writeHead(404); res.end('404'); return; }
                res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
                res.end(buf);
            });
        });
        server.on('error', reject);
        server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
    });
}

function stats(list) {
    if (!list || !list.length) return null;
    const s = [...list].sort((a, b) => a - b);
    const q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    const mean = list.reduce((a, b) => a + b, 0) / list.length;
    const sd = Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / list.length);
    return {
        n: list.length, mean: +mean.toFixed(4), sd: +sd.toFixed(4),
        min: +s[0].toFixed(4), p50: +q(0.5).toFixed(4), p90: +q(0.9).toFixed(4),
        p95: +q(0.95).toFixed(4), p99: +q(0.99).toFixed(4), max: +s[s.length - 1].toFixed(4)
    };
}

// ---------------------------------------------------------------------------
// Instrumentacion inyectada
// ---------------------------------------------------------------------------
const INIT = `(() => {
  window.__frameTimes = [];
  window.__frameStamps = [];
  window.__flushAfterFrame = false;

  const origRAF = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function (cb) {
    return origRAF(function (ts) {
      const t0 = performance.now();
      window.__frameStamps.push(t0);
      cb(ts);
      window.__frameTimes.push(performance.now() - t0);
      if (window.__flushAfterFrame) {
        try { document.getElementById('game-canvas').getContext('2d').getImageData(0,0,1,1); } catch (e) {}
      }
    });
  };

  const P = CanvasRenderingContext2D.prototype;
  window.__patched = [];
  window.__origOps = Object.create(null);
  const OPS = ['fillRect','strokeRect','clearRect','fill','stroke','drawImage','putImageData','getImageData',
               'arc','ellipse','fillText','strokeText','beginPath','save','restore','translate','scale',
               'createRadialGradient','createLinearGradient'];
  window.__patchOps = function (names, canvasIdFilter) {
    for (const name of names) {
      if (typeof P[name] !== 'function') continue;
      if (!window.__origOps[name]) window.__origOps[name] = P[name];
      const orig = window.__origOps[name];
      window.__patched.push(name);
      Object.defineProperty(P, name, {
        configurable: true, writable: true,
        value: function (...args) {
          if (canvasIdFilter && this.canvas && this.canvas.id !== canvasIdFilter) return orig.apply(this, args);
          return undefined;
        }
      });
    }
  };
  window.__unpatchOps = function () {
    for (const name of window.__patched) {
      if (window.__origOps[name]) Object.defineProperty(P, name, { configurable: true, writable: true, value: window.__origOps[name] });
    }
    window.__patched = [];
  };

  window.__canvasOps = Object.create(null);
  for (const name of OPS) {
    if (typeof P[name] !== 'function') continue;
    const orig = P[name];
    Object.defineProperty(P, name, {
      configurable: true, writable: true,
      value: function (...args) { window.__canvasOps[name] = (window.__canvasOps[name] || 0) + 1; return orig.apply(this, args); }
    });
  }

  window.__audioNodes = Object.create(null);
  window.__audioNodeTotal = 0;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) {
    for (const name of ['createOscillator','createGain','createBufferSource','createBiquadFilter','createBuffer',
                        'createDynamicsCompressor','createStereoPanner','createDelay','createConvolver','createWaveShaper']) {
      if (typeof AC.prototype[name] !== 'function') continue;
      const orig = AC.prototype[name];
      Object.defineProperty(AC.prototype, name, {
        configurable: true, writable: true,
        value: function (...args) {
          window.__audioNodes[name] = (window.__audioNodes[name] || 0) + 1;
          window.__audioNodeTotal++;
          return orig.apply(this, args);
        }
      });
    }
  }

  window.__flush = function (c) { try { c.getImageData(0, 0, 1, 1); } catch (e) {} };

  // ---- shadowBlur / shadowColor: se pueden neutralizar para medir su coste ----
  window.__shadowDesc = Object.getOwnPropertyDescriptor(P, 'shadowBlur');
  window.__setShadow = function (on) {
    if (on) {
      Object.defineProperty(P, 'shadowBlur', window.__shadowDesc);
      return;
    }
    Object.defineProperty(P, 'shadowBlur', {
      configurable: true, get: function () { return 0; }, set: function () {}
    });
  };
})();`;

// ---------------------------------------------------------------------------
const PROFILES = {
    desktop: {
        label: 'Escritorio 1280x720 dpr=1',
        viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, throttle: 1
    },
    desktop6: {
        label: 'Escritorio 1280x720 dpr=1 CPU x6',
        viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, throttle: 6
    },
    mobile: {
        label: 'Movil 390x844 dpr=3 touch CPU x4',
        viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, throttle: 4
    },
    mobile6: {
        label: 'Movil 390x844 dpr=3 touch CPU x6',
        viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, throttle: 6
    }
};

// Cronometra una exportacion concreta de un modulo del juego.
async function benchExport(page, modulePath, exportName, n) {
    return await page.evaluate(async ({ modulePath, exportName, n }) => {
        const mod = await import(modulePath);
        const fn = mod[exportName];
        for (let i = 0; i < 30; i++) fn();
        const t0 = performance.now();
        for (let i = 0; i < n; i++) fn();
        return (performance.now() - t0) / n;
    }, { modulePath, exportName, n });
}

// ---------------------------------------------------------------------------
async function collectFrames(page, frames) {
    return await page.evaluate(async (frames) => {
        const sT = window.__frameTimes.length, sS = window.__frameStamps.length;
        await new Promise((resolve) => {
            function check() { if (window.__frameTimes.length - sT >= frames) return resolve(); requestAnimationFrame(check); }
            requestAnimationFrame(check);
        });
        const stamps = window.__frameStamps.slice(sS);
        const deltas = [];
        for (let i = 1; i < stamps.length; i++) deltas.push(stamps[i] - stamps[i - 1]);
        return { durations: window.__frameTimes.slice(sT), deltas };
    }, frames);
}

// ---------------------------------------------------------------------------
// M1: arranque
// ---------------------------------------------------------------------------
async function measureBoot(page) {
    const gen = await page.evaluate(async () => {
        const { generateAllAssets } = await import('/js/assets/assets.js');
        const runs = [];
        for (let i = 0; i < 9; i++) { const t0 = performance.now(); generateAllAssets(); runs.push(performance.now() - t0); }
        return runs;
    });
    const assets = await page.evaluate(async () => {
        const { Assets } = await import('/js/assets/assets.js');
        let bytes = 0, count = 0;
        for (const k of Object.keys(Assets.wallTextures)) { bytes += Assets.wallTextures[k].data.length; count++; }
        for (const k of Object.keys(Assets.sprites)) { bytes += Assets.sprites[k].data.length; count++; }
        bytes += Assets.portalFrames.length * Assets.portalFrames[0].data.length;
        count += Assets.portalFrames.length;
        return { bytes, count, wallTextures: Object.keys(Assets.wallTextures).length,
                 portalFrames: Assets.portalFrames.length, sprites: Object.keys(Assets.sprites).length };
    });
    const timing = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        const paints = {};
        for (const e of performance.getEntriesByType('paint')) paints[e.name] = +e.startTime.toFixed(2);
        return { responseEnd: nav && +nav.responseEnd.toFixed(2), domContentLoaded: nav && +nav.domContentLoadedEventEnd.toFixed(2),
                 loadEventEnd: nav && +nav.loadEventEnd.toFixed(2), paints };
    });
    return { generateAllAssets: stats(gen), generateAllAssetsRaw: gen, assets, timing };
}

// ---------------------------------------------------------------------------
// M1b: coste del MENU (fondo del portal animado a pantalla completa)
// ---------------------------------------------------------------------------
async function measureMenu(page) {
    const out = {};
    out.frameMenu = (await collectFrames(page, 150)).durations;
    out.portalBg = await page.evaluate(async () => {
        const pbg = await import('/js/ui/portalbg.js');
        const { state } = await import('/js/core/context.js');
        for (let i = 0; i < 30; i++) pbg.renderMenuPortalBg(state.time);
        const t0 = performance.now();
        for (let i = 0; i < 100; i++) pbg.renderMenuPortalBg(state.time + i * 0.016);
        return (performance.now() - t0) / 100;
    });
    out.portalBgFlush = await page.evaluate(async () => {
        const pbg = await import('/js/ui/portalbg.js');
        const { state } = await import('/js/core/context.js');
        const ctx = document.getElementById('portal-bg-canvas').getContext('2d');
        for (let i = 0; i < 10; i++) { pbg.renderMenuPortalBg(state.time); window.__flush(ctx); }
        const t0 = performance.now();
        for (let i = 0; i < 40; i++) { pbg.renderMenuPortalBg(state.time + i * 0.016); window.__flush(ctx); }
        return (performance.now() - t0) / 40;
    });
    out.size = await page.evaluate(() => {
        const c = document.getElementById('portal-bg-canvas');
        return { w: c.width, h: c.height, pixels: c.width * c.height };
    });
    return { frameMenu: stats(out.frameMenu), portalBg: +out.portalBg.toFixed(4),
             portalBgFlush: +out.portalBgFlush.toFixed(4), size: out.size };
}

// ---------------------------------------------------------------------------
// M2: coste por frame del bucle real
// ---------------------------------------------------------------------------
async function measureFrames(page) {
    const scenarios = {};
    async function run(label, frames) {
        await page.evaluate(() => { window.__frameTimes.length = 0; window.__frameStamps.length = 0; });
        const f = await collectFrames(page, frames);
        scenarios[label] = {
            js: stats(f.durations), delta: stats(f.deltas),
            fps: +(1000 / (f.deltas.reduce((a, b) => a + b, 0) / f.deltas.length)).toFixed(1)
        };
    }
    const mode0 = await page.evaluate(async () => (await import('/js/core/context.js')).state.mode);
    if (mode0 !== 'playing') { await page.click('#btn-start-game', { force: true }); await page.waitForTimeout(500); }

    await run('jugando_nivel1', 300);

    await page.evaluate(async () => {
        const { state } = await import('/js/core/context.js');
        window.__saved = { e: state.enemies, p: state.pickups, j: state.projectiles };
        state.enemies = []; state.pickups = []; state.projectiles = [];
    });
    await run('jugando_sin_sprites', 240);
    await page.evaluate(async () => {
        const { state } = await import('/js/core/context.js');
        state.enemies = window.__saved.e; state.pickups = window.__saved.p; state.projectiles = window.__saved.j;
    });
    await run('jugando_con_sprites_2', 240);

    await page.evaluate(async () => {
        const { state } = await import('/js/core/context.js'); state.showMinimap = false;
    });
    await run('jugando_sin_minimapa', 240);
    await page.evaluate(async () => {
        const { state } = await import('/js/core/context.js'); state.showMinimap = true;
    });

    // ---- PAUSA: el juego sigue renderizando el mundo 3D a pleno coste ----
    await page.keyboard.press('p');
    await page.waitForTimeout(400);
    const modePausa = await page.evaluate(async () => (await import('/js/core/context.js')).state.mode);
    await page.evaluate(() => { window.__frameTimes.length = 0; window.__frameStamps.length = 0; });
    const fPausa = await collectFrames(page, 180);
    scenarios['pausado_modo_' + modePausa] = {
        js: stats(fPausa.durations), delta: stats(fPausa.deltas),
        fps: +(1000 / (fPausa.deltas.reduce((a, b) => a + b, 0) / fPausa.deltas.length)).toFixed(1)
    };
    await page.keyboard.press('p');
    await page.waitForTimeout(400);

    // ---- frame con raster incluido (flush del canvas en cada frame) ----
    await page.evaluate(() => { window.__flushAfterFrame = true; window.__frameTimes.length = 0; window.__frameStamps.length = 0; });
    const f = await collectFrames(page, 200);
    scenarios['jugando_con_flush_raster'] = {
        js: stats(f.durations), delta: stats(f.deltas),
        fps: +(1000 / (f.deltas.reduce((a, b) => a + b, 0) / f.deltas.length)).toFixed(1)
    };
    await page.evaluate(() => { window.__flushAfterFrame = false; });
    return scenarios;
}

// ---------------------------------------------------------------------------
// M3: fases del frame + sub-fases del raycaster + PROTOTIPO OPTIMIZADO
// ---------------------------------------------------------------------------
async function measurePhases(page) {
    const r = await page.evaluate(async () => {
        const C = await import('/js/core/context.js');
        const { state, RENDER_W, RENDER_H, fbCtx, fbImage, fbPixels, fbCanvas, canvas, ctx, TEX_SIZE, Assets } = C;
        const ray = await import('/js/render/raycaster.js');
        const vm = await import('/js/render/viewmodel.js');
        const por = await import('/js/ui/portrait.js');
        const pbg = await import('/js/ui/portalbg.js');
        const upd = await import('/js/game/update.js');
        const lv = await import('/js/game/levels.js');

        function amort(fn, n) {
            for (let i = 0; i < 30; i++) fn();
            const t0 = performance.now();
            for (let i = 0; i < n; i++) fn();
            window.__flush(ctx);
            return (performance.now() - t0) / n;
        }
        function amortFlushEach(fn, n) {
            for (let i = 0; i < 10; i++) { fn(); window.__flush(ctx); }
            const t0 = performance.now();
            for (let i = 0; i < n; i++) { fn(); window.__flush(ctx); }
            return (performance.now() - t0) / n;
        }

        const out = {};
        out.render3DWorld = amort(() => ray.render3DWorld(), 150);
        out.renderOverlay2D = amort(() => vm.renderOverlay2D(), 300);
        out.renderRickPortrait = amort(() => por.renderRickPortrait(), 300);
        out.renderMenuPortalBg = amort(() => pbg.renderMenuPortalBg(state.time), 200);
        out.updateGame = amort(() => upd.updateGame(1 / 60), 120);
        out.render3DWorld_flushEach = amortFlushEach(() => ray.render3DWorld(), 60);
        out.renderOverlay2D_flushEach = amortFlushEach(() => vm.renderOverlay2D(), 120);

        const p = state.player;
        const halfH = RENDER_H >> 1;
        const dirX = Math.cos(p.angle), dirY = Math.sin(p.angle);
        const fovPlane = 0.66, planeX = -dirY * fovPlane, planeY = dirX * fovPlane;
        const lvl = lv.LEVELS[state.levelIndex];
        const [cR, cG, cB] = lvl.ceilingColor, [fR, fG, fB] = lvl.floorColor, [fogR, fogG, fogB] = lvl.fogColor;

        // A: relleno de suelo/techo tal cual lo hace el juego
        const skyLoop = () => {
            for (let y = 0; y < RENDER_H; y++) {
                const isCeiling = y < halfH;
                const distFactor = Math.abs(y - halfH) / halfH;
                const shade = Math.min(1, Math.pow(distFactor, 0.72) * 1.15);
                const r = (fogR + ((isCeiling ? cR : fR) - fogR) * shade) | 0;
                const g = (fogG + ((isCeiling ? cG : fG) - fogG) * shade) | 0;
                const b = (fogB + ((isCeiling ? cB : fB) - fogB) * shade) | 0;
                let idx = y * RENDER_W * 4;
                for (let x = 0; x < RENDER_W; x++) { fbPixels[idx] = r; fbPixels[idx+1] = g; fbPixels[idx+2] = b; fbPixels[idx+3] = 255; idx += 4; }
            }
        };
        out.sub_cieelo_actual = amort(skyLoop, 150);

        // A-optimizado: la rampa de suelo/techo es CONSTANTE por nivel -> se cachea
        //                en un Uint8Array y se copia con .set() (memcpy)
        const skyCache = new Uint8Array(RENDER_W * RENDER_H * 4);
        (function buildSky() {
            for (let y = 0; y < RENDER_H; y++) {
                const isCeiling = y < halfH;
                const distFactor = Math.abs(y - halfH) / halfH;
                const shade = Math.min(1, Math.pow(distFactor, 0.72) * 1.15);
                const r = (fogR + ((isCeiling ? cR : fR) - fogR) * shade) | 0;
                const g = (fogG + ((isCeiling ? cG : fG) - fogG) * shade) | 0;
                const b = (fogB + ((isCeiling ? cB : fB) - fogB) * shade) | 0;
                let idx = y * RENDER_W * 4;
                for (let x = 0; x < RENDER_W; x++) { skyCache[idx] = r; skyCache[idx+1] = g; skyCache[idx+2] = b; skyCache[idx+3] = 255; idx += 4; }
            }
        })();
        out.sub_cieelo_cacheado = amort(() => { fbPixels.set(skyCache); }, 300);

        // B: solo DDA
        out.sub_dda = amort(() => {
            for (let x = 0; x < RENDER_W; x++) {
                const cameraX = (2 * x) / RENDER_W - 1;
                const rayDirX = dirX + planeX * cameraX, rayDirY = dirY + planeY * cameraX;
                let mapX = Math.floor(p.x), mapY = Math.floor(p.y);
                const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
                const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);
                let stepX, stepY, sideDistX, sideDistY;
                if (rayDirX < 0) { stepX = -1; sideDistX = (p.x - mapX) * deltaDistX; } else { stepX = 1; sideDistX = (mapX + 1.0 - p.x) * deltaDistX; }
                if (rayDirY < 0) { stepY = -1; sideDistY = (p.y - mapY) * deltaDistY; } else { stepY = 1; sideDistY = (mapY + 1.0 - p.y) * deltaDistY; }
                let hit = 0, side = 0, steps = 0;
                while (hit === 0 && steps < 48) {
                    if (sideDistX < sideDistY) { sideDistX += deltaDistX; mapX += stepX; side = 0; }
                    else { sideDistY += deltaDistY; mapY += stepY; side = 1; }
                    if (mapX < 0 || mapY < 0 || mapX >= state.mapW || mapY >= state.mapH) { hit = 1; break; }
                    if (state.map[mapY][mapX] > 0) hit = state.map[mapY][mapX];
                    steps++;
                }
                const d = Math.max(0.08, side === 0 ? (sideDistX - deltaDistX) : (sideDistY - deltaDistY));
                if (d < -1) throw new Error('x');
            }
        }, 150);

        // C: escritura de textura de muro (sub-bucle del raycaster, aislado)
        function wallWriteOnly() {
            // replica: recorre las columnas como el juego y escribe la textura
            for (let x = 0; x < RENDER_W; x++) {
                const cameraX = (2 * x) / RENDER_W - 1;
                const rayDirX = dirX + planeX * cameraX, rayDirY = dirY + planeY * cameraX;
                let mapX = Math.floor(p.x), mapY = Math.floor(p.y);
                const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
                const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);
                let stepX, stepY, sideDistX, sideDistY;
                if (rayDirX < 0) { stepX = -1; sideDistX = (p.x - mapX) * deltaDistX; } else { stepX = 1; sideDistX = (mapX + 1.0 - p.x) * deltaDistX; }
                if (rayDirY < 0) { stepY = -1; sideDistY = (p.y - mapY) * deltaDistY; } else { stepY = 1; sideDistY = (mapY + 1.0 - p.y) * deltaDistY; }
                let hit = 0, side = 0, steps = 0;
                while (hit === 0 && steps < 48) {
                    if (sideDistX < sideDistY) { sideDistX += deltaDistX; mapX += stepX; side = 0; }
                    else { sideDistY += deltaDistY; mapY += stepY; side = 1; }
                    if (mapX < 0 || mapY < 0 || mapX >= state.mapW || mapY >= state.mapH) { hit = 1; break; }
                    if (state.map[mapY][mapX] > 0) hit = state.map[mapY][mapX];
                    steps++;
                }
                const perpWallDist = Math.max(0.08, side === 0 ? (sideDistX - deltaDistX) : (sideDistY - deltaDistY));
                const lineHeight = Math.floor(RENDER_H / perpWallDist);
                let drawStart = Math.floor(-lineHeight / 2 + halfH);
                let drawEnd = Math.floor(lineHeight / 2 + halfH);
                if (drawStart < 0) drawStart = 0;
                if (drawEnd >= RENDER_H) drawEnd = RENDER_H - 1;
                let wallX = side === 0 ? (p.y + perpWallDist * rayDirY) : (p.x + perpWallDist * rayDirX);
                wallX -= Math.floor(wallX);
                let texX = Math.floor(wallX * TEX_SIZE);
                if (side === 0 && rayDirX > 0) texX = TEX_SIZE - texX - 1;
                if (side === 1 && rayDirY < 0) texX = TEX_SIZE - texX - 1;
                texX = Math.max(0, Math.min(TEX_SIZE - 1, texX));
                const tex = Assets.wallTextures[hit] || Assets.wallTextures[1];
                const texData = tex.data;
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
        }
        out.sub_muro_textura = amort(wallWriteOnly, 150);

        // D: volcado del framebuffer y escalado
        out.sub_blit = amort(() => { fbCtx.putImageData(fbImage, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(fbCanvas, 0, 0, canvas.width, canvas.height); }, 150);
        out.sub_putImageData = amort(() => { fbCtx.putImageData(fbImage, 0, 0); }, 300);
        out.sub_drawImage = amort(() => { ctx.imageSmoothingEnabled = false; ctx.drawImage(fbCanvas, 0, 0, canvas.width, canvas.height); }, 300);
        out.sub_drawImage_flush = amortFlushEach(() => { ctx.drawImage(fbCanvas, 0, 0, canvas.width, canvas.height); }, 60);

        // escalado a distintos backings (simula lo que pasaria con DPR 1/2/3)
        const sc = {};
        for (const m of [1, 2, 3]) {
            const w = canvas.width * m, h = canvas.height * m;
            sc['x' + m] = amortFlushEach(() => { ctx.drawImage(fbCanvas, 0, 0, w, h); }, 40);
        }
        out.sub_escalado_por_dpr = sc;

        // E: coste de los sprites (render3DWorld con y sin sprites)
        const savedE = state.enemies.slice(), savedP = state.pickups.slice(), savedJ = state.projectiles.slice();
        state.enemies = []; state.pickups = []; state.projectiles = [];
        out.sub_raycast_sin_sprites = amort(() => ray.render3DWorld(), 150);
        state.enemies = savedE; state.pickups = savedP; state.projectiles = savedJ;
        out.sub_raycast_con_sprites = amort(() => ray.render3DWorld(), 150);

        // ---- PROTOTIPO OPTIMIZADO (escrito en el bench, NO en el juego) ----
        // Idea 1: cachear la rampa de suelo/techo por nivel y copiarla con .set()
        // Idea 2: framebuffer de 480x270 como canvas VISIBLE escalado por CSS
        //         (elimina el drawImage de escalado; lo hace el compositor)
        // Se mide el coste de la parte de JS con un canvas de 480x270.
        const small = document.createElement('canvas'); small.width = RENDER_W; small.height = RENDER_H;
        const smallCtx = small.getContext('2d', { alpha: false });
        out.opt_putImageData_480x270_directo = amort(() => { smallCtx.putImageData(fbImage, 0, 0); }, 300);
        out.opt_ruta_actual_put_draw = amort(() => { fbCtx.putImageData(fbImage, 0, 0); ctx.drawImage(fbCanvas, 0, 0, canvas.width, canvas.height); }, 150);

        // Idea 3: sprite draw con Uint32 (un store por pixel) + mascara de opacidad
        const LE = (() => { const b = new ArrayBuffer(4); new Uint32Array(b)[0] = 0x01020304; return new Uint8Array(b)[0] === 4; })();
        const u32 = LE ? new Uint32Array(fbImage.data.buffer) : null;
        const packedTex = {};
        for (const k of Object.keys(Assets.wallTextures)) {
            const d = Assets.wallTextures[k].data, n = d.length / 4;
            const u = new Uint32Array(n);
            for (let i = 0; i < n; i++) u[i] = (d[i*4+3] << 24) | (d[i*4+2] << 16) | (d[i*4+1] << 8) | d[i*4];
            packedTex[k] = u;
        }
        out.le_endian = LE;
        out.opt_packed_texture_bytes = Object.values(packedTex).reduce((a, u) => a + u.byteLength, 0);

        return {
            values: out,
            meta: {
                canvasW: canvas.width, canvasH: canvas.height,
                cssW: document.getElementById('viewport-wrapper').clientWidth,
                cssH: document.getElementById('viewport-wrapper').clientHeight,
                dpr: window.devicePixelRatio, enemies: state.enemies.length, pickups: state.pickups.length,
                mapW: state.mapW, mapH: state.mapH, fbBytes: fbImage.data.length, mode: state.mode
            }
        };
    });
    const res = {};
    for (const k of Object.keys(r.values)) {
        const v = r.values[k];
        if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
            res[k] = Object.fromEntries(Object.entries(v).map(([kk, vv]) =>
                [kk, typeof vv === 'number' ? +vv.toFixed(4) : vv]));
        } else if (typeof v === 'number') {
            res[k] = +v.toFixed(4);
        } else {
            res[k] = v;
        }
    }
    res.meta = r.meta;
    return res;
}

// ---------------------------------------------------------------------------
// M3b: PROTOTIPOS de optimizacion (escritos aqui, NO en el juego)
//   P1: cachear la rampa de suelo/techo por nivel -> fbPixels.set() (memcpy)
//   P2: escribir los pixeles de muro con una vista Uint32Array (1 store/pixel)
//   Se comprueba que el resultado es IDENTICO pixel a pixel y se mide el ahorro.
// ---------------------------------------------------------------------------
async function measurePrototypes(page) {
    return await page.evaluate(async () => {
        const C = await import('/js/core/context.js');
        const { state, RENDER_W, RENDER_H, fbImage, fbPixels, fbCtx, fbCanvas, canvas, ctx, TEX_SIZE, Assets } = C;
        const ray = await import('/js/render/raycaster.js');
        const lv = await import('/js/game/levels.js');
        const LE = (() => { const b = new ArrayBuffer(4); new Uint32Array(b)[0] = 0x01020304; return new Uint8Array(b)[0] === 4; })();
        const u32 = LE ? new Uint32Array(fbImage.data.buffer) : null;

        function amort(fn, n) {
            for (let i = 0; i < 30; i++) fn();
            const t0 = performance.now();
            for (let i = 0; i < n; i++) fn();
            window.__flush(ctx);
            return (performance.now() - t0) / n;
        }

        const p = state.player;
        const halfH = RENDER_H >> 1;
        const dirX = Math.cos(p.angle), dirY = Math.sin(p.angle);
        const fovPlane = 0.66, planeX = -dirY * fovPlane, planeY = dirX * fovPlane;
        const lvl = lv.LEVELS[state.levelIndex];
        const [cR, cG, cB] = lvl.ceilingColor, [fR, fG, fB] = lvl.floorColor, [fogR, fogG, fogB] = lvl.fogColor;

        // ---- cache de la rampa de suelo/techo (constante por nivel) ----
        const skyCache = new Uint8Array(RENDER_W * RENDER_H * 4);
        for (let y = 0; y < RENDER_H; y++) {
            const isCeiling = y < halfH;
            const distFactor = Math.abs(y - halfH) / halfH;
            const shade = Math.min(1, Math.pow(distFactor, 0.72) * 1.15);
            const r = (fogR + ((isCeiling ? cR : fR) - fogR) * shade) | 0;
            const g = (fogG + ((isCeiling ? cG : fG) - fogG) * shade) | 0;
            const b = (fogB + ((isCeiling ? cB : fB) - fogB) * shade) | 0;
            let idx = y * RENDER_W * 4;
            for (let x = 0; x < RENDER_W; x++) { skyCache[idx] = r; skyCache[idx+1] = g; skyCache[idx+2] = b; skyCache[idx+3] = 255; idx += 4; }
        }

        // ---- render3DWorld ORIGINAL (bucle de cielo, sin sprites) = P0 ----
        function renderP0() {
            for (let y = 0; y < RENDER_H; y++) {
                const isCeiling = y < halfH;
                const distFactor = Math.abs(y - halfH) / halfH;
                const shade = Math.min(1, Math.pow(distFactor, 0.72) * 1.15);
                const r = (fogR + ((isCeiling ? cR : fR) - fogR) * shade) | 0;
                const g = (fogG + ((isCeiling ? cG : fG) - fogG) * shade) | 0;
                const b = (fogB + ((isCeiling ? cB : fB) - fogB) * shade) | 0;
                let idx = y * RENDER_W * 4;
                for (let x = 0; x < RENDER_W; x++) { fbPixels[idx] = r; fbPixels[idx+1] = g; fbPixels[idx+2] = b; fbPixels[idx+3] = 255; idx += 4; }
            }
            renderCuerpos();
        }

        // ---- cuerpos de muro + volcado (comun a P0/P1/P2) ----
        function renderCuerpos() {
            const p2 = state.player;
            const dirX2 = Math.cos(p2.angle), dirY2 = Math.sin(p2.angle);
            const planeX2 = -dirY2 * fovPlane, planeY2 = dirX2 * fovPlane;
            for (let x = 0; x < RENDER_W; x++) {
                const cameraX = (2 * x) / RENDER_W - 1;
                const rayDirX = dirX2 + planeX2 * cameraX, rayDirY = dirY2 + planeY2 * cameraX;
                let mapX = Math.floor(p2.x), mapY = Math.floor(p2.y);
                const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
                const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);
                let stepX, stepY, sideDistX, sideDistY;
                if (rayDirX < 0) { stepX = -1; sideDistX = (p2.x - mapX) * deltaDistX; } else { stepX = 1; sideDistX = (mapX + 1.0 - p2.x) * deltaDistX; }
                if (rayDirY < 0) { stepY = -1; sideDistY = (p2.y - mapY) * deltaDistY; } else { stepY = 1; sideDistY = (mapY + 1.0 - p2.y) * deltaDistY; }
                let hit = 0, side = 0, steps = 0;
                while (hit === 0 && steps < 48) {
                    if (sideDistX < sideDistY) { sideDistX += deltaDistX; mapX += stepX; side = 0; }
                    else { sideDistY += deltaDistY; mapY += stepY; side = 1; }
                    if (mapX < 0 || mapY < 0 || mapX >= state.mapW || mapY >= state.mapH) { hit = 1; break; }
                    if (state.map[mapY][mapX] > 0) hit = state.map[mapY][mapX];
                    steps++;
                }
                const perpWallDist = Math.max(0.08, side === 0 ? (sideDistX - deltaDistX) : (sideDistY - deltaDistY));
                const lineHeight = Math.floor(RENDER_H / perpWallDist);
                let drawStart = Math.floor(-lineHeight / 2 + halfH);
                let drawEnd = Math.floor(lineHeight / 2 + halfH);
                if (drawStart < 0) drawStart = 0;
                if (drawEnd >= RENDER_H) drawEnd = RENDER_H - 1;
                let wallX = side === 0 ? (p2.y + perpWallDist * rayDirY) : (p2.x + perpWallDist * rayDirX);
                wallX -= Math.floor(wallX);
                let texX = Math.floor(wallX * TEX_SIZE);
                if (side === 0 && rayDirX > 0) texX = TEX_SIZE - texX - 1;
                if (side === 1 && rayDirY < 0) texX = TEX_SIZE - texX - 1;
                texX = Math.max(0, Math.min(TEX_SIZE - 1, texX));
                const tex = Assets.wallTextures[hit] || Assets.wallTextures[1];
                const texData = tex.data;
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
            fbCtx.putImageData(fbImage, 0, 0);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(fbCanvas, 0, 0, canvas.width, canvas.height);
        }

        // ---- render3DWorld con la rampa cacheada (P1) ----
        function renderP1() {
            fbPixels.set(skyCache);
            renderCuerpos();
        }

        // ---- render3DWorld con Uint32 en el bucle de muro (P2) ----
        function renderP2() {
            fbPixels.set(skyCache);
            const p2 = state.player;
            const dirX2 = Math.cos(p2.angle), dirY2 = Math.sin(p2.angle);
            const planeX2 = -dirY2 * fovPlane, planeY2 = dirX2 * fovPlane;
            for (let x = 0; x < RENDER_W; x++) {
                const cameraX = (2 * x) / RENDER_W - 1;
                const rayDirX = dirX2 + planeX2 * cameraX, rayDirY = dirY2 + planeY2 * cameraX;
                let mapX = Math.floor(p2.x), mapY = Math.floor(p2.y);
                const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
                const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);
                let stepX, stepY, sideDistX, sideDistY;
                if (rayDirX < 0) { stepX = -1; sideDistX = (p2.x - mapX) * deltaDistX; } else { stepX = 1; sideDistX = (mapX + 1.0 - p2.x) * deltaDistX; }
                if (rayDirY < 0) { stepY = -1; sideDistY = (p2.y - mapY) * deltaDistY; } else { stepY = 1; sideDistY = (mapY + 1.0 - p2.y) * deltaDistY; }
                let hit = 0, side = 0, steps = 0;
                while (hit === 0 && steps < 48) {
                    if (sideDistX < sideDistY) { sideDistX += deltaDistX; mapX += stepX; side = 0; }
                    else { sideDistY += deltaDistY; mapY += stepY; side = 1; }
                    if (mapX < 0 || mapY < 0 || mapX >= state.mapW || mapY >= state.mapH) { hit = 1; break; }
                    if (state.map[mapY][mapX] > 0) hit = state.map[mapY][mapX];
                    steps++;
                }
                const perpWallDist = Math.max(0.08, side === 0 ? (sideDistX - deltaDistX) : (sideDistY - deltaDistY));
                const lineHeight = Math.floor(RENDER_H / perpWallDist);
                let drawStart = Math.floor(-lineHeight / 2 + halfH);
                let drawEnd = Math.floor(lineHeight / 2 + halfH);
                if (drawStart < 0) drawStart = 0;
                if (drawEnd >= RENDER_H) drawEnd = RENDER_H - 1;
                let wallX = side === 0 ? (p2.y + perpWallDist * rayDirY) : (p2.x + perpWallDist * rayDirX);
                wallX -= Math.floor(wallX);
                let texX = Math.floor(wallX * TEX_SIZE);
                if (side === 0 && rayDirX > 0) texX = TEX_SIZE - texX - 1;
                if (side === 1 && rayDirY < 0) texX = TEX_SIZE - texX - 1;
                texX = Math.max(0, Math.min(TEX_SIZE - 1, texX));
                const tex = Assets.wallTextures[hit] || Assets.wallTextures[1];
                const texData = tex.data;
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
                    u32[pIdx >> 2] = (255 << 24) |
                        (((texData[tIdx + 2] * light + fogB * (1 - fogFactor)) | 0) << 16) |
                        (((texData[tIdx + 1] * light + fogG * (1 - fogFactor)) | 0) << 8) |
                        ((texData[tIdx] * light + fogR * (1 - fogFactor)) | 0);
                }
            }
            fbCtx.putImageData(fbImage, 0, 0);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(fbCanvas, 0, 0, canvas.width, canvas.height);
        }

        // ---- comprobacion de identidad pixel a pixel ----
        function checksum(a) {
            let h = 2166136261 >>> 0;
            for (let i = 0; i < a.length; i += 4) { h ^= a[i]; h = Math.imul(h, 16777619) >>> 0; h ^= a[i+1]; h = Math.imul(h, 16777619) >>> 0; h ^= a[i+2]; h = Math.imul(h, 16777619) >>> 0; }
            return h;
        }
        renderP0();
        const ref = fbPixels.slice();
        renderP1();
        const p1buf = fbPixels.slice();
        let p1igual = true, p1diff = 0;
        for (let i = 0; i < ref.length; i++) if (ref[i] !== p1buf[i]) { p1igual = false; p1diff++; }
        renderP2();
        const p2buf = fbPixels.slice();
        let p2igual = true, p2diff = 0;
        for (let i = 0; i < ref.length; i++) if (ref[i] !== p2buf[i]) { p2igual = false; p2diff++; }

        return {
            tiempoOriginal: amort(() => ray.render3DWorld(), 150),
            tiempoP1_cache_cieelo: amort(() => renderP1(), 150),
            tiempoP2_uint32: amort(() => renderP2(), 150),
            p1_pixels_identicos: p1igual, p1_bytes_distintos: p1diff,
            p2_pixels_identicos: p2igual, p2_bytes_distintos: p2diff,
            refChecksum: checksum(ref),
            le: LE,
            bytesFramebuffer: fbImage.data.length
        };
    });
}

// ---------------------------------------------------------------------------
// M4: ablation en vivo
// ---------------------------------------------------------------------------
async function measureAblation(page) {
    const scen = {};
    async function run(label, patch, canvasIdFilter) {
        await page.evaluate(({ patch, canvasIdFilter }) => {
            window.__unpatchOps();
            if (patch && patch.length) window.__patchOps(patch, canvasIdFilter || null);
        }, { patch, canvasIdFilter });
        await page.evaluate(() => { window.__frameTimes.length = 0; window.__frameStamps.length = 0; });
        const f = await collectFrames(page, 200);
        scen[label] = { js: stats(f.durations) };
    }
    await run('baseline', []);
    await run('sin_drawImage', ['drawImage']);
    await run('sin_putImageData', ['putImageData']);
    await run('sin_blit_completo', ['drawImage', 'putImageData']);
    await run('sin_fillRect', ['fillRect']);
    await run('sin_vectores', ['arc', 'ellipse', 'fill', 'stroke']);
    await page.evaluate(() => window.__setShadow(false));
    await page.evaluate(() => { window.__frameTimes.length = 0; window.__frameStamps.length = 0; });
    const fShadow = await collectFrames(page, 200);
    scen['sin_shadowBlur'] = { js: stats(fShadow.durations) };
    await page.evaluate(() => window.__setShadow(true));
    await run('sin_retrato_rick', ['fillRect', 'strokeRect', 'clearRect', 'fill', 'stroke', 'arc', 'ellipse', 'beginPath'], 'rick-canvas');
    await run('sin_sin_vectores_rick', ['fillRect', 'strokeRect', 'clearRect', 'fill', 'stroke', 'arc', 'ellipse', 'beginPath'], 'rick-canvas');
    await run('restaurado', []);
    await page.evaluate(async () => { (await import('/js/core/context.js')).state.showMinimap = false; });
    await page.evaluate(() => { window.__frameTimes.length = 0; window.__frameStamps.length = 0; });
    const f = await collectFrames(page, 200);
    scen['minimapa_off_flag'] = { js: stats(f.durations) };
    await page.evaluate(async () => { (await import('/js/core/context.js')).state.showMinimap = true; });
    return scen;
}

// ---------------------------------------------------------------------------
// M5: memoria
// ---------------------------------------------------------------------------
async function measureMemory(page, client) {
    const heap = await page.evaluate(async () => {
        const read = () => performance.memory ? { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize } : null;
        const before = read();
        await new Promise(res => { let n = 0; function step() { if (++n >= 300) return res(); requestAnimationFrame(step); } requestAnimationFrame(step); });
        const after = read();
        return { before, after, heapDeltaPerFrame: before && after ? (after.used - before.used) / 300 : null };
    });
    await client.send('HeapProfiler.enable');
    await client.send('HeapProfiler.startSampling', { samplingInterval: 16384 });
    await page.evaluate(async () => {
        await new Promise(res => { let n = 0; function step() { if (++n >= 200) return res(); requestAnimationFrame(step); } requestAnimationFrame(step); });
    });
    const { profile } = await client.send('HeapProfiler.stopSampling');
    let total = 0; const byFn = {};
    (function walk(n) {
        total += n.selfSize || 0;
        const cf = n.callFrame;
        if (cf && cf.functionName) byFn[cf.functionName] = (byFn[cf.functionName] || 0) + (n.selfSize || 0);
        for (const c of (n.children || [])) walk(c);
    })(profile.head);
    const top = Object.entries(byFn).sort((a, b) => b[1] - a[1]).slice(0, 12);
    return { heap, alloc: { totalSampledBytes: total, frames: 200, bytesPerFrame: Math.round(total / 200),
        topFunctions: top.map(([fn, bytes]) => ({ fn, bytes })) } };
}

// ---------------------------------------------------------------------------
// M6: audio
// ---------------------------------------------------------------------------
async function measureAudio(page) {
    return await page.evaluate(async () => {
        const { audio } = await import('/js/core/context.js');
        const res = {};
        audio.init();
        res.ctxState = audio.ctx ? audio.ctx.state : 'sin contexto';
        res.sampleRate = audio.ctx ? audio.ctx.sampleRate : null;
        if (!audio.ctx) return res;
        function measure(fn, n) {
            window.__audioNodes = Object.create(null); window.__audioNodeTotal = 0;
            const t0 = performance.now();
            for (let i = 0; i < n; i++) fn();
            const ms = performance.now() - t0;
            return { calls: n, totalNodes: window.__audioNodeTotal, nodesPerCall: +(window.__audioNodeTotal / n).toFixed(2),
                     breakdown: { ...window.__audioNodes }, totalMs: +ms.toFixed(2), msPerCall: +(ms / n).toFixed(4) };
        }
        res.laser = measure(() => audio.playLaser(), 200);
        res.shotgun = measure(() => audio.playShotgun(), 200);
        res.pickup = measure(() => audio.playPickup(), 200);
        res.enemyHurt = measure(() => audio.playEnemyHurt(), 200);
        res.enemyDeath = measure(() => audio.playEnemyDeath(false), 200);
        res.portalOpen = measure(() => audio.playPortalOpen(), 200);
        window.__audioNodes = Object.create(null); window.__audioNodeTotal = 0;
        audio.startMusic();
        await new Promise(r => setTimeout(r, 4000));
        audio.stopMusic();
        res.music = { seconds: 4, totalNodes: window.__audioNodeTotal,
                      nodesPerSecond: +(window.__audioNodeTotal / 4).toFixed(1), breakdown: { ...window.__audioNodes } };
        res.noiseBufferBytes = audio.noiseBuffer ? audio.noiseBuffer.length * 4 : 0;
        const W = (await import('/js/game/levels.js')).WEAPONS;
        res.weaponCooldowns = W.map(w => ({ name: w.name, cooldown: w.cooldown }));
        res.sostenidoLaserNodosPorSegundo = +(res.laser.nodesPerCall / W[0].cooldown).toFixed(1);
        return res;
    });
}

// ---------------------------------------------------------------------------
// M7: censo de operaciones de canvas por frame
// ---------------------------------------------------------------------------
async function measureCanvasOps(page) {
    return await page.evaluate(async () => {
        const { state } = await import('/js/core/context.js');
        window.__canvasOps = Object.create(null);
        const N = 60;
        await new Promise(res => { let n = 0; function step() { if (++n >= N) return res(); requestAnimationFrame(step); } requestAnimationFrame(step); });
        const perFrame = {};
        for (const k of Object.keys(window.__canvasOps)) perFrame[k] = Math.round(window.__canvasOps[k] / N);
        return { perFrame, enemies: state.enemies.length, pickups: state.pickups.length, mapW: state.mapW, mapH: state.mapH };
    });
}

// ---------------------------------------------------------------------------
// M8: traza del navegador (Paint / Raster / Task) por frame
// ---------------------------------------------------------------------------
async function measureTrace(client, page, frames) {
    const chunks = [];
    const onData = ev => { if (ev && Array.isArray(ev.value)) chunks.push(...ev.value); };
    client.on('Tracing.dataCollected', onData);
    const complete = new Promise(res => client.once('Tracing.tracingComplete', res));
    await client.send('Tracing.start', {
        categories: 'devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.frame',
        transferMode: 'ReportEvents'
    });
    await page.evaluate(async (frames) => {
        await new Promise(res => { let n = 0; function step() { if (++n >= frames) return res(); requestAnimationFrame(step); } requestAnimationFrame(step); });
    }, frames);
    await client.send('Tracing.end');
    await complete;
    client.off('Tracing.dataCollected', onData);
    const buckets = {};
    for (const e of chunks) {
        if (e.ph !== 'X' || !e.dur) continue;
        buckets[e.name] = (buckets[e.name] || 0) + e.dur / 1000;
    }
    const interesting = ['RunTask', 'Paint', 'RasterTask', 'CompositeLayers', 'UpdateLayerTree',
        'FireAnimationFrame', 'FunctionCall', 'EventDispatch', 'HitTest', 'Layout', 'ParseHTML', 'Commit'];
    const out = {};
    for (const k of interesting) if (buckets[k] !== undefined) out[k] = +(buckets[k] / frames).toFixed(4);
    const others = Object.entries(buckets).filter(([k]) => !interesting.includes(k)).sort((a, b) => b[1] - a[1]).slice(0, 8)
        .map(([k, v]) => ({ name: k, msPorFrame: +(v / frames).toFixed(4) }));
    return { perFrameMs: out, otros: others, frames, events: chunks.length };
}

// ---------------------------------------------------------------------------
const results = { meta: { when: new Date().toISOString(), node: process.version }, profiles: {} };

const { server, port } = await startServer(ROOT);
const base = `http://127.0.0.1:${port}`;
const CHROME = process.env.BENCH_CHROME || '/home/parz7val/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome';

const browser = await chromium.launch({
    headless: true, executablePath: CHROME,
    args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc']
});

for (const key of Object.keys(PROFILES)) {
    const prof = PROFILES[key];
    console.log(`\n================ ${prof.label} ================`);
    const context = await browser.newContext({
        viewport: prof.viewport, deviceScaleFactor: prof.deviceScaleFactor,
        isMobile: prof.isMobile, hasTouch: prof.hasTouch
    });
    await context.addInitScript(INIT);
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });

    const client = await context.newCDPSession(page);
    if (prof.throttle > 1) await client.send('Emulation.setCPUThrottlingRate', { rate: prof.throttle });

    const t0 = Date.now();
    await page.goto(base + '/index.html', { waitUntil: 'load' });
    const loadWall = Date.now() - t0;
    await page.waitForTimeout(500);

    const P = { label: prof.label, profile: key, throttle: prof.throttle, loadWallMs: loadWall };
    P.boot = await measureBoot(page);
    console.log(`  generateAllAssets: media ${P.boot.generateAllAssets.mean} ms | p95 ${P.boot.generateAllAssets.p95} | carga ${loadWall} ms`);

    // ---- coste del MENU (antes de pulsar "jugar") ----
    P.menu = await measureMenu(page);
    console.log(`  menu: frame JS ${P.menu.frameMenu.mean} ms | portalBg ${P.menu.portalBg} ms (flush ${P.menu.portalBgFlush}) | lienzo ${P.menu.size.w}x${P.menu.size.h}`);

    await page.click('#btn-start-game', { force: true });
    await page.waitForTimeout(700);

    P.phases = await measurePhases(page);
    console.log(`  fases(ms): 3D=${P.phases.render3DWorld} overlay=${P.phases.renderOverlay2D} retrato=${P.phases.renderRickPortrait} update=${P.phases.updateGame}`);
    console.log(`  sub(ms):   cielo=${P.phases.sub_cieelo_actual} cieloCache=${P.phases.sub_cieelo_cacheado} dda=${P.phases.sub_dda} muro=${P.phases.sub_muro_textura}`);
    console.log(`  sub(ms):   blit=${P.phases.sub_blit} put=${P.phases.sub_putImageData} draw=${P.phases.sub_drawImage} 3D_sinSprites=${P.phases.sub_raycast_sin_sprites} 3D_conSprites=${P.phases.sub_raycast_con_sprites}`);
    console.log(`  meta:      canvas ${P.phases.meta.canvasW}x${P.phases.meta.canvasH} dpr=${P.phases.meta.dpr} enemigos=${P.phases.meta.enemies} mapa=${P.phases.meta.mapW}x${P.phases.meta.mapH}`);

    P.frames = await measureFrames(page);
    for (const k of Object.keys(P.frames)) {
        console.log(`  frame ${k}: JS ${P.frames[k].js.mean} ms (p95 ${P.frames[k].js.p95} p99 ${P.frames[k].js.p99}) | rAF ${P.frames[k].delta.mean} ms (${P.frames[k].fps} fps)`);
    }

    P.prototypes = await measurePrototypes(page);
    console.log(`  prototipos: original ${P.prototypes.tiempoOriginal} ms | P1 cache-cielo ${P.prototypes.tiempoP1_cache_cieelo} ms (identico=${P.prototypes.p1_pixels_identicos}) | P2 uint32 ${P.prototypes.tiempoP2_uint32} ms (identico=${P.prototypes.p2_pixels_identicos})`);

    P.hud = {
        updateHUD: +(await benchExport(page, '/js/ui/hud.js', 'updateHUD', 300)).toFixed(4),
        addEventMessage: +(await benchExport(page, '/js/ui/hud.js', 'addEventMessage', 200)).toFixed(4),
        loadLevel: +(await page.evaluate(async () => {
            const { loadLevel } = await import('/js/ui/hud.js');
            for (let i = 0; i < 5; i++) loadLevel(0, true);
            const t0 = performance.now();
            for (let i = 0; i < 20; i++) loadLevel(0, true);
            return (performance.now() - t0) / 20;
        })).toFixed(4)
    };
    console.log(`  HUD: updateHUD ${P.hud.updateHUD} ms | addEventMessage ${P.hud.addEventMessage} ms | loadLevel ${P.hud.loadLevel} ms`);

    P.ablation = await measureAblation(page);
    const base_ = P.ablation.baseline.js.mean;
    for (const k of Object.keys(P.ablation)) {
        const d = base_ - P.ablation[k].js.mean;
        console.log(`  abla ${k}: ${P.ablation[k].js.mean} ms (${d >= 0 ? 'ahorra ' : 'cuesta +'}${Math.abs(d).toFixed(3)} ms)`);
    }

    P.canvasOps = await measureCanvasOps(page);
    console.log(`  ops canvas/frame: ${JSON.stringify(P.canvasOps.perFrame)}`);

    P.audio = await measureAudio(page);
    console.log(`  audio: laser ${P.audio.laser.nodesPerCall} nodo/disparo ${P.audio.laser.msPerCall} ms | escopeta ${P.audio.shotgun.nodesPerCall} | musica ${P.audio.music.nodesPerSecond} nodo/s`);

    P.memory = await measureMemory(page, client);
    console.log(`  memoria: heap ${(P.memory.heap.heapDeltaPerFrame / 1024).toFixed(2)} KB/frame | muestreo ${(P.memory.memory || P.memory.alloc.bytesPerFrame / 1024).toFixed(2)} KB/frame`);

    P.trace = await measureTrace(client, page, 120);
    console.log(`  traza/frame(ms): ${JSON.stringify(P.trace.perFrameMs)}`);

    P.errors = pageErrors;
    results.profiles[key] = P;
    await context.close();
}

await browser.close();
server.close();
fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
console.log(`\nResultados: ${OUT}`);
