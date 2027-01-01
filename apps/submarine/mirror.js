// 無音潜航：通信対戦の「写し」。
// 戦いはサーバーが計算している。ここでは、0.2秒ごとに届く知らせから手元に同じ形の海を作り、
// 知らせと知らせのあいだは、いまの速さのまま動かして、なめらかに見せる。
// 自分の軍をいつも 0（青）、相手を 1（赤）に読みかえる。画面側は、ひとりの戦いと同じ描き方のままでよい。
import { createBattle, wrap } from './engine.js';
import { specOf, TORPEDOES, KNOT, SOUND_SPEED } from './data.js';

const AWAY = 60000;   // まだ姿の見えない敵を、置いておく遠い場所
const UNKNOWN = { ...specOf('kilo'), name: '？', unknown: true };

export function makeMirror(start) {
  const mine = start.mine.map((one) => one.type);
  const battle = createBattle({ mapId: start.map, seed: start.seed, rosters: [mine, start.foes.map(() => 'kilo')], duel: true });
  battle.subs.forEach((sub, i) => {
    const known = start.mine[i];
    Object.assign(sub, { id: known ? known.id : start.foes[i - mine.length], name: known ? known.name : '', veiled: !known, targetDepth: sub.depth });
    if (!known) Object.assign(sub, { x: AWAY, z: AWAY, spec: UNKNOWN, told: { wet: 0, soon: false, hits: 3 } });
  });
  battle.watched = [];
  const subs = new Map(battle.subs.map((sub) => [sub.id, sub]));
  const [me] = battle.subs;
  const glides = new Set();   // なめらかに動かすもの

  // 届いた場所へ、いきなり飛ばずに、すこしずつ寄せる
  function put(thing, at, sudden) {
    const from = thing.at && !sudden ? { x: thing.x - at.x, z: thing.z - at.z, d: thing.depth - at.d, h: wrap(thing.heading - at.h) } : { x: 0, z: 0, d: 0, h: 0 };
    if (Math.hypot(from.x, from.z) > 150) Object.assign(from, { x: 0, z: 0, d: 0, h: 0 });
    Object.assign(thing, { at: { ...at }, off: from });
    glides.add(thing);
    show(thing);
  }
  function show(thing) {
    thing.x = thing.at.x + thing.off.x;
    thing.z = thing.at.z + thing.off.z;
    thing.depth = thing.at.d + thing.off.d;
    thing.heading = wrap(thing.at.h + thing.off.h);
  }

  function body(sub, one) {
    const sudden = sub.veiled;
    sub.veiled = false;
    Object.assign(sub, { pitch: one.p, speed: one.v, yaw: one.y, rudder: one.r, fall: one.f, noise: one.n, cavitating: Boolean(one.c), mbt: one.m, targetDepth: one.g, dead: Boolean(one.dead) });
    if (sub !== me) sub.blow = Boolean(one.b);
    sub.zones.forEach((zone, i) => { zone.breach = one.o[i]; });
    put(sub, { x: one.x, z: one.z, d: one.d, h: one.h }, sudden);
  }
  function reveal(sub, type) {
    if (!type || (sub.type === type && !sub.spec.unknown)) return;
    Object.assign(sub, { type, spec: specOf(type) });
  }

  // 知らせを1つ取りこむ。auto は、副長にまかせているか（まかせていないときは、手元の舵や深さを上書きしない）
  function take(s, auto) {
    battle.time = s.t;
    battle.din = s.din;
    body(me, s.me);
    const m = s.me;
    Object.assign(me, { selfNoise: m.self, surfaced: Boolean(m.sf), snorkel: Boolean(m.sn), battery: m.bat, water: m.water, net: m.net, stranded: m.stranded, air: m.air, sink: m.sink, floorAhead: m.floor, stock: m.stock, shkval: m.shkval, rockets: m.rockets, decoys: m.decoys, pingAt: m.pingAt, cause: m.cause });
    if (auto) Object.assign(me, { order: m.order, helm: m.helm, course: m.course, orderDepth: m.deep, silent: Boolean(m.silent), blow: Boolean(m.b) });
    me.mending = m.md ?? -1;
    me.patches = m.pt ?? 0;
    me.zones.forEach((zone, i) => { zone.flood = m.w[i]; zone.down = m.dn[i]; });
    me.tubes.forEach((tube, i) => { tube.ready = m.tubes[i] === 1; tube.left = m.tubes[i] === 1 ? 0 : m.tubes[i]; });
    for (const one of s.allies) body(subs.get(one.id), one);

    // 敵：見えていなければ、気づかれている方角の遠くへ置いておく（はっきりした場所は知らされない）
    const seen = new Set(s.foes.map((one) => one.id));
    const eyes = new Map(s.watched.map((one) => [one[0], one]));
    for (const one of s.foes) { reveal(subs.get(one.id), one.type); body(subs.get(one.id), one); }
    for (const sub of battle.subs) {
      if (sub.team === 0 || seen.has(sub.id)) continue;
      const eye = eyes.get(sub.id);
      const angle = eye ? eye[2] : 0;
      glides.delete(sub);
      Object.assign(sub, { veiled: true, at: null, x: me.x + Math.sin(angle) * AWAY, z: me.z - Math.cos(angle) * AWAY, speed: 0, cavitating: false });
    }
    battle.watched = me.dead ? [] : s.watched.map(([id, sure]) => ({ sub: subs.get(id), sure: Boolean(sure) }));

    // 聞こえている敵の見積もり
    const heard = new Set();
    for (const one of s.tracks) {
      heard.add(one.id);
      const target = subs.get(one.id);
      reveal(target, one.type);
      if (target.spec.unknown) target.spec = { ...UNKNOWN, battery: one.bat ? 1 : 0 };
      Object.assign(target, { told: { wet: one.fate[0], soon: Boolean(one.fate[1]), hits: one.fate[2] } });
      if (target.veiled) Object.assign(target, { speed: one.v, cavitating: Boolean(one.c) });
      const track = me.tracks.get(one.id) || { id: one.id, target };
      Object.assign(track, { q: one.q, held: Boolean(one.held), shared: Boolean(one.shared), margin: one.mg, bearing: one.b, x: one.x, z: one.z, depth: one.d, vx: one.vx, vz: one.vz });
      me.tracks.set(one.id, track);
    }
    for (const id of me.tracks.keys()) if (!heard.has(id)) me.tracks.delete(id);

    battle.torpedoes = s.torpedoes.map((one) => {
      const old = battle.torpedoes.find((was) => was.id === one.id) || { id: one.id, kind: one.kind, spec: TORPEDOES[one.kind], team: one.own ? 0 : 1, owner: one.mine ? me : null };
      Object.assign(old, { pitch: one.p, speed: one.v, noise: one.n, run: one.run, mode: one.home ? 'home' : 'run', onDecoy: Boolean(one.lure), wire: Boolean(one.wire) });
      put(old, { x: one.x, z: one.z, d: one.d, h: one.h });
      if (one.threat) { if (!me.threats.has(one.id)) me.threats.set(one.id, { torpedo: old, since: battle.time }); } else me.threats.delete(one.id);
      return old;
    });
    for (const id of me.threats.keys()) if (!battle.torpedoes.some((one) => one.id === id)) me.threats.delete(id);
    for (const thing of glides) if (thing.kind && !battle.torpedoes.includes(thing)) glides.delete(thing);

    battle.decoys = s.decoys.map((one) => ({ id: one.id, team: one.own ? 0 : 1, x: one.x, z: one.z, depth: one.d }));
    battle.pings = s.pings.map((one) => ({ id: one.id, team: one.own ? 0 : 1, sub: subs.get(one.by), x: one.x, z: one.z, depth: one.d, start: one.at, r: Math.max(0, (battle.time - one.at) * SOUND_SPEED) }));
    battle.rockets = s.rockets.map((one) => ({ id: one.id, kind: 'rocket', team: 0, owner: one.mine ? me : null, x: one.x, z: one.z, y: one.y, aim: { x: one.ax, z: one.az } }));
    Object.assign(battle.zone, { points: s.zone.p, holder: s.zone.h, contested: Boolean(s.zone.c) });
    return s.events.map(hear).filter(Boolean);
  }

  // できごとを、ひとりの戦いと同じ形にもどす（main.js の report が、文字・音・景色にする）
  function hear(event) {
    const { type } = event;
    const sub = subs.get(event.sub);
    if (type === 'contact' || type === 'echo') { const track = me.tracks.get(event.id); return track && { type, track }; }
    if (type === 'torpedo') return { type, bearing: event.bearing };
    if (type === 'splash') return { type, x: event.x, z: event.z, rocket: { owner: event.mine ? me : null } };
    if (type === 'fire') return { type, sub, torpedo: { kind: event.kind } };
    if (type === 'hit') { if (event.fate) sub.told = { wet: event.fate[0], soon: Boolean(event.fate[1]), hits: event.fate[2] }; return { type, sub, owner: subs.get(event.owner), kind: event.kind }; }
    if (type === 'sunk') { reveal(sub, event.boat); Object.assign(sub, { dead: true, cause: event.cause }); if (event.killer === me.id) me.stats.sinks += 1; return { type, sub, killer: subs.get(event.killer), cause: event.cause }; }
    if (type === 'end') { battle.result = event; return event; }
    return { ...event, sub };
  }

  // sdt（ゲームの中の秒）だけ、いまの速さのまま進める
  function flow(sdt, dt) {
    battle.time += sdt;
    const ease = Math.exp(-dt * 5);
    for (const thing of glides) {
      const go = thing.speed * KNOT * sdt;
      const { at, off } = thing;
      at.h = wrap(at.h + (thing.yaw || 0) * sdt);
      at.x += Math.sin(at.h) * Math.cos(thing.pitch) * go;
      at.z -= Math.cos(at.h) * Math.cos(thing.pitch) * go;
      at.d = Math.max(1, at.d + (thing.kind ? Math.sin(thing.pitch) * go : (thing.fall || 0) * sdt));
      off.x *= ease; off.z *= ease; off.d *= ease; off.h *= ease;
      show(thing);
    }
    for (const track of me.tracks.values()) { track.x += track.vx * sdt; track.z += track.vz * sdt; }
    for (const wave of battle.pings) wave.r = Math.max(0, (battle.time - wave.start) * SOUND_SPEED);
  }

  return { battle, me, take, flow };
}
