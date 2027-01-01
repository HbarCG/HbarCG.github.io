// 無音潜航：海戦の計算だけを受け持つ。画面のことは知らない。
//
// 座標は x が東、z が南、depth が深さ（m）。針路 heading は北が 0 で時計回り（ラジアン）。
// 時間はすべてゲームの中の秒。画面側が「実際の何倍で進めるか」を決めて step(dt) を呼ぶ。
import { duelMods, specOf, SHIPS, ZONES, TORPEDOES, MISSILE, deepDrag, RULES, KNOT, SOUND_SPEED, PERMEABILITY } from './data.js';
import { makeOcean, seeded } from './ocean.js';
import { applyMods, stageMods, addMods } from './growth.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wrap = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
export const bearingTo = (from, to) => Math.atan2(to.x - from.x, -(to.z - from.z));
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const RAD = Math.PI / 180;
const addDb = (a, b) => 10 * Math.log10(10 ** (a / 10) + 10 ** (b / 10));

// 泡（キャビテーション）が出はじめる速力。深いほど水圧で泡が抑えられ、速く走れる
export const cavitationSpeed = (sub) => 4.6 * Math.sqrt((10 + sub.depth) / 10) * sub.spec.cav;

// 音が距離で弱まる量（近くは球状に、遠くは海面と海底のあいだで円筒状に広がる）
export const spreading = (r) => 20 * Math.log10(clamp(r, 10, 1000)) + 10 * Math.log10(Math.max(r / 1000, 1)) + r / 1000;

// stage は作戦の段階（敵味方の艦の鍛えられ方）、player は自分の艦の強化と塗装（ally は、部隊の力のうち味方の艦にも効く分）。drill は訓練（勝敗をつけない）
// duel は通信対戦：両軍の1隻目に人が乗り、強化はどの艦にも効かせない。sea は、先に作っておいた海底
export function createBattle({ mapId, seed, rosters, stage = 3, player = {}, drill = false, duel = false, sea = null }) {
  const ocean = sea || makeOcean(mapId, seed);
  const battle = {
    ocean, rand: seeded(seed ^ 0x5bd1e995), time: 0, subs: [], torpedoes: [], decoys: [], pings: [], echoes: [],
    zone: { x: 0, z: 0, r: RULES.zoneRadius, points: [0, 0], holder: -1, contested: false },
    share: drill || !rosters[1].length ? 1 : Math.min(1, rosters[1].length / RULES.team),   // 隻数の割合（7隻で1）。少ないほど近くから始まり、制限時間が短く、海域の確保はゆっくり進む
    areas: null,                  // 取り合う海域の一覧。決まりによって変わる（modes.js）。下で、ふだんの中央の海域を入れる
    charges: [], mines: [], missiles: [], bases: [], rockets: [], script: null, goal: null, events: [], result: null, drill, din: 0, shareClock: 0, nextId: 1,
  };
  battle.areas = [battle.zone];
  rosters.forEach((roster, team) => roster.forEach((type, i) => {
    const mine = (team === 0 || duel) && i === 0;
    const mods = duel ? duelMods(type) : mine ? player.mods : team ? stageMods(stage) : addMods(stageMods(stage, 0.6), player.ally);
    battle.subs.push(createSub(battle, type, team, i, mods, mine, mine ? player : {}));
  }));
  return battle;
}

// 物語の作戦（mission.js）が、決まった場所に艦や船を加える
export function addUnit(battle, type, team, at, stage) {
  const unit = createSub(battle, type, team, battle.subs.filter((sub) => sub.team === team).length, stageMods(stage, team ? 1 : 0.6), false, {});
  Object.assign(unit, { x: at.x, z: at.z, heading: at.heading ?? 0, course: at.heading ?? 0, speed: at.speed ?? 5 });
  if (SHIPS[type]) {
    const { draft } = unit.spec;
    Object.assign(unit, { ship: true, depth: draft * 0.6, orderDepth: draft * 0.6, flood: 0, leak: 0, list: 0, wound: 0, charges: unit.spec.charges });
  } else unit.depth = unit.orderDepth = clamp(at.depth || 80, 20, Math.max(25, battle.ocean.floor(at.x, at.z) - 40));
  battle.subs.push(unit);
  return unit;
}

function createSub(battle, type, team, index, mods, player, look) {
  const spec = applyMods(specOf(type), mods);
  const side = team === 0 ? 1 : -1;
  // 中央から左右交互に並ぶ
  const slot = (index % 2 ? 1 : -1) * Math.ceil(index / 2);
  const x = side * slot * 560 + (battle.rand() - 0.5) * 160;
  const z = side * (RULES.startZ * (0.55 + 0.45 * battle.share) + Math.abs(slot) * 110);
  const floor = battle.ocean.floor(x, z);
  const depth = clamp(70 + battle.rand() * 60, 25, floor - 40);
  return {
    birth: { index, mods, look },   // 代わりの艦で戻るとき（revive）に、同じ艦を作り直すための控え
    id: battle.nextId++, type, spec, team, player, paint: look.paint, kills: look.kills || 0, senseClock: battle.rand() * 0.5, name: `${team === 0 ? 'アオ' : 'アカ'}${index + 1}`,
    x, z, depth, heading: team === 0 ? 0 : Math.PI, pitch: 0, speed: 5, rudder: 0, yaw: 0, sink: 0,
    order: 0.3, helm: 0, course: team === 0 ? 0 : Math.PI, orderDepth: depth, silent: false,
    battery: 1, mbt: 0, blow: false, air: 2, water: 0, net: 0, surfaced: false,
    zones: ZONES.map((zone) => ({ size: spec.disp * PERMEABILITY * zone.water, flood: 0, breach: 0, down: 0 })),
    tubes: Array.from({ length: spec.tubes }, () => ({ ready: true, left: 0 })),
    stock: spec.stock - spec.tubes, shkval: spec.shkval, rockets: spec.rockets || 0, antiship: spec.antiship || 0, decoys: spec.decoys,
    noise: spec.noise, cavitating: false, transient: 0, transientTime: 0, legs: 0, trail: { heading: 0, time: 0 },
    tracks: new Map(), threats: new Map(), pingAt: -99, decoyAt: -99, fall: 0, groundAt: -99, touchAt: -99, careful: true, creakAt: -99, hitBy: null, hitAt: -999,
    mend: null, mending: -1, patches: player ? RULES.patches : 0,
    dead: false, deadAt: 0, cause: '', ai: {},
    stats: { fired: 0, hits: 0, sinks: 0, spot: 0, zone: 0, evades: 0, struck: 0 },
  };
}

// 沈んだ艦を、自軍の端から出直させる。記録（stats）と番号はそのまま引きつぐ
export function revive(battle, sub) {
  const { id, stats, birth } = sub;
  const fresh = createSub(battle, sub.type, sub.team, birth.index, birth.mods, sub.player, birth.look);
  Object.assign(sub, fresh, { id, stats, stranded: 0, imploded: false, scope: false, snorkel: false, mending: -1 });
  for (const other of battle.subs) other.tracks.delete(id);
  for (const torpedo of battle.torpedoes) if (torpedo.lock === sub) torpedo.lock = null;
}

// 区画がどれだけ働けるか（1で万全、浸水や衝撃で下がる）
export function health(sub, id) {
  const zone = sub.zones[ZONES.findIndex((one) => one.id === id)];
  const wet = zone.flood / zone.size;
  return (wet > 0.5 ? 0.15 : 1 - wet) * (zone.down > 0 ? 0.45 : 1);
}

export const maxSpeed = (sub) => {
  let v = sub.spec.vmax * Math.min(1, 0.25 + 0.75 * health(sub, 'engine')) * Math.min(1, 0.3 + 0.7 * health(sub, 'stern'));
  if (sub.spec.battery && sub.battery <= 0) v = Math.min(v, 4);
  if (sub.silent) v = Math.min(v, 5);
  return v;
};

// これ以上水が入ると、すべてのタンクを空にしても浮いていられない量
export const waterLimit = (sub) => sub.spec.disp * sub.spec.reserve;

// このまま放っておくとどうなるかの見通し。画面に「あと何発で沈むか」を出すのに使う（戦いの計算には影響しない）
//   wet  いま沈むまでの、どこまで来たか（0〜1）
//   soon true なら、もう撃たなくても沈む
//   hits 沈めるのに、あと何発いりそうか（まんなかの威力の魚雷で数える）
export function fate(sub) {
  if (sub.told) return sub.told;   // 通信対戦では、サーバーが見通しだけを知らせてくる
  if (sub.ship) {
    const end = sub.flood + sub.leak;
    return { wet: Math.min(1, sub.flood), soon: end >= 1, hits: Math.max(1, Math.ceil((1 - end) * sub.spec.tough)) };
  }
  const limit = waterLimit(sub);
  let water = sub.water;
  // 破れ目のある区画が、2分半でどこまで水びたしになるかを先に数える
  for (const zone of sub.zones) {
    if (zone.breach <= 0.003) continue;
    const lasting = zone.breach < 0.06 ? 60 : 150;
    water += Math.min(zone.size - zone.flood, 0.6 * zone.breach * Math.sqrt(2 * 9.8 * Math.max(12, sub.depth * 0.6)) * lasting);
  }
  const usual = sub.spec.disp * PERMEABILITY * 0.19;   // 1発で水びたしになる、ふつうの区画の大きさ
  return { wet: Math.min(1, sub.water / limit), soon: water >= limit, hits: Math.max(1, Math.ceil((limit - water) / usual)) };
}

