// 無音潜航：育成と収集の決まりごと。数値と計算だけで、画面のことは知らない。
//
// 艦の練度・装備・塗装・勲章・任務・階級と、記録（セーブ）の形をここで決める。
// お金は一切かからない。期限つきの報酬や、日ごとの参加をうながす仕組みも入れない。
import { SUBS, SUB_ORDER, LINES, SHIPS, SHIP_ORDER, STAGES, STAGE_TIERS, TIERS, inTier } from './data.js';
import { MISSIONS } from './story.js';
import { MODES } from './modes.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ─────────────────────────────── 性能の項目
// どれも「大きいほど良い」。HPの上乗せはなく、すべて海戦の計算に入る値を少し良くするだけ
// roll は装備のおまけ性能の基準の大きさ、cap はひとつの艦で積み上げられる上限
export const STATS = {
  noise: { name: '静粛', unit: 'dB', roll: 0.35, cap: 9 },
  ear: { name: '聴音', unit: 'dB', roll: 0.35, cap: 9 },
  echo: { name: '反射低減', unit: 'dB', roll: 0.6, cap: 10 },
  guide: { name: '照準の速さ', unit: '%', roll: 5, cap: 120 },
  cav: { name: '泡の抑制', unit: '%', roll: 2.5, cap: 50 },
  speed: { name: '速力', unit: '%', roll: 1.5, cap: 25 },
  turn: { name: '旋回', unit: '%', roll: 3, cap: 60 },
  battery: { name: '電池', unit: '%', roll: 8, cap: 200 },
  reload: { name: '装填', unit: '%', roll: 3.5, cap: 100 },
  seeker: { name: '魚雷の捕捉距離', unit: '%', roll: 3, cap: 60 },
  wise: { name: '囮を見破る力', unit: '%', roll: 6, cap: 200 },
  warhead: { name: '弾頭', unit: '%', roll: 3.5, cap: 70 },
  hull: { name: '船殻の守り', unit: '%', roll: 2.5, cap: 45 },
  pump: { name: '排水と応急', unit: '%', roll: 7, cap: 200 },
  depth: { name: '潜れる深さ', unit: '%', roll: 2.5, cap: 40 },
  decoys: { name: '囮', unit: '個', roll: 0.5, cap: 10 },
};
export const statText = (key, value) => `${STATS[key].name} +${STATS[key].unit === 'dB' ? value.toFixed(1) : Math.max(1, Math.round(value))}${STATS[key].unit}`;

export function addMods(...list) {
  const sum = {};
  for (const mods of list) for (const [key, value] of Object.entries(mods || {})) sum[key] = (sum[key] || 0) + value;
  for (const key of Object.keys(sum)) sum[key] = Math.min(sum[key], STATS[key].cap);
  return sum;
}

// 艦のもとの性能に、強化を反映した写しを作る。頂点の艦は、生まれつきの持ち味（gift）も足す
export function applyMods(spec, mods = {}) {
  const m = (key) => (mods[key] || 0) + ((spec.gift && spec.gift[key]) || 0);
  const up = (key) => 1 + m(key) / 100;
  return {
    ...spec,
    noise: spec.noise - m('noise'),
    ear: spec.ear + m('ear'),
    towed: spec.towed ? spec.towed + m('ear') : 0,
    echo: spec.echo - m('echo'),
    vmax: spec.vmax * up('speed'),
    battery: spec.battery * up('battery'),
    reload: spec.reload / up('reload'),
    hull: spec.hull * (1 - m('hull') / 100),
    pump: spec.pump * up('pump'),
    test: Math.round(spec.test * up('depth')),
    crush: Math.round(spec.crush * up('depth')),
    decoys: spec.decoys + Math.round(m('decoys')),
    crew: up('pump'),
    guide: up('guide'),
    cav: up('cav'),
    turn: up('turn'),
    seeker: up('seeker'),
    wise: up('wise'),
    warhead: up('warhead'),
  };
}

// 作戦の段階が進むと、敵の艦も鍛えられている（味方はその6割）。はじめの2段階では、敵の艦は整備が悪い
export function stageMods(stage, share = 1) {
  const k = stage >= 3 ? (stage - 3) * share : share === 1 ? (stage - 3) * 2 : 0;
  return { noise: k * 0.45, ear: k * 0.45, guide: k * 5, reload: k * 4.5, hull: k * 2, seeker: k * 2.5, pump: k * 6, wise: k * 6 };
}

// ─────────────────────────────── 装備

