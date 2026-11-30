/* Per Aspera ad Astra — music and sound effects.
   Everything here is synthesised in code with the Web Audio API: no recordings,
   no samples and no borrowed melodies, so there is nothing to license.
   - Music: an original 16-bar march in D minor (strings, war drums, horns),
     rendered once in the background into a buffer that loops. Playing a
     buffer costs almost nothing, so it does not slow the game down.
   - Sounds: soft, low-passed "old computer" blips, a few audio nodes each. */
(function () {
  "use strict";
  const AC = window.AudioContext || window.webkitAudioContext;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  let ctx = null, out = null, musicBus = null, sfxBus = null;
  let musicBuf = null, rendering = null, src = null;
  const want = { music: false, sound: false };

  function ready() {
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC({ latencyHint: "interactive" });
      out = ctx.createDynamicsCompressor();
      out.threshold.value = -14; out.ratio.value = 3;
      out.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(out);
      sfxBus = ctx.createGain(); sfxBus.gain.value = .55; sfxBus.connect(out);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  // ------------------------------------------------------------------ music
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const BPM = 92, BEAT = 60 / BPM, BAR = 4 * BEAT, BARS = 16, LEN = BAR * BARS;
  // i–VI–III–VII  i–VI–iv–V, two bars each
  const CHORDS = [[38, "m"], [34, "M"], [41, "M"], [36, "M"], [38, "m"], [34, "M"], [43, "m"], [45, "M"]];
  // an original horn tune: [bar, beat, length in beats, MIDI note]
  const TUNE = [
    [4, 0, 1, 65], [4, 1, 2, 72], [4, 3, 1, 69], [5, 0, 4, 65],
    [6, 0, 1, 64], [6, 1, 2, 67], [6, 3, 1, 72], [7, 0, 4, 67],
    [8, 0, 1, 69], [8, 1, .5, 69], [8, 1.5, .5, 74], [8, 2, 1, 72], [8, 3, 1, 69],
    [9, 0, 1.5, 65], [9, 1.5, .5, 67], [9, 2, 2, 69],
    [10, 0, 1, 70], [10, 1, .5, 69], [10, 1.5, .5, 67], [10, 2, 1, 65], [10, 3, 1, 62],
    [11, 0, 1.5, 65], [11, 1.5, .5, 67], [11, 2, 2, 65],
    [12, 0, 1, 67], [12, 1, 1, 70], [12, 2, 1.5, 74], [12, 3.5, .5, 72],
    [13, 0, 1, 70], [13, 1, 1, 69], [13, 2, 2, 67],
    [14, 0, 1, 64], [14, 1, 1, 69], [14, 2, 1.5, 73], [14, 3.5, .5, 76],
    [15, 0, 1, 73], [15, 1, 1, 69], [15, 2, 2, 64]
  ];

  function env(c, g, t, a, hold, r, peak) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(.0001, t + a + hold + r);
  }
  function voice(c, dest, type, freq, t, a, hold, r, peak, cutoff, detune) {
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = type; o.frequency.value = freq; if (detune) o.detune.value = detune;
    f.type = "lowpass"; f.frequency.value = cutoff; f.Q.value = .5;
    env(c, g, t, a, hold, r, peak);
    o.connect(f); f.connect(g); g.connect(dest);
    o.start(t); o.stop(t + a + hold + r + .05);
    return o;
  }
  function noise(c, secs) {
    const b = c.createBuffer(1, Math.ceil(c.sampleRate * secs), c.sampleRate), d = b.getChannelData(0);
    let r = 7;
    for (let i = 0; i < d.length; i++) { r = (r * 16807) % 2147483647; d[i] = r / 1073741823.5 - 1; }
    return b;
  }
  function reverb(c) {
    const len = Math.ceil(c.sampleRate * 2.4), b = c.createBuffer(2, len, c.sampleRate);
    let r = 11;
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) { r = (r * 16807) % 2147483647; d[i] = (r / 1073741823.5 - 1) * Math.pow(1 - i / len, 2.6); }
    }
    const v = c.createConvolver(); v.buffer = b; return v;
  }
  function drum(c, dest, t, vol, nb) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + .32);
    env(c, g, t, .004, .02, .55, vol);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + .7);
    const n = c.createBufferSource(), f = c.createBiquadFilter(), ng = c.createGain();
    n.buffer = nb; f.type = "lowpass"; f.frequency.value = 380;
    env(c, ng, t, .002, .01, .18, vol * .6);
    n.connect(f); f.connect(ng); ng.connect(dest); n.start(t); n.stop(t + .3);
  }
  function snare(c, dest, t, vol, nb) {
    const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = nb; f.type = "bandpass"; f.frequency.value = 1700; f.Q.value = .8;
    env(c, g, t, .002, .01, .12, vol);
    n.connect(f); f.connect(g); g.connect(dest); n.start(t, Math.random() * .5); n.stop(t + .2);
  }

  function compose(c) {
    const mix = c.createGain(); mix.gain.value = .9;
    const wet = c.createGain(); wet.gain.value = .28;
    const rv = reverb(c);
    mix.connect(c.destination); mix.connect(rv); rv.connect(wet); wet.connect(c.destination);
    const nb = noise(c, 1);
    CHORDS.forEach(([root, q], ci) => {
      const t0 = ci * 2 * BAR, third = q === "m" ? 3 : 4;
      // strings: a slow, warm chord
      [root + 24, root + 24 + third, root + 31, root + 36].forEach((m, k) => {
        [-7, 7].forEach((det) => voice(c, mix, "sawtooth", mtof(m), t0, .9, 2 * BAR - 1.6, .9, k === 3 ? .012 : .018, 1300, det));
      });
      // low strings: a driving eighth-note figure
      const fig = [0, 0, 12, 0, 7, 0, 12, 7];
      for (let bar = 0; bar < 2; bar++) for (let i = 0; i < 8; i++) {
        const t = t0 + bar * BAR + i * BEAT / 2;
        voice(c, mix, "sawtooth", mtof(root + 12 + fig[i]), t, .01, .08, .16, i % 2 ? .045 : .07, 850, 0);
      }
    });
    for (let bar = 0; bar < BARS; bar++) {
      const t = bar * BAR, end = bar % 4 === 3;
      drum(c, mix, t, .5, nb); drum(c, mix, t + 1.5 * BEAT, .3, nb); drum(c, mix, t + 2 * BEAT, .42, nb);
      if (end) for (let k = 0; k < 4; k++) drum(c, mix, t + 3 * BEAT + k * BEAT / 4, .2 + k * .07, nb);
      else drum(c, mix, t + 3 * BEAT, .3, nb);
      snare(c, mix, t + BEAT, .05, nb); snare(c, mix, t + 3 * BEAT, .05, nb);
      if (bar >= 8) { snare(c, mix, t + 3.5 * BEAT, .03, nb); snare(c, mix, t + 1.5 * BEAT, .025, nb); }
    }
    // horns: two layers a fifth apart in the louder second half
    TUNE.forEach(([bar, beat, len, m]) => {
      const t = bar * BAR + beat * BEAT, d = len * BEAT, loud = bar >= 8 ? 1 : .7;
      const o = voice(c, mix, "sawtooth", mtof(m), t, .05, Math.max(.05, d - .2), .25, .05 * loud, 1700, 0);
      const lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = 5.2; lg.gain.value = 6; lfo.connect(lg); lg.connect(o.detune);
      lfo.start(t); lfo.stop(t + d + .3);
      voice(c, mix, "square", mtof(m - 12), t, .06, Math.max(.05, d - .2), .25, .016 * loud, 900, 0);
    });
  }
  function renderMusic() {
    if (musicBuf) return Promise.resolve(musicBuf);
    if (rendering) return rendering;
    if (!OAC) return Promise.reject(new Error("no offline audio"));
    const c = new OAC(2, Math.ceil(LEN * 24000), 24000);
    compose(c);
    rendering = c.startRendering().then((b) => { musicBuf = b; return b; });
    return rendering;
  }
  function startMusic() {
    if (!want.music || src || !ready()) return;
    renderMusic().then((b) => {
      if (!want.music || src) return;
      src = ctx.createBufferSource(); src.buffer = b; src.loop = true;
      src.connect(musicBus); src.start();
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setValueAtTime(musicBus.gain.value, ctx.currentTime);
      musicBus.gain.linearRampToValueAtTime(.42, ctx.currentTime + 2);
    }).catch(() => {});
  }
  function stopMusic() {
    if (!src || !ctx) return;
    const s = src; src = null;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(musicBus.gain.value, ctx.currentTime);
    musicBus.gain.linearRampToValueAtTime(0, ctx.currentTime + .6);
    s.stop(ctx.currentTime + .65);
  }

  // ------------------------------------------------------------------ sounds
  // [time offset s, frequency Hz, length s, wave, volume, slide-to Hz]
  const SOUNDS = {
    click: [[0, 880, .045, "triangle", .14]],
    open: [[0, 620, .05, "triangle", .13], [.055, 930, .06, "triangle", .12]],
    close: [[0, 930, .05, "triangle", .11], [.05, 620, .06, "triangle", .1]],
    select: [[0, 740, .04, "sine", .16], [.045, 988, .05, "sine", .12]],
    build: [[0, 440, .06, "triangle", .15], [.07, 554, .06, "triangle", .15], [.14, 659, .09, "triangle", .15]],
    complete: [[0, 523, .08, "square", .07], [.08, 659, .08, "square", .07], [.16, 784, .08, "square", .07], [.24, 1047, .22, "triangle", .14]],
    coin: [[0, 1320, .04, "sine", .07], [.04, 1760, .05, "sine", .05]],
    error: [[0, 233, .09, "triangle", .16], [.1, 196, .14, "triangle", .14]],
    ship: [[0, 330, .25, "triangle", .12, 660]],
    pod: [[0, 300, .6, "sine", .14, 900], [.62, 1175, .08, "triangle", .12], [.7, 1568, .14, "triangle", .1]],
    raid: [[0, 392, .16, "triangle", .15], [.2, 294, .2, "triangle", .15], [.5, 392, .16, "triangle", .12], [.7, 294, .24, "triangle", .12]],
    win: [[0, 392, .1, "triangle", .15], [.1, 523, .1, "triangle", .15], [.2, 659, .1, "triangle", .15], [.3, 784, .3, "triangle", .15]],
    lose: [[0, 392, .14, "triangle", .14], [.15, 330, .14, "triangle", .13], [.3, 262, .3, "triangle", .12]],
    attack: [[0, 110, .5, "sine", .3, 55], [.05, 392, .3, "sawtooth", .05, 196]],
    data: [[0, 784, .03, "sine", .08], [.05, 1175, .03, "sine", .07], [.1, 880, .03, "sine", .07], [.15, 1319, .03, "sine", .06], [.2, 988, .04, "sine", .06]]
  };
  const lastPlayed = {};
  function play(name) {
    if (!want.sound) return;
    const notes = SOUNDS[name];
    if (!notes || !ready()) return;
    const now = ctx.currentTime;
    if (lastPlayed[name] && now - lastPlayed[name] < .08) return;   // never stack the same sound
    lastPlayed[name] = now;
    notes.forEach(([dt, f, len, type, vol, to]) => {
      const t = now + .01 + dt, o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
      lp.type = "lowpass"; lp.frequency.value = 2600;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006);
      g.gain.exponentialRampToValueAtTime(.0001, t + len + .06);
      o.connect(lp); lp.connect(g); g.connect(sfxBus);
      o.start(t); o.stop(t + len + .08);
    });
  }

  // ------------------------------------------------------------------ victory fanfare
  // Played once when the Galactic Core falls: a drum roll, a great D major chord as the
  // screen flashes, then a horn call. The march is in D minor, so the ending turns major.
  let fanNoise = null;
  function scoreFanfare(c, dest, t0, nb) {
    // drum roll, faster and louder until the flash at 5.2 s
    for (let t = 0, step = .42; t < 5.1; t += step, step = Math.max(.07, step * .9)) drum(c, dest, t0 + t, .12 + t * .07, nb);
    // low strings swelling underneath
    [38, 45, 50].forEach((m) => voice(c, dest, "sawtooth", mtof(m), t0 + .5, 4.5, .1, .4, .03, 700, 0));
    // the flash: a huge drum, a cymbal swell, the D major chord
    const hit = t0 + 5.2;
    drum(c, dest, hit, .9, nb); drum(c, dest, hit + .02, .6, nb);
    const n = c.createBufferSource(), hp = c.createBiquadFilter(), ng = c.createGain();
    n.buffer = nb; hp.type = "highpass"; hp.frequency.value = 5000;
    ng.gain.setValueAtTime(0, hit - .6); ng.gain.linearRampToValueAtTime(.07, hit); ng.gain.exponentialRampToValueAtTime(.0001, hit + 2.4);
    n.connect(hp); hp.connect(ng); ng.connect(dest); n.start(hit - .6); n.stop(hit + 2.5);
    [50, 57, 62, 66, 69, 74].forEach((m, i) => [-6, 6].forEach((det) => voice(c, dest, "sawtooth", mtof(m), hit, .04, 1.4, 1.6, i < 2 ? .035 : .028, 2200, det)));
    // the horn call, then the last chord
    const B = .46, call = [[0, 1, 69], [1, .5, 74], [1.5, .5, 78], [2, 2, 81], [4, .5, 79], [4.5, .5, 78], [5, 1, 76], [6, 2.5, 74]];
    const c0 = hit + 1.2;
    call.forEach(([b, len, m]) => {
      voice(c, dest, "sawtooth", mtof(m), c0 + b * B, .05, len * B - .08, .35, .05, 2000, 0);
      voice(c, dest, "square", mtof(m - 12), c0 + b * B, .05, len * B - .08, .35, .015, 1000, 0);
    });
    [0, 2, 4, 6].forEach((b) => drum(c, dest, c0 + b * B, .35, nb));
    const end = c0 + 8.5 * B;
    [38, 50, 57, 62, 66, 69].forEach((m) => [-5, 5].forEach((det) => voice(c, dest, "sawtooth", mtof(m), end, .3, 2.2, 2.4, .022, 1600, det)));
    drum(c, dest, end, .7, nb);
  }
  function fanfare() {
    if (!(want.music || want.sound) || !ready()) return;
    const t0 = ctx.currentTime + .05, bus = ctx.createGain();
    bus.gain.value = .55; bus.connect(out);
    if (src) {   // duck the march underneath
      musicBus.gain.cancelScheduledValues(t0);
      musicBus.gain.setValueAtTime(musicBus.gain.value, t0);
      musicBus.gain.linearRampToValueAtTime(.06, t0 + 1);
      musicBus.gain.setValueAtTime(.06, t0 + 12);
      musicBus.gain.linearRampToValueAtTime(.42, t0 + 15);
    }
    if (!fanNoise) fanNoise = noise(ctx, 2);
    scoreFanfare(ctx, bus, t0, fanNoise);
    setTimeout(() => bus.disconnect(), 16000);
  }

  // browsers only allow sound after a click or key press: unlock on the first one
  const unlock = () => { if (want.music || want.sound) { ready(); if (want.music) startMusic(); } };
  addEventListener("pointerdown", unlock, true);
  addEventListener("keydown", unlock, true);
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {}); else if (want.music || want.sound) ctx.resume().catch(() => {});
  });

  window.AUDIO = {
    play,
    fanfare,
    setMusic(on) { want.music = !!on; if (on) startMusic(); else stopMusic(); },
    setSound(on) { want.sound = !!on; if (on) ready(); },
    available: !!AC,
    render: renderMusic,
    renderFanfare() { const c = new OAC(2, 24000 * 16, 24000); scoreFanfare(c, c.destination, .05, noise(c, 2)); return c.startRendering(); }
  };
})();
