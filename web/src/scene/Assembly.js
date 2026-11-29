// The Assembly: one continuous WebGL scene for the whole site.
// The same cubes assemble into a new formation for every chapter as the visitor scrolls.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FORMS, MODES, TINTS, WORLD_TINTS, buildFormation } from './formations.js';

const ART_W = 1213, ART_H = 605, S = 12 / ART_W;
const FACE_X0 = 905, FACE_Y0 = 30, CELL = 5;
// The hero sits a little lower so the top of the head is never cropped.
const HERO_DY = -0.75, HERO_TOP = 2.75 + HERO_DY;
const toWorld = (x, y) => [(x - ART_W / 2) * S, -(y - ART_H / 2) * S];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const PALETTE = {
  cyan: [0.42, 0.86, 1.0], ice: [0.72, 0.9, 1.0], blue: [0.27, 0.52, 0.92],
  deep: [0.14, 0.3, 0.72], silver: [0.78, 0.82, 0.88], magenta: [0.86, 0.32, 1.0],
};
const waveY = (x) => 300 - 85 * Math.exp(-(((x - 520) / 220) ** 2)) + 45 * Math.exp(-(((x - 820) / 130) ** 2));
const waveHalf = (x) => 34 + 150 * smooth(0, 620, x) - 40 * smooth(760, 920, x);
const waveSize = (x) => 3 + 27 * Math.pow(smooth(60, 640, x), 1.2) - 10 * smooth(760, 940, x);

function buildWave(rand, density) {
  const out = [];
  let x = 6;
  while (x < 930) {
    const s = waveSize(x), hw = waveHalf(x);
    let n = Math.max(1, Math.round((2 * hw) / (s * 1.85)));
    n = Math.max(1, Math.round(Math.min(n, s < 10 ? 5 : 9) * density));
    for (let i = 0; i < n; i++) {
      const g = (rand() + rand() + rand()) / 3 - 0.5;
      const px = x + (rand() - 0.5) * s * 0.8;
      const py = waveY(px) + g * 2 * hw * 1.25;
      const [wx, wy] = toWorld(px, py);
      const r = rand();
      let c;
      if (r < 0.07) c = PALETTE.magenta;
      else if (px < 380) c = r < 0.6 ? PALETTE.cyan : PALETTE.ice;
      else c = r < 0.35 ? PALETTE.silver : r < 0.7 ? PALETTE.blue : r < 0.85 ? PALETTE.ice : PALETTE.deep;
      out.push({ x: wx, y: wy, z: (rand() - 0.5) * hw * S * 1.6, size: s * (0.7 + rand() * 0.45) * S, c, kind: 0, order: px / 930 });
    }
    x += s * 1.15 + 3;
  }
  return out;
}

function buildFace(bytes, rand, stride) {
  const out = [];
  let gw = 0;
  for (let i = 0; i < bytes.length; i += 6) gw = Math.max(gw, bytes[i]);
  for (let i = 0; i < bytes.length; i += 6) {
    const gx = bytes[i], gy = bytes[i + 1];
    if (stride > 1 && (gx % stride || gy % stride)) continue;
    const lum = bytes[i + 5] / 255;
    const [wx, wy] = toWorld(FACE_X0 + gx * CELL + CELL / 2, FACE_Y0 + gy * CELL + CELL / 2);
    const nx = gx / gw;
    out.push({
      x: wx, y: wy,
      z: (lum - 0.3) * 0.3 + 0.55 * Math.sin(Math.PI * Math.min(1, nx * 1.05)) + (rand() - 0.5) * 0.04,
      size: CELL * S * stride * 0.86,
      c: [bytes[i + 2] / 255, bytes[i + 3] / 255, bytes[i + 4] / 255],
      kind: 1, order: nx,
    });
  }
  return out;
}