export const RARITY = [
  { name: '並', color: '#a9bcbc', power: 1, scrap: 6, up: 5 },
  { name: '良', color: '#6fd391', power: 1.3, scrap: 14, up: 8 },
  { name: '希少', color: '#5cb6ff', power: 1.65, scrap: 34, up: 13 },
  { name: '精鋭', color: '#c792ff', power: 2.1, scrap: 90, up: 22 },
  { name: '伝説', color: '#ffc545', power: 2.7, scrap: 260, up: 36 },
];
export const SLOTS = {
  sonar: { name: 'ソナー', pool: ['ear', 'guide', 'wise', 'seeker'] },
  quiet: { name: '静粛', pool: ['noise', 'echo', 'cav', 'ear'] },
  engine: { name: '機関', pool: ['speed', 'turn', 'cav', 'battery', 'noise'] },
  weapon: { name: '水雷', pool: ['reload', 'seeker', 'warhead', 'wise', 'guide'] },
  hull: { name: '船体', pool: ['hull', 'pump', 'depth', 'decoys', 'echo'] },
};
// main は [項目, 並のときの値]。only: 4 は伝説だけで見つかる一品もの
export const GEAR = {
  bowarray: { slot: 'sonar', name: '艦首ソナー改', main: ['ear', 0.9], text: '艦首に並べた受波器の数を増やす。遠くの音が聞こえる。' },
  flank: { slot: 'sonar', name: '側面アレイ', main: ['guide', 13], text: '船体の横に長く並べたソナー。方位の変化から距離を早く割り出す。' },
  thinline: { slot: 'sonar', name: '細径曳航アレイ', main: ['ear', 1], text: '細いケーブルの先で、自艦の音から離れて聞く。' },
  broadband: { slot: 'sonar', name: '広帯域解析装置', main: ['guide', 15], text: '雑音のなかから相手の推進器の音だけを拾い出す。' },
  sofar: { slot: 'sonar', name: '深海の耳', main: ['ear', 1.25], only: 4, text: '音がもっとも遠くまで届く層を読む、一点ものの聴音装置。' },

  tiles: { slot: 'quiet', name: '吸音タイル', main: ['noise', 0.9], text: 'ゴムの板で船体を覆い、中の音をもらさない。' },
  raft: { slot: 'quiet', name: '二重防振台座', main: ['noise', 1], text: '機械を丸ごと浮かせた台に載せ、振動を船体へ伝えない。' },
  coating: { slot: 'quiet', name: '反射低減塗覆', main: ['echo', 1.6], text: '探信音をのみこみ、返りを弱める。' },
  bearing: { slot: 'quiet', name: '静音ポンプ', main: ['noise', 0.8], text: 'いちばんうるさい循環ポンプを作り直したもの。' },
  hush: { slot: 'quiet', name: '無響の衣', main: ['noise', 1.25], only: 4, text: '海より静かだと言われた艦からはがされた被覆。' },

  screw: { slot: 'engine', name: '七翼スキュー推進器', main: ['cav', 7], text: '三日月形に反った羽根。速く回しても泡が出にくい。' },
  turbine: { slot: 'engine', name: '高出力主機', main: ['speed', 4], text: '最大速力が上がる。逃げ足がちがう。' },
  lithium: { slot: 'engine', name: '大容量電池', main: ['battery', 24], text: '通常動力艦が長く速く走れる。原子力艦ではおまけの性能だけが働く。' },
  xrudder: { slot: 'engine', name: '高速舵機', main: ['turn', 9], text: '大きな舵をすばやく切る。魚雷をよけやすい。' },
  jet: { slot: 'engine', name: '幻の噴流推進器', main: ['cav', 9], only: 4, text: '試作だけで終わったはずの、泡を出さない推進器。' },

  loader: { slot: 'weapon', name: '急速装填装置', main: ['reload', 9], text: '油圧で魚雷を押し込む。次の1本が早い。' },
  fiber: { slot: 'weapon', name: '光ファイバー誘導線', main: ['seeker', 8], text: '魚雷の耳と艦の計算機をつなぎ、遠くから捕捉する。' },
  heavy: { slot: 'weapon', name: '大型弾頭', main: ['warhead', 9], text: '炸薬を増やし、開ける穴を大きくする。' },
  logic: { slot: 'weapon', name: '対囮信号処理', main: ['wise', 18], text: '囮の泡と本物の艦を聞き分ける。' },
  trident: { slot: 'weapon', name: '海神の銛', main: ['warhead', 12], only: 4, text: '撃沈の記録だけが残る、出どころのわからない魚雷改造。' },

  frame: { slot: 'hull', name: '高張力鋼隔壁', main: ['hull', 6.5], text: '爆発で開く穴を小さくする。' },
  pumps: { slot: 'hull', name: '大容量排水ポンプ', main: ['pump', 18], text: '排水と、破れ目をふさぐ作業が速くなる。' },
  pressure: { slot: 'hull', name: '耐圧殻の補強', main: ['depth', 6], text: 'より深くまで潜れる。' },
  launcher: { slot: 'hull', name: '囮発射機', main: ['decoys', 1.3], text: '積める囮が増える。' },
  ark: { slot: 'hull', name: '不沈の守り札', main: ['hull', 9], only: 4, text: 'すべての海戦から帰ってきた艦の、艦長室にあった札。' },
};
export const GEAR_IDS = Object.keys(GEAR);
export const MAX_PLUS = 10;

export function rollGear(rarity, rand, base) {
  const pick = base || (() => { const list = GEAR_IDS.filter((id) => (GEAR[id].only || 0) <= rarity && (GEAR[id].only !== 4 || rand() < 0.75)); return list[Math.floor(rand() * list.length)]; })();
  const pool = SLOTS[GEAR[pick].slot].pool.filter((key) => key !== GEAR[pick].main[0]);
  const subs = [];
  for (let i = 0; i < Math.min(rarity, pool.length); i += 1) {
    const [key] = pool.splice(Math.floor(rand() * pool.length), 1);
    subs.push([key, +(STATS[key].roll * RARITY[rarity].power * (0.7 + rand() * 0.6)).toFixed(2)]);
  }
  return { id: `g${Date.now().toString(36)}${Math.floor(rand() * 1e9).toString(36)}`, base: pick, rarity, plus: 0, subs };
}
export function gearMods(item) {
  const [key, value] = GEAR[item.base].main;
  const mods = { [key]: value * RARITY[item.rarity].power * (1 + item.plus * 0.1) };
  for (const [sub, amount] of item.subs) mods[sub] = (mods[sub] || 0) + amount * (1 + item.plus * 0.05);
  return mods;
}
// 装備のよさを1つの数字にしたもの（見くらべるための目安）
export const gearScore = (item) => Math.round(Object.entries(gearMods(item)).reduce((sum, [key, value]) => sum + value / STATS[key].roll, 0) * 10);
export const upCost = (item) => RARITY[item.rarity].up * (item.plus + 1);
export const scrapValue = (item) => RARITY[item.rarity].scrap + Math.round(RARITY[item.rarity].up * item.plus * (item.plus + 1) * 0.3);
// 強化は必ず成功する。ときどき2段上がる
export function upgradeGear(item, rand) { const great = rand() < 0.15 && item.plus < MAX_PLUS - 1; item.plus += great ? 2 : 1; return great; }