const forward = (o) => ({ x: Math.sin(o.heading) * Math.cos(o.pitch), z: -Math.cos(o.heading) * Math.cos(o.pitch), d: Math.sin(o.pitch) });
export { forward };

function noiseMaker(battle, sub, amount, time) {
  if (amount >= sub.transient || sub.transientTime <= 0) { sub.transient = amount; sub.transientTime = time; }
}

// ─────────────────────────────── 水上艦の動きと浸水

function moveShip(battle, ship, dt) {
  const { spec } = ship;
  const helm = clamp(wrap(ship.course - ship.heading) / 0.3, -1, 1);
  ship.rudder += clamp(helm - ship.rudder, -dt / 8, dt / 8);
  const want = ship.order * spec.vmax * Math.max(0, 1 - ship.flood * 1.1);
  ship.speed += ((want - ship.speed) / (22 + spec.length * 0.2)) * dt;
  ship.yaw = (ship.rudder * ship.speed * KNOT) / (spec.length * 2.7);
  ship.heading = wrap(ship.heading + ship.yaw * dt);
  const x = ship.x + Math.sin(ship.heading) * ship.speed * KNOT * dt;
  const z = ship.z - Math.cos(ship.heading) * ship.speed * KNOT * dt;
  if (battle.ocean.floor(x, z) > spec.draft + 2) { ship.x = x; ship.z = z; } else { ship.speed *= 0.9; ship.heading = wrap(ship.heading + 0.04 * dt); }   // 浅瀬の手前で止まり、向きを変えて離れる
  // 魚雷の穴から、1分ほどかけて水が入る。沈まずに持ちこたえた船は、少しずつ水を出す
  const flow = Math.min(ship.leak, dt / 55);
  ship.leak -= flow;
  ship.flood = Math.max(0, ship.flood + flow - (ship.leak ? 0 : dt * 0.00012));
  ship.list += (ship.flood * 0.2 * (ship.id % 2 ? 1 : -1) - ship.list) * Math.min(1, dt / 30);
  ship.pitch = ship.flood * 0.03 * Math.sign(ship.wound || 1);
  ship.depth = spec.draft * (0.6 + ship.flood * 0.5);
  if (ship.flood >= 1) sinkSub(battle, ship, '撃沈');
}

function hitShip(battle, ship, torpedo, along) {
  const damage = ((torpedo.spec.warhead / 290) * torpedo.owner.spec.warhead * (0.8 + 0.4 * battle.rand())) / ship.spec.tough;
  ship.leak += damage * 0.8;
  ship.flood += damage * 0.2;
  ship.wound = 0.5 - along;
  battle.datum = { x: torpedo.owner.x + (battle.rand() - 0.5) * 1500, z: torpedo.owner.z + (battle.rand() - 0.5) * 1500, time: battle.time };   // 撃たれた方向へ、護衛が捜しに来る
}

// ─────────────────────────────── 爆雷・機雷

// 水中の爆発が、近くの潜水艦をゆさぶる。power は破れ目の大きさ
function shock(battle, sub, power, owner) {
  const zone = sub.zones[Math.floor(battle.rand() * sub.zones.length)];
  zone.breach += power * sub.spec.hull;
  zone.down = Math.max(zone.down, 30 + power * 200);
  if (owner) { sub.hitBy = owner; sub.hitAt = battle.time; owner.stats.hits += 1; }
  sub.stats.struck += power > 0.05 ? 1 : 0;
  battle.events.push({ type: 'shock', sub, power });
}

// 爆雷を、船の通り道に5個ずつ落とす。深さは、聞き取った目標の深さに合わせる
export function dropCharges(battle, ship, depth) {
  if (ship.charges < 5) return false;
  ship.charges -= 5;
  for (let i = 0; i < 5; i += 1) battle.charges.push({ id: battle.nextId++, owner: ship, wait: i * 5, side: (i % 2 ? 1 : -1) * (i ? 38 : 0), x: 0, z: 0, depth: 4, set: Math.max(20, depth + (battle.rand() - 0.5) * 36) });
  return true;
}
function moveCharges(battle, dt) {
  for (const charge of battle.charges) {
    if (charge.wait > 0) { charge.wait -= dt; if (charge.wait <= 0) { const { owner } = charge; charge.x = owner.x + Math.cos(owner.heading) * charge.side; charge.z = owner.z + Math.sin(owner.heading) * charge.side; battle.events.push({ type: 'charge', charge }); } continue; }
    charge.depth += 5.5 * dt;
    if (charge.depth < charge.set && charge.depth < battle.ocean.floor(charge.x, charge.z)) continue;
    charge.dead = true;
    explode(battle, charge, false);
    for (const sub of battle.subs) {
      if (sub.ship || sub.dead || sub.team === charge.owner.team) continue;
      const far = Math.max(0, Math.hypot(sub.x - charge.x, sub.z - charge.z, sub.depth - charge.depth) - sub.spec.length * 0.2);
      if (far < 55) shock(battle, sub, far < 12 ? 0.2 : 0.06 * (1 - far / 55) ** 1.5, charge.owner);
    }
  }
  battle.charges = battle.charges.filter((charge) => !charge.dead);
}

function checkMines(battle) {
  for (const mine of battle.mines) {
    for (const sub of battle.subs) {
      if (sub.dead || sub.ship || sub.team === 1 || Math.abs(sub.x - mine.x) > 460 || Math.abs(sub.z - mine.z) > 460) continue;
      if (!mine.known && flat(sub, mine) < 430) { mine.known = true; battle.events.push({ type: 'mine', mine }); }   // 機雷を見つけるための、高い音の小さなソナー
      const nose = forward(sub);
      const along = clamp((mine.x - sub.x) * nose.x + (mine.z - sub.z) * nose.z, -sub.spec.length / 2, sub.spec.length / 2);
      if (Math.hypot(sub.x + nose.x * along - mine.x, sub.z + nose.z * along - mine.z, sub.depth - mine.depth) > sub.spec.beam / 2 + 5) continue;
      mine.dead = true;
      explode(battle, mine, true);
      shock(battle, sub, 0.42, null);
    }
  }
  battle.mines = battle.mines.filter((mine) => !mine.dead);
}

// ─────────────────────────────── 巡航ミサイル

