// AFTERGLOW：宇宙で星人と出会ったときのこと。襲う・荷を奪う・守ってもらう・星人どうしの争い。
// 好感の計算は state.js、数値は peoples.js の BOND と DEEDS。
import { GOODS, MARKETS, PEOPLES, BOND, DEEDS } from './data.js';
import * as S from './state.js';
import * as T from './talk.js';
import { cue } from './audio.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const says = (id, key) => T.comm(null, PEOPLES[id][key], null, { name: PEOPLES[id].name, face: PEOPLES[id].face });
let game, aid = null, patrol = null, helpers = [], plea = null, quiet = 0, taught = false;

// game は { s, world, mission, pay }
export function setup(g) { game = g; }

// 好感を動かし、敵味方をあわせて、知らせる
export function bond(id, by, options) {
  const { s, world } = game, was = S.bondOf(s, id), d = S.changeBond(s, id, by, options), now = S.bondOf(s, id); world.sideUp();
  if (Math.abs(d) >= 1) T.toast(`${PEOPLES[id].en}　${d > 0 ? '+' : '−'}${Math.round(Math.abs(d))}`, d > 0 ? 'good' : 'bad');
  for (const [name, at] of [['FRIEND', BOND.friend], ['ALLY', BOND.ally]]) if (was < at && now >= at) T.toast(`${PEOPLES[id].en}　${name}`, 'good');
  if (was > BOND.attack && now <= BOND.attack) T.toast(`${PEOPLES[id].en}　HOSTILE`, 'bad'); if (was <= BOND.attack && now > BOND.attack) T.toast(`${PEOPLES[id].en}と休戦`, 'good');
}

// 星系に入ったとき
export function enter() {
  aid = patrol = plea = null; helpers = []; quiet = 0;
  const { s, world } = game, id = world.system.people; if (!id) return;
  const first = !s.met.includes(id); if (first) s.met.push(id);
  if (first || S.isHostile(s, id) || S.isFriend(s, id)) setTimeout(() => { if (game.world.system.people === id && !game.mission && !s.place.docked) says(id, S.bondOf(s, id) <= BOND.cold ? 'cold' : 'hail'); }, first ? 2200 : 3200);
}

// ── 襲う

// こちらから襲える相手か
export const canProvoke = (c) => Boolean(c?.people) && !c.dead && !c.safe && !game.mission && !game.world.foe('you', c.side);
export function provoke(c) {
  const { world } = game, id = c.people; if (!canProvoke(c)) return;
  world.angry.add(id); bond(id, DEEDS.provoke, { ripple: true }); cue('alarm'); says(id, 'rob'); world.target = c; for (const h of helpers) if (h.people === id) h.helper = false;
  if (world.system.people === id) patrol = { id, t: 9 };
}
// 積んでいる荷。その星人の特産と、港の産物
function hold(id, share) {
  const port = PEOPLES[id].home, own = Object.keys(GOODS).find((g) => GOODS[g].by === id), other = pick(Object.keys(MARKETS[port]).filter((g) => MARKETS[port][g] < 1 && g !== own && !GOODS[g].banned));
  return [[own, 1 + Math.round((2 + Math.random() * 3) * share)], [other, 1 + Math.round((4 + Math.random() * 6) * share)]];
}
const drop = (c, share) => { for (const [good, n] of hold(c.people, share)) for (let left = n; left > 0; left -= 3) game.world.crate(c.pos.clone().add({ x: Math.random() * 24 - 12, y: Math.random() * 16 - 8, z: Math.random() * 24 - 12 }), { good, n: Math.min(3, left) }); };
// 荷を捨てて逃げる
export function spill(c) { drop(c, 1); says(c.people, 'spill'); bond(c.people, DEEDS.rob, { ripple: true }); game.world.retreat(c); if (game.world.target === c) game.world.target = null; }
// 星人の船が落ちた。mine は、こちらが落としたとき
export function sunk(c, mine) {
  if (!mine || !c.people) return;
  if (c.meek) { if (!c.spilled) drop(c, 0.8); bond(c.people, DEEDS.sink, { ripple: true }); return; }
  if (Math.random() < 0.5) drop(c, 0);
  // 向こうから襲ってきたのなら、うらみは小さい。強さを重んじるヴラスクは、かえって認める
  if (c.hunter) { bond(c.people, c.people === 'vras' ? 2 : -1); for (const o of S.foesOf(c.people)) S.changeBond(game.s, o, DEEDS.foe * DEEDS.ripple); } else bond(c.people, DEEDS.guard, { ripple: true });
}

