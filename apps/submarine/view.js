// 無音潜航：海の中の景色（水・海底・光・泡・爆発）と、艦の姿を描く部分。
// 計算（engine.js）の深さ depth は、3D空間では y = -depth になる。
import * as THREE from './three.module.min.js';
import { SUBS, KNOT } from './data.js';
import { fbm, seeded } from './ocean.js';
import { makeSub, makeGhost, makeTorpedo, dispose, setFine } from './models.js';
import { makeShip, makeMine, shipOutline } from './shipyard.js';
import { startSurface, drawSurface } from './surface.js';

// ─────────────────────────────── 水の色
// 遠くのものが水の色にとけ込む「霧」を、見る向きで変える（上は明るく、下は暗い）
const WATER = /* glsl */`
  vec3 waterTint(vec3 base, vec3 dir) {
    float up = dir.y;
    vec3 c = base * mix(1.0, 0.42, smoothstep(0.0, -0.75, up));
    return mix(c, base * 2.7 + vec3(0.02, 0.06, 0.07), smoothstep(-0.05, 1.0, up) * 0.75);
  }`;
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogRay;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = length(mvPosition.xyz); vFogRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogRay; uniform float fogDensity;\n${WATER}\n#endif`;
// 明るさの変換より前に水の色を混ぜる（後で混ぜると、遠くの地形と背景の色がずれて境目が見える）
THREE.ShaderChunk.fog_fragment = '';
THREE.ShaderChunk.opaque_fragment += `
#ifdef USE_FOG
  float fogAmount = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  // 赤い光から先に水に吸われる
  gl_FragColor.rgb *= exp(-vFogDepth * vec3(0.0028, 0.0007, 0.0005));
  // three.js は霧の色を表示用の値で渡してくるので、計算用の明るさに戻す
  gl_FragColor.rgb = mix(gl_FragColor.rgb, waterTint(pow(fogColor, vec3(2.2)), normalize(vFogRay)), fogAmount);
#endif`;

const shared = { time: { value: 0 } };

// 海面のゆらぎが集めた光の網目（コースティクス）を、上を向いた面に映す
const CAUSTIC = /* glsl */`
  uniform float seaTime; varying vec3 vSea;
  float causticNet(vec2 p) {
    float t = seaTime * 0.35; vec2 i = p; float c = 1.0;
    for (int n = 0; n < 4; n++) {
      float k = t * (1.0 - 3.2 / float(n + 1));
      i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + k) / 0.006), p.y / (cos(i.y + k) / 0.006)));
    }
    c = 1.17 - pow(c / 4.0, 1.4);
    return clamp(pow(abs(c), 8.0), 0.0, 1.6);
  }`;
