// 無音潜航：ほかの艦の艦長（味方も敵も同じ考え方）。
// 本当の位置は見ない。自分の艦が聞き取った目標（tracks）と魚雷の音（threats）だけで判断する。
import { RULES, TORPEDOES, ALLY_STAGE, captainOf } from './data.js';
import { modeGoal } from './modes.js';
import { clamp, wrap, bearingTo, flat, intercept, cavitationSpeed, fire, rocketBar, dropDecoy, ping, readyTubes, maxSpeed } from './engine.js';

const toward = (sub, angle, far) => ({ x: sub.x + Math.sin(angle) * far, z: sub.z - Math.cos(angle) * far });

// 行きたい方角に近く、海底にぶつからない針路をえらぶ
// need は、避けたい浅さ（これより浅いところを通らないようにする）
export function steer(battle, sub, want, need = 75) {
  let best = want;
  let bestCost = 1e9;
  for (const off of [0, 0.35, -0.35, 0.75, -0.75, 1.2, -1.2, 1.8, -1.8, 2.6]) {
    const angle = want + off;
    let cost = Math.abs(off) * 40 + Math.abs(wrap(angle - sub.heading)) * 6;
    for (const far of [200, 450, 800, 1200]) {
      const p = toward(sub, angle, far);
      const floor = battle.ocean.floor(p.x, p.z);
      if (floor < need) cost += (need - floor) * (far < 500 ? 6 : 2.5);
      const out = Math.max(Math.abs(p.x), Math.abs(p.z)) - RULES.half;
      if (out > 0) cost += out * 0.4;
    }
    // 見つけてある機雷の近くは通らない
    if (sub.team === 0) for (const mine of battle.mines) if (mine.known && flat(sub, mine) < 800 && Math.abs(wrap(bearingTo(sub, mine) - angle)) < 95 / Math.max(60, flat(sub, mine)) + 0.05) cost += 260;
    // 忍びよる任務では、聞こえている軍艦に近づかない
    if (sub.player && battle.goal && !['sink', 'guard'].includes(battle.goal.kind)) for (const track of sub.tracks.values()) {
      if (!track.target.ship || track.q < 0.25) continue;
      const p = toward(sub, angle, 450);
      const gap = Math.hypot(p.x - track.x - track.vx * 60, p.z - track.z - track.vz * 60);
      if (gap < 1100) cost += (1100 - gap) * 0.12;
    }
    if (cost < bestCost) { bestCost = cost; best = angle; }
  }
  sub.course = wrap(best);
}

// 陸や浅瀬をよけた道すじの、次に向かう点（重い計算なので、20秒ごとに見直す）
export function onWay(battle, sub, to, need) {
  const old = sub.ai.way;
  if (!old || battle.time - old.time > 20 || Math.hypot(old.to.x - to.x, old.to.z - to.z) > 300 || (old.point !== old.to && flat(sub, old.point) < 220)) sub.ai.way = { time: battle.time, to: { x: to.x, z: to.z }, point: battle.ocean.way(sub, to, need) };
  return bearingTo(sub, sub.ai.way.point);
}

function plan(battle, sub) {
  // 出撃時の役割：偵察・主力・待ち伏せで、進む道すじを変える
  const { ai } = sub;
  const side = sub.team === 0 ? 1 : -1;
  ai.think = battle.rand() * 2;
  ai.fireAt = 0;
  if (ai.given) { ai.route = ai.given; ai.patience = 1e9; ai.below = true; return; }   // 物語の作戦で、通り道が決まっている艦
  const lane = clamp(sub.x * 0.9 + (battle.rand() - 0.5) * 1400, -3000, 3000);
  const { role } = sub.spec;
  const scout = role === '快速' || role === '軽';
  const ambush = role === '待ち伏せ' || role === 'ミサイル';
  ai.route = scout ? [{ x: lane * 1.25, z: side * 900 }, { x: lane, z: -side * 900 }]
    : ambush ? [{ x: lane * 0.8, z: side * 1500 }, { x: lane * 0.45, z: side * 750 }]
      : [{ x: lane * 0.7, z: side * 1300 }, { x: lane * 0.3, z: side * 200 }];
  ai.patience = ambush ? 420 : scout ? 60 : 200;
  ai.below = battle.rand() < 0.6;
  ai.think = battle.rand() * 2;
  ai.fireAt = 0;
}