// 撃てない理由を返す（撃てるときは空の文字）。mission.js が battle.strike に「撃てる海域と目標」を入れておく
export function missileBar(battle, sub) {
  const { strike } = battle;
  if (!strike || sub.dead) return 'none';
  if (!(sub.missiles > 0)) return 'empty';
  if (flat(sub, strike) > strike.r) return 'far';
  if (sub.depth > MISSILE.depth) return 'deep';
  if (Math.abs(sub.speed) > MISSILE.knots) return 'fast';
  return readyTubes(sub) ? '' : 'load';
}
export function launchMissile(battle, sub) {
  if (missileBar(battle, sub)) return null;
  const { base } = battle.strike;
  sub.missiles -= 1;
  Object.assign(sub.tubes.find((tube) => tube.ready), { ready: false, left: 0 });
  const missile = { id: battle.nextId++, owner: sub, base, x: sub.x, z: sub.z, y: -sub.depth, heading: bearingTo(sub, base), pitch: 1.2, v: 14, age: 0, tried: new Set(), aim: { x: base.x + (battle.rand() - 0.5) * 60, z: base.z + (battle.rand() - 0.5) * 40 } };
  battle.missiles.push(missile);
  noiseMaker(battle, sub, 42, 16);
  battle.events.push({ type: 'launch', sub, missile });
  return missile;
}
// 対艦ミサイルを撃てない理由。撃てるときは空の文字
export function antishipBar(battle, sub, track) {
  const spec = TORPEDOES.antiship;
  if (!(sub.antiship > 0)) return 'out';
  if (!track) return 'blind';
  if (!track.target.ship) return 'under';
  if (flat(sub, track) < spec.near) return 'close';
  if (flat(sub, track) > spec.run) return 'long';
  if (sub.depth > spec.depth) return 'deep';
  if (Math.abs(sub.speed) > spec.knots) return 'fast';
  return readyTubes(sub) ? '' : 'load';
}
export function launchAntiship(battle, sub, track) {
  if (sub.dead || antishipBar(battle, sub, track)) return null;
  sub.antiship -= 1;
  sub.stats.fired += 1;
  Object.assign(sub.tubes.find((tube) => tube.ready), { ready: false, left: 0 });
  const miss = (1 - Math.min(1, track.q)) * 900;   // 位置のあいまいさだけ、ねらいがずれる。近くまで行けば自分で船を探す
  const aim = { x: track.x + (battle.rand() - 0.5) * miss, z: track.z + (battle.rand() - 0.5) * miss, vx: track.vx, vz: track.vz };
  const missile = { id: battle.nextId++, owner: sub, prey: track.target, x: sub.x, z: sub.z, y: -sub.depth, heading: bearingTo(sub, aim), pitch: 1.2, v: 14, age: 0, tried: new Set(), aim };
  battle.missiles.push(missile);
  noiseMaker(battle, sub, 42, 16);
  battle.events.push({ type: 'launch', sub, missile });
  return missile;
}
// 飛んでいるあいだ、目標の動きを見こしてねらいを進める。近くまで来たら、いちばん近い敵の船へ向かう（目標とはかぎらない）
function seekShip(battle, missile, dt) {
  const { aim } = missile;
  aim.x += aim.vx * dt;
  aim.z += aim.vz * dt;
  if (flat(missile, aim) > TORPEDOES.antiship.seeker && !missile.found) return;
  const ships = battle.subs.filter((ship) => ship.ship && !ship.dead && ship.team !== missile.owner.team && flat(ship, aim) < 1100).sort((a, b) => flat(a, aim) - flat(b, aim));
  if (ships[0] && !missile.found) battle.events.push({ type: 'homing', missile });
  missile.found = ships[0] || null;
  if (missile.found) { missile.prey = missile.found; Object.assign(aim, { x: missile.prey.x, z: missile.prey.z, vx: 0, vz: 0 }); }
}
// 軍艦の大砲や機銃に撃ち落とされる見こみ。警戒中ほど高い。対艦ミサイルは、何発も同時に来ると防ぎきれない
function downChance(battle, missile, ship) {
  if (!missile.prey) return battle.spotted ? 0.2 : 0.05;
  const together = battle.missiles.filter((one) => one.prey && one.y > 0 && flat(one, missile) < 2000).length;
  return (0.14 + 0.1 * ship.spec.guns) / Math.sqrt(together);
}
// 船体の上に当たるので、火は大きいが、水の入り方は同じ火薬の魚雷とあまり変わらない
function strikeShip(battle, missile) {
  const { prey, owner } = missile;
  missile.dead = true;
  hitShip(battle, prey, { spec: TORPEDOES.antiship, owner }, 0.25 + 0.5 * battle.rand());
  prey.stats.struck += 1;
  prey.hitBy = owner;
  owner.stats.hits += 1;
  battle.events.push({ type: 'struck', missile, ship: prey }, { type: 'hit', sub: prey, owner, kind: 'antiship' });
}
function moveMissiles(battle, dt) {
  for (const missile of battle.missiles) {
    const { base, prey, aim } = missile;
    if (missile.y < 0) { missile.y += 16 * dt; missile.v = 20; if (missile.y >= 0) { battle.events.push({ type: 'breach', missile }); if (prey) battle.datum = { x: missile.x, z: missile.z, time: battle.time }; } continue; }   // 海面までは泡とともに上がる
    missile.age += dt;
    if (prey) seekShip(battle, missile, dt);
    missile.v = Math.min(MISSILE.speed, missile.v + (missile.age < 4.5 ? 34 : 30) * dt);
    const left = flat(missile, aim);
    // 地形をなぞって低く飛び、目標の手前で少し上がってから突っこむ
    const ahead = Math.max(0, -battle.ocean.floor(missile.x + Math.sin(missile.heading) * 260, missile.z - Math.cos(missile.heading) * 260));
    const want = prey ? (left < 420 ? 8 : 14 + ahead + (missile.age < 5 ? 40 : 0)) : left < 420 ? base.high + 8 : left < 1000 ? base.high + 130 : MISSILE.high + ahead + (missile.age < 6 ? 50 : 0);
    const climb = missile.age < 1.6 ? 1.15 : clamp((want - missile.y) / (left < 420 ? Math.max(60, left) : 160), -0.7, 0.6);
    missile.pitch += clamp(climb - missile.pitch, -0.9 * dt, 0.9 * dt);
    missile.heading = wrap(missile.heading + clamp(wrap(bearingTo(missile, aim) - missile.heading), -0.6 * dt, 0.6 * dt));
    const go = missile.v * dt;
    missile.x += Math.sin(missile.heading) * Math.cos(missile.pitch) * go;
    missile.z -= Math.cos(missile.heading) * Math.cos(missile.pitch) * go;
    missile.y = Math.max(3, missile.y + Math.sin(missile.pitch) * go);
    // 警戒している軍艦の近くを通ると、撃ち落とされることがある
    for (const ship of battle.subs) {
      if (!ship.ship || ship.dead || !ship.spec.guns || ship.team === missile.owner.team || missile.tried.has(ship.id) || flat(ship, missile) > (prey ? 1800 : 1500)) continue;
      missile.tried.add(ship.id);
      if (battle.rand() < downChance(battle, missile, ship)) { missile.dead = true; battle.events.push({ type: 'downed', missile, ship }); break; }
    }
    if (prey) {
      if (missile.dead) continue;
      if (flat(missile, aim) < Math.max(45, go)) { if (missile.found) strikeShip(battle, missile); else missile.lost = true; }
      if (missile.lost || missile.age > 90) { missile.dead = true; battle.events.push({ type: 'missed', missile }); }
      continue;
    }
    if (!missile.dead && flat(missile, aim) < Math.max(26, go)) {
      missile.dead = true;
      base.hp -= 1;
      missile.owner.stats.strikes = (missile.owner.stats.strikes || 0) + 1;
      battle.events.push({ type: 'strike', missile, base });
    }
  }
  battle.missiles = battle.missiles.filter((missile) => !missile.dead);
}

// ─────────────────────────────── 対潜ミサイル（空を飛び、敵のいそうな場所の真上に短魚雷を落とす）

// 撃てない理由。撃てるときは空の文字
export function rocketBar(battle, sub, track) {
  if (!(sub.rockets > 0)) return 'out';
  if (!track) return 'blind';
  if (sub.depth > TORPEDOES.rocket.depth) return 'low';
  if (flat(sub, track) < TORPEDOES.rocket.near) return 'close';
  if (flat(sub, track) > TORPEDOES.rocket.run) return 'long';
  return readyTubes(sub) ? '' : 'load';
}
function fireRocket(battle, sub, track, tube) {
  sub.rockets -= 1;
  Object.assign(tube, { ready: false, left: 0 });
  const v = TORPEDOES.rocket.speed * KNOT;
  const time = sub.depth / 18 + flat(sub, track) / v;
  const miss = 90 + (1 - Math.min(1, track.q)) * 900;   // 位置のあいまいさだけ、落ちる場所がずれる
  const rocket = {
    id: battle.nextId++, kind: 'rocket', team: sub.team, owner: sub, targetId: track.id, heading: 0, x: sub.x, z: sub.z, y: -sub.depth, pitch: 1.2, v: 18, age: 0, dead: false,
    aim: { x: track.x + track.vx * time + (battle.rand() - 0.5) * miss, z: track.z + track.vz * time + (battle.rand() - 0.5) * miss, depth: track.depth },
  };
  rocket.heading = bearingTo(rocket, rocket.aim);
  battle.rockets.push(rocket);
  sub.stats.fired += 1;
  noiseMaker(battle, sub, 34, 14);
  battle.events.push({ type: 'fire', sub, torpedo: rocket });
  return rocket;
}
function moveRockets(battle, dt) {
  for (const rocket of battle.rockets) {
    if (rocket.y < 0) { rocket.y += 18 * dt; continue; }   // 海面までは泡とともに上がる
    const go = TORPEDOES.rocket.speed * KNOT * dt;
    const left = flat(rocket, rocket.aim);
    const y = Math.min(300, left * 0.5, rocket.y + 90 * dt);
    Object.assign(rocket, { pitch: Math.atan2(y - rocket.y, go), y, v: go / dt, age: rocket.age + dt });
    if (left > go) { rocket.x += Math.sin(rocket.heading) * go; rocket.z -= Math.cos(rocket.heading) * go; continue; }
    rocket.dead = true;
    const spec = TORPEDOES.drop;
    battle.torpedoes.push({
      id: battle.nextId++, kind: 'drop', spec, team: rocket.team, owner: rocket.owner, targetId: rocket.targetId, wire: false, x: rocket.aim.x, z: rocket.aim.z, depth: 8,
      heading: rocket.heading, pitch: -0.5, speed: 20, run: 300, mode: 'search', aim: rocket.aim, noise: spec.noise, lock: null, lost: 0, fooled: new Set(), look: 0, weave: battle.rand() * 6, blind: false, passed: true, dead: false,
    });
    battle.events.push({ type: 'splash', x: rocket.aim.x, z: rocket.aim.z, rocket });
  }
  battle.rockets = battle.rockets.filter((rocket) => !rocket.dead);
}

// 甲板砲：海面に出た潜水艦は、近くの軍艦に撃たれる
function gunfire(battle, ship, dt) {
  if (!ship.spec.guns || battle.rand() > dt / 9) return;
  const mark = battle.subs.find((sub) => !sub.ship && !sub.dead && sub.surfaced && sub.team !== ship.team && flat(sub, ship) < 5000);
  if (!mark) return;
  const miss = 20 + flat(mark, ship) * 0.03;
  battle.events.push({ type: 'shell', x: mark.x + (battle.rand() - 0.5) * miss, z: mark.z + (battle.rand() - 0.5) * miss, ship });
  if (battle.rand() < 0.2) shock(battle, mark, 0.05 + 0.03 * ship.spec.guns, ship);
}

// ─────────────────────────────── 艦の動き

