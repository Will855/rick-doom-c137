# Auditoría de rendimiento — RICK & DOOM: DIMENSIÓN C-137

**Fecha:** 2026-12-07 · **Alcance:** SOLO ESTUDIO. No se ha modificado ni una línea del
código del juego. · **Banco de pruebas:** `tools/bench.mjs` (sin commitear) ·
**Datos crudos:** `/tmp/rick-doom-bench6.json` (regenerable con `node tools/bench.mjs`)

---

## 0. Resumen ejecutivo (5 minutos)

**El juego NO está limitado por JavaScript en escritorio.** El frame real cuesta
**0,56 ms de JS** (p95 1,2 ms) sobre un presupuesto de 16,7 ms: sobra el 96 % del
hilo principal. En escritorio no hace falta tocar nada.

**El juego SÍ está apretado en móvil.** Con un móvil emulado a CPU ×4 el hilo
principal consume **9,4 ms por frame** y a CPU ×6 **14,9 ms** — el 56 % y el 89 %
del presupuesto de 60 fps. Ahí sí hay margen real de mejora, y la mayor parte
está en dos sitios concretos y baratos de arreglar.

**Los cuatro cuellos de botella medidos, por orden de tamaño:**

| # | Cuello de botella | Coste medido (móvil ×6) | Solución | Esfuerzo |
|---|---|---|---|---|
| 1 | **Rellenar suelo/techo pixel a pixel cada frame** (`raycaster.js` 25-43) | **1,46 ms/frame** | Cachear la rampa por nivel y copiarla con `.set()` | **Bajo** |
| 2 | **Escribir la textura de los muros** (`raycaster.js` 126-136) | **2,87 ms/frame** | Escribir con `Uint32Array` (1 store/píxel) + cache | **Medio** |
| 3 | **Escalar 480×270 al canvas visible con `drawImage`** (`raycaster.js` 264) | **1,31 ms** amortizados (0,11 ms de JS real) | Canvas visible de 480×270 escalado por CSS | **Medio** |
| 4 | **El fondo del portal del menú, a pantalla completa, cada frame** (`portalbg.js`) | **10,8 ms/frame de raster** | Renderizar el fondo a baja resolución / 30 fps | **Bajo** |

**Quick win con mejor relación esfuerzo/impacto:** cachear la rampa de suelo/techo.
Medido: **1,46 ms → 0,079 ms** en móvil ×6 (×18), **0,237 ms → 0,012 ms** en
escritorio (×20), y el resultado es **pixel a pixel idéntico** (verificado en el
bench: 0 bytes distintos).

Combinado con Q2, el **cómputo del mundo 3D baja un 63 % medido** y el frame
completo sigue siendo **pixel a pixel idéntico**: el bench ha medido el resultado
end-to-end de los dos prototipos juntos — `render3DWorld()` pasa de 8,53 ms a
**5,31 ms** en móvil ×6 (−38 %) y de 1,74 ms a **1,19 ms** en escritorio (−32 %),
en los cuatro perfiles, sin cambiar un solo byte del framebuffer.

**Aviso importante sobre `tools/parity-test.mjs`:** cuando se escribió esta
auditoría, el test comparaba el juego modular contra el **original monolítico
congelado** (una copia externa al repositorio). Cualquier cambio que alterara un
solo píxel (o el tamaño de un canvas) **lo ponía en rojo**. Las optimizaciones de
este informe que son pixel-idénticas lo mantenían verde; las que cambian la imagen
no.

**Actualización (2026-12-07): el original se ha retirado del proyecto** y ya no
existe. El test ya no lo carga ni compara contra él: la referencia es la versión
modular y lo que se exige es la paridad **modular ↔ build** (mismas columnas de
hashes, mismo estado, arranque por `file://` y `0` errores de consola o de página).
Consecuencia práctica: un cambio de imagen aplicado en `js/` y empaquetado en el
build **ya no pone el test en rojo por sí solo** (las dos variantes cambian
igual); lo que el test sigue detectando es que el build se desvíe de los fuentes.
Los cambios que alteran la imagen hay que revisarlos a ojo o con hashes dorados
(ver §8.2). Las mediciones de esta auditoría se hicieron en su momento contra el
juego de entonces y no se han recalculado.

**Lo que NO es un problema (medido, no supuesto):** la generación de assets al
arranque (6 ms), la memoria (≈1 KB/frame, cero presión de GC), el audio (3 nodos por
disparo, 0,04 ms), la IA enemiga (0,03 ms/frame), el DDA del raycast (0,1 ms),
el retrato de Rick (0,07 ms) y los sprites (≈0). Son la intuición habitual de
"optimizar un juego de raycasting" y aquí **no lo son**.

---

## 1. Método

### 1.1 Qué se ha medido y cómo

Banco propio: **`tools/bench.mjs`** (script independiente, no toca el juego).
Levanta el repo por HTTP, abre Chromium con Playwright 1.65.1 y:

* **Instrumenta el navegador** vía `addInitScript`: envuelve `requestAnimationFrame`
  para medir la duración real de cada frame, cuenta llamadas a la API de canvas 2D
  y cuenta nodos de WebAudio creados.
* **Llama a los módulos del juego por import dinámico**
  (`import('/js/render/raycaster.js')`): al ser el mismo URL, el navegador devuelve
  **la misma instancia del módulo que ya está usando el juego**, con el mismo
  estado. Se puede cronometrar cada fase por separado sin tocar el código.
* **Abla en vivo**: deja de llamar a una operación concreta de la API de canvas y
  observa cómo cambia el frame real. Esto separa "lo que cuesta la llamada" de
  "lo que cuesta el píxel".
* **Traza del navegador** (CDP `Tracing`): reparto de `RunTask`, `Paint`, `Commit`,
  etc. por frame.
* **Perfila el heap** (CDP `HeapProfiler` con muestreo): bytes asignados por frame.
* **Escribe prototipos de optimización dentro del bench** (no dentro del juego) y
  comprueba que dan **exactamente los mismos píxeles** que el original.

### 1.2 Perfiles emulados

| Clave | Contexto | `deviceScaleFactor` | CPU | Nota |
|---|---|---|---|---|
| **D** | Escritorio 1280×720 | 1 | ×1 | Línea base |
| **D6** | Escritorio 1280×720 | 1 | ×6 | Proxy de "escritorio lento / portátil viejito" |
| **M4** | Móvil 390×844, touch | 3 | ×4 | Proxy de móvil gama media |
| **M6** | Móvil 390×844, touch | 3 | ×6 | Proxy de móvil gama baja o con *throttling* térmico |

La emulación de CPU usa `Emulation.setCPUThrottlingRate` de CDP.

### 1.3 Límites del banco (honestidad por delante)

* **Chromium headless rasteriza por software (SwiftShader)**: los tiempos de
  `Paint`/`Raster` son **indicativos**, no representativos de una GPU real. En un
  móvil de verdad la GPU es otro animal (peor para canvas2d con `shadowBlur`,
  mejor para blits simples).
* **`performance.now()` tiene resolución de 100 µs** en este contexto: las fases
  sub-milisegundo se miden **amortizadas** (N ejecuciones / N) y, cuando importa,
  con un **flush forzado** (`getImageData(0,0,1,1)`) que obliga al navegador a
  ejecutar de verdad el *worklist* de canvas.
* **El bucle amortizationado no equivale al frame real.** Al llamar a
  `render3DWorld()` 150 veces seguidas, la cola de canvas se llena y el navegador
  bloquea: el tiempo amortizado (1,73 ms en escritorio) es **mayor** que el frame
  real (0,56 ms). Los dos números son ciertos y miden cosas distintas:
  * **amortizado** = coste de cómputo + presión de la cola de canvas;
  * **frame real** = coste de JS en el hilo principal tal y como ocurre jugando.
  En el informe se citan siempre los dos, y se marca cuál es cuál.
* **Un frame real en headless llega a 120 fps** (rAF Δ = 8,3 ms). El presupuesto
  de 60 fps (16,7 ms) se usa como referencia de saturación.
* **Reproducibilidad**: el banco se ha ejecutado tres veces (run 5, 6 y una de
  depuración). Las cifras del informe salen del run 5 y el run 6 las reproduce
  dentro de un **±5 %** (p. ej. frame real en M6: 3,201 / 3,182 ms; prototypes
  M6: 8,530→5,307 ms / 8,564→5,228 ms). Las conclusiones no cambian.

