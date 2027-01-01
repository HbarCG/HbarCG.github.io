// 無音潜航：全体の進行・戦いの操作・保存。母港は dock.js、結果と箱は rewards.js、訓練は tutorial.js。
import { SUBS, TIERS, TORPEDOES, ZONES, MAPS, MAP_ORDER, TELEGRAPH, RULES, STAGE_TIERS, stagePay } from './data.js';
import { createBattle, step, fire, ping, dropDecoy, reward, readyTubes, maxSpeed, cavitationSpeed, towedReady, bearingTo, flat, wrap, clamp, health, waterLimit, groundIn, launchMissile, missileBar, rocketBar, antishipBar, launchAntiship, watchers, broken, mendable, mendTime } from './engine.js';
import { think, assist } from './ai.js';
import { thinkShip } from './shipai.js';
import { beginMission, missionOf } from './mission.js';
import { MODES, beginMode, backIn } from './modes.js';
import { surfaceBlast, shipHigh } from './surface.js';
import * as H from './help.js';
import { makeRosters } from './roster.js';
import { readSave, freshSave, boatOf, boatMods, corpsMods, settleStage, afterBattle, collection, newMedals } from './growth.js';
import { $, dialog, closeDialog, isOpen, buzz } from './dialog.js';
import { showResult, setStore, openNext } from './rewards.js';
import { DRILL, makeDrill } from './tutorial.js';
import * as N from './net.js';
import { art, prepare } from './gallery.js';
import { icon, HAND } from './icons.js';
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

const card = (picture, title, text) => `<div class="lesson">${picture}<div><b>${title}</b><p>${text}</p></div></div>`;
function showGuide(then) {
  dialog(`<div class="lessons">
    ${card(icon('info', 'large'), '印がわからない', '触れると説明が出る。ボタンは、押しつづけると説明が出る。')}
    ${card(icon('ear', 'large'), '聞く', '遅いほど、よく聞こえる。真後ろは聞こえない。')}
    ${card(icon('noise', 'large'), '聞かれない', '泡を出さない速さで。点線（水温の境目）の下へ。')}
    ${card(art('torpedo:fast'), '撃つ', '輪が半分をこえたら。撃ったら動く。')}
    ${card(icon('ping', 'large'), '探信', '相手の位置がわかる。自分の位置も知られる。')}
    ${card(art('gear:decoy'), 'よける', '囮を落として、横へ、境目の反対側へ。')}
    ${card(icon('pump', 'large'), '沈む', '帯が白い印をこえたら浮上。故障は、艦の図に触れて直す。')}
    ${card(icon('zone', 'large'), '勝つ', '全滅させるか、中央の海域を取る。')}</div>
    <details><summary>キーボード</summary><dl class="keys"><dt>W S</dt><dd>速力</dd><dt>A D</dt><dd>舵</dd><dt>R F</dt><dd>浅く・深く</dd><dt>スペース</dt><dd>発射</dd><dt>T / 1 2 3</dt><dd>標的 / 魚雷の種類</dd><dt>G C V B</dt><dd>探信・囮・無音・浮上</dd><dt>H M X P</dt><dd>副長・海図・時間の速さ・中断</dd><dt>マウス</dt><dd>ドラッグで見回す、ホイールで近づく</dd></dl></details>
    <details><summary>本物とのちがい</summary><p>艦の大きさと速力は公表値、静かさやソナーの力は推定値。音の伝わり方・浸水・浮力は実際の式を簡単にして計算している。遊びやすさのため、時間は4倍で進み、海の中は実際（数十m）より遠くまで見え、魚雷は味方には当たらない。装備と強化の効きめは、遊びのための作りもの。</p></details>
    <div class="row"><button type="button" class="main" data-id="close">閉じる</button></div>`, { onClose: then, onPress: ({ id }) => { if (id === 'close') closeDialog(); } });
  $('dialog').firstElementChild.scrollTop = 0;
}

function showSetup(then) {
  const full = document.documentElement.requestFullscreen;
  const row = (id, mark, name, on) => `<button type="button" data-id="${id}" data-help="set:${id}" aria-pressed="${on}">${icon(mark, 'large')}${name}<i class="switch"></i></button>`;
  dialog(`<div class="switches">${row('sound', 'sound', '音', A.isOn())}${row('helper', 'wheel', '副長にまかせて始める', helped())}${row('light', 'battery', '軽い描画', lightly())}${full ? row('full', 'screen', '全画面', Boolean(document.fullscreenElement)) : ''}</div>
    ${mode === 'dock' ? `<button type="button" class="erase" data-id="fresh" data-help="set:fresh">${icon('undo')}はじめから</button>` : ''}${full ? '' : '<p class="note">iPhoneの全画面は、共有ボタン →「ホーム画面に追加」。</p>'}<div class="row"><button type="button" data-id="guide">${icon('info')}手引き</button><button type="button" class="main" data-id="close">閉じる</button></div>`, {
    onClose: then,
    onPress: async ({ id }) => {
      if (id === 'close') { closeDialog(); return; }
      if (id === 'guide') { showGuide(then); return; }
      if (id === 'fresh') { askFresh(then); return; }
      if (id === 'sound') { A.setOn(!A.isOn()); A.cue('bell'); }
      if (id === 'helper') save.helper = !helped();
      if (id === 'light') { save.light = !lightly(); V.setLight(save.light); }
      if (id === 'full') { try { save.full = !document.fullscreenElement; if (save.full) await document.documentElement.requestFullscreen(); else await document.exitFullscreen(); } catch { /* 許されない場面 */ } }
      store();
      showSetup(then);
    },
  });
}

