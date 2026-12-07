/* =====================================================================
   3. DEFINICIÓN DE LOS 3 NIVELES (DIMENSIONES) Y DIFICULTAD
   ===================================================================== */

export const DIFFICULTIES = {
    easy:   { name: 'MORTY',       enemyHpMult: 0.75, enemyDmgMult: 0.65, enemySpeedMult: 0.85 },
    normal: { name: 'RICK',        enemyHpMult: 1.0,  enemyDmgMult: 1.0,  enemySpeedMult: 1.0  },
    hard:   { name: 'PICKLE RICK', enemyHpMult: 1.35, enemyDmgMult: 1.45, enemySpeedMult: 1.18 }
};

// Códigos del mapa:
// 0 = suelo libre
// 1 = Panel Ciudadela, 2 = Celda Federación, 3 = Baba alien, 4 = Puerta tech, 5 = Portal Salida (se vuelve 6 al abrir)
export const LEVELS = [
    {
        id: 1,
        name: 'PRISIÓN GALÁCTICA',
        fullTitle: 'DIMENSIÓN 1: PRISIÓN DE LA FEDERACIÓN GALÁCTICA',
        ceilingColor: [14, 18, 26],
        floorColor: [24, 30, 36],
        fogColor: [6, 10, 14],
        start: { x: 1.5, y: 1.5, angle: 0.25 },
        map: [
            [2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2],
            [2,0,0,0,2,0,0,0,0,0,4,0,0,0,0,2],
            [2,0,0,0,2,0,1,1,0,0,2,0,2,2,0,2],
            [2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2],
            [2,2,4,2,2,0,1,0,0,1,0,2,0,0,0,2],
            [2,0,0,0,0,0,0,0,0,0,0,2,0,1,0,2],
            [2,0,1,0,0,2,2,0,0,2,2,2,0,1,0,2],
            [2,0,1,0,0,0,0,0,0,0,0,0,0,0,0,2],
            [2,0,0,0,0,0,1,0,0,1,0,0,4,2,2,2],
            [2,2,2,0,0,0,0,0,0,0,0,0,0,0,0,2],
            [2,0,0,0,1,0,0,2,2,0,0,1,0,0,0,2],
            [2,0,0,0,1,0,0,0,0,0,0,1,0,0,0,2],
            [2,0,2,0,0,0,0,0,0,0,0,0,0,2,0,2],
            [2,0,2,2,2,0,0,4,4,0,0,0,0,2,0,5],
            [2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2],
            [2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2]
        ],
        enemies: [
            { type: 'gromflomite', x: 7.5, y: 1.5 },
            { type: 'gromflomite', x: 13.5, y: 3.5 },
            { type: 'zigerion',    x: 3.5, y: 7.5 },
            { type: 'gromflomite', x: 8.5, y: 7.5 },
            { type: 'zigerion',    x: 13.5, y: 7.5 },
            { type: 'gromflomite', x: 2.5, y: 11.5 },
            { type: 'zigerion',    x: 8.5, y: 12.5 },
            { type: 'gromflomite', x: 12.5, y: 13.5 }
        ],
        pickups: [
            { type: 'ammo',   x: 5.5, y: 3.5 },
            { type: 'health', x: 1.5, y: 7.5 },
            { type: 'ammo',   x: 8.5, y: 9.5 },
            { type: 'health', x: 14.5, y: 10.5 },
            // Única Semilla Mega del nivel: pegada al zigerion de (3.5, 7.5)
            { type: 'mega',   x: 4.5, y: 8.5 }
        ]
    },
    {
        id: 2,
        name: 'CIUDADELA EN CAOS',
        fullTitle: 'DIMENSIÓN 2: LA CIUDADELA EN CAOS',
        ceilingColor: [10, 22, 24],
        floorColor: [20, 32, 34],
        fogColor: [5, 14, 14],
        start: { x: 1.5, y: 8.5, angle: 0 },
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,1],
            [1,0,4,0,0,0,0,1,0,0,1,0,0,0,0,3,0,1],
            [1,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,1],
            [1,1,0,1,1,1,0,0,3,3,0,0,1,1,0,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,1,0,0,4,0,0,0,0,0,0,4,0,0,1,0,1],
            [1,0,1,0,0,0,0,1,0,0,1,0,0,0,0,1,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,5],
            [1,0,1,0,0,0,0,1,0,0,1,0,0,0,0,1,0,1],
            [1,0,1,0,0,4,0,0,0,0,0,0,4,0,0,1,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,0,1,1,1,0,0,3,3,0,0,1,1,0,1,1,1],
            [1,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,1],
            [1,0,3,0,0,0,0,1,0,0,1,0,0,0,0,4,0,1],
            [1,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ],
        enemies: [
            { type: 'meeseeks',    x: 6.5, y: 8.5 },
            { type: 'gromflomite', x: 9.5, y: 5.5 },
            { type: 'gromflomite', x: 9.5, y: 11.5 },
            { type: 'cronenberg',  x: 8.5, y: 7.5 }, // Presentación del Cronenberg
            { type: 'meeseeks',    x: 3.5, y: 2.5 },
            { type: 'zigerion',    x: 8.5, y: 2.5 },
            { type: 'zigerion',    x: 8.5, y: 14.5 },
            { type: 'meeseeks',    x: 13.5, y: 6.5 },
            { type: 'meeseeks',    x: 13.5, y: 10.5 },
            { type: 'gromflomite', x: 15.5, y: 2.5 },
            { type: 'zigerion',    x: 15.5, y: 14.5 },
            { type: 'gromflomite', x: 15.5, y: 8.5 }
        ],
        pickups: [
            { type: 'ammo',   x: 4.5, y: 8.5 },
            { type: 'health', x: 8.5, y: 8.5 },
            { type: 'mega',   x: 1.5, y: 1.5 },
            { type: 'ammo',   x: 11.5, y: 2.5 },
            { type: 'health', x: 11.5, y: 14.5 },
            { type: 'mega',   x: 16.5, y: 1.5 },
            { type: 'ammo',   x: 16.5, y: 15.5 },
            { type: 'health', x: 1.5, y: 15.5 }
        ]
    },
    {
        id: 3,
        name: 'DIMENSIÓN CRONENBERG',
        fullTitle: 'DIMENSIÓN 3: APOCALIPSIS CRONENBERG',
        ceilingColor: [24, 10, 26],
        floorColor: [30, 20, 26],
        fogColor: [16, 6, 16],
        start: { x: 1.5, y: 1.5, angle: 0.7 },
        map: [
            [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
            [3,0,0,0,0,3,0,0,0,0,0,0,3,0,0,0,0,3],
            [3,0,0,0,0,0,0,3,0,0,3,0,0,0,0,0,0,3],
            [3,0,0,2,0,0,0,0,0,0,0,0,0,0,2,0,0,3],
            [3,0,0,0,0,3,0,0,0,0,0,0,3,0,0,0,0,3],
            [3,3,0,0,3,3,0,0,1,1,0,0,3,3,0,0,3,3],
            [3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,3],
            [3,0,3,0,0,0,0,0,0,0,0,0,0,0,0,3,0,3],
            [3,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,3],
            [3,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,3],
            [3,0,3,0,0,0,0,0,0,0,0,0,0,0,0,3,0,3],
            [3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,3],
            [3,3,0,0,3,3,0,0,1,1,0,0,3,3,0,0,3,3],
            [3,0,0,0,0,3,0,0,0,0,0,0,3,0,0,0,0,3],
            [3,0,0,2,0,0,0,0,0,0,0,0,0,0,2,0,0,3],
            [3,0,0,0,0,0,0,3,0,0,3,0,0,0,0,0,5,3],
            [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3]
        ],
        enemies: [
            { type: 'meeseeks',    x: 6.5, y: 2.5 },
            { type: 'zigerion',    x: 10.5, y: 2.5 },
            { type: 'cronenberg',  x: 8.5, y: 8.5 }, // Cronenberg intermedio
            { type: 'gromflomite', x: 3.5, y: 8.5 },
            { type: 'meeseeks',    x: 14.5, y: 7.5 },
            { type: 'gromflomite', x: 5.5, y: 6.5 },
            // Jefe Final Guardián del portal: 210 x 1,4 = 294 HP en Normal
            { type: 'cronenberg',  x: 14.5, y: 13.5, hpMult: 1.4 },
            { type: 'meeseeks',    x: 3.5, y: 14.5 },
            { type: 'gromflomite', x: 8.5, y: 14.5 },
            { type: 'meeseeks',    x: 14.5, y: 11.5 } // Escolta del guardián
        ],
        pickups: [
            { type: 'ammo',   x: 4.5, y: 1.5 },
            { type: 'health', x: 8.5, y: 1.5 },
            { type: 'ammo',   x: 16.5, y: 1.5 },
            { type: 'health', x: 1.5, y: 8.5 },
            { type: 'mega',   x: 16.5, y: 8.5 },
            { type: 'ammo',   x: 8.5, y: 11.5 },
            { type: 'health', x: 1.5, y: 15.5 },
            { type: 'ammo',   x: 11.5, y: 15.5 },
            { type: 'mega',   x: 8.5, y: 6.5 }
        ]
    }
];

