// 無音潜航：全体の進行・戦いの操作・保存。母港は dock.js、結果と箱は rewards.js、訓練は tutorial.js。
import { SUBS, ZONES, TORPEDOES, MAPS, MAP_ORDER, TELEGRAPH, RULES, stagePay } from './data.js';
import { createBattle, step, fire, ping, dropDecoy, reward, readyTubes, maxSpeed, cavitationSpeed, towedReady, bearingTo, flat, wrap, clamp, health, waterLimit } from './engine.js';
import { think, assist } from './ai.js';
import { makeRosters } from './roster.js';
import { readSave, boatOf, boatMods, afterBattle, collection, newMedals } from './growth.js';
import { $, dialog, closeDialog, isOpen, buzz } from './dialog.js';
import { showResult, setStore, openAll } from './rewards.js';
import { DRILL, makeDrill } from './tutorial.js';
import * as D from './dock.js';
import * as V from './view.js';
import * as C from './chart.js';
import * as A from './audio.js';

const KEY = 'submarine-save';
const touch = matchMedia('(pointer: coarse)').matches;   // 指で操る端末か

// ─────────────────────────────── 保存（この端末のブラウザだけに残る）

let save;
try { save = readSave(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {
  // 読めない記録は、消さずに別の名前で残してから、新しく始める
  try { localStorage.setItem(`${KEY}-broken`, localStorage.getItem(KEY)); } catch { /* 残せないとき */ }
  save = readSave({});
}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 保存できなくても遊べる */ } };
setStore(store);
const lightly = () => (save.light === null ? touch : save.light);
const helped = () => (save.helper === null ? touch : save.helper);

let mode = 'dock';          // dock / battle
let battle = null;
let me = null;
let paused = false;
let ui = null;              // 戦いのあいだの、操作の状態
let drill = null;           // 訓練航海の進みぐあい
const view = { bearing: 0, offset: 0, pitch: 0.2, far: 200, subject: null, jump: true };

// ─────────────────────────────── 手引きと設定

function showGuide(then) {
  dialog(`<h2>操艦の手引き</h2>
    <p>7隻対7隻。敵を全滅させるか、中央の<b>管制海域</b>を確保すれば勝ち。海の中では何も見えない。頼りは音だけ。</p>
    <h3>聞く</h3><p>敵の音が聞こえると、まず方位だけがわかる。聞きつづけると距離と動きが割り出され、赤い輪が満ちていく。自分が針路を変えながら聞くと早くまとまる。真後ろは死角で、速く走ると自分の音で耳がふさがる。</p>
    <h3>聞かれない</h3><p>速力を上げると泡（キャビテーション）が出て、遠くまで聞こえる。深いほど泡は出にくい。水温の境目（<b>躍層</b>、深度計の点線）の反対側へ潜ると、音がさえぎられる。海山の陰も使える。</p>
    <h3>撃つ</h3><p>輪が半分をこえたら発射。魚雷は電線でつながり、最新の照準へ自動で導かれる。急に曲がるか21ノットをこえると線が切れる。撃った音で位置を知られるので、撃ったら動く。標的がないときは、見ている方角へ撃つ。</p>
    <h3>探信</h3><p>音を打って、返りで正確な位置を知る。ただし、打った側の居場所も敵に知られる。</p>
    <h3>よける</h3><p>魚雷の音がしたら、囮を落とし、魚雷を横に見る向きへ曲がり、躍層の反対側へ逃げる。</p>
    <h3>沈む</h3><p>HPはない。当たると破れ目から水が入り、重くなる。艦の図の下の帯が白い印をこえると、走っていないと深さを保てない。右端で沈没。危ないときは「浮上」でタンクの水を吹き出す（2回まで）。試験深度をこえて潜ると船体がきしみ、やがて圧壊する。</p>
    <h3>副長</h3><p>舵・速力・深さ・逃げる動きを引き受ける。<b>進撃</b>は敵や管制海域へ向かい、<b>待機</b>は静かに聞き、<b>離脱</b>は敵から遠ざかる。海図を押せば、その場所へ向かう。撃つ・囮・探信は艦長の仕事。浮上は、重くなったら副長が判断する。</p>
    <h3>育てる</h3><p>戦うたびに艦の練度が上がり、強化点を振り分けられる。箱から出る装備は5か所に積め、部品で＋10まで鍛えられる。勝つと作戦の段階が進み、敵も手ごわく、得るものも増える。</p>
    <h3>キーボード</h3><dl class="keys"><dt>W S</dt><dd>速力</dd><dt>A D</dt><dd>舵</dd><dt>R F</dt><dd>浅く・深く</dd><dt>スペース</dt><dd>発射</dd><dt>T / 1 2 3</dt><dd>標的 / 魚雷の種類</dd><dt>G C V B</dt><dd>探信・囮・無音・浮上</dd><dt>H M X P</dt><dd>副長・海図・時間の速さ・中断</dd><dt>マウス</dt><dd>ドラッグで見回す、ホイールで近づく</dd></dl>
    <h3>本物とのちがい</h3><p>艦の大きさと速力は公表値、静かさやソナーの力は推定値。音の伝わり方・浸水・浮力は実際の式を簡単にして計算している。遊びやすさのため、時間は4倍で進み、海の中は実際（数十m）より遠くまで見え、魚雷は味方には当たらない。装備と強化の効きめは、遊びのための作りもの。</p>
    <div class="row"><button type="button" class="main" data-id="close">閉じる</button></div>`, { onClose: then, onPress: closeDialog });
  $('dialog').firstElementChild.scrollTop = 0;
}

