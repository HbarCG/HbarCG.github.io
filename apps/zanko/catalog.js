// AFTERGLOW：船と装備の目録。造船所（メーカー）・系統・船・装備の数値と文章。
// 船を足すときは、HULLS に1行足し、ships.js に同じ名前の形を書く。
// 星人の船と装備は peoples.js にある。
import { YARDS, PORT_SHARES, PORT_TIER, ALIEN_HULLS, ALIEN_GEAR } from './peoples.js';
import { WORLD_SHARES, WORLD_TIER } from './worlds.js';

// ─────────────────────────────── 造船所

// 入植した人びとの故郷ごとに、形・色・模様・名前の付け方がちがう（形は ships.js、模様は kit.js）
export const MAKERS = {
  holloway: { name: 'HOLLOWAY', jp: 'ホロウェイ', at: 'halba', color: '#7fb0ff', roots: '北米系', names: '鳥の名（英語）', line: '町のガレージから始まった。紺と白に赤い筋、星の印。安くて、どこの港でも直せる。' },
  eisenbruch: { name: 'EISENBRUCH', jp: 'アイゼンブルフ', at: 'kantera', color: '#ffc53d', roots: '欧州・ドイツ系', names: '獣の名（ドイツ語）', line: '採掘所の鍛冶場が育った重工業。黒と黄の縞、余分のない四角。壊れるのは、たいてい岩のほう。' },
  hayate: { name: 'HAYATE', jp: '疾風', at: 'mizuho', color: '#ff7350', roots: '日本系', names: '風の名（日本語）', line: '輪の機関を発明した三兄弟の会社。白と墨に朱の輪、波の文様。座席は、機関のおまけ。' },
  jinglan: { name: 'JINGLAN', jp: '景藍', at: 'ordona', color: '#7fe6c8', roots: '中国系', names: '白い物の名（中国語）', line: 'もとは窯元。継ぎ目のない白磁の肌に、藍の雲と金の縁、朱の灯り。値段も、雲の上。' },
  nordhav: { name: 'NORDHAV', jp: 'ノルドハヴ', at: 'kurose', color: '#b9a0ff', roots: '北欧系', names: '海の生き物の名（ノルウェー語）', line: '船の墓場の奥の、静かな船大工たち。夜の海の色に、編み物の柄と極光の灯り。' },
  arsenale: { name: 'ARSENALE', jp: 'アルセナーレ', at: 'yuran', color: '#eba06a', roots: '欧州・地中海系', names: '金属の名（イタリア語）', line: 'クレイドルに残された造船所。黒鉄の面に、青銅の雷文。艦は、ここでしか造れない。' },
  ...YARDS,
};
// 星系ごとの、造船所の出回りやすさ（合計はおよそ100）。店の品ぞろえ・漂流船・飛んでいる船が、これで決まる
export const SHARES = {
  halba: { holloway: 60, eisenbruch: 20, hayate: 14, nordhav: 6 },
  kantera: { eisenbruch: 62, nordhav: 20, holloway: 18 },
  mizuho: { hayate: 62, jinglan: 20, holloway: 18 },
  ordona: { jinglan: 64, hayate: 18, eisenbruch: 18 },
  kurose: { nordhav: 56, holloway: 16, eisenbruch: 14, jinglan: 14 },
  yuran: { arsenale: 64, jinglan: 14, hayate: 12, nordhav: 10 },
  mimi: { jinglan: 40, nordhav: 35, arsenale: 25 },
  ...PORT_SHARES, ...WORLD_SHARES,
};

// ─────────────────────────────── 系統

// trait は、その系統の船だけが持つ能力。効き目の数字は TRAIT にある
export const LINES = {
  all: { en: 'UTILITY', name: '汎用', trait: 'どこでも屋', text: '弱点がない。かわりに、得意もない。' },
  cargo: { en: 'FREIGHTER', name: '貨物', trait: 'まとめ売り', text: 'たくさん売り買いしても、値が動きにくい。' },
  fast: { en: 'COURIER', name: '快速', trait: '速達', text: '巡航が速く、配達の報酬が5割ふえる。' },
  fight: { en: 'INTERCEPTOR', name: '迎撃', trait: '追い風', text: '敵を落とすたび、加速の残りと防壁が戻る。' },
  gun: { en: 'GUNSHIP', name: '重砲', trait: '正面装甲', text: '正面から受ける弾の傷が、半分近くになる。' },
  missile: { en: 'MISSILE BOAT', name: '雷撃', trait: '自動装填', text: '誘導弾が、飛びながら補充される。' },
  mine: { en: 'MINER', name: '採掘', trait: '採掘光線', text: '近くの岩を自動で掘る。とれる鉱石は2倍。' },
  stealth: { en: 'STEALTH', name: '隠密', trait: '灯火管制', text: '海賊に見つかりにくく、臨検でも荷が見つからない。' },
  carrier: { en: 'CARRIER', name: '母艦', trait: '無人機', text: '無人機が一緒に戦う。落ちても、しばらくで次が出る。' },
  escort: { en: 'ESCORT', name: '護衛艦', trait: '修理場', text: '近くの味方の、船体と防壁を直しつづける。' },
};
export const TRAIT = {
  cargo: { depth: 2.2 }, fast: { cruise: 1.6, pay: 1.5 }, fight: { fuel: 0.5, shield: 0.18 }, gun: { front: 0.55 },
  missile: { reload: 7 }, mine: { dig: 60, more: 2 }, stealth: { meet: 2, wake: 0.55 }, carrier: { rebuild: 14 }, escort: { mend: 0.02, reach: 420 },
};

