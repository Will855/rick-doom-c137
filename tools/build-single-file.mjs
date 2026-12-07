#!/usr/bin/env node
// =============================================================================
// build-single-file.mjs
// -----------------------------------------------------------------------------
// Empaqueta el juego modularizado en un UNICO fichero HTML autocontenido:
//   dist/rick-doom-c137.html
//
// Por que existe: el juego usa modulos ES nativos, y los navegadores bloquean
// la carga de modulos ES via file:// (CORS). Con este build, el juego vuelve
// a abrirse haciendo doble clic, como la version original monolítica.
//
// ESTRATEGIA DE BUILD: concatenacion en orden de dependencia.
//
//   1. Se resuelve el grafo de imports a partir de js/main.js y se ordena
//      topologicamente (DFS post-orden). El grafo es aciclico.
//   2. De cada modulo se eliminan las sentencias `import ... from '...'`,
//      las reexportaciones `export { ... } from '...'` y la palabra `export`
//      de las declaraciones.
//   3. Los modulos se concatenan dentro de un unico IIFE, de forma que todos
//      los nombres de ambito superior quedan en el mismo ambito, igual que
//      en el IIFE original del juego.
//   4. Antes de concatenar se comprueba que ningun modulo declara dos veces
//      el mismo nombre en el ambito superior. Si hubiera colision, el
//      identificador se renombra SOLO en la salida del build (nunca en los
//      ficheros fuente) y se avisa por pantalla.
//
// Uso:  node tools/build-single-file.mjs
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JS_DIR = path.join(ROOT, 'js');
const DIST_DIR = path.join(ROOT, 'dist');
const OUT_FILE = path.join(DIST_DIR, 'rick-doom-c137.html');

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

function read(rel) {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function rel(p) {
    return path.relative(ROOT, p).split(path.sep).join('/');
}

/** Tokeniza JS de forma superficial: identificadores, cadenas, comentarios y operadores. */
function tokenize(src) {
    const toks = [];
    let i = 0;
    const n = src.length;
    while (i < n) {
        const c = src[i];
        if (c === '/' && src[i + 1] === '/') {
            const j = src.indexOf('\n', i);
            i = j < 0 ? n : j;
            continue;
        }
        if (c === '/' && src[i + 1] === '*') {
            const j = src.indexOf('*/', i + 2);
            i = j < 0 ? n : j + 2;
            continue;
        }
        if (c === '"' || c === "'" || c === '`') {
            const quote = c;
            const start = i;
            i++;
            while (i < n && src[i] !== quote) {
                if (src[i] === '\\') i++;
                i++;
            }
            i++;
            toks.push({ t: 'str', start, end: i, v: src.slice(start, i) });
            continue;
        }
        if (/[A-Za-z_$]/.test(c)) {
            let j = i;
            while (j < n && /[A-Za-z0-9_$]/.test(src[j])) j++;
            toks.push({ t: 'id', start: i, end: j, v: src.slice(i, j) });
            i = j;
            continue;
        }
        if (/\s/.test(c)) { i++; continue; }
        toks.push({ t: 'op', start: i, end: i + 1, v: c });
        i++;
    }
    return toks;
}

/** Renombra identificadores de forma segura (no toca cadenas ni comentarios). */
function renameIdentifiers(src, renames) {
    if (!Object.keys(renames).length) return src;
    const toks = tokenize(src);
    let out = '';
    let cursor = 0;
    for (const t of toks) {
        if (t.t !== 'id' || !Object.prototype.hasOwnProperty.call(renames, t.v)) continue;
        out += src.slice(cursor, t.start) + renames[t.v];
        cursor = t.end;
    }
    return out + src.slice(cursor);
}

// ---------------------------------------------------------------------------
// Grafo de modulos
// ---------------------------------------------------------------------------

const IMPORT_RE = /^[ \t]*import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?[ \t]*\r?\n/gm;
const IMPORT_SIDE_RE = /^[ \t]*import\s+['"]([^'"]+)['"];?[ \t]*\r?\n/gm;
const REEXPORT_RE = /^[ \t]*export\s*\{[^}]*\}\s*from\s*['"]([^'"]+)['"];?[ \t]*\r?\n/gm;

