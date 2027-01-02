// 残光航路：世界と数値。強さや値段の調整は、まずここを見る。

// ─────────────────────────────── 星系

// map は星図での位置（0〜100）。law は巡察の多さ、pirates は海賊の多さ、level は敵の強さ
export const SYSTEMS = {
  halba: {
    name: 'ハルバ', line: '辺境の玄関口。錆びた港に、行き場のない船が集まる。', map: [22, 62], links: ['kantera', 'mizuho', 'ordona'],
    law: 0.6, pirates: 0.35, level: 1,
    sky: { a: '#2a1420', b: '#8c4a2a', c: '#1b2436', density: 0.8, seed: 3 },
    sun: { dir: [0.75, 0.32, 0.35], color: '#ffd9a8', power: 3.1, size: 2600 },
    planet: { kind: 'gas', dir: [-0.72, -0.12, -0.55], size: 4300, colors: ['#c98a52', '#7c4a30', '#e9c896'], rim: '#ffb877', ring: '#c9a27a' },
    station: { name: 'ハルバ港', model: 'harbor', pos: [0, 0, -4200] },
    gate: [600, 120, 900], belt: [2900, -200, -2300],
  },
  kantera: {
    name: 'カンテラ', line: '鉱石を掘る人びとの灯りだけが、岩のあいだに光る。', map: [45, 84], links: ['halba', 'kurose'],
    law: 0.3, pirates: 0.6, level: 2,
    sky: { a: '#10161c', b: '#3f5148', c: '#4c3a1f', density: 0.65, seed: 11 },
    sun: { dir: [-0.5, 0.28, -0.72], color: '#ffe9c9', power: 2.7, size: 1500 },
    planet: { kind: 'rock', dir: [0.85, -0.2, -0.4], size: 2600, colors: ['#6b5c4c', '#3a3029', '#9c8468'], rim: '#d8b58a' },
    station: { name: '第三採掘所', model: 'mine', pos: [300, 150, -3900] },
    gate: [-500, 0, 900], belt: [1200, 100, -2700], rocks: 2,
  },
  mizuho: {
    name: 'ミズホ', line: '辺境の食卓をささえる、青い農業の星。', map: [34, 36], links: ['halba', 'ordona', 'yuran'],
    law: 0.5, pirates: 0.3, level: 1,
    sky: { a: '#071a26', b: '#1e6a70', c: '#3c4f2c', density: 0.6, seed: 23 },
    sun: { dir: [0.4, 0.45, 0.75], color: '#fff3dc', power: 3.3, size: 2000 },
    planet: { kind: 'ocean', dir: [-0.35, -0.5, -0.82], size: 7200, colors: ['#1d5f86', '#4f8a4a', '#d9d3a6'], rim: '#8fe0ff' },
    station: { name: 'ミズホ農務局', model: 'garden', pos: [-200, 200, -4000] },
    gate: [500, 100, 900], belt: [-2800, 300, -1900],
  },
  ordona: {
    name: 'オルドナ', line: '総督府の星。白い塔が、帝星の方角を向いて立つ。', map: [62, 42], links: ['halba', 'mizuho', 'mimi'],
    law: 1, pirates: 0.1, level: 3,
    sky: { a: '#0d1026', b: '#41508c', c: '#8c7a4a', density: 0.55, seed: 37 },
    sun: { dir: [-0.65, 0.5, 0.4], color: '#eef2ff', power: 3.4, size: 1900 },
    planet: { kind: 'city', dir: [0.45, -0.55, -0.72], size: 6200, colors: ['#5a6178', '#2e3446', '#ffcf7a'], rim: '#a9c2ff' },
    station: { name: '総督府オルドナ', model: 'spire', pos: [0, 0, -4300] },
    gate: [-400, 200, 900], belt: [3100, -400, -2600],
  },
  kurose: {
    name: 'クロセ', line: '法のとどかない星雲。船の墓場が、そのまま街になった。', map: [74, 76], links: ['kantera', 'yuran', 'mimi'],
    law: 0, pirates: 1, level: 4,
    sky: { a: '#1a0712', b: '#7a2c40', c: '#2a1a4c', density: 0.82, seed: 51 },
    sun: { dir: [0.2, 0.18, -0.95], color: '#ff9d86', power: 2.5, size: 3400 },
    planet: { kind: 'rock', dir: [-0.8, 0.25, -0.5], size: 1900, colors: ['#4c2a35', '#1f1219', '#7c4656'], rim: '#ff6f86' },
    station: { name: '廃船街クロセ', model: 'wrecks', pos: [200, -100, -4000] },
    gate: [400, 0, 900], belt: [-2400, 200, -2700], rocks: 1.4,
  },
  yuran: {
    name: 'ヨウラン', line: '星図から消された宙域。造りかけの人工惑星が眠っている。', map: [52, 14], links: ['mizuho', 'kurose'],
    law: 0, pirates: 0.35, level: 4, hidden: true,
    sky: { a: '#060b14', b: '#26425c', c: '#5c4a6c', density: 0.7, seed: 67 },
    sun: { dir: [0.82, 0.25, -0.3], color: '#dfe9ff', power: 2.9, size: 1100 },
    planet: { kind: 'ice', dir: [-0.9, 0.1, 0.35], size: 2400, colors: ['#9fb9cc', '#5d7488', '#e8f2f8'], rim: '#cfe8ff', ring: '#9fb2c4' },
    station: { name: '揺籃', model: 'cradle', pos: [0, 0, -3600] },
    gate: [500, 150, 900], belt: [2600, 0, -1500],
  },
  mimi: {
    name: 'ミミ', line: '辺境のいちばん端。帝星の方角に、大きな耳が向いている。', map: [88, 24], links: ['ordona', 'kurose'],
    law: 0, pirates: 0.8, level: 6, hidden: true,
    sky: { a: '#04060c', b: '#18283c', c: '#1c1630', density: 0.35, seed: 83 },
    sun: { dir: [-0.3, 0.6, 0.72], color: '#cfdcff', power: 2.3, size: 700 },
    planet: { kind: 'ice', dir: [0.7, -0.35, 0.6], size: 1400, colors: ['#66788c', '#36424f', '#a9bccb'], rim: '#9fc4e8' },
    station: { name: '聴音所', model: 'listening', pos: [0, 0, -3800] },
    gate: [-300, 100, 900], belt: [-2600, -300, -2400],
  },
};