// ─────────────────────────────── 船

// hull 船体 / shield 防壁の倍率 / guns 砲門 / rack 誘導弾の倍率 / turrets 自動の砲塔 / bays 無人機の数 / yard 要る造船台の段
export const HULLS = {
  // ── HOLLOWAY：英語の鳥
  kasasagi: { maker: 'holloway', line: 'all', en: 'MAGPIE', name: 'マグパイ', note: 'ガロが三十年乗った船。あちこち、がたがきている。ただ、手になじむ。', hull: 84, shield: 0.8, speed: 80, accel: 0.9, turn: 1.35, cargo: 14, guns: 2, rack: 0.7, turrets: 0, price: 4500, size: 1 },
  tsubame: { maker: 'holloway', line: 'fast', en: 'SWALLOW', name: 'スワロー', note: '郵便船。手紙より重いものは、あまり載らない。', hull: 80, shield: 0.8, speed: 118, accel: 1.3, turn: 1.6, cargo: 18, guns: 2, rack: 0.6, turrets: 0, price: 11000, size: 0.85 },
  umiu: { maker: 'holloway', line: 'cargo', en: 'PELICAN', name: 'ペリカン', note: '丸い腹に、なんでも呑みこむ。家族で乗る船主が多い。', hull: 170, shield: 0.9, speed: 70, accel: 0.7, turn: 1.05, cargo: 46, guns: 2, rack: 0.5, turrets: 0, price: 12000, size: 1.35 },
  mozu: { maker: 'holloway', line: 'fight', en: 'SHRIKE', name: 'シュライク', note: '小さくて、気が強い。組合の新人は、たいていこれに乗る。', hull: 110, shield: 0.95, speed: 108, accel: 1.3, turn: 2, cargo: 6, guns: 2, rack: 0.8, turrets: 0, price: 13000, size: 0.8 },
  oowashi: { maker: 'holloway', line: 'all', en: 'CONDOR', name: 'コンドル', note: '町のガレージが一世一代で造った、大きな翼。なんでもできる船の、いちばん上。', hull: 280, shield: 1.35, speed: 104, accel: 1.15, turn: 1.75, cargo: 48, guns: 4, rack: 1.4, turrets: 1, price: 92000, size: 1.45 },
  // ── EISENBRUCH：ドイツ語の獣
  anaguma: { maker: 'eisenbruch', line: 'mine', en: 'DACHS', name: 'ダックス', note: '両手の掘削爪で、岩にしがみつく。船酔いする人には向かない。', hull: 230, shield: 1, speed: 66, accel: 0.7, turn: 1.1, cargo: 40, guns: 2, rack: 0.5, turrets: 0, price: 18000, size: 1.2 },
  inoshishi: { maker: 'eisenbruch', line: 'gun', en: 'KEILER', name: 'カイラー', note: 'まっすぐ進んで、まっすぐ撃つ。それで片づくことは、意外と多い。', hull: 250, shield: 1.1, speed: 84, accel: 0.9, turn: 1.3, cargo: 14, guns: 4, rack: 1, turrets: 0, price: 24000, size: 1.15 },
  oozuno: { maker: 'eisenbruch', line: 'cargo', en: 'STIER', name: 'シュティーア', note: '名前は「雄牛」。二本の角は荷役の腕で、採掘所ではみんなに好かれている。', hull: 340, shield: 1.1, speed: 64, accel: 0.6, turn: 0.9, cargo: 120, guns: 2, rack: 0.4, turrets: 1, price: 38000, size: 1.7 },
  yamaarashi: { maker: 'eisenbruch', line: 'gun', en: 'IGEL', name: 'イーゲル', note: '鉱山の自警団が設計した。近づくもの全部に針を向ける。', hull: 390, shield: 1.35, speed: 80, accel: 0.9, turn: 1.25, cargo: 18, guns: 5, rack: 1.4, turrets: 0, price: 72000, size: 1.35 },
  oomogura: { maker: 'eisenbruch', line: 'mine', en: 'MAULWURF', name: 'マウルヴルフ', note: '船というより、飛ぶ坑道。先端の刃だけで、家が三軒たつ。', hull: 540, shield: 1.3, speed: 58, accel: 0.55, turn: 0.85, cargo: 110, guns: 2, rack: 0.6, turrets: 2, price: 86000, size: 1.9 },
  kyozou: { maker: 'eisenbruch', line: 'cargo', en: 'MAMMUT', name: 'マムート', note: '町ひとつの冬支度を、一度に運ぶ。曲がるときは、早めに決める。', hull: 760, shield: 1.5, speed: 52, accel: 0.45, turn: 0.65, cargo: 300, guns: 2, rack: 0.5, turrets: 3, price: 150000, size: 2.6 },
  // ── HAYATE：日本語の風
  hayate: { maker: 'hayate', line: 'fight', en: 'TSUMUJI', name: 'ツムジ', note: '大きな輪の機関に、座席をひとつ付けただけの船。', hull: 125, shield: 1, speed: 126, accel: 1.45, turn: 2.2, cargo: 8, guns: 3, rack: 0.8, turrets: 0, price: 26000, size: 0.85 },
  nowaki: { maker: 'hayate', line: 'missile', en: 'NOWAKI', name: 'ノワキ', note: '撃って、離れる。嵐の通ったあとだけが残る。', hull: 160, shield: 1, speed: 112, accel: 1.25, turn: 1.8, cargo: 8, guns: 2, rack: 2.6, turrets: 0, price: 34000, size: 1 },
  kogarashi: { maker: 'hayate', line: 'fast', en: 'KOGARASHI', name: 'コガラシ', note: '輪を三つ重ねた特急便。止まり方は、買ってから覚える。', hull: 150, shield: 1.05, speed: 150, accel: 1.6, turn: 1.9, cargo: 34, guns: 2, rack: 0.8, turrets: 0, price: 52000, size: 1.05 },
  kamaitachi: { maker: 'hayate', line: 'fight', en: 'KAMAITACHI', name: 'カマイタチ', note: '切られた相手は、しばらく気づかない。', hull: 195, shield: 1.2, speed: 140, accel: 1.6, turn: 2.45, cargo: 8, guns: 4, rack: 1.2, turrets: 0, price: 78000, size: 0.95 },
  // ── JINGLAN：中国語の白いもの
  shirotae: { maker: 'jinglan', line: 'fast', en: 'SUJUAN 素絹', name: 'スージュエン', note: '貴人を乗せるための船。速いのに、杯の酒がこぼれない。', hull: 300, shield: 1.6, speed: 170, accel: 1.7, turn: 2, cargo: 60, guns: 2, rack: 1, turrets: 1, price: 148000, size: 1.35 },
  shirasagi: { maker: 'jinglan', line: 'fight', en: 'BAILU 白鷺', name: 'バイルー', note: '帝都の窯で焼かれた、最後の世代。白い肌は、汚れが目立つ。', hull: 270, shield: 1.7, speed: 146, accel: 1.7, turn: 2.55, cargo: 10, guns: 5, rack: 1.6, turrets: 0, price: 165000, size: 1 },
  shiranui: { maker: 'jinglan', line: 'missile', en: 'YINGHUO 螢火', name: 'インフオ', note: '夜に浮かぶ、螢の火。灯りが見えたときには、もう撃たれている。', hull: 310, shield: 1.6, speed: 112, accel: 1.2, turn: 1.7, cargo: 14, guns: 3, rack: 5, turrets: 0, price: 172000, size: 1.3 },
  shiratsuyu: { maker: 'jinglan', line: 'escort', en: 'YULU 玉露', name: 'ユールー', note: '船団のあいだを歩く、白い看護師。総督府が民間に払い下げた。', hull: 640, shield: 1.9, speed: 82, accel: 0.8, turn: 1.05, cargo: 40, guns: 4, rack: 1.6, turrets: 3, price: 190000, size: 2.1 },
  // ── NORDHAV：ノルウェー語の海の生き物
  fugu: { maker: 'nordhav', line: 'stealth', en: 'KLUMP', name: 'クルンプ', note: '小さくて丸い。中身のことは、聞かれても答えない。', hull: 125, shield: 0.9, speed: 96, accel: 1.1, turn: 1.6, cargo: 26, guns: 2, rack: 1, turrets: 0, price: 16000, size: 0.95 },
  okoze: { maker: 'nordhav', line: 'missile', en: 'ULKE', name: 'ウルケ', note: '棘の一本ずつが、発射筒。触った人から、静かになる。', hull: 280, shield: 1.1, speed: 86, accel: 0.9, turn: 1.35, cargo: 16, guns: 2, rack: 3.6, turrets: 0, price: 58000, size: 1.25 },
  utsubo: { maker: 'nordhav', line: 'stealth', en: 'MURENE', name: 'ムレーネ', note: '細長い影。岩のすきまで、いつまでも待っている。', hull: 250, shield: 1.3, speed: 128, accel: 1.3, turn: 1.8, cargo: 70, guns: 3, rack: 1.5, turrets: 0, price: 84000, size: 1.3 },
  tobiuo: { maker: 'nordhav', line: 'carrier', en: 'FLYNDRE', name: 'フリンドレ', note: '平たい腹を開くと、小さいのが三匹こぼれ出る。', hull: 320, shield: 1.2, speed: 88, accel: 0.85, turn: 1.2, cargo: 24, guns: 2, rack: 1, turrets: 0, bays: 3, price: 88000, size: 1.6 },
  ankou: { maker: 'nordhav', line: 'stealth', en: 'MARULK', name: 'マルルク', note: '灯りをひとつ提げて、暗い海をゆっくり行く。腹の中は、だれも知らない。', hull: 560, shield: 1.4, speed: 82, accel: 0.75, turn: 1.05, cargo: 190, guns: 2, rack: 1.5, turrets: 2, price: 140000, size: 2 },
  // ── ARSENALE：イタリア語の金属
  hagane: { maker: 'arsenale', line: 'gun', en: 'ACCIAIO', name: 'アッチャイオ', note: '艦の主砲を、船に積んだ。順番としては、砲のほうが先にあった。', hull: 920, shield: 2, speed: 84, accel: 0.8, turn: 1.15, cargo: 24, guns: 7, rack: 2, turrets: 1, price: 240000, size: 1.9, yard: 2 },
  kurogane: { maker: 'arsenale', line: 'escort', en: 'FERRO', name: 'フェッロ', note: '艦と呼んでいい大きさの、あなたの船。灯りの数だけ、乗る人がいる。', hull: 1350, shield: 2.4, speed: 64, accel: 0.55, turn: 0.8, cargo: 64, guns: 5, rack: 2.6, turrets: 5, price: 270000, size: 2.7, yard: 3 },
  akagane: { maker: 'arsenale', line: 'carrier', en: 'BRONZO', name: 'ブロンゾ', note: '甲板が開くと、夕焼けの色がこぼれる。六機の無人機の、帰る場所。', hull: 1050, shield: 2.1, speed: 70, accel: 0.6, turn: 0.85, cargo: 60, guns: 4, rack: 2, turrets: 3, bays: 6, price: 290000, size: 2.8, yard: 4 },
  // ── 設計図からだけ造れる船（growth.js の PLANS）。形は special.js
  aether: { maker: 'jinglan', line: 'fight', en: 'AETHER 天羽', name: 'エーテル', note: 'ルーメンの羽根を、窯元の三代目が継いだ。飛ぶと、鈴の鳴るような音がする。', hull: 330, shield: 2.3, speed: 156, accel: 1.8, turn: 2.6, cargo: 14, guns: 6, rack: 1.6, turrets: 0, price: 210000, size: 1.1 },
  kraken: { maker: 'nordhav', line: 'missile', en: 'KRAKEN', name: 'クラーケン', note: 'セルカの歌い手と、北の船大工が、酒の席の約束で造った。腕は、自分で考えて動く。', hull: 620, shield: 2, speed: 98, accel: 1, turn: 1.3, cargo: 60, guns: 3, rack: 5, turrets: 2, price: 220000, size: 1.8 },
  titan: { maker: 'eisenbruch', line: 'gun', en: 'TITAN', name: 'ティターン', note: '岩の柱をくりぬいた、一門の大砲。船は、砲を運ぶためについている。', hull: 1150, shield: 1.3, speed: 74, accel: 0.75, turn: 1.05, cargo: 40, guns: 7, rack: 1.8, turrets: 1, price: 215000, size: 1.7 },
  seraph: { maker: 'arsenale', line: 'fast', en: 'SERAPH', name: 'セラフ', note: '帝都より古い。だれが造ったのかは、設計図にも書かれていない。', hull: 560, shield: 2.4, speed: 178, accel: 1.7, turn: 2, cargo: 130, guns: 5, rack: 1.6, turrets: 1, price: 320000, size: 1.5 },
  ...ALIEN_HULLS,
};
// 改造：段ごとに、もとの性能へ足す割合
export const TUNING = {
  body: { en: 'HULL', name: '船体', effect: '船体の丈夫さ', step: 0.16 },
  drive: { en: 'DRIVE', name: '機関', effect: '速さと旋回', step: 0.055 },
  hold: { en: 'HOLD', name: '船倉', effect: '積める荷', step: 0.18 },
};
export const tuneCost = (hull, level) => Math.round((700 + HULLS[hull].price * 0.055) * (level + 1) ** 1.5 / 50) * 50;