/** Devuelve { imports: [{names, from}], deps: [rutas resueltas] } de un modulo. */
function parseModule(absPath) {
    const src = fs.readFileSync(absPath, 'utf8');
    const imports = [];
    const deps = [];
    let m;

    IMPORT_RE.lastIndex = 0;
    while ((m = IMPORT_RE.exec(src))) {
        const names = m[1].split(',').map(s => s.trim()).filter(Boolean)
            .map(s => s.split(/\s+as\s+/)[0].trim());
        const from = m[2];
        imports.push({ names, from });
        deps.push(path.resolve(path.dirname(absPath), from));
    }

    IMPORT_SIDE_RE.lastIndex = 0;
    while ((m = IMPORT_SIDE_RE.exec(src))) {
        imports.push({ names: [], from: m[1] });
        deps.push(path.resolve(path.dirname(absPath), m[1]));
    }

    // `export { a } from './x.js'` tambien es una dependencia: hay que incluir
    // el modulo exportador en el bundle (el barril core/context.js usa esto).
    REEXPORT_RE.lastIndex = 0;
    while ((m = REEXPORT_RE.exec(src))) {
        deps.push(path.resolve(path.dirname(absPath), m[1]));
    }

    return { absPath, src, imports, deps };
}

/** Orden topologico (DFS post-orden). Lanza error si hay ciclos. */
function topoSort(entry, modules) {
    const order = [];
    const state = new Map(); // 0 = en curso, 1 = terminado

    function visit(abs) {
        const st = state.get(abs);
        if (st === 1) return;
        if (st === 0) {
            const cycle = [...order, abs].map(rel).join(' -> ');
            throw new Error('Ciclo de imports detectado: ' + cycle);
        }
        state.set(abs, 0);
        const mod = modules.get(abs);
        if (!mod) throw new Error('Modulo no encontrado: ' + rel(abs));
        for (const dep of mod.deps) visit(dep);
        state.set(abs, 1);
        order.push(abs);
    }

    visit(entry);
    return order;
}

/** Nombres declarados en el ambito superior de un modulo (profundidad 0). */
function topLevelNames(src) {
    const toks = tokenize(src);
    const names = [];
    let depth = 0;
    let expectName = false;

    for (let k = 0; k < toks.length; k++) {
        const t = toks[k];
        if (t.t === 'op') {
            if (t.v === '{' || t.v === '(' || t.v === '[') depth++;
            else if (t.v === '}' || t.v === ')' || t.v === ']') depth--;
            continue;
        }
        if (t.t !== 'id') continue;

        if (expectName) {
            if (depth === 0) names.push(t.v);
            expectName = false;
            continue;
        }
        if (depth === 0 && (t.v === 'const' || t.v === 'let' || t.v === 'var' ||
                            t.v === 'function' || t.v === 'class')) {
            expectName = true;
        }
    }
    return names;
}

// ---------------------------------------------------------------------------
// Transformacion de un modulo a codigo plano (sin import/export)
// ---------------------------------------------------------------------------

function stripModuleSyntax(src) {
    let out = src;

    // 1) imports: `import { a, b } from 'x';`  y  `import 'x';`
    out = out.replace(/^[ \t]*import\s*\{[^}]*\}\s*from\s*['"][^'"]*['"];?[ \t]*\r?\n/gm, '');
    out = out.replace(/^[ \t]*import\s+['"][^'"]*['"];?[ \t]*\r?\n/gm, '');

    // 2) reexportaciones: `export { ... } from 'x';`  (el barril context.js)
    out = out.replace(/^[ \t]*export\s*\{[^}]*\}\s*from\s*['"][^'"]*['"];?[ \t]*\r?\n/gm, '');

    // 3) listas de exportacion locales: `export { a, b };`
    out = out.replace(/^[ \t]*export\s*\{[^}]*\};?[ \t]*\r?\n/gm, '');

    // 4) palabra `export` en declaraciones
    out = out.replace(/^([ \t]*)export\s+(const|let|var|function|class|async\s+function)\b/gm, '$1$2');

    return out;
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

