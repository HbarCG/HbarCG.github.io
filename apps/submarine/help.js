// 無音潜航：触れると出る説明。ふだんは絵と印だけを見せ、言葉は触れたときに出す。
//
//   触れても何も起きない印や計器 … 触れると説明が出る
//   ボタンやレバー ……………… 押しつづけると説明が出る。ふつうに押したときは、すぐ動く
//   特別な目的（写す・待つ・撃つ）… はじめての1回だけ、自動で出る
//
// 説明が出ているあいだ、戦いの時間は止まる（main.js が helping() を見て止める）。
// 文章の足しかた：HTMLの部品に data-help="名札" を付け、下の表に同じ名札で [名前, 文章] を書く。
// その場で決まる文章は data-say="名前|文章" と直接書ける。
import { $, esc } from './dialog.js';
import { icon } from './icons.js';

// ─────────────────────────────── 印そのものの意味（どこに出てきても同じもの）

const ICONS = {
  noise: ['静かさ', '艦が出す音の小ささ。静かなほど、敵に見つかりにくい。'],
  ear: ['聴音', '音を聞きとる力。高いほど、敵を遠くから見つけられる。'],
  echo: ['反射低減', '敵の探信音をはね返しにくくする。高いほど、探信で見つかりにくい。'],
  guide: ['照準の速さ', '敵の位置を割り出す速さ。高いほど、早く魚雷を撃てる。'],
  cav: ['泡の抑制', '速く走るとスクリューから泡が出て、大きな音になる。これを出にくくする。'],
  speed: ['速力', '艦の速さ。1kn（ノット）は時速およそ1.85km。'],
  turn: ['旋回', '曲がる速さ。高いほど、魚雷をかわしやすい。'],
  battery: ['電池', '通常動力の艦が潜って走るための電気。速く走るほど早く減る。原子力の艦にはない。'],
  reload: ['装填', '魚雷を次に撃てるようになるまでの時間。'],
  seeker: ['魚雷の捕捉距離', '撃った魚雷が、自分で敵を見つけられる距離。'],
  wise: ['囮を見破る力', '撃った魚雷が、敵の囮にだまされにくくなる。'],
  warhead: ['弾頭', '魚雷の爆発の強さ。強いほど、大きな穴があく。'],
  hull: ['船殻の守り', '爆発を受けたときの、穴のあきにくさ。'],
  pump: ['排水と応急', '入ってきた水をくみ出し、穴をふさぐ速さ。'],
  depth: ['深さ', '艦のいる深さ、または潜れる深さ。'],
  decoys: ['囮', '泡と音で魚雷をだます道具。数にかぎりがある。'],
  torpedo: ['発射管と魚雷', '魚雷を撃つ筒の数、または魚雷そのもの。'],
  gear: ['部品', '装備を強くするときに使う。戦い・箱・任務・分解で手に入る。'],
  merit: ['戦功', '新しい艦を買うのと、艦の改装に使う。戦いで手に入る。'],
  star: ['作戦の星', '1つの作戦に3つ。条件を満たすと光る。'],
  sunk: ['撃沈', '沈めた敵の数。'],
  life: ['生還', '沈まずに帰ること。'],
  zone: ['海域の確保', '中央の円の中にいると、少しずつ自軍のものになる。'],
  flag: ['勝利', '戦いに勝つこと、または任務。'],
  up: ['総合力', '艦・強化・装備を合わせた強さのめやす。'],
  lock: ['まだ使えない', '条件を満たすと開く。'],
  sub: ['潜水艦', '艦の数、または艦の画面。'],
  ship: ['水上艦', '海の上を走る船。'],
  anchor: ['出撃・搭載', '出撃すること。装備の印では、いまの艦に積んであること。'],
  book: ['図鑑', '集めたものの一覧。'],
  info: ['説明', 'くわしい説明。'],
  pen: ['塗装と名前', '艦の色や名前を変える。'],
  compass: ['方位', '向き。北が000°、東が090°、南が180°、西が270°。'],
  scope: ['潜望鏡', '海の上をのぞく筒。深さ20mより浅いところで使える。'],
  mine: ['機雷', '海中につながれた爆弾。触れると爆発する。'],
  missile: ['ミサイル', '海の中から撃ち、空を飛んで、遠くの敵や陸の基地に当てる。'],
  wheel: ['副長', '操艦をかわりにしてくれる士官。'],
  hammer: ['強化', '部品を使って、装備を強くすること。'],
  camera: ['潜望鏡で写す', '潜望鏡で相手をとらえて写真をとる。'],
  landing: ['基地', '陸にある敵の基地。ミサイルで撃つ。'],
  back: ['戻る', '前の画面へ戻る。'],
  dice: ['おまかせ', 'くじで決める。'],
  box: ['箱', '装備・塗装・部品が入っている。'],
  path: ['系統', '艦から艦への道すじ。'],
};

