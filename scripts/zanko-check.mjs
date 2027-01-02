// AFTERGLOW（残光航路）の、お金まわりの釣り合いを確かめる。画面は使わず、計算だけを早送りする。
// 使い方：node scripts/zanko-check.mjs
import { GOODS, MARKETS, SYSTEMS, HULLS, MAKERS, LINES, GEAR, SLOTS, MODULES, SHARES, QUIRKS, PEOPLES, BOND, PILOTS, CRAFT, CLUSTERS, PERKS, gearOf, hops } from '../apps/zanko/data.js';
import * as S from '../apps/zanko/state.js';
import * as F from '../apps/zanko/finds.js';
import * as G from '../apps/zanko/growth.js';
import * as R from '../apps/zanko/trust.js';
import { WORLD_PORTS } from '../apps/zanko/ports.js';
import { SONGS, needs } from '../apps/zanko/score.js';
import { CUES, INSTRUMENTS, DRUMS } from '../apps/zanko/timbre.js';
import { stamped, page } from './zanko-version.mjs';
import { readFileSync } from 'node:fs';

const PORTS = ['halba', 'kantera', 'mizuho', 'ordona', 'kurose'];
let bad = 0;
const check = (ok, text) => { if (!ok) { bad += 1; console.log(`× ${text}`); } };

// どの造船所からも信頼され、どの星人とも親しい記録にする
const trusted = (s) => { for (const id of Object.keys(MAKERS)) s.trust[id] = 100; for (const id of Object.keys(PEOPLES)) s.rel[id] = 100; };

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

// 1b. 往復と三角：同じ2港を行き来するより、3港を回るほうがもうかるか（荷は、いちばん得なものから詰める）
console.log('■ 往復と三角貿易（毎分のもうけ）');
{
  const legal = (from, to) => Object.keys(MARKETS[from]).filter((g) => MARKETS[to][g] && !GOODS[g].banned);
  const run = (hull, money, route, bonus = true) => {
    const s = S.newGame(); s.ships[0].hull = hull; s.money = money; let time = 0;
    for (let k = 0; time < 1200; k += 1) {
      const here = route[k % route.length], to = route[(k + 1) % route.length], chunk = Math.max(1, Math.ceil(S.cargoRoom(s) / 12));
      while (S.cargoRoom(s) > 0) {
        const n = Math.min(chunk, S.cargoRoom(s)), gain = (g) => S.bill(s, to, g, (s.cargo[g] || 0) + n, true) - S.bill(s, to, g, s.cargo[g] || 0, true) - S.bill(s, here, g, n);
        const best = legal(here, to).filter((g) => S.bill(s, here, g, n) <= s.money - 60).sort((a, b) => gain(b) - gain(a))[0]; if (!best || gain(best) <= 0) break; S.buyGoods(s, here, best, n);
      }
      s.money -= 30 * hops(here, to); time += 55; S.tick(s, 55); if (!bonus) s.loop = [];
      for (const [g, n] of Object.entries(s.cargo)) S.sellGoods(s, to, g, n);
    }
    return (s.money - money) / 20;
  };
  const pairs = [], rings = []; for (const a of PORTS) for (const b of PORTS) { if (a < b) pairs.push([a, b]); for (const c of PORTS) if (a < b && a < c && b !== c) rings.push([a, b, c]); }
  const name = (route) => route.map((id) => SYSTEMS[id].en).join('→');
  for (const [hull, money] of [['kasasagi', 1200], ['oozuno', 20000], ['kurogane', 60000]]) {
    const rank = (list) => list.map((r) => [run(hull, money, r), r]).sort((a, b) => b[0] - a[0]), two = rank(pairs), three = rank(rings), bare = run(hull, money, three[0][1], false);
    console.log(`  ${HULLS[hull].en.padEnd(8)} 往復 ${Math.round(two[0][0])}（${name(two[0][1])}）　三角 ${three.slice(0, 3).map(([v, r]) => `${Math.round(v)}（${name(r)}）`).join('・')}　上乗せなしなら ${Math.round(bare)}`);
    check(three[0][0] > two[0][0] * 1.2, `${hull}：三角貿易が、往復より2割以上もうからない`); check(three[1][0] > two[0][0], `${hull}：もうかる三角が、ひとつしかない`); check(three[0][0] < two[0][0] * 2.2, `${hull}：三角貿易がもうかりすぎる`);
  }
}

