// ADT render studio: procedural concept scenes rendered frame by frame into looping clips.
// Every scene is periodic in t over LOOP seconds, so the clips loop seamlessly.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const LOOP = 6;
const TAU = Math.PI * 2;
const ICE = new THREE.Color('#8fd3ff');
const BLUE = new THREE.Color('#3a72d9');
const MAG = new THREE.Color('#c34dff');
const GOLD = new THREE.Color('#e7c27d');

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.setPixelRatio(1);
document.body.appendChild(renderer.domElement);
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

function stage({ fov = 35, fog = 0x000000, fogDensity = 0.06, bloom = [0.8, 0.5, 0.6], env = 0.35 } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(fog);
  scene.fog = new THREE.FogExp2(fog, fogDensity);
  scene.environment = envTex;
  scene.environmentIntensity = env;
  const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 200);
  return { scene, camera, bloom };
}

function glowSprite(color, size) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const m = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  return s;
}

function dust(scene, n, box, color, size, seed) {
  const r = rng(seed);
  const pos = new Float32Array(n * 3), base = [];
  for (let i = 0; i < n; i++) base.push([(r() - 0.5) * box[0], (r() - 0.5) * box[1], (r() - 0.5) * box[2], r()]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  return (t) => {
    base.forEach(([x, y, z, p], i) => {
      pos[i * 3] = x + Math.sin(TAU * (t / LOOP) + p * 9) * 0.15;
      pos[i * 3 + 1] = y + Math.sin(TAU * (t / LOOP) * 2 + p * 5) * 0.12;
      pos[i * 3 + 2] = z;
    });
    geo.attributes.position.needsUpdate = true;
  };
}

function reflectiveFloor(scene, color = 0x050608, y = 0, rough = 0.18) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color, roughness: Math.max(rough, 0.3), metalness: 0.3, envMap: envTex, envMapIntensity: 0.03 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = y;
  scene.add(floor);
  return floor;
}

// ---------------------------------------------------------------- scenes
const SCENES = {};

// F&B 1: a crystal coupe, champagne, rising bubbles, bokeh.
SCENES.coupe = () => {
  const s = stage({ fogDensity: 0.05, bloom: [0.6, 0.6, 0.7], env: 0.7 });
  const prof = [];
  const P = (x, y) => prof.push(new THREE.Vector2(x, y));
  P(0.001, 0); P(0.55, 0); P(0.56, 0.03); P(0.12, 0.06); P(0.05, 0.12); P(0.04, 1.05); P(0.07, 1.12);
  for (let i = 0; i <= 16; i++) { const a = i / 16; P(0.07 + 0.72 * Math.sin(a * Math.PI / 2), 1.12 + 0.36 * (1 - Math.cos(a * Math.PI / 2))); }
  P(0.8, 1.49);
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: 0.04, thickness: 0.15, ior: 1.5, metalness: 0, clearcoat: 1, side: THREE.DoubleSide, envMap: envTex, envMapIntensity: 0.9 });
  const glass = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), glassMat);
  const liq = [];
  for (let i = 0; i <= 14; i++) { const a = i / 14; liq.push(new THREE.Vector2(0.06 + 0.66 * Math.sin(a * Math.PI / 2), 1.14 + 0.28 * (1 - Math.cos(a * Math.PI / 2)))); }
  liq.push(new THREE.Vector2(0.001, 1.42));
  const liquid = new THREE.Mesh(new THREE.LatheGeometry(liq, 96), new THREE.MeshPhysicalMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.55, transmission: 0.35, roughness: 0.1, thickness: 0.6, ior: 1.33 }));
  const g = new THREE.Group(); g.add(glass, liquid); g.position.y = -0.85; s.scene.add(g);
  reflectiveFloor(s.scene, 0x040406, -0.85, 0.12);
  const key = new THREE.SpotLight(0xffffff, 60, 20, 0.5, 0.6); key.position.set(3, 5, 3); s.scene.add(key);
  const rim = new THREE.SpotLight(ICE, 90, 20, 0.6, 0.5); rim.position.set(-3, 3, -4); s.scene.add(rim);
  const warm = new THREE.PointLight(GOLD, 6, 6); warm.position.set(0, 0.8, 1.2); s.scene.add(warm);
  // bubbles
  const r = rng(7), NB = 70;
  const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(0.012, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff3d6 }), NB);
  const bd = Array.from({ length: NB }, () => [(r() - 0.5) * 0.9, r(), r() * 0.5 + 0.5, (r() - 0.5) * 0.9]);
  g.add(bub);
  // bokeh
  const bok = [];
  for (let i = 0; i < 26; i++) {
    const col = [GOLD, ICE, MAG, new THREE.Color('#ffffff')][i % 4];
    const sp = glowSprite(col, 0.6 + r() * 1.6); sp.material.opacity = 0.18 + r() * 0.25;
    sp.userData = [(r() - 0.5) * 14, r() * 6 - 1.5, -6 - r() * 8, r()];
    s.scene.add(sp); bok.push(sp);
  }
  const tick = dust(s.scene, 160, [8, 4, 6], 0xffe6b0, 0.02, 3);
  const m = new THREE.Matrix4();
  s.update = (t) => {
    const w = TAU * t / LOOP;
    g.rotation.y = 0.35 * Math.sin(w);
    bd.forEach(([x, p, sp, z], i) => {
      const k = ((p + t / LOOP * sp * 2) % 1);
      m.makeTranslation(x * 0.6 * (0.3 + k * 0.7), 1.14 + k * 0.27, z * 0.6 * (0.3 + k * 0.7));
      bub.setMatrixAt(i, m);
    });
    bub.instanceMatrix.needsUpdate = true;
    bok.forEach((b) => { const [x, y, z, p] = b.userData; b.position.set(x + Math.sin(w + p * 6) * 0.4, y + Math.cos(w + p * 4) * 0.2, z); });
    tick(t);
    s.camera.position.set(Math.sin(w) * 0.5, 0.75 + Math.sin(w * 2) * 0.05, 3.6);
    s.camera.lookAt(0, 0.1, 0);
  };
  return s;
};

