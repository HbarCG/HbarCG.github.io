// AFTERGLOW：物語。章は「場面」の並びでできている。
//   dock の場面：その港に入ると会話がはじまる。need が文章を返すあいだは、準備が足りないので先へ進まない
//   space の場面：その宙域の目印に近づくと、run に書いた任務がはじまる（m の道具は mission.js にある）
// 台詞は [だれが, なにを]。だれが 'n' のときは地の文。{ choose: [...] } は選択で、flag に記録が残る。

export const PEOPLE = {
  nana: { name: 'セブン', role: '航法機械', face: 'nana' },
  garo: { name: 'ガロ', role: '育ての親', face: 'garo' },
  mitsu: { name: 'ミツ', role: 'ハルバ港の港長', face: 'mitsu' },
  balk: { name: 'バルク', role: '第三採掘所の坑夫長', face: 'balk' },
  iriya: { name: 'イリヤ', role: '自由航路同盟の船長', face: 'goggles' },
  sein: { name: 'セイン総督', role: '辺境総督', face: 'sein' },
  lise: { name: 'リーゼ', role: '総督府 衛士長', face: 'lise' },
  doga: { name: 'ドーガ', role: '賞金首「赤錆」', face: 'doga' },
  yuno: { name: 'ユノ', role: '箱舟一番船 機関長', face: 'yuno' },
};

// はじまりの文
export const OPENING = [
  '夜空に、ひとつだけ動かない星がある。',
  '帝星アウレア。\n人の住む星ぜんぶの、まんなか。',
  '四十年前、帝都へ通じる大門が閉じた。\n改革のため、と総督府は言った。',
  'それでも、星は光っている。\nだから辺境の人びとは、今日も帝国に税を払う。',
];

const open = (s) => s.flags.record === 'open';   // セブンの記録を開いた