function showSetup(then) {
  const full = document.documentElement.requestFullscreen;
  dialog(`<h2>設定</h2><div class="picks">
    <button type="button" data-id="sound" aria-pressed="${A.isOn()}">音　${A.isOn() ? '入' : '切'}<small>推進器の音、探信音、爆発。その場で作るので通信はしない</small></button>
    <button type="button" data-id="helper" aria-pressed="${helped()}">副長　${helped() ? 'はじめからまかせる' : 'はじめは自分で操る'}<small>戦いの途中でも切りかえられる</small></button>
    <button type="button" data-id="light" aria-pressed="${lightly()}">軽い描画　${lightly() ? '入' : '切'}<small>影などを省き、動きを軽くして電池を長持ちさせる</small></button>
    ${full ? `<button type="button" data-id="full" aria-pressed="${Boolean(document.fullscreenElement)}">全画面　${document.fullscreenElement ? '入' : '切'}</button>` : ''}
    </div>${full ? '' : '<p class="note">iPhoneでは、共有ボタンから「ホーム画面に追加」すると、画面いっぱいで遊べる。</p>'}<div class="row"><button type="button" data-id="guide">操艦の手引き</button><button type="button" class="main" data-id="close">閉じる</button></div>`, {
    onClose: then,
    onPress: async ({ id }) => {
      if (id === 'close') { closeDialog(); return; }
      if (id === 'guide') { showGuide(then); return; }
      if (id === 'sound') { A.setOn(!A.isOn()); A.cue('bell'); }
      if (id === 'helper') save.helper = !helped();
      if (id === 'light') { save.light = !lightly(); V.setLight(save.light); }
      if (id === 'full') { try { save.full = !document.fullscreenElement; if (save.full) await document.documentElement.requestFullscreen(); else await document.exitFullscreen(); } catch { /* 許されない場面 */ } }
      store();
      showSetup(then);
    },
  });
}

// ─────────────────────────────── 出撃

let awake = null;
async function stayAwake(on) {   // 戦いのあいだ、画面が消えないようにする
  try { if (on) awake = await navigator.wakeLock.request('screen'); else if (awake) { await awake.release(); awake = null; } } catch { /* 使えない端末 */ }
}

// 海を作るあいだ一瞬止まるので、先に幕を出してから始める
function launch(options) {
  if (mode === 'loading') return;
  mode = 'loading';
  $('veil').hidden = false;
  const root = document.documentElement;
  if (touch && save.full !== false && root.requestFullscreen && !document.fullscreenElement) root.requestFullscreen().catch(() => {});   // スマホでは画面いっぱいに
  requestAnimationFrame(() => setTimeout(() => { try { sortie(options); } catch (error) { console.error(error); home(); } $('veil').hidden = true; }, 30));
}

function sortie(options = {}) {
  const type = options.drill ? 'kilo' : save.pick;
  const boat = boatOf(save, type);
  const mapId = options.drill ? DRILL.mapId : options.map || (save.map === 'any' ? MAP_ORDER[Math.floor(Math.random() * MAP_ORDER.length)] : save.map);
  battle = createBattle({
    mapId, drill: Boolean(options.drill), stage: options.drill ? 1 : save.stage,
    seed: options.drill ? DRILL.seed : options.seed || Math.floor(Math.random() * 1e9),
    rosters: options.drill ? DRILL.rosters : makeRosters(type, Math.random),
    player: { mods: options.drill ? {} : boatMods(save, type), paint: boat.paint, kills: boat.kills },
  });
  [me] = battle.subs;
  ui = { type, weapon: 'fast', target: null, waypoint: null, chart: false, near: false, helmPad: null, fallClock: 0, slowClock: 0, alertUntil: 0, camera: null, over: false, stage: save.stage, rush: false, auto: false, stance: 'advance', slow: 0, facts: { prey: [], rocket: 0, deep: false } };
  V.endOffset();
  V.startBattle(battle);
  C.drawSheet(battle.ocean, lightly());
  C.clearFall();
  Object.assign(view, { offset: 0.35, pitch: 0.2, far: 60 + me.spec.length * 1.15, subject: me, jump: true });
  mode = 'battle';
  paused = false;
  held.clear();
  $('dock').hidden = true;
  $('hud').hidden = false;
  $('log').innerHTML = '';
  $('gains').innerHTML = '';
  for (const id of ['alert', 'btn-cam', 'chart', 'coach']) $(id).hidden = true;
  $('r-power-row').hidden = !me.spec.battery;
  $('btn-rate').textContent = `×${save.rate}`;
  setAuto(!options.drill && helped());
  drawThrottle();
  drill = null;
  if (options.drill) {
    const seen = { battle, me, ui, looked: 0, chartOpen: () => ui.chart };
    const state = makeDrill(seen);
    drill = { state, count: state.count, looked: (n) => { seen.looked += n; } };
  } else say(`${MAPS[mapId].name}　躍層は${battle.ocean.map.layer}m`);
  stayAwake(true);
  A.cue('bell');
}

function home() {
  mode = 'dock';
  battle = null;
  me = null;
  drill = null;
  A.hush();
  stayAwake(false);
  focusOn(null);
  $('hud').hidden = true;
  $('chart').hidden = true;
  $('dock').hidden = false;
  $('marks').getContext('2d').clearRect(0, 0, 9999, 9999);
  D.enterDock();
}

// ─────────────────────────────── 訓練航海の説明

