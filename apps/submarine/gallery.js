// 無音潜航：艦・装備・箱・魚雷・海域の「絵」。どれも3Dの形を組み立てて、1枚ずつ写して作る。
//
// 画面側は art('gear:screw') のように書くだけでよい。<img> が画面に置かれると、
// 順番に1枚ずつ描いて差しこむ（まとめて描くと一瞬止まるため）。一度描いた絵は使い回す。
import * as THREE from './three.module.min.js';
import { makeSub, makeTorpedo, propeller, foil, dispose } from './models.js';
import { makeOcean } from './ocean.js';
import { terrain } from './chart.js';
import { SHIPS, SUBS, RULES } from './data.js';
import { makeShip, makeMissile, makeMine, makeBase } from './shipyard.js';
import { makeScenery, makeWake } from './surface.js';
import { missionOf } from './mission.js';

const done = new Map();     // 絵の名前 → 画像のアドレス
// 塗装していない艦の絵（姿と影絵）は数が多いので、先に描いて pictures/ に置いてある。
// 艦の形を変えたり足したりしたら、scripts/submarine-pictures.mjs で描き直す。ファイルがなければ、その場で描く
for (const id of Object.keys(SUBS)) { done.set(`boat:${id}:black:0`, `pictures/${id}.webp`); done.set(`boat:${id}:black`, `pictures/${id}.webp`); done.set(`side:${id}`, `pictures/${id}-side.webp`); }
document.addEventListener('error', (event) => {
  const image = event.target;
  const name = image.matches && image.matches('img.art') && image.dataset.name;
  if (!name || !done.has(name) || !done.get(name).startsWith('pictures/')) return;
  done.delete(name);
  image.dataset.art = name;
  image.src = EMPTY;
  queue.push(image);
  if (!busy) { busy = true; requestAnimationFrame(next); }
}, true);
const queue = [];
let busy = false;

// 絵の大きさ。届く前から場所をとっておき、画面がずれないようにする
const SIZE = { boat: [400, 170], side: [300, 90], gear: [220, 220], crate: [260, 220], torpedo: [240, 56], map: [220, 220], base: [220, 160], scene: [400, 220], plan: [300, 300] };
export const art = (name, kind = '', alt = '') => `<img class="art ${kind}" width="${SIZE[name.split(':')[0]][0]}" height="${SIZE[name.split(':')[0]][1]}" alt="${alt}" draggable="false" decoding="async" data-name="${name}" ${done.has(name) ? `src="${done.get(name)}"` : `data-art="${name}"`}>`;

// 戦いの前などに、使う絵を先に描いておく
export function prepare(names) { for (const name of names) if (!done.has(name)) queue.push({ isConnected: true, dataset: { art: name }, classList: { add() {} }, removeAttribute() {} }); if (queue.length && !busy) { busy = true; requestAnimationFrame(next); } }

const EMPTY = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E';
new MutationObserver((changes) => {
  for (const change of changes) for (const node of change.addedNodes) {
    if (node.nodeType !== 1) continue;
    const list = node.matches('img[data-art]') ? [node] : node.querySelectorAll('img[data-art]');
    for (const image of list) { image.src = EMPTY; queue.push(image); }
  }
  if (queue.length && !busy) { busy = true; requestAnimationFrame(next); }
}).observe(document.documentElement, { childList: true, subtree: true });

async function next() {
  let image = queue.shift();
  while (image && !image.isConnected) image = queue.shift();   // もう画面にないものは描かない
  if (!image) { busy = false; return; }
  const name = image.dataset.art;
  try { if (!done.has(name)) done.set(name, await draw(name)); image.src = done.get(name); image.classList.add('ready'); } catch (error) { console.error(name, error); }
  image.removeAttribute('data-art');
  setTimeout(() => requestAnimationFrame(next), 40);   // 1枚ごとに間をあけて、指の動きをじゃましない
}
const address = (canvas) => new Promise((ok, no) => { canvas.toBlob((blob) => (blob ? ok(URL.createObjectURL(blob)) : no(new Error('絵にできない'))), 'image/webp', 0.9); });

// ─────────────────────────────── 撮影台

