// AFTERGLOW：記録と計算（商い・船の性能・船団・クレイドル）。画面のことは知らない。
import { SYSTEMS, GOODS, MARKETS, TRADE, HULLS, MAKERS, TRAIT, TUNING, QUIRKS, gearOf, STARTER_FIT, SHOP_TIER, PILOTS, MODULES, BASE, ROLES, TARGETS, RANKS, bountyPay, rankOf, tuneCost, hops, PEOPLES, BOND, DEEDS } from './data.js';
import { TRUST_START, trustsHull, trustsGear, trustJob, trustSale, trustBuyHull, trustBuyGear, trustBuild, pastTrust } from './trust.js';
import { EXP, earn, pastLicense, levelOf, hullLevel, gearLevel, lacks } from './growth.js';

const KEY = 'zanko-save';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pick = (list, r = Math.random) => list[Math.floor(r() * list.length)];

// ─────────────────────────────── 記録

export function newGame() {
  return {
    v: 2, seed: Math.floor(Math.random() * 1e9), money: 1200, clock: 0, place: { system: 'halba', docked: false },
    ships: [makeShip(1, 'kasasagi')], active: 1, nextUid: 2, stash: [], cargo: {},
    market: {}, seen: {}, visited: ['halba'], open: ['halba', 'kantera', 'mizuho', 'ordona', 'kurose'],
    pilots: {}, guild: 0, boards: {}, jobs: [], nextJob: 1,
    rel: Object.fromEntries(Object.entries(PEOPLES).map(([id, p]) => [id, p.base])), met: [],   // 星人ごとの好感と、会ったことのある星人
    license: 0, plans: {}, works: {},      // ライセンスの経験、設計図のかけら、納めた材料
    trust: { ...TRUST_START }, known: ['kasasagi'],   // 造船所ごとの信頼と、図鑑に載った船
    base: null, story: { ch: 0, stage: 0 }, flags: {}, log: [],
    stats: { kills: 0, bounties: 0, trades: 0, profit: 0, mined: 0, fleet: 0, jumps: 0, lost: 0 }, loop: [],
    opts: { invert: false, autofire: null, light: null, easy: false },
  };
}
export function makeShip(uid, hull) {
  return { uid, hull, name: HULLS[hull].name, fit: { ...STARTER_FIT }, tune: { body: 0, drive: 0, hold: 0 }, hp: 1, pilot: null, role: 'idle', job: null };
}
export function readSave() {
  let text = null;
  try { text = localStorage.getItem(KEY); } catch { return null; }
  if (!text) return null;
  try {
    const fresh = newGame();
    const data = JSON.parse(text);
    if (!Array.isArray(data.ships) || !data.ships.length) throw new Error('壊れた記録');
    // 前の版の記録：船の名前を、いまの名前に直す
    if ((data.v || 1) < 2) { for (const ship of data.ships) if (HULLS[ship.hull]) ship.name = { lise: 'リーゼの白い機体', iriya: 'イリヤのツムジ' }[ship.name.startsWith('イリヤの') ? 'iriya' : ship.name.startsWith('リーゼの') ? 'lise' : ''] || HULLS[ship.hull].name; data.v = 2; }
    data.open = [...new Set([...fresh.open, ...(data.open || [])])];
    if (data.license === undefined) data.license = pastLicense(data);
    const s = { ...fresh, ...data, rel: { ...fresh.rel, ...data.rel }, stats: { ...fresh.stats, ...data.stats }, opts: { ...fresh.opts, ...data.opts } };
    if (!data.trust) pastTrust(s);
    return sound(s);
  } catch {
    // 読めない記録は、消さずに別の名前で残してから、新しく始める
    try { localStorage.setItem(`${KEY}-broken`, text); localStorage.removeItem(KEY); } catch { /* 残せないとき */ }
    return null;
  }
}
// 記録のなかの、おかしな値を直す。ひとつ壊れていても、続きから遊べるようにする
function sound(s) {
  const fine = (v, or) => (Number.isFinite(v) ? v : or);
  s.money = Math.max(0, fine(s.money, 0)); s.clock = fine(s.clock, 0); s.license = fine(s.license, 0);
  s.jobs = s.jobs.filter((job) => SYSTEMS[job.system]);
  for (const [good, n] of Object.entries(s.cargo)) if (!(n > 0) || (!GOODS[good] && !s.jobs.some((job) => good === `box${job.id}`))) delete s.cargo[good];
  if (!SYSTEMS[s.place.system]) s.place = { system: 'halba', docked: true };
  s.ships = s.ships.filter((ship) => HULLS[ship.hull]); for (const ship of s.ships) ship.hp = clamp(fine(ship.hp, 1), 0.05, 1);
  if (!s.ships.length) s.ships.push(makeShip(s.nextUid++, 'kasasagi'));
  if (!s.ships.some((ship) => ship.uid === s.active)) s.active = s.ships[0].uid;
  return s;
}
export function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 保存できなくても遊べる */ } }

export function note(s, text, kind = '') {
  s.log.unshift({ text, kind, at: Math.round(s.clock) });
  s.log.length = Math.min(s.log.length, 40);
}

// 跳躍の燃料代。RELAY GATE のある星からは、ただ
export const jumpCost = (from, to) => (SYSTEMS[from].perk === 'relay' ? 0 : hops(from, to) * TRADE.fuel);
// 行ったことのある星の、となりの星が、星図に載る（物語でひらく星は、ここでは載せない）
export function reveal(s) {
  const found = [];
  for (const id of s.visited) for (const to of SYSTEMS[id].links) if (!SYSTEMS[to].hidden && !s.open.includes(to)) { s.open.push(to); found.push(to); }
  return found;
}

// ─────────────────────────────── 星人との仲