function focusOn(id) {
  document.querySelectorAll('.focus').forEach((one) => one.classList.remove('focus'));
  if (id) $(id).classList.add('focus');
}
function coach(text, focus, at) {
  $('coach').hidden = false;
  $('coach-at').textContent = `訓練 ${at + 1} / ${drill.count}`;
  $('coach-text').innerHTML = text;
  focusOn(focus);
}
function endDrill(finished) {
  drill = null;
  focusOn(null);
  $('coach').hidden = true;
  const first = !save.trained;
  save.trained = true;
  if (first && finished) { save.boxes.naval += 1; save.merit += 100; }
  newMedals(save);
  store();
  if (!finished) { home(); return; }
  paused = true;
  A.cue('level');
  dialog(`<h2 class="result win">訓練修了</h2><p>${first ? '戦功 100 と、軍需箱をひとつ受け取った。はじめの箱には、希少以上の装備が必ず入っている。' : 'おさらいを終えた。'}</p><div class="row"><button type="button" data-id="home">母港へ</button>${first ? '<button type="button" class="main" data-id="box">箱を開ける</button>' : ''}</div>`, { onPress: ({ id }) => { if (id === 'box') openAll(save, () => { closeDialog(); home(); }); else { closeDialog(); home(); } } });
}
$('btn-skip').addEventListener('click', () => { if (drill) endDrill(false); });

// ─────────────────────────────── 知らせ

// 手柄を立てるたびに、得たものを画面の中ほどへ浮かべる
function gain(text, points, big = false) {
  const line = document.createElement('p');
  line.className = big ? 'big' : '';
  line.innerHTML = `${text}${points && !drill ? `<b>＋${Math.round(points * stagePay(ui.stage))}</b>` : ''}`;
  $('gains').append(line);
  while ($('gains').children.length > 4) $('gains').firstChild.remove();
  setTimeout(() => line.remove(), big ? 2600 : 1900);
}
const STREAK = ['', '撃沈', '二隻撃沈', '三隻撃沈', '四隻撃沈　エース', '五隻撃沈　海の悪夢', '六隻撃沈　無双', '単艦全滅'];

function say(text, kind = '') {
  const line = document.createElement('li');
  line.textContent = text;
  line.className = kind;
  $('log').prepend(line);
  while ($('log').children.length > 5) $('log').lastChild.remove();
  setTimeout(() => { line.style.opacity = 0; setTimeout(() => line.remove(), 700); }, 7000);
}
function alertText(text, calm = false, seconds = 2.6) {
  $('alert').textContent = text;
  $('alert').className = calm ? 'calm' : '';
  $('alert').hidden = false;
  ui.alertUntil = performance.now() + seconds * 1000;
}

// 計算側で起きたことを、文字・音・景色で知らせる
function report(event) {
  const mine = event.sub === me;
  const { sub } = event;
  const ally = sub && sub.team === me.team;
  switch (event.type) {
    case 'contact': say(`音源を探知　方位${C.degrees(event.track.bearing)}`); A.cue('contact'); break;
    case 'torpedo': if (me.dead) break; alertText(`魚雷音！　方位${C.degrees(event.bearing)}`); say(`魚雷音　方位${C.degrees(event.bearing)}`, 'bad'); A.cue('alarm'); buzz(120); break;
    case 'locked': if (me.dead) break; alertText('魚雷に捕捉された　囮を'); A.cue('locked'); buzz([80, 60, 80]); ui.hunted = performance.now(); break;
    case 'evade': gain('魚雷をかわした', RULES.reward.evade); A.cue('gain'); break;
    case 'dummy': alertText('訓練用魚雷が命中'); A.cue('ground'); buzz(200); break;
    case 'pinged': if (me.dead) break; alertText(`探信音を受けた　方位${C.degrees(event.bearing)}`); A.cue('pinged'); break;
    case 'echo': say(`反響あり　${event.track.target.spec.name}　${C.range(flat(me, event.track))}`, 'good'); A.cue('echo'); break;
    case 'ping': if (mine) A.cue('ping'); else if (ally) say(`${sub.name}が探信音を打った`); break;
    case 'fire': if (mine) A.cue(event.torpedo.kind === 'shkval' ? 'shkval' : 'fire'); break;
    case 'decoy': if (mine) { A.cue('decoy'); say('囮を放出'); } break;
    case 'ground': if (mine) { alertText('海底に接触'); A.cue('ground'); } break;
    case 'creak': if (mine) { A.cue('creak'); if (event.strain > 0.3) alertText('船体がきしんでいる　深すぎる'); } break;
    case 'explosion': V.blast(event.x, event.z, event.depth, event.onSub); A.cue(Math.hypot(event.x - me.x, event.z - me.z) < 1600 ? 'boom' : 'far'); break;
    case 'hit':
      if (mine) { alertText(`被雷　${ZONES[event.zone].name}に浸水`, false, 3.5); buzz([200, 60, 300]); } else if (event.owner === me) { gain(`${sub.spec.name}に命中`, RULES.reward.hit); A.cue('gain'); buzz(60); ui.slow = 0.7; if (event.kind === 'shkval') ui.facts.rocket += 1; } else {
        say(`${event.owner.name}の魚雷が${ally ? sub.name : sub.spec.name}に命中`, ally ? 'bad' : 'good');
        const heard = me.tracks.get(sub.id);
        if (!ally && !me.dead && heard && heard.held) gain('探知の支援', RULES.reward.spot);
      }
      break;
    case 'sunk':
      V.burst(sub);
      if (mine) { alertText(event.cause === '航行不能' ? '総員退艦' : `${event.cause}　沈没`, false, 4); A.cue('implode'); ui.over = performance.now() + 3800; } else {
        const how = event.cause === '航行不能' ? '航行不能' : '沈没';
        say(ally ? `味方 ${sub.name}（${sub.spec.name}）${how}` : `敵 ${sub.spec.name} ${how}`, ally ? 'bad' : 'good');
        if (event.killer === me) { ui.facts.prey.push(sub.type); gain(STREAK[Math.min(7, me.stats.sinks)], RULES.reward.sink, true); A.cue(me.stats.sinks > 1 ? 'drop3' : 'drop2'); buzz([60, 40, 160]); ui.slow = 1.2; }
      }
      break;
    case 'implode': V.burst(sub, 260); A.cue('implode'); break;
    case 'end': ui.over = performance.now() + 2600; alertText(event.winner === me.team ? '勝利' : event.winner < 0 ? '引き分け' : '敗北', event.winner === me.team, 3); A.cue(event.winner === me.team ? 'win' : 'lose'); break;
    default:
  }
}

