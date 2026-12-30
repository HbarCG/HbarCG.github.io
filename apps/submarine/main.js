// 無音潜航：全体の進行・操作・母港の画面・保存。
import { SUBS, SUB_ORDER, ZONES, TORPEDOES, GEAR, GEAR_SLOTS, MAPS, MAP_ORDER, SKILLS, TELEGRAPH, RULES } from './data.js';
import { createBattle, step, fire, ping, dropDecoy, reward, readyTubes, maxSpeed, cavitationSpeed, towedReady, bearingTo, flat, wrap, clamp, health, waterLimit } from './engine.js';
import { think } from './ai.js';
import { makeRosters } from './roster.js';
import * as V from './view.js';
import * as C from './chart.js';
import * as A from './audio.js';

const $ = (id) => document.getElementById(id);
const KEY = 'submarine-save';

// ─────────────────────────────── 保存（この端末のブラウザだけに残る）

const fresh = () => ({ merit: 0, owned: ['kilo'], pick: 'kilo', gear: [], fit: {}, map: 'any', level: 'normal', rate: 4, fights: 0, wins: 0, sinks: 0, learned: false });
let save = fresh();
try { save = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* 読めなければ最初から */ }
if (!SUBS[save.pick] || !save.owned.includes(save.pick)) save.pick = 'kilo';
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 保存できなくても遊べる */ } };

let mode = 'dock';          // dock / battle
let looking = save.pick;    // 母港で眺めている艦
let battle = null;
let me = null;
let paused = false;
let ui = null;              // 戦いのあいだの、操作の状態
const view = { bearing: 0, offset: 0, pitch: 0.2, far: 200, subject: null, jump: true };

// ─────────────────────────────── 母港

const bars = (spec) => [
  ['速力', spec.vmax / 41, `${spec.vmax}ノット`],
  ['静かさ', (126 - spec.noise) / 28, spec.noise < 102 ? 'とても静か' : spec.noise < 106 ? '静か' : spec.noise < 115 ? 'ふつう' : 'うるさい'],
  ['聴音', (Math.max(spec.ear, spec.towed) - 14) / 15, spec.towed ? '曳航あり' : '艦首のみ'],
  ['深度', spec.test / 490, `${spec.test}m`],
  ['耐久', clamp((spec.reserve / spec.hull) * 1.2 + Math.log10(spec.disp / 1000) * 0.18, 0, 1), spec.reserve > 0.2 ? '1発に耐える' : 'もろい'],
  ['発射管', (spec.tubes / 8) * (62 / spec.reload) ** 0.5, `${spec.tubes}門`],
];

function drawDock() {
  const spec = SUBS[looking];
  const owned = save.owned.includes(looking);
  const fit = save.fit[looking] || [];
  $('merit').innerHTML = `戦功 <b>${save.merit}</b>`;
  $('dock-body').innerHTML = `
    <div class="boat-name"><h2>${spec.full}</h2><span>${spec.nation}・${spec.kind}・全長${spec.length}m・${spec.disp.toLocaleString()}トン</span></div>
    <p class="boat-text">${spec.text}</p>
    <dl class="stats">${bars(spec).map(([name, value, text]) => `<div><dt>${name}</dt><dd class="bar"><i style="width:${Math.round(clamp(value, 0.05, 1) * 100)}%"></i></dd><dd>${text}</dd></div>`).join('')}</dl>
    <div class="fleet">${SUB_ORDER.map((id) => `<button type="button" data-boat="${id}" class="${save.owned.includes(id) ? '' : 'locked'}" aria-pressed="${id === looking}">${SUBS[id].name}<small>${save.owned.includes(id) ? SUBS[id].role : `戦功 ${SUBS[id].cost}`}</small></button>`).join('')}</div>
    <div class="sortie">
      <button type="button" data-do="gear">装備<small>${owned ? `${fit.length}/${GEAR_SLOTS}` : '未配備'}</small></button>
      <button type="button" data-do="map">海域<small>${save.map === 'any' ? 'おまかせ' : MAPS[save.map].name}</small></button>
      <button type="button" data-do="level">敵の腕<small>${SKILLS[save.level].name}</small></button>
      <button type="button" data-do="guide">手引き<small>音 ${A.isOn() ? '入' : '切'}</small></button>
      ${owned ? '<button type="button" class="go" data-do="go">出撃</button>' : `<button type="button" class="go" data-do="buy" ${save.merit < spec.cost ? 'disabled' : ''}>${save.merit < spec.cost ? `あと戦功 ${spec.cost - save.merit} で配備` : `戦功 ${spec.cost} で配備する`}</button>`}
    </div>`;
  const picked = $('dock-body').querySelector('.fleet [aria-pressed="true"]');
  if (picked) { const row = picked.parentElement; row.scrollLeft = picked.offsetLeft - row.clientWidth / 2 + picked.clientWidth / 2; }
}