export const foesOf = (id) => Object.keys(PEOPLES).filter((o) => PEOPLES[id].foes.includes(o) || PEOPLES[o].foes.includes(id));
export const friendsOf = (id) => Object.keys(PEOPLES).filter((o) => PEOPLES[id].friends.includes(o) || PEOPLES[o].friends.includes(id));
export const bondOf = (s, id) => s.rel?.[id] ?? 0;
export const isHostile = (s, id) => Boolean(id) && bondOf(s, id) <= BOND.attack;
export const isFriend = (s, id) => Boolean(id) && bondOf(s, id) >= BOND.friend;
// 好感を動かす。ripple なら、その仲間にも少し伝わり、敵には逆に伝わる。商いと贈り物で上がるのは BOND.easy まで
export function changeBond(s, id, by, { ripple = false, easy = false } = {}) {
  const was = bondOf(s, id), top = easy ? Math.max(was, BOND.easy) : 100;
  s.rel[id] = Math.round(clamp(was + by, -100, top) * 10) / 10;
  if (ripple) { for (const o of friendsOf(id)) changeBond(s, o, by * DEEDS.ripple); for (const o of foesOf(id)) changeBond(s, o, -by * DEEDS.ripple); }
  return s.rel[id] - was;
}
// 贈り物の値段。仲がよくなるほど、つりあう品が高くなる
export const giftPrice = (s, id) => Math.round((700 + 42 * (bondOf(s, id) + 100)) / 50) * 50;
export function giveGift(s, id) {
  const cost = giftPrice(s, id); if (s.money < cost || bondOf(s, id) >= BOND.easy) return false;
  s.money -= cost; changeBond(s, id, DEEDS.gift, { easy: true }); return true;
}
// 店の値引き（きらわれていると割り増し）
export const shopRate = (s, place) => { const id = SYSTEMS[place].people; return id ? 1 - (bondOf(s, id) / 100) * BOND.shop : 1; };
// 市場の値。仲がいいと、産物は安く、持ちこんだ荷は高い。きらわれていると逆になる
const favor = (s, place, good) => { const id = SYSTEMS[place].people; if (!id) return 1; const k = bondOf(s, id) / 100; return 1 + (MARKETS[place][good] < 1 ? -1 : 1) * k * (k > 0 ? BOND.cheap : BOND.dear); };

// ─────────────────────────────── 船の性能

export const activeShip = (s) => s.ships.find((ship) => ship.uid === s.active);
export const shipBy = (s, uid) => s.ships.find((ship) => ship.uid === uid);

export function shipStats(ship) {
  const hull = HULLS[ship.hull];
  const g = (slot) => gearOf(ship.fit[slot]) || {}, q = QUIRKS[ship.quirk] || {};
  const gun = g('gun'), launcher = g('launcher'), shield = g('shield'), engine = g('engine'), plate = g('plate'), device = g('device');
  const body = 1 + ship.tune.body * TUNING.body.step;
  const drive = 1 + ship.tune.drive * TUNING.drive.step;
  const hold = 1 + ship.tune.hold * TUNING.hold.step;
  const line = hull.line;
  const rate = (gun.rate || 0) * (1 + (device.rate || 0)) * (q.rate || 1);
  return {
    line, maker: hull.maker,
    hull: Math.round(hull.hull * body * (q.hull || 1) + (plate.hull || 0) * (0.7 + hull.size * 0.3)),
    shield: Math.round((shield.power || 0) * hull.shield * (q.shield || 1)),
    regen: (shield.regen || 0) * hull.shield,
    speed: hull.speed * (engine.mult || 1) * drive * (1 - (plate.heavy || 0)) * (q.speed || 1),
    accel: hull.accel, turn: hull.turn * (0.6 + 0.4 * (engine.mult || 1)) * (engine.twist || 1) * drive * (1 - (plate.heavy || 0)) * (q.turn || 1),
    boost: engine.boost || 3,
    cargo: Math.round(hull.cargo * hold * (q.cargo || 1) * (1 + (device.cargo || 0))),
    guns: hull.guns, gun: { ...gun, rate }, launcher, missiles: Math.max(launcher.salvo || 0, Math.round((launcher.count || 0) * hull.rack * (1 + (device.ammo || 0)))), turrets: hull.turrets,
    size: hull.size, mend: (device.mend || 0) + (plate.mend || 0), loot: device.loot || 1, aim: device.aim || 1,
    veil: !!device.veil || line === 'stealth', sell: device.sell || 0, bays: (hull.bays || 0) + (device.bays || 0),
    dig: (line === 'mine' ? TRAIT.mine.dig * hull.size : 0) + (device.dig || 0), yield: line === 'mine' ? TRAIT.mine.more : 1,
    burst: !!shield.burst, spare: !!device.spare,
    dps: Math.round((gun.dmg || 0) * (gun.pellets || 1) * rate * hull.guns),
  };
}

// ─────────────────────────────── 荷と市場

export const cargoUsed = (s) => Object.values(s.cargo).reduce((a, b) => a + b, 0);
// 積荷には、配達であずかった荷（box＋依頼の番号）も入っている。商品ではないので、値うちには数えない
// 積荷の値うちと、海賊に狙われやすさ（0〜1）。値うちが10倍になるごとに、ぐっと上がる
export const cargoValue = (s) => Object.entries(s.cargo).reduce((sum, [good, n]) => sum + (GOODS[good]?.base || 0) * n, 0);
export const heat = (s) => clamp(Math.log10(Math.max(1, cargoValue(s)) / TRADE.quiet) / TRADE.heat, 0, 1);
// 道で会う敵の強さの上限。装備の段（主砲と防壁）に合わせるので、遠くの星へ早く行っても、手も足も出ない相手は来ない
export const foeCap = (s) => { const { gun, shield } = activeShip(s).fit, tier = ((gearOf(gun)?.tier || 1) + (gearOf(shield)?.tier || 1)) / 2; return tier >= 4 ? 99 : Math.round(tier * 1.5 + 0.4); };
export const cargoRoom = (s) => shipStats(activeShip(s)).cargo - cargoUsed(s);