// 海底との接触。艦首か船底が触れると、その場で止まり、速さに応じた傷がつく。
// 急な斜面には乗り上がらず、ゆるい斜面では底をこすりながら進む。止まって底に着いているだけなら、傷は増えない。
function touchBottom(battle, sub, before, dt) {
  const { spec } = sub;
  const { ocean } = battle;
  const half = spec.length * 0.45;
  const bowX = sub.x + Math.sin(sub.heading) * half;
  const bowZ = sub.z - Math.cos(sub.heading) * half;
  const bed = ocean.floor(sub.x, sub.z) - spec.beam * 0.6;
  const bowBed = ocean.floor(bowX, bowZ) - spec.beam * 0.4;
  const bow = sub.depth + Math.sin(sub.pitch) * half - bowBed;   // 艦首が、どれだけ海底に食いこんだか
  const belly = sub.depth - bed;
  if (bow <= 0 && belly <= 0) return;
  const knots = Math.hypot(sub.speed, Math.max(0, sub.sink) / KNOT);
  const steep = (bed - bowBed) / half > 0.2;

  if (bow > 0 && sub.speed > 0) {
    if (steep) { sub.x = before.x; sub.z = before.z; sub.speed *= Math.max(0, 1 - 2.5 * dt); }
    else sub.depth -= Math.min(bow, 3 * dt);
    if (sub.pitch > 0) sub.pitch = Math.max(0, sub.pitch - 6 * RAD * dt);
  }
  if (sub.depth > bed) { sub.depth = Math.max(spec.beam * 0.32, bed); sub.sink = Math.min(sub.sink, 0); }
  sub.speed *= Math.max(0, 1 - 0.12 * dt);

  // 傷：触れた瞬間と、そのあとも動いてこすっているあいだ、4秒ごと
  const first = battle.time - sub.touchAt > 1.5;
  sub.touchAt = battle.time;
  if (battle.time - sub.groundAt < 4 || knots < (first ? 0.5 : 1.5)) return;
  sub.groundAt = battle.time;
  const zone = sub.zones[bow > 0 ? 0 : 1 + Math.floor(battle.rand() * 4)];
  zone.breach += (0.006 + 0.0035 * knots) * (first && bow > 0 && steep ? 1.8 : 1) * Math.cbrt(spec.disp / 3000) * spec.hull;   // 正面からぶつかると重い。大きい艦ほど勢いも大きい
  zone.down = Math.max(zone.down, 10 + knots);
  noiseMaker(battle, sub, 24, 14);
  battle.events.push({ type: 'ground', sub, knots });
}

// いまの速さと傾きのまま進むと、何秒で海底に触れるか（40秒より先は見ない）
export function groundIn(battle, sub) {
  const ahead = sub.speed * KNOT;
  if (ahead < 0.5 && sub.sink < 0.2) return null;
  for (let t = 0; t <= 40; t += 2) {
    const far = ahead * t + sub.spec.length * 0.45;
    const fall = sub.fall > 0 ? Math.min(sub.fall * t, Math.max(sub.targetDepth - sub.depth, sub.sink * t)) : sub.fall * t;
    if (sub.depth + fall + sub.spec.beam * 0.6 > battle.ocean.floor(sub.x + Math.sin(sub.heading) * far, sub.z - Math.cos(sub.heading) * far)) return t;
  }
  return null;
}

function moveSub(battle, sub, dt) {
  const { spec } = sub;
  const { ocean } = battle;
  // 舵：針路の号令があれば操舵員がそこへ向ける
  let helm = sub.helm;
  if (sub.course !== null) helm = clamp(wrap(sub.course - sub.heading) / (14 * RAD), -1, 1);
  sub.rudder += clamp(helm - sub.rudder, -dt / 6, dt / 6);

  let want = sub.order * maxSpeed(sub);
  if (sub.order < 0) want = Math.max(want, -5);
  want *= 1 - 0.28 * Math.abs(sub.rudder);
  const lag = 24 + Math.cbrt(spec.disp) * 1.3;
  sub.speed += ((want - sub.speed) / lag) * dt;

  const radius = spec.length * (spec.shape.tail === 'x' ? 2.6 : 3.1) / spec.turn;
  sub.yaw = (sub.rudder * sub.speed * KNOT * (0.4 + 0.6 * health(sub, 'stern'))) / radius;
  sub.heading = wrap(sub.heading + sub.yaw * dt);

  // 深さ：潜舵で艦首を上げ下げし、足りないぶんは釣り合いタンクの出し入れで少しずつ動く
  const ahead = sub.speed * KNOT;
  let deepest = 1e9;
  for (const t of [0, 25, 55, 90]) deepest = Math.min(deepest, ocean.floor(sub.x + Math.sin(sub.heading) * ahead * t, sub.z - Math.cos(sub.heading) * ahead * t));
  sub.floorAhead = deepest;
  // 海底の手前で止めるのは、副長やほかの艦が操るときだけ（careful）。自分で操艦するときは、号令どおりに潜る
  const target = sub.blow ? 0 : Math.max(14, sub.careful ? Math.min(sub.orderDepth, deepest - 18 - spec.beam) : sub.orderDepth);
  sub.targetDepth = target;
  const off = target - sub.depth;
  const steep = (spec.disp > 20000 ? 12 : 20) * RAD;
  const planes = clamp(off / 55 - sub.sink * 0.04, -1, 1) * steep * (0.4 + 0.6 * health(sub, 'stern'));
  sub.pitch += clamp(planes - sub.pitch, -1.6 * RAD * dt, 1.6 * RAD * dt);

  // 浮力：浸水したぶん重く、メインタンクに空気を送ったぶん軽い
  const reserve = waterLimit(sub);
  sub.water = sub.zones.reduce((sum, zone) => sum + zone.flood, 0);
  const airTarget = sub.blow ? 1 : 0;
  sub.mbt += clamp(airTarget - sub.mbt, -dt / 25, dt / 14);
  sub.net = Math.max(0, sub.water - reserve * RULES.autoTrim) - sub.mbt * reserve * (1 - RULES.autoTrim);
  const drift = Math.sign(sub.net) * Math.sqrt(Math.abs(sub.net) / spec.disp) * 14;
  sub.sink += ((drift - sub.sink) / 9) * dt;
  const before = { x: sub.x, z: sub.z, depth: sub.depth };
  sub.depth += (ahead * Math.sin(sub.pitch) + sub.sink + clamp(off * 0.02, -0.35, 0.35)) * dt;

  const surface = spec.beam * 0.32;
  sub.surfaced = sub.depth < surface + 4;
  if (sub.depth < surface) { sub.depth = surface; sub.sink = Math.max(0, sub.sink); if (sub.pitch < 0) sub.pitch *= 0.9; }

  sub.x += Math.sin(sub.heading) * Math.cos(sub.pitch) * ahead * dt;
  sub.z -= Math.cos(sub.heading) * Math.cos(sub.pitch) * ahead * dt;
  const edge = RULES.half + 250;
  sub.x = clamp(sub.x, -edge, edge);
  sub.z = clamp(sub.z, -edge, edge);

  // 陸や浅瀬には乗り上げず、手前で止まる
  if (ocean.floor(sub.x, sub.z) < spec.beam + 4) { sub.x -= Math.sin(sub.heading) * ahead * dt * 1.02; sub.z += Math.cos(sub.heading) * ahead * dt * 1.02; sub.speed *= 1 - Math.min(1, dt); }
  if (sub.scope && sub.depth > 19) sub.scope = false;

  touchBottom(battle, sub, before, dt);
  sub.fall = (sub.depth - before.depth) / dt;

  // 電池：速く走るほど急に減る（速力の3乗）。浅いところでは空気を取り入れて充電できる
  if (spec.battery) {
    const v = Math.abs(sub.speed);
    sub.battery = clamp(sub.battery - ((v / 20) ** 3 + 0.012) * (dt / spec.battery), 0, 1);
    sub.snorkel = !sub.scope && !(battle.goal && battle.goal.hush) && sub.depth < 19 && sub.battery < 0.995 && v < 9;
    if (sub.snorkel) sub.battery = Math.min(1, sub.battery + dt / 700);
  }
}

// ─────────────────────────────── 音

function makeNoise(sub, dt) {
  const v = Math.abs(sub.speed);
  const cavity = cavitationSpeed(sub);
  sub.cavitating = v > cavity;
  let level = sub.spec.noise + 0.85 * Math.max(0, v - 5) - Math.max(0, 5 - v) * 0.6;
  if (sub.cavitating) level += 8 + Math.min(12, (v - cavity) * 1.6);
  if (sub.silent) level -= 5;
  if (sub.snorkel) level = addDb(level, sub.spec.noise + 18);
  if (sub.surfaced) level += 5;
  if (sub.zones.some((zone) => zone.breach > 0.004)) level += 6;
  if (sub.blow && sub.mbt < 1) level = addDb(level, 142);
  if (sub.transientTime > 0) { sub.transientTime -= dt; level = addDb(level, sub.spec.noise + sub.transient); }
  sub.noise = level;
  // 自分の立てる水流の音で、聞く力が落ちる
  sub.selfNoise = 58 + 1.45 * Math.max(0, v - 7) + (sub.cavitating ? 9 : 0) + (sub.transientTime > 0 ? 4 : 0);
}

const SHADOW = 22;   // 海底の陰に入ったときの弱まり
// 2点のあいだで音が弱まる量（海底の陰は数えない）。水温の境目をまたぐと大きくなる
function openLoss(ocean, ax, az, ad, bx, bz, bd) {
  const r = Math.hypot(ax - bx, az - bz, ad - bd);
  let loss = spreading(r);
  if ((ad < ocean.map.layer) !== (bd < ocean.map.layer)) loss += ocean.map.layerLoss * clamp(r / 1400, 0.25, 1);
  return loss;
}
export function pathLoss({ ocean }, ax, az, ad, bx, bz, bd) {
  return openLoss(ocean, ax, az, ad, bx, bz, bd) + (ocean.blocked(ax, az, ad, bx, bz, bd) ? SHADOW : 0);
}

// 曳航ソナーは、ゆっくり、まっすぐ走っているときだけ働く
export const towedReady = (sub) => sub.spec.towed > 0 && sub.speed > 2 && sub.speed < 13 && Math.abs(sub.yaw) < 0.009;