function build() {
    const warnings = [];

    // --- 1. HTML ---
    let html = read('index.html');

    // --- 2. CSS: sustituir los <link> por un unico <style> ---
    const linkRe = /[ \t]*<link rel="stylesheet" href="([^"]+)">[ \t]*\r?\n/g;
    const links = [];
    let m;
    while ((m = linkRe.exec(html))) links.push({ href: m[1], start: m.index, end: m.index + m[0].length });
    if (!links.length) throw new Error('No se han encontrado los <link rel="stylesheet"> en index.html');

    const cssParts = links.map(l => {
        const css = read(l.href);
        return `/* ===== ${l.href} ===== */\n${css.replace(/\s*$/, '')}`;
    });
    const cssBlock = '    <style>\n' +
        cssParts.map(c => c.split('\n').map(l => (l ? '        ' + l : l)).join('\n')).join('\n') +
        '\n    </style>\n';

    html = html.slice(0, links[0].start) + cssBlock + html.slice(links[links.length - 1].end);

    // --- 3. JS: localizar el script de modulo ---
    const scriptRe = /[ \t]*<script type="module" src="([^"]+)"><\/script>[ \t]*\r?\n?/;
    const sm = scriptRe.exec(html);
    if (!sm) throw new Error('No se ha encontrado <script type="module" src="..."> en index.html');
    const entryRel = sm[1];
    const entryAbs = path.resolve(ROOT, entryRel);

    // --- 4. Resolver el grafo ---
    const modules = new Map();
    const visitModule = (abs) => {
        if (modules.has(abs)) return;
        const mod = parseModule(abs);
        modules.set(abs, mod);
        for (const dep of mod.deps) visitModule(dep);
    };
    visitModule(entryAbs);

    const order = topoSort(entryAbs, modules);

    // Comprobar que no quedan modulos huerfanos en js/
    const allJs = [];
    (function walk(dir) {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) walk(p);
            else if (e.name.endsWith('.js')) allJs.push(p);
        }
    })(JS_DIR);
    const orphans = allJs.filter(p => !modules.has(p)).map(rel);
    if (orphans.length) {
        warnings.push('Modulos no alcanzables desde ' + entryRel + ': ' + orphans.join(', '));
    }

    // --- 5. Detectar colisiones de nombres en el ambito superior ---
    const owner = new Map();   // nombre -> modulo
    const collisions = [];
    for (const abs of order) {
        const mod = modules.get(abs);
        for (const name of topLevelNames(mod.src)) {
            if (owner.has(name)) {
                collisions.push({ name, first: owner.get(name), second: abs });
            } else {
                owner.set(name, abs);
            }
        }
    }

    // --- 6. Transformar y concatenar ---
    const chunks = [];
    const renamedAll = [];
    for (const abs of order) {
        const mod = modules.get(abs);
        let code = stripModuleSyntax(mod.src);

        // Renombrado (solo en el build) de los identificadores colisionados
        // que este modulo declara en segundo lugar.
        const renames = {};
        for (const c of collisions) {
            if (c.second !== abs) continue;
            const tag = rel(abs).replace(/[^A-Za-z0-9]/g, '_');
            const nuevo = c.name + '__' + tag;
            renames[c.name] = nuevo;
            renamedAll.push(`${c.name} -> ${nuevo}  (en ${rel(abs)}, colision con ${rel(c.first)})`);
        }
        if (Object.keys(renames).length) code = renameIdentifiers(code, renames);

        chunks.push(
            '        /* ============================================================\n' +
            `           MODULO: ${rel(abs)}\n` +
            '           ============================================================ */\n' +
            code.replace(/\s*$/, '')
        );
    }

    const jsBlock = '    <script>\n' +
        '    (() => {\n' +
        "        'use strict';\n\n" +
        chunks.join('\n\n') +
        '\n    })();\n' +
        '    </script>\n';

    html = html.slice(0, sm.index) + jsBlock + html.slice(sm.index + sm[0].length);

    // --- 7. Comprobaciones sobre el resultado ---
    const leftovers = [];
    const leftoverRe = /^[ \t]*(?:import|export)\b[ \t]*[{*A-Za-z_$"']/gm;
    let lm;
    while ((lm = leftoverRe.exec(jsBlock))) leftovers.push(lm[0].trim());
    if (leftovers.length) {
        throw new Error('Quedan sentencias import/export en el bundle:\n  ' + leftovers.join('\n  '));
    }

    // --- 8. Escribir ---
    fs.mkdirSync(DIST_DIR, { recursive: true });
    fs.writeFileSync(OUT_FILE, html, 'utf8');

    // --- 9. Informe ---
    console.log('Build de un solo fichero: ' + rel(OUT_FILE));
    console.log('  HTML de entrada : index.html (' + read('index.html').split('\n').length + ' lineas)');
    console.log('  CSS inline      : ' + links.map(l => l.href).join(', '));
    console.log('  Modulos         : ' + order.length + ' (punto de entrada ' + entryRel + ')');
    console.log('  Orden de concatenacion:');
    order.forEach((abs, i) => console.log('    ' + String(i + 1).padStart(2) + '. ' + rel(abs)));
    console.log('  Nombres en ambito superior comprobados: ' + owner.size);
    if (collisions.length) {
        console.log('  COLISIONES (' + collisions.length + ') renombradas solo en el build:');
        renamedAll.forEach(r => console.log('    - ' + r));
    } else {
        console.log('  Colisiones de nombres entre modulos: 0 (no hace falta renombrar nada)');
    }
    if (orphans.length) {
        console.log('  AVISO: modulos no alcanzables: ' + orphans.join(', '));
    }
    console.log('  Salida: ' + rel(OUT_FILE) + ' (' + fs.statSync(OUT_FILE).size + ' bytes, ' +
        html.split('\n').length + ' lineas)');
    if (warnings.length) warnings.forEach(w => console.log('  AVISO: ' + w));

    return { html, order, collisions, renamedAll, orphans };
}

try {
    build();
} catch (err) {
    console.error('ERROR EN EL BUILD: ' + err.message);
    process.exit(1);
}
