// 無音潜航：海の上の景色。潜望鏡の視界、水上艦への命中、巡航ミサイルの飛行を描く。
// 海の中（view.js）とは別の場面として組み立て、同じ描画装置（renderer）で映す。水面が y = 0。
import * as THREE from './three.module.min.js';
import { SHIPS } from './data.js';
import { makeSub, dispose } from './models.js';
import { makeShip, makeMissile, makeBase } from './shipyard.js';

// 空の表情。sky 天頂 / low 水平線 / sun 日ざし / sea 海の色 / at 太陽の方角と高さ
export const SKIES = {
  day: { sky: '#3f7fb5', low: '#c3d9e2', sun: '#fff3da', sea: '#123f50', power: 3.4, fill: 1.5, at: [0.7, 0.62], cloud: 0.5, night: 0 },
  dawn: { sky: '#3c5f8d', low: '#f6b98a', sun: '#ffb26b', sea: '#17394a', power: 3.2, fill: 1.1, at: [-0.55, 0.11], cloud: 0.6, night: 0 },
  dusk: { sky: '#27355f', low: '#ef7d4a', sun: '#ff8a4a', sea: '#16293c', power: 3, fill: 0.95, at: [0.5, 0.07], cloud: 0.72, night: 0.15 },
  storm: { sky: '#46545c', low: '#a3adae', sun: '#dfe8ea', sea: '#1c3238', power: 1.3, fill: 1.7, at: [0.3, 0.7], cloud: 1, night: 0 },
  night: { sky: '#050b1c', low: '#1d3350', sun: '#a9c6ff', sea: '#06131f', power: 1.25, fill: 0.55, at: [0.45, 0.3], cloud: 0.35, night: 1 },
};

const WAVES = [[0.6, 0.8, 62, 0.34], [-0.45, 0.9, 37, 0.2], [0.95, -0.3, 23, 0.12], [-0.85, -0.5, 14, 0.07]];   // 向きx, 向きz, 波長, 高さ
export const waveAt = (x, z, t) => WAVES.reduce((sum, [dx, dz, long, high]) => sum + Math.sin(((x * dx + z * dz) * 6.283) / long + t * Math.sqrt(61.6 / long)) * high, 0);

const SKY = /* glsl */`
  uniform vec3 skyTop; uniform vec3 skyLow; uniform vec3 sunColor; uniform vec3 sunAt; uniform float cloudy; uniform float night;
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float puff(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
  float clouds(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * puff(p); p = p * 2.07 + 5.3; a *= 0.5; } return s; }
  vec3 skyColor(vec3 dir) {
    float up = max(dir.y, 0.0);
    float near = max(dot(dir, sunAt), 0.0);
    vec3 c = mix(skyLow, skyTop, 1.0 - exp(-up * 4.2));
    c += sunColor * (pow(near, 6.0) * 0.22 + pow(near, 60.0) * 0.35) * (1.0 - night * 0.7);
    return c;
  }`;