function underwater(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.seaTime = shared.time;
    shader.vertexShader = `varying vec3 vSea;\n${shader.vertexShader}`.replace('#include <fog_vertex>', '#include <fog_vertex>\n vec4 seaAt = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n seaAt = instanceMatrix * seaAt;\n#endif\n vSea = (modelMatrix * seaAt).xyz;');
    shader.fragmentShader = `${CAUSTIC}\n${shader.fragmentShader}`.replace('#include <opaque_fragment>', `
      float shallow = smoothstep(-210.0, -12.0, vSea.y);
      if (shallow > 0.0) {
        vec3 upward = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        float net = causticNet(mod(vSea.xz * 0.085 + vSea.y * 0.02, 6.28318) - 250.0);
        outgoingLight += (diffuseColor.rgb * 5.0 + 0.012) * vec3(0.5, 0.95, 1.0) * net * shallow * max(upward.y, 0.0) * 0.55;
      }
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `underwater-${material.type}`;
  return material;
}

// ─────────────────────────────── 画面の土台

let renderer;
let scene;
let camera;
let world = null;
let quality = 1;
let light = false;   // 軽い描画（スマホ向け）：影を省き、画素と粒を減らす
const maxQuality = () => Math.min(light ? 1.35 : 1.75, window.devicePixelRatio || 1);
const sunColor = new THREE.Color('#bfeaf2');

export function setLight(value) {
  light = value;
  setFine(light ? 0.5 : 1);
  quality = maxQuality();
  if (renderer) { renderer.shadowMap.enabled = !light; resize(); }
}

export function initView(canvas, lightly) {
  light = lightly;
  setFine(light ? 0.5 : 1);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !light, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = !light;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  camera = new THREE.PerspectiveCamera(55, 1, 1.5, 9000);
  quality = maxQuality();
  resize();
  window.addEventListener('resize', resize);
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
}

function resize() {
  renderer.setPixelRatio(quality);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = innerWidth < innerHeight ? 66 : 52;
  camera.updateProjectionMatrix();
}
// 動きが重い端末では、描く細かさを下げる
export function lowerQuality() {
  if (quality <= 0.7) return false;
  quality = Math.max(0.7, quality - 0.3);
  if (quality < 1.1) renderer.shadowMap.enabled = false;
  resize();
  return true;
}

function baseScene(waterColor) {
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(waterColor, 0.0017);
  const hemi = new THREE.HemisphereLight('#a9dbe4', '#17404a', 1.5);
  const sun = new THREE.DirectionalLight(sunColor, 3.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.002;
  sun.shadow.normalBias = 0.25;
  const rim = new THREE.DirectionalLight('#6fc3d6', 1.5);
  scene.add(hemi, sun, sun.target, rim, rim.target);
  const back = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { base: { value: scene.fog.color } },
    vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }',
    fragmentShader: `uniform vec3 base; varying vec3 dir; ${WATER}
      void main() { gl_FragColor = vec4(waterTint(base, normalize(dir)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  back.frustumCulled = false;
  back.renderOrder = -10;
  scene.add(back);
  return { hemi, sun, rim };
}

const setShadowBox = (sun, size) => {
  Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: size * 6 });
  sun.shadow.camera.updateProjectionMatrix();
};

// ─────────────────────────────── 海底と海面

function groundTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  const image = c.createImageData(size, size);
  // 端がつながるように、2方向の輪の上でノイズを読む
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const tile = (s) => {
      const u = x / size * s;
      const v = y / size * s;
      const a = fbm(u, v, 3, 5) * (1 - x / size) + fbm(u - s, v, 3, 5) * (x / size);
      const b = fbm(u, v - s, 3, 5) * (1 - x / size) + fbm(u - s, v - s, 3, 5) * (x / size);
      return a * (1 - y / size) + b * (y / size);
    };
    const g = 128 + tile(7) * 120 + tile(34) * 60;
    image.data.set([g, g, g, 255], (y * size + x) * 4);
  }
  c.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
let ground = null;

function makeSeabed(ocean) {
  const group = new THREE.Group();
  ground ||= groundTexture();
  const material = underwater(light ? new THREE.MeshLambertMaterial({ vertexColors: true, map: ground }) : new THREE.MeshStandardMaterial({ vertexColors: true, map: ground, bumpMap: ground, bumpScale: 5, roughness: 0.95 }));
  const sand = new THREE.Color('#c2b88f');
  const mud = new THREE.Color('#86958a');
  const rock = new THREE.Color('#626c68');
  const weed = new THREE.Color('#75904f');
  const color = new THREE.Color();
  const blocks = 8;
  const cells = (ocean.size - 1) / blocks;
  const n = cells + 1;
  for (let bz = 0; bz < blocks; bz += 1) for (let bx = 0; bx < blocks; bx += 1) {
    const position = new Float32Array(n * n * 3);
    const normal = new Float32Array(n * n * 3);
    const colors = new Float32Array(n * n * 3);
    const uv = new Float32Array(n * n * 2);
    const index = [];
    for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
      const gx = bx * cells + i;
      const gz = bz * cells + j;
      const at = (x, z) => ocean.grid[Math.min(ocean.size - 1, Math.max(0, z)) * ocean.size + Math.min(ocean.size - 1, Math.max(0, x))];
      const x = gx * ocean.cell - ocean.reach;
      const z = gz * ocean.cell - ocean.reach;
      const d = at(gx, gz);
      const nx = (at(gx + 1, gz) - at(gx - 1, gz)) / (2 * ocean.cell);
      const nz = (at(gx, gz + 1) - at(gx, gz - 1)) / (2 * ocean.cell);
      const len = Math.hypot(nx, 1, nz);
      const k = j * n + i;
      position.set([x, -d, z], k * 3);
      normal.set([nx / len, 1 / len, nz / len], k * 3);
      uv.set([x / 90, z / 90], k * 2);
      const steep = Math.hypot(nx, nz);
      const patch = fbm(x / 300, z / 300, 21, 3);
      color.copy(sand).lerp(mud, THREE.MathUtils.clamp(d / 420 + patch * 0.7, 0, 1));
      if (d < 130) color.lerp(weed, THREE.MathUtils.clamp((130 - d) / 90 + patch, 0, 0.75));
      color.lerp(rock, THREE.MathUtils.smoothstep(steep + patch * 0.25, 0.28, 0.75));
      colors.set([color.r, color.g, color.b], k * 3);
      if (i < cells && j < cells) index.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  // 岩
  const rand = seeded(ocean.seed + 4);
  const stone = new THREE.SphereGeometry(1, 16, 11);
  const p = stone.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const k = 1 + fbm(p.getX(i) * 1.7 + 9, p.getY(i) * 1.7 + p.getZ(i) * 2.3, 4, 3) * 0.75;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.72, p.getZ(i) * k);
  }
  stone.computeVertexNormals();
  // 岩は広い海に散らばるので、区切りごとに分けて、見えない分は描かない
  const rocks = underwater(new THREE.MeshLambertMaterial({ color: '#3c423e', map: ground }));
  const matrix = new THREE.Matrix4();
  for (let bz = 0; bz < 6; bz += 1) for (let bx = 0; bx < 6; bx += 1) {
    const many = new THREE.InstancedMesh(stone, rocks, 60);
    for (let i = 0; i < 60; i += 1) {
      const span = (ocean.reach * 2) / 6;
      const x = (bx + rand()) * span - ocean.reach;
      const z = (bz + rand()) * span - ocean.reach;
      const s = 3 + rand() ** 4 * 34;
      matrix.compose(new THREE.Vector3(x, -ocean.floor(x, z) + s * 0.1, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 0.5, rand() * 6, rand() * 0.5)), new THREE.Vector3(s * (0.8 + rand() * 0.6), s, s));
      many.setMatrixAt(i, matrix);
    }
    many.computeBoundingSphere();
    group.add(many);
  }
  return group;
}

