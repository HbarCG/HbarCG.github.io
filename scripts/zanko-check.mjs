// 残光航路の、お金まわりの釣り合いを確かめる。画面は使わず、計算だけを早送りする。
// 使い方：node scripts/zanko-check.mjs
import { GOODS, MARKETS, SYSTEMS, HULLS, MODULES, hops } from '../apps/zanko/data.js';
import * as S from '../apps/zanko/state.js';

const PORTS = ['halba', 'kantera', 'mizuho', 'ordona', 'kurose'];
let bad = 0;
const check = (ok, text) => { if (!ok) { bad += 1; console.log(`× ${text}`); } };

// 1. 自分で運ぶ：いちばん得な荷だけを選び続けたときの、1分あたりの稼ぎ（1区間は約55秒とみる）
console.log('■ 自分で運ぶ（最良の荷を選び続けたとき）');
for (const hull of ['kasasagi', 'oozuno', 'kurogane']) {
  const s = S.newGame(); s.ships[0].hull = hull; s.money = hull === 'kasasagi' ? 1200 : 20000; s.visited = PORTS;
  const start = s.money; let here = 'halba', time = 0;
  while (time < 1200) {
    let best = null;
    for (const to of PORTS) for (const g of Object.keys(GOODS)) {
      if (to === here || GOODS[g].banned || !MARKETS[here][g] || !MARKETS[to][g]) continue;
      let n = S.cargoRoom(s); while (n > 0 && S.bill(s, here, g, n) > s.money) n -= 1;
      if (n < 1) continue;
      const gain = S.bill(s, to, g, n, true) - S.bill(s, here, g, n) - hops(here, to) * 30;
      if (!best || gain > best.gain) best = { gain, to, g, n };
    }
    if (best && best.gain > 0) S.buyGoods(s, here, best.g, best.n); else best = { to: 'mizuho' };
    s.money -= 30 * hops(here, best.to); here = best.to; time += 55; S.tick(s, 55);
    for (const [g, n] of Object.entries(s.cargo)) S.sellGoods(s, here, g, n);
  }
  const rate = (s.money - start) / 20;
  console.log(`  ${HULLS[hull].name.padEnd(6, '　')} 20分で ${start} → ${s.money}（毎分 ${Math.round(rate)}）`);
  check(rate > 60 && rate < 9000, `${hull} の交易の稼ぎが極端`);
}

// 2. 人にまかせる：同じ船・同じ20分
console.log('■ 乗り手にまかせた交易');
for (const [hull, pilot] of [['kasasagi', 'kei'], ['oozuno', 'kujuku'], ['oozuno', 'miro'], ['oozuno', 'orga']]) {
  let sum = 0;
  for (let k = 0; k < 6; k += 1) {
    const s = S.newGame(); s.money = 20000; s.visited = PORTS; s.pilots[pilot] = { xp: 0 };
    const ship = S.makeShip(2, hull); ship.pilot = pilot; ship.role = 'trade'; s.ships.push(ship);
    for (let t = 0; t < 1200; t += 1) S.tick(s, 1);
    sum += s.stats.fleet;
    check(Number.isFinite(s.money) && s.money >= 0, 'お金が壊れた');
  }
  console.log(`  ${HULLS[hull].name.padEnd(6, '　')}＋${pilot.padEnd(7)} 毎分 ${Math.round(sum / 6 / 20)}`);
  check(sum > 0, `${pilot} にまかせると損をする`);
}

// 3. 揺籃：補給の船だけで、最後の航海に必要な段まで育つか
console.log('■ 揺籃（補給の船1隻と、じゅうぶんなお金で）');
{
  const s = S.newGame(); s.money = 400000; s.visited = [...PORTS, 'yuran']; S.openBase(s); s.pilots.miro = { xp: 0 };
  const ship = S.makeShip(2, 'oozuno'); ship.pilot = 'miro'; ship.role = 'supply'; s.ships.push(ship);
  const plan = ['reactor', 'farm', 'housing', 'guns', 'farm', 'housing', 'reactor', 'port', 'farm', 'housing']; let t = 0, at = 0; const spent = s.money;
  while (at < plan.length && t < 20000) { s.base.goal = plan[at]; if (S.startBuild(s, plan[at])) at += 1; S.tick(s, 1); t += 1; }
  while (s.base.build) { S.tick(s, 1); t += 1; }
  console.log(`  ${Math.round(t / 60)}分で ${Object.entries(s.base.mods).filter(([, n]) => n).map(([id, n]) => `${MODULES[id].name}${n}`).join('・')}（使ったお金 ${spent - s.money}、住人 ${Math.round(s.base.pop)}）`);
  check(s.base.mods.housing >= 3 && s.base.mods.farm >= 3, '揺籃が必要な段まで育たない'); check(t < 6000, '揺籃が育つのに時間がかかりすぎる');
}

// 4. 依頼：はじめのうちから、受けられるものがあるか
for (let k = 0; k < 200; k += 1) { const s = S.newGame(); for (const id of PORTS) { const list = S.board(s, id); check(list.some((j) => j.kind === 'bounty' && j.level <= 2), `${id} に初心者むけの賞金首がない`); check(list.every((j) => SYSTEMS[j.system] && j.pay > 0), '依頼が壊れている'); } }
console.log(bad ? `問題が ${bad} 件` : '問題はありません');
process.exit(bad ? 1 : 0);