const vert = /* glsl */ `
  attribute vec3 aStart;
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute float aSFrom;
  attribute float aSTo;
  attribute vec3 aColor;
  attribute vec3 aRand;
  attribute float aIndex;
  attribute float aDelay;
  attribute float aKind;
  attribute vec2 aEq;
  uniform float uTime, uIntro, uMorph, uActive, uBeat;
  uniform vec4 uTrail[8];
  uniform vec4 uModeA0, uModeA1, uModeB0, uModeB1, uTint0, uTint1;
  uniform vec3 uCenter0, uCenter1;
  uniform float uR0, uR1, uPulse;
  varying vec3 vColor, vNormal, vLocal, vView;
  varying float vGlow, vKind, vLed;

  mat3 rotAxis(vec3 a, float ang) {
    a = normalize(a);
    float s = sin(ang), c = cos(ang), oc = 1.0 - c;
    return mat3(oc*a.x*a.x + c, oc*a.x*a.y + a.z*s, oc*a.z*a.x - a.y*s,
                oc*a.x*a.y - a.z*s, oc*a.y*a.y + c, oc*a.y*a.z + a.x*s,
                oc*a.z*a.x + a.y*s, oc*a.y*a.z - a.x*s, oc*a.z*a.z + c);
  }
  float ease(float t) { return t < 0.5 ? 4.0*t*t*t : 1.0 - pow(-2.0*t + 2.0, 3.0) / 2.0; }
  vec3 spinY(vec3 p, vec3 c, float a) { vec3 d = p - c; float s = sin(a), k = cos(a); return c + vec3(d.x*k - d.z*s, d.y, d.x*s + d.z*k); }
  float hiW(float k) {
    if (k < 0.5) return -1.0;
    float g = mod(aIndex, k);
    return 1.0 - clamp(abs(g - uActive), 0.0, 1.0);
  }
  float eqLevel() {
    float h = 0.25 + 0.75 * abs(sin(uTime * (1.3 + aEq.x * 1.7) + aEq.x * 6.2831)) * (0.6 + 0.4 * uPulse);
    return smoothstep(h + 0.06, h - 0.02, aEq.y);
  }
  vec3 ledColor(vec3 p, vec3 c, float R) {
    vec2 uv = (p.xy - c.xy) / vec2(R * 2.0, R);
    float w = uTime;
    float band = 0.5 + 0.5 * sin(uv.x * 9.0 - w * 2.0 + sin(uv.y * 5.0 + w) * 1.5);
    vec2 q = abs(uv * vec2(2.4, 2.0));
    float st = 1.0 - (pow(q.x, 0.55) + pow(q.y, 0.55)) / (1.1 + 0.1 * sin(w * 2.0));
    vec3 col = mix(vec3(0.16, 0.32, 0.8), vec3(0.56, 0.83, 1.0), band) * (0.35 + band * 0.4);
    col = mix(col, vec3(0.76, 0.3, 1.0), max(0.0, sin(uv.x * 4.0 + w)) * 0.3);
    return col + vec3(0.85, 0.92, 1.0) * smoothstep(0.0, 0.05, st) * 0.28;
  }

  void main() {
    float d = aDelay * 0.35;
    float e = ease(clamp(uMorph * 1.35 - d, 0.0, 1.0));
    float ei = ease(clamp(uIntro * 1.7 - aDelay * 0.7, 0.0, 1.0));

    vec4 mA = mix(uModeA0, uModeA1, e);
    vec4 mB = mix(uModeB0, uModeB1, e);

    // spin formations slowly around their own centre
    vec3 a0 = aFrom, a1 = aTo;
    a0 = spinY(a0, uCenter0, uModeA0.w * uTime * 0.12);
    a1 = spinY(a1, uCenter1, uModeA1.w * uTime * 0.12);

    vec3 p = mix(a0, a1, e);
    float fly = sin(3.14159 * e);
    p.y += fly * (aRand.y - 0.5) * 1.6;
    p.z += fly * (aRand.z - 0.25) * 2.2;

    // hero idle life
    float wave = mB.x * (1.0 - aKind);
    p.y += wave * sin(uTime * 0.7 + p.x * 0.8) * 0.09;
    p.z += wave * cos(uTime * 0.5 + p.x * 0.6) * 0.12;
    p.z += mB.x * aKind * sin(uTime * 1.6 + aRand.z * 40.0) * 0.012;

    // intro: stream in from the start positions
    p = mix(aStart, p, ei);
    p.y += sin(3.14159 * ei) * (0.6 + aRand.y * 0.8) * (1.0 - aKind * 0.4) * (1.0 - step(0.999, uIntro));

    // the cursor parts the cubes; they drift back as its trail fades
    float push = 0.0;
    for (int k = 0; k < 8; k++) {
      vec4 tr = uTrail[k];
      vec3 d = p - tr.xyz;
      float f = tr.w * exp(-dot(d.xy, d.xy) / 0.5);
      p += normalize(d + vec3(0.0001, 0.0001, 0.0)) * f * 0.6 + vec3(0.0, 0.0, f * 1.1);
      push += f;
    }

    float sz = mix(aSFrom, aSTo, e) * (1.0 + uBeat * 0.12);
    float hk = mA.z > 0.5 ? (e < 0.5 ? uModeA0.z : uModeA1.z) : 0.0;
    float hw = hiW(hk);
    float bright = 1.0;
    if (hw >= 0.0) { sz *= mix(0.85, 1.3, hw); bright = mix(0.5, 1.2, hw); }
    if (mA.y > 0.01) sz *= mix(1.0, eqLevel(), mA.y);

    float spin = (1.0 - ei) * 7.0 * (aRand.x - 0.5) + fly * 4.0 * (aRand.y - 0.5)
               + wave * (uTime * 0.25 * (aRand.y - 0.5) + aRand.z * 6.28)
               + (1.0 - mB.x) * (1.0 - mA.x) * (1.0 - mA.y) * uTime * 0.3 * (aRand.z - 0.5)
               + min(push, 1.5) * 3.0 * (aRand.x - 0.5);
    mat3 R = rotAxis(aRand - 0.5 + vec3(0.001), spin);
    vec3 local = R * (position * sz);
    vec4 world = modelMatrix * vec4(p + local, 1.0);
    gl_Position = projectionMatrix * viewMatrix * world;

    // colour: base palette, formation grade, LED content
    vec3 base = aColor;
    float lum = dot(base, vec3(0.299, 0.587, 0.114));
    vec4 tint = mix(uTint0, uTint1, e);
    vec3 c = mix(base, tint.rgb * (0.45 + lum * 1.1), tint.a);
    vec3 led = ledColor(e < 0.5 ? a0 : a1, e < 0.5 ? uCenter0 : uCenter1, e < 0.5 ? uR0 : uR1);
    c = mix(c, led, mA.x);
    vColor = c * bright * mix(1.0, 0.45, mB.y);
    vGlow = mB.z * (1.0 + uBeat * 0.22 + min(push, 1.0) * 0.35);
    vNormal = normalize(mat3(modelMatrix) * (R * normal));
    vLocal = position;
    vView = normalize(cameraPosition - world.xyz);
    vKind = aKind * mB.x;
    vLed = mA.x;
  }
`;