// 市場の厚み。貨物の船で売り買いすると、値が動きにくい
const depthOf = (s, place, good, ship) => GOODS[good].depth * (place === 'yuran' ? 0.6 + 0.35 * (s.base?.mods.port || 0) : 1) * (ship && HULLS[ship.hull].line === 'cargo' ? TRAIT.cargo.depth : 1);
const pressure = (s, place, good) => s.market[place]?.[good] || 0;
function push(s, place, good, amount) {
  s.market[place] = s.market[place] || {};
  s.market[place][good] = clamp(pressure(s, place, good) + amount, -0.95, 1.1);
}
const levelAt = (s, place, good, p) => GOODS[good].base * MARKETS[place][good] * favor(s, place, good) * (1 + TRADE.swing * p);

// 1個あたりの買い値と売り値。扱っていない荷は null
export function quote(s, place, good) {
  if (!MARKETS[place]?.[good]) return null;
  const mid = levelAt(s, place, good, pressure(s, place, good));
  return { buy: Math.max(1, Math.round(mid)), sell: Math.max(1, Math.round(mid * TRADE.sellShare)), mood: pressure(s, place, good) };
}
// n個をまとめて売り買いしたときの合計。売り買いするほど値が動くので、1個ずつ足す
export function bill(s, place, good, n, sell = false, ship = activeShip(s)) {
  let p = pressure(s, place, good);
  const step = (sell ? -1 : 1) / depthOf(s, place, good, ship);
  const share = TRADE.sellShare + (ship ? gearOf(ship.fit.device)?.sell || 0 : 0);
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    total += levelAt(s, place, good, p) * (sell ? share : 1);
    p = clamp(p + step, -0.95, 1.1);
  }
  return Math.max(n, Math.round(total));
}
export function buyGoods(s, place, good, n) {
  const cost = bill(s, place, good, n);
  if (n <= 0 || cost > s.money || n > cargoRoom(s)) return false;
  s.money -= cost;
  s.cargo[good] = (s.cargo[good] || 0) + n;
  s.paid = s.paid || {};
  s.paid[good] = (s.paid[good] || 0) + cost;
  push(s, place, good, n / depthOf(s, place, good, activeShip(s)));
  remember(s, place);
  return cost;
}
// 回り航路：もうけて売った港の並び。直前の2港とちがう港へ回りつづけるかぎり延び、往復すると切れる
const nextLoop = (s, place) => { const loop = s.loop || []; return loop.at(-1) === place ? loop : loop.slice(-2).includes(place) ? [loop.at(-1), place] : [...loop, place].slice(-12); };
// 3港めから、売り上げに上乗せがつく
export const loopRate = (s, place) => { const n = nextLoop(s, place).length; return n < 3 ? 0 : Math.min(TRADE.loopMax, TRADE.loop + TRADE.loopUp * (n - 3)); };
// 売ったときの受け取りと、もうけ。上乗せは、仕入れた荷をもうけて売るときだけ
export function saleOf(s, place, good, n) {
  const have = s.cargo[good] || 0, plain = bill(s, place, good, n, true), spent = have ? Math.round(((s.paid?.[good] || 0) * n) / have) : 0;
  const fair = spent > 0 && plain > spent, bonus = fair ? Math.round(plain * loopRate(s, place)) : 0;
  return { gain: plain + bonus, bonus, spent, loop: fair };
}
export function sellGoods(s, place, good, n) {
  const have = s.cargo[good] || 0;
  if (n <= 0 || n > have) return false;
  const { gain, spent, bonus, loop } = saleOf(s, place, good, n);
  if (loop) s.loop = nextLoop(s, place);
  const people = SYSTEMS[place].people; if (people && loop) changeBond(s, people, Math.min(DEEDS.tradeMax, (gain - spent) / DEEDS.trade), { easy: true });
  s.money += gain;
  takeCargo(s, good, n);
  push(s, place, good, -n / depthOf(s, place, good, activeShip(s)));
  s.stats.trades += 1;
  s.stats.profit += gain - spent; earn(s, Math.max(0, gain - spent) * EXP.profit); trustSale(s, place, gain - spent);
  remember(s, place);
  return { gain, bonus, profit: gain - spent };
}
// 積荷を減らす（売る・納める・失う）。仕入れ値の記録も同じ割合で減らす
export function takeCargo(s, good, n) {
  const have = s.cargo[good] || 0;
  const used = Math.min(have, n);
  if (s.paid?.[good]) s.paid[good] = Math.round(s.paid[good] * (1 - used / have));
  if (have - used > 0) s.cargo[good] = have - used;
  else { delete s.cargo[good]; if (s.paid) delete s.paid[good]; }
  return used;
}
export function addCargo(s, good, n) {
  const put = Math.min(n, cargoRoom(s));
  if (put > 0) s.cargo[good] = (s.cargo[good] || 0) + put;
  return Math.max(0, put);
}
// 配達で預かった荷。船倉を使うが、自分の荷ではないので売れない
export const parcels = (s) => s.jobs.filter((job) => s.cargo[`box${job.id}`]);
// その荷を扱う港のうち、知っている範囲でいちばん近い所
export const nearestMarket = (s, good, from) => s.open.filter((id) => id !== from && MARKETS[id]?.[good] && (id !== 'yuran' || s.base) && !isHostile(s, SYSTEMS[id].people)).sort((a, b) => hops(from, a) - hops(from, b))[0] || null;
// 立ち寄った港の値段を覚える。ほかの港で売り先を考える手がかりになる
export function remember(s, place) {
  s.seen[place] = {};
  for (const good of Object.keys(MARKETS[place] || {})) s.seen[place][good] = quote(s, place, good).sell;
}
// 覚えているなかで、いちばん高く売れる港
export function bestSale(s, good, except) {
  let best = null;
  for (const [place, prices] of Object.entries(s.seen)) {
    if (place === except || !prices[good]) continue;
    if (!best || prices[good] > best.price) best = { place, price: prices[good] };
  }
  return best;
}

