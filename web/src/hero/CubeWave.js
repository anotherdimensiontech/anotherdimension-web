// ANOTHER DIMENSION hero: cubes flow along a wave and assemble into a face.
// Plain three.js, one InstancedMesh with a custom shader, plus a sparkle layer.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Art space is the 1213x605 cube-wave image; 1 art px = S world units.
const ART_W = 1213;
const ART_H = 605;
const S = 12 / ART_W;
const FACE_X0 = 905; // face crop origin in art px (see scripts/build_face.py)
const FACE_Y0 = 30;
const CELL = 5;

const toWorld = (x, y) => [(x - ART_W / 2) * S, -(y - ART_H / 2) * S];
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Seeded random so the composition is identical on every load.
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
  cyan: [0.42, 0.86, 1.0],
  ice: [0.72, 0.9, 1.0],
  blue: [0.27, 0.52, 0.92],
  deep: [0.14, 0.3, 0.72],
  silver: [0.78, 0.82, 0.88],
  magenta: [0.86, 0.32, 1.0],
};

// Centre line, thickness and cube size of the wave, in art px.
const waveY = (x) => 300 - 85 * Math.exp(-(((x - 520) / 220) ** 2)) + 45 * Math.exp(-(((x - 820) / 130) ** 2));
const waveHalf = (x) => 34 + 150 * smooth(0, 620, x) - 40 * smooth(760, 920, x);
const waveSize = (x) => 3 + 27 * Math.pow(smooth(60, 640, x), 1.2) - 10 * smooth(760, 940, x);

