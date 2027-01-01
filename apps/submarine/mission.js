// 無音潜航：物語の作戦の進行係。敵を並べ、目的を順に見張り、成功と失敗を決める。画面のことは知らない。
import { MISSIONS } from './story.js';
import { KNOT } from './data.js';
import { addUnit, bearingTo, flat, wrap, clamp, watchers } from './engine.js';
import { seeded } from './ocean.js';

const HEAT_UP = 0.6;      // 見つかっているあいだ、1秒に増える「発見度」（100で完全に発見）
const HEAT_DOWN = 0.22;
export const missionOf = (id) => MISSIONS.find((one) => one.id === id);

export function beginMission(battle, mission) {
  const [me] = battle.subs;
  const [x, z, heading] = mission.start;
  Object.assign(me, { x, z, heading, course: heading, ai: {} });
  me.missiles = mission.missiles ? mission.missiles + (me.spec.strike || 0) : 0;   // ミサイルの系統の艦は、よぶんに積んでいる
  me.depth = me.orderDepth = clamp(80, 20, battle.ocean.floor(x, z) - 40);
  Object.assign(battle, { mission, pay: mission.pay, heat: 0, topHeat: 0, spotted: 0, hold: 0, at: 0, sky: mission.sky, dark: mission.sky === 'night', datum: null, units: [], stars: [] });
  battle.zone.points = [0, 0];
  if (mission.base) {
    const [bx, bz] = mission.base.at;
    battle.bases.push({ kind: mission.base.kind, x: bx, z: bz, high: Math.max(6, -battle.ocean.floor(bx, bz)), hp: mission.base.hp, full: mission.base.hp, face: Math.PI });
  }
  if (mission.mines) {
    // 帯の中へ、すきまを残してばらまく。通り道（まんなかの曲がりくねった線）には置かない
    const rand = seeded(mission.seed + 77);
    const { from, to, n } = mission.mines;
    for (let tries = 0; battle.mines.length < n && tries < 4000; tries += 1) {
      const mx = (rand() * 2 - 1) * 1500 + Math.sin(from / 1500) * 520;
      const mz = to + rand() * (from - to);
      const floor = battle.ocean.floor(mx, mz);
      if (floor < 60 || battle.mines.some((mine) => Math.hypot(mine.x - mx, mine.z - mz) < 150) || Math.abs(mx - laneAt(mz)) < 120) continue;
      battle.mines.push({ id: battle.nextId++, x: mx, z: mz, depth: clamp(35 + rand() * 130, 20, floor - 25), known: false });
    }
  }
  bring(battle, 0);
  setGoal(battle);
  battle.script = (dt) => { if (!battle.result) tick(battle, dt); };
}
export const laneAt = (z) => Math.sin(z / 1500) * 520 + Math.sin(z / 310) * 260;

// step 番目の目的が始まるときに現れる艦や船を並べる
function bring(battle, step) {
  const { mission } = battle;
  mission.units.forEach((one, i) => {
    if ((one.step || 0) !== step) return;
    const at = { x: one.at[0], z: one.at[1], depth: one.depth };
    const next = one.route ? { x: one.route[0][0], z: one.route[0][1] } : null;
    at.heading = one.heading ?? (next ? bearingTo(at, next) : one.lead !== undefined && battle.units[one.lead] ? battle.units[one.lead].heading : 0);
    at.speed = one.moored ? 0 : one.pace || 6;
    const unit = addUnit(battle, one.type, one.team ?? 1, at, mission.stage);
    Object.assign(unit, { tag: one.tag || '', name: one.team === 0 ? '味方' : '敵' });
    const route = one.route && one.route.map(([x, z]) => ({ x, z }));
    if (unit.ship) Object.assign(unit.ai, { route, at: 0, loop: one.loop, pace: one.pace || 10, lead: battle.units[one.lead], post: one.post, sweep: one.sweep, moored: one.moored, home: one.loop ? { ...at } : null, leash: 3200 });
    else Object.assign(unit.ai, { given: route, passive: one.passive });
    if (one.passive) { unit.spec = { ...unit.spec, hull: unit.spec.hull * 0.5, noise: unit.spec.noise - 9 }; unit.decoys += 8; }   // 守られる艦は、老いても頑丈
    unit.pingAt = -(battle.rand() * (one.sweep || 0));
    battle.units[i] = unit;
  });
}

const marks = (battle, tag) => battle.units.filter((unit) => unit && unit.tag === tag);

function setGoal(battle) {
  const { mission, at } = battle;
  const step = mission.steps[at];
  const units = step.tag ? marks(battle, step.tag) : [];
  battle.goal = { ...step, units, since: battle.time, hush: ['photo', 'hold'].includes(step.kind), progress: 0 };
  battle.strike = step.kind === 'strike' ? { x: step.x, z: step.z, r: step.r, base: battle.bases[0] } : null;
  battle.hold = 0;
  if (step.kind === 'sink') report(battle);
}

// 司令部からの知らせ：沈める相手のおよその場所と動き（ときどき新しくなる）
function report(battle) {
  const { goal } = battle;
  const unit = goal.units.find((one) => !one.dead && !one.gone);
  if (!unit) return;
  Object.assign(goal, { watch: unit, x: unit.x, z: unit.z, r: 0, vx: Math.sin(unit.heading) * unit.speed * KNOT, vz: -Math.cos(unit.heading) * unit.speed * KNOT, told: battle.time });
}

function next(battle) {
  battle.at += 1;
  battle.events.push({ type: 'step', at: battle.at });
  if (battle.at >= battle.mission.steps.length) { end(battle, true, '任務達成'); return; }
  bring(battle, battle.at);
  setGoal(battle);
}