// ─────────────────────────────── 造船所

export const shopTier = (s, place) => (place === 'yuran' ? 1 + (s.base?.mods.lab || 0) : SHOP_TIER[place] || 1);
// 港を本拠にする造船所。クレイドルの艦には、造船台の段がいる
export const shopMaker = (place) => Object.keys(MAKERS).find((id) => MAKERS[id].at === place);
export const hullBlock = (s, hull) => (MAKERS[HULLS[hull].maker].people && !isFriend(s, MAKERS[HULLS[hull].maker].people) ? `${MAKERS[HULLS[hull].maker].name} と親しくなってから` : HULLS[hull].yard && (s.base?.mods.yard || 0) < HULLS[hull].yard ? `SHIPYARD ${HULLS[hull].yard}段から` : levelOf(s) < hullLevel(hull) ? `LICENSE ${hullLevel(hull)}` : trustsHull(s, hull) ? '' : 'TRUST');
// 装備と改造も、ライセンスの段までしか買えない（見つけたもの・持っているものは、段に関わらず付けられる）
// free：流しの商人は、造船所の信頼を気にせずに売る
export const gearBlock = (s, id, free = false) => (levelOf(s) < gearLevel(id) ? `LICENSE ${gearLevel(id)}` : free || trustsGear(s, id) ? '' : 'TRUST');
export const tuneBlock = (s, lv) => (levelOf(s) <= lv ? `LICENSE ${lv + 1}` : '');
// 付けかえ。外した装備は倉庫へ。倉庫にあるものは、ただで付けられる
export function fitGear(s, ship, id, slot = gearOf(id)?.slot) {
  const old = ship.fit[slot];
  if (old === id) return false;
  const owned = id ? s.stash.indexOf(id) : 0;
  if (id && owned < 0) {
    if (s.money < gearOf(id).price || gearBlock(s, id)) return false;
    s.money -= gearOf(id).price; trustBuyGear(s, id);
  } else if (id) s.stash.splice(owned, 1);
  ship.fit[slot] = id || null;
  if (ship.uid === s.active && cargoRoom(s) < 0) {       // 棚を外すと荷があふれる
    ship.fit[slot] = old;
    if (id && owned < 0) s.money += gearOf(id).price; else if (id) s.stash.push(id);
    return false;
  }
  if (old) s.stash.push(old);
  return true;
}
// 砲・防壁・機関は、どの船にもいるので、外したままにはできない
export const canStrip = (slot) => !['gun', 'shield', 'engine'].includes(slot);
// ほかの船が付けている装備と、取りかえる（こちらが空なら、もらうだけ）
export function moveGear(s, ship, from, slot) {
  const swap = () => { [ship.fit[slot], from.fit[slot]] = [from.fit[slot] || null, ship.fit[slot] || null]; };
  if (ship === from || !from.fit[slot] || (!ship.fit[slot] && !canStrip(slot))) return false;
  swap(); if (cargoRoom(s) >= 0) return true;
  swap(); return false;                                  // 乗っている船の棚が外れて、荷があふれる
}
export const resale = (id) => Math.round(gearOf(id).price * 0.5);
export function sellGear(s, id) {
  const at = s.stash.indexOf(id);
  if (at < 0) return false;
  s.stash.splice(at, 1);
  s.money += resale(id);
  return true;
}
export const tunePrice = (s, ship, track) => Math.round(tuneCost(ship.hull, ship.tune[track]) * (1 - 0.06 * (s.base?.mods.works || 0)));
export function tuneShip(s, ship, track) {
  const cost = tunePrice(s, ship, track);
  if (ship.tune[track] >= 5 || s.money < cost || tuneBlock(s, ship.tune[track])) return false;
  s.money -= cost;
  ship.tune[track] += 1;
  return true;
}
export const repairCost = (ship) => Math.round((1 - ship.hp) * (150 + HULLS[ship.hull].price * 0.02));
export const shipResale = (ship) => Math.round(HULLS[ship.hull].price * 0.5 + Object.values(ship.fit).reduce((sum, id) => sum + (id ? resale(id) : 0), 0));
export function sellShip(s, ship) {
  if (ship.uid === s.active || ship.pilot || s.ships.length < 2) return false;
  s.money += shipResale(ship);
  s.ships = s.ships.filter((other) => other !== ship);
  return true;
}
// いま乗っている船と、装備をまるごと入れかえる
export function swapFit(s, ship) {
  const mine = activeShip(s);
  [mine.fit, ship.fit] = [ship.fit, mine.fit];
  if (cargoRoom(s) >= 0) return true;
  [mine.fit, ship.fit] = [ship.fit, mine.fit];           // 棚が外れて、荷があふれる
  return false;
}
// 乗りかえ。積荷が入りきらない船には移れない
export function boardShip(s, ship) {
  if (cargoUsed(s) > shipStats(ship).cargo) return false;
  const mine = activeShip(s);
  if (ship.pilot) { mine.pilot = ship.pilot; mine.role = ship.role === 'guard' || ship.role === 'wing' ? ship.role : 'idle'; ship.pilot = null; }
  ship.role = 'idle';
  settleJob(s, ship);
  s.active = ship.uid;
  return true;
}

// ─────────────────────────────── 乗り手と船団