// F&B 2: molecular gastronomy: glossy spheres in a slow helix.
SCENES.caviar = () => {
  const s = stage({ fogDensity: 0.05, bloom: [0.5, 0.5, 0.75], env: 0.7 });
  const r = rng(11), N = 140;
  const black = new THREE.MeshPhysicalMaterial({ color: 0x050507, metalness: 0.4, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
  const gold = new THREE.MeshPhysicalMaterial({ color: GOLD, metalness: 1, roughness: 0.18 });
  const pearl = new THREE.MeshPhysicalMaterial({ color: 0xdfe8ff, metalness: 0.1, roughness: 0.05, transmission: 0.8, thickness: 0.4, ior: 1.4, iridescence: 1, iridescenceIOR: 1.3 });
  const geo = new THREE.SphereGeometry(1, 32, 32);
  const items = [];
  for (let i = 0; i < N; i++) {
    const mat = i % 11 === 0 ? gold : i % 7 === 0 ? pearl : black;
    const mesh = new THREE.Mesh(geo, mat);
    const sc = 0.05 + r() * 0.09;
    mesh.scale.setScalar(sc);
    mesh.userData = { a: (i / N) * TAU * 3, h: (i / N - 0.5) * 3.2, rad: 0.9 + r() * 0.35, p: r() };
    s.scene.add(mesh); items.push(mesh);
  }
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.7, 0.06, 96), new THREE.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.35, metalness: 0.3, envMap: envTex, envMapIntensity: 0.04 }));
  plate.position.y = -1.9; s.scene.add(plate);
  const l1 = new THREE.SpotLight(ICE, 120, 25, 0.5, 0.5); l1.position.set(-4, 5, 3); s.scene.add(l1);
  const l2 = new THREE.SpotLight(GOLD, 60, 25, 0.5, 0.5); l2.position.set(4, 2, 4); s.scene.add(l2);
  const l3 = new THREE.PointLight(MAG, 8, 8); l3.position.set(0, -1, -2); s.scene.add(l3);
  const tick = dust(s.scene, 120, [10, 6, 8], 0xbfe6ff, 0.025, 5);
  s.update = (t) => {
    const w = TAU * t / LOOP;
    items.forEach((it) => {
      const { a, h, rad, p } = it.userData;
      const ang = a + w;
      it.position.set(Math.cos(ang) * rad, h + Math.sin(w * 2 + p * TAU) * 0.05, Math.sin(ang) * rad);
    });
    tick(t);
    s.camera.position.set(Math.sin(w) * 0.6, 0.4, 5.2);
    s.camera.lookAt(0, -0.1, 0);
  };
  return s;
};