// Configuración de arquetipos de enemigos
export const ENEMY_SPECS = {
    gromflomite: {
        name: 'Gromflomita',
        hp: 65,
        speed: 1.75,
        range: 7.5,
        attackCooldown: 1.55,
        damage: 10,
        score: 150,
        melee: false,
        projSprite: 'proj_green',
        projSpeed: 6.2,
        scale: 0.95
    },
    zigerion: {
        name: 'Zigerion',
        hp: 55,
        speed: 2.55,
        range: 6.5,
        attackCooldown: 1.2,
        damage: 12,
        score: 200,
        melee: false,
        projSprite: 'proj_purple',
        projSpeed: 7.4,
        scale: 0.9
    },
    meeseeks: {
        name: 'Meeseeks Enloquecido',
        hp: 58,     // sobrevive a 2 tiros de láser (48): hace falta un 3º o la escopeta
        speed: 3.45,
        range: 1.05,
        attackCooldown: 0.85,
        damage: 14,
        score: 180,
        melee: true,
        scale: 0.92
    },
    cronenberg: {
        name: 'Mutante Cronenberg',
        hp: 210,
        speed: 1.45,
        range: 8.5,
        attackCooldown: 1.75,
        damage: 20,
        score: 500,
        melee: false,
        projSprite: 'proj_acid',
        projSpeed: 5.8,
        scale: 1.22,
        isBoss: true
    }
};

// Configuración de las 3 Armas de Rick
export const WEAPONS = [
    {
        id: 0,
        name: 'PISTOLA LÁSER',
        ammoType: 'infinite',
        cooldown: 0.22,
        damage: 24,
        pellets: 1,
        spread: 0.015,
        color: '#39ff14',
        beamColor: '#00ffd5'
    },
    {
        id: 1,
        name: 'ESCOPETA M. OSCURA',
        ammoType: 'batteries',
        cooldown: 0.72,
        damage: 20, // x 5 perdigones = 100 a quemarropa
        pellets: 5,
        spread: 0.14,
        color: '#d938ff',
        beamColor: '#c842ff'
    },
    {
        id: 2,
        name: 'CAÑÓN DE PORTAL',
        ammoType: 'portalFluid',
        cooldown: 0.85,
        damage: 85,
        splashRadius: 2.1,
        splashDamage: 45,
        color: '#52ff26',
        beamColor: '#39ff14'
    }
];
