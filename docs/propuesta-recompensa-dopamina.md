# Propuesta de Diseño: Sistema de Recompensa y Curva de Dopamina — *Rick & Doom: Dimensión C-137*

> **Documento de diseño (solo propuesta, sin cambios en el código).**  
> **Base analizada:** rama `refactor/modularizar` del repositorio `rick-doom-c137` (`index.html`, `css/`, `js/`, `tools/parity-test.mjs`, `docs/bugs-conocidos.md`).

---

## 1. Mapa del sistema de recompensa actual (con evidencia del código)

Hoy el juego implementa un bucle arcade clásico muy minimalista: **disparar → reducir HP → sumar puntos fijos → limpiar mapa → cruzar portal → repetir 3 veces**. La tabla siguiente resume cada evento recompensado en el código actual, su retorno exacto y su latencia.

| Momento / Acción | Recompensa tangible | Feedback sensorial y de UI | Archivo y función | Retardo |
| :--- | :--- | :--- | :--- | :--- |
| **Impactar con Pistola Láser** (`id: 0`) | `24` de daño; `+1` a `shotsHit`. | Rayo neón `0.085 s` (`beams`), `hitFlash` blanco en sprite `0.14 s`, crosshair diagonal amarillo `hitmarkerTimer = 0.16 s`, `playHitmarker()` (`55 ms`), `playEnemyHurt()` (`160 ms`) si no muere. | `js/game/combat.js` (`fireWeapon`, `performHitscan`, `damageEnemy`), `js/render/viewmodel.js` (`renderOverlay2D`), `js/audio/sound-engine.js` | **0 ms** (hitscan en el mismo frame). |
| **Impactar con Escopeta M. Oscura** (`id: 1`) | `5` perdigones × `round(20 * min(1.15, 3.2 / max(1.2, dist)))` (de `7` a `23` por perdigón, hasta `115` a quemarropa); `+0.25` a `shotsHit` por perdigón. | 5 rayos, `screenShake = 0.22` (~`0.12 s`), `playShotgun()`, `hitmarkerTimer = 0.18 s`, `playHitmarker()` (1 vez si `anyHit`), pero `playEnemyHurt()` se dispara **por cada perdigón que no mata** (hasta 5 osciladores superpuestos). | `js/game/combat.js` (`fireWeapon`, `performHitscan`, `damageEnemy`) | **0 ms** (hitscan instantáneo). |
| **Impactar con Cañón de Portal** (`id: 2`) | `85` daño directo al objetivo (`update.js:168`) + `splashDamage` hasta `45` en radio `2.1` (`explodePortalOrb`). `+1` a `shotsHit` solo por impacto directo (no por splash). | Proyectil a `11.5 u/s`, `screenShake = 0.25` al disparar, `hitmarkerTimer = 0.20 s`, `playHitmarker()`, `playPortalBlast()` (`350 ms`). | `js/game/combat.js` (`fireWeapon`), `js/game/update.js` (`updateGame`, `explodePortalOrb`) | **Variable**: `dist / 11.5` s (p. ej. `~0.50 s` a `5.75` unidades). |
| **Matar enemigo** | `+1` `stats.kills`, puntos fijos (`150` Gromflomita, `180` Meeseeks, `200` Zigerion, `500` Cronenberg). Drop aleatorio: `28%` `ammo`, `24%` `health`, `48%` nada. | Animación `dying` `0.45 s` (`_die1` → `_die2`), `playEnemyDeath(spec.isBoss)` (`0.32 s` normal / `0.55 s` jefe), mensaje verde en `#event-log` (`4.2 s`), actualización de `#hud-enemies` y `#hud-score`. | `js/game/combat.js` (`damageEnemy`), `js/game/levels.js` (`ENEMY_SPECS`), `js/render/raycaster.js`, `js/ui/hud.js` | **0 ms** en HUD/audio; animación de derretido dura **450 ms**. |
| **Recoger Frasco Curativo** (`health`) | `+25` salud (cap `100`). Si ya estás a `100`, no se recoge (`update.js:116`). | `pickupFlash = 0.35` (`~0.16 s` velo verde en canvas), `playPickup()` (arpegio 4 notas en `135 ms`), mensaje en `#event-log`. | `js/game/update.js` (`updateGame:115-118`), `js/render/viewmodel.js:84-87` | **0 ms** al entrar en radio `< 0.62`. |
| **Recoger Batería de Microverso** (`ammo`) | `+5` `batteries`, `+2` `portalFluid`. Sin tope máximo. | Igual (`pickupFlash`, `playPickup()`, mensaje en `#event-log`). | `js/game/update.js:119-122` | **0 ms**. |
| **Recoger Semilla Mega** (`mega`) | `+15` salud, `+3` `batteries`, `+3` `portalFluid`, `+300` puntos. Se consume aunque estés a `100%` HP. | Igual + mensaje `'alert'` amarillo en `#event-log`. | `js/game/update.js:123-129` | **0 ms**. |
| **Limpiar todos los enemigos / Abrir portal** | Ningún punto directo ni curación; se transforma la celda `5` en `6` (`state.portalOpen = true`). | `playPortalOpen()` (`0.9 s`), `#center-banner` verde pulsante `3.6 s`, mensaje `'alert'` en `#event-log`, icono parpadeante en minimapa (`drawMinimap`). | `js/game/combat.js` (`checkLevelCleared`), `js/render/viewmodel.js:284-286` | **0 ms** al morir el último enemigo. |
| **Entrar al portal y avanzar de dimensión** | `+500` puntos (`update.js:104`). Al cargar la siguiente dimensión (`loadLevel(..., true)`): `+25` salud, `+4` baterías, `+2` fluido de portal. | `playPortalEnter()` (`0.78 s`), túnel/vórtice verde giratorio `drawPortalTeleportEffect` durante `1.25 s`, banner `1.2 s`, luego banner del nuevo nivel `2.8 s`. | `js/game/update.js:98-108`, `js/ui/hud.js:65-70`, `js/render/viewmodel.js:232-262` | **0 ms** al cruzar; transición de **1.25 s** antes del siguiente nivel. |
| **Completar Dimensión 3 (Victoria)** | `+500` puntos finales antes de `triggerVictory()`. | `playPickup()` (mismo sonido que recoger un botiquín), pantalla `#end-screen` con 4 contadores (`kills`, `score`, `accuracy`, `level`). | `js/game/update.js:24-25`, `js/ui/screens.js:37-72` | **1.25 s** de transición de portal previa. |

### 1.1 Qué NO se recompensa hoy