// ─────────────────────────────── 塗装（見た目だけ。性能は変わらない）
// colors は [上面, 模様, 下面]
export const PAINTS = {
  black: { name: '艦隊黒', rarity: 0, pattern: 'plain', colors: ['', '', ''], text: 'もとの色。' },
  slate: { name: '石板灰', rarity: 0, pattern: 'plain', colors: ['#4a555b', '', '#5a2620'], text: '曇り空の海面にまぎれる灰色。' },
  navy: { name: '濃紺', rarity: 0, pattern: 'plain', colors: ['#1d3355', '', '#1a2233'], text: '昼の深みにとける青。' },
  olive: { name: '沿岸緑', rarity: 1, pattern: 'plain', colors: ['#46523a', '', '#5a2620'], text: '浅い海の藻の色。' },
  twotone: { name: '二色塗り', rarity: 1, pattern: 'half', colors: ['#2b3336', '#7d8a8c', '#7d8a8c'], text: '上は暗く、下は明るく。魚と同じ隠れ方。' },
  rust: { name: '歴戦の錆', rarity: 1, pattern: 'blotch', colors: ['#2f3231', '#7a4427', '#5a2620'], text: '長い航海のあと。' },
  arctic: { name: '氷海白', rarity: 2, pattern: 'blotch', colors: ['#aebdc2', '#6f858d', '#41525a'], text: '流氷の下にひそむための白。' },
  baltic: { name: '波形迷彩', rarity: 2, pattern: 'waves', colors: ['#38505c', '#1c2a33', '#27343b'], text: '海面のゆらぎを写した模様。' },
  shark: { name: '鮫', rarity: 2, pattern: 'shark', colors: ['#26323c', '#dfe6e6', '#dfe6e6'], text: '艦首に歯をむいた、縁起かつぎ。' },
  dazzle: { name: '幻惑迷彩', rarity: 3, pattern: 'dazzle', colors: ['#d7dcda', '#15191c', '#2a4a66'], text: '隠すのではなく、向きと速さを見誤らせる縞。' },
  tiger: { name: '虎', rarity: 3, pattern: 'waves', colors: ['#b4702a', '#17130f', '#3a2412'], text: '名高い艦長だけが許された柄。' },
  aurora: { name: '極光', rarity: 4, pattern: 'aurora', colors: ['#12283a', '#3fe0b0', '#6a4bd0'], text: '北の海の下から見た空。' },
  gold: { name: '黄金艦', rarity: 4, pattern: 'plain', colors: ['#c79a35', '', '#7a4a16'], text: '静けさには何の役にも立たない。' },
  dawn: { name: '沈黙の朝', rarity: 4, pattern: 'aurora', only: 'story', colors: ['#2a2350', '#ff9a4a', '#d0486a'], text: '最後の作戦を果たした艦だけがまとう、夜明けの色。' },
};
export const PAINT_IDS = Object.keys(PAINTS);

// ─────────────────────────────── 引き揚げた箱
// rates は、並・良・希少・精鋭・伝説が出る割合。画面にもこのまま出す
export const BOXES = {
  salvage: { name: '引き揚げ箱', color: '#8fb0ae', rates: [0.46, 0.34, 0.15, 0.045, 0.005], paint: 0.2, parts: [8, 18] },
  naval: { name: '軍需箱', color: '#5cb6ff', rates: [0, 0.48, 0.36, 0.14, 0.02], paint: 0.3, parts: [20, 40] },
  secret: { name: '機密箱', color: '#ffc545', rates: [0, 0, 0.52, 0.4, 0.08], paint: 0.45, parts: [50, 90] },
};
export const PITY = 10;   // 精鋭以上が出ないまま箱を開けつづけても、この数で必ず出る

function drawRarity(rates, rand) {
  let left = rand();
  for (let i = 0; i < rates.length; i += 1) { left -= rates[i]; if (left < 0) return i; }
  return rates.length - 1;
}

// 箱を1つ開ける。出たものを記録に入れ、画面に見せる一覧を返す
export function openBox(save, kind, rand = Math.random) {
  const box = BOXES[kind];
  save.boxes[kind] -= 1;
  save.dry += 1;
  const got = [];
  for (let i = 0; i < 2; i += 1) {
    let rarity = drawRarity(box.rates, rand);
    if (i === 1 && save.dry >= PITY && !got.some((one) => one.rarity >= 3)) rarity = Math.max(3, rarity);
    // はじめの1箱は、必ず希少以上がひとつ入っている
    if (i === 1 && save.count.boxes === 0 && !got.some((one) => one.rarity >= 2)) rarity = Math.max(2, rarity);
    const item = rollGear(rarity, rand);
    const fresh = !(save.seen[item.base] || []).includes(rarity);
    keepGear(save, item);
    got.push({ type: 'gear', item, rarity, fresh });
  }
  if (rand() < box.paint) {
    const rarity = drawRarity(box.rates, rand);
    const list = PAINT_IDS.filter((id) => id !== 'black' && !PAINTS[id].only && PAINTS[id].rarity === rarity);
    const paint = list[Math.floor(rand() * list.length)];
    const fresh = !save.paints.includes(paint);
    if (fresh) save.paints.push(paint);
    const parts = fresh ? 0 : RARITY[rarity].scrap;   // 持っている塗装は、部品に変わる
    save.parts += parts;
    got.push({ type: 'paint', paint, rarity, fresh, parts });
  }
  const parts = Math.round(box.parts[0] + rand() * (box.parts[1] - box.parts[0]));
  save.parts += parts;
  got.push({ type: 'parts', parts, rarity: 0 });
  save.count.boxes += 1;
  if (got.some((one) => one.type === 'gear' && one.rarity >= 3)) save.dry = 0;
  return got.sort((a, b) => (a.type === 'parts' ? -1 : b.type === 'parts' ? 1 : a.rarity - b.rarity));
}
export function keepGear(save, item) {
  save.items.push(item);
  const seen = save.seen[item.base] ||= [];
  if (!seen.includes(item.rarity)) seen.push(item.rarity);
}