// 1c. 回り航路の上乗せ・積荷の狙われやすさ・装備の付け替え
{
  const s = S.newGame(); s.money = 1e6; const sell = (at) => { S.addCargo(s, 'food', 2); s.paid = { food: 2 }; return S.sellGoods(s, at, 'food', 2).bonus; };
  check([sell('halba'), sell('mizuho')].every((b) => b === 0) && sell('ordona') > 0 && sell('halba') > 0, '3港めから、上乗せがつかない'); check(S.loopRate(s, 'ordona') === 0, '往復しても、上乗せが切れない');
  for (const at of ['mizuho', 'ordona', 'halba', 'mizuho', 'ordona', 'halba', 'mizuho', 'ordona', 'halba']) sell(at); check(S.loopRate(s, 'mizuho') <= 0.1, '上乗せが上限をこえる');
  s.cargo = {}; const heats = [[{}, 0], [{ food: 14 }, 0], [{ wine: 14 }], [{ medicine: 120 }], [{ medicine: 420 }]].map(([cargo]) => { s.cargo = cargo; return S.heat(s); });
  check(heats[0] === 0 && heats[1] === 0 && heats.every((h, i) => !i || h >= heats[i - 1]) && heats[2] > 0.1 && heats[4] > 0.9, '積荷の値うちと、狙われやすさが合わない'); console.log(`  狙われやすさ　食料14個 ${heats[1].toFixed(2)}・果実酒14個 ${heats[2].toFixed(2)}・医薬品120個 ${heats[3].toFixed(2)}・医薬品420個 ${heats[4].toFixed(2)}`);
  s.cargo = {}; const mine = S.activeShip(s), other = S.makeShip(9, 'oozuno'); s.ships.push(other); Object.assign(other.fit, { gun: 'pulse3', plate: 'plate2' }); const count = () => JSON.stringify([...s.stash, ...s.ships.flatMap((o) => Object.values(o.fit))].filter(Boolean).sort()), before = count();
  check(S.moveGear(s, mine, other, 'gun') && mine.fit.gun === 'pulse3' && other.fit.gun === 'pulse1', '主砲を付け替えられない'); check(S.moveGear(s, mine, other, 'plate') && mine.fit.plate === 'plate2' && !other.fit.plate, '装甲を移せない');
  check(S.fitGear(s, mine, null, 'plate') && s.stash.includes('plate2') && !mine.fit.plate, '装甲を外せない'); check(!S.moveGear(s, mine, other, 'plate') && count() === before, '付け替えで、装備が増えるか減るかする');
}