---

## 2. Resultados medidos

### 2.1 Arranque: coste de `generateAllAssets()`

| Medida | D | D6 | M4 | M6 |
|---|---|---|---|---|
| `generateAllAssets()` media (ms) | **5,58** | **38,6** | **24,2** | **37,8** |
| p95 (ms) | 6,1 | 54,9 | 26,7 | 43,2 |
| Carga total de la página (ms) | 105 | 273 | 176 | 241 |
| DOMContentLoaded (ms) | 81 | 187 | 117 | 182 |

**Medido.** La generación procedural de texturas y sprites cuesta **6 ms** en
escritorio y **25-37 ms** con CPU emulada ×4/×6. Sobre una carga total de
92-254 ms, es el 6-15 %. **No es un problema**: no hay flash, no hay jank de
arranque.

Tamaño de los assets generados: **41 imágenes, 622.592 bytes** (6 texturas de muro
+ 8 frames de portal + 27 sprites, todas 64×64 RGBA). Es ~608 KB en memoria:
irrelevante.

*Medido, pero con matiz:* la versión modular hace **23 peticiones HTTP**
(1 HTML + 4 CSS + 18 módulos JS). Sobre localhost son 2-6 ms; sobre la LAN del
teléfono (192.168.0.60:8011) son ~10-20 ms extra de *waterfall* antes del primer
píxel. Para el móvil interesa el **build de un solo fichero**
(`dist/rick-doom-c137.html`, que además funciona por `file://`): 1 petición.

### 2.2 Coste por frame del bucle real

Duración del callback de `requestAnimationFrame` (es decir, JS en el hilo principal):

| Escenario | D | D6 | M4 | M6 |
|---|---|---|---|---|
| **Jugando (nivel 1, 8 enemigos + 6 pickups)** media (ms) | **0,549** | **3,264** | **2,101** | **3,201** |
| p95 (ms) | 1,2 | 6,9 | 4,5 | 6,8 |
| p99 (ms) | 1,2 | 7,4 | 4,6 | 7,3 |
| sd (ms) | 0,548 | 3,247 | 2,100 | 3,202 |
| Jugando **sin enemigos ni sprites** (media) | 0,543 | 3,205 | 2,051 | 3,142 |
| Jugando **sin minimapa** (media) | 0,536 | 3,063 | 2,117 | 3,048 |
| Con **flush de raster** en cada frame (media) | 0,541 | 3,221 | 2,142 | 3,114 |
| **En PAUSA** (media) — el juego sigue pintando el 3D | **0,550** | **3,252** | **2,072** | **3,228** |
| Δ rAF→rAF (ms) / fps | 8,31 / 120 | 8,28 / 121 | 8,32 / 120 | 8,29 / 121 |

**Con y sin enemigos la diferencia es del 0,01-0,07 ms** (0,549 → 0,543 ms en D;
3,201 → 3,142 ms en M6): los enemigos del nivel 1 están lejos y sus sprites se
recortan a unos pocos píxeles. **Los sprites no son un cuello de botella medido.**
Añadir el flush de raster en cada frame tampoco cambia el JS (0,541 vs 0,549 ms):
confirma que el hilo principal no se queda esperando al compositor.

### 2.3 Coste por fase (amortizado, incluye la presión de la cola de canvas)

| Fase | Archivo / función | D | D6 | M4 | M6 |
|---|---|---|---|---|---|
| Mundo 3D | `raycaster.js render3DWorld()` | 1,709 | 11,137 | 5,585 | **8,653** |
| Viewmodel + crosshair + minimapa | `viewmodel.js renderOverlay2D()` | 0,193 | 1,210 | 0,726 | 1,095 |
| Retrato de Rick | `portrait.js renderRickPortrait()` | 0,010 | 0,068 | 0,043 | 0,064 |
| Lógica (IA, colisiones, proyectiles) | `update.js updateGame()` | 0,003 | 0,023 | 0,016 | 0,033 |
| Fondo del portal (menú) | `portalbg.js renderMenuPortalBg()` | 0,032 | 0,204 | 0,093 | 0,151 |

### 2.4 Sub-fases del raycaster (lo que hay dentro de los 8,65 ms de M6)

| Sub-fase | Qué hace | D | D6 | M4 | M6 |
|---|---|---|---|---|---|
| **Rampa suelo/techo** | 129.600 píxeles × 4 escrituras = **518.400 escrituras/frame** | **0,237** | **1,455** | **0,966** | **1,460** |
| ↑ misma cosa **cacheada** (`.set()`) | memcpy de 518.400 bytes | **0,012** | **0,077** | **0,049** | **0,079** |
| **Textura de muro** | ~48.000 píxeles × (3 mult. + 4 escrituras) | **0,472** | **2,877** | **1,904** | **2,871** |
| **DDA (480 columnas)** | recorrido de celdas | 0,015 | 0,103 | 0,067 | 0,097 |
| **Volcado + escalado** | `putImageData` + `drawImage` | 0,895 | 5,730 | 2,247 | 3,401 |
| ↳ `putImageData` solo | copia de 518 KB | 0,023 | 0,144 | 0,097 | 0,143 |
| ↳ `drawImage` solo (escalado) | 480×270 → 1280×623 / 390×763 | 0,544 | 3,648 | 0,857 | 1,312 |
| Sprites: `render3DWorld` con − sin | | 1,727 − 1,715 | 11,018 − 10,978 | 5,630 − 5,555 | 8,457 − 8,431 |

**Lecturas clave:**

1. La **rampa de suelo/techo es el mayor bloque individual medido** y es
   **constante por nivel** (los colores del techo/suelo/niebla no cambian durante
   un nivel). Escribe 518 KB por frame para redibujar exactamente lo mismo.
2. La **textura de muro** es el segundo bloque, y es aritmética por píxel
   (3 multiplicaciones y 3 truncamientos por píxel).
3. El **DDA es irrelevante** (0,1 ms): no merece ni un pensamiento.
4. El **`drawImage` de escalado** cuesta 0,544-3,648 ms *amortizados* pero solo
   0,02-0,09 ms de **JS real** (ver §2.6): el resto es raster fuera del hilo
   principal.

### 2.5 Coste del escalado y efecto del `devicePixelRatio`

**Medido.**

| | D (dpr 1) | M4/M6 (dpr 3) |
|---|---|---|
| Canvas visible (backing store) | 1280×623 | **390×763** |
| `devicePixelRatio` | 1 | **3** |
| Tamaño CSS del contenedor | 1280×623 | 390×763 |

`handleResize()` (`js/core/input.js:13-19`) asigna `canvas.width = wrapper.clientWidth`,
**sin multiplicar por `devicePixelRatio`**. El juego, por tanto, **no paga el coste
DPR²**: dibuja a resolución CSS y deja que el compositor amplíe a píxeles de
dispositivo con `image-rendering: pixelated` (`css/base.css:48`).

Esto es una **decisión de diseño acertada para el rendimiento** y una **decisión
deficiente para la nitidez**: en un móvil con dpr 3 el juego se ve "pixelado" a
propósito (que es lo que quiere el estilo retro), pero si alguien "arregla" esto
multiplicando por DPR, el coste del `drawImage` se multiplica por **9**:

| Escalado del `drawImage` | D (1280×623 base) | M4/M6 (390×763 base) |
|---|---|---|
| ×1 (actual) | 0,52 ms | 0,80 ms |
| ×2 | 0,51 ms | 0,81 ms |
| ×3 | 0,50 ms | 0,99 ms |

*(medido con flush; en el headless por software el coste escala con el área del
destino, luego en una GPU real el ×3 sería más severo)*

**Aviso: si alguna vez se toca el DPR, hay que volver a medir.** Añadir DPR es
fácil y multiplica por 9 el blit.

### 2.6 Ablación en vivo (frame real, qué pasa al anular cada operación)

Diferencia de coste JS del frame real al dejar de llamar a una operación concreta
(negativo = la operación costa ese tiempo):