// 聞こえ方の余裕（0より大きければ聞こえる）
export function hearing(battle, sub, target, level) {
  const { ocean } = battle;
  const loss = openLoss(ocean, sub.x, sub.z, sub.depth, target.x, target.z, target.depth);
  const rel = Math.abs(wrap(bearingTo(sub, target) - sub.heading));
  let ear = sub.spec.ear - (rel > 2.62 ? 18 : 0);
  if (towedReady(sub)) ear = Math.max(ear, sub.spec.towed - (rel < 0.35 ? 12 : 0));
  ear *= 0.75 + 0.25 * health(sub, 'control');
  const field = addDb(battle.ocean.map.ambient + (battle.din > 0 ? 7 : 0), sub.selfNoise);
  const margin = level - loss - field + ear - RULES.passive + 24;
  // 海底の陰かどうかは調べるのに手間がかかるので、陰でなければ聞こえる相手だけ調べる
  return margin > -4 && ocean.blocked(sub.x, sub.z, sub.depth, target.x, target.z, target.depth) ? margin - SHADOW : margin;
}

function newTrack(battle, sub, target) {
  const track = {
    id: target.id, target, q: 0.02, held: false, shared: false, margin: 0, bearing: bearingTo(sub, target),
    x: target.x, z: target.z, depth: 100, vx: 0, vz: 0, lastHeld: battle.time,
    bias: battle.rand() * 2 - 1, slant: battle.rand() * 2 - 1, dive: battle.rand() * 2 - 1,
  };
  sub.tracks.set(target.id, track);
  if (sub.player) battle.events.push({ type: 'contact', track, to: sub });
  return track;
}

// 目標の位置の見積もり。照準のまとまり q が低いほど、距離・深さ・動きの誤差が大きい
function estimate(sub, track) {
  const { target, q } = track;
  const miss = 1 - q;
  const r = flat(sub, target) * (1 + track.bias * miss * 0.55);
  const bearing = bearingTo(sub, target) + track.slant * miss * 0.05;
  track.bearing = bearing;
  track.x = sub.x + Math.sin(bearing) * r;
  track.z = sub.z - Math.cos(bearing) * r;
  track.depth = target.ship ? target.depth : Math.max(10, target.depth + track.dive * miss * 130);
  const v = target.speed * KNOT * (1 + track.bias * miss * 0.7);
  const h = target.heading + track.slant * miss * 1.4;
  track.vx = Math.sin(h) * v;
  track.vz = -Math.cos(h) * v;
}

export const trackError = (track, from) => Math.max(25, flat(from, track) * (1 - track.q) * 0.4 + 20);

// 目で見えるか。船どうし・海面の艦は遠くから、潜望鏡は近くからだけ見える。陸の陰は見えない
function sight(battle, sub, target, far) {
  if (sub.depth > 20) return false;
  const reach = target.ship ? (sub.scope || sub.ship ? 8500 : 0) : target.surfaced ? 5000 : target.scope && sub.ship ? (Math.abs(target.speed) > 6 ? 1700 : 750) * (battle.dark ? 0.5 : 1) : 0;
  return far < reach && !battle.ocean.blocked(sub.x, sub.z, -3, target.x, target.z, -3);
}

function sense(battle, sub, dt) {
  const alive = battle.subs.filter((one) => !one.dead);
  // 自艦が針路を変えるほど、方位の変化から距離を割り出しやすい（目標運動解析）
  if (battle.time - sub.trail.time > 60) { sub.trail = { heading: sub.heading, time: battle.time, old: sub.trail.heading }; }
  sub.legs = clamp(Math.abs(wrap(sub.heading - (sub.trail.old ?? sub.trail.heading))) / 0.7, 0, 1);

  for (const target of alive) {
    if (target.team === sub.team) continue;
    const margin = hearing(battle, sub, target, target.noise);
    const near = Math.hypot(flat(sub, target), sub.ship || target.ship ? sub.depth - target.depth : 0) < 260;
    const seen = sight(battle, sub, target, flat(sub, target));
    let track = sub.tracks.get(target.id);
    if (margin > 0 || near || seen) {
      if (!track) track = newTrack(battle, sub, target);
      track.held = true;
      track.shared = false;
      track.margin = margin;
      track.lastHeld = battle.time;
      // 潜望鏡のまんなかにとらえると、マストの高さから距離を測れる
      const measured = seen && sub.scope && Math.abs(wrap(bearingTo(sub, target) - sub.scopeAim)) < 0.05;
      const cap = near || measured ? 1 : Math.max(seen ? 0.7 : 0, clamp(0.42 + margin * 0.032, 0.42, 0.97));
      if (track.q < cap) track.q = Math.min(cap, track.q + dt * RULES.trackRate * sub.spec.guide * (battle.drill ? 4 : 1) * (1 + Math.max(0, margin) / 5) * (0.75 + sub.legs) * (near ? 12 : measured ? 9 : seen ? 4 : 1) * health(sub, 'control'));
      else track.q = Math.max(cap, track.q - dt * 0.004);
      track.bias = clamp(track.bias + (battle.rand() - 0.5) * 0.12 * dt, -1, 1);
      track.dive = clamp(track.dive + (battle.rand() - 0.5) * 0.12 * dt, -1, 1);
      estimate(sub, track);
    } else if (track) {
      // 聞こえなくなったら、最後の動きのまま進んでいると仮定する
      track.held = false;
      track.margin = margin;
      track.x += track.vx * dt;
      track.z += track.vz * dt;
      track.bearing = bearingTo(sub, track);
      track.q -= dt * 0.0035;
      if (track.q < 0.02 || battle.time - track.lastHeld > 260) sub.tracks.delete(target.id);
    }
  }
  for (const [id, track] of sub.tracks) if (track.target.dead) sub.tracks.delete(id);

  // 魚雷の音
  for (const torpedo of battle.torpedoes) {
    if (torpedo.team === sub.team) continue;
    const margin = hearing(battle, sub, torpedo, torpedo.noise) + (torpedo.mode === 'home' ? 12 : 0);
    if (margin > 0) {
      if (!sub.threats.has(torpedo.id)) {
        sub.threats.set(torpedo.id, { torpedo, since: battle.time });
        if (sub.player) battle.events.push({ type: 'torpedo', torpedo, bearing: bearingTo(sub, torpedo), to: sub });
        if (sub.ship && battle.goal) battle.datum = { x: torpedo.x - Math.sin(torpedo.heading) * 1400 + (battle.rand() - 0.5) * 900, z: torpedo.z + Math.cos(torpedo.heading) * 1400 + (battle.rand() - 0.5) * 900, time: battle.time };
      }
    } else sub.threats.delete(torpedo.id);
  }
  for (const [id, threat] of sub.threats) if (threat.torpedo.dead) sub.threats.delete(id);
}

// 水中通話：味方がつかんだ目標を、少し遅れて、少しあらく受け取る
function share(battle) {
  for (const from of battle.subs) {
    if (from.dead) continue;
    for (const track of from.tracks.values()) {
      if (!track.held || track.q < 0.35) continue;
      for (const to of battle.subs) {
        if (to === from || to.dead || to.team !== from.team || flat(from, to) > 6500) continue;
        const mine = to.tracks.get(track.id);
        const q = Math.min(0.62, track.q * 0.85);
        if (mine && (mine.held || mine.q >= q)) { if (mine.held) mine.q = Math.max(mine.q, Math.min(0.45, q)); continue; }
        const got = mine || newTrack(battle, to, track.target);
        Object.assign(got, { q, x: track.x, z: track.z, depth: track.depth, vx: track.vx, vz: track.vz, shared: true, held: false, lastHeld: battle.time, bearing: bearingTo(to, track) });
      }
    }
  }
}

// だれが sub に気づいているか。{ sub: 気づいている艦, sure: 撃てるほど正確につかんでいるか } を、近い順に返す
export function watchers(battle, sub) {
  if (battle.watched) return battle.watched;   // 通信対戦では、サーバーが知らせてくる
  const list = [];
  for (const one of battle.subs) {
    if (one.team === sub.team || one.dead) continue;
    const track = one.tracks.get(sub.id);
    if (track && track.q > 0.2 && battle.time - track.lastHeld < 25) list.push({ sub: one, sure: track.q > 0.5 });
  }
  return list.sort((a, b) => flat(sub, a.sub) - flat(sub, b.sub));
}

// ─────────────────────────────── 探信音

export function ping(battle, sub) {
  if (sub.dead || battle.time - sub.pingAt < RULES.pingWait) return false;
  sub.pingAt = battle.time;
  battle.pings.push({ id: battle.nextId++, sub, team: sub.team, x: sub.x, z: sub.z, depth: sub.depth, start: battle.time, r: 0, seen: new Set([sub.id]) });
  noiseMaker(battle, sub, 34, 3);
  battle.events.push({ type: 'ping', sub });
  return true;
}

function movePings(battle) {
  for (const wave of battle.pings) {
    wave.r = (battle.time - wave.start) * SOUND_SPEED;
    if (wave.r > 11000) { wave.dead = true; continue; }
    for (const sub of battle.subs) {
      if (sub.dead || wave.seen.has(sub.id)) continue;
      const r = Math.hypot(sub.x - wave.x, sub.z - wave.z, sub.depth - wave.depth);
      if (r > wave.r) continue;
      wave.seen.add(sub.id);
      if (sub.team === wave.team) continue;
      const loss = pathLoss(battle, wave.x, wave.z, wave.depth, sub.x, sub.z, sub.depth);
      // 艦の横腹ほど音をよく返す。水上艦のソナー（spec.sonar）は、潜水艦のものより弱く数えてある
      const strength = sub.spec.echo + Math.abs(Math.sin(bearingTo(sub, wave) - sub.heading)) ** 3 * 9;
      const field = addDb(battle.ocean.map.ambient, wave.sub.selfNoise);
      const back = RULES.active + (wave.sub.spec.sonar || 0) - 2 * loss + strength - field + wave.sub.spec.ear * 0.5 > 0;
      if (loss < 96 && !wave.sub.dead) {
        // 打たれた側は、相手の方位とおよその距離がわかる
        const track = sub.tracks.get(wave.sub.id) || newTrack(battle, sub, wave.sub);
        track.q = Math.max(track.q, 0.55);
        track.lastHeld = battle.time;
        track.shared = false;
        estimate(sub, track);
        sub.pinged = battle.time;
        if (sub.player) battle.events.push({ type: 'pinged', bearing: track.bearing, caught: back || !wave.sub.ship, to: sub });
      }
      if (back) battle.echoes.push({ at: battle.time + r / SOUND_SPEED, from: wave.sub, target: sub });
    }
  }
  battle.pings = battle.pings.filter((wave) => !wave.dead);
  for (const echo of battle.echoes) {
    if (battle.time < echo.at) continue;
    echo.done = true;
    if (echo.from.dead || echo.target.dead) continue;
    const track = echo.from.tracks.get(echo.target.id) || newTrack(battle, echo.from, echo.target);
    track.q = Math.max(track.q, 0.96);
    track.lastHeld = battle.time;
    track.shared = false;
    estimate(echo.from, track);
    if (echo.from.player) battle.events.push({ type: 'echo', track, to: echo.from });
  }
  battle.echoes = battle.echoes.filter((echo) => !echo.done);
}