// ─────────────────────────────── 場所ごとの説明（#で始まるものは、その id の部品）

const HELP = {
  // 戦い：上の段
  '#score': ['戦いのようす', '青が味方、赤が敵の残り。敵を全滅させるか、下の線（中央の海域）を先に満たすと勝ち。'],
  '#btn-menu': ['中断', '戦いを止めて、設定や手引きを見る。母港へ帰ることもできる。'],
  '#btn-rate': ['時間の速さ', '押すたびに 2倍・4倍・8倍 と変わる。'],
  '#compass': ['方位の帯', 'まんなかが、いま見ている向き。赤は敵、黄色は目的地、目の印は気づいている敵。'],
  '#btn-chart': ['海図', '白が自艦、赤が敵、青が味方。押すと大きくなり、行き先を指定できる。黒い扇形は、音の聞こえない方向。'],
  '#btn-cam': ['魚雷のカメラ', '撃った魚雷を追いかけて見る。もう一度押すと艦に戻る。'],
  '#btn-leave': ['帰投', '任務は果たした。押すと引き揚げる。残って、ほかの敵を沈めてもよい。'],
  '#btn-scope': ['潜望鏡', '海の上をのぞく。深いときは16mまで上がる。長く出していると見つかる。'],
  '#btn-lens': ['倍率', '潜望鏡の絵を4倍に拡大する。もう一度押すと戻る。'],
  // 戦い：計器
  '#damage': ['艦の傷み', '印の出たところが故障。触れると、乗員がそこを先に直す。浅いほど早い。大穴をふさげるのは2つまで。下の帯が白い印をこえると沈みはじめる。'],
  'read:speed': ['速力', '遅いほど静かで、よく聞こえる。黄色のときは、泡の音が遠くまで届く。'],
  'read:course': ['針路', '艦の向き。北が000°、東が090°、南が180°、西が270°。'],
  'read:depth': ['深度', 'いまの深さと、潜れる限界。赤くなったら深すぎる。'],
  'read:noise': ['騒音', '自艦が出す音。黄色や赤のときは、敵に聞かれやすい。'],
  'read:power': ['電池', 'なくなると、ほとんど走れない。19mより浅いところをゆっくり走ると充電できる。'],
  // 戦い：操艦
  '#throttle': ['速力のレバー', '上ほど速い。左に黄色い線がある段は泡が出て、敵に聞かれやすい。'],
  '#diver': ['深さのレバー', '下ほど深い。茶色は海底、赤は船体がつぶれる深さ。点線をはさむと、敵に音が届きにくい。'],
  '#slice': ['海の断面', '海を横から見た図。茶色が海底、赤い線が潜れる限界。点線をはさむと、音が届きにくい。'],
  '#helm': ['舵', '押さえた側へ曲がる。放すと、まっすぐ進む。'],
  '#btn-auto': ['副長', '光っているあいだは、副長が操艦する。撃つのはいつも自分。'],
  'stance:advance': ['進撃', '副長が、敵や目的地へ艦を進める。迷ったらこれでよい。'],
  'stance:wait': ['待機', '副長が、ゆっくり静かに走って音を聞く。待ちぶせたいときに。'],
  'stance:leave': ['離脱', '副長が、敵から離れる。傷ついたときや、見つかったときに。'],
  // 戦い：兵器と道具
  '#btn-ping': ['探信', '音のはね返りで、敵の正確な位置を知る。こちらの居場所も知られる。'],
  '#btn-decoy': ['囮', '追ってくる魚雷をだます。落としてから、横へ逃げる。右上は残りの数。'],
  '#btn-silent': ['無音', 'さらに静かになる。5ノットまでしか出せず、装填も止まる。'],
  '#btn-blow': ['浮上', '一気に浮き上がる。沈みそうなときの切り札。右上は使える回数。'],
  '#btn-target': ['標的', 'ねらっている敵。帯が半分をこえたら撃ちどき。「あと約2発」は、沈めるのに要る数。押すと次の敵へ。'],
  '#btn-fire': ['発射', '標的へ撃つ。赤く光ったら撃ちどき。白い丸は、すぐ撃てる数。'],
  // 海図
  '#map': ['海図', '白が自艦、赤が敵、青が味方。触れた場所へ、艦が向かう。'],
  '#fall': ['音の記録', 'まんなかが艦の前、両はしが後ろ。上ほど新しい。赤い筋が敵、黄色が魚雷、「？」は正体のわからない音。'],
  '#btn-zoom': ['海図の広さ', '海域の全体と、自艦のまわりを切りかえる。'],
  '#btn-close': ['閉じる', '戦いの画面に戻る。'],
  sea: ['海の中', 'なぞると見回せる。2本の指で近づく。赤い輪が敵で、満ちるほど確か。触れると標的になる。'],
  // 左上の知らせ
  'log:ear': ['音が聞こえた', 'その方角に、何かの音がする。聞きつづけると、位置がわかってくる。'],
  'log:ping': ['探信の音', '探信の音、またははね返りが聞こえた。数字は、方角か距離。'],
  'log:mine': ['機雷', '近くに機雷がある。黄色いひし形を避けて進む。'],
  // 母港
  'tab:home': ['出撃', '艦を選んで、作戦か遭遇戦に出る。'],
  'tab:boat': ['艦', '艦の系統図。触れると、性能と手に入れる条件が出る。'],
  'tab:gear': ['装備', '箱から出た装備を、艦の5か所に積む。部品を使って強くできる。'],
  'tab:box': ['箱', '戦いや任務でもらった箱を開ける。'],
  'tab:book': ['図鑑', '集めたものの一覧。埋まるほど、戦功と経験が少し増える。'],
  'tab:task': ['任務', '小さな目標。果たすと箱と部品がもらえる。期限はない。'],
  'do:stage': ['敵の強さ', '敵の強さ。Lvごとに、出られる艦のTierが決まる。勝つと次のLvが開く。'],
  'do:map': ['海域', '遭遇戦をする海。深さや地形がちがい、隠れかたが変わる。'],
  'do:count': ['隻数', '両軍が何隻ずつ出るか。少ないほど早く終わり、多いほど戦功が大きい。'],
  'do:setup': ['設定', '音、副長、描画の軽さ、全画面を変える。'],
  'do:story': ['作戦', '物語にそって進む全10話。目的が1話ごとにちがう。'],
  'do:duel': ['対戦', '合言葉で部屋に入り、友だちと1対1で戦う。強化や装備は効かない。'],
  'duel:make': ['部屋を作る', '4文字の合言葉ができる。相手に伝えて、入ってもらう。'],
  'duel:code': ['合言葉', '同じ合言葉を入れた2人が、同じ部屋に入る。'],
  'duel:join': ['入る', '相手から聞いた合言葉の部屋に入る。'],
  'duel:invite': ['さそう', '部屋の行き先を、相手に送る。相手は開くだけで入れる。'],
  'duel:tier': ['艦の格', '2人とも、この格の艦に乗る。持っていない艦にも乗れる。'],
  'duel:many': ['隻数', '両軍が何隻ずつ出るか。自分の艦が沈んだら負け。'],
  'duel:map': ['海域', '押すたびに、つぎの海に変わる。'],
  'duel:record': ['対戦の記録', 'この端末で戦った回数と、勝った回数。だれにも見えない。'],
  'duel:wakes': ['航跡', '青が自分、赤が相手のたどった道。白い点が出発した場所、×が沈んだ場所。'],
  'duel:ready': ['準備よし', '2人とも押すと始まる。'],
  'duel:leave': ['やめる', '部屋を出て、母港に戻る。'],
  'do:go': ['遭遇戦', '潜水艦どうしの戦い。敵を全滅させるか、中央の海域を取ると勝ち。'],
  'do:drill': ['訓練航海', '指の絵にしたがって、動かし方を1つずつ覚える。3分ほど。'],
  'do:guide': ['手引き', '戦いのこつの一覧。'],
  'do:buy': ['配備する', '手前の艦を育てて条件をそろえ、戦功をはらうと手に入る。'],
  'do:tree': ['系統図', 'どの艦を育てると、どの艦へ進めるかがわかる図。'],
  'do:corps': ['部隊の力', '部隊ぜんぶで分けあう7つの力。その系統の艦で戦うと上がり、どの艦にも効く。'],
  'tier': ['Tier（艦の格）', 'Ⅰがいちばん低く、Ⅴがいちばん高い。戦いごとに、出られるTierが決まっている。'],
  'do:train': ['強化', '練度が上がるともらえる強化点で、艦を5つの向きに強くする。塗装や名前も変えられる。'],
  'do:ready': ['出撃の画面へ', 'この艦に乗って、作戦か遭遇戦をえらぶ。'],
  'do:name': ['名前をつける', 'この艦に、好きな名前をつける。'],
  'do:refit': ['改装', '戦功をはらって、この艦の強化点を1つ増やす。1隻につき5回まで。回を重ねるほど高い。'],
  'do:reset': ['振り直す', '使った強化点をすべて戻す。何度でもできる。'],
  'do:fit': ['積む・外す', 'この装備を、いま選んでいる艦に積む。積んだ分だけ強くなる。'],
  'do:up': ['強化する', '部品をはらって＋1する。失敗はない。数字は、いる部品の数。'],
  'do:scrap': ['分解する', 'この装備を部品に変える。装備はなくなる。数字は、もらえる部品の数。'],
  'do:junk': ['まとめて分解', '使っていない「並」と「良」の装備を、すべて部品に変える。'],
  'do:open': ['箱を開ける', '持っている箱を、よいものから1つずつ開ける。'],
  'do:many': ['まとめて開ける', '持っている箱を、すべて一度に開ける。中身の出やすさは、1つずつ開けるときと同じ。'],
  'do:back': ['戻る', '出撃の画面へ戻る。'],
  level: ['練度', '艦の成長の段階（20まで）。右の帯が満ちると1つ上がり、強化点がもらえる。'],
  power: ['総合力', '艦・強化・装備を合わせた強さのめやす。'],
  points: ['強化点', '上の5つのどれかに触れると使う。練度が上がるか、改装するともらえる。'],
  radar: ['性能の図', '外へ広がるほどよい。緑が元の艦、黄色が強化と装備を合わせた、いまの艦。'],
  'axis:speed': ['最大速力', '出せる速さの上限。ふだんは、もっと遅く静かに走る。'],
  'axis:noise': ['静かさ', '5ノットで走るときに出る音。数字が小さいほど静かで、見つかりにくい。'],
  'axis:ear': ['聴音', 'ソナーの聞く力。数字が大きいほど、遠くの敵がわかる。'],
  'axis:depth': ['潜れる深さ', '安全に潜れる深さ。これより深いと、船体がつぶれるおそれがある。'],
  'axis:hull': ['沈みにくさ', '水が入っても浮いていられる余裕。大きいほど、何発か耐えられる。'],
  'axis:reload': ['装填の時間', '魚雷を1本こめる秒数。短いほど、つづけて撃てる。'],
  odds: ['箱の中身の割合', '色が、装備の希少さ。数字は、それが出る割合（％）。'],
  pity: ['かならず出る', '精鋭か伝説が出ないまま10箱目になると、そこでかならず1つ出る。'],
  task: ['任務', '帯が満ちると、右のほうびを受け取れる。'],
  rarity: ['希少さ', '並・良・希少・精鋭・伝説の順に強い。同じ装備でも、希少なほど効き目が大きい。'],
  'book:percent': ['集めた割合', '図鑑全体のうち、集めた割合。5%ごとに、もらえる戦功と経験が1%増える。'],
  'book:boats': ['艦', '配備した艦の数。'],
  'book:prey': ['沈めた敵', '一度でも沈めた種類の数。水上艦は、作戦に出てくる。'],
  'book:gear': ['装備', '見つけた装備の数。同じ装備でも、希少さごとに数える。'],
  'book:paints': ['塗装', '手に入れた艦の色の数。見た目だけで、強さは変わらない。'],
  'book:medals': ['勲章', '条件を満たすともらえる。触れると条件がわかる。'],
  'do:claim': ['ほうび', '任務を果たすと、この箱と部品を受け取れる。'],
  stars: ['作戦の星', '1つめは任務を果たすこと。あとの2つは作戦ごとの条件。取った星は消えない。'],
  plan: ['作戦の海図', '黄色がこちらの道、赤が敵の動き、赤い丸が目標、青が味方。'],
  layer: ['水温の境目', 'この深さをはさむと、音が届きにくい。下に隠れると見つかりにくい。'],
  // 設定
  'set:sound': ['音', 'ソナー・機関・爆発の音。敵の魚雷が近づく音も聞こえる。'],
  'set:helper': ['副長にまかせて始める', '入れておくと、出撃したときから副長が操艦する。スマホではこれがおすすめ。'],
  'set:light': ['軽い描画', '影などを減らして、動きをなめらかにし、電池の減りをおさえる。'],
  'set:fresh': ['はじめから', '艦・練度・装備・箱・図鑑・作戦の記録をすべて消して、最初の1隻からやり直す。押すと、もう一度たしかめる。'],
  'set:full': ['全画面', 'ブラウザの枠を隠して、画面いっぱいに映す。'],
  // 小さな窓のボタン
  'id:close': ['閉じる', 'この窓を閉じる。'],
  'id:no': ['やめる', '何もせずに、前の画面へ戻る。'],
  'id:yes': ['決める', '書いてあるとおりに進む。'],
  'id:guide': ['手引き', '戦いのこつの一覧。'],
  'id:any': ['おまかせ', '出撃のたびに、くじで海域を決める。'],
  'id:next': ['次の箱', '残りの箱を、つづけて1つ開ける。'],
  'id:many': ['まとめて開ける', '残りの箱を、すべて一度に開ける。中身の出やすさは同じ。'],
  'id:again': ['もう一度', '同じ戦いに、もう一度出る。'],
  'id:home': ['母港へ', '母港へ帰って、艦や装備を整える。'],
  'id:box': ['箱を開ける', '戦いでもらった箱を開ける。'],
  'id:resume': ['戻る', '戦いのつづきへ戻る。'],
  'id:fit': ['積む', '出た装備を、いまの艦に積む。'],
  'id:paint': ['塗る', '出た塗装を、いまの艦に塗る。'],
  'id:skip': ['とばす', '映像や説明をとばす。'],
  'id:setup': ['設定', '音、副長、描画の軽さ、全画面を変える。'],
  'id:quit': ['やめる', '戦いをやめて、母港へ帰る。'],
  'id:go': ['出撃', '戦いに出る。'],
  'id:watch': ['見届ける', '艦を失ったあとも、味方の戦いを見る。'],
  'id:lift': ['引き上げる', '結果の画面へ進む。'],
  // 結果
  result: ['結果', '戦いで得たもの。'],
  sum: ['得た戦功', '上の合計に、敵の強さと図鑑のぶんを足したもの。艦の配備と改装に使う。'],
  'line:任務': ['任務', '作戦を果たしたほうび。'],
  'line:対地攻撃': ['対地攻撃', 'ミサイルを陸の基地に当てた。'],
  'line:撃沈': ['撃沈', '敵を沈めた。'],
  'line:命中': ['命中', '魚雷を当てた。'],
  'line:回避': ['回避', '追ってきた魚雷をかわした。'],
  'line:探知の支援': ['探知の支援', '自分が聞きつけていた敵に、味方の魚雷が当たった。'],
  'line:海域の確保': ['海域の確保', '中央の円の中にいて、確保を進めた。'],
  'line:勝利': ['勝利', '味方が勝った。'],
  'line:引き分け': ['引き分け', '決着がつかなかった。'],
  'line:敗北': ['敗北', '負けても、少しはもらえる。'],
  'line:生還': ['生還', '沈まずに帰った。'],
  // 作戦の目的
  'goal:reach': ['目的：指定の場所へ', '黄色い印の方へ進む。「進撃」なら自動で向かう。'],
  'goal:away': ['目的：離脱', '黄色い印の海域まで逃げきる。「進撃」なら自動で向かう。'],
  'goal:photo': ['目的：潜望鏡で写す', '黄色い円に入ったら「潜望鏡」。戦艦をまんなかにとらえつづける。'],
  'goal:hold': ['目的：浅く止まって待つ', '黄色い円の中で、20mより浅く、3ノット以下で待つ。'],
  'goal:strike': ['目的：基地を撃つ', '黄色い円の中で、45mより浅く、7ノット以下にして「発射」。'],
  'goal:sink': ['目的：沈める', '標的の帯が半分をこえたら「発射」。小さな船の印は、残りの数。'],
  'goal:more': ['目標は沈めた', '任務は果たした。残りも沈めるか、「帰投」で引き揚げる。'],
  'goal:guard': ['目的：味方を守る', '味方が着くまで、近づく敵を先に沈める。帯は、進んだ道のり。'],
};

