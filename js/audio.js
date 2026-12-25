(function () {
  'use strict';
  const G = (window.BonfireGame = window.BonfireGame || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (e) {
        this.ctx = null;
      }
    }

    setMuted(flag) {
      this.muted = !!flag;
    }

    _playTone(opts) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = opts.type || 'triangle';
      osc.frequency.setValueAtTime(opts.freqStart || 220, now);
      if (opts.freqEnd) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), now + (opts.dur || 0.1));
      }
      const vol = opts.vol || 0.14;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + (opts.attack || 0.008));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (opts.dur || 0.12));
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + (opts.dur || 0.12) + 0.02);
    }

    _playNoise(dur, filterFreq, vol) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const bufSize = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.45));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq || 900, now);
      filter.Q.setValueAtTime(1.4, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol || 0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
    }

    step(left) { this._playNoise(.075, left ? 450 : 650, .09); }
    chest() { this._playNoise(.16,760,.22); this.mineOre(); }
    horn() { this._playTone({type:'sawtooth',freqStart:135,freqEnd:183,vol:.075,dur:.88,attack:.16}); }
    charge() { this._playNoise(.55,320,.3); this.wolfHit(); }
    deposit() { this._playNoise(.32,2450,.19); this.mineOre(); }

    chopWood() {
      this._playTone({ type: 'triangle', freqStart: 195, freqEnd: 78, dur: 0.09, vol: 0.18 });
      this._playNoise(0.07, 1300, 0.14);
    }

    mineOre() {
      this._playTone({ type: 'sine', freqStart: 980, freqEnd: 1480, dur: 0.11, vol: 0.12 });
      this._playTone({ type: 'triangle', freqStart: 520, freqEnd: 260, dur: 0.08, vol: 0.1 });
    }

    axeSlash(isCrit) {
      this._playNoise(0.08, isCrit ? 1900 : 1200, isCrit ? 0.18 : 0.12);
      this._playTone({
        type: 'sawtooth',
        freqStart: isCrit ? 340 : 240,
        freqEnd: isCrit ? 90 : 70,
        dur: isCrit ? 0.14 : 0.09,
        vol: isCrit ? 0.16 : 0.11,
      });
    }

    arrowShoot() {
      this._playTone({ type: 'triangle', freqStart: 540, freqEnd: 180, dur: 0.08, vol: 0.08 });
      this._playNoise(0.06, 2200, 0.06);
    }

    wolfHit() {
      this._playTone({ type: 'square', freqStart: 150, freqEnd: 65, dur: 0.08, vol: 0.09 });
    }

    cabinHit() {
      this._playTone({ type: 'sawtooth', freqStart: 120, freqEnd: 48, dur: 0.14, vol: 0.16 });
      this._playNoise(0.11, 450, 0.14);
    }

    upgrade() {
      const notes = [330, 440, 587];
      notes.forEach((f, idx) => {
        setTimeout(() => {
          this._playTone({ type: 'triangle', freqStart: f, freqEnd: f * 1.03, dur: 0.14, vol: 0.13 });
        }, idx * 60);
      });
    }

    cardPick() {
      const notes = [392, 523, 659];
      notes.forEach((f, idx) => {
        setTimeout(() => {
          this._playTone({ type: 'sine', freqStart: f, freqEnd: f * 1.02, dur: 0.18, vol: 0.14 });
        }, idx * 65);
      });
    }

    nightFall() {
      this._playTone({ type: 'sawtooth', freqStart: 185, freqEnd: 110, dur: 0.55, vol: 0.1, attack: 0.08 });
      setTimeout(() => {
        this._playTone({ type: 'triangle', freqStart: 220, freqEnd: 146, dur: 0.45, vol: 0.1, attack: 0.06 });
      }, 180);
    }

    dawnChime() {
      const notes = [392, 494, 587, 784];
      notes.forEach((f, idx) => {
        setTimeout(() => {
          this._playTone({ type: 'sine', freqStart: f, freqEnd: f, dur: 0.28, vol: 0.12 });
        }, idx * 90);
      });
    }

    fireRain() {
      this._playNoise(0.42, 650, 0.22);
      this._playTone({ type: 'sawtooth', freqStart: 320, freqEnd: 85, dur: 0.45, vol: 0.14 });
    }
  }

  G.Audio = new SoundEngine();
})();