// 2つの星系のあいだを、門で何回とぶか
export function hops(from, to) {
  if (from === to) return 0;
  const seen = new Map([[from, 0]]);
  const queue = [from];
  while (queue.length) {
    const here = queue.shift();
    for (const next of SYSTEMS[here].links) {
      if (seen.has(next)) continue;
      seen.set(next, seen.get(here) + 1);
      if (next === to) return seen.get(next);
      queue.push(next);
    }
  }
  return 9;
}

// ─────────────────────────────── 荷

// depth は市場の厚み。小さいほど、少し売り買いしただけで値が動く
export const GOODS = {
  water: { name: '水氷', base: 14, depth: 300 },
  ore: { name: '鉱石', base: 18, depth: 300 },
  food: { name: '食料', base: 24, depth: 300 },
  metal: { name: '鉄材', base: 42, depth: 240 },
  wares: { name: '日用品', base: 52, depth: 200 },
  parts: { name: '機械部品', base: 92, depth: 160 },
  medicine: { name: '医薬品', base: 130, depth: 120 },
  wine: { name: '果実酒', base: 165, depth: 110 },
  arms: { name: '武器', base: 230, depth: 90, banned: true },
  relic: { name: '帝都の遺物', base: 340, depth: 60, banned: true },
};

// 値段の倍率。1より小さいと、その港の産物で安い。書いていない荷は扱わない
export const MARKETS = {
  halba: { water: 1, ore: 1.15, food: 1, metal: 0.95, wares: 0.68, parts: 1.05, medicine: 1.05, wine: 1.1, relic: 1.3 },
  kantera: { water: 0.6, ore: 0.5, food: 1.65, metal: 0.62, wares: 1.4, parts: 1.45, medicine: 1.45, wine: 1.4, arms: 1.45 },
  mizuho: { water: 1.5, food: 0.5, metal: 1.45, wares: 1.3, parts: 1.5, medicine: 0.95, wine: 0.6 },
  ordona: { water: 1.6, ore: 1.75, food: 1.45, metal: 1.35, wares: 1.15, parts: 0.62, medicine: 0.62, wine: 1.55, relic: 1.75 },
  kurose: { water: 1.3, food: 1.5, metal: 1.15, wares: 1.45, parts: 1.3, medicine: 1.7, wine: 1.35, arms: 0.6, relic: 0.62 },
  yuran: { water: 1.35, ore: 1.3, food: 1.35, metal: 1.3, wares: 1.35, parts: 1.25, medicine: 1.3, wine: 1.3 },
};
export const TRADE = { sellShare: 0.94, swing: 0.5, settle: 260, fuel: 30 };

