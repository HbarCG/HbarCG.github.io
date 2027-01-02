// AFTERGLOW：見つける仕組み。店の品ぞろえ・宇宙の信号・情報屋の話を、くじで決める。画面のことは知らない。
//
// くじは「記録の種 seed・場所・時間の区切り」から作るので、同じ時間なら何度開いても同じ結果になる。
// 覚えておくのは、もう買ったもの・見つけたものだけ（s.sold、s.found）。
import { SYSTEMS, MAKERS, SHARES, HULLS, GEAR, MODS, QUIRKS, gearOf } from './data.js';
import { trustBuyHull, trustBuyGear, know } from './trust.js';
import { shopTier, shopMaker, shopRate, hullBlock, gearBlock, makeShip, addCargo } from './state.js';
import { EXP, PLANS, earn, levelOf, hullLevel, gearLevel, isPlan, drawPlan, addShard, planBlock, planPrice } from './growth.js';

export const RESTOCK = 600;      // 店の品が入れかわるまでの秒数
export const DRIFT = 540;        // 宇宙の信号が入れかわるまでの秒数
const MAX_LEADS = 3;

// ─────────────────────────────── くじ

function dice(...keys) {
  let a = 2166136261;
  for (const ch of keys.join('/')) { a ^= ch.charCodeAt(0); a = Math.imul(a, 16777619); }
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (list, r) => list[Math.floor(r() * list.length)];
// 星系ごとの出回りやすさで、造船所をひとつ選ぶ
export function pickMaker(place, r = Math.random, except = null) {
  const list = Object.entries(SHARES[place] || SHARES.halba).filter(([id]) => id !== except);
  let at = r() * list.reduce((sum, [, n]) => sum + n, 0);
  for (const [id, n] of list) { at -= n; if (at <= 0) return id; }
  return list[0][0];
}

// 装備に、調整ちがいの印を付ける（付けられないものは、そのまま返す）
export function rollGear(base, r, least = 0) {
  const gear = GEAR[base], marks = Object.keys(MODS).filter((id) => MODS[id].slots.includes(gear.slot) && (MODS[id].keys || [MODS[id].key]).some((key) => gear[key] !== undefined));
  if (!marks.length || gear.unique) return base;
  const x = r(), n = Math.max(least, x < 0.45 ? 0 : x < 0.78 ? 1 : x < 0.95 ? 2 : 3);
  const list = marks.map((m) => [r(), m]).sort((a, b) => a[0] - b[0]).map((o) => o[1]);
  return n ? `${base}*${Array.from({ length: n }, (_, i) => list[i % list.length]).sort().join('.')}` : base;
}
// その造船所の、段の合う装備。なければ上の段（cap：ライセンスで見えている段まで）、それでもなければ、ほかの造船所からさがす
const capOf = (s) => Math.min(5, levelOf(s) + 2);
function pickGear(maker, low, high, r, cap = 5, may = () => true) {
  const fits = (top, by) => Object.keys(GEAR).filter((id) => { const g = GEAR[id]; return !g.unique && !isPlan(id) && g.tier >= low && g.tier <= top && (!by || g.by === by) && may(id); });
  return pick([fits(high, maker), fits(Math.min(cap, high + 1), maker), fits(Math.min(cap, high + 2), maker), fits(high)].find((list) => list.length), r);
}

// ─────────────────────────────── 店

const slotOf = (s, span, shift = 0) => Math.floor((s.clock + shift) / span);
// 港の品ぞろえ。標準品はいつもあり、そのほかは入れかわる。left は、次の入荷までの秒数
export function stockOf(s, place) {
  const w = slotOf(s, RESTOCK), r = dice(s.seed, place, w, 'stock'), top = Math.min(5, levelOf(s) + 1), tier = Math.min(shopTier(s, place), top), home = shopMaker(place), sold = s.sold?.[place]?.w === w ? s.sold[place].list : [], rate = shopRate(s, place);
  const gear = [];
  const wide = SYSTEMS[place].perk === 'bazaar';
  for (let i = 0; i < (wide ? 15 : 9) || (gear.length < 4 && i < 24); i += 1) {
    // 並ぶのは、いま買えるものだけ。段や信頼の足りない品は、店の奥にあることも教えてくれない
    const high = Math.min(top, Math.max(2, tier) + (r() < 0.12 ? 1 : 0)), may = (g) => !gearBlock(s, g), base = pickGear(pickMaker(place, r), Math.max(1, high - 1), high, r, top, may) || pickGear(home, 1, 2, r, 2, may), id = base && rollGear(base, r);
    if (id && !gear.some((o) => o.id === id)) gear.push({ id, lot: `g${i}`, price: Math.round((gearOf(id).price * rate * (0.88 + r() * 0.3)) / 50) * 50 });
  }
  const hulls = [], add = (hull, lot, quirk, used) => hulls.push({ hull, lot, quirk, used, price: Math.max(HULLS[hull].price * 0.5 + 600, Math.round((HULLS[hull].price * rate * (used ? 0.66 + r() * 0.14 : quirk ? 1.22 : 1)) / 100) * 100) });
  for (const hull of Object.keys(HULLS)) if (HULLS[hull].maker === home && !isPlan(hull)) { const on = r() < 0.55, special = r() < 0.16, quirk = pick(Object.keys(QUIRKS), r); if (place === 'yuran' || HULLS[hull].price <= 40000 || on) if (!hullBlock(s, hull)) add(hull, `h${hull}`, special ? quirk : null, false); }
  for (let i = 0; i < (wide ? 6 : 3); i += 1) {
    const cap = i ? 60000 + SYSTEMS[place].level * 40000 : 40000, near = (by) => Object.keys(HULLS).filter((id) => (!by || HULLS[id].maker === by) && HULLS[id].maker !== home && !HULLS[id].yard && !isPlan(id) && HULLS[id].price <= cap && !hullBlock(s, id) && !hulls.some((o) => o.hull === id)), own = near(pickMaker(place, r, home)), list = own.length ? own : near(), used = r() < 0.6, quirk = r() < 0.6 ? pick(Object.keys(QUIRKS), r) : null;
    if (list.length) add(pick(list, r), `x${i}`, quirk, used);
  }
  const open = (o) => !sold.includes(o.lot);
  return { gear: gear.filter(open), hulls: hulls.filter(open).sort((a, b) => a.price - b.price), left: RESTOCK - (s.clock % RESTOCK) };
}
const markSold = (s, place, lot) => { const w = slotOf(s, RESTOCK); s.sold = s.sold || {}; if (s.sold[place]?.w !== w) s.sold[place] = { w, list: [] }; s.sold[place].list.push(lot); };
// いつも買える標準品。クレイドルでは、ARSENALE の品もいつも並ぶ
export const standard = (s, place) => Object.keys(GEAR).filter((id) => GEAR[id].tier <= shopTier(s, place) && !gearBlock(s, id) && !GEAR[id].unique && !isPlan(id) && (GEAR[id].std || (place === 'yuran' && GEAR[id].by === 'arsenale')));

export function buyLot(s, place, lot) {
  const o = stockOf(s, place).gear.find((g) => g.lot === lot);
  if (!o || s.money < o.price || gearBlock(s, o.id)) return null;
  s.money -= o.price; s.stash.push(o.id); markSold(s, place, lot); trustBuyGear(s, o.id); return o.id;
}
export function buyHull(s, place, lot) {
  const o = stockOf(s, place).hulls.find((h) => h.lot === lot);
  if (!o || s.money < o.price || hullBlock(s, o.hull)) return null;
  s.money -= o.price; markSold(s, place, lot); trustBuyHull(s, o.hull); return addShip(s, o.hull, o.quirk, o.used ? 0.6 : 1);
}
export function addShip(s, hull, quirk = null, hp = 1) {
  const ship = makeShip(s.nextUid, hull); s.nextUid += 1; ship.hp = hp; if (quirk) ship.quirk = quirk;
  s.ships.push(ship); know(s, [hull]); return ship;
}

// ─────────────────────────────── 宇宙の信号

// 種類：wreck 漂流船 / cache 隠し荷 / trader 流しの商人。guard は、見張りの海賊の数
export const KINDS = { wreck: { en: 'DERELICT', name: '漂流船' }, cache: { en: 'PIRATE CACHE', name: '海賊の隠し荷' }, trader: { en: 'FREE TRADER', name: '流しの商人' } };
// 一点ものは、ライセンスが3になってから見つかる
const uniques = (s) => levelOf(s) < 3 ? [] : Object.keys(GEAR).filter((id) => GEAR[id].unique && !(s.relics || []).includes(id));

// 中身を決める。high は装備の段の上限
function treasure(s, place, kind, r, rich = false) {
  const level = SYSTEMS[place].level, high = Math.min(capOf(s), 2 + Math.floor(level / 2) + (rich ? 1 : 0)), maker = pickMaker(place, r), x = r();
  // 設計図のかけら。そろっていないものが、その星団にあるときだけ
  if (r() < (rich ? 0.5 : kind === 'cache' ? 0.45 : 0.34)) { const plan = drawPlan(s, place, r); if (plan) return { maker, plan, money: Math.round(80 * level * r()) }; }
  if (kind === 'cache') return { maker, gear: rollGear(pickGear(maker, Math.max(2, high - 1), high, r, capOf(s)), r, 1), money: Math.round((200 + level * 260) * (0.7 + r())), good: pick(['parts', 'medicine', 'wine', 'relic'], r), n: 2 + Math.floor(r() * 4) };
  if (x < 0.1 || (rich && x < 0.3)) { const list = Object.keys(HULLS).filter((id) => HULLS[id].maker === maker && !HULLS[id].yard && !isPlan(id) && hullLevel(id) <= levelOf(s) + 1 && HULLS[id].price <= (rich ? 90000 : 22000) + level * 9000); if (list.length) return { maker, hull: pick(list, r), quirk: pick(Object.keys(QUIRKS), r) }; }
  if (x > (rich ? 0.68 : 0.955)) { const list = uniques(s); if (list.length) { const gear = pick(list, r); return { maker: GEAR[gear].by, gear }; } }
  if (!rich && x > 0.83) return { maker, lead: true, money: Math.round(120 + level * 120 * r()) };
  return { maker, gear: rollGear(pickGear(maker, Math.max(2, high - 1), high, r, capOf(s)), r, rich ? 2 : 1), money: Math.round(100 * level * r()) };
}
// 港・門・岩場から離れた場所をさがす
function somewhere(place, r) {
  const sys = SYSTEMS[place], far = (at, from, d) => Math.hypot(at[0] - from[0], at[1] - from[1], at[2] - from[2]) > d;
  for (let i = 0; i < 40; i += 1) { const at = [(r() - 0.5) * 7000, (r() - 0.5) * 900, 300 - r() * 5200]; if (far(at, sys.station.pos, 1500) && far(at, sys.gate, 1300) && far(at, sys.belt, 1250)) return at; }
  return [3400, 300, -600];
}
// いまこの星系にある信号。情報屋から聞いた場所も、ここに混ざる
export function signalsOf(s, place) {
  if (s.story.ch < 1) return [];   // はじめての飛行では、まだ出さない
  const w = slotOf(s, DRIFT, 200), r = dice(s.seed, place, w, 'signal'), done = s.found?.[place]?.w === w ? s.found[place].list : [], list = [];
  for (let i = 0; i < (SYSTEMS[place].perk === 'graves' ? 6 : 3); i += 1) {
    const x = r(), kind = x < 0.52 ? 'wreck' : x < 0.78 ? 'cache' : 'trader', pos = somewhere(place, r), guard = kind === 'cache' ? 2 + Math.floor(r() * 2) : kind === 'wreck' && r() < 0.3 ? 2 : 0;
    list.push({ id: `${w}:${i}`, kind, pos, guard, ...(kind === 'trader' ? { maker: pickMaker(pick(Object.keys(SHARES), r), r) } : { load: treasure(s, place, kind, r) }) });
  }
  for (const lead of s.leads || []) if (lead.place === place) { const q = dice(s.seed, lead.id, 'lead'); list.push({ id: `L${lead.id}`, kind: 'wreck', lead: true, pos: somewhere(place, q), guard: 2 + Math.floor(q() * 2), load: lead.load }); }
  return list.filter((o) => !done.includes(o.id));
}
export function markFound(s, place, signal) {
  if (signal.lead) { s.leads = s.leads.filter((l) => `L${l.id}` !== signal.id); return; }
  const w = +signal.id.split(':')[0]; s.found = s.found || {}; if (s.found[place]?.w !== w) s.found[place] = { w, list: [] }; s.found[place].list.push(signal.id);
}
// 中身を受け取る。画面に出すために、手に入ったものの並びを返す
export function collect(s, place, signal) {
  const { load } = signal, got = []; markFound(s, place, signal); s.stats.finds = (s.stats.finds || 0) + 1; earn(s, EXP.find);
  if (load.plan) got.push({ plan: addShard(s, load.plan) });
  if (load.hull) got.push({ ship: addShip(s, load.hull, load.quirk, 0.4) });
  if (load.gear) {
    let id = load.gear; if (GEAR[id]?.unique) { if ((s.relics || []).includes(id)) id = rollGear('pulse3', dice(s.seed, signal.id), 3); else s.relics = [...(s.relics || []), id]; }
    s.stash.push(id); got.push({ gear: id });
  }
  if (load.money) { s.money += load.money; got.push({ money: load.money }); }
  if (load.good) { const n = addCargo(s, load.good, load.n); if (n) got.push({ good: load.good, n }); }
  if (load.lead) { const lead = addLead(s, Math.random); if (lead) got.push({ lead }); }
  return got;
}
// 賞金首は、設計図のかけらを持っていることが多い
export function bossPlan(s) { const id = Math.random() < 0.5 && drawPlan(s, s.place.system, Math.random); return id ? addShard(s, id) : null; }
// 賞金首の船から、装備がひとつ見つかることがある
export function bossGear(s, level) { if (Math.random() > 0.45) return null; const high = Math.min(capOf(s), 2 + Math.floor(level / 2.5)), id = rollGear(pickGear(pickMaker(s.place.system), Math.max(2, high - 1), high, Math.random, capOf(s)), Math.random, 1); s.stash.push(id); return id; }

// 流しの商人の品。よその星系の品を、少し高く売る。造船所の信頼がなくても買える
export function traderStock(s, signal) {
  const r = dice(s.seed, signal.id, 'trader'), out = [], sold = s.deal?.id === signal.id ? s.deal.list : [];
  for (let i = 0; i < 4; i += 1) { const top = Math.min(5, levelOf(s) + 1), high = Math.min(top, 3 + Math.floor(r() * 2.4)), id = rollGear(pickGear(signal.maker, high - 1, high, r, top), r, 1); if (!out.some((o) => o.id === id) && !gearBlock(s, id, true)) out.push({ id, price: Math.round((gearOf(id).price * (1.05 + r() * 0.25)) / 50) * 50 }); }
  return out.filter((o) => !sold.includes(o.id));
}
export function buyTrade(s, signal, id) {
  const o = traderStock(s, signal).find((g) => g.id === id); if (!o || s.money < o.price || gearBlock(s, id, true)) return false;
  s.money -= o.price; s.stash.push(id); if (s.deal?.id !== signal.id) s.deal = { id: signal.id, list: [] }; s.deal.list.push(id); return true;
}

// ─────────────────────────────── 情報屋

export function addLead(s, r) {
  s.leads = s.leads || []; if (s.leads.length >= MAX_LEADS) return null;
  const places = Object.keys(SYSTEMS).filter((id) => s.visited.includes(id) && id !== s.place.system); if (!places.length) return null;
  const place = pick(places, r), load = treasure(s, place, 'wreck', r, true);
  // 同じ一点ものの話が、ふたつ重ならないようにする
  if (GEAR[load.gear]?.unique && s.leads.some((l) => l.load.gear === load.gear)) load.gear = rollGear('pulse3', r, 2);
  s.leadNo = (s.leadNo || 0) + 1; const lead = { id: s.leadNo, place, load }; s.leads.push(lead); return lead;
}
// 設計図から造る。材料は使いきるので、もう1つ造るには、また集める
export function buildPlan(s, id) {
  if (planBlock(s, id)) return null;
  s.money -= planPrice(id); delete s.works[id];
  if (PLANS[id].kind === 'ship') return { ship: addShip(s, id) };
  s.stash.push(id); return { gear: id };
}

// その造船所の品が出回りやすい星系を、多い順に
export const placesOf = (maker) => Object.keys(SHARES).filter((id) => SHARES[id][maker]).sort((a, b) => SHARES[b][maker] - SHARES[a][maker]);
export const leadHint = (lead) => { const { load } = lead, m = MAKERS[load.maker].name; return load.plan ? '設計図のかけら' : load.hull ? `${m} の船` : GEAR[load.gear]?.unique ? `${m} の一点もの` : `${m} の装備`; };
// 酒場の情報屋。時間の区切りごとに、ひとつだけ話を売る
export function intel(s, place) {
  const w = slotOf(s, RESTOCK); if (s.told?.[place] === w || (s.leads || []).length >= MAX_LEADS) return null;
  const others = Object.keys(SYSTEMS).some((id) => s.visited.includes(id) && id !== place);
  return others ? { price: 400 + SYSTEMS[place].level * 250 } : null;
}
export function buyIntel(s, place) {
  const o = intel(s, place); if (!o || s.money < o.price) return null;
  const lead = addLead(s, dice(s.seed, place, slotOf(s, RESTOCK), 'intel')); if (!lead) return null;
  s.money -= o.price; s.told = { ...(s.told || {}), [place]: slotOf(s, RESTOCK) }; return lead;
}
