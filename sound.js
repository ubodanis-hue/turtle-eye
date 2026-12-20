// 거북이 눈운동 — 배경음악과 효과음 (Web Audio로 직접 만들어 내려받을 파일이 없음)
(() => {
  let ac = null, meter = null, silentEl = null, master, musicBus, sfxBus, padLP, echoIn, noiseBuf;
  let musicOn = true, sfxOn = true, playing = false, ducked = false;
  let timer = null, nextT = 0, step = 0;
  try {
    const v = JSON.parse(localStorage.getItem('turtleSound') || '{}');
    if (v.m === false) musicOn = false;
    if (v.s === false) sfxOn = false;
  } catch (e) {}
  const save = () => { try { localStorage.setItem('turtleSound', JSON.stringify({ m: musicOn, s: sfxOn })) } catch (e) {} };

  const BPM = 80, EIGHTH = 60 / BPM / 2, BAR = EIGHTH * 8;
  const mtof = m => 440 * 2 ** ((m - 69) / 12);
  // A minor pentatonic, chords Am – F – C – G
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  const BASS = [45, 41, 48, 43];
  const PENTA = [69, 72, 74, 76, 79, 81, 84];

  function init() {
    if (ac) { ac.resume?.(); return }
    try { ac = new (window.AudioContext || window.webkitAudioContext)() } catch (e) { return }
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4; comp.attack.value = .005; comp.release.value = .2;
    master = ac.createGain(); master.gain.value = 1.6; master.connect(comp); comp.connect(ac.destination);
    meter = ac.createAnalyser(); meter.fftSize = 1024; comp.connect(meter);
    // soft echo, like sound under water
    echoIn = ac.createGain();
    const dl = ac.createDelay(1), fb = ac.createGain(), lp = ac.createBiquadFilter(), wet = ac.createGain();
    dl.delayTime.value = EIGHTH * 3; fb.gain.value = .32; lp.type = 'lowpass'; lp.frequency.value = 1600; wet.gain.value = .45;
    echoIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = 0; musicBus.connect(master); musicBus.connect(echoIn);
    sfxBus = ac.createGain(); sfxBus.gain.value = sfxOn ? 1.3 : 0; sfxBus.connect(master);
    padLP = ac.createBiquadFilter(); padLP.type = 'lowpass'; padLP.frequency.value = 900; padLP.connect(musicBus);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // ocean swell: filtered noise that rises and falls slowly
    const sea = ac.createBufferSource(), seaLP = ac.createBiquadFilter(), seaG = ac.createGain(), lfo = ac.createOscillator(), lfoG = ac.createGain();
    sea.buffer = noiseBuf; sea.loop = true; seaLP.type = 'lowpass'; seaLP.frequency.value = 380;
    seaG.gain.value = .05; lfo.frequency.value = .09; lfoG.gain.value = .04;
    lfo.connect(lfoG); lfoG.connect(seaG.gain); sea.connect(seaLP); seaLP.connect(seaG); seaG.connect(musicBus);
    sea.start(); lfo.start();
    ac.resume?.();
    applyMusic();
  }

  function tone(f, t, dur, type, vol, dest, attack = .006, f2) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .05);
  }
  function noise(t, dur, vol, type, f1, f2, dest = sfxBus) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = type; f.Q.value = 1.2;
    f.frequency.setValueAtTime(f1, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + .05);
  }

  // ---------- music ----------
  function schedule() {
    while (nextT < ac.currentTime + .25) {
      const bar = Math.floor(step / 8) % 4, e = step % 8, t = nextT;
      if (e === 0) for (const m of CHORDS[bar]) tone(mtof(m), t, BAR * 1.1, 'triangle', .045, padLP, .7);
      if (e === 0 || e === 4) tone(mtof(BASS[bar]), t, BAR * .45, 'sine', .13, musicBus, .02);
      if (Math.random() < (e % 2 ? .45 : .75)) { // marimba-like notes near the chord
        const n = PENTA[Math.floor(Math.random() * PENTA.length)];
        tone(mtof(n), t, .55, 'sine', .055, musicBus, .004);
        tone(mtof(n) * 4, t, .12, 'sine', .012, musicBus, .002);
      }
      if (Math.random() < .06) { const b = t + Math.random() * EIGHTH; tone(500 + Math.random() * 500, b, .08, 'sine', .025, musicBus, .003, 1400) }
      step++; nextT += EIGHTH;
    }
  }
  function applyMusic() {
    if (!ac) return;
    const want = musicOn && playing ? (ducked ? .25 : .8) : 0;
    musicBus.gain.setTargetAtTime(want, ac.currentTime, .4);
    if (want && !timer) { nextT = ac.currentTime + .1; timer = setInterval(schedule, 60) }
    if (!want && timer) setTimeout(() => { if (!(musicOn && playing)) { clearInterval(timer); timer = null } }, 1500);
  }

  // ---------- effects ----------
  const FX = {
    tick: t => tone(880, t, .06, 'sine', .08, sfxBus),
    calib: t => { tone(660, t, .12, 'sine', .12, sfxBus); tone(990, t + .07, .14, 'sine', .08, sfxBus) },
    bell: t => { tone(1046, t, .9, 'sine', .18, sfxBus); tone(2093, t, .4, 'sine', .05, sfxBus) },
    start: t => [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * .09, .35, 'triangle', .1, sfxBus)),
    move: t => tone(520, t, .07, 'sine', .05, sfxBus, .003, 700),
    turnSet: t => { noise(t, .28, .22, 'bandpass', 500, 2200); tone(700, t, .1, 'sine', .07, sfxBus) },
    turnBad: t => tone(300, t, .15, 'square', .05, sfxBus, .003, 220),
    turn: t => { noise(t, .35, .18, 'bandpass', 1800, 400); tone(784, t, .15, 'triangle', .08, sfxBus); tone(1175, t + .06, .2, 'triangle', .06, sfxBus) },
    jump: t => { tone(260, t, .35, 'triangle', .14, sfxBus, .004, 720); noise(t, .3, .16, 'highpass', 1500, 4000) },
    clear: t => { tone(988, t, .12, 'sine', .07, sfxBus); tone(1319, t + .08, .16, 'sine', .07, sfxBus) },
    hit: t => { tone(140, t, .4, 'sine', .38, sfxBus, .004, 45); noise(t, .25, .3, 'lowpass', 900, 200) },
    pearl: t => [1319, 1568, 2093].forEach((f, i) => { tone(f, t + i * .07, .5, 'sine', .1, sfxBus); tone(f * 2, t + i * .07, .2, 'sine', .02, sfxBus) }),
    breathe: t => { for (let i = 0; i < 7; i++) tone(380 + Math.random() * 420, t + i * .06 + Math.random() * .03, .09, 'sine', .07, sfxBus, .003, 1300) },
    lowAir: t => { tone(880, t, .12, 'triangle', .07, sfxBus); tone(880, t + .2, .12, 'triangle', .07, sfxBus) },
    win: t => [523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, t + i * .13, .4, 'triangle', .11, sfxBus)),
    lose: t => [392, 330, 262, 196].forEach((f, i) => tone(f, t + i * .18, .45, 'triangle', .1, sfxBus)),
  };

  function silentUrl() { // half a second of silence as a WAV file
    const sr = 8000, n = 4000, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
    const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)) };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true);
    v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  function unlock() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback' } catch (e) {}
    init();
    if (ac && ac.state !== 'running') ac.resume?.().catch(() => {});
    // a playing <audio> element puts iOS in media mode, so sound is heard even with the ringer switch on silent
    if (!silentEl) {
      try {
        silentEl = new Audio(silentUrl()); silentEl.loop = true; silentEl.setAttribute('playsinline', '');
        const p = silentEl.play(); if (p) p.catch(() => { silentEl = null });
      } catch (e) { silentEl = null }
    }
  }
  for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(ev, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ac) ac.resume?.().catch(() => {}) });

  window.Snd = {
    init: unlock, unlock,
    running() { return !!ac && ac.state === 'running' },
    level() { if (!meter) return 0; const a = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(a); let m = 0; for (const x of a) m = Math.max(m, Math.abs(x)); return m },
    sfx(name) { if (!ac || !sfxOn || !FX[name]) return; try { FX[name](ac.currentTime + .01) } catch (e) {} },
    play(on) { playing = on; applyMusic() },
    duck(on) { ducked = on; applyMusic() },
    setMusic(on) { musicOn = on; save(); applyMusic() },
    setSfx(on) { sfxOn = on; save(); if (sfxBus) sfxBus.gain.value = on ? 1.3 : 0 },
    get music() { return musicOn }, get effects() { return sfxOn },
  };
})();