// 1つの空と海をそろえた場面を作る。絵（gallery.js）でも、潜望鏡でも使う
export function makeScenery(lookId, small = false) {
  const look = SKIES[lookId];
  const scene = new THREE.Scene();
  const high = look.at[1];
  const sunAt = new THREE.Vector3(Math.sin(look.at[0]) * Math.cos(high), Math.sin(high), -Math.cos(look.at[0]) * Math.cos(high));
  const linear = (hex) => new THREE.Color(hex);
  const u = { time: { value: 0 }, eye: { value: new THREE.Vector3() }, skyTop: { value: linear(look.sky) }, skyLow: { value: linear(look.low) }, sunColor: { value: linear(look.sun) }, sunAt: { value: sunAt }, cloudy: { value: look.cloud }, night: { value: look.night }, seaColor: { value: linear(look.sea) } };
  const sun = new THREE.DirectionalLight(look.sun, look.power);
  sun.position.copy(sunAt).multiplyScalar(1000);
  scene.add(sun, new THREE.HemisphereLight(look.low, look.sea, look.fill * 1.5));
  // 太陽の反対の空からも弱い光が回りこみ、船の影の側も見える
  const bounce = new THREE.DirectionalLight(look.low, look.fill * 1.3);
  bounce.position.set(-sunAt.x, 0.5, -sunAt.z);
  scene.add(bounce);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: u,
    vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }',
    fragmentShader: `varying vec3 dir; uniform float time; ${SKY}
      void main() {
        vec3 d = normalize(dir); vec3 c = skyColor(d);
        float near = max(dot(d, sunAt), 0.0);
        c += sunColor * smoothstep(0.9995, 0.9998, near) * (night > 0.5 ? 1.6 : 7.0);
        if (night > 0.5 && d.y > 0.0) { vec2 g = floor(vec2(atan(d.x, d.z) * 190.0, d.y * 240.0)); float s = hash2(g); c += vec3(0.8, 0.9, 1.0) * step(0.9965, s) * (0.3 + 0.7 * fract(s * 91.0)); }
        if (d.y > 0.004) {
          vec2 p = d.xz / (d.y + 0.16) * 1.5 + time * 0.004;
          float k = smoothstep(0.62 - cloudy * 0.32, 0.92 - cloudy * 0.2, clouds(p));
          vec3 lit = mix(skyLow * 1.15, sunColor * (night > 0.5 ? 0.16 : 0.95), 0.35 + 0.4 * pow(near, 3.0));
          c = mix(c, lit * (0.62 + 0.5 * clouds(p + sunAt.xz * 0.25)), k * 0.8 * smoothstep(0.0, 0.1, d.y));
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -10;

  // 海：目の位置を中心に、近くを細かく、遠くを粗く張った円い網
  const rings = small ? 60 : 90;
  const spokes = small ? 90 : 144;
  const position = [];
  const index = [];
  for (let i = 0; i <= rings; i += 1) for (let j = 0; j <= spokes; j += 1) { const r = i ? 2 * 4600 ** (i / rings) : 0; const a = (j / spokes) * Math.PI * 2; position.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let i = 0; i < rings; i += 1) for (let j = 0; j < spokes; j += 1) { const a = i * (spokes + 1) + j; index.push(a, a + 1, a + spokes + 1, a + 1, a + spokes + 2, a + spokes + 1); }
  const net = new THREE.BufferGeometry();
  net.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  net.setIndex(index);
  const sea = new THREE.Mesh(net, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: u,
    vertexShader: `uniform float time; uniform vec3 eye; varying vec3 at;
      void main() { vec3 p = position + vec3(eye.x, 0.0, eye.z); float far = length(position.xz); float h = 0.0;
        ${WAVES.map(([dx, dz, long, top]) => `h += sin((p.x * ${dx.toFixed(3)} + p.z * ${dz.toFixed(3)}) * ${(6.283 / long).toFixed(5)} + time * ${Math.sqrt(61.6 / long).toFixed(4)}) * ${top.toFixed(3)};`).join('\n        ')}
        p.y = h * exp(-far * 0.0016); at = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float time; uniform vec3 seaColor; varying vec3 at; ${SKY}
      void main() {
        vec3 ray = at - cameraPosition; float far = length(ray); vec3 d = ray / far;
        vec2 slope = vec2(0.0); float k = 0.1, a = 0.42; vec2 q = vec2(0.6, 0.8); float crest = 0.0;
        for (int i = 0; i < 9; i++) {
          float fade = exp(-far * k * 0.0045);
          float ph = dot(at.xz, q) * k + time * sqrt(9.8 * k) + float(i) * 1.7 + 0.5 * sin(at.x * k * 0.31 + at.z * k * 0.23);
          slope += q * cos(ph) * a * 0.24 * fade; crest += sin(ph) * a * fade;
          q = mat2(0.36, 0.93, -0.93, 0.36) * q; k *= 1.55; a *= 0.86;
        }
        vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
        float facing = max(dot(-d, n), 0.0);
        float mirror = 0.03 + 0.97 * pow(1.0 - facing, 5.0);
        mirror *= mix(1.0, 0.55, clamp(far / 2500.0, 0.0, 1.0));
        vec3 r = reflect(d, n); r.y = abs(r.y);
        vec3 c = mix(seaColor * (0.75 + 0.5 * facing) + skyLow * 0.06, skyColor(normalize(r)), clamp(mirror, 0.0, 1.0));
        c += seaColor * vec3(0.5, 1.5, 1.4) * smoothstep(0.4, 1.8, crest) * 0.55;
        float spark = pow(max(dot(normalize(r), sunAt), 0.0), 220.0);
        c += sunColor * spark * (night > 0.5 ? 1.2 : 5.0);
        c = mix(c, vec3(0.85, 0.92, 0.94) * (0.35 + 0.65 * (1.0 - night)), smoothstep(1.55, 2.1, crest + puff(at.xz * 0.35) * 0.55) * 0.55 * exp(-far * 0.004));
        c = mix(c, skyColor(vec3(d.x, 0.0, d.z)), 1.0 - exp(-far * far * 0.000000028));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sea.frustumCulled = false;
  scene.add(dome, sea);

  // 遠くのものほど空の色にかすむ
  const hazy = (material) => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { skyTop: u.skyTop, skyLow: u.skyLow, sunColor: u.sunColor, sunAt: u.sunAt, cloudy: u.cloudy, night: u.night });
      shader.vertexShader = `varying vec3 hazeAt;\n${shader.vertexShader}`.replace('#include <fog_vertex>', '#include <fog_vertex>\n hazeAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = `varying vec3 hazeAt;\n${SKY}\n${shader.fragmentShader}`.replace('#include <opaque_fragment>', `#include <opaque_fragment>
        { vec3 ray = hazeAt - cameraPosition; float far = length(ray); gl_FragColor.rgb = mix(gl_FragColor.rgb, skyColor(normalize(vec3(ray.x, max(ray.y, 0.0), ray.z))), 1.0 - exp(-far * far * 0.000000028)); }`);
    };
    material.customProgramCacheKey = () => `hazy-${material.type}`;
    return material;
  };
  return { scene, sun, sunAt, look, hazy, update(time, eye) { u.time.value = time; u.eye.value.copy(eye); } };
}

// ─────────────────────────────── 水しぶき・炎・煙（ひとつの点の集まりで描く）

const TONES = { water: [0.86, 0.93, 0.95], fire: [3.2, 1.25, 0.3], flash: [5, 3.4, 1.7], smoke: [0.075, 0.07, 0.07], haze: [0.5, 0.52, 0.54], trail: [0.8, 0.8, 0.8] };
function makeParticles(scene, dark, max = 2600) {
  const seed = new Float32Array(max).map(() => Math.random() * 40);
  const at = new Float32Array(max * 3); const tone = new Float32Array(max * 4); const size = new Float32Array(max);
  const list = Array.from({ length: max }, () => null);
  let next = 0;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('tone', new THREE.BufferAttribute(tone, 4).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const uniforms = { scale: { value: 500 } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: 'attribute vec4 tone; attribute float size, seed; uniform float scale; varying vec4 c; varying float s; void main() { c = tone; s = seed; vec4 p = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(420.0, size * scale / max(0.5, -p.z)); }',
    fragmentShader: `varying vec4 c; varying float s;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float puff(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
        float n = puff(p * 1.7 + s) * 0.6 + puff(p * 4.1 + s * 3.0) * 0.4;   // もくもくした、むらのある形
        float a = smoothstep(r, r + 0.45, 0.35 + n * 0.95) * smoothstep(1.0, 0.75, r);
        float lit = 0.45 + 0.75 * n - 0.3 * p.y; gl_FragColor = vec4(c.rgb * lit, c.a * a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);
  const add = (kind, x, y, z, vx, vy, vz, life, from, to, fall = 0) => { list[next] = { kind, x, y, z, vx, vy, vz, age: 0, life, from, to, fall }; next = (next + 1) % max; };
  return {
    add, uniforms,
    update(dt) {
      for (let i = 0; i < max; i += 1) {
        const p = list[i];
        if (!p) { size[i] = 0; continue; }
        p.age += dt;
        const t = p.age / p.life;
        if (t >= 1 || (p.fall && p.y < -3)) { list[i] = null; size[i] = 0; continue; }
        p.vy -= p.fall * dt;
        const drag = Math.exp(-dt * (p.fall ? 0.25 : 0.8));
        p.vx *= drag; p.vz *= drag; if (!p.fall) p.vy *= drag;
        p.x += (p.vx + (p.fall ? 0 : 3.5)) * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        at[i * 3] = p.x; at[i * 3 + 1] = p.y; at[i * 3 + 2] = p.z;
        const c = TONES[p.kind];
        const k = p.kind === 'fire' ? Math.max(0.05, 1 - t * 1.2) : p.kind === 'water' || p.kind === 'haze' || p.kind === 'trail' ? dark : 1;
        tone[i * 4] = c[0] * k; tone[i * 4 + 1] = c[1] * k; tone[i * 4 + 2] = c[2] * k;
        tone[i * 4 + 3] = (p.kind === 'smoke' ? 0.55 : p.kind === 'haze' ? 0.18 : 0.8) * Math.min(1, t * 12) * (1 - t) ** 0.8;
        size[i] = p.from + (p.to - p.from) * Math.sqrt(t);
      }
      for (const name of ['position', 'tone', 'size']) geometry.attributes[name].needsUpdate = true;
    },
  };
}
const spread = (n) => (Math.random() - 0.5) * 2 * n;

// ─────────────────────────────── 陸地

function makeLand(ocean, hazy, snowy) {
  const step = 2;
  const n = Math.floor((ocean.size - 1) / step) + 1;
  const position = []; const color = []; const index = [];
  const [sand, grass, rock, snow] = ['#a69a78', '#4c5b3a', '#5c5a55', '#e4ebee'].map((one) => new THREE.Color(one));
  const c = new THREE.Color();
  const D = (i, j) => ocean.grid[Math.min(ocean.size - 1, Math.max(0, j * step)) * ocean.size + Math.min(ocean.size - 1, Math.max(0, i * step))];
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
    const h = -D(i, j);
    position.push(i * step * ocean.cell - ocean.reach, Math.max(-14, h), j * step * ocean.cell - ocean.reach);
    const steep = Math.hypot(D(i + 1, j) - D(i - 1, j), D(i, j + 1) - D(i, j - 1)) / (4 * ocean.cell);
    c.copy(sand).lerp(grass, THREE.MathUtils.smoothstep(h, 5, 26)).lerp(rock, THREE.MathUtils.smoothstep(steep, 0.12, 0.42));
    if (snowy) c.lerp(snow, THREE.MathUtils.smoothstep(h, 60, 190) * (1 - THREE.MathUtils.smoothstep(steep, 0.5, 0.9) * 0.6));
    else c.lerp(rock, THREE.MathUtils.smoothstep(h, 140, 300) * 0.6);
    color.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < n - 1; j += 1) for (let i = 0; i < n - 1; i += 1) {
    if (Math.min(D(i, j), D(i + 1, j), D(i, j + 1), D(i + 1, j + 1)) > 3) continue;
    const a = j * n + i;
    index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
  }
  if (!index.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, hazy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })));
}