$('dock-body').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  A.wake();
  A.cue('tap');
  if (button.dataset.boat) {
    looking = button.dataset.boat;
    if (save.owned.includes(looking)) { save.pick = looking; store(); }
    V.showDock(looking);
    drawDock();
    return;
  }
  const act = button.dataset.do;
  if (act === 'go') sortie();
  if (act === 'buy' && save.merit >= SUBS[looking].cost) { save.merit -= SUBS[looking].cost; save.owned.push(looking); save.pick = looking; store(); A.cue('bell'); drawDock(); }
  if (act === 'guide') showGuide(() => drawDock());
  if (act === 'map') choose('海域をえらぶ', [['any', { name: 'おまかせ', text: '3つの海域から、出撃のたびに変わる。' }], ...MAP_ORDER.map((id) => [id, MAPS[id]])], save.map, (id) => { save.map = id; store(); drawDock(); });
  if (act === 'level') choose('敵の艦長の腕', Object.entries(SKILLS).map(([id, one]) => [id, { name: one.name, text: `${one.text}。戦功 ${one.pay} 倍` }]), save.level, (id) => { save.level = id; store(); drawDock(); });
  if (act === 'gear') showGear();
});

// ─────────────────────────────── 窓

let closing = null;
let before = null;
function dialog(html, onClose = null) {
  before ||= document.activeElement;
  closing = onClose;
  $('dialog').innerHTML = `<div class="box">${html}</div>`;
  $('dialog').hidden = false;
  const first = $('dialog').querySelector('button');
  if (first) first.focus({ preventScroll: true });
  $('dialog').firstElementChild.scrollTop = 0;
}
function closeDialog() {
  $('dialog').hidden = true;
  const then = closing;
  closing = null;
  if (before && before.isConnected) before.focus({ preventScroll: true });
  before = null;
  if (then) then();
}
const onDialog = (handler) => { $('dialog').onclick = (event) => { const button = event.target.closest('button'); if (button) { A.wake(); A.cue('tap'); handler(button.dataset); } }; };

function choose(title, items, now, pick) {
  dialog(`<h2>${title}</h2><div class="picks">${items.map(([id, one]) => `<button type="button" data-id="${id}" aria-pressed="${id === now}">${one.name}<small>${one.text}</small></button>`).join('')}</div>`);
  onDialog(({ id }) => { closeDialog(); pick(id); });
}

function showGear() {
  const owned = save.owned.includes(looking);
  const fit = save.fit[looking] || [];
  dialog(`<h2>装備</h2><p>手に入れた装備は、どの艦にも積める。1隻に${GEAR_SLOTS}つまで。　戦功 <b>${save.merit}</b></p>
    <div class="picks">${Object.entries(GEAR).map(([id, one]) => {
    const have = save.gear.includes(id);
    const on = fit.includes(id);
    return `<button type="button" data-id="${id}" aria-pressed="${on}" ${!have && save.merit < one.cost ? 'disabled' : ''}>${one.name}（${on ? '積んでいる' : have ? (owned ? '積む' : '所有') : `戦功 ${one.cost}`}）<small>${one.text}</small></button>`;
  }).join('')}</div><div class="row"><button type="button" class="main" data-id="close">閉じる</button></div>`, drawDock);
  onDialog(({ id }) => {
    if (id === 'close') { closeDialog(); return; }
    if (!save.gear.includes(id)) { save.merit -= GEAR[id].cost; save.gear.push(id); }
    if (owned) {
      const now = save.fit[looking] || [];
      save.fit[looking] = now.includes(id) ? now.filter((one) => one !== id) : [...now, id].slice(-GEAR_SLOTS);
    }
    store();
    const scroll = $('dialog').firstElementChild.scrollTop;
    showGear();
    $('dialog').firstElementChild.scrollTop = scroll;
  });
}