// ─────────────────────────────── 魚雷と囮

export const readyTubes = (sub) => sub.tubes.filter((tube) => tube.ready).length;

// 目標の未来の位置（魚雷が着くころの場所）
export function intercept(from, track, speedKn) {
  const v = speedKn * KNOT;
  let t = flat(from, track) / v;
  for (let i = 0; i < 4; i += 1) t = Math.hypot(track.x + track.vx * t - from.x, track.z + track.vz * t - from.z) / v;
  t = Math.min(t, 600);
  return { x: track.x + track.vx * t, z: track.z + track.vz * t, depth: track.depth, time: t };
}

export function fire(battle, sub, kind, track, bearing = sub.heading) {
  const spec = TORPEDOES[kind];
  const tube = sub.tubes.find((one) => one.ready);
  if (sub.dead || !tube || sub.surfaced && sub.depth < 3 || health(sub, 'bow') < 0.2) return null;
  if (kind === 'rocket') return rocketBar(battle, sub, track) ? null : fireRocket(battle, sub, track, tube);
  if (kind === 'shkval') { if (sub.shkval <= 0) return null; sub.shkval -= 1; }
  tube.ready = false;
  tube.left = 0;
  const nose = forward(sub);
  const aim = track ? intercept(sub, track, spec.speed) : { x: sub.x + Math.sin(bearing) * 9000, z: sub.z - Math.cos(bearing) * 9000, depth: sub.depth };
  const wires = battle.torpedoes.filter((one) => one.owner === sub && one.wire).length;
  const torpedo = {
    id: battle.nextId++, kind, spec, team: sub.team, owner: sub, targetId: track ? track.id : null, wire: spec.wire && wires < 4,
    x: sub.x + nose.x * sub.spec.length * 0.55, z: sub.z + nose.z * sub.spec.length * 0.55, depth: sub.depth + 3,
    heading: sub.heading, pitch: 0, speed: Math.max(sub.speed, 12), run: 0, mode: 'run', aim, noise: spec.noise,
    lock: null, lost: 0, fooled: new Set(), look: 0, weave: battle.rand() * 6, blind: !track, dead: false,
  };
  if (kind === 'shkval') {
    torpedo.heading = bearingTo(torpedo, aim);
    torpedo.pitch = Math.atan2(aim.depth - torpedo.depth, flat(torpedo, aim));
  }
  battle.torpedoes.push(torpedo);
  sub.stats.fired += 1;
  noiseMaker(battle, sub, kind === 'shkval' ? 40 : 20, 11);
  battle.events.push({ type: 'fire', sub, torpedo });
  return torpedo;
}

export function dropDecoy(battle, sub) {
  if (sub.dead || sub.decoys <= 0 || battle.time - sub.decoyAt < 6) return false;
  sub.decoys -= 1;
  sub.decoyAt = battle.time;
  const nose = forward(sub);
  battle.decoys.push({ id: battle.nextId++, team: sub.team, x: sub.x - nose.x * sub.spec.length * 0.5, z: sub.z - nose.z * sub.spec.length * 0.5, depth: sub.depth, start: battle.time });
  battle.events.push({ type: 'decoy', sub });
  return true;
}

// 目標が探信音を返す強さ（向きで変わる）
const echoOf = (sub, from) => sub.spec.echo + Math.abs(Math.sin(bearingTo(sub, from) - sub.heading)) ** 3 * 9;

function seek(battle, torpedo) {
  const reach = torpedo.spec.seeker * torpedo.owner.spec.seeker;
  let best = null;
  const consider = (thing, strength, decoy) => {
    const far = Math.hypot(thing.x - torpedo.x, thing.z - torpedo.z, thing.depth - torpedo.depth);
    if (far > reach * 1.6) return;
    if (Math.abs(wrap(bearingTo(torpedo, thing) - torpedo.heading)) > 0.62) return;
    let limit = reach * 10 ** ((strength - 16) / 40);
    if ((thing.depth < battle.ocean.map.layer) !== (torpedo.depth < battle.ocean.map.layer)) limit *= 0.55;
    if (far > limit || battle.ocean.blocked(torpedo.x, torpedo.z, torpedo.depth, thing.x, thing.z, thing.depth)) return;
    const score = strength - 40 * Math.log10(Math.max(far, 30)) + (torpedo.lock === thing ? 3 : 0);
    if (!best || score > best.score) best = { thing, score, decoy };
  };
  for (const sub of battle.subs) if (!sub.dead && sub.team !== torpedo.team) consider(sub, echoOf(sub, torpedo), false);
  for (const decoy of battle.decoys) {
    if (decoy.team === torpedo.team || torpedo.fooled.has(decoy.id)) continue;
    const age = (battle.time - decoy.start) / RULES.decoyLife;
    // 誘導装置は、止まっている囮をときどき見破る
    if (battle.rand() < 0.03 * torpedo.owner.spec.wise) { torpedo.fooled.add(decoy.id); continue; }
    consider(decoy, 23 - age * 12, true);
  }
  return best;
}

function moveTorpedo(battle, torpedo, dt) {
  const { spec, owner } = torpedo;
  torpedo.speed += (spec.speed * deepDrag(torpedo.depth) - torpedo.speed) * Math.min(1, dt / 4);
  const step = torpedo.speed * KNOT * dt;
  torpedo.run += step;

  if (torpedo.wire && (owner.dead || Math.abs(owner.speed) > 21 || Math.abs(owner.yaw) > 0.045)) torpedo.wire = false;
  if (spec.seeker) {
    let aim = torpedo.aim;
    if (torpedo.mode === 'run') {
      const track = torpedo.wire && torpedo.targetId && owner.tracks.get(torpedo.targetId);
      if (track) aim = torpedo.aim = intercept(torpedo, track, spec.speed);
      if (torpedo.run > 500 && (torpedo.blind || flat(torpedo, aim) < 1500)) torpedo.mode = 'search';
    } else {
      torpedo.look -= dt;
      if (torpedo.look <= 0) {
        torpedo.look = 1;
        const found = seek(battle, torpedo);
        const was = torpedo.lock;
        torpedo.lock = found ? found.thing : null;
        torpedo.onDecoy = Boolean(found && found.decoy);
        if (found) {
          torpedo.lost = 0;
          if (torpedo.mode !== 'home') torpedo.mode = 'home';
          if (!found.decoy) (torpedo.hunted ||= new Set()).add(found.thing);
          if (!was && !found.decoy && found.thing.player) battle.events.push({ type: 'locked', torpedo, to: found.thing });
        } else if (torpedo.mode === 'home') {
          torpedo.lost += 1;
          if (torpedo.lost > 4) torpedo.mode = 'search';
        }
      }
      if (torpedo.lock) {
        const thing = torpedo.lock;
        const far = Math.hypot(thing.x - torpedo.x, thing.z - torpedo.z, thing.depth - torpedo.depth);
        const lead = torpedo.onDecoy ? 0 : far / (torpedo.speed * KNOT);
        const v = (thing.speed || 0) * KNOT;
        aim = { x: thing.x + Math.sin(thing.heading || 0) * v * lead, z: thing.z - Math.cos(thing.heading || 0) * v * lead, depth: thing.depth };
        if (torpedo.onDecoy && far < 45) { torpedo.fooled.add(thing.id); torpedo.lock = null; torpedo.look = 9; }   // 泡の中では、しばらく何も聞こえない
      } else if (torpedo.mode === 'search') {
        // 目標の予想位置までは蛇行しながら進み、過ぎたら輪を描いて探し直す
        torpedo.weave += dt;
        torpedo.hunt = (torpedo.hunt || 0) + (torpedo.passed ? dt : 0);
        if (torpedo.hunt > 75) torpedo.run = 1e9;   // 見つからなければ、あきらめて止まる
        const left = flat(torpedo, torpedo.aim);
        torpedo.passed ||= !torpedo.blind && left < 160;
        const base = torpedo.passed ? torpedo.heading + 0.5 : bearingTo(torpedo, torpedo.aim) + Math.sin(torpedo.weave / 5) * 0.45;
        aim = { x: torpedo.x + Math.sin(base) * 900, z: torpedo.z - Math.cos(base) * 900, depth: torpedo.aim.depth };
        if (torpedo.passed) aim.depth += Math.sin(torpedo.weave / 14) * 70;
      }
    }
    const turn = spec.turn * RAD * dt * (torpedo.passed && !torpedo.lock ? 0.45 : 1);
    torpedo.heading = wrap(torpedo.heading + clamp(wrap(bearingTo(torpedo, aim) - torpedo.heading), -turn, turn));
    const floor = battle.ocean.floor(torpedo.x + Math.sin(torpedo.heading) * 220, torpedo.z - Math.cos(torpedo.heading) * 220);
    const want = Math.min(Math.max(6, aim.depth), floor - 14);
    const slope = clamp(Math.atan2(want - torpedo.depth, clamp(flat(torpedo, aim), 60, 400)), -0.6, 0.6);
    torpedo.pitch += clamp(slope - torpedo.pitch, -turn, turn);
  }
  const before = { x: torpedo.x, z: torpedo.z, depth: torpedo.depth };
  const nose = forward(torpedo);
  torpedo.x += nose.x * step;
  torpedo.z += nose.z * step;
  torpedo.depth = Math.max(2, torpedo.depth + nose.d * step);

  if (torpedo.run > 260) {
    for (const sub of battle.subs) {
      if (sub.dead || sub.team === torpedo.team || Math.abs(sub.x - torpedo.x) > 300 || Math.abs(sub.z - torpedo.z) > 300) continue;
      const near = nearest(sub, before, torpedo);
      if (near.far < sub.spec.beam / 2 + (torpedo.kind === 'shkval' ? 13 : 5)) {
        torpedo.dead = true;
        Object.assign(torpedo, near.at);
        torpedo.struck = sub;
        hit(battle, sub, torpedo, near.along);
        return;
      }
    }
  }
  if (torpedo.run > spec.run) { torpedo.dead = true; torpedo.spent = true; return; }
  if (torpedo.depth > battle.ocean.floor(torpedo.x, torpedo.z)) {
    torpedo.dead = true;
    explode(battle, torpedo, false);
  }
}

