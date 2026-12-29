// 畑の勇者：景色（空・地面・草・木・光）と、野外の歩ける場面を作る部分。
import * as THREE from './three.module.min.js';
import { Shape, ball, tube, leaf, warp, mix, sceneSkin, makeHouse, makeScarecrow, makeGate, makeChest, makeWell, makeCrop, makeVeggie, disposeModel } from './models.js';
import { VEGGIES } from './data.js';

// 場所ごとに毎回同じ景色になるよう、種から決まる乱数を使う
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// カメラと主人公のあいだに来た木を透かすための値（画面上の位置 x, y と、カメラからの遠さ z）
export const focus = { value: new THREE.Vector3(0, 0, 0) };
export const focusSize = { value: 100 };

export const windTime = { value: 0 };   // 草木が風でゆれるための時刻（毎コマ main.js が進める）

// ゆるやかな起伏
const roll = (x, z) => Math.sin(x * 0.17 + 1.3) * Math.cos(z * 0.13) * 0.45 + Math.sin(x * 0.07 - z * 0.09) * 0.4;

// ─────────────────────────────── 空と光

function makeSky(colors) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(colors.sky) }, low: { value: new THREE.Color(colors.haze) }, sun: { value: new THREE.Color(colors.sun) } },
    vertexShader: 'varying vec3 dir; void main() { dir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top, low, sun; varying vec3 dir;
      void main() {
        vec3 d = normalize(dir);
        vec3 c = mix(low, top, smoothstep(0.0, 0.5, d.y));
        float s = max(dot(d, normalize(vec3(0.45, 0.35, -0.8))), 0.0);
        c += sun * (pow(s, 260.0) * 0.9 + pow(s, 9.0) * 0.22);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 16), material);
  sky.frustumCulled = false;
  return sky;
}

function makeClouds(colors, rand) {
  const shape = new Shape();
  for (let i = 0; i < 11; i += 1) {
    const angle = (i / 11) * Math.PI * 2 + rand() * 0.4;
    const distance = 85 + rand() * 25;
    const y = 20 + rand() * 24;
    for (let k = 0; k < 6; k += 1) {
      const r = 3 + rand() * 4;
      shape.add(ball(r, 9), mix('#ffffff', colors.haze, 0.25), { at: [Math.sin(angle) * distance + (k - 3) * 4 * Math.cos(angle), y + rand() * 2, Math.cos(angle) * distance - (k - 3) * 4 * Math.sin(angle)], scale: [1, 0.55, 1] });
    }
  }
  return new THREE.Mesh(shape.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, emissive: colors.haze, emissiveIntensity: 0.55 }));
}

function addLights(scene, colors) {
  scene.fog = new THREE.Fog(colors.haze, 26, 88);
  scene.add(new THREE.HemisphereLight(colors.haze, colors.ground2, 0.85));
  const sun = new THREE.DirectionalLight(colors.sun, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 15, bottom: -13, near: 1, far: 50 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  return sun;
}

export function aimSun(sun, x, z) {
  // 影のちらつきを防ぐため、少しずつ区切って動かす
  const gx = Math.round(x * 2) / 2;
  const gz = Math.round(z * 2) / 2;
  sun.position.set(gx + 9, 20, gz + 9);
  sun.target.position.set(gx, 0, gz);
}

// ─────────────────────────────── 草木

function addWind(material, strength) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = windTime;
    shader.vertexShader = `uniform float windTime;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 root = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
       float sway = sin(windTime * 1.7 + root.x * 0.35 + root.z * 0.28) + 0.4 * sin(windTime * 3.9 + root.x * 1.3);
       transformed.x += sway * position.y * position.y * ${strength.toFixed(3)};
       transformed.z += sway * position.y * position.y * ${(strength * 0.5).toFixed(3)};`,
    );
    // 葉の裏側も表と同じ明るさにする（そのままだと裏が黒くなる）
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  material.customProgramCacheKey = () => `wind${strength}`;
  return material;
}