// 1d. 星人：目録に抜けがないか、仲の計算、仲による値段のちがい
console.log('■ 星人（毎分のもうけ。行き先を自分で選びつづけたとき）');
{
  const alien = Object.keys(SYSTEMS).filter((id) => SYSTEMS[id].people), own = (id) => Object.keys(GOODS).find((g) => GOODS[g].by === id);
  for (const [id, p] of Object.entries(PEOPLES)) {
    check(SYSTEMS[p.home]?.people === id && MAKERS[id]?.at === p.home && own(id) && CRAFT[`${id}F`] && CRAFT[`${id}H`] && HULLS[`${id}F`] && HULLS[`${id}H`], `${id} の目録に抜けがある`); check(['hail', 'cold', 'help', 'rob', 'spill', 'plea', 'thanks'].every((k) => p[k]), `${id} のせりふに抜けがある`);
    check(S.friendsOf(id).length && S.foesOf(id).length && !S.friendsOf(id).some((o) => S.foesOf(id).includes(o)), `${id} に仲間か敵がいない`); check(S.foesOf(id).every((o) => S.foesOf(o).includes(id)) && S.friendsOf(id).every((o) => S.friendsOf(o).includes(id)), `${id} の仲が片思い`);
    check(S.foesOf(id).every((o) => alien.some((at) => SYSTEMS[at].people === o && MARKETS[at][own(id)] >= 1.4)), `${id} の産物が、敵の星で高く売れない`);
  }
  for (const id of alien) { const sys = SYSTEMS[id]; check(MARKETS[id] && SHARES[id] && sys.links.every((to) => SYSTEMS[to].links.includes(id)), `${id} の目録に抜けがある`); check(Object.keys(MARKETS[id]).every((g) => GOODS[g]), `${id} に、ない荷がある`); }
  // 星図は、となりの星へ行くたびに広がり、全部の星人の星へ着ける
  { const s = S.newGame(); for (let k = 0; k < 20; k += 1) { S.reveal(s); s.visited = [...s.open]; } check(alien.every((id) => s.open.includes(id)) && !s.open.includes('mimi') && !s.open.includes('yuran'), '行けない星人の星がある'); }
  // 好感：動く範囲、仲間と敵への伝わり方、贈り物の上限、前の版の記録
  { const s = S.newGame(); s.money = 1e7; const was = { ...s.rel }; S.changeBond(s, 'selk', -10, { ripple: true }); check(s.rel.selk === was.selk - 10 && s.rel.fiol < was.fiol && s.rel.vras > was.vras, '仲間と敵に、正しく伝わらない');
    S.changeBond(s, 'golm', 999); check(s.rel.golm === 100, '好感が100をこえる'); let n = 0; while (S.giveGift(s, 'vras')) n += 1; check(s.rel.vras === BOND.easy && n > 5 && n < 20, '贈り物で上がる幅がおかしい'); check(!S.hireBlock(s, 'szarr') && S.hireBlock(S.newGame(), 'szarr') && S.hullBlock(S.newGame(), 'vrasF') && (s.license = 1e5) && !S.hullBlock(s, 'vrasF'), '親しさの条件がきかない');
    check(Object.values(PILOTS).every((p) => !p.at || SYSTEMS[p.at]), '乗り手のいる港がない'); }
  // 同じ港で買ってすぐ売っても、もうからない（どんな仲でも）
  for (const rel of [-100, -40, 0, 50, 100]) { const s = S.newGame(); for (const id of Object.keys(PEOPLES)) s.rel[id] = rel; for (const id of alien) for (const g of Object.keys(MARKETS[id])) { const q = S.quote(s, id, g); check(q.sell <= q.buy, `${id} の ${g} が、買ってすぐ売るともうかる`); } for (const id of alien) check(F.stockOf(s, id).hulls.every((o) => o.price > HULLS[o.hull].price * 0.5), `${id} の船が、買ってすぐ売るともうかる`); }
  const trip = (hull, money, ports, rel) => {
    const s = S.newGame(); s.ships[0].hull = hull; s.money = money; let here = ports[0], time = 0; const been = {};
    while (time < 1200) {
      for (const id of Object.keys(PEOPLES)) s.rel[id] = rel; let best = null; const room = S.cargoRoom(s), chunk = Math.max(1, Math.ceil(room / 8));
      for (const to of ports) if (to !== here) for (const g of Object.keys(MARKETS[here])) if (MARKETS[to][g] && !GOODS[g].banned) { let n = room; while (n > 0 && S.bill(s, here, g, n) > s.money - 200) n -= chunk; if (n <= 0) continue; const gain = S.bill(s, to, g, n, true) - S.bill(s, here, g, n) - 30 * hops(here, to); if (!best || gain > best.gain) best = { to, g, n, gain }; }
      if (!best || best.gain <= 0) { best = { to: ports[(ports.indexOf(here) + 1) % ports.length] }; } else S.buyGoods(s, here, best.g, best.n);
      s.money -= 30 * hops(here, best.to); time += 55; S.tick(s, 55); here = best.to; been[here] = 1; if (best.g) S.sellGoods(s, here, best.g, best.n);
    }
    return [(s.money - money) / 20, Object.keys(been).length];
  };
  for (const [hull, money] of [['kasasagi', 1200], ['oozuno', 20000]]) {
    const [old] = trip(hull, money, PORTS, 0), rows = [-60, 0, 80].map((rel) => trip(hull, money, [...PORTS, ...alien], rel));
    console.log(`  ${HULLS[hull].en.padEnd(8)} 人間の港だけ ${Math.round(old)}　星人の港も：きらわれて ${Math.round(rows[0][0])}・ふつう ${Math.round(rows[1][0])}（${rows[1][1]}港）・親しくて ${Math.round(rows[2][0])}`);
    check(rows[1][0] < old * 1.9, `${hull}：星人の港がもうかりすぎる`); check(rows[2][0] > rows[0][0] * 1.1, `${hull}：親しくなっても、もうけが変わらない`);
  }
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

// 3. クレイドル：補給の船だけで、最後の航海に必要な段まで育つか
console.log('■ クレイドル（補給の船1隻と、じゅうぶんなお金で）');
{
  const s = S.newGame(); s.money = 400000; s.visited = [...PORTS, 'yuran']; S.openBase(s); s.pilots.miro = { xp: 0 };
  const ship = S.makeShip(2, 'oozuno'); ship.pilot = 'miro'; ship.role = 'supply'; s.ships.push(ship);
  const plan = ['reactor', 'farm', 'housing', 'guns', 'farm', 'housing', 'reactor', 'port', 'farm', 'housing']; let t = 0, at = 0; const spent = s.money;
  while (at < plan.length && t < 20000) { s.base.goal = plan[at]; if (S.startBuild(s, plan[at])) at += 1; S.tick(s, 1); t += 1; }
  while (s.base.build) { S.tick(s, 1); t += 1; }
  console.log(`  ${Math.round(t / 60)}分で ${Object.entries(s.base.mods).filter(([, n]) => n).map(([id, n]) => `${MODULES[id].name}${n}`).join('・')}（使ったお金 ${spent - s.money}、住人 ${Math.round(s.base.pop)}）`);
  check(s.base.mods.housing >= 3 && s.base.mods.farm >= 3, 'クレイドルが必要な段まで育たない'); check(t < 6000, 'クレイドルが育つのに時間がかかりすぎる');
}

// 4. 依頼：はじめのうちから、受けられるものがあるか
for (let k = 0; k < 200; k += 1) { const s = S.newGame(); for (const id of PORTS) { const list = S.board(s, id); check(list.some((j) => j.kind === 'bounty' && j.level <= 2), `${id} に初心者むけの賞金首がない`); check(list.every((j) => SYSTEMS[j.system] && j.pay > 0), '依頼が壊れている'); } }

// 止まらないこと：配達の荷を積んでも計算が通る。お金がない交易船の商談が、重くならない。こわれた記録でも続きから遊べる
console.log('■ 止まらないこと');
{
  let box = 0; for (let k = 0; k < 60; k += 1) { const s = S.newGame(); s.ships[0].hull = 'umiu'; for (const job of S.board(s, 'halba')) if (job.kind === 'deliver' && !S.acceptJob(s, 'halba', job.id)) { box += 1; check(S.heat(s) === 0 && S.cargoUsed(s) === job.n, '配達の荷を積むと、計算が落ちる'); } } check(box > 20, '配達の依頼を試せていない');
  // 受ける・届ける・やめるのあと、持ち主のない荷が船倉に残らない
  for (let k = 0; k < 60; k += 1) { const s = S.newGame(); s.ships[0].hull = 'umiu'; for (const job of S.board(s, 'halba')) if (job.kind === 'deliver') S.acceptJob(s, 'halba', job.id); const list = S.parcels(s); check(S.cargoUsed(s) === list.reduce((n, job) => n + job.n, 0), '船倉の荷に、画面に出ないものがある'); for (const job of list) if (k % 2) S.dropJob(s, job.id); else S.deliverJobs(s, job.system); check(S.cargoUsed(s) === 0, '配達が終わっても、荷が船倉に残る'); }
  const s = S.newGame(); s.visited = Object.keys(SYSTEMS); S.reveal(s); for (const pilot of Object.keys(PILOTS).slice(0, 3)) { const ship = S.makeShip(s.nextUid++, 'umiu'); Object.assign(ship, { pilot, role: 'trade' }); s.pilots[pilot] = { xp: 5 }; s.ships.push(ship); }
  const from = performance.now(); for (let t = 0; t < 450; t += 1) { s.money = 10; S.tick(s, 4); } const ms = performance.now() - from; console.log(`  お金のない交易船3隻の30分ぶん　${Math.round(ms)}ミリ秒`); check(ms < 6000, '留守のあいだの計算が重すぎる');
  const keep = globalThis.localStorage; let text = ''; globalThis.localStorage = { getItem: () => text, setItem() {}, removeItem() {} };
  const broken = S.newGame(); Object.assign(broken, { money: null, place: { system: 'nowhere', docked: false }, cargo: { box9: 4, food: 2, gone: 3 }, active: 99 }); broken.ships[0].hp = null; text = JSON.stringify(broken); const back = S.readSave(); globalThis.localStorage = keep;
  check(back && back.money === 0 && back.place.system === 'halba' && back.active === 1 && back.ships[0].hp === 1 && JSON.stringify(back.cargo) === '{"food":2}', 'こわれた記録を直せない');
}

// 5. 船と装備の目録：抜けがないか、系統の持ち味が数字に出ているか
console.log('■ 船の目録（同じ二型の装備を付けたとき）');
{
  const fit = { gun: 'pulse2', launcher: 'net2', shield: 'shield2', engine: 'engine2', plate: 'plate2', device: null };
  check(Object.entries(fit).every(([slot, id]) => !id || GEAR[id]?.slot === slot), '試しの装備が目録にない');
  const all = Object.entries(HULLS).map(([id, h]) => ({ id, h, st: S.shipStats({ hull: id, fit, tune: { body: 0, drive: 0, hold: 0 } }) }));
  for (const { id, h, st } of all) {
    check(MAKERS[h.maker] && LINES[h.line] && h.name && h.note, `${id} の目録に抜けがある`);
    for (const [key, v] of Object.entries(st)) if (typeof v === 'number') check(Number.isFinite(v), `${id} の ${key} が数字でない`);
  }
  for (const [id, g] of Object.entries(GEAR)) check(MAKERS[g.by] && SLOTS[g.slot] && g.name && g.tier >= 1 && g.tier <= 5 && g.price >= 0, `装備 ${id} の目録に抜けがある`);
  for (const line of Object.keys(LINES)) { const list = all.filter((o) => o.h.line === line); check(list.length, `${line} の系統に船がない`); console.log(`  ${LINES[line].name}　${list.map((o) => `${o.h.name}（${o.h.price}）船体${o.st.hull} 速${Math.round(o.st.speed)} 火力${o.st.dps} 船倉${o.st.cargo}`).join('／')}`); }
  const top = (line, key) => Math.max(...all.filter((o) => o.h.line === line).map((o) => o.st[key])), rest = (line, key) => Math.max(...all.filter((o) => o.h.line !== line).map((o) => o.st[key]));
  check(top('cargo', 'cargo') > rest('cargo', 'cargo'), '貨物船の船倉が、いちばん大きくない'); check(top('fast', 'speed') > rest('fast', 'speed'), '快速船が、いちばん速くない'); check(top('fight', 'turn') >= Math.max(...['cargo', 'gun', 'carrier', 'escort', 'mine'].map((l) => top(l, 'turn'))), '迎撃機の旋回がにぶい');
  const first = all.find((o) => o.id === 'kasasagi'); check(all.every((o) => o === first || o.h.price >= first.h.price), 'はじめの船より安い船がある');
}

// 6. 探す：店の入荷と宇宙の信号を、長い時間ぶん引いてみる
console.log('■ 店の入荷（200回ぶん）');
{
  const sound = (id) => { const g = gearOf(id); return g && g.price > 0 && Object.values(g).every((v) => typeof v !== 'number' || Number.isFinite(v)); };
  const s = S.newGame(); s.seed = 12345; s.license = 1e5; s.visited = [...PORTS, 'yuran']; s.story.ch = 5; S.openBase(s); s.base.mods.lab = 4; trusted(s); const unique = (id) => GEAR[id]?.unique;
  for (const place of Object.keys(SYSTEMS).filter((id) => id !== 'mimi')) {
    const by = {}; let gears = 0, ships = 0, fancy = 0;
    for (let k = 0; k < 200; k += 1) {
      s.clock = k * F.RESTOCK + 5; const stock = F.stockOf(s, place);
      check(JSON.stringify(stock) === JSON.stringify(F.stockOf(s, place)), `${place} の品ぞろえが、開くたびに変わる`);
      check(stock.hulls.length >= 2 && (place === 'yuran' || stock.hulls.some((h) => h.price <= 50000)), `${place} に買える船がほとんどない`);
      for (const o of stock.gear) { gears += 1; const g = gearOf(o.id); by[g.by] = (by[g.by] || 0) + 1; if (g.grade) fancy += 1; check(sound(o.id) && o.price > 0 && !unique(o.id), `${place} の入荷 ${o.id} がおかしい`); }
      for (const o of stock.hulls) { ships += 1; check(HULLS[o.hull] && o.price > 0 && (!o.quirk || QUIRKS[o.quirk]), `${place} の船 ${o.hull} がおかしい`); }
    }
    const order = Object.entries(by).sort((a, b) => b[1] - a[1]), top = Object.entries(SHARES[place]).sort((a, b) => b[1] - a[1])[0][0];
    console.log(`  ${SYSTEMS[place].en.padEnd(8)} 船${(ships / 200).toFixed(1)}隻・装備${(gears / 200).toFixed(1)}点（調整ちがい${Math.round((fancy / gears) * 100)}%）　${order.map(([id, n]) => `${MAKERS[id].name}${Math.round((n / gears) * 100)}%`).join('・')}`);
    check((by[top] || 0) >= order[0][1] * 0.75, `${place} で、いちばん出回るはずの造船所が多くない`); check(Object.values(SHARES[place]).reduce((a, b) => a + b, 0) === 100, `${place} の割合の合計が100でない`);
    for (const slot of ['gun', 'shield', 'engine']) check(F.standard(s, place).some((id) => GEAR[id].slot === slot), `${place} に標準の ${slot} がない`);
  }
  const kinds = { wreck: 0, cache: 0, trader: 0, ship: 0, unique: 0 }; let all = 0;
  for (const place of Object.keys(SYSTEMS)) for (let k = 0; k < 300; k += 1) {
    s.clock = k * F.DRIFT + 5; for (const o of F.signalsOf(s, place)) { all += 1; kinds[o.kind] += 1; if (o.load?.hull) kinds.ship += 1; if (unique(o.load?.gear)) kinds.unique += 1; check(o.pos.every(Number.isFinite) && (o.kind === 'trader' ? F.traderStock(s, o).length : o.load), `${place} の信号がおかしい`); if (o.load?.gear) check(sound(o.load.gear), `信号の中身 ${o.load.gear} がおかしい`); }
  }
  console.log(`  宇宙の信号　漂流船${Math.round((kinds.wreck / all) * 100)}%・隠し荷${Math.round((kinds.cache / all) * 100)}%・商人${Math.round((kinds.trader / all) * 100)}%（船そのもの${((kinds.ship / all) * 100).toFixed(1)}%・一点もの${((kinds.unique / all) * 100).toFixed(1)}%）`);
  // 取ったものは二度出ない。一点ものも、ひとつずつ
  s.clock = 5; for (let k = 0; k < 400; k += 1) { s.clock += F.DRIFT; for (const o of F.signalsOf(s, 'halba')) if (o.kind !== 'trader') { F.collect(s, 'halba', o); check(!F.signalsOf(s, 'halba').some((n) => n.id === o.id), '取った信号が、また出る'); } if (s.leads?.length) { const { place } = s.leads[0], o = F.signalsOf(s, place).find((n) => n.lead); check(o, '情報どおりの信号が出ない'); if (o) F.collect(s, place, o); } }
  const relics = s.stash.filter(unique); check(new Set(relics).size === relics.length, '一点ものが、二つ手に入った'); console.log(`  取りつづけると、一点もの ${relics.length}/8、見つけた船 ${s.ships.length - 1}隻`);
  for (const ship of s.ships) for (const v of Object.values(S.shipStats(ship))) check(typeof v !== 'number' || Number.isFinite(v), '見つけた船の性能が壊れている');
}

// 7. 星団と星系：目録、つながり、どこへでも行けること、どの港でももうけられること
console.log('■ 星団');
{
  for (const [c, zone] of Object.entries(CLUSTERS)) {
    const ids = Object.keys(zone.stars); console.log(`  ${zone.en.padEnd(14)} ${ids.map((id) => SYSTEMS[id].en).join('・')}`);
    check(ids.every((id) => SYSTEMS[id].cluster === c), `${c} の星の所属がちがう`);
    for (const a of ids) for (const b of ids) if (a < b) check(Math.hypot(zone.stars[a][0] - zone.stars[b][0], zone.stars[a][1] - zone.stars[b][1]) > 15, `${c} の星図で ${a} と ${b} が近すぎる`);
    check(Object.values(G.PLANS).some((p) => p.in === c), `${c} に設計図がない`);
  }
  for (const [id, sys] of Object.entries(SYSTEMS)) {
    check(sys.cluster && sys.map && sys.en && sys.name && sys.line && sys.level >= 1 && SHARES[id], `${id} の目録に抜けがある`); check(sys.links.every((to) => SYSTEMS[to]?.links.includes(id)), `${id} の道が片道`); check(!sys.perk || PERKS[sys.perk], `${id} の特徴がない`);
    check(!MARKETS[id] || Object.keys(MARKETS[id]).every((g) => GOODS[g]), `${id} に、ない荷がある`);
    const far = [sys.gate, sys.belt].map((at) => Math.hypot(...at.map((v, i) => v - sys.station.pos[i]))); check(far.every((d) => d > 1400), `${id} の港が、門か岩場に近すぎる`);
  }
  const names = Object.values(SYSTEMS).map((o) => o.en); check(new Set(names).size === names.length, '同じ名前の星がある');
  const s = S.newGame(); for (let k = 0; k < 20; k += 1) { S.reveal(s); s.visited = [...s.open]; } check(Object.keys(SYSTEMS).every((id) => SYSTEMS[id].hidden || s.open.includes(id)), '行けない星がある'); console.log(`  ${Object.keys(CLUSTERS).length}星団・${names.length}星系（新しい港の形 ${Object.keys(WORLD_PORTS).length}）`);
  for (const id of s.open.filter((o) => MARKETS[o])) for (const g of Object.keys(MARKETS[id])) { const q = S.quote(s, id, g); check(q.sell <= q.buy, `${id} の ${g} は、買ってすぐ売るともうかる`); }
  // 行き先を自分で選びつづけても、全部の星が使えるようになって、もうけが跳ねあがらない
  for (const id of s.open.filter((o) => MARKETS[o])) { const near = s.open.filter((o) => o !== id && MARKETS[o] && hops(id, o) <= 2), out = near.some((o) => Object.keys(MARKETS[id]).some((g) => !GOODS[g].banned && MARKETS[o][g] && S.quote(s, o, g).sell > S.quote(s, id, g).buy * 1.25)), back = near.some((o) => Object.keys(MARKETS[o]).some((g) => !GOODS[g].banned && MARKETS[id][g] && S.quote(s, id, g).sell > S.quote(s, o, g).buy * 1.25)); check(out && back, `${id} の近くに、もうかる商いがない`); }
}

// 8. 造船所の信頼：足りない船と装備は、店に出てこない
console.log('■ 造船所の信頼');
{
  const s = S.newGame(), names = (list) => list.map((id) => HULLS[id].en).join('・'); let most = 0;
  for (const place of PORTS) for (let k = 0; k < 20; k += 1) { s.clock = k * F.RESTOCK + 5; const { hulls, gear } = F.stockOf(s, place); most = Math.max(most, hulls.length); check(hulls.every((o) => ['kasasagi', 'tsubame'].includes(o.hull)), `${place}：はじめから並ぶ船が多い`); if (place === 'halba') check(hulls.length >= 1 && gear.length >= 3, 'はじめの港に、買うものがない'); for (const slot of ['gun', 'shield', 'engine']) check(F.standard(s, place).some((id) => GEAR[id].slot === slot), `${place} に標準の ${slot} がない`); }
  console.log(`  はじめ：見える船は ${names(R.shownHulls(s))}（店に並ぶのは、多くて${most}隻）`); check(R.shownHulls(s).length === 2, 'はじめに見える船の数がおかしい');
  // その星で働くと上がり、よその造船所は上がらない
  const jobs = {}; for (const [maker, place] of [['holloway', 'halba'], ['eisenbruch', 'kantera'], ['hayate', 'mizuho'], ['jinglan', 'ordona'], ['nordhav', 'kurose']]) { const t = S.newGame(); t.license = 1e5; const at = []; let n = 0, seen = R.shownHulls(t).filter((id) => HULLS[id].maker === maker).length; while (R.nextTrust(t, maker) !== null && n < 400) { n += 1; R.trustJob(t, { kind: 'mine', level: 2, from: place, system: place }); const now = R.shownHulls(t).filter((id) => HULLS[id].maker === maker).length; if (now !== seen) { at.push(n); seen = now; } } jobs[maker] = at; check(n >= 12 && n <= 60, `${maker} の信頼の上がり方がおかしい（${n}回）`); }
  console.log(`  新しい船を見せてもらえるまでの依頼の数　${Object.entries(jobs).map(([id, at]) => `${MAKERS[id].name} ${at.join('→')}`).join('　')}`);
  for (const id of Object.keys(HULLS)) check(G.isPlan(id) || MAKERS[HULLS[id].maker].people || R.hullTrust(id) <= 80, `${id} に要る信頼がおかしい`);
  // 物語のついでに、行く先々で少しずつ働いたとき、章ごとに見える船の数。はじめは2隻、終わりでも全部は見えない
  { const t = S.newGame(), row = []; t.visited = [...PORTS]; for (let ch = 0; ch < 10; ch += 1) { const at = PORTS[ch % 5]; if (ch === 4) S.openBase(t); G.earn(t, G.EXP.chapter(ch) + 2 * G.EXP.star + 8 * G.EXP.kill * 1.5 + 3 * G.EXP.job(1 + ch / 2) + G.EXP.find); R.raiseAt(t, at, 4); for (let i = 0; i < 8; i += 1) R.trustKill(t, PORTS[(ch + i) % 5]); for (let i = 0; i < 3; i += 1) R.trustJob(t, { kind: i ? 'sweep' : 'deliver', from: at, system: PORTS[(ch + 1 + i) % 5] }); for (let i = 0; i < 4; i += 1) R.trustSale(t, PORTS[(ch + i) % 5], 300 * (ch + 1)); row.push(R.shownHulls(t).length); } const all = Object.keys(HULLS).filter((id) => !G.isPlan(id) && !MAKERS[HULLS[id].maker].people).length; console.log(`  章ごとに見える船の数（寄り道は少なめ）　${row.join(' ')}（人間の船は全部で${all}隻）`); check(row[0] <= 4 && row[9] >= 7 && row[9] < all, '船の見え方が、速すぎるか遅すぎる'); }
  // 前の版の記録：持っている船の造船所には、そのぶんの信頼がある
  const old = S.newGame(); delete old.trust; delete old.known; old.story.ch = 5; old.visited = [...PORTS]; old.ships.push(S.makeShip(2, 'kamaitachi')); R.pastTrust(old); check(old.trust.hayate >= R.hullTrust('kamaitachi') && old.trust.holloway > 20 && old.known.includes('kamaitachi'), '前の記録の信頼がおかしい');
  // 国や言葉の名前を、造船所の説明に書かない
  for (const m of Object.values(MAKERS)) check(!/[日中米独伊]国|日本|中国|欧州|北欧|米系|系$|語/.test(m.line) && !m.roots, `${m.name} の説明に、国の名前がある`);
}

// 9. 育つ仕組み：ライセンスと設計図
console.log('■ ライセンスと設計図');
{
  const s = S.newGame(); check(G.levelOf(s) === 1 && !S.hullBlock(s, 'tsubame') && /LICENSE/.test(S.hullBlock(s, 'hayate')) && /LICENSE/.test(S.hullBlock(s, 'kyozou')), 'はじめの段で買える船がおかしい'); check(!S.gearBlock(s, 'pulse2') && S.gearBlock(s, 'pulse3') && !S.tuneBlock(s, 0) && S.tuneBlock(s, 1), 'はじめの段で買える装備か改造がおかしい');
  for (let lv = 1; lv <= G.topLevel; lv += 1) {
    s.license = G.LICENSE[lv - 1]; check(G.levelOf(s) === lv, 'ライセンスの段が合わない'); s.visited = [...PORTS]; trusted(s);
    const list = Object.keys(HULLS).filter((id) => !G.isPlan(id) && G.hullLevel(id) === lv); console.log(`  LICENSE ${lv}（${G.LICENSE[lv - 1]}）　${list.map((id) => HULLS[id].en).join('・')}`); check(list.length >= 1, `LICENSE ${lv} で増える船がない`);
    for (const place of Object.keys(SYSTEMS).filter((id) => id !== 'mimi' && id !== 'yuran')) for (let k = 0; k < 20; k += 1) {
      s.clock = k * F.RESTOCK + 5; const { hulls, gear } = F.stockOf(s, place); check(gear.length >= 3, `${place}：LICENSE ${lv} の入荷が少ない`); check(hulls.every((o) => !S.hullBlock(s, o.hull)) && gear.every((o) => !S.gearBlock(s, o.id)), `${place}：LICENSE ${lv} で買えない品が並ぶ`); check(hulls.length || lv === 1, `${place}：LICENSE ${lv} で買える船がない`);
      check([...hulls.map((o) => o.hull), ...gear.map((o) => o.id)].every((id) => !G.isPlan(id.split('*')[0])), `${place} の店に、設計図の品が並ぶ`); check(gear.every((o) => gearOf(o.id).tier <= lv + 2), `${place}：ずっと先の装備が並ぶ`);
      if (k < 4) for (const maker of Object.keys(MAKERS)) { const list = F.traderStock(s, { id: `${place}${k}`, maker }); check(list.length && list.every((o) => !S.gearBlock(s, o.id, true)), `${maker} の商人：LICENSE ${lv} で買えるものがない`); }
    }
  }
  // 物語・戦い・依頼を普通に進めたときの、段の上がり方
  { const t = S.newGame(), row = []; for (let ch = 0; ch < 10; ch += 1) { G.earn(t, G.EXP.chapter(ch) + 2 * G.EXP.star + 8 * G.EXP.kill * 1.5 + 2 * G.EXP.job(1 + ch / 2) + G.EXP.find); row.push(G.levelOf(t)); } console.log(`  章ごとの段（寄り道は少なめ）　${row.join(' ')}`); check(row[1] >= 2 && row[1] <= 3 && row[9] >= 5, '段の上がり方が、速すぎるか遅すぎる'); }
  // 前の版の記録：経験がなくても、足あとから段が決まる
  { const old = S.newGame(); old.story.ch = 8; old.visited = Array(12).fill('halba'); old.stats.kills = 80; old.stats.bounties = 6; check(G.pastLicense(old) > G.LICENSE[3] && G.pastLicense(S.newGame()) === 0, '前の記録の段がおかしい'); }
  // 設計図：品・材料が目録にあり、集めて、納めて、造れる。造って売っても、もうからない
  for (const [id, p] of Object.entries(G.PLANS)) {
    check(p.kind === 'ship' ? HULLS[id] : GEAR[id], `設計図 ${id} の品がない`); check(CLUSTERS[p.in] && Object.keys(p.goods).every((g) => GOODS[g]), `設計図 ${id} の書き方がおかしい`); check(Object.keys(p.goods).every((g) => Object.keys(MARKETS).some((at) => MARKETS[at][g])), `設計図 ${id} の材料が、どこにも売っていない`);
    const t = S.newGame(); t.ships[0].hull = 'kyozou'; t.money = 1e6; t.license = 1e5; check(!F.buildPlan(t, id), 'かけらなしで造れる'); while (!G.planDone(t, id)) G.addShard(t, id); check(!F.buildPlan(t, id), '材料なしで造れる');
    let worth = 0; for (const [g, n] of Object.entries(p.goods)) { worth += n * GOODS[g].base * 0.5; S.addCargo(t, g, n); S.supplyPlan(t, id); } const was = t.money, o = F.buildPlan(t, id); check(o && was - t.money === G.planPrice(id) && !Object.keys(t.cargo).length, `${id} を造れない`);
    check((o.ship ? S.shipResale(o.ship) : S.resale(id)) < G.planPrice(id) + worth, `${id} は、造って売るともうかる`);
  }
  // ふつうに信号を拾っていくと、ひとつめの設計図がそろうまで
  { let sum = 0, all = 0; for (let k = 0; k < 40; k += 1) { const t = S.newGame(); t.seed = k * 77 + 1; t.story.ch = 3; t.license = 500; let n = 0; while (n < 400 && !Object.keys(G.PLANS).some((id) => G.planDone(t, id))) { t.clock += F.DRIFT; for (const o of F.signalsOf(t, 'ordona')) if (o.kind !== 'trader' && n < 400) { F.collect(t, 'ordona', o); n += 1; if (Object.keys(G.PLANS).some((id) => G.planDone(t, id))) break; } } sum += n; all = Math.max(all, n); } console.log(`  ひとつめの設計図がそろうまで、信号 平均${(sum / 40).toFixed(1)}個（いちばん長くて${all}個）`); check(sum / 40 < 14, '設計図がそろうまで、長すぎる'); }
}

// 10. 音：曲の拍と楽器、鳴らしている音の名前
for (const id of Object.keys(CLUSTERS)) {
  const song = SONGS[id]; if (!song) { check(false, `星団 ${id} の曲がない`); continue; }
  check(song.groups.reduce((a, b) => a + b) === song.beats * 4, `曲 ${id}：拍の区切りが合わない`);
  check(song.parts.length === 4, `曲 ${id}：旋律が4つでない`);
  song.parts.forEach((p, n) => { check(p.chords.length === 8 && p.tune.length === 8, `曲 ${id}-${n}：8小節でない`); p.tune.forEach((bar, i) => check(Math.abs(bar.reduce((a, o) => a + o.l, 0) - song.beats) < 1e-9, `曲 ${id}-${n}：${i + 1}小節めの拍が合わない`)); });
  for (const mood of ['calm', 'dock', 'fight', 'tale', 'reunion', 'ending']) { const list = needs(song, mood); check(list.tones.every((k) => INSTRUMENTS[k]) && list.drums.every((k) => DRUMS[k]), `曲 ${id}（${mood}）：ない楽器を使っている`); }
}
for (const file of ['main', 'dock', 'talk', 'contact', 'space', 'story', 'audio']) {
  const code = readFileSync(new URL(`../apps/zanko/${file}.js`, import.meta.url), 'utf8');
  for (const [, inside] of code.matchAll(/(?:\bcue|\.sound\??\.?)\(((?:[^()]|\([^()]*\))*)\)/g)) for (const [, name] of inside.matchAll(/(?<!=== )'([a-z][a-z-]*)'/g)) if (!['shot', 'tab', 'yard', 'tick'].includes(name)) check(CUES[name], `${file}.js：ない音「${name}」を鳴らしている`);
}

// 版の印：付け忘れると、公開した直後に新旧のファイルが混ざって止まる
check(stamped(page()) === page(), '版の印が古い。node scripts/zanko-version.mjs を実行する');

console.log(bad ? `問題が ${bad} 件` : '問題はありません');
process.exit(bad ? 1 : 0);
