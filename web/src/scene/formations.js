// Formations: every chapter of the site is a shape the same cubes assemble into.
// Each builder fills target positions and sizes for all N cubes; cubes a shape doesn't need become dust.

export const FORMS = ['hero', 'nebula', 'drift', 'seven', 'portals', 'glass', 'led', 'eq', 'ribbon', 'trio', 'star'];

// Per-formation shader modes. A: led, eq, highlight groups (k), spin. B: hero idle, dim, glow, 0.
export const MODES = {
  hero: [[0, 0, 0, 0], [1, 0, 1, 0]],
  nebula: [[0, 0, 0, 1], [0, 0.62, 0.8, 0]],
  drift: [[0, 0, 0, 1], [0, 0.6, 0.8, 0]],
  seven: [[0, 0, 7, 1], [0, 0, 1.1, 0]],
  portals: [[0, 0, 3, 1], [0, 0, 1.2, 0]],
  glass: [[0, 0, 0, 1], [0, 0, 1.1, 0]],
  led: [[1, 0, 0, 0], [0, 0, 0.85, 0]],
  eq: [[0, 1, 0, 0], [0, 0.35, 1.0, 0]],
  ribbon: [[0, 0, 4, 0], [0, 0.5, 1.0, 0]],
  trio: [[0, 0, 3, 1], [0, 0, 1.1, 0]],
  star: [[0, 0, 0, 1], [0, 0, 1.3, 0]],
};

// Colour grade per formation: rgb + amount.
export const TINTS = {
  hero: [0, 0, 0, 0],
  nebula: [0.6, 0.8, 1, 0.25],
  drift: [0.5, 0.6, 0.8, 0.4],
  seven: [0.55, 0.8, 1, 0.2],
  portals: [1, 0.66, 0.35, 0.65],
  glass: [1, 0.82, 0.5, 0.55],
  led: [0, 0, 0, 0],
  eq: [0.8, 0.45, 1, 0.45],
  ribbon: [0.6, 0.85, 1, 0.3],
  trio: [0.85, 0.9, 1, 0.35],
  star: [0.85, 0.92, 1, 0.5],
};
export const WORLD_TINTS = [[1, 0.62, 0.3], [0.35, 1, 0.65], [1, 0.32, 0.9]];

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const fib = (i, n) => {
  const y = 1 - (2 * (i + 0.5)) / n;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.399963229728653;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
};

// Layout: where a formation sits on screen and how big it is.
// view = { cx, cy, hw, hh, narrow } in world units at z = 0.
function place(view, side, scale = 1) {
  if (view.narrow) return { x: view.cx, y: view.cy + view.hh * 0.38, R: view.hw * 0.62 * scale };
  const x = view.cx + (side === 'right' ? 1 : side === 'left' ? -1 : 0) * view.hw * 0.46;
  return { x, y: view.cy, R: Math.min(view.hh * 0.62, view.hw * 0.34) * scale };
}