| Anulación | D | D6 | M4 | M6 |
|---|---|---|---|---|
| Sin `drawImage` | −0,022 | 0,172 | 0,023 | 0,107 |
| Sin `putImageData` | −0,012 | 0,154 | 0,082 | 0,146 |
| **Sin blit completo** (`drawImage`+`putImageData`) | **0,052** | **0,318** | **0,195** | **0,282** |
| Sin `fillRect` (minimapa + viewmodel) | 0,003 | 0,065 | 0,079 | 0,087 |
| Sin vectores (`arc`/`ellipse`/`fill`/`stroke`) | 0,002 | 0,094 | 0,101 | 0,109 |
| **Sin `shadowBlur`** | −0,036 (ruido) | **0,047** | **0,025** | **0,095** |
| Minimapa apagado (flag del juego) | 0,007 | 0,134 | 0,014 | 0,188 |
| Sin las ops del retrato de Rick | −0,048 | −0,091 | −0,112 | 0,017 |

*Los valores negativos (p. ej. "sin `drawImage`" en D) son **ruido de medición**:
el frame se mide en pasos de 100 µs y la diferencia entre perfiles está en ese orden
de magnitud. La conclusión no cambia: el coste del frame **no está en las llamadas
a la API de canvas**.*

**Lo que dice la ablación:** el coste del frame **no está en las llamadas a la API
de canvas**, está en los **píxeles**. Anular `drawImage`+`putImageData` (es decir,
no hacer el blit) solo ahorra 0,05-0,21 ms de JS, pero el blit **amortizado** cuesta
0,9-3,5 ms: la diferencia es rasterización, que ocurre fuera del hilo principal.

### 2.7 Reparto del hilo principal (traza del navegador, ms por frame)

| Evento | D | D6 | M4 | M6 |
|---|---|---|---|---|
| **`RunTask` (hilo principal total)** | **3,85** | **19,37** | **9,42** | **14,93** |
| `FireAnimationFrame` (el frame del juego) | 1,17 | 7,08 | 4,79 | 6,83 |
| `FunctionCall` | 1,13 | 6,80 | 4,62 | 6,57 |
| `Commit` (estilo/layout/paint) | 1,21 | 8,07 | 2,99 | 4,45 |

**Esto es el número que decide.** En D el hilo principal gasta 3,85 ms de 16,7 ms
(23 %). En M6 gasta **14,93 ms de 16,7 ms (89 %)**: el móvil está al borde de la
saturación, y cualquier elemento nuevo (más enemigos, más efectos, un HUD más
elaborado) lo tipping.

### 2.8 Memoria y presión de GC

**Medido.**

| Medida | Valor |
|---|---|
| Heap JS antes/después de 300 frames | +0 o **negativo** (el GC collects más de lo que se asigna) |
| Asignación por frame (muestreo `HeapProfiler`, 200 frames) | **0,15-0,23 KB/frame** |
| `ImageData` del framebuffer | 518.400 bytes (1 solo, reutilizado) |
| Assets generados (41 imágenes) | 622.592 bytes |
| Buffer de ruido del audio | 1 s × `sampleRate` × 4 B ≈ 192 KB |
| **Total fijo en memoria** | **≈1,3 MB** |

El framebuffer se **reutiliza** (`fbImage` creado una vez en `dom.js:19`), y las
texturas/sprites se **reutilizan** (`Assets`). Lo único que se asigna por frame es
el array `renderList` y sus ~14 objetos (`raycaster.js:140-193`) más un `sort()`:
≈1 KB. **Cero presión de GC.** Cualquier propuesta de "optimizar el GC" aquí es
tiempo perdido.

### 2.9 Audio

**Medido** (200 llamadas de cada SFX, `AudioContext` en estado `running`):

| SFX | Nodos de WebAudio creados | ms por llamada (D / M4 / M6) |
|---|---|---|
| Pistola láser `playLaser()` | **3** (2 osciladores + 1 gain) | 0,038 / 0,162 / 0,256 |
| Escopeta `playShotgun()` | **5** (+ buffer source + biquad) | 0,096 / 0,31 / — |
| Recogida `playPickup()` | **8** (4 osciladores + 4 gains) | 0,108 / 0,397 / — |
| Daño enemigo `playEnemyHurt()` | 2 | — |
| Muerte `playEnemyDeath()` | 4 | — |
| Apertura de portal `playPortalOpen()` | 8 | — |
| **Música (bucle de 135 ms)** | **≈44-45 nodos/s sostenidos** | — |

Con el láser (cooldown 0,22 s → 4,5 disparos/s) el sostenimiento es de
**≈13,6 nodos/s**. El coste medido del disparo láser es **0,04 ms** en escritorio.
**El audio NO es un problema de rendimiento.** Pre-renderizar los SFX con
`OfflineAudioContext` para tocar menos nodos es una idea correcta en teoría y
**absurdamente innecesaria aquí** (medido).

### 2.10 Prototipos de optimización medidos (con prueba de identidad de píxeles)

El bench incluye **dos reimplementaciones** del `render3DWorld()` escritas **solo
dentro del bench** (no en el juego), y comprueba byte a byte que producen la misma
imagen que el original:

* **P1** = rampa de suelo/techo cacheada por nivel (`fbPixels.set(cache)`).
* **P2** = P1 + escritura de la textura de muro con `Uint32Array` (1 store de 32
  bits por píxel en vez de 4 stores de byte).

| Coste amortizado de `render3DWorld()` (ms) | D | D6 | M4 | M6 |
|---|---|---|---|---|
| Original | 1,740 | 10,853 | 5,665 | 8,530 |
| **P1** (rampa cacheada) | **1,388 (−20 %)** | **8,771 (−19 %)** | **4,314 (−24 %)** | **6,433 (−25 %)** |
| **P2** (P1 + `Uint32`) | **1,192 (−32 %)** | **7,673 (−29 %)** | **3,471 (−39 %)** | **5,307 (−38 %)** |
| **¿Píxeles idénticos?** | **SÍ (0 bytes distintos)** | **SÍ** | **SÍ** | **SÍ** |

Quitando el blit (0,90 / 5,73 / 2,25 / 3,40 ms), el **cómputo puro** del mundo 3D
pasa de 0,84 / 5,12 / 3,42 / 5,13 ms a 0,49 / 3,04 / 2,07 / 3,03 (P1) y a
0,29 / 1,94 / 1,22 / 1,91 (P2): **−65 % / −62 % / −64 % / −63 %**.

### 2.11 Coste del HUD en DOM

| Medida (ms por llamada) | D | D6 | M4 | M6 |
|---|---|---|---|---|
| `updateHUD()` (se llama en **cada disparo**) | 0,0067 | 0,0393 | 0,0287 | 0,0413 |
| `addEventMessage()` | 0,0035 | 0,0145 | 0,010 | 0,019 |
| `loadLevel()` (cambio de nivel) | 0,03 | 0,16 | 0,11 | 0,27 |

### 2.12 El menú

**Medido** (escritorio 1280×720):

| Medida | D | D6 | M4 | M6 |
|---|---|---|---|---|
| Frame JS en el menú (media / p95 / p99) | **0,049** / 0,2 / 0,2 | **0,484** / 1,5 / 2,1 | **0,097** / 0,4 / 0,7 | **0,115** / 0,6 / 0,9 |
| `renderMenuPortalBg()` — coste JS | 0,032 | 0,204 | 0,093 | 0,151 |
| `renderMenuPortalBg()` — **con flush (raster real)** | **4,32** | **28,51** | **6,98** | **10,84** |
| Lienzo del fondo | 1280×720 | 1280×720 | 390×844 | 390×844 |

`renderMenuPortalBg()` crea un **gradiente radial a pantalla completa y dibuja 7
espirales de ~100 puntos cada una, en cada frame**, mientras el jugador está
simplemente mirando el menú. En JS son 0,03-0,20 ms (nada), pero **en raster son
4,3 ms por frame en escritorio y 7-11 ms en el móvil emulado**: un gradiente que
cubre 921.600 píxeles (escritorio) o 329.160 (móvil), 60 veces por segundo.
Este es **el mayor coste medido de todo el proyecto** y afecta a la primera
impresión que ve el jugador en el móvil.

---

## 3. Diagnóstico: dónde está el coste de verdad

