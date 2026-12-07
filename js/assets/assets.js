/* =====================================================================
   2. GENERADOR PROCEDURAL DE TEXTURAS (64x64) Y SPRITES EN CANVAS OFFSCREEN
   ===================================================================== */

export const TEX_SIZE = 64;

export function createOffscreen(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
}

function canvasToPixelData(canvas) {
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return {
        width: canvas.width,
        height: canvas.height,
        data: img.data // RGBA Uint8ClampedArray
    };
}

export const Assets = {
    wallTextures: {}, // id -> {width, height, data}
    portalFrames: [], // 8 frames de textura 64x64 del portal giratorio
    sprites: {}       // clave -> {width, height, data}
};

export function generateAllAssets() {
    generateWallTextures();
    generateEnemySprites();
    generateItemAndProjSprites();
}

function generateWallTextures() {
    // --- Textura 1: Panel metálico de la Ciudadela con luces neón verdes ---
    {
        const c = createOffscreen(TEX_SIZE, TEX_SIZE);
        const g = c.getContext('2d');
        g.fillStyle = '#25313a';
        g.fillRect(0, 0, 64, 64);

        // Placas metálicas con bisel
        g.fillStyle = '#334452';
        g.fillRect(2, 2, 60, 28);
        g.fillRect(2, 34, 28, 28);
        g.fillRect(34, 34, 28, 28);

        g.strokeStyle = '#141c22';
        g.lineWidth = 2;
        g.strokeRect(2, 2, 60, 28);
        g.strokeRect(2, 34, 28, 28);
        g.strokeRect(34, 34, 28, 28);

        // Líneas de luz neón verde Ciudadela
        g.fillStyle = '#39ff14';
        g.fillRect(6, 13, 52, 4);
        g.fillStyle = '#b9ffaa';
        g.fillRect(8, 14, 48, 2);

        // Remaches metálicos y detalles
        g.fillStyle = '#5c758a';
        const rivets = [[6,6],[56,6],[6,25],[56,25],[6,38],[26,38],[38,38],[56,38],[6,57],[56,57]];
        rivets.forEach(([rx, ry]) => g.fillRect(rx, ry, 2, 2));

        // Panel luminoso cian inferior
        g.fillStyle = '#0e242e';
        g.fillRect(39, 41, 18, 14);
        g.fillStyle = '#00e5ff';
        g.fillRect(42, 45, 5, 6);
        g.fillStyle = '#39ff14';
        g.fillRect(49, 45, 5, 6);

        Assets.wallTextures[1] = canvasToPixelData(c);
    }

    // --- Textura 2: Celda de la Federación Galáctica con rejillas ---
    {
        const c = createOffscreen(TEX_SIZE, TEX_SIZE);
        const g = c.getContext('2d');
        g.fillStyle = '#1b2029';
        g.fillRect(0, 0, 64, 64);

        // Fondo interior celda oscuro
        g.fillStyle = '#0d1016';
        g.fillRect(6, 12, 52, 40);

        // Barras verticales de energía/acero
        for (let x = 10; x < 56; x += 8) {
            g.fillStyle = '#566478';
            g.fillRect(x, 10, 4, 44);
            g.fillStyle = '#8fa4bf';
            g.fillRect(x + 1, 10, 1, 44);
        }

        // Marco superior e inferior metálico
        g.fillStyle = '#3c4654';
        g.fillRect(0, 0, 64, 12);
        g.fillRect(0, 52, 64, 12);

        // Luz de alarma ámbar/roja de la Federación
        g.fillStyle = '#ff3855';
        g.fillRect(24, 3, 16, 6);
        g.fillStyle = '#ff9eab';
        g.fillRect(27, 4, 10, 3);

        // Emblema estilizado en la base
        g.fillStyle = '#6c7c91';
        g.fillRect(4, 56, 56, 3);

        Assets.wallTextures[2] = canvasToPixelData(c);
    }

    // --- Textura 3: Muro infestado de baba alienígena verde/morada ---
    {
        const c = createOffscreen(TEX_SIZE, TEX_SIZE);
        const g = c.getContext('2d');
        g.fillStyle = '#2c1733';
        g.fillRect(0, 0, 64, 64);

        // Tejido orgánico morado/fucsia
        for (let i = 0; i < 24; i++) {
            g.fillStyle = i % 2 === 0 ? '#471e52' : '#3a1642';
            const bx = (i * 19) % 64;
            const by = (i * 29) % 64;
            g.beginPath();
            g.arc(bx, by, 7 + (i % 5), 0, Math.PI * 2);
            g.fill();
        }

        // Chorreones de baba verde radiactiva
        g.fillStyle = '#29cc14';
        g.fillRect(0, 0, 64, 10);
        const drips = [[6, 34, 8], [20, 48, 7], [35, 28, 9], [49, 52, 8], [58, 22, 6]];
        drips.forEach(([x, h, w]) => {
            g.fillStyle = '#29cc14';
            g.fillRect(x, 8, w, h);
            g.beginPath();
            g.arc(x + w / 2, 8 + h, w / 2, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#9dff57';
            g.fillRect(x + 2, 10, 2, h - 4);
        });

        // Pústulas brillantes
        g.fillStyle = '#d938ff';
        [[14, 44], [43, 46], [28, 22], [54, 36]].forEach(([px, py]) => {
            g.beginPath();
            g.arc(px, py, 4, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#ff9eff';
            g.fillRect(px - 1, py - 1, 2, 2);
            g.fillStyle = '#d938ff';
        });

        Assets.wallTextures[3] = canvasToPixelData(c);
    }

    // --- Textura 4: Puerta / Marco Tecnológico con franjas de peligro ---
    {
        const c = createOffscreen(TEX_SIZE, TEX_SIZE);
        const g = c.getContext('2d');
        g.fillStyle = '#1c2a30';
        g.fillRect(0, 0, 64, 64);

        // Franjas diagonales amarillas/negras arriba y abajo
        for (let x = -16; x < 80; x += 12) {
            g.fillStyle = '#e6c200';
            g.beginPath();
            g.moveTo(x, 0); g.lineTo(x + 6, 0);
            g.lineTo(x + 2, 8); g.lineTo(x - 4, 8);
            g.closePath();
            g.fill();

            g.beginPath();
            g.moveTo(x, 56); g.lineTo(x + 6, 56);
            g.lineTo(x + 2, 64); g.lineTo(x - 4, 64);
            g.closePath();
            g.fill();
        }

        // Hojas blindadas centrales
        g.fillStyle = '#2e424d';
        g.fillRect(4, 10, 27, 44);
        g.fillRect(33, 10, 27, 44);

        // Núcleo central cian brillante
        g.fillStyle = '#07141a';
        g.beginPath();
        g.arc(32, 32, 12, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#00f2ff';
        g.lineWidth = 3;
        g.stroke();

        g.fillStyle = '#8efaff';
        g.beginPath();
        g.arc(32, 32, 5, 0, Math.PI * 2);
        g.fill();

        Assets.wallTextures[4] = canvasToPixelData(c);
    }

    // --- Textura 5: Marco de Portal Inactivo (sellado hasta limpiar nivel) ---
    {
        const c = createOffscreen(TEX_SIZE, TEX_SIZE);
        const g = c.getContext('2d');
        g.fillStyle = '#1b2229';
        g.fillRect(0, 0, 64, 64);
        g.strokeStyle = '#4e6070';
        g.lineWidth = 4;
        g.strokeRect(4, 4, 56, 56);

        g.fillStyle = '#0b0e12';
        g.beginPath();
        g.arc(32, 32, 22, 0, Math.PI * 2);
        g.fill();

        g.strokeStyle = '#ff3855';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(32, 32, 22, 0, Math.PI * 2);
        g.stroke();

        // Símbolo de candado / X roja
        g.strokeStyle = '#ff3855';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(22, 22); g.lineTo(42, 42);
        g.moveTo(42, 22); g.lineTo(22, 42);
        g.stroke();

        Assets.wallTextures[5] = canvasToPixelData(c);
    }

    // --- Textura 6: 8 Frames animados del Portal Verde de Rick & Morty ---
    Assets.portalFrames = [];
    for (let f = 0; f < 8; f++) {
        const c = createOffscreen(TEX_SIZE, TEX_SIZE);
        const g = c.getContext('2d');
        const phase = (f / 8) * Math.PI * 2;

        g.fillStyle = '#081b0c';
        g.fillRect(0, 0, 64, 64);

        // Halo exterior verde radiactivo
        const grad = g.createRadialGradient(32, 32, 4, 32, 32, 31);
        grad.addColorStop(0, '#eaff8f');
        grad.addColorStop(0.35, '#39ff14');
        grad.addColorStop(0.75, '#0b8a16');
        grad.addColorStop(1, '#041f07');
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);

        // Espirales psicodélicas tipo portal de Rick & Morty
        for (let arm = 0; arm < 5; arm++) {
            const baseAngle = phase + (arm * Math.PI * 2) / 5;
            g.strokeStyle = arm % 2 === 0 ? '#ccff33' : '#053b09';
            g.lineWidth = arm % 2 === 0 ? 4 : 3;
            g.beginPath();
            for (let r = 2; r <= 30; r += 2) {
                const a = baseAngle + r * 0.16;
                const px = 32 + Math.cos(a) * r;
                const py = 32 + Math.sin(a) * r;
                if (r === 2) g.moveTo(px, py);
                else g.lineTo(px, py);
            }
            g.stroke();
        }

        // Burbujas / manchas oscuras girando
        for (let b = 0; b < 8; b++) {
            const a = -phase + (b * Math.PI * 2) / 8;
            const r = 14 + (b % 3) * 5;
            g.fillStyle = b % 2 === 0 ? '#e6ff66' : '#084710';
            g.beginPath();
            g.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 3, 0, Math.PI * 2);
            g.fill();
        }

        Assets.portalFrames.push(canvasToPixelData(c));
    }
    Assets.wallTextures[6] = Assets.portalFrames[0];
}

// Helper para dibujar muerte derritiéndose en baba alienígena
function drawMeltingSlime(colorMain, colorHighlight, stage) {
    const c = createOffscreen(64, 64);
    const g = c.getContext('2d');
    if (stage === 0) {
        // Derritiéndose a mitad
        g.fillStyle = colorMain;
        g.beginPath();
        g.ellipse(32, 46, 22, 13, 0, 0, Math.PI * 2);
        g.fill();
        g.fillRect(18, 28, 28, 18);
        g.fillStyle = colorHighlight;
        g.beginPath();
        g.arc(24, 38, 5, 0, Math.PI * 2);
        g.arc(40, 44, 4, 0, Math.PI * 2);
        g.fill();
        // Ojos derretidos
        g.fillStyle = '#fff';
        g.fillRect(23, 33, 5, 5);
        g.fillRect(36, 36, 5, 5);
        g.fillStyle = '#000';
        g.fillRect(25, 35, 2, 2);
        g.fillRect(38, 38, 2, 2);
    } else {
        // Charco final de baba burbujeante
        g.fillStyle = colorMain;
        g.beginPath();
        g.ellipse(32, 55, 26, 7, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = colorHighlight;
        g.beginPath();
        g.ellipse(26, 54, 10, 3, 0, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(44, 52, 3, 0, Math.PI * 2);
        g.arc(18, 53, 2, 0, Math.PI * 2);
        g.fill();
    }
    return canvasToPixelData(c);
}

function generateEnemySprites() {
    // 1. GROMFLOMITA (Soldado insectoide verde de la Federación Galáctica)
    ['walk1', 'walk2', 'attack'].forEach((pose) => {
        const c = createOffscreen(64, 64);
        const g = c.getContext('2d');
        const legShift = pose === 'walk1' ? -3 : pose === 'walk2' ? 3 : 0;

        // Piernas insectoides con botas grises
        g.fillStyle = '#4e5d6b';
        g.fillRect(21, 46 + Math.max(0, legShift), 7, 14);
        g.fillRect(36, 46 + Math.max(0, -legShift), 7, 14);

        // Torso con armadura gris de la Federación
        g.fillStyle = '#6c7c8c';
        g.fillRect(19, 24, 26, 23);
        g.fillStyle = '#38444f';
        g.fillRect(23, 28, 18, 14);
        // Núcleo de pecho verde
        g.fillStyle = '#39ff14';
        g.fillRect(29, 32, 6, 5);

        // Cabeza insectoide verde
        g.fillStyle = '#55b83b';
        g.beginPath();
        g.ellipse(32, 17, 12, 10, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#1b3d12';
        g.lineWidth = 2;
        g.stroke();

        // Antenas
        g.strokeStyle = '#55b83b';
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(26, 9); g.lineTo(19, 2);
        g.moveTo(38, 9); g.lineTo(45, 2);
        g.stroke();

        // Ojos compuestos grandes y brillantes
        g.fillStyle = '#171717';
        g.beginPath();
        g.ellipse(26, 16, 5, 6, -0.2, 0, Math.PI * 2);
        g.ellipse(38, 16, 5, 6, 0.2, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#ffea00';
        g.fillRect(24, 14, 3, 3);
        g.fillRect(36, 14, 3, 3);

        // Mandíbulas
        g.fillStyle = '#2d6b1e';
        g.fillRect(28, 22, 8, 3);

        // Brazos y Rifle Láser
        g.fillStyle = '#55b83b';
        g.fillRect(13, 27, 7, 12);
        g.fillRect(44, 27, 7, 12);

        // Rifle láser
        g.fillStyle = '#222b33';
        if (pose === 'attack') {
            g.fillRect(36, 28, 22, 7);
            g.fillStyle = '#39ff14';
            g.beginPath();
            g.arc(58, 31, 5, 0, Math.PI * 2);
            g.fill();
        } else {
            g.fillRect(34, 33, 20, 6);
            g.fillStyle = '#2dd417';
            g.fillRect(48, 34, 6, 3);
        }

        Assets.sprites['gromflomite_' + pose] = canvasToPixelData(c);
    });
    Assets.sprites['gromflomite_die1'] = drawMeltingSlime('#39c920', '#b4ff6b', 0);
    Assets.sprites['gromflomite_die2'] = drawMeltingSlime('#39c920', '#b4ff6b', 1);

    // 2. ZIGERION (Alien morado/fucsia con cabeza triangular, rápido y agresivo)
    ['walk1', 'walk2', 'attack'].forEach((pose) => {
        const c = createOffscreen(64, 64);
        const g = c.getContext('2d');
        const shift = pose === 'walk1' ? -3 : pose === 'walk2' ? 3 : 0;

        // Piernas ágiles
        g.fillStyle = '#3a224d';
        g.fillRect(23, 44 + Math.max(0, shift), 6, 16);
        g.fillRect(35, 44 + Math.max(0, -shift), 6, 16);

        // Traje espacial plateado/fucsia
        g.fillStyle = '#9aa8ba';
        g.fillRect(21, 24, 22, 22);
        g.fillStyle = '#d6249f';
        g.fillRect(25, 26, 14, 16);
        g.fillStyle = '#00f7ff';
        g.fillRect(29, 30, 6, 6);

        // Cabeza triangular fucsia/morada icónica
        g.fillStyle = '#c832d9';
        g.beginPath();
        g.moveTo(15, 11);
        g.lineTo(49, 11);
        g.lineTo(32, 27);
        g.closePath();
        g.fill();
        g.strokeStyle = '#520a5c';
        g.lineWidth = 2;
        g.stroke();

        // Ojos brillantes amarillos/cian
        g.fillStyle = '#fff04d';
        g.beginPath();
        g.arc(26, 15, 3.5, 0, Math.PI * 2);
        g.arc(38, 15, 3.5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#000';
        g.fillRect(25, 14, 2, 2);
        g.fillRect(37, 14, 2, 2);

        // Brazos y blaster de energía
        g.fillStyle = '#c832d9';
        g.fillRect(14, 26, 7, 12);
        g.fillRect(43, 26, 7, 12);
        if (pose === 'attack') {
            g.fillStyle = '#ff38d4';
            g.beginPath();
            g.arc(14, 32, 6, 0, Math.PI * 2);
            g.arc(50, 32, 6, 0, Math.PI * 2);
            g.fill();
        }

        Assets.sprites['zigerion_' + pose] = canvasToPixelData(c);
    });
    Assets.sprites['zigerion_die1'] = drawMeltingSlime('#b926d4', '#ff85f5', 0);
    Assets.sprites['zigerion_die2'] = drawMeltingSlime('#b926d4', '#ff85f5', 1);

    // 3. MEESEEKS ENLOQUECIDO (Azul celeste, pelo naranja, ojos desquiciados, melee)
    ['walk1', 'walk2', 'attack'].forEach((pose) => {
        const c = createOffscreen(64, 64);
        const g = c.getContext('2d');
        const step = pose === 'walk1' ? -4 : pose === 'walk2' ? 4 : 0;

        // Piernas corriendo rápido
        g.fillStyle = '#47bfff';
        g.fillRect(24, 42 + Math.max(0, step), 6, 18);
        g.fillRect(34, 42 + Math.max(0, -step), 6, 18);

        // Cuerpo flaco azul celeste
        g.fillStyle = '#5ed0ff';
        g.fillRect(23, 24, 18, 20);
        g.strokeStyle = '#1b6d94';
        g.lineWidth = 1.5;
        g.strokeRect(23, 24, 18, 20);

        // Brazos alzados locamente
        g.fillStyle = '#5ed0ff';
        if (pose === 'attack') {
            g.fillRect(11, 14, 12, 6);
            g.fillRect(41, 14, 12, 6);
            // Garra / cuchillo improvisado de energía
            g.fillStyle = '#ff2a55';
            g.fillRect(8, 8, 5, 10);
            g.fillRect(51, 8, 5, 10);
        } else {
            g.fillRect(13, 18 + step / 2, 10, 6);
            g.fillRect(41, 18 - step / 2, 10, 6);
        }

        // Cabeza azul celeste
        g.fillStyle = '#5ed0ff';
        g.beginPath();
        g.arc(32, 16, 11, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#1b6d94';
        g.stroke();

        // Mechón de cabello naranja alborotado
        g.fillStyle = '#ff7b1c';
        g.beginPath();
        g.moveTo(27, 6); g.lineTo(30, 1); g.lineTo(32, 6);
        g.lineTo(35, 1); g.lineTo(37, 6);
        g.closePath();
        g.fill();

        // Ojos desorbitados con ojeras de locura existencial
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(28, 14, 4, 0, Math.PI * 2);
        g.arc(36, 14, 4, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#2c537a';
        g.lineWidth = 1;
        g.stroke();

        // Pupilas diminutas desquiciadas
        g.fillStyle = '#000';
        g.fillRect(28, 14, 1.8, 1.8);
        g.fillRect(35, 13, 1.8, 1.8);

        // Boca gritando con dientes apretados
        g.fillStyle = '#24050d';
        g.fillRect(26, 20, 12, 5);
        g.fillStyle = '#ffffff';
        g.fillRect(27, 20, 10, 2);

        Assets.sprites['meeseeks_' + pose] = canvasToPixelData(c);
    });
    Assets.sprites['meeseeks_die1'] = drawMeltingSlime('#38b6ff', '#a8e4ff', 0);
    Assets.sprites['meeseeks_die2'] = drawMeltingSlime('#38b6ff', '#a8e4ff', 1);

    // 4. MUTANTE CRONENBERG (Enemigo Pesado / Jefe grotesco con múltiples ojos y tentáculos)
    ['walk1', 'walk2', 'attack'].forEach((pose) => {
        const c = createOffscreen(64, 64);
        const g = c.getContext('2d');
        const wobble = pose === 'walk1' ? -2 : pose === 'walk2' ? 2 : 0;

        // Tentáculos retorcidos laterales e inferiores
        g.strokeStyle = '#b54d6d';
        g.lineWidth = 5;
        g.lineCap = 'round';
        const tentacles = [
            [16, 44, 6, 56 + wobble],
            [48, 44, 58, 56 - wobble],
            [14, 30, 5, 22 - wobble],
            [50, 30, 59, 22 + wobble],
            [24, 52, 20, 61],
            [40, 52, 44, 61]
        ];
        tentacles.forEach(([x1, y1, x2, y2]) => {
            g.beginPath();
            g.moveTo(x1, y1);
            g.quadraticCurveTo((x1 + x2) / 2, y1 + 5, x2, y2);
            g.stroke();
        });

        // Masa corporal grotesca color carne/rosa
        g.fillStyle = '#e08b9d';
        g.beginPath();
        g.ellipse(32, 34, 21, 22, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#c96f86';
        g.beginPath();
        g.arc(20, 24, 11, 0, Math.PI * 2);
        g.arc(44, 28, 12, 0, Math.PI * 2);
        g.arc(32, 16, 13, 0, Math.PI * 2);
        g.fill();

        // Bultos verdosos mutantes
        g.fillStyle = '#73c93e';
        g.beginPath();
        g.arc(17, 36, 4, 0, Math.PI * 2);
        g.arc(47, 20, 3.5, 0, Math.PI * 2);
        g.fill();

        // Múltiples ojos asimétricos
        const eyes = [
            [24, 18, 5], [37, 15, 3.5], [43, 25, 4.5],
            [20, 29, 3.5], [32, 25, 4]
        ];
        eyes.forEach(([ex, ey, er], idx) => {
            g.fillStyle = idx % 2 === 0 ? '#fff59d' : '#ffccd5';
            g.beginPath();
            g.arc(ex, ey, er, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = idx % 2 === 0 ? '#d90429' : '#000';
            g.beginPath();
            g.arc(ex, ey, er * 0.45, 0, Math.PI * 2);
            g.fill();
        });

        // Boca monstruosa con dientes y baba verde
        g.fillStyle = '#3b0816';
        g.beginPath();
        g.ellipse(32, 40, pose === 'attack' ? 14 : 11, pose === 'attack' ? 9 : 6, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#fff';
        for (let tx = 22; tx <= 42; tx += 4) {
            g.fillRect(tx, 35, 2, 4);
        }
        g.fillStyle = '#39ff14';
        if (pose === 'attack') {
            g.beginPath();
            g.arc(32, 41, 6, 0, Math.PI * 2);
            g.fill();
        } else {
            g.fillRect(28, 45, 3, 9);
            g.fillRect(35, 45, 2, 6);
        }

        Assets.sprites['cronenberg_' + pose] = canvasToPixelData(c);
    });
    Assets.sprites['cronenberg_die1'] = drawMeltingSlime('#d96886', '#84ff4d', 0);
    Assets.sprites['cronenberg_die2'] = drawMeltingSlime('#d96886', '#84ff4d', 1);
}

function generateItemAndProjSprites() {
    // Frasco de Fluido Curativo (+25 Salud)
    {
        const c = createOffscreen(64, 64);
        const g = c.getContext('2d');
        g.fillStyle = '#9be8ff';
        g.fillRect(22, 20, 20, 34);
        g.fillStyle = '#25ff4d';
        g.fillRect(24, 30, 16, 22);
        g.fillStyle = '#4c5b69';
        g.fillRect(25, 14, 14, 7);
        // Cruz roja/blanca médica
        g.fillStyle = '#ffffff';
        g.fillRect(30, 34, 4, 14);
        g.fillRect(25, 39, 14, 4);
        g.fillStyle = '#ff2a55';
        g.fillRect(31, 35, 2, 12);
        g.fillRect(26, 40, 12, 2);
        Assets.sprites['pickup_health'] = canvasToPixelData(c);
    }

    // Batería de Microverso (+Munición Escopeta y Cañón)
    {
        const c = createOffscreen(64, 64);
        const g = c.getContext('2d');
        g.fillStyle = '#32424f';
        g.fillRect(16, 18, 32, 36);
        g.fillStyle = '#091a26';
        g.fillRect(20, 22, 24, 28);
        // Mini-galaxia brillante dentro
        const grad = g.createRadialGradient(32, 36, 2, 32, 36, 12);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.4, '#00f7ff');
        grad.addColorStop(1, '#7700ff');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(32, 36, 10, 0, Math.PI * 2);
        g.fill();
        // Bornes superiores
        g.fillStyle = '#ffea00';
        g.fillRect(21, 13, 6, 5);
        g.fillRect(37, 13, 6, 5);
        Assets.sprites['pickup_ammo'] = canvasToPixelData(c);
    }

    // Semilla Mega (+Puntos y recarga energía)
    {
        const c = createOffscreen(64, 64);
        const g = c.getContext('2d');
        // Aura brillante
        const grad = g.createRadialGradient(32, 36, 4, 32, 36, 22);
        grad.addColorStop(0, 'rgba(57, 255, 20, 0.9)');
        grad.addColorStop(1, 'rgba(57, 255, 20, 0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(32, 36, 22, 0, Math.PI * 2);
        g.fill();
        // Semilla puntiaguda característica
        g.fillStyle = '#7928ca';
        g.beginPath();
        g.moveTo(32, 14);
        g.quadraticCurveTo(47, 34, 32, 54);
        g.quadraticCurveTo(17, 34, 32, 14);
        g.fill();
        g.strokeStyle = '#39ff14';
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = '#d4ff66';
        g.beginPath();
        g.ellipse(30, 32, 3, 7, -0.2, 0, Math.PI * 2);
        g.fill();
        Assets.sprites['pickup_mega'] = canvasToPixelData(c);
    }

    // Proyectiles (plasma enemigo verde, fucsia, ácido y esfera portal del jugador)
    function makeOrb(inner, mid, outer, size = 14) {
        const c = createOffscreen(32, 32);
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(16, 16, 2, 16, 16, size);
        grad.addColorStop(0, inner);
        grad.addColorStop(0.5, mid);
        grad.addColorStop(1, outer);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(16, 16, size, 0, Math.PI * 2);
        g.fill();
        return canvasToPixelData(c);
    }

    Assets.sprites['proj_green'] = makeOrb('#ffffff', '#39ff14', 'rgba(57,255,20,0)', 11);
    Assets.sprites['proj_purple'] = makeOrb('#ffffff', '#ff29d4', 'rgba(255,41,212,0)', 11);
    Assets.sprites['proj_acid'] = makeOrb('#ffffaa', '#99ff00', 'rgba(153,255,0,0)', 14);
    Assets.sprites['proj_portal'] = makeOrb('#f0ff80', '#39ff14', 'rgba(0,255,140,0)', 15);
}