function showGuide(then) {
  dialog(`<h2>操艦の手引き</h2>
    <p>7隻対7隻。敵を全滅させるか、中央の<b>管制海域</b>を確保すれば勝ち。海の中では何も見えない。頼りは音だけ。</p>
    <h3>聞く</h3><p>敵の音が聞こえると、まず方位だけがわかる。聞きつづけると距離と動きが割り出され、赤い輪が満ちていく。自分が針路を変えながら聞くと早くまとまる。真後ろは死角で、速く走ると自分の音で耳がふさがる。</p>
    <h3>聞かれない</h3><p>速力を上げると泡（キャビテーション）が出て、遠くまで聞こえる。深いほど泡は出にくい。水温の境目（<b>躍層</b>、深度計の点線）の反対側へ潜ると、音がさえぎられる。海山の陰も使える。</p>
    <h3>撃つ</h3><p>輪が半分をこえたら発射。魚雷は電線でつながり、最新の照準へ自動で導かれる。急に曲がるか21ノットをこえると線が切れる。撃った音で位置を知られるので、撃ったら動く。標的がないときは、見ている方角へ撃つ。</p>
    <h3>探信</h3><p>音を打って、返りで正確な位置を知る。ただし、打った側の居場所も敵に知られる。</p>
    <h3>よける</h3><p>魚雷の音がしたら、囮を落とし、魚雷を横に見る向きへ曲がり、躍層の反対側へ逃げる。</p>
    <h3>沈む</h3><p>HPはない。当たると破れ目から水が入り、重くなる。艦の図の下の帯が白い印をこえると、走っていないと深さを保てない。右端で沈没。危ないときは「浮上」でタンクの水を吹き出す（2回まで）。試験深度をこえて潜ると船体がきしみ、やがて圧壊する。</p>
    <h3>キーボード</h3><dl class="keys"><dt>W S</dt><dd>速力</dd><dt>A D</dt><dd>舵</dd><dt>R F</dt><dd>浅く・深く</dd><dt>スペース</dt><dd>発射</dd><dt>T / 1 2 3</dt><dd>標的 / 魚雷の種類</dd><dt>G C V B</dt><dd>探信・囮・無音・浮上</dd><dt>M X P</dt><dd>海図・時間の速さ・中断</dd><dt>マウス</dt><dd>ドラッグで見回す、ホイールで近づく</dd></dl>
    <h3>本物とのちがい</h3><p>艦の大きさと速力は公表値、静かさやソナーの力は推定値。音の伝わり方・浸水・浮力は実際の式を簡単にして計算している。遊びやすさのため、時間は4倍で進み、海の中は実際（数十m）より遠くまで見え、魚雷は味方には当たらない。</p>
    <div class="row"><button type="button" data-id="sound">音を${A.isOn() ? '切る' : '入れる'}</button><button type="button" class="main" data-id="close">閉じる</button></div>`, then);
  onDialog(({ id }) => {
    if (id === 'sound') { A.setOn(!A.isOn()); A.cue('bell'); $('dialog').querySelector('[data-id="sound"]').textContent = `音を${A.isOn() ? '切る' : '入れる'}`; } else closeDialog();
  });
}

// ─────────────────────────────── 出撃