// 記録を消して、最初の1隻から。取り返しがつかないので、消えるものを見せてたしかめる
function askFresh(then) {
  const old = { light: save.light, helper: save.helper, full: save.full };
  dialog(`<div class="about"><h2>はじめから</h2><p>いまの記録はすべて消えて、<br>元には戻せません。</p>
      <p class="tally"><span>${icon('sub')}<b>${save.owned.length}</b>隻</span><span>${icon('gear')}<b>${save.items.length}</b>個</span><span>${icon('flag')}<b>${save.count.wins}</b>勝</span><span>${icon('star', 'gold')}<b>${save.merit}</b></span></p></div>
    <div class="row"><button type="button" class="main" data-id="no">やめる</button><button type="button" class="danger" data-id="fresh" data-help="set:fresh">消してはじめる</button></div>`, {
    onPress: ({ id }) => {
      if (id !== 'fresh') { showSetup(then); return; }
      for (const key of Object.keys(save)) delete save[key];
      Object.assign(save, freshSave(old));
      store();
      location.reload();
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
  const { duel } = options;   // 通信対戦：サーバーの戦いの写し（mirror.js）
  const mission = options.story ? missionOf(options.story) : null;   // 物語の作戦
  const type = duel ? duel.me.type : options.drill ? 'kilo' : options.boat || save.pick;
  const boat = boatOf(save, type);
  if (!options.drill && !mission && !duel) settleStage(save);   // 敵の強さを、必ずこの艦が出られるところに合わせる
  const mapId = options.drill ? DRILL.mapId : mission ? mission.map : options.map || (save.map === 'any' ? MAP_ORDER[Math.floor(Math.random() * MAP_ORDER.length)] : save.map);
  battle = duel ? duel.battle : createBattle({
    mapId, drill: Boolean(options.drill), stage: options.drill ? 1 : mission ? mission.stage : save.stage,
    seed: options.drill ? DRILL.seed : mission ? mission.seed : options.seed || Math.floor(Math.random() * 1e9),
    rosters: options.drill ? DRILL.rosters : mission ? [[type], []] : makeRosters(type, Math.random, STAGE_TIERS[save.stage - 1], save.many),
    player: { mods: options.drill ? DRILL.mods : boatMods(save, type), ally: options.drill ? {} : corpsMods(save, 0.5), paint: boat.paint, kills: boat.kills },
  });
  if (mission) {
    battle.rand = Math.random;
    beginMission(battle, mission);
    if (!save.story[mission.id]) battle.pay = Math.round(mission.pay * RULES.first);
  }
  if (!mission && !duel && !options.drill) beginMode(battle, options.mode || save.mode);
  [me] = battle.subs;
  ui = { type, weapon: 'fast', target: null, waypoint: null, chart: false, near: false, helmPad: null, fallClock: 0, slowClock: 0, alertUntil: 0, camera: null, over: false, stage: mission ? mission.stage : save.stage, story: mission, duel: Boolean(duel), scope: false, wantScope: false, aim: 0, tight: false, cut: null, rush: false, auto: false, stance: 'advance', slow: 0, facts: { prey: [], rocket: 0, deep: false } };
  V.endOffset();
  V.startBattle(battle);
  C.drawSheet(battle.ocean, lightly());
  C.clearFall();
  prepare([...new Set(battle.subs.map((sub) => `side:${sub.type}`))].concat(weapons().map((id) => `torpedo:${id}`), 'gear:decoy', ...(mission ? [`base:${mission.base ? mission.base.kind : 'mine'}`, 'torpedo:missile'] : [])));
  Object.assign(view, { offset: 0.35, pitch: 0.2, far: 60 + me.spec.length * 1.15, subject: me, jump: true });
  mode = 'battle';
  paused = false;
  held.clear();
  $('dock').hidden = true;
  $('hud').hidden = false;
  $('log').innerHTML = '';
  $('gains').innerHTML = '';
  for (const id of ['alert', 'btn-cam', 'chart', 'coach', 'scope', 'film', 'btn-lens']) $(id).hidden = true;
  $('hud').className = '';
  $('score').hidden = Boolean(mission);
  $('mission').hidden = !mission;
  $('btn-scope').hidden = !battle.sky;
  $('r-power-row').hidden = !me.spec.battery;
  $('btn-rate').textContent = `×${pace()}`;
  $('btn-rate').disabled = Boolean(duel);
  setAuto(!options.drill && helped());
  drawThrottle();
  drill = null;
  if (options.drill) {
    const seen = { battle, me, ui, looked: 0, chartOpen: () => ui.chart };
    const state = makeDrill(seen);
    drill = { state, count: state.count, looked: (n) => { seen.looked += n; } };
  } else if (mission) tellGoal();
  else {
    say(battle.ocean.map.name, '', 'compass');
    if (battle.mode) alertText(MODES[battle.mode.id].name, true, 3, MODES[battle.mode.id].icon);
  }
  H.hintOnce(() => say('長押しで説明', '', 'info'));
  stayAwake(true);
  A.cue('bell');
}

function home() {
  H.closeHelp();
  const story = ui && ui.story;
  mode = 'dock';
  battle = null;
  me = null;
  drill = null;
  A.hush();
  stayAwake(false);
  pointAt(null);
  $('hud').hidden = true;
  $('chart').hidden = true;
  $('dock').hidden = false;
  $('scope').hidden = $('film').hidden = true;
  $('marks').getContext('2d').clearRect(0, 0, 9999, 9999);
  D.enterDock();
  if (story) D.showTab('story');
}

// ─────────────────────────────── 訓練航海の説明

// 指の絵を、触る部品の上に重ねる
function pointAt(hand) {
  const element = $('hand');
  element.hidden = !hand;
  document.querySelectorAll('.focus').forEach((one) => { if (!hand || one.id !== hand[0]) one.classList.remove('focus'); });
  if (!hand) return;
  const [id, move, x, y] = hand;
  const box = $(id).getBoundingClientRect();
  if (!box.width) { element.hidden = true; return; }
  if (id !== 'stage' && id !== 'map') $(id).classList.add('focus');
  element.className = move;
  element.style.transform = `translate(${box.left + box.width * x}px, ${box.top + box.height * y}px)`;
}
let coached = '';
function coach(mark, text, hand, at) {
  const key = `${at}${text}`;
  if (coached !== key) {
    coached = key;
    $('coach').hidden = false;
    $('coach-at').innerHTML = Array.from({ length: drill.count }, (_, i) => `<i class="${i < at ? 'done' : i === at ? 'now' : ''}"></i>`).join('');
    $('coach-at').setAttribute('aria-label', `訓練 ${at + 1} / ${drill.count}`);
    $('coach-text').innerHTML = `${icon(mark, 'large')}<span>${text}</span>`;
  }
  pointAt(hand);
}
function endDrill(finished) {
  drill = null;
  pointAt(null);
  coached = '';
  $('coach').hidden = true;
  const first = !save.trained;
  save.trained = true;
  if (first && finished) { save.boxes.naval += 1; save.merit += 100; }
  newMedals(save);
  store();
  if (!finished) { home(); return; }
  paused = true;
  A.cue('level');
  dialog(`<div class="about"><h2 class="result win">訓練修了</h2>${first ? `${art('crate:naval', 'hero')}<p class="sum">${icon('merit', 'gold large')}<b>100</b></p>` : art('boat:kilo:black', 'hero')}</div><div class="row"><button type="button" data-id="home" aria-label="母港へ">${icon('home', 'large')}</button>${first ? `<button type="button" class="main" data-id="box">${icon('box', 'large')}開ける</button>` : ''}</div>`, { onPress: ({ id }) => { if (id === 'box') openNext(save, () => { closeDialog(); home(); }); else { closeDialog(); home(); } } });
}
$('btn-skip').addEventListener('click', () => { if (drill) endDrill(false); });

// ─────────────────────────────── 知らせ

// 手柄を立てるたびに、得たものを画面の中ほどへ浮かべる
function gain(html, points, big = false) {
  const line = document.createElement('p');
  line.className = big ? 'big' : '';
  line.innerHTML = `${html}${points && !drill ? `<b>+${Math.round(points * stagePay(ui.stage) * (ui.story ? RULES.story : 1))}</b>` : ''}`;
  $('gains').append(line);
  while ($('gains').children.length > 4) $('gains').firstChild.remove();
  setTimeout(() => line.remove(), big ? 2600 : 1900);
}
const STREAK = ['', '撃沈', '2隻撃沈', '3隻撃沈', 'エース', '海の悪夢', '無双', '単艦全滅'];

// 左上の短い知らせ（印と、ひとこと）
function say(text, kind = '', mark = '') {
  const line = document.createElement('li');
  line.className = kind;
  line.innerHTML = `${mark ? icon(mark) : ''}${text}`;
  line.dataset.words = text;
  line.dataset.help = `log:${mark}`;
  $('log').prepend(line);
  while ($('log').children.length > 4) $('log').lastChild.remove();
  setTimeout(() => { line.style.opacity = 0; setTimeout(() => line.remove(), 700); }, 5000);
}
// 中央の警告。bearing を渡すと、いま見ている向きから見た方向を矢印で示す
function alertText(text, calm = false, seconds = 2.6, mark = calm ? '' : 'warn', bearing = null) {
  if (ui.cut && !battle.result) return;   // 映像のあいだは、文字を重ねない
  const arrow = bearing === null ? '' : `<svg class="ic arrow" viewBox="0 0 24 24" style="transform:rotate(${wrap(bearing - view.bearing)}rad)"><path d="M12 21V4M5 11l7-7 7 7"/></svg>`;
  $('alert').innerHTML = `${mark ? icon(mark, 'large') : ''}<span>${text}</span>${arrow}`;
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
    case 'contact': say(`${C.degrees(event.track.bearing)}°`, 'bad', 'ear'); A.cue('contact'); break;
    case 'torpedo': if (me.dead) break; alertText('魚雷', false, 2.6, 'torpedo', event.bearing); A.cue('alarm'); buzz(120); break;
    case 'locked': if (me.dead) break; alertText('囮を', false, 2.6, 'warn'); A.cue('locked'); buzz([80, 60, 80]); ui.hunted = performance.now(); break;
    case 'evade': gain(icon('turn', 'large'), RULES.reward.evade); A.cue('gain'); break;
    case 'dummy': alertText('命中（訓練弾）'); A.cue('ground'); buzz(200); break;
    case 'pinged': if (me.dead) break; if (!event.caught) { say(`${C.degrees(event.bearing)}°`, '', 'ping'); A.cue('pinged'); break; } alertText('見つかった', false, 2.6, 'ping', event.bearing); A.cue('pinged'); break;
    case 'echo': say(`${event.track.target.spec.name} ${C.range(flat(me, event.track))}`, 'good', 'ping'); A.cue('echo'); break;
    case 'ping': if (mine) A.cue('ping'); break;
    case 'fire': if (mine) A.cue({ shkval: 'shkval', rocket: 'launch' }[event.torpedo.kind] || 'fire'); break;
    case 'splash': if (flat(me, event) < 4000) A.cue('splash'); if (battle.sky) surfaceBlast(event.x, event.z, 0, 'charge'); if (event.rocket.owner === me) say('着水', 'good', 'missile'); break;
    case 'decoy': if (mine) { A.cue('decoy'); } break;
    case 'ground': if (mine) { alertText('海底に接触'); A.cue('ground'); buzz(event.knots > 6 ? [120, 60, 200] : 90); } break;
    case 'creak': if (mine) { A.cue('creak'); if (event.strain > 0.3) alertText('深すぎる', false, 2.6, 'depth'); } break;
    case 'explosion': V.blast(event.x, event.z, event.depth, event.onSub); if (battle.sky && event.depth < 60) surfaceBlast(event.x, event.z, 0, event.onSub && event.depth < 16 ? 'torpedo' : 'charge'); A.cue(Math.hypot(event.x - me.x, event.z - me.z) < 1600 ? 'boom' : 'far'); break;
    case 'hit':
      if (mine) { alertText('被雷', false, 3.5, 'warhead'); buzz([200, 60, 300]); } else if (event.owner === me) { gain(`${icon('warhead', 'large')} ${C.fateText(sub)}`, RULES.reward.hit); A.cue('gain'); buzz(60); ui.slow = 0.7; if (sub.ship) watch('ship', sub, 3.2); if (event.kind === 'shkval') ui.facts.rocket += 1; } else {
        const heard = me.tracks.get(sub.id);
        if (!ally && !me.dead && heard && heard.held) gain(icon('ear', 'large'), RULES.reward.spot);
      }
      break;
    case 'sunk':
      V.burst(sub);
      if (mine) { alertText(event.cause === '航行不能' ? '総員退艦' : event.cause, false, 4, 'sunk'); A.cue('implode'); if (!battle.mode) ui.over = performance.now() + 3800; } else {
        say(sub.spec.name, ally ? 'bad' : 'good', 'sunk');
        if (event.killer === me) { ui.facts.prey.push(sub.type); gain(`${art(`side:${sub.type}`, 'foe')}<br>${STREAK[Math.min(7, me.stats.sinks)]}`, RULES.reward.sink, true); A.cue(me.stats.sinks > 1 ? 'drop3' : 'drop2'); buzz([60, 40, 160]); ui.slow = 1.2; if (sub.ship) watch('ship', sub, 4.6); }
      }
      break;
    case 'implode': V.burst(sub, 260); A.cue('implode'); break;
    case 'secured': alertText('目標を沈めた。残りも狙える', true, 3.4, 'flag'); A.cue('level'); buzz([60, 60, 60]); ui.target = null; break;
    case 'step': if (battle.goal && !battle.result) { tellGoal(); A.cue('level'); buzz(60); } break;
    case 'spotted': if (me.dead) break; alertText(`見つかった<small>${seenName(event.by)}</small>`, false, 3, 'wise', C.watchBearing(me, event.by)); A.cue('spotted'); buzz(150); break;
    case 'charge': if (flat(me, event.charge) < 1500) { alertText('爆雷', false, 2.2, 'warhead', bearingTo(me, event.charge)); A.cue('splash'); } break;
    case 'shock': if (mine) { if (event.power > 0.03) alertText(event.power > 0.15 ? '直撃' : '至近弾', false, 2, 'warhead'); buzz([100, 40, 160]); } break;
    case 'mine': say('機雷', 'bad', 'mine'); A.cue('contact'); break;
    case 'shell': surfaceBlast(event.x, event.z, 0, 'charge'); if (me.surfaced) alertText('砲撃', false, 2, 'warhead', bearingTo(me, event.ship)); A.cue('far'); break;
    case 'launch': A.cue('launch'); buzz([60, 40, 200]); break;
    case 'breach': A.cue('launch'); if (!ui.flown && !event.missile.prey) { ui.flown = true; watch('launch', event.missile, 3.6); } break;
    case 'downed': alertText('撃ち落とされた', false, 2.6, 'missile'); surfaceBlast(event.missile.x, event.missile.z, event.missile.y, 'fire'); A.cue('far'); if (ui.cut && ui.cut.thing === event.missile) ui.cut.until = performance.now() + 1500; break;
    case 'homing': if (!ui.flown && event.missile.owner === me) { ui.flown = true; watch('launch', event.missile, 3.6); } break;   // 対艦ミサイルは続けて撃てるよう、船に迫ってから映す
    case 'struck': surfaceBlast(event.missile.x, event.missile.z, 8, 'fire'); A.cue('strike'); buzz([80, 40, 200]); if (ui.cut && ui.cut.thing === event.missile) ui.cut.until = performance.now() + 3000; break;
    case 'missed': say('外れた', 'bad', 'missile'); if (ui.cut && ui.cut.thing === event.missile) ui.cut.until = performance.now() + 600; break;
    case 'strike': surfaceBlast(event.missile.x, event.missile.z, event.base.high + 6, 'fire'); A.cue('strike'); buzz([80, 40, 260]); gain(icon('missile', 'large'), 60, true); if (ui.cut) ui.cut.until = performance.now() + 3000; break;
    case 'photo': $('film').className = 'flash'; $('film').hidden = false; setTimeout(() => { if (!ui || !ui.cut) $('film').hidden = true; }, 700); A.cue('shutter'); buzz(40); ui.leaveScope = performance.now() + 1500; break;
    // 遭遇戦の決まり（modes.js）：点が入った、海域の持ち主が変わった、代わりの艦で戻った
    case 'score': say(`${event.team === me.team ? '味方' : '敵'} +${event.points}`, event.team === me.team ? 'good' : 'bad', 'torpedo'); break;
    case 'area': {
      const { area, was } = event;
      if (area.holder < 0) { if (was === me.team) say(`${area.name}を失った`, 'bad', 'zone'); break; }
      const good = area.holder === me.team;
      say(`${area.name}を${good ? '取った' : '取られた'}`, good ? 'good' : 'bad', 'zone'); A.cue(good ? 'gain' : 'spotted'); break;
    }
    case 'back':
      if (!mine) break;
      Object.assign(ui, { target: null, waypoint: null, broken: [], hunted: 0 }); view.subject = me; view.jump = true; view.offset = 0.35;
      alertText('代わりの艦で復帰', true, 2.4, 'sub'); A.cue('bell'); drawThrottle(); break;
    case 'end':
      ui.over = performance.now() + (ui.cut ? 4200 : 2600);
      if (ui.story) { alertText(event.why, event.winner === me.team, 3, event.winner === me.team ? 'flag' : 'warn'); A.cue(event.winner === me.team ? 'win' : 'lose'); break; }
      alertText(event.winner === me.team ? '勝利' : event.winner < 0 ? '引き分け' : '敗北', event.winner === me.team, 3); A.cue(event.winner === me.team ? 'win' : 'lose'); break;
    default:
  }
}

function showDeath() {
  dialog(`<div class="about"><h2 class="result">${me.cause === '航行不能' ? '総員退艦' : '沈没'}</h2>${art(`boat:${me.type}:${me.paint || 'black'}:0`, 'hero wreck')}<p>${{ 圧壊: '深く潜りすぎた。', 浸水: '浮力を失った。', 航行不能: '浸水で潜れなくなった。' }[me.cause]}</p>${me.hitBy ? `<p class="why">${icon('torpedo')}${art(`side:${me.hitBy.type}`, 'foe mini')}</p>` : ''}</div>
    <div class="row"><button type="button" data-id="watch">見届ける</button><button type="button" class="main" data-id="skip">結果へ</button></div>`, { onPress: ({ id }) => {
    closeDialog();
    if (id === 'skip') ui.rush = true;
    else { const mate = battle.subs.find((sub) => sub.team === me.team && !sub.dead); if (mate) { view.subject = mate; view.jump = true; } }
  } });
}

function finish() {
  if (ui.duel) { finishDuel(); return; }
  const { result } = battle;
  const book = collection(save);
  const rate = stagePay(ui.stage) * (1 + book.bonus / 100);
  const { story } = ui;
  const pay = reward(battle, me, rate);
  const won = result.winner === me.team;
  const change = afterBattle(save, ui.type, pay.total, { ...ui.facts, won, stage: ui.stage, alive: !me.dead, sinks: me.stats.sinks, hits: me.stats.hits, evades: me.stats.evades, spots: me.stats.spot, zone: me.stats.zone, struck: me.stats.struck, strikes: me.stats.strikes || 0, story: story && story.id, stars: battle.stars });
  store();
  A.hush();
  stayAwake(false);
  const table = (team) => `<table class="crew"><tr><th>${team ? '敵' : '味方'}</th><th>発射</th><th>命中</th><th>撃沈</th></tr>${battle.subs.filter((sub) => sub.team === team).map((sub) => `<tr class="${sub.dead ? 'gone' : ''} ${sub === me ? 'you' : ''}"><td>${sub === me ? 'あなた' : sub.name}　${sub.spec.name}${sub.dead ? `（${sub.cause}）` : ''}</td><td>${sub.stats.fired}</td><td>${sub.stats.hits}</td><td>${sub.stats.sinks}</td></tr>`).join('')}</table>`;
  if (story) {
    showResult(save, { title: won ? '任務達成' : '任務失敗', tone: won ? 'win' : 'lose', why: won ? story.after : result.why, story, stars: battle.stars, lines: pay.lines, total: pay.total, rate, stage: ui.stage, id: ui.type, change, prey: ui.facts.prey, crew: '' }, { again: () => launch({ story: story.id, boat: ui.type }), home });
    return;
  }
  showResult(save, { title: won ? '勝利' : result.winner < 0 ? '引き分け' : '敗北', tone: won ? 'win' : 'lose', why: result.why, lines: pay.lines, total: pay.total, rate, bonus: book.bonus, stage: ui.stage, id: ui.type, change, prey: ui.facts.prey, crew: table(0) + table(1) }, { again: () => launch(), home });
}

// 通信対戦の終わり。戦功は、ひとりの遭遇戦と同じ数え方。2人の航跡を海図に描いて見せる
function finishDuel() {
  const { result } = battle;
  const book = collection(save);
  const stage = Math.min(save.open, TIERS[ui.type] * 2 - 1);   // 強い艦を選んだだけで、もうけが大きくならないようにする
  const rate = stagePay(stage) * (1 + book.bonus / 100);
  Object.assign(me.stats, result.stats);
  const won = result.winner === 0;
  const early = won && result.time < 240 && !me.stats.hits;   // 始まってすぐ相手が降りたときは、勝ちの戦功は出ない
  const pay = reward(early ? { ...battle, result: { winner: 1 } } : battle, me, rate);
  const change = afterBattle(save, ui.type, pay.total, { ...ui.facts, duel: true, won: won && !early, stage, alive: result.alive, sinks: me.stats.sinks, hits: me.stats.hits, evades: me.stats.evades, spots: me.stats.spot, zone: me.stats.zone, struck: me.stats.struck });
  store();
  A.hush();
  stayAwake(false);
  N.finished();
  const { ocean } = battle;
  showResult(save, { title: won ? '勝利' : result.winner < 0 ? '引き分け' : '敗北', tone: won ? 'win' : 'lose', why: result.why, lines: pay.lines, total: pay.total, rate, bonus: book.bonus, stage, id: ui.type, change, prey: [], top: '<canvas id="wakes" width="440" height="440" data-help="duel:wakes"></canvas>', crew: N.crewTable(result.crew) }, {
    again: () => { home(); N.rematch(); },
    home: () => { N.leave(); home(); },
  });
  C.drawWakes($('wakes'), ocean, result);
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

// 時間の速さ。通信対戦では、2人とも同じ4倍
const pace = () => (ui && ui.duel ? 4 : save.rate);
// 通信対戦は止められないので、降りるかどうかだけをたずねる
function askQuit() {
  dialog(`<h2 class="result">対戦中</h2><p class="why">対戦は止まりません。</p><div class="row"><button type="button" class="danger" data-id="quit">降りる</button><button type="button" class="main" data-id="go">続ける</button></div>`, { onPress: ({ id }) => {
    closeDialog();
    if (id === 'quit') { N.leave(); home(); }
  } });
}
function pause() {
  if (ui && ui.duel) { if (mode === 'battle' && !isOpen() && !ui.done && !document.hidden) askQuit(); return; }
  if (mode !== 'battle' || paused || isOpen() || ui.done) return;
  paused = true;
  A.rest(true);
  const back = () => { paused = false; A.rest(false); };
  dialog(`<h2 class="result">中断中</h2><div class="row"><button type="button" data-id="setup" data-help="do:setup">${icon('sliders', 'large')}設定</button><button type="button" data-id="quit">${icon('home', 'large')}やめる</button><button type="button" class="main" data-id="go">続ける</button></div>`, { onClose: back, onPress: ({ id }) => {
    if (id === 'go') closeDialog();
    if (id === 'setup') showSetup(() => { paused = false; pause(); });
    if (id === 'quit') { closeDialog(); home(); }
  } });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else if (mode === 'battle') stayAwake(true); });

// ─────────────────────────────── 操艦

const early = () => Boolean(drill && drill.state.at < drill.count - 2);   // 訓練で、まだ副長を紹介していない
const STANCES = { advance: ['進撃', 'advance'], wait: ['待機', 'ear'], leave: ['離脱', 'leave'] };
function setAuto(value) {
  if (ui.auto && !value && !me.blow) me.orderDepth = Math.round(me.targetDepth ?? me.orderDepth);   // 副長が海底を避けていた深さを、そのまま引きつぐ
  ui.auto = value;
  if (value) { ui.autoSeen = true; me.silent = false; me.ai.think = 0; } else { ui.waypoint = null; me.course = me.heading; me.helm = 0; }
  $('panel').classList.toggle('auto', value);
  $('stances').innerHTML = Object.entries(STANCES).map(([id, [name, mark]]) => `<button type="button" data-stance="${id}" data-help="stance:${id}" aria-pressed="${ui.stance === id}">${icon(mark)}<small>${name}</small></button>`).join('');
}
function takeOver() { if (ui.auto) { const point = ui.waypoint; setAuto(false); ui.waypoint = point; } }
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
const deepest = () => Math.min(me.spec.test * 1.3, Math.max(500, battle.ocean.deepest));   // 深度のレバーの、いちばん下
slider($('diver'), (x, y) => { takeOver(); if (ui.scope || ui.wantScope) setScope(false); me.orderDepth = clamp(Math.round((y * deepest()) / 5) * 5, 15, me.spec.crush); if (me.blow && me.orderDepth > 30) me.blow = false; });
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
const weapons = () => [...(me.missiles > 0 && battle.strike ? ['missile'] : []), 'fast', 'quiet', ...(me.spec.shkval ? ['shkval'] : []), ...(me.spec.rockets ? ['rocket'] : []), ...(me.spec.antiship && battle.units && battle.units.some((unit) => unit && unit.ship) ? ['antiship'] : [])];   // 対艦ミサイルは、水上艦のいる作戦だけ
const BARS = { far: ['発射海域の外', 'zone'], deep: ['45mより浅く', 'depth'], fast: ['7kn以下へ', 'speed'], load: ['装填中', 'reload'], empty: ['弾切れ', 'missile'], none: ['', 'missile'] };
// 対潜ミサイルを撃てない理由（engine.js の rocketBar）
const HOLDS = { out: ['弾切れ', 'missile'], blind: ['標的なし', 'guide'], low: [`${TORPEDOES.rocket.depth}mより浅く`, 'depth'], close: ['近すぎる', 'missile'], long: ['遠すぎる', 'missile'], load: ['装填中', 'reload'] };
// 対艦ミサイルを撃てない理由（engine.js の antishipBar）
const SKIMS = { ...HOLDS, deep: BARS.deep, fast: BARS.fast, under: ['水上艦だけ', 'ship'] };
// 対潜ミサイルを選んでいて標的がないときは、探信で捜すようすすめる。見つかってはいけない作戦では、すすめない
const wantsPing = () => ui.weapon === 'rocket' && me.rockets > 0 && !me.dead && !me.tracks.size && !(battle.mission && battle.mission.hide);
const jammed = () => health(me, 'bow') < 0.2;   // 発射管室が水びたしで、魚雷を撃てない
function shoot() {
  if (me.dead || battle.result || ui.cut) return;
  if (ui.weapon === 'missile') { const bar = missileBar(battle, me); if (bar) say(BARS[bar][0], 'bad', BARS[bar][1]); else launchMissile(battle, me); return; }
  const track = me.tracks.get(ui.target);
  if (jammed()) { say('発射管が故障', 'bad', 'wrench'); return; }
  if (!readyTubes(me)) { say('装填中'); return; }
  if (ui.weapon === 'rocket') { const bar = rocketBar(battle, me, track); if (bar === 'blind' && wantsPing()) { say('探信で捜す', '', 'ping'); return; } if (bar) { say(HOLDS[bar][0], 'bad', HOLDS[bar][1]); return; } }
  if (ui.weapon === 'antiship') { const bar = antishipBar(battle, me, track); if (bar) say(SKIMS[bar][0], 'bad', SKIMS[bar][1]); else launchAntiship(battle, me, track); return; }
  if (ui.weapon === 'shkval' && !me.shkval) { say('弾切れ', 'bad', 'torpedo'); return; }
  if (me.surfaced) { say('海面では撃てない'); return; }
  if (ui.duel) { N.act('fire', { w: ui.weapon, t: track ? track.id : 0, b: Math.round(view.bearing * 100) / 100 }); return; }
  const torpedo = fire(battle, me, ui.weapon, track, view.bearing);
  if (!torpedo) { say('発射管が使えない', 'bad', 'warn'); return; }
}
// 艦の図に触れたとき：その近くの故障を、先に直させる
function chooseMend(event) {
  if (me.dead || !$('damage').classList.contains('live')) return;
  const box = $('damage').getBoundingClientRect();
  const index = C.brokenAt(me, (event.clientX - box.left) / box.width);
  if (index < 0) return;
  me.mend = index;
  A.cue('tap');
  buzz(30);
}
// 部署の故障と、直ったことを知らせる
function watchBroken() {
  const was = ui.broken || [];
  const now = me.zones.map((zone, i) => zone.flood > zone.size * (was[i] ? 0.45 : 0.55));   // 境い目で、知らせが行ったり来たりしないようにする
  now.forEach((bad, i) => {
    if (bad === Boolean(was[i]) || me.dead) return;
    say(`${ZONES[i].part}${bad ? 'が故障' : 'が直った'}`, bad ? 'bad' : 'good', ZONES[i].mark);
    if (!bad) { A.cue('gain'); buzz(60); }
  });
  ui.broken = now;
  if (me.mend !== null && !mendable(me, me.zones[me.mend])) me.mend = null;
  $('damage').classList.toggle('live', !me.dead && me.zones.some((zone) => mendable(me, zone)));
}
function blow() {
  if (me.dead || me.blow) { if (me.blow && me.water < waterLimit(me) * RULES.autoTrim) { me.blow = false; me.orderDepth = clamp(Math.min(60, me.floorAhead - 30), 15, 60); } return; }
  if (me.air <= 0) { say('空気がない', 'bad', 'blow'); return; }
  takeOver();
  me.air -= 1;
  me.blow = true;
  setSilent(false);
  buzz(80);
  A.cue('blow');
}
const actions = {
  auto: () => { if (!early()) setAuto(!ui.auto); },
  fire: shoot,
  target: nextTarget,
  weapon: () => { const list = weapons(); ui.weapon = list[(list.indexOf(ui.weapon) + 1) % list.length]; },
  ping: () => { if (ui.duel) { N.act('ping'); return; } if (!me.dead && !ping(battle, me)) say('まだ探信できない'); },
  decoy: () => { if (ui.duel) { N.act('decoy'); return; } if (!me.dead) dropDecoy(battle, me); },
  silent: () => { if (!me.dead) setSilent(!me.silent); },
  blow,
  menu: pause,
  rate: () => { if (ui.duel) return; save.rate = { 2: 4, 4: 8, 8: 2 }[save.rate] || 4; $('btn-rate').textContent = `×${save.rate}`; store(); },
  chart: () => showChart(true),
  close: () => showChart(false),
  scope: () => setScope(!(ui.scope || ui.wantScope)),
  lens: () => { ui.tight = !ui.tight; },
  zoom: () => { ui.near = !ui.near; $('btn-zoom').innerHTML = `${icon('screen')}${ui.near ? '全体' : '拡大'}`; },
  leave: () => { battle.leaving = true; },
  cam: () => { if (view.subject === me || view.subject.spec.vmax) { const mine = battle.torpedoes.filter((one) => one.owner === me); if (mine.length) { ui.camera = view.subject; view.subject = mine[mine.length - 1]; view.keep = view.far; view.far = 45; } } else backToBoat(); },
};
$('damage').addEventListener('click', (event) => { if (mode === 'battle') chooseMend(event); });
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
  if (mode === 'battle' && ui.cut) return;
  if (mode === 'battle' && ui.scope) { ui.aim = wrap(ui.aim + dx * (ui.tight ? 0.0009 : 0.0028)); ui.aimed = performance.now(); return; }
  if (mode === 'dock') V.turnDock(-dx * 0.008, dy * 0.006);
  else if (mode === 'battle') { if (drill) drill.looked(Math.abs(dx) + Math.abs(dy)); view.offset = wrap(view.offset + dx * 0.0055); view.pitch = clamp(view.pitch + dy * 0.0045, -0.7, 1.35); }
});
for (const type of ['pointerup', 'pointercancel']) stage.addEventListener(type, (event) => {
  if (!touches.delete(event.pointerId) || mode !== 'battle') return;
  if (ui.cut) { ui.cut = null; return; }   // 触れると、映像をとばす
  if (type === 'pointerup' && dragged < 9) { const mark = C.markAt(event.clientX, event.clientY); if (mark) { ui.target = ui.target === mark.track.id ? null : mark.track.id; ui.free = ui.target === null; A.cue('tap'); } }
});
function zoom(k) { if (mode === 'battle' && ui.scope) { if (Math.abs(k - 1) > 0.02) ui.tight = k < 1; } else if (mode === 'battle') view.far = clamp(view.far * k, view.subject.spec.length ? view.subject.spec.length * 0.7 : 14, 900); }
stage.addEventListener('wheel', (event) => { event.preventDefault(); zoom(Math.exp(event.deltaY * 0.001)); }, { passive: false });
stage.addEventListener('contextmenu', (event) => event.preventDefault());

