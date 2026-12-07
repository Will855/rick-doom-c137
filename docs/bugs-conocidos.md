# Bugs y rarezas conocidos

Esta es una lista de los **defectos preexistentes** del juego que se detectaron
al modularizarlo (etapa 1: HTML monolítico → módulos ES). En aquella etapa no se
arregló ninguno: la tarea era una reubicación mecánica de código, sin mejoras
funcionales.

**Estado actual (rama `feat/top5-recompensa`, Top 5 de
[`propuesta-recompensa-dopamina.md`](propuesta-recompensa-dopamina.md)):** los bugs
**#1, #2, #3, #4 y #7 están ARREGLADOS** en el código fuente (`js/`), y la versión
modular y el build de un solo fichero (`dist/rick-doom-c137.html`) siguen siendo
idénticos entre sí. El **original** monolítico (el HTML de un solo fichero del que
nació el juego) se ha **retirado del proyecto**: ya no existe, y
`tools/parity-test.mjs` no lo carga ni compara contra él. La única referencia es la
versión modular, y lo que se exige es que el build publique exactamente lo mismo
(paridad modular ↔ build). Quedan pendientes los bugs **#5** y **#6**.

Ordenados de más grave a menos grave.

---

## 1. GRAVE — El hitscan puede golpear a través de las esquinas de muro

> **Estado: ARREGLADO** — en `performHitscan()` la distancia del enemigo se proyecta sobre el rayo (`dist * Math.cos(angDiff)`) antes de compararla con la distancia a la pared.

**Archivo:** `js/game/combat.js` — líneas **90**, **94**, **101**, **108-110**
(función `performHitscan`)

```js
const wallDist = castWallRay(p.x, p.y, rayAngle, 22);   // línea 90: distancia a la PARED
...
let bestDist = wallDist;                                  // línea 94
...
if (dist >= bestDist || dist < 0.1) continue;             // línea 101: dist = distancia RADIAL
```

**Qué pasa.** `castWallRay()` devuelve la distancia a la pared **a lo largo del
rayo**, pero la comparación contra cada enemigo usa su distancia **radial** al
jugador (`Math.hypot(e.x - p.x, e.y - p.y)`). Como la distancia radial de un
enemigo es siempre menor o igual que la distancia real a lo largo del rayo, un
enemigo situado justo detrás de una esquina de muro puede tener distancia radial
menor que `wallDist` y, si además está dentro del ancho angular
(`Math.abs(angDiff) <= hitHalfWidth`), recibe el impacto **a través del muro**.

**Efecto.** Con la pistola láser y la escopeta se puede matar a un enemigo que
está tapado por una pared si el jugador está pegado a esa pared. No ocurre a
distancia normal, por eso no se ha notado en las partidas.

**Cómo se arreglaría.** Proyectar la distancia del enemigo sobre el rayo
(`dist * Math.cos(angDiff)`) y comparar eso con `wallDist`, en lugar de comparar
la distancia radial.

---

## 2. MEDIO — Se puede cambiar a un arma sin munición

> **Estado: ARREGLADO** — `selectWeapon()` comprueba la munición, avisa con un clic de error y no cambia de arma; `updateHUD()` marca el slot con la clase `.empty` y el ciclo táctil salta las armas vacías.

**Archivo:** `js/game/combat.js` — líneas **10-18** (función `selectWeapon`)

```js
export function selectWeapon(idx) {
    if (idx < 0 || idx >= WEAPONS.length) return;
    if (state.player.weaponIndex === idx) return;
    state.player.weaponIndex = idx;      // no se mira p.ammo[WEAPONS[idx].ammoType]
```

**Qué pasa.** `selectWeapon()` no comprueba la munición del arma que se equipa.
Se puede cambiar a la escopeta o al cañón de portal con 0 cartuchos; el aviso
"¡Sin munición!" y el cambio automático a la pistola solo se producen al
**intentar disparar** (`fireWeapon()`, líneas 25-32). Es decir, el HUD muestra un
arma que no se puede usar y el jugador se queda sin ammo visible hasta que
dispara.

**Efecto.** Confusión en el HUD y un disparo desperdiciado.

**Cómo se arreglaría.** Comprobar `state.player.ammo[w.ammoType] > 0` en
`selectWeapon()` (o al menos marcarla en el HUD como no disponible).

---

## 3. MEDIO — La estadística de precisión mezcla unidades distintas

> **Estado: ARREGLADO** — `shotsHit` cuenta **1 por disparo acertado**: la escopeta suma 1 si algún perdigón impacta y el cañón de portal suma 1 si el orbe daña por impacto directo o por salpicadura.

**Archivos:**
`js/game/combat.js` — líneas **130** y **134**;
`js/ui/screens.js` — líneas **53-54**;
`js/game/update.js` — línea **169**

```js
state.stats.shotsHit++;              // combat.js:130  (pistola láser: 1 por disparo)
...
state.stats.shotsHit += 0.25;        // combat.js:134  (escopeta: 0.25 por perdigón)
...
state.stats.shotsHit++;              // update.js:170   (cañón de portal: 1 por impacto)
```

**Qué pasa.** `shotsHit` es un contador **fraccionario** y mezcla unidades: la
pistola suma 1 por disparo, la escopeta suma 0.25 por perdigón (5 perdigones por
disparo = 1.25) y el cañón de portal suma 1 por impacto de proyectil. La
precisión se calcula como `shotsHit / shotsFired` (`js/ui/screens.js:53-54`) y se
redondea al mostrar, así que **el porcentaje mostrado no corresponde al número de
disparos acertados**: con la escopeta, un disparo con 5 perdigones acierta 5
veces pero solo cuenta como 1.25.