function sortie(options = {}) {
  const type = save.pick;
  const mapId = options.map || (save.map === 'any' ? MAP_ORDER[Math.floor(Math.random() * MAP_ORDER.length)] : save.map);
  battle = createBattle({ mapId, seed: options.seed || Math.floor(Math.random() * 1e9), rosters: makeRosters(type, Math.random), playerGear: save.fit[type] || [] });
  [me] = battle.subs;
  ui = { weapon: 'fast', target: null, waypoint: null, chart: false, near: false, helmPad: null, fallClock: 0, slowClock: 0, alertUntil: 0, camera: null, over: false, hint: save.learned ? -1 : 0, hintAt: 0, level: save.level, rush: false };
  V.endOffset();
  V.startBattle(battle);
  C.drawSheet(battle.ocean);
  C.clearFall();
  Object.assign(view, { offset: 0.35, pitch: 0.2, far: 60 + me.spec.length * 1.15, subject: me, jump: true });
  mode = 'battle';
  paused = false;
  $('dock').hidden = true;
  $('hud').hidden = false;
  $('log').innerHTML = '';
  $('alert').hidden = true;
  $('btn-cam').hidden = true;
  $('chart').hidden = true;
  $('btn-weapon').hidden = false;
  $('r-power-row').hidden = !me.spec.battery;
  $('btn-rate').textContent = `×${save.rate}`;
  drawThrottle();
  say(`${MAPS[mapId].name}　躍層は${battle.ocean.map.layer}m`);
  A.cue('bell');
}

function home() {
  mode = 'dock';
  battle = null;
  me = null;
  A.hush();
  $('hud').hidden = true;
  $('chart').hidden = true;
  $('dock').hidden = false;
  $('marks').getContext('2d').clearRect(0, 0, 9999, 9999);
  looking = save.pick;
  V.showDock(looking);
  drawDock();
}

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
    case 'torpedo': if (me.dead) break; alertText(`魚雷音！　方位${C.degrees(event.bearing)}`); say(`魚雷音　方位${C.degrees(event.bearing)}`, 'bad'); A.cue('alarm'); break;
    case 'locked': if (me.dead) break; alertText('魚雷に捕捉された　囮を'); A.cue('locked'); break;
    case 'pinged': if (me.dead) break; alertText(`探信音を受けた　方位${C.degrees(event.bearing)}`); A.cue('pinged'); break;
    case 'echo': say(`反響あり　${event.track.target.spec.name}　${C.range(flat(me, event.track))}`, 'good'); A.cue('echo'); break;
    case 'ping': if (mine) A.cue('ping'); else if (ally) say(`${sub.name}が探信音を打った`); break;
    case 'fire': if (mine) A.cue(event.torpedo.kind === 'shkval' ? 'shkval' : 'fire'); break;
    case 'decoy': if (mine) { A.cue('decoy'); say('囮を放出'); } break;
    case 'ground': if (mine) { alertText('海底に接触'); A.cue('ground'); } break;
    case 'creak': if (mine) { A.cue('creak'); if (event.strain > 0.3) alertText('船体がきしんでいる　深すぎる'); } break;
    case 'explosion': V.blast(event.x, event.z, event.depth, event.onSub); A.cue(Math.hypot(event.x - me.x, event.z - me.z) < 1600 ? 'boom' : 'far'); break;
    case 'hit':
      if (mine) alertText(`被雷　${ZONES[event.zone].name}に浸水`, false, 3.5);
      else if (event.owner === me) { alertText('命中', true); say(`${sub.spec.name}に命中`, 'good'); } else say(`${event.owner.name}の魚雷が${ally ? sub.name : sub.spec.name}に命中`, ally ? 'bad' : 'good');
      break;
    case 'sunk':
      V.burst(sub);
      if (mine) { alertText(event.cause === '航行不能' ? '総員退艦' : `${event.cause}　沈没`, false, 4); A.cue('implode'); ui.over = performance.now() + 3800; } else {
        const how = event.cause === '航行不能' ? '航行不能' : '沈没';
        say(ally ? `味方 ${sub.name}（${sub.spec.name}）${how}` : `敵 ${sub.spec.name} ${how}`, ally ? 'bad' : 'good');
        if (event.killer === me) alertText(`${sub.spec.name}を撃沈`, true, 3);
      }
      break;
    case 'implode': V.burst(sub, 260); A.cue('implode'); break;
    case 'end': ui.over = performance.now() + 2600; alertText(event.winner === me.team ? '勝利' : event.winner < 0 ? '引き分け' : '敗北', event.winner === me.team, 3); A.cue(event.winner === me.team ? 'win' : 'lose'); break;
    default:
  }
}