// ─────────────────────────────── 装備

export const SLOTS = { gun: { en: 'CANNON', name: '主砲' }, launcher: { en: 'LAUNCHER', name: '誘導弾' }, shield: { en: 'SHIELD', name: '防壁' }, engine: { en: 'DRIVE', name: '機関' }, plate: { en: 'ARMOR', name: '装甲' }, device: { en: 'SUPPORT', name: '補助' } };
// std: true は、どの港にもいつも置いてある標準品。ほかは、日によって並んだり、宇宙で見つかったりする
export const GEAR = {
  // ── 主砲。dmg 1発の威力 / rate 毎秒の発射数 / speed 弾の速さ / vsShield・vsHull 相性
  // pellets 一度に出る弾の数 / range 届く距離 / pierce 防壁を抜ける割合 / slow 相手を鈍らせる秒数 / leech 与えた傷が防壁に戻る割合
  pulse1: { slot: 'gun', tier: 1, by: 'holloway', name: 'PULSE MK.I', std: true, dmg: 6.5, rate: 4.2, speed: 720, color: '#ff8a5c', price: 300, note: 'くせがない' },
  pulse2: { slot: 'gun', tier: 2, by: 'holloway', name: 'TWIN PULSE MK.II', std: true, dmg: 9, rate: 5.6, speed: 800, color: '#ff7a4c', price: 2600, note: 'くせがない' },
  rivet2: { slot: 'gun', tier: 2, by: 'eisenbruch', name: 'NIETER 11', dmg: 6, rate: 11, speed: 660, color: '#ffd27a', vsShield: 0.6, vsHull: 1.6, price: 2900, note: '船体に強く、防壁に弱い' },
  scatter2: { slot: 'gun', tier: 2, by: 'eisenbruch', name: 'SCHROT 7', dmg: 5.5, rate: 1.9, pellets: 7, range: 430, speed: 700, color: '#ffb04c', price: 3200, note: '近くで強い。遠くへは届かない' },
  pulse3: { slot: 'gun', tier: 3, by: 'holloway', name: 'PULSE MK.III', std: true, dmg: 12, rate: 7.2, speed: 840, color: '#ff6a4c', price: 9800, note: 'くせがない' },
  heavy3: { slot: 'gun', tier: 3, by: 'eisenbruch', name: 'SCHWER 42', dmg: 42, rate: 2.2, speed: 620, color: '#9fe0ff', vsShield: 1.6, vsHull: 0.9, price: 11000, note: '防壁に強い。弾が遅い' },
  rail3: { slot: 'gun', tier: 3, by: 'hayate', name: 'TSURANUKI', dmg: 92, rate: 0.9, speed: 2600, range: 1500, pierce: 0.5, color: '#c9f0ff', price: 13500, note: '遠くまで届き、半分が防壁を抜ける。連射がきかない' },
  numb3: { slot: 'gun', tier: 3, by: 'nordhav', name: 'RIMFROST', dmg: 10.5, rate: 6, speed: 760, slow: 1.4, color: '#d08bff', price: 12500, note: '当たった相手の足が鈍る' },
  beam4: { slot: 'gun', tier: 4, by: 'jinglan', name: 'LIULI BEAM', std: true, dmg: 19, rate: 7.5, speed: 1500, color: '#a8ffd0', price: 29000, note: '弾が速く、当てやすい' },
  rivet4: { slot: 'gun', tier: 4, by: 'eisenbruch', name: 'NIETER 14', dmg: 13.5, rate: 14, speed: 700, color: '#ffc45c', vsShield: 0.6, vsHull: 1.6, price: 27000, note: '船体に強く、防壁に弱い' },
  scatter4: { slot: 'gun', tier: 4, by: 'eisenbruch', name: 'STURM 8', dmg: 13, rate: 2.1, pellets: 8, range: 480, speed: 780, color: '#ff9a3c', price: 31000, note: '近くでは最も強い。遠くへは届かない' },
  drain4: { slot: 'gun', tier: 4, by: 'nordhav', name: 'BLODIGLE', dmg: 16, rate: 6.6, speed: 900, leech: 0.16, color: '#ff7ad0', price: 33000, note: '与えた傷の一部が、防壁に戻る' },
  ember5: { slot: 'gun', tier: 5, by: 'arsenale', name: 'AFTERGLOW CANNON', dmg: 31, rate: 8, speed: 1300, color: '#fff2c4', vsShield: 1.15, vsHull: 1.15, price: 78000, note: '帝都の技術。弱点がない' },
  rail5: { slot: 'gun', tier: 5, by: 'arsenale', name: 'STELLA LANCE', dmg: 285, rate: 0.95, speed: 3200, range: 1800, pierce: 0.6, color: '#e6f8ff', price: 84000, note: '遠くまで届き、防壁を抜ける。連射がきかない' },
  sunfall: { slot: 'gun', tier: 5, by: 'arsenale', name: 'SUNFALL', dmg: 46, rate: 5.6, pellets: 2, speed: 1500, pierce: 0.2, color: '#ffe6a0', price: 98000, note: '二筋の光。防壁を少し抜ける' },

  // ── 誘導弾。salvo 一度に撃つ数 / splash 爆発のおよぶ広さ / slow 鈍らせる秒数
  seeker1: { slot: 'launcher', tier: 1, by: 'holloway', name: 'SEEKER', std: true, dmg: 70, count: 6, salvo: 1, speed: 320, turn: 2.2, price: 900, note: '1発ずつ' },
  net2: { slot: 'launcher', tier: 2, by: 'nordhav', name: 'GARN NET', dmg: 24, count: 8, salvo: 1, speed: 340, turn: 2.6, slow: 6, price: 3000, note: '当たった相手を、しばらく鈍らせる' },
  blast2: { slot: 'launcher', tier: 2, by: 'eisenbruch', name: 'DONNERMINE', dmg: 85, count: 5, salvo: 1, speed: 250, turn: 1.6, splash: 85, price: 3600, note: 'まわりの敵も巻きこむ' },
  pack3: { slot: 'launcher', tier: 3, by: 'hayate', name: 'MUREGARASU', std: true, dmg: 52, count: 18, salvo: 3, speed: 360, turn: 2.8, price: 8600, note: '3発ずつ' },
  lance3: { slot: 'launcher', tier: 3, by: 'eisenbruch', name: 'SPEER', dmg: 420, count: 4, salvo: 1, speed: 230, turn: 0.9, price: 9900, note: '大きな艦に。小型機には当たりにくい' },
  swarm4: { slot: 'launcher', tier: 4, by: 'nordhav', name: 'SILD SWARM', dmg: 44, count: 40, salvo: 8, speed: 400, turn: 3.4, price: 28000, note: '8発ずつ、群れで追う' },
  lance4: { slot: 'launcher', tier: 4, by: 'jinglan', name: 'POCHENG', dmg: 880, count: 4, salvo: 1, speed: 260, turn: 1, price: 32000, note: '大きな艦に。小型機には当たりにくい' },
  pack5: { slot: 'launcher', tier: 5, by: 'arsenale', name: 'METEORA', dmg: 88, count: 36, salvo: 6, speed: 420, turn: 3.2, price: 56000, note: '6発ずつ' },
  nova5: { slot: 'launcher', tier: 5, by: 'arsenale', name: 'PICCOLO SOLE', dmg: 420, count: 6, salvo: 1, speed: 300, turn: 2, splash: 190, price: 69000, note: '広くまとめて焼く' },

  // ── 防壁。burst 割れるとき、まわりの敵をしびれさせる
  shield1: { slot: 'shield', tier: 1, by: 'holloway', name: 'USED SHIELD', std: true, power: 46, regen: 5, price: 400, note: 'ないよりは、いい' },
  shield2: { slot: 'shield', tier: 2, by: 'holloway', name: 'SHIELD MK.II', std: true, power: 110, regen: 12, price: 2800, note: 'くせがない' },
  film2: { slot: 'shield', tier: 2, by: 'hayate', name: 'USUGUMO', power: 64, regen: 34, price: 3300, note: '薄いが、すぐ戻る' },
  shield3: { slot: 'shield', tier: 3, by: 'holloway', name: 'SHIELD MK.III', std: true, power: 200, regen: 20, price: 10500, note: 'くせがない' },
  wall3: { slot: 'shield', tier: 3, by: 'eisenbruch', name: 'PANZERWALL', power: 340, regen: 7, price: 11500, note: '厚いが、戻りが遅い' },
  shield4: { slot: 'shield', tier: 4, by: 'jinglan', name: 'CIQI FIELD', std: true, power: 310, regen: 34, price: 30000, note: '厚くて、戻りも速い' },
  film4: { slot: 'shield', tier: 4, by: 'hayate', name: 'SAZANAMI', power: 180, regen: 95, price: 31000, note: '薄いが、すぐ戻る' },
  thorn4: { slot: 'shield', tier: 4, by: 'nordhav', name: 'TORN FIELD', power: 270, regen: 28, burst: true, price: 34000, note: '割れるとき、まわりの敵をしびれさせる' },
  shield5: { slot: 'shield', tier: 5, by: 'arsenale', name: 'BALDACCHINO', power: 460, regen: 50, price: 80000, note: '弱点がない' },
  wall5: { slot: 'shield', tier: 5, by: 'arsenale', name: 'MURAGLIA', power: 800, regen: 17, price: 82000, note: '厚いが、戻りが遅い' },

  // ── 機関。mult 速さ / boost 加速の秒数 / twist 旋回の倍率
  engine1: { slot: 'engine', tier: 1, by: 'holloway', name: 'PATCHED DRIVE', std: true, mult: 0.95, boost: 3, price: 300, note: 'ときどき咳をする' },
  engine2: { slot: 'engine', tier: 2, by: 'holloway', name: 'DRIVE MK.II', std: true, mult: 1.07, boost: 5, price: 2500, note: 'くせがない' },
  burst2: { slot: 'engine', tier: 2, by: 'hayate', name: 'OIKAZE', mult: 1.02, boost: 11, price: 3000, note: '加速が長くつづく' },
  engine3: { slot: 'engine', tier: 3, by: 'holloway', name: 'DRIVE MK.III', std: true, mult: 1.17, boost: 6, price: 9500, note: 'くせがない' },
  twist3: { slot: 'engine', tier: 3, by: 'hayate', name: 'SENPU', mult: 1.09, boost: 5, twist: 1.25, price: 10800, note: 'よく曲がる' },
  engine4: { slot: 'engine', tier: 4, by: 'jinglan', name: 'TIANMA DRIVE', std: true, mult: 1.28, boost: 7.5, price: 27000, note: '巡察艦と同じ作り' },
  burst4: { slot: 'engine', tier: 4, by: 'hayate', name: 'ARASHI', mult: 1.2, boost: 17, price: 28500, note: '加速が長くつづく' },
  engine5: { slot: 'engine', tier: 5, by: 'arsenale', name: 'COMETA', mult: 1.4, boost: 9, price: 72000, note: 'とにかく速い' },
  twist5: { slot: 'engine', tier: 5, by: 'arsenale', name: 'TRAMONTANA', mult: 1.3, boost: 9, twist: 1.35, price: 76000, note: 'よく曲がる' },

  // ── 装甲。hull 足される船体 / heavy 遅くなる割合 / mend 自分で直る割合
  plate2: { slot: 'plate', tier: 2, by: 'eisenbruch', name: 'STAHLPLATTE', std: true, hull: 60, heavy: 0.02, price: 1900, note: '貼るだけの鉄板' },
  light3: { slot: 'plate', tier: 3, by: 'hayate', name: 'HANE FRAME', hull: 70, heavy: -0.06, price: 8800, note: '船が速くなる' },
  plate3: { slot: 'plate', tier: 3, by: 'eisenbruch', name: 'PANZERLAGE', std: true, hull: 170, heavy: 0.04, price: 8000, note: 'くせがない' },
  plate4: { slot: 'plate', tier: 4, by: 'jinglan', name: 'YUJIA ARMOR', std: true, hull: 320, heavy: 0.06, price: 24000, note: '艦に貼る厚さ' },
  heavy4: { slot: 'plate', tier: 4, by: 'eisenbruch', name: 'FELSPANZER', hull: 560, heavy: 0.15, price: 26000, note: '重くて、とても硬い' },
  plate5: { slot: 'plate', tier: 5, by: 'arsenale', name: 'CRADLE STEEL', hull: 540, heavy: 0.05, price: 66000, note: '硬くて、軽い' },
  skin5: { slot: 'plate', tier: 5, by: 'nordhav', name: 'LEVENDE SKIN', hull: 360, heavy: 0.02, mend: 0.012, price: 70000, note: '戦いの合間に、自分で直る' },

  // ── 補助
  rack2: { slot: 'device', tier: 2, by: 'holloway', name: 'FOLDING RACK', std: true, cargo: 0.35, price: 2400, note: '積める荷 +35%' },
  sight2: { slot: 'device', tier: 2, by: 'holloway', name: 'AIM COMPUTER', aim: 1.7, price: 3200, note: '狙いの補正が強くなる' },
  tractor2: { slot: 'device', tier: 2, by: 'eisenbruch', name: 'ZUGSTRAHL', loot: 4, price: 2200, note: '遠くの荷を引き寄せる' },
  drill2: { slot: 'device', tier: 2, by: 'eisenbruch', name: 'BOHRER', dig: 22, price: 3400, note: '近くの岩を、自動で少しずつ掘る' },
  mender3: { slot: 'device', tier: 3, by: 'holloway', name: 'MECHANIC BOT', mend: 0.012, price: 9000, note: '戦いの合間に、船体を直す' },
  veil3: { slot: 'device', tier: 3, by: 'nordhav', name: 'DOBBELTBUNN', veil: true, price: 8000, note: '臨検で、禁制の荷が見つからない' },
  cool3: { slot: 'device', tier: 3, by: 'hayate', name: 'SUZUKAZE', rate: 0.18, price: 9800, note: '主砲の連射 +18%' },
  ammo3: { slot: 'device', tier: 3, by: 'eisenbruch', name: 'MAGAZIN', ammo: 0.6, price: 8600, note: '積める誘導弾 +60%' },
  ledger3: { slot: 'device', tier: 3, by: 'jinglan', name: 'SUANPAN', sell: 0.05, price: 11000, note: '荷が5%高く売れる' },
  wasp3: { slot: 'device', tier: 3, by: 'nordhav', name: 'VEPS NEST', bays: 1, price: 14000, note: '無人機が1機、一緒に戦う' },
  rack4: { slot: 'device', tier: 4, by: 'eisenbruch', name: 'KRANLAGER', cargo: 0.6, price: 26000, note: '積める荷 +60%' },
  sight4: { slot: 'device', tier: 4, by: 'jinglan', name: 'XINGPAN SIGHT', aim: 2.6, rate: 0.06, price: 27000, note: '狙いの補正がとても強い。連射 +6%' },
  spare4: { slot: 'device', tier: 4, by: 'jinglan', name: 'JADE RESERVE', spare: true, price: 30000, note: '船体があぶないとき、一度だけ防壁が満ちる' },
  wasp5: { slot: 'device', tier: 5, by: 'arsenale', name: 'SCIAME', bays: 3, price: 68000, note: '無人機が3機、一緒に戦う' },

  ...ALIEN_GEAR,

  // ── 一点もの。店には並ばない。宇宙で見つけるか、情報屋の話をたどる
  liberty: { slot: 'gun', tier: 4, by: 'holloway', unique: true, name: 'LIBERTY BELL', dmg: 96, rate: 2.1, speed: 900, color: '#9fc4ff', vsHull: 1.25, price: 62000, note: '一発ごとに、鐘の音がする。重くて速い弾' },
  donner: { slot: 'gun', tier: 4, by: 'eisenbruch', unique: true, name: 'DONNERHALL', dmg: 15, rate: 2.3, pellets: 9, range: 760, speed: 900, color: '#ffd54c', price: 64000, note: '遠くまで届く散弾' },
  fenris: { slot: 'gun', tier: 5, by: 'nordhav', unique: true, name: 'FENRIS', dmg: 25, rate: 7.4, speed: 1100, leech: 0.2, slow: 0.9, color: '#b6a0ff', price: 96000, note: '噛みついて鈍らせ、傷を防壁に変える' },
  longwang: { slot: 'launcher', tier: 5, by: 'jinglan', unique: true, name: 'LONGWANG 龍王', dmg: 150, count: 28, salvo: 4, speed: 400, turn: 3.2, splash: 120, price: 98000, note: '4発ずつ。まわりの敵も巻きこむ' },
  qilin: { slot: 'shield', tier: 5, by: 'jinglan', unique: true, name: 'QILIN 麒麟', power: 520, regen: 82, burst: true, price: 104000, note: '厚く、すぐ戻り、割れるときは道づれ' },
  idaten: { slot: 'engine', tier: 5, by: 'hayate', unique: true, name: 'IDATEN 韋駄天', mult: 1.42, boost: 16, twist: 1.35, price: 99000, note: '三兄弟が、自分たちのために造った' },
  lorica: { slot: 'plate', tier: 5, by: 'arsenale', unique: true, name: 'LORICA', hull: 620, heavy: -0.02, mend: 0.008, price: 92000, note: '硬くて軽く、少しずつ直る' },
  astrolabe: { slot: 'device', tier: 5, by: 'arsenale', unique: true, name: 'ASTROLABE', aim: 2.6, rate: 0.14, loot: 4, sell: 0.04, price: 90000, note: '狙い・連射・回収・商い、全部に効く' },
};
// 新しい船についてくる装備。誘導弾と装甲と補助は、あとから買う
export const STARTER_FIT = { gun: 'pulse1', launcher: null, shield: 'shield1', engine: 'engine1', plate: null, device: null };
// 港ごとの、買える装備の段。クレイドルは研究所の段で決まる
export const SHOP_TIER = { halba: 2, kantera: 2, mizuho: 2, ordona: 4, kurose: 3, ...PORT_TIER, ...WORLD_TIER };