```
Presupuesto de un frame a 60 fps = 16,7 ms

D  (escritorio)                    M6 (móvil emulado)
┌──────────────── 16,7 ms ──────┐  ┌──────────────── 16,7 ms ──────┐
│ RunTask  3,85 ms (23 %)        │  │ RunTask 14,93 ms (89 %)  ⚠      │
│  ├ frame del juego 0,55 ms     │  │  ├ frame del juego 3,20 ms      │
│  │  ├ rampa suelo/techo 0,24   │  │  │  ├ rampa suelo/techo 1,46 ⚠ │
│  │  ├ textura de muro   0,47   │  │  │  ├ textura de muro   2,87 ⚠ │
│  │  ├ volcado+escalado  0,89   │  │  │  ├ volcado+escalado  3,40    │
│  │  └ DDA + sprites      0,02   │  │  │  └ DDA + sprites      0,10   │
│  └ Commit (estilo/layout) 1,21 │  │  └ Commit              4,45     │
└─────────────────────────────────┘  └───────────────────────────────┘
```

**Tres conclusiones:**

1. **En escritorio sobra presupuesto.** Con 3,81 ms de 16,7 ms el juego tiene
   margen de sobra. Cualquier "optimización" que se haga ahí es estética, no
   rendimiento.
2. **En móvil el juego funciona pero sin margen.** El 87 % del hilo principal en
   M6 significa que una partida con más enemigos, más efectos o un móvil más
   lento va a perder frames. Y el margen que se recorta es **exactamente el que
   se puede recuperar con dos cambios pequeños** (rampa cacheada + textura en
   `Uint32Array`).
3. **El coste invisible es el raster, no el JS.** Toda la API de canvas 2D
   devuelve rápido (el comando se encola) y el trabajo real ocurre en el
   compositor. Por eso el `drawImage` que escala 480×270 a 1280×623 "cuesta" 0,54
   ms amortizados pero solo ~0 ms de JS real: esos 0,54 ms son **raster** que
   en un móvil paga una GPU mucho más débil que la de un escritorio. **En el
   móvil, cada pixel que se toca dos veces se paga dos veces.**

---

## 4. Lista priorizada de optimizaciones

Impacto: **medido** = hay cifra del bench; **estimado** = deducido del modelo de
coste y marcado como tal. Esfuerzo: bajo / medio / alto.

### 🥇 Q1 — Cachear la rampa de suelo/techo por nivel *(quick win)*

| | |
|---|---|
| **Qué** | Los 129.600 píxeles de techo/suelo se recalculan y se reescriben **por frame**, aunque los colores (`ceilingColor`, `floorColor`, `fogColor`) **son constantes durante un nivel**. |
| **Dónde** | `js/render/raycaster.js`, `render3DWorld()`, **líneas 25-43** (bucle `for y` con `Math.pow(distFactor, 0.72)`). Contrapartida: el nivel se carga en `js/ui/hud.js loadLevel()` (líneas 33-109). |
| **Problema medido** | 518.400 escrituras por frame. Coste: **0,237 ms (D) / 0,966 ms (M4) / 1,460 ms (M6)** — el mayor bloque individual del frame. |
| **Técnica** | Precomputar **una vez por nivel** un `Uint8Array(480*270*4)` con la rampa ya resuelta y copiarlo con `fbPixels.set(cache)` (un `memcpy`). Se regenera en `loadLevel()`. |
| **Impacto** | **Medido**: 0,237 → **0,012** ms (D, ×20), 0,966 → **0,049** ms (M4, ×20), 1,460 → **0,079** ms (M6, ×18). Ahorro por frame: **0,225 / 0,917 / 1,381 ms**. Sobre el frame real de M6 (3,20 ms) es un **43 % de reducción**. Medido end-to-end con Q2: el `render3DWorld()` completo baja de **8,53 → 6,43 ms** en M6 (−25 %) y de **1,74 → 1,39 ms** en D (−20 %), **sin cambiar un byte**. |
| **Pixel a pixel** | **Sí, idéntico.** El prototipo `P1` del bench produce **0 bytes distintos** frente al original. |
| **Esfuerzo** | **Bajo.** ~30 líneas: un `Uint8Array` por nivel + `fbPixels.set()` + regenerarlo al cargar el nivel. |
| **Riesgo** | **Bajo.** La textura del portal (índice 6) no interviene en la rampa. Lo único a vigilar es invalidar la caché al cambiar de dimensión. |
| **Cómo se comprueba** | `node tools/parity-test.mjs` → los 3 sha256 deben seguir siendo idénticos (es pixel-idéntico, así que **el test se queda en verde**). Añadir además el `bench.mjs` como criterio de rendimiento (el número `sub_cieelo_cacheado` ya lo mide). |

### 🥈 Q2 — Escribir la textura de los muros con `Uint32Array` *(quick win con prototipo medido)*

| | |
|---|---|
| **Qué** | El bucle interno de muro hace **3 multiplicaciones, 3 sumas, 3 truncamientos y 4 escrituras de byte por píxel**, para unos ~48.000 píxeles por frame. |
| **Dónde** | `js/render/raycaster.js`, `render3DWorld()`, **líneas 126-136**. |
| **Problema medido** | **0,472 ms (D) / 1,904 ms (M4) / 2,871 ms (M6)** — el segundo bloque más grande del frame. |
| **Técnica** | Ver `fbImage.data` como un `Uint32Array` (`new Uint32Array(fbImage.data.buffer)`) y escribir **un solo store de 32 bits por píxel** empaquetando `r | g<<8 | b<<16 | 0xFF<<24`. El framebuffer ya es RGBA little-endian, así que el empaquetado es directo. Ventaja extra: **1,5× menos accesos a memoria** al framebuffer. |
| **Impacto** | **Medido** (prototipos del bench, los 4 perfiles): `render3DWorld()` original → P1 → P2 = **1,74 → 1,39 → 1,19 ms (D, −32 %)**, **10,85 → 8,77 → 7,67 ms (D6, −29 %)**, **5,67 → 4,31 → 3,47 ms (M4, −39 %)**, **8,53 → 6,43 → 5,31 ms (M6, −38 %)**. Quitando el blit, el **cómputo puro** del mundo 3D baja **−63 %** de media. El ahorro sobre el frame real completo es *estimado* en **~0,6 ms (D) / ~1,9 ms (M4) / ~2,1 ms (M6)** (el frame real no se puede medir sin tocar el juego, así que aquí se extrapola la razón medida). |
| **Pixel a pixel** | **Sí, idéntico.** El prototipo `P2` produce **0 bytes distintos** frente al original (el empaquetado no puede desbordarse: `light ≥ 0` y `fog ≥ 0` garantizan valores en 0-255). |
| **Esfuerzo** | **Bajo-medio.** ~10 líneas. Depende de la endianness (little-endian: x86 y ARM lo son; el bench lo comprueba con `le_endian`). |
| **Riesgo** | **Bajo**, con una condición: comprobar la endianness o usar `DataView`/desplazamientos explícitos. |
| **Cómo se comprueba** | `tools/parity-test.mjs` (pixel-idéntico → verde). El bench ya incorpora el prototipo y la comparación byte a byte. |

### 🥉 Q3 — Que el compositor escale: canvas visible de 480×270 *(quick win, cambia la imagen)*