// 下から見上げた海面
function makeSurface() {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { time: shared.time, base: { value: scene.fog.color } },
    vertexShader: 'varying vec3 at; void main() { at = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0); }',
    fragmentShader: `uniform float time; uniform vec3 base; varying vec3 at; ${WATER}
      float wave(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * (1.0 - abs(sin(p.x + time * 0.7) * cos(p.y - time * 0.5))); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.52; } return s; }
      void main() {
        vec3 ray = at - cameraPosition; float far = length(ray); vec3 dir = ray / far;
        float w = wave(at.xz * 0.03);
        float glint = pow(clamp(w, 0.0, 1.0), 7.0) * 2.2;
        float window = smoothstep(0.55, 0.8, abs(dir.y) + (w - 0.6) * 0.35);
        vec3 c = mix(base * 1.7, vec3(0.62, 0.9, 0.95), window) + glint * vec3(0.45, 0.6, 0.6) * (0.25 + window);
        float fade = exp(-far * far * 0.0000032);
        gl_FragColor = vec4(mix(waterTint(base, dir), c, fade), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -5;
  return mesh;
}

// 差しこむ光の筋
function makeRays() {
  const group = new THREE.Group();
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: shared.time, power: { value: 1 } },
    vertexShader: 'varying vec2 u; varying float seed; void main() { u = uv; seed = modelMatrix[3].x * 0.013 + modelMatrix[3].z * 0.017; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, power; varying vec2 u; varying float seed;
      void main() { float edge = pow(sin(u.x * 3.14159), 2.0); float beat = 0.55 + 0.45 * sin(time * 0.4 + seed * 9.0);
        float a = edge * smoothstep(0.0, 0.9, u.y) * beat * 0.075 * power; gl_FragColor = vec4(vec3(0.55, 0.95, 1.0) * a, 1.0); }`,
  });
  const rand = seeded(8);
  for (let i = 0; i < 18; i += 1) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(14 + rand() * 34, 330), material);
    ray.userData.at = [(rand() * 2 - 1) * 330, (rand() * 2 - 1) * 330];
    ray.rotation.set(0.12, 0, 0.16 + rand() * 0.05);
    group.add(ray);
  }
  group.userData.material = material;
  return group;
}

// 水中をただよう細かな粒（マリンスノー）。カメラのまわりだけに、くり返し並べる
function makeSnow() {
  const count = light ? 700 : 1500;
  const span = 260;
  const position = new Float32Array(count * 3);
  for (let i = 0; i < position.length; i += 1) position[i] = Math.random() * span;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: shared.time, scale: { value: 1 }, glow: { value: 1 } },
    vertexShader: `uniform float time, scale; varying float a;
      void main() { vec3 p = position + vec3(sin(time * 0.1 + position.y) * 3.0, -time * 0.5, 0.0);
        p = mod(p - cameraPosition, ${span}.0) - ${span / 2}.0; float far = length(p);
        vec4 v = viewMatrix * vec4(p + cameraPosition, 1.0); gl_Position = projectionMatrix * v;
        gl_PointSize = clamp(scale * (0.5 + fract(position.x * 7.0)) * 260.0 / far, 1.0, 5.0 * scale); a = smoothstep(130.0, 40.0, far) * smoothstep(4.0, 20.0, far); }`,
    fragmentShader: 'uniform float glow; varying float a; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(0.72, 0.9, 0.9, a * smoothstep(0.5, 0.1, d) * 0.42 * glow); }',
  }));
  points.frustumCulled = false;
  return points;
}

// ─────────────────────────────── 泡（まとめて1つの Points で描く）

