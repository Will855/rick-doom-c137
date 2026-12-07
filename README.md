# RICK & DOOM: DIMENSIÓN C-137

Un *first-person shooter* retro estilo Doom, ambientado en el universo de **Rick and Morty**, que funciona íntegramente en el navegador con **HTML, CSS y JavaScript sin dependencias**. Todo el motor gráfico, la física, los enemigos, la música y los efectos de sonido están escritos a mano: no depende de ningún framework, ni de librerías externas, ni de CDNs. Se abre y se juega.

![Tech](https://img.shields.io/badge/HTML%20%2B%20CSS%20%2B%20JS-m%C3%B3dulos%20ES-informational)
![Licencia](https://img.shields.io/badge/Licencia-MIT-green)

---

## 🎮 Qué es

Un shooter en primera persona con estética **Doom clásico** (HUD inferior, mensajes de eventos en la esquina superior izquierda, tipografía y colores retro) pero con el guiño de Rick Sánchez:

- **3 dimensiones** (niveles): *Prisión de la Federación Galáctica*, *Ciudadela en Caos* y *Dimensión Cronenberg*.
- **3 dificultades** con sabor: `MORTY` (fácil), `RICK` (normal) y `PICKLE RICK` (difícil, +35 % vida, +45 % daño y +18 % velocidad enemiga).
- **3 armas**: Pistola Láser (munición infinita), Escopeta M. Oscura (5 perdigones) y Cañón de Portal (daño en área con salpicadura).
- **Enemigos** del canon: Gromflomitas, Zigerions, Meeseeks Enloquecidos y Mutantes Cronenberg.
- **Retrato animado de Rick** en el HUD, dibujado a mano en canvas.
- **Portal Verde** de salida: elimina a todos los enemigos del nivel, ábrelo y cruza para pasar a la siguiente dimensión.

---

## 🛠️ Tecnología

Todo vive en el propio repositorio: `index.html` con el markup, `css/` con los estilos y `js/` con el juego como **módulos ES nativos** (sin empaquetador). No hay build, ni `npm install`, ni pipeline.

| Pieza | Detalle |
|---|---|
| **Render** | **Raycasting** (DDA) sobre un mapa de celdas dibujado en **Canvas 2D** con columnas de textura projectadas, z-buffer por columna, niebla y sombreado por distancia. Todo el pipeline es *software*: no hay WebGL ni GPU. |
| **Texturas** | Generadas por código en tiempo de carga (paneles, celdas de la Federación, Baba alien, puertas tech y el portal verde animado de 8 frames). Cero imágenes externas. |
| **Física** | Colisión por rejilla (AABB del jugador contra las paredes del mapa), *swept movement* por ejes y separación de sprites por billboards. |
| **Audio** | **WebAudio API** pura: `OscillatorNode` + `GainNode` para el ruido de disparos, y un **bucle musical tipo synthwave / Doom E1M1** sintetizado nota a nota en La menor (bajo agresivo + arpegio sci-fi + percusión). |
| **HUD** | HTML + CSS puro, con `<canvas>` auxiliar para el retrato de Rick. |
| **Responsive** | `viewport` de móvil, layout a pantalla completa, y **controles táctiles** en pantalla para móviles y tablets. |
| **Dependencias** | **Ninguna.** Cero CDN, cero librerías, cero peticiones de red. |

---

## 🕹️ Cómo se juega

### Teclado

| Tecla | Acción |
|---|---|
| `W` / `↑` | Avanzar |
| `S` / `↓` | Retroceder |
| `A` / `D` | Strafe (deslizarse a los lados) |
| `Q` / `E` o `←` / `→` | Girar a la izquierda / derecha |
| `Ratón` | Mirar alrededor (clic en la pantalla para capturar el puntero) |
| `Espacio` o clic izq. | Disparar |
| `1` / `2` / `3` | Cambiar de arma (Pistola Láser / Escopeta M. Oscura / Cañón de Portal) |
| `Rueda del ratón` | Cambiar de arma |
| `M` | Mostrar u ocultar el minimapa |
| `Esc` o `P` | Pausar / reanudar |

### Táctil (móvil y tablet)

Al iniciar la partida aparecen controles en pantalla: un **botonaco** de 6 direcciones (`▲ ▼ ◀ ▶ ↺ ↻`) a la izquierda y los botones **🔫 (cambiar arma)** y **FUEGO** a la derecha. En pantallas con puntero fino (portátil/PC) el juego usa el ratón; en táctil, los botones en pantalla.

---

## ▶️ Cómo ejecutarlo

**Opción 1 — abrirlo directamente.** Haz doble clic en `index.html`. Se abre en tu navegador y a jugar. (El audio se activa en el primer clic por las políticas de autoplay de los navegadores.)

> ⚠️ **Aviso:** al usar módulos ES, `file://` bloquea la carga por CORS, así que el doble clic **no funciona** hasta que exista el empaquetado (`build`): por ahora hay que servir la carpeta (opción 2). En cuanto exista el build que genera un único `index.html`, el doble clic volverá a funcionar.

**Opción 2 — servir la carpeta** (recomendado si quieres probarlo en el móvil en la misma red):

```sh
cd rick-doom-c137
python3 -m http.server 8000
```

Y abre <http://localhost:8000>.

**Opción 3 — GitHub Pages.** El juego está servido automáticamente en:

> <https://will855.github.io/rick-doom-c137/>

---

## 📁 Estructura

```
rick-doom-c137/
├── index.html              # markup del juego; carga css/ y js/main.js
├── css/
│   ├── base.css            # estilos generales y layout
│   ├── hud.css             # mensajes estilo Doom, botones superiores y HUD
│   ├── touch.css           # controles táctiles adaptativos
│   └── screens.css         # pantallas overlay (inicio, pausa, game over, victoria)
├── js/
│   ├── main.js             # arranque de la aplicación
│   ├── core/
│   │   ├── state.js        # estado global del juego
│   │   ├── dom.js          # referencias al DOM y buffers de render
│   │   ├── context.js      # estado compartido entre módulos
│   │   ├── input.js        # teclado, ratón, pointer lock, táctil y resize
│   │   └── loop.js         # bucle principal
│   ├── audio/sound-engine.js  # motor de sonido sintetizado (WebAudio)
│   ├── assets/assets.js    # generador procedural de texturas y sprites
│   ├── game/
│   │   ├── levels.js       # dificultades, niveles, enemigos y armas
│   │   ├── collision.js    # colisiones, línea de visión y raycast de muros
│   │   ├── combat.js       # disparo, armas y daño
│   │   └── update.js       # bucle de actualización
│   ├── render/
│   │   ├── raycaster.js    # raycasting DDA, z-buffer y sprites
│   │   └── viewmodel.js    # viewmodel, rayos, crosshair y minimapa
│   └── ui/
│       ├── hud.js          # mensajes, banner, HUD y carga de niveles
│       ├── portrait.js     # retrato animado de Rick
│       ├── portalbg.js     # fondo animado del portal verde
│       └── screens.js      # flujo de pantallas
├── README.md               # este documento
├── LICENSE                 # licencia MIT
└── .gitignore
```

---

## ⚠️ Aviso legal

Este proyecto es un **homenaje fan no oficial** a *Rick and Morty* y a los juegos retro de la saga *Doom*.

- **No está afiliado, asociado, autorizado ni respaldado** por **Adult Swim**, **Comedy Central**, **Cartoon Network**, **Williams**, **id Software**, **Bethesda**, **Microsoft** ni **Turner/Discovery**, ni por ninguna otra marca citada en el juego.
- **No se utiliza ningún asset, sprite, textura, imagen, audio, música ni código original** de *Rick and Morty* o de los juegos de *Doom*. Todo el arte y todo el sonido están **generados por código** dentro del propio repositorio.
- Las referencias a las personajes, lugares y criaturas son **paródicas** y con fines-educationales y de entretenimiento.
- *Rick and Morty* © **Adult Swim / Williams Street**, una división de **Turner Global**, bajo **Warner Bros. Discovery**.
- Si eres el titular de los derechos y no quieres que este homenaje exista, dilo y lo retiro de inmediato.

---

## 📄 Licencia

Código y documentación de este repositorio bajo la **[licencia MIT](LICENSE)**.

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