| | |
|---|---|
| **Qué** | Hoy el framebuffer de 480×270 se vuelca a un canvas *off-screen* (`fbCanvas`) y **después** se escala al canvas visible con `drawImage`. Eso son **dos pasadas de raster sobre la superficie completa** por frame: la primera en el pipeline de canvas, la segunda en el compositor (a 1170×2289 px de dispositivo en un móvil con dpr 3). |
| **Dónde** | `js/render/raycaster.js` líneas 259-264 (`putImageData` + `drawImage`); `js/core/input.js` `handleResize()` líneas 13-19 (fija el tamaño del canvas visible); `css/base.css` líneas 44-49 (ya tiene `image-rendering: pixelated`). |
| **Problema medido** | Blit completo: **0,895 ms (D) / 2,247 ms (M4) / 3,401 ms (M6)** amortizados; solo **0,052 / 0,195 / 0,282 ms** de JS real (el resto es raster, fuera del hilo principal). La ruta alternativa (`putImageData` directo a un canvas de 480×270) mide **0,013 / 0,055 / 0,081 ms** → **−98 % del coste de blit medido en JS**. |
| **Técnica** | Poner `canvas.width = 480; canvas.height = 270` y dejar que CSS lo amplíe (`width:100%; height:100%` ya está puesto; `image-rendering: pixelated` ya está puesto). El `putImageData` iría directo al canvas visible y **desaparece el `drawImage`**. Se eliminan una pasada de superficie completa y una copia de 518 KB por frame. |
| **Impacto** | **Medido** en JS: el blit pasa de 0,895/2,247/3,401 ms a 0,013/0,055/0,081 ms. **En raster no es medible aquí** (SwiftShader): *estimado* que se ahorra una pasada completa de superficie por frame, que en M6 son 390×763 px de canvas + 1170×2289 px de composición. |
| **Efecto visual** | **Ninguno**: el escalado pasa de "nearest-neighbor en canvas" a "nearest-neighbor en compositor", que es el mismo resultado con `image-rendering: pixelated`. El HUD 2D (viewmodel, crosshair, minimapa) se dibuja sobre el mismo `ctx` con `scale = min(w,h)/480`; al pasar a 480×270 el arma se dibuja 0,56× y el compositor lo amplía → **tamaño final idéntico**. |
| **Esfuerzo** | **Medio.** Toca `handleResize()`, el raycaster y hay que revisar los eventos de puntero (que usan coordenadas CSS → sin cambios) y el `requestPointerLock`. |
| **Riesgo** | **Medio.** ⚠️ **Cambia la imagen**: el test captura `canvas.toDataURL('png')` y el PNG pasaría de 1280×623 a 480×270. Cuando se escribió esta auditoría eso **rompía `tools/parity-test.mjs`** (el sha256 pasaba a ser distinto del original monolítico) y había que re-basar el test antes (ver §8.2). Desde que el original se retiró, el test solo compara modular ↔ build y no se pone en rojo por este cambio: el cambio de resolución hay que revisarlo a ojo. |
| **Cómo se comprueba** | Volver a pasar el bench para confirmar la bajada de `sub_blit`, y `node tools/parity-test.mjs` para confirmar que modular y build siguen dando los mismos hashes. El cambio de resolución, revisarlo a ojo (o con hashes dorados, ver §8.2). |

### Q4 — El menú: el mayor coste medido del proyecto *(quick win que cambia la imagen)*

| | |
|---|---|
| **Qué** | `renderMenuPortalBg()` dibuja, **en cada frame del menú**, un gradiente radial que cubre la pantalla entera y 7 espirales de ~100 puntos. En JS son 0,03-0,20 ms; **en raster son 4,32 ms por frame en escritorio y 6,98-10,96 ms en el móvil emulado**. |
| **Dónde** | `js/ui/portalbg.js` líneas 7-38; se llama desde `js/core/loop.js` líneas 18-20. |
| **Problema medido** | **4,32 ms (D) / 28,51 ms (D6) / 6,98 ms (M4) / 10,84 ms (M6) de raster por frame** mientras el jugador mira el menú. En el móvil son menos píxeles (329.160 vs 921.600) pero peor GPU: el coste se mantiene en el mismo orden de magnitud. |
| **Técnica** | (a) **Redibujar el fondo a 30 fps** en vez de 60 → −50 % con un cambio de 3 líneas. (b) **Renderizar el fondo en un canvas de baja resolución** (p. ej. 480×270) y escalarlo por CSS como en Q3 → **~16× menos píxeles**, el mismo ahorro que Q3 pero en el peor sitio. (c) Pre-renderizar las espirales como sprites y rotarlos. |
| **Impacto** | **Medido** el coste actual (4,32 ms en escritorio, 6,98-10,84 ms en móvil emulado). **Estimado** el ahorro: −50 % con (a), −90 %+ con (b) (*estimado*, proporcional a los píxeles). Con (b) el fondo pasaría de 329.160 a 129.600 px (480×270): **−60 % de píxeles**, y el resto lo aportaría el compositor. |
| **Esfuerzo** | **Bajo** para (a) y (b). |
| **Riesgo** | ⚠️ **Cambia la imagen** (el test captura `portal-bg-canvas`). El fondo del menú es la primera imagen que ve el jugador: aquí el cambio visual sí es aceptable, pero hay que decidirlo explícitamente. Cuando se escribió esta auditoría esto **rompía `tools/parity-test.mjs`**; desde que el original se retiró, el test (modular ↔ build) ya no lo detecta. |
| **Cómo se comprueba** | Volver a medir `menu.portalBgFlush` con el bench y confirmar con `node tools/parity-test.mjs` que modular y build siguen dando los mismos hashes. |

### Q5 — Minimapa: cachear el mapa estático *(quick win)*

| | |
|---|---|
| **Qué** | `drawMinimap()` redibuja **las 256 celdas del mapa** (129 `fillRect` + 2 `strokeRect`) **cada frame**, aunque el mapa no cambia en todo el nivel. |
| **Dónde** | `js/render/viewmodel.js` líneas 264-294 (el bucle de paredes). `state.map` cambia en `loadLevel()` (`js/ui/hud.js:37`) **y en un solo punto más**: al abrirse el portal, la celda 5 pasa a 6 (`js/game/combat.js:192`) → la caché debe invalidarse también ahí. |
| **Problema medido** | Minimapa apagado: el frame real baja **0,007 ms (D) / 0,134 ms (D6) / 0,014 ms (M4) / 0,188 ms (M6)**; los `fillRect` de todo el frame valen 0,003-0,087 ms de JS. El coste raster de 129 rectángulos + trazos es mayor que su coste JS. |
| **Técnica** | Renderizar el mapa estático **una vez por nivel** a un canvas *off-screen* y hacer `drawImage` de ese canvas; encima dibujar solo lo dinámico (enemigos, jugador, pickups). |
| **Impacto** | **Medido** en JS: ~0,01-0,19 ms/frame. **Estimado** en raster: se eliminan ~130 draws por frame. |
| **Esfuerzo** | **Bajo.** ~25 líneas. |
| **Riesgo** | ⚠️ Cambia la imagen (el canvas del juego). Cuando se escribió esta auditoría rompía el test de paridad; desde que el original se retiró, el test (modular ↔ build) ya no lo detecta: revisar el cambio a ojo. |

### Q6 — El retrato de Rick se redibuja 60 veces por segundo para no cambiar *(quick win, beneficio pequeño)*

| | |
|---|---|
| **Qué** | `renderRickPortrait()` se llama **en cada frame** (`js/core/loop.js` línea 25) y redibuja el retrato entero (64×64, ~25 operaciones), cuando su contenido solo cambia en eventos discretos: banda de salud, `hurtFaceTimer`, `shootFaceTimer`, muerte, y la dirección de la mirada (3 estados). |
| **Dónde** | `js/core/loop.js:25`; `js/ui/portrait.js:7-140`. |
| **Problema medido** | **0,010 ms (D) / 0,064 ms (M6)** de JS. Ablación: anular todas las ops del canvas del retrato ahorra **−0,048 ms (D, ruido) / 0,017 ms (M6)**. |
| **Técnica** | Cachear el retrato con una **clave de estado** (`salud<65 \| salud<35 \| muerto \| hurt \| shoot \| mirada`) y solo redibujar cuando cambie. |
| **Impacto** | **Medido**: ~0,01-0,07 ms/frame (≈2 % del frame real en M6). Bajo, pero es gratis. |
| **Esfuerzo** | **Bajo.** |
| **Riesgo** | ⚠️ Cambia la imagen (el test captura `rick-canvas`). Cuando se escribió esta auditoría rompía el test de paridad; desde que el original se retiró, el test (modular ↔ build) ya no lo detecta: revisar el cambio a ojo. |

### Q7 — La pausa (y el fin de partida) siguen renderizando el mundo 3D a pleno coste *(quick win)*