// 航跡：艦尾から広がる白い帯
let foam = null;
function wakeTexture() {
  if (foam) return foam;
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 512;
  const c = canvas.getContext('2d');
  for (let i = 0; i < 5200; i += 1) {
    const t = Math.random() ** 1.4;
    const half = 12 + t * 50;
    const edge = Math.random() < 0.45;
    const x = 64 + (edge ? (Math.random() < 0.5 ? -1 : 1) * half * (0.85 + Math.random() * 0.15) : spread(half * 0.7));
    c.fillStyle = `rgba(255, 255, 255, ${(edge ? 0.5 : 0.3) * (1 - t) ** 1.2})`;
    c.beginPath(); c.arc(x, t * 512, 1 + Math.random() * 3.5, 0, 7); c.fill();
  }
  foam = new THREE.CanvasTexture(canvas);
  return foam;
}
export function makeWake(spec, dark = 1) {
  const long = spec.length * 2.6;
  const geometry = new THREE.PlaneGeometry(spec.beam * 5, long);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: wakeTexture(), color: new THREE.Color(dark, dark, dark), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  mesh.position.set(0, 0.9, long / 2 - spec.length * 0.42);
  mesh.renderOrder = 2;
  return mesh;
}

// ─────────────────────────────── 作戦中の海の上