// 計器の下や中央に出る、短い知らせの意味。はじめの言葉で探す
const WORDS = {
  魚雷: '敵の魚雷が来る。矢印が来る方角。囮を落とし、速力を上げて横へ逃げる。',
  囮を: '魚雷がこちらを見つけた。いますぐ「囮」を押して、横へ逃げる。',
  見つかった: '敵に居場所を知られた。静かにして深く潜り、その場を離れる。',
  爆雷: '船が爆弾を落とした。深さを大きく変え、船の通り道から横へ離れる。',
  至近弾: 'すぐ近くで爆発した。その場を離れる。',
  直撃: '爆発をまともに受けた。艦の傷みを見て、危なければ浮上する。',
  砲撃: '海面に出ているので、大砲で撃たれている。潜れば当たらない。',
  海底に接触: '艦が海底に当たり、傷がついた。速いほど深い傷になる。浅くするか、後進で離れる。',
  深すぎる: '水圧で船体がきしんでいる。浅いところへ上がる。',
  撃ち落とされた: 'ミサイルが軍艦に落とされた。もう1発撃つ。',
  沈みつつある: '浮く力より、入った水のほうが重い。「浮上」を押す。',
  故障: 'その部署が働かない。乗員が直している。浅いところへ上がると、早く直る。',
  直った: 'その部署が、また働きだした。',
  補修材: '大穴をふさぐ材料を使いきった。ふさげるのは、1回の戦いで2つまで。撃てるうちに決着をつけるか、離れる。',
  浸水: '穴から水が入っている。深いほど勢いよく入るので、浅いところへ上がる。乗員が少しずつふさぐ。',
  退艦まで: '浮いたまま潜れない。この秒数がたつと、戦いから外れる。',
  海底まで: 'このまま進むと、この秒数で海底に当たる。浅くするか、速力を落とす。',
  海底が近い: 'このまま進むと海底に当たる。浅くするか、速力を落とす。',
  充電中: '空気を取りこみ、電池をためている。音が大きいので、敵が近いなら潜る。',
  泡: 'スクリューから泡が出て、遠くまで音が届いている。書いてある速さより遅くすると止まる。',
  聴音低下: '発令所に水が入り、ソナーがよく聞こえない。',
  発射海域の外: '黄色い円の中に入らないと、ミサイルを撃てない。',
  '45mより浅く': 'ミサイルは、深さ45mより浅いところから撃つ。',
  '7kn以下へ': 'ミサイルは、7ノット以下のときに撃つ。',
  装填中: '次の1本をこめている。発射のボタンの白い丸が満ちるまで待つ。',
  弾切れ: 'もう残っていない。別の魚雷に変える。',
  近すぎる: 'ミサイルは、500mより遠い敵に撃つ。近い敵には魚雷を使う。',
  探信で捜す: '「探信」を押すと、3kmほど先の敵まで見つかる。見つけたら、すぐミサイルを撃つ。',
  遠すぎる: 'ミサイルが届くのは、9000mまで。',
  水上艦だけ: '対艦ミサイルは、海の上の船にだけ当たる。潜水艦には魚雷を使う。',
  外れた: '船を見つけられずに、海へ落ちた。',
  '220mより浅く': '対潜ミサイルは、深さ220mより浅いところから撃つ。',
};
const wordsOf = (text) => { const key = /が(故障|直った)$/.test(text.trim()) ? text.trim().split('が').pop() : Object.keys(WORDS).sort((a, b) => b.length - a.length).find((one) => text.trim().startsWith(one)); return key && [text.trim(), WORDS[key]]; };
HELP['#state'] = () => ($('state').querySelector('[data-ic=wrench]') ? HELP['#damage'] : wordsOf($('state').textContent));
HELP['#alert'] = () => wordsOf($('alert').textContent);
export const textOf = (key) => HELP[key];
export const addHelp = (more) => Object.assign(HELP, more);

