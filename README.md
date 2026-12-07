# RICK & DOOM: DIMENSION C-137 - Arquitectura e Ingenieria

Shooter en primera persona de estilo Doom clasico, ambientado en el universo de Rick and Morty, que se ejecuta entero en el navegador con HTML, CSS y JavaScript sin dependencias: 18 modulos ES nativos, cero CDN, cero peticiones de red y ningun asset externo. El motor de render es un raycaster DDA por software sobre Canvas 2D (framebuffer de 480x270, z-buffer por columna y sprites billboard), las texturas y los sprites se generan por codigo en tiempo de carga y el audio se sintetiza con WebAudio. Se juega con teclado y raton (pointer lock) o con controles tactiles en movil, a traves de 3 dimensiones con 3 niveles de dificultad.

[![Jugar](https://img.shields.io/badge/Jugar-GitHub%20Pages-39ff14)](https://will855.github.io/rick-doom-c137/)
![Tech](https://img.shields.io/badge/HTML%20%2B%20CSS%20%2B%20JS-modulos%20ES-informational)
![Licencia](https://img.shields.io/badge/Licencia-MIT-green)

---

## 1. Arquitectura del Sistema

El juego se carga con un unico `<script type="module" src="js/main.js">` y no usa empaquetador en tiempo de ejecucion: el navegador resuelve los 18 modulos ES de `js/` directamente. El arranque cuelga de `window.onload` (`js/main.js`), que llama en orden a `generateAllAssets()`, `handleResize()`, `bindEvents()`, `syncAudioButtons()`, `renderRickPortrait()` y `startLoop()`.

- Barril de estado compartido (`js/core/context.js`): reexporta `state` (`state.js`), las referencias al DOM, los canvas y los buffers de render (`dom.js`), el motor de sonido (`sound-engine.js`), el catalogo de assets (`assets.js`) y las definiciones de niveles, enemigos, armas y dificultades (`levels.js`). Existe para que ningun modulo tenga que importar a otro modulo de su misma capa y se formen cadenas de imports circulares: `combat.js` importa de `context.js`, no de `update.js`.
- Estado mutable unico (`js/core/state.js`): un solo objeto con `mode` (`menu`, `playing`, `paused`, `transition`, `gameover`, `victory`), jugador, enemigos, proyectiles, recolectables, rayos, particulas y estadisticas. Los modulos lo mutan en sitio; no hay inmutabilidad ni store reactivo.
- Grafo de imports aciclico: `dom.js` solo depende de `assets.js` (`createOffscreen`); `loop.js` de `update.js`, `raycaster.js`, `viewmodel.js`, `portrait.js` y `portalbg.js`; `input.js` de `hud.js`, `combat.js` y `screens.js`; `update.js` y `combat.js` de `collision.js`, `hud.js` y `screens.js`. Esa propiedad es la que permite a `tools/build-single-file.mjs` ordenar los modulos topologicamente.

El diagrama agrupa las dependencias por directorio: una flecha de `A` a `B` significa que algun modulo de `A` importa de algun modulo de `B`. La unica arista que no se dibuja es `context.js` → `game/levels.js` (las definiciones que reexporta el barril), porque cerraria un ciclo entre grupos; esta en la tabla de abajo.

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 12, 'rankSpacing': 22}}}%%
flowchart TB
    MAIN["main.js"]
    subgraph CORE["core/"]
        LOOP["loop.js + input.js"]
        CTX["context.js"]
        DOM["state.js + dom.js"]
    end
    subgraph CAPAS["game/ + render/ + ui/"]
        GAME["game/"]
        RENDER["render/"]
        UI["ui/"]
    end
    subgraph BASE["assets/ + audio/"]
        ASSETS["assets/"]
        AUDIO["audio/"]
    end
    MAIN --> LOOP
    MAIN --> UI
    MAIN --> ASSETS
    LOOP --> GAME
    LOOP --> RENDER
    LOOP --> UI
    LOOP --> CTX
    GAME --> UI
    GAME --> CTX
    RENDER --> CTX
    UI --> CTX
    CTX --> DOM
    DOM --> ASSETS
    CTX --> ASSETS
    CTX --> AUDIO
```

| Modulo | Importa de | Responsabilidad |
|---|---|---|
| `js/main.js` | `assets.js`, `input.js`, `portrait.js`, `screens.js`, `loop.js` | Arranque de la aplicacion |
| `js/core/context.js` | `state.js`, `dom.js`, `sound-engine.js`, `assets.js`, `levels.js` | Barril de reexportacion; punto unico de dependencia compartida |
| `js/core/state.js` | nada | Estado global del juego |
| `js/core/dom.js` | `assets.js` | Canvas, framebuffer, `zBuffer`, `ImageData` y referencias del HUD |
| `js/core/input.js` | `context.js`, `hud.js`, `combat.js`, `screens.js` | Teclado, raton, pointer lock, tactil y `handleResize()` |
| `js/core/loop.js` | `context.js`, `update.js`, `raycaster.js`, `viewmodel.js`, `portrait.js`, `portalbg.js` | Bucle `requestAnimationFrame` con delta-time |
| `js/game/levels.js` | nada | `DIFFICULTIES`, `LEVELS`, `ENEMY_SPECS`, `WEAPONS` |
| `js/game/collision.js` | `context.js` | `isWall`, `canMoveTo`, `hasLineOfSight`, `castWallRay` |
| `js/game/combat.js` | `context.js`, `collision.js`, `hud.js`, `screens.js` | `selectWeapon`, `fireWeapon`, `performHitscan`, `damageEnemy`, `checkLevelCleared` |
| `js/game/update.js` | `context.js`, `collision.js`, `combat.js`, `hud.js`, `screens.js` | `updateGame(dt)` y `explodePortalOrb()` |
| `js/render/raycaster.js` | `context.js` | `render3DWorld()`: DDA, z-buffer y sprites |
| `js/render/viewmodel.js` | `context.js` | `renderOverlay2D()`, viewmodel del arma, crosshair, minimapa |
| `js/ui/hud.js` | `context.js` | Mensajes de evento, banner, `loadLevel()` y `updateHUD()` |
| `js/ui/screens.js` | `context.js`, `hud.js` | Flujo de pantallas: inicio, pausa, fin de partida |
| `js/ui/portrait.js` | `context.js` | Retrato animado de Rick en el HUD |
| `js/ui/portalbg.js` | `context.js` | Fondo animado del portal en el menu |
| `js/assets/assets.js` | nada | Generador procedural de texturas y sprites |
| `js/audio/sound-engine.js` | nada | `SoundEngine`: efectos y musica sintetizados con WebAudio |

```text
rick-doom-c137/
├── index.html                 # markup del juego; carga css/ y js/main.js
├── css/
│   ├── base.css               # estilos generales y layout
│   ├── hud.css                # mensajes estilo Doom, botones superiores y HUD
│   ├── touch.css              # controles tactiles adaptativos
│   └── screens.css            # pantallas overlay (inicio, pausa, game over, victoria)
├── js/
│   ├── main.js                # arranque de la aplicacion
│   ├── core/                  # state.js, dom.js, context.js, input.js, loop.js
│   ├── audio/sound-engine.js  # motor de sonido sintetizado (WebAudio)
│   ├── assets/assets.js       # generador procedural de texturas y sprites
│   ├── game/                  # levels.js, collision.js, combat.js, update.js
│   ├── render/                # raycaster.js, viewmodel.js
│   └── ui/                    # hud.js, portrait.js, portalbg.js, screens.js
├── tools/
│   ├── build-single-file.mjs  # empaqueta el juego en dist/rick-doom-c137.html
│   ├── parity-test.mjs        # test de paridad modular vs build (original informativo)
│   ├── gameplay-regression-test.mjs  # test de regresion del comportamiento nuevo
│   └── bench.mjs              # banco de pruebas de rendimiento
├── docs/
│   ├── auditoria-optimizacion.md
│   ├── bugs-conocidos.md
│   └── propuesta-recompensa-dopamina.md
├── dist/                      # salida del build (generada, no se versiona)
├── README.md
└── LICENSE                    # licencia MIT
```

---

## 2. Motor de Render y Presupuesto de Frame

Todo el pipeline es software: no hay WebGL ni GPU. `render3DWorld()` (`js/render/raycaster.js`) escribe cada frame en un `ImageData` de 480x270 (`fbPixels`, 518.400 bytes) que se reutiliza, y al final lo vuelca con `putImageData` y lo escala al canvas visible con `drawImage` y `imageSmoothingEnabled = false`; el CSS lo amplia con `image-rendering: pixelated`.

- **Suelo y techo**: una rampa por distancia (`Math.pow(distFactor, 0.72) * 1.15`) mezcla el color de techo o suelo con el color de niebla del nivel. Son 129.600 pixeles y 518.400 escrituras por frame, y el resultado es constante durante todo el nivel.
- **Muros por raycasting DDA**: 480 columnas, una por rayo, con plano de camara de 0.66 y un maximo de 48 pasos por rayo. La distancia perpendicular al plano de camara (`perpWallDist`, con suelo de 0.08) se guarda en `zBuffer`, un `Float32Array(480)`. La textura se muestrea con `texX` fijo por columna y `texY = Math.floor(texPos) & 63`.
- **Iluminacion**: niebla por distancia (`max(0.14, 1 - dist / 13.5)`), sombreado lateral de 0.72 en las caras Y y mezcla con el color de niebla. El portal abierto (celda 6) es emisivo: ignora la niebla y el sombreado lateral.
- **Sprites billboard**: enemigos, recolectables y proyectiles se recogen en `renderList`, se ordenan de mas lejano a mas cercano (algoritmo del pintor) y se proyectan por columna contra el `zBuffer`. La transparencia se descarta con un umbral de alfa 80, los enemigos reciben un destello blanco al ser golpeados y los objetos emisivos no se oscurecen.
- **Capa 2D** (`viewmodel.js`): rayos laser con `shadowBlur`, viewmodel del arma con retroceso y balanceo, crosshair dinamico (`7 + recoil * 12` px), hitmarker diagonal, destellos de dano y de recogida, efecto de teletransporte y minimapa.
- **Resolucion**: `handleResize()` dimensiona el canvas en pixeles CSS, sin multiplicar por `devicePixelRatio`. En un movil con dpr 3 el juego se ve pixelado a proposito y no paga el coste de un blit a resolucion nativa.

```mermaid
flowchart TB
    RAF["requestAnimationFrame"] --> LOOP["mainLoop: dt limitado a 0.05 s"]
    LOOP --> UPD["updateGame: IA, colisiones, proyectiles, portal"]
    UPD --> RAY["render3DWorld: framebuffer 480x270"]
    RAY --> OVR["renderOverlay2D: rayos, arma, crosshair, minimapa"]
    OVR --> PRT["renderRickPortrait: canvas 64x64"]
    PRT --> RAF
```

### Presupuesto de frame medido

Las cifras salen de [`tools/bench.mjs`](https://github.com/Will855/rick-doom-c137/blob/main/tools/bench.mjs) (Playwright + Chromium headless, `Emulation.setCPUThrottlingRate`) y estan documentadas en [`docs/auditoria-optimizacion.md`](https://github.com/Will855/rick-doom-c137/blob/main/docs/auditoria-optimizacion.md). La auditoria es solo estudio: ninguna de las optimizaciones propuestas se ha aplicado al codigo.

| Perfil | Contexto | Callback rAF, media (ms) | p95 (ms) | Hilo principal, `RunTask` (ms) | % de 16,7 ms |
|---|---|---|---|---|---|
| **D** | Escritorio 1280x720, CPU x1 | **0,549** | 1,2 | 3,85 | 23 % |
| **D6** | Escritorio, CPU x6 | 3,264 | 6,9 | 19,37 | 116 % |
| **M4** | Movil 390x844, dpr 3, CPU x4 | 2,101 | 4,5 | 9,42 | 56 % |
| **M6** | Movil, CPU x6 | 3,201 | 6,8 | 14,93 | **89 %** |

En escritorio el juego no esta limitado por JavaScript: el frame cuesta 0,55 ms de JS sobre un presupuesto de 16,7 ms, asi que sobra el 96 % del hilo principal. En movil emulado con CPU x6 el hilo principal consume 14,9 ms, el 89 % del presupuesto de 60 fps, y queda al borde de la saturacion. La diferencia entre jugar con enemigos y sin ellos es de 0,01 a 0,07 ms: los sprites no son un cuello de botella.

Coste por fase, amortizado (incluye la presion de la cola de canvas, que no es lo mismo que el frame real):

| Fase | Funcion | D (ms) | D6 (ms) | M4 (ms) | M6 (ms) |
|---|---|---|---|---|---|
| Mundo 3D | `render3DWorld()` | 1,709 | 11,137 | 5,585 | 8,653 |
| Viewmodel, crosshair y minimapa | `renderOverlay2D()` | 0,193 | 1,210 | 0,726 | 1,095 |
| Fondo del portal (menu) | `renderMenuPortalBg()` | 0,032 | 0,204 | 0,093 | 0,151 |
| Retrato de Rick | `renderRickPortrait()` | 0,010 | 0,068 | 0,043 | 0,064 |
| Logica (IA, colisiones, proyectiles) | `updateGame()` | 0,003 | 0,023 | 0,016 | 0,033 |

Dentro de `render3DWorld()`, los dos bloques grandes son la rampa de suelo y techo (0,237 ms en D, 1,460 ms en M6) y la escritura de la textura de muro (0,472 ms en D, 2,871 ms en M6). El recorrido DDA de las 480 columnas cuesta 0,015 ms en escritorio: es irrelevante. La memoria no es un problema: se asignan 0,15-0,23 KB por frame y el total fijo ronda 1,3 MB, con el framebuffer y las texturas reutilizados.

---

## 3. Generacion Procedural de Assets y Audio Sintetizado

El repositorio no contiene ni una sola imagen ni un solo fichero de sonido. `generateAllAssets()` (`js/assets/assets.js`) dibuja con la API de Canvas 2D sobre canvas offscreen de 64x64 y extrae los pixeles con `getImageData`, de modo que el render por software puede leerlos como `Uint8ClampedArray`. Son 41 imagenes y 622.592 bytes en memoria, y el coste medido es de 5,58 ms en escritorio.

- **Texturas de muro** (`TEX_SIZE = 64`): panel metalico de la Ciudadela con neones verdes, celda de la Federacion con barrotes, muro infestado de baba alienigena, puerta tecnologica con franjas de peligro y marco de portal sellado.
- **Portal verde**: 8 frames de 64x64 con gradiente radial y cinco brazos de espiral que rotan con la fase; `update.js` elige el frame con `Math.floor(state.time * 10) % 8`.
- **Sprites de enemigo**: cinco poses por tipo (`walk1`, `walk2`, `attack`, `die1`, `die2`), con la muerte como un fundido a baba de dos etapas.
- **Recolectables y proyectiles**: frasco curativo, bateria de microverso y semilla mega; los proyectiles son orbes con gradiente radial (`proj_green`, `proj_purple`, `proj_acid`, `proj_portal`).

El sonido (`js/audio/sound-engine.js`) se sintetiza con WebAudio pura. `SoundEngine.init()` crea el `AudioContext` en el primer gesto del usuario (politica de autoplay) y genera un buffer de ruido blanco de 1 segundo que reutiliza para la percusion. Cada efecto es un grafo efimero de osciladores, filtros y ganancias con envolventes `exponentialRampToValueAtTime`: laser de dos osciladores, escopeta con ruido filtrado a 1900 Hz mas un subgrave, canon de portal con modulacion en frecuencia (portadora 360 Hz, moduladora 42 Hz), impactos, dano, muerte con LFO, recogida con arpegio de cuatro notas y vortice de portal.

La musica es un secuenciador de 16 pasos con `setInterval` de 135 ms (unas 111 pulsaciones por minuto en semicorcheas), en Mi menor frigio:

| Pista | Sintesis | Detalle |
|---|---|---|
| Bajo | `sawtooth` + filtro `lowpass` | Frecuencia de corte de 420 a 140 Hz en 0,11 s; patron de 16 notas sobre Mi (82,41 Hz) |
| Arpegio | `square` | Cuatro notas por compas alterno, con silencios en el patron |
| Bombo | `sine` | Barrido de 125 a 38 Hz en 0,09 s, en tiempos fuertes |
| Hi-hat | Ruido + filtro `highpass` a 7500 Hz | En contratiempos, 35 ms |

---

## 4. Sistemas de Juego

### 4.1 Dimensiones y dificultades

Los mapas son rejillas de celdas: 0 es suelo libre, 1 panel de la Ciudadela, 2 celda de la Federacion, 3 baba alien, 4 puerta tech, 5 portal sellado y 6 portal abierto. Las tres dificultades solo escalan a los enemigos (`DIFFICULTIES` en `levels.js`); la vida del jugador y su puntuacion no cambian.

| Dificultad | Vida enemiga | Dano enemigo | Velocidad enemiga |
|---|---|---|---|
| `MORTY` | x0,75 | x0,65 | x0,85 |
| `RICK` | x1,00 | x1,00 | x1,00 |
| `PICKLE RICK` | x1,35 | x1,45 | x1,18 |

| # | Dimension | Mapa | Enemigos | Recolectables |
|---|---|---|---|---|
| 1 | Prision de la Federacion Galactica | 16x16 | 8 (5 Gromflomitas, 3 Zigerions) | 5 |
| 2 | La Ciudadela en Caos | 18x17 | 12 (4 Meeseeks, 4 Gromflomitas, 3 Zigerions, 1 Mutante Cronenberg) | 8 |
| 3 | Apocalipsis Cronenberg | 18x17 | 10 (2 Mutantes Cronenberg, 4 Meeseeks, 1 Zigerion, 3 Gromflomitas) | 9 |

### 4.2 Armas

El jugador empieza con 6 baterias y 2 unidades de fluido de portal. La escopeta y el canon gastan municion: no se pueden elegir sin municion (el juego avisa y marca la ranura) y, si se dispara sin ella, vuelve a la pistola.

| Arma | Municion | Cadencia | Dano | Comportamiento |
|---|---|---|---|---|
| Pistola Laser | Infinita | 0,22 s | 24 | Hitscan con dispersion de 0,015 rad |
| Escopeta M. Oscura | Baterias | 0,72 s | 5 perdigones de 20 | Hitscan con dispersion de 0,14 rad; cada perdigon cae con la distancia, entre 7 y 23 |
| Canon de Portal | Fluido de portal | 0,85 s | 85 directo + hasta 45 en area | Proyectil a 11,5 u/s con radio de explosion de 2,1 y dano de salpicadura lineal |

### 4.3 Enemigos

La IA (`update.js`) es una maquina de estados `idle`, `chase`, `attack`, `dying`, `dead`. Un enemigo pasa a `chase` si ve al jugador (distancia menor que 12,5 y `hasLineOfSight`) o si oye un disparo a menos de 7,5 unidades; el movimiento se resuelve por ejes con `canMoveTo()` y un rodeo lateral cuando queda frenado en una esquina. El ataque solo se produce con linea de vision y dentro de `range`, con un enfriamiento aleatorio entre el 85 % y el 115 % del valor base.

| Enemigo | Vida | Velocidad | Alcance | Enfriamiento | Dano | Puntos | Ataque |
|---|---|---|---|---|---|---|---|
| Gromflomita | 65 | 1,75 | 7,5 | 1,55 s | 10 | 150 | Proyectil verde a 6,2 u/s |
| Zigerion | 55 | 2,55 | 6,5 | 1,20 s | 12 | 200 | Proyectil morado a 7,4 u/s |
| Meeseeks Enloquecido | 58 | 3,45 | 1,05 | 0,85 s | 14 | 180 | Cuerpo a cuerpo |
| Mutante Cronenberg (jefe) | 210 | 1,45 | 8,5 | 1,75 s | 20 | 500 | Proyectil acido a 5,8 u/s |

Al morir, cada enemigo suma sus puntos (multiplicados por el combo) y puede soltar un recolectable: 28 % de municion, 24 % de salud (35 % si el jugador tiene menos del 35 % de vida) y el resto nada; un Mutante Cronenberg suelta siempre una Semilla Mega o municion + salud. El Canon de Portal se auto-dana con el 40 % de su salpicadura (18 puntos) si el jugador esta a menos de 1,8 unidades de la explosion.

### 4.4 Portal, HUD y retrato

- **Portal verde**: cuando no queda ningun enemigo vivo, `checkLevelCleared()` convierte la celda 5 en 6, activa la textura animada y muestra el banner. Al entrar a menos de 1,15 unidades empieza una transicion de 1,25 s con vortice, 500 puntos mas el bonus de extraccion y la carga de la siguiente dimension con +25 de salud, +2 baterias y +1 de fluido de portal. Tras la tercera dimension se muestra la pantalla de victoria.
- **Recolectables**: frasco curativo (+25 de salud, no se recoge con la salud al maximo), bateria de microverso (+4 baterias, +1 fluido) y semilla mega (+15 de salud, +2 y +2).
- **HUD en DOM**: salud, arma, municion, enemigos vivos, puntos, nivel y nombre de la dimension, mas un registro de eventos con un maximo de 3 mensajes que duran 4,2 s, un banner central y tres ranuras de arma que se pueden pulsar. El minimapa se dibuja en el canvas y parpadea en el portal abierto.
- **Retrato de Rick**: `renderRickPortrait()` redibuja cada frame un canvas de 64x64 con vectores. Las pupilas miran a los lados con el tiempo, la cara cambia con la salud (rasgunos por debajo de 65 y 35, tirita por debajo de 35), muestra una mueca al recibir dano, una sonrisa maniaca al disparar y ojos en X al morir.

### 4.5 Combo, bonus de extraccion y reequilibrio

- **Combo / Frenesí C-137**: cada baja renueva una ventana de 4,5 s y sube el multiplicador de puntos (x1,0 → x1,5 → x2,0 → x2,5 → x3,0 con 8 bajas encadenadas). El HUD muestra el multiplicador y una barra de decaimiento, y Rick pasa a la expresion de euforia a partir de x2,0. La racha se reinicia al cargar cada dimension.
- **Bonus de Extracción Rápida**: al morir el ultimo enemigo arranca una cuenta atras de 12 s; entrar al portal con tiempo da de +300 a +0 puntos (lineal) y elimina la caminata plana hasta la salida.
- **Reequilibrio**: menos municion inicial y por pickup (6/2 al empezar, +4/+1 por bateria, +2/+2 por mega, +2/+1 al saltar de dimension), un Mutante Cronenberg en la dimension 2, un Jefe Final Guardian con +40 % de vida en la dimension 3 y Meeseeks a 58 de vida. Detalle y justificacion en [`docs/propuesta-recompensa-dopamina.md`](docs/propuesta-recompensa-dopamina.md).

---

## 5. Herramientas de Desarrollo

| Comando | Para que sirve |
|---|---|
| `node tools/build-single-file.mjs` | Empaqueta el juego en `dist/rick-doom-c137.html` (145.864 bytes, 4.234 lineas) |
| `node tools/parity-test.mjs` | Comprueba que modular y build renderizan exactamente lo mismo (el original se compara de forma informativa) |
| `node tools/gameplay-regression-test.mjs` | Verifica el comportamiento nuevo (combo, particulas, bonus de extraccion, municion, auto-dano) y la paridad modular ↔ build |
| `node tools/bench.mjs [--out results.json]` | Mide el coste por frame y por fase con Playwright y Chromium headless |
| `python3 -m http.server 8000` | Sirve la version modular en local (los modulos ES no cargan por `file://`) |

### Build de un solo fichero

Los modulos ES nativos se cargan con `fetch`, y `fetch` sobre `file://` esta bloqueado por la politica de origen unico de los navegadores (error CORS): con doble clic en `index.html` el juego no arranca. `build-single-file.mjs` deshace esa dependencia para que el juego vuelva a abrirse como una pagina normal.

```text
js/main.js
   |  resolver el grafo de imports (DFS post-orden, grafo aciclico)
   v
18 modulos en orden topologico
   |  quitar import / export { ... } from / la palabra export
   |  comprobar colisiones de nombres en ambito superior: 81 nombres, 0 colisiones
   v
un unico IIFE  ->  dist/rick-doom-c137.html (CSS inline + script clasico, sin import ni export)
```

Si dos modulos declararan el mismo nombre en el ambito superior, el build renombraria el identificador solo en la salida (nunca en los ficheros fuente) y lo avisaria por pantalla; en este repositorio no hace falta.

### Test de paridad

`parity-test.mjs` levanta tres servidores HTTP (el original monolitico, la version modular y el build) y compara **10 hashes sha256**: los PNG de los tres canvas (`game-canvas`, `portal-bg-canvas`, `rick-canvas`) en el menu y en plena partida, el HTML del elemento raiz en ambos momentos y un snapshot del estado leido del DOM (HUD, pantallas, registro de eventos, banner). Para que la comparacion sea pixel a pixel inyecta el mismo script de inicializacion en las tres variantes:

- un reloj virtual: `performance.now()` y `requestAnimationFrame()` reescritos para que cada frame avance exactamente 1/60 s, con las frames se avanzan a mano;
- un `Math.random()` con semilla fija (xorshift32), para que la generacion de texturas y el spawn de enemigos consuman los mismos aleatorios en el mismo orden;
- el pointer lock simulado y el audio desactivado, para eliminar ruido no determinista.

Ademas comprueba que el build arranca con `file://` (justo el motivo de existir del empaquetado) y que ninguna variante produce errores de consola ni de pagina. Sale con codigo `0` solo si los 10 hashes coinciden entre modular y build, el snapshot de estado es igual en ambas, el build arranca por `file://` y no hay ningun error de consola ni de pagina; si no, imprime el motivo y sale con `1`. La comparacion con el original es informativa (el juego cambio con el Top 5 de `docs/propuesta-recompensa-dopamina.md`); con `--strict-original` vuelve a exigir las tres variantes y con `--no-original` se omite el monolito. `tools/gameplay-regression-test.mjs` reutiliza la misma inyeccion determinista para probar el comportamiento nuevo y la paridad modular ↔ build. No tiene controles negativos: no muta el codigo ni comprueba que el test falle a proposito, asi que un fallo solo se detecta si las tres variantes dejan de coincidir. Requiere `playwright` con su Chromium; el test no instala nada. El original contra el que compara es un fichero monolitico externo al repositorio (`~/Downloads/rick_doom_dimensi_n_c_137.html`), asi que el test esta anclado a esa copia.

---

## 6. Como Jugar y Ejecutar

El juego esta servido en GitHub Pages: <https://will855.github.io/rick-doom-c137/>. Para ejecutarlo en local hay dos formas.

**Version modular** (la del repositorio): necesita un servidor HTTP, porque los navegadores bloquean la carga de modulos ES via `file://` por CORS. Con doble clic en `index.html` el juego no arranca.

```sh
cd rick-doom-c137
python3 -m http.server 8000
```

Y abre <http://localhost:8000>. El audio se activa en el primer clic por las politicas de autoplay de los navegadores.

**Build de un solo fichero** (doble clic, sin servidor):

```sh
node tools/build-single-file.mjs
```

Genera `dist/rick-doom-c137.html`, un unico fichero autocontenido con el CSS inline en un `<style>` y todo el JavaScript inline en un `<script>` clasico. Se abre con doble clic y funciona exactamente igual que la version modular.

### Controles de teclado y raton

| Tecla | Accion |
|---|---|
| `W` / `↑` | Avanzar |
| `S` / `↓` | Retroceder |
| `A` / `D` | Strafe (deslizarse a los lados) |
| `Q` / `E` o `←` / `→` | Girar a la izquierda / derecha |
| `Raton` | Mirar alrededor (clic en la pantalla para capturar el puntero) |
| `Espacio` o clic izq. | Disparar |
| `1` / `2` / `3` | Cambiar de arma (Pistola Laser / Escopeta M. Oscura / Canon de Portal) |
| `Rueda del raton` | Cambiar de arma |
| `M` | Mostrar u ocultar el minimapa |
| `Esc` o `P` | Pausar / reanudar |

### Controles tactiles

Si el dispositivo tiene soporte tactil, al iniciar la partida aparecen en pantalla un pad de seis botones (`▲ ▼ ◀ ▶ ↺ ↻`, que pulsan `W`, `S`, `A`, `D`, `Q` y `E`) a la izquierda y los botones de cambiar de arma y `FUEGO` a la derecha. El giro de camara se hace deslizando un dedo sobre el canvas.

---

## 7. Bugs Conocidos y Limites Actuales

Los defectos preexistentes estan documentados en [`docs/bugs-conocidos.md`](https://github.com/Will855/rick-doom-c137/blob/main/docs/bugs-conocidos.md). El Top 5 de la propuesta de recompensa arreglo los bugs **#1, #2, #3, #4 y #7**; quedan pendientes el #5 y el #6.

| # | Gravedad | Resumen | Estado |
|---|---|---|---|
| 1 | Grave | `performHitscan` puede golpear enemigos a traves de las esquinas de muro | Arreglado |
| 2 | Media | Se puede cambiar a un arma sin municion | Arreglado |
| 3 | Media | La precision de la pantalla final mezcla unidades distintas | Arreglado |
| 4 | Media | La musica sigue sonando en la pantalla de fin de partida | Arreglado |
| 5 | Baja | La textura del portal sobrescribe permanentemente la celda 6 | Pendiente |
| 6 | Baja | `handleResize()` ignora `devicePixelRatio` | Pendiente |
| 7 | Rara | Los enemigos a menos de 0,1 unidades del jugador no son alcanzables por hitscan | Arreglado |

Limites actuales: el juego no tiene guardado de partida ni selector de nivel, y el rendimiento en movil de gama baja esta al borde del presupuesto de 60 fps (seccion 2).

---

## Creditos y Licencia

Este proyecto es un **homenaje fan no oficial** a *Rick and Morty* y a los juegos retro de la saga *Doom*.

- **No esta afiliado, asociado, autorizado ni respaldado** por **Adult Swim**, **Comedy Central**, **Cartoon Network**, **Williams**, **id Software**, **Bethesda**, **Microsoft** ni **Turner/Discovery**, ni por ninguna otra marca citada en el juego.
- **No se utiliza ningun asset, sprite, textura, imagen, audio, musica ni codigo original** de *Rick and Morty* o de los juegos de *Doom*. Todo el arte y todo el sonido estan **generados por codigo** dentro del propio repositorio.
- Las referencias a personajes, lugares y criaturas son **parodicas** y con fines educativos y de entretenimiento.
- *Rick and Morty* © **Adult Swim / Williams Street**, una division de **Turner Global**, bajo **Warner Bros. Discovery**.
- Si eres el titular de los derechos y no quieres que este homenaje exista, dilo y lo retiro de inmediato.

Codigo y documentacion de este repositorio bajo la **[licencia MIT](https://github.com/Will855/rick-doom-c137/blob/main/LICENSE)**.

```
MIT License

Copyright (c) 2026 Will855

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