// ─────────────────────────────── 艦の練度と強化

export const MAX_LEVEL = 20;
export const levelNeed = (level) => 150 + level * 100;   // 次の練度までに要る経験
export const LEVEL_NAMES = [[20, '名艦'], [15, '歴戦'], [10, '精鋭'], [5, '熟練'], [1, '新造']];
export const levelName = (level) => LEVEL_NAMES.find(([at]) => level >= at)[1];
// 練度が1上がるごとに1点。5つの系統に、それぞれ5段まで振り分ける（いつでも無料で振り直せる）
export const TREES = {
  hush: { name: '静粛', text: '音をもらさない', each: { noise: 0.4, cav: 2.5 }, last: { echo: 2 } },
  ears: { name: '聴音', text: '先に聞きつける', each: { ear: 0.45, guide: 7 }, last: { guide: 15 } },
  power: { name: '機関', text: '速く、よく曲がる', each: { speed: 1.8, turn: 4, battery: 9 }, last: { cav: 6 } },
  arms: { name: '水雷', text: '早く込め、よく当てる', each: { reload: 5, seeker: 3 }, last: { warhead: 12 } },
  guard: { name: '応急', text: '沈みにくい', each: { pump: 10, hull: 2.5 }, last: { decoys: 2 } },
};
export const TREE_MAX = 5;
export function treeMods(points = {}) {
  const list = [];
  for (const [id, n] of Object.entries(points)) {
    if (!TREES[id]) continue;
    list.push(Object.fromEntries(Object.entries(TREES[id].each).map(([key, value]) => [key, value * n])));
    if (n >= TREE_MAX) list.push(TREES[id].last);
  }
  return addMods(...list);
}
export const boatOf = (save, id) => (save.boats[id] ||= { level: 1, exp: 0, points: {}, name: '', paint: 'black', kills: 0, fights: 0, fit: {} });
// 改装：戦功をはらって、強化点を1つ足す。1隻につき5回まで。上の格の艦ほど、回を重ねるほど高い
export const REFIT_MAX = 5;
export const refitCost = (save, id) => 250 * TIERS[id] * ((boatOf(save, id).refit || 0) + 1);
export const canRefit = (save, id) => save.owned.includes(id) && (boatOf(save, id).refit || 0) < REFIT_MAX && save.merit >= refitCost(save, id);
export const freePoints = (boat) => boat.level - 1 + (boat.refit || 0) - Object.values(boat.points).reduce((sum, n) => sum + n, 0);
export const itemOf = (save, id) => save.items.find((item) => item.id === id);
// ─────────────────────────────── 部隊の力
// 艦ごとの練度とは別に、部隊ぜんぶで分けあう力。系統ごとに1つあり、その系統の艦で戦ったときだけ上がる。
// 上がった力は、どの艦に乗っても効く（遭遇戦の味方にも半分）。いろいろな系統に乗るほど、部隊が強くなる
export const CORPS = {
  base: { name: '教導', icon: 'wheel', color: '#e8dcc0', text: '乗員を育てる力', each: {}, learn: 4 },
  quiet: { name: '隠密', text: '音をもらさない力', each: { noise: 0.2, echo: 0.2 } },
  hunt: { name: '索敵', text: '先に聞きつけ、ねらう力', each: { ear: 0.2, guide: 3 } },
  fast: { name: '機動', text: '静かに速く走る力', each: { speed: 0.8, cav: 1.5 } },
  tough: { name: '応急', text: '沈まない力', each: { pump: 5, hull: 1 } },
  deep: { name: '潜航', text: '深く潜り、よく曲がる力', each: { depth: 1.5, turn: 2 } },
  missile: { name: '砲雷', text: '早く込め、強く撃つ力', each: { reload: 2.5, warhead: 1.5 } },
};
for (const [id, line] of Object.entries(LINES)) Object.assign(CORPS[id], { icon: line.icon, color: line.color });
export const CORPS_MAX = 10;
export const corpsNeed = (level) => 250 + level * 150;   // 次の段までに要る経験
export const corpsKey = (id) => SUBS[id].line || 'base';   // その艦で上がる力（キロ型は、どの系統でもないので「教導」）
export const corpsOf = (save, key) => (save.corps[key] ||= { level: 0, exp: 0 });
export const corpsTotal = (save) => Object.keys(CORPS).reduce((sum, key) => sum + corpsOf(save, key).level, 0);
export const corpsEach = (key, n) => Object.fromEntries(Object.entries(CORPS[key].each).map(([stat, value]) => [stat, value * n]));
export const corpsMods = (save, share = 1) => addMods(...Object.keys(CORPS).map((key) => corpsEach(key, corpsOf(save, key).level * share)));
const learnRate = (save) => 1 + (corpsOf(save, 'base').level * CORPS.base.learn) / 100;
function growCorps(save, key, exp) {
  const one = corpsOf(save, key);
  one.exp += exp;
  while (one.level < CORPS_MAX && one.exp >= corpsNeed(one.level)) { one.exp -= corpsNeed(one.level); one.level += 1; }
  if (one.level >= CORPS_MAX) one.exp = 0;
  return { level: one.level, exp: one.exp };
}

// ─────────────────────────────── 出られるTier