function buildWave(rand, density) {
  const out = [];
  let x = 6;
  while (x < 930) {
    const s = waveSize(x);
    const hw = waveHalf(x);
    let n = Math.max(1, Math.round((2 * hw) / (s * 1.85)));
    n = Math.min(n, s < 10 ? 5 : 9);
    n = Math.max(1, Math.round(n * density));
    for (let i = 0; i < n; i++) {
      const g = (rand() + rand() + rand()) / 3 - 0.5; // soft-edged band
      const px = x + (rand() - 0.5) * s * 0.8;
      const py = waveY(px) + g * 2 * hw * 1.25;
      const size = s * (0.7 + rand() * 0.45);
      const [wx, wy] = toWorld(px, py);
      const wz = (rand() - 0.5) * hw * S * 1.6;
      const r = rand();
      let c;
      if (r < 0.07) c = PALETTE.magenta;
      else if (px < 380) c = r < 0.6 ? PALETTE.cyan : PALETTE.ice;
      else c = r < 0.35 ? PALETTE.silver : r < 0.7 ? PALETTE.blue : r < 0.85 ? PALETTE.ice : PALETTE.deep;
      out.push({ x: wx, y: wy, z: wz, size: size * S, c, kind: 0, order: px / 930 });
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
    const wz = (lum - 0.3) * 0.3 + 0.55 * Math.sin(Math.PI * Math.min(1, nx * 1.05)) + (rand() - 0.5) * 0.04;
    out.push({
      x: wx,
      y: wy,
      z: wz,
      size: CELL * S * stride * 0.86,
      c: [bytes[i + 2] / 255, bytes[i + 3] / 255, bytes[i + 4] / 255],
      kind: 1,
      order: nx,
    });
  }
  return out;
}

const vert = /* glsl */ `
  attribute vec3 aTarget;
  attribute vec3 aStart;
  attribute vec3 aColor;
  attribute vec3 aRand;
  attribute float aSize;
  attribute float aDelay;
  attribute float aKind;
  uniform float uTime;
  uniform float uAssemble;
  uniform float uScatter;
  varying vec3 vColor;
  varying vec3 vNormal;
  varying vec3 vLocal;
  varying vec3 vView;
  varying float vKind;

  mat3 rotAxis(vec3 a, float ang) {
    a = normalize(a);
    float s = sin(ang), c = cos(ang), oc = 1.0 - c;
    return mat3(oc*a.x*a.x + c,     oc*a.x*a.y + a.z*s, oc*a.z*a.x - a.y*s,
                oc*a.x*a.y - a.z*s, oc*a.y*a.y + c,     oc*a.y*a.z + a.x*s,
                oc*a.z*a.x + a.y*s, oc*a.y*a.z - a.x*s, oc*a.z*a.z + c);
  }
  float easeInOut(float t) { return t < 0.5 ? 4.0*t*t*t : 1.0 - pow(-2.0*t + 2.0, 3.0) / 2.0; }

  void main() {
    float t = clamp((uAssemble * 1.7 - aDelay * 0.7), 0.0, 1.0);
    float e = easeInOut(t);

    // Travel from start to target along a lifted arc.
    vec3 p = mix(aStart, aTarget, e);
    p.y += sin(3.14159 * e) * (0.6 + aRand.y * 0.8) * (1.0 - aKind * 0.4);

    // Idle life: the wave breathes, the face shimmers.
    float wave = (1.0 - aKind);
    p.y += wave * sin(uTime * 0.7 + aTarget.x * 0.8) * 0.09;
    p.z += wave * cos(uTime * 0.5 + aTarget.x * 0.6) * 0.12;
    p.z += aKind * sin(uTime * 1.6 + aRand.z * 40.0) * 0.012;

    // Scroll: disperse into a field of stars.
    vec3 dir = normalize(aRand - 0.5 + vec3(0.0, 0.0, 0.35));
    p += dir * uScatter * (4.0 + aRand.x * 9.0);

    float spin = (1.0 - e) * 7.0 * (aRand.x - 0.5)
               + wave * (uTime * 0.25 * (aRand.y - 0.5) + aRand.z * 6.28)
               + aKind * uScatter * 6.0 * (aRand.y - 0.5);
    mat3 R = rotAxis(aRand - 0.5 + vec3(0.001), spin);

    float sz = aSize * mix(1.0, 0.45, uScatter * (1.0 - wave * 0.4));
    vec3 local = R * (position * sz);
    vec4 world = modelMatrix * vec4(p + local, 1.0);
    vec4 mv = viewMatrix * world;
    gl_Position = projectionMatrix * mv;

    vColor = aColor;
    vNormal = normalize(mat3(modelMatrix) * (R * normal));
    vLocal = position;
    vView = normalize(cameraPosition - world.xyz);
    vKind = aKind;
  }
`;

const frag = /* glsl */ `
  uniform float uFade;
  varying vec3 vColor;
  varying vec3 vNormal;
  varying vec3 vLocal;
  varying vec3 vView;
  varying float vKind;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 L = normalize(vec3(-0.4, 0.7, 0.9));
    float diff = max(dot(n, L), 0.0);
    float fres = pow(1.0 - max(dot(n, vView), 0.0), 2.5);
    vec3 h = normalize(L + vView);
    float spec = pow(max(dot(n, h), 0.0), 40.0);

    // Bright glass edges: where two local axes reach the cube's boundary.
    vec3 a = smoothstep(vec3(0.36), vec3(0.5), abs(vLocal));
    float edge = clamp(a.x * a.y + a.y * a.z + a.z * a.x, 0.0, 1.0);

    vec3 base = vColor * mix(0.16 + 0.5 * diff, 0.42 + 0.55 * diff, vKind);
    float glint = spec * 0.35 + edge * mix(0.42, 0.1, vKind);
    vec3 col = base + vColor * fres * mix(0.45, 0.2, vKind) + vec3(0.8, 0.9, 1.0) * glint;
    gl_FragColor = vec4(col * uFade, 1.0);
  }
`;

const sparkVert = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uAssemble;
  uniform float uScatter;
  uniform float uPixel;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.6 + aSeed * 30.0) * 0.06;
    p += normalize(vec3(aSeed - 0.5, fract(aSeed * 7.3) - 0.5, 0.4)) * uScatter * 6.0;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.5 + 0.5 * sin(uTime * (1.5 + aSeed * 3.0) + aSeed * 60.0);
    gl_PointSize = uPixel * (1.2 + 2.6 * fract(aSeed * 13.1)) * (8.0 / -mv.z);
    vAlpha = tw * smoothstep(0.0, 0.6, uAssemble);
  }
`;
const sparkFrag = /* glsl */ `
  uniform float uFade;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d) * vAlpha * uFade;
    gl_FragColor = vec4(vec3(0.75, 0.9, 1.0) * a, a);
  }
