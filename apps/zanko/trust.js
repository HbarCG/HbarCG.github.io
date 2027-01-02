// AFTERGLOW：造船所の信頼。足りないうちは、その船と装備は店に出てこない（あることも、画面では分からない）。
// 人間の造船所は、その星系で働く・商う・品を買うと上がる（s.trust、0〜100）。星人の造船所は、その星人の好感をそのまま使う。
// 船ごとの要る信頼は HULL_TRUST で変えられる。画面のことは知らない。
import { HULLS, MAKERS, SHARES, BOND, gearOf } from './data.js';
import { isPlan, levelOf, hullLevel } from './growth.js';

// 1隻めは会ってすぐ、あとは少しずつ。ここにない船（星人の船）は FRIEND から
const HULL_TRUST = {
  kasasagi: 0, tsubame: 10, umiu: 24, mozu: 38, oowashi: 72,
  anaguma: 24, inoshishi: 38, oozuno: 52, yamaarashi: 66, oomogura: 78,
  hayate: 28, nowaki: 42, kogarashi: 56, kamaitachi: 72,
  shirotae: 38, shirasagi: 52, shiranui: 66, shiratsuyu: 80,
  fugu: 24, okoze: 42, utsubo: 60, tobiuo: 76,
  hagane: 20, kurogane: 40, akagane: 60,
};
// 装備は、段ごとに要る信頼（I〜V）。標準品には要らない
const GEAR_TRUST = [0, 8, 24, 44, 66];
// 上がり方
const GAIN = { deliver: 2.5, job: 4, bounty: 6, kill: 0.5, profit: 700, profitMax: 2, hull: 7, gear: 4000, gearMax: 4, build: 6 };
export const TRUST_START = { holloway: 10 };

export const trustOf = (s, maker) => (MAKERS[maker].people ? s.rel?.[MAKERS[maker].people] ?? 0 : s.trust?.[maker] ?? 0);
export const hullTrust = (id) => HULL_TRUST[id] ?? BOND.friend;
export const gearTrust = (id) => { const g = gearOf(id); return g.std ? 0 : GEAR_TRUST[g.tier - 1]; };
export const trustsHull = (s, id) => trustOf(s, HULLS[id].maker) >= hullTrust(id);
export const trustsGear = (s, id) => trustOf(s, gearOf(id).by) >= gearTrust(id);

// 造船所ひとつの信頼を動かす。高くなるほど、上がりにくい。星人の造船所は、好感のほうで動く
export function raiseTrust(s, maker, n) {
  if (MAKERS[maker].people || n <= 0) return;
  s.trust = s.trust || { ...TRUST_START }; const was = s.trust[maker] || 0; s.trust[maker] = Math.min(100, Math.round((was + n * (1 - was / 140)) * 10) / 10);
}
// その星系で働いたとき：そこで多く扱われている造船所ほど、よく上がる
export function raiseAt(s, place, n) { for (const [maker, share] of Object.entries(SHARES[place] || {})) if (maker !== 'arsenale' || s.base) raiseTrust(s, maker, n * Math.min(1, share / 60)); }
export const trustJob = (s, job) => { const n = GAIN[job.kind] || GAIN.job; if (job.kind === 'deliver') { raiseAt(s, job.from, n); raiseAt(s, job.system, n); } else raiseAt(s, job.from || job.system, n); };
export const trustSale = (s, place, profit) => raiseAt(s, place, Math.min(GAIN.profitMax, Math.max(0, profit) / GAIN.profit));
export const trustKill = (s, place) => raiseAt(s, place, GAIN.kill);
export const trustBuyHull = (s, hull) => raiseTrust(s, HULLS[hull].maker, GAIN.hull);
export const trustBuyGear = (s, id) => raiseTrust(s, gearOf(id).by, Math.min(GAIN.gearMax, gearOf(id).price / GAIN.gear));
export const trustBuild = (s) => raiseTrust(s, 'arsenale', GAIN.build);

// 付き合いのある造船所だけが、画面に出る
export const metMaker = (s, id) => (MAKERS[id].people ? s.met.includes(MAKERS[id].people) : id === 'holloway' || (id === 'arsenale' ? Boolean(s.base) : s.visited.includes(MAKERS[id].at) || trustOf(s, id) > 0) || (s.known || []).some((h) => HULLS[h].maker === id));
// 次に見せてもらえる船が出てくる信頼。もうなければ null（何が出てくるかは、教えない）
export const nextTrust = (s, maker) => { const t = trustOf(s, maker), list = Object.keys(HULLS).filter((id) => HULLS[id].maker === maker && !isPlan(id) && hullTrust(id) > t).map(hullTrust); return list.length ? Math.min(...list) : null; };
// いま店で見せてもらえる船（設計図の船は、どの店にもない）
export const shownHulls = (s) => Object.keys(HULLS).filter((id) => !isPlan(id) && trustsHull(s, id) && levelOf(s) >= hullLevel(id) && (!HULLS[id].yard || (s.base?.mods.yard || 0) >= HULLS[id].yard));
// 図鑑に載る船：店で見たか、手に入れたもの
export function know(s, ids) { s.known = s.known || []; for (const id of ids) if (!s.known.includes(id)) s.known.push(id); }
// 前の版の記録には信頼がないので、これまでの足あとから決める。もう持っている船の造船所には、その船のぶんの信頼がある
export function pastTrust(s) {
  s.trust = {}; for (const [id, m] of Object.entries(MAKERS)) if (!m.people) s.trust[id] = Math.min(70, (id === 'holloway' ? 10 : 0) + (s.visited?.includes(m.at) ? (s.story?.ch || 0) * 5 + Math.min(20, (s.guild || 0)) : 0));
  for (const ship of s.ships) { const { maker } = HULLS[ship.hull]; if (!MAKERS[maker].people) s.trust[maker] = Math.max(s.trust[maker], hullTrust(ship.hull)); }
  know(s, s.ships.map((o) => o.hull)); know(s, shownHulls(s).filter((id) => s.visited?.includes(MAKERS[HULLS[id].maker].at)));
}
