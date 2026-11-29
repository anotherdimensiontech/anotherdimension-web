// An original deep house groove, played live in the browser with the Web Audio API.
// No audio files, no licences: every sound is synthesised here. 120 BPM, A minor,
// Am9 - Fmaj9 - Dm9 - Em7, with a sidechain-style pump on every kick.
// Returns { start, stop, setMuted, beat } where beat() is 0..1, peaking on each kick.

const BPM = 120;
const STEP = 60 / BPM / 4; // a 16th note
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// chord voicings (MIDI) and bass roots, one bar each
const BARS = [
  { chord: [57, 60, 64, 67, 71], pad: [69, 72, 76], root: 33 }, // Am9
  { chord: [53, 57, 60, 64, 67], pad: [65, 69, 72], root: 29 }, // Fmaj9
  { chord: [50, 53, 57, 60, 64], pad: [62, 65, 69], root: 38 }, // Dm9
  { chord: [52, 55, 59, 62, 66], pad: [64, 67, 71], root: 28 }, // Em7(9)
];
// 16-step patterns
const BASS = [[3, 0, 0.2], [6, 0, 0.14], [10, 7, 0.16], [14, 12, 0.12]]; // [step, semitone offset, length]
const STABS_A = [3, 10];
const STABS_B = [6, 13];

export const LOOP_BARS = 32;
export const LOOP_SECONDS = LOOP_BARS * 16 * STEP; // 64 s

