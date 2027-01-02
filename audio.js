/* Zero-Day Alpha · 2Advanced-Inspired Web Audio Synth + Tactile UI SFX + Live Spectrum (CSP-safe) */
"use strict";

(() => {
  const m2f = (n) => 440 * Math.pow(2, (n - 69) / 12);

  const TRACKS = {
    // 1. Attractor Horizon (86 BPM, C minor: Cm9 -> Abmaj7 -> Fm9 -> Gsus4)
    attractor: {
      bpm: 86,
      steps: 64,
      sub: [36, 36, 36, 36, 32, 32, 32, 32, 29, 29, 29, 29, 31, 31, 31, 31],
      pads: [
        [48, 55, 62, 63],
        [44, 51, 55, 60],
        [41, 48, 55, 56],
        [43, 50, 55, 60],
      ],
      pings: [
        72, 0, 0, 75, 0, 0, 79, 0, 0, 0, 74, 0, 0, 0, 72, 0,
        75, 0, 0, 72, 0, 0, 67, 0, 0, 0, 79, 0, 0, 0, 75, 0,
        77, 0, 0, 75, 0, 0, 72, 0, 0, 0, 70, 0, 0, 0, 67, 0,
        74, 0, 0, 72, 0, 0, 79, 0, 0, 0, 84, 0, 0, 0, 79, 0,
      ],
      step(s, t, d, eng) {
        if (s % 16 === 0) {
          const pad = this.pads[Math.floor(s / 16)];
          pad.forEach((n) => eng.pad(m2f(n), t, d * 15.8, 0.036));
        }
        if (s % 4 === 0) {
          eng.synth(m2f(this.sub[Math.floor(s / 4)]), t, d * 3.2, "sine", 0.18, 220, 120);
        }
        if (s % 8 === 0) eng.kick(t, 0.16);
        if (s % 4 === 2) eng.hat(t, 0.022, 0.04);
        const p = this.pings[s];
        if (p) {
          eng.synth(m2f(p), t, d * 2.5, "sine", 0.068, 2400, 900, true);
        }
      },
    },

    // 2. Midnight Telemetry (96 BPM, F# minor: F#m9 -> Dmaj7 -> Bm9 -> C#m7)
    telemetry: {
      bpm: 96,
      steps: 64,
      sub: [42, 42, 42, 42, 38, 38, 38, 38, 35, 35, 35, 35, 37, 37, 37, 37],
      pads: [
        [54, 61, 64, 68],
        [50, 57, 61, 66],
        [47, 54, 57, 61],
        [49, 56, 59, 64],
      ],
      pulse: [
        66, 0, 69, 0, 73, 0, 69, 0, 66, 0, 73, 0, 76, 0, 73, 0,
        66, 0, 69, 0, 73, 0, 69, 0, 62, 0, 66, 0, 69, 0, 73, 0,
        62, 0, 66, 0, 69, 0, 66, 0, 71, 0, 69, 0, 66, 0, 61, 0,
        64, 0, 68, 0, 71, 0, 68, 0, 73, 0, 71, 0, 68, 0, 64, 0,
      ],
      step(s, t, d, eng) {
        if (s % 16 === 0) {
          const pad = this.pads[Math.floor(s / 16)];
          pad.forEach((n) => eng.pad(m2f(n), t, d * 15.6, 0.032));
        }
        if (s % 4 === 0) {
          eng.synth(m2f(this.sub[Math.floor(s / 4)]), t, d * 2.8, "sine", 0.16, 200, 110);
        }
        if (s % 8 === 0 || s % 16 === 10) eng.kick(t, 0.14);
        if (s % 2 === 1) eng.hat(t, 0.016, 0.025);
        const pl = this.pulse[s];
        if (pl) {
          eng.synth(m2f(pl), t, d * 1.9, "triangle", 0.052, 1600, 620, true);
        }
      },
    },

    // 3. Obsidian Drift (74 BPM, D minor: Dm9 -> Bbmaj7 -> Gm9 -> Asus4)
    obsidian: {
      bpm: 74,
      steps: 64,
      sub: [38, 38, 38, 38, 34, 34, 34, 34, 31, 31, 31, 31, 33, 33, 33, 33],
      pads: [
        [50, 57, 60, 64],
        [46, 53, 57, 62],
        [43, 50, 53, 57],
        [45, 52, 57, 62],
      ],
      bells: [
        74, 0, 0, 0, 0, 77, 0, 0, 0, 0, 81, 0, 0, 0, 0, 0,
        74, 0, 0, 0, 0, 70, 0, 0, 0, 0, 77, 0, 0, 0, 0, 0,
        72, 0, 0, 0, 0, 74, 0, 0, 0, 0, 79, 0, 0, 0, 0, 0,
        76, 0, 0, 0, 0, 74, 0, 0, 0, 0, 81, 0, 0, 0, 0, 0,
      ],
      step(s, t, d, eng) {
        if (s % 16 === 0) {
          const pad = this.pads[Math.floor(s / 16)];
          pad.forEach((n) => eng.pad(m2f(n), t, d * 16.0, 0.04));
        }
        if (s % 8 === 0) {
          eng.synth(m2f(this.sub[Math.floor(s / 4)]), t, d * 6.5, "sine", 0.17, 180, 95);
        }
        if (s % 16 === 0) eng.kick(t, 0.12);
        const b = this.bells[s];
        if (b) {
          eng.synth(m2f(b), t, d * 3.8, "sine", 0.055, 2100, 750, true);
        }
      },
    },
  };

  class SynthEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.analyser = null;
      this.freqData = null;
      this.delay = null;
      this.noiseBuf = null;
      this.playing = false;
      this.vibe = "attractor";
      this.stepIdx = 0;
      this.nextTime = 0;
      this.timer = null;
      this.lastHover = 0;
    }

    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      this.master.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      // Subtle feedback echo for leads & ambient pings
      this.delay = this.ctx.createDelay(0.6);
      this.delay.delayTime.value = 0.24;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.28;
      const wet = this.ctx.createGain();
      wet.gain.value = 0.24;
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2000;
      this.delay.connect(lp);
      lp.connect(fb);
      fb.connect(this.delay);
      lp.connect(wet);
      wet.connect(this.master);

      // Pre-build short noise buffer for snares, hi-hats, and UI whoosh SFX
      const len = Math.floor(this.ctx.sampleRate * 0.3);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }

    synth(freq, t, dur, type, vol, fStart, fEnd, useDelay = false) {
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      flt.type = "lowpass";
      flt.Q.value = 1.6;
      flt.frequency.setValueAtTime(fStart, t);
      flt.frequency.exponentialRampToValueAtTime(Math.max(60, fEnd), t + dur);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      if (useDelay) g.connect(this.delay);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }

    pad(freq, t, dur, vol) {
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      flt.type = "lowpass";
      flt.frequency.setValueAtTime(980, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + dur * 0.25);
      g.gain.setValueAtTime(vol, t + dur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }

    kick(t, vol) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(135, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.11);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.18);
    }

    snare(t, vol) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.value = 1800;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      src.start(t);
      src.stop(t + 0.14);
    }

    hat(t, vol, dur) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = "highpass";
      flt.frequency.value = 7200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      src.start(t);
      src.stop(t + dur + 0.02);
    }

    // 2Advanced v5 Tactile UI Sound Effects (active only when audio is enabled)
    sfxHover() {
      if (!this.playing || !this.ctx) return;
      const now = performance.now();
      if (now - this.lastHover < 75) return;
      this.lastHover = now;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1480, t);
      osc.frequency.exponentialRampToValueAtTime(2220, t + 0.026);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.04, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.035);
    }

    sfxClick() {
      if (!this.playing || !this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(920, t);
      osc.frequency.exponentialRampToValueAtTime(380, t + 0.042);
      g.gain.setValueAtTime(0.075, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.055);
    }

    sfxSwitch() {
      if (!this.playing || !this.ctx) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.Q.value = 3.2;
      flt.frequency.setValueAtTime(420, t);
      flt.frequency.exponentialRampToValueAtTime(2600, t + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.08, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      src.start(t);
      src.stop(t + 0.19);
    }

    schedule() {
      const tr = TRACKS[this.vibe] || TRACKS.attractor;
      const stepDur = 60 / tr.bpm / 4;
      while (this.nextTime < this.ctx.currentTime + 0.12) {
        tr.step(this.stepIdx % tr.steps, this.nextTime, stepDur, this);
        this.nextTime += stepDur;
        this.stepIdx = (this.stepIdx + 1) % tr.steps;
      }
    }

    play() {
      this.init();
      if (this.ctx.state === "suspended") this.ctx.resume();
      this.playing = true;
      this.stepIdx = 0;
      this.nextTime = this.ctx.currentTime + 0.05;
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(0.45, this.ctx.currentTime, 0.08);
      clearInterval(this.timer);
      this.timer = setInterval(() => this.schedule(), 25);
      this.sfxSwitch();
    }

    stop() {
      this.playing = false;
      clearInterval(this.timer);
      this.timer = null;
      if (this.ctx && this.master) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
      }
    }

    toggle() {
      if (this.playing) this.stop();
      else this.play();
      return this.playing;
    }

    setVibe(v) {
      if (!(v in TRACKS)) return;
      this.vibe = v;
      if (this.playing) {
        this.stepIdx = 0;
        this.nextTime = this.ctx.currentTime + 0.05;
        this.sfxSwitch();
      }
    }
  }

  const engine = new SynthEngine();
  window.CyberAudio = engine;

  document.addEventListener("DOMContentLoaded", () => {
    const btn = document.getElementById("audio-toggle");
    const sel = document.getElementById("audio-vibe");
    const lbl = document.getElementById("audio-label");
    const viz = document.getElementById("audio-viz");
    if (!btn || !sel) return;

    const vctx = viz ? viz.getContext("2d") : null;
    let rafId = null;

    const drawViz = () => {
      if (!vctx || !viz) return;
      const w = viz.width, h = viz.height;
      vctx.clearRect(0, 0, w, h);
      const bars = 8;
      const gap = 2;
      const bw = (w - gap * (bars - 1)) / bars;
      if (engine.playing && engine.analyser) {
        engine.analyser.getByteFrequencyData(engine.freqData);
        for (let i = 0; i < bars; i++) {
          const v = engine.freqData[i * 2] / 255;
          const bh = Math.max(2, Math.round(v * (h - 2)));
          vctx.fillStyle = i % 2 === 0 ? "#38bdf8" : "#34d399";
          vctx.fillRect(i * (bw + gap), h - bh, bw, bh);
        }
        rafId = requestAnimationFrame(drawViz);
      } else {
        for (let i = 0; i < bars; i++) {
          const bh = i === 2 || i === 5 ? 6 : i === 3 || i === 4 ? 9 : 4;
          vctx.fillStyle = "rgba(139, 158, 188, 0.45)";
          vctx.fillRect(i * (bw + gap), h - bh, bw, bh);
        }
      }
    };

    const syncUi = () => {
      btn.setAttribute("aria-pressed", String(engine.playing));
      btn.classList.toggle("active", engine.playing);
      if (lbl) lbl.textContent = engine.playing ? "ON" : "OFF";
      if (rafId) cancelAnimationFrame(rafId);
      drawViz();
    };

    let userMuted = false;

    const tryAutoStart = () => {
      if (userMuted || engine.playing) return;
      try {
        engine.setVibe(sel.value);
        engine.play();
        if (engine.ctx && engine.ctx.state === "running") {
          syncUi();
          return;
        }
        if (engine.ctx) {
          engine.ctx.resume().then(() => {
            if (!userMuted && engine.ctx.state === "running") {
              syncUi();
            }
          }).catch(() => {});
        }
      } catch (_) {}
      // If browser autoplay policy blocked start before gesture, pause cleanly until first click/key
      if (!engine.ctx || engine.ctx.state !== "running") {
        engine.stop();
        syncUi();
      }
    };

    // Unlock immediately on first user interaction anywhere (boot screen click, tab click, keypress)
    const unlockOnGesture = (e) => {
      if (userMuted) return;
      if (e.target && e.target.closest && e.target.closest("#audio-toggle")) return;
      if (!engine.playing) {
        engine.setVibe(sel.value);
        engine.play();
        syncUi();
      } else if (engine.ctx && engine.ctx.state === "suspended") {
        engine.ctx.resume().then(syncUi).catch(() => {});
      }
    };
    window.addEventListener("pointerdown", unlockOnGesture, { once: true, capture: true });
    window.addEventListener("keydown", unlockOnGesture, { once: true, capture: true });

    btn.addEventListener("click", () => {
      engine.setVibe(sel.value);
      const nowPlaying = engine.toggle();
      userMuted = !nowPlaying;
      syncUi();
    });

    sel.addEventListener("change", () => {
      engine.setVibe(sel.value);
    });

    // Wire tactile 2Advanced UI SFX via clean event delegation
    document.addEventListener("pointerenter", (e) => {
      if (e.target && e.target.closest && e.target.closest("button, .bot-card, .team-tile, .bcard, .leg-btn")) {
        engine.sfxHover();
      }
    }, true);

    document.addEventListener("click", (e) => {
      const el = e.target && e.target.closest && e.target.closest("button, select");
      if (!el || el.id === "audio-toggle") return;
      if (el.closest(".season-nav")) engine.sfxSwitch();
      else engine.sfxClick();
    }, true);

    tryAutoStart();
  });
})();