// ─────────────────────────────── どの説明を出すかを探す

// 触れた部品から外側へたどって、説明のある部品を見つける。{ element, name, text, key }
export function findHelp(target) {
  let deep = null;   // 説明つきの部品がなければ、印そのものの意味を使う
  for (let one = target; one && one !== document.body && one.dataset; one = one.parentElement) {
    if (one.dataset.say) { const [name, text] = one.dataset.say.split('|'); return { element: one, name, text, key: one.dataset.help || name }; }
    if (one.dataset.about) return { element: one, name: one.getAttribute('aria-label') || '説明', text: '触れると、絵と、くわしい説明が出る。', key: one.dataset.about };
    const key = one.dataset.help || (HELP[`id:${one.dataset.id}`] ? `id:${one.dataset.id}` : '') || (one.id && HELP[`#${one.id}`] ? `#${one.id}` : '');
    const word = one.dataset.words && wordsOf(one.dataset.words);
    let found = word || HELP[key] || (key.startsWith('stat:') && ICONS[key.slice(5)]);
    if (!found && key.startsWith('log:')) found = ['知らせ', 'いま起きたことの短い記録。しばらくすると消える。'];
    if (typeof found === 'function') found = found();
    if (found) return { element: one, name: found[0], text: found[1], key };
    if (!deep && ICONS[one.dataset.ic]) deep = { element: one, name: ICONS[one.dataset.ic][0], text: ICONS[one.dataset.ic][1], key: one.dataset.ic };
    if (one.tagName === 'BUTTON' && deep) break;
  }
  return deep;
}
// 押せない状態のボタンは、ブラウザが触れたことを教えてくれないので、場所から探す
function touched(event) {
  const page = event.target.closest('#dialog, #chart, #dock') || ($('hud').hidden ? $('dock') : $('hud'));
  const under = event.target.closest('button') ? null : [...page.querySelectorAll('button:disabled')].find((one) => { const box = one.getBoundingClientRect(); return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom; });
  return under || event.target;
}

