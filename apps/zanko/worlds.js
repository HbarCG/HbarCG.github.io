// AFTERGLOW：星団の地図と、あとから広げた星系・市場。最初の星系は data.js、星人の本拠は peoples.js にある。
// 星を足すときは、ここの WORLDS・TRADES・WARES_SHARE に1つずつ書き、CLUSTERS の stars に場所を書く。形は ports.js。

// ─────────────────────────────── 星団

// at は銀河の中での場所（となりの星団への矢印の向きになる）、stars は星団の地図の中での場所（0〜100）
export const CLUSTERS = {
  frontier: { en: 'FRONTIER', name: '辺境', at: [50, 50], color: '#9fdcff', stars: { halba: [22, 50], kantera: [40, 86], mizuho: [30, 18], ordona: [62, 34], kurose: [80, 74], yuran: [54, 4], mimi: [94, 12] } },
  home: { en: 'HOMESTEAD', name: '開拓星団', at: [44, 8], color: '#ffd98a', stars: { alder: [20, 78], ostra: [46, 56], helm: [68, 82], cinder: [10, 36], mistral: [36, 16], quill: [84, 34] } },
  golm: { en: 'GOLM REACH', name: 'ゴルム星団', at: [46, 96], people: 'golm', stars: { golma: [30, 24], tuff: [10, 60], obrum: [44, 74], kharn: [76, 28], sarsen: [88, 76] } },
  selk: { en: 'SELKA DEEP', name: 'セルカ星団', at: [4, 74], people: 'selk', stars: { selka: [72, 28], nacre: [40, 14], marea: [80, 76], sirene: [38, 60], thalass: [10, 30] } },
  vras: { en: 'VRASK SPUR', name: 'ヴラスク星団', at: [96, 78], people: 'vras', stars: { vrask: [18, 34], gorah: [26, 84], karnax: [50, 58], molt: [84, 76], spine: [66, 18] } },
  fiol: { en: 'FIOLE GROVE', name: 'フィオル星団', at: [6, 26], people: 'fiol', stars: { fiole: [70, 62], sylva: [34, 40], pollen: [60, 20], briar: [90, 14], radix: [26, 84] } },
  lume: { en: 'LUMEN ARRAY', name: 'ルーメン星団', at: [92, 24], people: 'lume', stars: { lumen: [20, 66], facet: [14, 22], halo: [54, 44], prisma: [66, 84], vigil: [86, 20] } },
  drift: { en: 'THE DRIFT', name: '漂流帯', at: [122, 50], color: '#c9cede', stars: { knave: [20, 24], hollow: [44, 54], requiem: [24, 84], maw: [74, 78], needle: [78, 24] } },
};

// ─────────────────────────────── 星系

const world = (en, name, line, links, level, pirates, rest) => ({ en, name, line, links, level, pirates, law: 0, ...rest });
const sky = (a, b, c, density, seed) => ({ a, b, c, density, seed });
const sun = (dir, color, power, size) => ({ dir, color, power, size });
const planet = (kind, dir, size, colors, rim, ring) => ({ kind, dir, size, colors, rim, ...(ring ? { ring } : {}) });
const port = (en, name, model, pos = [0, 0, -4100]) => ({ en, name, model, pos });