function showDeath() {
  dialog(`<h2 class="result">${me.cause === '航行不能' ? '総員退艦' : '沈没'}</h2><p>${{ 圧壊: '圧壊深度をこえ、船体が水圧に耐えきれなくなった。', 浸水: '入った水が予備浮力をこえ、浮いていられなくなった。', 航行不能: '重い浸水で潜れなくなり、乗員は海面で脱出した。' }[me.cause]}${me.hitBy ? `　攻撃したのは${me.hitBy.spec.name}。` : ''}</p>
    <div class="row"><button type="button" data-id="watch">戦いを見届ける</button><button type="button" class="main" data-id="skip">結果へ進む</button></div>`);
  onDialog(({ id }) => {
    closeDialog();
    if (id === 'skip') ui.rush = true;
    else { const mate = battle.subs.find((sub) => sub.team === me.team && !sub.dead); if (mate) { view.subject = mate; view.jump = true; } say('ほかの味方の艦に視点を移した'); }
  });
}

function showResult() {
  const { result } = battle;
  const pay = reward(battle, me, SKILLS[ui.level].pay);
  save.merit += pay.total;
  save.fights += 1;
  save.sinks += me.stats.sinks;
  if (result.winner === me.team) save.wins += 1;
  if (ui.hint !== 0) save.learned = true;
  store();
  A.hush();
  const table = (team) => `<table class="crew"><tr><th>${team ? '敵' : '味方'}</th><th>発射</th><th>命中</th><th>撃沈</th></tr>${battle.subs.filter((sub) => sub.team === team).map((sub) => `<tr class="${sub.dead ? 'gone' : ''} ${sub === me ? 'you' : ''}"><td>${sub === me ? 'あなた' : sub.name}　${sub.spec.name}${sub.dead ? `（${sub.cause}）` : ''}</td><td>${sub.stats.fired}</td><td>${sub.stats.hits}</td><td>${sub.stats.sinks}</td></tr>`).join('')}</table>`;
  const next = SUB_ORDER.map((id) => [id, SUBS[id]]).find(([id]) => !save.owned.includes(id));
  dialog(`<h2 class="result">${result.winner === me.team ? '勝利' : result.winner < 0 ? '引き分け' : '敗北'}</h2><p>${result.why}。</p>
    <table class="gain">${pay.lines.map(([name, n, value]) => `<tr><td>${name}${n > 1 ? `　${n}` : ''}</td><td>${Math.round(value)}</td></tr>`).join('')}<tr><td>戦功${SKILLS[ui.level].pay !== 1 ? `（${SKILLS[ui.level].name} ${SKILLS[ui.level].pay}倍）` : ''}</td><td>＋${pay.total}</td></tr></table>
    <p>手持ちの戦功は ${save.merit}。${next ? (save.merit >= next[1].cost ? `${next[1].name}を配備できる。` : `${next[1].name}の配備まであと ${next[1].cost - save.merit}。`) : ''}</p>
    ${table(0)}${table(1)}
    <div class="row"><button type="button" data-id="again">同じ艦で再出撃</button><button type="button" class="main" data-id="home">母港へ</button></div>`);
  onDialog(({ id }) => { closeDialog(); if (id === 'again') sortie(); else home(); });
}

// 艦を失ったあと、残りの戦いを画面に映さず計算だけで終わらせる
function rush() {
  const until = performance.now() + 30;
  while (!battle.result && performance.now() < until) {
    for (const sub of battle.subs) if (!sub.dead) think(battle, sub, 0.25, ui.level);
    step(battle, 0.25);
    battle.events.length = 0;
  }
  if (battle.result) { ui.rush = false; ui.over = false; ui.done = true; showResult(); }
}