1. **Subir la dificultad (`DIFFICULTIES`):** En `js/game/levels.js:5-9`, `PICKLE RICK` multiplica la vida enemiga por `1.35`, el daño por `1.45` y la velocidad por `1.18` (y `MORTY` los reduce a `0.75 / 0.65 / 0.85`). Sin embargo, `damageEnemy()` (`combat.js:154`) suma siempre `spec.score` fijo. Completar el juego en `PICKLE RICK` da exactamente el mismo techo determinista (**9,510 puntos**) que en `MORTY`.
2. **Habilidad con el disparo, precisión y posicionamiento:**
   - Acertar tiros consecutivos sin fallar, matar con el último cartucho o acertar a varios enemigos con un solo orbe de `explodePortalOrb` no da ningún bonus ni feedback diferenciado (ni siquiera suma a `shotsHit` el daño *splash*).
   - Luchar a quemarropa con la escopeta inflige hasta `115` de daño (`23 × 5`), pero no comunica un "impacto crítico / a quemarropa" distinto a un roce de `1` perdigón a larga distancia (`7` de daño).
3. **Velocidad, ritmo agresivo y encadenar bajas:** `state.time` se acumula en `updateGame(dt)`, pero nunca se muestra ni se premia limpiar rápido una habitación o mantener presión ofensiva.
4. **Esquivar proyectiles o sobrevivir al límite:** Hacer *strafing* para esquivar plasma enemigo a milímetros o matar a un `meeseeks` (`range: 1.05`) justo antes de que golpee no produce refuerzo alguno.
5. **Conservar salud / eficiencia de recursos:** Llegar al portal con `100%` HP o sin haber desperdiciado munición especial no otorga bonus de salida.
6. **Sistemas insinuados en el código pero sin efecto:**
   - `state.particles` se declara en `js/core/state.js:42` (`// partículas 2D en pantalla al impactar`) y se limpia en `js/ui/hud.js:104`, pero **nunca se crean ni se dibujan partículas**.
   - `index.html:61` muestra `#hud-armor` con el texto fijo `ESCUDO BATA C-137`, pero **no existe mecánica de escudo/armadura**.

### 1.2 "Puntos muertos" de dopamina