let studio = null;
function setStage() {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  // 金属に映りこむ、明るい板を並べた部屋
  const room = new THREE.Scene();
  room.background = new THREE.Color('#0b2630');
  const board = (color, power, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  board('#ffffff', 9, -5, 7, 5, 7, 3); board('#8fe6ff', 5, 7, 2, -4, 3, 8); board('#ffd9a0', 3, 5, -1, 6, 4, 3); board('#4f8f9c', 1.5, 0, -7, 0, 12, 12);
  const environment = new THREE.PMREMGenerator(renderer).fromScene(room, 0.03).texture;
  const scene = new THREE.Scene();
  scene.environment = environment;
  const key = new THREE.DirectionalLight('#fff3e0', 3.2); key.position.set(-4, 6, 5);
  const rim = new THREE.DirectionalLight('#7fe0ff', 3); rim.position.set(5, 3, -5);
  scene.add(key, rim);
  studio = { canvas, renderer, scene, camera: new THREE.PerspectiveCamera(20, 1, 0.1, 4000) };
}

// 形を枠いっぱいに写す。turn は横から何ラジアン回りこむか、lift は見下ろす角度
function shoot(object, w, h, turn, lift, fill = 0.94, bright = 1.15) {
  if (!studio) setStage();
  const { canvas, renderer, scene, camera } = studio;
  renderer.setSize(w, h, false);
  renderer.toneMappingExposure = bright;
  scene.add(object);
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object, true);
  const middle = box.getCenter(new THREE.Vector3());
  const look = new THREE.Vector3(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // 角の8点がちょうど枠におさまる距離まで寄る
  let far = box.getSize(new THREE.Vector3()).length() * 4;
  const corners = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
  for (let i = 0; i < 6; i += 1) {
    camera.position.copy(middle).addScaledVector(look, far);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    far *= Math.max(...corners.map((one) => { const p = one.clone().project(camera); return Math.max(Math.abs(p.x), Math.abs(p.y)); })) / fill;
  }
  camera.position.copy(middle).addScaledVector(look, far);
  camera.near = Math.max(0.01, far * 0.02); camera.far = far * 4;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  scene.remove(object);
  dispose(object);
  const copy = document.createElement('canvas');
  copy.width = w; copy.height = h;
  copy.getContext('2d').drawImage(canvas, 0, 0);
  return copy;
}

// 絵を1枚描く（scripts/submarine-pictures.mjs からも使う）
export async function draw(name) {
  const [kind, id, more, extra] = name.split(':');
  if (kind === 'boat') return address(shoot(makeSub(id, undefined, { paint: more, kills: Number(extra) || 0, fine: 0.5 }), 400, 170, -Math.PI / 2 - 0.42, 0.2, 0.97, more === 'black' ? 2.6 : 1.5));
  if (kind === 'side' && SHIPS[id]) return address(shoot(makeShip(id), 300, 90, -Math.PI / 2, 0.03, 0.98, 2.2));
  if (kind === 'side') return address(shoot(makeSub(id, undefined, { fine: 0.5 }), 300, 90, -Math.PI / 2, 0.02, 0.98, 3));
  if (kind === 'gear') return address(shoot(GEARS[id](), 220, 220, ...(VIEW[id] || [-0.6, 0.42])));
  if (kind === 'crate') return address(shoot(crate(id, more === 'open'), 260, 220, -0.55, 0.36));
  if (kind === 'base') return address(shoot(id === 'mine' ? makeMine(undefined, 4) : makeBase(id), 220, 160, 0.4, 0.22, 0.96, 1.6));
  if (kind === 'scene') return address(scene(missionOf(id)));
  if (kind === 'plan') return address(plan(missionOf(id)));
  if (name === 'torpedo:missile' || name === 'torpedo:rocket') return address(shoot(makeMissile(), 240, 56, -Math.PI / 2 - 0.3, 0.12, 0.98, 1.4));
  if (kind === 'torpedo') return address(shoot(makeTorpedo(id), 240, 56, -Math.PI / 2 - 0.3, 0.12, 0.98, 2.6));
  if (kind === 'map') {
    const canvas = terrain(makeOcean(id, 4), 220);
    return address(canvas);
  }
  throw new Error('知らない絵');
}

// ─────────────────────────────── 作戦の場面と海図

// 作戦ごとの一枚絵。海の上の景色（surface.js）の中に、その作戦の主役を置いて写す
function scene(mission) {
  if (!studio) setStage();
  const [w, h] = SIZE.scene;
  const copy = document.createElement('canvas');
  copy.width = w; copy.height = h;
  const c = copy.getContext('2d');
  if (mission.hero === 'mine') {   // 機雷だけは海の中の絵
    const water = c.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, '#3c98a4'); water.addColorStop(0.5, '#125264'); water.addColorStop(1, '#041c28');
    c.fillStyle = water; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(190, 245, 250, .10)';
    for (let i = 0; i < 6; i += 1) { c.beginPath(); c.moveTo(40 + i * 66, 0); c.lineTo(58 + i * 66, 0); c.lineTo(16 + i * 62, h); c.lineTo(-22 + i * 62, h); c.fill(); }
    for (const [x, y, s, a] of [[40, 40, 62, 0.35], [330, 26, 70, 0.4], [262, 74, 96, 0.65], [104, 18, 190, 1]]) { c.globalAlpha = a; c.drawImage(shoot(makeMine(undefined, 5), 200, 220, 0.4, 0.1, 0.96, 1.2), x, y, s, s * 1.1); }
    c.globalAlpha = 1;
    return copy;
  }
  const { canvas, renderer } = studio;
  const world = makeScenery(mission.sky, true);
  const ship = (type, x, z, turn = 0) => { const model = makeShip(type, world.hazy); model.position.set(x, 0, z); model.rotation.y = turn; model.add(makeWake(SHIPS[type], mission.sky === 'night' ? 0.25 : 1)); world.scene.add(model); };
  const hill = (x, z, r, high) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), world.hazy(new THREE.MeshStandardMaterial({ color: mission.map === 'fjord' ? '#a9b8bd' : '#4c5a41', roughness: 1 }))); m.scale.set(r, high, r * 0.7); m.position.set(x, -4, z); world.scene.add(m); };
  let far = 330; let turn = 0.7; let up = 9; let at = 16; let fov = 30;
  const { hero } = mission;
  if (mission.id === 'convoy') { ship('cargo', 0, 0); ship('cargo', 150, 260); ship('cargo', -210, 330); far = 300; }
  if (mission.id === 'photo') { ship('battleship', 0, 0); hill(-900, 1500, 900, 330); hill(500, 1900, 1100, 460); far = 640; turn = 0.95; }
  if (mission.id === 'hunter') { ship('frigate', 0, 0); ship('frigate', 260, 420); far = 210; turn = 0.6; }
  if (mission.id === 'glanz') { ship('battleship', 0, 0); ship('destroyer', -260, 520); far = 350; turn = 0.55; at = 26; }
  if (mission.id === 'carrier') { ship('carrier', 0, 0); ship('destroyer', 420, 300); far = 430; turn = 0.5; at = 26; }
  if (mission.id === 'escort' || mission.id === 'shore') {
    const boat = makeSub(mission.id === 'escort' ? 'typhoon' : 'kilo', world.hazy, { paint: 'black' });
    boat.position.y = mission.id === 'escort' ? -3 : -1.5;
    world.scene.add(boat);
    [far, turn, at, up] = mission.id === 'escort' ? [280, 0.75, 8, 11] : [130, 0.9, 7, 6];
    if (mission.id === 'shore') { hill(-700, 1000, 700, 150); hill(300, 1300, 900, 210); }
  }
  if (hero === 'radar' || hero === 'launch') {
    const base = makeBase(hero, world.hazy);
    base.position.y = 34;
    world.scene.add(base);
    hill(0, 0, 330, 44); hill(-600, 500, 700, 160); hill(600, 700, 800, 200);
    [far, turn, at, up] = [330, 0.35, 48, 34];
    if (hero === 'radar') { const missile = makeMissile(world.hazy); missile.scale.setScalar(4.4); missile.position.set(-62, 62, -130); missile.rotation.set(-0.12, Math.PI + 0.35, 0, 'YXZ'); world.scene.add(missile); }
  }
  const camera = new THREE.PerspectiveCamera(fov, w / h, 0.5, 14000);
  camera.position.set(-Math.sin(turn) * far, up, -Math.cos(turn) * far);
  camera.lookAt(0, at, 0);
  world.update(3, camera.position);
  renderer.setSize(w, h, false);
  renderer.toneMappingExposure = mission.sky === 'night' ? 2.6 : 1.1;   // 夜の絵は、小さくても見えるように明るく写す
  renderer.render(world.scene, camera);
  dispose(world.scene);
  c.drawImage(canvas, 0, 0);
  if (mission.id === 'photo') {   // 潜望鏡でのぞいた絵にする
    c.fillStyle = 'rgba(2, 8, 12, .93)'; c.beginPath(); c.rect(0, 0, w, h); c.moveTo(w / 2 + h * 0.48, h / 2); c.arc(w / 2, h / 2, h * 0.48, 0, 7); c.fill('evenodd');
    c.strokeStyle = 'rgba(10, 20, 24, .85)'; c.lineWidth = 1; c.beginPath(); c.moveTo(w / 2, 6); c.lineTo(w / 2, h - 6); c.moveTo(w / 2 - 100, h / 2 + 12); c.lineTo(w / 2 + 100, h / 2 + 12);
    for (let i = -9; i <= 9; i += 1) { c.moveTo(w / 2 + i * 10, h / 2 + 12); c.lineTo(w / 2 + i * 10, h / 2 + (i % 3 ? 8 : 3)); } c.stroke();
  }
  return copy;
}