function speedOrder(sub, knots) { sub.order = clamp(knots / Math.max(1, maxSpeed(sub)), 0, 1); }

function dive(battle, sub, below) {
  const { layer } = battle.ocean.map;
  const abyss = sub.spec.role === '深海' && below;   // 深海の系統は、ほかの艦の届かない深さで戦う
  sub.orderDepth = clamp(abyss ? sub.spec.test * 0.8 : below ? layer + 60 + sub.id * 5 : layer - 45 - sub.id * 2, 35, sub.spec.test * 0.92);
  if (sub.rockets > 0 && !sub.threats.size) sub.orderDepth = Math.min(sub.orderDepth, TORPEDOES.rocket.depth - 15);   // 対潜ミサイルを撃てる深さにいる
}

function evade(battle, sub, skill, threat) {
  const { torpedo } = threat;
  const { ai } = sub;
  const far = flat(sub, torpedo);
  const from = bearingTo(sub, torpedo);
  sub.silent = false;
  // 魚雷を真横よりやや後ろに置いて、全速で離れる
  if (!ai.dodge || ai.dodge.id !== torpedo.id) {
    const angle = sub.spec.vmax > 38 ? 2.6 : 1.95;   // とびきり速い艦は、ほぼ真後ろに置いて走り、燃料切れまで振り切る
    const left = Math.abs(wrap(from - angle - sub.heading));
    const right = Math.abs(wrap(from + angle - sub.heading));
    ai.dodge = { id: torpedo.id, turn: left < right ? -angle : angle };
    ai.below = torpedo.depth < battle.ocean.map.layer;
  }
  steer(battle, sub, from + ai.dodge.turn);
  sub.order = 1;
  dive(battle, sub, ai.below);
  if (!skill.helper && far < 1500 && battle.time - sub.decoyAt > 24 && battle.rand() < skill.decoy) {
    dropDecoy(battle, sub);
    ai.dodge.turn *= battle.rand() < 0.35 ? -1 : 1;
  }
}

function attack(battle, sub, skill) {
  const { ai } = sub;
  if (ai.passive) return;   // 護衛される艦は、逃げることに専念する
  let best = null;
  for (const track of sub.tracks.values()) {
    const far = flat(sub, track);
    if (track.q < 0.4 || far > 7000) continue;
    const running = battle.torpedoes.filter((one) => one.team === sub.team && one.targetId === track.id).length;
    const score = (track === ai.focus ? 2 : 0) + (track.target.tag === 'flag' ? 1.2 : 0)   // 守り合いでは、相手の戦艦を先にねらう
      + track.q * 3 - far / 2600 - running * 0.9;
    if (!best || score > best.score) best = { track, far, running, score };
  }
  ai.target = best;
  if (skill.helper || !best || !readyTubes(sub) || battle.time < ai.fireAt || sub.surfaced) return;
  const { track, far, running } = best;
  const sure = track.q >= skill.aim || (far < 1700 && track.q > 0.45) || (battle.time - (sub.pinged || -99) < 20 && track.q > 0.5);
  if (!sure || running >= 2 || far < 350) return;
  if (battle.rand() > skill.nerve) return;
  const straight = far < 2600 && track.q > 0.86 && sub.shkval > 0;
  const flying = battle.rockets.some((one) => one.team === sub.team && one.targetId === track.id);
  const kind = straight ? 'shkval' : !flying && track.q > 0.55 && !rocketBar(battle, sub, track) ? 'rocket' : far > 3000 && Math.hypot(track.vx, track.vz) < 6 ? 'quiet' : 'fast';
  if (fire(battle, sub, kind, track)) {
    ai.fireAt = battle.time + (running ? 55 : 14);
    ai.clear = battle.time + 45;   // 撃った場所はすぐ知られるので、しばらく離れる
    ai.clearTo = wrap(track.bearing + (battle.rand() < 0.5 ? 1.25 : -1.25));
  }
}