**Efecto.** El porcentaje de precisión de la pantalla final es incorrecto (a la
baja con la escopeta, a la alta con el cañón de portal).

**Cómo se arreglaría.** Llevar dos contadores distintos (`shotsFired` y
`shotsHit`) con la misma unidad, o un contador de impactos ponderado.

---

## 4. MEDIO — La música sigue sonando en la pantalla de fin de partida

> **Estado: ARREGLADO** — `showEndScreen()` llama a `audio.stopMusic()`; `triggerVictory()` usa `audio.playVictoryFanfare()` y `triggerGameOver()` usa `audio.playGameOverSting()`.

**Archivo:** `js/ui/screens.js` — línea **37** (función `showEndScreen`),
comparar con la línea **75** (`returnToMenu`)

```js
export function showEndScreen(isVictory) {      // línea 37
    state.mode = isVictory ? 'victory' : 'gameover';
    ...
    // NO se llama a audio.stopMusic()
```

**Qué pasa.** `returnToMenu()` (línea 75) sí llama a `audio.stopMusic()`, pero
`showEndScreen()` no. Al morir o al ganar, el bucle musical sintwave sigue
sonando sobre la pantalla de "HAS SIDO ELIMINADO" o "VICTORIA INTERDIMENSIONAL"
hasta que el jugador pulsa "MENÚ PRINCIPAL" o "JUGAR DE NUEVO".

**Efecto.** La música se mantiene en una pantalla de fin de partida.

**Cómo se arreglaría.** Añadir `audio.stopMusic();` en `showEndScreen()`.

---

## 5. BAJO — La textura del portal sobrescribe permanentemente la celda 6

**Archivo:** `js/game/update.js` — líneas **15-16**

```js
const pFrame = Math.floor(state.time * 10) % Assets.portalFrames.length;
Assets.wallTextures[6] = Assets.portalFrames[pFrame];
```

**Qué pasa.** En cada frame de actualización se machaca el índice 6 del array
`Assets.wallTextures` con el frame animado del portal. La celda 6 del mapa es
la del portal abierto (`5` → `6` en `checkLevelCleared()`), así que a efectos
visuales funciona, pero **el índice 6 queda inutilizable para cualquier otra
textura** y `Assets.wallTextures` deja de ser una constante: muta por frame.

**Efecto.** Ruido de estado global; si algún nivel usara el índice 6 para otra
textura, se vería el portal parpadeando.

**Cómo se arreglaría.** Guardar las texturas del portal aparte y elegir el frame
en el momento de dibujar, en vez de sobrescribir el array.

---

## 6. BAJO — `handleResize()` ignora `devicePixelRatio`

**Archivo:** `js/core/input.js` — líneas **13-19**

```js
export function handleResize() {
    const wrapper = document.getElementById('viewport-wrapper');
    canvas.width = Math.max(320, wrapper.clientWidth);
    canvas.height = Math.max(200, wrapper.clientHeight);
```

**Qué pasa.** El buffer del canvas se dimensiona en **píxeles CSS**, no en
píxeles físicos del dispositivo. En una pantalla con `devicePixelRatio = 2` el
juego se renderiza a la mitad de resolución y el CSS lo escala
(`#game-canvas { image-rendering: pixelated; }`).

**Efecto.** Es el efecto "pixel art" intencionado (y por eso no se considera un
bug), pero conviene saberlo: en pantallas HiDPI el resultado se ve más borroso
que en un monitor 1x.

**Cómo se arreglaría.** Multiplicar por `window.devicePixelRatio` y aplicar la
escala inversa con `ctx.setTransform()`.

---

## 7. RARO — Los enemigos a menos de 0.1 unidades del jugador no son alcanzables

> **Estado: ARREGLADO** — la guarda `dist < 0.1` se ha sustituido por `dist > 0.01 ? (0.38 * spec.scale) / dist : Math.PI` en `hitHalfWidth`, así que un enemigo pegado al jugador sigue siendo alcanzable.

**Archivo:** `js/game/combat.js` — línea **101**

```js
if (dist >= bestDist || dist < 0.1) continue;
```

**Qué pasa.** La guarda `dist < 0.1` existe para evitar una división por cero
en `hitHalfWidth = (0.38 * spec.scale) / dist` (línea 108), pero su efecto
colateral es que **cualquier enemigo pegado al jugador se salta el bucle de
detección**: no puede recibir daño de hitscan.

**Efecto.** Con el Meeseeks Enloquecido (ataque cuerpo a cuerpo) o el Mutante
Cronenberg, cuando están encima del jugador, la pistola y la escopeta no los
golpean. El cañón de portal sí (usa colisión por distancia, no hitscan).

**Cómo se arreglaría.** Separar la guarda de la división por cero
(`const hitHalfWidth = dist > 0.001 ? ... : Infinity`) en vez de descartar el
enemigo entero.

---

## Anexo — Diferencia técnica (no es un bug) entre el original y la versión modular

El `<script>` inline del original se ejecutaba **durante el parseo** del
documento; el `<script type="module">` de la versión modular es *deferred* y se
ejecuta **después de parsear el documento entero**. Como todo el arranque del
juego cuelga de `window.onload` (`js/main.js`), no hay ninguna diferencia
observable: el test de paridad lo confirmaba en su día con hashes idénticos en
las tres variantes (original, modular y build), antes de los cambios funcionales
del Top 5. El original se retiró después, así que esa comprobación ya no se
puede repetir: hoy la única comparación del test es modular ↔ build.