function showDeath() {
  dialog(`<h2 class="result">${me.cause === '航行不能' ? '総員退艦' : '沈没'}</h2><p>${{ 圧壊: '圧壊深度をこえ、船体が水圧に耐えきれなくなった。', 浸水: '入った水が予備浮力をこえ、浮いていられなくなった。', 航行不能: '重い浸水で潜れなくなり、乗員は海面で脱出した。' }[me.cause]}${me.hitBy ? `　攻撃したのは${me.hitBy.spec.name}。` : ''}</p>
    <div class="row"><button type="button" data-id="watch">戦いを見届ける</button><button type="button" class="main" data-id="skip">結果へ進む</button></div>`, { onPress: ({ id }) => {
    closeDialog();
    if (id === 'skip') ui.rush = true;
    else { const mate = battle.subs.find((sub) => sub.team === me.team && !sub.dead); if (mate) { view.subject = mate; view.jump = true; } say('ほかの味方の艦に視点を移した'); }
  } });
}

function finish() {
  const { result } = battle;
  const book = collection(save);
  const rate = stagePay(ui.stage) * (1 + book.bonus / 100);
  const pay = reward(battle, me, rate);
  const won = result.winner === me.team;
  const change = afterBattle(save, ui.type, pay.total, { ...ui.facts, won, stage: ui.stage, alive: !me.dead, sinks: me.stats.sinks, hits: me.stats.hits, evades: me.stats.evades, spots: me.stats.spot, zone: me.stats.zone, struck: me.stats.struck });
  store();
  A.hush();
  stayAwake(false);
  const table = (team) => `<table class="crew"><tr><th>${team ? '敵' : '味方'}</th><th>発射</th><th>命中</th><th>撃沈</th></tr>${battle.subs.filter((sub) => sub.team === team).map((sub) => `<tr class="${sub.dead ? 'gone' : ''} ${sub === me ? 'you' : ''}"><td>${sub === me ? 'あなた' : sub.name}　${sub.spec.name}${sub.dead ? `（${sub.cause}）` : ''}</td><td>${sub.stats.fired}</td><td>${sub.stats.hits}</td><td>${sub.stats.sinks}</td></tr>`).join('')}</table>`;
  showResult(save, { title: won ? '勝利' : result.winner < 0 ? '引き分け' : '敗北', tone: won ? 'win' : 'lose', why: result.why, lines: pay.lines, total: pay.total, rate, bonus: book.bonus, stage: ui.stage, id: ui.type, change, crew: table(0) + table(1) }, { again: () => launch(), home });
}

// 艦を失ったあと、残りの戦いを画面に映さず計算だけで終わらせる
function rush() {
  const until = performance.now() + 30;
  while (!battle.result && performance.now() < until) {
    for (const sub of battle.subs) if (!sub.dead) think(battle, sub, 0.25, ui.stage);
    step(battle, 0.25);
    battle.events.length = 0;
  }
  if (battle.result) { ui.rush = false; ui.over = false; ui.done = true; finish(); }
}

function pause() {
  if (mode !== 'battle' || paused || isOpen() || ui.done) return;
  paused = true;
  A.rest(true);
  const back = () => { paused = false; A.rest(false); };
  dialog(`<h2>中断中</h2><p>深度${Math.round(me.depth)}m、経過 ${Math.floor(battle.time / 60)}分。</p><div class="row"><button type="button" data-id="setup">設定と手引き</button><button type="button" data-id="quit">${drill ? '訓練' : '戦い'}をやめる</button><button type="button" class="main" data-id="go">続ける</button></div>`, { onClose: back, onPress: ({ id }) => {
    if (id === 'go') closeDialog();
    if (id === 'setup') showSetup(() => { paused = false; pause(); });
    if (id === 'quit') { closeDialog(); home(); }
  } });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else if (mode === 'battle') stayAwake(true); });

// ─────────────────────────────── 操艦

const early = () => Boolean(drill && drill.state.at < drill.count - 2);   // 訓練で、まだ副長を紹介していない
const STANCES = { advance: ['進撃', '敵を追う'], wait: ['待機', '静かに聞く'], leave: ['離脱', '遠ざかる'] };
function setAuto(value) {
  ui.auto = value;
  if (value) { ui.autoSeen = true; me.silent = false; me.ai.think = 0; } else { ui.waypoint = null; me.course = me.heading; me.helm = 0; }
  $('panel').classList.toggle('auto', value);
  $('stances').innerHTML = Object.entries(STANCES).map(([id, [name, text]]) => `<button type="button" data-stance="${id}" aria-pressed="${ui.stance === id}">${name}<small>${text}</small></button>`).join('');
}
function takeOver() { if (ui.auto) { const point = ui.waypoint; setAuto(false); ui.waypoint = point; say('艦長が操艦を引き取った'); } }
$('stances').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || !me) return;
  A.wake(); A.cue('tap');
  ui.stance = button.dataset.stance;
  ui.stanceSeen = true;
  ui.waypoint = null;
  me.ai.leg = null;
  if (early()) return;
  setAuto(true);
});