const BUBBLES = 5200;
function makeBubbles() {
  const geometry = new THREE.BufferGeometry();
  const data = { start: new Float32Array(BUBBLES * 3), move: new Float32Array(BUBBLES * 3), life: new Float32Array(BUBBLES * 4) };
  geometry.setAttribute('position', new THREE.BufferAttribute(data.start, 3));
  geometry.setAttribute('move', new THREE.BufferAttribute(data.move, 3));
  geometry.setAttribute('life', new THREE.BufferAttribute(data.life, 4));   // 生まれた時刻・寿命・大きさ・明るさ
  data.life.fill(-99);
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: shared.time, scale: { value: 1 }, base: { value: scene.fog.color } },
    vertexShader: `attribute vec3 move; attribute vec4 life; uniform float time, scale; varying float a, lit;
      void main() { float t = time - life.x; float k = t / life.y;
        vec3 p = position + move * (1.0 - exp(-t * 1.1)) / 1.1 + vec3(sin(t * 3.0 + position.x), t * 2.6 + t * t * 0.3, cos(t * 2.6 + position.z)) * min(1.0, t);
        p.y = min(p.y, -0.5);
        vec4 v = viewMatrix * vec4(p, 1.0); float far = length(v.xyz); gl_Position = projectionMatrix * v;
        gl_PointSize = (k < 0.0 || k > 1.0) ? 0.0 : clamp(scale * life.z * (0.5 + k * 1.3) * 620.0 / far, 1.0, 90.0 * scale);
        a = (k < 0.0 || k > 1.0) ? 0.0 : (1.0 - k) * min(1.0, k * 12.0) * exp(-far * far * 0.0000022) * smoothstep(2.0, 16.0, far); lit = life.w; }`,
    fragmentShader: `uniform vec3 base; varying float a, lit; void main() { vec2 q = gl_PointCoord - 0.5; float d = length(q); if (d > 0.5) discard;
        float rim = smoothstep(0.2, 0.48, d) * 0.7 + 0.3; float spark = smoothstep(0.2, 0.0, length(q - vec2(-0.14, -0.16)));
        vec3 c = mix(base * 2.6 + 0.1, vec3(0.85, 0.97, 1.0), 0.35 + 0.4 * lit) + spark * 0.5; c = mix(c, vec3(1.0, 0.62, 0.25) * 1.6, max(0.0, lit - 1.0));
        gl_FragColor = vec4(c, a * rim * smoothstep(0.5, 0.42, d) * 0.6); }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 4;
  let next = 0;
  const add = (x, y, z, vx, vy, vz, life, size, lit = 0.5) => {
    const i = next;
    next = (next + 1) % BUBBLES;
    data.start.set([x, y, z], i * 3);
    data.move.set([vx, vy, vz], i * 3);
    data.life.set([shared.time.value, life, size, lit], i * 4);
    points.userData.dirty = true;
  };
  points.userData = { add, flush() { if (points.userData.dirty) { for (const name of ['position', 'move', 'life']) geometry.attributes[name].needsUpdate = true; points.userData.dirty = false; } } };
  return points;
}

const spray = (n, x, y, z, speed, life, size, lit) => {
  for (let i = 0; i < n; i += 1) {
    const u = Math.random() * 2 - 1;
    const a = Math.random() * 6.283;
    const s = Math.sqrt(1 - u * u);
    const v = speed * (0.35 + Math.random() * 0.8);
    world.bubbles.userData.add(x, y, z, s * Math.cos(a) * v, u * v, s * Math.sin(a) * v, life * (0.5 + Math.random() * 0.8), size * (0.5 + Math.random()), lit);
  }
};

// ふちが光る、広がる球（探信音の波面・爆発の気泡）
function shell(color, opacity, power) {
  return new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { color: { value: new THREE.Color(color) }, opacity: { value: opacity } },
    vertexShader: 'varying vec3 n, v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform vec3 color; uniform float opacity; varying vec3 n, v; void main() { float f = pow(1.0 - abs(dot(normalize(n), normalize(v))), ${power.toFixed(1)}); gl_FragColor = vec4(color * f * opacity, 1.0); }`,
  }));
}

// ─────────────────────────────── 戦いの場面

export function startBattle(battle) {
  clear();
  const { map } = battle.ocean;
  const lights = baseScene(new THREE.Color(map.water));
  world = { mode: 'battle', battle, lights, tint: new THREE.Color(map.water), subs: new Map(), torpedoes: new Map(), decoys: new Map(), ghosts: new Map(), waves: new Map(), blasts: [], shake: 0, at: new THREE.Vector3(), cam: null };
  scene.add(makeSeabed(battle.ocean));
  scene.add(makeSurface());
  world.rays = makeRays();
  world.snow = makeSnow();
  world.bubbles = makeBubbles();
  scene.add(world.rays, world.snow, world.bubbles);
  // 管制海域：海底から立つ、うすい光の壁
  world.walls = (battle.mission ? [battle.zone] : battle.areas).map((area) => { const wall = new THREE.Mesh(new THREE.CylinderGeometry(area.r, area.r, 700, 72, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Color('#9fdfe8') } },
    vertexShader: 'varying vec2 u; varying float far; void main() { u = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); far = length(p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 color; varying vec2 u; varying float far; void main() { float s = step(0.94, fract(u.x * 72.0)) + step(0.985, fract(u.y * 14.0)); gl_FragColor = vec4(color * s * 0.22 * exp(-far * far * 0.0000009), 1.0); }',
  })); wall.position.set(area.x, -350, area.z); wall.userData.area = area; scene.add(wall); return wall; });
  Object.assign(world, { mines: new Map(), charges: new Map() });
  if (battle.sky) startSurface(battle, battle.sky, light);   // 水上の船が出る戦いでは、海の上の景色も用意する
  world.flash = new THREE.PointLight('#ffd9a0', 0, 900, 1.2);
  scene.add(world.flash);
  const me = battle.subs[0];
  setShadowBox(lights.sun, me.spec.length * 0.62);
  world.at.set(me.x, -me.depth, me.z);
}

