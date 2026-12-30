// 無音潜航：母港の画面（出撃・艦・装備・箱・図鑑・任務）。
import { SUBS, SUB_ORDER, MAPS, MAP_ORDER, STAGES, stagePay } from './data.js';
import * as G from './growth.js';
import { $, esc, dialog, closeDialog, choose } from './dialog.js';
import { openOne, openAll, boxIcon, swatch } from './rewards.js';
import * as A from './audio.js';
import * as V from './view.js';

let save;
let store;
let calls;
let tab = 'home';
let looking = 'kilo';
let slot = 'sonar';
let more = 24;       // 装備の一覧に出す数

export function initDock(options) { ({ save, store } = options); calls = options; looking = save.pick; }
const look = () => { const boat = G.boatOf(save, looking); return { paint: boat.paint, kills: boat.kills }; };
export function enterDock() { looking = save.pick; tab = 'home'; V.showDock(looking, look()); draw(); }
export const dockShift = () => (tab === 'home' || tab === 'boat' ? 0.22 : 0.3);
const refresh3d = () => V.showDock(looking, look());
const boxCount = () => Object.values(save.boxes).reduce((sum, n) => sum + n, 0);
const tasksReady = () => save.tasks.filter((task) => G.taskDone(save, task) >= G.TASKS[task.id].n).length;
const meter = (value, all) => `<div class="meter"><i style="width:${Math.min(100, (value / all) * 100)}%"></i></div>`;
const title = (id) => { const boat = G.boatOf(save, id); return boat.name ? `${esc(boat.name)}<small>${SUBS[id].name}</small>` : SUBS[id].name; };

const stats = (spec) => [
  ['速力', spec.vmax / 45, `${spec.vmax.toFixed(0)}ノット`],
  ['静かさ', (126 - spec.noise) / 34, `${spec.noise.toFixed(1)}dB`],
  ['聴音', (Math.max(spec.ear, spec.towed) - 14) / 22, `${Math.max(spec.ear, spec.towed).toFixed(1)}dB`],
  ['試験深度', spec.test / 600, `${spec.test}m`],
  ['船殻', 1 - spec.hull * 0.6 + spec.reserve * 0.8 - 0.2, `浮力${Math.round(spec.reserve * 100)}%`],
  ['装填', 45 / spec.reload, `${Math.round(spec.reload)}秒・${spec.tubes}門`],
];

export function draw() {
  const rank = G.rankIndex(save.exp);
  const next = G.RANKS[rank + 1];
  $('wallet').innerHTML = `<span class="rank">${G.RANKS[rank][1]}${next ? meter(save.exp - G.RANKS[rank][0], next[0] - G.RANKS[rank][0]) : ''}</span><span>戦功 <b>${save.merit}</b></span><span>部品 <b>${save.parts}</b></span>`;
  const badge = { boat: save.owned.reduce((sum, id) => sum + (id === looking ? G.freePoints(G.boatOf(save, id)) : 0), 0), box: boxCount(), task: tasksReady() };
  $('tabs').innerHTML = [['home', '出撃'], ['boat', '艦'], ['gear', '装備'], ['box', '箱'], ['book', '図鑑'], ['task', '任務']].map(([id, name]) => `<button type="button" data-tab="${id}" aria-pressed="${id === tab}">${name}${badge[id] ? `<i>${badge[id]}</i>` : ''}</button>`).join('');
  $('dock').dataset.tab = tab;
  const body = $('dock-body');
  const scroll = body.dataset.tab === tab ? body.scrollTop : 0;
  body.dataset.tab = tab;
  body.innerHTML = { home, boat, gear, box, book, task }[tab]();
  body.scrollTop = scroll;
  const picked = body.querySelector('.fleet [aria-pressed="true"]');
  if (picked) { const row = picked.parentElement; row.scrollLeft = picked.offsetLeft - row.clientWidth / 2 + picked.clientWidth / 2; }
}