const notch = () => { let best = 0; TELEGRAPH.forEach((one, i) => { if (Math.abs(one.v - me.order) < Math.abs(TELEGRAPH[best].v - me.order)) best = i; }); return best; };
function drawThrottle() {
  const now = notch();
  const quiet = cavitationSpeed(me);
  $('throttle').innerHTML = TELEGRAPH.map((one, i) => `<span class="${i === now ? 'on' : ''} ${Math.abs(one.v) * maxSpeed(me) > quiet ? 'loud' : ''}">${one.name}</span>`).join('');
  $('throttle').setAttribute('aria-valuetext', TELEGRAPH[now].name);
}
function order(i) {
  const next = clamp(i, 0, TELEGRAPH.length - 1);
  if (me.dead || next === notch()) return;
  takeOver();
  me.order = TELEGRAPH[next].v;
  if (me.silent && me.order > 0.3) setSilent(false);
  drawThrottle();
  A.cue('tap');
}
function slider(element, move, end) {
  let id = null;
  const at = (event) => { const box = element.getBoundingClientRect(); move(clamp((event.clientX - box.left) / box.width, 0, 1), clamp((event.clientY - box.top) / box.height, 0, 1)); };
  element.addEventListener('pointerdown', (event) => { A.wake(); if (!me || me.dead || id !== null) return; id = event.pointerId; element.setPointerCapture(id); at(event); });
  element.addEventListener('pointermove', (event) => { if (event.pointerId === id && me && !me.dead) at(event); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, (event) => { if (event.pointerId === id) { id = null; if (end && me) end(); } });
}
slider($('throttle'), (x, y) => order(Math.min(6, Math.floor((1 - y) * 7))));
const deepest = () => me.spec.test * 1.3;
slider($('diver'), (x, y) => { takeOver(); me.orderDepth = clamp(Math.round((y * deepest()) / 5) * 5, 15, me.spec.crush); if (me.blow && me.orderDepth > 30) me.blow = false; });
slider($('helm'), (x) => { const v = clamp((x - 0.5) * 2.4, -1, 1); ui.helmPad = Math.abs(v) < 0.08 ? 0 : v; ui.waypoint = null; }, () => { ui.helmPad = null; });

function setSilent(value) {
  if (value) takeOver();
  me.silent = value;
  $('btn-silent').setAttribute('aria-pressed', value);
  if (value && me.order > 0.3) { me.order = TELEGRAPH[3].v; }
  drawThrottle();
}
function nextTarget() {
  // 見ている向きに近い順に、次の標的へ
  const list = [...me.tracks.values()].sort((a, b) => wrap(a.bearing - view.bearing) - wrap(b.bearing - view.bearing));
  if (!list.length) return;
  const i = list.findIndex((track) => track.id === ui.target);
  ui.target = list[(i + 1) % list.length].id;
}
const weapons = () => (me.spec.shkval ? ['fast', 'quiet', 'shkval'] : ['fast', 'quiet']);
function shoot() {
  if (me.dead || battle.result) return;
  const track = me.tracks.get(ui.target);
  if (!readyTubes(me)) { say('装填中'); return; }
  if (ui.weapon === 'shkval' && !me.shkval) { say('シクヴァルを撃ちつくした'); return; }
  if (me.surfaced) { say('海面では撃てない'); return; }
  const torpedo = fire(battle, me, ui.weapon, track, view.bearing);
  if (!torpedo) { say('発射管室が使えない', 'bad'); return; }
  say(track ? `${TORPEDOES[ui.weapon].name}発射　${C.nameOf(track)}へ` : `${TORPEDOES[ui.weapon].name}発射　方位${C.degrees(view.bearing)}`);
}
function blow() {
  if (me.dead || me.blow) { if (me.blow && me.water < waterLimit(me) * RULES.autoTrim) { me.blow = false; me.orderDepth = 60; say('潜航する'); } return; }
  if (me.air <= 0) { say('高圧空気が残っていない', 'bad'); return; }
  takeOver();
  me.air -= 1;
  me.blow = true;
  setSilent(false);
  buzz(80);
  say('メインタンク・ブロー');
  A.cue('blow');
}
const actions = {
  auto: () => { if (!early()) setAuto(!ui.auto); },
  fire: shoot,
  target: nextTarget,
  weapon: () => { const list = weapons(); ui.weapon = list[(list.indexOf(ui.weapon) + 1) % list.length]; },
  ping: () => { if (!me.dead && !ping(battle, me)) say('まだ探信できない'); },
  decoy: () => { if (!me.dead) dropDecoy(battle, me); },
  silent: () => { if (!me.dead) setSilent(!me.silent); },
  blow,
  menu: pause,
  rate: () => { save.rate = { 2: 4, 4: 8, 8: 2 }[save.rate] || 4; $('btn-rate').textContent = `×${save.rate}`; store(); },
  chart: () => showChart(true),
  close: () => showChart(false),
  zoom: () => { ui.near = !ui.near; $('btn-zoom').textContent = ui.near ? '海域の全体' : '自艦のまわり'; },
  cam: () => { if (view.subject === me || view.subject.spec.vmax) { const mine = battle.torpedoes.filter((one) => one.owner === me); if (mine.length) { ui.camera = view.subject; view.subject = mine[mine.length - 1]; view.keep = view.far; view.far = 45; } } else backToBoat(); },
};
for (const name of Object.keys(actions)) $(`btn-${name}`).addEventListener('click', () => { if (mode !== 'battle') return; A.wake(); if (name !== 'fire') A.cue('tap'); actions[name](); });
function backToBoat() { view.subject = ui.camera || me; view.far = view.keep || view.far; ui.camera = null; view.jump = true; }

// ─────────────────────────────── 見回す・標的を押す

const touches = new Map();
let dragged = 0;
let pinch = 0;
const stage = $('stage');
stage.addEventListener('pointerdown', (event) => { A.wake(); stage.setPointerCapture(event.pointerId); touches.set(event.pointerId, { x: event.clientX, y: event.clientY }); if (touches.size === 1) dragged = 0; pinch = 0; });
stage.addEventListener('pointermove', (event) => {
  const old = touches.get(event.pointerId);
  if (!old) return;
  const dx = event.clientX - old.x;
  const dy = event.clientY - old.y;
  touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (touches.size === 2) {
    const [a, b] = [...touches.values()];
    const wide = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) zoom(pinch / wide);
    pinch = wide;
    dragged = 99;
    return;
  }
  dragged += Math.abs(dx) + Math.abs(dy);
  if (mode === 'dock') V.turnDock(-dx * 0.008, dy * 0.006);
  else if (mode === 'battle') { if (drill) drill.looked(Math.abs(dx) + Math.abs(dy)); view.offset = wrap(view.offset + dx * 0.0055); view.pitch = clamp(view.pitch + dy * 0.0045, -0.7, 1.35); }
});
for (const type of ['pointerup', 'pointercancel']) stage.addEventListener(type, (event) => {
  if (!touches.delete(event.pointerId) || mode !== 'battle') return;
  if (type === 'pointerup' && dragged < 9) { const mark = C.markAt(event.clientX, event.clientY); if (mark) { ui.target = ui.target === mark.track.id ? null : mark.track.id; ui.free = ui.target === null; A.cue('tap'); } }
});
function zoom(k) { if (mode === 'battle') view.far = clamp(view.far * k, view.subject.spec.length ? view.subject.spec.length * 0.7 : 14, 900); }
stage.addEventListener('wheel', (event) => { event.preventDefault(); zoom(Math.exp(event.deltaY * 0.001)); }, { passive: false });
stage.addEventListener('contextmenu', (event) => event.preventDefault());

