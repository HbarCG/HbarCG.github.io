// 無音潜航：水上艦の艦長。輸送船・戦艦・空母は決められた航路を進み、護衛の軍艦は潜水艦を捜して攻める。
// 潜水艦の本当の位置は見ない。自分のソナーと見張りがとらえた目標（tracks）だけで動く。
import { captainOf } from './data.js';
import { clamp, wrap, bearingTo, flat, fire, ping, dropDecoy, dropCharges, readyTubes } from './engine.js';
import { steer, onWay } from './ai.js';

const knots = (ship, v) => { ship.order = clamp(v / ship.spec.vmax, 0, 1); };
const go = (battle, ship, to, v) => { steer(battle, ship, onWay(battle, ship, to, 26), 26); knots(ship, v); };

function dodge(battle, ship, skill) {
  let danger = null;
  for (const { torpedo, since } of ship.threats.values()) {
    const far = flat(ship, torpedo);
    if (battle.time - since > skill.react + ship.spec.length / 25 && far < 3000 && (!danger || far < danger.far)) danger = { torpedo, far };
  }
  if (!danger) return false;
  // 魚雷に艦尾を向けて走り、囮を曳く
  const from = bearingTo(ship, danger.torpedo);
  steer(battle, ship, wrap(from + Math.PI + (wrap(ship.heading - from) > 0 ? -0.35 : 0.35)), 26);
  knots(ship, ship.spec.vmax);
  if (danger.far < 1100 && battle.rand() < skill.decoy * 0.4) dropDecoy(battle, ship);
  return true;
}

function hunt(battle, ship, skill) {
  const { ai } = ship;
  const best = [...ship.tracks.values()].filter((track) => track.q > 0.22).sort((a, b) => b.q - a.q || flat(ship, a) - flat(ship, b))[0];
  const datum = battle.datum && battle.time - battle.datum.time < 300 && flat(ship, battle.datum) < 5200 ? battle.datum : null;
  const mark = best || datum;
  if (!mark) return false;
  if (ai.home && flat(ship, ai.home) > ai.leash) return false;   // 持ち場から離れすぎない
  const far = flat(ship, mark);
  // 走っては止まって聞く：遠いうちは速く、近づいたら足をゆるめて探信する
  go(battle, ship, mark, far > 1500 ? 21 : 11);
  if (battle.time - ship.pingAt > 34 - skill.nerve * 10 && far < 2600) ping(battle, ship);
  if (!best) { if (datum && far < 250) battle.datum = null; return true; }
  const running = battle.torpedoes.some((one) => one.owner === ship);
  // 位置をつかんでから、狙いを定めるまでに間がある
  ai.sure = best.q > skill.aim - 0.08 ? ai.sure || battle.time : 0;
  if (ai.sure && battle.time - ai.sure > 34 - skill.nerve * 18 && far > 450 && far < 3400 && readyTubes(ship) && !running && battle.time > (ai.fireAt || 0) && battle.rand() < skill.nerve * 0.7) { fire(battle, ship, 'light', best); ai.fireAt = battle.time + 85 - skill.nerve * 25; }
  if (best.q > 0.5 && far < 130 && battle.time > (ai.dropAt || 0) && dropCharges(battle, ship, best.depth)) ai.dropAt = battle.time + 70 - skill.nerve * 20;
  if (far < 130) { ai.pass = battle.time + 22; }
  if (ai.pass > battle.time) { ship.course = ship.heading; knots(ship, 16); }   // 落としたら、まっすぐ抜けて離れる
  return true;
}

export function thinkShip(battle, ship, dt, stage) {
  const { ai } = ship;
  ai.think = (ai.think ?? battle.rand()) - dt;
  if (ai.think > 0) return;
  ai.think = 1.2;
  const skill = captainOf(stage);
  if (ai.moored) { knots(ship, 0); return; }        // 港に泊まっている船
  if (dodge(battle, ship, skill)) return;
  if (ship.spec.charges && hunt(battle, ship, skill)) return;

  // 護衛：守る船の斜め前などの位置を保つ
  if (ai.lead && !ai.lead.dead) {
    const { lead, post } = ai;
    const c = Math.cos(lead.heading); const s = Math.sin(lead.heading);
    const spot = { x: lead.x + s * post[1] + c * post[0], z: lead.z - c * post[1] + s * post[0] };
    const behind = (spot.x - ship.x) * s - (spot.z - ship.z) * c;
    go(battle, ship, { x: spot.x + s * 700, z: spot.z - c * 700 }, clamp(lead.speed + behind * 0.02, 5, 26));
    if (ai.sweep && battle.time - ship.pingAt > ai.sweep) ping(battle, ship);
    return;
  }
  // 航路。loop なら回りつづけ、そうでなければ最後の地点で海域から去る
  const point = ai.route && ai.route[ai.at || 0];
  if (!point) { knots(ship, 6); if (!ai.route) ship.course = wrap(ship.heading + 0.05); return; }
  // 危険を知った船団は、ジグザグに走る
  const zigzag = battle.datum ? Math.sin(battle.time / 45 + ship.id) * 0.5 : 0;
  steer(battle, ship, onWay(battle, ship, point, 26) + zigzag, 26);
  knots(ship, ai.pace * (battle.datum && !ship.spec.charges ? 1.25 : 1));
  if (ai.sweep && battle.time - ship.pingAt > ai.sweep) ping(battle, ship);
  if (flat(ship, point) < 320) {
    ai.at = (ai.at || 0) + 1;
    if (ai.at >= ai.route.length) { if (ai.loop) ai.at = 0; else ship.gone = true; }
  }
}