export const pilotLevel = (p) => Math.min(10, 1 + Math.floor(Math.sqrt(p.xp / 60)));
export function pilotSkill(s, id) {
  const base = PILOTS[id];
  const up = (pilotLevel(s.pilots[id]) - 1) * 0.35 * base.learn;
  return { fight: base.fight + up, trade: base.trade + up, fly: base.fly + up, level: pilotLevel(s.pilots[id]) };
}
// 星人の乗り手は、その星人と親しくないと雇えない
export const hireBlock = (s, id) => PILOTS[id].bond > bondOf(s, SYSTEMS[PILOTS[id].at]?.people);
export function hire(s, id) {
  if (s.pilots[id] || s.money < PILOTS[id].fee || hireBlock(s, id)) return false;
  s.money -= PILOTS[id].fee;
  s.pilots[id] = { xp: 0 };
  return true;
}
export const shipOf = (s, pilot) => s.ships.find((ship) => ship.pilot === pilot);
export const wingMax = (s) => 2 + Math.floor((s.base?.mods.yard || 0) / 2) + (rankOf(s.guild) >= 3 ? 1 : 0);
export const wings = (s) => s.ships.filter((ship) => ship.role === 'wing' && ship.pilot && ship.uid !== s.active);

export function assign(s, ship, pilot) {
  settleJob(s, ship);
  const other = pilot && shipOf(s, pilot);
  if (other) { settleJob(s, other); other.pilot = null; other.role = 'idle'; }
  ship.pilot = pilot || null;
  ship.role = 'idle';
}
export function setRole(s, ship, role) {
  if (!ship.pilot || ship.uid === s.active) return '乗り手がいない';
  if (role === 'wing' && ship.role !== 'wing' && wings(s).length >= wingMax(s)) return `僚機は${wingMax(s)}隻まで`;
  if ((role === 'guard' || role === 'supply') && !s.base) return 'クレイドルを手に入れてから';
  settleJob(s, ship);
  ship.role = role;
  return '';
}
// 航海の途中で呼び戻したとき、積んでいた荷の代金を戻す
function settleJob(s, ship) {
  if (ship.job?.cost) s.money += ship.job.cost;
  ship.job = null;
}

// 交易にまかせた船が、次に運ぶ荷と港を決める。商いの腕が低いほど、見こみちがいをする
export function planTrade(s, ship) {
  const stats = shipStats(ship);
  const skill = pilotSkill(s, ship.pilot);
  const ports = Object.keys(MARKETS).filter((id) => s.visited.includes(id) && (id !== 'yuran' || s.base) && !isHostile(s, SYSTEMS[id].people));
  const limit = s.money * 0.6, share = TRADE.sellShare + (gearOf(ship.fit.device)?.sell || 0);
  // 1個めの値段。まとめて買うと上がり、まとめて売ると下がるので、ここでもうからない道は計算しなくてよい
  const first = {}; for (const at of ports) { first[at] = {}; for (const good of Object.keys(MARKETS[at])) first[at][good] = levelAt(s, at, good, pressure(s, at, good)); }
  let best = null;
  for (const from of ports) {
    for (const to of ports) {
      if (from === to) continue;
      const time = (50 + hops(from, to) * 58) * (110 / (60 + stats.speed * 0.6)) * (1.15 - skill.fly * 0.03);
      for (const good of Object.keys(MARKETS[from])) {
        if (!MARKETS[to][good] || (GOODS[good].banned && ship.pilot !== 'orga')) continue;
        if (first[from][good] > limit || first[to][good] * share <= first[from][good]) continue;
        let n = Math.min(stats.cargo, Math.floor(depthOf(s, to, good, ship) * 0.5), Math.ceil(limit / first[from][good]));
        while (n > 0 && bill(s, from, good, n, false, ship) > limit) n = Math.floor(n * 0.6);
        if (n < 1) continue;
        const cost = bill(s, from, good, n, false, ship);
        const gain = bill(s, to, good, n, true, ship) - cost;
        const guess = (gain / time) * (1 + (Math.random() - 0.5) * Math.max(0, 1.1 - skill.trade * 0.18));
        if (gain > 0 && (!best || guess > best.guess)) best = { guess, from, to, good, n, cost, time, left: time };
      }
    }
  }
  return best;
}
function planSupply(s, ship) {
  const stats = shipStats(ship);
  const needs = Object.entries(baseNeeds(s)).sort((a, b) => b[1] - a[1]);
  for (const [good, want] of needs) {
    const ports = Object.keys(MARKETS).filter((id) => id !== 'yuran' && s.visited.includes(id) && MARKETS[id][good] && !isHostile(s, SYSTEMS[id].people));
    if (!ports.length || want <= 0) continue;
    const from = ports.reduce((a, b) => (quote(s, a, good).buy <= quote(s, b, good).buy ? a : b));
    let n = Math.min(stats.cargo, want);
    while (n > 0 && bill(s, from, good, n) > s.money * 0.7) n = Math.floor(n * 0.6);
    if (n < 1) continue;
    const time = (22 + hops(from, 'yuran') * 28) * (110 / (60 + stats.speed * 0.6));
    return { supply: true, from, to: 'yuran', good, n, cost: bill(s, from, good, n), time, left: time };
  }
  return null;
}
// 採掘：カンテラの岩場で掘り、高く買ってくれる港へ運ぶ。採掘の系統でない船は、あまり掘れない
function planMine(s, ship) {
  const stats = shipStats(ship), skill = pilotSkill(s, ship.pilot);
  const good = Math.random() < 0.3 ? 'metal' : 'ore';
  const ports = Object.keys(MARKETS).filter((id) => s.visited.includes(id) && MARKETS[id][good] && (id !== 'yuran' || s.base) && !isHostile(s, SYSTEMS[id].people));
  const to = ports.reduce((a, b) => (quote(s, a, good).sell >= quote(s, b, good).sell ? a : b));
  const n = Math.max(1, Math.round(Math.min(stats.cargo, stats.cargo * (stats.line === 'mine' ? 1 : 0.3))));
  const time = (40 + n * 0.35 + hops('kantera', to) * 40) * (1.15 - skill.fly * 0.03);
  return { mine: true, from: 'kantera', to, good, n, cost: 0, time, left: time };
}
const danger = (from, to) => (SYSTEMS[from].pirates + SYSTEMS[to].pirates) / 2;