const held = new Set();
window.addEventListener('keydown', (event) => {
  if (mode !== 'battle' || event.ctrlKey || event.metaKey || event.altKey) return;
  if (isOpen()) return;
  const { code } = event;
  if (code === 'Escape') { if (ui.chart) showChart(false); else pause(); return; }
  held.add(code);
  const run = { KeyW: () => order(notch() + 1), ArrowUp: () => order(notch() + 1), KeyS: () => order(notch() - 1), ArrowDown: () => order(notch() - 1), Space: shoot, KeyT: nextTarget, KeyG: actions.ping, KeyC: actions.decoy, KeyV: actions.silent, KeyB: blow, KeyM: () => showChart(!ui.chart), KeyX: actions.rate, KeyP: pause, KeyH: actions.auto, Digit1: () => { ui.weapon = 'fast'; }, Digit2: () => { ui.weapon = 'quiet'; }, Digit3: () => { if (me.spec.shkval) ui.weapon = 'shkval'; } }[code];
  if (run) { event.preventDefault(); if (!event.repeat) run(); }
  if (['ArrowLeft', 'ArrowRight'].includes(code)) event.preventDefault();
});
window.addEventListener('keyup', (event) => { held.delete(event.code); if (event.code === 'Space' && mode === 'battle' && !isOpen()) event.preventDefault(); });
window.addEventListener('blur', () => held.clear());

function steer(dt) {
  if (me.dead) return;
  const left = held.has('KeyA') || held.has('ArrowLeft');
  const right = held.has('KeyD') || held.has('ArrowRight');
  const helm = ui.helmPad !== null ? ui.helmPad : (right ? 1 : 0) - (left ? 1 : 0);
  const hands = ui.helmPad !== null || left || right;
  if (hands || held.has('KeyF') || held.has('KeyR')) takeOver();
  if (ui.auto) return;
  if (hands) { me.course = null; me.helm = helm; ui.waypoint = null; ui.hands = true; } else if (ui.hands) { ui.hands = false; me.helm = 0; me.course = wrap(me.heading + me.yaw * 8); }   // 手を放したら、その針路を保つ
  if (ui.waypoint) { if (flat(me, ui.waypoint) < 160) { ui.waypoint = null; me.course = me.heading; say('指示した地点に着いた'); } else me.course = bearingTo(me, ui.waypoint); }
  const dive = (held.has('KeyF') ? 1 : 0) - (held.has('KeyR') ? 1 : 0);
  if (dive) { ui.dive = (ui.dive || me.orderDepth) + dive * 70 * dt; me.orderDepth = clamp(Math.round(ui.dive / 5) * 5, 15, deepest()); if (me.blow && me.orderDepth > 30 && dive > 0) me.blow = false; } else ui.dive = 0;
}

// ─────────────────────────────── 海図

let chartAt = null;
function showChart(open) { ui.chart = open; $('chart').hidden = !open; if (open) $('btn-close').focus({ preventScroll: true }); }
$('map').addEventListener('click', (event) => {
  if (!chartAt || !me || me.dead) return;
  const box = $('map').getBoundingClientRect();
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  const near = [...me.tracks.values()].map((track) => { const p = chartAt.screen(track); return { track, far: Math.hypot(p.x - x, p.y - y) }; }).sort((a, b) => a.far - b.far)[0];
  A.cue('tap');
  if (near && near.far < 24) { ui.target = near.track.id; return; }
  const sea = chartAt.sea(x, y);
  ui.waypoint = { x: clamp(sea.x, -RULES.half, RULES.half), z: clamp(sea.z, -RULES.half, RULES.half) };
  if (ui.auto) me.ai.think = 0;
});

// ─────────────────────────────── 計器