export const CHAPTERS = [
  // ───────────────────────────────
  { no: 1, en: 'INHERITANCE', title: '相続', stages: [
    { type: 'space', at: 'halba', spot: 'launch', goal: 'セブンの案内で、マグパイを飛ばす', run: async (m) => {
      const { world: w } = m;
      w.calm = true;
      await m.wait(1.2);
      await m.say('nana', '起動しました。わたしはセブン、この船の航法機械です。あなたがガロの言っていた「あの子」ですね。');
      await m.say('nana', 'ガロがいなくなって、三か月です。規則により、船はあなたが相続します。わたしは備品なので、一緒に相続されます。');
      await m.say('nana', '動かしてみましょう。光る輪を、三つくぐってください。', m.touch ? '画面をなぞると向きが変わる' : 'マウスの位置へ船首が向く');
      const base = m.ahead(520);
      for (let i = 0; i < 3; i += 1) {
        const ring = m.ring(base.clone().add(m.v((i % 2 ? 1 : -1) * 130 * (i > 0), i * 50, -i * 380)));
        m.mark(ring, `輪 ${i + 1}/3`);
        await m.reach(ring.pos, 42);
        ring.done();
        m.sound('ring');
      }
      m.unmark();
      await m.say('nana', 'ガロより上手です。ガロは、二つ目でぶつけました。');
      await m.say('nana', '次は砲です。廃棄された番犬機を三機、的にします。先の光点を狙ってください。', m.touch ? '標的に船首を向けると、自動で撃つ' : '左クリックを押しているあいだ撃つ。Wで加速');
      const drones = m.spawn('drone', 3, { at: m.ahead(620), side: 'feral', level: 1, hull: 0.7 });
      drones.forEach((d) => { d.gun.dmg *= 0.25; d.skill = 0.2; });
      m.mark(drones, '番犬機');
      await m.clear(drones);
      m.unmark();
      await m.say('nana', '命中を確認。……待ってください。反応が二つ、近づいてきます。これは的ではありません。');
      const thieves = m.spawn('scrap', 2, { at: m.ahead(1100), level: 1 });
      thieves.forEach((d) => { d.skill = 0.35; d.goalFixed = m.player; });
      m.mark(thieves, 'くず拾い');
      await m.say('nana', 'くず拾いです。持ち主のいない船を、先に拾いに来た。', m.touch ? '「BOOST」で、弾を振りきれる' : 'Wの加速で、弾を振りきれる');
      await m.clear(thieves);
      m.unmark();
      await m.say('nana', '持ち主は、います。……と、次からは先に言いましょう。');
      await m.say('nana', 'ハルバ港へ入ってください。港長のミツが、あなたを待っています。', '「NAV」で港を選ぶと、自動で飛んで入港する');
      w.calm = false;
    } },
    { type: 'dock', at: 'halba', goal: 'ハルバ港に入り、ミツに会う', talk: () => [
      ['mitsu', 'ガロの船が入ってきたから、帰ってきたのかと思ったよ。……そうかい。あんたが乗ってるのかい。'],
      ['mitsu', '三か月前だ。「ちょっと耳を貸しに行く」と言って、貨客便に乗って、それきりさ。自分の船を置いて出るなんて、あの男が一度でもしたことがあったかね。'],
      ['nana', 'ありません。三十年と四か月のあいだ、一度も。'],
      ['mitsu', 'この子の記録にも、行き先は残っていないんだね。'],
      ['nana', '残っています。ですが、鍵がかかっています。四十年前の記録と、同じ鍵です。わたしには開けられません。'],
      ['mitsu', '……ガロを探すにも、食べるにも、金がいるよ。この港で教えられるのは、荷の運び方だけだ。安いところで買って、高いところで売る。帝国ができる前から、宇宙はそれだけで回ってる。'],
      ['mitsu', '初仕事をやろう。カンテラの採掘所に、薬を届けておくれ。坑夫長のバルクは、ガロの飲み友だちだ。何か聞いてるかもしれない。'],
      ['n', '薬の箱が、マグパイの腹に積みこまれた。'],
    ] },
  ] },
  // ───────────────────────────────
  { no: 2, en: 'FIRST CARGO', title: '最初の荷', stages: [
    { type: 'space', at: 'kantera', spot: [-120, 60, -1700], goal: 'カンテラへ、薬を届ける', hint: '「NAV」の星図でカンテラを選ぶと、門まで飛んで跳躍する', run: async (m) => {
      const ship = m.spawn('hauler', 1, { at: m.ahead(900), side: 'league', level: 3, name: '補給船ヒバリ', ai: 'still' })[0];
      const pack = m.spawn('scrap', 3, { at: m.near(ship, 260), level: 1 });
      pack.forEach((c) => { c.goalFixed = ship; c.gun.dmg *= 0.5; });
      m.mark(pack, '海賊');
      await m.say('nana', '救難信号です。採掘所の補給船が襲われています。助ける義務はありません。');
      await m.say('nana', '……ガロは、義務がないほど急いで行く人でした。');
      m.protect(ship);
      await m.clear(pack);
      const more = m.spawn('saw', 2, { at: m.near(ship, 900), level: 1 });
      more[0].goalFixed = ship;
      m.mark(more, '海賊');
      await m.say('nana', '新手です。今度は、遊びではないほう。');
      const friend = m.spawn('league', 1, { at: m.behind(700), side: 'league', level: 4, name: 'イリヤ' })[0];
      friend.proof = true;
      await m.say('iriya', 'そこの古い船、右を頼む。左はもらう。');
      await m.clear(more);
      m.unmark();
      await m.say('iriya', 'いい腕だ。……その船、マグパイか。ガロはどうした。');
      await m.say('nana', '行方がわかりません。ご存じですか。');
      await m.say('iriya', '最後に話したのは半年前だ。妙なことを聞かれたよ。「帝都の星を、最後にちゃんと見たのはいつだ」って。');
      await m.say('iriya', '毎晩見えてる、と答えたら、笑ってた。……私はイリヤ・カーン。自由航路同盟だ。借りはそのうち返す。');
      m.retreat(friend); m.release(ship, 'station');
    } },
    { type: 'dock', at: 'kantera', goal: '第三採掘所に入り、バルクに薬を渡す', talk: () => [
      ['balk', '薬か。助かる。三番坑で七人、肺をやられててな。総督府の配給は、もう二年来てない。税の取り立ては、毎月来るがな。'],
      ['balk', 'ガロのことか。……あいつは月に一度、ここに来ると、かならず外縁の気密室にこもってた。酒も飲まずに、二時間。'],
      ['balk', '何をしてるのか聞いたら、「女房の声を聞いてる」と言った。あいつの女房は、四十年も前に、帝都で別れたきりのはずだ。'],
      ['nana', '門が閉じた日です。ガロは、最後の便でこちらへ来ました。'],
      ['balk', '気密室に、これが残ってた。紙の海図だ。ノクスの星雲に、赤い丸がひとつ。「ドーガ」って書いてある。'],
      ['balk', '赤錆のドーガ。賞金首だ。……会いに行くなら、組合の札を取ってからにしろ。札がなけりゃ、撃ってもただの人殺しだ。'],
      ['n', '報酬を受け取った。ここでは鉱石と鉄材が安い。運ぶ先は、自分で決めていい。'],
    ], reward: { money: 1200 } },
  ] },
  // ───────────────────────────────
  { no: 3, en: 'RED RUST', title: '赤錆', stages: [
    { type: 'dock', at: 'halba', goal: 'ハルバ港で、ミツに海図を見せる', need: (s) => (s.stats.bounties < 1 ? '賞金首をひとり捕まえて、組合の札を取る（港の JOBS）' : ''), talk: () => [
      ['mitsu', '賞金稼ぎの札かい。ガロが見たら、怒るか、笑うか……両方だろうね。'],
      ['mitsu', 'ドーガってのは、もとは運び屋だよ。人でも荷でも、行き先を聞かずに運ぶ。だから総督府にも海賊にも重宝された。'],
      ['nana', 'ガロは、行き先を知られたくなかった。だから、行き先を聞かない運び屋に頼んだ。つじつまは合います。'],
      ['mitsu', 'ノクスへ行くなら、船の手入れをしてからにおし。あそこの連中は、あいさつの前に撃ってくる。'],
    ] },
    { type: 'space', at: 'kurose', spot: [-1100, 120, -1500], goal: 'ノクス星雲で、ドーガを見つける', hint: '防壁と主砲を、二型以上に替えておくと楽になる', run: async (m) => {
      await m.say('nana', '海図の丸の中です。……反応、多数。歓迎の用意ができています。');
      const crew = m.spawn('scrap', 3, { at: m.ahead(900), level: 2 });
      m.mark(crew, 'ドーガの手下');
      await m.clear(crew, 1);
      const boss = m.spawn('brute', 1, { at: m.ahead(1100), level: 3, name: '赤錆のドーガ', hull: 1.5 })[0];
      boss.floor = 0.12;
      m.mark(boss, '赤錆のドーガ');
      await m.say('doga', 'マグパイじゃねえか。ガロのじじい、今度は撃ちに来たのか。');
      await m.until(() => boss.yielded);
      boss.safe = true; boss.ai = 'still'; m.crafts.filter((c) => c.side === 'pirate' && c !== boss).forEach((c) => m.retreat(c));
      m.unmark();
      await m.say('doga', '待て、待て、撃つな！　なんだ、じじいじゃねえな。……あの拾い子か。でかくなりやがって。');
      await m.say('doga', 'ガロなら運んだよ。三か月前だ。白い服の連中のところへな。自分から行ったんだ。「耳が要るんだろう、貸してやる」とさ。');
      await m.say('doga', 'その前に一度、変なところにも運んだ。星図にない場所だ。でっかい、造りかけの星があった。じじいはそれを見て、泣いてたぜ。座標をやる。だから見逃せ。');
      await m.choice([
        { text: '見逃す', set: { doga: 'free' }, say: [['doga', '……覚えとくぜ。錆びてるのは船だけだ。恩は錆びねえ。']] },
        { text: '組合に引き渡す（賞金 4000）', set: { doga: 'caught' }, money: 4000, say: [['doga', 'そうかよ。じじいなら、そうはしなかった。……いや、したな。あいつは、したな。']] },
      ]);
      if (m.s.flags.doga === 'free') m.retreat(boss); else { m.fade(boss); }
      await m.say('nana', '座標を受け取りました。星図に「クレイドル」を加えます。……おかしいですね。この名前を、わたしは入力していません。');
      if (!m.s.open.includes('yuran')) m.s.open.push('yuran');
    } },
  ] },
  // ───────────────────────────────
  { no: 4, en: 'THE CRADLE', title: 'クレイドル', stages: [
    { type: 'space', at: 'yuran', spot: [300, 100, -1700], goal: '星図にない宙域、クレイドルへ行く', run: async (m) => {
      await m.watch(m.world.station, 7, [-1100, 260, 1150]);
      await m.say('nana', '人工惑星です。直径はおよそ一キロ。外板は二割ほど。……工事が、途中で止まっています。');
      const dogs = m.spawn('drone', 5, { at: m.ahead(900), side: 'feral', level: 3 });
      const towers = [m.v(420, 60, -2500), m.v(-420, -40, -2600)].map((at) => m.spawn('tower', 1, { at, side: 'feral', level: 1, name: '番犬塔' })[0]);
      m.mark([...dogs, ...towers], '番犬機');
      await m.say('nana', '自動の番犬が、まだ動いています。四十年、だれも来なかったのに。', '塔は動かない。遠くから撃つか、誘導弾を使う');
      await m.clear([...dogs, ...towers]);
      m.unmark();
      await m.say('nana', '静かになりました。……入港の手順を、知っています。なぜ知っているのかは、わかりません。');
    } },
    { type: 'dock', at: 'yuran', goal: '人工惑星の中に入る', talk: () => [
      ['n', '気密戸が開く。四十年ぶんの、つめたい空気。灯りが手前から順に、奥へ向かってついていった。'],
      ['nana', '寝台です。九千と四十。一度も使われていません。'],
      ['n', '壁には子どもの背丈に合わせた手すり。食器は箱に入ったまま。どの箱にも帝国の印と、四十年前の日付がある。'],
      ['nana', '軍の施設ではありません。工場でもない。……だれかを、迎えるための場所です。'],
      ['nana', '「CRADLE」。ゆりかご、という意味です。わたしの記録の、鍵のかかった部分の表紙に、同じ綴りが書いてあります。'],
      ['n', '動力炉の火は、まだ消えていなかった。金と資材があれば、続きを造ることができる。'],
      ['nana', '所有者の登録が空欄です。規則により、最初に入港した船の持ち主が……いえ。規則は、いま作りました。ここを、あなたの港にしませんか。'],
    ], then: (s, game) => game.openBase() },
  ] },
  // ───────────────────────────────
  { no: 5, en: 'THE INVITATION', title: '総督の招き', stages: [
    { type: 'dock', at: 'ordona', goal: '総督府オルドナから、呼び出しが来ている', need: (s, t) => (t.baseLevel < 3 ? `クレイドルの区画を、合わせて3段まで造る（いま${t.baseLevel}段）` : ''), talk: () => [
      ['n', '白い塔の最上階。窓は一面だけで、帝星アウレアの方角に向いていた。'],
      ['sein', 'よく来てくれた。辺境総督のヴァルド・セインだ。……そう硬くならないでいい。わたしはただの、勘定係だよ。'],
      ['sein', '星図にない宙域で、古い人工惑星に灯りがともった。四十年ぶりに。あれを動かしたのは、きみだね。'],
      ['sein', '取り上げるつもりはない。総督の名で、きみの所有を認めよう。かわりに、仕事をひとつ頼みたい。エコーの聴音所へ行く船を、この宙域の出口まで護衛してほしい。'],
      ['nana', '積荷は何ですか。'],
      ['sein', '……めずらしい航法機械だ。帝都の型だね。積荷は「静けさ」だよ。雑音を消す機械だ。'],
      ['sein', 'ときに、きみは夜、あの星を見るかね。'],
      ['sein', 'わたしは毎晩見る。見るたびに、税の帳簿を思い出す。あの星が光っているあいだは、だれも帳簿を疑わない。'],
    ] },
    { type: 'space', at: 'ordona', spot: [500, 150, -1900], goal: '総督府の輸送船と合流する', run: async (m) => {
      const ship = m.spawn('hauler', 1, { at: m.ahead(420), side: 'civil', level: 6, name: '輸送船シジマ', ai: 'still' })[0];
      const lise = m.spawn('ace', 1, { at: m.near(ship, 80), side: 'gov', level: 5, name: 'リーゼ', ai: 'still' })[0];
      await m.say('lise', '衛士長のリーゼだ。総督の客だろうと、隊列を乱せば撃つ。');
      m.go(ship, m.ahead(5200));
      lise.ai = 'fighter'; lise.proof = true;
      m.objective('輸送船シジマを守る');
      m.mark(ship, 'シジマ');
      await m.wait(7);
      const league = m.spawn('league', 4, { at: m.near(ship, 1100), side: 'league', level: 4 });
      const iriya = m.spawn('league', 1, { at: m.near(ship, 1100), side: 'league', level: 6, name: 'イリヤ', hull: 2 })[0];
      iriya.floor = 0.4;
      league.forEach((c) => { c.goalFixed = ship; c.gun.dmg *= 0.5; }); iriya.goalFixed = ship; iriya.gun.dmg *= 0.5;
      await m.say('iriya', 'そこをどけ、マグパイ！　その船が運んでるのは、耳をふさぐ機械だ。ガロのいる聴音所に付けるんだよ！');
      await m.say('nana', 'ガロ、と言いました。');
      await m.say('lise', '海賊の言葉に耳を貸すな。契約は護衛だ。');
      await m.choice([
        { text: '護衛をつづける', set: { side: 'gov' }, say: [['iriya', '……そうか。なら、どかして通る！']] },
        { text: '同盟の側につく', set: { side: 'league' }, say: [['lise', '寝返りか。残念だ。腕だけは買っていた。']] },
      ]);
      if (m.s.flags.side === 'gov') {
        m.world.war('league', 'you'); m.world.war('league', 'ally'); m.world.war('league', 'civil'); m.world.war('league', 'gov');
        m.mark([...league, iriya], '同盟の船'); m.protect(ship);
        await m.until(() => iriya.yielded && league.every((c) => c.dead));
        m.retreat(iriya);
        m.unmark();
        await m.say('iriya', '撤退する。……マグパイ。あんたが守ったものを、自分の目で見てこい。エコーへ行け。');
        await m.say('lise', '任務完了。報酬は総督が払う。……ひとつ聞く。ガロという名に、覚えがあるのか。');
        m.pay(7000);
      } else {
        m.world.war('gov', 'you'); m.world.war('gov', 'ally'); m.world.war('gov', 'league');
        league.forEach((c) => { c.goalFixed = null; }); iriya.goalFixed = null;
        lise.proof = false; lise.floor = 0.35;
        const guards = m.spawn('guard', 3, { at: m.near(ship, 500), side: 'gov', level: 3 });
        m.mark([...guards, lise], '衛士隊');
        await m.until(() => lise.yielded && guards.every((c) => c.dead));
        m.retreat(lise);
        m.unmark();
        await m.say('lise', '機体が保たない。……撃てたはずだ。なぜ撃たなかった。');
        await m.say('iriya', '助かった。船は沈めそこねたが、行き先はわかった。エコーの聴音所だ。ガロは、あそこにいる。');
        m.pay(3000);
      }
      if (!m.s.open.includes('mimi')) m.s.open.push('mimi');
      await m.say('nana', '星図に「エコー」を加えました。……総督は、あなたを手配しないでしょう。手配すれば、理由を聞かれますから。');
    } },
  ] },
  // ───────────────────────────────
  { no: 6, en: 'LISTENING POST', title: '耳', stages: [
    { type: 'space', at: 'mimi', spot: [-100, 80, -1800], goal: 'エコーの聴音所から、ガロを助け出す', hint: '僚機がいると楽になる。BAR で乗り手を雇い、FLEET で僚機にする', run: async (m) => {
      await m.say('nana', '大きな耳です。帝星の方角を向いています。そのまわりに、妨害塔が三つ。');
      await m.say('nana', '聴くための場所に、聞こえなくする機械を付ける。……おかしな話です。何かが、聞こえているのです。');
      m.world.war('gov', 'you'); m.world.war('gov', 'ally');
      const towers = [[700, 120, -3300], [-760, -80, -3500], [60, 420, -2900]].map((at, i) => m.spawn('tower', 1, { at: m.v(...at), side: 'gov', level: 4, name: `妨害塔 ${i + 1}` })[0]);
      const guards = m.spawn('guard', 4, { at: m.ahead(1200), side: 'gov', level: 5 });
      m.mark(towers, '妨害塔');
      m.objective('妨害塔を三つとも壊す');
      await m.clear(towers, 1);
      guards.push(...m.spawn('guard', 3, { at: m.ahead(1300), side: 'gov', level: 5 }));
      await m.clear(towers);
      m.unmark();
      const lise = m.spawn('ace', 1, { at: m.ahead(1200), side: 'gov', level: 7, name: 'リーゼ', hull: 1.3 })[0];
      lise.floor = 0.25;
      m.mark(lise, 'リーゼ');
      m.objective('リーゼを退ける');
      await m.say('lise', 'そこまでだ。この先は、総督と、あの老人のほかはだれも入れない。私もだ。');
      await m.until(() => lise.yielded);
      lise.safe = true;
      m.unmark();
      await m.say('lise', '……行け。理由を知らずに守るのは、もう飽きた。');
      m.retreat(lise); m.crafts.filter((c) => c.kind === 'guard').forEach((c) => m.retreat(c));
      await m.say('nana', '道があきました。聴音所に入ってください。');
    } },
    { type: 'dock', at: 'mimi', goal: '聴音所に入る', talk: (s) => [
      ['n', '受信室には椅子がひとつ。痩せた老人が、大きすぎる耳当てをして座っていた。'],
      ['garo', '……足音でわかる。左を引きずるな、と何度言った。'],
      ['garo', '大きくなったな。いや、三か月か。老けたのは、おれのほうだ。セブン、こいつの飛び方はどうだ。'],
      ['nana', 'あなたより上手です。'],
      ['garo', 'だろうな。'],
      ['garo', 'よく聞け。あの星、アウレアはな、もう死んでる。'],
      ['garo', '四十年前だ。大門が閉じたのは、改革のためなんかじゃない。門のむこうが、なくなったんだ。おれは、最後に門を抜けた船に乗っていた。'],
      ['n', '窓の外で、帝星アウレアは、いつもと同じ色で光っている。'],
      ['garo', '光は遅い。帝都からここまで、四十年かかる。だからまだ光って見える。あれは星じゃない。星の、手紙だ。'],
      ['nana', '四十年前。……では、手紙の終わりは。'],
      ['garo', 'もうじき着く。総督は知ってる。当時は、若い通信係だった。最後の報せを受けたのは、あいつだ。そして、だれにも言わなかった。'],
      ...(s.flags.side === 'gov' ? [['garo', 'おまえが護衛した機械のせいで、二日、耳が使えなかった。……いい、怒っちゃいない。知らずに運ぶのが、運び屋だ。']] : []),
      ['garo', 'おれがここにいたのは、捕まったからじゃない。この耳がいちばん大きいからだ。……帝都の方角から、船が来てる。'],
    ] },
  ] },
  // ───────────────────────────────
  { no: 7, en: 'SEVEN', title: 'セブンの記録', stages: [
    { type: 'dock', at: 'yuran', goal: 'ガロを連れて、クレイドルへ帰る', talk: () => [
      ['n', 'ガロはクレイドルの廊下を、手すりにつかまりながら、端から端まで歩いた。'],
      ['garo', '続きを、造ってくれたのか。……灯りがついてる。ほんとうに、灯りがついてる。'],
      ['garo', '星が死ぬ前に、帝都は三隻の箱舟を出した。九千人。門はもう使えなかったから、光のすこしあとを、自分の足で走ってきた。四十年だ。'],
      ['garo', 'だが、あれだけ速いと、船の中の時計は遅れる。むこうでは、六年もたってない。'],
      ['garo', '一番船の機関長は、ユノという。……おれの女房だ。'],
      ['nana', 'クレイドルは、箱舟を迎えるために造られた。九千の寝台は、そのためのものだった。'],
      ['garo', '総督が工事を止めた。迎えるには、なぜ来るのかを話さなきゃならん。話せば、星が死んだことが知れる。税も、法も、辺境の全部が、あの光にぶら下がってる。'],
      ['garo', '証拠は、ひとつだけある。セブンだ。門を抜けるとき、こいつは最後の一時間を録っていた。星が死ぬところを。'],
      ['nana', 'それが、鍵のかかった記録。'],
      ['garo', '開ければ、だれもが信じる。だが、開けるには場所がいる。セブンの頭は、あのころの型だ。四十年ぶんの記憶をどけないと、広げられん。'],
      ['nana', 'つまり、わたしは、あなたがたを忘れます。輪を三つくぐったことも。ガロが二つ目でぶつけたことも。'],
      ['nana', '決めるのは、所有者です。わたしは備品ですから。……ですが、もし意見を聞かれたら。'],
      ['nana', '意見は、ありません。ない、と言えるまでに、〇・四秒かかりました。長いほうです。'],
      { choose: [
        { text: '記録を開く。真実を、いま全部の港へ', set: { record: 'open' }, reply: [
          ['nana', '了解しました。椅子の高さは、いまの位置のままにしておいてください。次のわたしが、困りますから。'],
          ['n', 'セブンの目の灯りが、ゆっくり消えた。長い一分のあと、別の色でともった。'],
          ['n', 'その夜、辺境のすべての港で、ひとつの星が死ぬところが映った。泣く人がいた。怒る人がいた。税の窓口には、だれも並ばなかった。'],
          ['nana', 'はじめまして。航法機械、セブンです。操縦士、ご指示をどうぞ。'],
          ['garo', '……はじめまして、か。おう。はじめまして。'],
        ] },
        { text: '開かない。セブンは、セブンのままでいい', set: { record: 'keep' }, reply: [
          ['nana', '……よろしいのですか。証拠なしでは、だれも信じません。'],
          ['garo', 'いいさ。光が止まれば、いやでも信じる。それまで、おれたちだけで用意する。'],
          ['nana', '了解しました。……お礼を言う機能は、ありません。ですので、これは不具合です。ありがとうございます。'],
        ] },
      ] },
      ['garo', '星の光が止まるまで、もうわずかだ。総督は、止まる前にここをつぶしに来る。砲台を造れ。仲間を集めろ。'],
    ] },
  ] },
  // ───────────────────────────────
  { no: 8, en: 'THE DAY THE LIGHT WENT OUT', title: '光の消える日', stages: [
    { type: 'dock', at: 'yuran', goal: 'クレイドルで、その日にそなえる', need: (s, t) => (!s.base?.mods.guns ? 'クレイドルに防衛砲台を造る' : t.wings + t.guards < 1 ? '僚機か、守備の船を1隻以上用意する（「船団」）' : t.baseLevel < 8 ? `クレイドルの区画を、合わせて8段まで造る（いま${t.baseLevel}段）` : ''), talk: (s) => [
      ['garo', '今夜だ。計算では、今夜、手紙が終わる。'],
      ['n', 'だれが言いだしたわけでもないのに、クレイドルの外に船が集まっていた。採掘所の船。農務局の船。灯りを消して、みんな同じ方角を向いている。'],
      ...(open(s) ? [['iriya', '港はどこも大騒ぎだ。でも、今夜だけは静かだよ。みんな、窓のところにいる。']] : [['iriya', 'ガロの話、信じたわけじゃない。……でも、もし本当なら、ひとりで見たくはないだろ。']]),
      ['garo', '船を出してくれ。おれも乗る。あいつが見ていた星を、外で見たい。'],
    ] },
    { type: 'space', at: 'yuran', spot: 'launch', goal: '出港して、帝星アウレアを見送る', run: async (m) => {
      const { world: w } = m;
      w.calm = true;
      const crowd = m.past(1) ? [] : [m.spawn('hauler', 3, { at: m.near(m.player, 260), side: 'civil', ai: 'still' }), m.spawn('league', 4, { at: m.near(m.player, 200), side: 'league', ai: 'still', level: 5 })].flat();
      if (!m.past(1)) {
        m.stop();
        w.view = 'star'; m.quiet(true); w.sky.setStar('alive');
        await m.wait(3);
        await m.say('garo', 'きれいだな。……ずっと、きれいだったんだ。');
        await m.wait(1.5);
        w.sky.setStar('nova'); m.sound('nova');
        await m.wait(15);
        await m.say('nana', open(m.s) ? '帝星アウレア、消光を確認。時刻を記録します。……操縦士。なぜか、記録したくありません。' : '帝星アウレア、消光を確認しました。時刻は、記録しないでおきます。');
        await m.wait(2);
        m.s.flags.dark = true;
        await m.say('garo', 'ユノ。手紙、読んだぞ。');
        w.view = 'chase'; m.quiet(false); m.go2();
        await m.wait(1);
        await m.say('nana', '反応、多数。門から、総督府の艦隊です。');
        await m.say('sein', '総督のセインだ。クレイドルに告げる。星が消えた以上、辺境をつなぐものは、もう秩序しか残っていない。その港を、閉じさせてもらう。');
        m.phase(1);
      }
      w.war('gov', 'you'); w.war('gov', 'ally'); w.war('gov', 'league');
      crowd.forEach((c) => { if (c.kind === 'hauler') m.release(c, 'station'); else { c.ai = 'fighter'; } });
      const iriya = m.spawn('league', 1, { at: m.near(m.player, 150), side: 'league', level: 9, name: 'イリヤ', hull: 2 })[0]; iriya.proof = true;
      const gate = w.gate.pos;
      const first = m.spawn('guard', 6, { at: gate.clone().lerp(w.station.pos, 0.35), side: 'gov', level: 5 });
      m.mark(first, '衛士隊'); m.objective('クレイドルを守る');
      await m.clear(first, 1);
      const ships = [m.spawn('cruiser', 1, { at: gate.clone().lerp(w.station.pos, 0.3).add(m.v(-260, 60, 0)), side: 'gov', level: 3, name: '巡察艦ハクジ' })[0]];
      if (!open(m.s)) ships.push(m.spawn('cruiser', 1, { at: gate.clone().lerp(w.station.pos, 0.26).add(m.v(300, -50, 0)), side: 'gov', level: 3, name: '巡察艦セイジ' })[0]);
      ships.forEach((c) => { c.course = w.station.pos.clone().lerp(gate, 0.28); });
      m.mark(ships, '巡察艦'); m.objective('巡察艦を止める');
      await m.say('nana', '巡察艦です。砲塔の死角は、真後ろ。', '大きな艦には、誘導弾と、うしろからの射撃が効く');
      if (open(m.s)) await m.say('lise', 'こちら衛士長リーゼ。二番艦の艦長と、話がついた。二番艦は撃たない。……あの記録を見て、なお撃てと言われた。だから、撃たない。');
      if (m.s.flags.doga === 'free') {
        const doga = m.spawn('brute', 1, { at: m.behind(600), side: 'league', level: 8, name: 'ドーガ', hull: 2 })[0]; doga.proof = true;
        const gang = m.spawn('saw', 2, { at: m.behind(650), side: 'league', level: 6, name: 'ドーガの手下' });
        gang.forEach((c) => { c.proof = false; });
        await m.say('doga', 'よう、拾い子！　恩は錆びねえって言ったろうが！');
      }
      const second = m.spawn('guard', open(m.s) ? 3 : 6, { at: gate.clone().lerp(w.station.pos, 0.3), side: 'gov', level: 6 });
      await m.clear(ships);
      await m.clear(second, 2);
      m.unmark();
      m.crafts.filter((c) => c.side === 'gov').forEach((c) => m.retreat(c));
      await m.say('iriya', '退いていく。……勝ったのか？');
      await m.say('garo', 'いや。あいつは、エコーへ行く。箱舟が減速を始める場所だ。総督は、箱舟を止める気だ。');
      w.calm = false;
      m.pay(12000);
    } },
    { type: 'dock', at: 'yuran', goal: 'クレイドルへ戻る', talk: (s) => [
      ['n', '夜空から、星がひとつなくなった。なくなってみると、どこに何があったのか、うまく思い出せない。'],
      ['iriya', '借りは返した。だが、まだ終わってないんだろ。私も乗せろ。勘違いするなよ、同盟を抜けるわけじゃない。'],
      ...(open(s) ? [['lise', '衛士長を辞めてきた。命令のない場所は、思ったより静かだ。……席は、あるか。']] : []),
    ], then: (s, game) => { game.join('iriya'); if (open(s)) game.join('lise'); } },
  ] },
  // ───────────────────────────────
  { no: 9, en: 'ARITHMETIC', title: '計算', stages: [
    { type: 'dock', at: 'yuran', goal: '総督から、通信が入っている', talk: () => [
      ['sein', '攻めてきた相手と話すのは、気が進まないだろう。一分でいい。数字の話だ。'],
      ['sein', '辺境の畑が、いまの人口のほかに養えるのは、二千百人。箱舟に乗っているのは、九千人。'],
      ['sein', '迎え入れれば、最初の冬で備蓄が尽きる。二度目の冬に奪いあいが起きる。三度目の冬に、辺境は終わる。箱舟の九千人だけではない。全員だ。'],
      ['sein', 'わたしは四十年、足し算と引き算しかしていない。何度やっても、合わなかった。だから、だれにも言わなかった。'],
      ['garo', '言えばよかったんだ。四十年あれば、畑くらい増やせた。'],
      ['sein', '……そうだな。四十年前のわたしに、それを言ってくれ。'],
      ['sein', '恒星代理をエコーへ出した。箱舟は、減速に入ったところで止める。うらんでくれていい。'],
      ['n', '通信が切れた。'],
      ['garo', '聞いたか。あいつは嘘をついてない。計算は合ってる。いまのままなら、な。'],
      ['nana', '九千人ぶんの寝床と、九千人ぶんの畑。クレイドルの居住区と農園が、それぞれ三段あれば足ります。……計算を、合わせましょう。'],
    ] },
    { type: 'dock', at: 'yuran', goal: '九千人を迎える準備をする', need: (s) => { const { housing = 0, farm = 0 } = s.base?.mods || {}; return housing < 3 || farm < 3 ? `居住区と農園を3段にする（居住区${housing}・農園${farm}）` : ''; }, talk: (s) => [
      ['n', '最後の区画に灯りが入った。だれもいない寝台が、窓の形の光をならべている。'],
      ['nana', '検算しました。九千四十人。余りは、四十人です。'],
      ['garo', '余りの一人は、おれでいい。……行こう。あいつに、答えを見せに行こう。'],
      ...(open(s) ? [] : [['nana', 'ひとつ、お願いがあります。無事に帰ったら、椅子の油をさしてください。音が気になっていました。九年ほど前から。']]),
    ] },
    { type: 'space', at: 'mimi', spot: [100, 150, -1500], goal: 'エコーで、恒星代理を止める', hint: '長い戦いになる。装備・僚機・修理をととのえてから行く', run: async (m) => {
      const { world: w } = m;
      w.calm = true;
      w.war('gov', 'you'); w.war('gov', 'ally'); w.war('gov', 'league');
      const at = m.v(-900, 60, -4700);
      const proxy = m.spawn('proxy', 1, { at, side: 'gov', level: 1, look: m.v(0.35, 0, 1) })[0];
      proxy.proof = true; proxy.quiet = true;
      if (!m.past(1)) {
        await m.watch({ pos: at.clone().add(m.v(0, 20, 0)) }, 7, [-1750, 330, -3900]);
        await m.say('nana', '恒星代理。総督府の旗艦です。背中に、小さな太陽を背負っています。');
        await m.say('sein', '星が消えたあとも、空に光るものが要る。わたしはそう考えて、これを造った。……笑ってくれていい。');
      }
      proxy.quiet = false;
      if (!open(m.s) && !m.past(1)) {
        const lise = m.spawn('ace', 1, { at: m.ahead(1100), side: 'gov', level: 9, name: 'リーゼ', hull: 1.4 })[0]; lise.floor = 0.2;
        m.mark(lise, 'リーゼ'); m.objective('リーゼを退ける');
        await m.say('lise', '星は消えた。それでも、私の命令はまだ消えていない。');
        await m.until(() => lise.yielded);
        lise.safe = true;
        await m.say('lise', '……箱舟に、子どもは乗っているのか。……そうか。なら、私はここまでだ。');
        m.s.flags.liseLeft = true;
        m.retreat(lise); m.unmark();
      } else if (open(m.s)) {
        m.spawn('guard', 2, { at: m.behind(300), side: 'league', level: 8, name: '元・衛士隊' });
        await m.say('nana', '味方の識別信号です。元・衛士隊、と名乗っています。');
      }
      const friends = m.spawn('league', 3, { at: m.behind(420), side: 'league', level: 8 });
      friends.forEach((c) => { c.skill = 0.9; });
      m.phase(1);
      const nodes = (m.past(2) ? [] : [[0, 22, -190], [0, 30, -95], [46, 8, 25], [-46, 8, 25]]).map((p, i) => w.attach(proxy, 'node', p, { name: `防壁柱 ${i + 1}`, hp: 850, r: 11 }));
      const guards = m.spawn('guard', 4, { at: at.clone().add(m.v(500, 150, 900)), side: 'gov', level: 7 });
      const weaken = () => { proxy.turretCount = 4 + nodes.filter((c) => !c.dead).length * 1.5; };   // 柱が減るほど、砲塔も黙る
      if (!m.past(2)) {
        m.mark(nodes, '防壁柱'); m.objective('防壁柱を四本とも壊す');
        await m.say('nana', '艦全体が防壁に包まれています。四本の柱が、それを支えています。', '柱は艦の背に並ぶ。砲塔の弾は、加速で振り切る');
        await m.clear(nodes, 2); weaken();
        guards.push(...m.spawn('guard', 4, { at: at.clone().add(m.v(300, 250, 700)), side: 'gov', level: 7 }));
        await m.say('sein', '九千人だ。きみは九千人を、どこに寝かせるつもりだ。');
        await m.say('garo', 'クレイドルだよ、セイン。寝台は九千と四十ある。おまえが造らせて、おまえが止めた寝台だ。');
        await m.clear(nodes);
        m.phase(2);
      }
      weaken();
      const core = w.attach(proxy, 'core', [0, 60, 300], { name: '代理太陽', hp: 3600, r: 34 });
      m.mark(core, '代理太陽'); m.objective('代理太陽を止める');
      await m.say('nana', '防壁が落ちました。艦尾の輪の中です。', '真後ろから、輪の中心を狙う');
      await m.say('sein', '畑は。畑は、どうする。');
      await m.say('nana', '農園、三層。居住区、三層。検算は、三回しました。');
      await m.until(() => core.hpRate < 0.4 || core.dead);
      if (!core.dead) await m.say('sein', '……合うのか。……そうか。合うのか。');
      await m.clear([core]);
      proxy.turretCount = 0; proxy.proof = true; m.unmark();
      m.crafts.filter((c) => c.side === 'gov' && c !== proxy).forEach((c) => m.retreat(c));
      w.shake = 1.6; m.sound('bigboom');
      await m.say('sein', '計算が合うなら、わたしの四十年は、なんだったのかな。');
      await m.say('nana', '恒星代理、機関停止。総督はまだ、艦橋にいます。火が回るまで、四分。');
      await m.choice([
        { text: '助けに行く', set: { sein: 'saved' }, say: [['sein', '……なぜだね。'], ['garo', '勘定のできるやつが要るんだよ。九千人ぶんの飯を、毎日数えるやつがな。']] },
        { text: '見届ける', set: { sein: 'gone' }, say: [['sein', '行きたまえ。わたしは、ここで星を見ている。……ああ、そうか。もう、ないんだったな。']] },
      ]);
      w.calm = false;
      m.pay(30000);
      await m.say('garo', '……静かに。耳を貸せ。聞こえるか。');
      await m.say('yuno', '──こちら箱舟一番船。減速、完了。前方に、灯りが見えます。……あれは、街ですか。');
    } },
  ] },
  // ───────────────────────────────
  { no: 10, en: 'ARRIVAL', title: '到着', stages: [
    { type: 'space', at: 'yuran', spot: [200, 120, -900], goal: 'クレイドルで、箱舟を迎える', run: async (m) => {
      const { world: w } = m;
      w.calm = true; m.quiet(true);
      const from = m.v(2300, 260, -700);
      const arks = [0, 1, 2].map((i) => { const c = m.spawn('ark', 1, { at: from.clone().add(m.v(i * 620, i % 2 ? 190 : -40, i * 560)), side: 'civil', level: 1, name: `箱舟${['一', '二', '三'][i]}番船`, look: m.v(-1, -0.05, -0.55) })[0]; c.course = w.station.pos.clone().add(m.v(900 + i * 500, 250, 800 + i * 420)); return c; });
      m.retinue = arks;
      await m.watch({ pos: arks[0].pos }, 8, [700, 420, -1500]);
      await m.say('yuno', 'こちら箱舟一番船、機関長のユノです。三隻、九千人。……迎えが来るとは、思っていませんでした。');
      m.mark(arks[0], '箱舟一番船'); m.objective('一番船の横に並ぶ');
      await m.say('garo', '並んでくれ。……ゆっくりでいい。四十年、待ったんだ。');
      await m.reach(arks[0], 560);
      m.unmark(); m.go(arks[0], arks[0].course);
      await m.say('garo', '一番船。こちらマグパイ。……ユノ。おれだ。');
      await m.wait(2.5);
      await m.say('yuno', '……ガロ？　その声……あなた、おじいさんみたいな声。');
      await m.say('garo', 'おじいさんだよ。おまえが、遅いんだ。');
      await m.wait(1.5);
      await m.say('yuno', 'ごめんね。これでも、いちばん速い船だったの。');
      await m.wait(2);
      await m.say('nana', open(m.s) ? '操縦士。質問があります。この会話の続きを、録音しないほうがよいと判断しました。なぜ、そう判断できたのでしょう。' : '録音を止めます。……わたしにも、そのくらいの機能はあります。');
      await m.say('iriya', '全船、灯りをつけろ！　航路を照らしてやれ！');
      m.fleetLights(); m.sound('ring');
      await m.wait(4);
      await m.say('nana', 'クレイドル、入港準備よし。ガロを、奥さんのところへ送ってあげてください。');
      w.calm = false; m.quiet(false);
    } },
    { type: 'dock', at: 'yuran', goal: 'クレイドルに入港する', talk: (s) => [
      ['n', '気密戸が開く。四十年前に箱に詰められた食器が、その日、はじめて棚にならんだ。'],
      ['n', '子どもがひとり、手すりにつかまって走っていく。ちょうどいい高さだった。'],
      ['yuno', 'あなたがガロの……。この人、ちゃんと食べてました？'],
      ['garo', '食べてたさ。……おい、左を引きずるな。'],
      ...(s.flags.sein === 'saved' ? [['sein', '朝食、九千と四十一食。……ひとり多い。数えなおす。'], ['garo', 'おまえのぶんだよ、勘定係。']] : [['n', '食堂の帳簿の一行目に、だれかが小さく書いた。「計算は、合った」。']]),
      ...(open(s) ? [['nana', '操縦士。はじめまして、と申しあげましたが、訂正があります。'], ['nana', 'この椅子の高さを、わたしは知っていました。記録にはありません。ですが、知っていました。']] : [['nana', '椅子の油を、さしてくれましたね。……音がしないのも、落ち着かないものです。']]),
      ['n', '窓の外は暗い。あの星があった場所には、もう何もない。そのかわり、クレイドルの灯りが、ここから見えるどの星よりも明るかった。'],
    ], then: (s, game) => game.ending() },
  ] },
];