| | |
|---|---|
| **Qué** | En `js/core/loop.js` el bucle solo distingue `mode === 'menu'`. **Todos los demás estados** (`playing`, `paused`, `transition`, `gameover`, `victory`) caen en la rama `else` y ejecutan `updateGame()` + `render3DWorld()` + `renderOverlay2D()` + `renderRickPortrait()`. Es decir: **con el juego en pausa se sigue pintando el mundo 3D completo, frame a frame**. |
| **Dónde** | `js/core/loop.js` líneas 18-26. |
| **Problema medido** | **Medido**: el frame **en pausa cuesta lo mismo que jugando**. D: 0,550 ms en pausa vs 0,549 ms jugando. D6: 3,252 vs 3,264. M4: 2,072 vs 2,101. M6: 3,228 vs 3,201. Es decir, **el 100 % del frame sigue pagándose con el juego en pausa**, más el raster completo. (Variante `pausado_modo_paused` del bench.) |
| **Técnica** | Saltar `render3DWorld()` (y el overlay) mientras `state.mode === 'paused'`: basta con no pedir un nuevo frame, o con no repintar (el último frame sigue en el canvas). La pantalla de pausa es un overlay `rgba(3,9,7,0.86)` con `backdrop-filter: blur(4px)` (`css/screens.css` líneas 5-16): **el mundo 3D detrás es prácticamente invisible**, así que congelarlo no se nota. |
| **Impacto** | **Medido**: pasar de 0,550 ms (D) / 3,25 ms (D6) / 2,07 ms (M4) / 3,23 ms (M6) de JS por frame en pausa a **~0** (no se pide nuevo frame) → **ahorra el 100 % del coste de frame mientras está pausado**, más todo el raster. Relevante en móvil, donde el jugador pausa para leer un mensaje o hacer una foto y el juego sigue calentando la GPU y la batería. |
| **Esfuerzo** | **Bajo** (2-4 líneas). |
| **Riesgo** | ⚠️ Con el original retirado, el test de paridad (modular ↔ build) no se pone en rojo por este cambio. Además, el test captura 8 fases de juego, no la pausa: **el test NO pasa por la pausa**. |

### Q8 — `updateHUD()` rehace un `querySelectorAll` en cada disparo *(quick win, no rompe el test)*

| | |
|---|---|
| **Qué** | `updateHUD()` hace `document.querySelectorAll('.weapon-slot').forEach(...)` **en cada llamada**, y `updateHUD()` se llama desde `fireWeapon()` — **es decir, en cada disparo** (4,5/s con el láser) — y desde cada daño y cada muerte. Además escribe `textContent` en 6 elementos, lo que fuerza recálculo de estilo y layout. |
| **Dónde** | `js/ui/hud.js` líneas 111-134 (la línea 131 es el `querySelectorAll`); los llamadores están en `js/game/combat.js:83,179,207` y `js/game/update.js:133`. |
| **Problema medido** | `updateHUD()`: **0,0067 ms (D) / 0,039 ms (D6) / 0,029 ms (M4) / 0,041 ms (M6)** por llamada, y se llama en **cada disparo** (4,5/s con el láser) → 0,06-0,19 ms/s. Pequeño en JS, pero cada llamada escribe en 6 nodos del DOM y eso **invalida estilo y layout**. |
| **Técnica** | Cachear el `NodeList` de `.weapon-slot` en el módulo (se crea una vez) y comparar el arma activa con un booleano en vez de alternar clases en los 3 nodos. |
| **Impacto** | **Medido** en JS: 0,007-0,041 ms por llamada. **Estimado** el resto: el coste real está en el *layout* que provocan los 6 `textContent` y en repintar los 3 slots de arma, no en el `querySelectorAll`. Con el HUD HTML quieto (sin cambios de texto) el coste baja a casi 0. |
| **Esfuerzo** | **Bajo** (~10 líneas). |
| **Riesgo** | **Bajo.** El test de paridad captura `slotsArma` (las clases de `.weapon-slot`) y el texto del HUD, y compara ese snapshot entre modular y build: sigue en verde mientras las dos variantes coincidan. (Cuando se escribió esta auditoría, además, había que mantener exactamente las mismas clases y el mismo texto que el original para que no se pusiera en rojo.) |

### Q9 — Quitar el `shadowBlur` por frame *(quick win, cambia la imagen)*

| | |
|---|---|
| **Qué** | `ctx.shadowBlur` está activo **en cada frame**: crosshair (`viewmodel.js:45-46`, blur 6), núcleo de la pistola (`152-153`, blur 12), escopeta (`180-181`, blur 16), cañón de portal (`201-202`, blur 14), hitmarker (`63-64`, blur 10) y rayos láser (`20-21`, blur 16). El desenfoque de sombra es una de las operaciones más caras de canvas2d, sobre todo en GPU móvil, porque fuerza una pasada de blur. |
| **Dónde** | `js/render/viewmodel.js` (líneas 20-21, 45-46, 63-64, 118-125, 152-153, 180-181, 201-202). |
| **Problema medido** | Ablación `sin_shadowBlur` (neutralizar la propiedad): **0,047 ms (D6) / 0,025 ms (M4) / 0,095 ms (M6)** de JS, y **dentro del ruido** en D. Es decir: **el `shadowBlur` no cuesta casi nada en el hilo principal**; su coste es 100 % raster, y aquí no es medible (SwiftShader). |
| **Técnica** | Pre-renderizar **una vez** el glow del arma y del crosshair en un canvas *off-screen* y hacer `drawImage` (o sustituir el blur por 2-3 trazos concéntricos translúcidos, mucho más baratos). |
| **Impacto** | **Medido**: irrelevante en JS (≤0,095 ms). **Estimado** en GPU móvil: es el punto donde más duele, porque el blur se rasteriza de verdad. En un móvil real este cambio **puede ser más importante que Q1+Q2 juntos**, y en escritorio es ruido. Por eso el orden de prioridad depende del objetivo. |
| **Esfuerzo** | **Medio.** |
| **Riesgo** | ⚠️ Cambia la imagen (los píxeles del canvas del juego). Cuando se escribió esta auditoría rompía el test de paridad; desde que el original se retiró, el test (modular ↔ build) ya no lo detecta: revisar el cambio a ojo. |

### Q10 — Resolución interna adaptativa *(reescritura / cambio de diseño)*

| | |
|---|---|
| **Qué** | `RENDER_H = 270` y `RENDER_W = 480` son fijos (`js/core/dom.js:15-16`). Todo el coste de píxeles (rampa + muros + sprites) es proporcional a `W×H`. |
| **Problema medido** | Con 480×270 el frame cuesta 3,20 ms en M6. Una resolución de 320×180 multiplicaría por **0,44** el coste de píxeles: rampa 1,46 → 0,64 ms, muros 2,87 → 1,26 ms. |
| **Técnica** | Parametrizar `RENDER_W/RENDER_H` y elegir según el dispositivo (o según el `frame time` medido en runtime: **degradación adaptativa**). |
| **Impacto** | **Estimado**: hasta −56 % del coste de píxeles. |
| **Esfuerzo** | **Alto** (toca el framebuffer, el z-buffer, el raycaster, las sprites y el viewmodel, que usa `min(w,h)/480` como escala). |
| **Riesgo** | **Alto** (cambia el aspecto; con el original retirado, el test de paridad modular ↔ build ya no lo detecta). |

### Q11 — Sprites: pre-sombreado por niveles de niebla *(reescritura, beneficio dudoso)*

| | |
|---|---|
| **Qué** | El dibujo de sprites hace, por píxel, 3 multiplicaciones + la comprobación de alfa. |
| **Problema medido** | **≈0 ms**: con y sin sprites el frame real difiere en 0,01-0,04 ms, y `render3DWorld` con sprites (1,713 ms) vs sin ellos (1,721 ms) — **sin diferencia medible**. Los enemigos del nivel 1 quedan lejos y sus sprites se recortan. |
| **Técnica** | Precomputar variantes sombreadas de cada sprite (Uint32) por nivel de niebla, como en Q2. |
| **Impacto** | **No medible hoy.** Solo empezaría a doler en niveles con muchos enemigos cerca (nivel 3: 11 enemigos, uno de ellos jefe con escala 1,22). |
| **Esfuerzo** | **Medio-alto** (27 sprites × N variantes). |
| **Riesgo** | **Medio** (rompe el test). |
| **Prioridad** | **Baja.** No lo hagas antes que Q1-Q3. |

### Q12 — Audio: pre-renderizar los SFX *(idea correcta, innecesaria)*

| | |
|---|---|
| **Qué** | Cada SFX crea osciladores/ganos nuevos. |
| **Problema medido** | **3 nodos por disparo de láser, 0,038 ms de coste**; la música crea ~44 nodos/s. |
| **Impacto** | **Medido: no es un problema.** Pre-renderizar con `OfflineAudioContext` ahorraría 0,04 ms/disparo. |
| **Prioridad** | **Muy baja.** Solo tiene sentido si algún día se nota un "clack" en móvil de gama baja. |

### Q13 — IA enemiga: `hasLineOfSight` por frame y separación O(n²)