function pause() {
  if (mode !== 'battle' || paused || !$('dialog').hidden) return;
  paused = true;
  A.rest(true);
  dialog(`<h2>中断中</h2><p>深度${Math.round(me.depth)}m、経過 ${Math.floor(battle.time / 60)}分。</p><div class="row"><button type="button" data-id="guide">操艦の手引き</button><button type="button" data-id="sound">音を${A.isOn() ? '切る' : '入れる'}</button><button type="button" data-id="quit">戦いをやめる</button><button type="button" class="main" data-id="go">続ける</button></div>`, () => { paused = false; A.rest(false); });
  onDialog(({ id }) => {
    if (id === 'go') closeDialog();
    if (id === 'sound') { A.setOn(!A.isOn()); $('dialog').querySelector('[data-id="sound"]').textContent = `音を${A.isOn() ? '切る' : '入れる'}`; }
    if (id === 'guide') { closing = null; showGuide(() => { paused = false; pause(); }); }
    if (id === 'quit') { closeDialog(); home(); }
  });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ─────────────────────────────── 操艦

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
slider($('diver'), (x, y) => { me.orderDepth = clamp(Math.round((y * deepest()) / 5) * 5, 15, me.spec.crush); if (me.blow && me.orderDepth > 30) me.blow = false; });
slider($('helm'), (x) => { const v = clamp((x - 0.5) * 2.4, -1, 1); ui.helmPad = Math.abs(v) < 0.08 ? 0 : v; ui.waypoint = null; }, () => { ui.helmPad = null; });

function setSilent(value) {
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
  me.air -= 1;
  me.blow = true;
  setSilent(false);
  say('メインタンク・ブロー');
  A.cue('blow');
}
const actions = {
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

$('hint').querySelector('button').addEventListener('click', () => { ui.hint = -1; save.learned = true; store(); $('hint').hidden = true; });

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
  else { view.offset = wrap(view.offset + dx * 0.0055); view.pitch = clamp(view.pitch + dy * 0.0045, -0.7, 1.35); }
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
  if (!$('dialog').hidden) return;
  const { code } = event;
  if (code === 'Escape') { if (ui.chart) showChart(false); else pause(); return; }
  held.add(code);
  const run = { KeyW: () => order(notch() + 1), ArrowUp: () => order(notch() + 1), KeyS: () => order(notch() - 1), ArrowDown: () => order(notch() - 1), Space: shoot, KeyT: nextTarget, KeyG: actions.ping, KeyC: actions.decoy, KeyV: actions.silent, KeyB: blow, KeyM: () => showChart(!ui.chart), KeyX: actions.rate, KeyP: pause, Digit1: () => { ui.weapon = 'fast'; }, Digit2: () => { ui.weapon = 'quiet'; }, Digit3: () => { if (me.spec.shkval) ui.weapon = 'shkval'; } }[code];
  if (run) { event.preventDefault(); if (!event.repeat) run(); }
  if (['ArrowLeft', 'ArrowRight'].includes(code)) event.preventDefault();
});
window.addEventListener('keyup', (event) => { held.delete(event.code); if (event.code === 'Space' && mode === 'battle' && $('dialog').hidden) event.preventDefault(); });
window.addEventListener('blur', () => held.clear());

function steer(dt) {
  if (me.dead) return;
  const left = held.has('KeyA') || held.has('ArrowLeft');
  const right = held.has('KeyD') || held.has('ArrowRight');
  const helm = ui.helmPad !== null ? ui.helmPad : (right ? 1 : 0) - (left ? 1 : 0);
  const hands = ui.helmPad !== null || left || right;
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
});

// ─────────────────────────────── はじめての出撃の説明

