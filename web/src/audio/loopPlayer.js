// Phones play a pre-rendered, high-quality recording of the same groove instead of synthesising it live,
// so the music never drops notes while the 3D scene is busy. The loop is gapless (Web Audio buffer loop).
import { LOOP_SECONDS } from './deepHouse.js';

let fileData = null;
/** Start downloading the track early (before the visitor taps Enter). */
export function prefetchLoop(url) {
  fileData ||= fetch(url).then((r) => { if (!r.ok) throw new Error(`music ${r.status}`); return r.arrayBuffer(); });
  return fileData;
}

export function createLoopPlayer(url) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0.0001; out.connect(ctx.destination);
  let buffer = null, src = null, startedAt = 0;

  const fade = (to, secs) => {
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), t);
    out.gain.exponentialRampToValueAtTime(to, t + secs);
  };

  return {
    /** Must be called from a tap. Resolves to the context state ('running' when audible). */
    async start() {
      const unlock = ctx.createBufferSource(); unlock.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); unlock.connect(ctx.destination); unlock.start(0);
      try { await ctx.resume(); } catch { /* reported below */ }
      if (!src) {
        buffer ||= await ctx.decodeAudioData((await prefetchLoop(url)).slice(0));
        src = ctx.createBufferSource();
        src.buffer = buffer; src.loop = true; src.loopStart = 0; src.loopEnd = Math.min(LOOP_SECONDS, buffer.duration);
        src.connect(out);
        startedAt = ctx.currentTime + 0.05;
        src.start(startedAt);
      }
      fade(1, 2);
      return ctx.state;
    },
    setMuted(m) {
      fade(m ? 0.0001 : 1, m ? 0.6 : 1.5);
      if (m) setTimeout(() => { if (out.gain.value < 0.01) ctx.suspend(); }, 800);
      else ctx.resume();
    },
    stop() { try { src?.stop(); } catch { /* already stopped */ } ctx.close(); },
    /** 0..1 on each kick (every half second, silent in the breakdown at 48-56 s), for the visuals. */
    beat() {
      if (!src || ctx.state !== 'running' || out.gain.value < 0.02) return 0;
      const pos = ((ctx.currentTime - startedAt) % LOOP_SECONDS + LOOP_SECONDS) % LOOP_SECONDS;
      if (pos >= 48 && pos < 56) return 0;
      return Math.exp(-(pos % 0.5) * 9) * Math.min(1, out.gain.value);
    },
  };
}