export function createDeepHouse({ context } = {}) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = context || new AC();
  const out = ctx.createGain(); out.gain.value = 0;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
  out.connect(comp).connect(ctx.destination);

  // everything except the kick goes through a pump bus
  const pump = ctx.createGain(); pump.connect(out);

  // space: generated reverb + dotted-eighth delay
  const verb = ctx.createConvolver();
  const len = Math.floor(ctx.sampleRate * 3.2);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  verb.buffer = ir;
  const verbOut = ctx.createGain(); verbOut.gain.value = 0.4; verb.connect(verbOut).connect(pump);
  const delay = ctx.createDelay(1); delay.delayTime.value = STEP * 3;
  const fb = ctx.createGain(); fb.gain.value = 0.38;
  const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2200;
  delay.connect(dlp).connect(fb).connect(delay);
  const delayOut = ctx.createGain(); delayOut.gain.value = 0.22; dlp.connect(delayOut).connect(pump);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const kicks = [];

  function env(g, t, a, peak, d, sustain = 0.0001) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + a + d);
  }

  function kick(t, v = 0.9) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    env(g, t, 0.002, v, 0.45);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.5);
    const c = ctx.createBufferSource(), cg = ctx.createGain(), hp = ctx.createBiquadFilter();
    c.buffer = noise; hp.type = 'highpass'; hp.frequency.value = 2500; env(cg, t, 0.001, v * 0.12, 0.012);
    c.connect(hp).connect(cg).connect(out); c.start(t); c.stop(t + 0.03);
    // pump the rest of the mix
    pump.gain.cancelScheduledValues(t);
    pump.gain.setValueAtTime(0.42, t); pump.gain.linearRampToValueAtTime(1, t + 0.26);
    kicks.push(t); if (kicks.length > 16) kicks.shift();
  }

  function hat(t, open, v) {
    const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; hp.type = 'highpass'; hp.frequency.value = open ? 7000 : 9000;
    env(g, t, 0.001, v, open ? 0.16 : 0.035);
    s.connect(hp).connect(g).connect(pump); s.start(t, Math.random() * 0.5); s.stop(t + 0.25);
  }

  function clap(t) {
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.9;
    const g = ctx.createGain(); g.gain.value = 0.0001;
    [0, 0.011, 0.022].forEach((o, i) => {
      g.gain.setValueAtTime(0.0001, t + o);
      g.gain.exponentialRampToValueAtTime(i === 2 ? 0.28 : 0.18, t + o + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + o + (i === 2 ? 0.16 : 0.01));
    });
    const s = ctx.createBufferSource(); s.buffer = noise;
    s.connect(bp).connect(g); g.connect(pump); g.connect(verb);
    s.start(t, Math.random() * 0.5); s.stop(t + 0.25);
  }

  function bass(t, note, dur) {
    const f = midi(note), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 1.5;
    const a = ctx.createOscillator(), b = ctx.createOscillator();
    a.type = 'sine'; b.type = 'triangle'; a.frequency.value = f; b.frequency.value = f; b.detune.value = 4;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.42, t + 0.006);
    g.gain.setValueAtTime(0.42, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    a.connect(lp); b.connect(lp); lp.connect(g).connect(pump);
    a.start(t); b.start(t); a.stop(t + dur + 0.1); b.stop(t + dur + 0.1);
  }

  function stab(t, notes, dur = 0.28) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3;
    lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(650, t + 0.26);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.085, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    lp.connect(g); g.connect(pump); g.connect(verb); g.connect(delay);
    notes.forEach((n) => [-7, 7].forEach((det) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.05);
    }));
  }

  function pad(t, notes, dur) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 1.2);
    g.gain.setValueAtTime(0.09, t + dur - 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.8);
    lp.connect(g); g.connect(pump); g.connect(verb);
    notes.forEach((n, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = midi(n); o.detune.value = (i - 1) * 5;
      o.connect(lp); o.start(t); o.stop(t + dur + 1);
    });
  }

  // ---- sequencer (look-ahead scheduling)
  let step = 0, next = 0, timer = 0, started = false;
  const h = (n) => n + (Math.random() - 0.5) * 0.004; // a little human timing
  function schedule(t, s) {
    const bar = Math.floor(s / 16), b32 = bar % 32, first = bar < 32;
    const st = s % 16;
    const section = first && b32 < 4 ? 'intro' : b32 >= 24 && b32 < 28 ? 'break' : 'full';
    const prog = BARS[bar % 4];
    const kickOn = section === 'full', grooveOn = section === 'full' && (b32 >= 8 || !first);
    if (st === 0) pad(t, prog.pad, STEP * 16);
    if (kickOn && st % 4 === 0) kick(h(t));
    if (st % 4 === 2 && (b32 >= 2 || !first)) hat(h(t), true, section === 'break' ? 0.05 : 0.11);
    if (grooveOn && st % 2 === 1) hat(h(t), false, 0.03 + Math.random() * 0.03);
    if (grooveOn && (st === 4 || st === 12)) clap(h(t));
    if (kickOn) BASS.forEach(([s0, off, len]) => { if (st === s0) bass(h(t), prog.root + off, len); });
    if (grooveOn || section === 'break') (bar % 2 ? STABS_B : STABS_A).forEach((s0) => { if (st === s0) stab(h(t), prog.chord, section === 'break' ? 0.6 : 0.28); });
  }
  function tick() {
    while (next < ctx.currentTime + 0.15) { schedule(next, step); next += STEP; step++; }
  }

  return {
    /** Offline rendering: schedule `steps` 16th notes from `fromStep` at full volume. */
    scheduleOffline(fromStep, steps) {
      out.gain.value = 0.6;
      for (let i = 0; i < steps; i++) schedule(i * STEP + 0.02, fromStep + i);
    },
    /** Must be called from a click or key press. Resolves to the context state ('running' when audible). */
    async start() {
      // unlock: some browsers only open audio for a sound started inside the click itself
      const unlock = ctx.createBufferSource(); unlock.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); unlock.connect(ctx.destination); unlock.start(0);
      try { await ctx.resume(); } catch { /* reported below */ }
      if (!started) { started = true; next = ctx.currentTime + 0.1; timer = setInterval(tick, 25); }
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), ctx.currentTime);
      out.gain.exponentialRampToValueAtTime(0.6, ctx.currentTime + 2);
      return ctx.state;
    },
    setMuted(m) {
      const t = ctx.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), t);
      out.gain.exponentialRampToValueAtTime(m ? 0.0001 : 0.6, t + (m ? 0.6 : 1.5));
      if (m) setTimeout(() => { if (out.gain.value < 0.01) ctx.suspend(); }, 800);
      else ctx.resume();
    },
    stop() { clearInterval(timer); ctx.close(); },
    /** A MediaStream of the mix, for recording previews. */
    stream() { const d = ctx.createMediaStreamDestination(); comp.connect(d); return d.stream; },
    /** 0..1, peaking on each kick, for the visuals. */
    beat() {
      if (ctx.state !== 'running' || out.gain.value < 0.02) return 0;
      const now = ctx.currentTime;
      let lastK = -1;
      for (const k of kicks) if (k <= now) lastK = k;
      return lastK < 0 ? 0 : Math.exp(-(now - lastK) * 9) * Math.min(1, out.gain.value / 0.6);
    },
  };
}

/**
 * Renders one seamless 64-second loop of the groove (the second pass, without the intro).
 * The reverb and delay tail is folded back onto the start, so the loop joins without a gap.
 */
export async function renderLoop(sampleRate = 48000, tail = 5) {
  const total = Math.ceil((LOOP_SECONDS + tail) * sampleRate);
  const ctx = new OfflineAudioContext(2, total, sampleRate);
  createDeepHouse({ context: ctx }).scheduleOffline(LOOP_BARS * 16, LOOP_BARS * 16);
  const buf = await ctx.startRendering();
  const n = Math.round(LOOP_SECONDS * sampleRate);
  const chans = [0, 1].map((c) => {
    const d = buf.getChannelData(c);
    const out = new Float32Array(n);
    out.set(d.subarray(0, n));
    for (let i = n; i < d.length; i++) out[i - n] += d[i];
    return out;
  });
  let peak = 0;
  for (const ch of chans) for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
  const g = peak > 0.89 ? 0.89 / peak : 1; // keep 1 dB of headroom
  if (g !== 1) for (const ch of chans) for (let i = 0; i < ch.length; i++) ch[i] *= g;
  return { sampleRate, seconds: LOOP_SECONDS, left: chans[0], right: chans[1] };
}