// ─────────────────────────────── 吹き出し

let state = { told: () => [], keep: () => {}, drilling: () => false };   // main.js が、記録と訓練中かどうかを教える
let open = null;      // いま出している説明
let last = null;      // 触れはじめに閉じた説明（同じ所に触れたら、閉じるだけにする）
let swallow = false;  // 説明を出したので、このひと触れではボタンを動かさない
let hold = null;

export const helping = () => Boolean(open && open.stop);
export function closeHelp() {
  if (!open) return;
  open.element.classList.remove('asked');
  open = null;
  $('help').hidden = true;
}
// foot は、下に小さく添える言葉。stop なら、閉じるまで戦いの時間を止める
export function showHelp(found, { foot = '', stop = true, box = found.element.getBoundingClientRect() } = {}) {
  closeHelp();
  const card = $('help');
  const picture = found.element.matches('.ic') ? found.element : found.element.querySelector('.ic');
  card.innerHTML = `${picture ? `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${picture.innerHTML}</svg>` : ''}<div><b>${esc(found.name)}</b><p>${esc(found.text)}</p>${foot ? `<small>${foot}</small>` : ''}</div>`;
  card.hidden = false;
  open = { ...found, stop };
  found.element.classList.add('asked');
  // 触れたもののすぐ下か、すぐ上。大きすぎるもの（海や海図）のときは、まんなか
  const high = card.offsetHeight;
  const wide = card.offsetWidth;
  const big = box.height > innerHeight * 0.4;
  const below = box.bottom + 10 + high < innerHeight - 8;
  card.style.left = `${Math.min(innerWidth - wide - 8, Math.max(8, box.left + box.width / 2 - wide / 2))}px`;
  card.style.top = `${big ? (innerHeight - high) / 2 : below ? box.bottom + 10 : Math.max(8, box.top - high - 10)}px`;
}
// はじめての1回だけ見せる
export function helpOnce(key, element, options) {
  const found = HELP[key];
  if (!found || state.told().includes(key)) return false;
  state.told().push(key);
  state.keep();
  showHelp({ element, name: found[0], text: found[1], key }, options);
  return true;
}