function fleetTick(s, dt, news) {
  for (const ship of s.ships) {
    if (!ship.pilot || ship.uid === s.active) continue;
    if (!['trade', 'supply', 'mine'].includes(ship.role)) continue;
    if (!ship.job) {
      ship.rest = (ship.rest ?? 4) - dt;
      if (ship.rest > 0) continue;
      ship.rest = 6;   // もうかる荷がなければ、少し休んでから、また探す
      const job = { supply: planSupply, trade: planTrade, mine: planMine }[ship.role](s, ship);
      if (!job) continue;
      s.money -= job.cost;
      if (!job.mine) push(s, job.from, job.good, job.n / depthOf(s, job.from, job.good, ship));
      ship.job = job;
      continue;
    }
    ship.job.left -= dt;
    if (ship.job.left > 0) continue;
    const job = ship.job;
    const pilot = PILOTS[ship.pilot];
    const skill = pilotSkill(s, ship.pilot);
    const stats = shipStats(ship);
    ship.job = null;
    s.pilots[ship.pilot].xp += 7 * pilot.learn;
    // 途中で襲われることがある。腕と船が良いほど、無事に着く
    const strength = skill.fight * 0.5 + skill.fly * 0.5 + stats.dps / 90 + (stats.shield + stats.hull) / 260;
    if (Math.random() < danger(job.from, job.to) * 0.55 / (1 + strength * 0.55)) {
      const lost = Math.ceil(job.n * (0.3 + Math.random() * 0.5));
      job.n -= lost;
      const fix = Math.round(120 + HULLS[ship.hull].price * 0.008);
      s.money -= Math.min(s.money, fix);
      news(`${pilot.name}の${ship.name}が襲われた。${GOODS[job.good].name}を${lost}個失い、修理に${fix}かかった。`, 'bad');
    }
    if (job.supply) {
      storeIn(s, job.good, job.n);
      if (job.n) news(`${pilot.name}が、クレイドルに${GOODS[job.good].name}を${job.n}個とどけた。`, 'good');
      continue;
    }
    const gain = job.n ? bill(s, job.to, job.good, job.n, true, ship) : 0;
    push(s, job.to, job.good, -job.n / depthOf(s, job.to, job.good, ship));
    const profit = gain - job.cost;
    const wage = Math.max(0, Math.round(profit * 0.25));
    s.money += gain - wage;
    s.stats.fleet += profit - wage;
    news(`${pilot.name}が、${SYSTEMS[job.to].name}で${GOODS[job.good].name}を売った。${profit - wage >= 0 ? '+' : ''}${profit - wage}`, profit >= 0 ? 'good' : 'bad');
  }
}

// ─────────────────────────────── クレイドル

export function openBase(s) {
  if (s.base) return;
  s.base = { mods: Object.fromEntries(Object.keys(MODULES).map((id) => [id, 0])), store: { metal: 10, water: 10 }, pop: 12, build: null, raidAt: s.clock + 700, raid: null, acc: 0 };
  if (!s.open.includes('yuran')) s.open.push('yuran');
}
export const baseLevel = (s) => (s.base ? Object.values(s.base.mods).reduce((a, b) => a + b, 0) : 0);
export const powerUsed = (s) => baseLevel(s) - s.base.mods.reactor;
export const powerMax = (s) => BASE.power[s.base.mods.reactor];
export const storeMax = (s) => BASE.storePer + 120 * s.base.mods.port;
export const homesFor = (s) => Math.min(BASE.homes[s.base.mods.housing], BASE.fields[s.base.mods.farm]);

export function moduleCost(s, id) {
  const level = s.base.mods[id];
  const up = BASE.costUp ** level;
  const cost = {};
  for (const [key, value] of Object.entries(MODULES[id].cost)) cost[key] = key === 'money' ? Math.round((value * up) / 100) * 100 : Math.round(value * up ** 0.85);
  return { cost, time: Math.round(MODULES[id].time * BASE.timeUp ** level) };
}
// 建てられない理由。建てられるときは空文字
export function buildBlock(s, id) {
  const base = s.base;
  if (base.mods[id] >= BASE.maxLevel) return '完成';
  if (base.build) return '工事中';
  if (id !== 'reactor' && powerUsed(s) >= powerMax(s)) return '動力が足りない';
  const { cost } = moduleCost(s, id);
  for (const [key, need] of Object.entries(cost)) {
    if (key === 'money' ? s.money < need : (base.store[key] || 0) < need) return key === 'money' ? 'お金が足りない' : '資材が足りない';
  }
  return '';
}
export function startBuild(s, id) {
  if (buildBlock(s, id)) return false;
  const { cost, time } = moduleCost(s, id);
  for (const [key, need] of Object.entries(cost)) {
    if (key === 'money') s.money -= need;
    else s.base.store[key] -= need;
  }
  trustBuild(s);
  s.base.build = { id, left: time, time };
  return true;
}
export function storeIn(s, good, n) {
  const room = storeMax(s) - (s.base.store[good] || 0);
  const put = Math.max(0, Math.min(n, room));
  s.base.store[good] = (s.base.store[good] || 0) + put;
  return put;
}
// 補給の船が買うもの。めざす工事があればその不足分、なければ次の段にいちばん近い区画の分
export function baseNeeds(s) {
  const base = s.base;
  const open = Object.keys(MODULES).filter((id) => base.mods[id] < BASE.maxLevel && base.build?.id !== id);
  const goal = base.goal && open.includes(base.goal) ? base.goal : open.sort((a, b) => base.mods[a] - base.mods[b])[0];
  const needs = {};
  if (goal) for (const [key, need] of Object.entries(moduleCost(s, goal).cost)) if (key !== 'money') needs[key] = need - (base.store[key] || 0);
  return needs;
}
export function defence(s) {
  const guard = s.ships.filter((ship) => ship.role === 'guard' && ship.pilot && ship.uid !== s.active)
    .reduce((sum, ship) => sum + 0.8 + pilotSkill(s, ship.pilot).fight * 0.35 + shipStats(ship).dps / 160, 0);
  return s.base.mods.guns * 1.6 + guard;
}
export const income = (s) => (s.base.pop * BASE.income + s.base.mods.port * 0.9) * (s.flags.arrived && s.flags.sein === 'saved' ? 1.15 : 1);