`;

export async function createCubeWave(canvas, { reducedMotion = false } = {}) {
  const narrow = () => window.innerWidth < 760;
  const lowPower = narrow() || (navigator.hardwareConcurrency || 8) <= 4;
  const rand = rng(1313);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 1.75));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  const group = new THREE.Group();
  scene.add(group);

  const res = await fetch(`${import.meta.env.BASE_URL}art/face.json`);
  const bytes = Uint8Array.from(atob((await res.json()).data), (c) => c.charCodeAt(0));
  const cubes = [...buildWave(rand, lowPower ? 0.6 : 1), ...buildFace(bytes, rand, lowPower ? 2 : 1)];

  // Start positions: face cubes enter along the wave, wave cubes drift in from the left.
  const N = cubes.length;
  const aTarget = new Float32Array(N * 3), aStart = new Float32Array(N * 3), aColor = new Float32Array(N * 3);
  const aRand = new Float32Array(N * 3), aSize = new Float32Array(N), aDelay = new Float32Array(N), aKind = new Float32Array(N);
  cubes.forEach((c, i) => {
    aTarget.set([c.x, c.y, c.z], i * 3);
    let sx, sy, sz;
    if (c.kind === 1) {
      const px = 40 + rand() * 600;
      [sx, sy] = toWorld(px, waveY(px) + (rand() - 0.5) * 2 * waveHalf(px));
      sz = (rand() - 0.5) * 2.5;
    } else {
      sx = c.x - 3 - rand() * 4;
      sy = c.y + (rand() - 0.5) * 2;
      sz = c.z + (rand() - 0.5) * 3;
    }
    aStart.set([sx, sy, sz], i * 3);
    aColor.set(c.c, i * 3);
    aRand.set([rand(), rand(), rand()], i * 3);
    aSize[i] = c.size;
    aDelay[i] = c.kind === 1 ? 0.35 + c.order * 0.6 + rand() * 0.08 : c.order * 0.5 + rand() * 0.1;
    aKind[i] = c.kind;
  });

  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(1, 1, 1));
  geo.instanceCount = N;
  const inst = (arr, size) => new THREE.InstancedBufferAttribute(arr, size);
  geo.setAttribute('aTarget', inst(aTarget, 3));
  geo.setAttribute('aStart', inst(aStart, 3));
  geo.setAttribute('aColor', inst(aColor, 3));
  geo.setAttribute('aRand', inst(aRand, 3));
  geo.setAttribute('aSize', inst(aSize, 1));
  geo.setAttribute('aDelay', inst(aDelay, 1));
  geo.setAttribute('aKind', inst(aKind, 1));

  const uniforms = {
    uTime: { value: 0 },
    uAssemble: { value: reducedMotion ? 1 : 0 },
    uScatter: { value: 0 },
    uFade: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  group.add(mesh);

  // Sparkle dust around the wave and the face.
  const SP = lowPower ? 700 : 1600;
  const sp = new Float32Array(SP * 3), seed = new Float32Array(SP);
  for (let i = 0; i < SP; i++) {
    const nearFace = rand() < 0.45;
    const px = nearFace ? 840 + rand() * 260 : rand() * 900;
    const py = nearFace ? 40 + rand() * 540 : waveY(px) + (rand() - 0.5) * 2.4 * waveHalf(px);
    const [x, y] = toWorld(px, py);
    sp.set([x, y, (rand() - 0.5) * 2.2], i * 3);
    seed[i] = rand();
  }
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  spGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const spUniforms = { uTime: uniforms.uTime, uAssemble: uniforms.uAssemble, uScatter: uniforms.uScatter, uFade: uniforms.uFade, uPixel: { value: renderer.getPixelRatio() } };
  const spMat = new THREE.ShaderMaterial({
    vertexShader: sparkVert, fragmentShader: sparkFrag, uniforms: spUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const sparks = new THREE.Points(spGeo, spMat);
  sparks.frustumCulled = false;
  group.add(sparks);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.35, 0.62);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // Framing: show the whole wave on wide screens, the face end on narrow ones.
  const view = { cx: 0, cy: 0, dist: 20 };
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w * (lowPower ? 0.35 : 0.5), h * (lowPower ? 0.35 : 0.5));
    camera.aspect = w / h;
    const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fitW = w < 760 ? 7.4 : 13.6;
    view.cx = w < 760 ? 2.6 : 0.2;
    view.cy = w < 760 ? -0.4 : -1.05;
    view.dist = Math.max(fitW / (2 * halfTan * camera.aspect), 7 / (2 * halfTan));
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e) => {
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
  };
  if (!reducedMotion) window.addEventListener('pointermove', onMove, { passive: true });

  const state = { scroll: 0 };
  let last = performance.now();
  const tick = () => { const n = performance.now(); const d = (n - last) / 1000; last = n; return d; };
  let raf = 0, running = true;

  function frame() {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(tick(), 0.05);
    if (!reducedMotion) uniforms.uTime.value += dt;
    pointer.x += (pointer.tx - pointer.x) * 0.04;
    pointer.y += (pointer.ty - pointer.y) * 0.04;

    const s = state.scroll; // 0 at top, 1 when the hero has left the screen
    uniforms.uScatter.value = smooth(0.25, 1, s);
    uniforms.uFade.value = 1 - 0.55 * smooth(0.5, 1, s);
    group.rotation.y = -0.32 * smooth(0, 0.7, s) + pointer.x * 0.08;
    group.rotation.x = pointer.y * 0.04;

    camera.position.set(view.cx + pointer.x * 0.35, view.cy - pointer.y * 0.2, view.dist * (1 - 0.18 * smooth(0, 0.8, s)));
    camera.lookAt(view.cx, view.cy, 0);
    composer.render();
  }
  frame();

  const onVisibility = () => {
    if (document.hidden) { running = false; cancelAnimationFrame(raf); }
    else if (!running) { running = true; tick(); frame(); }
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    uniforms,
    setScroll(v) { state.scroll = v; },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVisibility);
      geo.dispose(); mat.dispose(); spGeo.dispose(); spMat.dispose(); composer.dispose(); renderer.dispose();
    },
  };
}