function end(battle, won, why) {
  const { mission } = battle;
  const [me] = battle.subs;
  const then = battle.secured || { spotted: battle.spotted, time: battle.time, fired: me.stats.fired };   // 目標を沈めたあとの追い撃ちでは、星を失わない
  const test = {
    unseen: () => then.spotted === 0, unhurt: () => me.stats.struck === 0 && !me.dead, time: () => then.time <= mission.limit, shots: () => then.fired <= mission.shots,
    all: () => marks(battle, mission.allTag || 'mark').every((unit) => unit.dead && !unit.gone),
  };
  battle.stars = won ? [true, ...mission.stars.map((id) => test[id]())] : [false, false, false];
  battle.result = { winner: won ? 0 : 1, why, time: battle.time };
  battle.events.push({ type: 'end', winner: won ? 0 : 1, why });
}

// 沈めるべき数を沈めた。すぐには終わらせず、残りの敵も沈めるか、引き揚げるかを艦長が選ぶ（leaving は画面の「帰投」で立つ）
const enemies = (battle) => battle.units.filter((unit) => unit && unit.team === 1 && !unit.dead);
function secure(battle) {
  const [me] = battle.subs;
  battle.secured = { spotted: battle.spotted, time: battle.time, fired: me.stats.fired };
  if (!enemies(battle).length) return;
  battle.goal.units = [...battle.goal.units, ...enemies(battle).filter((unit) => !battle.goal.units.includes(unit))];
  report(battle);
  battle.events.push({ type: 'secured' });
}

function tick(battle, dt) {
  const { goal, mission } = battle;
  const [me] = battle.subs;
  if (battle.secured && (me.dead || battle.leaving || battle.time > 5400)) { end(battle, true, me.dead ? '目標は沈めたが、艦を失った' : '任務達成'); return; }
  if (me.dead) { end(battle, false, '艦を失った'); return; }

  // 発見度：敵のだれかが、こちらの位置をつかんでいるか
  const finder = watchers(battle, me).find((one) => one.sure);
  const caught = Boolean(finder);
  if (caught && !battle.caught) { battle.spotted += 1; battle.events.push({ type: 'spotted', by: finder.sub }); }
  battle.caught = caught;
  battle.heat = clamp(battle.heat + (caught ? HEAT_UP : -HEAT_DOWN) * dt, 0, 100);
  const hiding = mission.hide && !battle.loud;
  if (hiding && battle.heat >= 100) { end(battle, false, '発見された'); return; }

  // 海域から去った船
  for (const unit of battle.units) if (unit && unit.gone && !unit.dead) { unit.dead = true; unit.cause = '離脱'; unit.depth = 9999; }

  if (goal.limit && battle.time - goal.since > goal.limit) { end(battle, false, '間に合わなかった'); return; }
  if (battle.time > 5400) { end(battle, false, '時間切れ'); return; }

  const far = goal.r ? flat(me, goal) : 0;
  if (goal.kind === 'reach' && far < goal.r) next(battle);
  else if (goal.kind === 'hold') {
    goal.ok = far < goal.r && me.depth < 22 && Math.abs(me.speed) < 3;
    if (goal.ok) battle.hold += dt;
    goal.progress = battle.hold / goal.time;
    if (goal.progress >= 1) next(battle);
  } else if (goal.kind === 'photo') {
    const [unit] = goal.units;
    const seen = me.scope && flat(me, unit) < 3000 && Math.abs(wrap(bearingTo(me, unit) - me.scopeAim)) < 0.06 && !battle.ocean.blocked(me.x, me.z, -3, unit.x, unit.z, -3);
    goal.ok = seen;
    battle.hold = Math.max(0, battle.hold + (seen ? dt : -dt * 0.5));
    goal.progress = battle.hold / 14;
    if (goal.progress >= 1) { battle.events.push({ type: 'photo', unit }); next(battle); }
  } else if (goal.kind === 'strike') {
    const { base } = battle.strike;
    if (battle.missiles.length) battle.loud = true;     // 撃ったあとは、隠れているかどうかを問わない
    goal.progress = 1 - base.hp / base.full;
    if (base.hp <= 0) next(battle);
    else if (!me.missiles && !battle.missiles.length) end(battle, false, 'ミサイルを撃ちつくした');
  } else if (goal.kind === 'sink') {
    if (battle.secured) {
      if (!enemies(battle).length) next(battle);
      else if (battle.time - goal.told > 90 || goal.watch.dead) report(battle);
      return;
    }
    const sunk = goal.units.filter((unit) => unit.dead && !unit.gone).length;
    const left = goal.units.filter((unit) => !unit.dead).length;
    goal.progress = sunk / goal.n;
    if (sunk >= goal.n) secure(battle);
    else if (sunk + left < goal.n) end(battle, false, '目標に逃げられた');
    else if (battle.time - goal.told > 90) report(battle);
  } else if (goal.kind === 'guard') {
    const [friend] = goal.units;
    const from = mission.units.find((one) => one.tag === goal.tag).at;
    if (friend.dead) { end(battle, false, '守るべき艦を失った'); return; }
    goal.progress = clamp(1 - flat(friend, goal) / Math.hypot(from[0] - goal.x, from[1] - goal.z), 0, 1);
    // 副長は、守る艦の少し前へつける
    if (!goal.spot || battle.time - goal.told > 30) Object.assign(goal, { told: battle.time, spot: { x: friend.x + Math.sin(friend.heading) * 900, z: friend.z - Math.cos(friend.heading) * 900 } });
    if (flat(friend, goal) < goal.r) next(battle);
  }
}
