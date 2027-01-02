// 残光航路：船と装備の目録。造船所（メーカー）・系統・船・装備の数値と文章。
// 船を足すときは、HULLS に1行足し、ships.js に同じ名前の形を書く。

// ─────────────────────────────── 造船所

// 名前の付け方と、形・色に、それぞれの決まりがある（形は ships.js）
export const MAKERS = {
  watase: { name: '渡瀬船渠', at: 'halba', color: '#e8dfca', names: '鳥の名', line: 'ハルバの町工場。継ぎ足しと塗り分けの船。安くて、どこの港でも直せる。' },
  oozuno: { name: '大角重工', at: 'kantera', color: '#f2b23a', names: '獣の名', line: '採掘所から始まった。角ばった鉄と、黄色い縞。重い仕事なら、ここ。' },
  hayate: { name: '疾風機関', at: 'mizuho', color: '#ff6b43', names: '風の名', line: '輪の機関を発明した、三兄弟の会社。座席は、機関のおまけ。' },
  teito: { name: '帝都工廠', at: 'ordona', color: '#fff1c9', names: '白の名', line: '帝都の設計図を、いまも守る。継ぎ目の見えない白い船。値段も、雲の上。' },
  kurose: { name: '黒瀬組', at: 'kurose', color: '#c58bff', names: '魚の名', line: '墓場の船から、生き物のような船を造る。届けは、出していない。' },
  yuran: { name: '揺籃造船台', at: 'yuran', color: '#7fe3d4', names: '金属の名', line: '人工惑星の造船台。面で組んだ黒鉄の艦は、ここでしか造れない。' },
};

// ─────────────────────────────── 系統

// trait は、その系統の船だけが持つ能力。効き目の数字は TRAIT にある
export const LINES = {
  all: { name: '汎用', trait: 'どこでも屋', text: '弱点がない。かわりに、得意もない。' },
  cargo: { name: '貨物', trait: 'まとめ売り', text: 'たくさん売り買いしても、値が動きにくい。' },
  fast: { name: '快速', trait: '速達', text: '巡航が速く、配達の報酬が5割ふえる。' },
  fight: { name: '迎撃', trait: '追い風', text: '敵を落とすたび、加速の残りと防壁が戻る。' },
  gun: { name: '重砲', trait: '正面装甲', text: '正面から受ける弾の傷が、半分近くになる。' },
  missile: { name: '雷撃', trait: '自動装填', text: '誘導弾が、飛びながら補充される。' },
  mine: { name: '採掘', trait: '採掘光線', text: '近くの岩を自動で掘る。とれる鉱石は2倍。' },
  stealth: { name: '隠密', trait: '灯火管制', text: '海賊に見つかりにくく、臨検でも荷が見つからない。' },
  carrier: { name: '母艦', trait: '無人機', text: '無人機が一緒に戦う。落ちても、しばらくで次が出る。' },
  escort: { name: '護衛艦', trait: '修理場', text: '近くの味方の、船体と防壁を直しつづける。' },
};
export const TRAIT = {
  cargo: { depth: 2.2 }, fast: { cruise: 1.6, pay: 1.5 }, fight: { fuel: 0.5, shield: 0.18 }, gun: { front: 0.55 },
  missile: { reload: 7 }, mine: { dig: 60, more: 2 }, stealth: { meet: 2, wake: 0.55 }, carrier: { rebuild: 14 }, escort: { mend: 0.02, reach: 420 },
};

// ─────────────────────────────── 船