export const fits = (save, range) => SUB_ORDER.filter((id) => save.owned.includes(id) && inTier(range, id));   // 持っている艦のうち、出られるもの
// 持っている艦がどこにも出られなくならないように、いちばん格の高い艦が出られる段階までは開けておく。
// そのうえで、敵の強さを、いまの艦が出られる一番近い段階に合わせる
export function settleStage(save) {
  const best = Math.max(...save.owned.map((id) => TIERS[id]));
  save.open = Math.max(save.open, STAGE_TIERS.findIndex(([, high]) => high >= best) + 1);
  if (inTier(STAGE_TIERS[save.stage - 1], save.pick) && save.stage <= save.open) return;
  const able = STAGE_TIERS.map((range, i) => i + 1).filter((stage) => stage <= save.open && inTier(STAGE_TIERS[stage - 1], save.pick));
  save.stage = able.reduce((near, stage) => (Math.abs(stage - save.stage) < Math.abs(near - save.stage) ? stage : near));
}

// 艦の強化と、積んだ装備と、部隊の力を合わせたもの
export function boatMods(save, id) {
  const boat = boatOf(save, id);
  return addMods(corpsMods(save), treeMods(boat.points), ...Object.values(boat.fit).map((uid) => itemOf(save, uid)).filter(Boolean).map(gearMods));
}
// 艦の総合力。もとの艦の格・練度・強化・装備を足した目安の数字
export function boatPower(save, id) {
  const boat = boatOf(save, id);
  const mods = boatMods(save, id);
  return Math.round(300 + SUBS[id].cost * 0.12 + boat.level * 12 + Object.entries(mods).reduce((sum, [key, value]) => sum + (value / STATS[key].roll) * 9, 0));
}

// ─────────────────────────────── 艦の系統（配備の条件）
// 戦功をためるだけでは買えない。手前の艦に乗り、練度を上げ、その艦で敵を沈めると、次の艦への道が開く。
// 練度も撃沈も艦ごとの記録なので、1隻だけを使いつづけて、いちばん奥の艦へ飛ぶことはできない
// 系統の何番目へ進むかで決まる条件。1番目は、はじまりの艦（キロ型）から進む
const STEPS = [{ level: 3, kills: 2 }, { level: 4, kills: 3 }, { level: 6, kills: 5 }, { level: 8, kills: 8 }, { level: 10, kills: 10 }];
export const PATH = {};
for (const { boats } of Object.values(LINES)) boats.forEach((id, i) => { PATH[id] = [{ from: i ? boats[i - 1] : 'kilo', ...STEPS[i] }]; });
// 条件ごとに、いまどこまで進んだか
export const pathOf = (save, id) => (PATH[id] || []).map((need) => {
  const have = save.owned.includes(need.from);
  const { level = 1, kills = 0 } = (have && save.boats[need.from]) || {};
  return { ...need, have, nowLevel: level, nowKills: kills, ok: have && level >= need.level && kills >= need.kills };
});
export const pathOpen = (save, id) => pathOf(save, id).every((need) => need.ok);
export const canBuy = (save, id) => !save.owned.includes(id) && pathOpen(save, id) && save.merit >= SUBS[id].cost;
// 次にめざす艦。乗っている艦のすぐ先にあるものを、先にすすめる
export function nextBoat(save, id) {
  const left = SUB_ORDER.filter((one) => !save.owned.includes(one));
  const near = left.filter((one) => PATH[one].some((need) => save.owned.includes(need.from)));
  return near.find((one) => PATH[one].some((need) => need.from === id)) || left.find((one) => pathOpen(save, one)) || near[0] || left[0];
}

// ─────────────────────────────── 階級

export const RANKS = [[0, '少尉'], [400, '中尉'], [1200, '大尉'], [2600, '少佐'], [4800, '中佐'], [8000, '大佐'], [12500, '准将'], [19000, '少将'], [28000, '中将'], [41000, '大将'], [60000, '元帥']];
export const rankIndex = (exp) => RANKS.reduce((best, [need], i) => (exp >= need ? i : best), 0);

// ─────────────────────────────── 任務（期限はない。果たすと次の任務に入れかわる）

export const TASKS = {
  sink3: { text: '敵艦を3隻沈める', key: 'sinks', n: 3, parts: 40, box: 'salvage' },
  sink6: { text: '敵艦を6隻沈める', key: 'sinks', n: 6, parts: 60, box: 'naval' },
  hit5: { text: '魚雷を5発当てる', key: 'hits', n: 5, parts: 40, box: 'salvage' },
  hit10: { text: '魚雷を10発当てる', key: 'hits', n: 10, parts: 60, box: 'naval' },
  evade3: { text: '追ってくる魚雷を3本かわす', key: 'evades', n: 3, parts: 40, box: 'salvage' },
  evade6: { text: '追ってくる魚雷を6本かわす', key: 'evades', n: 6, parts: 60, box: 'naval' },
  win2: { text: '2回勝つ', key: 'wins', n: 2, parts: 40, box: 'salvage' },
  win4: { text: '4回勝つ', key: 'wins', n: 4, parts: 80, box: 'naval' },
  spot5: { text: '自分が聞いている敵に、味方の魚雷が5発当たる', key: 'spots', n: 5, parts: 40, box: 'salvage' },
  live3: { text: '3回生きて帰る', key: 'survive', n: 3, parts: 40, box: 'salvage' },
  zone60: { text: '管制海域の確保を合計60すすめる', key: 'zone', n: 60, parts: 40, box: 'salvage' },
  double: { text: '1戦で2隻沈める', key: 'doubles', n: 1, parts: 60, box: 'naval' },
  plus3: { text: '装備を3回強化する', key: 'upgrades', n: 3, parts: 30, box: 'salvage' },
};
export function fillTasks(save, rand = Math.random) {
  while (save.tasks.length < 3) {
    const list = Object.keys(TASKS).filter((id) => !save.tasks.some((task) => TASKS[task.id].key === TASKS[id].key) && id !== save.lastTask);
    const id = list[Math.floor(rand() * list.length)];
    save.tasks.push({ id, from: save.count[TASKS[id].key] || 0 });
  }
}
export const taskDone = (save, task) => Math.min(TASKS[task.id].n, Math.floor((save.count[TASKS[task.id].key] || 0) - task.from));
export function claimTask(save, i) {
  const task = save.tasks[i];
  if (!task || taskDone(save, task) < TASKS[task.id].n) return null;
  const { parts, box } = TASKS[task.id];
  save.parts += parts;
  save.boxes[box] += 1;
  save.lastTask = task.id;
  save.count.tasks += 1;
  save.tasks.splice(i, 1);
  fillTasks(save);
  return { parts, box };
}

