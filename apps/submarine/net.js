// 無音潜航：通信対戦の、部屋の画面とサーバーとのやりとり。
// サーバーは workers/submarine/（Cloudflare）。戦いが始まったら、main.js に写し（mirror.js）を渡す。
import { SUBS, TIERS, SUB_ORDER, MAPS, MAP_ORDER, RULES, tierText } from './data.js';
import { $, dialog, closeDialog, isOpen, buzz } from './dialog.js';
import { makeMirror } from './mirror.js';
import { art } from './gallery.js';
import { icon } from './icons.js';
import * as A from './audio.js';

// サーバーの場所。確認用（#test）のときは、手元で動かしたサーバーにつなぐ
const SERVER = location.hash === '#test' ? 'http://localhost:8787' : 'https://submarine-duel.hbarcg.workers.dev';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // 読みまちがえやすい I O 0 1 は使わない
const random = (letters, n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (v) => letters[v % letters.length]).join('');
const NO = { none: 'その合言葉の部屋はありません', full: '部屋がいっぱいです', used: '', closed: '部屋が閉じました' };

let line = null;        // サーバーとの線
let room = null;        // { code, token, lobby, again }。部屋にいないときは null
let game = null;        // 対戦中の { mirror, last, sent, fresh }
let calls = null;       // main.js から渡される { onStart, onEnd, record }

// サーバーが動いているときだけ「対戦」のボタンを出す
export async function openForDuel() {
  try { return (await (await fetch(`${SERVER}/`)).text()) === 'ok'; } catch { return false; }
}
export const setCalls = (given) => { calls = given; };
export const playing = () => game;

const tell = (message) => { if (line && line.readyState === 1) line.send(JSON.stringify(message)); };

// ─────────────────────────────── つなぐ・切れたらつなぎ直す

function connect(create = false) {
  const { code, token } = room;
  const now = new WebSocket(`${SERVER.replace(/^http/, 'ws')}/${code}?token=${token}${create ? '&new' : ''}`);
  line = now;
  now.onopen = () => { if (room) room.tries = 0; };
  now.onmessage = ({ data }) => { if (line === now) take(JSON.parse(data)); };
  now.onclose = () => {
    if (line !== now || !room) return;
    line = null;
    room.tries = (room.tries || 0) + 1;
    if (room.tries > 12) { lose('つながりませんでした'); return; }
    if (!game && !room.resting) wait('つなぎ直しています');
    setTimeout(retry, Math.min(4000, 500 * room.tries));
  };
}
const retry = () => { if (room && !line) connect(); };
// 別のアプリから戻ってきたら、すぐにつなぎ直す
document.addEventListener('visibilitychange', () => { if (!document.hidden && room) { room.tries = 0; retry(); } });
function lose(why) {
  const { resting } = room;
  leave();
  if (resting) return;   // 結果の画面を見ている。「もう一戦」を押したときに、入り口から始める
  calls.onEnd();
  if (why) message(why);
}
// 部屋を出る
export function leave() {
  tell({ c: 'quit' });
  const old = line;
  line = null;
  room = null;
  game = null;
  if (old) setTimeout(() => old.close(), 200);
}

function take(m) {
  if (m.k === 'no') {
    if (m.why === 'none' && room.made && !game && !room.resting) { line.onclose = null; connect(true); return; }   // 自分の部屋が、留守のあいだに閉じていた
    if (m.why === 'used') { room.code = random(LETTERS, 4); line.onclose = null; connect(true); return; }   // 同じ合言葉の部屋があった
    lose(NO[m.why] || 'つながりませんでした');
  } else if (m.k === 'lobby') {
    if (m.foe && !(room.lobby && room.lobby.foe)) { A.cue('contact'); buzz([80, 60, 80]); }   // 相手が来た
    if (m.host) room.made = true;
    room.lobby = m;
    // 長く切れているあいだに、対戦が終わっていた
    if (game && !m.playing && !game.mirror.battle.result) { lose('通信が切れて、対戦は終わりました'); return; }
    if (!game && !room.resting) showRoom();
  } else if (m.k === 'start') {
    if (game && game.seed === m.seed) return;   // つなぎ直しただけ。いまの写しを使いつづける
    room.resting = false;
    game = { seed: m.seed, mirror: makeMirror(m), events: [], begins: performance.now() + m.wait * 1000, seen: performance.now() + m.wait * 1000, sent: '', sentAt: 0, away: false };
    if (isOpen()) closeDialog();
    calls.onStart(game.mirror);
  } else if (m.k === 's' && game) {
    game.events.push(...game.mirror.take(m, game.auto));
    game.seen = performance.now();
    game.away = Boolean(m.away);
  }
}