const put = (id, html) => { const element = $(id); if (element.dataset.now !== html) { element.dataset.now = html; element.innerHTML = html; } };
function gauges() {
  const track = me.tracks.get(ui.target);
  put('clock', `${String(Math.floor(battle.time / 60)).padStart(2, '0')}:${String(Math.floor(battle.time % 60)).padStart(2, '0')}`);
  for (const team of [0, 1]) put(`boats-${team}`, battle.subs.filter((sub) => sub.team === team).sort((a, b) => (team ? a.dead - b.dead : b.dead - a.dead)).map((sub) => `<i class="${sub.dead ? 'gone' : ''}"></i>`).join(''));
  battle.zone.points.forEach((points, team) => { $('hold').children[team].style.backgroundSize = `${points}% 100%, 100% 100%`; });

  if (me.depth > me.spec.test) ui.facts.deep = true;
  const quiet = cavitationSpeed(me);
  put('r-speed', `<span class="${me.cavitating ? 'loud' : ''}">${Math.abs(me.speed).toFixed(1)}</span> <small>kn</small>`);
  put('r-course', `${C.degrees(me.heading)}<small>°</small>`);
  const under = me.floorAhead - me.depth;
  put('r-depth', `<span class="${me.depth > me.spec.test ? 'bad' : ''}">${Math.round(me.depth)}</span> <small>m</small>`);
  const loud = me.noise - 95;
  put('r-noise', `<span class="${loud > 24 ? 'bad' : loud > 14 ? 'loud' : ''}">${Math.round(me.noise)}</span> <small>dB</small>`);
  if (me.spec.battery) put('r-power', `<span class="${me.battery < 0.25 ? 'bad' : ''}">${Math.round(me.battery * 100)}</span> <small>%</small>`);

  const limit = waterLimit(me);
  let state = '';
  if (me.dead) state = me.cause;
  else if (me.surfaced && me.stranded > 0) state = `潜れない　退艦まで${Math.ceil((RULES.strandTime - me.stranded) / save.rate)}秒`;
  else if (me.net > 0) state = '浸水で沈みつつある';
  else if (me.zones.some((zone) => zone.breach > 0.003)) state = '浸水中';
  else if (me.depth > me.spec.test) state = '試験深度をこえている';
  else if (under < 45 && me.speed > 3) state = '海底が近い';
  else if (me.snorkel) state = '充電中（音が大きい）';
  else if (me.cavitating) state = `泡が出ている　${Math.floor(quiet)}knまで落とす`;
  else if (health(me, 'control') < 0.6) state = '発令所の損傷で耳が鈍い';
  put('state', state);

  const scale = 100 / deepest();
  const layer = $('diver').querySelector('.layer');
  layer.style.top = `${battle.ocean.map.layer * scale}%`;
  $('diver').querySelector('.floor').style.height = `${clamp(100 - battle.ocean.floor(me.x, me.z) * scale, 0, 100)}%`;
  $('diver').querySelector('.test').style.height = `${100 - me.spec.test * scale}%`;
  $('diver').querySelector('.now').style.top = `${clamp(me.depth * scale, 0, 100)}%`;
  const want = clamp((me.blow ? 0 : me.orderDepth) * scale, 4, 96);
  $('diver').querySelector('.want').style.top = `${want}%`;
  $('diver').querySelector('b').style.top = `${want}%`;
  $('diver').querySelector('b').textContent = me.blow ? '浮上' : Math.round(me.orderDepth);
  $('helm').querySelector('i').style.left = `calc(${50 + me.rudder * 36}% - 17px)`;

  const ready = readyTubes(me);
  const loading = me.tubes.find((tube) => !tube.ready);
  put('btn-weapon', `${TORPEDOES[ui.weapon].name}<small>${ui.weapon === 'shkval' ? `残り ${me.shkval}` : `${TORPEDOES[ui.weapon].speed}kn 残り ${me.stock + ready}`}</small>`);
  put('btn-target', track ? `${C.nameOf(track)}<small>照準 ${Math.round(track.q * 100)}%</small>` : `標的なし<small>${me.tracks.size ? '押して選ぶ' : '視線へ撃つ'}</small>`);
  $('btn-fire').classList.toggle('hot', Boolean(track && track.q > 0.6 && ready && flat(me, track) < 5500 && !me.dead));
  $('btn-decoy').classList.toggle('hot', Boolean(!me.dead && ui.hunted && performance.now() - ui.hunted < 5000));
  put('btn-auto', `副長<small>${ui.auto ? 'まかせている' : 'まかせる'}</small>`);
  $('btn-auto').setAttribute('aria-pressed', ui.auto);
  $('btn-auto').disabled = early();
  put('btn-fire', `発射<small>${ready}/${me.spec.tubes}門${loading && me.stock ? (me.silent ? '　装填停止' : `　次弾${Math.round(loading.left * 100)}%`) : ''}</small>`);
  $('btn-fire').classList.toggle('unsure', !track || track.q < 0.5);
  $('btn-fire').disabled = me.dead || !ready;
  const wait = RULES.pingWait - (battle.time - me.pingAt);
  put('btn-ping', `探信<small>${wait > 0 ? `${Math.ceil(wait / save.rate)}秒` : '使える'}</small>`);
  $('btn-ping').disabled = me.dead || wait > 0;
  put('btn-decoy', `囮<small>残り ${me.decoys}</small>`);
  $('btn-decoy').disabled = me.dead || !me.decoys;
  put('btn-silent', `無音<small>${me.silent ? '解除' : '5kn以下'}</small>`);
  $('btn-silent').setAttribute('aria-pressed', me.silent);
  put('btn-blow', me.blow ? `潜航<small>${me.water > limit * RULES.autoTrim ? '重すぎる' : '戻る'}</small>` : `浮上<small>空気 ${me.air}</small>`);
  $('btn-blow').classList.toggle('urgent', !me.blow && me.net > 0);
  $('btn-cam').hidden = !(view.subject !== me && !view.subject.tubes) && !battle.torpedoes.some((one) => one.owner === me);
  put('btn-cam', view.subject.tubes ? '魚雷を見る' : '艦へ戻る');
}

// ─────────────────────────────── 毎コマの進行

