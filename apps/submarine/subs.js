// 無音潜航：潜水艦31隻の数値と文章、系統（どの艦からどの艦へ進めるか）。
//
// 寸法・排水量・速力・発射管の数は、広く公表されている値をもとにしている。
// 静粛性・ソナー性能・圧壊深度は各国とも非公開なので、公開文献での評価と、遊びとしての釣り合いから決めた推定値。
//
// 単位：長さ m、速力 kn（ノット）、排水量 t、深度 m、音は dB、時間は秒（ゲームの中の時間）
//
// noise     … 5ノットで静かに走るときに出す音
// ear       … 艦首ソナーの聞く力（大きいほど遠くを聞ける）
// towed     … 曳航ソナーの聞く力。真後ろの死角もなくなる（無い艦は 0）
// echo      … 探信音の映りやすさ
// test/crush… 試験深度（安全に潜れる深さ）と圧壊深度
// reserve   … 予備浮力（排水量に対する割合）。浸水にどれだけ耐えられるか
// hull      … 外殻の守り（小さいほど丈夫）。複殻の艦は、爆発が耐圧殻に届くまでに弱まる
// tubes/stock… 発射管の数と、管に入っている分を含む魚雷の数
// shkval/rockets/antiship… 超高速魚雷・対潜ミサイル・対艦ミサイルの数
// reload    … 魚雷1本を管に込める時間
// pump      … 排水の力 m³/s
// battery   … 20ノットで走り続けたとき電池が尽きるまでの時間（0 は原子力＝尽きない）
// gift      … 頂点の艦だけの、生まれつきの持ち味（強化と同じ項目。growth.js の STATS）
// stalk     … 自動の艦長が、目標を追うときの速さ（書いていない艦は、原子力なら8、通常動力なら5ノット）
// strike    … 対地攻撃の作戦で、よぶんに積める巡航ミサイルの数
// shape     … 3Dの形（models.js の makeSub）

