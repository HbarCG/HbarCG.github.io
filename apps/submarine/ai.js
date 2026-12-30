// 無音潜航：ほかの艦の艦長（味方も敵も同じ考え方）。
// 本当の位置は見ない。自分の艦が聞き取った目標（tracks）と魚雷の音（threats）だけで判断する。
import { RULES, ALLY_STAGE, captainOf } from './data.js';
import { clamp, wrap, bearingTo, flat, cavitationSpeed, fire, dropDecoy, ping, readyTubes, maxSpeed } from './engine.js';

const toward = (sub, angle, far) => ({ x: sub.x + Math.sin(angle) * far, z: sub.z - Math.cos(angle) * far });

// 行きたい方角に近く、海底にぶつからない針路をえらぶ
function steer(battle, sub, want) {
  let best = want;
  let bestCost = 1e9;
  for (const off of [0, 0.35, -0.35, 0.75, -0.75, 1.2, -1.2, 1.8, -1.8, 2.6]) {
    const angle = want + off;
    let cost = Math.abs(off) * 40 + Math.abs(wrap(angle - sub.heading)) * 6;
    for (const far of [200, 450, 800, 1200]) {
      const p = toward(sub, angle, far);
      const floor = battle.ocean.floor(p.x, p.z);
      if (floor < 75) cost += (75 - floor) * (far < 500 ? 6 : 2.5);
      const out = Math.max(Math.abs(p.x), Math.abs(p.z)) - RULES.half;
      if (out > 0) cost += out * 0.4;
    }
    if (cost < bestCost) { bestCost = cost; best = angle; }
  }
  sub.course = wrap(best);
}

function plan(battle, sub) {
  // 出撃時の役割：偵察・主力・待ち伏せで、進む道すじを変える
  const { ai } = sub;
  const side = sub.team === 0 ? 1 : -1;
  const lane = clamp(sub.x * 0.9 + (battle.rand() - 0.5) * 1400, -3000, 3000);
  const { role } = sub.spec;
  const scout = role === '快速' || role === '軽';
  const ambush = role === '待ち伏せ';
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
  sub.orderDepth = clamp(below ? layer + 60 + sub.id * 5 : layer - 45 - sub.id * 2, 35, sub.spec.test * 0.92);
}

function evade(battle, sub, skill, threat) {
  const { torpedo } = threat;
  const { ai } = sub;
  const far = flat(sub, torpedo);
  const from = bearingTo(sub, torpedo);
  sub.silent = false;
  // 魚雷を真横よりやや後ろに置いて、全速で離れる
  if (!ai.dodge || ai.dodge.id !== torpedo.id) {
    const left = Math.abs(wrap(from - 1.95 - sub.heading));
    const right = Math.abs(wrap(from + 1.95 - sub.heading));
    ai.dodge = { id: torpedo.id, turn: left < right ? -1.95 : 1.95 };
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
  let best = null;
  for (const track of sub.tracks.values()) {
    const far = flat(sub, track);
    if (track.q < 0.4 || far > 7000) continue;
    const running = battle.torpedoes.filter((one) => one.team === sub.team && one.targetId === track.id).length;
    const score = (track === ai.focus ? 2 : 0) + track.q * 3 - far / 2600 - running * 0.9;
    if (!best || score > best.score) best = { track, far, running, score };
  }
  ai.target = best;
  if (skill.helper || !best || !readyTubes(sub) || battle.time < ai.fireAt || sub.surfaced) return;
  const { track, far, running } = best;
  const sure = track.q >= skill.aim || (far < 1700 && track.q > 0.45) || (battle.time - (sub.pinged || -99) < 20 && track.q > 0.5);
  if (!sure || running >= 2 || far < 350) return;
  if (battle.rand() > skill.nerve) return;
  const straight = far < 2600 && track.q > 0.86 && sub.shkval > 0;
  const kind = straight ? 'shkval' : far > 3000 && Math.hypot(track.vx, track.vz) < 6 ? 'quiet' : 'fast';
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
    steer(battle, sub, bearingTo(sub, target));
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

  attack(battle, sub, skill);
  const cruise = Math.min(sub.spec.battery ? 8 : 12, cavitationSpeed(sub) * 0.85);
  dive(battle, sub, ai.below);
  if (ai.clear > battle.time) { steer(battle, sub, ai.clearTo); speedOrder(sub, cruise * 1.2); return; }

  if (ai.target) {
    // 目標を聞きながら、斜めに針路をとって距離を割り出す
    const { track, far } = ai.target;
    if (!ai.leg || battle.time > ai.leg.until) ai.leg = { until: battle.time + 55 + battle.rand() * 35, side: ai.leg ? -ai.leg.side : battle.rand() < 0.5 ? 1 : -1 };
    const lean = far > 4200 ? 0.45 : far > 2200 ? 0.85 : 1.35;
    steer(battle, sub, bearingTo(sub, track) + ai.leg.side * lean);
    speedOrder(sub, sub.spec.battery ? 5 : 8);
    if (track.q > 0.3 && track.q < skill.aim && far < 3800 && !skill.helper && battle.time - track.lastHeld < 40 && battle.rand() < 0.012 * skill.nerve) ping(battle, sub);
    return;
  }

  // 管制海域が取られそうなら、そこへ向かう
  const { zone } = battle;
  const urgent = zone.points[1 - sub.team] > 25 || battle.time > 900;
  let goal = ai.route[0];
  if (goal && flat(sub, goal) < 450) {
    ai.wait = (ai.wait || 0) + 1.5;
    if (ai.wait > (ai.route.length > 1 ? 20 : ai.patience)) { ai.route.shift(); ai.wait = 0; }
    speedOrder(sub, 3);
    if (!urgent) { steer(battle, sub, bearingTo(sub, { x: goal.x * 0.4, z: -goal.z })); return; }
  }
  if (urgent || !goal) {
    const spin = battle.time / 160 + sub.id;
    goal = { x: Math.sin(spin) * 420, z: Math.cos(spin) * 420 };
  }
  steer(battle, sub, bearingTo(sub, goal));
  speedOrder(sub, battle.time < 260 ? Math.min(cruise * 1.35, cavitationSpeed(sub) * 0.97) : cruise);
}
