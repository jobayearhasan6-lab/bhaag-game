/* =========================================================
   BHAAG! — The Great Sweet Escape অডিও ও হ্যাপটিক ইঞ্জিন (ধাপ ৬)
   ১০০% অফলাইন ওয়েব-অডিও সিন্থেসাইজার • ফানি কার্টুন SFX • ডাইনামিক BGM • হ্যাপটিকস
   ========================================================= */

(function (global) {
  'use strict';

  const BhaagAudio = {
    ctx: null,
    masterGain: null,
    sfxGain: null,
    bgmGain: null,
    noiseBuffer: null,

    enabled: true,
    unlocked: false,

    // ব্যাকগ্রাউন্ড মিউজিক সিকোয়েন্সার স্টেট
    bgmMode: 'off', // 'off' | 'stealth' | 'chase'
    bgmPaused: false,
    bgmTimer: null,
    bgmStep: 0,

    // ভবিষ্যতে নিজের বাংলা কমেডি ভয়েস ক্লিপ বসানোর স্লট
    VOICE_CLIPS: {
      spotted: null,
      prankSlip: null,
      prankChili: null,
      win: null,
      caught: null
    },

    /* =========================================================
       ১. ইনিশিয়ালাইজেশন ও অডিও কনটেক্সট আনলক
       ========================================================= */
    init: function (enabled) {
      this.enabled = enabled !== false;
    },

    isEnabled: function () {
      return this.enabled;
    },

    unlock: function () {
      if (!this.enabled) return false;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return false;

      try {
        if (!this.ctx) {
          this.ctx = new AudioCtx();

          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = 0.85;
          this.masterGain.connect(this.ctx.destination);

          this.sfxGain = this.ctx.createGain();
          this.sfxGain.gain.value = 0.9;
          this.sfxGain.connect(this.masterGain);

          this.bgmGain = this.ctx.createGain();
          this.bgmGain.gain.value = 0.28;
          this.bgmGain.connect(this.masterGain);

          this.noiseBuffer = this._createNoiseBuffer(this.ctx, 0.8);
        }

        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(function () {});
        }
        this.unlocked = true;

        // যদি আগেই BGM চালু করার কথা থাকে, আনলক হওয়ার সাথে সাথে শুরু করো
        if (this.bgmMode !== 'off' && !this.bgmPaused && !this.bgmTimer) {
          this._scheduleBgmLoop();
        }
        return true;
      } catch (_) {
        return false;
      }
    },

    setEnabled: function (flag) {
      this.enabled = Boolean(flag);
      if (!this.enabled) {
        this._clearBgmTimer();
        if (this.ctx && this.masterGain) {
          try {
            this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
          } catch (_) {}
        }
      } else {
        this.unlock();
        if (this.ctx && this.masterGain) {
          try {
            this.masterGain.gain.setTargetAtTime(0.85, this.ctx.currentTime, 0.04);
          } catch (_) {}
        }
        if (this.bgmMode !== 'off' && !this.bgmPaused) {
          this._scheduleBgmLoop();
        }
      }
    },

    /* =========================================================
       ২. হ্যাপটিক ভাইব্রেশন (মোবাইল ট্যাকটাইল ফিল)
       ========================================================= */
    vibrate: function (pattern) {
      if (!this.enabled) return;
      try {
        if (global.navigator && typeof global.navigator.vibrate === 'function') {
          global.navigator.vibrate(pattern);
        }
      } catch (_) {}
    },

    /* =========================================================
       ৩. ভবিষ্যতের বাংলা ভয়েস ক্লিপ হুক
       ========================================================= */
    playVoiceClip: function (key) {
      if (!this.enabled) return false;
      const url = this.VOICE_CLIPS && this.VOICE_CLIPS[key];
      if (!url || typeof Audio === 'undefined') return false;
      try {
        const audio = new Audio(url);
        audio.volume = 0.9;
        audio.play().catch(function () {});
        return true;
      } catch (_) {
        return false;
      }
    },

    /* =========================================================
       ৪. কার্টুন সাউন্ড ইফেক্টস (SFX)
       ========================================================= */
    playTap: function () {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      this._tone('triangle', 460, 740, t, 0.055, 0.14);
    },

    playError: function () {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      this._tone('sawtooth', 190, 125, t, 0.11, 0.14);
      this._tone('sawtooth', 150, 100, t + 0.08, 0.12, 0.12);
      this.vibrate(25);
    },

    playBuy: function () {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      this._tone('triangle', 660, 660, t, 0.08, 0.16);
      this._tone('triangle', 988, 1046, t + 0.07, 0.14, 0.2);
      this._tone('sine', 1318, 1568, t + 0.14, 0.22, 0.16);
      this.vibrate([18, 30, 22]);
    },

    playFootstep: function (sneaky) {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      if (sneaky) {
        this._tone('sine', 240 + Math.random() * 45, 130, t, 0.04, 0.06);
      } else {
        this._noise(t, 0.035, 0.065, 900);
        this._tone('triangle', 150 + Math.random() * 30, 85, t, 0.045, 0.07);
      }
    },

    playHide: function (entering) {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      if (entering) {
        this._tone('sine', 420, 190, t, 0.11, 0.14);
        this._noise(t, 0.08, 0.07, 1100);
      } else {
        this._tone('sine', 210, 460, t, 0.1, 0.12);
      }
      this.vibrate(14);
    },

    playGrab: function (riskLevel) {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      const notes =
        riskLevel >= 3
          ? [587.3, 784.0, 987.8, 1174.7, 1568.0]
          : riskLevel === 2
            ? [523.3, 659.3, 784.0, 1046.5]
            : [523.3, 659.3, 880.0];

      for (let i = 0; i < notes.length; i++) {
        this._tone('triangle', notes[i], notes[i] * 1.03, t + i * 0.055, 0.15, 0.18);
      }
      this.vibrate(riskLevel >= 3 ? [25, 35, 45] : [20, 25, 25]);
    },

    playAlert: function () {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      // কার্টুন "?" স্প্রিং বোয়িং
      this._tone('triangle', 320, 620, t, 0.13, 0.16);
      this._tone('sine', 620, 540, t + 0.11, 0.09, 0.12);
    },

    playSpotted: function () {
      if (!this._ready()) return;
      this.playVoiceClip('spotted');
      const t = this.ctx.currentTime;
      // নাটকীয় অ্যালার্ম স্টিং ("ধর ধর!")
      this._tone('sawtooth', 440, 880, t, 0.14, 0.22);
      this._tone('square', 659.3, 987.8, t + 0.1, 0.18, 0.18);
      this._tone('sawtooth', 587.3, 880, t + 0.22, 0.24, 0.2);
      this.vibrate([45, 40, 75]);
    },

    playJump: function (isDouble) {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      const startF = isDouble ? 360 : 230;
      const endF = isDouble ? 790 : 560;
      this._tone('sine', startF, endF, t, 0.14, 0.18);
      this._tone('triangle', startF * 1.15, endF * 1.1, t + 0.02, 0.1, 0.09);
      this.vibrate(12);
    },

    playSlide: function () {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      this._noise(t, 0.18, 0.14, 1450);
      this._tone('sine', 280, 120, t, 0.16, 0.1);
      this.vibrate(10);
    },

    playDash: function () {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      this._noise(t, 0.22, 0.18, 2200);
      this._tone('sawtooth', 260, 780, t, 0.18, 0.14);
      this._tone('triangle', 520, 1120, t + 0.05, 0.16, 0.12);
      this.vibrate([18, 22, 24]);
    },

    playCoin: function (combo) {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      const lift = Math.min(260, Math.max(0, ((combo || 1) - 1) * 45));
      this._tone('sine', 980 + lift, 1320 + lift, t, 0.075, 0.15);
      this._tone('triangle', 1320 + lift, 1580 + lift, t + 0.055, 0.09, 0.11);
    },

    playPrankDrop: function () {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      this._tone('sine', 520, 260, t, 0.09, 0.16);
      this._tone('triangle', 290, 420, t + 0.06, 0.07, 0.12);
      this.vibrate(16);
    },

    playPrankSlip: function (combo) {
      if (!this._ready()) return;
      this.playVoiceClip('prankSlip');
      const t = this.ctx.currentTime;
      // ক্লাসিক কার্টুন স্লাইড-হুইসেল + ধপাস আছাড়!
      this._tone('sine', 420, 1380, t, 0.14, 0.22);
      this._tone('sine', 1380, 290, t + 0.14, 0.18, 0.22);
      this._tone('triangle', 150, 48, t + 0.28, 0.18, 0.28);
      this._noise(t + 0.28, 0.12, 0.2, 650);

      // কম্বো স্পার্কল
      if ((combo || 1) >= 2) {
        this._tone('triangle', 880, 1320, t + 0.32, 0.14, 0.14);
      }
      this.vibrate([30, 35, 55]);
    },

    playChiliPoof: function () {
      if (!this._ready()) return;
      this.playVoiceClip('prankChili');
      const t = this.ctx.currentTime;
      // মরিচ ধোঁয়া POOF! + কার্টুন হ্যাঁচো
      this._noise(t, 0.26, 0.24, 1600);
      this._tone('sawtooth', 190, 62, t, 0.2, 0.2);
      this._tone('triangle', 740, 310, t + 0.14, 0.15, 0.16);
      this.vibrate([35, 25, 45]);
    },

    playDogBark: function () {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      // মজার ২-বার ঘেউ ঘেউ
      this._tone('sawtooth', 420, 220, t, 0.085, 0.14);
      this._tone('sawtooth', 460, 240, t + 0.12, 0.095, 0.14);
    },

    playStumble: function () {
      if (!this._ready()) return;
      const t = this.ctx.currentTime;
      this._noise(t, 0.12, 0.18, 720);
      this._tone('sawtooth', 220, 95, t, 0.14, 0.2);
      this.vibrate([35, 25, 35]);
    },

    playCaught: function () {
      if (!this._ready()) return;
      this.playVoiceClip('caught');
      const t = this.ctx.currentTime;
      // ঝাঁটার বাড়ি + কমেডি ওয়াহ-ওয়াহ-ওয়াআআহ
      this._noise(t, 0.11, 0.24, 1200);
      this._tone('triangle', 170, 55, t, 0.13, 0.26);
      const wah = [392, 370, 349, 311];
      for (let i = 0; i < wah.length; i++) {
        const dur = i === wah.length - 1 ? 0.36 : 0.15;
        this._tone('sawtooth', wah[i], i === wah.length - 1 ? wah[i] * 0.88 : wah[i] * 0.97, t + 0.16 + i * 0.16, dur, 0.15);
      }
      this.vibrate([70, 45, 110]);
    },

    playWin: function () {
      if (!this._ready()) return;
      this.playVoiceClip('win');
      const t = this.ctx.currentTime;
      // বিজয়ের ফ্যানফেয়ার
      const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      const times = [0, 0.09, 0.18, 0.28, 0.42];
      const durs = [0.12, 0.12, 0.14, 0.2, 0.42];
      for (let i = 0; i < fanfare.length; i++) {
        this._tone('triangle', fanfare[i], fanfare[i], t + times[i], durs[i], 0.2);
        this._tone('sine', fanfare[i] * 0.5, fanfare[i] * 0.5, t + times[i], durs[i], 0.1);
      }
      this.vibrate([25, 35, 25, 35, 65]);
    },

    /* =========================================================
       ৫. হালকা প্রোসিডিউরাল ব্যাকগ্রাউন্ড মিউজিক (স্নিক ও চেজ)
       ========================================================= */
    startMusic: function (mode) {
      const target = mode === 'stealth' || mode === 'chase' ? mode : 'off';
      if (target === 'off') {
        this.stopMusic();
        return;
      }
      if (this.bgmMode === target && this.bgmTimer && !this.bgmPaused) return;

      this.bgmMode = target;
      this.bgmPaused = false;
      this.bgmStep = 0;
      this._clearBgmTimer();

      if (this.enabled && this.unlocked) {
        this._scheduleBgmLoop();
      }
    },

    stopMusic: function () {
      this.bgmMode = 'off';
      this.bgmPaused = false;
      this._clearBgmTimer();
    },

    setMusicPaused: function (paused) {
      this.bgmPaused = Boolean(paused);
      if (this.bgmPaused) {
        this._clearBgmTimer();
      } else if (this.bgmMode !== 'off' && this.enabled && this.unlocked && !this.bgmTimer) {
        this._scheduleBgmLoop();
      }
    },

    _clearBgmTimer: function () {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    },

    _scheduleBgmLoop: function () {
      this._clearBgmTimer();
      if (!this.enabled || !this.unlocked || this.bgmPaused || this.bgmMode === 'off') return;

      const self = this;
      const intervalMs = this.bgmMode === 'chase' ? 148 : 265;
      this._playBgmStep();
      this.bgmTimer = setInterval(function () {
        self._playBgmStep();
      }, intervalMs);
    },

    _playBgmStep: function () {
      if (!this._ready() || this.bgmPaused || this.bgmMode === 'off') return;
      const t = this.ctx.currentTime;
      const step = this.bgmStep++;

      if (this.bgmMode === 'stealth') {
        // মজার টিপ-টো স্নিকিং পিজিক্যাটো বেস (কার্টুন চোর ভাইব)
        const bass = [196, 0, 233.1, 0, 261.6, 233.1, 196, 0, 174.6, 0, 196, 0, 293.7, 0, 261.6, 0];
        const note = bass[step % bass.length];
        if (note > 0) {
          this._bgmTone('triangle', note, t, 0.13, 0.24);
        }
        if (step % 4 === 2) {
          this._bgmClick(t, 0.08);
        }
      } else if (this.bgmMode === 'chase') {
        // দেশীয় ঢোল-বিট ও প্রাণবন্ত চেজ মেলোডি!
        const lead = [392, 440, 523.3, 587.3, 659.3, 587.3, 523.3, 440, 392, 523.3, 659.3, 784, 659.3, 587.3, 523.3, 440];
        const bass = [130.8, 0, 196, 0, 146.8, 0, 196, 130.8];

        const mNote = lead[step % lead.length];
        const bNote = bass[step % bass.length];

        if (step % 2 === 0) {
          this._bgmTone('triangle', mNote, t, 0.11, 0.16);
        } else if (step % 4 === 3) {
          this._bgmTone('sine', mNote * 1.25, t, 0.08, 0.09);
        }

        if (bNote > 0) {
          this._bgmTone('sine', bNote, t, 0.12, 0.28);
        }

        // ঢোলের তাল (Dhol-inspired pulse)
        if (step % 4 === 0) {
          this._bgmDrum(t, 128, 56, 0.28);
        } else if (step % 4 === 2) {
          this._bgmDrum(t, 210, 115, 0.18);
        } else {
          this._bgmClick(t, 0.07);
        }
      }
    },

    /* =========================================================
       ৬. অভ্যন্তরীণ সিন্থেসিস হেল্পার
       ========================================================= */
    _ready: function () {
      if (!this.enabled) return false;
      if (!this.unlocked) this.unlock();
      return Boolean(this.unlocked && this.ctx && this.ctx.state !== 'closed');
    },

    _tone: function (type, freqStart, freqEnd, startTime, duration, volume) {
      try {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
        if (freqEnd !== freqStart) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
        }
        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(volume || 0.15, startTime + Math.min(0.015, duration * 0.2));
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.02);
      } catch (_) {}
    },

    _noise: function (startTime, duration, volume, cutoffHz) {
      if (!this.noiseBuffer) return;
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(cutoffHz || 1200, startTime);
        filter.Q.value = 1.2;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(volume || 0.15, startTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        src.start(startTime);
        src.stop(startTime + duration + 0.02);
      } catch (_) {}
    },

    _bgmTone: function (type, freq, startTime, duration, volume) {
      try {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, startTime);
        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
        osc.connect(gain);
        gain.connect(this.bgmGain);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.02);
      } catch (_) {}
    },

    _bgmDrum: function (startTime, fStart, fEnd, volume) {
      try {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(fStart, startTime);
        osc.frequency.exponentialRampToValueAtTime(fEnd, startTime + 0.09);
        gain.gain.setValueAtTime(volume, startTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.11);
        osc.connect(gain);
        gain.connect(this.bgmGain);
        osc.start(startTime);
        osc.stop(startTime + 0.12);
      } catch (_) {}
    },

    _bgmClick: function (startTime, volume) {
      if (!this.noiseBuffer) return;
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 3200;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(volume, startTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.03);
        src.connect(hp);
        hp.connect(gain);
        gain.connect(this.bgmGain);
        src.start(startTime);
        src.stop(startTime + 0.04);
      } catch (_) {}
    },

    _createNoiseBuffer: function (ctx, seconds) {
      const length = Math.floor(ctx.sampleRate * seconds);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }
  };

  global.BhaagAudio = BhaagAudio;
})(window);