// ─────────────────────────────── 船

// guns は砲門の数、rack はミサイルの搭載数の倍率、turrets は自動で撃つ砲塔の数
export const HULLS = {
  kasasagi: { name: 'カササギ', kind: '中型貨客船', line: 'ガロが三十年乗った船。遅くはない。丈夫でもない。ただ、手になじむ。', hull: 130, shield: 1, speed: 92, accel: 1, turn: 1.55, cargo: 24, guns: 2, rack: 1, turrets: 0, price: 9000, size: 1 },
  hayate: { name: 'ハヤテ', kind: '迎撃機', line: '大きな輪の機関に、座席をひとつ付けただけの船。', hull: 105, shield: 0.95, speed: 124, accel: 1.4, turn: 2.15, cargo: 10, guns: 2, rack: 1, turrets: 0, price: 15000, size: 0.85 },
  oozuno: { name: 'オオヅノ', kind: '大型貨物船', line: '二本の角は荷役の腕。採掘所では、牛と呼ばれて好かれている。', hull: 300, shield: 1.15, speed: 68, accel: 0.65, turn: 0.95, cargo: 120, guns: 2, rack: 0.5, turrets: 1, price: 36000, size: 1.7 },
  yamaarashi: { name: 'ヤマアラシ', kind: '重戦闘艇', line: '鉱山の自警団が設計した。近づくもの全部に針を向ける。', hull: 290, shield: 1.3, speed: 88, accel: 0.95, turn: 1.4, cargo: 22, guns: 4, rack: 2, turrets: 0, price: 68000, size: 1.25 },
  shirasagi: { name: 'シラサギ', kind: '精鋭機', line: '帝都の設計図で造られた、最後の世代。白い塗りは、汚れが目立つ。', hull: 190, shield: 1.45, speed: 134, accel: 1.6, turn: 2.35, cargo: 12, guns: 4, rack: 1.5, turrets: 0, price: 125000, size: 1, sold: ['ordona', 'yuran'] },
  kurogane: { name: 'クロガネ', kind: '護衛艦', line: '揺籃の造船台でしか組めない。艦と呼んでいい大きさの、あなたの船。', hull: 900, shield: 2.2, speed: 64, accel: 0.55, turn: 0.8, cargo: 64, guns: 4, rack: 3, turrets: 4, price: 260000, size: 2.6, sold: ['yuran'], yard: 3 },
};
// 改造：段ごとに、もとの性能へ足す割合
export const TUNING = {
  body: { name: '船体', effect: '船体の丈夫さ', step: 0.16 },
  drive: { name: '機関', effect: '速さと旋回', step: 0.055 },
  hold: { name: '船倉', effect: '積める荷', step: 0.18 },
};
export const tuneCost = (hull, level) => Math.round((700 + HULLS[hull].price * 0.055) * (level + 1) ** 1.5 / 50) * 50;

// ─────────────────────────────── 装備