// 作戦の海図：自艦の出発点から目的地への道と、わかっている敵の動き
function plan(mission) {
  const size = SIZE.plan[0];
  const ocean = makeOcean(mission.map, mission.seed);
  const sheet = terrain(ocean, 420);
  const copy = document.createElement('canvas');
  copy.width = copy.height = size;
  const c = copy.getContext('2d');
  const half = RULES.half + 150;
  const cut = (half / ocean.reach) * 210;
  c.drawImage(sheet, 210 - cut, 210 - cut, cut * 2, cut * 2, 0, 0, size, size);
  const X = (v) => Math.min(size - 8, Math.max(8, ((v + half) / (half * 2)) * size));
  c.lineCap = c.lineJoin = 'round';
  const arrow = (points, color, wide, dash = []) => {
    c.strokeStyle = c.fillStyle = color; c.lineWidth = wide; c.setLineDash(dash);
    c.beginPath(); points.forEach(([x, z], i) => (i ? c.lineTo(X(x), X(z)) : c.moveTo(X(x), X(z)))); c.stroke(); c.setLineDash([]);
    const [a, b] = points.slice(-2); const t = Math.atan2(X(b[1]) - X(a[1]), X(b[0]) - X(a[0]));
    c.beginPath(); for (const k of [0, 2.5, -2.5]) c.lineTo(X(b[0]) + Math.cos(t + k) * wide * 3.4, X(b[1]) + Math.sin(t + k) * wide * 3.4); c.fill();
  };
  c.shadowColor = '#021118'; c.shadowBlur = 4;
  if (mission.mines) { c.fillStyle = 'rgba(255, 182, 72, .85)'; for (let i = 0; i < 34; i += 1) { const z = mission.mines.to + ((i * 7) % 34) / 34 * (mission.mines.from - mission.mines.to); const x = Math.sin(z / 1500) * 520 + ((i * 13) % 34 - 17) * 55; c.beginPath(); c.arc(X(x), X(z), 2.6, 0, 7); c.fill(); } }
  for (const unit of mission.units) if (!unit.step && unit.route) { const mark = unit.tag === 'mark'; arrow([unit.at, ...(unit.loop ? unit.route.slice(0, 1) : unit.route)], unit.team === 0 ? '#62c4ff' : mark ? '#ff5b45' : 'rgba(255, 130, 110, .75)', mark || unit.team === 0 ? 4 : 2.5, unit.loop ? [4, 6] : []); }
  const first = mission.units.find((unit) => unit.tag === 'mark' || unit.tag === 'wolf');
  const goals = mission.steps.filter((step) => step.x !== undefined && step.kind !== 'guard').map((step) => [step.x, step.z]);
  if (!goals.length && first) goals.push([(first.at[0] + first.route[0][0]) / 2, (first.at[1] + first.route[0][1]) / 2 + 500]);
  arrow([mission.start, ...goals], '#ffd873', 4);
  for (const step of mission.steps) if (step.r && step.kind !== 'guard') { c.strokeStyle = '#ffd873'; c.lineWidth = 2.5; c.beginPath(); c.arc(X(step.x), X(step.z), (step.r / (half * 2)) * size, 0, 7); c.stroke(); }
  const spot = (x, z, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(X(x), X(z), r, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); };
  if (mission.base) { spot(...mission.base.at, 9, '#ff5b45'); }
  for (const unit of mission.units) if (unit.moored) spot(...unit.at, 9, '#ff5b45');
  spot(mission.start[0], mission.start[1], 7, '#1d7f8c');
  return copy;
}