export const WORLDS = {
  // ── 開拓星団：船のメーカーの祖先たちが、最初に降りた星
  alder: world('ALDER', 'アルダー', '風車と麦の星。船乗りの半分は、ここの台所で育った。', ['halba', 'ostra', 'cinder'], 1, 0, { law: 0.5, perk: 'haven', sky: sky('#12202a', '#5a8a9a', '#8a7a4a', 0.45, 211), sun: sun([0.6, 0.42, 0.5], '#fff0c8', 3.3, 2300), planet: planet('ocean', [-0.5, -0.45, -0.75], 6800, ['#3a7a9a', '#c8b05a', '#f0e8c0'], '#bfe8ff'), station: port('ALDER MILL', 'アルダー風車港', 'home1'), gate: [500, 80, 900], belt: [2800, -100, -2300], rocks: 0.6 }),
  ostra: world('OSTRA', 'オストラ', '提灯の下で、売れない物はない。盗まれた物も、ここで買い戻せる。', ['alder', 'mizuho', 'helm', 'mistral'], 1, 0.3, { law: 0.4, perk: 'bazaar', sky: sky('#1c1026', '#8a4a5a', '#3a4a7a', 0.6, 223), sun: sun([-0.55, 0.3, -0.6], '#ffdcb0', 3, 1900), planet: planet('city', [0.6, -0.35, -0.72], 5200, ['#6a5660', '#332a3c', '#ffb45a'], '#ffc890'), station: port('OSTRA NIGHT MARKET', 'オストラ夜市', 'home2'), gate: [-450, 60, 900], belt: [-2700, 200, -2200], rocks: 0.7 }),
  helm: world('HELM', 'ヘルム', '恒星の風がいちばん強い岬。灯台の下に、操船学校がある。', ['ostra', 'quill'], 2, 0.35, { perk: 'gale', sky: sky('#061624', '#2a6a9a', '#d8a05a', 0.5, 227), sun: sun([0.3, 0.2, -0.9], '#fff8e0', 3.7, 3600), planet: planet('ice', [-0.8, -0.2, -0.5], 3800, ['#b8d4e0', '#5a88a0', '#ffffff'], '#d8f4ff'), station: port('HELM ACADEMY', 'ヘルム操船学校', 'home3'), gate: [400, 100, 900], belt: [2600, 150, -2500], rocks: 0.8 }),
  cinder: world('CINDER', 'シンダー', '恒星に近すぎる製錬所。影から出た者は、影しか残らない。', ['alder', 'mistral'], 2, 0.45, { sky: sky('#200a04', '#b04a1a', '#4a1a1a', 0.62, 229), sun: sun([-0.35, 0.12, -0.92], '#ffb060', 3.6, 7200), planet: planet('rock', [0.75, -0.3, -0.5], 2400, ['#5a2c1c', '#22100c', '#ff7a2c'], '#ff8a3c'), station: port('CINDER WORKS', 'シンダー製錬所', 'home4'), gate: [-500, 0, 900], belt: [2200, -200, -2600], rocks: 1.5 }),
  mistral: world('MISTRAL', 'ミストラル', '雲の海にうかぶ気球の町。落とした物は、二度と音を立てない。', ['ostra', 'cinder', 'briar'], 2, 0.3, { sky: sky('#1a1c30', '#8a7ab4', '#d89a8a', 0.55, 233), sun: sun([0.7, 0.3, 0.2], '#ffe4d0', 3.2, 2100), planet: planet('gas', [-0.25, -0.85, -0.5], 8600, ['#d8b8a0', '#8a7aa8', '#fff0e0'], '#ffd8c8'), station: port('MISTRAL FLOATS', 'ミストラル浮き町', 'home5'), gate: [500, 150, 900], belt: [-2900, 300, -2000], rocks: 0.5 }),
  quill: world('QUILL', 'クイル', '紙の本だけをのこす修道院。帝星の歴史とちがうことが、書いてある。', ['helm', 'facet'], 3, 0.2, { law: 0.7, perk: 'relay', sky: sky('#0c1018', '#4a5a6a', '#a8946a', 0.4, 239), sun: sun([-0.6, 0.5, 0.5], '#f8f0e0', 3.1, 1200), planet: planet('rock', [0.55, -0.25, -0.78], 4600, ['#b0a48c', '#6a6254', '#e8dcc0'], '#f0e4c8', '#c8b890'), station: port('QUILL ABBEY', 'クイル写本院', 'home6'), gate: [-400, 50, 900], belt: [2900, 0, -1900], rocks: 0.8 }),
  // ── ゴルム星団
  tuff: world('TUFF', 'トゥフ', '岩の子どもたちの星。まだ柔らかい手が、壁に絵を彫っている。', ['golma'], 2, 0, { people: 'golm', perk: 'haven', sky: sky('#1a1612', '#7a6a4a', '#9a5a3a', 0.5, 241), sun: sun([0.5, 0.5, -0.4], '#ffe0b0', 3.1, 1700), planet: planet('rock', [-0.7, -0.3, -0.6], 5000, ['#c89a6a', '#7a5638', '#f0cc98'], '#ffd8a0'), station: port('TUFF CRADLE', 'トゥフの揺り籠', 'golm3'), gate: [450, 60, 900], belt: [2700, 100, -2200] }),
  obrum: world('OBRUM', 'オブルム', '惑星の割れ目が、そのまま炉になっている。槌の音は三百年、止まらない。', ['golma', 'kharn', 'sarsen'], 4, 0.35, { people: 'golm', sky: sky('#180804', '#a03c10', '#2c1c1c', 0.74, 251), sun: sun([-0.6, 0.25, 0.6], '#ff9a50', 2.9, 2600), planet: planet('rock', [0.35, -0.55, -0.75], 7200, ['#2c1a14', '#120a0a', '#ff6a1c'], '#ff7a30'), station: port('OBRUM FORGE', 'オブルム大炉', 'golm4'), gate: [-450, 40, 900], belt: [-2500, -100, -2500], rocks: 1.3 }),
  sarsen: world('SARSEN', 'サーセン', '輪に立つ石だけがある。だれが置いたのかを、岩の人びとも語らない。', ['kharn', 'obrum'], 5, 0.5, { people: 'golm', perk: 'fog', sky: sky('#14181a', '#5a6a6a', '#8a8a7a', 0.95, 257), sun: sun([0.2, 0.3, -0.9], '#e8ead8', 2.3, 2800), planet: planet('rock', [-0.55, 0.15, -0.8], 3000, ['#8a8c84', '#4a4c48', '#c8ccc0'], '#dce4d8'), station: port('SARSEN CIRCLE', 'サーセン環石', 'golm5'), gate: [400, 0, 900], belt: [2600, 0, -2400], rocks: 1.2 }),
  // ── セルカ星団
  nacre: world('NACRE', 'ナクレ', '真珠を育てる浅い海。月が二つ重なる夜に、いちばん大きな粒が採れる。', ['selka', 'sirene'], 2, 0.3, { people: 'selk', perk: 'swift', sky: sky('#0c1c2c', '#4a9aa8', '#c8a0b8', 0.5, 263), sun: sun([0.6, 0.4, 0.4], '#fff4f0', 3.4, 1600), planet: planet('ocean', [-0.4, -0.55, -0.75], 6400, ['#3aa0b0', '#e8d0d8', '#ffffff'], '#d0fff8'), station: port('NACRE BEDS', 'ナクレ真珠棚', 'selk3'), gate: [450, 100, 900], belt: [-2800, 0, -2100], rocks: 0.5 }),
  sirene: world('SIRENE', 'シレーネ', '歌が潮を動かす海峡。歌い手が休むと、船が一隻ずつ消える。', ['nacre', 'marea', 'thalass'], 4, 0.45, { people: 'selk', perk: 'gale', sky: sky('#0a0c28', '#2a5ab4', '#7a3a9a', 0.68, 269), sun: sun([-0.5, 0.35, -0.7], '#dce8ff', 3.1, 2000), planet: planet('gas', [0.6, -0.4, -0.68], 6000, ['#3a6ac0', '#1c2c6a', '#a8d8ff'], '#90c8ff', '#6a98d8'), station: port('SIRENE CHOIR', 'シレーネ歌台', 'selk4'), gate: [-450, 120, 900], belt: [2700, 200, -2300], rocks: 0.7 }),
  thalass: world('THALASS', 'タラス', '光のとどかない深み。ここで生まれた者は、目のかわりに声を持つ。', ['sirene', 'radix'], 5, 0.5, { people: 'selk', perk: 'fog', sky: sky('#01060c', '#0a2c44', '#0c3c3c', 0.9, 271), sun: sun([0.3, 0.7, 0.5], '#8ad0e8', 1.9, 600), planet: planet('ocean', [0.5, -0.5, -0.75], 7600, ['#04182c', '#0a3c4c', '#2cd8c8'], '#2ce0d8'), station: port('THALASS TRENCH', 'タラス深淵港', 'selk5'), gate: [350, 0, 900], belt: [-2600, -300, -2400], rocks: 0.9 }),
  // ── ヴラスク星団
  karnax: world('KARNAX', 'カルナクス', '牙を打つ工廠。負けた艦の名は、次の砲身の内側に刻まれる。', ['vrask', 'gorah', 'molt'], 5, 0.2, { people: 'vras', sky: sky('#140404', '#7a1c14', '#5a3a1c', 0.66, 277), sun: sun([-0.55, 0.3, 0.6], '#ffa890', 3, 2200), planet: planet('city', [0.6, -0.4, -0.7], 5600, ['#3c1c1c', '#180c0e', '#ffae3c'], '#ff6a4a', '#8a3c2c'), station: port('KARNAX ARSENAL', 'カルナクス工廠', 'vras3'), gate: [400, 60, 900], belt: [2600, -200, -2300], rocks: 1.2 }),
  molt: world('MOLT', 'モルト', '大きくなった者が殻を脱ぎに来る星。抜け殻の谷には、値がつく。', ['karnax', 'spine'], 4, 0.7, { people: 'vras', perk: 'graves', sky: sky('#1c1008', '#9a6a3c', '#6a2c2c', 0.8, 281), sun: sun([0.7, 0.2, -0.5], '#ffd0a0', 2.8, 2700), planet: planet('rock', [-0.65, -0.35, -0.65], 5800, ['#b08a64', '#5a3c2c', '#e8c8a0'], '#ffc890'), station: port('MOLT VALE', 'モルト脱殻谷', 'vras4'), gate: [-400, 0, 900], belt: [-2500, 100, -2500], rocks: 1.2 }),
  spine: world('SPINE', 'スピネ', '漂流帯とのさかいに立つ要塞。首ひとつに、二倍を払う。', ['vrask', 'molt', 'requiem'], 6, 0.8, { people: 'vras', perk: 'bounty', sky: sky('#0c0410', '#6a1c4a', '#9a3c1c', 0.72, 283), sun: sun([0.35, 0.25, 0.85], '#ffb0b8', 2.9, 1500), planet: planet('ice', [-0.5, 0.2, -0.85], 3200, ['#7a4a5a', '#3a1c2c', '#e8a8b0'], '#ff90a8'), station: port('SPINE BASTION', 'スピネ要塞', 'vras5'), gate: [450, 80, 900], belt: [2500, 200, -2600], rocks: 1.1 }),
  // ── フィオル星団
  pollen: world('POLLEN', 'ポルン', '花粉の季節だけ開く市。買い物の半分は、種のまま渡される。', ['fiole', 'sylva', 'briar'], 2, 0.25, { people: 'fiol', perk: 'bazaar', sky: sky('#20180a', '#c89a3c', '#8a5a8a', 0.66, 293), sun: sun([0.5, 0.45, 0.5], '#fff0b0', 3.3, 2500), planet: planet('gas', [-0.6, -0.4, -0.7], 5600, ['#e8c060', '#a87a3c', '#fff0b8'], '#ffe890'), station: port('POLLEN FAIR', 'ポルン花市', 'fiol3'), gate: [400, 100, 900], belt: [2800, 100, -2200], rocks: 0.6 }),
  briar: world('BRIAR', 'ブライア', '星団をかこむ、いばらの垣。悪意のある船だけが、傷だらけで見つかる。', ['pollen', 'mistral'], 4, 0, { people: 'fiol', perk: 'haven', sky: sky('#0a1410', '#2c5a3c', '#7a2c4a', 0.76, 307), sun: sun([-0.6, 0.3, -0.5], '#e8ffd0', 2.9, 1400), planet: planet('ocean', [0.55, -0.45, -0.72], 5200, ['#1c4a34', '#6a2c44', '#c8e8a0'], '#a8e890'), station: port('BRIAR HEDGE', 'ブライアの垣', 'fiol4'), gate: [-450, 50, 900], belt: [-2600, 0, -2300], rocks: 0.9 }),
  radix: world('RADIX', 'ラディクス', '根が月をひとつ、食べおわるところ。こぼれた鉱脈は、だれが拾ってもいい。', ['fiole', 'thalass'], 3, 0.5, { people: 'fiol', perk: 'rich', sky: sky('#100c0a', '#5a4a2c', '#2c5a4a', 0.7, 311), sun: sun([0.55, 0.25, 0.65], '#f0e8b0', 2.8, 1900), planet: planet('rock', [-0.5, -0.2, -0.82], 4400, ['#6a5a44', '#2c3c24', '#a8c06a'], '#c8d890'), station: port('RADIX KNOT', 'ラディクスの結び目', 'fiol5'), gate: [400, -40, 900], belt: [1500, 0, -2500], rocks: 1.4 }),
  // ── ルーメン星団
  facet: world('FACET', 'ファセット', '鏡の野。光も門も、ここでは一度に四方へ折れる。', ['lumen', 'quill'], 4, 0.25, { people: 'lume', perk: 'relay', sky: sky('#101428', '#5a7ac8', '#c88ac8', 0.4, 313), sun: sun([0.55, 0.5, -0.5], '#f0f4ff', 3.6, 1300), planet: planet('ice', [-0.6, -0.35, -0.7], 5000, ['#a8c8f0', '#5a6ab0', '#ffffff'], '#c8dcff'), station: port('FACET FIELD', 'ファセット鏡野', 'lume3'), gate: [-400, 80, 900], belt: [2900, -100, -2100], rocks: 0.7 }),
  halo: world('HALO', 'ヘイロー', '恒星のまわりに組んだ、巨大なレンズの輪。遠い死者の光を集めている。', ['lumen', 'prisma', 'vigil'], 5, 0.35, { people: 'lume', perk: 'gale', sky: sky('#1a1020', '#c87a5a', '#6a4a9a', 0.36, 317), sun: sun([-0.15, 0.3, -0.94], '#fff0d8', 3.7, 5200), planet: planet('gas', [0.85, -0.2, -0.3], 3400, ['#e8b8a0', '#8a5a9a', '#fff4e0'], '#ffd8e8', '#ffe0c0'), station: port('HALO LENS', 'ヘイロー集光環', 'lume4'), gate: [500, 0, 900], belt: [-2800, 200, -2000], rocks: 0.6 }),
  vigil: world('VIGIL', 'ヴィジル', '最後の灯。漂流帯へ行く船の名を、ここで水晶に書く。帰れば、消す。', ['halo', 'needle'], 6, 0.45, { people: 'lume', perk: 'mend', sky: sky('#04040c', '#2c2c5a', '#4a8a9a', 0.3, 331), sun: sun([0.6, 0.55, 0.5], '#dce0ff', 2.5, 700), planet: planet('ice', [-0.7, -0.1, -0.7], 2200, ['#8a90c0', '#3c406a', '#e0e4ff'], '#b8c0ff'), station: port('VIGIL LAMP', 'ヴィジル終灯', 'lume5'), gate: [-350, 0, 900], belt: [2500, 0, -2500], rocks: 0.9 }),
  // ── 漂流帯：だれの地図にもなかった場所
  knave: world('KNAVE', 'ネイヴ', '海賊の都。ここでだけは、だれもあなたの積荷をたずねない。', ['prisma', 'hollow', 'needle'], 6, 0.9, { perk: 'bounty', sky: sky('#140a10', '#7a3c2c', '#3c5a4a', 0.78, 337), sun: sun([0.6, 0.2, -0.6], '#ffc090', 2.6, 1800), planet: planet('city', [-0.6, -0.4, -0.7], 4800, ['#4a3c34', '#1c1614', '#ff9a3c'], '#ffa870'), station: port('KNAVE ANCHORAGE', 'ネイヴ錨地', 'drift1'), gate: [450, 0, 900], belt: [-2600, 200, -2400], rocks: 1.1 }),
  hollow: world('HOLLOW', 'ホロウ', '中身を抜かれた惑星。残った皮の内側に、だれかの灯りがともる。', ['knave', 'requiem'], 6, 0.5, { perk: 'rich', sky: sky('#0c0e14', '#3c4a5a', '#8a5a3c', 0.6, 347), sun: sun([-0.5, 0.4, 0.5], '#e8e0d0', 2.7, 1500), planet: planet('rock', [0.5, -0.1, -0.86], 6600, ['#3c4048', '#08090c', '#ffb05a'], '#9ab0c8', '#5a6068'), station: port('HOLLOW CROWN', 'ホロウの冠', 'drift2'), gate: [-450, 100, 900], belt: [1500, 0, -2500], rocks: 1.5 }),
  requiem: world('REQUIEM', 'レクイエム', '名前のない艦が、千隻ならんで眠る。番人の機械だけが、まだ巡回している。', ['hollow', 'maw', 'spine'], 7, 0.6, { perk: 'graves', foes: ['drone', 'drone', 'guard'], sky: sky('#0a0c0e', '#4a5456', '#6a6a8a', 0.84, 349), sun: sun([0.3, 0.3, 0.9], '#d8e4e8', 2.3, 900), planet: planet('ice', [-0.6, -0.3, -0.74], 5400, ['#5a666a', '#2c3438', '#b8c8cc'], '#a8c0c8', '#6a787c'), station: port('REQUIEM GATEHOUSE', 'レクイエム門番小屋', 'drift3'), gate: [400, 50, 900], belt: [2600, 0, -2300], rocks: 1.2 }),
  maw: world('MAW', 'モウ', '光を食べる穴。観測者たちは、落ちていく時計をずっと見ている。', ['requiem', 'needle'], 8, 0.5, { perk: 'storm', sky: sky('#020204', '#3c1c0c', '#1c1c3c', 0.5, 353), sun: sun([0.6, 0.3, 0.5], '#ffe0b8', 2.4, 500), planet: planet('rock', [-0.1, 0.12, -1], 4200, ['#000000', '#000000', '#040202'], '#ffb45a', '#ffce8a'), station: port('MAW OBSERVATORY', 'モウ観測所', 'drift4', [1500, -200, -3700]), gate: [-300, 0, 900], belt: [-2600, -100, -1900], rocks: 1.1 }),
  needle: world('NEEDLE', 'ニードル', 'だれが、何のために刺したのか。星の海に、一本の針が立っている。', ['maw', 'vigil', 'knave'], 8, 0.4, { foes: ['drone', 'guard', 'guard'], sky: sky('#060a10', '#1c6a6a', '#8a8ac8', 0.34, 359), sun: sun([-0.5, 0.45, -0.6], '#d8fff4', 3, 800), planet: planet('ocean', [0.7, -0.4, -0.55], 4400, ['#0c3c44', '#3c8a8a', '#d8fff8'], '#8affe8', '#5ac8b8'), station: port('THE NEEDLE', 'ニードル基部', 'drift5'), gate: [400, 0, 900], belt: [2800, 100, -2300], rocks: 1 }),
};

