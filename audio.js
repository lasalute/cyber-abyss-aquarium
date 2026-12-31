/* ==========================================================================
   AbyssGlow · 纯代码合成深海音效引擎 (audio.js)
   小科普：
   我们没有加载任何外部 mp3 文件，而是直接用浏览器自带的 Web Audio API，
   像一台微型电子合成器一样，实时“算”出水流声、雨声、雷声和发光水母的空灵音符！
   ========================================================================== */

(function (global) {
  "use strict";

  // 五声音阶频率（C 大调 / A 小调），无论怎么随机弹都非常好听、不会跑调
  const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

  class AbyssAudio {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.ambientGain = null;
      this.enabled = false;
      this.currentWeather = "aurora";
      this.ambientNodes = [];
      this.lastEatTime = 0;
      this.lastSwirlTime = 0;
      this.noiseBuffer = null;
    }

    // 浏览器规定必须等用户点击过一次页面后，才能解锁声音引擎
    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.0;
        this.masterGain.connect(this.ctx.destination);

        this.ambientGain = this.ctx.createGain();
        this.ambientGain.gain.value = 0.34;
        this.ambientGain.connect(this.masterGain);

        this.noiseBuffer = this.createNoiseBuffer();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    // 预先生成一段 2 秒钟的柔和白噪音素材（用来合成雨声、海浪和水流声）
    createNoiseBuffer() {
      const length = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        // 简单的棕色/粉红滤波，让噪音听起来像温和的深海而不是刺耳的电视雪花
        data[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = data[i];
        data[i] *= 3.0;
      }
      return buffer;
    }

    setEnabled(nextEnabled) {
      this.enabled = Boolean(nextEnabled);
      if (this.enabled) {
        if (!this.ensureContext()) return false;
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(0.65, now + 0.45);
        this.startAmbient(this.currentWeather);
      } else if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(0.0, now + 0.3);
      }
      return this.enabled;
    }

    setWeather(weather) {
      this.currentWeather = weather;
      if (this.enabled && this.ctx) {
        this.startAmbient(weather);
      }
    }

    stopAmbient() {
      const now = this.ctx ? this.ctx.currentTime : 0;
      for (const node of this.ambientNodes) {
        try {
          if (node.gain) {
            node.gain.gain.cancelScheduledValues(now);
            node.gain.gain.setValueAtTime(node.gain.gain.value, now);
            node.gain.gain.linearRampToValueAtTime(0.0, now + 0.4);
          }
          if (node.stop) {
            node.stop(now + 0.45);
          }
        } catch (_) {
          // 忽略已经停止的节点
        }
      }
      this.ambientNodes = [];
    }

    // 为 4 种天气分别编织一套氛围底噪与和弦
    startAmbient(weather) {
      if (!this.ctx) return;
      this.stopAmbient();
      const now = this.ctx.currentTime;

      const bedGain = this.ctx.createGain();
      bedGain.gain.setValueAtTime(0.0, now);
      bedGain.gain.linearRampToValueAtTime(1.0, now + 1.0);
      bedGain.connect(this.ambientGain);
      this.ambientNodes.push({ gain: bedGain });

      if (weather === "aurora") {
        // 极光：温暖缓慢呼吸的深海五度和弦
        const freqs = [110, 164.81, 246.94];
        freqs.forEach((freq, idx) => {
          const osc = this.ctx.createOscillator();
          const filter = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();
          osc.type = idx === 0 ? "sine" : "triangle";
          osc.frequency.value = freq;
          filter.type = "lowpass";
          filter.frequency.value = idx === 2 ? 420 : 280;
          g.gain.value = idx === 0 ? 0.14 : 0.055;

          const lfo = this.ctx.createOscillator();
          const lfoGain = this.ctx.createGain();
          lfo.frequency.value = 0.08 + idx * 0.03;
          lfoGain.gain.value = idx === 0 ? 0.03 : 0.025;
          lfo.connect(lfoGain);
          lfoGain.connect(g.gain);

          osc.connect(filter);
          filter.connect(g);
          g.connect(bedGain);
          osc.start(now);
          lfo.start(now);
          this.ambientNodes.push(osc, lfo);
        });
      } else if (weather === "storm") {
        // 暴雨：细腻雨声 + 低沉海浪涌动
        const rain = this.ctx.createBufferSource();
        rain.buffer = this.noiseBuffer;
        rain.loop = true;
        const rainFilter = this.ctx.createBiquadFilter();
        rainFilter.type = "bandpass";
        rainFilter.frequency.value = 950;
        rainFilter.Q.value = 0.55;
        const rainGain = this.ctx.createGain();
        rainGain.gain.value = 0.24;
        rain.connect(rainFilter);
        rainFilter.connect(rainGain);
        rainGain.connect(bedGain);
        rain.start(now);
        this.ambientNodes.push(rain);

        const swell = this.ctx.createBufferSource();
        swell.buffer = this.noiseBuffer;
        swell.loop = true;
        const swellFilter = this.ctx.createBiquadFilter();
        swellFilter.type = "lowpass";
        swellFilter.frequency.value = 180;
        const swellGain = this.ctx.createGain();
        swellGain.gain.value = 0.32;
        swell.connect(swellFilter);
        swellFilter.connect(swellGain);
        swellGain.connect(bedGain);
        swell.start(now);
        this.ambientNodes.push(swell);
      } else if (weather === "starfall") {
        // 星河：清澈空灵的泛音长音
        const freqs = [196, 293.66, 392, 587.33];
        freqs.forEach((freq, idx) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "sine";
          osc.frequency.value = freq;
          g.gain.value = idx > 1 ? 0.025 : 0.06;
          osc.connect(g);
          g.connect(bedGain);
          osc.start(now);
          this.ambientNodes.push(osc);
        });
      } else {
        // 午夜：极简冥想级深海低频嗡鸣
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = 65.41;
        g.gain.value = 0.14;
        osc.connect(g);
        g.connect(bedGain);
        osc.start(now);
        this.ambientNodes.push(osc);

        const noise = this.ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        noise.loop = true;
        const nf = this.ctx.createBiquadFilter();
        nf.type = "lowpass";
        nf.frequency.value = 140;
        const ng = this.ctx.createGain();
        ng.gain.value = 0.14;
        noise.connect(nf);
        nf.connect(ng);
        ng.connect(bedGain);
        noise.start(now);
        this.ambientNodes.push(noise);
      }
    }

    // 投喂：清脆的水滴 + 柔和马林巴琴音（越靠上音调越高）
    playFeed(yRatio) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const idx = Math.max(
        0,
        Math.min(PENTATONIC.length - 1, Math.floor((1 - yRatio) * PENTATONIC.length))
      );
      const freq = PENTATONIC[idx];

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * 0.92, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + 0.06);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.24);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.45);
    }

    // 水母吃到食物：轻微的星尘叮咚声（做了防吵闹节流）
    playEat() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      if (now - this.lastEatTime < 0.09) return;
      this.lastEatTime = now;

      const freq = PENTATONIC[4 + Math.floor(Math.random() * 5)] * 1.5;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.38);
    }

    // 召唤新水母：上行的泡泡琶音
    playSpawn() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = [329.63, 440, 587.33];
      notes.forEach((freq, i) => {
        const t = now + i * 0.055;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq * 0.9, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.05, t + 0.16);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    }

    // 搅水：轻柔的水流拂动声
    playSwirl() {
      if (!this.enabled || !this.ctx || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;
      if (now - this.lastSwirlTime < 0.22) return;
      this.lastSwirlTime = now;

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(260, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + 0.14);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.32);
      filter.Q.value = 1.6;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.36);
    }

    // 暴雨闪电时同步响起的远处沉闷雷声
    playThunder() {
      if (!this.enabled || !this.ctx || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(160, now);
      filter.frequency.exponentialRampToValueAtTime(55, now + 2.1);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.5, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 2.4);
    }

    // 完成新手小任务的温暖庆祝音
    playQuestDone() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const chord = [523.25, 659.25, 783.99];
      chord.forEach((freq, i) => {
        const t = now + i * 0.08;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.65);
      });
    }
  }

  global.AbyssAudio = AbyssAudio;
})(window);