function baseTick(s, dt, news) {
  const base = s.base;
  if (base.build) {
    base.build.left -= dt;
    if (base.build.left <= 0) {
      const { id } = base.build;
      base.mods[id] += 1;
      base.build = null;
      if (base.goal === id) base.goal = null;
      news(`クレイドル：${MODULES[id].name}が${base.mods[id]}段になった。`, 'good', 'build');
    }
  }
  const room = homesFor(s) * (s.flags.arrived ? 1 : BASE.settlers);
  const goal = s.flags.arrived ? room : Math.max(12, room);
  base.pop += (goal - base.pop) * Math.min(1, dt / 170);
  base.acc += income(s) * dt;
  if (base.acc >= 1) { const coin = Math.floor(base.acc); s.money += coin; base.acc -= coin; }
  // 農園は食料を、工廠は部品を作る
  base.food = (base.food || 0) + base.mods.farm * 0.05 * dt;
  if (base.food >= 1) { storeIn(s, 'food', 1); base.food -= 1; }
  if (base.mods.works) {
    base.made = (base.made || 0) + base.mods.works * 0.035 * dt;
    if (base.made >= 1) { base.made -= 1; if ((base.store.metal || 0) >= 1 && (base.store.parts || 0) < storeMax(s)) { base.store.metal -= 1; storeIn(s, 'parts', 1); } }
  }
  // 襲撃：知らせが来てから150秒のあいだに駆けつけるか、砲台と守備の船にまかせる
  if (base.raid) {
    if (base.raid.here) return;
    base.raid.left -= dt;
    if (base.raid.left <= 0) settleRaid(s, news);
  } else if (baseLevel(s) >= 4 && s.clock >= base.raidAt) {
    base.raid = { left: 150, power: 1.5 + Math.min(9, baseLevel(s) * 0.28) + Math.random() * 1.5 };
    news('クレイドルから急報：海賊の船団が近づいている。', 'bad', 'raid');
  }
}
export function settleRaid(s, news, won = null) {
  const base = s.base;
  const held = won ?? defence(s) * (0.8 + Math.random() * 0.5) >= base.raid.power;
  if (held) {
    const prize = Math.round(base.raid.power * 260);
    s.money += prize;
    news(`クレイドルは襲撃を退けた。残骸を売って +${prize}`, 'good');
  } else {
    const lost = Math.min(s.money, Math.round(s.money * 0.08));
    s.money -= lost;
    for (const key of Object.keys(base.store)) base.store[key] = Math.floor(base.store[key] * 0.7);
    news(`クレイドルが荒らされた。資材の3割と、${lost}を失った。砲台か、守備の船がほしい。`, 'bad');
  }
  base.raid = null;
  base.raidAt = s.clock + BASE.raidEvery[0] + Math.random() * (BASE.raidEvery[1] - BASE.raidEvery[0]);
}

// ─────────────────────────────── 依頼（組合の掲示板）