// 魚雷がこの一歩で通った線と、船体の中心線とがいちばん近づいた場所
function nearest(sub, a, b) {
  const axis = forward(sub);
  const half = sub.spec.length / 2;
  let best = { far: 1e9 };
  for (let i = 0; i <= 6; i += 1) {
    const t = i / 6;
    const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, depth: a.depth + (b.depth - a.depth) * t };
    const along = clamp((p.x - sub.x) * axis.x + (p.z - sub.z) * axis.z + (p.depth - sub.depth) * axis.d, -half, half);
    const far = Math.hypot(sub.x + axis.x * along - p.x, sub.z + axis.z * along - p.z, sub.depth + axis.d * along - p.depth);
    if (far < best.far) best = { far, at: p, along: along / sub.spec.length + 0.5 };
  }
  return best;
}

function explode(battle, at, onSub) {
  battle.din = 14;   // 爆発の残響で、しばらく耳がきかない
  battle.events.push({ type: 'explosion', x: at.x, z: at.z, depth: at.depth, onSub });
}

// along は船尾が 0、艦首が 1
function hit(battle, sub, torpedo, along) {
  const { owner } = torpedo;
  if (torpedo.dummy) { battle.events.push({ type: 'dummy', sub }); return; }   // 訓練用の魚雷は爆発しない
  explode(battle, torpedo, true);
  sub.stats.struck += 1;
  if (sub.ship) {
    hitShip(battle, sub, torpedo, along);
    sub.hitBy = owner;
    owner.stats.hits += 1;
    battle.events.push({ type: 'hit', sub, owner, kind: torpedo.kind });
    return;
  }
  let from = 1;
  let index = ZONES.length - 1;
  for (let i = 0; i < ZONES.length; i += 1) { from -= ZONES[i].share; if (along >= from) { index = i; break; } }
  const power = 0.62 * (torpedo.spec.warhead / 290) * owner.spec.warhead * sub.spec.hull * (0.45 + 0.75 * battle.rand());
  const before = sub.water;
  // もう水びたしの区画に当たったときは、隔壁が破れて隣の区画へ広がる
  const burst = sub.zones[index].flood > sub.zones[index].size * 0.5;
  sub.zones.forEach((zone, i) => {
    const away = Math.abs(i - index);
    zone.breach += away === 0 ? power : away === 1 ? power * (burst ? 0.8 : 0.05 * battle.rand()) : 0;
    zone.down = Math.max(zone.down, away === 0 ? 150 : away === 1 ? 70 : 25);
  });
  noiseMaker(battle, sub, 26, 20);
  sub.hitBy = owner;
  sub.hitAt = battle.time;
  owner.stats.hits += 1;
  // 探知で手伝った味方の記録
  for (const mate of battle.subs) {
    if (mate.team !== owner.team || mate === owner || mate.dead) continue;
    const track = mate.tracks.get(sub.id);
    if (track && track.held) mate.stats.spot += 1;
  }
  battle.zone.points[sub.team] *= 0.5;
  battle.events.push({ type: 'hit', sub, owner, kind: torpedo.kind, zone: index, before });
}

// ─────────────────────────────── 浸水と応急

// 応急班：乗員が1つの区画に集まり、大穴をふさぎ、空気を送って水を押し出す。
// 水が勢いよく流れこむあいだは、大穴に近づけない。浅いところへ上がるか、区画が水で満ちて流れが止まると、ふさげる。
// 音を出せない無音潜航のあいだは、ほとんど進まない
export const broken = (zone) => zone.breach >= 0.06 || zone.flood > zone.size * 0.12;
const MEND_ORDER = [2, 3, 0, 4, 1];   // 指図がないときに直す順：ポンプ、機関、発射管、舵、ソナー
// 乗員が手を出せる故障か。大穴は、補修材が残っているときだけふさげる
export const mendable = (sub, zone) => broken(zone) && (zone.breach < 0.06 || sub.patches > 0);
const FULL = 0.9;                     // 区画がここまで満ちると、流れが止まる
const pour = (sub, zone) => 0.6 * zone.breach * Math.sqrt(2 * 9.8 * sub.depth);   // 1秒に流れこむ水の量
function mendRate(sub) {
  const hands = sub.spec.crew * (0.6 + 0.4 * health(sub, 'middle')) * (sub.silent ? 0.25 : 1);
  const still = (0.0085 * hands) / (1 + sub.depth / 60);
  return { still, rush: still / (1 + (sub.depth / 22) ** 2), drain: (hands / 45) / (1 + sub.depth / 200) };
}
// その区画がまた働くようになるまでの秒数の見こみ（水が半分をきるまで）
export function mendTime(sub, index) {
  const zone = sub.zones[index];
  const { still, rush, drain } = mendRate(sub);
  const hole = Math.max(0, zone.breach - 0.06);
  const room = Math.max(0, zone.size * FULL - zone.flood);
  const fill = room / Math.max(0.01, pour(sub, zone));   // 満ちるまでの秒数
  const close = !hole ? 0 : Math.min(hole / rush, fill + Math.max(0, hole - fill * rush) / still);
  const wet = Math.min(1, (zone.flood + pour(sub, zone) * Math.min(close, fill)) / zone.size);
  return close + Math.max(0, wet - 0.45) / drain;
}
// いま直している区画の番号（なければ -1）。sub.mend は、艦長が選んだ区画
function mend(sub, dt) {
  if (!Number.isInteger(sub.mend) || !mendable(sub, sub.zones[sub.mend])) sub.mend = null;
  sub.mending = sub.mend ?? MEND_ORDER.find((i) => mendable(sub, sub.zones[i])) ?? -1;
  const zone = sub.zones[sub.mending];
  if (!zone) return;
  const { still, rush, drain } = mendRate(sub);
  if (zone.breach >= 0.06) {
    zone.breach = Math.max(0.059, zone.breach - (zone.flood > zone.size * FULL ? still : rush) * dt);
    if (zone.breach < 0.06) sub.patches -= 1;
  }
  else zone.flood = Math.max(0, zone.flood - zone.size * drain * dt);
  zone.down = Math.max(0, zone.down - dt);
}

function repair(battle, sub, dt) {
  const { spec } = sub;
  mend(sub, dt);
  const crew = spec.crew * (0.35 + 0.65 * health(sub, 'middle'));
  let pumps = spec.pump * (0.35 + 0.65 * health(sub, 'middle')) * (sub.silent ? 0.25 : 1);
  for (const zone of sub.zones) {
    if (zone.breach > 0) {
      // 流れ込む速さは、破れ目の広さと水圧で決まる（トリチェリの定理）
      const flow = 0.6 * zone.breach * Math.sqrt(2 * 9.8 * sub.depth);
      zone.flood = Math.min(zone.size, zone.flood + flow * dt);
      // 応急班のいない区画でふさげるのは、小さな破れ目だけ。大穴は、区画が水で満ちるまで止まらない
      const patch = zone.breach < 0.06 ? 70 : 900;
      zone.breach = Math.max(0, zone.breach * Math.exp((-dt * crew) / patch) - 0.00012 * crew * dt);
    }
    if (zone.flood > 0 && zone.breach < 0.003 && pumps > 0) {
      const out = Math.min(zone.flood, pumps * dt);
      zone.flood -= out;
      pumps -= out / dt;
    }
    if (zone.down > 0) zone.down -= dt * crew;
  }
  // 試験深度をこえると、船体がきしみ、ときどき水もれが起きる
  if (sub.depth > spec.test) {
    const strain = (sub.depth - spec.test) / (spec.crush - spec.test);
    if (battle.time - sub.creakAt > 14 - strain * 9) { sub.creakAt = battle.time; battle.events.push({ type: 'creak', sub, strain }); }
    if (battle.rand() < strain * strain * 0.02 * dt) sub.zones[Math.floor(battle.rand() * 5)].breach += 0.004 + battle.rand() * 0.012;
    if (strain > 1) { sinkSub(battle, sub, '圧壊'); return; }
  }
  if (sub.water > waterLimit(sub)) { sinkSub(battle, sub, '浸水'); return; }
  // 重い浸水で浮き上がったまま潜れなくなった艦は、乗員が脱出して戦いから外れる
  // 補修材で直しているあいだは、あきらめずに残る
  const stuck = sub.surfaced && sub.water > waterLimit(sub) * RULES.autoTrim * 1.2 && !(sub.patches > 0 && sub.mending >= 0);
  sub.stranded = stuck ? (sub.stranded || 0) + dt : 0;
  if (sub.stranded > RULES.strandTime) sinkSub(battle, sub, '航行不能');
}

