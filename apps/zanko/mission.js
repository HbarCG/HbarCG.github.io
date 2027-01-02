// AFTERGLOW：物語の任務を動かす道具。story.js の run(m) に渡す m が、この Mission。
// await m.clear(敵) のように書くと、その条件がみたされるまで待つ。
import * as THREE from './three.module.min.js';
import { craftModel } from './models.js';
import { SOFT, sprite } from './sky.js';

const STOP = Symbol('中断');
const V3 = THREE.Vector3;
const around = (r) => new V3(Math.random() - 0.5, (Math.random() - 0.5) * 0.5, Math.random() - 0.5).normalize().multiplyScalar(r * (0.75 + Math.random() * 0.5));

export class Mission {
  // ui：{ say, choice, objective, quiet, pay, sound, retinue } を main.js から受けとる
  constructor(world, s, ui, touch) { Object.assign(this, { world, s, ui, touch, waits: [], marks: [], markLabel: '', guarded: [], rings: [], goal: '' }); }

  async run(script) {
    try { await script(this); return 'done'; } catch (error) { if (error === STOP) return 'stopped'; throw error; } finally { this.tidy(); }
  }
  tidy() { this.ended = true; this.marks = []; this.rings.forEach((r) => this.world.scene.remove(r.group)); this.rings = []; this.ui.quiet(false); this.world.calm = false; if (this.world.view !== 'dock' && this.world.view !== 'title') this.world.view = 'chase'; this.ui.hold(false); }
  abort() { const list = this.waits; this.waits = []; list.forEach((w) => w.fail(STOP)); }

  update(dt) {
    for (const r of this.rings) r.group.rotation.z += dt * 0.4;
    const lost = this.guarded.find((c) => c.dead);
    if (lost && !this.failed) { this.failed = `${lost.name}が失われた`; return; }
    for (const w of [...this.waits]) { w.age += dt; if (w.test(w.age)) { this.waits = this.waits.filter((o) => o !== w); w.ok(); } }
  }
  until(test) { if (this.ended) return Promise.reject(STOP); return new Promise((ok, fail) => { this.waits.push({ test, ok, fail, age: 0 }); }); }
  wait(seconds) { return this.until((age) => age >= seconds); }

  get player() { return this.world.player; }
  get crafts() { return this.world.crafts; }
  v(x, y, z) { return new V3(x, y, z); }
  ahead(d) { const f = this.player.fwd.clone(); f.y *= 0.3; const at = this.player.pos.clone().addScaledVector(f.normalize(), d).add(around(60)); const st = this.world.station; if (at.distanceTo(st.pos) < st.r + 260) at.sub(st.pos).normalize().multiplyScalar(st.r + 420).add(st.pos); return at; }
  behind(d) { return this.player.pos.clone().addScaledVector(this.player.fwd, -d).add(around(50)); }
  near(thing, d) { return thing.pos.clone().add(around(d)); }

  // 長い任務の区切り。撃墜されても、ここまで進んだところからやりなおせる
  past(n) { return (this.s.story.phase || 0) >= n; }
  phase(n) { this.s.story.phase = Math.max(n, this.s.story.phase || 0); }

  // ── 会話と表示
  async say(who, text, tip) {
    const time = this.ui.say(who, text, tip);
    await this.wait(time);
  }
  async choice(list) {
    let picked = null;
    this.ui.choice(list.map((c) => c.text), (i) => { picked = list[i]; });
    await this.until(() => picked);
    Object.assign(this.s.flags, picked.set || {});
    if (picked.money) this.ui.pay(picked.money);
    for (const [who, text] of picked.say || []) await this.say(who, text);
  }
  objective(text) { this.goal = text; this.ui.objective(text); }
  mark(things, label) { this.marks = [things].flat(); this.markLabel = label; }
  unmark() { this.marks = []; }
  pay(n) { this.ui.pay(n); }
  sound(name) { this.ui.sound(name); }
  quiet(on) { this.ui.quiet(on); }

  // ── 出来事
  spawn(kind, n, options) { return Array.from({ length: n }, () => this.ease(this.world.spawn(kind, { ...options, at: options.at.clone().add(n > 1 ? around(90) : new V3()) }))); }
  // 任務の敵の強さ。やりなおすたびに少しずつ弱くなり、同じところで止まりつづけないようにする
  ease(c) {
    if (!c.gun || !this.world.foe('you', c.side)) return c;
    const tries = Math.min(4, this.s.story.tries || 0), k = 0.82 - tries * 0.09; c.gun.dmg *= k; for (const key of ['hp', 'maxHp', 'sh', 'maxSh']) c[key] *= 0.9 - tries * 0.07;
    return c;
  }
  clear(list, leave = 0) { return this.until(() => list.filter((c) => !c.dead && !c.safe).length <= leave); }
  reach(at, r) { return this.until(() => this.player && (at.pos || at).distanceTo(this.player.pos) < r); }
  protect(c) { this.guarded.push(c); }
  ring(at) {
    const group = craftModel('buoy'); group.position.copy(at); group.add(sprite(SOFT, '#ffcf70', 90, 0.25)); this.world.scene.add(group);
    const ring = { group, pos: group.position, name: '輪', done: () => { this.world.flashes.add(at, '#ffe2a0', 30, 190, 0.7, { ring: true }); this.world.scene.remove(group); } };
    this.rings.push(ring); return ring;
  }
  retreat(c) { if (!c.dead) this.world.retreat(c); }
  release(c, where) { if (c.dead) return; this.guarded = this.guarded.filter((o) => o !== c); c.ai = 'travel'; c.course = this.world[where].pos.clone(); }
  go(c, to) { if (c.capital) { c.course = to.clone(); return; } c.ai = 'travel'; c.course = to.clone(); c.stay = true; }
  fade(c) { c.safe = true; setTimeout(() => { if (!c.dead) c.remove(); }, 3000); }
  stop() { this.ui.hold(true); }
  go2() { this.ui.hold(false); }
  async watch(thing, seconds, from) {
    const w = this.world; this.stop();
    w.watch = { at: thing, from: new V3(...from) }; w.view = 'watch';
    await this.wait(seconds);
    w.view = 'chase'; this.go2();
  }
  // 味方の船を、クレイドルまでの道にならべる
  fleetLights() {
    const { station, player } = this.world;
    for (let i = 0; i < 12; i += 1) { const t = (i + 1) / 13, side = i % 2 ? 1 : -1; const at = player.pos.clone().lerp(station.pos, t).add(new V3(side * 150, 20, side * 60)); const c = this.world.spawn(i % 3 ? 'league' : 'guard', { at, side: 'league', ai: 'still', level: 4, look: new V3(-side, 0, 0) }); c.group.add(sprite(SOFT, '#ffe6b0', 120, 0.8)); this.world.flashes.add(at, '#ffe6b0', 10, 160, 1.2); }
  }
}