export const SUBS = {
  kilo: {
    name: 'キロ型', full: '877型潜水艦（キロ型）', nation: 'ソ連', kind: '通常動力', role: '待ち伏せ',
    length: 73, beam: 9.9, disp: 3076, vmax: 17, noise: 106.5, ear: 18, towed: 0, echo: 13, test: 240, crush: 360, reserve: 0.28, hull: 0.65,
    tubes: 6, stock: 14, shkval: 0, rockets: 0, reload: 120, decoys: 5, pump: 0.35, battery: 2200,
    text: '「海のブラックホール」と呼ばれた静かな艦。二重の船殻と大きな予備浮力で、1発の命中には耐えやすい。足は遅いので、先に静かに待つのがこつ。',
    shape: { bow: 'blunt', sail: 0.40, sailLen: 0.17, sailH: 0.42, planes: 'hull', tail: 'cross', prop: 6, casing: 0.2, color: '#15191b' },
  },

  // ─────────── 静粛
  t209: {
    name: '209型', full: '209型1200潜水艦', nation: '西ドイツ', kind: '通常動力', role: '軽',
    length: 56, beam: 6.2, disp: 1285, vmax: 22, noise: 103, ear: 20, towed: 0, echo: 9, test: 250, crush: 500, reserve: 0.12, hull: 1,
    tubes: 8, stock: 14, shkval: 0, rockets: 0, reload: 95, decoys: 5, pump: 0.22, battery: 1700,
    text: '世界で最も多く輸出された小さな艦。探信音に映りにくく小回りがきき、8門を一度に撃てる。そのかわり、1発当たればほぼ沈む。',
    shape: { bow: 'round', sail: 0.40, sailLen: 0.15, sailH: 0.55, planes: 'bow', tail: 'cross', prop: 5, casing: 0.14, color: '#23292b' },
  },
  gotland: {
    name: 'ゴトランド級', full: 'ゴトランド級潜水艦', nation: 'スウェーデン', kind: '通常動力（AIP）', role: '待ち伏せ',
    length: 60.4, beam: 6.2, disp: 1599, vmax: 20, noise: 101, ear: 21, towed: 0, echo: 8, test: 230, crush: 450, reserve: 0.12, hull: 0.9,
    tubes: 6, stock: 18, shkval: 0, rockets: 0, reload: 95, decoys: 5, pump: 0.25, battery: 2800,
    text: '空気を使わないスターリング機関で、何週間も潜っていられる小さな艦。演習で、アメリカの空母のそばまで気づかれずに近づいた。',
    shape: { bow: 'round', sail: 0.38, sailLen: 0.15, sailH: 0.55, planes: 'sail', tail: 'x', prop: 7, casing: 0.12, color: '#1a2224' },
  },
  soryu: {
    name: 'そうりゅう型', full: 'そうりゅう型潜水艦', nation: '日本', kind: '通常動力（AIP）', role: '待ち伏せ',
    length: 84, beam: 9.1, disp: 4200, vmax: 20, noise: 101, ear: 21, towed: 23, echo: 9, test: 350, crush: 600, reserve: 0.12, hull: 1.2,
    tubes: 6, stock: 18, shkval: 0, rockets: 0, reload: 100, decoys: 5, pump: 0.3, battery: 3200,
    text: '吸音タイルに覆われた、とびきり静かな艦。曳航ソナーで先に聞きつけ、気づかれる前に撃つ。X字の舵で小回りもきく。',
    shape: { bow: 'round', sail: 0.33, sailLen: 0.13, sailH: 0.52, planes: 'sail', tail: 'x', prop: 7, casing: 0.12, color: '#14171a' },
  },
  t212: {
    name: '212A型', full: '212A型潜水艦', nation: 'ドイツ', kind: '通常動力（燃料電池）', role: '待ち伏せ',
    length: 56, beam: 7, disp: 1830, vmax: 20, noise: 99.5, ear: 21, towed: 24, echo: 7, test: 270, crush: 600, reserve: 0.13, hull: 1.2,
    tubes: 6, stock: 13, shkval: 0, rockets: 0, reload: 100, decoys: 6, pump: 0.3, battery: 3800,
    text: '磁石に反応しない鋼と燃料電池で、音も熱もほとんど出さない艦。小さくて映りにくいが、積める魚雷は13本しかない。',
    shape: { bow: 'round', sail: 0.36, sailLen: 0.17, sailH: 0.50, planes: 'sail', tail: 'x', prop: 7, casing: 0.1, fillet: true, color: '#20272b' },
  },
  taigei: {
    name: 'たいげい型', full: 'たいげい型潜水艦', nation: '日本', kind: '通常動力', role: '待ち伏せ', top: '静かさ1位', gift: { battery: 60 },
    length: 84, beam: 9.1, disp: 4300, vmax: 20, noise: 97.5, ear: 22.5, towed: 25.5, echo: 8, test: 350, crush: 600, reserve: 0.15, hull: 1.0,
    tubes: 6, stock: 20, shkval: 0, rockets: 0, reload: 88, decoys: 6, pump: 0.35, battery: 4200,
    text: 'リチウムイオン電池で、息つぎなしに長く走れる艦。すぐそばを通っても気づかれないほど静か。足は遅いので、追われたら逃げ切れない。',
    shape: { bow: 'round', sail: 0.33, sailLen: 0.13, sailH: 0.50, planes: 'sail', tail: 'x', prop: 7, casing: 0.12, fillet: true, color: '#101315' },
  },

  // ─────────── 狩人
  sturgeon: {
    name: 'スタージョン級', full: 'スタージョン級原子力潜水艦', nation: 'アメリカ', kind: '原子力', role: '中', stalk: 5,
    length: 89.1, beam: 9.65, disp: 4780, vmax: 26, noise: 106.5, ear: 23.5, towed: 25, echo: 14, test: 400, crush: 590, reserve: 0.14, hull: 0.9,
    tubes: 4, stock: 23, shkval: 0, rockets: 0, reload: 90, decoys: 6, pump: 0.6, battery: 0,
    text: '冷戦の海で、相手の艦を何週間も後ろから追いつづけた艦。艦首の大きな球形ソナーで、遠くの音を聞きわける。',
    shape: { bow: 'ellipse', sail: 0.32, sailLen: 0.08, sailH: 0.62, planes: 'sail', tail: 'cross', prop: 7, casing: 0, color: '#1a1e21' },
  },
  la: {
    name: '改ロス級', full: '改ロサンゼルス級原子力潜水艦', nation: 'アメリカ', kind: '原子力', role: '中', stalk: 5,
    length: 110, beam: 10.1, disp: 6927, vmax: 32, noise: 105.5, ear: 24, towed: 27, echo: 16, test: 290, crush: 450, reserve: 0.14, hull: 0.9,
    tubes: 4, stock: 26, shkval: 0, rockets: 0, reload: 75, decoys: 7, pump: 0.8, battery: 0,
    text: '攻撃型原潜の標準。耳がよく、足も速く、弱点が少ない。発射管は4門と少なめなので、撃つ相手を選ぶ。',
    shape: { bow: 'ellipse', sail: 0.31, sailLen: 0.075, sailH: 0.48, planes: 'bow', tail: 'cross', prop: 7, casing: 0, color: '#16191c' },
  },
  trafalgar: {
    name: 'トラファルガー級', full: 'トラファルガー級原子力潜水艦', nation: 'イギリス', kind: '原子力', role: '中',
    length: 85.4, beam: 9.8, disp: 5300, vmax: 30, noise: 104, ear: 25, towed: 28, echo: 13, test: 300, crush: 600, reserve: 0.14, hull: 0.9,
    tubes: 5, stock: 30, shkval: 0, rockets: 0, reload: 68, decoys: 7, pump: 0.8, battery: 0, stalk: 6,
    text: '筒の中で羽根を回すポンプジェットを、早くから使ったイギリスの艦。静かに近づき、相手が気づく前に撃つ。',
    shape: { bow: 'blunt', sail: 0.36, sailLen: 0.10, sailH: 0.50, planes: 'bow', tail: 'cross', prop: 0, casing: 0.12, color: '#14181a' },
  },
  astute: {
    name: 'アスチュート級', full: 'アスチュート級原子力潜水艦', nation: 'イギリス', kind: '原子力', role: '中',
    length: 97, beam: 11.3, disp: 7800, vmax: 30, noise: 102, ear: 26.5, towed: 30, echo: 14, test: 300, crush: 620, reserve: 0.15, hull: 0.75,
    tubes: 6, stock: 38, shkval: 0, rockets: 0, reload: 55, decoys: 8, pump: 1, battery: 0, stalk: 5,
    text: '巨大な計算機で、海じゅうの音を同時に聞きわける艦。英仏海峡にいながら、大西洋の向こうの船が聞こえるとうたわれる。',
    shape: { bow: 'blunt', sail: 0.38, sailLen: 0.13, sailH: 0.44, planes: 'bow', tail: 'cross', prop: 0, casing: 0.24, blended: 0.25, color: '#15191c' },
  },
  seawolf: {
    name: 'シーウルフ級', full: 'シーウルフ級原子力潜水艦', nation: 'アメリカ', kind: '原子力', role: '中', top: '聴音1位', gift: { guide: 90, wise: 60, warhead: 15 }, stalk: 5,
    length: 107.6, beam: 12.2, disp: 9138, vmax: 35, noise: 100.5, ear: 28, towed: 32, echo: 13, test: 490, crush: 730, reserve: 0.18, hull: 0.65,
    tubes: 8, stock: 50, shkval: 0, rockets: 0, reload: 42, decoys: 9, pump: 1.1, battery: 0,
    text: '冷戦の終わりに3隻だけ造られた、高価な狩人。だれよりも遠くを聞き、8門の発射管で続けざまに撃つ。静かさでは たいげい型に、打たれ強さではタイフーン級にゆずる。',
    shape: { bow: 'ellipse', sail: 0.30, sailLen: 0.10, sailH: 0.42, planes: 'hull', tail: 'six', prop: 0, casing: 0, fillet: true, color: '#121417' },
  },

  // ─────────── 快速
  november: {
    name: 'ノヴェンバー級', full: '627A型原子力潜水艦（ノヴェンバー級）', nation: 'ソ連', kind: '原子力', role: '快速',
    length: 107.4, beam: 7.9, disp: 4750, vmax: 30, noise: 111, ear: 20, towed: 0, echo: 13, test: 300, crush: 500, reserve: 0.3, hull: 0.48,
    tubes: 8, stock: 20, shkval: 0, rockets: 0, reload: 85, decoys: 6, pump: 0.6, battery: 0,
    text: 'ソ連がはじめて造った原潜。細長い船体と2つの推進器で30ノットを出す。音は大きいが、そのころの追いかけてくる魚雷より速かった。',
    shape: { bow: 'round', sail: 0.38, sailLen: 0.13, sailH: 0.50, planes: 'hull', tail: 'cross', prop: 4, shafts: 2, casing: 0.14, color: '#20272a' },
  },
  skipjack: {
    name: 'スキップジャック級', full: 'スキップジャック級原子力潜水艦', nation: 'アメリカ', kind: '原子力', role: '快速',
    length: 76.8, beam: 9.65, disp: 3570, vmax: 33, noise: 109.5, ear: 22, towed: 0, echo: 12, test: 210, crush: 400, reserve: 0.16, hull: 0.7,
    tubes: 6, stock: 24, shkval: 0, rockets: 0, reload: 75, decoys: 7, pump: 0.6, battery: 0,
    text: '涙の粒の形をした船体に、1つの大きな推進器。いまの潜水艦の形は、この艦から始まった。よく曲がり、よく走る。',
    shape: { bow: 'ellipse', sail: 0.36, sailLen: 0.11, sailH: 0.62, planes: 'sail', tail: 'cross', prop: 5, casing: 0, color: '#1c2124' },
  },
  victor: {
    name: 'ヴィクター級', full: '671型原子力潜水艦（ヴィクター級）', nation: 'ソ連', kind: '原子力', role: '快速',
    length: 93, beam: 10.6, disp: 6085, vmax: 33, noise: 109.5, ear: 23, towed: 0, echo: 13, test: 320, crush: 550, reserve: 0.3, hull: 0.5,
    tubes: 6, stock: 18, shkval: 3, rockets: 0, reload: 58, decoys: 8, pump: 0.8, battery: 0,
    text: '敵のミサイル原潜を追いかけるために造られた、丸くてずんぐりした艦。33ノットで走り、超高速魚雷シクヴァルも撃てる。',
    shape: { bow: 'round', sail: 0.37, sailLen: 0.19, sailH: 0.36, planes: 'hull', tail: 'cross', prop: 5, casing: 0, blended: 0.8, color: '#1a2023' },
  },
  alfa: {
    name: 'アルファ級', full: '705型原子力潜水艦（アルファ級）', nation: 'ソ連', kind: '原子力', role: '快速',
    length: 81.4, beam: 9.5, disp: 3180, vmax: 41, noise: 110.5, ear: 24, towed: 0, echo: 12, test: 400, crush: 650, reserve: 0.30, hull: 0.42,
    tubes: 6, stock: 18, shkval: 5, rockets: 0, reload: 45, decoys: 9, pump: 0.8, battery: 0,
    text: 'チタンの船体で41ノットを出す、史上もっとも速い部類の艦。わずか30人ほどで動かす。速さで魚雷を振り切り、相手の陣形を乱す役。',
    shape: { bow: 'round', sail: 0.40, sailLen: 0.24, sailH: 0.42, planes: 'hull', tail: 'cross', prop: 5, casing: 0, blended: 1, color: '#1b2226' },
  },
  papa: {
    name: 'パパ級', full: '661型原子力潜水艦（パパ級）', nation: 'ソ連', kind: '原子力', role: '快速', top: '速さ1位', gift: { turn: 40, cav: 40, guide: 60 }, stalk: 6,
    length: 106.9, beam: 11.5, disp: 7000, vmax: 44.7, noise: 109.5, ear: 26.5, towed: 0, echo: 13, test: 400, crush: 650, reserve: 0.3, hull: 0.36,
    tubes: 4, stock: 16, shkval: 6, rockets: 0, reload: 30, decoys: 10, pump: 0.9, battery: 0,
    text: '44.7ノットという、潜水艦の最速記録を持つチタンの艦。1隻だけ造られた。全速の音は海じゅうに聞こえるが、魚雷でもなかなか追いつけない。',
    shape: { bow: 'round', sail: 0.36, sailLen: 0.20, sailH: 0.38, planes: 'hull', tail: 'cross', prop: 5, shafts: 2, casing: 0, blended: 0.8, color: '#191e21' },
  },

  // ─────────── 不沈
  foxtrot: {
    name: 'フォックストロット級', full: '641型潜水艦（フォックストロット級）', nation: 'ソ連', kind: '通常動力', role: '重',
    length: 91.3, beam: 7.5, disp: 2475, vmax: 16, noise: 106, ear: 19, towed: 0, echo: 13, test: 250, crush: 360, reserve: 0.36, hull: 0.42,
    tubes: 6, stock: 22, shkval: 0, rockets: 0, reload: 95, decoys: 6, pump: 0.6, battery: 2400,
    text: 'キューバ危機で、アメリカの艦隊と向きあった艦。3つの推進器と二重の船殻を持つ。古いが、なかなか沈まない。',
    shape: { bow: 'blunt', sail: 0.41, sailLen: 0.12, sailH: 0.56, planes: 'bow', tail: 'cross', prop: 5, shafts: 3, casing: 0.34, color: '#22292b' },
  },
  tango: {
    name: 'タンゴ級', full: '641B型潜水艦（タンゴ級）', nation: 'ソ連', kind: '通常動力', role: '重',
    length: 91, beam: 9.1, disp: 3900, vmax: 16, noise: 105, ear: 20, towed: 0, echo: 14, test: 240, crush: 380, reserve: 0.38, hull: 0.45,
    tubes: 6, stock: 24, shkval: 0, rockets: 0, reload: 85, decoys: 7, pump: 0.8, battery: 3000,
    text: 'フォックストロット級を太らせ、電池を大きくした艦。ゴムのタイルで音をおさえ、撃たれてもねばり強く戦う。',
    shape: { bow: 'blunt', sail: 0.42, sailLen: 0.16, sailH: 0.44, planes: 'hull', tail: 'cross', prop: 5, shafts: 3, casing: 0.3, color: '#1c2325' },
  },
  akula: {
    name: 'アクラ級', full: '971型原子力潜水艦（アクラ級）', nation: 'ソ連', kind: '原子力', role: '重', stalk: 5,
    length: 110, beam: 13.6, disp: 12770, vmax: 33, noise: 105.5, ear: 23, towed: 26, echo: 18, test: 480, crush: 680, reserve: 0.3, hull: 0.4,
    tubes: 8, stock: 40, shkval: 6, rockets: 0, reload: 75, decoys: 9, pump: 1.4, battery: 0,
    text: '深く潜れて打たれ強く、8門の発射管と超高速魚雷シクヴァルを備える。大きな船体は探信音によく映る。',
    shape: { bow: 'round', sail: 0.40, sailLen: 0.22, sailH: 0.36, planes: 'hull', tail: 'cross', prop: 7, casing: 0, blended: 0.7, pod: true, color: '#121618' },
  },
  delta: {
    name: 'デルタIV級', full: '667BDRM型原子力潜水艦（デルタIV級）', nation: 'ソ連', kind: '原子力', role: '重', stalk: 5,
    length: 167, beam: 11.7, disp: 18200, vmax: 24, noise: 106.5, ear: 24.5, towed: 27, echo: 20, test: 320, crush: 550, reserve: 0.38, hull: 0.29,
    tubes: 4, stock: 18, shkval: 3, rockets: 0, reload: 62, decoys: 10, pump: 2.2, battery: 0,
    text: '背中のこぶに16基の弾道ミサイルを納める、長い艦。氷を割って浮かぶための丈夫な船体は、魚雷にも強い。',
    shape: { bow: 'blunt', sail: 0.24, sailLen: 0.09, sailH: 0.50, planes: 'sail', tail: 'cross', prop: 7, shafts: 2, casing: 0.06, hump: [0.30, 0.68, 0.34], hatch: [0.34, 0.62, 8], color: '#161b1d' },
  },
  typhoon: {
    name: 'タイフーン級', full: '941型原子力潜水艦（タイフーン級）', nation: 'ソ連', kind: '原子力', role: '超重', top: '頑丈さ1位', gift: { pump: 60, warhead: 25 }, stalk: 5,
    length: 175, beam: 23, disp: 48000, vmax: 27, noise: 109.5, ear: 24, towed: 27, echo: 24, test: 400, crush: 560, reserve: 0.45, hull: 0.26,
    tubes: 6, stock: 22, shkval: 4, rockets: 0, reload: 88, decoys: 12, pump: 3, battery: 0,
    text: '史上最大の潜水艦。2本の耐圧殻を並べた巨体は、1発や2発では沈まない。曲がるのも止まるのも遅く、隠れるのは苦手。',
    shape: { bow: 'blunt', sail: 0.62, sailLen: 0.16, sailH: 0.40, planes: 'hull', tail: 'cross', prop: 7, twin: true, casing: 0.1, blended: 0.6, hatch: [0.16, 0.48, 10], color: '#16191a' },
  },

  // ─────────── 深海
  walrus: {
    name: 'ヴァルラス級', full: 'ヴァルラス級潜水艦', nation: 'オランダ', kind: '通常動力', role: '深海',
    length: 67.7, beam: 8.4, disp: 2800, vmax: 21, noise: 104, ear: 20, towed: 22, echo: 11, test: 400, crush: 650, reserve: 0.15, hull: 0.8,
    tubes: 4, stock: 20, shkval: 0, rockets: 0, reload: 80, decoys: 6, pump: 0.4, battery: 2600,
    text: 'フランスの強い鋼で造った、オランダの艦。通常動力の艦としては、とびぬけて深く潜れる。X字の舵で、せまい海でもよく曲がる。',
    shape: { bow: 'blunt', sail: 0.38, sailLen: 0.14, sailH: 0.55, planes: 'sail', tail: 'x', prop: 7, casing: 0.16, color: '#1b2123' },
  },
  permit: {
    name: 'パーミット級', full: 'パーミット級原子力潜水艦', nation: 'アメリカ', kind: '原子力', role: '深海', stalk: 5,
    length: 84.9, beam: 9.6, disp: 4300, vmax: 28, noise: 106, ear: 22, towed: 24, echo: 13, test: 450, crush: 680, reserve: 0.16, hull: 0.85,
    tubes: 4, stock: 23, shkval: 0, rockets: 0, reload: 75, decoys: 7, pump: 0.7, battery: 0,
    text: '深く、静かに、をはじめて両立させた艦。小さな艦橋と新しい鋼で、それまでの倍ちかい深さまで潜れるようになった。',
    shape: { bow: 'ellipse', sail: 0.33, sailLen: 0.06, sailH: 0.46, planes: 'sail', tail: 'cross', prop: 7, casing: 0, color: '#1a1f22' },
  },
  sierra: {
    name: 'シエラ級', full: '945型原子力潜水艦（シエラ級）', nation: 'ソ連', kind: '原子力', role: '深海', stalk: 5,
    length: 107, beam: 12.2, disp: 9600, vmax: 35, noise: 104.5, ear: 23, towed: 25, echo: 15, test: 600, crush: 820, reserve: 0.28, hull: 0.45,
    tubes: 6, stock: 40, shkval: 4, rockets: 0, reload: 68, decoys: 8, pump: 1.1, battery: 0,
    text: 'チタンの船体で、多くの艦が潜れない600mまで行ける。1992年にアメリカの艦とぶつかったが、直って海へもどった。相手の艦は、そのまま引退した。',
    shape: { bow: 'round', sail: 0.40, sailLen: 0.20, sailH: 0.38, planes: 'hull', tail: 'cross', prop: 6, casing: 0, blended: 0.5, pod: true, color: '#14191b' },
  },
  yasen: {
    name: 'ヤーセン級', full: '885型原子力潜水艦（ヤーセン級）', nation: 'ロシア', kind: '原子力', role: '深海', stalk: 5,
    length: 139, beam: 13, disp: 13800, vmax: 31, noise: 103, ear: 25, towed: 28, echo: 16, test: 620, crush: 850, reserve: 0.26, hull: 0.5,
    tubes: 8, stock: 30, shkval: 0, rockets: 4, reload: 60, decoys: 9, pump: 1.4, battery: 0,
    text: 'ロシアの新しい主力。静かさ、深さ、武器の多さがそろっている。発射管を横へ追いやり、艦首をまるごとソナーに使った。',
    shape: { bow: 'ellipse', sail: 0.36, sailLen: 0.13, sailH: 0.42, planes: 'hull', tail: 'cross', prop: 7, casing: 0.05, blended: 0.4, hatch: [0.46, 0.60, 4], color: '#121719' },
  },
  mike: {
    name: 'マイク級', full: '685型原子力潜水艦 コムソモレツ（マイク級）', nation: 'ソ連', kind: '原子力', role: '深海', top: '深さ1位', gift: { cav: 30, turn: 15, guide: 50 }, stalk: 5,
    length: 117.5, beam: 10.7, disp: 8000, vmax: 31, noise: 103, ear: 25, towed: 28, echo: 14, test: 1000, crush: 1250, reserve: 0.32, hull: 0.5,
    tubes: 6, stock: 22, shkval: 4, rockets: 0, reload: 55, decoys: 9, pump: 1.3, battery: 0,
    text: '1985年に深さ1020mまで潜った、チタンの艦。戦う潜水艦の記録は、いまも破られていない。深い海では魚雷の足がにぶり、この艦には追いつきにくい。',
    shape: { bow: 'round', sail: 0.37, sailLen: 0.16, sailH: 0.40, planes: 'hull', tail: 'cross', prop: 7, casing: 0.04, blended: 0.45, color: '#171c1f' },
  },

  // ─────────── ミサイル
  juliett: {
    name: 'ジュリエット級', full: '651型潜水艦（ジュリエット級）', nation: 'ソ連', kind: '通常動力', role: 'ミサイル', strike: 2,
    length: 85.9, beam: 9.7, disp: 4137, vmax: 17, noise: 106, ear: 20, towed: 0, echo: 15, test: 240, crush: 360, reserve: 0.3, hull: 0.6,
    tubes: 6, stock: 18, shkval: 0, rockets: 4, antiship: 4, reload: 110, decoys: 5, pump: 0.4, battery: 2300,
    text: '甲板にミサイルの筒をならべた、背の高い艦。空母を撃つために造られ、対艦ミサイルを4発積む。',
    shape: { bow: 'blunt', sail: 0.46, sailLen: 0.18, sailH: 0.46, planes: 'hull', tail: 'cross', prop: 5, shafts: 2, casing: 0.4, hatch: [0.28, 0.70, 2], color: '#1f2628' },
  },
  echo2: {
    name: 'エコーII級', full: '675型原子力潜水艦（エコーII級）', nation: 'ソ連', kind: '原子力', role: 'ミサイル', strike: 2,
    length: 115.4, beam: 9.3, disp: 5760, vmax: 23, noise: 107, ear: 21, towed: 0, echo: 16, test: 300, crush: 480, reserve: 0.28, hull: 0.55,
    tubes: 6, stock: 18, shkval: 0, rockets: 7, antiship: 4, reload: 100, decoys: 6, pump: 0.8, battery: 0,
    text: '8本の大きな筒を背負った原潜。遠くから撃てるが、撃ったときの音は海じゅうに届く。撃ったら、すぐに場所を変える。',
    shape: { bow: 'blunt', sail: 0.37, sailLen: 0.13, sailH: 0.44, planes: 'hull', tail: 'cross', prop: 4, shafts: 2, casing: 0.36, hatch: [0.22, 0.72, 4], color: '#1d2426' },
  },
  charlie: {
    name: 'チャーリー級', full: '670型原子力潜水艦（チャーリー級）', nation: 'ソ連', kind: '原子力', role: 'ミサイル', strike: 3,
    length: 94, beam: 9.9, disp: 4900, vmax: 26, noise: 106, ear: 22, towed: 0, echo: 14, test: 300, crush: 500, reserve: 0.28, hull: 0.5,
    tubes: 6, stock: 14, shkval: 0, rockets: 9, antiship: 5, reload: 85, decoys: 7, pump: 0.8, battery: 0,
    text: '潜ったままミサイルを撃てるようになった、はじめての艦。艦首のふくらみに、8本の筒がななめに納まっている。',
    shape: { bow: 'round', sail: 0.42, sailLen: 0.16, sailH: 0.40, planes: 'hull', tail: 'cross', prop: 5, casing: 0.18, hatch: [0.10, 0.28, 4], color: '#1a2022' },
  },
  oscar: {
    name: 'オスカーII級', full: '949A型原子力潜水艦（オスカーII級）', nation: 'ソ連', kind: '原子力', role: 'ミサイル', strike: 4, stalk: 6,
    length: 154, beam: 18.2, disp: 19400, vmax: 32, noise: 106, ear: 24, towed: 26, echo: 19, test: 500, crush: 700, reserve: 0.3, hull: 0.42,
    tubes: 6, stock: 24, shkval: 0, rockets: 14, antiship: 8, reload: 70, decoys: 9, pump: 1.8, battery: 0,
    text: '空母の艦隊を丸ごと相手にするための、横にふくらんだ巨艦。両わきに12本ずつ、合わせて24本の筒を持つ。',
    shape: { bow: 'blunt', sail: 0.40, sailLen: 0.19, sailH: 0.36, planes: 'hull', tail: 'cross', prop: 7, shafts: 2, casing: 0.05, low: 0.76, blended: 0.4, hatch: [0.24, 0.62, 6, 'side'], color: '#14191b' },
  },
  ohio: {
    name: 'オハイオ級', full: '改オハイオ級巡航ミサイル原子力潜水艦', nation: 'アメリカ', kind: '原子力', role: 'ミサイル', top: 'ミサイル1位', gift: { guide: 40, echo: 2 }, strike: 8, stalk: 6,
    length: 170.7, beam: 12.8, disp: 18750, vmax: 25, noise: 102, ear: 26, towed: 29, echo: 19, test: 300, crush: 560, reserve: 0.24, hull: 0.5,
    tubes: 4, stock: 20, shkval: 0, rockets: 22, antiship: 6, reload: 60, decoys: 9, pump: 1.6, battery: 0,
    text: '弾道ミサイルの筒を、154発の巡航ミサイルに積みかえた艦。遠くから何発でも撃てる。近づかれると、大きな体では逃げにくい。',
    shape: { bow: 'ellipse', sail: 0.23, sailLen: 0.055, sailH: 0.50, planes: 'sail', tail: 'cross', prop: 7, casing: 0.05, hump: [0.30, 0.70, 0.12], hatch: [0.32, 0.67, 12], color: '#131719' },
  },
};