// Tech 1: a curved LED wall playing a generative star show, reflective stage floor.
SCENES.ledwall = () => {
  const s = stage({ fogDensity: 0.035, bloom: [1.0, 0.55, 0.35], env: 0.25 });
  const W = 96, H = 40, N = W * H;
  const px = new THREE.InstancedMesh(new THREE.BoxGeometry(0.085, 0.085, 0.02), new THREE.MeshBasicMaterial({ color: 0xffffff }), N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const R = 9, arc = 1.15;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = (i / (W - 1) - 0.5) * arc;
    e.set(0, -a, 0); q.setFromEuler(e);
    m.compose(new THREE.Vector3(Math.sin(a) * R, 0.5 + j * 0.1, -Math.cos(a) * R + R - 4), q, new THREE.Vector3(1, 1, 1));
    px.setMatrixAt(j * W + i, m);
  }
  s.scene.add(px);
  reflectiveFloor(s.scene, 0x030305, 0, 0.08);
  // truss
  const tr = new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.8, roughness: 0.4 });
  for (const x of [-4.6, 4.6]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5, 0.18), tr); leg.position.set(x, 2.5, -3); s.scene.add(leg); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.18, 0.18), tr); top.position.set(0, 5, -3); s.scene.add(top);
  const col = new THREE.Color();
  const star = (x, y, k) => { const ax = Math.abs(x), ay = Math.abs(y); return Math.max(0, 1 - (Math.pow(ax, 0.55) + Math.pow(ay, 0.55)) / k); };
  s.update = (t) => {
    const w = TAU * t / LOOP;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = i / (W - 1) - 0.5, v = j / (H - 1) - 0.5;
      const band = 0.5 + 0.5 * Math.sin(u * 9 - w * 2 + Math.sin(v * 5 + w) * 1.5);
      const pulse = 0.85 + 0.15 * Math.sin(w * 2);
      const st = star(u * 2.4, v * 2.0, 1.15 * pulse);
      const ring = Math.exp(-Math.pow((Math.hypot(u * 1.8, v) - ((t / LOOP) % 1) * 0.9), 2) * 400);
      col.copy(BLUE).lerp(ICE, band).multiplyScalar(0.18 + band * 0.25);
      col.lerp(MAG, Math.max(0, Math.sin(u * 4 + w)) * 0.25);
      col.addScalar(0).add(new THREE.Color(1, 1, 1).multiplyScalar(st * 1.6 + ring * 0.6));
      px.setColorAt(j * W + i, col);
    }
    px.instanceColor.needsUpdate = true;
    s.camera.position.set(Math.sin(w) * 1.2, 1.6, 7.5 + Math.cos(w) * 0.3);
    s.camera.lookAt(0, 2.4, -3);
  };
  return s;
};

// Tech 2: a kinetic LED ceiling, cubes rising and falling in waves.
SCENES.kinetic = () => {
  const s = stage({ fogDensity: 0.07, bloom: [0.7, 0.45, 0.6], env: 0.1 });
  const G = 26, N = G * G;
  const cubes = new THREE.InstancedMesh(new RoundedBoxGeometry(0.34, 0.34, 0.34, 2, 0.04), new THREE.MeshPhysicalMaterial({ color: 0x9aa6b8, metalness: 0.9, roughness: 0.22, clearcoat: 1 }), N);
  const glow = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.02, 0.3), new THREE.MeshBasicMaterial({ color: 0xffffff }), N);
  s.scene.add(cubes, glow);
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x2a3142, transparent: true, opacity: 0.6 }));
  const lp = new Float32Array(N * 6); lines.geometry.setAttribute('position', new THREE.BufferAttribute(lp, 3)); s.scene.add(lines);
  const l = new THREE.PointLight(ICE, 14, 20); l.position.set(0, -2, 2); s.scene.add(l);
  const l2 = new THREE.PointLight(MAG, 10, 20); l2.position.set(4, -1, -4); s.scene.add(l2);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  s.update = (t) => {
    const w = TAU * t / LOOP;
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = (i - G / 2) * 0.5, z = (j - G / 2) * 0.5, k = j * G + i;
      const y = 2.2 - 0.9 * (0.5 + 0.5 * Math.sin(w + Math.hypot(x, z) * 0.7)) * (0.6 + 0.4 * Math.sin(w + x * 0.35));
      m.makeTranslation(x, y, z); cubes.setMatrixAt(k, m);
      m.makeTranslation(x, y - 0.18, z); glow.setMatrixAt(k, m);
      const h = 0.5 + 0.5 * Math.sin(w + x * 0.3 - z * 0.2);
      col.copy(ICE).lerp(MAG, h * h * 0.6).multiplyScalar(0.18 + (2.2 - y) * 0.35); glow.setColorAt(k, col);
      lp.set([x, y + 0.17, z, x, 6, z], k * 6);
    }
    cubes.instanceMatrix.needsUpdate = true; glow.instanceMatrix.needsUpdate = true; glow.instanceColor.needsUpdate = true;
    lines.geometry.attributes.position.needsUpdate = true;
    s.camera.position.set(Math.sin(w) * 0.8, -1.2, 6.5);
    s.camera.lookAt(0, 1.4, 0);
  };
  return s;
};