function clear() {
  if (!scene) return;
  dispose(scene);
  world = null;
}

const place = (object, o) => {
  object.position.set(o.x, -o.depth, o.z);
  object.rotation.set(-(o.pitch || 0), -o.heading, -(o.yaw || 0) * 5, 'YXZ');
};

// 使わなくなったものを消しながら、いまある物の数だけ3Dの形をそろえる
function sync(map, items, make) {
  const keep = new Set();
  for (const item of items) {
    keep.add(item.id);
    if (!map.has(item.id)) { const object = make(item); map.set(item.id, object); scene.add(object); }
  }
  for (const [id, object] of map) if (!keep.has(id)) { scene.remove(object); dispose(object); map.delete(id); }
}

export function blast(x, z, depth, big) {
  if (!world) return;
  const at = new THREE.Vector3(x, -depth, z);
  const core = shell('#ffe2b0', big ? 2.4 : 1.3, 0.6);
  const wave = shell('#bff2ff', 0.3, 5);
  core.position.copy(at);
  wave.position.copy(at);
  scene.add(core, wave);
  world.blasts.push({ core, wave, age: 0, big });
  spray((big ? 420 : 200) * (light ? 0.5 : 1), x, -depth, z, big ? 34 : 22, 6, 2.6, 0.9);
  spray(big ? 130 : 50, x, -depth, z, 15, 0.9, 4, 1.9);
  const far = at.distanceTo(camera.position);
  world.shake = Math.max(world.shake, Math.min(1, 260 / Math.max(60, far)) * (big ? 1 : 0.6));
  world.flash.position.copy(at);
  world.flash.intensity = big ? 90000 : 45000;
}
export function burst(sub, n = 160) { if (world) spray(n, sub.x, -sub.depth, sub.z, 16, 5, 2.2, 0.7); }