// ─────────────────────────────── 勲章

const preyKinds = (save) => SUB_ORDER.filter((id) => save.prey[id]).length;
const peaks = (save) => Object.values(LINES).filter(({ boats }) => save.owned.includes(boats[boats.length - 1])).length;
const shipKinds = (save) => SHIP_ORDER.filter((id) => save.prey[id]).length;
export const storyDone = (save) => MISSIONS.filter((one) => save.story[one.id]).length;
export const starCount = (mask = 0) => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
const storyStars = (save) => MISSIONS.reduce((sum, one) => sum + starCount(save.story[one.id]), 0);
const bestLevel = (save) => Math.max(1, ...Object.values(save.boats).map((boat) => boat.level));
export const MEDALS = {
  first: { name: '初陣', text: 'はじめて出撃する', n: 1, now: (s) => s.count.fights, box: 'salvage' },
  blood: { name: '初撃沈', text: '敵艦を1隻沈める', n: 1, now: (s) => s.count.sinks, box: 'naval' },
  victory: { name: '初勝利', text: 'はじめて勝つ', n: 1, now: (s) => s.count.wins, box: 'naval' },
  ten: { name: '海の狩人', text: '合計10隻沈める', n: 10, now: (s) => s.count.sinks, box: 'naval' },
  fifty: { name: '灰色の狼', text: '合計50隻沈める', n: 50, now: (s) => s.count.sinks, box: 'secret' },
  hundred: { name: '海の悪夢', text: '合計100隻沈める', n: 100, now: (s) => s.count.sinks, box: 'secret' },
  double: { name: '二枚抜き', text: '1戦で2隻沈める', n: 2, now: (s) => s.best.sinks, box: 'naval' },
  ace: { name: 'エース', text: '1戦で4隻沈める', n: 4, now: (s) => s.best.sinks, box: 'secret' },
  dodge: { name: '紙一重', text: '追ってくる魚雷を合計10本かわす', n: 10, now: (s) => s.count.evades, box: 'naval' },
  ghost: { name: '幽霊', text: '追ってくる魚雷を合計50本かわす', n: 50, now: (s) => s.count.evades, box: 'secret' },
  home: { name: '必ず帰る', text: '合計20回生きて帰る', n: 20, now: (s) => s.count.survive, box: 'secret' },
  ears: { name: '百里の耳', text: '味方の命中を合計20回助ける', n: 20, now: (s) => s.count.spots, box: 'naval' },
  zone: { name: '海域の主', text: '管制海域の確保を合計300すすめる', n: 300, now: (s) => Math.floor(s.count.zone), box: 'naval' },
  quiet: { name: '無音の勝利', text: '一度も被雷せずに勝つ', n: 1, now: (s) => s.count.clean, box: 'naval' },
  deep: { name: '深淵をのぞく', text: '試験深度をこえて潜り、生きて帰る', n: 1, now: (s) => s.count.deep, box: 'naval' },
  rocket: { name: '泡の槍', text: 'シクヴァルを命中させる', n: 1, now: (s) => s.count.rocket, box: 'naval' },
  prey: { name: '艦影の記憶', text: 'ちがう艦を10種沈める', n: 10, now: preyKinds, box: 'secret' },
  fleet: { name: '大艦隊', text: 'ちがう艦を10隻配備する', n: 10, now: (s) => s.owned.length, box: 'secret' },
  master: { name: '名艦の艦長', text: 'どれかの艦を練度20にする', n: 20, now: bestLevel, box: 'secret' },
  plus: { name: '鍛えぬく', text: '装備を＋10まで強化する', n: 10, now: (s) => Math.max(0, s.best.plus), box: 'naval' },
  legend: { name: '伝説を引き揚げる', text: '伝説の装備を手に入れる', n: 1, now: (s) => Object.values(s.seen).filter((list) => list.includes(4)).length, box: 'naval' },
  stage5: { name: '船団の盾', text: '作戦の第5段階で勝つ', n: 5, now: (s) => s.best.stage, box: 'naval' },
  stage10: { name: '沈黙の王', text: '作戦の第10段階で勝つ', n: 10, now: (s) => s.best.stage, box: 'secret' },
  giant: { name: '巨艦を沈める', text: '戦艦を沈める', n: 1, now: (s) => s.prey.battleship || 0, box: 'secret' },
  surface: { name: '海の上の敵', text: '5種の水上艦をすべて沈める', n: 5, now: shipKinds, box: 'secret' },
  arrow: { name: '無音の矢', text: '巡航ミサイルを10発命中させる', n: 10, now: (s) => s.count.strikes, box: 'naval' },
  story5: { name: '敵の海の中へ', text: '作戦を5つ果たす', n: 5, now: storyDone, box: 'naval' },
  story10: { name: '沈黙の朝', text: '作戦をすべて果たす', n: MISSIONS.length, now: storyDone, box: 'secret' },
  stars: { name: '完全な航海', text: '作戦の星をすべて集める', n: MISSIONS.length * 3, now: storyStars, box: 'secret' },
  corps1: { name: '一芸の部隊', text: '部隊の力を、どれか1つ10段まで上げる', n: 10, now: (s) => Math.max(0, ...Object.values(s.corps).map((one) => one.level)), box: 'secret' },
  corps7: { name: '万能の部隊', text: '部隊の7つの力を、すべて5段まで上げる', n: 7, now: (s) => Object.values(s.corps).filter((one) => one.level >= 5).length, box: 'secret' },
  duel1: { name: '好敵手', text: '通信対戦で勝つ', n: 1, now: (s) => s.count.duelWins, box: 'naval' },
  duel10: { name: '海の決闘者', text: '通信対戦で10回勝つ', n: 10, now: (s) => s.count.duelWins, box: 'secret' },
  painter: { name: '塗装工', text: '塗装を8種そろえる', n: 8, now: (s) => s.paints.length, box: 'naval' },
  peak: { name: '頂に立つ', text: 'どれかの系統の、いちばん奥の艦を配備する', n: 1, now: peaks, box: 'secret' },
  peaks: { name: '六つの頂', text: `${Object.keys(LINES).length}つの系統の、いちばん奥の艦をすべて配備する`, n: Object.keys(LINES).length, now: peaks, box: 'secret' },
  allprey: { name: '海を知りつくす', text: `${SUB_ORDER.length}種の艦をすべて沈める`, n: SUB_ORDER.length, now: preyKinds, box: 'secret' },
  allfleet: { name: '連合艦隊', text: `${SUB_ORDER.length}隻の艦をすべて配備する`, n: SUB_ORDER.length, now: (s) => s.owned.length, box: 'secret' },
};
export function newMedals(save) {
  const got = [];
  for (const [id, medal] of Object.entries(MEDALS)) {
    if (save.medals.includes(id) || medal.now(save) < medal.n) continue;
    save.medals.push(id);
    save.boxes[medal.box] += 1;
    got.push(id);
  }
  return got;
}