let top = null;
export function startSurface(battle, skyId, light) {
  if (top) { top.scenery.scene.traverse((one) => { if (one.geometry) one.geometry.dispose(); if (one.material) one.material.dispose(); }); top = null; }
  const scenery = makeScenery(skyId, light);
  const dark = 1 - scenery.look.night * 0.78;
  const { scene } = scenery;
  const land = makeLand(battle.ocean, scenery.hazy, battle.ocean.mapId === 'fjord');
  if (land) scene.add(land);
  top = { scenery, dark, battle, units: new Map(), missiles: new Map(), bases: [], particles: makeParticles(scene, dark, light ? 1500 : 2600), camera: new THREE.PerspectiveCamera(30, 1, 0.5, 14000), eye: new THREE.Vector3(), time: 0, shake: 0, flash: new THREE.PointLight('#ffc27a', 0, 2500, 1) };
  scene.add(top.flash);
  for (const base of battle.bases || []) {
    const model = makeBase(base.kind, scenery.hazy);
    model.position.set(base.x, base.high, base.z);
    model.scale.setScalar(1.35);
    model.rotation.y = -base.face;
    scene.add(model);
    top.bases.push(model);
  }
}

// 命中や爆発。y は海面からの高さ
export function surfaceBlast(x, z, y, kind) {
  if (!top) return;
  const { add } = top.particles;
  const far = Math.hypot(x - top.camera.position.x, z - top.camera.position.z);
  top.shake = Math.max(top.shake, Math.min(1, 260 / Math.max(80, far)));
  if (kind === 'torpedo') for (let i = 0; i < 300; i += 1) { const a = Math.random() * 6.28; const r = Math.random(); add('water', x + spread(7), 0, z + spread(7), Math.cos(a) * r * 14, 20 + (1 - r * 0.7) * 52 * Math.random(), Math.sin(a) * r * 14, 6, 7, 21, 15); }
  if (kind === 'charge') for (let i = 0; i < 90; i += 1) { const a = Math.random() * 6.28; const r = Math.random(); add('water', x + spread(5), 0, z + spread(5), Math.cos(a) * r * 9, 12 + 20 * Math.random(), Math.sin(a) * r * 9, 3.5, 3, 9, 14); }
  if (kind === 'torpedo' || kind === 'fire') {
    for (let i = 0; i < 26; i += 1) add('flash', x + spread(7), y + 6 + spread(6), z + spread(7), spread(16), 10 + Math.random() * 22, spread(16), 0.7, 10, 30);
    for (let i = 0; i < 110; i += 1) add('fire', x + spread(11), y + 5 + Math.random() * 10, z + spread(11), spread(20), 10 + Math.random() * 34, spread(20), 1 + Math.random() * 1.8, 8, 27);
    for (let i = 0; i < 80; i += 1) add('smoke', x + spread(12), y + 8 + Math.random() * 14, z + spread(12), spread(13), 9 + Math.random() * 34, spread(13), 6 + Math.random() * 7, 10, 48);
    top.flash.position.set(x, y + 18, z);
    top.flash.intensity = 260000;
  }
}
const inMap = (map, items, make) => {
  const keep = new Set(items.map((one) => one.id));
  for (const item of items) if (!map.has(item.id)) { const model = make(item); map.set(item.id, model); top.scenery.scene.add(model); }
  for (const [id, model] of map) if (!keep.has(id)) { top.scenery.scene.remove(model); dispose(model); map.delete(id); }
};