// view: { bearing, pitch, far, subject } 。dt は実際の秒、sdt は進んだゲーム内の秒
export function drawBattle(view, me, dt, sdt) {
  const { battle, bubbles, lights } = world;
  shared.time.value += dt;
  const scale = renderer.getPixelRatio();
  bubbles.material.uniforms.scale.value = scale;
  world.snow.material.uniforms.scale.value = scale;

  // 見える距離にいる艦だけ姿を描く
  const near = battle.subs.filter((sub) => sub === me || Math.hypot(sub.x - me.x, sub.z - me.z) < 1500 || (view.subject !== me && Math.hypot(sub.x - view.subject.x, sub.z - view.subject.z) < 1300));
  sync(world.subs, near, (sub) => (sub.ship ? makeShip(sub.type, underwater) : makeSub(sub.type, underwater, sub)));
  for (const sub of near) {
    const model = world.subs.get(sub.id);
    place(model, sub);
    if (sub.ship) { model.position.y += sub.spec.draft * 0.6; model.rotation.z = -(sub.list || 0); }   // 船の形は水線が高さ0
    const { screws, rudders, bowPlanes } = model.userData;
    const spin = sub.speed * sdt * (9 / Math.sqrt(sub.spec.beam)) * 0.35;
    screws.forEach((screw, i) => { screw.rotation.z += Math.min(1.2, spin) * (i ? -1 : 1); });
    rudders.forEach((fin, i) => { fin.rotation.y = sub.rudder * 0.5 * (i ? -1 : 1); });
    bowPlanes.forEach((fin) => { fin.rotation.x = clampAngle((sub.targetDepth - sub.depth) / 60) * 0.35; });
    // 泡：キャビテーション・タンクの空気・破れ目・沈んでいく艦
    const f = { x: Math.sin(sub.heading), z: -Math.cos(sub.heading) };
    const L = sub.spec.length;
    const puff = (rate, along, size, speed, life) => {
      let n = rate * dt;
      n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
      for (let i = 0; i < n; i += 1) {
        const y = -sub.depth - along * L * Math.sin(sub.pitch);
        const a = Math.random() * 6.28;
        const r = sub.spec.beam * 0.26 * Math.random();
        bubbles.userData.add(sub.x + f.x * along * L + Math.cos(a) * r, y + Math.sin(a) * r, sub.z + f.z * along * L + Math.sin(a) * r, (Math.random() - 0.5) * speed, Math.random() * speed * 0.6, (Math.random() - 0.5) * speed, life, size);
      }
    };
    if (!sub.dead && sub.cavitating) puff(130, -0.52, 0.8, 3, 2.6);
    if (!sub.dead && sub.blow && sub.mbt < 1) { puff(140, 0.3, 1.8, 9, 3.4); puff(140, -0.3, 1.8, 9, 3.4); }
    if (sub.ship) { if (sub.speed > 4 && !sub.dead) puff(60, -0.5, 1.1, 3, 2.4); if (sub.dead || sub.leak > 0) puff(70, sub.wound || 0, 2, 7, 5); continue; }
    if (sub.dead) puff(sub.depth < battle.ocean.floor(sub.x, sub.z) - 4 ? 110 : 14, (Math.random() - 0.5) * 0.7, 2, 7, 6);
    else sub.zones.forEach((zone, i) => { if (zone.breach > 0.005 && zone.flood < zone.size * 0.98) puff(Math.min(90, 22 + zone.breach * 200), 0.4 - i * 0.2, 1.5, 6, 4); });
  }

  // 探知した敵の推定像
  const seen = [...me.tracks.values()].filter((track) => track.q > 0.55 && !me.dead);
  sync(world.ghosts, seen, (track) => (track.target.ship ? shipGhost(track.target.type) : makeGhost(track.target.type)));
  for (const track of seen) {
    const ghost = world.ghosts.get(track.id);
    place(ghost, { x: track.x, z: track.z, depth: track.depth, heading: Math.atan2(track.vx, -track.vz) });
    ghost.material.opacity = 0.12 + (track.q - 0.55) * 0.75;
    ghost.visible = Math.hypot(track.x - me.x, track.z - me.z) > 60;
  }

  // 見つけた機雷と、沈んでくる爆雷
  sync(world.mines, battle.mines.filter((mine) => mine.known && Math.hypot(mine.x - me.x, mine.z - me.z) < 1200), (mine) => { const model = makeMine(underwater, Math.min(120, battle.ocean.floor(mine.x, mine.z) - mine.depth)); model.scale.setScalar(2.2); model.position.set(mine.x, -mine.depth, mine.z); return model; });
  sync(world.charges, battle.charges.filter((charge) => charge.wait <= 0), () => new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 2.6, 14), underwater(new THREE.MeshStandardMaterial({ color: '#59625f', roughness: 0.5, metalness: 0.5 }))));
  for (const charge of battle.charges) { const model = world.charges.get(charge.id); if (model) { model.position.set(charge.x, -charge.depth, charge.z); model.rotation.set(charge.depth * 0.05, 0, 1.2); if (Math.random() < dt * 40) bubbles.userData.add(charge.x, -charge.depth + 2, charge.z, 0, 2, 0, 2, 0.9); } }

  sync(world.torpedoes, battle.torpedoes, (torpedo) => makeTorpedo(torpedo.kind, underwater));
  for (const torpedo of battle.torpedoes) {
    place(world.torpedoes.get(torpedo.id), torpedo);
    const far = Math.hypot(torpedo.x - camera.position.x, torpedo.z - camera.position.z);
    if (far < 1300) {
      const n = torpedo.kind === 'shkval' ? 9 : 2;
      const step = torpedo.speed * KNOT * sdt;
      for (let i = 0; i < n; i += 1) {
        const back = 8 + Math.random() * Math.max(6, step);
        bubbles.userData.add(torpedo.x - Math.sin(torpedo.heading) * back, -torpedo.depth, torpedo.z + Math.cos(torpedo.heading) * back, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, torpedo.kind === 'shkval' ? 3 : 2.2, torpedo.kind === 'shkval' ? 2.2 : 0.75, 0.8);
      }
    }
  }
  // ミサイル：海面へ上がるまでの、泡の柱
  for (const rocket of [...battle.rockets, ...battle.missiles]) if (rocket.y < 0 && Math.hypot(rocket.x - camera.position.x, rocket.z - camera.position.z) < 1300) spray(Math.min(24, 700 * sdt), rocket.x, rocket.y - 4, rocket.z, 5, 3, 2.4, 1.2);
  for (const decoy of battle.decoys) if (Math.hypot(decoy.x - camera.position.x, decoy.z - camera.position.z) < 1300) spray(Math.random() < dt * 60 ? 2 : 0, decoy.x, -decoy.depth, decoy.z, 4, 2.4, 1.6, 0.9);

  // 探信音の波面
  sync(world.waves, battle.pings, (wave) => shell(wave.team === me.team ? '#7fe9ff' : '#ff7a62', 1, 2.4));
  for (const wave of battle.pings) {
    const mesh = world.waves.get(wave.id);
    mesh.position.set(wave.x, -wave.depth, wave.z);
    mesh.scale.setScalar(Math.max(1, wave.r));
    const known = wave.team === me.team || me.tracks.has(wave.sub.id);
    mesh.material.uniforms.opacity.value = known ? Math.max(0, 1 - wave.r / 5200) * 0.55 : 0;
  }

  // 爆発
  for (const one of world.blasts) {
    one.age += dt;
    const size = (one.big ? 27 : 17) * (1 - Math.exp(-one.age * 9)) * (1 + 0.25 * Math.sin(one.age * 9) * Math.exp(-one.age * 2));
    one.core.scale.setScalar(Math.max(0.1, size));
    one.core.material.uniforms.opacity.value = Math.max(0, 2.2 - one.age * 3.4);
    one.wave.scale.setScalar(1 + one.age * 420);
    one.wave.material.uniforms.opacity.value = Math.max(0, 0.3 - one.age * 0.3);
    if (one.age > 1.3) { scene.remove(one.core, one.wave); dispose(one.core); dispose(one.wave); one.done = true; }
  }
  world.blasts = world.blasts.filter((one) => !one.done);
  world.flash.intensity *= Math.exp(-dt * 6);
  world.shake *= Math.exp(-dt * 3.2);

  // カメラ：艦のまわりを回る
  const s = view.subject;
  world.at.lerp(new THREE.Vector3(s.x, -s.depth + (s.spec.beam ? s.spec.beam * 0.35 : 1), s.z), view.jump ? 1 : 1 - Math.exp(-dt * 12));
  if (view.jump) view.jump = false;
  const flatFar = Math.cos(view.pitch) * view.far;
  const shake = world.shake * 5;
  camera.position.set(world.at.x - Math.sin(view.bearing) * flatFar, world.at.y + Math.sin(view.pitch) * view.far, world.at.z + Math.cos(view.bearing) * flatFar);
  const bed = -battle.ocean.floor(camera.position.x, camera.position.z) + 6;
  camera.position.y = Math.min(-1.5, Math.max(camera.position.y, bed));
  camera.position.add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
  // 下の計器に艦が隠れないよう、景色を少し上へずらす。縦の画面では、空いている所のまんなか（view.middle）に艦を置く
  const lift = view.middle ? 0.585 - view.middle : innerHeight < 500 ? 0.2 : 0.1;
  world.lift = world.lift === undefined ? lift : world.lift + (lift - world.lift) * Math.min(1, dt * 4);
  camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * world.lift, innerWidth, innerHeight);
  // 艦がいつも画面の同じ高さに映るよう、「艦を見おろす角度」から決まった角度だけ上を向く。海底をよけてカメラが動いても、ずれない
  const down = Math.atan2(camera.position.y - world.at.y, flatFar);
  camera.lookAt(camera.position.x + Math.sin(view.bearing), camera.position.y + Math.tan(0.1 - down), camera.position.z - Math.cos(view.bearing));

  // 深いほど暗く、青くなる。真っ暗にはせず、見える明るさを残す
  const depth = -camera.position.y;
  // （本当の海は200mでほぼ真っ暗だが、地形と艦が見えないと遊べないので、明るめにしてある）
  const light = 0.2 + 0.8 * Math.exp(-depth / 200);
  scene.fog.color.copy(world.tint).multiplyScalar(1.05 + light * 0.85);
  scene.fog.density = 0.00115 + 0.0003 * (1 - light);
  lights.sun.intensity = 3 + light * 3;
  lights.hemi.intensity = 2.6 + light * 0.9;
  lights.rim.intensity = 2.6;
  lights.sun.position.set(s.x + 60, -s.depth + 260, s.z - 90);
  lights.sun.target.position.set(s.x, -s.depth, s.z);
  lights.rim.position.set(s.x - Math.sin(view.bearing + 0.9) * 200, -s.depth + 60, s.z + Math.cos(view.bearing + 0.9) * 200);
  lights.rim.target.position.copy(lights.sun.target.position);
  world.rays.userData.material.uniforms.power.value = Math.max(0, 1 - depth / 210);
  world.rays.visible = depth < 210;
  for (const ray of world.rays.children) {
    // 光の筋は、カメラのまわりの決まった間隔にくり返し置く
    const wrapAt = (v, c) => c + ((((v - c) % 660) + 990) % 660) - 330;
    ray.position.set(wrapAt(ray.userData.at[0], camera.position.x), -150, wrapAt(ray.userData.at[1], camera.position.z));
    ray.rotation.y = Math.atan2(camera.position.x - ray.position.x, camera.position.z - ray.position.z);
  }
  world.snow.material.uniforms.glow.value = 0.6 + light * 0.6;
  if (battle.goal) {   // 物語の作戦では、光の壁が「いまの目的地」を示す
    const { goal } = battle;
    const [wall] = world.walls;
    wall.visible = goal.r > 0 && goal.kind !== 'guard';
    wall.position.set(goal.x || 0, -350, goal.z || 0);
    wall.scale.set((goal.r || 1) / battle.zone.r, 1, (goal.r || 1) / battle.zone.r);
  }
  for (const { material, userData: { area } } of world.walls) material.uniforms.color.value.set(battle.goal || area.contested ? '#ffd277' : area.holder === 0 ? '#6fd0ff' : area.holder === 1 ? '#ff7a62' : '#9fdfe8');
  bubbles.userData.flush();
  renderer.render(scene, camera);
}
const shipGhost = (type) => new THREE.LineSegments(shipOutline(type), new THREE.LineBasicMaterial({ color: '#ff5a48', transparent: true, opacity: 0.4, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
// 海の上の景色を、同じ描画装置で映す（潜望鏡・命中やミサイルの場面）
export function drawAbove(lens, dt, sdt) { drawSurface(renderer, lens, dt, sdt); }
const clampAngle = (v) => Math.max(-1, Math.min(1, v || 0));

// 3Dの場所が、画面のどこに映るか。後ろにあるときは null
const spot = new THREE.Vector3();
export function project(x, z, depth) {
  spot.set(x, -depth, z).project(camera);
  if (spot.z > 1) return null;
  const ahead = new THREE.Vector3(x, -depth, z).sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3()));
  if (ahead < 0) return null;
  return { x: (spot.x * 0.5 + 0.5) * innerWidth, y: (0.5 - spot.y * 0.5) * innerHeight };
}

// ─────────────────────────────── 母港（艦を選ぶ画面）

export function showDock(type, look) {
  if (!world || world.mode !== 'dock') {
    clear();
    const lights = baseScene(new THREE.Color('#0f4452'));
    scene.fog.density = 0.0022;
    world = { mode: 'dock', lights, turn: -0.9, tilt: 0.16, model: null };
    world.rays = makeRays();
    world.rays.children.forEach((ray) => { ray.position.set(ray.userData.at[0] * 0.8, 20, ray.userData.at[1] * 0.8 - 40); });
    world.snow = makeSnow();
    // 平らな砂地
    ground ||= groundTexture();
    const bed = new THREE.PlaneGeometry(3000, 3000, 120, 120);
    bed.rotateX(-Math.PI / 2);
    const p = bed.attributes.position;
    for (let i = 0; i < p.count; i += 1) p.setY(i, -34 + fbm(p.getX(i) / 190, p.getZ(i) / 190, 5, 4) * 30);
    bed.computeVertexNormals();
    for (let i = 0; i < p.count; i += 1) bed.attributes.uv.setXY(i, p.getX(i) / 90, p.getZ(i) / 90);
    const sand = new THREE.Mesh(bed, underwater(new THREE.MeshStandardMaterial({ color: '#8d8a74', map: ground, bumpMap: ground, bumpScale: 4, roughness: 0.95 })));
    sand.receiveShadow = true;
    scene.add(world.rays, world.snow, sand);
  }
  if (world.model) { scene.remove(world.model); dispose(world.model); }
  world.model = makeSub(type, underwater, look);
  scene.add(world.model);
  world.type = type;
  setShadowBox(world.lights.sun, SUBS[type].length * 0.6);
}
export function turnDock(dx, dy) { if (world && world.mode === 'dock') { world.turn += dx; world.tilt = Math.max(-0.05, Math.min(0.9, world.tilt + dy)); world.held = 2; } }

export function drawDock(dt, shift) {
  if (!world || world.mode !== 'dock') return;
  shared.time.value += dt;
  const { length } = SUBS[world.type];
  world.held = Math.max(0, (world.held || 0) - dt);
  if (!world.held) world.turn += dt * 0.07;
  world.model.position.y = Math.sin(shared.time.value * 0.5) * 0.4;
  world.model.userData.screws.forEach((screw, i) => { screw.rotation.z += dt * (i ? -1.2 : 1.2); });
  const tall = innerWidth < innerHeight;
  // 艦の大きさの違いが伝わるよう、小さい艦は少し小さめに映す
  const far = (tall ? 34 : 26) + length * (tall ? 1.12 : 0.95);
  camera.position.set(Math.sin(world.turn) * Math.cos(world.tilt) * far, Math.sin(world.tilt) * far + 4, Math.cos(world.turn) * Math.cos(world.tilt) * far);
  camera.lookAt(0, 0, 0);
  world.lights.sun.color.copy(sunColor);
  // 下の案内板に隠れないよう、艦を画面の上寄り（横長なら左寄り）に映す
  camera.setViewOffset(innerWidth, innerHeight, tall ? 0 : shift * innerWidth, tall ? shift * innerHeight : 0, innerWidth, innerHeight);
  world.lights.sun.position.set(50, 170, 60);
  world.lights.sun.intensity = 4;
  world.lights.hemi.intensity = 1.9;
  world.lights.rim.position.set(-Math.sin(world.turn) * 100, 60, -Math.cos(world.turn) * 100);
  world.lights.rim.intensity = 1.6;
  world.snow.material.uniforms.scale.value = renderer.getPixelRatio();
  renderer.render(scene, camera);
}
export function endOffset() { camera.clearViewOffset(); }
