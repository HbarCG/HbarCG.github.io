// AFTERGLOW：育つ仕組み。ライセンス（経験で上がる段）と、設計図（かけらを集めて造る品）。画面のことは知らない。
//
// 店の船と装備は、ライセンスの段で少しずつ買えるようになる。段が上がる速さは LICENSE、船の段の分け方は HULL_STEPS で変えられる。
// 設計図の品は店に並ばない。かけら → 材料とお金 → SHIPYARD の BUILD で造る。足すときは PLANS に1行足す。
import { HULLS, gearOf, SYSTEMS, CLUSTERS } from './data.js';

// ─────────────────────────────── ライセンス

// それぞれの段に上がるのに要る経験
export const LICENSE = [0, 150, 450, 1000, 1900, 3200];
// 船の値段がここまでなら、段 1・2・3…。それより高い船は、いちばん上の段
const HULL_STEPS = [15000, 40000, 80000, 125000, 200000];
// 経験の入り方
export const EXP = { star: 20, find: 8, kill: 4, profit: 0.01, chapter: (ch) => 40 + 20 * ch, job: (level) => 10 + level * 8, bounty: (level) => 20 + level * 16 };

export const levelOf = (s) => LICENSE.filter((n) => (s.license || 0) >= n).length;
export const topLevel = LICENSE.length;
// いまの段の中で、どこまで進んだか（0〜1）
export const levelRate = (s) => { const lv = levelOf(s), from = LICENSE[lv - 1], to = LICENSE[lv]; return to ? (s.license - from) / (to - from) : 1; };
export function earn(s, n) { s.license = Math.round(((s.license || 0) + n) * 100) / 100; }
// 船と装備に要る段。装備は、ライセンスよりひとつ上の段まで買える
export const hullLevel = (id) => { const at = HULL_STEPS.findIndex((n) => HULLS[id].price <= n); return at < 0 ? topLevel : at + 1; };
export const gearLevel = (id) => Math.max(1, (gearOf(id)?.tier || 1) - 1);
// 前の版の記録には経験がないので、これまでの足あとから決める
export function pastLicense(s) {
  let n = (s.visited?.length || 1) * EXP.star - EXP.star + (s.stats?.kills || 0) * EXP.kill + (s.stats?.bounties || 0) * EXP.bounty(3) + (s.guild || 0) * 15 + Math.min(900, Math.max(0, s.stats?.profit || 0) * EXP.profit);
  for (let ch = 0; ch < (s.story?.ch || 0); ch += 1) n += EXP.chapter(ch);
  return Math.round(n);
}

// ─────────────────────────────── 設計図

// in 見つかる星団 / parts 要るかけらの数 / goods 要る材料。お金は、品の値段の半分（造って売っても、もうからない）
const ship = (place, goods) => ({ kind: 'ship', in: place, parts: 3, goods }), gear = (place, goods) => ({ kind: 'gear', in: place, parts: 2, goods });
export const PLANS = {
  ankou: ship('frontier', { metal: 40, parts: 24, relic: 4 }), drain4: gear('frontier', { parts: 12, medicine: 8 }),
  kyozou: ship('home', { metal: 80, parts: 30, honey: 20 }), spare4: gear('home', { honey: 14, parts: 10 }),
  golmH: ship('golm', { ore: 60, metal: 40, geode: 14 }), titan: ship('golm', { metal: 60, geode: 20, blade: 12 }), strata4: gear('golm', { ore: 40, geode: 6 }),
  selkH: ship('selk', { water: 60, parts: 20, pearl: 12 }), kraken: ship('selk', { parts: 30, pearl: 16, fossil: 6 }), tide4: gear('selk', { water: 40, pearl: 6 }),
  vrasH: ship('vras', { metal: 40, blade: 20, parts: 16 }), sting4: gear('vras', { blade: 8, medicine: 8 }), wing4: gear('vras', { blade: 8, parts: 10 }),
  fiolH: ship('fiol', { water: 50, honey: 20, spore: 16 }), seed4: gear('fiol', { spore: 10, honey: 10 }),
  lumeH: ship('lume', { prism: 14, parts: 20, relic: 4 }), aether: ship('lume', { prism: 20, medicine: 20, parts: 20 }), ray4: gear('lume', { prism: 7, parts: 10 }),
  seraph: ship('drift', { relic: 14, fossil: 12, prism: 14 }), sunfall: gear('drift', { relic: 8, fossil: 6 }),
};
export const isPlan = (id) => id in PLANS;
export const planPrice = (id) => Math.round((PLANS[id].kind === 'ship' ? HULLS[id] : gearOf(id)).price * 0.5);
export const planLevel = (id) => (PLANS[id].kind === 'ship' ? hullLevel(id) : gearLevel(id));
export const shardsOf = (s, id) => s.plans?.[id] || 0;
export const planDone = (s, id) => shardsOf(s, id) >= PLANS[id].parts;
// その星系で見つかる、まだそろっていない設計図を、くじでひとつ。集めかけのものが出やすい
export function drawPlan(s, place, r) {
  const list = Object.keys(PLANS).filter((id) => PLANS[id].in === SYSTEMS[place].cluster && !planDone(s, id)).flatMap((id) => (shardsOf(s, id) ? [id, id, id] : [id]));
  return list.length ? list[Math.floor(r() * list.length)] : null;
}
export function addShard(s, id) { s.plans = s.plans || {}; if (!planDone(s, id)) s.plans[id] = shardsOf(s, id) + 1; return { id, n: s.plans[id], of: PLANS[id].parts }; }
// 納めた材料と、まだ足りない材料
export const stockedFor = (s, id, good) => s.works?.[id]?.[good] || 0;
export const lacks = (s, id) => Object.entries(PLANS[id].goods).map(([good, n]) => [good, n - stockedFor(s, id, good)]).filter(([, n]) => n > 0);
export function planBlock(s, id) {
  if (!planDone(s, id)) return 'かけらが足りない';
  if (lacks(s, id).length) return '材料が足りない';
  if (levelOf(s) < planLevel(id)) return `LICENSE ${planLevel(id)}`;
  return s.money < planPrice(id) ? 'お金が足りない' : '';
}
export const clusterName = (id) => CLUSTERS[PLANS[id].in].en;