const HINTS = [
  { text: 'まず前へ。左の「速力」を<b>原速</b>にする。黄色い印の付いた速さでは泡が出て、敵に聞かれやすい。', done: () => me.order >= 0.5 || battle.time > 100 },
  { text: '深度計の点線が水温の境目（躍層）。金の枠を点線より<b>下へ</b>動かして潜ると、浅い敵に聞かれにくくなる。', done: () => me.depth > battle.ocean.map.layer + 5 || battle.time > 260 },
  { text: '右上の<b>海図</b>を押し、中央の円（管制海域）の手前を押すと、そこへ向かう。', done: () => ui.waypoint || battle.time > 420 },
  { text: '敵の音を待つ。近づいたら<b>微速や半速</b>に落とすと、よく聞こえる。待つあいだは、右上の ×4 で時間を速められる。', done: () => me.tracks.size > 0 },
  { text: '音源を見つけた。赤い輪が満ちるほど、位置が正確になる。<b>舵を左右に切りながら</b>聞くと早い。', done: () => [...me.tracks.values()].some((track) => track.q > 0.5) },
  { text: '輪が半分をこえた。<b>発射</b>して、すぐに向きを変えて離れる。', done: () => me.stats.fired > 0 },
  { text: '魚雷音の警報が出たら、<b>囮</b>を落とし、最大速力で横へ逃げる。あとは艦長の判断しだい。', done: () => battle.time - ui.hintAt > 60 },
];
function teach() {
  if (ui.hint < 0) return;
  while (ui.hint < HINTS.length && HINTS[ui.hint].done()) { ui.hint += 1; ui.hintAt = battle.time; ui.drawn = false; }
  if (ui.hint >= HINTS.length || me.dead) { ui.hint = -1; save.learned = true; store(); $('hint').hidden = true; return; }
  if (!ui.drawn) { $('hint').querySelector('p').innerHTML = HINTS[ui.hint].text; $('hint').hidden = false; ui.drawn = true; }
}

// ─────────────────────────────── 計器

const put = (id, html) => { const element = $(id); if (element.dataset.now !== html) { element.dataset.now = html; element.innerHTML = html; } };
function gauges() {
  const track = me.tracks.get(ui.target);
  put('clock', `${String(Math.floor(battle.time / 60)).padStart(2, '0')}:${String(Math.floor(battle.time % 60)).padStart(2, '0')}`);
  for (const team of [0, 1]) put(`boats-${team}`, battle.subs.filter((sub) => sub.team === team).sort((a, b) => (team ? a.dead - b.dead : b.dead - a.dead)).map((sub) => `<i class="${sub.dead ? 'gone' : ''}"></i>`).join(''));
  battle.zone.points.forEach((points, team) => { $('hold').children[team].style.backgroundSize = `${points}% 100%, 100% 100%`; });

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
  const sdt = dt * save.rate;
  steer(dt);
  let left = sdt;
  while (left > 0.0001) {
    const now = Math.min(0.2, left);
    left -= now;
    for (const sub of battle.subs) if (sub !== me && !sub.dead) think(battle, sub, now, ui.level);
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
  if (mode === 'dock') { V.drawDock(dt, innerWidth < innerHeight ? 0.24 : 0.2); return; }
  if (ui.done) return;
  if (ui.rush) { alertText('戦いの続きを計算している', true, 1); rush(); return; }
  const stopped = paused || (!$('dialog').hidden && !me.dead);   // 沈んだあとは、窓を開いていても戦いは進む
  const sdt = stopped ? 0 : advance(dt);
  if (!view.subject.tubes && !battle.torpedoes.includes(view.subject)) backToBoat();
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
    teach();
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
  if (ui.over && performance.now() > ui.over && $('dialog').hidden) {
    ui.over = false;
    if (ui.chart) showChart(false);
    if (battle.result) { ui.done = true; showResult(); } else if (me.dead) showDeath();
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
  V.initView(stage);
  V.showDock(looking);
  drawDock();
  requestAnimationFrame(loop);
} catch (error) {
  console.error(error);
  $('dock-body').innerHTML = '<p class="loading">3Dを描けませんでした。ブラウザの設定で WebGL を使えるようにするか、別のブラウザで開いてください。</p>';
}

// 確認用：アドレスの最後に #test を付けると、コンソールから触れる
if (location.hash === '#test') window.submarine = { get battle() { return battle; }, get me() { return me; }, get ui() { return ui; }, get save() { return save; }, view, sortie, home, advance, frame, drawDock, store, V, showDock: (id) => { looking = id; V.showDock(id); drawDock(); } };