export function buildFormation(name, N, hero, view, aux) {
  const pos = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const r = rng(FORMS.indexOf(name) * 977 + 13);
  let center = [view.cx, view.cy, 0];
  let R = 1;

  const dust = (i, spread = 1, s = 0.018) => {
    pos[i * 3] = view.cx + (r() - 0.5) * view.hw * 2.6 * spread;
    pos[i * 3 + 1] = view.cy + (r() - 0.5) * view.hh * 2.6 * spread;
    pos[i * 3 + 2] = -3 - r() * 9;
    size[i] = s * (0.5 + r());
  };
  const set = (i, x, y, z, s) => { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; size[i] = s; };

  if (name === 'hero') {
    pos.set(hero.pos); size.set(hero.size);
    if (view.heroShift) for (let i = 0; i < N; i++) pos[i * 3 + 1] += view.heroShift;
    return { pos, size, center, R: 6 };
  }

  if (name === 'nebula' || name === 'drift') {
    const deep = name === 'drift';
    for (let i = 0; i < N; i++) {
      const u = r(), v = r();
      const x = view.cx + (u - 0.5) * view.hw * 2.3;
      const y = view.cy + (v - 0.5) * view.hh * 2.3;
      const z = (deep ? -5 : -3) - r() * (deep ? 8 : 8);
      set(i, x, y, z, (deep ? 0.02 : 0.016) + Math.pow(r(), 8) * (deep ? 0.08 : 0.08));
    }
    return { pos, size, center: [view.cx, view.cy, -4], R: view.hw };
  }

  if (name === 'seven') {
    const p = place(view, 'right', 1.05); center = [p.x, p.y, 0]; R = p.R;
    const per = Math.min(230, Math.floor(N / 7));
    for (let i = 0; i < N; i++) {
      const g = i % 7, k = Math.floor(i / 7);
      if (k >= per) { dust(i, 1.1); continue; }
      const a = (g / 7) * Math.PI * 2 - Math.PI / 2;
      const cx = Math.cos(a) * R * 0.78, cy = Math.sin(a) * R * 0.78;
      const [fx, fy, fz] = fib(k, per);
      const rr = R * 0.2 * (0.82 + r() * 0.18);
      set(i, p.x + cx + fx * rr, p.y + cy + fy * rr, fz * rr, R * 0.034);
    }
    return { pos, size, center, R };
  }

  if (name === 'portals') {
    const p = place(view, 'center', 1.25); center = [p.x, p.y, -2]; R = p.R;
    const per = Math.min(700, Math.floor(N / 3));
    for (let i = 0; i < N; i++) {
      const g = i % 3, k = Math.floor(i / 3);
      if (k >= per) { dust(i, 1.2); continue; }
      const a = (k / per) * Math.PI * 2;
      const tube = R * 0.06, rr = R * (1 - g * 0.0);
      const ta = r() * Math.PI * 2;
      const rad = rr + Math.cos(ta) * tube;
      set(i, p.x + Math.cos(a) * rad, p.y + Math.sin(a) * rad, -g * 3.2 - 1 + Math.sin(ta) * tube, R * 0.03);
    }
    return { pos, size, center, R };
  }

  if (name === 'glass') {
    const p = place(view, 'right', 1.05); center = [p.x, p.y, 0]; R = p.R;
    // coupe profile (x = radius, y = height), normalised to height 2.
    const prof = [[0.55, 0], [0.12, 0.06], [0.05, 0.12], [0.04, 1.05], [0.07, 1.12]];
    for (let s = 0; s <= 12; s++) { const a = s / 12; prof.push([0.07 + 0.72 * Math.sin(a * Math.PI / 2), 1.12 + 0.36 * (1 - Math.cos(a * Math.PI / 2))]); }
    const segs = []; let L = 0;
    for (let s = 1; s < prof.length; s++) { const d = Math.hypot(prof[s][0] - prof[s - 1][0], prof[s][1] - prof[s - 1][1]); segs.push([prof[s - 1], prof[s], d]); L += d; }
    const use = Math.min(N, 1700);
    for (let i = 0; i < N; i++) {
      if (i >= use) { dust(i, 1.1); continue; }
      let d = r() * L, sg = segs[0];
      for (const s of segs) { if (d <= s[2]) { sg = s; break; } d -= s[2]; }
      const f = d / sg[2];
      const rad = sg[0][0] + (sg[1][0] - sg[0][0]) * f;
      const h = sg[0][1] + (sg[1][1] - sg[0][1]) * f;
      const a = r() * Math.PI * 2;
      const sc = R * 0.8;
      set(i, p.x + Math.cos(a) * rad * sc, p.y + (h - 0.8) * sc, Math.sin(a) * rad * sc, R * 0.026);
    }
    // liquid surface
    for (let i = 0; i < Math.min(260, use); i++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * 0.66 * R * 0.8;
      set(i, p.x + Math.cos(a) * rr, p.y + (1.4 - 0.8) * R * 0.8, Math.sin(a) * rr, R * 0.022);
    }
    return { pos, size, center, R };
  }

  if (name === 'led') {
    const p = place(view, view.narrow ? 'center' : 'right', 1.35); center = [p.x, p.y, 0]; R = p.R;
    const W = 64, H = 32, use = Math.min(N, W * H);
    const cell = (R * 2) / W;
    for (let i = 0; i < N; i++) {
      if (i >= use) { dust(i, 1.2, 0.012); continue; }
      const gx = i % W, gy = Math.floor(i / W);
      const u = gx / (W - 1) - 0.5;
      set(i, p.x + u * R * 2, p.y + (gy / (H - 1) - 0.5) * R, -Math.cos(u * 1.2) * R * 0.25 + R * 0.25, cell * 0.82);
    }
    return { pos, size, center, R };
  }

  if (name === 'eq') {
    const p = place(view, view.narrow ? 'center' : 'right', 1.1); center = [p.x, p.y, 0]; R = p.R;
    const B = 36, S = 18, use = Math.min(N, B * S);
    const step = (R * 2) / B;
    for (let i = 0; i < N; i++) {
      if (i >= use) { dust(i, 1.2, 0.012); continue; }
      const b = i % B, k = Math.floor(i / B);
      set(i, p.x + (b / (B - 1) - 0.5) * R * 2, p.y - R * 0.55 + k * step * 0.62, 0, step * 0.5);
      aux.eq[i * 2] = (b * 0.618) % 1;
      aux.eq[i * 2 + 1] = k / (S - 1);
    }
    return { pos, size, center, R };
  }

  if (name === 'ribbon') {
    const p = place(view, 'center', 1); center = [p.x, p.y, 0];
    const span = view.hw * (view.narrow ? 1.6 : 1.7);
    R = span / 2;
    const use = Math.min(N, 2400);
    for (let i = 0; i < N; i++) {
      if (i >= use) { dust(i, 1.2, 0.012); continue; }
      const u = (i % 4) / 4 + r() / 4; // interleave so groups map to the four nights
      const x = p.x + (u - 0.5) * span;
      const yb = p.y - view.hh * 0.8 + Math.sin(u * Math.PI * 2.2) * view.hh * 0.1;
      const w = (r() - 0.5) * view.hh * 0.1;
      set(i, x, yb + w, Math.cos(u * 9) * 0.6 + (r() - 0.5) * 0.4, 0.035 + r() * 0.025);
    }
    // the four nights
    for (let n = 0; n < 4; n++) {
      const u = (n + 0.5) / 4;
      for (let j = 0; j < 40; j++) {
        const i = use - 1 - n * 40 - j;
        const [fx, fy, fz] = fib(j, 40);
        set(i, p.x + (u - 0.5) * span + fx * 0.24, p.y - view.hh * 0.8 + Math.sin(u * Math.PI * 2.2) * view.hh * 0.1 + fy * 0.24, fz * 0.24, 0.06);
      }
    }
    return { pos, size, center, R };
  }

  if (name === 'trio') {
    const p = place(view, 'right', 1); center = [p.x, p.y, 0]; R = p.R;
    const per = Math.min(420, Math.floor(N / 3));
    const C = [[-0.42, -0.18, 0.36], [0.42, -0.18, 0.36], [0, 0.5, 0.26]];
    for (let i = 0; i < N; i++) {
      const g = i % 3, k = Math.floor(i / 3);
      if (k >= per) { dust(i, 1.1); continue; }
      const [fx, fy, fz] = fib(k, per);
      const rr = R * C[g][2];
      set(i, p.x + C[g][0] * R + fx * rr, p.y + C[g][1] * R + fy * rr, fz * rr, R * 0.034);
    }
    return { pos, size, center, R };
  }

  if (name === 'star') {
    const p = place(view, view.narrow ? 'center' : 'right', 1.15); center = [p.x, p.y, 0]; R = p.R;
    const use = Math.min(N, 2600);
    let i = 0;
    while (i < N) {
      if (i >= use) { dust(i, 1.2, 0.012); i++; continue; }
      const x = (r() - 0.5) * 2, y = (r() - 0.5) * 2;
      if (Math.pow(Math.abs(x), 0.5) + Math.pow(Math.abs(y), 0.5) > 1) continue; // astroid: the four-point star
      const edge = 1 - (Math.pow(Math.abs(x), 0.5) + Math.pow(Math.abs(y), 0.5));
      set(i, p.x + x * R, p.y + y * R, (r() - 0.5) * R * 0.3 * edge, R * (edge < 0.08 ? 0.03 : 0.02));
      i++;
    }
    return { pos, size, center, R };
  }

  for (let i = 0; i < N; i++) dust(i);
  return { pos, size, center, R };
}