// ── 道すがらの出来事。ここで片づいたら true を返す

export function encounter(level) {
  const { s, world } = game, id = world.system.people; if (!id) return false;
  const p = world.player, x = Math.random();
  if (world.foe('you', id)) {
    if (x > 0.7) return false;
    for (const c of world.pack(S.bondOf(s, id) < -70 ? 3 : 2, { level, kinds: [`${id}F`] })) c.hunter = true;
    says(id, 'cold'); cue('alarm'); help(id); return true;
  }
  const foe = pick(S.foesOf(id)); if (x > 0.38 || !foe) return false;
  // 敵の星人が、貨物船を襲っている。味方するか、見すごすか、いっしょに奪うか
  const ship = world.spawn(`${id}H`, { at: p.pos.clone().addScaledVector(p.fwd, 1250).add({ x: 180, y: 50, z: 0 }), ai: 'travel', level: level + 1 }); ship.course = world.station.pos.clone();
  const raiders = world.pack(2, { at: ship.pos.clone().add({ x: 170, y: 40, z: 120 }), level, kinds: [`${foe}F`] }); raiders.forEach((c) => { c.goalFixed = ship; });
  plea = { id, ship, raiders, mine: 0 }; says(id, 'plea'); if (!taught) { taught = true; setTimeout(() => T.toast(`${PEOPLES[foe].en}の船を選んで ATTACK`), 3800); } return true;
}
// 襲われたとき、親しい星人を呼ぶ。その星の主か、ALLY の星人が来る
export function help(side) {
  const { s, world } = game, here = world.system.people, allies = Object.keys(PEOPLES).filter((id) => S.bondOf(s, id) >= BOND.ally && id !== side);
  const id = here && here !== side && S.isFriend(s, here) ? here : allies.length && Math.random() < 0.6 ? pick(allies) : null;
  if (id && !world.angry.has(id)) aid = { id, side, t: 4.5 };
}

export function step(dt) {
  const { s, world, mission } = game, p = world.player; if (mission || !p || p.dead) { aid = patrol = null; return; }
  const come = (o, n) => world.pack(n, { at: p.pos.clone().addScaledVector(p.fwd, -260).add({ x: 420, y: 160, z: 0 }), level: Math.max(3, world.system.level + 1), kinds: [`${o.id}F`] });
  if (aid && (aid.t -= dt) <= 0) {
    if (world.hostiles(2600).length) { world.war(aid.id, aid.side); helpers.push(...come(aid, S.bondOf(s, aid.id) >= BOND.ally ? 3 : 2)); helpers.forEach((c) => { c.helper = true; }); says(aid.id, 'help'); cue('ring'); }
    aid = null;
  }
  if (patrol && (patrol.t -= dt) <= 0) { come(patrol, 2); cue('alarm'); patrol = null; }
  // 片づいたら、帰っていく
  helpers = helpers.filter((c) => !c.dead && c.helper);
  if (helpers.length) { quiet = world.hostiles(2600).length ? 0 : quiet + dt; if (quiet > 5) { helpers.forEach((c) => world.retreat(c)); helpers = []; quiet = 0; } }
  if (plea) {
    const { id, ship, raiders } = plea;
    if (ship.dead || ship.spilled) plea = null;
    else if (raiders.every((c) => c.dead)) { if (raiders.some((c) => c.by?.isPlayer || c.by?.mate)) { says(id, 'thanks'); bond(id, DEEDS.rescue); game.pay(300 + world.system.level * 250); } plea = null; }
  }
}