function advance(dt) {
  ui.slow = Math.max(0, ui.slow - dt);
  const rate = drill ? drill.state.rate : save.rate;
  const sdt = dt * rate * (ui.slow > 0 ? 0.22 : 1);   // 命中の瞬間は、時間の流れをゆるめて見せる
  steer(dt);
  let left = sdt;
  while (left > 0.0001) {
    const now = Math.min(0.2, left);
    left -= now;
    if (!drill) for (const sub of battle.subs) if (sub !== me && !sub.dead) think(battle, sub, now, ui.stage);
    if (ui.auto && !me.dead) {
      if (ui.waypoint && flat(me, ui.waypoint) < 200) { ui.waypoint = null; say('指示した地点に着いた'); }
      assist(battle, me, now, ui.waypoint ? 'goto' : ui.stance, ui.waypoint || me.tracks.get(ui.target));
    }
    step(battle, now);
  }
  for (const event of battle.events) report(event);
  battle.events.length = 0;
  // 標的が消えたら、いちばん確かな目標へ自動で移す（自分で外したときは移さない）
  if (!me.tracks.has(ui.target)) {
    ui.target = null;
    if (!ui.free) { const best = [...me.tracks.values()].sort((a, b) => b.q - a.q)[0]; if (best) ui.target = best.id; }
    if (!me.tracks.size) ui.free = false;
  }
  return sdt;
}

function frame(dt) {
  if (mode === 'loading') return;
  if (mode === 'dock') { V.drawDock(dt, innerWidth < innerHeight ? D.dockShift() : 0.2); return; }
  if (ui.done) return;
  if (ui.rush) { alertText('戦いの続きを計算している', true, 1); rush(); return; }
  const stopped = paused || (isOpen() && !me.dead);   // 沈んだあとは、窓を開いていても戦いは進む
  const sdt = stopped ? 0 : advance(dt);
  if (!view.subject.tubes && !battle.torpedoes.includes(view.subject)) backToBoat();
  if (drill && !stopped && drill.state.update(dt, coach, () => { A.cue('gain'); buzz(30); })) { endDrill(true); return; }
  view.bearing = wrap(view.subject.heading + view.offset);
  const blink = performance.now() % 400 < 200;
  const target = me.tracks.get(ui.target);
  if (!ui.chart) {
    V.drawBattle(view, me, dt, sdt);
    C.drawMarks($('marks'), battle, me, target, blink, TORPEDOES[ui.weapon].speed);
  }
  let near = 0;
  for (const { torpedo } of me.threats.values()) near = Math.max(near, 1 - flat(me, torpedo) / 3500);
  A.hearSea(me, target, me.dead ? 0 : near, dt);

  // 細かく描き直さなくてよいものは、間をあけて描く
  ui.fallClock += dt;
  if (ui.fallClock > 0.2) { ui.fallClock = 0; C.feedFall(battle, me); }
  ui.slowClock += dt;
  if (ui.slowClock > 0.09) {
    ui.slowClock = 0;
    gauges();
    C.drawDamage($('damage'), me);
    C.drawCompass($('compass'), battle, me, view.bearing, target, blink);
    const options = { target: ui.target, waypoint: ui.waypoint, blink, towed: towedReady(me), view: view.bearing };
    if (ui.chart) {
      chartAt = C.drawChart($('map'), battle, me, { ...options, near: ui.near });
      C.drawFall($('fall'), me, target);
      put('chart-info', `針路${C.degrees(me.heading)}　${Math.abs(me.speed).toFixed(0)}kn　深度${Math.round(me.depth)}m${me.spec.towed ? `<br>曳航ソナー ${towedReady(me) ? '使用中' : me.speed >= 13 ? '速すぎて使えない' : '直進すると使える'}` : ''}`);
    } else C.drawChart($('mini'), battle, me, { ...options, small: true });
    ui.throttleClock = (ui.throttleClock || 0) + 1;
    if (ui.throttleClock % 12 === 0) drawThrottle();
  }
  if (!$('alert').hidden && performance.now() > ui.alertUntil) $('alert').hidden = true;
  if (ui.over && performance.now() > ui.over && !isOpen()) {
    ui.over = false;
    if (ui.chart) showChart(false);
    if (battle.result) { ui.done = true; finish(); } else if (me.dead) showDeath();
  }
}

let last = performance.now();
let slow = 0;
let count = 0;
let sick = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const real = now - last;
  last = now;
  try { frame(clamp(real / 1000, 0.001, 0.06)); } catch (error) {
    // 1コマの失敗でゲーム全体を止めない
    if (sick < 5) console.error(error);
    sick += 1;
  }
  if (real < 500) { slow += real; count += 1; }
  if (count >= 90) { if (slow / count > 30) V.lowerQuality(); slow = 0; count = 0; }
}

try {
  D.initDock({ save, store, onSortie: () => launch(), onDrill: () => launch({ drill: true }), onGuide: () => showGuide(D.draw), onSetup: () => showSetup(D.draw) });
  V.initView(stage, lightly());
  D.enterDock();
  requestAnimationFrame(loop);
} catch (error) {
  console.error(error);
  $('dock-body').innerHTML = '<p class="loading">3Dを描けませんでした。ブラウザの設定で WebGL を使えるようにするか、別のブラウザで開いてください。</p>';
}

// 指2本で画面そのものが拡大されるのを防ぐ（iPhone）
document.addEventListener('gesturestart', (event) => event.preventDefault());
stage.addEventListener('webglcontextrestored', () => location.reload());

// 確認用：アドレスの最後に #test を付けると、コンソールから触れる
if (location.hash === '#test') window.submarine = { get battle() { return battle; }, get me() { return me; }, get ui() { return ui; }, get drill() { return drill; }, get mode() { return mode; }, save, view, sortie, launch, home, advance, frame, store, V, D };
