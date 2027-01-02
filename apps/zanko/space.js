// AFTERGLOW：宇宙の中で起きることすべて（飛行・戦い・味方と敵の動き・岩・荷・自動航行・カメラ）。
// お金や物語のことは知らず、起きたことを hooks で知らせるだけ。
import * as THREE from './three.module.min.js';
import { Pace } from './pace.js';
import { Bustle } from './bustle.js';
import { SYSTEMS, CRAFT, PILOTS, TRAIT, HULLS, PEOPLES } from './data.js';
import { shipStats, pilotSkill, foesOf, friendsOf, isHostile, isFriend } from './state.js';
import { pickMaker } from './finds.js';
import { craftModel, placeModel, Cradle, CRADLE_R, rockGeometry, ROCK_MATERIAL } from './models.js';
import { Sky, Tunnel, AMANE, SOFT, sprite } from './sky.js';
import { Bolts, Sparks, Flashes, Trail, Dust, Fireballs, Debris, Shells, flameMaterial, flameTime } from './effects.js';
import { Post } from './post.js';

const V3 = THREE.Vector3;
export const vec = (a) => (Array.isArray(a) ? new V3(...a) : a.clone());
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const scatter = (r) => new V3(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5).normalize().multiplyScalar(r);
const FORE = new V3(0, 0, -1);
const t1 = new V3(), t2 = new V3(), t3 = new V3(), t4 = new V3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler();

// 大きな船は、いくつかの球の集まりとして当たりを調べる
const SHAPES = {
  cruiser: [[0, 0, -42, 9], [0, 0, -20, 12], [0, 4, 4, 18], [0, 10, 26, 24], [0, 0, 48, 18]],
  hauler: [[0, 0, -12, 6], [0, 0, -3, 8], [0, 0, 6, 8], [0, 0, 14, 7]],
  tower: [[0, 30, 0, 12], [0, 10, 0, 18], [0, -14, 0, 18]],
  proxy: [[0, 0, -300, 14], [0, 0, -240, 18], [0, 0, -170, 24], [0, 0, -100, 30], [0, 0, -20, 38], [0, 10, 60, 46], [0, 40, 140, 66], [0, 40, 220, 66]],
  ark: [[0, 0, -420, 84], ...[-330, -250, -170, -90, -10, 70, 150, 230, 310, 400].map((z) => [0, 0, z, 74])],
};
const PLACE_R = { harbor: 250, mine: 250, garden: 240, spire: 200, wrecks: 250, listening: 250, cradle: CRADLE_R + 35, golm1: 250, golm2: 240, selk1: 240, selk2: 230, vras1: 240, vras2: 240, fiol1: 240, fiol2: 230, lume1: 230, lume2: 240 };

let serial = 1;

// 照準：この角度（ラジアン）まで合わせると弾が吸いつく。pull は、指の操作で標的へ寄せる強さ、fat は弾の太さ。大きくすると、やさしくなる
export const AIM = { touch: 0.06, mouse: 0.03, pull: 1.2, fat: 5 };
// 回避で転がる秒数と、強い一撃を撃ってくる敵の種類
const TAU = Math.PI * 2, ROLL = 0.55, CHARGERS = /^(saw|brute|guard|ace|.*F)$/;
class Craft {
  constructor(world, model, side, name) {
    this.id = serial; serial += 1;
    this.world = world; this.model = model; this.side = side; this.name = name;
    this.group = craftModel(model); this.parts = this.group.userData;
    this.tilt = new THREE.Group(); this.tilt.add(...this.group.children); this.group.add(this.tilt);
    this.pos = this.group.position; this.q = this.group.quaternion; this.vel = new V3(); this.fwd = new V3(0, 0, -1);
    this.spin = { x: 0, y: 0 }; this.throttle = 0.6; this.boosting = false; this.fuel = 1;
    this.cool = rand(0, 0.6); this.side2 = 0; this.hurtAt = -99; this.age = 0; this.ai = 'still'; this.mode = 'chase'; this.modeT = 0; this.seekT = rand(0, 0.6); this.skill = 1; this.level = 1; this.size = 1;
    this.shape = SHAPES[model] || null;
    this.flames = this.parts.engines.map(({ at, r, color }) => {
      const mesh = new THREE.Mesh(FLAME, flameMaterial(color)); mesh.position.set(...at); mesh.scale.set(r * 0.8, r * 0.8, r * 4); this.tilt.add(mesh);
      const halo = sprite(SOFT, color, r * 6, 0.45); halo.position.set(at[0], at[1], at[2] + r * 0.5); this.tilt.add(halo);
      return { mesh, halo, r };
    });
    this.trails = [];
    world.scene.add(this.group);
  }
  grow(scale) { this.tilt.scale.setScalar(scale); this.radius = (this.parts.radius * 0.62) * scale + 1.5; this.scale = scale; }
  trail(width = 0.5) { const e = this.parts.engines; const list = e.length > 2 ? [e[0], e[1]] : e; this.trails = list.map((n) => ({ at: new V3(...n.at).multiplyScalar(this.scale || 1), line: new Trail(this.world.scene, n.color, width * n.r) })); }
  look(dir) { q1.setFromRotationMatrix(m4.lookAt(ORIGIN, dir, Math.abs(t4.copy(dir).normalize().y) > 0.98 ? SIDE : UP)); this.q.copy(q1); this.fwd.copy(dir).normalize(); return this; }
  point(local, out = new V3()) { return out.set(...local).multiplyScalar(this.scale || 1).applyQuaternion(this.q).add(this.pos); }
  remove() { this.dead = true; this.world.scene.remove(this.group); this.trails.forEach((t) => t.line.drop()); this.trails = []; }
  get hpRate() { return this.hp / this.maxHp; }
}
const ORIGIN = new V3(), UP = new V3(0, 1, 0), SIDE = new V3(1, 0, 0), m4 = new THREE.Matrix4();
const FLAME = new THREE.ConeGeometry(1, 1, 16, 8, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);

