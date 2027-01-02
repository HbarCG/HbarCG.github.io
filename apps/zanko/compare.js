// AFTERGLOW：性能の見くらべ。船・装備・改造のどの画面でも、同じ見せ方にそろえる（増える ▲緑、減る ▼赤）。
import { HULLS } from './data.js';
import { shipStats } from './state.js';

// 名前・棒の長さの上限・小数の桁。max のない項目は、装備の行だけに出る
const STATS = {
  hull: { en: 'HULL', max: 2200 }, shield: { en: 'SHIELD', max: 1400 }, speed: { en: 'SPEED', max: 240 }, turn: { en: 'TURN', max: 3.6, fix: 1 },
  dps: { en: 'FIRE', max: 2600 }, volley: { en: 'MISSILE', max: 9000, of: (st) => (st.launcher?.dmg || 0) * st.missiles }, cargo: { en: 'CARGO', max: 420 },
  range: { en: 'RANGE', of: (st) => st.gun?.range || 1020 }, regen: { en: 'REGEN', fix: 1 }, boost: { en: 'BOOST', fix: 1 },
};
const ALWAYS = ['hull', 'shield', 'speed', 'turn', 'dps', 'cargo'];
// 装備の種類ごとに、変わらなくても出しておく項目
const OF_SLOT = { gun: ['dps'], launcher: ['volley'], shield: ['shield'], engine: ['speed', 'turn'], plate: ['hull'], device: [] };

const value = (st, key) => { const k = 10 ** (STATS[key].fix || 0); return Math.round((STATS[key].of ? STATS[key].of(st) : st[key] || 0) * k) / k; };
const show = (v, key) => (STATS[key].fix ? v.toFixed(STATS[key].fix) : v.toLocaleString('ja-JP'));
const change = (to, from, key) => { const d = to - from; return Math.abs(d) < 1e-9 ? '' : `<em class="${d > 0 ? 'gain' : 'loss'}">${d > 0 ? '▲' : '▼'}${show(Math.abs(d), key)}</em>`; };

// 船の性能の棒。base を渡すと、そこからの変わりようを「前 → 後 ▲差」で出す。棒は、増えたぶんが緑、減ったぶんが赤
// small は、場所をとらない形（数字に色を付けるだけ。差は changed() で出す）
export function meters(st, base = null, { hp = 1, title = '', small = false } = {}) {
  const wide = (v, key) => Math.min(100, Math.sqrt(v / STATS[key].max) * 100), full = base && !small, keys = full && (value(st, 'volley') || value(base, 'volley')) ? [...ALWAYS.slice(0, 5), 'volley', 'cargo'] : ALWAYS;
  const row = (key) => {
    const v = value(st, key), b = base ? value(base, key) : v, low = wide(Math.min(v, b), key), high = wide(Math.max(v, b), key), hurt = !base && key === 'hull' && hp < 0.995;
    return `<div><dt>${STATS[key].en}</dt><dd><i style="width:${hurt ? wide(v * hp, key) : low}%"></i>${v === b ? '' : `<u class="${v > b ? 'gain' : 'loss'}" style="left:${low}%;width:${Math.max(1.5, high - low)}%"></u>`}</dd><b class="${v > b ? 'gain' : v < b ? 'loss' : ''}">${full && v !== b ? `<small>${show(b, key)} →</small> ` : hurt ? `${show(Math.round(v * hp), key)}/` : ''}${show(v, key)}</b>${full ? change(v, b, key) || '<em></em>' : ''}</div>`;
  };
  return `${title ? `<p class="versus">${title}</p>` : ''}<dl class="meters${full ? ' versus' : base ? ' just' : ''}">${keys.map(row).join('')}</dl>`;
}
// 付けたとき・改造したときに、その船の数字がどうなるか
function effects(ship, next, keys) {
  const a = shipStats(ship), b = shipStats(next);
  return Object.keys(STATS).filter((key) => keys.includes(key) || value(a, key) !== value(b, key)).map((key) => `<span>${STATS[key].en}<b>${show(value(b, key), key)}</b>${change(value(b, key), value(a, key), key)}</span>`).join('');
}
export const fitEffects = (ship, slot, id) => effects(ship, { ...ship, fit: { ...ship.fit, [slot]: id } }, OF_SLOT[slot]);
export const tuneEffects = (ship, track) => effects(ship, { ...ship, tune: { ...ship.tune, [track]: ship.tune[track] + 1 } }, []);
// 付けかえた・改造したあとに、変わった数字だけを1行で
export const changed = (to, from) => Object.keys(STATS).filter((key) => value(to, key) !== value(from, key)).map((key) => `<span>${STATS[key].en} ${show(value(from, key), key)} → <b>${show(value(to, key), key)}</b>${change(value(to, key), value(from, key), key)}</span>`).join('');
// まだ持っていない船を、いまの装備で飛ばしたときの性能
export const trial = (hull, fit, quirk = null) => shipStats({ hull, quirk, fit, tune: { body: 0, drive: 0, hold: 0 } });
export const versus = (from, to) => `${HULLS[from].en} → <b>${HULLS[to].en}</b>`;