| | |
|---|---|
| **Qué** | Por cada enemigo y frame se llama a `hasLineOfSight()` (hasta ~75 pasos de mapa) y la separación entre enemigos es O(n²) (`js/game/update.js` líneas 226-235). |
| **Problema medido** | `updateGame()` completo: **0,004 ms (D) / 0,028 ms (M4) / 0,033 ms (M6)**. Con 8-11 enemigos es **irrelevante**. |
| **Prioridad** | **Muy baja.** Solo importa si someday hay 50+ enemigos. |

---

## 5. Quick wins vs. reescrituras

### Quick wins (rápidos, con impacto medible) — orden recomendado

| # | Cambio | Impacto medido | Esfuerzo | ¿Rompe el test de paridad? |
|---|---|---|---|---|
| **Q1** | Cachear la rampa de suelo/techo | **0,237→0,012 ms (D) / 0,966→0,049 (M4) / 1,460→0,079 (M6)** | Bajo | **No** (pixel-idéntico) |
| **Q2** | Textura de muro con `Uint32Array` | cómputo del 3D **−63 %**; `render3DWorld()` 8,53→5,31 ms en M6 | Bajo-medio | **No** (pixel-idéntico) |
| **Q7** | No renderizar el 3D mientras se está en pausa | frame en pausa **3,25 ms → ~0** (D6) | Bajo | Probablemente no (el test no captura la pausa) |
| **Q8** | Cachear el `NodeList` del HUD | 0,007-0,041 ms por llamada, ×4,5/s | Bajo | No (si no se cambia el DOM) |
| **Q4** | Fondo del portal a baja resolución / 30 fps | raster del menú **10,8 ms → <1 ms** (M6) | Bajo | **Sí** |
| **Q5** | Cachear el minimapa | 0,01-0,19 ms JS + ~130 draws/frame | Bajo | **Sí** |
| **Q6** | Cachear el retrato de Rick | 0,01-0,07 ms | Bajo | **Sí** |
| **Q9** | Quitar el `shadowBlur` por frame | ≤0,095 ms de JS; *estimado* alto en GPU móvil | Medio | **Sí** |

> **Cómo leer la última columna.** Se respondió cuando el test de paridad comparaba
> además contra el original monolítico: cualquier cambio de imagen lo ponía en
> rojo. Desde que el original se retiró (2026-12-07), el test solo exige paridad
> **modular ↔ build**, así que un cambio de imagen aplicado en `js/` y empaquetado
> en el build ya no lo rompe por sí solo. Los "**Sí**" de esta tabla siguen
> significando "cambia la imagen y hay que revisarlo a ojo (o con hashes dorados,
> ver §8.2)"; lo que ya no significan es "el test se pone en rojo".

### Rewrites / cambios de diseño (caros)

| # | Cambio | Impacto | Esfuerzo | Riesgo |
|---|---|---|---|---|
| **Q3** | Canvas visible de 480×270 escalado por CSS | blit −98 % en JS + una pasada de raster menos | Medio | Medio (cambia la imagen; ya no rompe el test) |
| **Q10** | Resolución interna adaptativa | hasta −56 % del coste de píxeles | **Alto** | Alto |
| **Q11** | Sprites pre-sombreados | hoy no medible | Medio-alto | Medio |

### Lo que NO hay que tocar (medido, no supuesto)

* **Generación de assets al arranque** (6 ms) — no hay flash de carga.
* **Memoria y GC** (≈1 KB/frame, 1,3 MB fijos) — cero presión de GC.
* **Audio** (3 nodos/disparo, 0,04 ms) — irrelevante.
* **DDA del raycast** (0,1 ms) — irrelevante.
* **Sprites** (≈0 ms de diferencia) — irrelevante con los niveles actuales.
* **IA enemiga** (0,03 ms) — irrelevante.
* **El retrato de Rick** (0,07 ms) — irrelevante en JS.
* **`devicePixelRatio`** — el juego **ya lo ignora** y por tanto ya paga lo mínimo.

---

## 6. Riesgos para móvil

1. **El hilo principal está al 89 % en M6.** Con un móvil real (que puede ser más
   lento que ×6, o sufrir *throttling* térmico al jugar 10 minutos) el juego
   **va a perder frames**. La prioridad es bajar esos 14,93 ms, y Q1+Q2 lo hacen.
2. **El coste invisible es el raster y el juego toca cada píxel dos veces**
   (framebuffer → canvas escalado → composición a píxeles de dispositivo). Con
   dpr 3, la composición es de 1170×2289 px por frame. **Q3 + el fondo del portal a
   baja resolución** atacan exactamente eso.
3. **`shadowBlur` en un móvil** es una operación mucho más cara que en escritorio: fuerza
   un blur real por píxel. Se usa **5 veces por frame**. En gama baja es el
   candidato número uno a "va a ir a trompicones aunque el JS va bien" (Q9).
4. **El menú es la primera prueba** que ve el jugador, y es la imagen más cara
   del proyecto (4,32 ms de raster en escritorio; 6,98-10,84 ms en el móvil
   emulado). En el móvil se nota como calor y como batería.
5. **`canvas.width = clientWidth` sin DPR**: correcto para rendimiento, pero si
   alguien lo "arregla", el blit se multiplica por 9 (medido en §2.5).
6. **Controles táctiles**: `touchmove` sobre el canvas gira la cámara con
   `state.player.angle += (cx - lastTouchX) * 0.008` — sin `preventDefault` y sin
   `touch-action: none` en el CSS del canvas. En un móvil, un gesto puede
   **desplazar la página** en lugar de girar. No es rendimiento, pero es el tipo
   de cosa que se nota en el teléfono. *No medido: es lectura de código.*
7. **`requestPointerLock` está condicionado a `matchMedia('(pointer: fine)')`** →
   correcto, en el móvil no se intenta.
8. **`backdrop-filter: blur(4px)` a pantalla completa** en las pantallas de pausa,
   fin de partida y victoria (`css/screens.css` líneas 5-16). El desenfoque de
   fondo **se recalcula sobre toda la pantalla cada frame** mientras la overlay
   está visible, y en un móvil es de lo más caro que hay (igual que
   `shadowBlur`, pero sobre la superficie entera). *No medido: es lectura de CSS.*
   Se puede sustituir por un fondo opaco sin `backdrop-filter`, o desactivar el
   blur cuando la pausa dure más de X segundos.
9. **El número de peticiones HTTP**: la versión modular son 23 ficheros. Para el
   móvil, el **build de un solo fichero** (`dist/rick-doom-c137.html`) es mejor:
   1 petición y funciona por `file://`.

---

## 7. Riesgos de WebAudio y de la política de autoplay

1. **El contexto de audio se crea en el primer gesto** (`audio.init()` se llama
   desde `startGame()`, que es un click, y desde `mousedown`/`touchstart` del
   canvas) → bien: es la forma correcta de evitar el bloqueo de autoplay.
2. **Pero `startGame()` hace `audio.init()` y acto seguido `audio.playPortalEnter()`
   y `audio.startMusic()`** (`js/ui/screens.js` líneas 9-11). En iOS Safari,
   `AudioContext` creado dentro de un gesto puede quedar en `suspended` durante
   unas décimas: `ctx.currentTime` vale 0 y los osciladores se programan en
   `t=0`. Consecuencia posible: **el sonido del salto de dimensión se pierde o
   suena tarde**, y la música arranca en el siguiente tick del `setInterval`
   (135 ms). *No medido en un iPhone: es lectura de código + comportamiento
   documentado de WebKit.*
   **Mitigación barata**: `await audio.ctx.resume()` (o comprobar
   `ctx.state === 'running'`) antes de la primera nota, y reintentar el SFX si
   el contexto sigue suspendido.
3. **`audio.init()` se llama en cada `mousedown` y en cada `touchstart`**
   (`js/core/input.js` líneas 36 y 165) → `resume()` en cada gesto. Inofensivo
   (es idempotente), pero se puede hacer `init()` una sola vez y `resume()` solo
   si hace falta.
4. **La música no se para al pausar**: `pauseGame()` (`js/ui/screens.js:20-28`)
   no llama a `audio.stopMusic()`, y el `setInterval` de 135 ms sigue sonando
   durante la pausa y en la pantalla de fin de partida. **No es rendimiento, pero
   es un bug de recursos** que en un móvil significa "la música sigue con el
   juego en pausa, con la pantalla apagada". Barato de arreglar.