// ─────────────────────────────── 産物と市場（書き方は peoples.js と同じ。1より小さいのが、その港の産物）

export const FINDS = {
  honey: { name: '星蜜', base: 90, depth: 140 },
  fossil: { name: '星の化石', base: 420, depth: 55 },
};
export const TRADES = {
  alder: { water: 0.8, food: 0.55, metal: 1.35, wares: 1.35, parts: 1.4, medicine: 1.35, honey: 0.62 },
  ostra: { food: 1.25, ore: 1.35, metal: 1.25, wares: 0.66, medicine: 1.3, wine: 1.3, relic: 1.25, honey: 1.35, spore: 1.3, pearl: 1.25 },
  helm: { water: 1.25, food: 1.4, metal: 1.3, parts: 0.72, medicine: 1.3, wine: 1.35, honey: 1.3 },
  cinder: { water: 1.55, ore: 1.4, food: 1.45, metal: 0.5, parts: 0.85, wine: 1.3, honey: 1.25, blade: 0.9 },
  mistral: { water: 0.5, food: 1.3, metal: 1.45, wares: 1.3, medicine: 0.75, wine: 0.85, honey: 1.4 },
  quill: { food: 1.3, wares: 1.4, parts: 1.3, medicine: 0.7, wine: 0.66, relic: 1.55, fossil: 1.3, prism: 1.2, honey: 1.35 },
  tuff: { water: 1.35, food: 1.5, ore: 0.6, wares: 1.5, medicine: 1.4, geode: 0.8, honey: 1.5 },
  obrum: { water: 1.5, ore: 1.35, food: 1.5, metal: 0.46, parts: 0.7, arms: 0.66, blade: 1.4, geode: 1.25, spore: 1.4 },
  sarsen: { food: 1.45, metal: 0.85, medicine: 1.5, wine: 1.4, relic: 0.62, geode: 0.7, prism: 1.4, fossil: 1.25 },
  nacre: { water: 0.6, food: 1.3, metal: 1.45, parts: 1.4, wares: 1.3, pearl: 0.55, spore: 1.3, honey: 1.4 },
  sirene: { food: 1.35, wares: 1.4, medicine: 0.62, wine: 1.45, relic: 1.4, pearl: 0.8, prism: 1.3, blade: 1.45 },
  thalass: { ore: 0.7, food: 1.5, metal: 1.4, parts: 1.5, medicine: 0.66, pearl: 1.2, geode: 1.35, fossil: 1.35 },
  karnax: { ore: 1.55, food: 1.5, metal: 1.55, parts: 0.72, medicine: 1.5, arms: 0.46, blade: 0.6, prism: 1.45 },
  molt: { water: 1.4, food: 1.55, wares: 1.4, medicine: 1.5, blade: 0.5, relic: 0.8, pearl: 1.45, honey: 1.4 },
  spine: { food: 1.6, metal: 1.4, medicine: 0.72, wine: 1.5, arms: 1.5, blade: 0.85, geode: 1.4, fossil: 1.2 },
  pollen: { metal: 1.35, parts: 1.35, wares: 1.3, food: 0.7, spore: 0.52, honey: 0.72, pearl: 1.35, geode: 1.45, prism: 1.35 },
  briar: { water: 1.3, metal: 1.4, arms: 1.4, wine: 0.7, medicine: 0.75, spore: 0.72, blade: 1.35, wares: 1.4 },
  radix: { water: 1.4, ore: 0.46, metal: 0.8, food: 0.8, wares: 1.45, parts: 1.45, geode: 1.4, spore: 0.7, pearl: 1.2 },
  facet: { ore: 1.5, food: 1.3, metal: 1.4, parts: 0.62, wine: 1.35, relic: 1.4, prism: 0.72, spore: 1.4 },
  halo: { food: 1.45, metal: 1.5, parts: 1.3, medicine: 1.35, wares: 0.72, prism: 0.52, pearl: 1.35, honey: 1.5 },
  vigil: { food: 1.55, water: 1.45, medicine: 1.5, wine: 1.5, prism: 0.8, relic: 0.85, fossil: 1.4, blade: 1.3 },
  knave: { food: 1.5, medicine: 1.65, wine: 1.6, parts: 1.4, arms: 1.55, wares: 0.7, relic: 0.6, prism: 1.4, geode: 1.35, pearl: 1.45, fossil: 1.45 },
  hollow: { water: 1.6, food: 1.6, ore: 0.44, metal: 0.55, parts: 1.5, medicine: 1.5, geode: 0.8, fossil: 0.72, honey: 1.6 },
  requiem: { food: 1.55, medicine: 1.5, wine: 1.55, metal: 0.6, parts: 0.62, relic: 0.5, fossil: 0.8, arms: 0.75, prism: 1.4 },
  maw: { metal: 0.6, water: 1.6, food: 1.65, parts: 1.55, wares: 1.55, medicine: 1.5, prism: 1.5, fossil: 1.35, relic: 1.5 },
  needle: { food: 1.65, metal: 1.5, parts: 1.4, wine: 1.6, medicine: 1.55, spore: 1.55, fossil: 0.58, pearl: 1.5, blade: 1.45 },
};
// 新しい産物を、もとからある港でも買う
export const WANTS = { halba: { honey: 1.3 }, kantera: { honey: 1.35 }, ordona: { fossil: 1.25, honey: 1.3 }, kurose: { fossil: 1.2 }, golma: { honey: 1.3 }, marea: { honey: 1.35 }, lumen: { fossil: 1.25 }, prisma: { fossil: 1.3 }, vrask: { honey: 1.3 }, gorah: { fossil: 1.2 } };