export const SLOTS = { gun: '主砲', launcher: '誘導弾', shield: '防壁', engine: '機関', plate: '装甲', device: '補助' };
export const GEAR = {
  // dmg 1発の威力 / rate 毎秒の発射数 / speed 弾の速さ / vsShield・vsHull 相性
  pulse1: { slot: 'gun', tier: 1, name: '旧式パルス砲', dmg: 8, rate: 5, speed: 760, color: '#ff8a5c', price: 400, note: 'くせがない' },
  pulse2: { slot: 'gun', tier: 2, name: '連装パルス砲', dmg: 10.5, rate: 6, speed: 800, color: '#ff7a4c', price: 2600, note: 'くせがない' },
  rivet2: { slot: 'gun', tier: 2, name: '鋲打ち砲', dmg: 7, rate: 11, speed: 660, color: '#ffd27a', vsShield: 0.6, vsHull: 1.6, price: 2900, note: '船体に強く、防壁に弱い' },
  pulse3: { slot: 'gun', tier: 3, name: '速射パルス砲', dmg: 13, rate: 7.5, speed: 840, color: '#ff6a4c', price: 9800, note: 'くせがない' },
  heavy3: { slot: 'gun', tier: 3, name: '重粒子砲', dmg: 46, rate: 2.2, speed: 620, color: '#9fe0ff', vsShield: 1.6, vsHull: 0.9, price: 11000, note: '防壁に強い。弾が遅い' },
  beam4: { slot: 'gun', tier: 4, name: '収束光砲', dmg: 20, rate: 7.5, speed: 1500, color: '#a8ffd0', price: 29000, note: '弾が速く、当てやすい' },
  rivet4: { slot: 'gun', tier: 4, name: '削岩機関砲', dmg: 15, rate: 14, speed: 700, color: '#ffc45c', vsShield: 0.6, vsHull: 1.6, price: 27000, note: '船体に強く、防壁に弱い' },
  ember5: { slot: 'gun', tier: 5, name: '残光砲', dmg: 32, rate: 8, speed: 1300, color: '#fff2c4', vsShield: 1.15, vsHull: 1.15, price: 78000, note: '帝都の技術。弱点がない' },

  seeker1: { slot: 'launcher', tier: 1, name: '追尾弾', dmg: 75, count: 6, salvo: 1, speed: 320, turn: 2.2, price: 600, note: '1発ずつ' },
  pack3: { slot: 'launcher', tier: 3, name: '群狼弾', dmg: 52, count: 18, salvo: 3, speed: 360, turn: 2.8, price: 8600, note: '3発ずつ' },
  lance3: { slot: 'launcher', tier: 3, name: '対艦槍', dmg: 420, count: 4, salvo: 1, speed: 230, turn: 0.9, price: 9900, note: '大きな艦に。小型機には当たりにくい' },
  pack5: { slot: 'launcher', tier: 5, name: '流星群', dmg: 88, count: 36, salvo: 6, speed: 420, turn: 3.2, price: 56000, note: '6発ずつ' },

  shield1: { slot: 'shield', tier: 1, name: '中古の防壁', power: 80, regen: 9, price: 500 },
  shield2: { slot: 'shield', tier: 2, name: '防壁 二型', power: 130, regen: 14, price: 2800 },
  shield3: { slot: 'shield', tier: 3, name: '防壁 三型', power: 205, regen: 21, price: 10500 },
  shield4: { slot: 'shield', tier: 4, name: '総督府式防壁', power: 310, regen: 34, price: 30000 },
  shield5: { slot: 'shield', tier: 5, name: '天蓋防壁', power: 460, regen: 50, price: 80000 },

  engine1: { slot: 'engine', tier: 1, name: '継ぎはぎ機関', mult: 1, boost: 4, price: 500 },
  engine2: { slot: 'engine', tier: 2, name: '機関 二型', mult: 1.09, boost: 5, price: 2500 },
  engine3: { slot: 'engine', tier: 3, name: '機関 三型', mult: 1.18, boost: 6, price: 9500 },
  engine4: { slot: 'engine', tier: 4, name: '巡察艦の機関', mult: 1.28, boost: 7.5, price: 27000 },
  engine5: { slot: 'engine', tier: 5, name: '彗星機関', mult: 1.4, boost: 9, price: 72000 },

  plate2: { slot: 'plate', tier: 2, name: '鉄の当て板', hull: 70, heavy: 0.02, price: 1900 },
  plate3: { slot: 'plate', tier: 3, name: '積層装甲', hull: 170, heavy: 0.04, price: 8000 },
  plate4: { slot: 'plate', tier: 4, name: '艦載装甲', hull: 320, heavy: 0.06, price: 24000 },
  plate5: { slot: 'plate', tier: 5, name: '揺籃鋼', hull: 540, heavy: 0.05, price: 66000 },

  rack2: { slot: 'device', tier: 2, name: '折りたたみ棚', cargo: 0.35, price: 2400, note: '積める荷 +35%' },
  sight2: { slot: 'device', tier: 2, name: '照準計算機', aim: 1.7, price: 3200, note: '狙いの補正が強くなる' },
  tractor2: { slot: 'device', tier: 2, name: '回収光線', loot: 4, price: 2200, note: '遠くの荷を引き寄せる' },
  mender3: { slot: 'device', tier: 3, name: '修理機械', mend: 0.012, price: 9000, note: '飛びながら船体を直す' },
  veil3: { slot: 'device', tier: 3, name: '二重底', veil: true, price: 8000, note: '臨検で、禁制の荷が見つからない' },
};
export const STARTER_FIT = { gun: 'pulse1', launcher: 'seeker1', shield: 'shield1', engine: 'engine1', plate: null, device: null };
// 港ごとの、買える装備の段。揺籃は研究所の段で決まる
export const SHOP_TIER = { halba: 2, kantera: 2, mizuho: 2, ordona: 4, kurose: 3 };