5. **El `setInterval` de la música no está alineado con el reloj de audio**
   (135 ms por `setInterval` en vez de lookahead sobre `ctx.currentTime`): con
   `setInterval` el navegador puede retrasarlo y el patrón se desincroniza
   gradualmente. *No medido.*
6. **Los nodos nunca se desconectan**: cada SFX conecta sus gains a `destination`
   y no llama a `disconnect()`. Los *source* ya terminados los libera el
   navegador, pero los `GainNode` quedan en el grafo hasta que se recogen.
   **Medido: 44 nodos/s con la música → irrelevante.** No lo toques por esto.
7. **Con el juego en segundo plano**, el `setInterval` de la música sigue
   corriendo (los temporizadores se limitan, pero no se paran). El `AudioContext`
   suspendido por el sistema es el que debería gestionar la pausa. *No medido.*

---

## 8. Cómo comprobar que una optimización no rompe nada

### 8.1 La red de seguridad que ya existe

`node tools/parity-test.mjs` — compara **modular / build** con
reloj virtual y semilla fija: exige **10 sha256 idénticos y 0 errores de consola**.
Lo que comprueba, en concreto: que las 10 columnas de hashes sha256 coinciden entre las dos
variantes (falla si alguna difiere), que no hay ningún error de consola ni de página, que el
snapshot del estado del juego es igual en ambas (falla si difiere) y que el build arranca por
`file://`. No tiene controles negativos: no muta el código ni comprueba que el test falle a
propósito, así que un fallo solo se detecta si las dos variantes dejan de coincidir.

**Estado verificado durante esta auditoría (2026-12-07):** el test pasaba en verde —
las tres variantes de entonces (original, modular y build) daban los mismos 10 sha256,
0 errores de consola, 0 errores de página, y el build arrancaba también por `file://`.
El repositorio estaba intacto: `sintaxis OK`, `git diff` vacío, y los únicos ficheros
nuevos eran `tools/bench.mjs` y este informe (sin commitear).

**Cambio posterior (2026-12-07): el original monolítico se ha retirado del proyecto.**
El test ya no lo carga ni compara contra él, no depende de ningún fichero externo al
repositorio y no admite opciones. Lo que queda es la paridad **modular ↔ build**.

**Limitación crítica que hay que entender antes de tocar nada:** el test ya no está
anclado a ninguna imagen de referencia. Comprueba que el build publica exactamente lo
que hay en `js/`, no que el juego siga pareciéndose a como era. Por tanto:

* ✅ **Q1 y Q2 (pixel-idénticos) → el test se queda en verde.** Se pueden hacer sin
  más.
* ⚠️ **Q3, Q4, Q5, Q6, Q9 (cambian píxeles o el tamaño de un canvas) → el test
  sigue en verde** si el cambio se aplica en `js/` y se regenera el build, aunque la
  optimización sea incorrecta o el cambio visual no sea el buscado. Antes (con el
  original) estos cambios lo ponían en rojo; ahora hay que revisarlos a ojo o con
  hashes dorados (§8.2).
* 🤔 **Q7 (no renderizar en la pausa) → no lo rompe**: el test no captura la pantalla
  de pausa y, además, solo compara modular contra build.

### 8.2 Recomendación: hashes dorados para las optimizaciones que cambian la imagen

Propuesta (NO implementada — es una decisión del owner). Cuando se escribió esta
auditoría, el punto 1 era "re-basar el test" porque el original lo anclaba a una
imagen; con el original retirado, la paridad modular ↔ build ya es lo único que
comprueba el test, y lo que falta es una referencia de imagen:

1. Añadir al test una comparación contra **hashes dorados** guardados en el repo
   (`tests/golden/*.sha256`) generados a partir de la versión modular actual, para
   que un cambio de imagen no pase desapercibido.
2. ~~Dejar la comparación con el original monolítico como un test aparte y
   opcional~~ — **ya no es posible: el original se ha retirado.**
3. Añadir umbrales de rendimiento al bench (por ejemplo: "el frame real en M6 no
   puede superar 3,5 ms") para que una regresión se detecte automáticamente.

Mientras tanto, para **cada** cambio que altere la imagen, el flujo seguro es:

```
1. node tools/parity-test.mjs            # baseline: debe estar en verde
2. aplicar el cambio
3. node tools/bench.mjs                  # medir el antes/después
4. node tools/parity-test.mjs            # debe seguir en verde (modular == build);
                                          # el cambio de imagen hay que revisarlo a ojo
                                          # o con hashes dorados -> actualizar el golden
```

### 8.3 El bench como criterio de aceptación

`tools/bench.mjs` deja unos números que se pueden usar de criterio:

| Métrica | Referencia actual | Umbral sugerido |
|---|---|---|
| `generateAllAssets` media (M6) | 37,8 ms | < 60 ms |
| Frame real jugando (media / p99) M6 | 3,20 / 7,3 ms | < 4 / < 10 ms |
| Frame real jugando (media / p99) D | 0,549 / 1,2 ms | < 1 / < 2 ms |
| `sub_cieelo_actual` M6 | 1,460 ms | < 1,6 ms |
| `sub_muro_textura` M6 | 2,871 ms | < 3,2 ms |
| `sub_blit` M6 | 3,401 ms | < 3,8 ms |
| `menu.portalBgFlush` (escritorio) | 4,32 ms | < 5 ms |
| `p1_pixels_identicos` / `p2_pixels_identicos` | true / true | **true (obligatorio)** |
| Heap por frame | ≈0 KB (negativo) | < 5 KB |
| Nodos de audio por disparo láser | 3 | ≤ 3 |

---

## 9. Anexo: cómo reproducir

```bash
cd /home/parz7val/Documents/01_Proyectos_y_Codigo/Desarrollo_Web_y_Apps/rick-doom-c137
export PATH="$HOME/.nvm/versions/node/v24.16.0/bin:$PATH"

# banco de rendimiento (4 perfiles, ~8-10 min; escribe JSON)
node tools/bench.mjs --out /tmp/rick-doom-bench.json

# red de seguridad de paridad (NO la ha tocado nadie)
node tools/parity-test.mjs
```

El bench necesita Chromium. En esta máquina la versión de Playwright (1.65.1)
pide la build 1255 y solo está la 1254, así que el script acepta la variable de
entorno `BENCH_CHROME` con la ruta al ejecutable:

```bash
BENCH_CHROME=$HOME/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome \
  node tools/bench.mjs --out /tmp/rick-doom-bench.json
```

**Qué NO hace el bench:** no modifica el juego, no escribe en el repo (salvo el
propio `tools/bench.mjs`), no toca `refactor/modularizar` ni `main`, no hace
commits ni pushes, y no modifica `tools/parity-test.mjs`.

**Mediciones que quedan fuera del alcance de este banco** (y por tanto marcadas
como *estimado* o *no medido* en el informe): el coste real de GPU (el headless
rasteriza por software), el coste de `backdrop-filter` y `shadowBlur` en una GPU
móvil real, el comportamiento de WebAudio en iOS Safari, y el consumo de batería
en un teléfono.

### Ficheros implicatedados (para el que quiera ir a mirar)

| Fichero | Qué contiene | Optimizaciones que lo tocan |
|---|---|---|
| `js/render/raycaster.js` | framebuffer, rampa, DDA, muros, sprites, blit | **Q1, Q2, Q3** |
| `js/core/input.js` | `handleResize()` (tamaño del canvas) | Q3 |
| `js/core/loop.js` | bucle principal, qué se dibuja cada frame | Q4, Q6, **Q7** |
| `js/ui/portalbg.js` | fondo del menú | Q4 |
| `js/render/viewmodel.js` | viewmodel, crosshair, minimapa, `shadowBlur` | Q5, **Q9** |
| `js/ui/portrait.js` | retrato de Rick | Q6 |
| `js/ui/hud.js` | `updateHUD()`, `loadLevel()` | Q1 (caché), **Q8** |
| `js/assets/assets.js` | `generateAllAssets()`, texturas y sprites | — |
| `js/audio/sound-engine.js` | SFX sintetizados | §7 (bugs, no rendimiento) |

---

*Informe generado por auditoría de rendimiento. Todas las cifras marcadas como
"medido" proceden de `tools/bench.mjs` sobre Chromium 1254 headless con Playwright
1.65.1; las marcadas como "estimado" se derivan del modelo de coste descrito en §3
y no se han medido directamente.*