// ─────────────────────────────── 形を組み立てる道具

const mat = (color, metalness = 0.7, roughness = 0.35, more = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...more });
const glow = (color, power = 1.6) => new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: power, roughness: 0.4 });
const STEEL = '#8d9aa0'; const DARK = '#2a3238'; const RUBBER = '#1b2023'; const BRASS = '#c79a45'; const GOLD = '#ffc545'; const GREEN = '#4a5f4c'; const RED = '#b0301f';
const group = (...parts) => { const g = new THREE.Group(); g.add(...parts); return g; };
const put = (mesh, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); return mesh; };
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r, h, m, r2 = r, n = 40, open = false) => new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, n, 1, open), m);
const ball = (r, m) => new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), m);
const ring = (r, t, m, arc = Math.PI * 2) => new THREE.Mesh(new THREE.TorusGeometry(r, t, 16, 56, arc), m);
const pipe = (points, r, m) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 80, r, 12), m);
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i, n));
const turnRound = (n, r, make) => many(n, (i) => { const g = group(make(i)); g.children[0].position.x += r; g.rotation.y = (i / n) * Math.PI * 2; return g; });
const HALF = Math.PI / 2;
const bolts = (n, r, m = mat(BRASS)) => turnRound(n, r, () => cyl(0.05, 0.08, m, 0.05, 6));
// 画面や板に描く絵
const picture = (w, h, paint, more = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map, roughness: 0.5, ...more }); };
const lit = (material, power = 1.3) => { material.emissive = new THREE.Color('#fff'); material.emissiveMap = material.map; material.emissiveIntensity = power; return material; };

function sonarBall(shell, face) {
  const g = group(ball(0.92, mat(shell, 0.6, 0.45)));
  for (let i = 0; i < 230; i += 1) {   // 受波器を球の全面に均等に並べる
    const y = 1 - (i / 229) * 2; const r = Math.sqrt(1 - y * y); const t = i * 2.39996;
    const disc = cyl(0.075, 0.09, face, 0.075, 12);
    disc.position.set(Math.cos(t) * r, y, Math.sin(t) * r).multiplyScalar(0.95);
    disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), disc.position.clone().normalize());
    g.add(disc);
  }
  return g;
}
const hullPatch = (material, arc = 1.5, r = 1.7, long = 2.2) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, long, 48, 1, true, -arc / 2, arc), material); material.side = THREE.DoubleSide; m.rotation.x = -HALF; m.rotation.order = 'YXZ'; m.position.y = -r + 0.3; return m; };
const spool = (wire, power) => group(put(cyl(0.95, 0.12, mat(DARK)), -0.55, 0, 0, 0, 0, HALF), put(cyl(0.95, 0.12, mat(DARK)), 0.55, 0, 0, 0, 0, HALF), put(cyl(0.3, 1.5, mat(BRASS)), 0, 0, 0, 0, 0, HALF),
  ...many(11, (i) => put(ring(0.68, 0.052, power ? glow(wire, power) : mat(wire, 0.1, 0.5)), -0.47 + i * 0.094, 0, 0, 0, HALF)));
function pumpBody(color, s = 1) {
  const paint = mat(color, 0.3, 0.4); const g = group(put(ring(0.5, 0.26, paint), 0, 0, 0), put(cyl(0.5, 0.4, paint), 0, 0, 0, HALF), put(cyl(0.2, 0.9, paint), 0.5, 0.55, 0), put(cyl(0.34, 0.1, mat(STEEL)), 0.5, 1, 0), put(cyl(0.36, 1, mat(DARK, 0.4)), 0, 0, -0.75, HALF), put(cyl(0.14, 0.3, mat(BRASS)), 0, 0, 0.35, HALF), put(box(1.3, 0.12, 1.9, mat(DARK)), 0, -0.78, -0.4), ...many(7, (i) => put(ring(0.37, 0.025, mat(STEEL)), 0, 0, -0.4 - i * 0.11)));
  g.scale.setScalar(s); return g;
}
const nose = (long, body, tip) => { const g = group(put(cyl(0.42, long, body), 0, 0, 0, HALF), put(ball(0.42, tip), 0, 0, -long / 2)); g.children[1].scale.z = 1.1; return g; };