// 系統。左から順に進む。右はしの艦がその系統の頂点で、top＝その艦だけの一番、がある
export const LINES = {
  quiet: { name: '静粛', icon: 'noise', color: '#6fd3c4', boats: ['t209', 'gotland', 'soryu', 't212', 'taigei'], text: '見つからないことが武器の系統。先に聞き、気づかれる前に撃つ。' },
  hunt: { name: '狩人', icon: 'ear', color: '#7fb8ff', boats: ['sturgeon', 'la', 'trafalgar', 'astute', 'seawolf'], text: '耳と魚雷の系統。遠くから聞きつけ、続けざまに撃つ。' },
  fast: { name: '快速', icon: 'speed', color: '#ffb35c', boats: ['november', 'skipjack', 'victor', 'alfa', 'papa'], text: '足の系統。音は大きいが、追ってくる魚雷を走って振り切る。' },
  tough: { name: '不沈', icon: 'hull', color: '#ef9a94', boats: ['foxtrot', 'tango', 'akula', 'delta', 'typhoon'], text: '打たれ強さの系統。大きく見つかりやすいが、当たっても戦い続ける。' },
  deep: { name: '深海', icon: 'depth', color: '#b39bff', boats: ['walrus', 'permit', 'sierra', 'yasen', 'mike'], text: '深さの系統。深いほど魚雷の足はにぶり、速く走っても泡が出にくい。' },
  missile: { name: 'ミサイル', icon: 'missile', color: '#f2e07a', boats: ['juliett', 'echo2', 'charlie', 'oscar', 'ohio'], text: '空を飛ぶミサイルの系統。潜水艦には短魚雷を落とし、水上艦には対艦ミサイルで当てる。撃つ音は大きい。' },
};
// 系統の何番目かで決まるもの：配備にいる戦功と、艦の格（編成で、近い格の艦を集める）
const COSTS = [500, 1000, 1800, 2900, 4200];
export const TIERS = { kilo: 1 };
// 格の表し方（Ⅰ〜Ⅴ）。[2, 4] のような幅は「Ⅱ–Ⅳ」になる
const ROMAN = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ'];
export const tierText = (range) => (Array.isArray(range) ? (range[0] === range[1] ? ROMAN[range[0]] : `${ROMAN[range[0]]}–${ROMAN[range[1]]}`) : ROMAN[range]);
export const inTier = (range, id) => TIERS[id] >= range[0] && TIERS[id] <= range[1];
SUBS.kilo.cost = 0;
SUBS.kilo.line = '';
for (const [line, { boats }] of Object.entries(LINES)) boats.forEach((id, i) => { TIERS[id] = i + 1; Object.assign(SUBS[id], { cost: COSTS[i], line }); });
// 並べる順：はじまりの艦、つぎに格の低い順
export const SUB_ORDER = ['kilo', ...COSTS.flatMap((_, i) => Object.values(LINES).map(({ boats }) => boats[i]))];