// ─────────────────────────────── 敵と味方の船

// level が1上がるごとに、hull と shield は grow の割合、威力は dmgUp ずつ増える
export const CRAFT = {
  scrap: { name: 'くず拾い', model: 'scrap', hull: 42, shield: 18, grow: 0.5, speed: 84, turn: 1.5, dmg: 3.2, dmgUp: 1, rate: 2.6, size: 0.9, color: '#ffb35c' },
  saw: { name: 'ノコギリ', model: 'saw', hull: 60, shield: 34, grow: 0.48, speed: 102, turn: 1.9, dmg: 3.8, dmgUp: 1.1, rate: 3, size: 1, color: '#ff8c4c' },
  brute: { name: '改造砲艇', model: 'brute', hull: 170, shield: 80, grow: 0.5, speed: 70, turn: 1.0, dmg: 8, dmgUp: 1.9, rate: 1.9, size: 1.5, color: '#ff6a3c' },
  drone: { name: '番犬機', model: 'drone', hull: 34, shield: 10, grow: 0.5, speed: 80, turn: 1.7, dmg: 2.6, dmgUp: 1, rate: 2.5, size: 0.8, color: '#9fd8ff' },
  guard: { name: '衛士機', model: 'guard', hull: 70, shield: 60, grow: 0.46, speed: 112, turn: 2.0, dmg: 4.2, dmgUp: 1.1, rate: 3.2, size: 1, color: '#8ce0ff' },
  ace: { name: '白い機体', model: 'shirasagi', hull: 200, shield: 210, grow: 0.42, speed: 132, turn: 2.35, dmg: 6, dmgUp: 1.3, rate: 4, size: 1, color: '#d6f4ff' },
  league: { name: '同盟の船', model: 'league', hull: 80, shield: 50, grow: 0.5, speed: 104, turn: 1.9, dmg: 4.2, dmgUp: 1.2, rate: 3, size: 1, color: '#a8ff9c' },
  hauler: { name: '貨物船', model: 'hauler', hull: 260, shield: 70, grow: 0.35, speed: 46, turn: 0.5, dmg: 0, dmgUp: 0, rate: 0, size: 2, color: '#ffffff' },
  cruiser: { name: '巡察艦', model: 'cruiser', hull: 1100, shield: 600, grow: 0.3, speed: 26, turn: 0.16, dmg: 6, dmgUp: 1, rate: 1.1, size: 7, color: '#8ce0ff', capital: true },
  proxy: { name: '恒星代理', model: 'proxy', hull: 7800, shield: 0, grow: 0, speed: 9, turn: 0.03, dmg: 14, dmgUp: 0, rate: 1, size: 40, color: '#ffe2a0', capital: true },
  ark: { name: '箱舟', model: 'ark', hull: 9000, shield: 2000, grow: 0, speed: 30, turn: 0.05, dmg: 0, dmgUp: 0, rate: 0, size: 40, color: '#ffffff', capital: true },
  tower: { name: '妨害塔', model: 'tower', hull: 340, shield: 120, grow: 0.15, speed: 0, turn: 0, dmg: 4, dmgUp: 0.6, rate: 0.9, size: 4, color: '#8ce0ff', capital: true },
};