// ─────────────────────────────── 当たりの品

// 同じ装備でも、調整ちがいがある。「pulse3*hot.quick」のように、もとの名前のうしろに印を付けて表す。
// mult は掛ける倍率、add は足す数。grade は印の数で決まる
export const MODS = {
  hot: { name: '高出力', slots: ['gun', 'launcher'], key: 'dmg', mult: 1.14 }, quick: { name: '速射', slots: ['gun'], key: 'rate', mult: 1.12 }, swift: { name: '高速弾', slots: ['gun', 'launcher'], key: 'speed', mult: 1.25 },
  deep: { name: '増量', slots: ['launcher'], key: 'count', mult: 1.3 }, thick: { name: '厚膜', slots: ['shield'], key: 'power', mult: 1.15 }, brisk: { name: '早戻り', slots: ['shield'], key: 'regen', mult: 1.25 },
  tuned: { name: '高回転', slots: ['engine'], key: 'mult', mult: 1.04 }, tank: { name: '大タンク', slots: ['engine'], key: 'boost', mult: 1.2 }, hard: { name: '硬化', slots: ['plate'], key: 'hull', mult: 1.22 }, feather: { name: '軽量', slots: ['plate'], key: 'heavy', add: -0.03 },
  fine: { name: '精密', slots: ['device'], keys: ['cargo', 'aim', 'loot', 'dig', 'mend', 'rate', 'ammo', 'sell'], mult: 1.2 },
};
export const GRADES = [{ name: '', price: 1 }, { name: 'TUNED', price: 1.3 }, { name: 'CUSTOM', price: 1.7 }, { name: 'PROTOTYPE', price: 2.2 }];
const made = new Map();
// 装備の中身を引く。印の付いた名前なら、もとの装備に印の効き目をかけたものを返す
export function gearOf(id) {
  if (!id) return undefined;
  if (!id.includes('*')) return GEAR[id];
  if (made.has(id)) return made.get(id);
  const [base, marks] = id.split('*'), g = { ...GEAR[base] }, mods = marks.split('.');
  for (const mark of mods) { const m = MODS[mark]; for (const key of m.keys || [m.key]) if (g[key] !== undefined) { const v = m.add ? g[key] + m.add : g[key] * m.mult; g[key] = ['count', 'power', 'hull'].includes(key) ? Math.round(v) : Math.round(v * 1000) / 1000; } }
  g.grade = mods.length; g.mods = mods.map((mark) => MODS[mark].name); g.price = Math.round((g.price * GRADES[mods.length].price) / 100) * 100;
  made.set(id, g); return g;
}
// 船の個体差。中古や試作の船には、ひとつ、くせが付いている
export const QUIRKS = {
  light: { name: '軽量化', note: '速い。船体は少し薄い', speed: 1.1, hull: 0.94 }, tough: { name: '補強ずみ', note: '船体が丈夫。少し重い', hull: 1.18, speed: 0.97 }, roomy: { name: '広い船倉', note: '荷が多く積める', cargo: 1.25 },
  nimble: { name: 'よく曲がる', note: '旋回が速い', turn: 1.14 }, guarded: { name: '防壁強化', note: '防壁が厚い', shield: 1.18 }, hot: { name: '砲の調整', note: '主砲の連射が速い', rate: 1.1 },
};