export function board(s, place) {
  const old = s.boards[place];
  if (old && old.until > s.clock) return old.list;
  const top = RANKS[rankOf(s.guild)].level;
  const list = [];
  const people = SYSTEMS[place].people, places = s.open.filter((id) => id !== 'mimi' && (id !== 'yuran' || s.base) && !isHostile(s, SYSTEMS[id].people));
  // 弱い相手の依頼で、危険すぎる宙域へ行かせない
  // 遠すぎる星にも行かせない
  const close = (id) => hops(place, id) <= 3, haunt = (level) => { const list = places.filter((id) => SYSTEMS[id].pirates > 0.2), fit = list.filter((id) => SYSTEMS[id].level <= level + 1), near = fit.filter(close); return pick(near.length ? near : fit.length ? fit : ['halba']); };
  const busy = new Set(s.jobs.map((job) => job.name));
  const wanted = TARGETS.filter((target) => target.level <= top && !busy.has(target.name) && !(s.caught || []).includes(target.name)).sort(() => Math.random() - 0.5).slice(0, 2);
  for (const target of wanted) {
    const system = haunt(target.level);
    list.push({ id: s.nextJob++, kind: 'bounty', name: target.name, text: target.text, model: target.model, twin: !!target.twin, level: target.level, system, pay: bountyPay(target.level) * 1.35 | 0, unique: true });
  }
  // 名簿の賞金首が足りないときは、名もない海賊の依頼で埋める
  while (list.length < 3) {
    const level = Math.max(1, Math.min(top, 1 + Math.floor(Math.random() * top)));
    const system = haunt(level);
    list.push({ id: s.nextJob++, kind: 'bounty', name: nameless(), text: pick(CRIMES), model: pick(level > 5 ? ['brute', 'guard', 'ace'] : ['scrap', 'saw', 'brute']), level, system, pay: bountyPay(level) });
  }
  const sweep = haunt(top - 1);
  const many = 4 + Math.floor(Math.random() * 4);
  list.push({ id: s.nextJob++, kind: 'sweep', name: `${SYSTEMS[sweep].name}の海賊を${many}隻`, text: '航路の安全のため。だれの船でもかまわない。', system: sweep, want: many, done: 0, level: SYSTEMS[sweep].level, pay: Math.round(many * (230 + SYSTEMS[sweep].level * 130) / 50) * 50 });
  // 星人の港の依頼：その敵の船を落とす
  const foe = people && pick(foesOf(people).filter((id) => s.open.includes(PEOPLES[id].home)));
  if (foe) { const at = PEOPLES[foe].home, n = 2 + Math.floor(Math.random() * 2); list.push({ id: s.nextJob++, kind: 'sweep', side: foe, name: `${PEOPLES[foe].en}の護り手を${n}隻`, text: `${PEOPLES[people].name}からの依頼。${PEOPLES[foe].name}との仲は、悪くなる。`, system: at, want: n, done: 0, level: SYSTEMS[at].level, pay: Math.round(n * (700 + SYSTEMS[at].level * 260) / 50) * 50 }); }
  const ports = places.filter((id) => id !== place && id !== 'kurose'), to = pick(ports.some(close) ? ports.filter(close) : ports);
  const size = 6 + Math.floor(Math.random() * 14);
  const good = pick(['medicine', 'parts', 'wares', 'food']);
  if (to) list.push({ id: s.nextJob++, kind: 'deliver', name: `${SYSTEMS[to].station.name}へ${GOODS[good].name}${size}個`, text: pick(['前金なし。遅れても、しかられはしない。', '差出人の名前は書かないでほしい、とのこと。', '待っている人がいる、とだけ書いてある。']), good, system: to, n: size, level: 1, pay: Math.round((400 + size * 26 + hops(place, to) * 420) / 50) * 50 });
  s.boards[place] = { until: s.clock + 420, list };
  return list;
}
const CRIMES = ['灯りを消して近づき、荷だけを抜く。', '港の使用料を、三年はらっていない。', '救難艇を撃った。', '偽の座標を売って、遭難した船を漁る。', '賭けに負けて、相手の船ごと撃った。'];
const nameless = () => `${pick(['鉄くずの', '片目の', '早撃ち', '泣き虫', '鼠の', '三番目の', '笑わない', '寝不足の', '錆色の', '逆さの'])}${pick(['ハック', 'ゾイ', 'トーレ', 'ミゲラ', 'ドン', 'キリ', 'バラン', 'ウーゴ', 'セツ', 'ラダ'])}`;

export function acceptJob(s, place, id) {
  const list = s.boards[place]?.list || [];
  const job = list.find((entry) => entry.id === id);
  if (!job) return '依頼はもうない';
  if (s.jobs.length >= 4) return '依頼は4つまで';
  if (job.kind === 'deliver') {
    if (cargoRoom(s) < job.n) return `船倉に${job.n}個ぶんの空きがいる`;
    s.cargo[`box${job.id}`] = job.n;
  }
  s.boards[place].list = list.filter((entry) => entry !== job); job.from = place;
  s.jobs.push(job);
  return '';
}
export function dropJob(s, id) {
  s.jobs = s.jobs.filter((job) => job.id !== id);
  delete s.cargo[`box${id}`];
}
export function finishJob(s, job) {
  s.money += job.pay; earn(s, job.kind === 'bounty' ? EXP.bounty(job.level) : EXP.job(job.level || 1));
  trustJob(s, job); s.guild += job.kind === 'deliver' ? 1 : Math.ceil(job.level / 2);
  if (job.kind === 'bounty') { s.stats.bounties += 1; if (job.unique) s.caught = [...(s.caught || []), job.name]; }
  // 依頼をくれた星人と、届け先の星人に喜ばれる
  for (const id of new Set([SYSTEMS[job.from]?.people, job.kind === 'deliver' && SYSTEMS[job.system].people])) if (id) changeBond(s, id, DEEDS.job);
  dropJob(s, job.id);
}
// 港に着いたとき、届け先なら荷を渡す
export function deliverJobs(s, place) {
  const done = s.jobs.filter((job) => job.kind === 'deliver' && job.system === place);
  if (HULLS[activeShip(s).hull].line === 'fast') done.forEach((job) => { job.pay = Math.round(job.pay * TRAIT.fast.pay); });
  done.forEach((job) => finishJob(s, job));
  return done;
}

// 設計図に、いま積んでいる材料を納める。納めた数を返す
export function supplyPlan(s, id) {
  let sum = 0; s.works = s.works || {}; const box = s.works[id] = s.works[id] || {};
  for (const [good, n] of lacks(s, id)) { const put = Math.min(n, s.cargo[good] || 0); if (put) { takeCargo(s, good, put); box[good] = (box[good] || 0) + put; sum += put; } }
  return sum;
}

// ─────────────────────────────── 時間

export function tick(s, dt, news = () => {}) {
  s.clock += dt;
  const tell = (text, kind, event) => { note(s, text, kind); news(text, kind, event); };
  // 市場は、ゆっくり元の値段に戻りながら、ときどき揺れる
  s.sway = (s.sway ?? 20) - dt;
  const ease = Math.exp(-dt / TRADE.settle);
  for (const goods of Object.values(s.market)) for (const good of Object.keys(goods)) goods[good] *= ease;
  if (s.sway <= 0) {
    s.sway = 45 + Math.random() * 60;
    const place = pick(Object.keys(MARKETS));
    push(s, place, pick(Object.keys(MARKETS[place])), (Math.random() - 0.45) * 0.9);
  }
  fleetTick(s, dt, tell);
  if (s.base) baseTick(s, dt, tell);
}
export { ROLES };