const GEARS = {
  bowarray: () => group(sonarBall('#39464c', mat('#b9c7c9', 0.5, 0.3)), put(cyl(0.6, 0.5, mat(DARK), 0.35), 0, -1.1, 0)),
  flank: () => group(hullPatch(mat('#27333a', 0.3, 0.5), 1.7), ...[-0.72, 0, 0.72].map((z) => { const g = group(put(box(0.95, 0.14, 0.5, mat(STEEL)), 0, 0.33, z), ...many(4, (i) => put(box(0.17, 0.06, 0.38, glow('#36d0c0', 0.9)), -0.33 + i * 0.22, 0.42, z))); return g; })),
  thinline: () => group(spool('#d98a2b'), pipe([[0.2, -0.7, 0.1], [0.2, -0.95, 0.7], [0.5, -0.95, 1.2], [1.2, -0.95, 1.1], [1.5, -0.95, 0.5]], 0.055, mat('#d98a2b', 0.1, 0.5)), put(cyl(0.1, 0.5, mat(STEEL)), 1.55, -0.95, 0.2, HALF, 0.1)),
  broadband: () => group(put(box(1.8, 0.9, 0.9, mat('#5b6a66', 0.3)), 0, -0.55, 0), put(box(1.8, 0.1, 0.7, mat(DARK)), 0, -0.1, 0.35, 0.2), put(box(1.7, 1.15, 0.5, mat('#5b6a66', 0.3)), 0, 0.5, -0.2, -0.12), put(new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.88), lit(picture(200, 126, (c, w, h) => { c.fillStyle = '#03150f'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const v = Math.exp(-(((x - 60 - y * 0.35) / 5) ** 2)) + 0.8 * Math.exp(-(((x - 150 + y * 0.2) / 4) ** 2)) + Math.random() * 0.3; c.fillStyle = `rgba(90, 255, 170, ${v})`; c.fillRect(x, y, 2, 2); } }), 1.6)), 0, 0.53, 0.07, -0.12), ...many(9, (i) => put(box(0.12, 0.06, 0.12, i === 7 ? glow('#ff5a3c') : mat('#d8dedb', 0.1)), -0.66 + i * 0.165, -0.02, 0.4, 0.2))),
  sofar: () => group(sonarBall('#7a5512', mat(GOLD, 0.9, 0.2)), ...[1.2, 1.36].map((r, i) => put(ring(r, 0.025, glow('#62e6ff', 2.4)), 0, 0, 0, 1.25 + i * 0.35, 0.3))),
  tiles: () => group(hullPatch(mat('#4b565b', 0.6, 0.4), 1.3), ...many(9, (i) => { const x = (i % 3) - 1; const z = Math.floor(i / 3) - 1; const last = i === 5; const tile = group(box(0.62, 0.13, 0.62, mat(RUBBER, 0, 0.7)), ...many(9, (k) => put(cyl(0.05, 0.02, mat('#0a0c0d', 0, 1), 0.05, 12), -0.2 + (k % 3) * 0.2, 0.07, -0.2 + Math.floor(k / 3) * 0.2))); return put(tile, x * 0.66, 0.38 - Math.abs(x) * 0.13 + (last ? 0.45 : 0), z * 0.67, 0, 0, -x * 0.4 + (last ? 0.45 : 0)); })),
  raft: () => group(put(box(2.2, 0.12, 1.4, mat(DARK)), 0, -0.85, 0), put(box(2, 0.12, 1.25, mat(BRASS)), 0, -0.25, 0), ...[[-0.8, -0.45], [0.8, -0.45], [-0.8, 0.45], [0.8, 0.45]].flatMap(([x, z]) => many(5, (i) => put(ring(0.15, 0.035, mat('#d5dde0')), x, -0.76 + i * 0.11, z, HALF))), put(cyl(0.45, 1.2, mat('#3f6c78', 0.3)), -0.2, 0.3, 0, 0, 0, HALF), ...many(8, (i) => put(ring(0.46, 0.02, mat(STEEL)), -0.7 + i * 0.13, 0.3, 0, 0, HALF)), put(cyl(0.12, 0.6, mat(STEEL)), 0.65, 0.3, 0, 0, 0, HALF), put(box(0.4, 0.3, 0.4, mat(DARK)), -0.2, 0.8, 0)),
  coating: () => group(put(cyl(0.6, 1.1, mat(STEEL), 0.6), 0, 0, 0), put(cyl(0.53, 0.05, mat('#0a1116', 0.2, 0.08)), 0, 0.54, 0), put(ring(0.6, 0.04, mat(STEEL)), 0, 0.55, 0, HALF), put(cyl(0.605, 0.55, mat('#1d6f86', 0.2, 0.5)), 0, 0, 0), put(cyl(0.2, 0.95, mat('#10181c', 0, 0.9)), 1.05, -0.3, 0.45, HALF, 0, 0.6), pipe([[1.35, -0.3, 0.45], [1.6, -0.2, 0.2], [1.3, 0.3, -0.2], [1.15, 0.9, -0.5]], 0.05, mat(BRASS)), put(box(1.6, 0.03, 1.1, mat('#0c1418', 0.1, 0.15)), 1.1, -0.54, 0.4)),
  bearing: () => pumpBody('#2f7f86'),
  hush: () => { const g = new THREE.PlaneGeometry(2.6, 2.2, 60, 50); const p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const x = p.getX(i); const y = p.getY(i); p.setXYZ(i, x, Math.sqrt(Math.max(0, 1.5 - x * x * 0.8)) * 0.9 + Math.sin(y * 7 + x * 2) * 0.05 * Math.abs(x), y + Math.sin(x * 6) * 0.06); } g.computeVertexNormals(); return group(new THREE.Mesh(g, picture(256, 256, (c) => { const k = c.createLinearGradient(0, 0, 256, 256); k.addColorStop(0, '#1a1140'); k.addColorStop(0.5, '#3a2a86'); k.addColorStop(1, '#0c1030'); c.fillStyle = k; c.fillRect(0, 0, 256, 256); c.strokeStyle = GOLD; c.lineWidth = 6; c.strokeRect(9, 9, 238, 238); c.fillStyle = '#dfe8ff'; for (let i = 0; i < 90; i += 1) c.fillRect(20 + Math.random() * 216, 20 + Math.random() * 216, 2, 2); }, { side: THREE.DoubleSide, roughness: 0.35, metalness: 0.4 })), put(cyl(0.85, 2, mat(DARK, 0.5)), 0, 0.1, 0, HALF)); },

  screw: () => group(propeller(1, 7)),
  turbine: () => group(put(cyl(0.16, 2.6, mat(STEEL)), 0, 0, 0, 0, 0, HALF), ...many(8, (i) => { const r = 0.4 + i * 0.085; const wheel = group(cyl(r * 0.55, 0.12, mat(DARK)), ...turnRound(26, r * 0.77, () => { const b = box(r * 0.48, 0.12, 0.02, mat(i % 2 ? '#d7dfe2' : BRASS, 0.9, 0.22)); b.rotation.x = 0.7; return b; })); return put(wheel, -0.95 + i * 0.27, 0, 0, 0, 0, HALF); })),
  lithium: () => group(...many(6, (i) => { const x = (i % 3) * 0.66 - 0.66; const z = i < 3 ? -0.42 : 0.42; return group(put(box(0.58, 1.25, 0.74, mat('#e4ebee', 0.2, 0.4)), x, 0, z), put(box(0.59, 0.34, 0.75, mat('#1e7bbf', 0.2, 0.4)), x, 0.2, z), put(cyl(0.07, 0.16, mat(RED, 0.3)), x - 0.14, 0.7, z), put(cyl(0.07, 0.16, mat(DARK)), x + 0.14, 0.7, z), put(box(0.3, 0.07, 0.02, glow('#5dff9e', 2)), x, -0.3, z + 0.38)); }), put(box(2.2, 0.1, 1.8, mat(DARK)), 0, -0.68, 0), put(box(1.4, 0.05, 0.08, mat('#d98a4a')), 0, 0.8, 0.42)),
  xrudder: () => group(put(cyl(0.5, 1.7, mat('#33444c', 0.4), 0.16), 0, 0, 0, HALF), ...many(4, (i) => { const fin = new THREE.Mesh(foil({ root: 0.95, tip: 0.6, span: 1.05, thick: 0.15, sweep: 0.12, steps: 4, sides: 18 }), mat(i % 2 ? '#e0632e' : '#d7dfe2', 0.3)); const g = group(put(fin, 0, 0.25, 0)); g.rotation.z = Math.PI / 4 + i * HALF; return g; })),
  jet: () => { const g = group(put(cyl(1, 1.2, mat(GOLD, 0.9, 0.22, { side: THREE.DoubleSide }), 0.75, 56, true), 0, 0, 0, HALF), put(ring(1, 0.07, mat(GOLD, 0.9, 0.2)), 0, 0, 0.6), put(ring(0.7, 0.05, glow('#49e8ff', 3)), 0, 0, 0.25)); const p = propeller(0.86, 11); p.position.z = 0.2; g.add(p); return g; },

  loader: () => { const t = makeTorpedo('fast'); t.scale.setScalar(0.5); t.rotation.y = HALF; t.position.y = 0.1; return group(t, put(box(3, 0.1, 0.62, mat(DARK)), 0, -0.35, 0), ...many(5, (i) => put(cyl(0.09, 0.7, mat(STEEL)), -1.2 + i * 0.6, -0.2, 0, HALF)), put(cyl(0.16, 1, mat('#d8a02c', 0.3)), 2, 0.1, 0, 0, 0, HALF), put(cyl(0.08, 1.1, mat('#e7eef0', 0.9, 0.15)), 1.4, 0.1, 0, 0, 0, HALF), put(box(0.12, 0.8, 0.9, mat('#d8a02c', 0.3)), 2.5, 0, 0)); },
  fiber: () => group(spool('#35dcff', 1.5), pipe([[0.2, -0.7, 0.1], [0.4, -0.95, 0.8], [1, -0.9, 1], [1.5, -0.6, 0.6], [1.7, 0.1, 0.4]], 0.035, glow('#35dcff', 2.4)), put(ball(0.09, glow('#eaffff', 4)), 1.72, 0.18, 0.38)),
  heavy: () => { const g = nose(1.5, mat(GREEN, 0.3), mat(RED, 0.2, 0.35)); g.add(put(cyl(0.43, 0.14, mat('#f0c24e', 0.2)), 0, 0, -0.35, HALF), put(cyl(0.43, 0.14, mat('#f0c24e', 0.2)), 0, 0, 0.1, HALF), put(cyl(0.4, 0.05, mat(STEEL)), 0, 0, 0.77, HALF), put(ring(0.33, 0.03, mat(BRASS)), 0, 0, 0.8)); return g; },
  logic: () => group(box(2.2, 0.08, 1.6, mat('#0f5a41', 0.1, 0.5)), put(box(0.7, 0.14, 0.7, mat('#14181b', 0.2, 0.4)), 0, 0.1, 0), put(box(0.42, 0.03, 0.42, glow('#ffc545', 1.6)), 0, 0.18, 0), ...many(12, (i) => put(box(0.28, 0.12, 0.14, mat(i % 3 ? '#1a2024' : BRASS, 0.3)), -0.88 + (i % 6) * 0.35, 0.09, i < 6 ? -0.6 : 0.6)), ...many(10, (i) => put(box(i % 2 ? 0.02 : 0.5, 0.02, i % 2 ? 0.4 : 0.02, glow('#5dffc4', 1.2)), -0.8 + i * 0.18, 0.05, i % 2 ? 0.32 : -0.38)), ...many(8, (i) => put(box(0.12, 0.09, 0.2, mat(GOLD, 0.9, 0.2)), -0.77 + i * 0.22, 0, 0.85))),
  trident: () => { const gold = mat(GOLD, 0.95, 0.18); const prong = (x, h) => group(put(cyl(0.075, h, gold), x, h / 2, 0), put(cyl(0.17, 0.5, gold, 0, 4), x, h + 0.2, 0)); return group(put(cyl(0.09, 2.4, mat('#1d3f6a', 0.5)), 0, -1.2, 0), put(ring(0.55, 0.075, gold, Math.PI), 0, 0.55, 0, 0, 0, Math.PI), put(prong(0, 1), 0, 0, 0), put(prong(-0.55, 0.6), 0, 0.5, 0), put(prong(0.55, 0.6), 0, 0.5, 0), put(ball(0.17, glow('#4ae0ff', 2.6)), 0, 0, 0), put(cyl(0.13, 0.3, gold), 0, -2.3, 0)); },

  frame: () => group(ring(1, 0.13, mat('#6f8790')), put(cyl(1, 0.07, mat('#54707a', 0.5)), 0, 0, -0.03, HALF), ...many(5, (i) => put(box(0.09, Math.sqrt(1 - ((i - 2) * 0.38) ** 2) * 1.9, 0.16, mat('#8aa3ab')), (i - 2) * 0.38, 0, 0.05)), put(cyl(0.42, 0.18, mat(DARK)), 0, -0.1, 0.12, HALF), put(ring(0.42, 0.06, mat(BRASS)), 0, -0.1, 0.22), put(ring(0.17, 0.03, mat(RED, 0.3)), 0, -0.1, 0.3), put(box(0.36, 0.04, 0.04, mat(RED, 0.3)), 0, -0.1, 0.3), put(box(0.04, 0.36, 0.04, mat(RED, 0.3)), 0, -0.1, 0.3)),
  pumps: () => group(put(pumpBody('#c8502a', 0.85), -0.62, 0, 0), put(pumpBody('#c8502a', 0.85), 0.75, 0, 0), pipe([[-0.2, 0.9, 0], [-0.2, 1.3, 0], [0.4, 1.4, 0], [1.18, 1.3, 0], [1.18, 0.9, 0]], 0.13, mat('#2e78a8', 0.3))),
  pressure: () => group(new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.2, 56, 1, true, 0.4, 4.6), mat('#4e6d78', 0.6, 0.35, { side: THREE.DoubleSide })), ...many(6, (i) => put(ring(0.9, 0.06, mat('#a9bcc2'), 4.6), 0, -0.95 + i * 0.38, 0, HALF, 0, -0.4 - 4.6 + HALF))),
  launcher: () => { const g = group(put(box(1.5, 1, 1.2, mat(GREEN, 0.3)), 0, 0, 0), ...many(6, (i) => { const x = (i % 3) * 0.46 - 0.46; const y = i < 3 ? 0.23 : -0.23; return group(put(cyl(0.19, 0.2, mat(STEEL)), x, y, 0.65, HALF), i === 1 ? put(ball(0.17, mat(RED, 0.2)), x, y, 0.95) : put(cyl(0.14, 0.02, mat('#050708', 0, 1)), x, y, 0.76, HALF)); })); g.rotation.x = -0.35; return group(g, put(box(1.1, 0.35, 0.9, mat(DARK)), 0, -0.65, 0), ...many(5, (i) => put(ball(0.05 + (i % 3) * 0.035, mat('#d8f6ff', 0.1, 0.05, { transparent: true, opacity: 0.6 })), -0.1 + Math.sin(i * 2) * 0.25, 0.55 + i * 0.17, 1.25 + i * 0.1))); },
  ark: () => group(box(1.25, 1.8, 0.14, picture(200, 288, (c, w, h) => { c.fillStyle = '#b98548'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(90, 50, 15, .4)'; for (let i = 0; i < 22; i += 1) { c.beginPath(); for (let y = 0; y <= h; y += 12) c.lineTo(i * 9.500 + Math.sin(y / 40 + i) * 4, y); c.stroke(); } c.strokeStyle = '#7c1a12'; c.lineWidth = 13; c.lineCap = 'round'; c.beginPath(); c.arc(100, 74, 19, 0, 7); c.moveTo(100, 94); c.lineTo(100, 220); c.moveTo(62, 124); c.lineTo(138, 124); c.moveTo(38, 176); c.quadraticCurveTo(50, 222, 100, 222); c.quadraticCurveTo(150, 222, 162, 176); c.stroke(); })), put(ring(0.3, 0.05, mat(RED, 0, 0.7), Math.PI), 0, 0.9, 0), put(ball(0.12, mat(GOLD, 0.9, 0.2)), 0, 0.9, 0.05), put(box(1.35, 0.1, 0.2, mat(GOLD, 0.9, 0.25)), 0, 0.9, 0), put(box(1.35, 0.1, 0.2, mat(GOLD, 0.9, 0.25)), 0, -0.9, 0)),
  // 装備ではないが、同じ台で撮るもの
  parts: () => { const cog = (r, n, m) => group(put(cyl(r, 0.22, m), 0, 0, 0), ...turnRound(n, r + 0.06, () => box(0.2, 0.2, 0.17, m)), put(cyl(r * 0.35, 0.24, mat('#0c1418', 0.2, 0.9)), 0, 0, 0)); return group(put(cog(0.75, 14, mat(STEEL)), 0, 0, 0, 1.1, 0, 0.2), put(cog(0.42, 9, mat(BRASS, 0.9, 0.25)), 0.95, -0.35, 0.5, 1.2, 0, -0.3), put(cyl(0.26, 0.2, mat('#d98a4a', 0.9, 0.25), 0.26, 6), -0.7, -0.7, 0.6, 0.6, 0, 0.3)); },
  decoy: () => group(...many(26, (i) => { const t = i * 2.4; const r = 0.15 + (i / 26) * 0.95; return put(ball(0.09 + ((i * 7) % 5) * 0.045, mat('#c9f2ff', 0.1, 0.03, { transparent: true, opacity: 0.55 })), Math.cos(t) * r * 0.8, -0.8 + (i / 26) * 1.9, Math.sin(t) * r * 0.8); }), put(cyl(0.2, 0.75, mat('#e0632e', 0.3)), 0, -0.95, 0, 0.3, 0, 0.4)),
};
const VIEW = { screw: [0.5, 0.12], jet: [0.5, 0.15], frame: [0.45, 0.12], heavy: [-2.1, 0.25], xrudder: [0.55, 0.25], trident: [0.35, 0.05], ark: [0.4, 0.08], turbine: [0.45, 0.25], tiles: [0.6, 0.7], coating: [0.2, 0.5], logic: [0.5, 0.75], loader: [0.5, 0.35], pressure: [-0.2, 0.35], launcher: [0.55, 0.12], flank: [0.7, 0.6], parts: [0, 0.2], hush: [0.6, 0.5], broadband: [0.45, 0.25] };

function crate(kind, open) {
  const [side, trim, light] = { salvage: ['#6b4a2c', '#8b8f86', '#8fe0d8'], naval: ['#3b5560', '#c7d2d6', '#5cb6ff'], secret: ['#17191d', '#ffc545', '#ffd873'] }[kind];
  const wood = kind === 'salvage';
  const face = picture(256, 160, (c, w, h) => {
    c.fillStyle = side; c.fillRect(0, 0, w, h);
    if (wood) for (let y = 0; y < h; y += 32) { c.fillStyle = `rgba(0,0,0,${0.08 + ((y / 32) % 2) * 0.1})`; c.fillRect(0, y, w, 32); c.fillStyle = 'rgba(20,10,0,.6)'; c.fillRect(0, y, w, 3); }
    for (let i = 0; i < 260; i += 1) { c.fillStyle = wood ? `rgba(${i % 2 ? '110,150,130' : '30,18,8'},.22)` : 'rgba(255,255,255,.035)'; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 2 + Math.random() * 13, 1 + Math.random() * 5, 0, 0, 7); c.fill(); }
    c.strokeStyle = trim; c.globalAlpha = 0.85; c.lineWidth = 6;
    if (kind === 'secret') { c.beginPath(); c.arc(w * 0.25, h / 2, 26, 0, 7); c.moveTo(w * 0.25, h / 2 - 14); c.lineTo(w * 0.25, h / 2 + 14); c.stroke(); }
    if (kind === 'naval') { c.beginPath(); c.arc(w * 0.25, 58, 9, 0, 7); c.moveTo(w * 0.25, 66); c.lineTo(w * 0.25, 112); c.moveTo(w * 0.25 - 26, 92); c.quadraticCurveTo(w * 0.25 - 18, 114, w * 0.25, 114); c.quadraticCurveTo(w * 0.25 + 18, 114, w * 0.25 + 26, 92); c.stroke(); }
  }, { roughness: wood ? 0.85 : 0.4, metalness: wood ? 0 : 0.5 });
  const metal = mat(trim, 0.8, wood ? 0.6 : 0.25);
  const band = (x, y, h) => group(put(box(0.14, h, 1.46, metal), x, y, 0), ...[-1, 1].map((z) => put(cyl(0.045, 0.05, metal, 0.045, 8), x, y, z * 0.74, HALF)));
  const body = group(put(box(2.2, 1, 1.4, face), 0, 0, 0), band(-0.8, 0, 1.04), band(0.8, 0, 1.04), put(box(2.26, 0.1, 1.46, metal), 0, -0.48, 0));
  const lid = group(put(box(2.2, 0.4, 1.4, face), 0, 0.2, 0.7), put(box(0.14, 0.44, 1.46, metal), -0.8, 0.2, 0.7), put(box(0.14, 0.44, 1.46, metal), 0.8, 0.2, 0.7), put(box(2.26, 0.09, 1.46, metal), 0, 0.03, 0.7), put(box(0.4, 0.42, 0.12, metal), 0, 0.02, 1.42), put(cyl(0.07, 0.16, mat('#0b0d0f')), 0, 0, 1.45, HALF));
  lid.position.set(0, 0.52, -0.7);
  if (open) { lid.rotation.x = -1.15; body.add(put(box(2.02, 0.05, 1.22, glow(light, 4)), 0, 0.5, 0), ...many(9, (i) => put(ball(0.04 + (i % 3) * 0.025, glow(light, 5)), -0.8 + i * 0.2, 0.75 + ((i * 5) % 7) * 0.12, -0.1 + ((i * 3) % 5) * 0.12))); }
  return group(body, lid);
}
export const GEAR_ART = Object.keys(GEARS);