const held = new Set();
window.addEventListener('keydown', (event) => {
  if (mode !== 'battle' || event.ctrlKey || event.metaKey || event.altKey) return;
  if (H.helping()) { H.closeHelp(); event.preventDefault(); return; }   // 説明を閉じるだけにする
  if (isOpen()) return;
  const { code } = event;
  if (code === 'Escape') { if (ui.chart) showChart(false); else pause(); return; }
  held.add(code);
  const run = { KeyW: () => order(notch() + 1), ArrowUp: () => order(notch() + 1), KeyS: () => order(notch() - 1), ArrowDown: () => order(notch() - 1), Space: shoot, KeyT: nextTarget, KeyG: actions.ping, KeyC: actions.decoy, KeyV: actions.silent, KeyB: blow, KeyM: () => showChart(!ui.chart), KeyX: actions.rate, KeyP: pause, KeyH: actions.auto, KeyO: () => { if (ui.story) actions.scope(); }, KeyZ: () => { if (ui.scope) actions.lens(); }, Digit4: () => { if (weapons().includes('missile')) ui.weapon = 'missile'; }, Digit1: () => { ui.weapon = 'fast'; }, Digit2: () => { ui.weapon = 'quiet'; }, Digit3: () => { if (me.spec.shkval) ui.weapon = 'shkval'; } }[code];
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
  if (ui.waypoint) { if (flat(me, ui.waypoint) < 160) { ui.waypoint = null; me.course = me.heading; say('到着', '', 'compass'); } else me.course = bearingTo(me, ui.waypoint); }
  const dive = (held.has('KeyF') ? 1 : 0) - (held.has('KeyR') ? 1 : 0);
  if (dive && (ui.scope || ui.wantScope)) setScope(false);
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
// 点で競う決まりの得点板。時計は残り時間になる
function scoreboard() {
  const { mode } = battle;
  const left = Math.max(0, mode.limit - battle.time);
  put('clock', `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(Math.floor(left % 60)).padStart(2, '0')}`);
  for (const team of [0, 1]) put(`boats-${team}`, mode.id === 'guard' ? `${icon('ship')}<b>${Math.round(battle.zone.points[team])}</b><small>%</small>` : `<b>${Math.floor(mode.score[team])}</b>${mode.id === 'hold' ? battle.areas.filter((area) => area.holder === team).map((area) => `<small>${area.name}</small>`).join('') : ''}`);
}
function gauges() {
  const track = me.tracks.get(ui.target);
  if (ui.story) missionPanel();
  if (battle.sky) {
    $('btn-scope').setAttribute('aria-pressed', ui.scope || ui.wantScope);
    put('btn-scope', `${icon('scope')}<small>${ui.scope || ui.wantScope ? '下げる' : '潜望鏡'}</small>`);
    put('btn-lens', ui.tight ? '×1' : '×4');
  }
  if (!battle.mode) put('clock', `${String(Math.floor(battle.time / 60)).padStart(2, '0')}:${String(Math.floor(battle.time % 60)).padStart(2, '0')}`);
  if (!battle.mode) for (const team of [0, 1]) put(`boats-${team}`, battle.subs.filter((sub) => sub.team === team).sort((a, b) => (team ? a.dead - b.dead : b.dead - a.dead)).map((sub) => `<i class="${sub.dead ? 'gone' : ''}"></i>`).join(''));
  // 敵が管制海域を取りはじめたら、方角つきで知らせる。6割まで進んだら、もう一度
  if (battle.mode) scoreboard();
  if (!battle.goal && !battle.mode && !battle.drill && !battle.result && !me.dead) {
    const taken = battle.zone.points[1];
    const step = battle.zone.holder !== 1 ? 0 : taken > 60 ? 2 : taken > 2 ? 1 : 0;
    if (step > (ui.taken || 0)) { ui.taken = step; alertText('海域を取られる', false, 3, 'zone', bearingTo(me, battle.zone)); A.cue('spotted'); buzz(150); }
    if (taken < 1) ui.taken = 0;
  }
  battle.zone.points.forEach((points, team) => { $('hold').children[team].style.backgroundSize = `${points}% 100%, 100% 100%`; });

  if (me.depth > me.spec.test) ui.facts.deep = true;
  const quiet = cavitationSpeed(me);
  put('r-speed', `<span class="${me.cavitating ? 'loud' : ''}">${Math.abs(me.speed).toFixed(1)}</span> <small>kn</small>`);
  put('r-course', `${C.degrees(me.heading)}<small>°</small>`);
  // 自分で操艦しているときは、海底に触れる前に知らせる
  const crash = me.dead || me.surfaced ? null : groundIn(battle, me);
  if (crash !== null && crash > 0 && crash <= 20 && !ui.auto && performance.now() - (ui.crashAt || 0) > 9000) { ui.crashAt = performance.now(); alertText('海底が近い', false, 2); A.cue('shoal'); buzz(60); }
  put('r-depth', `<span class="${me.depth > me.spec.test ? 'bad' : ''}">${Math.round(me.depth)}</span><small>/${me.spec.test}m</small>`);
  const loud = me.noise - 95;
  put('r-noise', `<span class="${loud > 24 ? 'bad' : loud > 14 ? 'loud' : ''}">${Math.round(me.noise)}</span> <small>dB</small>`);
  if (me.spec.battery) put('r-power', `<span class="${me.battery < 0.25 ? 'bad' : ''}">${Math.round(me.battery * 100)}</span> <small>%</small>`);

  watchBroken();
  const limit = waterLimit(me);
  let state = '';
  if (me.dead) state = battle.mode ? `復帰まで${Math.ceil(backIn(battle, me) / pace())}秒` : me.cause;
  else if (crash !== null) state = crash > 0 ? `海底まで${crash}秒` : '海底に接触';
  else if (me.surfaced && me.stranded > 0) state = `退艦まで${Math.ceil((RULES.strandTime - me.stranded) / pace())}`;
  else if (me.net > 0) state = '沈みつつある';
  else if (me.mending >= 0) state = `${icon('wrench')}${me.patches}　${ZONES[me.mending].part} ${mendTime(me, me.mending) > 0 ? `${Math.ceil(mendTime(me, me.mending) / pace())}秒` : '排水中'}`;
  else if (!me.patches && me.zones.some((zone) => zone.breach >= 0.06)) state = '補修材なし';
  else if (me.zones.some((zone) => zone.breach > 0.003)) state = '浸水';
  else if (me.depth > me.spec.test) state = '深すぎる';
  else if (ui.weapon === 'missile' && missileBar(battle, me)) { const [text, mark] = BARS[missileBar(battle, me)]; state = `${icon(mark)}${text}`; }
  else if (wantsPing()) state = `${icon('ping')}探信で捜す`;
  else if (ui.weapon === 'rocket' && track && rocketBar(battle, me, track) && rocketBar(battle, me, track) !== 'load') { const [text, mark] = HOLDS[rocketBar(battle, me, track)]; state = `${icon(mark)}${text}`; }
  else if (ui.weapon === 'antiship' && track && !['', 'load'].includes(antishipBar(battle, me, track))) { const [text, mark] = SKIMS[antishipBar(battle, me, track)]; state = `${icon(mark)}${text}`; }
  else if (me.snorkel) state = '充電中';
  else if (me.cavitating) state = `泡　${Math.floor(quiet)}kn以下へ`;
  else if (health(me, 'control') < 0.6) state = '聴音低下';
  if (state && !state.startsWith('<')) state = `${icon(me.cavitating && /泡/.test(state) ? 'cav' : 'warn')}${state}`;
  put('state', state);

  const scale = 100 / deepest();
  const layer = $('diver').querySelector('.layer');
  layer.style.top = `${battle.ocean.map.layer * scale}%`;
  const bed = battle.ocean.floor(me.x, me.z);
  const [floorMark, testMark] = ['.floor', '.test'].map((name) => $('diver').querySelector(name));
  floorMark.style.height = `${clamp(100 - bed * scale, 0, 100)}%`;
  testMark.style.height = `${100 - me.spec.test * scale}%`;
  testMark.dataset.m = Math.round(me.spec.test);
  if (bed * scale < 92 && Math.abs(bed - me.spec.test) * scale > 9) floorMark.dataset.m = Math.round(bed); else delete floorMark.dataset.m;
  $('diver').querySelector('.now').style.top = `${clamp(me.depth * scale, 0, 100)}%`;
  const want = clamp((me.blow ? 0 : me.orderDepth) * scale, 4, 96);
  $('diver').querySelector('.want').style.top = `${want}%`;
  $('diver').querySelector('b').style.top = `${want}%`;
  $('diver').querySelector('b').textContent = me.blow ? '浮上' : Math.round(me.orderDepth);
  $('helm').querySelector('i').style.left = `calc(${50 + me.rudder * 36}% - 17px)`;

  const ready = readyTubes(me);
  const loading = me.tubes.find((tube) => !tube.ready);
  const face = (picture, name, badge = '') => `${picture}<small>${name}</small>${badge === '' ? '' : `<i class="badge">${badge}</i>`}`;
  if (ui.weapon === 'missile' && !weapons().includes('missile')) ui.weapon = 'fast';
  if (ui.weapon === 'missile') put('btn-weapon', face(art('torpedo:missile'), '対地', me.missiles));
  else put('btn-weapon', face(art(`torpedo:${ui.weapon === 'antiship' ? 'missile' : ui.weapon}`), ['rocket', 'antiship'].includes(ui.weapon) ? TORPEDOES[ui.weapon].short : `${TORPEDOES[ui.weapon].speed}kn`, { shkval: me.shkval, rocket: me.rockets, antiship: me.antiship }[ui.weapon] ?? me.stock + ready));
  // 正体がわかるまでは、影だけを見せる
  if (ui.weapon === 'missile') put('btn-target', `${art(`base:${battle.bases[0].kind}`, 'foe')}<span class="aim"><i style="width:${Math.round((battle.bases[0].hp / battle.bases[0].full) * 100)}%" class="good"></i></span>`);
  else put('btn-target', track ? `${track.q > 0.6 ? art(`side:${track.target.type}`, 'foe') : icon('sub', 'unknown')}<span class="aim"><i style="width:${Math.round(track.q * 100)}%" class="${track.q >= 0.5 ? 'good' : ''}"></i></span>${track.q > 0.35 ? `<i class="badge fate">${C.fateText(track.target)}</i>` : ''}` : `${icon('guide', 'faint')}<small>標的なし</small>`);
  $('btn-fire').classList.toggle('hot', !jammed() && (ui.weapon === 'missile' ? !missileBar(battle, me) : ui.weapon === 'antiship' ? Boolean(track && track.q > 0.5 && !antishipBar(battle, me, track)) : Boolean(track && track.q > 0.6 && ready && flat(me, track) < 5500 && !me.dead)));
  $('btn-decoy').classList.toggle('hot', Boolean(!me.dead && ui.hunted && performance.now() - ui.hunted < 5000));
  put('btn-auto', face(icon('wheel'), '副長'));
  $('btn-auto').setAttribute('aria-pressed', ui.auto);
  $('btn-auto').disabled = early();
  put('btn-fire', jammed() && !me.dead ? `${icon('wrench')}<small>故障</small>` : `発射<span class="tubes">${me.tubes.map((tube) => `<i class="${tube.ready ? 'on' : ''}" ${tube === loading && me.stock ? `style="--p:${Math.round(tube.left * 100)}%"` : ''}></i>`).join('')}</span>`);
  $('btn-fire').classList.toggle('unsure', jammed() || (ui.weapon === 'missile' ? Boolean(missileBar(battle, me)) : !track || track.q < 0.5));
  $('btn-fire').disabled = me.dead || (!ready && !jammed());
  const wait = RULES.pingWait - (battle.time - me.pingAt);
  put('btn-ping', face(icon('ping'), wait > 0 ? Math.ceil(wait / pace()) : '探信'));
  $('btn-ping').disabled = me.dead || wait > 0;
  $('btn-ping').classList.toggle('hot', wantsPing() && !(wait > 0));
  put('btn-decoy', face(icon('decoys'), '囮', me.decoys));
  $('btn-decoy').disabled = me.dead || !me.decoys;
  put('btn-silent', face(icon('noise'), '無音'));
  $('btn-silent').setAttribute('aria-pressed', me.silent);
  put('btn-blow', me.blow ? face(icon('dive'), me.water > limit * RULES.autoTrim ? '重い' : '潜航') : face(icon('blow'), '浮上', me.air));
  $('btn-blow').classList.toggle('urgent', !me.blow && me.net > 0);
  $('btn-cam').hidden = !(view.subject !== me && !view.subject.tubes) && !battle.torpedoes.some((one) => one.owner === me);
  put('btn-cam', `${view.subject.tubes ? art(`torpedo:${ui.weapon}`) : icon('sub')}`);
  $('btn-cam').setAttribute('aria-label', view.subject.tubes ? '魚雷を見る' : '艦へ戻る');
}

// ─────────────────────────────── 物語の作戦：目的の表示・潜望鏡・映像

const GOALS = { reach: ['compass', 'ここへ向かえ'], photo: ['camera', '潜望鏡で写せ'], hold: ['anchor', '浅く止まって待て'], strike: ['missile', '基地を撃て'], sink: ['sunk', '沈めろ'], guard: ['hull', '守りぬけ'] };
const goalFace = () => { const { goal } = battle; if (battle.secured) return ['flag', '残りも狙える']; const [mark, text] = goal.away ? ['leave', '離脱せよ'] : GOALS[goal.kind]; return [goal.icon || mark, goal.text || text]; };
function tellGoal() {
  const [mark, text] = goalFace();
  alertText(text, true, 3.4, mark);
  ui.weapon = battle.goal.kind === 'strike' ? 'missile' : 'fast';
  ui.target = null;
  missionPanel();
  if (['photo', 'hold', 'strike'].includes(battle.goal.kind)) H.helpOnce(goalKey(), $('mission'));   // やり方が特別な目的だけ、はじめての1回は言葉でも見せる
}
// こちらに気づいている敵の一覧。目の色は、赤が正確につかまれている、黄色が気づかれかけている
const seenName = (sub) => { const track = me.tracks.get(sub.id); return track ? C.nameOf(track) : '不明の敵'; };
function seenPanel() {
  const list = me.dead ? [] : watchers(battle, me);
  $('seen').hidden = !list.length;
  const most = innerHeight < 700 ? 2 : 3;   // 低い画面では、ほかの計器に重ならないよう減らす
  put('seen', list.slice(0, most).map(({ sub, sure }) => {
    const track = me.tracks.get(sub.id);
    const turn = wrap(C.watchBearing(me, sub) - (ui.scope ? ui.aim : view.bearing));
    return `<p class="${sure ? 'sure' : ''}">${icon('wise')}${track && track.q > 0.6 ? art(`side:${sub.type}`, 'foe') : '<b>？</b>'}<svg class="ic" viewBox="0 0 24 24" style="transform:rotate(${Math.round(turn * 12) / 12}rad)"><path d="M12 21V4M5 11l7-7 7 7"/></svg></p>`;
  }).join('') + (list.length > most ? `<small>ほか${list.length - most}</small>` : ''));
}
function seenText() {
  const list = watchers(battle, me);
  if (!list.length) return 'いまは、だれにも気づかれていない。';
  return list.map(({ sub, sure }) => `${seenName(sub)}（${me.tracks.has(sub.id) ? `${C.degrees(C.watchBearing(me, sub))}°、${C.range(flat(me, sub))}` : `およそ${C.degrees(C.watchBearing(me, sub))}°`}）${sure ? 'に見つかっている' : 'が気づきかけている'}。`).join('');
}
const goalKey = () => `goal:${battle.secured ? 'more' : battle.goal.away ? 'away' : battle.goal.kind}`;
function missionPanel() {
  const { goal, heat } = battle;
  const [mark, text] = goalFace();
  const unit = goal.units.find((one) => !one.dead) || goal.units[0];
  put('m-pic', goal.kind === 'strike' ? art(`base:${battle.bases[0].kind}`, 'foe') : unit ? art(`side:${unit.type}`, goal.kind === 'guard' ? '' : 'foe') : icon(mark, 'large'));
  put('m-what', `${unit || goal.kind === 'strike' ? icon(mark) : ''}${text}`);
  const need = (ok, sign, words) => `<span class="${ok ? 'ok' : 'ng'}">${icon(sign)}${words}</span>`;
  const far = goal.r ? flat(me, goal) : 0;
  let now = '';
  if (goal.kind === 'sink') now = `<span class="ships">${goal.units.map((one) => `<i class="${one.dead ? 'gone' : ''}"></i>`).join('')}</span><span>${me.tracks.size ? '' : `${icon('compass')}${C.range(flat(me, goal))}`}</span>`;
  else if (goal.kind === 'guard') now = `<div class="meter"><i style="width:${goal.progress * 100}%"></i></div>`;
  else if (far > goal.r) now = `<span>${icon('compass')}${C.degrees(bearingTo(me, goal))}° ${C.range(far)}</span>`;
  else if (goal.kind === 'hold') now = need(me.depth < 22, 'depth', '20m') + need(Math.abs(me.speed) < 3, 'speed', '3kn') + `<div class="meter"><i style="width:${goal.progress * 100}%"></i></div>`;
  else if (goal.kind === 'photo') now = need(me.scope, 'scope', '') + `<div class="meter"><i style="width:${Math.min(1, goal.progress) * 100}%"></i></div>`;
  else if (goal.kind === 'strike') now = need(me.depth <= 45, 'depth', '45m') + need(Math.abs(me.speed) <= 7, 'speed', '7kn');
  const left = goal.limit ? goal.limit - (battle.time - goal.since) : null;
  put('m-now', `${now}${left === null ? '' : `<span class="${left < 300 ? 'ng' : ''}">${icon('reload')}${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}</span>`}`);
  $('heat').style.setProperty('--heat', `${heat}%`);
  $('heat').className = battle.caught ? 'caught' : heat > 5 ? 'warm' : '';
  put('heat', icon('wise'));
  $('btn-leave').hidden = !battle.secured || Boolean(battle.result);
  $('heat').style.visibility = battle.secured ? 'hidden' : '';
  put('btn-leave', `${icon('home')}<small>帰投</small>`);
  const wants = goal.kind === 'photo' && far < goal.r && !ui.scope;
  $('btn-scope').classList.toggle('focus', wants);
}

// 潜望鏡：深さ20mより浅いところで上げる。深いときは、まず潜望鏡深度まで上がる
function setScope(on) {
  if (me.dead) return;
  ui.wantScope = false;
  if (on && me.depth > 18.5) { ui.wantScope = true; me.course = me.heading; me.order = Math.min(me.order, 0.35); say('潜望鏡深度へ', '', 'scope'); return; }
  ui.scope = me.scope = on;
  $('scope').hidden = $('btn-lens').hidden = !on;
  $('hud').classList.toggle('peep', on);
  if (on) {
    const track = me.tracks.get(ui.target);
    ui.aim = (battle.goal && battle.goal.kind === 'photo') ? bearingTo(me, battle.goal.units[0]) + 0.12 : track ? track.bearing : me.heading;
    ui.tight = false;
    me.course = me.heading;
    A.cue('scope');
  }
}
function keepScope() {
  if (ui.auto) { me.order = me.depth > 40 ? 0.35 : Math.min(me.order, (battle.goal && battle.goal.kind === 'photo') ? 0 : 0.2); drawThrottle(); }
  me.orderDepth = 16;
  if (ui.wantScope && me.depth <= 18.5) setScope(true);
  if (ui.scope && !me.scope) setScope(false);   // 深く潜ってしまったとき
}
const SKY = 106;   // 縦の画面で、上の計器が終わる高さ
function scopeFrame(dt, sdt, target, blink) {
  if (ui.leaveScope && performance.now() > ui.leaveScope) { ui.leaveScope = 0; setScope(false); return; }
  // 船に近い向きを見ていると、船へ吸いつくように合わせる
  const width = ui.tight ? 0.11 : 0.4;
  if (performance.now() - (ui.aimed || 0) > 160) {
    const near = battle.subs.filter((sub) => sub.ship && !sub.dead && flat(me, sub) < 8500 && !battle.ocean.blocked(me.x, me.z, -3, sub.x, sub.z, -3)).map((sub) => ({ sub, off: wrap(bearingTo(me, sub) - ui.aim) })).sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0];
    if (near && Math.abs(near.off) < width * 0.4) { ui.aim = wrap(ui.aim + near.off * (1 - Math.exp(-dt * 3))); if (Math.abs(near.off) < 0.04 && me.tracks.has(near.sub.id)) { ui.target = near.sub.id; ui.free = false; } }
  }
  me.scopeAim = ui.aim;
  const tall = innerWidth < innerHeight;
  // 縦の画面では、方位の帯と下の計器のあいだに、ちょうど収める
  const middle = tall ? (SKY + ui.low) / 2 / innerHeight : 0.45;
  const radius = Math.min(innerWidth * 0.49, tall ? (ui.low - SKY) / 2 : innerHeight * 0.44);
  document.documentElement.style.setProperty('--y', `${middle * 100}%`);
  document.documentElement.style.setProperty('--r', `${radius}px`);
  const fov = (2 * Math.atan((Math.tan(width / 2) * innerHeight) / 2 / radius) * 180) / Math.PI;
  V.drawAbove({ x: me.x, y: 3.2, z: me.z, bearing: ui.aim, pitch: 0.004, fov, shift: 0.5 - middle }, dt, sdt);
  C.drawMarks($('marks'), battle, me, target, blink, TORPEDOES.fast.speed, true);
}
// 潜望鏡のめもり
$('scope').firstElementChild.innerHTML = `<path d="M0-96V96M-96 0H96${Array.from({ length: 19 }, (_, i) => `M${(i - 9) * 10} ${i % 3 ? -3 : -6}V${i % 3 ? 3 : 6}`).join('')}${Array.from({ length: 13 }, (_, i) => `M-3 ${(i - 6) * 14}H3`).join('')}"/><circle r="97"/>`;

// 命中やミサイルを、海の上から映す短い映像。触れるととばせる
function watch(kind, thing, seconds) {
  if (ui.chart || me.dead || (kind === 'ship' && [...me.threats.values()].some(({ torpedo }) => flat(me, torpedo) < 2500))) return;
  if (ui.cut && ui.cut.kind !== 'ship') return;
  const same = ui.cut && ui.cut.thing === thing;
  ui.cut = { kind, thing, start: same ? ui.cut.start : performance.now(), until: performance.now() + seconds * 1000, rate: 1, side: same ? ui.cut.side : wrap(bearingTo(thing, me) - (thing.heading || 0)) > 0 ? 1 : -1 };
  if (!battle.result) $('alert').hidden = true;
}
// target を画面に収める目の置き場所。from は target から見た目の方向
function frameOn(target, wide, from, y, lookY, fov) {
  const across = Math.tan((fov * Math.PI) / 360) * (innerWidth / innerHeight);
  const far = Math.max(wide * 0.9, (wide * 0.56) / across);
  const eye = { x: target.x + Math.sin(from) * far, z: target.z - Math.cos(from) * far };
  const land = Math.max(0, -battle.ocean.floor(eye.x, eye.z));
  const high = Math.max(y, land + 12);
  return { ...eye, y: high, bearing: wrap(from + Math.PI), pitch: Math.atan2(lookY - high, far), fov, shift: 0 };
}
function filmFrame(dt, sdt) {
  const { cut } = ui;
  const now = performance.now();
  const t = (now - cut.start) / 1000;
  const fov = innerWidth < innerHeight ? 50 : 32;
  let lens;
  if (cut.kind === 'ship') lens = frameOn(cut.thing, cut.thing.spec.length, cut.thing.heading + cut.side * (0.95 + t * 0.05), 14, shipHigh(cut.thing.type) * 0.4, fov);
  else {
    const missile = cut.thing;
    const { base, prey } = missile;
    const left = flat(missile, prey || base);
    if (t < 3.4 && !prey) {   // 海面を破って飛びだす
      cut.rate = 1;
      cut.eye ||= { x: missile.x + Math.sin(missile.heading + 2.2) * 95, z: missile.z - Math.cos(missile.heading + 2.2) * 95 };
      const far = flat(cut.eye, missile);
      lens = { ...cut.eye, y: 7, bearing: bearingTo(cut.eye, missile), pitch: Math.min(1, Math.atan2(missile.y - 4, Math.max(20, far))), fov: 58, shift: 0 };
    } else if (left > 900 && !missile.dead) {   // うしろから追う
      cut.rate = 3;
      cut.until = now + 6000;
      const back = 34;
      lens = { x: missile.x - Math.sin(missile.heading) * back, z: missile.z + Math.cos(missile.heading) * back, y: missile.y + 9, bearing: missile.heading, pitch: -0.1, fov: 62, shift: 0 };
    } else {   // 基地や船に命中
      cut.rate = 1;
      if (!missile.dead) cut.until = now + 3000;
      lens = prey ? frameOn(prey, prey.spec.length, missile.heading + Math.PI + 0.8, 26, shipHigh(prey.type) * 0.4, fov) : frameOn(base, 250, missile.heading + Math.PI + 0.6, base.high + 130, base.high + 22, fov);
    }
  }
  V.drawAbove(lens, dt, sdt);
  $('marks').getContext('2d').clearRect(0, 0, 9999, 9999);
  if (now > cut.until) ui.cut = null;
}

// ─────────────────────────────── 毎コマの進行

// 通信対戦の1コマ：操艦をサーバーへ送り、写しを進める
function advanceDuel(dt) {
  const left = N.countdown();   // 2人が同時に動きだすまでの秒読み
  if (left > 0) {
    if (left !== ui.count) { ui.count = left; alertText(left > 3 ? battle.ocean.map.name : String(left), true, 1.2); A.cue('tick'); }
    return 0;
  }
  if (ui.count) { ui.count = 0; $('alert').hidden = true; A.cue('bell'); }
  steer(dt);
  N.steer(me, ui);
  const events = N.flow(dt, dt * pace());
  for (const event of events) report(event);
  pickTarget();
  const trouble = N.trouble();
  if (trouble && !battle.result) { if ($('alert').hidden || ui.trouble) alertText(trouble, true, 0.5); ui.trouble = true; } else ui.trouble = false;
  return dt * pace();
}
// 標的が消えたら、いちばん確かな目標へ自動で移す（自分で外したときは移さない）
function pickTarget() {
  if (me.tracks.has(ui.target)) return;
  ui.target = null;
  if (!ui.free) { const best = [...me.tracks.values()].sort((a, b) => b.q - a.q)[0]; if (best) ui.target = best.id; }
  if (!me.tracks.size) ui.free = false;
}

function advance(dt) {
  if (ui.duel) return advanceDuel(dt);
  ui.slow = Math.max(0, ui.slow - dt);
  const rate = drill ? drill.state.rate : ui.cut ? ui.cut.rate : save.rate;
  const sdt = dt * rate * (ui.slow > 0 ? 0.22 : 1);   // 命中の瞬間は、時間の流れをゆるめて見せる
  steer(dt);
  let left = sdt;
  while (left > 0.0001) {
    const now = Math.min(0.2, left);
    left -= now;
    me.careful = ui.auto;   // 海底を避けるのは、副長にまかせているときだけ
    if (!drill) for (const sub of battle.subs) if (sub !== me && !sub.dead) (sub.ship ? thinkShip : think)(battle, sub, now, ui.stage);
    if (ui.scope || ui.wantScope) keepScope();
    else if (ui.auto && !me.dead) {
      if (ui.waypoint && flat(me, ui.waypoint) < 200) { ui.waypoint = null; say('到着', '', 'compass'); }
      assist(battle, me, now, ui.waypoint ? 'goto' : ui.stance, ui.waypoint || me.tracks.get(ui.target));
    }
    step(battle, now);
  }
  for (const event of battle.events) report(event);
  battle.events.length = 0;
  pickTarget();
  return sdt;
}

let rested = 0;
function frame(dt) {
  if (mode === 'loading') return;
  if (mode === 'dock') {
    if (lightly() && !rested) { rested = dt; return; }   // 軽い描画では、母港の海を2コマに1回だけ描き、指の動きをなめらかにする
    V.drawDock(dt + rested, innerWidth < innerHeight ? D.dockShift() : 0.2);
    rested = 0;
    return;
  }
  if (ui.done) return;
  if (ui.rush) { alertText('計算中', true, 1); rush(); return; }
  const stopped = paused || H.helping() || (isOpen() && !me.dead);   // 沈んだあとは、窓を開いていても戦いは進む
  const sdt = stopped ? 0 : advance(dt);
  if (!view.subject.tubes && !battle.torpedoes.includes(view.subject)) backToBoat();
  if (drill && !stopped && drill.state.update(dt, coach, () => { A.cue('gain'); buzz(30); })) { endDrill(true); return; }
  view.bearing = wrap(view.subject.heading + view.offset);
  const blink = performance.now() % 400 < 200;
  const target = me.tracks.get(ui.target);
  if (ui.cut) filmFrame(dt, sdt);
  else if (ui.scope && !ui.chart) scopeFrame(dt, sdt, target, blink);
  else if (!ui.chart) {
    V.drawBattle(view, me, dt, sdt);
    C.drawMarks($('marks'), battle, me, target, blink, (TORPEDOES[ui.weapon === 'rocket' ? 'fast' : ui.weapon] || TORPEDOES.fast).speed);
  }
  // 映像のあいだは、計器を隠して上下に黒い帯を出す
  if ($('hud').classList.contains('cut') !== Boolean(ui.cut)) { $('hud').classList.toggle('cut', Boolean(ui.cut)); $('film').className = 'bars'; $('film').innerHTML = icon('skip'); $('film').hidden = !ui.cut; }
  $('scope').classList.toggle('off', Boolean(ui.cut || ui.chart));
  let near = 0;
  for (const { torpedo } of me.threats.values()) near = Math.max(near, 1 - flat(me, torpedo) / 3500);
  A.hearSea(me, target, me.dead ? 0 : near, dt);

  // 細かく描き直さなくてよいものは、間をあけて描く
  ui.fallClock += dt;
  if (ui.fallClock > 0.2) { ui.fallClock = 0; C.feedFall(battle, me); }
  ui.slowClock += dt;
  if (ui.slowClock > 0.09) {
    ui.slowClock = 0;
    ui.low = $('panel').getBoundingClientRect().top;   // 下の計器の、上のふち。艦と潜望鏡を、その上の空いた所に映す
    view.middle = innerWidth < innerHeight ? (SKY + ui.low) / 2 / innerHeight : null;
    gauges();
    seenPanel();
    C.drawDamage($('damage'), me);
    C.drawSlice(innerWidth < innerHeight && !ui.auto ? $('deep') : $('slice'), battle, me, deepest());
    C.drawCompass($('compass'), battle, me, ui.scope ? ui.aim : view.bearing, target, blink);
    const options = { target: ui.target, waypoint: ui.waypoint, blink, towed: towedReady(me), view: ui.scope ? ui.aim : view.bearing };
    if (ui.chart) {
      chartAt = C.drawChart($('map'), battle, me, { ...options, near: ui.near });
      C.drawFall($('fall'), me, target, options.towed);
      put('chart-info', `針路${C.degrees(me.heading)}　${Math.abs(me.speed).toFixed(0)}kn　深度${Math.round(me.depth)}m${me.spec.towed ? `<br>曳航ソナー ${towedReady(me) ? '使用中' : me.speed >= 13 ? '速すぎる' : '直進で使える'}` : ''}`);
    } else C.drawChart($('mini'), battle, me, { ...options, small: true });
    ui.throttleClock = (ui.throttleClock || 0) + 1;
    if (ui.throttleClock % 12 === 0) drawThrottle();
  }
  if (!$('alert').hidden && performance.now() > ui.alertUntil) $('alert').hidden = true;
  if (ui.over && performance.now() > ui.over && !isOpen() && !ui.cut) {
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

// HTMLに書いた data-icon の場所へ、印を描き入れる
document.querySelectorAll('[data-icon]').forEach((one) => { one.innerHTML = icon(one.dataset.icon); });
$('hand').firstElementChild.innerHTML = HAND;
$('veil').innerHTML = icon('sub', 'large');

try {
  H.startHelp({ told: () => save.told, keep: store, drilling: () => Boolean(drill) });
  H.addHelp({
    '#stage': () => (mode === 'dock' ? ['いまの艦', 'なぞると、回して見られる。'] : H.textOf('sea')),
    '#score': () => (battle.mode ? [MODES[battle.mode.id].name, `青が味方、赤が敵。${MODES[battle.mode.id].more}時計は残り時間。`] : ['戦いのようす', '青が味方、赤が敵の残り。敵を全滅させるか、下の線（中央の海域）を先に満たすと勝ち。']),
    '#mission': () => { const [name, text] = H.textOf(goalKey()); return [name, text + (battle.mission.hide ? '見つかりつづけると失敗。' : '')]; },
    '#seen': () => ['気づいている敵', `${seenText()}赤い目は正確につかまれているしるし。矢印は、いま見ている向きから見た方角。海や海図でも、その船に目の印が付く。`],
    '#heat': () => ['発見度', `${seenText()}赤い輪は、知られている度合い。${battle.mission.hide ? '一周すると失敗になる。' : ''}静かに深く離れると下がる。`],
    '#btn-weapon': () => (ui.weapon === 'missile' ? ['巡航ミサイル', '陸の基地を撃つ。押すと、魚雷に変わる。右上の数字は残り。'] : [TORPEDOES[ui.weapon].name, `${TORPEDOES[ui.weapon].text}。押すと、撃つ種類が変わる。右上の数字は残り。`]),
  });
  D.initDock({ save, store, onSortie: () => launch(), onDrill: () => launch({ drill: true }), onStory: (id, boat) => launch({ story: id, boat }), onGuide: () => showGuide(D.draw), onSetup: () => showSetup(D.draw), onDuel: () => N.showDuel() });
  N.setCalls({
    onStart: (duel) => { if (mode === 'battle') return; launch({ duel }); },
    onEnd: () => { if (mode === 'battle') home(); },
    record: () => save.count,
  });
  // 対戦サーバーが動いていれば「対戦」のボタンを出す。さそいの行き先（#room=合言葉）から来たら、すぐ部屋へ
  N.openForDuel().then((open) => {   // 返事がなければ、何も出さない
    D.openDuel(open);
    const [, code] = location.hash.match(/^#room=([A-Z0-9]{4})$/) || [];
    if (open && code) { history.replaceState(null, '', location.pathname); if (mode === 'dock') N.showDuel(code); }
  });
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