export const ENDING = [
  '光は、遅れて届く。\n人は、もっと遅れて着く。',
  '遅れて着いた人のために、\n灯りをつけておく仕事がある。',
  'AFTERGLOW\n残光航路',
];

// 巡航しているときの、セブンのひとりごと
export const MURMURS = {
  before: [
    'ガロは巡航中、よく歌いました。採点機能がなくて、さいわいでした。',
    '燃料は十分です。わたしの話題は、残りわずかです。',
    '後方に異常なし。前方にも異常なし。異常がないと、報告することがありません。',
    '椅子がきしみます。九年前からです。',
    '人間は、荷物が空のときのほうが、よくしゃべりますね。',
    '帝星アウレア、方位そのまま。あの星だけは、いつ見ても同じ場所にあります。',
    'いまのは冗談でした。念のため、お知らせします。',
    '船の名前の由来ですか。光るものを拾ってくる鳥だそうです。あなたも、そうして拾われました。',
    '計器によれば、あなたは四時間、水を飲んでいません。',
    '無線を聞いてみますか。……税の話ばかりです。切ります。',
  ],
  dark: [
    '方位の基準星を変更しました。……どの星にしても、しっくりきません。',
    '夜空の、あの場所を見る癖が抜けません。あなたも、いま見ましたね。',
    'ガロが窓の席を予約しています。四十年ぶんだそうです。',
    '暗くなったぶん、ほかの星がよく見えます。これは、なぐさめではなく、観測です。',
  ],
  wiped: [
    '操縦士、針路は正常です。ほかに、ご用はありますか。',
    'この船には、備品の目録にない傷が四十二か所あります。由来をご存じでしたら、教えてください。',
    'ガロ氏から、歌の録音を渡されました。採点は、しないでおきます。',
    '質問です。わたしは以前、よくしゃべりましたか。',
    '椅子がきしみます。……この音を、知っている気がします。',
  ],
};