// 副長に操艦をまかせたとき（stance は 号令：advance 進撃 / wait 待機 / leave 離脱 / goto 指した場所へ）。
// 撃つ・囮・探信は艦長（遊ぶ人）の仕事なので、副長は手を出さない
const HELPER = { ...captainOf(8), helper: true };
export function assist(battle, sub, dt, stance, target) {
  const { ai } = sub;
  if (!ai.route) plan(battle, sub);
  ai.think -= dt;
  if (ai.think > 0) return;
  if (stance === 'advance') { ai.think = 0; ai.focus = target; decide(battle, sub, HELPER); return; }
  ai.think = 1.5;
  if (saveBoat(sub)) return;
  const danger = nearestTorpedo(battle, sub, HELPER);
  if (danger) { evade(battle, sub, HELPER, danger.threat); return; }
  if (stance === 'goto') {   // target は海図で指した場所
    dive(battle, sub, true);
    steer(battle, sub, onWay(battle, sub, target, 60));
    speedOrder(sub, cavitationSpeed(sub) * 0.92);
    return;
  }
  const foe = target || [...sub.tracks.values()].sort((a, b) => flat(sub, a) - flat(sub, b))[0];
  dive(battle, sub, true);
  if (stance === 'leave') {
    steer(battle, sub, foe ? wrap(foe.bearing + Math.PI) : sub.team === 0 ? Math.PI : 0);
    speedOrder(sub, cavitationSpeed(sub) * 0.95);
    return;
  }
  // 待機：静かに聞きながら、針路をゆっくり振って距離を割り出す
  if (!ai.leg || battle.time > ai.leg.until) ai.leg = { until: battle.time + 60, side: ai.leg ? -ai.leg.side : 1 };
  steer(battle, sub, (foe ? foe.bearing : sub.team === 0 ? 0 : Math.PI) + ai.leg.side * 0.9);
  speedOrder(sub, 4);
}

export function think(battle, sub, dt, stage) {
  const { ai } = sub;
  if (!ai.route) plan(battle, sub);
  ai.think -= dt;
  if (ai.think > 0) return;
  decide(battle, sub, captainOf(sub.team === 1 ? stage : ALLY_STAGE));
}

// 浸水で重くなったら、ためらわずタンクを吹いて浮き上がる
function saveBoat(sub) {
  if (sub.water > sub.spec.disp * sub.spec.reserve * 0.42 && !sub.blow && sub.air > 0) { sub.blow = true; sub.air -= 1; sub.silent = false; }
  if (sub.blow && sub.water < sub.spec.disp * sub.spec.reserve * 0.2) sub.blow = false;
  return sub.blow;
}

function nearestTorpedo(battle, sub, skill) {
  let danger = null;
  for (const threat of sub.threats.values()) {
    if (battle.time - threat.since < skill.react) continue;
    const { torpedo } = threat;
    const far = flat(sub, torpedo);
    const aimed = Math.abs(wrap(bearingTo(torpedo, sub) - torpedo.heading)) < 0.75;
    if (far < 3600 && aimed && (!danger || far < danger.far)) danger = { threat, far };
  }
  return danger;
}

// 物語の作戦では、副長は「いまの目的」へ艦を運ぶ。沈める目標を聞きつけたら、あとはふだんの戦い方に戻る
function toGoal(battle, sub, cruise) {
  const { goal } = battle;
  if (goal.kind === 'sink' || goal.kind === 'guard') {
    if (sub.ai.target && (goal.kind === 'guard' || goal.units.includes(sub.ai.target.track.target))) return false;
    const lead = goal.spot ? goal.spot : goal.vx === undefined ? goal : intercept(sub, goal, cruise);
    dive(battle, sub, true);
    steer(battle, sub, bearingTo(sub, lead));
    const hunted = goal.kind === 'sink' && goal.units.some((unit) => !unit.ship) && flat(sub, lead) < 3500;   // 待ちぶせる潜水艦がいそうなら、足音をしのばせる
    speedOrder(sub, flat(sub, lead) < 500 ? 4 : hunted ? Math.min(cruise, 6) : cruise);
    return true;
  }
  const far = flat(sub, goal);
  const close = far < goal.r * 0.8;
  if (close && goal.depth) sub.orderDepth = goal.depth; else dive(battle, sub, true);
  steer(battle, sub, onWay(battle, sub, goal, goal.depth ? 45 : 60), goal.depth ? 30 : 60);
  speedOrder(sub, close ? (far < goal.r * 0.35 ? 0 : 3) : cruise);
  return true;
}