- **Zona plana post-combate ("la caminata al portal"):** Cuando muere el último enemigo (`checkLevelCleared`), suena la fanfarria y aparece el banner, pero a menudo el jugador está lejos de la celda `5`/`6` (p. ej. en Nivel 1 el portal está en la esquina `(15, 13)` y en Nivel 3 en `(16, 15)`). Recorrer pasillos completamente vacíos durante 5–12 segundos sin enemigos, sin tensión y sin ritmo musical elevado enfría el subidón de haber despejado el nivel.
- **Picos sin *release* (clímax plano):**
  - **Jefes sin identidad de recompensa:** En Nivel 3 hay **3 `cronenberg`** (`210 HP`, `isBoss: true`). Matarlos solo añade `500 pts` y un audio de `0.55 s`, sin barra de vida, sin estallido visual ni botín garantizado. Al ser 3 en el mismo mapa, el primero diluye al "jefe guardián del portal".
  - **Final anticlimático:** `triggerVictory()` (`screens.js:69-72`) reproduce `audio.playPickup()` (un arpegio de botiquín) y **no detiene la música de combate** (`showEndScreen` omite `audio.stopMusic()`, bug #4 en `docs/bugs-conocidos.md`). El cerebro no percibe un cierre triunfal distinto a terminar cualquier nivel.
- **Fracaso sin aprendizaje (`triggerGameOver`):** Al llegar a `0%` HP, aparece inmediatamente `#end-screen` con una frase genérica y 4 métricas frías (`kills`, `score`, `accuracy`, `level`). No indica qué enemigo te mató, cuánta vida le quedaba al último objetivo, ni qué hiciste mejor que tu partida anterior.
- **Fricción con bugs que rompen el feedback:**
  - `selectWeapon()` (`combat.js:10-18`) permite equipar un arma con `0` de munición; el jugador pulsa fuego esperando un disparo potente y en su lugar oye un cambio forzado a la Pistola Láser (`fireWeapon:26-29`), rompiendo el flujo.
  - `dist < 0.1` en `performHitscan` (`combat.js:101`) vuelve inmunes a la pistola y escopeta a los `meeseeks` que se pegan al jugador: el jugador dispara encima del enemigo y no recibe ni *hitmarker* ni daño.

---

## 2. Propuesta de bucle de recompensa mejorado (en capas)

### Capa MICRO (0 – 3 segundos): feedback visceral por acción

| Mecánica propuesta | Por qué genera refuerzo positivo | Coste | Módulos donde iría |
| :--- | :--- | :---: | :--- |
| **1. Activar el sistema de partículas 2D huérfano (`state.particles`)** al impactar y al morir: chispas cian/verde en muro o enemigo al hitscan, salpicadura morada/ácida al matar según arquetipo y onda expansiva verde en `explodePortalOrb`. | Cierra el ciclo acción→efecto visual inmediato en el espacio 3D/2D donde mira el jugador (no en una esquina de texto). Aprovecha `state.particles` ya previsto en el diseño original. | **Bajo** | `js/game/combat.js`, `js/game/update.js`, `js/render/viewmodel.js` |
| **2. *Hitmarker* graduado + *Kill-confirm* visual/sonoro:** Diferenciar hit normal (cruz amarilla `12 px`), hit fuerte/a quemarropa (`> 60` daño o escopeta ≥ 4 perdigones: cruz naranja `16 px` + tono agudo doble) y **baja confirmada** (destello breve en el centro + micro-golpe grave seco `80 ms` distinto al derretido + *hitstop* visual de `30–40 ms` opcional en bajas de escopeta/jefe). | El cerebro distingue al instante "le di" de "lo maté" sin apartar la vista del centro hacia `#hud-enemies` o `#event-log`. | **Bajo** | `js/core/state.js`, `js/game/combat.js`, `js/render/viewmodel.js`, `js/audio/sound-engine.js` |
| **3. Números flotantes / indicador direccional de recogida y daño crítico:** Pequeños *popups* efímeros (`+150`, `x2`, `+25 HP`, `¡QUEMARROPA!`) sobre la zona central-alta del canvas, y feedback sonoro diferenciado para salud, munición y Semilla Mega (en lugar del mismo `playPickup()`). | Refuerza qué ganaste exactamente sin obligar a leer texto largo en `#event-log` (clave en pantallas móviles pequeñas). | **Bajo–Medio** | `js/game/update.js`, `js/render/viewmodel.js`, `js/audio/sound-engine.js` |
| **4. *Near-miss* / Esquiva recompensada:** Detectar cuando un proyectil enemigo pasa a `< 0.55` unidades del jugador sin impactar (y existía movimiento lateral activo) o cuando matas a un `meeseeks` a `< 1.3` u mientras carga: micro-destello cian lateral + `+25 pts` ("¡ESQUIVA C-137!") con *cooldown* interno de `1.5 s`. | Convierte el *strafing* (hoy puramente defensivo y sin retorno visible) en una micro-recompensa constante. | **Medio** | `js/core/state.js`, `js/game/update.js`, `js/render/viewmodel.js` |

### Capa MESO (15 – 180 segundos / por dimensión): ritmo, rachas y riesgo-recompensa

| Mecánica propuesta | Por qué genera refuerzo positivo | Coste | Módulos donde iría |
| :--- | :--- | :---: | :--- |
| **1. Medidor de "Frenesí C-137" (Combo por bajas):** Cada baja inicia/renueva un temporizador de `4.5 s` (escalable en +0.5 s por impacto seguido) que sube un multiplicador (`x1.0 → x1.5 → x2.0 → x2.5 → x3.0`). Se muestra bajo `#hud-score` con barra de decaimiento y hace sonreír con ojos brillantes a Rick en `renderRickPortrait()`. | Crea urgencia positiva ("encadenar una más antes de que baje el medidor") y transforma pasillos de combate en cadenas de recompensa creciente. | **Bajo–Medio** | `js/core/state.js`, `js/game/combat.js`, `js/game/update.js`, `js/ui/hud.js`, `js/ui/portrait.js`, `index.html` |
| **2. Clímax del portal con elección Riesgo–Recompensa ("Portal Inestable"):** Al morir el último enemigo, el portal se abre con un **Bonus de Extracción Rápida** (cuenta atrás de `12 s` que otorga `+300` a `+0` pts según rapidez) **y** una palanca/opción opcional al pulsar `F` o un botón táctil cerca del portal cerrado/recién abierto (o al recoger la Semilla Mega guardiana): *"Sobrecargar Portal"* (spawnea 3 enemigos rápidos pero duplica puntos del nivel y suelta munición/escudo). | Elimina el punto muerto de caminar por un mapa vacío (ahora corres contra la caída del bonus con música acelerada) y da agencia al jugador hábil para arriesgar por mayor puntuación. | **Medio** | `js/game/combat.js`, `js/game/update.js`, `js/ui/hud.js`, `js/audio/sound-engine.js`, `js/core/input.js` |
| **3. Escudo Bata C-137 real (dando uso a `#hud-armor`):** Hacer que la recogida de exceso de salud (cuando estás a `100%` HP) o las rachas `x2.5+` carguen hasta `50` puntos de **Escudo de Bata** (absorbe `50%` del daño recibido). | Hoy los frascos de salud a `100%` HP son inutilizables y `#hud-armor` es texto muerto; convertir el excedente en escudo premia jugar bien sin recibir daño. | **Bajo–Medio** | `js/core/state.js`, `js/game/combat.js`, `js/game/update.js`, `js/ui/hud.js`, `index.html` |
| **4. Hitos de fin de dimensión (Resumen rápido de 2 s):** Al cruzar el portal, mostrar en el overlay de transición 3 chips rápidos: *Tiempo vs Par*, *Precisión* y *Bonus Sin Daño / Racha Máxima*. | Da un cierre satisfactorio a cada nivel antes de cargar el siguiente, en vez de saltar de golpe tras un remolino verde genérico. | **Bajo** | `js/core/state.js`, `js/game/update.js`, `js/render/viewmodel.js`, `js/ui/hud.js` |

### Capa MACRO (sesión completa y rejugabilidad): dominio y progresión

| Mecánica propuesta | Por qué genera refuerzo positivo | Coste | Módulos donde iría |
| :--- | :--- | :---: | :--- |
| **1. Multiplicador real de Dificultad + Récords locales (`localStorage`):** Escalar puntuación por dificultad (`MORTY ×0.8`, `RICK ×1.0`, `PICKLE RICK ×1.5`) y guardar por dificultad el mejor puntaje, mejor tiempo total, mayor combo y rango (`C` a `S+`). | Da sentido real a elegir `PICKLE RICK` y ofrece un objetivo claro superable en la siguiente partida sin salir de local. | **Bajo** | `js/game/levels.js`, `js/game/combat.js`, `js/ui/screens.js` |
| **2. Elección de "Mejora de Laboratorio" entre dimensiones (1 de 2):** Al completar Nivel 1 y Nivel 2 (durante/tras la transición del portal), permitir elegir entre 2 mejoras pasivas para esa *run* (ej.: *Sobrecarga Láser* `-20% cooldown` vs *Baterías de Microverso* `+1 perdigón en escopeta`; o *Bata Reforzada* `+25 escudo máximo` vs *Botas Gravitatorias* `+15% velocidad`). | Introduce anticipación y variedad de *builds* en una campaña de solo 3 niveles, haciendo que cada partida se sienta distinta y el jugador perciba crecimiento real de poder. | **Medio–Alto** | `js/core/state.js`, `js/game/combat.js`, `js/game/update.js`, `js/ui/screens.js`, `index.html`, `css/screens.css` |
| **3. Colección de Sellos del Multiverso (Hitos permanentes sin grind):** 8–10 insignias desbloqueables por mérito puro (ej. *"Limpieza Quirúrgica"* >75% precisión, *"A Quemarropa"* 5 bajas con escopeta a <2 u, *"Pickle Legendario"* ganar en Pickle Rick), visibles en una tira compacta del menú inicio. | Fomenta objetivos autoimpuestos ("voy a intentar sacar el sello de solo láser en Nivel 1") sin requerir economía artificial ni moneda virtual. | **Medio** | `js/core/state.js`, `js/ui/screens.js`, `index.html`, `css/screens.css` |

---

## 3. Curva de dificultad y de recompensa de los 3 niveles (datos del código y reequilibrio)

### 3.1 Radiografía cuantitativa actual

Datos extraídos directamente de `js/game/levels.js`, `js/game/combat.js` y `js/game/update.js`:

**Armas (`WEAPONS` + `combat.js`):**
- **Pistola Láser:** `24` daño cada `0.22 s` → **`109.1 DPS`** teóricos, munición infinita. Mata a un `meeseeks` (`48 HP`) en `2` tiros (`0.22 s`) y a un `gromflomite` (`65 HP`) en `3` tiros (`0.44 s`).
- **Escopeta M. Oscura:** `5` perdigones cada `0.72 s`. Por `combat.js:126`, el daño por perdigón es `max(7, round(20 * min(1.15, 3.2 / max(1.2, dist))))` = **`23` por perdigón (`115` máximo)** a `<= 2.78 u` (no `100` como indica el comentario de `levels.js:238`). Mata de **1 disparo** a `gromflomite`, `zigerion` y `meeseeks` en Normal.
- **Cañón de Portal:** `85` daño directo + hasta `45` de *splash* en radio `2.1 u`, cada `0.85 s`, **sin auto-daño al jugador** (`explodePortalOrb` solo recorre `state.enemies`).

**Curva por nivel (en dificultad `RICK` / Normal `1.0x`):**

| Métrica | Nivel 1: Prisión Galáctica | Nivel 2: Ciudadela en Caos | Nivel 3: Dimensión Cronenberg |
| :--- | :--- | :--- | :--- |
| **Tamaño mapa** | `16 × 16` | `18 × 17` | `18 × 17` |
| **Composición enemigos** | 5 Gromflomita, 3 Zigerion | 4 Gromflomita, 3 Zigerion, 4 Meeseeks | 2 Gromflomita, 3 Zigerion, 3 Meeseeks, **3 Cronenberg** |
| **Total enemigos** | **8** | **11** (+37.5%) | **11** (+0%) |
| **HP total enemigo (Normal)** | **490 HP** | **617 HP** (**+25.9%**) | **1,069 HP** (**+73.2%**) |
| **HP total enemigo (`PICKLE RICK` 1.35×)** | ~662 HP | ~833 HP | ~1,444 HP |
| **Pickups fijos** | 2 `ammo`, 2 `health`, 2 `mega` | 3 `ammo`, 3 `health`, 2 `mega` | 4 `ammo`, 3 `health`, 2 `mega` |
| **Munición añadida en nivel (fijos + bonus previo)** | Inicial `10 bat / 6 fl` + `16 bat / 10 fl` = **`26 bat / 16 fl`** | Bonus `+4 bat / +2 fl` + `21 bat / 12 fl` = **`+25 bat / +14 fl`** | Bonus `+4 bat / +2 fl` + `26 bat / 14 fl` = **`+30 bat / +16 fl`** |
| **Curación fija disponible** | `50` (health) + `30` (mega) = `80 HP` | `25` (portal) + `75` + `30` = `130 HP` | `25` (portal) + `75` + `30` = `130 HP` |
| **Puntos deterministas (bajas + mega + portal)** | `1,350 + 600 + 500` = **2,450** | `1,920 + 600 + 500` = **3,020** | `2,940 + 600 + 500` = **4,040** |

### 3.2 Diagnóstico de desbalances

1. **Sobrepoblación de munición especial desde el Nivel 1:** Con `26` baterías y `16` cargas de fluido en el Nivel 1 para solo `8` enemigos (`490 HP`), el jugador puede ignorar por completo la Pistola Láser y abusar de Escopeta + Cañón de Portal desde el minuto 1. No existe escasez táctica que haga emocionante encontrar una `pickup_ammo` o `pickup_mega`.
2. **Meseta en Nivel 2 ("demasiado fácil y plano"):** El Nivel 2 solo sube `+25.9%` de HP total respecto al Nivel 1, introduce al `meeseeks` con solo `48 HP` (cae con 2 tiros de láser a `3.25 u/s` antes de acercarse a `1.05 u`) y entrega **`130 HP`** en curación fija + `25` baterías + `14` fluido. No hay ningún enemigo pesado o minijefe que ponga a prueba lo aprendido.
3. **Salto abrupto en Nivel 3 ("pico sin curva previa"):** De golpe se pasa de `617 HP` a `1,069 HP` (`+73.2%`), metiendo **3 `cronenberg`** (`210 HP`, `damage: 20`, proyectil ácido) sin haber presentado nunca uno en solitario. Además, el primero está justo en el centro `(8.5, 8.5)`, robando protagonismo al guardián del portal `(14.5, 13.5)`.
4. **Cañón de Portal sin coste de riesgo:** Al tener `splashRadius: 2.1` sin auto-daño, disparar a los pies contra un `meeseeks` o contra la esquina de una pared limpia habitaciones gratis.
5. **Recompensa de `mega` desinflada:** Hay `2` Semillas Mega por nivel (`600 pts` por nivel = `1,800 pts` regalados, casi el `19%` del score total), muchas en esquinas seguras sin enemigos custodiándolas (ej. Nivel 1 `(1.5, 14.5)` y Nivel 2 `(1.5, 1.5)`).

### 3.3 Propuesta concreta de reequilibrio

| Qué ajustar | Valor actual (código) | Propuesta concreta | Efecto buscado en la curva |
| :--- | :--- | :--- | :--- |
| **Munición inicial y pickups** (`state.js:23`, `hud.js:63`, `update.js:68-69, 120-126`) | Inicio `10 bat / 6 fl`; `ammo` da `+5 / +2`; `mega` da `+3 / +3`; transición da `+4 / +2`. | Inicio **`6 bat / 2 fl`**; `ammo` da **`+4 / +1`**; `mega` da **`+2 / +2`**; transición da **`+2 / +1`**. | La Pistola Láser recupera protagonismo como arma fiable; encontrar `ammo` vuelve a ser un alivio real y el Cañón de Portal se reserva para grupos o jefes. |
| **Progresión de enemigos entre N1 → N2 → N3** (`levels.js`) | N1: 8 (`490 HP`); N2: 11 sin jefe (`617 HP`); N3: 11 con 3 `cronenberg` (`1,069 HP`). | **N1:** mantener 8 (bajar 1 `mega` y mover el restante tras custodia de `zigerion`). **N2:** subir a `12` enemigos introduciendo **1 `cronenberg`** en la sala central (`~770 HP` total, `+57%` sobre N1). **N3:** dejar **2 `cronenberg`** (uno intermedio y el **Jefe Final Guardián** en `(14.5, 13.5)` con variante/HP `+40%`, `~295 HP` en Normal) + reforzar escolta de `meeseeks` (`~980–1,020 HP`). | Curva suave `490 → 770 → 1,020 HP`: introduce al Cronenberg como evento memorable en N2 y reserva la pelea culminante real para la salida de N3. |
| **`meeseeks` en `ENEMY_SPECS`** (`levels.js:193-203`) | `hp: 48`, `speed: 3.25`, `damage: 14`. | Subir a **`hp: 58`** (sobrevive 2 tiros de láser = `48`, necesita 3º tiro o escopeta) y `speed: 3.45` (y corregir bug #7 `dist < 0.1` en `combat.js:101`). | Obliga al jugador a retroceder, hacer *strafe* o cambiar a Escopeta cuando un Meeseeks se lanza encima. |
| **Auto-daño controlado en Cañón de Portal** (`update.js:285-294`) | `0` daño al jugador por su propia explosión. | Si `hypot(p.x - pr.x, p.y - pr.y) < 1.8`, aplicar **`40%` del splash** (`max ~18` daño, reducido con Escudo Bata). | Introduce decisión riesgo–recompensa al usarlo en pasillos estrechos (ej. Nivel 1 y 2). |
| **Drop de enemigos** (`combat.js:159-176`) | `28%` `ammo`, `24%` `health` fijo. | Drop adaptativo suave: si jugador tiene `< 35%` HP subir probabilidad de `health` al `35%`; si muere un `cronenberg`, drop garantizado de `mega` o `ammo + health`. | Evita muertes frustrantes por RNG seco tras vencer un jefe y premia matar objetivos duros. |

---

## 4. Feedback sensorial: qué señales valen más y cómo reforzarlas sin ruido

### 4.1 Diagnóstico de modalidades actuales

- **Audio (`SoundEngine` en `js/audio/sound-engine.js`):** Es el punto más sólido del juego, pero sufre dos fallos claros:
  1. **Colisión polifónica en escopeta:** Cada perdigón llama `damageEnemy` → `playEnemyHurt()`, apilando hasta 5 dientes de sierra idénticos en el mismo milisegundo (`sound-engine.js:179`).
  2. **Falta de jerarquía en hitos:** Matar al último enemigo del nivel suena igual que al primero; ganar la campaña (`triggerVictory()`) usa `playPickup()`; y la música (`startMusic`, 111 BPM en `setInterval`) es monótona entre niveles y no para al morir/ganar (`bugs-conocidos.md` #4).
- **Retrato de Rick (`js/ui/portrait.js`):** Tiene gran valor identitario, pero solo posee 4 estados visuales (`hurtFaceTimer`, `shootFaceTimer`, `health <= 0` y reposo, más rasguños bajo `65`/`35` HP). No reacciona al recoger una Semilla Mega, al hacer un multi-kill, al abrir el portal ni a las rachas.
- **Sacudida de cámara (`screenShake` en `raycaster.js:262-264`):** Se activa con `0.22` al disparar escopeta (incluso si fallas al aire), `0.25` al lanzar orbe (no cuando explota), `0.28` al recibir daño, y **0** al matar un enemigo o un jefe.
- **Banner y texto (`#center-banner` y `#event-log`):** `#center-banner` está en `top: 16%`, lo cual es seguro respecto al crosshair (`50%`), pero `addEventMessage` emite mensajes cada vez que cambias de arma o matas un enemigo; si se añaden más mensajes textuales, el log superior izquierdo se satura rápido, especialmente en móvil.

### 4.2 Propuestas sensoriales concretas (máximo impacto, mínimo ruido)

1. **Separar "disparo" de "impacto" en `screenShake` y audio:**
   - Reducir el `screenShake` al disparar escopeta al aire (`0.22 → 0.10`) y añadir `screenShake = 0.24` **cuando explota** `explodePortalOrb` o muere un `cronenberg`.
   - En `damageEnemy()`, agrupar/desduplicar `playEnemyHurt()` con un sello temporal (`lastHurtSfxTime`) de `60 ms` para que los 5 perdigones de escopeta suenen como un único impacto visceral grave + un *crunch* limpio, nunca 5 osciladores en fase.
2. **Escalado musical dinámico por estado (sin archivos externos):**
   - Ya que `startMusic()` usa `stepMs = 135` y un patrón de 16 pasos en `sound-engine.js:350-435`, subir el tempo sutilmente en Nivel 3 o con portal abierto (`135 ms → 118 ms`) y abrir el filtro pasa-bajos del bajo (`420 Hz → 700 Hz`) cuando haya combo `x2.0+`.
   - Añadir un `playVictoryFanfare()` (acorde ascendente sintetizado de `1.2 s`) y `playGameOverSting()` (descenso grave de `0.9 s`) al llamar `audio.stopMusic()` en `showEndScreen()`.
3. **Expresiones de Rick ligadas a dopamina (`portrait.js`):**
   - Añadir `p.laughFaceTimer` (al lograr baja con escopeta/portal o alcanzar combo `x2+`: ojos entrecerrados de euforia + sonrisa con baba brillante + borde de `#rick-portrait-box` con brillo neón temporal) y `p.portalFaceTimer` (gafas/reflejo verde en los ojos al abrirse el portal).
4. **Conteo animado en `#hud-score` + escala breve:**
   - En lugar de saltar de `150` a `450` al instante (`hud.js:127`), interpolar el número mostrado durante `250 ms` y aplicar una clase CSS `.score-pop` (`transform: scale(1.14)`, `transition: 120 ms`) cuando entren `>= 300` puntos de golpe.
5. **Silencio selectivo del `#event-log`:**
   - Sacar `Arma equipada: ...` del `#event-log` (`combat.js:16`): ya se ve en `#hud-weapon-name`, en el slot activo y en `switchAnim`. Reservar el log para eventos de recompensa, alertas de munición baja y aperturas de portal para que la señal valiosa nunca compita con ruido informativo.

---

## 5. Progresión y retorno (ético, sin dark patterns)

El juego es un tributo fan rápido e instantáneo (incluso con build `file://` de doble clic). Nada de energía recargable, rachas diarias punitivas, cajas aleatorias ni presión artificial. Para dar ganas genuinas de rejugar "una más":

1. **Objetivos de sesión transparentes ("Directivas de la Ciudadela"):**
   - En cada partida se muestran **3 objetivos claros y opcionales** (visibles en pausa y en el resumen final, nunca tapando la acción): por ejemplo, *"Completa la Dimensión 1 sin bajar de 50% de salud"*, *"Consigue 3 bajas con un solo tipo de arma en racha"*, *"Termina con > 65% de precisión real"*. Cumplirlos da un bonus fijo de puntos y un sello visual en el resumen.
2. **Recompensa al *near-miss* ("Casi lo logras") sin regalar poder:**
   - **En derrota (`gameover`):** Calcular y mostrar en `#end-screen` qué tan cerca estuviste:
     - Si moriste con `<= 2` enemigos restantes: *"¡A solo X alien(s) de abrir el portal!"*
     - Si moriste dañando a un `cronenberg`: *"Mutante Cronenberg quedó al X% de vida"*.
     - Si superaste tu mejor puntuación o dimensión en esa dificultad: etiqueta destacada **`¡NUEVO RÉCORD PERSONAL!`** (incluso en derrota).
   - **En tiempo par / precisión:** Si quedaste a `< 5 s` del tiempo par del nivel o a `< 3%` de un sello, mostrar el margen exacto (*"A 3.2 s del rango S"*). Eso dispara el impulso natural de mejora ("en el siguiente intento lo saco") sin trucos manipuladores.
3. **Rediseño del resumen de fin de sesión (`#end-screen` en `index.html:158-188`):**
   - Mantener la cuadrícula limpia de 2×2 o ampliarla a 3×2 añadiendo **Tiempo Total**, **Racha Máxima** y **Rango Final (C / B / A / S / S+)**, más una línea de comparación directa contra tu récord previo en esa dificultad (`Mejor anterior: X pts`) y el desglose de bajas por tipo o causa de eliminación (*"Eliminado por: Mutante Cronenberg en Dimensión 3"*).
   - Botón secundario rápido en Game Over cuando caigas en Nivel 2 o 3: mantener **`⚡ JUGAR DE NUEVO`** (desde Nivel 1, limpio) y opcionalmente **`🔁 REINTENTAR DIMENSIÓN ACTUAL (MODO PRÁCTICA, SIN RÉCORD)`** para que quien murió contra el Cronenberg pueda aprender la sala sin frustración y luego volver a por la *run* completa.

---

## 6. Top 10 priorizado de cambios (Impacto vs Esfuerzo)

| # | Cambio propuesto | Impacto (Diversión / Retención) | Esfuerzo | Módulos afectados |
| :---: | :--- | :---: | :---: | :--- |
| **1** | **Corregir bugs de flujo que rompen el feedback + audio de fin de partida** (`selectWeapon` con 0 munición, `stopMusic()` + fanfarrias en `showEndScreen`, `shotsHit` real de escopeta, `dist < 0.1` en melee). | **Muy Alto** | **Bajo** | `js/game/combat.js`, `js/game/update.js`, `js/ui/screens.js`, `js/audio/sound-engine.js` |
| **2** | **Sistema de Combo / Frenesí C-137 + animación en HUD y retrato de Rick** (ventana `4.5 s`, multiplicador `x1.0–x3.0`, expresión eufórica en `portrait.js`). | **Muy Alto** | **Bajo–Medio** | `js/core/state.js`, `js/game/combat.js`, `js/game/update.js`, `js/ui/hud.js`, `js/ui/portrait.js`, `index.html`, `css/hud.css` |
| **3** | **Activar `state.particles` + Hitmarker graduado + Kill-confirm sonoro/visual + desduplicar `playEnemyHurt`**. | **Muy Alto** | **Bajo–Medio** | `js/core/state.js`, `js/game/combat.js`, `js/game/update.js`, `js/render/viewmodel.js`, `js/audio/sound-engine.js` |
| **4** | **Bonus de Extracción Rápida al abrir el portal** (cuenta atrás al morir el último enemigo para eliminar la caminata plana). | **Alto** | **Bajo** | `js/core/state.js`, `js/game/combat.js`, `js/game/update.js`, `js/ui/hud.js` |
| **5** | **Reequilibrio de los 3 niveles y economía de munición** (menos munición gratis en N1, 1 `cronenberg` en N2, jefe guardián reforzado en N3, `meeseeks` a 58 HP). | **Alto** | **Bajo** | `js/game/levels.js`, `js/core/state.js`, `js/ui/hud.js`, `js/game/update.js` |
| **6** | **Multiplicador de puntuación por dificultad + Récords locales (`localStorage`) + Resumen de fin de sesión con *near-miss* y rango (`C–S+`)**. | **Alto** | **Medio** | `js/game/levels.js`, `js/game/combat.js`, `js/ui/screens.js`, `index.html`, `css/screens.css` |
| **7** | **Escudo Bata C-137 real en `#hud-armor`** (excedente de salud a `100%` HP y rachas altas cargan escudo que absorbe `50%` del daño). | **Medio–Alto** | **Bajo–Medio** | `js/core/state.js`, `js/game/combat.js`, `js/game/update.js`, `js/ui/hud.js` |
| **8** | **Feedback de *Near-Miss* / Esquiva y baja a quemarropa** (bonus por esquivar proyectil lateralmente y crítica de escopeta). | **Medio** | **Medio** | `js/core/state.js`, `js/game/combat.js`, `js/game/update.js`, `js/render/viewmodel.js` |
| **9** | **Elección de "Mejora de Laboratorio" (1 de 2) al saltar de dimensión**. | **Alto (rejugabilidad)** | **Medio–Alto** | `js/core/state.js`, `js/game/combat.js`, `js/game/update.js`, `js/ui/screens.js`, `index.html`, `css/screens.css` |
| **10** | **Música reactiva (tempo/filtro según nivel y combo) + Sellos del Multiverso**. | **Medio–Alto** | **Medio** | `js/audio/sound-engine.js`, `js/ui/screens.js`, `index.html` |

---

### Detalle paso a paso de los 3 primeros cambios y plan de verificación

> **Nota crítica sobre `tools/parity-test.mjs`:**  
> Durante la etapa 1, `tools/parity-test.mjs` verificaba que la versión **modular** (`index.html` + `js/`) y el **build** (`dist/rick-doom-c137.html`) produjeran **hashes SHA-256 píxel a píxel idénticos** a los del monolito original (una copia externa al repositorio, guardada en la carpeta de descargas de la máquina).  
> En cuanto se implementara cualquiera de estos cambios funcionales en `js/`, el comportamiento y los píxeles cambiarían deliberadamente respecto al monolito original:
> 1. **El build debe seguir verificándose** ejecutando `node tools/build-single-file.mjs` y comprobando que la versión modular y `dist/rick-doom-c137.html` **coinciden entre sí** (paridad modular ↔ build) y arrancan por `file://` con `0` errores de consola (`checkFileProtocol` en `parity-test.mjs`).
> 2. **Se debe conservar una suite de verificación determinista propia** (adaptando `parity-test.mjs` o creando un `tools/gameplay-regression-test.mjs` con la misma inyección de reloj virtual `__stepFrames` y semilla `xorshift32`) que pruebe los nuevos estados y garantice determinismo entre `index.html` y `dist/rick-doom-c137.html`.
>
> **Actualización (2026-12-07):** el monolito original se ha **retirado del proyecto** y ya no existe. `tools/parity-test.mjs` no lo carga ni compara contra él: la referencia es la versión modular y lo que se exige es la paridad **modular ↔ build** (las dos variantes, todas las columnas de hashes, arranque por `file://` y `0` errores de consola o de página). El punto 1 es ahora lo único que comprueba el test de paridad, y el punto 2 está cubierto por `tools/gameplay-regression-test.mjs`.

#### Cambio #1: Corregir bugs de flujo que rompen el feedback + audio de fin de partida

1. **Evitar selección de armas vacías (`js/game/combat.js`, `selectWeapon` líneas 10–18, y `js/ui/hud.js`):**
   - En `selectWeapon(idx)`, si `WEAPONS[idx].ammoType !== 'infinite'` y `state.player.ammo[WEAPONS[idx].ammoType] <= 0`, mostrar un aviso breve (`'Sin munición...'`), emitir un clic corto de error en `SoundEngine` (p. ej. `playEmptyClick()`) y **no cambiar `state.player.weaponIndex`** (en el selector táctil `touch-weapon` de `js/core/input.js:174-177`, saltar armas vacías en el ciclo).
   - En `updateHUD()` (`js/ui/hud.js:131-133`), añadir clase CSS `.empty` al `.weapon-slot` sin munición para que el jugador lo vea antes de pulsar `2` o `3`.
2. **Corregir precisión y hitscan a quemarropa (`js/game/combat.js`):**
   - En `performHitscan()` (línea 101), cambiar `if (dist >= bestDist || dist < 0.1) continue;` por proyección sobre el rayo (`dist * Math.cos(angDiff) >= bestDist`, arreglando también el bug #1 de esquinas) y proteger la división por cero con `const hitHalfWidth = dist > 0.01 ? (0.38 * spec.scale) / dist : Math.PI;` (bug #7).
   - Para precisión real (bug #3), separar `shotsFired` por proyectil/disparo (`1` por disparo de láser, escopeta o cañón) y contar `shotsHit` como `1` por disparo que impacte al menos a 1 enemigo (`anyHit` en escopeta en `fireWeapon:61`, igual que el `hitmarkerTimer`), o mostrar precisión por impacto con denominadores coherentes.
3. **Cerrar el audio al acabar la partida (`js/ui/screens.js:37-72` y `js/audio/sound-engine.js`):**
   - Llamar `audio.stopMusic()` al inicio de `showEndScreen(isVictory)`.
   - Sustituir `audio.playPickup()` en `triggerVictory()` por un método dedicado `audio.playVictoryFanfare()` y añadir `audio.playGameOverSting()` en `triggerGameOver()`.
4. **Comprobación de no regresión:**
   - Ejecutar `node tools/build-single-file.mjs` para regenerar `dist/rick-doom-c137.html`.
   - En un script Playwright headless (siguiendo el patrón de `parity-test.mjs`), simular: (a) gastar toda la munición de escopeta y pulsar `2` verificando que el HUD permanece en arma `0` y el slot `2` tiene clase `.empty`; (b) matar enemigos pegados a `dist < 0.08` verificando que `hud-enemies` baja; (c) entrar en `showEndScreen(true)` y `showEndScreen(false)` comprobando que `audio.musicTimer === null`, `stat-accuracy <= 100%` y `0` errores de consola en modular y en `dist/` vía `file://`.

#### Cambio #2: Sistema de Combo / Frenesí C-137 + feedback en HUD y retrato de Rick

1. **Estado del combo (`js/core/state.js` y `js/ui/hud.js` `loadLevel`):**
   - Añadir a `state.stats`: `comboCount: 0`, `comboTimer: 0`, `comboMaxTime: 4.5`, `bestCombo: 0`, `comboMultiplier: 1.0`. Reiniciar `comboCount/Timer` al iniciar nivel o partida (`loadLevel`).
2. **Progresión y decaimiento (`js/game/combat.js` y `js/game/update.js`):**
   - En `damageEnemy()` al morir un enemigo: incrementar `comboCount`, reiniciar `comboTimer = state.stats.comboMaxTime`, calcular `comboMultiplier = Math.min(3.0, 1 + Math.floor(comboCount / 2) * 0.5)` (baja 1: `x1.0`, bajas 2–3: `x1.5`, 4–5: `x2.0`, 6–7: `x2.5`, 8+: `x3.0`), y sumar `Math.round(spec.score * comboMultiplier)`. Actualizar `bestCombo`.
   - En `updateGame(dt)`: si `comboTimer > 0`, restar `dt`; al llegar a `0`, resetear `comboCount = 0` y `comboMultiplier = 1.0` y refrescar HUD.
3. **Visualización en HUD y Retrato (`index.html`, `css/hud.css`, `js/ui/hud.js`, `js/ui/portrait.js`):**
   - Debajo de `#hud-score` en `index.html:84`, añadir un indicador compacto `#hud-combo` (texto `x2.0` + mini barra de progreso CSS cuyo ancho es `(comboTimer / comboMaxTime) * 100%`).
   - En `renderRickPortrait()` (`portrait.js`), si `state.stats.comboMultiplier >= 2.0`, usar la sonrisa maníaca con brillo verde en el fondo del retrato y pupilas dilatadas/brillantes.
   - En `sound-engine.js`, añadir un acento tonal ascendente sutil al subir de escalón de multiplicador (`x1.5`, `x2.0`, `x2.5`, `x3.0`).
4. **Comprobación de no regresión:**
   - Regenerar `dist/rick-doom-c137.html` y verificar que en viewport móvil (`390×844`) `#doom-hud` no desborda ni oculta `#hud-score` con la barra nueva.
   - En test determinista con `__stepFrames`: simular 2 bajas seguidas en `< 2 s` → verificar que `#hud-score` suma `150 + round(150 * 1.5) = 375` y el retrato cambia de hash; avanzar `300` frames (`5.0 s`) sin bajas → verificar que el combo expira limpiamente a `x1.0`.

#### Cambio #3: Activar `state.particles` + Hitmarker graduado + Kill-confirm y desduplicación sonora

1. **Desduplicar audio de impacto (`js/audio/sound-engine.js`):**
   - Guardar `this.lastEnemyHurtTime = 0;` en `SoundEngine`; dentro de `playEnemyHurt()`, si `now - this.lastEnemyHurtTime < 0.06`, retornar sin crear otro oscilador. Añadir `playKillConfirm()` (transitorio breve `40 ms` + sub-golpe `90 Hz`).
2. **Generación de partículas (`js/game/combat.js` y `js/game/update.js`):**
   - Crear helper `spawnImpactParticles(x, y, color, count, speed)` que inserte en `state.particles` (con tope máximo p. ej. `80` partículas para no degradar móviles) objetos `{ x, y, vx, vy, zOffset, vz, color, size, life, maxLife }` proyectados o en espacio 2D/3D de `viewmodel.js` / `raycaster.js`.
   - Recomendación de menor coste y máxima claridad en `480×270`: proyectar partículas centradas alrededor del punto de impacto en pantalla usando la transformación `(transformX, transformY)` ya usada en `raycaster.js:206-210` (o en `viewmodel.js` guardando `screenX`, `screenY`, `scale` al impactar, limpiando en `updateGame(dt)`).
   - Llamarlo en `performHitscan` (chispas en pared si no hay `hitEnemy`; gotas de color por arquetipo si impacta), en `damageEnemy` al morir (`12–18` partículas), y en `explodePortalOrb` (`20` partículas verde neón).
3. **Hitmarker graduado y *kill-confirm* (`js/core/state.js`, `js/game/combat.js`, `js/render/viewmodel.js`):**
   - Añadir `p.hitmarkerKind = 'normal' | 'crit' | 'kill'` y `p.hitmarkerTimer`. Cuando `damageEnemy` mata al enemigo, forzar `hitmarkerKind = 'kill'`, `hitmarkerTimer = 0.24`, llamar `audio.playKillConfirm()` y, si es `cronenberg`, activar `p.screenShake = Math.max(p.screenShake, 0.24)`.
   - En `renderOverlay2D()` (`viewmodel.js:58-72`), dibujar la cruz diagonal normal (`#ffea00`, `12 px`), crítica/escopeta cercana (`#ff8800`, `15 px`, línea `3.5 px`) o *kill-confirm* (`#ff2e55` con halo verde/blanco, `18 px`).
4. **Comprobación de no regresión:**
   - Medir tiempo de frame en Chromium headless (y viewport móvil) disparando Escopeta y Cañón de Portal contra grupos para confirmar que `state.particles.length` nunca excede el cap (`80`) y vuelve a `0` tras expirar (`life <= 0`).
   - Verificar paridad modular ↔ `dist/rick-doom-c137.html` y `0` errores en consola.

---

## 7. Riesgos y métricas para detectarlos

### 7.1 Riesgos de trivializar o volver irritante el juego

| Riesgo | Cómo puede ocurrir | Mitigación en el diseño |
| :--- | :--- | :--- |
| **Trivializar la supervivencia** | Si el **Escudo Bata** sube demasiado rápido con rachas o exceso de curación, o si los drops adaptativos sueltan demasiada salud/munición, el jugador deja de esquivar en `RICK` y `PICKLE RICK`. | Tope duro de escudo en `50` absorbendo solo `50%` del daño (la salud sigue bajando), y límite de `1` drop extra por jefe. |
| **Multiplicadores desbocados** | Si el combo de Nivel 3 (`x3.0`) se suma al multiplicador `PICKLE RICK` (`x1.5`) sobre mejoras de daño, la puntuación pierde comparabilidad o vuelve irrelevante el juego limpio. | Separar el puntaje base del multiplicador de dificultad aplicado al cierre (o mostrar base + bonus claro) y mantener el techo de combo en `x3.0`. |
| **Auto-daño punitivo en móvil** | Con controles táctiles (`#touch-controls` en `css/touch.css`), es fácil disparar el Cañón de Portal accidentalmente cerca de un muro al deslizar el pulgar; si el auto-daño es alto, frustra. | Limitar el auto-daño a `<= 18` HP (nunca letal por encima de `20` HP si tiene escudo, o capado a dejar como mínimo `1 HP` salvo impacto directo a quemarropa). |
| **Fatiga sensorial / mareo en 480×270** | Abusar de `screenShake`, flashes a pantalla completa (`pickupFlash`, `hitFlash`) o partículas grandes tapa los proyectiles enemigos (`scale: 0.36` en `raycaster.js:188`) y hace ilegible el combate. | No usar flashes de pantalla completa para bajas (solo en el centro del *hitmarker* y partículas pequeñas semitransparentes); mantener `screenShake <= 0.28` y ofrecer en pausa un ajuste o respetar `prefers-reduced-motion`. |
| **Ventanas de combo frustrantes por diseño de mapa** | En Nivel 1 hay paredes largas (`map` 16×16) con enemigos dispersos en `idle`; si el timer de combo (`4.5 s`) cae mientras rodeas un bloque para buscar al siguiente alien, el jugador siente que el mapa le robó la racha. | Pausar o ralentizar al `50%` el decaimiento de `comboTimer` cuando `alive > 0` pero **ningún enemigo está en `chase` ni en línea de visión**, o subir la ventana base a `5.5 s`. |

### 7.2 Qué métricas medir (telemetría local en sesión de *playtest*)

Para validar en pruebas reales (escritorio + teléfono) si los cambios mejoran la curva sin romperla, registrar en memoria durante las sesiones de test (exportable en consola o en una vista debug opcional, sin envío externo):

1. **Curva de supervivencia por nivel:** `%` de partidas que cruzan cada portal (`N1 → N2`, `N2 → N3`, `Victoria`) desglosado por `DIFFICULTIES` (`MORTY`, `RICK`, `PICKLE RICK`), y HP medio al cruzar cada portal (objetivo sano en `RICK`: `55–75%` al salir de N1, `40–65%` al salir de N2, `20–50%` en Victoria).
2. **Reparto de uso de armas (`shotsFired` por `weaponIndex`):** Si la Pistola Láser sube del ~10% actual a un `40–55%` y Escopeta + Cañón se usan de forma intencional en momentos clave, el reequilibrio de munición funcionó.
3. **Causa de muerte (`lastDamageSource`):** Si >70% de muertes en móvil ocurren por proyectiles invisibles o por auto-daño del Cañón de Portal, ajustar visibilidad/auto-daño de inmediato.
4. **Tiempo muerto entre último enemigo y entrada al portal (`portalClearToEnterSec`):** Medir cuántos segundos pasan desde `checkLevelCleared()` hasta entrar al portal y qué % consigue el bonus de extracción rápida.
5. **Tasa de reinicio inmediato tras fin de partida:** Cuántos jugadores pulsan `#btn-play-again` en `< 5 s` tras `gameover` o `victory` vs `#btn-end-menu` (indicador directo de si el resumen de fin de sesión y el *near-miss* generan ganas reales de "otra más").