// Tech 3: laser and beam design over a crowd, in haze.
function beamMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color.clone() } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 uColor; varying vec2 vUv; void main(){ float a = pow(vUv.y, 1.6) * (1.0 - abs(vUv.x - 0.5) * 2.0) ; gl_FragColor = vec4(uColor * a * 0.9, a); }',
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
}
function crowd(scene, n, seed, z0 = 2, spread = [14, 6]) {
  const r = rng(seed);
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.22, 0.7, 4, 8), mat, n);
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 10, 10), mat, n);
  const arm = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.05, 0.55, 3, 6), mat, n);
  scene.add(body, head, arm);
  const d = Array.from({ length: n }, () => [(r() - 0.5) * spread[0], z0 - r() * spread[1], 0.85 + r() * 0.25, r(), r() < 0.35]);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  return (t) => {
    const w = TAU * t / LOOP;
    d.forEach(([x, z, hgt, p, up], i) => {
      const bob = Math.max(0, Math.sin(w * 4 + p * TAU)) * 0.08;
      m.makeTranslation(x, 0.6 * hgt + bob, z); body.setMatrixAt(i, m);
      m.makeTranslation(x, 1.25 * hgt + bob, z); head.setMatrixAt(i, m);
      q.setFromEuler(new THREE.Euler(0, 0, up ? 0.25 * Math.sin(w * 2 + p * 9) : 2.6));
      m.compose(new THREE.Vector3(x + 0.2, (up ? 1.55 : 0.6) * hgt + bob, z), q, new THREE.Vector3(1, 1, 1)); arm.setMatrixAt(i, m);
    });
    body.instanceMatrix.needsUpdate = true; head.instanceMatrix.needsUpdate = true; arm.instanceMatrix.needsUpdate = true;
  };
}
SCENES.lasers = () => {
  const s = stage({ fog: 0x020205, fogDensity: 0.045, bloom: [1.1, 0.6, 0.15], env: 0.1 });
  const beams = [];
  const geo = new THREE.ConeGeometry(0.9, 16, 32, 1, true); geo.translate(0, -8, 0);
  for (let i = 0; i < 10; i++) {
    const b = new THREE.Mesh(geo, beamMaterial(i % 3 === 0 ? MAG : i % 3 === 1 ? ICE : new THREE.Color('#ffffff')));
    b.position.set((i - 4.5) * 1.3, 7, -6);
    b.userData.p = i; s.scene.add(b); beams.push(b);
  }
  const fans = [];
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 30, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? ICE : MAG, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
    g.geometry.translate(0, 15, 0); g.position.set(0, 1.5, -9); s.scene.add(g); fans.push(g);
  }
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.4), new THREE.MeshBasicMaterial({ color: new THREE.Color('#0d1a33') }));
  screen.position.set(0, 3, -10); s.scene.add(screen);
  const crowdTick = crowd(s.scene, 140, 21, 3.5, [16, 7]);
  const tick = dust(s.scene, 400, [20, 9, 14], 0x8fa8c8, 0.03, 9);
  s.update = (t) => {
    const w = TAU * t / LOOP;
    beams.forEach((b) => { const p = b.userData.p; b.rotation.z = Math.sin(w + p * 0.7) * 0.5; b.rotation.x = 0.35 + Math.cos(w * 2 + p) * 0.15; });
    fans.forEach((f, i) => { f.rotation.z = (i / 13 - 0.5) * 2.2 * (0.6 + 0.4 * Math.sin(w)); f.rotation.x = -0.25 + Math.sin(w * 2) * 0.1; f.material.opacity = 0.5 + 0.5 * Math.max(0, Math.sin(w * 4 + i)); });
    crowdTick(t); tick(t);
    s.camera.position.set(Math.sin(w) * 0.6, 1.5, 8); s.camera.lookAt(0, 3, -4);
  };
  return s;
};