// ─────────────────────────────── 対戦中（main.js から毎コマ呼ばれる）

// 動きだすまでの残りの秒数
export const countdown = () => Math.max(0, Math.ceil((game.begins - performance.now()) / 1000));
// 時間を進めて、起きたことを返す
export function flow(dt, sdt) {
  if (performance.now() - game.seen < 1500) game.mirror.flow(sdt, dt);   // 知らせが止まったら、勝手に進めない
  const events = game.events;
  game.events = [];
  return events;
}
// 通信のようす。困ったことがあるときだけ言葉を返す
export const trouble = () => (performance.now() - game.seen > 1500 ? 'つなぎ直しています' : game.away ? '相手を待っています' : '');

// 舵や深さを、変わったときだけ送る
export function steer(me, ui) {
  game.auto = ui.auto;
  const round = (v, n) => (v === null ? null : Math.round(v * n) / n);
  const now = ui.auto
    ? { c: 'ctl', mend: me.mend, auto: true, stance: ui.stance, target: ui.target, way: ui.waypoint && { x: Math.round(ui.waypoint.x), z: Math.round(ui.waypoint.z) } }
    : { c: 'ctl', mend: me.mend, auto: false, order: round(me.order, 100), helm: round(me.helm, 20), course: round(me.course, 100), deep: Math.round(me.orderDepth), silent: me.silent, blow: me.blow };
  const text = JSON.stringify(now);
  const time = performance.now();
  if ((text === game.sent && time - game.sentAt < 2000) || time - game.sentAt < 100) return;
  Object.assign(game, { sent: text, sentAt: time });
  tell(now);
}
export const act = (name, more = {}) => tell({ c: name, ...more });
// 対戦が終わったあと。部屋には残っているので、そのまま再戦できる
export function finished() { game = null; room.resting = true; }
export function rematch() { if (!room) { showDuel(); return; } room.resting = false; if (room.lobby) showRoom(); else wait('待っています'); }

// ─────────────────────────────── 画面

const quitRow = `<button type="button" data-id="leave" data-help="duel:leave" aria-label="やめる">${icon('home', 'large')}</button>`;
function message(text) { dialog(`<div class="about"><h2>対戦</h2><p>${text}</p></div><div class="row"><button type="button" class="main" data-id="ok">閉じる</button></div>`, { onPress: closeDialog }); }
function wait(text) { dialog(`<div class="about"><h2>対戦</h2><p>${text}…</p></div><div class="row">${quitRow}</div>`, { onPress: () => { leave(); closeDialog(); } }); }

function enter(code, create) {
  room = { code, made: create, token: random('abcdefghijkmnpqrstuvwxyz23456789', 24), lobby: null, resting: false };
  wait('つないでいます');
  connect(create);
}

// 入り口：部屋を作るか、合言葉で入る
export function showDuel(code = '') {
  const { duels, duelWins } = calls.record();
  dialog(`<div class="about"><h2>対戦</h2>${duels ? `<p class="record" data-help="duel:record">${icon('flag', 'gold')}${duelWins}勝　${duels}戦</p>` : ''}</div>
    <div class="door"><button type="button" class="go" data-id="make" data-help="duel:make">${icon('flag')}部屋を作る</button>
    <p>または</p>
    <label data-help="duel:code"><input id="duel-code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="合言葉" aria-label="合言葉" value="${/^[A-Z0-9]{4}$/.test(code) ? code : ''}"></label>
    <button type="button" class="${code ? 'main' : ''}" data-id="join" data-help="duel:join">${icon('anchor')}入る</button></div>
    <div class="row"><button type="button" data-id="close">閉じる</button></div>`, {
    onPress: ({ id }) => {
      if (id === 'close') closeDialog();
      if (id === 'make') enter(random(LETTERS, 4), true);
      if (id === 'join') {
        const typed = $('duel-code').value.trim().toUpperCase();
        if (/^[A-HJ-NP-Z2-9]{4}$/.test(typed)) enter(typed, false); else { $('duel-code').focus(); buzz(60); }
      }
    },
  });
}

const link = () => `${location.origin}${location.pathname}#room=${room.code}`;
async function invite(button) {
  try {
    if (navigator.share) await navigator.share({ title: '無音潜航', text: `無音潜航の対戦　合言葉 ${room.code}`, url: link() });
    else { await navigator.clipboard.writeText(link()); button.innerHTML = `${icon('check')}写した`; }
  } catch { /* 共有をやめたとき */ }
}

