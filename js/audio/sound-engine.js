/* =====================================================================
   1. SISTEMA DE SONIDO SINTETIZADO (WEB AUDIO API - 100% PROCEDURAL)
   ===================================================================== */

export class SoundEngine {
    constructor() {
        this.ctx = null;
        this.sfxEnabled = true;
        this.musicEnabled = true;
        this.musicTimer = null;
        this.stepIndex = 0;
        this.noiseBuffer = null;
        this.lastEnemyHurtTime = 0;
        this.lastHitmarkerTime = 0;
    }

    init() {
        try {
            if (!this.ctx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                this.ctx = new AudioCtx();
                this.createNoiseBuffer();
            }
            if (this.ctx.state === 'suspended') {
                this.ctx.resume();
            }
        } catch (e) {
            console.warn('Web Audio no disponible:', e);
        }
    }

    createNoiseBuffer() {
        const sampleRate = this.ctx.sampleRate;
        const length = sampleRate * 1.0;
        const buffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buffer;
    }

    // [1] Pistola Láser de Rick: disparo láser sci-fi agudo y nítido
    playLaser() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1400, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.14);

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(2100, now);
        osc2.frequency.exponentialRampToValueAtTime(360, now + 0.11);

        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

        osc.connect(gain);
        osc2.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc2.start(now);
        osc.stop(now + 0.16);
        osc2.stop(now + 0.16);
    }

    // [2] Escopeta de Materia Oscura: explosión grave + ruido filtrado contundente
    playShotgun() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;

        // Ruido de detonación
        if (this.noiseBuffer) {
            const noise = this.ctx.createBufferSource();
            noise.buffer = this.noiseBuffer;
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(1900, now);
            filter.frequency.exponentialRampToValueAtTime(160, now + 0.32);

            const nGain = this.ctx.createGain();
            nGain.gain.setValueAtTime(0.45, now);
            nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

            noise.connect(filter);
            filter.connect(nGain);
            nGain.connect(this.ctx.destination);
            noise.start(now);
            noise.stop(now + 0.35);
        }

        // Sub-impacto pesado
        const sub = this.ctx.createOscillator();
        const sGain = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(175, now);
        sub.frequency.exponentialRampToValueAtTime(34, now + 0.25);
        sGain.gain.setValueAtTime(0.48, now);
        sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

        sub.connect(sGain);
        sGain.connect(this.ctx.destination);
        sub.start(now);
        sub.stop(now + 0.29);
    }

    // [3] Cañón de Portal Inestable: pulso sci-fi oscilante con modulación FM
    playPortalCannon() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;

        const carrier = this.ctx.createOscillator();
        const mod = this.ctx.createOscillator();
        const modGain = this.ctx.createGain();
        const outGain = this.ctx.createGain();

        carrier.type = 'sine';
        carrier.frequency.setValueAtTime(360, now);
        carrier.frequency.exponentialRampToValueAtTime(95, now + 0.38);

        mod.type = 'square';
        mod.frequency.setValueAtTime(42, now);
        mod.frequency.linearRampToValueAtTime(18, now + 0.38);
        modGain.gain.setValueAtTime(220, now);

        outGain.gain.setValueAtTime(0.32, now);
        outGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

        mod.connect(modGain);
        modGain.connect(carrier.frequency);
        carrier.connect(outGain);
        outGain.connect(this.ctx.destination);

        carrier.start(now);
        mod.start(now);
        carrier.stop(now + 0.42);
        mod.stop(now + 0.42);
    }

    // Explosión de esfera de portal
    playPortalBlast() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.32);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.35);
    }

    // Hitmarker seco y satisfactorio (con tono agudo doble si el golpe es fuerte)
    playHitmarker(crit = false) {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        // Desduplicar: los perdigones de la escopeta suenan como un solo impacto
        if (now - this.lastHitmarkerTime < 0.06) return;
        this.lastHitmarkerTime = now;

        const freqs = crit ? [2200, 2900] : [1800];
        freqs.forEach((f, i) => {
            const t = now + i * 0.035;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(f, t);
            osc.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.045);
            gain.gain.setValueAtTime(crit ? 0.2 : 0.18, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.055);
        });
    }

    // Confirmación de baja: transitorio breve (40 ms) + sub-golpe a 90 Hz
    playKillConfirm() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;

        if (this.noiseBuffer) {
            const noise = this.ctx.createBufferSource();
            noise.buffer = this.noiseBuffer;
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(2400, now);
            const nGain = this.ctx.createGain();
            nGain.gain.setValueAtTime(0.22, now);
            nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
            noise.connect(filter);
            filter.connect(nGain);
            nGain.connect(this.ctx.destination);
            noise.start(now);
            noise.stop(now + 0.045);
        }

        const sub = this.ctx.createOscillator();
        const sGain = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(90, now);
        sub.frequency.exponentialRampToValueAtTime(45, now + 0.11);
        sGain.gain.setValueAtTime(0.34, now);
        sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        sub.connect(sGain);
        sGain.connect(this.ctx.destination);
        sub.start(now);
        sub.stop(now + 0.13);
    }

    // Chillido alienígena al herir enemigo
    playEnemyHurt() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        // Desduplicar: los 5 perdigones de la escopeta no deben apilar 5 osciladores
        if (now - this.lastEnemyHurtTime < 0.06) return;
        this.lastEnemyHurtTime = now;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        const base = 420 + Math.random() * 240;
        osc.frequency.setValueAtTime(base, now);
        osc.frequency.linearRampToValueAtTime(base * 1.45, now + 0.05);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.14);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.16);
    }

    // Sonido de muerte / derretimiento en baba alienígena
    playEnemyDeath(isBoss = false) {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const dur = isBoss ? 0.55 : 0.32;
        const osc = this.ctx.createOscillator();
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(isBoss ? 260 : 540, now);
        osc.frequency.exponentialRampToValueAtTime(58, now + dur);

        lfo.frequency.setValueAtTime(28, now);
        lfoGain.gain.setValueAtTime(65, now);

        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        lfo.start(now);
        osc.stop(now + dur + 0.02);
        lfo.stop(now + dur + 0.02);
    }

    // Disparo enemigo
    playEnemyShoot() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(680, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.12);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.14);
    }

    // Daño recibido por el jugador (golpe grave + quejido)
    playPlayerHurt() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(62, now + 0.22);
        gain.gain.setValueAtTime(0.32, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.25);
    }

    // Sonido brillante al recoger objetos
    playPickup() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, i) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now + i * 0.045);
            gain.gain.setValueAtTime(0.16, now + i * 0.045);
            gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.12);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now + i * 0.045);
            osc.stop(now + i * 0.045 + 0.13);
        });
    }

    // Cambio de arma
    playWeaponSwitch() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.linearRampToValueAtTime(480, now + 0.06);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.08);
    }

    // Clic seco de error al intentar elegir un arma sin munición
    playEmptyClick() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(70, now + 0.06);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.08);
    }

    // Fanfarria de victoria: acorde ascendente sintetizado (~1,2 s)
    playVictoryFanfare() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const notes = [392.00, 493.88, 587.33, 783.99, 987.77]; // Sol, Si, Re, Sol, Si
        notes.forEach((freq, i) => {
            const last = i === notes.length - 1;
            const t = now + i * 0.13;
            const dur = last ? 0.65 : 0.22;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.2, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + dur + 0.02);
        });
    }

    // Cierre de derrota: descenso grave (~0,9 s)
    playGameOverSting() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const notes = [220.00, 185.00, 146.83, 110.00]; // La, Sol#, Re, La
        notes.forEach((freq, i) => {
            const last = i === notes.length - 1;
            const t = now + i * 0.18;
            const dur = last ? 0.36 : 0.2;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, t);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.82, t + dur);
            gain.gain.setValueAtTime(0.18, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + dur + 0.02);
        });
    }

    // Acento tonal ascendente al subir de escalón el multiplicador del combo
    playComboUp(multiplier = 1.5) {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const step = Math.round((multiplier - 1.0) / 0.5); // 1 (x1.5) ... 4 (x3.0)
        const base = 520 + step * 130;
        [base, base * 1.25].forEach((freq, i) => {
            const t = now + i * 0.05;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.12, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.1);
        });
    }

    // Sonido al abrirse el portal interdimensional
    playPortalOpen() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const freqs = [220, 330, 440, 660];
        freqs.forEach((f, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f * 0.8, now);
            osc.frequency.exponentialRampToValueAtTime(f * 1.5, now + 0.7);
            gain.gain.setValueAtTime(0.09, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now + idx * 0.04);
            osc.stop(now + 0.9);
        });
    }

    // Efecto de vórtice al entrar al portal
    playPortalEnter() {
        if (!this.sfxEnabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(1280, now + 0.65);

        lfo.frequency.setValueAtTime(16, now);
        lfo.frequency.linearRampToValueAtTime(42, now + 0.65);
        lfoGain.gain.setValueAtTime(90, now);

        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        lfo.start(now);
        osc.stop(now + 0.78);
        lfo.stop(now + 0.78);
    }

    // Bucle musical estilo Synthwave / Doom retro (bajo agresivo + arpegio sci-fi + percusión)
    startMusic() {
        if (this.musicTimer) return;
        this.stepIndex = 0;

        // Patrón de 16 pasos estilo Doom E1M1 / Synthwave en Mi menor/frigio
        const bassNotes = [
            82.41, 82.41, 164.81, 82.41, 82.41, 146.83, 82.41, 82.41,
            130.81, 82.41, 82.41, 116.54, 82.41, 82.41, 123.47, 130.81
        ];
        const leadArp = [
            329.63, 0, 392.00, 493.88, 0, 466.16, 392.00, 0,
            329.63, 0, 523.25, 493.88, 392.00, 0, 349.23, 329.63
        ];

        const stepMs = 135; // ~111 BPM en semicorcheas
        this.musicTimer = setInterval(() => {
            if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
            const now = this.ctx.currentTime;
            const step = this.stepIndex % 16;

            // 1. Bajo pulsante agresivo
            const bOsc = this.ctx.createOscillator();
            const bFilter = this.ctx.createBiquadFilter();
            const bGain = this.ctx.createGain();
            bOsc.type = 'sawtooth';
            bOsc.frequency.setValueAtTime(bassNotes[step], now);
            bFilter.type = 'lowpass';
            bFilter.frequency.setValueAtTime(420, now);
            bFilter.frequency.exponentialRampToValueAtTime(140, now + 0.11);
            bGain.gain.setValueAtTime(0.11, now);
            bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
            bOsc.connect(bFilter);
            bFilter.connect(bGain);
            bGain.connect(this.ctx.destination);
            bOsc.start(now);
            bOsc.stop(now + 0.125);

            // 2. Arpegio synth sci-fi cada segundo compás o acento
            if (leadArp[step] > 0 && (Math.floor(this.stepIndex / 16) % 2 === 1 || step % 4 === 0)) {
                const lOsc = this.ctx.createOscillator();
                const lGain = this.ctx.createGain();
                lOsc.type = 'square';
                lOsc.frequency.setValueAtTime(leadArp[step], now);
                lGain.gain.setValueAtTime(0.038, now);
                lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
                lOsc.connect(lGain);
                lGain.connect(this.ctx.destination);
                lOsc.start(now);
                lOsc.stop(now + 0.12);
            }

            // 3. Bombo sintetizado en tiempos fuertes
            if (step % 4 === 0) {
                const kOsc = this.ctx.createOscillator();
                const kGain = this.ctx.createGain();
                kOsc.type = 'sine';
                kOsc.frequency.setValueAtTime(125, now);
                kOsc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
                kGain.gain.setValueAtTime(0.18, now);
                kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
                kOsc.connect(kGain);
                kGain.connect(this.ctx.destination);
                kOsc.start(now);
                kOsc.stop(now + 0.11);
            }

            // 4. Hi-hat metálico en contratiempos
            if (step % 2 === 1 && this.noiseBuffer) {
                const hSrc = this.ctx.createBufferSource();
                hSrc.buffer = this.noiseBuffer;
                const hFilt = this.ctx.createBiquadFilter();
                hFilt.type = 'highpass';
                hFilt.frequency.setValueAtTime(7500, now);
                const hGain = this.ctx.createGain();
                hGain.gain.setValueAtTime(0.025, now);
                hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
                hSrc.connect(hFilt);
                hFilt.connect(hGain);
                hGain.connect(this.ctx.destination);
                hSrc.start(now);
                hSrc.stop(now + 0.04);
            }

            this.stepIndex++;
        }, stepMs);
    }

    stopMusic() {
        if (this.musicTimer) {
            clearInterval(this.musicTimer);
            this.musicTimer = null;
        }
    }
}

export const audio = new SoundEngine();