// 主人公の手前にある木を、網目状に間引いて透かす
function addSeeThrough(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.focus = focus;
    shader.uniforms.focusSize = focusSize;
    shader.fragmentShader = `uniform vec3 focus; uniform float focusSize;\n${shader.fragmentShader}`.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
       if (vViewPosition.z < focus.z - 0.8) {
         float away = length(gl_FragCoord.xy - focus.xy) / focusSize;
         float grid = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
         if (smoothstep(0.55, 1.2, away) < grid) discard;
       }`,
    );
  };
  material.customProgramCacheKey = () => 'see-through';
  return material;
}

function placeMany(geometry, material, spots, { shadow = false } = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  spots.forEach((spot, i) => {
    turn.setFromAxisAngle(up, spot.angle);
    matrix.compose(new THREE.Vector3(spot.x, spot.y, spot.z), turn, new THREE.Vector3(spot.size, spot.size * (spot.tall || 1), spot.size));
    mesh.setMatrixAt(i, matrix);
    if (spot.color) mesh.setColorAt(i, spot.color);
  });
  mesh.castShadow = shadow;
  mesh.frustumCulled = false;
  return mesh;
}

function grassTuft() {
  const positions = [];
  const normals = [];
  const colors = [];
  for (let i = 0; i < 5; i += 1) {
    const angle = i * 1.256;
    const lean = 0.1 + (i % 3) * 0.05;
    const h = 0.3 + (i % 2) * 0.13;
    const [sx, cx] = [Math.sin(angle), Math.cos(angle)];
    const at = [sx * 0.08, cx * 0.08];
    positions.push(at[0] - cx * 0.035, 0, at[1] + sx * 0.035, at[0] + cx * 0.035, 0, at[1] - sx * 0.035, at[0] + sx * lean, h, at[1] + cx * lean);
    for (let k = 0; k < 3; k += 1) normals.push(0, 1, 0);
    colors.push(0.72, 0.76, 0.7, 0.72, 0.76, 0.7, 1.25, 1.25, 1.0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

// 木の形は場所によって変える
function treeGeometry(id, color) {
  const shape = new Shape();
  if (id === 'waste') {
    // 荒れ地はサボテン
    const green = (x, y) => (Math.abs(Math.sin(Math.atan2(x, 0.3) * 6)) < 0.3 ? '#5a7a3a' : mix('#6a8a42', '#a8b860', y * 0.4 + 0.3));
    shape.add(new THREE.CapsuleGeometry(0.42, 2.2, 6, 16), green, { at: [0, 1.4, 0] });
    for (const [side, y] of [[-1, 1.5], [1, 1.0]]) {
      shape.add(new THREE.CapsuleGeometry(0.22, 0.6, 5, 12), green, { at: [side * 0.65, y, 0], turn: [0, 0, Math.PI / 2] });
      shape.add(new THREE.CapsuleGeometry(0.22, 0.8, 5, 12), green, { at: [side * 1.0, y + 0.45, 0] });
    }
    shape.add(ball(0.18, 8), '#ff8aa0', { at: [0, 2.95, 0] });
    return shape.geometry();
  }
  const trunk = id === 'hill' ? '#4a3a50' : id === 'deep' ? '#6a90a0' : '#7a5236';
  shape.add(tube(0.16, 0.3, 1.8, 8), (x, y) => mix(trunk, '#c89868', y * 0.3), { at: [0, 0.9, 0] });
  if (id === 'forest') {
    for (let i = 0; i < 4; i += 1) {
      shape.add(warp(new THREE.ConeGeometry(1.45 - i * 0.3, 1.5, 12, 2), (v) => { const a = Math.atan2(v.x, v.z); const k = 1 + 0.1 * Math.cos(a * 6); v.x *= k; v.z *= k; }),
        (x, y) => mix(mix(color, '#102a20', 0.45), mix(color, '#d8f0a0', 0.25), y * 0.65 + 0.5), { at: [0, 1.7 + i * 0.85, 0] });
    }
    return shape.geometry();
  }
  for (const [x, y, z, r] of [[0, 2.7, 0, 1.15], [0.75, 2.3, 0.25, 0.75], [-0.7, 2.35, 0.3, 0.8], [0.1, 2.25, -0.75, 0.75], [0.15, 3.35, 0.1, 0.8]]) {
    shape.add(warp(ball(r, 12), (v) => { v.multiplyScalar(1 + 0.055 * Math.sin(v.x * 9) * Math.sin(v.y * 9 + 1) * Math.sin(v.z * 9 + 2) * 2); }),
      (px, py) => mix(mix(color, '#103020', 0.32), mix(color, '#f4ffb0', 0.32), (py / r) * 0.55 + 0.45), { at: [x, y, z] });
  }
  return shape.geometry();
}

function smallThings(id) {
  // 花・きのこ・石など、足もとの彩り
  const list = [];
  const flower = (petal) => {
    const shape = new Shape();
    shape.add(tube(0.012, 0.016, 0.34, 5), '#4a8a3c', { at: [0, 0.17, 0] });
    for (let i = 0; i < 5; i += 1) shape.add(ball(0.055, 7), petal, { at: [Math.sin(i * 1.256) * 0.07, 0.35, Math.cos(i * 1.256) * 0.07], scale: [1, 0.45, 1] });
    shape.add(ball(0.045, 7), '#ffd84a', { at: [0, 0.37, 0] });
    return shape.geometry();
  };
  if (id === 'village' || id === 'meadow') list.push(flower('#ffffff'), flower('#ff8ab0'), flower('#ffcf4a'));
  if (id === 'hill') list.push(flower('#c8a0ff'), flower('#ff9a9a'));
  if (id === 'forest' || id === 'deep') {
    for (const cap of id === 'deep' ? ['#6af0e0', '#a090ff'] : ['#e0604a', '#e8b050']) {
      const shape = new Shape();
      shape.add(tube(0.035, 0.05, 0.2, 7), '#f4ead0', { at: [0, 0.1, 0] });
      shape.add(new THREE.SphereGeometry(0.13, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), cap, { at: [0, 0.18, 0], scale: [1, 0.85, 1] });
      list.push(shape.geometry());
    }
  }
  const stone = new Shape();
  stone.add(warp(new THREE.IcosahedronGeometry(0.3, 1), (v) => { v.multiplyScalar(1 + 0.16 * Math.sin(v.x * 13 + v.z * 9)); v.y *= 0.65; }), (x, y) => mix('#7a7a80', '#c4c2ba', y * 2 + 0.5), { at: [0, 0.1, 0] });
  list.push(stone.geometry());
  return list;
}

// ─────────────────────────────── 地面

function makeGround(area, { width, length, height, pathX, rand, bare }) {
  const { colors } = area;
  const geometry = new THREE.PlaneGeometry(width, length, Math.round(width * 1.5), Math.round(length * 1.5));
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  const paint = new Float32Array(pos.count * 3);
  const [a, b, path] = [new THREE.Color(colors.ground), new THREE.Color(colors.ground2), new THREE.Color(colors.path)];
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, height(x, z));
    const patch = Math.sin(x * 0.5 + Math.sin(z * 0.37) * 2) * Math.sin(z * 0.43 + Math.sin(x * 0.31) * 2) * 0.5 + 0.5;
    c.copy(a).lerp(b, patch * 0.75 + rand() * 0.12);
    const off = pathX ? Math.abs(x - pathX(z)) + Math.sin(z * 1.7 + x) * 0.2 : bare ? Math.hypot(x, z) - bare : 9;
    if (off < 1.7) c.lerp(path, Math.min(1, (1.7 - off) / 0.6) * 0.9);
    c.toArray(paint, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(paint, 3));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.15 }));
  ground.receiveShadow = true;
  return ground;
}

const grassTint = (colors, rand) => mix(colors.ground2, colors.ground, 0.4 + rand() * 0.6).lerp(new THREE.Color('#ffffff'), rand() * 0.07);

// 景色一式を scene に加える。free(x, z) が true の場所にだけ草木を生やす
function plant(scene, area, { rand, height, trees, spots, grassCount, smallCount, bare }) {
  const { colors, id } = area;
  const treeMaterial = addSeeThrough(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.3 }));
  // 影を落とすのは近くまで行ける木だけ（まわりを囲む木は、軽くするため影なし）
  for (const shadow of [true, false]) {
    const list = trees.filter((tree) => Boolean(tree.near) === shadow);
    if (list.length) scene.add(placeMany(treeGeometry(id, colors.leaf), treeMaterial, list, { shadow }));
  }

  const grassMaterial = addWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.55);
  const grass = [];
  for (let i = 0; i < grassCount * 3 && grass.length < grassCount; i += 1) {
    const [x, z] = spots();
    if (bare(x, z)) continue;
    grass.push({ x, y: height(x, z) - 0.02, z, angle: rand() * 6.3, size: 0.75 + rand() * 0.7, tall: id === 'waste' ? 0.7 : 1, color: grassTint(colors, rand) });
  }
  scene.add(placeMany(grassTuft(), grassMaterial, grass));

  const kinds = smallThings(id);
  kinds.forEach((geometry) => {
    const list = [];
    for (let i = 0; i < smallCount * 3 && list.length < smallCount; i += 1) {
      const [x, z] = spots();
      if (!bare(x, z)) list.push({ x, y: height(x, z), z, angle: rand() * 6.3, size: 0.7 + rand() * 0.9 });
    }
    scene.add(placeMany(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }), list));
  });
}

// ─────────────────────────────── 野外の場面

const HALF_WIDTH = 15;       // 歩ける幅の半分
const villagePlots = Array.from({ length: 9 }, (_, i) => ({ x: 3.6 + (i % 3) * 2.0, z: 1.2 + Math.floor(i / 3) * 2.1 }));

export function buildField(area, areaIndex, environment, state) {
  const rand = seeded(1000 + areaIndex * 77);
  const scene = new THREE.Scene();
  scene.environment = environment;
  const { colors } = area;
  const village = Boolean(area.safe);
  const halfLength = village ? 13 : 32;
  const pathX = (z) => (village ? 0 : Math.sin(z * 0.11) * 5.5 * Math.min(1, (halfLength - Math.abs(z)) / 9));

  const ponds = area.id === 'forest' ? [{ x: 10, z: 4, r: 3 }, { x: -10, z: -12, r: 3.4 }] : [];
  for (const pond of ponds) pond.y = roll(pond.x, pond.z);

  // 歩ける範囲の外は丘になってせり上がる
  const height = (x, z) => {
    const out = Math.max(0, Math.abs(x) - HALF_WIDTH - 1) + Math.max(0, Math.abs(z) - halfLength - 1);
    const flat = village ? 0.25 : 1;
    let y = roll(x, z) * flat + Math.min(9, out * out * 0.045 + out * 0.12);
    for (const pond of ponds) {
      const d = Math.hypot(x - pond.x, z - pond.z) / (pond.r + 1);
      if (d < 1) y = THREE.MathUtils.lerp(y, pond.y - 0.7, 1 - d ** 4);   // 水たまりの底
    }
    return y;
  };

  scene.add(makeSky(colors), makeClouds(colors, rand));
  const sun = addLights(scene, colors);
  scene.add(makeGround(area, { width: 90, length: halfLength * 2 + 60, height, pathX, rand }));

  const blocks = ponds.map(({ x, z, r }) => ({ x, z, r: r + 0.2 }));      // 通れない円 { x, z, r }
  const trees = [];
  const addTree = (x, z, size, near = false) => trees.push({ near, x, y: height(x, z) - 0.08, z, angle: rand() * 6.3, size, tall: 0.9 + rand() * 0.3 });
  // まわりを囲む木
  for (let i = 0; i < 170; i += 1) {
    const side = rand();
    const deep = rand() * 17;
    const x = side < 0.7 ? (rand() < 0.5 ? -1 : 1) * (HALF_WIDTH + 1.5 + deep) : (rand() - 0.5) * 2 * (HALF_WIDTH + 14);
    const z = side < 0.7 ? (rand() - 0.5) * 2 * (halfLength + 14) : (rand() < 0.62 ? -1 : 1) * (halfLength + 3 + deep);
    if (z > halfLength && Math.abs(x) < 9) continue;   // 手前の木がカメラをふさがないように
    addTree(x, z, 0.85 + rand() * 0.9);
  }
  // 歩ける範囲の中の木
  for (let i = 0; !village && i < 90 && blocks.length < 26; i += 1) {
    const x = (rand() - 0.5) * 2 * HALF_WIDTH;
    const z = (rand() - 0.5) * 2 * (halfLength - 6);
    if (Math.abs(x - pathX(z)) < 3.6 || blocks.some((block) => Math.hypot(block.x - x, block.z - z) < 2.6 + block.r)) continue;
    addTree(x, z, 0.75 + rand() * 0.4, true);
    blocks.push({ x, z, r: 0.6 });
  }

  const field = { scene, sun, height, blocks, halfWidth: HALF_WIDTH, halfLength, things: [], chests: [], pathX, start: { x: 0, z: halfLength - 6 }, bossSpot: null, rand };
  const put = (object, x, z, turn = 0, block = 0) => {
    object.position.set(x, height(x, z), z);
    object.rotation.y = turn;
    scene.add(object);
    if (block) blocks.push({ x, z, r: block });
    return object;
  };

  if (village) {
    put(makeHouse(), -4.9, -4, 0.35, 2.4);
    put(makeWell(), -4.4, 3.6, 0.2, 1.1);
    put(makeScarecrow(), 2.3, -0.2, -0.35, 0.5);
    put(makeGate(colors.leaf), 0, -10.6);
    blocks.push({ x: -1.35, z: -10.6, r: 0.4 }, { x: 1.35, z: -10.6, r: 0.4 });
    field.start = { x: 0, z: 5 };
    field.things.push(
      { x: -4.0, z: -1.5, r: 2.0, label: 'ひとやすみ', action: 'rest' },
      { x: 2.3, z: 0.4, r: 1.9, label: 'かかしと話す', action: 'talk' },
      { x: 5.6, z: 3.3, r: 4.0, label: '畑をみる', action: 'farm' },
      { x: 0, z: -9.8, r: 2.6, label: '旅に出る', action: 'travel' },
    );
    for (const [x, z] of [[-11, 7], [-12, -8], [12, -8], [12.5, 9], [-9.5, 10.5], [5, -10.5]]) { addTree(x, z, 1.1, true); blocks.push({ x, z, r: 0.7 }); }
    // 畑の柵
    const fence = new Shape();
    for (let i = 0; i <= 6; i += 1) {
      fence.add(tube(0.07, 0.08, 0.8, 7), '#a87848', { at: [2.4 + i * 1.1, 0.4, 7.1] });
      fence.add(tube(0.07, 0.08, 0.8, 7), '#a87848', { at: [9.1, 0.4, 0 + i * 1.18] });
    }
    for (const y of [0.35, 0.65]) {
      fence.add(tube(0.045, 0.045, 6.7, 6), '#c49460', { at: [5.7, y, 7.1], turn: [0, 0, Math.PI / 2] });
      fence.add(tube(0.045, 0.045, 7.1, 6), '#c49460', { at: [9.1, y, 3.55], turn: [Math.PI / 2, 0, 0] });
    }
    scene.add(fence.build(sceneSkin));
    field.plots = new THREE.Group();
    scene.add(field.plots);
    refreshPlots(field, state);
  } else {
    put(makeGate(colors.leaf), -5, halfLength - 6, 0.5);
    blocks.push({ x: -6.2, z: halfLength - 5.4, r: 0.4 }, { x: -3.8, z: halfLength - 6.6, r: 0.4 });
    field.things.push({ x: -5, z: halfLength - 6, r: 2.4, label: '旅の門', action: 'travel' });
    if (area.boss) field.bossSpot = { x: pathX(-halfLength + 5), z: -halfLength + 5 };
    // 宝箱（一度あけた箱は出ない）
    for (let i = 0; !area.endless && i < 3; i += 1) {
      const id = `${area.id}${i}`;
      let x = (i % 2 ? 1 : -1) * (9 + rand() * 4);
      const z = 14 - i * 15 + rand() * 4;
      if (state.chests.includes(id)) continue;
      // 木や水たまりに重なるときは、道のほうへずらす
      while (blocks.some((block) => Math.hypot(block.x - x, block.z - z) < block.r + 1) && Math.abs(x) > 1) x -= Math.sign(x) * 0.4;
      field.chests.push({ id, x, z, object: put(makeChest(), x, z, x > 0 ? -0.7 : 0.7) });
    }
    for (const { x, y, z, r } of ponds) {
      const water = new THREE.Mesh(new THREE.CircleGeometry(r + 1, 40), new THREE.MeshStandardMaterial({ color: '#4a9aa8', roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.82 }));
      water.rotation.x = -Math.PI / 2;
      water.position.set(x, y - 0.22, z);
      water.receiveShadow = true;
      scene.add(water);
    }
  }

  const inFarm = (x, z) => village && x > 2.3 && x < 9.4 && z > -0.2 && z < 7.4;
  const onHouse = (x, z) => village && (Math.hypot(x + 4.9, z + 4) < 2.4 || Math.hypot(x + 4.4, z - 3.6) < 1.1);
  plant(scene, area, {
    rand, height, trees,
    spots: () => [(rand() - 0.5) * 2 * (HALF_WIDTH + 7), (rand() - 0.5) * 2 * (halfLength + 7)],
    grassCount: village ? 4200 : area.id === 'waste' ? 2600 : 7500,
    smallCount: village ? 60 : 90,
    bare: (x, z) => Math.abs(x - pathX(z)) < 1.55 || inFarm(x, z) || onHouse(x, z) || ponds.some((pond) => Math.hypot(x - pond.x, z - pond.z) < pond.r + 0.3),
  });
  aimSun(sun, field.start.x, field.start.z);
  return field;
}

// 村の畑の見た目を、いまの育ち具合に合わせる
export function refreshPlots(field, state) {
  if (!field.plots) return;
  for (const child of [...field.plots.children]) {
    field.plots.remove(child);
    disposeModel(child);
  }
  const soil = new Shape();
  const rich = (state.farm.soil - 1) / 19;    // 土がよいほど黒く、ふかふかになる
  villagePlots.forEach(({ x, z }, i) => {
    const open = i < state.farm.plots.length;
    const color = open ? mix('#a8784a', '#4a2c1c', rich) : '#b8a070';
    if (!open) { soil.add(ball(0.22, 7), '#9a9890', { at: [x, 0.1, z], scale: [1, 0.6, 1] }); return; }
    for (let row = -1; row <= 1; row += 1) {
      soil.add(new THREE.CapsuleGeometry(0.27, 1.25, 5, 10), (px, py, pz) => mix(color, '#e8c090', pz * 0.5), { at: [x, 0.06, z + row * 0.56], turn: [0, 0, Math.PI / 2], scale: [0.65 + rich * 0.25, 1, 1] });
    }
    const plot = state.farm.plots[i];
    if (!plot) return;
    if (plot.grow >= plot.need) {
      // 育ちきった野菜は、土から顔を出して収穫を待っている
      const model = makeVeggie(plot.kind, 0, { shiny: plot.shiny });
      model.position.set(x, -0.15, z);
      model.rotation.y = -0.35;
      field.plots.add(model);
      return;
    }
    for (const [dx, dz] of [[-0.5, -0.56], [0.5, -0.56], [-0.5, 0.56], [0.5, 0.56]]) {
      const crop = makeCrop(VEGGIES[plot.kind].color, plot.grow / plot.need);
      crop.position.set(x + dx, 0.2, z + dz);
      crop.rotation.y = i + dx * 5 + dz;
      field.plots.add(crop);
    }
  });
  const mesh = soil.build(sceneSkin);
  mesh.position.y = 0.05;
  field.plots.add(mesh);
}

// ─────────────────────────────── 戦闘の場面

export function buildArena(area, environment) {
  const rand = seeded(9000 + area.id.length * 31);
  const scene = new THREE.Scene();
  scene.environment = environment;
  const height = (x, z) => {
    const d = Math.hypot(x, z);
    return d < 9 ? 0 : Math.min(6, (d - 9) ** 2 * 0.018);
  };
  scene.add(makeSky(area.colors), makeClouds(area.colors, rand));
  const sun = addLights(scene, area.colors);
  aimSun(sun, 0, 0);
  scene.add(makeGround(area, { width: 90, length: 90, height, rand, bare: 5.2 }));
  const trees = [];
  for (let i = 0; i < 110; i += 1) {
    const angle = rand() * Math.PI * 2;
    const d = 12.5 + rand() * 24;
    const x = Math.sin(angle) * d;
    const z = Math.cos(angle) * d;
    if (z > 3 && Math.abs(x) < 13) continue;
    trees.push({ x, y: height(x, z) - 0.05, z, angle: rand() * 6, size: 1 + rand() * 0.8, tall: 0.9 + rand() * 0.3 });
  }
  plant(scene, area, {
    rand, height, trees,
    spots: () => { const angle = rand() * 6.283; const d = 4 + Math.pow(rand(), 0.8) * 17; return [Math.sin(angle) * d, Math.cos(angle) * d]; },
    grassCount: area.id === 'waste' ? 1200 : 3600, smallCount: 45,
    bare: (x, z) => Math.hypot(x, z) < 5.3 + Math.sin(Math.atan2(x, z) * 7) * 0.4,
  });
  return { scene, sun };
}

// 使い終わった場面の形と材質を片づける（共通の材質は残す）
export function disposeScene(scene) {
  const shared = Object.values(sceneSkin);
  scene.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material && !shared.includes(child.material)) child.material.dispose();
    if (child.isInstancedMesh || child.isDirectionalLight) child.dispose();
  });
}

// つやのある野菜に空や地面が映りこむよう、小さな景色から環境光を作る
export function makeEnvironment(renderer) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 dir; void main() { dir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 dir; void main() {
      vec3 d = normalize(dir);
      vec3 c = mix(vec3(0.32, 0.4, 0.22), vec3(0.62, 0.78, 0.95), smoothstep(-0.12, 0.22, d.y));
      c += vec3(5.0, 4.6, 4.0) * smoothstep(0.93, 0.97, dot(d, normalize(vec3(0.5, 0.7, 0.5))));
      c += vec3(1.4) * smoothstep(0.86, 0.95, dot(d, normalize(vec3(-0.7, 0.5, 0.4))));
      gl_FragColor = vec4(c, 1.0); }`,
  })));
  const generator = new THREE.PMREMGenerator(renderer);
  const texture = generator.fromScene(scene, 0.02).texture;
  generator.dispose();
  return texture;
}