// ─────────────────────────────── 賞金首

export const TARGETS = [
  { name: '二枚舌のオロ', model: 'scrap', level: 1, text: '同じ積荷を、三つの港に売った。' },
  { name: '灯り泥棒のニド', model: 'saw', level: 1, text: '航路の標識灯を盗んで売る。そのせいで、船が二隻帰らなかった。' },
  { name: '徴税人くずれのマルタ', model: 'saw', level: 2, text: '総督府の制服を着たまま、税を二度取る。' },
  { name: '空箱のベッソ', model: 'brute', level: 2, text: '救助信号を出して、助けに来た船を襲う。' },
  { name: '静かなるヨナ', model: 'guard', level: 3, text: '元・衛士。仲間の機体に乗ったまま消えた。' },
  { name: '三度笠のゴウ', model: 'brute', level: 3, text: '三度つかまり、三度逃げた。四度目の懸賞金。' },
  { name: '鉱夫殺しのガンツ', model: 'brute', level: 4, text: '坑道の空気に値段をつけた。' },
  { name: '双子星のラウとリウ', model: 'saw', level: 4, twin: true, text: '片方を撃つと、もう片方が怒る。' },
  { name: '白骨のシェーラ', model: 'guard', level: 5, text: '落とした船の外板を、自分の船に貼っていく。' },
  { name: '聖者カーム', model: 'brute', level: 6, text: '難民船をまるごと売った。名前は本名だという。' },
  { name: '銀貨のアッシュ', model: 'ace', level: 7, text: '一撃ごとに値段を読みあげる、雇われの撃墜王。' },
  { name: '最後の私掠船長ドレイ', model: 'ace', level: 8, text: '帝都の免状を、まだ有効だと信じている。' },
];
export const bountyPay = (level) => Math.round(1000 * level ** 1.28 / 50) * 50;
// 組合での格。点がたまると、上の依頼を受けられる
export const RANKS = [
  { name: '見習い', points: 0, level: 2 },
  { name: '銅札', points: 3, level: 4 },
  { name: '銀札', points: 9, level: 6 },
  { name: '金札', points: 20, level: 8 },
  { name: '黒札', points: 40, level: 10 },
];
export const rankOf = (points) => RANKS.reduce((best, rank, i) => (points >= rank.points ? i : best), 0);

// ─────────────────────────────── 乗り手

// fight 戦い / trade 商い / fly 操船（どれも1〜5）
export const PILOTS = {
  kei: { name: 'ケイ', from: '農務局の若手', at: 'mizuho', fight: 1, trade: 2, fly: 2, fee: 900, learn: 1.8, face: 'cap', line: '畑の上を飛ぶ散布機なら、だれにも負けません。宇宙は……これからです。', kill: 'あ、当たった。当たりました！', hit: 'わ、わ、わ！', join: 'ほんとに、いいんですか。' },
  miro: { name: 'ミロ', from: '元・配達員', at: 'halba', fight: 2, trade: 4, fly: 3, fee: 1800, learn: 1, face: 'scarf', line: '遅れたことは一度もない。中身が無事だったかは、聞かないで。', kill: '道をあけてくれて、どうも。', hit: '荷が割れる！', join: 'で、最初の届け先は？' },
  zaza: { name: 'ザザ', from: '元・賞金稼ぎ', at: 'kantera', fight: 4, trade: 1, fly: 3, fee: 3600, learn: 0.8, face: 'mask', line: '足を洗ったんだ。洗った足で、また同じ泥を踏む。', kill: 'ひとつ。', hit: 'かすり傷だ。', join: '酒は勤務時間外にする。努力する。' },
  hanna: { name: 'ハンナ・ロウ', from: '元・総督府の航法士', at: 'ordona', fight: 3, trade: 3, fly: 5, fee: 7500, learn: 1, face: 'officer', line: '辞表の理由欄には「星がきれいだったので」と書きました。', kill: '進路、あきました。', hit: '防壁、まだもちます。', join: '命令ではなく、お願いをしてください。それだけが条件です。' },
  orga: { name: 'オルガ', from: '密輸業者', at: 'kurose', fight: 2, trade: 5, fly: 4, fee: 9000, learn: 1, face: 'braid', line: '税金ってのはね、道を知らないやつが払うものだよ。', kill: '悪いね、商売のじゃまだ。', hit: 'ちょっと、塗ったばかりだよ！', join: '取り分は帳簿どおり。帳簿はあたしがつける。' },
  kujuku: { name: '九十九号', from: '払い下げの操縦機械', at: 'halba', fight: 3, trade: 2, fly: 3, fee: 2600, learn: 0.5, face: 'machine', line: '本機ハ、九十九回修理サレマシタ。百回目ヲ、楽シミニシテイマス。', kill: '処理、完了。', hit: '百回目カ？', join: '契約ヲ、受理。' },
  iriya: { name: 'イリヤ・カーン', from: '自由航路同盟の船長', at: null, fight: 5, trade: 3, fly: 5, fee: 0, learn: 1, face: 'goggles', line: '貸しは返す。返したら、あとは好きで飛ぶ。', kill: '次！', hit: 'まだ飛べる！', join: '勘違いするな。同盟を抜けたわけじゃない。' },
  lise: { name: 'リーゼ・ヴァン', from: '元・衛士長', at: null, fight: 5, trade: 1, fly: 5, fee: 0, learn: 1, face: 'lise', line: '守るものを、自分で決めるのは初めてだ。', kill: '撃墜を確認。', hit: '問題ない。', join: '階級はいらない。名前で呼べ。' },
};