// ─────────────────────────────── 図鑑の埋まり具合

export function collection(save) {
  const gearAll = GEAR_IDS.reduce((sum, id) => sum + (GEAR[id].only ? 1 : 5), 0);
  const gear = Object.values(save.seen).reduce((sum, list) => sum + list.length, 0);
  const parts = { boats: [save.owned.length, SUB_ORDER.length], gear: [gear, gearAll], paints: [save.paints.length, PAINT_IDS.length], prey: [preyKinds(save) + shipKinds(save), SUB_ORDER.length + SHIP_ORDER.length], story: [storyStars(save), MISSIONS.length * 3], medals: [save.medals.length, Object.keys(MEDALS).length] };
  const have = Object.values(parts).reduce((sum, [n]) => sum + n, 0);
  const all = Object.values(parts).reduce((sum, [, n]) => sum + n, 0);
  const percent = Math.floor((have / all) * 100);
  return { parts, percent, bonus: Math.floor(percent / 5) };   // 5%埋まるごとに、戦功と経験が1%増える
}

// ─────────────────────────────── 戦いのあと

// pay: 戦功の合計。facts: 戦いで起きたこと。記録を進め、画面で見せるための変化を返す
export function afterBattle(save, id, pay, facts, rand = Math.random) {
  // 通信対戦では、持っていない艦にも乗れる。そのときは艦の経験はたまらず、戦功と部隊の力だけが上がる
  const mine = save.owned.includes(id);
  const boat = mine ? boatOf(save, id) : { ...boatOf(blank(), id) };
  const learnt = mine ? Math.round(pay * learnRate(save)) : 0;   // 「教導」のぶん、艦の経験が増える
  const key = corpsKey(id);
  const corps = { key, from: { ...corpsOf(save, key) } };
  const change = { corps, exp: learnt, from: { level: boat.level, exp: boat.exp }, rankFrom: rankIndex(save.exp), rankExpFrom: save.exp, boxes: [], unlocked: 0, paths: [] };
  const shut = SUB_ORDER.filter((one) => !save.owned.includes(one) && !pathOpen(save, one));
  save.merit += pay;
  save.exp += pay;
  boat.exp += learnt;
  corps.to = growCorps(save, key, pay);
  while (boat.level < MAX_LEVEL && boat.exp >= levelNeed(boat.level)) { boat.exp -= levelNeed(boat.level); boat.level += 1; }
  if (boat.level >= MAX_LEVEL) boat.exp = 0;
  boat.kills += facts.sinks;
  boat.fights += 1;
  change.paths = shut.filter((one) => pathOpen(save, one));   // この戦いで、配備の条件がそろった艦
  const add = (key, n) => { save.count[key] = (save.count[key] || 0) + n; };
  add('fights', 1); add('wins', facts.won ? 1 : 0); add('sinks', facts.sinks); add('hits', facts.hits); add('evades', facts.evades);
  add('spots', facts.spots); add('zone', facts.zone); add('survive', facts.alive ? 1 : 0); add('doubles', facts.sinks >= 2 ? 1 : 0);
  add('clean', facts.won && facts.alive && !facts.struck ? 1 : 0); add('deep', facts.deep && facts.alive ? 1 : 0); add('rocket', facts.rocket);
  for (const type of facts.prey) save.prey[type] = (save.prey[type] || 0) + 1;
  save.best.sinks = Math.max(save.best.sinks, facts.sinks);
  add('strikes', facts.strikes || 0);
  if (facts.duel) { add('duels', 1); add('duelWins', facts.won ? 1 : 0); }
  // 物語の作戦：取れた星を書き足す。はじめて果たしたとき、星が3つそろったときに、特別な箱がある
  if (facts.story && facts.won) {
    const before = save.story[facts.story] || 0;
    const now = facts.stars.reduce((sum, on, i) => sum + (on ? 1 << i : 0), 0) | before;
    save.story[facts.story] = now;
    change.story = { before, now };
  }
  if (facts.won && !facts.story && !facts.duel) {
    save.best.stage = Math.max(save.best.stage, facts.stage);
    if (facts.stage >= save.open && save.open < STAGES.length) { save.open += 1; change.unlocked = save.open; }
  }
  // 箱：出撃すれば必ず1つ、勝てばもう1つ。段階が高いほど中身のよい箱になる
  const lot = () => { const k = rand(); const s = facts.stage; return k < s * 0.012 ? 'secret' : k < 0.06 + s * 0.055 ? 'naval' : 'salvage'; };
  const give = (kind) => { save.boxes[kind] += 1; change.boxes.push(kind); };
  give(lot());
  if (facts.won) give(lot());
  if (facts.sinks >= 3) give('naval');
  if (change.story) {
    const mission = MISSIONS.find((one) => one.id === facts.story);
    if (!change.story.before) { give(mission.box); if (mission.paint && !save.paints.includes(mission.paint)) { save.paints.push(mission.paint); change.paint = mission.paint; } }
    if (change.story.now === 7 && change.story.before !== 7) give('secret');
  }
  change.to = { level: boat.level, exp: boat.exp };
  change.rankTo = rankIndex(save.exp);
  for (let i = change.rankFrom; i < change.rankTo; i += 1) give('secret');
  change.medals = newMedals(save);
  return change;
}