// Events 1: the festival main stage, seen from inside the crowd.
SCENES.stage = () => {
  const s = stage({ fog: 0x010103, fogDensity: 0.04, bloom: [0.8, 0.5, 0.6], env: 0.15 });
  const scr = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uT; varying vec2 vUv;
      void main(){ vec2 p = (vUv-0.5)*vec2(3.2,1.0); float w = 6.2831853*uT;
        float st = 1.0 - (pow(abs(p.x),0.55)+pow(abs(p.y),0.55))/(0.95+0.08*sin(w*2.0));
        float rings = 0.5+0.5*sin(length(p)*18.0 - w*3.0);
        vec3 c = mix(vec3(0.05,0.1,0.25), vec3(0.56,0.83,1.0), rings*0.35) + vec3(0.76,0.3,1.0)*0.25*(0.5+0.5*sin(p.x*4.0+w));
        c *= 0.2; c += vec3(0.85,0.92,1.0)*smoothstep(0.0,0.05,st)*0.35; gl_FragColor = vec4(c,1.0); }`,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(13, 4.2), scr); screen.position.set(0, 4.6, -12); s.scene.add(screen);
  const side = new THREE.MeshBasicMaterial({ color: 0x0f1d3a });
  for (const x of [-9, 9]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.2), side); p.position.set(x, 3.8, -11); p.rotation.y = -Math.sign(x) * 0.35; s.scene.add(p); }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(16, 1.4, 4), new THREE.MeshStandardMaterial({ color: 0x050507, roughness: 0.6 })); deck.position.set(0, 0.7, -11); s.scene.add(deck);
  const beams = [];
  const geo = new THREE.ConeGeometry(0.7, 18, 24, 1, true); geo.translate(0, -9, 0);
  for (let i = 0; i < 8; i++) { const b = new THREE.Mesh(geo, beamMaterial(i % 2 ? ICE : MAG)); b.position.set((i - 3.5) * 2.1, 8.5, -11.5); b.userData.p = i; s.scene.add(b); beams.push(b); }
  const crowdTick = crowd(s.scene, 260, 33, 4, [20, 13]);
  const tick = dust(s.scene, 500, [24, 10, 18], 0xa9c4ff, 0.035, 12);
  s.update = (t) => {
    const w = TAU * t / LOOP;
    scr.uniforms.uT.value = t / LOOP;
    beams.forEach((b) => { const p = b.userData.p; b.rotation.x = 0.55 + Math.sin(w + p) * 0.2; b.rotation.z = Math.sin(w * 2 + p * 1.3) * 0.35; });
    crowdTick(t); tick(t);
    s.camera.position.set(Math.sin(w) * 0.4, 1.7, 6.5 + Math.sin(w) * 0.25); s.camera.lookAt(0, 3.2, -10);
  };
  return s;
};

// Events 2: paperless entry: a black card with the AD star, NFC ripples.
function starShape(r = 1) {
  const sh = new THREE.Shape();
  const pts = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * TAU;
    const c = Math.cos(a), sn = Math.sin(a);
    const k = Math.pow(Math.pow(Math.abs(c), 0.5) + Math.pow(Math.abs(sn), 0.5), -2); // astroid
    pts.push(new THREE.Vector2(c * k * r, sn * k * r));
  }
  sh.setFromPoints(pts);
  return sh;
}
SCENES.entry = () => {
  const s = stage({ fogDensity: 0.03, bloom: [0.7, 0.5, 0.6], env: 0.5 });
  const card = new THREE.Mesh(new RoundedBoxGeometry(3.4, 2.15, 0.06, 4, 0.12), new THREE.MeshPhysicalMaterial({ color: 0x07080a, metalness: 0.3, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.35, envMap: envTex, envMapIntensity: 0.12 }));
  const st = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(0.42), { depth: 0.04, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }), new THREE.MeshPhysicalMaterial({ color: 0xc9d0da, metalness: 1, roughness: 0.15 }));
  st.position.set(1.05, 0.45, 0.03);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.03, 0.01), new THREE.MeshBasicMaterial({ color: 0x8a939f })); stripe.position.set(-0.4, -0.65, 0.035);
  const g = new THREE.Group(); g.add(card, st, stripe); s.scene.add(g);
  const rings = [];
  for (let i = 0; i < 5; i++) {
    const r = new THREE.Mesh(new THREE.RingGeometry(1, 1.02, 128), new THREE.MeshBasicMaterial({ color: ICE, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    r.position.z = -0.4; s.scene.add(r); rings.push(r);
  }
  const reader = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.05, 64), new THREE.MeshPhysicalMaterial({ color: 0x0b0d14, metalness: 0.6, roughness: 0.3, emissive: ICE, emissiveIntensity: 0.06 }));
  reader.rotation.x = Math.PI / 2; reader.position.z = -0.6; s.scene.add(reader);
  const k1 = new THREE.SpotLight(0xffffff, 14, 20, 0.5, 0.6); k1.position.set(5, 5, 3); s.scene.add(k1);
  const k2 = new THREE.SpotLight(MAG, 30, 20, 0.6, 0.5); k2.position.set(-4, -2, 3); s.scene.add(k2);
  const tick = dust(s.scene, 160, [10, 6, 6], 0xbfe6ff, 0.02, 15);
  s.update = (t) => {
    const w = TAU * t / LOOP;
    g.rotation.set(-0.25 + Math.sin(w) * 0.12, Math.sin(w) * 0.45, Math.sin(w * 2) * 0.03);
    g.position.set(0, Math.sin(w * 2) * 0.06, 0.4);
    rings.forEach((r, i) => { const k = ((t / LOOP) * 2 + i / rings.length) % 1; r.scale.setScalar(0.3 + k * 2.6); r.material.opacity = (1 - k) * 0.8; });
    tick(t);
    s.camera.position.set(0, 0.1, 6.2); s.camera.lookAt(0, 0, 0);
  };
  return s;
};

// Worlds: a tunnel of arches the camera glides through (one arch per loop, so it loops).
function archTunnel(s, { color, light, brick, neon, seed, spacing = 3, count = 10 }) {
  const r = rng(seed);
  const group = new THREE.Group(); s.scene.add(group);
  const lights = [];
  for (let k = 0; k < count; k++) {
    const z = -k * spacing;
    if (brick) {
      const n = 46;
      const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.24, 0.5), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), n * 2);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion();
      let idx = 0;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (i / (n - 1));
        for (const rr of [2.6, 2.86]) {
          q.setFromEuler(new THREE.Euler(0, 0, a + Math.PI / 2));
          const jitter = (r() - 0.5) * 0.03;
          m.compose(new THREE.Vector3(Math.cos(a) * rr, 1 + Math.sin(a) * rr + jitter, z), q, new THREE.Vector3(1, 1, 1));
          inst.setMatrixAt(idx, m);
          inst.setColorAt(idx++, new THREE.Color().setHSL(0.06 + r() * 0.03, 0.35 + r() * 0.2, 0.18 + r() * 0.16));
        }
      }
      group.add(inst);
      for (const x of [-2.73, 2.73]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.2, 0.5), new THREE.MeshStandardMaterial({ color: 0x4b3326, roughness: 0.95 })); p.position.set(x, -0.1, z); group.add(p); }
    }
    if (neon) {
      const col = k % 2 ? neon[0] : neon[1];
      const arc = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.035, 12, 120, Math.PI), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2.2) }));
      arc.position.set(0, 1, z); group.add(arc);
      for (const x of [-2.7, 2.7]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8), arc.material); p.position.set(x, -0.1, z); group.add(p); }
    }
    if (light) { const pl = new THREE.PointLight(light, 14, 8, 1.5); pl.position.set(0, 2.6, z - spacing / 2); group.add(pl); lights.push(pl); }
  }
  return group;
}
SCENES.garrison = () => {
  const s = stage({ fog: 0x120904, fogDensity: 0.075, bloom: [0.75, 0.6, 0.45], env: 0.3 });
  const grp = archTunnel(s, { brick: 0x8a5a3c, light: 0xffa95a, seed: 41 });
  const floor = reflectiveFloor(s.scene, 0x0c0806, -1.2, 0.35);
  const lamps = [];
  for (let k = 0; k < 10; k++) { const sp = glowSprite(new THREE.Color('#ffb067'), 1.3); sp.position.set(0, 2.9, -k * 3 - 1.5); grp.add(sp); lamps.push(sp); }
  const tick = dust(s.scene, 500, [6, 4, 30], 0xffc890, 0.025, 4);
  s.update = (t) => {
    const w = TAU * t / LOOP;
    grp.position.z = (t / LOOP) * 3;
    lamps.forEach((l, i) => { l.material.opacity = 0.75 + 0.25 * Math.sin(w * 3 + i * 2.1); });
    tick(t);
    s.camera.position.set(Math.sin(w) * 0.25, 0.6, 4); s.camera.lookAt(0, 0.9, -10);
  };
  return s;
};
SCENES.estate = () => {
  const s = stage({ fog: 0x020906, fogDensity: 0.07, bloom: [0.95, 0.55, 0.45], env: 0.8 });
  const r = rng(52);
  const crystal = new THREE.MeshPhysicalMaterial({ color: 0xd8ffe9, metalness: 0, roughness: 0.02, transmission: 1, thickness: 0.3, ior: 2.0, iridescence: 0.6, envMapIntensity: 2.5 });
  const geo = new THREE.OctahedronGeometry(0.09, 0);
  const tiers = [[2.2, 34, 0], [1.6, 26, -0.6], [1.0, 18, -1.15], [0.45, 10, -1.6]];
  const ch = new THREE.Group(); s.scene.add(ch);
  const strings = [];
  tiers.forEach(([rad, n, y]) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const len = 3 + r() * 0.6;
      for (let k = 0; k < 4; k++) {
        const c = new THREE.Mesh(geo, crystal);
        c.position.set(Math.cos(a) * rad, y + 2.2 - k * 0.22 - (len - 3) * 0.3, Math.sin(a) * rad);
        c.scale.set(1, 1.6, 1);
        ch.add(c);
      }
      strings.push([Math.cos(a) * rad, y + 2.25, Math.sin(a) * rad]);
    }
  });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xb79352, metalness: 1, roughness: 0.25 });
  tiers.forEach(([rad, , y]) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.03, 8, 96), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = y + 2.3; ch.add(ring); });
  const candles = new THREE.PointLight(0xffd59a, 30, 10); candles.position.set(0, 1.2, 0); ch.add(candles);
  const fill = new THREE.SpotLight(0x5cffb0, 60, 20, 0.6, 0.5); fill.position.set(-4, -2, 4); s.scene.add(fill);
  for (let i = 0; i < 8; i++) { const sp = glowSprite(new THREE.Color('#ffe2a8'), 0.5); sp.position.set(Math.cos(i / 8 * TAU) * 1.6, 1.75, Math.sin(i / 8 * TAU) * 1.6); ch.add(sp); }
  const tick = dust(s.scene, 300, [10, 6, 10], 0xb6ffd9, 0.02, 6);
  s.update = (t) => {
    const w = TAU * t / LOOP;
    ch.rotation.y = w / 6; // a sixth of a turn per loop; tiers have 6-fold-ish density, seamless enough at this speed
    ch.rotation.y = 0.25 * Math.sin(w);
    tick(t);
    s.camera.position.set(Math.sin(w) * 0.8, -1.4, 5.4); s.camera.lookAt(0, 1.4, 0);
  };
  return s;
};
SCENES.babylon = () => {
  const s = stage({ fog: 0x07020a, fogDensity: 0.075, bloom: [0.95, 0.5, 0.25], env: 0.2 });
  const grp = archTunnel(s, { neon: [MAG, ICE], seed: 63, spacing: 2.6, count: 12 });
  reflectiveFloor(s.scene, 0x07030a, -1.2, 0.05);
  const palms = new THREE.Group(); grp.add(palms);
  const leaf = new THREE.MeshBasicMaterial({ color: 0x000000 });
  for (let k = 0; k < 6; k++) for (const x of [-4.4, 4.4]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 5, 6), leaf); trunk.position.set(x, 1.3, -k * 5.2 - 1); palms.add(trunk);
    for (let i = 0; i < 7; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.8, 4), leaf); f.position.set(x, 3.8, -k * 5.2 - 1); f.rotation.set(0, i / 7 * TAU, 1.9); f.translateY(0.9); palms.add(f); }
  }
  const sun = glowSprite(new THREE.Color('#ff4fd8'), 9); sun.position.set(0, 1.5, -34); s.scene.add(sun);
  const tick = dust(s.scene, 300, [8, 4, 30], 0xff9cf2, 0.025, 8);
  s.update = (t) => {
    const w = TAU * t / LOOP;
    grp.position.z = ((t / LOOP) * 2) % 1 * 5.2; // two arches per loop, palms repeat every 5.2
    tick(t);
    s.camera.position.set(Math.sin(w) * 0.3, 0.2, 4); s.camera.lookAt(0, 0.8, -10);
  };
  return s;
};

// Artists: voxel busts built from the ADT face, each in its own colour grade (stills).
let faceBytes = null;
SCENES.bust = async (variant = 0) => {
  const tints = ['#8fd3ff', '#c34dff', '#e7c27d', '#5cffb0', '#ffffff', '#ff5f8f', '#6b8cff', '#ff9a4d'];
  const s = stage({ fogDensity: 0.03, bloom: [0.6, 0.45, 0.55], env: 0.12 });
  if (!faceBytes) faceBytes = Uint8Array.from(atob((await (await fetch('/public/art/face.json')).json()).data), (c) => c.charCodeAt(0));
  const n = faceBytes.length / 6;
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.044, 0.044, 0.044), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.4 }), n);
  const tint = new THREE.Color(tints[variant % tints.length]);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  let gw = 0; for (let i = 0; i < faceBytes.length; i += 6) gw = Math.max(gw, faceBytes[i]);
  for (let i = 0, k = 0; i < faceBytes.length; i += 6, k++) {
    const gx = faceBytes[i], gy = faceBytes[i + 1], lum = faceBytes[i + 5] / 255;
    const nx = gx / gw;
    m.makeTranslation((gx - gw / 2) * 0.05, -(gy - 57) * 0.05, (lum - 0.3) * 0.25 + 0.5 * Math.sin(Math.PI * nx));
    inst.setMatrixAt(k, m);
    col.setRGB(lum, lum, lum).multiply(tint).multiplyScalar(0.55 / Math.max(0.35, (tint.r + tint.g + tint.b) / 3));
    inst.setColorAt(k, col);
  }
  s.scene.add(inst);
  const back = glowSprite(tint, 9); back.material.opacity = 0.16; back.position.set(0.5, 0.3, -4); s.scene.add(back);
  const k1 = new THREE.SpotLight(0xffffff, 18, 20, 0.6, 0.5); k1.position.set(4, 3, 5); s.scene.add(k1);
  const k2 = new THREE.SpotLight(tint, 30, 20, 0.6, 0.5); k2.position.set(-4, 1, 2); s.scene.add(k2);
  dust(s.scene, 120, [6, 7, 4], tint, 0.02, 20 + variant)(0);
  s.camera.aspect = 3 / 4;
  s.camera.position.set(-1.2 + variant * 0.2, 0.2, 7.4); s.camera.lookAt(0.3, 0, 0);
  inst.rotation.y = -0.5 + (variant % 4) * 0.12;
  s.update = () => {};
  return s;
};

// ---------------------------------------------------------------- driver
let current = null;
window.setupScene = async (name, w, h, variant) => {
  current = await SCENES[name](variant);
  renderer.setSize(w, h);
  current.camera.aspect = w / h;
  current.camera.updateProjectionMatrix();
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(current.scene, current.camera));
  const [str, rad, thr] = current.bloom;
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), str, rad, thr));
  composer.addPass(new OutputPass());
  current.composer = composer;
  return true;
};
window.renderAt = (t) => {
  current.update(t);
  current.composer.render();
  return renderer.domElement.toDataURL('image/jpeg', 0.92);
};
window.studioReady = true;