// 説明の出しかたを、はじめての1回だけ小さく知らせる
export function hintOnce(show) { if (state.drilling() || state.told().includes('hint')) return; state.told().push('hint'); state.keep(); show(); }
const isLever = (target) => target.closest('.lever, #helm, #stage, #map');

export function startHelp(options) {
  state = options;
  // 指が触れたとき：開いている説明を閉じ、押しつづけるかどうかを見はじめる
  document.addEventListener('pointerdown', (event) => {
    last = open;
    swallow = false;
    clearTimeout(hold);
    closeHelp();
    const spot = touched(event);
    if (spot.closest('#help') || isLever(spot)) return;
    const from = { x: event.clientX, y: event.clientY };
    const stay = (move) => { if (Math.hypot(move.clientX - from.x, move.clientY - from.y) > 10) end(); };
    const end = () => { clearTimeout(hold); document.removeEventListener('pointermove', stay, true); document.removeEventListener('pointerup', end, true); document.removeEventListener('pointercancel', end, true); };
    document.addEventListener('pointermove', stay, true);
    document.addEventListener('pointerup', end, true);
    document.addEventListener('pointercancel', end, true);
    hold = setTimeout(() => { end(); const found = spot.isConnected && findHelp(spot); if (found) { showHelp(found); swallow = true; } }, 480);
  }, true);

  // 指を離したとき：ボタンなら動かし、ただの印なら説明を出す
  document.addEventListener('click', (event) => {
    if (swallow) { swallow = false; event.preventDefault(); event.stopPropagation(); return; }
    const spot = touched(event);
    if (spot.closest('#help, #stage, #map')) return;
    if (spot.closest('.lever, #helm')) return;
    const button = spot.closest('button, a, input, summary, .live');   // .live は、触れると動く絵（故障したときの艦の図）
    const found = findHelp(spot);
    if (!found) return;
    if (!button || button.disabled) { if (!last || last.key !== found.key) showHelp(found); }
  }, true);
  document.addEventListener('contextmenu', (event) => { if (!event.target.closest('input')) event.preventDefault(); });
  window.addEventListener('resize', closeHelp);
}