const fleet = () => `<div class="fleet">${SUB_ORDER.map((id) => { const have = save.owned.includes(id); return `<button type="button" data-boat="${id}" class="${have ? '' : 'locked'}" aria-pressed="${id === looking}">${SUBS[id].name}<small>${have ? `練度${G.boatOf(save, id).level}　${G.boatPower(save, id)}` : `戦功 ${SUBS[id].cost}`}</small></button>`; }).join('')}</div>`;
const buy = () => { const { cost } = SUBS[looking]; const short = cost - save.merit; return `<button type="button" class="go" data-do="buy" ${short > 0 ? 'disabled' : ''}>${short > 0 ? `あと戦功 ${short} で配備` : `戦功 ${cost} で配備する`}</button>`; };

function level(id) {
  const boat = G.boatOf(save, id);
  const need = G.levelNeed(boat.level);
  return `<div class="level"><span>${G.levelName(boat.level)}　練度 <b>${boat.level}</b></span>${meter(boat.level >= G.MAX_LEVEL ? 1 : boat.exp, boat.level >= G.MAX_LEVEL ? 1 : need)}<span>総合力 <b>${G.boatPower(save, id)}</b></span></div>`;
}

// ─────────────────────────────── 出撃

function home() {
  const spec = SUBS[looking];
  const have = save.owned.includes(looking);
  const news = !save.trained;
  return `<div class="boat-name"><h2>${title(looking)}</h2><span>${spec.nation}・${spec.kind}・${spec.role}</span></div>
    ${have ? level(looking) : ''}
    <p class="boat-text">${spec.text}</p>
    ${fleet()}
    <div class="sortie">
      <button type="button" data-do="stage">作戦　第${save.stage}段階<small>${STAGES[save.stage - 1]}</small></button>
      <button type="button" data-do="map">海域<small>${save.map === 'any' ? 'おまかせ' : MAPS[save.map].name}</small></button>
      <button type="button" data-do="setup">設定<small>音 ${A.isOn() ? '入' : '切'}</small></button>
      ${!have ? buy() : news ? '<button type="button" class="go" data-do="drill">訓練航海を始める<small>約4分・終わると軍需箱</small></button><button type="button" class="skip" data-do="go">訓練をとばして出撃</button>' : '<button type="button" class="go" data-do="go">出撃</button>'}
    </div>`;
}

// ─────────────────────────────── 艦（練度と強化・塗装・名前）