// ─────────────────────────────── 記録の形

const blank = () => ({
  version: 2, merit: 0, exp: 0, corps: {}, parts: 0, owned: ['kilo'], pick: 'kilo', boats: {}, items: [], seen: {}, paints: ['black'], boxes: { salvage: 0, naval: 0, secret: 0 }, dry: 0,
  tasks: [], lastTask: '', medals: [], prey: {}, best: { sinks: 0, stage: 0, plus: 0 }, story: {}, stage: 1, open: 1, map: 'any', many: 7, rate: 4, trained: false, helper: null, light: null, full: null, told: [],
  count: { fights: 0, wins: 0, sinks: 0, hits: 0, evades: 0, spots: 0, zone: 0, survive: 0, doubles: 0, clean: 0, deep: 0, rocket: 0, strikes: 0, boxes: 0, upgrades: 0, tasks: 0, duels: 0, duelWins: 0 },
});

// 保存してあった記録を読む。はじめの版の記録も、失わないように引きつぐ
// 「はじめから」：進んだ記録をすべて消し、端末にあわせた設定だけを残す
export const freshSave = ({ light, helper, full }) => readSave({ version: 2, light, helper, full });
export function readSave(raw, rand = Math.random) {
  const save = blank();
  const old = raw && typeof raw === 'object' ? raw : {};
  for (const key of Object.keys(save)) if (old[key] !== undefined && old[key] !== null && typeof old[key] === typeof (save[key] ?? old[key])) save[key] = old[key];
  save.count = { ...blank().count, ...(old.count || {}) };
  save.best = { ...blank().best, ...(old.best || {}) };
  save.boxes = { ...blank().boxes, ...(old.boxes || {}) };
  if (old.fights !== undefined && old.version !== 2) {
    const was = { easy: 1, normal: 3, hard: 5 }[old.level] || 1;
    Object.assign(save, { version: 2, stage: old.fights ? was : 1, open: old.fights ? was : 1, trained: Boolean(old.learned) });
    Object.assign(save.count, { fights: old.fights || 0, wins: old.wins || 0, sinks: old.sinks || 0 });
    save.exp = (old.fights || 0) * 120;
    // 前の版で手に入れた装備は、近い性能の「希少」の装備にかえる
    const same = { tiles: 'tiles', array: 'bowarray', loader: 'loader', pumps: 'pumps', decoys: 'launcher', prop: 'screw', seeker: 'fiber' };
    const made = {};
    for (const key of Array.isArray(old.gear) ? old.gear : []) if (same[key]) { made[key] = rollGear(2, rand, same[key]); keepGear(save, made[key]); }
    for (const [id, list] of Object.entries(old.fit || {})) if (SUBS[id]) for (const key of list) if (made[key]) boatOf(save, id).fit[GEAR[made[key].base].slot] = made[key].id;
  }
  // 手で書きかえられたり、こわれたりした値を直す
  save.owned = [...new Set(['kilo', ...save.owned.filter((id) => SUBS[id])])];
  if (!save.owned.includes(save.pick)) save.pick = 'kilo';
  save.items = save.items.filter((item) => item && GEAR[item.base] && RARITY[item.rarity]);
  save.paints = [...new Set(['black', ...save.paints.filter((id) => PAINTS[id])])];
  save.tasks = save.tasks.filter((task) => task && TASKS[task.id]).slice(0, 3);
  save.open = clamp(Math.round(save.open) || 1, 1, STAGES.length);
  save.stage = clamp(Math.round(save.stage) || 1, 1, save.open);
  save.many = clamp(Math.round(save.many) || 7, 1, 7);
  if (!Object.hasOwn(MODES, save.mode)) save.mode = 'clash';
  for (const id of save.owned) { const one = boatOf(save, id); one.refit = clamp(Math.round(one.refit) || 0, 0, REFIT_MAX); }
  // 部隊の力がなかったころの記録には、これまで艦に乗ってきたぶんの経験をわたす
  if (!old.corps) for (const id of save.owned) { const { level, exp } = boatOf(save, id); let all = exp; for (let i = 1; i < level; i += 1) all += levelNeed(i); growCorps(save, corpsKey(id), all); }
  save.corps = Object.fromEntries(Object.keys(CORPS).map((key) => { const { level, exp } = corpsOf(save, key); return [key, { level: clamp(Math.floor(level) || 0, 0, CORPS_MAX), exp: Math.max(0, exp || 0) }]; }));
  settleStage(save);
  fillTasks(save, rand);
  return save;
}
