/* audio.js — Web Audio API 레트로 신스 효과음 (외부 오디오 파일 없음) */
(function () {
  'use strict';
  const CR = (window.CR = window.CR || {});
  let ctx = null;
  function ac() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  function on() { return !CR.state || CR.state.settings.sound !== false; }

  function tone(freq, dur, type, vol, delay, slideTo) {
    if (!on()) return;
    const c = ac();
    if (!c) return;
    try {
      const t0 = c.currentTime + (delay || 0);
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.04, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(c.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  function noise(dur, vol, delay) {
    if (!on()) return;
    const c = ac();
    if (!c) return;
    try {
      const t0 = c.currentTime + (delay || 0);
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      const g = c.createGain();
      const f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 1400;
      g.gain.value = vol || 0.05;
      src.buffer = buf; src.connect(f); f.connect(g); g.connect(c.destination);
      src.start(t0);
    } catch (e) {}
  }

  CR.sfx = {
    click() { tone(520, 0.05, 'square', 0.03); },
    open() { tone(440, 0.06, 'triangle', 0.04); tone(660, 0.08, 'triangle', 0.04, 0.05); },
    skill() { tone(380, 0.09, 'sawtooth', 0.035, 0, 680); },
    hit() { noise(0.09, 0.06); tone(180, 0.08, 'square', 0.035, 0, 90); },
    crit() { noise(0.12, 0.08); tone(240, 0.12, 'sawtooth', 0.05, 0, 80); tone(920, 0.08, 'square', 0.03, 0.03, 1400); },
    heal() { tone(520, 0.1, 'sine', 0.05, 0, 780); tone(780, 0.12, 'sine', 0.04, 0.08, 1040); },
    shield() { tone(300, 0.12, 'triangle', 0.05, 0, 420); },
    bossHit() { noise(0.16, 0.07); tone(120, 0.16, 'sawtooth', 0.05, 0, 60); },
    victory() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'square', 0.04, i * 0.09));
    },
    defeat() {
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'triangle', 0.05, i * 0.13));
    },
    fragment() { tone(880, 0.09, 'triangle', 0.04); tone(1175, 0.12, 'triangle', 0.035, 0.07); },
    rare() {
      [659, 784, 988, 1318, 1568].forEach((f, i) => tone(f, 0.2, 'square', 0.045, i * 0.08));
      [523, 659, 784].forEach((f, i) => tone(f, 0.4, 'sine', 0.05, 0.4 + i * 0.05));
      noise(0.3, 0.04, 0.35);
    },
    plate() {
      [523, 659, 784, 1046, 1318, 1568, 2093].forEach((f, i) => tone(f, 0.24, 'square', 0.05, i * 0.075));
      [262, 330, 392, 523].forEach((f, i) => tone(f, 0.9, 'sine', 0.06, 0.55 + i * 0.04));
      noise(0.5, 0.05, 0.5);
    },
    levelup() { [523, 784, 1046].forEach((f, i) => tone(f, 0.14, 'triangle', 0.045, i * 0.08)); },
    craft() { tone(660, 0.08, 'square', 0.04); tone(880, 0.1, 'square', 0.04, 0.07); tone(1320, 0.16, 'square', 0.04, 0.14); }
  };
})();