function decide(battle, sub, skill) {
  const { ai } = sub;
  ai.think = 1.5;
  saveBoat(sub);
  const danger = nearestTorpedo(battle, sub, skill);
  if (danger) {
    evade(battle, sub, skill, danger.threat);
    if (danger.far > 900) attack(battle, sub, skill);
    return;
  }

  if (ai.passive) {   // 護衛される艦は、静かな速さで道をたどるだけ
    if (ai.route.length > 1 && flat(sub, ai.route[0]) < 450) ai.route.shift();
    dive(battle, sub, true);
    steer(battle, sub, bearingTo(sub, ai.route[0]));
    speedOrder(sub, 8);
    return;
  }
  attack(battle, sub, skill);
  const cruise = Math.min(sub.spec.battery ? 8 : sub.spec.stalk ? 10 : 12, cavitationSpeed(sub) * 0.85);
  if (skill.helper && battle.goal && toGoal(battle, sub, cruise)) return;
  dive(battle, sub, ai.below);
  if (ai.clear > battle.time) { steer(battle, sub, ai.clearTo); speedOrder(sub, cruise * 1.2); return; }

  if (ai.target) {
    // 目標を聞きながら、斜めに針路をとって距離を割り出す
    const { track, far } = ai.target;
    if (track.target.tag === 'flag' && far > 2800) {   // 守り合いの戦艦は遠くからでもはっきり聞こえる。撃てる距離まで、まっすぐ寄せる
      steer(battle, sub, onWay(battle, sub, track, 60));
      speedOrder(sub, cruise);
      return;
    }
    if (!ai.leg || battle.time > ai.leg.until) ai.leg = { until: battle.time + 55 + battle.rand() * 35, side: ai.leg ? -ai.leg.side : battle.rand() < 0.5 ? 1 : -1 };
    const lean = far > 4200 ? 0.45 : far > 2200 ? 0.85 : 1.35;
    steer(battle, sub, bearingTo(sub, track) + ai.leg.side * lean);
    speedOrder(sub, sub.spec.battery ? 5 : sub.spec.stalk || 8);
    if (track.q > 0.3 && track.q < skill.aim && far < 3800 && !skill.helper && battle.time - track.lastHeld < 40 && battle.rand() < 0.012 * skill.nerve) ping(battle, sub);
    return;
  }

  // 決まり（modes.js）が行き先を決めているなら、そこへ向かい、着いたら中をゆっくり回る
  const post = battle.mode && modeGoal(battle, sub);
  if (post) {
    const spin = battle.time / 160 + sub.id;
    const at = { x: post.x + Math.sin(spin) * post.r * 0.45, z: post.z + Math.cos(spin) * post.r * 0.45 };
    steer(battle, sub, onWay(battle, sub, flat(sub, post) < post.r ? at : post, 60));
    speedOrder(sub, flat(sub, post) < post.r ? Math.min(cruise, 7) : battle.time < 400 ? Math.min(cruise * 1.35, cavitationSpeed(sub) * 0.97) : cruise);
    return;
  }

  // 管制海域が取られそうなら、そこへ向かう
  const { zone } = battle;
  const urgent = zone.points[1 - sub.team] > 5 + 20 * battle.share || battle.time > 900;
  let goal = ai.route[0];
  if (goal && flat(sub, goal) < 450) {
    ai.wait = (ai.wait || 0) + 1.5;
    if (ai.wait > (ai.route.length > 1 ? 20 : ai.patience)) { ai.route.shift(); ai.wait = 0; }
    speedOrder(sub, 3);
    if (!urgent) { steer(battle, sub, bearingTo(sub, { x: goal.x * 0.4, z: -goal.z })); return; }
  }
  if (urgent || !goal) {
    const spin = battle.time / 160 + sub.id;
    goal = { x: zone.x + Math.sin(spin) * 420, z: zone.z + Math.cos(spin) * 420 };
  }
  steer(battle, sub, bearingTo(sub, goal));
  speedOrder(sub, battle.time < 260 ? Math.min(cruise * 1.35, cavitationSpeed(sub) * 0.97) : cruise);
}