export const ROLES = {
  idle: { name: '待機', note: '港で休む' },
  wing: { name: '僚機', note: 'あなたと一緒に飛び、戦う' },
  trade: { name: '交易', note: '自分で荷を選び、港を回って稼ぐ' },
  supply: { name: '補給', note: '揺籃に足りない資材を買って運ぶ' },
  guard: { name: '守備', note: '揺籃に残り、襲撃から守る' },
};

// ─────────────────────────────── 人工惑星「揺籃」

// cost は1段目の費用。段が上がるごとに、RULE の割合で増える
export const MODULES = {
  reactor: { name: '動力炉', effect: '区画を増やせる上限が上がる', cost: { money: 2200, metal: 14 }, time: 40 },
  housing: { name: '居住区', effect: '住める人の数', cost: { money: 2000, metal: 12, wares: 6 }, time: 40 },
  farm: { name: '農園', effect: '養える人の数と、食料', cost: { money: 2000, water: 20, metal: 6 }, time: 40 },
  port: { name: '交易港', effect: '市場の大きさと、港の収入', cost: { money: 3000, metal: 16, wares: 8 }, time: 50 },
  works: { name: '工廠', effect: '鉄材から機械部品を作る。改造が安くなる', cost: { money: 4200, metal: 24, parts: 4 }, time: 60 },
  yard: { name: '造船台', effect: '連れていける僚機が増える。艦を造れる', cost: { money: 5200, metal: 30, parts: 8 }, time: 70 },
  guns: { name: '防衛砲台', effect: '襲撃を退ける力', cost: { money: 3400, metal: 16, parts: 6 }, time: 50 },
  lab: { name: '研究所', effect: '上位の装備が買える', cost: { money: 6000, parts: 12, medicine: 4 }, time: 80 },
};
export const BASE = {
  maxLevel: 5, costUp: 1.75, timeUp: 1.35,
  power: [5, 11, 18, 26, 34, 40],            // 動力炉の段ごとの、使える区画の段の合計
  homes: [200, 1500, 4500, 9500, 14000, 20000], // 居住区の段ごとの、住める人数
  fields: [400, 2000, 5500, 10500, 16000, 24000], // 農園の段ごとの、養える人数
  income: 0.003, settlers: 0.3,                 // 住人ひとりが1秒に生む収入 / 箱舟が着くまでに埋まる割合
  storePer: 220, raidEvery: [520, 860],
};
// 最後の航海の前に、揺籃が迎えられなければならない人数
export const ARK_PEOPLE = 9000;
export const NEED_BEFORE_ARK = { housing: 3, farm: 3 };