function sinkSub(battle, sub, cause) {
  if (battle.drill && sub.player) { for (const zone of sub.zones) Object.assign(zone, { flood: 0, breach: 0 }); sub.depth = Math.min(sub.depth, sub.spec.test); return; }
  sub.dead = true;
  sub.deadAt = battle.time;
  sub.cause = cause;
  const killer = sub.hitBy;
  if (killer) killer.stats.sinks += 1;
  battle.din = 14;
  battle.events.push({ type: 'sunk', sub, killer, cause });
}

// 沈んだ艦は、画面の中で海底まで落ちていく
function wreck(battle, sub, dt) {
  sub.speed *= 1 - 0.05 * dt;
  if (sub.ship) sub.list += (sub.id % 2 ? 1 : -1) * dt * 0.006;
  sub.sink = sub.ship ? Math.min(6, sub.sink + dt * (sub.depth < 40 ? 0.03 : 0.2)) : Math.min(9, sub.sink + dt * 0.35);
  sub.pitch = clamp(sub.pitch + dt * 0.012 * (sub.id % 2 ? 1 : -1), -0.7, 0.7);
  sub.x += Math.sin(sub.heading) * sub.speed * KNOT * dt;
  sub.z -= Math.cos(sub.heading) * sub.speed * KNOT * dt;
  const bottom = battle.ocean.floor(sub.x, sub.z);
  sub.depth = Math.min(bottom - 2, sub.depth + sub.sink * dt);
  if (!sub.imploded && !sub.ship && sub.cause !== '圧壊' && sub.depth > sub.spec.crush) { sub.imploded = true; battle.events.push({ type: 'implode', sub }); }
}

function reload(sub, dt) {
  if (sub.silent) return;   // 無音潜航のあいだは、音の出る装填を止める
  const left = sub.stock;
  if (left <= 0) return;
  const tube = sub.tubes.find((one) => !one.ready);
  if (!tube) return;
  tube.left += (dt / sub.spec.reload) * health(sub, 'bow');
  if (tube.left >= 1) { tube.ready = true; tube.left = 0; sub.stock -= 1; }
}

// ─────────────────────────────── 管制海域と勝敗

function holdZone(battle, dt) {
  const { zone } = battle;
  const inside = [[], []];
  const rate = RULES.zoneRate * Math.sqrt(battle.share);   // 隻数が少ないほど、取り返しに来る艦も少ないので、ゆっくり進む（1対1なら2分半ほど）
  for (const sub of battle.subs) if (!sub.dead && flat(sub, zone) < zone.r) inside[sub.team].push(sub);
  zone.contested = inside[0].length > 0 && inside[1].length > 0;
  zone.holder = zone.contested ? -1 : inside[0].length ? 0 : inside[1].length ? 1 : -1;
  for (const team of [0, 1]) {
    if (zone.holder === team) {
      const many = Math.min(3, inside[team].length);
      zone.points[team] = Math.min(100, zone.points[team] + rate * many * dt);
      for (const sub of inside[team]) sub.stats.zone += (rate * many * dt) / inside[team].length;
    } else if (!inside[team].length) zone.points[team] = Math.max(0, zone.points[team] - 0.35 * dt);
  }
}

function judge(battle) {
  const left = [0, 1].map((team) => battle.subs.filter((sub) => sub.team === team && !sub.dead).length);
  const end = (winner, why) => { battle.result = { winner, why, time: battle.time }; battle.events.push({ type: 'end', winner, why }); };
  if (!left[0] && !left[1]) end(-1, '相打ち');
  else if (!left[1]) end(0, '敵部隊を全滅させた');
  else if (!left[0]) end(1, '味方部隊が全滅した');
  else if (battle.zone.points[0] >= 100) end(0, '管制海域を確保した');
  else if (battle.zone.points[1] >= 100) end(1, '管制海域を敵に確保された');
  else if (battle.time >= RULES.timeLimit * (0.45 + 0.55 * battle.share)) {   // 隻数が少ないほど、制限時間も短い
    const lead = battle.zone.points[0] - battle.zone.points[1];
    if (Math.abs(lead) < 3) end(-1, '時間切れ'); else end(lead > 0 ? 0 : 1, lead > 0 ? '時間切れ。海域を多く確保していた' : '時間切れ。海域を多く確保されていた');
  }
}

// ─────────────────────────────── 1歩進める（dt は 0.25 秒以下で呼ぶ）

export function step(battle, dt) {
  battle.time += dt;
  battle.din = Math.max(0, battle.din - dt);
  for (const sub of battle.subs) {
    if (sub.dead) { wreck(battle, sub, dt); continue; }
    if (sub.ship) { moveShip(battle, sub, dt); makeNoise(sub, dt); reload(sub, dt); gunfire(battle, sub, dt); continue; }
    moveSub(battle, sub, dt);
    makeNoise(sub, dt);
    repair(battle, sub, dt);
    reload(sub, dt);
  }
  // 味方どうしが重ならないよう、近すぎたら少し離す
  for (const a of battle.subs) for (const b of battle.subs) {
    if (a.id >= b.id || a.dead || b.dead) continue;
    const far = Math.hypot(a.x - b.x, a.z - b.z, (a.depth - b.depth) * 2);
    if ((a.ship || b.ship) && Math.abs(a.depth - b.depth) > 25) continue;
    const room = (a.spec.length + b.spec.length) * 0.45;
    if (far < room && far > 1) {
      const push = ((room - far) / far) * 0.05 * dt;
      a.x += (a.x - b.x) * push; a.z += (a.z - b.z) * push;
      b.x -= (a.x - b.x) * push; b.z -= (a.z - b.z) * push;
    }
  }
  for (const torpedo of battle.torpedoes) moveTorpedo(battle, torpedo, dt);
  for (const torpedo of battle.torpedoes) {
    if (!torpedo.dead || !torpedo.hunted) continue;
    // 一度は捕捉した相手に当たらないまま終わった魚雷は、「かわした」と数える
    for (const sub of torpedo.hunted) if (sub !== torpedo.struck && !sub.dead) { sub.stats.evades += 1; if (sub.player) battle.events.push({ type: 'evade', sub }); }
  }
  battle.torpedoes = battle.torpedoes.filter((torpedo) => !torpedo.dead);
  battle.decoys = battle.decoys.filter((decoy) => battle.time - decoy.start < RULES.decoyLife);
  if (battle.charges.length) moveCharges(battle, dt);
  if (battle.mines.length) checkMines(battle);
  if (battle.missiles.length) moveMissiles(battle, dt);
  if (battle.rockets.length) moveRockets(battle, dt);
  movePings(battle);
  // 聞き取りは1隻ずつ時をずらして行い、ひとコマに計算が集まらないようにする
  for (const sub of battle.subs) {
    if (sub.dead) continue;
    sub.senseClock += dt;
    if (sub.senseClock >= 0.5) { sense(battle, sub, sub.senseClock); sub.senseClock = 0; }
  }
  battle.shareClock += dt;
  if (battle.shareClock >= 12) { battle.shareClock = 0; share(battle); }
  if (battle.script) battle.script(dt);   // 物語の作戦では、勝ち負けを mission.js が決める
  else if (!battle.result && !battle.drill) { holdZone(battle, dt); judge(battle); }
}

// 戦いのあとの戦功
export function reward(battle, sub, pay = 1) {
  const r = RULES.reward;
  const won = battle.result && battle.result.winner === sub.team;
  const fight = battle.goal ? RULES.story : 1;
  const share = 0.75 + 0.25 * battle.share;   // 隻数が少ない戦いは早く終わるので、勝敗の戦功もそのぶん少ない
  const lines = [
    ['任務', battle.goal && won ? 1 : 0, battle.pay || 0],
    ['撃沈', sub.stats.sinks, sub.stats.sinks * r.sink * fight],
    ['対地攻撃', sub.stats.strikes || 0, (sub.stats.strikes || 0) * 60],
    ['命中', sub.stats.hits, sub.stats.hits * r.hit * fight],
    ['回避', sub.stats.evades, sub.stats.evades * r.evade],
    ['探知の支援', sub.stats.spot, sub.stats.spot * r.spot],
    ['海域の確保', Math.round(sub.stats.zone), sub.stats.zone * r.zone],
    ['生還', sub.dead ? 0 : 1, sub.dead ? 0 : r.survive],
    ['乗員の脱出', sub.cause === '航行不能' ? 1 : 0, r.survive / 2],
    [won ? '勝利' : battle.result && battle.result.winner < 0 ? '引き分け' : '参加', 1, battle.goal ? 0 : (won ? r.win : battle.result && battle.result.winner < 0 ? r.draw : r.lose) * share * (battle.mode ? battle.mode.prize : 1)],
  ].filter((line) => line[1] > 0 && line[2] > 0);
  const total = Math.round(lines.reduce((sum, line) => sum + line[2], 0) * pay);
  return { lines, total };
}