function boat() {
  const spec = SUBS[looking];
  if (!save.owned.includes(looking)) return `<div class="boat-name"><h2>${spec.full}</h2></div><p class="boat-text">${spec.text}</p>${fleet()}<div class="sortie">${buy()}</div>`;
  const one = G.boatOf(save, looking);
  const free = G.freePoints(one);
  const now = G.applyMods(spec, G.boatMods(save, looking));
  const base = stats(G.applyMods(spec));
  return `<div class="boat-name"><h2>${title(looking)}</h2><button type="button" class="text" data-do="name">名前をつける</button></div>
    ${level(looking)}${fleet()}
    <section><h3>強化　<span class="${free ? 'hot' : ''}">残り ${free} 点</span>${Object.keys(one.points).length ? '<button type="button" class="text" data-do="reset">振り直す</button>' : ''}</h3>
      <div class="trees">${Object.entries(G.TREES).map(([id, tree]) => {
    const n = one.points[id] || 0;
    return `<button type="button" data-tree="${id}" ${free && n < G.TREE_MAX ? '' : 'disabled'} class="${n >= G.TREE_MAX ? 'full' : ''}"><b>${tree.name}</b><span class="pips">${Array.from({ length: G.TREE_MAX }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span><small>${n >= G.TREE_MAX ? '極めた' : `1段ごとに ${Object.entries(tree.each).map(([key, value]) => G.statText(key, value)).join('・')}`}</small><small class="last">5段で ${Object.entries(tree.last).map(([key, value]) => G.statText(key, value)).join('・')}</small></button>`;
  }).join('')}</div></section>
    <section><h3>性能<small>うすい色が、強化と装備で伸びたぶん</small></h3><dl class="stats">${stats(now).map(([name, value, text], i) => `<div><dt>${name}</dt><dd class="bar"><i class="plus" style="width:${pct(value)}%"></i><i style="width:${pct(Math.min(base[i][1], value))}%"></i></dd><dd>${text}</dd></div>`).join('')}</dl></section>
    <section><h3>塗装<small>見た目だけが変わる</small></h3><div class="paints">${save.paints.map((id) => `<button type="button" data-paint="${id}" aria-pressed="${one.paint === id}">${swatch(id)}<small>${G.PAINTS[id].name}</small></button>`).join('')}</div></section>
    <p class="note">出撃 ${one.fights}回・撃沈 ${one.kills}隻。沈めた数は、セイルの横に白い印で残る。</p>`;
}
const pct = (v) => Math.round(Math.min(1, Math.max(0.04, v)) * 100);

// ─────────────────────────────── 装備

const color = (rarity) => `style="--r:${G.RARITY[rarity].color}"`;
const modText = (item) => Object.entries(G.gearMods(item)).map(([key, value]) => G.statText(key, value)).join('　');
const inUse = (uid) => Object.values(save.boats).some((one) => Object.values(one.fit).includes(uid));

function gear() {
  const one = G.boatOf(save, looking);
  const have = save.owned.includes(looking);
  const on = G.itemOf(save, one.fit[slot]);
  const list = save.items.filter((item) => G.GEAR[item.base].slot === slot).sort((a, b) => (b === on) - (a === on) || G.gearScore(b) - G.gearScore(a));
  const junk = save.items.filter((item) => item.rarity <= 1 && !item.plus && !inUse(item.id));
  return `<div class="boat-name"><h2>${title(looking)}</h2><span>総合力 ${G.boatPower(save, looking)}</span></div>
    ${fleet()}
    <div class="slots">${Object.entries(G.SLOTS).map(([id, info]) => { const item = G.itemOf(save, one.fit[id]); return `<button type="button" data-slot="${id}" aria-pressed="${id === slot}" ${item ? color(item.rarity) : ''}><small>${info.name}</small><b>${item ? `${G.GEAR[item.base].name}${item.plus ? `<u>+${item.plus}</u>` : ''}` : 'なし'}</b></button>`; }).join('')}</div>
    ${junk.length > 3 ? `<button type="button" class="wide" data-do="junk">使っていない並・良の装備 ${junk.length}個を分解（部品 ＋${junk.reduce((sum, item) => sum + G.scrapValue(item), 0)}）</button>` : ''}
    <div class="items">${list.slice(0, more).map((item) => {
    const base = G.GEAR[item.base];
    const used = item === on;
    const diff = G.gearScore(item) - (on ? G.gearScore(on) : 0);
    const max = item.plus >= G.MAX_PLUS;
    return `<div class="item ${used ? 'used' : ''}" ${color(item.rarity)}><p><span class="rare">${G.RARITY[item.rarity].name}</span><b>${base.name}${item.plus ? ` <u>+${item.plus}</u>` : ''}</b><span class="score">${G.gearScore(item)}${!used && have ? `<em class="${diff > 0 ? 'up' : 'down'}">${diff > 0 ? '＋' : ''}${diff}</em>` : ''}</span></p><p class="mods">${modText(item)}</p><p class="note">${base.text}</p>
      <div class="acts"><button type="button" data-fit="${item.id}" ${have ? '' : 'disabled'}>${used ? '外す' : '積む'}</button><button type="button" data-up="${item.id}" ${max || save.parts < G.upCost(item) ? 'disabled' : ''}>${max ? '最大' : `強化　部品${G.upCost(item)}`}</button><button type="button" data-scrap="${item.id}" ${inUse(item.id) ? 'disabled' : ''}>分解　＋${G.scrapValue(item)}</button></div></div>`;
  }).join('') || '<p class="empty">この場所に積める装備はまだない。出撃すると必ず箱がひとつ手に入る。</p>'}</div>
    ${list.length > more ? '<button type="button" class="wide" data-do="more">もっと見る</button>' : ''}`;
}

// ─────────────────────────────── 箱

function box() {
  return `<div class="boat-name"><h2>引き揚げた箱</h2></div>
    <p class="boat-text">出撃すると必ず1つ、勝てばもう1つ手に入る。任務・勲章・昇進でも増える。精鋭以上は、出ないままでも<b>あと${Math.max(1, G.PITY - save.dry)}箱</b>で必ず出る。</p>
    <div class="boxes">${Object.entries(G.BOXES).map(([id, one]) => `<div style="--c:${one.color}">${boxIcon(id)}<p><b>${one.name}</b>　${save.boxes[id]}個</p><p class="rates">${one.rates.map((rate, i) => (rate ? `<span ${color(i)}>${G.RARITY[i].name} ${+(rate * 100).toFixed(1)}%</span>` : '')).join('')}</p><button type="button" data-open="${id}" ${save.boxes[id] ? '' : 'disabled'}>開ける</button></div>`).join('')}</div>
    ${boxCount() > 1 ? `<div class="sortie"><button type="button" class="go" data-do="open">次々に開ける（${boxCount()}）</button></div>` : ''}
    <p class="note">1箱に、装備2つと部品。ときどき塗装。割合は装備1つごとのもの。お金で箱を買うことはできない。</p>`;
}

// ─────────────────────────────── 図鑑

function book() {
  const all = G.collection(save);
  const head = (name, key) => `<h3>${name}　<span>${all.parts[key][0]} / ${all.parts[key][1]}</span></h3>`;
  return `<div class="boat-name"><h2>図鑑　${all.percent}%</h2><span>戦功と経験 +${all.bonus}%</span></div>${meter(all.percent, 100)}
    <p class="note">5%埋まるごとに、戦いで得る戦功と経験が1%ずつ増える。</p>
    <section>${head('配備した艦', 'boats')}<div class="cells">${SUB_ORDER.map((id) => { const have = save.owned.includes(id); return `<div class="${have ? 'have' : ''}"><b>${SUBS[id].name}</b><small>${have ? `練度${G.boatOf(save, id).level}` : `戦功 ${SUBS[id].cost}`}</small></div>`; }).join('')}</div></section>
    <section>${head('沈めた艦', 'prey')}<div class="cells">${SUB_ORDER.map((id) => { const n = save.prey[id] || 0; return `<div class="${n ? 'have' : ''}"><b>${n ? SUBS[id].name : '？？？'}</b><small>${n ? `${n}隻` : 'まだ沈めていない'}</small></div>`; }).join('')}</div></section>
    <section>${head('装備', 'gear')}<p class="note">同じ装備でも、希少さごとに登録される。</p><div class="cells">${G.GEAR_IDS.map((id) => { const seen = save.seen[id] || []; const { only } = G.GEAR[id]; return `<div class="${seen.length ? 'have' : ''}"><b>${seen.length ? G.GEAR[id].name : only ? '伝説の一品' : '？？？'}</b><span class="seen">${G.RARITY.map((rare, i) => (only && i < 4 ? '' : `<i class="${seen.includes(i) ? 'on' : ''}" style="--r:${rare.color}" title="${rare.name}"></i>`)).join('')}</span></div>`; }).join('')}</div></section>
    <section>${head('塗装', 'paints')}<div class="cells">${G.PAINT_IDS.map((id) => { const have = save.paints.includes(id); return `<div class="${have ? 'have' : ''}" ${color(G.PAINTS[id].rarity)}><b>${have ? `${swatch(id)}${G.PAINTS[id].name}` : '？？？'}</b><small>${have ? G.PAINTS[id].text : `${G.RARITY[G.PAINTS[id].rarity].name}の塗装`}</small></div>`; }).join('')}</div></section>
    <section>${head('勲章', 'medals')}<div class="cells">${Object.entries(G.MEDALS).map(([id, medal]) => { const have = save.medals.includes(id); return `<div class="medal ${have ? 'have' : ''}"><b>${medal.name}</b><small>${medal.text}</small>${have ? '' : `<small>${Math.min(medal.n, medal.now(save))} / ${medal.n}　${G.BOXES[medal.box].name}</small>`}</div>`; }).join('')}</div></section>`;
}

// ─────────────────────────────── 任務

function task() {
  return `<div class="boat-name"><h2>任務</h2><span>期限はない</span></div>
    <div class="items">${save.tasks.map((one, i) => { const info = G.TASKS[one.id]; const n = G.taskDone(save, one); const done = n >= info.n; return `<div class="item ${done ? 'used' : ''}" style="--r:${done ? '#ffc545' : '#5f8a8c'}"><p><b>${info.text}</b><span class="score">${n} / ${info.n}</span></p>${meter(n, info.n)}<div class="acts"><span>${boxIcon(info.box)}${G.BOXES[info.box].name}と部品${info.parts}</span><button type="button" data-claim="${i}" class="${done ? 'main' : ''}" ${done ? '' : 'disabled'}>受け取る</button></div></div>`; }).join('')}</div>
    <div class="sortie"><button type="button" data-do="drill" class="half">訓練航海<small>もう一度おさらいする</small></button><button type="button" data-do="guide" class="half">操艦の手引き<small>くわしい説明</small></button></div>
    <p class="note">これまで　出撃${save.count.fights}・勝利${save.count.wins}・撃沈${save.count.sinks}・回避${save.count.evades}</p>`;
}

// ─────────────────────────────── 押されたとき

function celebrate(text) {
  const flash = document.createElement('p');
  flash.className = 'cheer';
  flash.textContent = text;
  $('dock').append(flash);
  setTimeout(() => flash.remove(), 1300);
}

function press(button) {
  const data = button.dataset;
  const one = G.boatOf(save, looking);
  if (data.boat) { looking = data.boat; if (save.owned.includes(looking)) save.pick = looking; refresh3d(); } else if (data.tree) {
    one.points[data.tree] = (one.points[data.tree] || 0) + 1;
    A.cue(one.points[data.tree] >= G.TREE_MAX ? 'level' : 'gain');
    if (one.points[data.tree] >= G.TREE_MAX) celebrate(`${G.TREES[data.tree].name}を極めた`);
  } else if (data.paint) { one.paint = data.paint; refresh3d(); A.cue('gain'); } else if (data.slot) { slot = data.slot; more = 24; } else if (data.fit) {
    if (one.fit[slot] === data.fit) delete one.fit[slot]; else one.fit[slot] = data.fit;
    A.cue('bell');
  } else if (data.up) {
    const item = G.itemOf(save, data.up);
    if (!item || save.parts < G.upCost(item)) return;
    save.parts -= G.upCost(item);
    const great = G.upgradeGear(item, Math.random);
    save.count.upgrades += 1;
    save.best.plus = Math.max(save.best.plus, item.plus);
    A.cue(great ? 'level' : 'gain');
    celebrate(great ? `大成功　+${item.plus}` : `+${item.plus}`);
    medals();
  } else if (data.scrap) {
    const item = G.itemOf(save, data.scrap);
    if (!item || inUse(item.id)) return;
    if (item.rarity >= 3 || item.plus) { confirm(`${G.RARITY[item.rarity].name}の「${G.GEAR[item.base].name}」を分解する？`, () => scrap([item])); return; }
    scrap([item]);
  } else if (data.open) { openOne(save, data.open, () => { closeDialog(); medals(); draw(); }); return; } else if (data.claim) {
    const got = G.claimTask(save, Number(data.claim));
    if (got) { A.cue('drop2'); celebrate(`${G.BOXES[got.box].name}と部品 ＋${got.parts}`); }
  } else if (data.do) { if (act(data.do, one) === false) return; }
  store();
  draw();
}

function scrap(items) {
  const parts = items.reduce((sum, item) => sum + G.scrapValue(item), 0);
  save.items = save.items.filter((item) => !items.includes(item));
  save.parts += parts;
  A.cue('latch');
  celebrate(`部品 ＋${parts}`);
  store();
  draw();
}
function medals() { const got = G.newMedals(save); got.forEach((id, i) => setTimeout(() => { celebrate(`勲章「${G.MEDALS[id].name}」`); A.cue('drop3'); }, 700 + i * 1400)); }
function confirm(text, yes) { dialog(`<p>${text}</p><div class="row"><button type="button" data-id="no">やめる</button><button type="button" class="main" data-id="yes">分解する</button></div>`, { onPress: ({ id }) => { closeDialog(); if (id === 'yes') yes(); } }); }

function act(name, one) {
  if (name === 'go') { calls.onSortie(); return false; }
  if (name === 'drill') { calls.onDrill(); return false; }
  if (name === 'guide') { calls.onGuide(); return false; }
  if (name === 'setup') { calls.onSetup(); return false; }
  if (name === 'open') { openAll(save, () => { closeDialog(); medals(); draw(); }); return false; }
  if (name === 'more') more += 24;
  if (name === 'reset') one.points = {};
  if (name === 'junk') { const list = save.items.filter((item) => item.rarity <= 1 && !item.plus && !inUse(item.id)); confirm(`使っていない並・良の装備 ${list.length}個を分解する？　図鑑の登録は残る。`, () => scrap(list)); return false; }
  if (name === 'buy') {
    const { cost } = SUBS[looking];
    if (save.merit < cost || save.owned.includes(looking)) return false;
    save.merit -= cost; save.owned.push(looking); save.pick = looking;
    A.cue('drop4'); celebrate(`${SUBS[looking].name}を配備`); medals();
  }
  if (name === 'map') { choose('海域をえらぶ', [{ id: 'any', name: 'おまかせ', text: '3つの海域から、出撃のたびに変わる。' }, ...MAP_ORDER.map((id) => ({ id, ...MAPS[id] }))], save.map, (id) => { save.map = id; store(); draw(); }); return false; }
  if (name === 'stage') { choose('作戦の段階', STAGES.map((text, i) => ({ id: i + 1, locked: i + 1 > save.open, name: `第${i + 1}段階　${i + 1 > save.open ? '？？？' : text}`, text: i + 1 > save.open ? `第${i}段階で勝つと進める` : `得るもの ×${stagePay(i + 1).toFixed(1)}${i + 1 > 3 ? '。敵の艦も鍛えられている' : ''}` })), save.stage, (id) => { save.stage = Number(id); store(); draw(); }); return false; }
  if (name === 'name') {
    dialog(`<h2>艦の名前</h2><p>${SUBS[looking].full}につける名前。12文字まで。</p><input id="ship-name" maxlength="12" autocomplete="off" value="${esc(one.name)}"><div class="row"><button type="button" data-id="no">やめる</button><button type="button" class="main" data-id="yes">決める</button></div>`, { onPress: ({ id }) => { if (id === 'yes') { one.name = $('ship-name').value.trim().slice(0, 12); store(); } closeDialog(); draw(); } });
    $('ship-name').focus();
    return false;
  }
  return true;
}

$('dock').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  A.wake();
  A.cue('tap');
  if (button.dataset.tab) { tab = button.dataset.tab; if (!save.owned.includes(looking) && tab !== 'home' && tab !== 'boat') { looking = save.pick; refresh3d(); } draw(); return; }
  press(button);
});
export const showBoat = (id) => { looking = id; refresh3d(); draw(); };
export const showTab = (id) => { tab = id; draw(); };