// hull 船体 / shield 防壁の倍率 / guns 砲門 / rack 誘導弾の倍率 / turrets 自動の砲塔 / bays 無人機の数 / yard 要る造船台の段
export const HULLS = {
  // ── 渡瀬船渠：鳥
  kasasagi: { maker: 'watase', line: 'all', name: 'カササギ', note: 'ガロが三十年乗った船。あちこち、がたがきている。ただ、手になじむ。', hull: 84, shield: 0.8, speed: 80, accel: 0.9, turn: 1.35, cargo: 14, guns: 2, rack: 0.7, turrets: 0, price: 4500, size: 1 },
  tsubame: { maker: 'watase', line: 'fast', name: 'ツバメ', note: '郵便船。手紙より重いものは、あまり載らない。', hull: 80, shield: 0.8, speed: 118, accel: 1.3, turn: 1.6, cargo: 18, guns: 2, rack: 0.6, turrets: 0, price: 11000, size: 0.85 },
  umiu: { maker: 'watase', line: 'cargo', name: 'ウミウ', note: '丸い腹に、なんでも呑みこむ。家族で乗る船主が多い。', hull: 170, shield: 0.9, speed: 70, accel: 0.7, turn: 1.05, cargo: 46, guns: 2, rack: 0.5, turrets: 0, price: 12000, size: 1.35 },
  mozu: { maker: 'watase', line: 'fight', name: 'モズ', note: '小さくて、気が強い。組合の新人は、たいていこれに乗る。', hull: 110, shield: 0.95, speed: 108, accel: 1.3, turn: 2, cargo: 6, guns: 2, rack: 0.8, turrets: 0, price: 13000, size: 0.8 },
  oowashi: { maker: 'watase', line: 'all', name: 'オオワシ', note: '町工場が一世一代で造った、大きな翼。なんでもできる船の、いちばん上。', hull: 280, shield: 1.35, speed: 104, accel: 1.15, turn: 1.75, cargo: 48, guns: 4, rack: 1.4, turrets: 1, price: 92000, size: 1.45 },
  // ── 大角重工：獣
  anaguma: { maker: 'oozuno', line: 'mine', name: 'アナグマ', note: '両手の掘削爪で、岩にしがみつく。船酔いする人には向かない。', hull: 230, shield: 1, speed: 66, accel: 0.7, turn: 1.1, cargo: 40, guns: 2, rack: 0.5, turrets: 0, price: 18000, size: 1.2 },
  inoshishi: { maker: 'oozuno', line: 'gun', name: 'イノシシ', note: 'まっすぐ進んで、まっすぐ撃つ。それで片づくことは、意外と多い。', hull: 250, shield: 1.1, speed: 84, accel: 0.9, turn: 1.3, cargo: 14, guns: 4, rack: 1, turrets: 0, price: 24000, size: 1.15 },
  oozuno: { maker: 'oozuno', line: 'cargo', name: 'オオヅノ', note: '二本の角は荷役の腕。採掘所では、牛と呼ばれて好かれている。', hull: 340, shield: 1.1, speed: 64, accel: 0.6, turn: 0.9, cargo: 120, guns: 2, rack: 0.4, turrets: 1, price: 38000, size: 1.7 },
  yamaarashi: { maker: 'oozuno', line: 'gun', name: 'ヤマアラシ', note: '鉱山の自警団が設計した。近づくもの全部に針を向ける。', hull: 390, shield: 1.35, speed: 80, accel: 0.9, turn: 1.25, cargo: 18, guns: 5, rack: 1.4, turrets: 0, price: 72000, size: 1.35 },
  oomogura: { maker: 'oozuno', line: 'mine', name: 'オオモグラ', note: '船というより、飛ぶ坑道。先端の刃だけで、家が三軒たつ。', hull: 540, shield: 1.3, speed: 58, accel: 0.55, turn: 0.85, cargo: 110, guns: 2, rack: 0.6, turrets: 2, price: 86000, size: 1.9 },
  kyozou: { maker: 'oozuno', line: 'cargo', name: 'キョゾウ', note: '町ひとつの冬支度を、一度に運ぶ。曲がるときは、早めに決める。', hull: 760, shield: 1.5, speed: 52, accel: 0.45, turn: 0.65, cargo: 300, guns: 2, rack: 0.5, turrets: 3, price: 150000, size: 2.6 },
  // ── 疾風機関：風
  hayate: { maker: 'hayate', line: 'fight', name: 'ハヤテ', note: '大きな輪の機関に、座席をひとつ付けただけの船。', hull: 125, shield: 1, speed: 126, accel: 1.45, turn: 2.2, cargo: 8, guns: 3, rack: 0.8, turrets: 0, price: 26000, size: 0.85 },
  nowaki: { maker: 'hayate', line: 'missile', name: 'ノワキ', note: '撃って、離れる。嵐の通ったあとだけが残る。', hull: 160, shield: 1, speed: 112, accel: 1.25, turn: 1.8, cargo: 8, guns: 2, rack: 2.6, turrets: 0, price: 34000, size: 1 },
  kogarashi: { maker: 'hayate', line: 'fast', name: 'コガラシ', note: '輪を三つ重ねた特急便。止まり方は、買ってから覚える。', hull: 150, shield: 1.05, speed: 150, accel: 1.6, turn: 1.9, cargo: 34, guns: 2, rack: 0.8, turrets: 0, price: 52000, size: 1.05 },
  kamaitachi: { maker: 'hayate', line: 'fight', name: 'カマイタチ', note: '切られた相手は、しばらく気づかない。', hull: 195, shield: 1.2, speed: 140, accel: 1.6, turn: 2.45, cargo: 8, guns: 4, rack: 1.2, turrets: 0, price: 78000, size: 0.95 },
  // ── 帝都工廠：白
  shirotae: { maker: 'teito', line: 'fast', name: 'シロタエ', note: '貴人を乗せるための船。速いのに、杯の酒がこぼれない。', hull: 300, shield: 1.6, speed: 170, accel: 1.7, turn: 2, cargo: 60, guns: 2, rack: 1, turrets: 1, price: 148000, size: 1.35 },
  shirasagi: { maker: 'teito', line: 'fight', name: 'シラサギ', note: '帝都の設計図で造られた、最後の世代。白い塗りは、汚れが目立つ。', hull: 270, shield: 1.7, speed: 146, accel: 1.7, turn: 2.55, cargo: 10, guns: 5, rack: 1.6, turrets: 0, price: 165000, size: 1 },
  shiranui: { maker: 'teito', line: 'missile', name: 'シラヌイ', note: '海に浮かぶ火の名前。灯りが見えたときには、もう撃たれている。', hull: 310, shield: 1.6, speed: 112, accel: 1.2, turn: 1.7, cargo: 14, guns: 3, rack: 5, turrets: 0, price: 172000, size: 1.3 },
  shiratsuyu: { maker: 'teito', line: 'escort', name: 'シラツユ', note: '船団のあいだを歩く、白い看護師。総督府が民間に払い下げた。', hull: 640, shield: 1.9, speed: 82, accel: 0.8, turn: 1.05, cargo: 40, guns: 4, rack: 1.6, turrets: 3, price: 190000, size: 2.1 },
  // ── 黒瀬組：魚
  fugu: { maker: 'kurose', line: 'stealth', name: 'フグ', note: '小さくて丸い。中身のことは、聞かれても答えない。', hull: 125, shield: 0.9, speed: 96, accel: 1.1, turn: 1.6, cargo: 26, guns: 2, rack: 1, turrets: 0, price: 16000, size: 0.95 },
  okoze: { maker: 'kurose', line: 'missile', name: 'オコゼ', note: '背びれの一本ずつが、発射筒。触った人から、静かになる。', hull: 280, shield: 1.1, speed: 86, accel: 0.9, turn: 1.35, cargo: 16, guns: 2, rack: 3.6, turrets: 0, price: 58000, size: 1.25 },
  utsubo: { maker: 'kurose', line: 'stealth', name: 'ウツボ', note: '細長い影。岩のすきまで、いつまでも待っている。', hull: 250, shield: 1.3, speed: 128, accel: 1.3, turn: 1.8, cargo: 70, guns: 3, rack: 1.5, turrets: 0, price: 84000, size: 1.3 },
  tobiuo: { maker: 'kurose', line: 'carrier', name: 'トビウオ', note: '羽を広げると、小さいのが三匹こぼれ出る。', hull: 320, shield: 1.2, speed: 88, accel: 0.85, turn: 1.2, cargo: 24, guns: 2, rack: 1, turrets: 0, bays: 3, price: 88000, size: 1.6 },
  ankou: { maker: 'kurose', line: 'stealth', name: 'アンコウ', note: '灯りをひとつ提げて、暗い海をゆっくり行く。腹の中は、だれも知らない。', hull: 560, shield: 1.4, speed: 82, accel: 0.75, turn: 1.05, cargo: 190, guns: 2, rack: 1.5, turrets: 2, price: 140000, size: 2 },
  // ── 揺籃造船台：金属
  hagane: { maker: 'yuran', line: 'gun', name: 'ハガネ', note: '艦の主砲を、船に積んだ。順番としては、砲のほうが先にあった。', hull: 920, shield: 2, speed: 84, accel: 0.8, turn: 1.15, cargo: 24, guns: 7, rack: 2, turrets: 1, price: 240000, size: 1.9, yard: 2 },
  kurogane: { maker: 'yuran', line: 'escort', name: 'クロガネ', note: '艦と呼んでいい大きさの、あなたの船。灯りの数だけ、乗る人がいる。', hull: 1350, shield: 2.4, speed: 64, accel: 0.55, turn: 0.8, cargo: 64, guns: 5, rack: 2.6, turrets: 5, price: 270000, size: 2.7, yard: 3 },
  akagane: { maker: 'yuran', line: 'carrier', name: 'アカガネ', note: '甲板が開くと、夕焼けの色がこぼれる。六機の無人機の、帰る場所。', hull: 1050, shield: 2.1, speed: 70, accel: 0.6, turn: 0.85, cargo: 60, guns: 4, rack: 2, turrets: 3, bays: 6, price: 290000, size: 2.8, yard: 4 },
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
  // ── 主砲。dmg 1発の威力 / rate 毎秒の発射数 / speed 弾の速さ / vsShield・vsHull 相性
  // pellets 一度に出る弾の数 / range 届く距離 / pierce 防壁を抜ける割合 / slow 相手を鈍らせる秒数 / leech 与えた傷が防壁に戻る割合
  pulse1: { slot: 'gun', tier: 1, by: 'watase', name: '旧式パルス砲', dmg: 6.5, rate: 4.2, speed: 720, color: '#ff8a5c', price: 300, note: 'くせがない' },
  pulse2: { slot: 'gun', tier: 2, by: 'watase', name: '連装パルス砲', dmg: 9, rate: 5.6, speed: 800, color: '#ff7a4c', price: 2600, note: 'くせがない' },
  rivet2: { slot: 'gun', tier: 2, by: 'oozuno', name: '鋲打ち砲', dmg: 6, rate: 11, speed: 660, color: '#ffd27a', vsShield: 0.6, vsHull: 1.6, price: 2900, note: '船体に強く、防壁に弱い' },
  scatter2: { slot: 'gun', tier: 2, by: 'oozuno', name: '散弾砲', dmg: 5.5, rate: 1.9, pellets: 7, range: 430, speed: 700, color: '#ffb04c', price: 3200, note: '近くで強い。遠くへは届かない' },
  pulse3: { slot: 'gun', tier: 3, by: 'watase', name: '速射パルス砲', dmg: 12, rate: 7.2, speed: 840, color: '#ff6a4c', price: 9800, note: 'くせがない' },
  heavy3: { slot: 'gun', tier: 3, by: 'oozuno', name: '重粒子砲', dmg: 42, rate: 2.2, speed: 620, color: '#9fe0ff', vsShield: 1.6, vsHull: 0.9, price: 11000, note: '防壁に強い。弾が遅い' },
  rail3: { slot: 'gun', tier: 3, by: 'hayate', name: '貫通砲', dmg: 92, rate: 0.9, speed: 2600, range: 1500, pierce: 0.5, color: '#c9f0ff', price: 13500, note: '遠くまで届き、半分が防壁を抜ける。連射がきかない' },
  numb3: { slot: 'gun', tier: 3, by: 'kurose', name: 'しびれ砲', dmg: 10.5, rate: 6, speed: 760, slow: 1.4, color: '#d08bff', price: 12500, note: '当たった相手の足が鈍る' },
  beam4: { slot: 'gun', tier: 4, by: 'teito', name: '収束光砲', dmg: 19, rate: 7.5, speed: 1500, color: '#a8ffd0', price: 29000, note: '弾が速く、当てやすい' },
  rivet4: { slot: 'gun', tier: 4, by: 'oozuno', name: '削岩機関砲', dmg: 13.5, rate: 14, speed: 700, color: '#ffc45c', vsShield: 0.6, vsHull: 1.6, price: 27000, note: '船体に強く、防壁に弱い' },
  scatter4: { slot: 'gun', tier: 4, by: 'oozuno', name: '暴風砲', dmg: 13, rate: 2.1, pellets: 8, range: 480, speed: 780, color: '#ff9a3c', price: 31000, note: '近くでは最も強い。遠くへは届かない' },
  drain4: { slot: 'gun', tier: 4, by: 'kurose', name: '吸い上げ砲', dmg: 16, rate: 6.6, speed: 900, leech: 0.16, color: '#ff7ad0', price: 33000, note: '与えた傷の一部が、防壁に戻る' },
  ember5: { slot: 'gun', tier: 5, by: 'yuran', name: '残光砲', dmg: 31, rate: 8, speed: 1300, color: '#fff2c4', vsShield: 1.15, vsHull: 1.15, price: 78000, note: '帝都の技術。弱点がない' },
  rail5: { slot: 'gun', tier: 5, by: 'yuran', name: '星貫き', dmg: 285, rate: 0.95, speed: 3200, range: 1800, pierce: 0.6, color: '#e6f8ff', price: 84000, note: '遠くまで届き、防壁を抜ける。連射がきかない' },

  // ── 誘導弾。salvo 一度に撃つ数 / splash 爆発のおよぶ広さ / slow 鈍らせる秒数
  seeker1: { slot: 'launcher', tier: 1, by: 'watase', name: '追尾弾', dmg: 70, count: 6, salvo: 1, speed: 320, turn: 2.2, price: 900, note: '1発ずつ' },
  net2: { slot: 'launcher', tier: 2, by: 'kurose', name: '網弾', dmg: 24, count: 8, salvo: 1, speed: 340, turn: 2.6, slow: 6, price: 3000, note: '当たった相手を、しばらく鈍らせる' },
  blast2: { slot: 'launcher', tier: 2, by: 'oozuno', name: '爆雷', dmg: 85, count: 5, salvo: 1, speed: 250, turn: 1.6, splash: 85, price: 3600, note: 'まわりの敵も巻きこむ' },
  pack3: { slot: 'launcher', tier: 3, by: 'hayate', name: '群狼弾', dmg: 52, count: 18, salvo: 3, speed: 360, turn: 2.8, price: 8600, note: '3発ずつ' },
  lance3: { slot: 'launcher', tier: 3, by: 'oozuno', name: '対艦槍', dmg: 420, count: 4, salvo: 1, speed: 230, turn: 0.9, price: 9900, note: '大きな艦に。小型機には当たりにくい' },
  swarm4: { slot: 'launcher', tier: 4, by: 'kurose', name: 'いわし弾', dmg: 44, count: 40, salvo: 8, speed: 400, turn: 3.4, price: 28000, note: '8発ずつ、群れで追う' },
  lance4: { slot: 'launcher', tier: 4, by: 'teito', name: '破城槍', dmg: 880, count: 4, salvo: 1, speed: 260, turn: 1, price: 32000, note: '大きな艦に。小型機には当たりにくい' },
  pack5: { slot: 'launcher', tier: 5, by: 'yuran', name: '流星群', dmg: 88, count: 36, salvo: 6, speed: 420, turn: 3.2, price: 56000, note: '6発ずつ' },
  nova5: { slot: 'launcher', tier: 5, by: 'yuran', name: '小さな太陽', dmg: 420, count: 6, salvo: 1, speed: 300, turn: 2, splash: 190, price: 69000, note: '広くまとめて焼く' },

  // ── 防壁。burst 割れるとき、まわりの敵をしびれさせる
  shield1: { slot: 'shield', tier: 1, by: 'watase', name: '中古の防壁', power: 46, regen: 5, price: 400 },
  shield2: { slot: 'shield', tier: 2, by: 'watase', name: '防壁 二型', power: 110, regen: 12, price: 2800 },
  film2: { slot: 'shield', tier: 2, by: 'hayate', name: '薄膜防壁', power: 64, regen: 34, price: 3300, note: '薄いが、すぐ戻る' },
  shield3: { slot: 'shield', tier: 3, by: 'watase', name: '防壁 三型', power: 200, regen: 20, price: 10500 },
  wall3: { slot: 'shield', tier: 3, by: 'oozuno', name: '厚壁', power: 340, regen: 7, price: 11500, note: '厚いが、戻りが遅い' },
  shield4: { slot: 'shield', tier: 4, by: 'teito', name: '総督府式防壁', power: 310, regen: 34, price: 30000 },
  film4: { slot: 'shield', tier: 4, by: 'hayate', name: 'さざなみ防壁', power: 180, regen: 95, price: 31000, note: '薄いが、すぐ戻る' },
  thorn4: { slot: 'shield', tier: 4, by: 'kurose', name: '棘の防壁', power: 270, regen: 28, burst: true, price: 34000, note: '割れるとき、まわりの敵をしびれさせる' },
  shield5: { slot: 'shield', tier: 5, by: 'yuran', name: '天蓋防壁', power: 460, regen: 50, price: 80000 },
  wall5: { slot: 'shield', tier: 5, by: 'yuran', name: '城壁', power: 800, regen: 17, price: 82000, note: '厚いが、戻りが遅い' },

  // ── 機関。mult 速さ / boost 加速の秒数 / twist 旋回の倍率
  engine1: { slot: 'engine', tier: 1, by: 'watase', name: '継ぎはぎ機関', mult: 0.95, boost: 3, price: 300 },
  engine2: { slot: 'engine', tier: 2, by: 'watase', name: '機関 二型', mult: 1.07, boost: 5, price: 2500 },
  burst2: { slot: 'engine', tier: 2, by: 'hayate', name: '追い風機関', mult: 1.02, boost: 11, price: 3000, note: '加速が長くつづく' },
  engine3: { slot: 'engine', tier: 3, by: 'watase', name: '機関 三型', mult: 1.17, boost: 6, price: 9500 },
  twist3: { slot: 'engine', tier: 3, by: 'hayate', name: 'つむじ機関', mult: 1.09, boost: 5, twist: 1.25, price: 10800, note: 'よく曲がる' },
  engine4: { slot: 'engine', tier: 4, by: 'teito', name: '巡察艦の機関', mult: 1.28, boost: 7.5, price: 27000 },
  burst4: { slot: 'engine', tier: 4, by: 'hayate', name: '嵐の機関', mult: 1.2, boost: 17, price: 28500, note: '加速が長くつづく' },
  engine5: { slot: 'engine', tier: 5, by: 'yuran', name: '彗星機関', mult: 1.4, boost: 9, price: 72000 },
  twist5: { slot: 'engine', tier: 5, by: 'yuran', name: '天狗機関', mult: 1.3, boost: 9, twist: 1.35, price: 76000, note: 'よく曲がる' },

  // ── 装甲。hull 足される船体 / heavy 遅くなる割合 / mend 自分で直る割合
  plate2: { slot: 'plate', tier: 2, by: 'oozuno', name: '鉄の当て板', hull: 60, heavy: 0.02, price: 1900 },
  light3: { slot: 'plate', tier: 3, by: 'hayate', name: '軽い骨組み', hull: 70, heavy: -0.06, price: 8800, note: '船が速くなる' },
  plate3: { slot: 'plate', tier: 3, by: 'oozuno', name: '積層装甲', hull: 170, heavy: 0.04, price: 8000 },
  plate4: { slot: 'plate', tier: 4, by: 'teito', name: '艦載装甲', hull: 320, heavy: 0.06, price: 24000 },
  heavy4: { slot: 'plate', tier: 4, by: 'oozuno', name: '岩盤装甲', hull: 560, heavy: 0.15, price: 26000, note: '重くて、とても硬い' },
  plate5: { slot: 'plate', tier: 5, by: 'yuran', name: '揺籃鋼', hull: 540, heavy: 0.05, price: 66000 },
  skin5: { slot: 'plate', tier: 5, by: 'kurose', name: '生きた外皮', hull: 360, heavy: 0.02, mend: 0.012, price: 70000, note: '戦いの合間に、自分で直る' },

  // ── 補助
  rack2: { slot: 'device', tier: 2, by: 'watase', name: '折りたたみ棚', cargo: 0.35, price: 2400, note: '積める荷 +35%' },
  sight2: { slot: 'device', tier: 2, by: 'watase', name: '照準計算機', aim: 1.7, price: 3200, note: '狙いの補正が強くなる' },
  tractor2: { slot: 'device', tier: 2, by: 'oozuno', name: '回収光線', loot: 4, price: 2200, note: '遠くの荷を引き寄せる' },
  drill2: { slot: 'device', tier: 2, by: 'oozuno', name: '小型採掘機', dig: 22, price: 3400, note: '近くの岩を、自動で少しずつ掘る' },
  mender3: { slot: 'device', tier: 3, by: 'watase', name: '修理機械', mend: 0.012, price: 9000, note: '戦いの合間に、船体を直す' },
  veil3: { slot: 'device', tier: 3, by: 'kurose', name: '二重底', veil: true, price: 8000, note: '臨検で、禁制の荷が見つからない' },
  cool3: { slot: 'device', tier: 3, by: 'hayate', name: '冷却機', rate: 0.18, price: 9800, note: '主砲の連射 +18%' },
  ammo3: { slot: 'device', tier: 3, by: 'oozuno', name: '弾薬庫', ammo: 0.6, price: 8600, note: '積める誘導弾 +60%' },
  ledger3: { slot: 'device', tier: 3, by: 'teito', name: '相場計', sell: 0.05, price: 11000, note: '荷が5%高く売れる' },
  wasp3: { slot: 'device', tier: 3, by: 'kurose', name: '無人機の巣', bays: 1, price: 14000, note: '無人機が1機、一緒に戦う' },
  rack4: { slot: 'device', tier: 4, by: 'oozuno', name: '吊り下げ倉庫', cargo: 0.6, price: 26000, note: '積める荷 +60%' },
  sight4: { slot: 'device', tier: 4, by: 'teito', name: '星読みの照準', aim: 2.6, rate: 0.06, price: 27000, note: '狙いの補正がとても強い。連射 +6%' },
  spare4: { slot: 'device', tier: 4, by: 'teito', name: '予備の防壁', spare: true, price: 30000, note: '船体があぶないとき、一度だけ防壁が満ちる' },
  wasp5: { slot: 'device', tier: 5, by: 'yuran', name: '無人機の群れ', bays: 3, price: 68000, note: '無人機が3機、一緒に戦う' },
};
// 新しい船についてくる装備。誘導弾と装甲と補助は、あとから買う
export const STARTER_FIT = { gun: 'pulse1', launcher: null, shield: 'shield1', engine: 'engine1', plate: null, device: null };
// 港ごとの、買える装備の段。揺籃は研究所の段で決まる
export const SHOP_TIER = { halba: 2, kantera: 2, mizuho: 2, ordona: 4, kurose: 3 };