let scroll = 0;
function showRoom() {
  const { lobby } = room;
  const { you, foe, host, tier, many, map } = lobby;
  const locked = host ? '' : 'disabled';
  const list = document.querySelector('#dialog .riders');
  if (list) scroll = list.scrollLeft;
  const seat = (one, name, kind) => `<div class="seat ${kind} ${one && one.ready ? 'set' : ''}"><small>${name}${one && you.wins + ((foe && foe.wins) || 0) ? `　${one.wins}勝` : ''}</small>${one ? `${one.boat ? `${art(`boat:${one.boat}:black:0`, '', SUBS[one.boat].name)}<b>${SUBS[one.boat].name}</b>` : `<span class="nobody secret">${icon('sub', 'large')}</span><b>？</b>`}<i>${one.here ? (one.ready ? `${icon('check')}準備よし` : 'えらび中') : 'はなれています'}</i>` : `<span class="nobody">${icon('sub', 'large')}</span><i>待っています</i>`}</div>`;
  dialog(`<div class="room"><p class="code" data-help="duel:code"><small>合言葉</small><b>${lobby.code}</b>${foe ? '' : `<button type="button" data-id="invite" data-help="duel:invite">${icon('share')}さそう</button>`}</p>
    <div class="seats">${seat(you, 'あなた', 'ally')}${seat(foe, '相手', 'foe')}</div>
    <div class="rules"><span data-help="duel:many"><button type="button" data-many="${many - 1}" aria-label="隻数を減らす" ${host && many > 1 ? '' : 'disabled'}>−</button><b>${many} 対 ${many}</b><button type="button" data-many="${many + 1}" aria-label="隻数を増やす" ${host && many < RULES.team ? '' : 'disabled'}>＋</button></span>
      <button type="button" class="pic" data-map="${['any', ...MAP_ORDER][(MAP_ORDER.indexOf(map) + 2) % (MAP_ORDER.length + 1)]}" data-help="duel:map" ${locked}>${map === 'any' ? icon('dice') : art(`map:${map}`)}<b>${map === 'any' ? 'おまかせ' : MAPS[map].name}</b></button></div>
    <div class="tiers" data-help="duel:tier">${[1, 2, 3, 4, 5].map((one) => `<button type="button" data-tier="${one}" aria-pressed="${one === tier}" ${locked}>${tierText(one)}</button>`).join('')}</div>
    <div class="riders">${SUB_ORDER.filter((id) => TIERS[id] === tier).map((id) => `<button type="button" data-boat="${id}" data-say="${SUBS[id].name}|${SUBS[id].text}" aria-pressed="${id === you.boat}">${art(`boat:${id}:black:0`, '', SUBS[id].name)}<small>${SUBS[id].name}</small></button>`).join('')}</div>
    <div class="row">${quitRow}<button type="button" class="main" data-id="ready" data-help="duel:ready">${you.ready ? '選びなおす' : `${icon('check')}準備よし`}</button></div></div>`, {
    onPress: ({ id, tier: grade, boat, many: ships, map: sea }, button) => {
      if (id === 'leave') { leave(); closeDialog(); }
      if (id === 'invite') invite(button);
      if (id === 'ready') tell({ c: 'ready', on: !you.ready });
      if (grade) tell({ c: 'tier', tier: Number(grade) });
      if (ships) tell({ c: 'rule', many: Number(ships) });
      if (sea) tell({ c: 'rule', map: sea });
      if (boat) tell({ c: 'boat', id: boat });
    },
  });
  const riders = document.querySelector('#dialog .riders');
  if (list) riders.scrollLeft = scroll;
}
// 部屋で待つあいだ、線が切られないように、ときどき合図を送る（サーバーは、合図が来るたびに計算の持ち時間が戻る）
setInterval(() => { if (room && !game) tell({ c: 'hi' }); }, 5000);

export function crewTable(crew) {
  const row = (one) => `<tr class="${one.dead ? 'gone' : ''} ${one.you ? 'you' : ''}"><td>${one.you ? 'あなた　' : one.pilot ? '相手　' : ''}${SUBS[one.type].name}${one.dead ? `（${one.dead}）` : ''}</td>${one.stats.map((n) => `<td>${n}</td>`).join('')}</tr>`;
  return [true, false].map((own) => `<table class="crew"><tr><th>${own ? '味方' : '敵'}</th><th>発射</th><th>命中</th><th>撃沈</th></tr>${crew.filter((one) => one.own === own).map(row).join('')}</table>`).join('');
}