export class World {
  constructor(canvas, light) {
    this.light = light;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.post = new Post(this.renderer, light);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 1, 42000);
    this.sky = new Sky(this.renderer, this.scene, light);
    this.tunnel = new Tunnel(this.scene);
    this.bolts = new Bolts(this.scene); this.sparks = new Sparks(this.scene, light ? 1000 : 1800); this.flashes = new Flashes(this.scene); this.dust = new Dust(this.scene, light ? 150 : 260);
    this.fires = new Fireballs(this.scene); this.debris = new Debris(this.scene); this.shells = new Shells(this.scene);
    this.crafts = []; this.missiles = []; this.crates = []; this.finds = []; this.rocks = []; this.places = new THREE.Group(); this.scene.add(this.places);
    this.time = 0; this.shake = 0; this.cam = { pos: new V3(), look: new V3(), up: new V3(0, 1, 0), turn: 0 };
    this.hooks = {}; this.wars = new Set(); this.order = 'free'; this.view = 'chase'; this.warp = 0; this.warpGoal = 0; this.calm = false; this.peace = 0;
    this.ratio = 1; this.pace = new Pace(light ? 3 : 5);
  }

  resize(w, h) {
    this.w = w; this.h = h;
    // 中で描く絵の細かさ（ratio）だけを、重さにあわせて変え、仕上げで画面（skin）へ引きのばす。とても重いときは、画面のほうも粗くする
    const full = Math.min(devicePixelRatio || 1, this.frugal ? 1.5 : 2), ratio = full * this.pace.scale, skin = this.pace.scale < 0.6 ? full * 0.75 : full;
    if (this.full !== `${w},${h},${skin}`) { this.full = `${w},${h},${skin}`; this.renderer.setPixelRatio(skin); this.renderer.setSize(w, h, false); }
    this.ratio = ratio; this.post.resize(Math.round(w * ratio), Math.round(h * ratio));
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.sparks.points.material.uniforms.zoom.value = (h * ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  // ─────────────────────────────── 場所をつくる

  clear() {
    for (const c of this.crafts) c.remove();
    for (const m of this.missiles) this.dropMissile(m);
    for (const c of this.crates) this.scene.remove(c.mesh);
    this.setFinds([]);
    this.crafts = []; this.missiles = []; this.crates = []; this.bolts.clear();
    this.player = null; this.target = null; this.cruise = null; this.sites = []; this.heat = 0; this.ambush = false; this.struckAt = -99;
  }

  enter(id, s) {
    this.clear();
    this.s = s; this.id = id; this.system = SYSTEMS[id];
    this.places.children.forEach((child) => child.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }));
    this.places.clear(); this.rocks = [];
    this.sky.set(this.system);
    const { station, gate } = this.system;
    if (station.model === 'cradle') {
      this.cradle = this.cradle || new Cradle();
      this.stationGroup = this.cradle.group;
    } else this.stationGroup = placeModel(station.model);
    this.stationGroup.position.set(...station.pos);
    this.station = { pos: this.stationGroup.position, r: PLACE_R[station.model] || 240, name: station.en, jp: station.name, model: station.model };
    this.gateGroup = placeModel('gate'); this.gateGroup.position.set(...gate); this.gate = { pos: this.gateGroup.position, r: 190, name: 'GATE' };
    this.glowSheet = gateSheet(); this.gateGroup.add(this.glowSheet);
    this.stationGroup.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial) o.castShadow = o.receiveShadow = true; });
    this.places.add(this.stationGroup, this.gateGroup);
    this.bustle?.drop(); this.bustle = this.busy(station.model) ? new Bustle(this.stationGroup, this.station.r, { color: PEOPLES[this.system.people]?.color || '#ffd9a0', many: this.light ? 12 : 18, beams: this.system.people ? 0 : 2 }) : null;
    this.makeBelt();
    this.peaceTime();
    this.encounterT = rand(18, 34); this.trafficT = 2; this.baseCool = 0; this.calm = false;
    this.camera.clearViewOffset();
  }

  // 人のいない所（廃墟や、だれも知らない観測所）は、にぎわわない
  busy(model) { return model !== 'listening'; }

  makeBelt() {
    const { belt, rocks = 1 } = this.system;
    this.belt = { pos: new V3(...belt), r: 1050, name: 'ASTEROIDS' };
    const many = Math.round((this.light ? 90 : 150) * rocks);
    const kinds = 4, tone = new THREE.Color();
    const sets = Array.from({ length: kinds }, (_, i) => { const mesh = new THREE.InstancedMesh(ROCKS[i] || (ROCKS[i] = rockGeometry(i * 7 + 2, this.light ? 5 : 7)), ROCK_MATERIAL, Math.ceil(many / kinds)); mesh.frustumCulled = false; this.places.add(mesh); return mesh; });
    for (let i = 0; i < Math.ceil(many / kinds) * kinds; i += 1) {
      const r = 7 + Math.random() ** 3 * 62;
      const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * this.belt.r;
      const pos = new V3(Math.cos(a) * d, rand(-1, 1) * 170, Math.sin(a) * d).add(this.belt.pos);
      const rich = Math.random() < (this.system.perk === 'rich' ? 0.6 : 0.22);
      const mesh = sets[i % kinds], index = Math.floor(i / kinds);
      const rock = { pos, r, hp: r * 5, max: r * 5, mesh, index, rich, q: new THREE.Quaternion().setFromEuler(e1.set(rand(0, 6), rand(0, 6), rand(0, 6))) };
      mesh.setMatrixAt(index, m4.compose(pos, rock.q, t1.setScalar(r)));
      mesh.setColorAt(index, tone.set(rich ? '#b98d52' : pick(['#7d766c', '#6a645d', '#8a7f72', '#5d5a58'])));
      this.rocks.push(rock);
    }
  }

  // 自分の船と、僚機・守備の船を置く
  launch(ship, { from = 'station', wings = [], guards = [] } = {}) {
    const st = shipStats(ship);
    const p = new Craft(this, ship.hull, 'you', ship.name);
    Object.assign(p, { stats: st, maxHp: st.hull, hp: Math.max(1, st.hull * ship.hp), maxSh: st.shield, sh: st.shield, regen: st.regen, speed: st.speed, turn: st.turn, accel: st.accel, gun: st.gun, guns: st.guns, missiles: st.missiles, isPlayer: true, boostMax: st.boost, size: st.size, turretCount: st.turrets, ship, spare: st.spare });
    p.grow(1); p.trail(0.45); p.tilt.children[0].castShadow = p.tilt.children[0].receiveShadow = true;
    const spot = from === 'gate' ? this.gate : this.station;
    const head = from === 'gate' ? t1.subVectors(this.station.pos, this.gate.pos).normalize().clone() : t1.subVectors(this.gate.pos, this.station.pos).setY(0).normalize().clone();
    p.pos.copy(spot.pos).addScaledVector(head, from === 'gate' ? 60 : spot.r + 130); p.look(head); p.vel.copy(head).multiplyScalar(p.speed);
    this.player = p; this.crafts.push(p); this.throttle = 0.88;
    wings.forEach((w, i) => this.addMate(w, i, 'wing'));
    guards.forEach((w, i) => this.addMate(w, i, 'guard'));
    this.drones = Array.from({ length: st.bays }, (_, i) => ({ i, wait: 1.5 + i * 0.6, craft: null }));
    this.cam.pos.copy(p.pos).addScaledVector(head, -40).y += 12; this.cam.look.copy(p.pos).addScaledVector(head, 60); this.view = 'chase';
    return p;
  }
  addMate(ship, i, ai) {
    const st = shipStats(ship), skill = pilotSkill(this.s, ship.pilot);
    const c = new Craft(this, ship.hull, 'ally', PILOTS[ship.pilot].name);
    Object.assign(c, { stats: st, maxHp: st.hull * 1.3, hp: st.hull * 1.3, maxSh: st.shield, sh: st.shield, regen: st.regen, speed: st.speed * 1.05, turn: st.turn, accel: st.accel, gun: { ...st.gun, dmg: st.gun.dmg * 0.62 }, guns: st.guns, size: st.size, ai, pilot: ship.pilot, ship, skill: 0.5 + skill.fight * 0.11, slot: i, mate: true, turretCount: st.turrets, reload: rand(3, 8) });
    c.grow(1); c.trail(0.7);
    if (ai === 'guard') { c.home = this.station.pos.clone().add(scatter(this.station.r + 300)); c.pos.copy(c.home); c.look(scatter(1)); } else { c.pos.copy(this.player.pos).add(this.slotOf(i)); c.q.copy(this.player.q); }
    this.crafts.push(c);
    return c;
  }
  // 母艦の無人機。落ちても、しばらくで次が出る
  stepDrones(dt) {
    const p = this.player;
    for (const d of this.drones || []) {
      if (d.craft && !d.craft.dead) continue;
      if (d.craft) { d.craft = null; d.wait = TRAIT.carrier.rebuild; }
      d.wait -= dt; if (d.wait > 0 || this.cruise || this.calm) continue;
      const c = this.spawn('wasp', { at: p.point([(d.i % 2 ? -1 : 1) * 4, -2, 0]), side: 'ally', ai: 'wing', level: 1 + (p.gun.tier || 1) * 1.5, look: p.fwd });
      Object.assign(c, { wasp: true, mate: true, slot: d.i + 4, skill: 0.75, guns: 2, stats: { launcher: {}, line: '' } }); c.vel.copy(p.vel); d.craft = c;
    }
  }
  slotOf(i) { const s = i % 2 ? -1 : 1, n = Math.floor(i / 2) + 1; return t3.set(s * (26 * n + 8), 5 * n, 24 * n).applyQuaternion(this.player.q).clone(); }

  // 敵・味方・民間の船を出す
  spawn(kind, { at, level = this.system.level, side = CRAFT[kind].people || 'pirate', name, ai = 'fighter', look, home, scale, skin, hull = 1 } = {}) {
    const d = CRAFT[kind];
    const c = new Craft(this, skin || d.model, side, name || d.name);
    const up = 1 + (level - 1) * d.grow;
    Object.assign(c, { kind, level, maxHp: d.hull * up * hull, maxSh: d.shield * up * hull, regen: d.shield * up * 0.07, speed: d.speed * (1 + level * 0.008), turn: d.turn, accel: d.capital ? 0.3 : 1.1, guns: 2, size: d.size, capital: !!d.capital, skill: 0.42 + level * 0.05, ai: d.capital ? 'capital' : ai, turretCount: d.capital ? c.parts.turrets.length : 0, level0: level, people: d.people, meek: d.meek || kind === 'hauler' });
    c.hp = c.maxHp; c.sh = c.maxSh;
    c.gun = { dmg: d.dmg + d.dmgUp * (level - 1), rate: d.rate, speed: d.capital ? 520 : 560, color: d.color };
    c.grow(scale || (d.capital || skin || d.people || kind === 'hauler' ? 1 : kind === 'wasp' ? 1.15 : 1.35));
    if (!d.capital) c.trail(0.8);
    c.pos.copy(vec(at)); c.home = home ? vec(home) : c.pos.clone(); c.look(look ? vec(look) : t1.subVectors(this.player ? this.player.pos : this.station.pos, c.pos).normalize().clone());
    this.crafts.push(c);
    return c;
  }
  // 大きな艦に取りつけた、狙える部分
  attach(parent, kind, local, { name, hp, r, side = parent.side, color = '#ffd070' }) {
    const c = new Craft(this, 'crate', side, name);
    c.tilt.clear();
    const core = kind === 'core';
    const mesh = new THREE.Mesh(core ? new THREE.IcosahedronGeometry(r, 4) : new THREE.CylinderGeometry(r * 0.55, r * 0.8, r * 1.6, 8), core ? new THREE.MeshBasicMaterial({ color: '#fff0c4' }) : new THREE.MeshStandardMaterial({ color: '#7d879a', metalness: 0.5, roughness: 0.4, emissive: color, emissiveIntensity: 0.5 }));
    c.tilt.add(mesh, sprite(SOFT, color, r * (core ? 11 : 5), core ? 0.9 : 0.6));
    Object.assign(c, { ai: 'mount', parent, local, maxHp: hp, hp, maxSh: 0, sh: 0, regen: 0, radius: r * 1.15, capital: true, speed: 0, size: r / 2, fixed: true });
    c.scale = 1; parent.point(local, c.pos);
    this.crafts.push(c);
    return c;
  }

  // ─────────────────────────────── 敵か味方か

  // だれとだれが争っているかを、ふだんの形にもどす。星人どうしの争いと、こちらを憎む星人も入れる
  peaceTime() {
    this.wars = new Set(['pirate|you', 'pirate|gov', 'pirate|league', 'pirate|civil', 'pirate|ally', 'feral|you', 'feral|ally']);
    this.angry = new Set(); this.pals = new Set();          // ここで怒らせた星人 / 親しい星人
    for (const id of Object.keys(PEOPLES)) { this.war('pirate', id); for (const o of foesOf(id)) this.war(id, o); }
    this.sideUp();
  }
  // 好感が変わったとき、敵味方をあわせる
  sideUp() { if (this.s) for (const id of Object.keys(PEOPLES)) { const hate = this.angry.has(id) || isHostile(this.s, id); this.war(id, 'you', hate); this.war(id, 'ally', hate); if (isFriend(this.s, id)) this.pals.add(id); else this.pals.delete(id); } }
  foe(a, b) { return a !== b && (this.wars.has(`${a}|${b}`) || this.wars.has(`${b}|${a}`)); }
  war(a, b, on = true) { for (const key of [`${a}|${b}`, `${b}|${a}`]) { if (on) this.wars.add(key); else this.wars.delete(key); } }
  foesNear(from, side, range) { let best = null, near = range; for (const c of this.crafts) { if (c.dead || c.hidden || c.safe || c.proof || !this.foe(side, c.side)) continue; const d = c.pos.distanceTo(from) - c.radius; if (d < near) { near = d; best = c; } } return best; }
  hostiles(range = 1700) { return this.player ? this.crafts.filter((c) => !c.dead && !c.hidden && !c.safe && !c.asleep && this.foe('you', c.side) && c.pos.distanceTo(this.player.pos) < range + c.radius) : []; }

  // ─────────────────────────────── 毎回の更新

  update(dt, input) {
    this.time += dt;
    if (this.player && !this.player.dead) this.fly(this.player, dt, input);
    for (const c of this.crafts) { if (c.dead || c.isPlayer) continue; c.age += dt; this.think(c, dt); }
    for (const c of this.crafts) if (!c.dead) this.move(c, dt);
    this.crafts = this.crafts.filter((c) => !c.dead);
    this.stepBolts(dt); this.stepMissiles(dt); this.stepCrates(dt); this.stepFinds(dt); if (this.player && !this.player.dead) { this.stepDrones(dt); this.stepTraits(this.player, dt); }
    if (this.cradle && this.id === 'yuran') this.baseGuns(dt);
    if (this.player && !this.player.dead && this.view === 'chase') this.director(dt);
    this.draw(dt);
  }

  draw(dt) {
    this.drawSight();
    this.moveCamera(dt);
    this.sky.update(this.camera, this.time, dt, this.ratio * Math.max(0.8, this.h / 900));
    this.cradle?.update(this.time); this.bustle?.update(this.time);
    this.bolts.draw(); this.sparks.update(dt); this.flashes.update(dt);
    this.dust.mesh.visible = this.view === 'chase';
    if (this.player) this.dust.update(this.camera.position, this.player.vel);
    this.warp += clamp(this.warpGoal - this.warp, -dt * 1.6, dt * 1.6);
    this.tunnel.update(this.camera, this.time, this.warp);
    this.fires.update(dt); this.debris.update(dt); this.shells.update(dt); flameTime.value = this.time % 100;
    if (this.glowSheet) this.glowSheet.material.uniforms.time.value = this.time;
    if (this.view === 'dock' && !this.show) this.sky.shade(this.station.pos, this.station.r * (this.station.model === 'spire' ? 3 : 1.35)); else if (this.show) this.sky.shade(this.show, this.showR * 1.15); else if (this.player) this.sky.shade(this.player.pos, this.player.parts.radius * 1.3);
    this.post.render(this.scene, this.camera, this.player?.isPlayer && !this.player.dead && this.view === 'chase' ? clamp(0.9 - this.player.hpRate * 2.4, 0, 0.8) * (0.75 + Math.sin(this.time * 5) * 0.25) : 0);
  }

  // 1コマごとに呼ばれる。重ければ粗く、余力があれば細かくする（pace.js）
  watchPace(ms) { if (this.pace.tick(ms)) this.resize(this.w, this.h); }

  // 造船所で選んだ船を、港の前に浮かべて見せる。null で片づける
  showShip(hull) {
    if (this.shown === hull) return; this.shown = hull;
    if (this.showGroup) { this.scene.remove(this.showGroup); this.showGroup = null; this.show = null; }
    if (!hull) { if (this.view === 'hangar') this.view = 'dock'; return; }
    const g = this.showGroup = craftModel(hull); g.children[0].castShadow = g.children[0].receiveShadow = true;
    const away = t1.copy(this.sky.sunDir).setY(0).normalize().applyAxisAngle(UP, 0.9); g.position.copy(this.station.pos).addScaledVector(away, this.station.r * 2.6); g.position.y += this.station.r * 0.3;
    this.showR = g.userData.radius; this.show = g.position; this.view = 'hangar'; this.scene.add(g);
  }

  // ── 自分の操縦

  fly(p, dt, input) {
    p.age += dt;
    let x = input.x, y = input.y;
    const auto = this.cruise;
    if (auto) { this.stepCruise(p, dt, input); return; }
    const focus = this.assistPoint(p);
    // 狙いの補助：標的の近くに船首があるときは、少し引き寄せる
    const { easy } = this.s.opts;
    if (focus && !input.still && (easy || focus.off < 0.2)) {
      const local = t1.copy(focus.at).sub(p.pos).applyQuaternion(q1.copy(p.q).invert()).normalize();
      if (local.z < -0.9) { const pull = easy ? (input.touch ? 1.5 : 0.7) : input.touch ? AIM.pull : 0; x = clamp(x * 0.85 + local.x * pull, -1, 1); y = clamp(y * 0.85 + local.y * pull, -1, 1); }
    }
    const bend = Math.hypot(x, y), chase = focus && focus.off < 0.45 ? clamp((focus.craft.pos.distanceTo(p.pos) - focus.craft.radius - 70) / 330, 0.3, 1) : 1;
    p.throttle = input.brake ? 0.22 : this.throttle * Math.min(chase, 1.12 - bend * 0.42);
    p.boosting = input.boost && p.fuel > 0 && !p.spent;
    p.fuel = clamp(p.fuel + (p.boosting ? (this.system.perk === 'gale' ? 0 : -dt / p.boostMax) : dt / 7), 0, 1);
    if (p.fuel <= 0) p.spent = true; else if (p.fuel > 0.25 || !input.boost) p.spent = false;
    // 遅いほうが、よく曲がる
    this.dodge(p, dt, input, x, y);
    const nimble = p.boosting ? 0.62 : 1.12 - p.throttle * 0.24;
    this.steer(p, x * nimble, y * nimble, dt, 7);
    p.cool -= dt;
    // 指の操作では、狙いが合えば自分で撃つ。敵がいないときは、正面の岩も撃つ
    const near = focus && focus.close && focus.craft.pos.distanceTo(p.pos) - focus.craft.radius < (p.gun.range || 950), rock = !focus && (input.autofire || input.fire) ? this.rockAhead(p) : null;
    if ((input.fire || (input.autofire && (near || rock))) && p.cool <= 0 && p.gun.dmg) {
      const volley = Math.min(2, p.guns);
      for (let i = 0; i < volley; i += 1) this.volley(p, focus?.near ? focus.at : rock ? rock.pos : null, 0.004);   // ぴったり合っていないときは、船首の向きへまっすぐ飛ぶ
      p.cool = (1 / p.gun.rate) * (volley / p.guns);
      this.hooks.sound?.('shot', p.gun);
    }
    if (input.missile) this.launchMissile(p);
    if (p.turretCount) this.turrets(p, dt, 820, p.gun.dmg * 0.5);
    if (p.stats.line === 'missile' && p.stats.launcher.dmg && p.missiles < p.stats.missiles) { p.reload = (p.reload || 0) + dt * (p.stats.launcher.salvo || 1); if (p.reload > TRAIT.missile.reload) { p.reload = 0; p.missiles += 1; } }
    if (p.stats.mend && this.time - p.hurtAt > 5) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * p.stats.mend * dt);
    // ぶつかる：港・岩・大きな艦
    this.bump(p, this.station.pos, this.station.r * (this.station.model === 'cradle' ? 1 : 0.62));
    if (p.pos.distanceTo(this.belt.pos) < this.belt.r + 200) for (const rock of this.rocks) if (rock.hp > 0) this.bump(p, rock.pos, rock.r * 0.95);
    for (const c of this.crafts) if (c !== p && !c.dead && c.shape) for (const [sx, sy, sz, r] of c.shape) this.bump(p, c.point([sx, sy, sz], t2), r);
  }
  // 正面にある、手ごろな岩
  rockAhead(p) {
    if (p.pos.distanceTo(this.belt.pos) > this.belt.r + 600) return null;
    let best = null, least = 620;
    for (const rock of this.rocks) { if (rock.hp <= 0) continue; const to = t1.subVectors(rock.pos, p.pos), d = to.length() - rock.r; if (d < least && to.angleTo(p.fwd) < 0.05 + Math.atan(rock.r / (d + rock.r))) { least = d; best = rock; } }
    return best;
  }
  // 系統と装備の、自動で働く能力
  stepTraits(p, dt) {
    const { dig, line } = p.stats;
    if (this.system.perk === 'mend' && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.01 * dt);
    if (dig && !this.cruise) {
      // 採掘光線：近くの岩を、自動で掘る
      const reach = 330 + p.size * 60; let best = null, least = reach;
      if (p.pos.distanceTo(this.belt.pos) < this.belt.r + 400) for (const rock of this.rocks) if (rock.hp > 0) { const d = rock.pos.distanceTo(p.pos) - rock.r; if (d < least) { least = d; best = rock; } }
      this.digging = best;
      if (best) { p.digT = (p.digT || 0) - dt; if (p.digT <= 0) { p.digT = 0.12; const from = p.point([0, -p.parts.radius * 0.25, -p.parts.radius * 0.4], new V3()), at = t2.subVectors(p.pos, best.pos).normalize().multiplyScalar(best.r * 0.9).add(best.pos).clone(); const dir = at.clone().sub(from), far = dir.length(); dir.normalize(); this.bolts.add({ pos: from.clone().addScaledVector(dir, far / 2), prev: from, vel: dir.multiplyScalar(1), age: 1, life: 1.14, ray: true, color: '#ffcf70', thick: 0.3, long: far }); this.breakRock(best, dig * 0.12, at, p); } }
    }
    if (line === 'escort') for (const c of this.crafts) if (!c.dead && (c === p || c.mate || c.side === 'ally') && c.pos.distanceTo(p.pos) < TRAIT.escort.reach) { const k = TRAIT.escort.mend * dt * (this.time - c.hurtAt > 3 ? 1.6 : 1); c.hp = Math.min(c.maxHp, c.hp + c.maxHp * k); c.sh = Math.min(c.maxSh, c.sh + c.maxSh * k); }
  }
  bump(p, at, r) {
    const d = t1.subVectors(p.pos, at), far = d.length(), reach = r + p.radius * 0.6;
    if (far > reach) return;
    d.divideScalar(far || 1); p.pos.copy(at).addScaledVector(d, reach);
    const into = -p.vel.dot(d);
    if (into > 0) { p.vel.addScaledVector(d, into * 1.4); if (into > 30 && this.time - (p.bumpAt || -9) > 0.7) { p.bumpAt = this.time; this.hurt(p, Math.min(into * 0.12, p.maxHp * 0.08), { at: p.pos.clone() }); this.shake = 0.8; this.hooks.sound?.('bump'); } }
  }

  // ── 回避と、敵の強い一撃

  // 敵が近くにいるときに BOOST を押すと、その瞬間に横へ転がってかわす。転がっているあいだは当たらない。
  // 強い一撃を引きつけてかわすと（PERFECT）、防壁が戻り、しばらく主砲が強くなる
  dodge(p, dt, input, x, y) {
    const tap = input.boost && !p.boostHeld; p.boostHeld = input.boost;
    p.rollCool = Math.max(0, (p.rollCool || 0) - dt); p.over = Math.max(0, (p.over || 0) - dt);
    if (tap && !p.rollCool && (this.charge || this.hostiles(1300).some((c) => !c.meek))) {
      const turn = Math.abs(x) > 0.15 ? Math.sign(x) : (p.rollSide = -(p.rollSide || 1));
      p.rollT = ROLL; p.rollCool = 1.5; p.rollTurn = turn; p.slide = new V3(turn * 105, Math.abs(y) > 0.3 ? y * 80 : 0, 0).applyQuaternion(p.q); this.hooks.sound?.('dodge');
      const shot = this.bolts.list.some((b) => b.heavy && b.by !== p && b.pos.distanceTo(p.pos) < 480);
      if (shot || (this.charge && this.charge.t < 0.3)) { p.over = 4; p.sh = Math.min(p.maxSh, p.sh + p.maxSh * 0.3); this.slow = 0.45; this.hooks.perfect?.(); }
    }
    if (p.rollT > 0) { p.rollT -= dt; p.pos.addScaledVector(p.slide, dt * Math.min(1.4, p.rollT / ROLL * 2)); }
  }
  // 力をためて、強い一撃を撃つ。赤い線が出て、およそ1秒後に飛んでくる。同時に撃つのは1隻だけ
  charging(c, goal, d, off, dt) {
    if (c.charge) {
      c.throttle = 0.45; c.boosting = false; c.charge.t -= dt; c.charge.seen = this.time;
      if (goal !== this.player || goal.dead || off > 1 || d > 900) { this.calmDown(c); return false; }
      if (c.charge.t > 0) return true;
      const at = c.pos.clone().addScaledVector(c.fwd, c.radius), aim = this.lead(at, goal, 900), dir = aim.sub(at).normalize(), dmg = c.gun.dmg * 5.5;
      this.bolts.add({ pos: at, prev: at.clone(), vel: dir.multiplyScalar(900), age: 0, life: 1.3, dmg, vsShield: 1, vsHull: 1, side: c.side, by: c, color: '#ff3348', thick: 0.95, long: 34, heavy: true });
      this.flashes.add(at, '#ff5a5a', 6, 22, 0.25); this.hooks.sound?.('heavy', c.pos); this.calmDown(c); return false;
    }
    c.chargeT = (c.chargeT ?? rand(3, 7)) - dt;
    if (c.chargeT > 0 || this.charge || this.time < (this.chargeAt || 0) || !goal.isPlayer || this.cruise || d > 620 || d < 130 || off > 0.22 || !CHARGERS.test(c.kind) ) return false;
    c.charge = { t: 1.05, by: c, seen: this.time }; this.charge = c.charge; this.hooks.warn?.(c); return true;
  }
  calmDown(c) { if (this.charge === c.charge) this.charge = null; c.charge = null; c.chargeT = rand(6, 11); this.chargeAt = this.time + 2.2; }
  // 狙われている印の赤い線
  drawSight() {
    const p = this.player; let c = this.charge?.by; if (!this.sight) { this.sight = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff3048', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); this.scene.add(this.sight); }
    if (c && (c.dead || this.time - this.charge.seen > 0.3)) { this.calmDown(c); c = null; }   // 逃げたり落ちたりしたら、消す
    this.sight.visible = Boolean(c && !c.dead && p && !p.dead); if (!this.sight.visible) return;
    const end = t1.copy(p.pos).addScaledVector(p.up || UP, -1.5), w = 0.1 + this.charge.t * 0.5; this.sight.position.copy(c.pos).lerp(end, 0.5); this.sight.lookAt(end); this.sight.scale.set(w, w, c.pos.distanceTo(end)); this.sight.material.opacity = 0.75 - this.charge.t * 0.4;
  }

  // 船首のむく先。照準の印も、カメラも、この点に合わせる
  aimPoint(p) { return t3.copy(p.fwd).multiplyScalar(420).add(p.pos); }
  steer(c, x, y, dt, snap = 5) {
    const ease = 1 - Math.exp(-snap * dt);
    c.spin.x += (x - c.spin.x) * ease; c.spin.y += (y - c.spin.y) * ease;
    const yaw = -c.spin.x * c.turn * dt, pitch = c.spin.y * c.turn * dt;
    // 上下の感覚を失わないよう、ゆっくり水平に戻す
    t1.set(1, 0, 0).applyQuaternion(c.q); t2.set(0, 1, 0).applyQuaternion(c.q); t3.set(0, 0, -1).applyQuaternion(c.q);
    const level = Math.atan2(t1.y, t2.y) * (1 - t3.y * t3.y) * 1.5 * dt;
    c.q.multiply(q1.setFromEuler(e1.set(pitch, yaw, -level, 'YXZ'))).normalize();
    c.fwd.copy(FORE).applyQuaternion(c.q);
    const bank = clamp(-c.spin.x * 0.95, -1, 1);
    if (c.rollT > 0) c.tilt.rotation.z = -c.rollTurn * TAU * (1 - (c.rollT / ROLL)) ** 0.8; else { if (Math.abs(c.tilt.rotation.z) > 2) c.tilt.rotation.z %= TAU; if (c.tilt.rotation.z < -3) c.tilt.rotation.z += TAU; if (c.tilt.rotation.z > 3) c.tilt.rotation.z -= TAU; }
    c.tilt.rotation.z += (bank - c.tilt.rotation.z) * (c.rollT > 0 ? 0 : 1 - Math.exp(-5 * dt)); c.tilt.rotation.x = c.spin.y * 0.12;
  }
  // 行きたい向きへ舵を切る。返すのは、向きとのずれ（ラジアン）
  turnTo(c, dir, dt) {
    const local = t4.copy(dir).normalize().applyQuaternion(q1.copy(c.q).invert());
    const flatTurn = Math.atan2(local.x, -local.z), lift = Math.atan2(local.y, Math.hypot(local.x, local.z));
    const off = Math.acos(clamp(-local.z, -1, 1));
    this.steer(c, clamp(flatTurn * 2.6, -1, 1), clamp(lift * 2.6, -1, 1), dt, c.capital ? 1 : 5);
    return off;
  }

  move(c, dt) {
    if (c.ai === 'mount') { c.parent.point(c.local, c.pos); if (c.parent.dead) c.remove(); return; }
    const top = c.speed * c.throttle * (c.boosting ? 2.15 : 1) * (c.limp ? 0.5 : 1) * (c.slowT > 0 ? 0.45 : 1); if (c.slowT > 0) { c.slowT -= dt; if (Math.random() < dt * 9) this.sparks.one(c.pos.x + rand(-3, 3), c.pos.y + rand(-3, 3), c.pos.z + rand(-3, 3), c.vel.x, c.vel.y, c.vel.z, '#d08bff', 1.6, 0.4); }
    if (!(c.isPlayer && this.cruise?.going)) { t1.copy(c.fwd).multiplyScalar(top); c.vel.lerp(t1, 1 - Math.exp(-2.4 * (c.accel || 1) * dt)); }
    c.pos.addScaledVector(c.vel, dt);
    if (this.time - c.hurtAt > 3.6 && c.sh < c.maxSh && this.system.perk !== 'storm') c.sh = Math.min(c.maxSh, c.sh + c.regen * dt);
    const power = clamp(c.throttle * 0.6 + (c.boosting ? 0.9 : 0) + (c.isPlayer && this.cruise?.going ? 1.4 : 0), 0.1, 2);
    for (const f of c.flames) { const flick = 0.9 + Math.random() * 0.2; f.mesh.scale.z = f.r * (1.2 + power * (c.capital ? 3 : 5.4)) * flick; f.halo.scale.setScalar(f.r * (3 + power * 3) * flick); }
    for (const t of c.trails) t.line.update(t4.copy(t.at).applyQuaternion(c.q).add(c.pos), this.camera.position, dt, c.isPlayer ? Math.min(0.35, power * 0.2) : Math.min(0.5, power * 0.4));
    if (c.capital && c.hpRate < 0.5 && Math.random() < dt * 5) { const [sx, sy, sz, r] = pick(c.shape || [[0, 0, 0, c.radius * 0.6]]); this.flashes.add(c.point([sx + rand(-r, r), sy + rand(-r, r), sz], t2), '#ff9a50', 2, r * 0.6, 0.5); this.sparks.burst(t2, 6, { colors: EMBER, speed: 30, size: 2, life: 1 }); }
    else if (!c.capital && c.hpRate < 0.35 && Math.random() < dt * 20) this.sparks.one(c.pos.x, c.pos.y, c.pos.z, rand(-6, 6), rand(-6, 6), rand(-6, 6), pick(EMBER), 2.4, 0.8);
  }

  // ── 狙いと射撃

  // 動く相手の、弾が届くころの位置
  lead(from, target, speed) {
    const d = target.pos.distanceTo(from), t = d / speed;
    return new V3().copy(target.pos).addScaledVector(target.parent ? target.parent.vel : target.vel, t);
  }
  assistPoint(p) {
    // near は「当たる」ところまで合った印、close は自動射撃が撃ちはじめる近さ。「かんたん照準」では、どちらも広い
    const { easy } = this.s.opts, cone = (easy ? (this.touch ? 0.15 : 0.1) : this.touch ? AIM.touch : AIM.mouse) * (p.stats.aim || 1), wide = easy ? cone : 0.11;
    let best = null, least = 9;
    const check = (c) => {
      const d = c.pos.distanceTo(p.pos); if (d > 1000 + c.radius) return;
      const at = this.lead(p.pos, c, p.gun.speed); const off = t1.subVectors(at, p.pos).angleTo(p.fwd);
      const loose = cone + Math.atan(c.radius * 0.5 / d); const score = off - (c === this.target ? 0.08 : 0);
      if (off < 0.5 && score < least) { least = score; best = { at, near: off < loose && d < 950 + c.radius, close: off < Math.max(loose, wide) && d < 950 + c.radius, craft: c, off }; }
    };
    for (const c of this.crafts) if (!c.dead && !c.hidden && !c.safe && !c.proof && this.foe('you', c.side)) check(c);
    this.focus = best;
    return best;
  }
  // 主砲の1回ぶん。散弾は、いくつもまとめて出る
  volley(c, aim, spread) {
    const n = c.gun.pellets || 1;
    for (let i = 0; i < n; i += 1) { this.shoot(c, aim, n > 1 ? 0.04 : spread); if (i < n - 1) c.side2 -= 1; }
  }
  shoot(c, aim, spread, from = null, dmg = c.gun.dmg, speed = c.gun.speed) {
    const at = new V3();
    if (from) c.point(from, at); else { const guns = c.parts.guns; if (guns.length) c.point(guns[c.side2 % guns.length], at); else at.copy(c.pos); c.side2 += 1; }
    const dir = aim ? t1.subVectors(aim, at).normalize() : t1.copy(c.fwd).multiplyScalar(700).add(c.pos).sub(at).normalize();
    dir.x += rand(-spread, spread); dir.y += rand(-spread, spread); dir.z += rand(-spread, spread); dir.normalize();
    const big = clamp(dmg / 14, 0.6, 2.4);
    this.bolts.add({ pos: at, prev: at.clone(), vel: dir.clone().multiplyScalar(speed), age: 0, life: (c.gun.range || 1020) / speed * (c.capital ? 1.3 : 1), dmg, gun: c.gun, vsShield: c.gun.vsShield || 1, vsHull: c.gun.vsHull || 1, side: c.side, by: c, color: c.gun.color, thick: 0.26 * big ** 0.5, long: clamp(speed / 60, 9, 24) });
    if (c.isPlayer || at.distanceTo(this.camera.position) < 500) this.flashes.add(at, c.gun.color, 2, 4.5 * big ** 0.4, 0.07);
  }
  turrets(c, dt, range, dmg) {
    range = Math.min(range, c.gun.range || range); dmg *= c.gun.pellets ? 3 : 1;
    c.turretT = c.turretT || [];
    const list = c.parts.turrets;
    for (let i = 0; i < Math.min(c.turretCount, list.length); i += 1) {
      c.turretT[i] = (c.turretT[i] ?? rand(0, 2)) - dt;
      if (c.turretT[i] > 0) continue;
      const at = c.point(list[i], new V3()); const foe = this.foesNear(at, c.side, range);
      c.turretT[i] = foe ? (1 / Math.max(0.3, c.isPlayer || c.mate ? 1.6 : c.gun.rate)) * rand(0.7, 1.3) : 0.6;
      if (foe) this.shoot(c, this.lead(at, foe, c.gun.speed), c.mate || c.isPlayer ? 0.018 : 0.032, list[i], dmg, c.gun.speed);
    }
  }

  stepBolts(dt) {
    const near = this.rocks.length && this.player && this.player.pos.distanceTo(this.belt.pos) < this.belt.r + 1200;
    const keep = [];
    for (const b of this.bolts.list) {
      b.age += dt; if (b.age > b.life) continue;
      if (b.ray) { keep.push(b); continue; }
      b.prev.copy(b.pos); b.pos.addScaledVector(b.vel, dt);
      let hit = null, best = 2;
      const seg = t1.subVectors(b.pos, b.prev), len2 = seg.lengthSq();
      const test = (center, r, thing) => { const t = clamp(t2.subVectors(center, b.prev).dot(seg) / len2, 0, 1); if (t < best && t3.copy(b.prev).addScaledVector(seg, t).distanceToSquared(center) < r * r) { best = t; hit = thing; } };
      for (const c of this.crafts) {
        if (c.dead || c.hidden || c === b.by || !this.foe(b.side, c.side)) continue;
        if (c.pos.distanceToSquared(b.pos) > (c.parts.radius * 1.3 + 60) ** 2 && !c.fixed) continue;
        if (c.shape) for (const [x, y, z, r] of c.shape) test(c.point([x, y, z], t4), r, c);
        else test(c.pos, c.radius + (b.side === 'you' ? AIM.fat : 0), c);
      }
      if (this.station.model === 'cradle') test(this.station.pos, this.station.r - 10, 'wall');
      if (near) for (const rock of this.rocks) if (rock.hp > 0 && Math.abs(rock.pos.x - b.pos.x) < 110 && Math.abs(rock.pos.z - b.pos.z) < 110) test(rock.pos, rock.r, rock);
      if (!hit) { keep.push(b); continue; }
      const at = new V3().copy(b.prev).addScaledVector(seg, best);
      if (hit === 'wall') this.sparks.burst(at, 4, { colors: EMBER, speed: 20, size: 1.5, life: 0.4 });
      else if (hit instanceof Craft) this.hurt(hit, b.dmg, { at, by: b.by, vsShield: b.vsShield, vsHull: b.vsHull, pierce: b.gun?.pierce, slow: b.gun?.slow, leech: b.gun?.leech, from: b.vel });
      else this.breakRock(hit, b.dmg, at, b.by);
    }
    this.bolts.list = keep;
  }

  breakRock(rock, dmg, at, by) {
    rock.hp -= dmg; this.sparks.burst(at, 5, { colors: ['#ffcf8a', '#a08a70'], speed: 26, size: 1.6, life: 0.5 });
    if (rock.hp > 0) return;
    rock.mesh.setMatrixAt(rock.index, m4.makeScale(0, 0, 0)); rock.mesh.instanceMatrix.needsUpdate = true;
    this.sparks.burst(rock.pos, 40, { colors: ['#d8b48a', '#8a7358', '#ffcf8a'], speed: 20 + rock.r, size: rock.r * 0.3, life: 1.3 }); this.flashes.add(rock.pos, '#ffcf9a', rock.r, rock.r * 2.6, 0.3); this.fires.add(rock.pos, rock.r * 1.9, 1.3, '#b0855a'); this.debris.add(rock.pos, 8, rock.r * 0.16, 16 + rock.r * 0.4); this.hooks.sound?.('crack', rock.pos);
    if (!by?.isPlayer && !by?.mate) return;
    const n = Math.max(1, Math.round((rock.r / 13 + (rock.rich ? 2 : 0)) * (by.stats.yield || 1)));
    for (let i = 0; i < Math.min(4, n); i += 1) this.crate(rock.pos.clone().add(scatter(rock.r * 0.5)), { good: rock.rich && Math.random() < 0.55 ? 'metal' : 'ore', n: Math.ceil(n / Math.min(4, n)) });
    this.hooks.mined?.(n);
  }

  hurt(c, dmg, { at, by, vsShield = 1, vsHull = 1, pierce = 0, slow = 0, leech = 0, from = null } = {}) {
    if (c.dead) return;
    if (c.proof) { this.flashes.add(at || c.pos, '#fff2c8', 3, 12, 0.2); if (by?.isPlayer) this.hooks.proof?.(c); return; }
    if (c.rollT > 0 && by) return;                          // 回避のあいだは当たらない
    if (by?.over > 0) dmg *= 1.6;
    if (c.charge && dmg > c.maxHp * 0.16) this.calmDown(c);  // ためている相手に強く当てると、止められる
    c.hurtAt = this.time; c.by = by || c.by; if (c.isPlayer && by) this.struckAt = this.time;
    if (by?.isPlayer) this.hooks.sound?.(c.sh > 0 ? 'tick-shield' : 'tick-hull', c.pos);
    if (c.isPlayer || c.mate) dmg *= c.ease || 1;
    // 重砲の船は、正面から受ける弾に強い
    if (c.stats?.line === 'gun' && from && t1.copy(from).normalize().dot(c.fwd) < -0.5) dmg *= TRAIT.gun.front;
    if (slow && !c.capital) c.slowT = Math.max(c.slowT || 0, slow);
    if (leech && by && !by.dead && by.maxSh) by.sh = Math.min(by.maxSh, by.sh + dmg * leech);
    if (c.sh > 0) {
      const through = dmg * pierce, blocked = dmg - through, taken = Math.min(c.sh, blocked * vsShield); c.sh -= taken; dmg = through + blocked - taken / vsShield;
      const near = c.pos.distanceTo(this.camera.position) < 900;
      if (at && c.capital) this.flashes.add(at, '#8cc8ff', 4, 18, 0.22, { power: 0.8 }); else if (at && near) this.shells.add(c, at, c.radius * 1.3 + 1, { color: c.isPlayer ? '#1d4a78' : '#5fb4ff' });
      if (c.isPlayer) { this.hooks.hit?.('shield'); this.shake = Math.max(this.shake, 0.18); if (c.sh <= 0) this.hooks.sound?.('down'); }
      if (c.sh <= 0 && !c.capital) { this.shells.add(c, at || c.pos, c.radius * 1.5 + 1, { full: true, color: '#9ad4ff' }); if (c.stats?.burst) this.shockwave(c); }
    }
    if (dmg <= 0.01) return;
    c.hp -= dmg * vsHull * (c.soft || 1);
    if (at) { this.flashes.add(at, '#ffb870', 2, 7, 0.14); this.sparks.burst(at, 6, { colors: EMBER, speed: 40, size: 1.2, life: 0.5, drift: t4.copy(c.vel) }); }
    if (c.isPlayer) { this.hooks.hit?.('hull'); this.shake = Math.max(this.shake, 0.5); }
    // 予備の防壁：あぶないとき、一度だけ
    if (c.spare && c.hp > 0 && c.hp < c.maxHp * 0.3) { c.spare = false; c.sh = c.maxSh; this.shells.add(c, c.pos, c.radius * 1.7, { full: true, color: '#ffe3a0' }); this.hooks.say?.('予備の防壁が開いた'); }
    if (c.floor && c.hp <= c.maxHp * c.floor) { c.hp = c.maxHp * c.floor; if (!c.yielded) { c.yielded = true; this.hooks.yield?.(c); } return; }
    if (c.hp <= 0) { this.destroy(c, by); return; }
    // 星人の貨物船は、船体が半分をきると、荷を捨てて逃げる
    if (c.meek && c.people && !c.spilled && c.hp < c.maxHp * 0.5 && (by?.isPlayer || by?.mate)) { c.spilled = true; this.hooks.spill?.(c); }
  }
  // 棘の防壁が割れるとき、まわりの敵をしびれさせる
  shockwave(c) { this.flashes.add(c.pos, '#d08bff', 10, 620, 0.5, { ring: true, power: 0.7 }); for (const o of this.crafts) if (!o.dead && !o.capital && this.foe(c.side, o.side) && o.pos.distanceTo(c.pos) < 320) { o.slowT = 5; this.hurt(o, c.maxSh * 0.25, { at: o.pos.clone(), by: c }); } }

  destroy(c, by) {
    if (c.dead) return;
    const s = c.capital ? Math.max(3, c.size * 0.9) : c.size + 0.3;
    this.boom(c.pos, s, c.vel);
    if (c.shape && c.capital) for (let i = 0; i < c.shape.length; i += 1) { const [x, y, z, r] = c.shape[i]; const at = c.point([x, y, z], new V3()); setTimeout(() => this.boom(at, r / 7), i * 130); }
    c.remove();
    if (this.target === c) this.target = null;
    // 迎撃の船は、敵を落とすと勢いづく
    const ace = by?.wasp ? null : by;
    if (ace?.stats?.line === 'fight' && !ace.dead) { ace.fuel = Math.min(1, ace.fuel + TRAIT.fight.fuel); ace.spent = false; ace.sh = Math.min(ace.maxSh, ace.sh + ace.maxSh * TRAIT.fight.shield); if (ace.isPlayer) this.shells.add(ace, ace.pos, ace.radius * 1.5, { full: true, color: '#7dffd0' }); }
    this.hooks.sound?.(s > 2.5 ? 'bigboom' : s < 0.9 ? 'boomsmall' : 'boom', c.pos);
    if (!c.wasp) this.hooks.dead?.(c, by?.wasp ? this.player : by);
  }
  boom(at, s, drift) {
    this.flashes.add(at, '#fff0cf', 8 * s, 46 * s, 0.2); this.flashes.add(at, '#ff8a3c', 12 * s, 60 * s, 0.6, { power: 0.5 }); this.flashes.add(at, '#ffc890', 4 * s, 110 * s, 0.6, { ring: true, power: 0.22 });
    const go = drift ? t4.copy(drift).multiplyScalar(0.4) : null;
    this.fires.add(at, 15 * s, 1.5 + s * 0.15, '#ff9a3c', go); this.fires.add(at.clone().add(scatter(5 * s)), 10 * s, 1.1, '#ffb060', go);
    this.sparks.burst(at, Math.min(110, 30 + s * 20), { colors: EMBER, speed: 70 * s ** 0.5, size: 1.7 * s ** 0.6, life: 1.5, drift: go }); this.debris.add(at, Math.min(22, 7 + Math.round(s * 3)), 0.9 * s ** 0.7, 30 * s ** 0.5, go);
    const d = at.distanceTo(this.camera.position); this.shake = Math.max(this.shake, clamp((s * 90) / (d + 40), 0, 1.6));
  }

  // ── ミサイル

  launchMissile(p) {
    const l = p.stats.launcher;
    if (!l?.dmg || p.missiles <= 0 || this.time - (p.rackAt || -9) < 0.6) return;
    const goal = this.target && !this.target.proof && this.foe('you', this.target.side) ? this.target : this.focus?.craft;
    if (!goal || goal.pos.distanceTo(p.pos) > 2000) { this.hooks.say?.('標的がいない'); return; }
    p.rackAt = this.time;
    const n = Math.min(l.salvo, p.missiles); p.missiles -= n;
    for (let i = 0; i < n; i += 1) this.throwMissile(p, goal, l, (i - (n - 1) / 2) * 2.4);
    this.hooks.sound?.('missile');
  }
  throwMissile(c, goal, l, offset = 0) {
    const mesh = craftModel('missile'); mesh.scale.setScalar(l.dmg > 200 ? 2.2 : 1.1);
    const pos = c.point([offset, -2, -2], new V3()); mesh.position.copy(pos); mesh.quaternion.copy(c.q);
    const m = { mesh, pos: mesh.position, dir: c.fwd.clone().add(scatter(0.12)).normalize(), speed: c.vel.length() + 60, max: l.speed, turn: l.turn, goal, dmg: l.dmg * (c.mate ? 0.7 : 1), splash: l.splash || 0, slow: l.slow || 0, side: c.side, by: c, age: 0, trail: new Trail(this.scene, '#ffd9a8', 0.5), halo: sprite(SOFT, '#ffcf9a', 5) };
    mesh.add(m.halo); this.scene.add(mesh); this.missiles.push(m);
  }
  dropMissile(m) { this.scene.remove(m.mesh); m.trail.drop(); m.gone = true; }
  stepMissiles(dt) {
    for (const m of this.missiles) {
      m.age += dt; m.speed = Math.min(m.max, m.speed + 260 * dt);
      if (m.goal.dead) m.goal = this.foesNear(m.pos, m.side, 700) || m.goal;
      if (!m.goal.dead && m.age > 0.25) { const want = t1.subVectors(this.lead(m.pos, m.goal, m.speed), m.pos).normalize(); const off = m.dir.angleTo(want); m.dir.lerp(want, off < 1e-3 ? 1 : Math.min(1, (m.turn * dt) / off)).normalize(); }
      m.pos.addScaledVector(m.dir, m.speed * dt); m.mesh.quaternion.setFromUnitVectors(FORE, m.dir); m.trail.update(m.pos, this.camera.position, dt, 1);
      let hit = null;
      for (const c of this.crafts) { if (c.dead || c.hidden || !this.foe(m.side, c.side)) continue; if (c.shape ? c.shape.some(([x, y, z, r]) => c.point([x, y, z], t4).distanceTo(m.pos) < r + 3) : c.pos.distanceTo(m.pos) < c.radius + 7) { hit = c; break; } }
      if (hit) { this.hurt(hit, m.dmg, { at: m.pos.clone(), by: m.by, slow: m.slow }); if (m.splash) for (const o of this.crafts) if (o !== hit && !o.dead && !o.hidden && this.foe(m.side, o.side) && o.pos.distanceTo(m.pos) < m.splash + o.radius) this.hurt(o, m.dmg * 0.6, { at: o.pos.clone(), by: m.by }); this.boom(m.pos, m.splash ? m.splash / 45 : 0.5); this.hooks.sound?.(m.splash ? 'boom' : 'boomsmall', m.pos); }
      if (hit || m.age > 9) this.dropMissile(m);
    }
    this.missiles = this.missiles.filter((m) => !m.gone);
  }

  // ── 宇宙の信号（漂流船・隠し荷・商人）。中身のことは知らず、形を置いて明滅させるだけ

  setFinds(list) {
    for (const o of this.finds) { this.scene.remove(o.group); }
    this.finds = list.map((signal) => {
      const group = new THREE.Group(), o = { signal, group, pos: group.position, known: false, scan: 0, spin: scatter(signal.kind === 'wreck' ? 0.09 : 0.03) }; group.position.set(...signal.pos);
      if (signal.kind === 'cache') for (let i = 0; i < 6; i += 1) { const c = craftModel('crate'); c.scale.setScalar(2.6); c.position.set((i % 3 - 1) * 8, (i % 2) * 7 - 3, i > 2 ? 7 : -5); c.rotation.set(i * 0.7, i * 1.3, 0); group.add(c); }
      else { const maker = signal.maker || signal.load.maker, ship = craftModel(signal.load?.hull || (signal.kind === 'trader' || maker === 'arsenale' ? 'hauler' : hullFrom(maker, 200000))); if (signal.kind === 'wreck') { if (ship.children[1]) ship.remove(ship.children[1]); ship.rotation.set(0.5, 1.1, 0.9); } group.add(ship); }
      o.lamp = sprite(SOFT, signal.kind === 'cache' ? '#ff8a5a' : signal.kind === 'trader' ? '#ffd27a' : '#6fd3ff', 60, 0.6); o.lamp.position.y = 14; group.add(o.lamp); this.scene.add(group); return o;
    });
  }
  dropFind(o) { this.scene.remove(o.group); this.finds = this.finds.filter((f) => f !== o); this.flashes.add(o.pos, '#8affc8', 8, 90, 0.5, { ring: true, power: 0.35 }); }
  stepFinds(dt) { for (const o of this.finds) { const near = o.pos.distanceTo(this.camera.position) < 2400; for (const part of o.group.children) part.visible = near || part === o.lamp;   // 遠いうちは、灯りだけを描く
    o.group.rotation.x += o.spin.x * dt; o.group.rotation.y += o.spin.z * dt; o.lamp.material.opacity = 0.08 + 0.75 * Math.max(0, Math.sin(this.time * 2.4 + o.pos.x)) ** 6; } }

  // ── 漂う荷

  crate(pos, load) {
    const mesh = craftModel('crate'); mesh.scale.setScalar(load.good === 'ore' || load.good === 'metal' ? 0.8 : 1.3); mesh.position.copy(pos); mesh.add(sprite(SOFT, load.money ? '#ffe08a' : '#8affc8', 9, 0.5)); this.scene.add(mesh);
    this.crates.push({ mesh, pos: mesh.position, vel: scatter(rand(4, 12)), load, age: 0, spin: scatter(1) });
  }
  stepCrates(dt) {
    const p = this.player;
    this.crates = this.crates.filter((c) => {
      c.age += dt; c.vel.multiplyScalar(Math.exp(-0.5 * dt)); c.mesh.rotation.x += c.spin.x * dt; c.mesh.rotation.y += c.spin.z * dt;
      if (p && !p.dead) {
        const d = c.pos.distanceTo(p.pos), reach = 130 * p.stats.loot;
        if (d < reach && !c.full) c.vel.lerp(t1.subVectors(p.pos, c.pos).normalize().multiplyScalar(110 + p.vel.length()), 1 - Math.exp(-4 * dt));
        if (d < p.radius + 9) { if (this.hooks.loot?.(c.load) !== false) { this.scene.remove(c.mesh); return false; } c.full = true; }
      }
      c.pos.addScaledVector(c.vel, dt);
      if (c.age > 150) { this.scene.remove(c.mesh); return false; }
      return true;
    });
  }

  // ─────────────────────────────── 自分以外の船の考え方

  think(c, dt) {
    if (c.ai === 'mount' || c.ai === 'still') { c.throttle = 0; return; }
    if (c.ai === 'capital') {
      if (c.course) { const d = t1.subVectors(c.course, c.pos); c.throttle = d.length() > 120 ? 1 : 0; if (d.length() > 120 && c.turn) this.turnTo(c, d.clone(), dt); } else c.throttle = 0;
      if (c.turretCount && !c.quiet) this.turrets(c, dt, c.model === 'proxy' ? 1500 : 1050, c.gun.dmg);
      return;
    }
    if (c.ai === 'travel') return this.travel(c, dt);
    if (c.asleep) { if (this.player && c.pos.distanceTo(this.player.pos) < (c.wake || 1100) * (this.player.stats.line === 'stealth' ? TRAIT.stealth.wake : 1) || c.hurtAt > 0) { c.asleep = false; for (const o of this.crafts) if (o.pack === c.pack) o.asleep = false; this.hooks.woke?.(c); } else return this.roam(c, dt); }
    if (c.ai === 'leave') { c.throttle = 1; c.boosting = true; this.turnTo(c, c.exit, dt); if (this.player && c.pos.distanceTo(this.player.pos) > 2200) c.remove(); return; }
    c.seekT -= dt;
    if (c.seekT <= 0 || !c.goal || c.goal.dead || c.goal.safe) { c.seekT = rand(0.7, 1.4); c.goal = this.choose(c); }
    if (!c.goal) return c.ai === 'wing' ? this.keepSlot(c, dt) : this.roam(c, dt);
    this.attack(c, c.goal, dt);
    if (c.mate && c.turretCount) this.turrets(c, dt, 700, c.gun.dmg * 0.5);
    const pack = c.stats?.launcher;
    if (c.mate && pack?.dmg) { c.reload -= dt; if (c.reload <= 0 && c.pos.distanceTo(c.goal.pos) < 800 && !c.goal.proof) { c.reload = c.stats.line === 'missile' ? 7 : 16; for (let i = 0; i < Math.min(4, pack.salvo); i += 1) this.throwMissile(c, c.goal, pack, (i - 1) * 2.4); } }
  }
  choose(c) {
    const p = this.player;
    if (c.ai === 'wing') {
      if (!p || p.dead || this.cruise) return null;
      if (this.order === 'form') { const near = this.foesNear(c.pos, c.side, 260); return near; }
      if (this.target && !this.target.dead && !this.target.proof && this.foe('ally', this.target.side) && this.target.pos.distanceTo(p.pos) < 1800) return this.target;
      if (this.order === 'attack') return null;
      return this.foesNear(p.pos, c.side, 1300);
    }
    if (c.goalFixed && !c.goalFixed.dead) return c.goalFixed;
    let best = null, least = c.sight || 1900;
    for (const o of this.crafts) { if (o.dead || o.hidden || o.safe || o.proof || !this.foe(c.side, o.side)) continue; let d = o.pos.distanceTo(c.pos) - o.radius; if (o.isPlayer) d *= 0.8; d += (o.chased || 0) * 220 - (c.by === o ? 250 : 0) + rand(0, 160); if (d < least) { least = d; best = o; } }
    return best;
  }
  attack(c, goal, dt) {
    const d = c.pos.distanceTo(goal.pos) - goal.radius;
    c.modeT -= dt;
    goal.chasers = goal.chasers || new Set(); goal.chasers.add(c); goal.chased = goal.chasers.size;
    for (const o of goal.chasers) if (o.dead || o.goal !== goal) goal.chasers.delete(o);
    if (c.mode === 'peel') {
      c.throttle = 1; c.boosting = c.skill > 0.6 && c.hpRate < 0.6; this.turnTo(c, this.around(c, c.away), dt);
      if (c.modeT <= 0) { c.mode = 'chase'; c.modeT = rand(4, 8); }
      return;
    }
    if (c.charge && this.charging(c, goal, d, this.turnTo(c, this.lead(c.pos, goal, 900).sub(c.pos), dt), dt)) return;
    const close = goal.capital || goal.shape ? 190 : 70 + c.size * 14;
    if (d < close || (c.modeT <= 0 && d < 420) || (this.time - c.hurtAt < 0.2 && Math.random() < dt * 1.4 * c.skill)) {
      c.mode = 'peel'; c.modeT = rand(1.3, 2.8) + (goal.shape ? 1.4 : 0); c.away = scatter(1).add(t1.copy(c.fwd).multiplyScalar(0.7)).addScaledVector(t2.subVectors(c.pos, goal.pos).normalize(), goal.shape ? 1.2 : 0.3).normalize();
      return;
    }
    const crowd = goal.isPlayer ? [...goal.chasers].filter((o) => o.mode === 'chase').indexOf(c) >= 2 : false;
    const aim = this.lead(c.pos, goal, c.gun.speed);
    const want = t1.subVectors(aim, c.pos);
    if (crowd) want.add(t2.set(want.z, 60, -want.x).multiplyScalar(1.4));
    c.throttle = d > 420 ? 1 : d > 180 ? 0.82 : 0.6; c.boosting = d > 900 && c.fuel > 0;
    const off = this.turnTo(c, this.around(c, want.clone(), goal), dt);
    c.cool -= dt; if (!c.mate && this.charging(c, goal, d, off, dt)) return;
    if (off < 0.11 && d < (c.gun.range || 720) && c.cool <= 0 && !crowd && c.gun.dmg) {
      const loose = Math.max(0.006, 0.05 - c.skill * 0.045) * (1 + Math.max(0, (goal.chased || 1) - 2) * 0.3);
      const volley = Math.min(2, c.guns || 1);
      for (let i = 0; i < volley; i += 1) this.volley(c, aim, loose);
      c.burst = (c.burst || 0) + 1; c.cool = (volley / (c.gun.rate * (c.mate ? c.guns : 1))) * 1; if (c.burst > 6) { c.burst = 0; c.cool += rand(0.5, 1.3); }
      this.hooks.sound?.(c.gun.dmg > 26 || c.capital ? 'far-heavy' : 'far-light', c.pos);
    }
  }
  // 港や大きな艦を避けた向き
  around(c, dir, goal = null) {
    const d = dir.normalize();
    const avoid = (at, r) => { const to = t2.subVectors(at, c.pos), far = to.length(); if (far > r + 380) return; const along = to.dot(d); if (along < 0 && far > r + 30) return; const miss = t3.copy(c.pos).addScaledVector(d, Math.max(0, along)).sub(at); if (miss.length() < r + 50) d.add(miss.normalize().multiplyScalar(far < r + 90 ? 3 : 1.1)).normalize(); };
    avoid(this.station.pos, this.station.r);
    const aim = goal && goal.pos.distanceTo(c.pos) > 210 + goal.radius ? goal.parent || goal : null;   // 狙っている相手は、近づくまで避けない
    for (const o of this.crafts) if (o.shape && o !== c && o !== aim && !o.dead && o.model !== 'hauler') for (let i = 0; i < o.shape.length; i += 2) avoid(o.point(o.shape[i], new V3()), o.shape[i][3]);
    return d;
  }
  roam(c, dt) {
    c.boosting = false; c.throttle = 0.5;
    if (!c.wander || c.pos.distanceTo(c.wander) < 90 || c.age > (c.wanderT || 0)) { c.wander = (c.home || c.pos).clone().add(scatter(rand(120, 420))); c.wanderT = c.age + 12; }
    this.turnTo(c, this.around(c, t1.subVectors(c.wander, c.pos).clone()), dt);
  }
  keepSlot(c, dt) {
    const p = this.player; if (!p) return;
    const spot = this.slotOf(c.slot).add(p.pos), to = t1.subVectors(spot, c.pos), d = to.length();
    if (this.cruise?.going || d > 2600) { c.pos.lerp(spot, 1 - Math.exp(-4 * dt)); c.q.slerp(p.q, 1 - Math.exp(-4 * dt)); c.fwd.copy(FORE).applyQuaternion(c.q); c.vel.copy(p.vel); c.throttle = 1; c.boosting = true; return; }
    if (d < 34) { c.q.slerp(p.q, 1 - Math.exp(-2.5 * dt)); c.fwd.copy(FORE).applyQuaternion(c.q); c.throttle = clamp(p.vel.length() / c.speed + d * 0.004, 0.1, 1.4); c.boosting = false; c.pos.lerp(spot, 1 - Math.exp(-0.8 * dt)); c.tilt.rotation.z += (p.tilt.rotation.z - c.tilt.rotation.z) * dt * 3; return; }
    c.throttle = clamp(d / 160, 0.5, 1.2); c.boosting = d > 260; this.turnTo(c, to.clone().addScaledVector(p.vel, 0.6), dt);
  }
  travel(c, dt) {
    // 星人の護り手は、敵を見つけると向かっていく。港のそばでは撃たない
    if (c.people && !c.meek && (c.seekT -= dt) <= 0) { c.seekT = 1; const foe = this.foesNear(c.pos, c.side, 1300); if (foe && foe.pos.distanceTo(this.station.pos) > 900) { c.ai = 'fighter'; c.home = c.pos.clone(); return; } }
    const d = c.pos.distanceTo(c.course);
    c.throttle = 1; c.boosting = this.time - c.hurtAt < 4; this.turnTo(c, this.around(c, t1.subVectors(c.course, c.pos).clone()), dt);
    if (d < (c.arrive || 380)) { if (c.stay) { c.ai = 'still'; c.arrived = true; } else c.remove(); }
  }
  retreat(c) { c.ai = 'leave'; c.safe = true; c.exit = t1.subVectors(c.pos, this.player.pos).normalize().add(scatter(0.4)).clone(); }

  // ─────────────────────────────── 自動航行（巡航）

  // goal は { pos, r, name }。行き先の手前 r + 余白 で止まる
  // 襲われているか：近くに敵がいるか、撃たれたばかり。そのあいだは自動で飛べない
  attacked() { return this.hostiles(1600).some((c) => !c.meek) || (this.time - (this.struckAt ?? -99) < 5 && this.hostiles(3200).length > 0); }
  startCruise(goal, done = null) {
    if (!this.player || this.player.dead) return;
    if (this.attacked()) { this.hooks.say?.('攻撃されている。自動航行は使えない'); return; }
    this.cruise = { goal, done, charge: 1.1, going: false, speed: this.player.speed };
    this.hooks.sound?.('charge');
  }
  stopCruise(why) { if (!this.cruise) return; if (this.cruise.going) this.hooks.sound?.('cruiseoff'); this.cruise = null; this.player.vel.copy(this.player.fwd).multiplyScalar(this.player.speed); if (why) this.hooks.say?.(why); }
  stepCruise(p, dt, input) {
    const c = this.cruise, to = t1.subVectors(c.goal.pos, p.pos), far = to.length(), stop = (c.goal.r || 0) + 190;
    const off = this.turnTo(p, this.around(p, to.clone()), dt);
    p.throttle = 1; p.boosting = false; p.fuel = Math.min(1, p.fuel + dt / 7);
    if (!c.going) { c.charge -= dt; if (c.charge <= 0 && off < 0.25) { c.going = true; this.hooks.sound?.('cruise'); } else if (far < stop) c.charge = 0; }
    if (c.going) { const quick = (p.stats.line === 'fast' ? TRAIT.fast.cruise : 1) * (this.system.perk === 'swift' ? 1.7 : 1), goal = clamp((far - stop) * 1.5, p.speed, 1250 * quick); c.speed += clamp(goal - c.speed, -5200 * dt, 620 * quick * dt); p.vel.copy(p.fwd).multiplyScalar(c.speed); }
    if (this.attacked()) { this.stopCruise('攻撃された。自動航行を解除'); return; }
    if (input.cancel) { this.stopCruise('巡航を解除した'); return; }
    if (far < stop + 30) { const { done } = c; this.stopCruise(); done?.(); }
  }

  // ─────────────────────────────── 道すがらの出来事

  director(dt) {
    if (this.calm) return;
    const { law, pirates, level } = this.system;
    const p = this.player;
    this.trafficT -= dt;
    if (this.trafficT <= 0) {
      this.trafficT = rand(16, 34);
      if (this.id !== 'mimi' && this.crafts.filter((c) => c.ai === 'travel').length < 4) {
        const { people } = this.system, out = Math.random() < 0.5, a = out ? this.station : this.gate, b = out ? this.gate : this.station;
        const kind = Math.random() < 0.6 ? 'hauler' : Math.random() < law ? 'guard' : 'league';
        const start = a.pos.clone().lerp(b.pos, rand(0.1, 0.5)).add(scatter(260)).add(t1.set(0, 130, 0));
        const skin = kind === 'guard' ? null : traffic(this.id);
        const look = t1.subVectors(b.pos, start).clone(), guest = people ? pick([people, people, people, people, ...friendsOf(people)]) : Math.random() < 0.16 ? pick(this.visitors()) : null;
        // 星人の星では、その星人と仲間の船が行きかう。人間の星にも、ときどき来る
        const c = guest ? this.spawn(guest + (Math.random() < 0.6 ? 'H' : 'F'), { at: start, ai: 'travel', level, look }) : this.spawn(kind, { at: start, skin, side: kind === 'guard' ? 'gov' : kind === 'hauler' ? 'civil' : 'league', ai: 'travel', level, look });
        c.course = b.pos.clone().add(scatter(200));
      }
    }
    // 戦っているあいだは、次の襲撃までの時間を進めない。船体が傷ついているときも、襲ってこない
    if (this.hostiles(3000).length) { this.encounterT = Math.max(this.encounterT, 30); return; }
    this.encounterT -= dt;
    if (this.encounterT > 0 || this.player.hpRate < 0.35 || this.system.perk === 'haven') return;
    const near = p.pos.distanceTo(this.station.pos) < 900;
    if (this.ambush && near) return;                        // 待ち伏せは、港を離れてから
    // 積荷が高いほど（heat）、早く・かならず来る
    this.encounterT = (rand(70, 130) / (0.45 + pirates) / (1 + this.heat)) * (p.stats.line === 'stealth' ? TRAIT.stealth.meet : 1);
    if (!this.ambush && (near || Math.random() > pirates + 0.25 + 0.4 * this.heat)) return;
    this.hooks.encounter?.();
  }
  // この星系の門とつながる星の、星人たち（襲ってくる星人は、人間の星までは来ない）
  visitors() { const list = this.system.links.map((id) => SYSTEMS[id].people).filter((id) => id && !isHostile(this.s, id)); return list.length ? list : [null]; }
  // 海賊（kinds を渡せば、ほかの船）の小さな群れを、自分のまわりに出す
  pack(n, { level = this.system.level, at, range = 1500, kinds = null } = {}) {
    const center = at ? vec(at) : this.player.pos.clone().add(t1.copy(this.player.fwd).multiplyScalar(range * 0.7)).add(scatter(range * 0.6));
    const id = serial;
    return Array.from({ length: n }, () => { const c = this.spawn(pick(kinds || this.system.foes || ['scrap', 'scrap', 'saw', ...(level > 3 ? ['saw', 'brute'] : [])]), { at: center.clone().add(scatter(rand(40, 150))), level }); c.pack = id; return c; });
  }

  // クレイドルの砲台
  baseGuns(dt) {
    const n = (this.s?.base?.mods.guns || 0) * 3; if (!n) return;
    this.baseCool -= dt; if (this.baseCool > 0) return;
    this.baseCool = 1.1 / n;
    const foe = this.foesNear(this.station.pos, 'ally', 1700); if (!foe) return;
    const dir = t1.subVectors(foe.pos, this.station.pos).normalize().add(scatter(0.9)).normalize();
    const at = this.station.pos.clone().addScaledVector(dir, this.station.r + 30), aim = this.lead(at, foe, 800);
    this.bolts.add({ pos: at, prev: at.clone(), vel: aim.sub(at).normalize().add(scatter(0.03)).multiplyScalar(800), age: 0, life: 2, dmg: 15, vsShield: 1, vsHull: 1, side: 'ally', by: null, color: '#ffe6a0', thick: 0.45, long: 20 });
  }

  // ─────────────────────────────── カメラ

  // 見回す：船を中心に、カメラをぐるりと回す。離すと、近いほうから正面へ戻る
  glance(p, c, back, k, dt) {
    const g = this.gaze, cam = this.camera, turn = c.gaze || (c.gaze = { x: 0, y: 0, mix: 0 }), ease = 1 - Math.exp(-(g?.on ? 18 : 7) * dt);
    if (!g?.on) { turn.x = Math.atan2(Math.sin(turn.x), Math.cos(turn.x)); }
    turn.x += ((g?.on ? g.x : 0) - turn.x) * ease; turn.y += ((g?.on ? g.y : 0) - turn.y) * ease; turn.mix = Math.hypot(turn.x, turn.y) < 0.004 && !g?.on ? 0 : 1;
    this.glancing = Boolean(g?.on) || Math.hypot(turn.x, turn.y) > 0.06; if (!turn.mix) return;
    // いまのカメラの位置と向きを、船の中心のまわりに回す
    const up = t2.set(0, 1, 0).applyQuaternion(p.q), side = t3.set(1, 0, 0).applyQuaternion(p.q); q1.setFromAxisAngle(up, turn.x).multiply(q2.setFromAxisAngle(side, turn.y));
    cam.position.sub(p.pos).applyQuaternion(q1).add(p.pos); cam.quaternion.premultiply(q1);
  }
  moveCamera(dt) {
    const cam = this.camera, c = this.cam, p = this.player;
    this.shake = Math.max(0, this.shake - dt * 2.4);
    let fov = 62;
    if (this.view === 'chase' && p) {
      const k = p.size ** 0.85, tall = this.w < this.h ? 1.25 : 1;
      const back = (23 + (p.boosting ? 5 : 0)) * k * tall, fast = this.cruise?.going ? clamp(this.cruise.speed / 1250, 0, 1) : 0;
      t1.set(0, 5.8 * k, back).applyQuaternion(p.q).add(p.pos);
      t2.set(0, 1, 0).applyQuaternion(p.q);
      const ease = 1 - Math.exp(-(fast > 0.1 ? 40 : 9) * dt);
      c.pos.addScaledVector(p.vel, dt).lerp(t1, ease); c.up.lerp(t2, 1 - Math.exp(-6 * dt)).normalize();
      c.look.copy(this.aimPoint(p));   // 照準の点をまっすぐ見る。だから照準は、いつも画面の真ん中にある
      cam.position.copy(c.pos); cam.up.copy(c.up); cam.lookAt(c.look);
      this.glance(p, c, back, k, dt);
      fov = (this.w < this.h ? 74 : 62) + (p.boosting ? 9 : 0) + fast * 22;
    } else if (this.view === 'dock') {
      c.turn += dt * 0.035; const r = this.station.r * (this.station.model === 'cradle' ? 2.7 : 2.9);
      cam.position.set(Math.sin(c.turn) * r, r * 0.22 + Math.sin(c.turn * 0.7) * r * 0.1, Math.cos(c.turn) * r).add(this.station.pos); cam.up.set(0, 1, 0); cam.lookAt(this.station.pos); fov = this.w < this.h ? 62 : 50;
    } else if (this.view === 'hangar' && this.show) {
      // 造船所：選んだ船のまわりを、ゆっくり回る
      c.turn += dt * 0.16; const r = this.showR * (this.w < this.h ? 3.5 : 4.3), a = Math.atan2(this.sky.sunDir.x, this.sky.sunDir.z) + Math.sin(c.turn) * 0.9 - 0.2;
      cam.position.set(Math.sin(a) * r, r * (0.26 + Math.sin(c.turn * 0.6) * 0.1), Math.cos(a) * r).add(this.show); cam.up.set(0, 1, 0); cam.lookAt(this.show); this.showGroup.rotation.y = c.turn * 0.7; fov = 40;
    } else if (this.view === 'title') {
      c.turn += dt * 0.03; const wide = this.w > this.h;
      if (p) { t1.copy(AMANE).multiplyScalar(-1); t3.crossVectors(AMANE, UP).normalize(); cam.position.copy(p.pos).addScaledVector(t1, 25).addScaledVector(t3, (wide ? -10 : -5) + Math.sin(c.turn) * 2); cam.position.y += (wide ? 5 : 7) + Math.sin(c.turn * 0.8) * 1.5; cam.up.set(0, 1, 0); cam.lookAt(t1.copy(cam.position).addScaledVector(AMANE, 60).addScaledVector(t3, wide ? -8 : 0).add(t2.set(0, wide ? -9 : -6, 0))); }
      fov = wide ? 50 : 66;
    } else if (this.view === 'star') {
      // 帝星を見上げる
      if (p) { t1.copy(AMANE).multiplyScalar(-34).add(p.pos); t1.y += 1; cam.position.lerp(t1, 1 - Math.exp(-1.5 * dt)); c.look.lerp(t2.copy(AMANE).multiplyScalar(400).add(cam.position), 1 - Math.exp(-2 * dt)); cam.up.set(0, 1, 0); cam.lookAt(c.look); }
      fov = 55;
    } else if (this.view === 'watch' && this.watch) {
      t1.copy(this.watch.from); cam.position.lerp(t1, 1 - Math.exp(-1.2 * dt)); c.look.lerp(this.watch.at.pos || this.watch.at, 1 - Math.exp(-2.4 * dt)); cam.up.set(0, 1, 0); cam.lookAt(c.look); fov = this.w < this.h ? 74 : 56;
    }
    if (this.shake > 0.01 && !this.still) { const s = this.shake * 0.02; cam.rotateX(rand(-s, s)); cam.rotateY(rand(-s, s)); }
    const next = cam.fov + (fov + this.warp * 30 - cam.fov) * (1 - Math.exp(-4 * dt));
    if (Math.abs(next - cam.fov) > 0.01) { cam.fov = next; cam.updateProjectionMatrix(); }
  }
  // 画面に出す位置（-1〜1）。z が1より大きいと、うしろにある
  project(at, out = new V3()) { out.copy(at).project(this.camera); out.behind = t1.subVectors(at, this.camera.position).dot(t2.set(0, 0, -1).applyQuaternion(this.camera.quaternion)) < 0; return out; }
}
// 星系ごとに、行き交う民間の船
// その星系に出回りやすい造船所の船が、行き来している
const hullFrom = (maker, most) => pick(Object.keys(HULLS).filter((id) => HULLS[id].maker === maker && !HULLS[id].yard && HULLS[id].price <= most));
const traffic = (place) => { const maker = pickMaker(place); return Math.random() < 0.25 || maker === 'arsenale' ? 'hauler' : hullFrom(maker, 200000); };
// 門に張る、光の膜
function gateSheet() {
  return new THREE.Mesh(new THREE.CircleGeometry(128, 6), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec2 q; void main() { q = position.xy / 128.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float time; varying vec2 q; void main() { float r = length(q), a = atan(q.y, q.x); float w = sin(r * 22.0 - time * 2.0 + sin(a * 3.0 + time * 0.4) * 2.0) * 0.5 + 0.5; float s = pow(w, 3.0) * 0.3 + pow(r, 5.0) * 0.7 + 0.04; gl_FragColor = vec4(mix(vec3(0.15, 0.45, 1.0), vec3(1.0, 0.75, 0.4), r * r) * s * 0.8, 1.0); }',
  }));
}
const ROCKS = [], EMBER = ['#ffd59a', '#ff9a4c', '#ff6a2c'];