export const WORLD_TIER = { alder: 2, ostra: 3, helm: 2, cinder: 2, mistral: 2, quill: 3, tuff: 2, obrum: 4, sarsen: 3, nacre: 2, sirene: 3, thalass: 4, karnax: 4, molt: 3, spine: 4, pollen: 3, briar: 3, radix: 3, facet: 4, halo: 4, vigil: 4, knave: 4, hollow: 4, requiem: 4, maw: 4, needle: 4 };
// どの造船所の品が出回るか（合計100）
export const WORLD_SHARES = {
  alder: { holloway: 56, eisenbruch: 24, hayate: 20 }, ostra: { jinglan: 34, holloway: 24, hayate: 22, nordhav: 20 }, helm: { nordhav: 46, holloway: 30, hayate: 24 }, cinder: { eisenbruch: 60, holloway: 22, jinglan: 18 }, mistral: { hayate: 50, nordhav: 26, holloway: 24 }, quill: { jinglan: 50, nordhav: 30, eisenbruch: 20 },
  tuff: { golm: 50, holloway: 30, eisenbruch: 20 }, obrum: { golm: 52, eisenbruch: 48 }, sarsen: { golm: 54, vras: 26, nordhav: 20 },
  nacre: { selk: 52, hayate: 28, jinglan: 20 }, sirene: { selk: 50, fiol: 28, nordhav: 22 }, thalass: { selk: 54, nordhav: 46 },
  karnax: { vras: 56, eisenbruch: 24, golm: 20 }, molt: { vras: 54, nordhav: 26, holloway: 20 }, spine: { vras: 52, golm: 26, nordhav: 22 },
  pollen: { fiol: 48, jinglan: 28, holloway: 24 }, briar: { fiol: 54, hayate: 26, selk: 20 }, radix: { fiol: 50, eisenbruch: 30, holloway: 20 },
  facet: { lume: 52, jinglan: 28, hayate: 20 }, halo: { lume: 54, fiol: 26, jinglan: 20 }, vigil: { lume: 56, nordhav: 24, hayate: 20 },
  knave: { nordhav: 34, holloway: 24, vras: 22, jinglan: 20 }, hollow: { eisenbruch: 36, golm: 34, nordhav: 30 }, requiem: { arsenale: 40, nordhav: 32, eisenbruch: 28 }, maw: { lume: 36, arsenale: 34, jinglan: 30 }, needle: { lume: 40, selk: 32, arsenale: 28 },
};