const frag = /* glsl */ `
  uniform float uFade;
  varying vec3 vColor, vNormal, vLocal, vView;
  varying float vGlow, vKind, vLed;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 L = normalize(vec3(-0.4, 0.7, 0.9));
    float diff = max(dot(n, L), 0.0);
    float fres = pow(1.0 - max(dot(n, vView), 0.0), 2.5);
    float spec = pow(max(dot(n, normalize(L + vView)), 0.0), 40.0);
    vec3 a = smoothstep(vec3(0.36), vec3(0.5), abs(vLocal));
    float edge = clamp(a.x * a.y + a.y * a.z + a.z * a.x, 0.0, 1.0);
    vec3 base = vColor * mix(0.16 + 0.5 * diff, 0.42 + 0.55 * diff, max(vKind, 0.35));
    float glint = (spec * 0.35 + edge * mix(0.42, 0.1, vKind)) * (1.0 - vLed * 0.9);
    vec3 lit = base + vColor * fres * mix(0.45, 0.2, vKind) + vec3(0.8, 0.9, 1.0) * glint;
    vec3 col = mix(lit, vColor * 0.9, vLed) * vGlow;
    gl_FragColor = vec4(col * uFade, 1.0);
  }
`;

export async function createAssembly(canvas, { reducedMotion = false, faceUrl } = {}) {
  const narrowQ = () => window.innerWidth < 760;
  const lowPower = narrowQ() || (navigator.hardwareConcurrency || 8) <= 4;
  const rand = rng(1313);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 1.75));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

  const bytes = Uint8Array.from(atob((await (await fetch(faceUrl)).json()).data), (c) => c.charCodeAt(0));
  const cubes = [...buildWave(rand, lowPower ? 0.6 : 1), ...buildFace(bytes, rand, lowPower ? 2 : 1)];
  const N = cubes.length;

  const hero = { pos: new Float32Array(N * 3), size: new Float32Array(N) };
  const aStart = new Float32Array(N * 3), aColor = new Float32Array(N * 3), aRand = new Float32Array(N * 3);
  const aIndex = new Float32Array(N), aDelay = new Float32Array(N), aKind = new Float32Array(N);
  cubes.forEach((c, i) => {
    hero.pos.set([c.x, c.y + HERO_DY, c.z], i * 3);
    hero.size[i] = c.size;
    let sx, sy, sz;
    if (c.kind === 1) {
      const px = 40 + rand() * 600;
      [sx, sy] = toWorld(px, waveY(px) + (rand() - 0.5) * 2 * waveHalf(px));
      sz = (rand() - 0.5) * 2.5;
    } else { sx = c.x - 3 - rand() * 4; sy = c.y + (rand() - 0.5) * 2; sz = c.z + (rand() - 0.5) * 3; }
    aStart.set([sx, sy + HERO_DY, sz], i * 3);
    aColor.set(c.c, i * 3);
    aRand.set([rand(), rand(), rand()], i * 3);
    aIndex[i] = i;
    aDelay[i] = c.kind === 1 ? 0.35 + c.order * 0.6 + rand() * 0.08 : c.order * 0.5 + rand() * 0.1;
    aKind[i] = c.kind;
  });
  // morph stagger should not follow the intro order: shuffle it
  const aMorphDelay = new Float32Array(N);
  for (let i = 0; i < N; i++) aMorphDelay[i] = rand();

  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(1, 1, 1));
  geo.instanceCount = N;
  const inst = (arr, n, dyn) => { const a = new THREE.InstancedBufferAttribute(arr, n); if (dyn) a.setUsage(THREE.DynamicDrawUsage); return a; };
  const aFrom = new Float32Array(N * 3), aTo = new Float32Array(N * 3), aSFrom = new Float32Array(N), aSTo = new Float32Array(N);
  const aux = { eq: new Float32Array(N * 2) };
  geo.setAttribute('aStart', inst(aStart, 3));
  geo.setAttribute('aFrom', inst(aFrom, 3, true));
  geo.setAttribute('aTo', inst(aTo, 3, true));
  geo.setAttribute('aSFrom', inst(aSFrom, 1, true));
  geo.setAttribute('aSTo', inst(aSTo, 1, true));
  geo.setAttribute('aColor', inst(aColor, 3));
  geo.setAttribute('aRand', inst(aRand, 3));
  geo.setAttribute('aIndex', inst(aIndex, 1));
  geo.setAttribute('aDelay', inst(aMorphDelay, 1));
  geo.setAttribute('aKind', inst(aKind, 1));
  geo.setAttribute('aEq', inst(aux.eq, 2, true));
  // intro uses the composition order, morphs use the shuffled order: keep both by encoding intro delay in aStart's companion
  geo.setAttribute('aIntroDelay', inst(aDelay, 1));

  const v4 = (a) => new THREE.Vector4(...a);
  const uniforms = {
    uTime: { value: 0 }, uIntro: { value: reducedMotion ? 1 : 0 }, uMorph: { value: 0 }, uActive: { value: 0 }, uPulse: { value: 0 },
    uModeA0: { value: v4(MODES.hero[0]) }, uModeA1: { value: v4(MODES.hero[0]) },
    uModeB0: { value: v4(MODES.hero[1]) }, uModeB1: { value: v4(MODES.hero[1]) },
    uTint0: { value: v4(TINTS.hero) }, uTint1: { value: v4(TINTS.hero) },
    uCenter0: { value: new THREE.Vector3() }, uCenter1: { value: new THREE.Vector3() },
    uR0: { value: 1 }, uR1: { value: 1 }, uFade: { value: 1 }, uBeat: { value: 0 },
    uTrail: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) },
  };
  // intro delay lives in its own attribute
  const vertexShader = vert.replace('attribute float aDelay;', 'attribute float aDelay;\n  attribute float aIntroDelay;').replace('uIntro * 1.7 - aDelay * 0.7', 'uIntro * 1.7 - aIntroDelay * 0.7');
  const mat = new THREE.ShaderMaterial({ vertexShader, fragmentShader: frag, uniforms });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.35, 0.62);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---- view + formations
  const view = { cx: 0, cy: 0, dist: 20, hw: 6, hh: 3, narrow: false };
  let built = {};
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w * (lowPower ? 0.35 : 0.5), h * (lowPower ? 0.35 : 0.5));
    camera.aspect = w / h;
    const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    view.narrow = w < 760;
    const fitW = view.narrow ? 7.4 : 13.6;
    view.cx = view.narrow ? 2.6 : 0.2;
    view.cy = view.narrow ? -0.4 : -1.05;
    view.dist = Math.max(fitW / (2 * halfTan * camera.aspect), 7 / (2 * halfTan), view.narrow ? 0 : (HERO_TOP - view.cy + 0.5) / halfTan);
    view.hh = view.dist * halfTan;
    view.hw = view.hh * camera.aspect;
    // phones: the top of the head sits 10% below the top of the screen, clear of the title below
    view.heroShift = view.narrow ? view.cy + 0.8 * view.hh - HERO_TOP : 0;
    camera.updateProjectionMatrix();
    built = {};
    aux.eq.fill(0);
    applyPair(state.from, state.to, true);
  }

  const state = { from: 'hero', to: 'hero', morph: 0, active: 0, world: -1, scroll: 0 };
  const form = (name) => (built[name] ||= buildFormation(name, N, hero, view, aux));

  function applyPair(from, to, force = false) {
    if (!force && from === state.from && to === state.to) return;
    state.from = from; state.to = to;
    const f = form(from), t = form(to);
    aFrom.set(f.pos); aTo.set(t.pos); aSFrom.set(f.size); aSTo.set(t.size);
    for (const k of ['aFrom', 'aTo', 'aSFrom', 'aSTo', 'aEq']) geo.attributes[k].needsUpdate = true;
    uniforms.uModeA0.value.set(...MODES[from][0]); uniforms.uModeA1.value.set(...MODES[to][0]);
    uniforms.uModeB0.value.set(...MODES[from][1]); uniforms.uModeB1.value.set(...MODES[to][1]);
    uniforms.uTint0.value.set(...TINTS[from]); uniforms.uTint1.value.set(...TINTS[to]);
    uniforms.uCenter0.value.set(...f.center); uniforms.uCenter1.value.set(...t.center);
    uniforms.uR0.value = f.R; uniforms.uR1.value = t.R;
    applyWorldTint();
  }
  function applyWorldTint() {
    if (state.world < 0) return;
    const i = Math.floor(state.world), f = state.world - i;
    const a = WORLD_TINTS[Math.min(2, i)], b = WORLD_TINTS[Math.min(2, i + 1)];
    const c = a.map((v, k) => v + (b[k] - v) * f);
    if (state.to === 'portals') uniforms.uTint1.value.set(...c, 0.65);
    if (state.from === 'portals') uniforms.uTint0.value.set(...c, 0.65);
  }

  resize();
  window.addEventListener('resize', resize);
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e) => { pointer.tx = (e.clientX / window.innerWidth) * 2 - 1; pointer.ty = (e.clientY / window.innerHeight) * 2 - 1; pointer.moved = true; };
  // cursor trail in the cubes' own space
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.3), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  const trail = Array.from({ length: 8 }, () => ({ p: new THREE.Vector3(0, 0, -99), life: 0 }));
  let trailHead = 0;
  const lastHit = new THREE.Vector3(0, 0, -99);
  function updateTrail(dt) {
    if (pointer.moved) {
      pointer.moved = false;
      ndc.set(pointer.tx, -pointer.ty);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) {
        mesh.worldToLocal(hit);
        if (hit.distanceTo(lastHit) > 0.25) {
          trailHead = (trailHead + 1) % trail.length;
          trail[trailHead].p.copy(hit); trail[trailHead].life = 1;
          lastHit.copy(hit);
        }
      }
    }
    trail.forEach((t, k) => {
      t.life = Math.max(0, t.life - dt / 1.1);
      uniforms.uTrail.value[k].set(t.p.x, t.p.y, t.p.z, t.life * t.life);
    });
  }
  if (!reducedMotion) window.addEventListener('pointermove', onMove, { passive: true });

  let last = performance.now(), raf = 0, running = true;
  function frame() {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (!reducedMotion) uniforms.uTime.value += dt;
    pointer.x += (pointer.tx - pointer.x) * 0.04;
    pointer.y += (pointer.ty - pointer.y) * 0.04;
    uniforms.uMorph.value += (state.morph - uniforms.uMorph.value) * (reducedMotion ? 1 : 0.12);
    uniforms.uActive.value += (state.active - uniforms.uActive.value) * 0.12;
    uniforms.uPulse.value = 0.5 + 0.5 * Math.sin(uniforms.uTime.value * 2.0);
    const heroOnly = state.from === 'hero' && state.to !== 'hero' ? 1 - uniforms.uMorph.value : state.to === 'hero' ? 1 : 0;
    mesh.rotation.y = pointer.x * 0.08 - 0.25 * smooth(0, 1, state.scroll) * heroOnly;
    mesh.rotation.x = pointer.y * 0.04;
    if (!reducedMotion) updateTrail(dt);
    uniforms.uBeat.value += ((state.beat || 0) - uniforms.uBeat.value) * 0.5;
    camera.position.set(view.cx + pointer.x * 0.35, view.cy - pointer.y * 0.2, view.dist);
    camera.lookAt(view.cx, view.cy, 0);
    composer.render();
  }
  frame();
  const onVis = () => {
    if (document.hidden) { running = false; cancelAnimationFrame(raf); }
    else if (!running) { running = true; last = performance.now(); frame(); }
  };
  document.addEventListener('visibilitychange', onVis);

  return {
    uniforms,
    forms: FORMS,
    /** Morph between two named formations; t in 0..1. */
    setPair(from, to, t) { applyPair(from, to); state.morph = t; },
    setActive(v) { state.active = v; },
    setWorld(v) { state.world = v; applyWorldTint(); },
    setHeroScroll(v) { state.scroll = v; },
    setBeat(v) { state.beat = v; },
    dispose() {
      running = false; cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize); window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVis);
      geo.dispose(); mat.dispose(); composer.dispose(); renderer.dispose();
    },
  };
}