// 船・ミサイル・煙を、いまの計算の状態に合わせる
function moveUnits(dt, sdt) {
  const { battle, particles, scenery, time } = top;
  const { add } = particles;
  // 水面に出ている艦だけを描く。遠い船も、水平線の影として見える
  const seen = battle.subs.filter((sub) => (sub.ship ? !sub.dead || sub.depth < sub.spec.length * 0.4 : sub.depth < 13 && sub.id !== 1));
  inMap(top.units, seen, (sub) => {
    if (!sub.ship) return makeSub(sub.type, scenery.hazy, sub);
    const model = makeShip(sub.type, scenery.hazy);
    const wake = makeWake(sub.spec, top.dark);
    model.add(wake);
    model.userData.wake = wake;
    return model;
  });
  for (const sub of seen) {
    const model = top.units.get(sub.id);
    const swell = sub.ship ? 90 / sub.spec.length : 1;
    model.position.set(sub.x, sub.ship ? sub.spec.draft * 0.6 - sub.depth + waveAt(sub.x, sub.z, time) * 0.3 * swell : -sub.depth, sub.z);
    model.rotation.set(-(sub.pitch || 0) + Math.sin(time * 0.6 + sub.id) * 0.008 * swell, -sub.heading, -(sub.list || 0) + Math.sin(time * 0.45 + sub.id * 2) * 0.014 * swell, 'YXZ');
    if (!sub.ship) continue;
    model.userData.wake.visible = !sub.dead && sub.speed > 2;
    model.userData.wake.material.opacity = Math.min(0.85, sub.speed / 22);
    model.userData.wake.position.y = 0.9 - model.position.y;
    for (const radar of model.userData.radars || []) radar.rotation.y += dt * 1.6;
    const c = Math.cos(sub.heading); const s = Math.sin(sub.heading);
    const world = ([x, y, z]) => [sub.x + x * c - z * s, y + model.position.y, sub.z + x * s + z * c];
    if (!sub.dead) for (const spot of model.userData.smoke || []) if (Math.random() < dt * 7) add('haze', ...world(spot), spread(1), 5, spread(1), 5, 5, 26);
    // 傷ついた船は燃えつづける
    if (sub.flood > 0 && sub.depth < sub.spec.length * 0.14) {
      const [x, y, z] = world([0, 11, (sub.wound ?? 0) * sub.spec.length]);
      if (Math.random() < dt * 22) add('fire', x + spread(5), y, z + spread(5), spread(3), 9, spread(3), 0.9, 6, 13);
      if (Math.random() < dt * 14) add('smoke', x + spread(5), y + 5, z + spread(5), spread(3), 13, spread(3), 11, 10, 58);
    }
    if (sub.dead && Math.random() < dt * 30) add('water', sub.x + spread(sub.spec.length * 0.3) * s, 0, sub.z - spread(sub.spec.length * 0.3) * c, spread(4), 8 + Math.random() * 9, spread(4), 2.4, 4, 11, 12);
  }
  const flying = [...battle.missiles, ...battle.rockets.filter((rocket) => rocket.y >= 0)];   // 巡航ミサイルと、対潜ミサイル
  inMap(top.missiles, flying, () => { const m = makeMissile(scenery.hazy); m.scale.setScalar(1.8); return m; });
  for (const missile of flying) {
    const model = top.missiles.get(missile.id);
    model.position.set(missile.x, missile.y, missile.z);
    model.rotation.set(missile.pitch, -missile.heading, 0, 'YXZ');
    const back = Math.min(missile.v * sdt, 90);
    const rocket = missile.age < 4.5;   // はじめの数秒は、ロケットで押し上げる
    const n = rocket ? 10 : 3;
    for (let i = 0; i < n; i += 1) {
      const k = 6 + (i / n) * back;
      const x = missile.x - Math.sin(missile.heading) * Math.cos(missile.pitch) * k; const z = missile.z + Math.cos(missile.heading) * Math.cos(missile.pitch) * k; const y = missile.y - Math.sin(missile.pitch) * k;
      if (y < 0) continue;
      add(rocket ? 'fire' : 'flash', x, y, z, 0, 0, 0, rocket ? 0.35 : 0.08, rocket ? 3.4 : 1.6, rocket ? 5 : 1);
      add('trail', x, y, z, spread(1.5), spread(1.5), spread(1.5), rocket ? 5 : 1.6, rocket ? 4 : 1.2, rocket ? 16 : 5);
    }
    if (missile.y < 3 || missile.age < 0.5) for (let i = 0; i < 12; i += 1) add('water', missile.x + spread(4), 0, missile.z + spread(4), spread(9), 14 + Math.random() * 18, spread(9), 2.6, 3, 9, 15);
  }
  (battle.bases || []).forEach((base, i) => {
    const model = top.bases[i];
    if (model.userData.spin && base.hp > 0) model.userData.spin.rotation.y += dt * 0.9;
    if (base.hp >= base.full) return;
    for (let k = 0; k < base.full - base.hp; k += 1) {
      const x = base.x + Math.sin(k * 2.4 + 1) * 45; const z = base.z + Math.cos(k * 2.4 + 1) * 28;
      if (Math.random() < dt * 24) add('fire', x + spread(9), base.high + 9, z + spread(9), spread(4), 13, spread(4), 1.2, 9, 20);
      if (Math.random() < dt * 14) add('smoke', x + spread(8), base.high + 20, z + spread(8), spread(4), 17, spread(4), 14, 16, 90);
    }
    if (base.hp <= 0) model.scale.y = Math.max(0.35, model.scale.y - dt * 0.3);
  });
}

// lens: { x, y, z, bearing, pitch, fov, shift 円の中心のずれ（画面の高さに対する割合） } 。海面すれすれなら、波が視界を洗う
export function drawSurface(renderer, lens, dt, sdt) {
  const { camera, scenery, particles } = top;
  top.time += Math.min(0.2, dt);
  moveUnits(dt, sdt);
  particles.update(dt);
  const h = innerHeight;
  camera.aspect = innerWidth / h;
  camera.fov = lens.fov;
  const wash = lens.y < 8 ? waveAt(lens.x, lens.z, top.time) * 0.5 : 0;
  top.shake *= Math.exp(-dt * 2.6);
  const s = top.shake * 1.4;
  camera.position.set(lens.x + spread(s), Math.max(lens.y < 8 ? 1.4 : 2, lens.y + wash + spread(s)), lens.z + spread(s));
  camera.rotation.set(lens.pitch, -lens.bearing, lens.y < 8 ? Math.sin(top.time * 0.7) * 0.012 : 0, 'YXZ');
  camera.setViewOffset(innerWidth, h, 0, h * (lens.shift || 0), innerWidth, h);
  camera.updateMatrixWorld();
  particles.uniforms.scale.value = (h * renderer.getPixelRatio()) / (2 * Math.tan((lens.fov * Math.PI) / 360));
  top.flash.intensity *= Math.exp(-dt * 5);
  scenery.update(top.time, camera.position);
  renderer.render(scenery.scene, camera);
}

const probe = new THREE.Vector3();
export function surfaceProject(x, y, z) {
  if (!top) return null;
  probe.set(x, y, z).project(top.camera);
  return probe.z > 1 ? null : { x: (probe.x * 0.5 + 0.5) * innerWidth, y: (0.5 - probe.y * 0.5) * innerHeight };
}
export const shipHigh = (type) => ({ cargo: 34, frigate: 30, destroyer: 36, battleship: 52, carrier: 44 }[type] || SHIPS[type].beam);
