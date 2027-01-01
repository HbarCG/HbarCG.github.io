// 無音潜航：母港の画面（出撃・艦・装備・箱・図鑑・任務）。
// 見てわかることは絵と印だけで伝え、説明の文章は、絵を押したときの窓（about）にだけ出す。
import { MODES } from './modes.js';
import { SUBS, SUB_ORDER, LINES, SHIPS, SHIP_ORDER, MAPS, MAP_ORDER, STAGES, STAGE_TIERS, TIERS, tierText, stagePay } from './data.js';
import { MISSIONS, STARS } from './story.js';
import * as G from './growth.js';
import { $, esc, dialog, closeDialog } from './dialog.js';
import { openOne, openNext, openMany, chips } from './rewards.js';
import { art } from './gallery.js';
import { icon, medal, insignia } from './icons.js';
import * as A from './audio.js';
import * as V from './view.js';

let save;
let store;
let calls;
let tab = 'home';
let looking = 'kilo';
let slot = 'sonar';
let training = false; // 「艦」の画面で、1隻の強化を見せているか（ふだんは系統図）
let squad = false;    // 「艦」の画面で、部隊の力を見せているか
let chosen = null;   // 装備の画面で、大きく見せている1つ

let duel = false;   // 対戦サーバーが動いているか
export function openDuel(open) { duel = open; if (open && tab === 'home' && !$('dock').hidden) draw(); }
export function initDock(options) { ({ save, store } = options); calls = options; looking = save.pick; }
const look = () => { const boat = G.boatOf(save, looking); return { paint: boat.paint, kills: boat.kills }; };
export function enterDock() { looking = save.pick; tab = 'home'; training = squad = false; V.showDock(looking, look()); draw(); }
// 下の板が覆っている分だけ、艦を上へずらして映す
export const dockShift = () => Math.min(0.36, (($('dock-body').offsetHeight + 54) / innerHeight) * 0.5 - 0.06);
// 3Dの艦を作り直す。続けて触れたときは、最後の1隻だけを作る
let waiting = 0;
const refresh3d = () => { clearTimeout(waiting); waiting = setTimeout(() => { if (!$('dock').hidden) V.showDock(looking, look()); }, 80); };
const boxCount = () => Object.values(save.boxes).reduce((sum, n) => sum + n, 0);
const tasksReady = () => save.tasks.filter((task) => G.taskDone(save, task) >= G.TASKS[task.id].n).length;
const meter = (value, all) => `<div class="meter"><i style="width:${Math.min(100, (value / all) * 100)}%"></i></div>`;
const has = (id) => save.owned.includes(id);
const boatArt = (id, kind = '') => { const boat = G.boatOf(save, id); const marks = boat.paint === 'black' && kind !== 'hero' ? 0 : Math.min(40, boat.kills); return art(`boat:${id}:${boat.paint}:${marks}`, kind, SUBS[id].name); };   // 小さな絵では撃沈の印が見えないので、描いてある絵を使う
const color = (rarity) => `style="--r:${G.RARITY[rarity].color}"`;
const inUse = (uid) => Object.values(save.boats).some((one) => Object.values(one.fit).includes(uid));
const pips = (n, all) => `<span class="pips">${Array.from({ length: all }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

export function draw(only = '') {
  const rank = G.rankIndex(save.exp);
  const next = G.RANKS[rank + 1];
  $('wallet').innerHTML = `<span class="rank" data-say="階級：${G.RANKS[rank][1]}|戦いで得た経験で上がる、艦長としての位。${next ? `次は${next[1]}。帯が満ちると昇進する。` : 'いちばん上の位。'}">${insignia(rank)}${next ? meter(save.exp - G.RANKS[rank][0], next[0] - G.RANKS[rank][0]) : ''}</span><span data-help="stat:merit">${icon('merit', 'gold')}<b>${save.merit}</b></span><span data-help="stat:gear">${icon('gear')}<b>${save.parts}</b></span>`;
  const badge = { boat: (has(looking) && G.freePoints(G.boatOf(save, looking))) || (SUB_ORDER.some((id) => G.canBuy(save, id)) ? '！' : 0), box: boxCount(), task: tasksReady() };
  $('tabs').innerHTML = [['home', '出撃', 'anchor'], ['boat', '艦', 'sub'], ['gear', '装備', 'gear'], ['box', '箱', 'box'], ['book', '図鑑', 'book'], ['task', '任務', 'flag']].map(([id, name, mark]) => `<button type="button" data-tab="${id}" data-help="tab:${id}" aria-pressed="${id === tab || (id === 'home' && tab === 'story')}">${icon(mark)}<small>${name}</small>${badge[id] ? `<i>${badge[id]}</i>` : ''}</button>`).join('');
  $('dock').dataset.tab = tab;
  const showing = tab === 'boat' && squad ? 'corps' : tab === 'boat' && !(training && has(looking)) ? 'tree' : tab;   // いま見せている画面
  $('dock').dataset.view = showing;
  const body = $('dock-body');
  const same = body.dataset.view === showing;
  const scroll = same ? body.scrollTop : 0;
  const climb = same && showing === 'tree' ? body.querySelector('.tree').scrollTop : -1;
  body.dataset.view = showing;
  if (only === 'look' && climb >= 0) {   // 系統図で艦を選んだだけなら、図はそのままにして、下の欄だけを替える
    body.querySelectorAll('.tree [data-boat]').forEach((one) => one.setAttribute('aria-pressed', one.dataset.boat === looking));
    body.querySelector('.picked').outerHTML = card();
    return;
  }
  body.innerHTML = { home, story, boat, tree, corps, gear, box, book, task }[showing]();
  body.scrollTop = scroll;
  if (showing === 'tree') {   // 系統図は、見ていた場所のまま。はじめて開いたときは、いまの艦が見えるところへ
    const chart = body.querySelector('.tree');
    const node = chart.querySelector('[aria-pressed="true"]');
    chart.scrollTop = climb >= 0 ? climb : node.offsetTop - chart.clientHeight * 0.55;
  }
  const picked = body.querySelector('.fleet [aria-pressed="true"]');
  if (picked) { const row = picked.parentElement; row.scrollLeft = picked.offsetLeft - row.clientWidth / 2 + picked.clientWidth / 2; }
}

// ─────────────────────────────── 部品：艦の名前・艦の列・装備の列・性能の図

const heading = (tail = '') => { const boat = G.boatOf(save, looking); return `<div class="boat-name"><h2>${boat.name ? esc(boat.name) : SUBS[looking].name}</h2><button type="button" class="round" data-about="boat:${looking}" aria-label="${SUBS[looking].name}の説明">${icon('info')}</button>${tail}</div>`; };
function level(id) {
  const boat = G.boatOf(save, id);
  const top = boat.level >= G.MAX_LEVEL;
  const key = G.corpsKey(id);
  return `<div class="level" data-help="level"><b class="lv" data-help="level">${boat.level}</b>${meter(top ? 1 : boat.exp, top ? 1 : G.levelNeed(boat.level))}<span data-help="power">${icon('up')}<b>${G.boatPower(save, id)}</b></span><button type="button" class="corps-tag" style="--l:${G.CORPS[key].color}" data-do="corps" data-help="do:corps" aria-label="部隊の力 ${G.CORPS[key].name}">${icon(G.CORPS[key].icon)}<b>${G.corpsOf(save, key).level}</b></button></div>`;
}
const tier = (range) => `<i class="tier" data-help="tier">${tierText(range)}</i>`;
// 持っている艦の列。左はしは、系統図へ行くボタン
const fleet = () => `<div class="fleet"><button type="button" class="to-tree" data-do="tree" data-help="do:tree">${icon('path')}<small>系統図</small></button>${SUB_ORDER.filter(has).map((id) => `<button type="button" data-boat="${id}" data-say="${SUBS[id].name}|${SUBS[id].text}" aria-pressed="${id === looking}" aria-label="${SUBS[id].name}">${boatArt(id)}${tier(TIERS[id])}<span><b class="lv">${G.boatOf(save, id).level}</b>${SUBS[id].name}</span></button>`).join('')}</div>`;
const slots = (goto) => { const { fit } = G.boatOf(save, looking); return `<div class="slots">${Object.entries(G.SLOTS).map(([id, info]) => { const item = G.itemOf(save, fit[id]); return `<button type="button" data-slot="${id}" ${goto ? 'data-goto="1"' : `aria-pressed="${id === slot}"`} aria-label="${info.name}の装備" data-say="${info.name}の装備|${item ? `${G.GEAR[item.base].name}を積んでいる。${G.GEAR[item.base].text}` : `ここには、まだ何も積んでいない。${{ sonar: '聞く力や照準', quiet: '静かさ', engine: '速さや曲がりやすさ', weapon: '魚雷の強さや装填', hull: '沈みにくさ' }[id]}を高める装備を積める。`}" ${item ? color(item.rarity) : ''}>${item ? `${art(`gear:${item.base}`)}${item.plus ? `<u>+${item.plus}</u>` : ''}` : icon({ sonar: 'ear', quiet: 'noise', engine: 'speed', weapon: 'torpedo', hull: 'hull' }[id], 'faint')}</button>`; }).join('')}</div>`; };
const buy = () => { const ready = G.canBuy(save, looking); return `<div class="price" data-help="do:buy">${meter(save.merit, SUBS[looking].cost)}</div><button type="button" class="go" data-do="buy" data-help="do:buy" ${ready ? '' : 'disabled'}>${icon(ready ? 'anchor' : 'lock')}${icon('merit')}${SUBS[looking].cost}</button>`; };
// 配備の条件：手前の艦の絵と、練度・撃沈の帯
const needText = (id) => `${G.pathOf(save, id).map((need) => `${SUBS[need.from].name}を練度${need.level}まで育て、${need.kills}隻沈める（いま練度${need.nowLevel}・${need.nowKills}隻）。`).join('')}そのうえで、戦功${SUBS[id].cost}で配備できる。`;
const lineText = (id) => { const one = SUBS[id]; return one.line ? `${LINES[one.line].text}${one.top ? `全艦のなかで、${one.top}。` : ''}` : 'はじまりの艦。ここから6つの系統へ分かれる。'; };
const lineColor = (id) => (SUBS[id].line ? `--l:${LINES[SUBS[id].line].color};` : '');
const needs = (id) => `<div class="needs">${G.pathOf(save, id).map((need) => `<button type="button" data-boat="${need.from}" class="${need.ok ? 'ok' : ''}" aria-label="${SUBS[need.from].name}の条件" data-say="配備の条件|${need.have ? '' : `まず${SUBS[need.from].name}を配備する。`}${SUBS[need.from].name}に乗って、練度${need.level}まで育て、敵を${need.kills}隻沈める。いま練度${need.nowLevel}、${need.nowKills}隻。">${need.have ? boatArt(need.from) : art(`boat:${need.from}:black`, 'shade')}<span><b class="lv">${need.level}</b>${meter(need.nowLevel - 1, need.level - 1)}</span><span>${icon('sunk')}${meter(need.nowKills, need.kills)}<b>${Math.min(need.kills, need.nowKills)}/${need.kills}</b></span>${need.ok ? `<i>${icon('check')}</i>` : ''}</button>`).join('')}</div>`;

const AXES = [['speed', (s) => s.vmax / 45, (s) => `${s.vmax.toFixed(0)}kn`], ['noise', (s) => (126 - s.noise) / 34, (s) => `${s.noise.toFixed(0)}dB`], ['ear', (s) => (Math.max(s.ear, s.towed) - 14) / 22, (s) => `${Math.max(s.ear, s.towed).toFixed(0)}dB`], ['depth', (s) => Math.sqrt(s.test / 1050), (s) => `${s.test}m`], ['hull', (s) => 0.8 - s.hull * 0.6 + s.reserve * 0.8, (s) => `${Math.round(s.reserve * 100)}%`], ['reload', (s) => 45 / s.reload, (s) => `${Math.round(s.reload)}秒`]];
function radar(id) {
  const now = G.applyMods(SUBS[id], has(id) ? G.boatMods(save, id) : {});
  const base = G.applyMods(SUBS[id]);
  const point = (i, r) => [100 + Math.sin((i * Math.PI) / 3) * r, 84 - Math.cos((i * Math.PI) / 3) * r];
  const shape = (spec) => AXES.map(([, f], i) => point(i, 10 + Math.min(1, Math.max(0.05, f(spec))) * 46).map((v) => v.toFixed(1)).join(',')).join(' ');
  return `<svg class="radar" viewBox="0 0 200 172" role="img" aria-label="性能の図" data-help="radar">${[0.33, 0.66, 1].map((k) => `<polygon class="web" points="${AXES.map((_, i) => point(i, 10 + k * 46).join(',')).join(' ')}"/>`).join('')}<polygon class="now" points="${shape(now)}"/><polygon class="base" points="${shape(base)}"/>${AXES.map(([key, , text], i) => { const [x, y] = point(i, 70); return `<g data-help="axis:${key}"><rect x="${x - 20 + Math.sin((i * Math.PI) / 3) * 9}" y="${y - 16}" width="40" height="33" fill="transparent"/><svg x="${x - 9 + Math.sin((i * Math.PI) / 3) * 9}" y="${y - 14}" width="18" height="18" viewBox="0 0 24 24">${icon(key).replace(/<svg[^>]*>|<\/svg>/g, '')}</svg><text x="${x + Math.sin((i * Math.PI) / 3) * 9}" y="${y + 14}">${text(now)}</text></g>`; }).join('')}</svg>`;
}

// ─────────────────────────────── 出撃

// 遭遇戦の決まりを、絵で見せる小さな図。青が味方、赤が敵
const ring = (x, y, r, color, name = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" fill-opacity=".22" stroke="${color}" stroke-width="2"/>${name ? `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${name}</text>` : ''}`;
const boatAt = (x, y, color, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn})"><ellipse rx="10" ry="3.2" fill="${color}"/><rect x="-2" y="-6" width="5" height="4" fill="${color}"/></g>`;
const warship = (x, y, color) => `<path d="M${x - 17} ${y}h34l-5 7h-24zM${x - 8} ${y}v-5h5v-5h6v5h5v5z" fill="${color}"/>`;
const [BLUE, RED, PALE] = ['#62c4ff', '#ff6b57', '#d6efec'];
const scene = (inside) => `<svg viewBox="0 0 120 54" aria-hidden="true">${inside}</svg>`;
const RULE_ART = {
  clash: () => scene(ring(60, 27, 19, PALE) + boatAt(20, 16, BLUE) + boatAt(24, 38, BLUE) + boatAt(100, 16, RED) + boatAt(96, 38, RED)),
  tons: () => scene(`${boatAt(30, 15, RED, 28)}<text x="30" y="44" text-anchor="middle" font-size="16" font-weight="700" fill="${BLUE}">+10</text>${boatAt(88, 15, RED, 28)}${boatAt(88, 15, RED, 28)}<text x="88" y="45" text-anchor="middle" font-size="22" font-weight="700" fill="${BLUE}">+30</text>`),
  hold: () => scene(ring(22, 27, 16, BLUE, 'A') + ring(60, 27, 16, '#ffb648', 'B') + ring(98, 27, 16, RED, 'C')),
  guard: () => scene(`${warship(24, 16, BLUE)}${warship(96, 16, RED)}<path d="M40 40h34M68 35l7 5-7 5" fill="none" stroke="${PALE}" stroke-width="2"/>${boatAt(26, 41, BLUE)}`),
};

function home() {
  return `${heading()}${level(looking)}${slots(true)}${fleet()}
    <div class="sortie menu ${duel ? 'three' : ''}">
      <button type="button" data-do="stage" data-help="do:stage">${pips(save.stage, STAGES.length)}<small>敵 Lv.${save.stage}</small>${tier(STAGE_TIERS[save.stage - 1])}</button>
      <button type="button" data-do="mode" data-help="do:mode">${icon(MODES[save.mode].icon)}<small>${MODES[save.mode].name}</small></button>
      <button type="button" data-do="map" data-help="do:map" class="pic">${save.map === 'any' ? icon('dice') : art(`map:${save.map}`)}<small>${save.map === 'any' ? 'おまかせ' : MAPS[save.map].name}</small></button>
      <button type="button" data-do="count" data-help="do:count">${icon('sub')}<b>${save.many} 対 ${save.many}</b></button>
      <button type="button" data-do="setup" data-help="do:setup">${icon('sliders')}<small>設定</small></button>
      ${save.trained ? '' : `<button type="button" class="go" data-do="drill" data-help="do:drill">${icon('wheel')}訓練航海</button>`}
      <button type="button" class="mode" data-do="story" data-help="do:story">${art(`scene:${nextMission().id}`)}<b>作戦</b><span>${icon('star', 'gold')}${allStars()}/${MISSIONS.length * 3}</span></button>
      <button type="button" class="mode" data-do="go" data-help="do:go">${art('scene:hunter')}<b>遭遇戦</b><span>${icon(MODES[save.mode].icon)}${MODES[save.mode].name}</span>${tier(STAGE_TIERS[save.stage - 1])}</button>
      ${duel ? `<button type="button" class="mode" data-do="duel" data-help="do:duel">${art('scene:arrow')}<b>対戦</b><span>${icon('share')}合言葉</span></button>` : ''}
    </div>`;
}

// ─────────────────────────────── 作戦（物語）

const allStars = () => MISSIONS.reduce((sum, one) => sum + G.starCount(save.story[one.id]), 0);
const unlocked = (i) => i === 0 || Boolean(save.story[MISSIONS[i - 1].id]);
const nextMission = () => MISSIONS.find((one) => !save.story[one.id]) || MISSIONS[MISSIONS.length - 1];
const starRow = (mask = 0) => `<span class="star-row">${[0, 1, 2].map((i) => `<i class="${(mask >> i) & 1 ? 'on' : ''}">${icon('star')}</i>`).join('')}</span>`;
function story() {
  return `<div class="boat-name"><button type="button" class="round" data-do="back" data-help="do:back" aria-label="出撃の画面へ戻る">${icon('back')}</button><h2>作戦</h2><span class="power" data-help="stars">${icon('star', 'gold')}<b>${allStars()}</b>/${MISSIONS.length * 3}</span></div>
    <div class="missions">${MISSIONS.map((one, i) => { const open = unlocked(i); return `<button type="button" data-mission="${one.id}" data-say="${open ? `第${i + 1}話「${one.name}」|${one.brief.join('')}` : `第${i + 1}話|第${i}話を果たすと選べる。`}" class="${one === nextMission() && open ? 'next' : ''}" ${open ? '' : 'disabled'} aria-label="作戦${i + 1} ${open ? one.name : 'まだ選べない'}">${art(`scene:${one.id}`, open ? '' : 'dim')}<em>${i + 1}</em>${tier(one.tiers)}${open ? `<b>${one.name}</b>${starRow(save.story[one.id])}` : icon('lock', 'large')}</button>`; }).join('')}</div>`;
}
// 出られるTierと、そのなかで持っている艦の列。1隻もないときは、系統図へ行くボタンを出す
const riders = (range, able, now) => `<div class="riders"><span data-help="tier"><small>Tier</small>${tier(range)}</span>${able.length ? able.map((id) => `<button type="button" data-rider="${id}" aria-pressed="${id === now}" aria-label="${SUBS[id].name}に乗る" data-say="${SUBS[id].name}（Tier ${tierText(TIERS[id])}）|この艦に乗って出撃する。">${boatArt(id)}<small><b class="lv">${G.boatOf(save, id).level}</b>${SUBS[id].name}</small></button>`).join('') : `<button type="button" class="none" data-id="tree" data-help="do:tree">${icon('path')}Tier ${tierText(range)}の艦がいる</button>`}</div>`;
// 出撃の前の説明：場面の絵と、海図の矢印と、2行の文
function briefing(id, boat = '') {
  const one = MISSIONS.find((mission) => mission.id === id);
  const mask = save.story[id] || 0;
  const able = G.fits(save, one.tiers);
  // 乗る艦：いま選んでいる艦が出られないときは、出られる艦のうち一番育ったもの
  const rider = able.includes(boat) ? boat : able.includes(save.pick) ? save.pick : [...able].sort((a, b) => G.boatPower(save, b) - G.boatPower(save, a))[0];
  const row = (i, mark, text) => `<li class="${(mask >> i) & 1 ? 'on' : ''}">${icon('star')}${icon(mark)}${text}</li>`;
  const limit = one.stars.includes('time') ? `${Math.round(one.limit / 60)}分以内` : '';
  dialog(`<div class="brief"><div class="brief-top">${art(`scene:${id}`)}<h2><em>${MISSIONS.indexOf(one) + 1}</em>${one.name}</h2></div>
      <p class="orders">${one.brief.join('<br>')}</p><div class="brief-body" data-help="plan">${art(`plan:${id}`, 'plan', '海図。黄色い矢印がこちらの進む道、赤が敵')}<div>
      <ul data-help="stars">${row(0, 'flag', '任務を果たす')}${one.stars.map((key, i) => row(i + 1, STARS[key].icon, key === 'time' ? limit : key === 'shots' ? `魚雷${one.shots}本以内` : STARS[key].text)).join('')}</ul>
      ${mask ? '' : `<p class="prize" data-say="はじめてのほうび|この作戦をはじめて果たすと、${G.BOXES[one.box].name}がもらえる。${one.paint ? `塗装「${G.PAINTS[one.paint].name}」も手に入る。` : ''}">${art(`crate:${one.box}`)}${one.paint ? art(`boat:soryu:${one.paint}:0`) : ''}</p>`}</div></div>${riders(one.tiers, able, rider)}</div>
    <div class="row"><button type="button" data-id="no" aria-label="戻る">${icon('back', 'large')}</button><button type="button" class="main" data-id="yes" ${rider ? '' : 'disabled'}>${icon(rider ? 'anchor' : 'lock')}　出撃</button></div>`, { onPress: (data) => { if (data.rider) { briefing(id, data.rider); return; } closeDialog(); if (data.id === 'yes') calls.onStory(id, rider); if (data.id === 'tree') { act('tree'); draw(); } } });
  $('dialog').firstElementChild.classList.add('fill');
}

// short は、系統図の下の小さな欄に出す分だけ
const chipsOf = (id, short = false) => { const s = SUBS[id]; if (short) return `${s.line ? `<span class="line" style="${lineColor(id)}" data-say="${LINES[s.line].name}の系統|${lineText(id)}">${icon(LINES[s.line].icon)}${s.top || LINES[s.line].name}</span>` : ''}${s.rockets ? `<span data-say="対潜ミサイル|空を飛んで、遠くの敵の真上に短魚雷を落とす。${s.rockets}発積んでいる。">${icon('missile')}${s.rockets}</span>` : ''}${s.antiship ? `<span data-say="対艦ミサイル|海面すれすれを飛び、遠くの水上艦に当たる。作戦で使える。${s.antiship}発積んでいる。">${icon('ship')}${s.antiship}</span>` : ''}${s.shkval ? `<span data-say="シクヴァル|200ノットで走る超高速魚雷。${s.shkval}本積んでいる。">${icon('cav')}${s.shkval}</span>` : ''}`; return `<p>${s.nation}</p>${s.line ? `<p class="line" style="${lineColor(id)}" data-say="${LINES[s.line].name}の系統|${lineText(id)}">${icon(LINES[s.line].icon)}<b>${s.top || LINES[s.line].name}</b></p>${s.gift ? `<div data-say="持ち味|この艦だけが、生まれつき持つ力。">${chips(s.gift)}</div>` : ''}` : ''}<p class="flags"><span>${icon(s.battery ? 'battery' : 'warhead')}${s.kind}</span><span>${icon('torpedo')}${s.tubes}門</span>${s.rockets ? `<span data-say="対潜ミサイル|空を飛んで、遠くの敵の真上に短魚雷を落とす。${s.rockets}発積んでいる。">${icon('missile')}${s.rockets}</span>` : ''}${s.antiship ? `<span data-say="対艦ミサイル|海面すれすれを飛び、遠くの水上艦に当たる。作戦で使える。${s.antiship}発積んでいる。">${icon('ship')}${s.antiship}</span>` : ''}${s.shkval ? `<span data-say="シクヴァル|200ノットで走る超高速魚雷。${s.shkval}本積んでいる。">${icon('cav')}${s.shkval}</span>` : ''}<span>${icon('decoys')}${s.decoys}</span></p>`; };

// ─────────────────────────────── 艦の系統図
// 列が系統、下へ行くほど強い艦。いちばん下の6隻が頂点で、それぞれちがうことが一番

// 条件がどこまで進んだか（0〜1）
const progress = (id) => { const list = G.pathOf(save, id); return list.reduce((sum, need) => sum + Math.min(1, (need.nowLevel - 1) / (need.level - 1)) + Math.min(1, need.nowKills / need.kills), 0) / list.length / 2; };
function node(id) {
  const own = has(id);
  const open = own || G.pathOpen(save, id);
  const ready = !own && G.canBuy(save, id);
  const near = own || G.pathOf(save, id).some((need) => need.have);   // 手前の艦を持っている
  return `<button type="button" data-boat="${id}" style="${lineColor(id)}" class="${own ? 'have' : ready ? 'ready' : near ? 'near' : 'far'} ${open ? 'open' : ''}" aria-pressed="${id === looking}" aria-label="${SUBS[id].name}" data-say="${SUBS[id].name}|${lineText(id)}${own ? '配備ずみ。' : needText(id)}">
    ${own ? boatArt(id) : art(`boat:${id}:black`)}${tier(TIERS[id])}<small>${SUBS[id].name}</small>${SUBS[id].top ? `<em>${SUBS[id].top}</em>` : ''}${own ? `<b class="lv">${G.boatOf(save, id).level}</b>` : near ? `${open ? '' : meter(progress(id), 1)}<b class="lv">${icon(open ? 'merit' : 'lock')}</b>` : ''}</button>`;
}
function tree() {
  const lines = Object.values(LINES);
  const root = `<svg viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden="true">${lines.map((line, i) => `<path class="${has(line.boats[0]) || G.pathOpen(save, line.boats[0]) ? 'on' : ''}" style="--l:${line.color}" d="M300 0C300 28 ${50 + i * 100} 12 ${50 + i * 100} 40"/>`).join('')}</svg>`;
  return `<div class="tree"><div class="root"><button type="button" class="to-corps" data-do="corps" data-help="do:corps">${icon('corps', 'large')}<small>部隊の力</small><b class="lv">${G.corpsTotal(save)}</b></button>${node('kilo')}</div>${root}
      <div class="lanes">${Object.entries(LINES).map(([key, line]) => `<b style="--l:${line.color}" data-say="${line.name}の系統|${line.text}いちばん下は${SUBS[line.boats[4]].name}（${SUBS[line.boats[4]].top}）。数字は、この系統で上げる部隊の力「${G.CORPS[key].name}」の段。">${icon(line.icon)}${line.name}<u>${G.corpsOf(save, key).level}</u></b>`).join('')}</div>
      <div class="nodes">${[0, 1, 2, 3, 4].map((i) => lines.map((line) => node(line.boats[i])).join('')).join('')}</div></div>
    ${card()}`;
}
// 系統図で選んだ艦の、性能と、できること
function card() {
  const now = G.applyMods(SUBS[looking], has(looking) ? G.boatMods(save, looking) : {});
  const stats = `<div class="stats">${AXES.map(([key, f, text]) => `<span data-help="axis:${key}">${icon(key)}${meter(Math.max(0.04, f(now)), 1)}<small>${text(now)}</small></span>`).join('')}</div>`;
  const free = has(looking) ? G.freePoints(G.boatOf(save, looking)) : 0;
  return `<div class="picked">${heading(`<span class="flags"><span data-help="tier">Tier ${tierText(TIERS[looking])}</span>${chipsOf(looking, true)}</span>`)}${stats}
    ${has(looking) ? `<div class="does"><button type="button" data-do="train" data-help="do:train">${icon('hammer')}強化${free ? `<i>${free}</i>` : ''}</button><button type="button" class="main" data-do="ready" data-help="do:ready">${icon('anchor')}この艦で出撃</button></div>`
    : `<div class="does">${needs(looking)}${buy()}</div>`}</div>`;
}

// ─────────────────────────────── 部隊の力
// 系統ごとに1つ。その系統の艦で戦ったときだけ上がり、どの艦にも効く

function corps() {
  const rows = Object.entries(G.CORPS).map(([key, one]) => {
    const { level: n, exp } = G.corpsOf(save, key);
    const boats = key === 'base' ? ['kilo'] : LINES[key].boats;
    const face = [...boats].reverse().find(has);   // その系統で持っている、いちばん奥の艦
    const top = n >= G.CORPS_MAX;
    const effect = (steps) => (key === 'base' ? `<span class="chips"><span>${icon('up')}+${one.learn * steps}%</span></span>` : chips(G.corpsEach(key, steps)));
    const words = key === 'base' ? `艦の経験 +${one.learn}%` : Object.entries(one.each).map(([stat, value]) => G.statText(stat, value)).join('、');
    return `<div class="corps-row ${n ? '' : 'zero'}" style="--l:${one.color}" data-say="${one.name}（${n}段）|${one.text}。${key === 'base' ? 'キロ型' : `${LINES[key].name}の系統の艦`}で戦うと上がる。1段ごとに ${words}。${G.CORPS_MAX}段まで。">
      ${face ? boatArt(face) : art(`boat:${boats[0]}:black`, 'shade')}<div><p>${icon(one.icon)}<b>${one.name}</b>${n ? effect(n) : `<span class="chips dim">${effect(1)}</span>`}</p>${meter(top ? 1 : exp, top ? 1 : G.corpsNeed(n))}</div><b class="lv">${n}</b></div>`;
  }).join('');
  return `<div class="boat-name"><button type="button" class="round" data-do="tree" data-help="do:tree" aria-label="系統図へ戻る">${icon('back')}</button><h2>部隊の力</h2><span class="power" data-help="do:corps">${icon('corps')}<b>${G.corpsTotal(save)}</b>/${G.CORPS_MAX * 7}</span></div>
    <p class="lead">その系統の艦で戦うと上がり、<b>どの艦にも</b>効く。</p><div class="corps">${rows}</div>`;
}

// ─────────────────────────────── 艦（強化・塗装・名前）

// 改装：戦功をはらって強化点を足すボタン
function refit(one) {
  const done = one.refit || 0;
  if (!save.owned.includes(looking)) return '';
  const full = done >= G.REFIT_MAX;
  return `<button type="button" class="refit" data-do="refit" data-help="do:refit" ${G.canRefit(save, looking) ? '' : 'disabled'}>${icon('hammer')}改装 ${pips(done, G.REFIT_MAX)}${full ? '' : `<span>${icon('merit', 'gold')}${G.refitCost(save, looking)}</span><b>+1点</b>`}</button>`;
}
const TREE_ICONS = { hush: 'noise', ears: 'ear', power: 'speed', arms: 'torpedo', guard: 'life' };
function boat() {
  const one = G.boatOf(save, looking);
  const free = G.freePoints(one);
  return `${heading(`<button type="button" class="round" data-do="name" data-help="do:name" aria-label="名前をつける">${icon('pen')}</button>`)}${level(looking)}${fleet()}
    <div class="trees">${Object.entries(G.TREES).map(([id, tree]) => { const n = one.points[id] || 0; return `<button type="button" data-tree="${id}" data-help="tree:${id}" data-say="${tree.name}|${tree.text}。1段ごとに ${Object.entries(tree.each).map(([key, value]) => G.statText(key, value)).join('、')}。${G.TREE_MAX}段めで、さらに ${Object.entries(tree.last).map(([key, value]) => G.statText(key, value)).join('、')}。${free ? '' : 'いまは強化点がない。練度が上がるか、改装するともらえる。'}" ${free && n < G.TREE_MAX ? '' : 'disabled'} class="${n >= G.TREE_MAX ? 'full' : ''}" aria-label="${tree.name}">${icon(TREE_ICONS[id])}${pips(n, G.TREE_MAX)}<small>${tree.name}</small></button>`; }).join('')}</div>
    <p class="points" data-help="points">${free ? `<b>${free}</b>点 残り` : ''}${Object.keys(one.points).length ? `<button type="button" class="round" data-do="reset" data-help="do:reset" aria-label="振り直す">${icon('undo')}</button>` : ''}${refit(one)}</p>
    ${radar(looking)}
    <div class="paints">${G.PAINT_IDS.map((id) => (save.paints.includes(id) ? `<button type="button" data-paint="${id}" aria-pressed="${one.paint === id}" aria-label="${G.PAINTS[id].name}" data-say="塗装「${G.PAINTS[id].name}」|${G.PAINTS[id].text}見た目だけで、強さは変わらない。" ${color(G.PAINTS[id].rarity)}>${art(`boat:${looking}:${id}:0`)}</button>` : `<span data-say="まだ持っていない塗装|${G.RARITY[G.PAINTS[id].rarity].name}の塗装。${G.PAINTS[id].only ? '最後の作戦を果たすと手に入る。' : '箱から出る。'}" ${color(G.PAINTS[id].rarity)}>${icon('lock')}</span>`)).join('')}</div>`;
}

// ─────────────────────────────── 装備

function gear() {
  const one = G.boatOf(save, looking);
  const on = G.itemOf(save, one.fit[slot]);
  const list = save.items.filter((item) => G.GEAR[item.base].slot === slot).sort((a, b) => (b === on) - (a === on) || G.gearScore(b) - G.gearScore(a));
  const item = list.find((x) => x.id === chosen) || list[0];
  const junk = save.items.filter((x) => x.rarity <= 1 && !x.plus && !inUse(x.id));
  let detail = `<div class="empty">${icon('box')}<p>${G.SLOTS[slot].name}</p></div>`;
  if (item) {
    const max = item.plus >= G.MAX_PLUS;
    detail = `<div class="detail" ${color(item.rarity)}><button type="button" class="big" data-about="gear:${item.base}" aria-label="${G.GEAR[item.base].name}の説明">${art(`gear:${item.base}`)}</button>
      <div><h3>${G.GEAR[item.base].name}${item.plus ? `<u>+${item.plus}</u>` : ''}</h3>${chips(G.gearMods(item))}<span data-say="強化の段階|＋${item.plus}。＋${G.MAX_PLUS}まで上げられる。">${pips(item.plus, G.MAX_PLUS)}</span></div>
      <div class="acts"><button type="button" class="${item === on ? '' : 'main'}" data-fit="${item.id}" data-help="do:fit">${item === on ? `${icon('undo')}外す` : `${icon('anchor')}積む`}</button><button type="button" data-up="${item.id}" data-help="do:up" ${max || save.parts < G.upCost(item) ? 'disabled' : ''}>${icon('hammer')}${max ? '最大' : `${icon('gear')}${G.upCost(item)}`}</button><button type="button" data-scrap="${item.id}" data-help="do:scrap" ${inUse(item.id) ? 'disabled' : ''}>分解 ${icon('gear')}+${G.scrapValue(item)}</button></div></div>`;
  }
  return `${heading(`<span class="power">${icon('up')}<b>${G.boatPower(save, looking)}</b></span>`)}${fleet()}${slots()}${detail}
    <div class="tiles">${list.map((x) => { const more = G.gearScore(x) - (on ? G.gearScore(on) : 0); return `<button type="button" data-item="${x.id}" aria-pressed="${x === item}" aria-label="${G.RARITY[x.rarity].name} ${G.GEAR[x.base].name}" data-say="${G.GEAR[x.base].name}（${G.RARITY[x.rarity].name}）|${G.GEAR[x.base].text}${x === on ? 'いまの艦に積んである。' : inUse(x.id) ? 'ほかの艦に積んである。' : more > 0 ? '▲は、いまの装備より強いしるし。' : ''}" ${color(x.rarity)}>${art(`gear:${x.base}`)}${x.plus ? `<u>+${x.plus}</u>` : ''}${x === on ? `<i class="on">${icon('anchor')}</i>` : inUse(x.id) ? `<i>${icon('sub')}</i>` : more > 0 ? '<i class="better">▲</i>' : ''}</button>`; }).join('')}</div>
    ${junk.length > 3 ? `<button type="button" class="wide" data-do="junk" data-help="do:junk">並・良 ${junk.length}個を分解　${icon('gear')}+${junk.reduce((sum, x) => sum + G.scrapValue(x), 0)}</button>` : ''}`;
}

// ─────────────────────────────── 箱

function box() {
  const left = Math.max(1, G.PITY - save.dry);
  return `<div class="boxes">${Object.entries(G.BOXES).map(([id, one]) => `<button type="button" data-open="${id}" ${save.boxes[id] ? '' : 'disabled'} style="--c:${one.color}" data-say="${one.name}|${{ salvage: 'ふつうの箱。戦うたびに出る。', naval: 'よい箱。勝ったときや任務で出る。良より上が入っている。', secret: 'いちばんよい箱。希少より上が入っている。' }[id]}いま${save.boxes[id]}個。">${art(`crate:${id}`)}<b>${save.boxes[id]}</b><small>${one.name}</small></button>`).join('')}</div>
    ${boxCount() ? `<div class="sortie">${boxCount() > 1 ? `<button type="button" class="one" data-do="open" data-help="do:open">${icon('box')}<small>1つずつ</small></button><button type="button" class="go many" data-do="many" data-help="do:many">${icon('box')}まとめて ${boxCount()}</button>` : `<button type="button" class="go" data-do="open" data-help="do:open">${icon('box')}開ける</button>`}</div>` : ''}
    <div class="odds" data-help="odds">${Object.entries(G.BOXES).map(([id, one]) => `<div>${art(`crate:${id}`)}<span class="bar">${one.rates.map((rate, i) => (rate ? `<i style="--r:${G.RARITY[i].color};flex:${Math.max(0.07, rate)}">${+(rate * 100).toFixed(1)}</i>` : '')).join('')}</span></div>`).join('')}<p class="legend" data-help="rarity">${G.RARITY.map((one) => `<span style="--r:${one.color}">${one.name}</span>`).join('')}<span>（％）</span></p></div>
    <p class="pity" data-help="pity"><span style="--r:${G.RARITY[3].color}">精鋭以上</span>まで ${pips(G.PITY - left, G.PITY)} あと<b>${left}</b>箱</p>`;
}

// ─────────────────────────────── 図鑑

const MEDAL_ICONS = { first: 'anchor', blood: 'sunk', victory: 'flag', ten: 'sunk', fifty: 'sunk', hundred: 'sunk', double: 'torpedo', ace: 'merit', dodge: 'turn', ghost: 'noise', home: 'home', ears: 'ear', zone: 'zone', quiet: 'noise', deep: 'depth', rocket: 'cav', prey: 'book', fleet: 'sub', master: 'wheel', plus: 'hammer', legend: 'gear', stage5: 'hull', stage10: 'warhead', duel1: 'flag', duel10: 'wise', painter: 'pen', corps1: 'corps', corps7: 'corps', giant: 'ship', surface: 'ship', arrow: 'missile', story5: 'flag', story10: 'flag', stars: 'star' };
export const medalArt = (id, have) => medal(Object.keys(G.MEDALS).indexOf(id), MEDAL_ICONS[id] || 'merit', have, G.MEDALS[id].box);

function book() {
  const all = G.collection(save);
  const head = (mark, key) => `<h3 data-help="book:${key}">${icon(mark)}${all.parts[key][0]}<small>/ ${all.parts[key][1]}</small></h3>`;
  return `<div class="boat-name" data-help="book:percent"><h2>${icon('book')}${all.percent}%</h2><span>${icon('merit', 'gold')}+${all.bonus}%</span></div><div data-help="book:percent">${meter(all.percent, 100)}</div>
    <section>${head('sub', 'boats')}<div class="cells wide-cells">${SUB_ORDER.map((id) => `<button type="button" data-about="boat:${id}" class="${has(id) ? 'have' : ''}" aria-label="${SUBS[id].name}">${has(id) ? boatArt(id) : art(`boat:${id}:black`, 'shade')}</button>`).join('')}</div></section>
    <section>${head('sunk', 'prey')}<div class="cells">${SUB_ORDER.map((id) => { const n = save.prey[id] || 0; return `<button type="button" data-about="boat:${id}" class="${n ? 'have foe' : ''}" aria-label="沈めた ${SUBS[id].name}">${art(`side:${id}`, n ? '' : 'shade')}${n ? `<b>×${n}</b>` : ''}</button>`; }).join('')}${SHIP_ORDER.map((id) => { const n = save.prey[id] || 0; return `<button type="button" data-about="ship:${id}" class="${n ? 'have foe' : ''}" aria-label="沈めた ${SHIPS[id].name}">${art(`side:${id}`, n ? '' : 'shade')}${n ? `<b>×${n}</b>` : ''}</button>`; }).join('')}</div></section>
    <section>${head('gear', 'gear')}<div class="cells">${G.GEAR_IDS.map((id) => { const seen = save.seen[id] || []; const { only } = G.GEAR[id]; return `<button type="button" data-about="gear:${id}" class="${seen.length ? 'have' : ''}" aria-label="${seen.length ? G.GEAR[id].name : 'まだ見つけていない装備'}">${art(`gear:${id}`, seen.length ? '' : 'shade')}<span class="seen">${G.RARITY.map((rare, i) => (only && i < 4 ? '' : `<i class="${seen.includes(i) ? 'on' : ''}" style="--r:${rare.color}"></i>`)).join('')}</span></button>`; }).join('')}</div></section>
    <section>${head('pen', 'paints')}<div class="cells wide-cells">${G.PAINT_IDS.map((id) => { const have = save.paints.includes(id); return `<button type="button" data-about="paint:${id}" class="${have ? 'have' : ''}" ${color(G.PAINTS[id].rarity)} aria-label="${have ? G.PAINTS[id].name : 'まだ持っていない塗装'}">${art(have ? `boat:soryu:${id}:0` : 'boat:soryu:black', have ? '' : 'shade')}</button>`; }).join('')}</div></section>
    <section>${head('merit', 'medals')}<div class="cells">${Object.entries(G.MEDALS).map(([id, one]) => { const have = save.medals.includes(id); return `<button type="button" data-about="medal:${id}" class="${have ? 'have' : ''}" aria-label="勲章 ${one.name}">${medalArt(id, have)}${have ? '' : meter(one.now(save), one.n)}</button>`; }).join('')}</div></section>`;
}

// ─────────────────────────────── 任務

const TASK_ICONS = { sinks: 'sunk', hits: 'warhead', evades: 'turn', wins: 'flag', spots: 'ear', survive: 'life', zone: 'zone', doubles: 'torpedo', upgrades: 'hammer' };
function task() {
  return `<div class="tasks">${save.tasks.map((one, i) => { const info = G.TASKS[one.id]; const n = G.taskDone(save, one); const ok = n >= info.n; return `<div class="task ${ok ? 'ok' : ''}" data-help="task">${icon(TASK_ICONS[info.key], 'large')}<div><p>${info.text}</p>${info.n <= 10 ? pips(n, info.n) : meter(n, info.n)}</div><button type="button" data-claim="${i}" ${ok ? '' : 'disabled'} aria-label="受け取る" data-help="do:claim">${art(`crate:${info.box}`)}<small>${icon('gear')}${info.parts}</small></button></div>`; }).join('')}</div>
    <div class="sortie"><button type="button" data-do="drill" data-help="do:drill" class="half">${icon('wheel')}<small>訓練航海</small></button><button type="button" data-do="guide" data-help="do:guide" class="half">${icon('info')}<small>手引き</small></button></div>
    <p class="tally">${[['anchor', 'fights', '出撃'], ['flag', 'wins', '勝利'], ['sunk', 'sinks', '撃沈'], ['turn', 'evades', '回避']].map(([mark, key, name]) => `<span data-say="${name}|これまでの${name}の回数：${save.count[key]}">${icon(mark)}<b>${save.count[key]}</b></span>`).join('')}</p>`;
}

// ─────────────────────────────── 絵を押すと出る説明

function about(what) {
  const [kind, id] = what.split(':');
  let html = '';
  if (kind === 'boat') {
    const spec = SUBS[id];
    html = `${has(id) ? boatArt(id, 'hero') : art(`boat:${id}:black`, 'hero')}<h2>${spec.full}</h2><div class="split">${radar(id)}<div class="facts">${chipsOf(id)}<p>${icon('sunk')} ${save.prey[id] || 0}</p></div></div><p>${spec.text}</p>`;
  }
  if (kind === 'ship') html = `${art(`side:${id}`, save.prey[id] ? 'hero' : 'hero shade')}<h2>${save.prey[id] ? SHIPS[id].name : '？？？'}</h2><p>${save.prey[id] ? `${SHIPS[id].kind}　全長${SHIPS[id].length}m　最大${SHIPS[id].vmax}kn` : '作戦で出会う。'}</p><p>${icon('sunk')} ${save.prey[id] || 0}</p>`;
  if (kind === 'gear') {
    const seen = save.seen[id] || [];
    const one = G.GEAR[id];
    html = seen.length ? `${art(`gear:${id}`, 'hero')}<h2>${one.name}</h2>${chips({ [one.main[0]]: one.main[1] * G.RARITY[Math.max(...seen)].power })}<p>${one.text}</p>` : `${art(`gear:${id}`, 'hero shade')}<h2>？？？</h2><p>${one.only ? '<span style="--r:#ffc545" class="rare">伝説</span>だけの一品。' : 'まだ見つけていない。'}箱から出る。</p>`;
  }
  if (kind === 'paint') html = save.paints.includes(id) ? `${art(`boat:soryu:${id}:0`, 'hero')}<h2>${G.PAINTS[id].name}</h2><p>${G.PAINTS[id].text}</p>` : `${art('boat:soryu:black', 'hero shade')}<h2>？？？</h2><p><span class="rare" ${color(G.PAINTS[id].rarity)}>${G.RARITY[G.PAINTS[id].rarity].name}</span>の塗装。${G.PAINTS[id].only ? '最後の作戦を果たすと手に入る。' : '箱から出る。'}</p>`;
  if (kind === 'medal') { const one = G.MEDALS[id]; const have = save.medals.includes(id); html = `<div class="hero">${medalArt(id, have)}</div><h2>${one.name}</h2><p>${one.text}</p>${have ? '' : `${meter(one.now(save), one.n)}<p class="row-line">${Math.min(one.n, one.now(save))} / ${one.n}　${art(`crate:${one.box}`, 'mini')}</p>`}`; }
  dialog(`<div class="about">${html}</div><div class="row"><button type="button" class="main" data-id="close">閉じる</button></div>`, { onPress: closeDialog });
}

// ─────────────────────────────── 押されたとき

function celebrate(html) {
  const flash = document.createElement('p');
  flash.className = 'cheer';
  flash.innerHTML = html;
  $('dock').append(flash);
  setTimeout(() => flash.remove(), 1300);
}

function press(button) {
  const data = button.dataset;
  const one = G.boatOf(save, looking);
  if (data.about) { about(data.about); return; }
  if (data.mission) { briefing(data.mission); return; }
  if (data.boat) { looking = data.boat; chosen = null; if (has(looking)) { save.pick = looking; G.settleStage(save); } refresh3d(); } else if (data.tree) {
    const n = one.points[data.tree] = (one.points[data.tree] || 0) + 1;
    const tree = G.TREES[data.tree];
    A.cue(n >= G.TREE_MAX ? 'level' : 'gain');
    celebrate(n >= G.TREE_MAX ? `${icon(TREE_ICONS[data.tree], 'large')}<br>${chips(tree.last)}` : chips(tree.each));
  } else if (data.paint) { one.paint = data.paint; refresh3d(); A.cue('gain'); } else if (data.slot) { slot = data.slot; chosen = null; if (data.goto) tab = 'gear'; } else if (data.item) { chosen = data.item; } else if (data.fit) {
    chosen = data.fit;
    if (one.fit[slot] === data.fit) delete one.fit[slot]; else one.fit[slot] = data.fit;
    A.cue('bell');
  } else if (data.up) {
    const item = G.itemOf(save, data.up);
    if (!item || save.parts < G.upCost(item)) return;
    chosen = item.id;
    save.parts -= G.upCost(item);
    const great = G.upgradeGear(item, Math.random);
    save.count.upgrades += 1;
    save.best.plus = Math.max(save.best.plus, item.plus);
    A.cue(great ? 'level' : 'gain');
    celebrate(`${art(`gear:${item.base}`)}<br>${great ? '大成功　' : ''}+${item.plus}`);
    medals();
  } else if (data.scrap) {
    const item = G.itemOf(save, data.scrap);
    if (!item || inUse(item.id)) return;
    if (item.rarity >= 3 || item.plus) { confirm(`${art(`gear:${item.base}`, 'hero')}<h2>${G.GEAR[item.base].name}</h2>`, [item]); return; }
    scrap([item]);
    return;
  } else if (data.open) { openOne(save, data.open, () => { closeDialog(); medals(); draw(); }); return; } else if (data.claim) {
    const got = G.claimTask(save, Number(data.claim));
    if (got) { A.cue('drop2'); celebrate(`${art(`crate:${got.box}`)}<br>${icon('gear')}+${got.parts}`); }
  } else if (data.do) { if (act(data.do, one) === false) return; }
  store();
  draw(data.boat ? 'look' : '');
}

function scrap(items) {
  const parts = items.reduce((sum, item) => sum + G.scrapValue(item), 0);
  save.items = save.items.filter((item) => !items.includes(item));
  save.parts += parts;
  A.cue('latch');
  celebrate(`${art('gear:parts')}<br>+${parts}`);
  store();
  draw();
}
function medals() { const got = G.newMedals(save); got.forEach((id, i) => setTimeout(() => { celebrate(`${medalArt(id, true)}<br>${G.MEDALS[id].name}`); A.cue('drop3'); }, 700 + i * 1400)); }
function confirm(html, items) { dialog(`<div class="about">${html}<p>分解して ${icon('gear')}+${items.reduce((sum, item) => sum + G.scrapValue(item), 0)}</p></div><div class="row"><button type="button" data-id="no">やめる</button><button type="button" class="main" data-id="yes">分解する</button></div>`, { onPress: ({ id }) => { closeDialog(); if (id === 'yes') scrap(items); } }); }

// 敵の強さを決める。いまの艦のTierが合わないときは、出られる艦を選んでもらう
function chooseStage(stage) {
  const range = STAGE_TIERS[stage - 1];
  const able = G.fits(save, range);
  const done = () => { save.stage = stage; store(); closeDialog(); draw(); };
  if (able.includes(save.pick)) { done(); return; }
  dialog(`<div class="about"><h2>敵 Lv.${stage}</h2></div>${riders(range, able, '')}<div class="row"><button type="button" data-id="no">やめる</button></div>`, { onPress: ({ rider }) => { if (!rider) { closeDialog(); return; } looking = save.pick = rider; refresh3d(); done(); } });
}

function act(name, one) {
  if (name === 'go') { calls.onSortie(); return false; }
  if (name === 'duel') { calls.onDuel(); return false; }
  if (name === 'story') { tab = 'story'; return true; }
  if (name === 'back') { tab = 'home'; return true; }
  if (name === 'drill') { calls.onDrill(); return false; }
  if (name === 'guide') { calls.onGuide(); return false; }
  if (name === 'setup') { calls.onSetup(); return false; }
  if (name === 'open' || name === 'many') { (name === 'many' ? openMany : openNext)(save, () => { closeDialog(); medals(); draw(); }); return false; }
  if (name === 'tree') { tab = 'boat'; training = squad = false; return true; }
  if (name === 'corps') { tab = 'boat'; squad = true; return true; }
  if (name === 'train') { training = true; return true; }
  if (name === 'ready') { tab = 'home'; return true; }
  if (name === 'reset') one.points = {};
  if (name === 'refit') { if (!G.canRefit(save, looking)) return false; save.merit -= G.refitCost(save, looking); one.refit = (one.refit || 0) + 1; A.cue('drop2'); }
  if (name === 'junk') { const list = save.items.filter((item) => item.rarity <= 1 && !item.plus && !inUse(item.id)); confirm(`<div class="tiles">${list.slice(0, 12).map((x) => `<span ${color(x.rarity)}>${art(`gear:${x.base}`)}</span>`).join('')}</div>`, list); return false; }
  if (name === 'buy') {
    const { cost } = SUBS[looking];
    if (!G.canBuy(save, looking)) return false;
    save.merit -= cost; save.owned.push(looking); save.pick = looking; G.settleStage(save);
    A.cue('drop4'); celebrate(`${SUBS[looking].name}<br>配備`); medals();
  }
  if (name === 'map') {
    dialog(`<div class="maps"><button type="button" data-id="any" aria-pressed="${save.map === 'any'}">${icon('dice')}<b>おまかせ</b></button>${MAP_ORDER.map((id) => `<button type="button" data-id="${id}" data-say="${MAPS[id].name}|${MAPS[id].text}" aria-pressed="${save.map === id}">${art(`map:${id}`)}<b>${MAPS[id].name}</b><small data-help="layer">${icon('depth')}${MAPS[id].layer}m</small></button>`).join('')}</div>`, { onPress: ({ id }) => { save.map = id; store(); closeDialog(); draw(); } });
    return false;
  }
  if (name === 'mode') {   // 遭遇戦の決まり
    dialog(`<div class="ways">${Object.entries(MODES).map(([id, one]) => `<button type="button" data-id="${id}" aria-pressed="${save.mode === id}">${RULE_ART[id]()}<span><b>${one.name}</b><small>${one.text}</small></span></button>`).join('')}</div>`, { onPress: ({ id }) => { save.mode = id; store(); closeDialog(); draw(); } });
    return false;
  }
  if (name === 'count') {   // 遭遇戦の隻数
    const row = (n, kind) => `<span class="ships ${kind}">${icon('sub').repeat(n)}</span>`;
    dialog(`<div class="counts">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<button type="button" data-id="${n}" aria-pressed="${save.many === n}"><b>${n} 対 ${n}</b>${row(n, 'ally')}${row(n, 'foe')}</button>`).join('')}</div>`, { onPress: ({ id }) => { save.many = Number(id); store(); closeDialog(); draw(); } });
    return false;
  }
  if (name === 'stage') {
    dialog(`<div class="stages">${STAGES.map((text, i) => { const open = i < save.open; const able = G.fits(save, STAGE_TIERS[i]).length > 0; return `<button type="button" data-id="${i + 1}" ${open && able ? '' : 'disabled'} aria-pressed="${save.stage === i + 1}" aria-label="敵の強さ ${i + 1}" data-say="敵の強さ ${i + 1}：${text}|${open ? `出られるのは Tier ${tierText(STAGE_TIERS[i])} の艦。${able ? '' : 'まだ持っていない。'}もらえる戦功は${stagePay(i + 1).toFixed(1)}倍。` : `Lv.${i}で勝つと選べる。`}"><b>${open ? i + 1 : icon('lock')}</b>${tier(STAGE_TIERS[i])}<small>${icon('merit', 'gold')}×${stagePay(i + 1).toFixed(1)}</small></button>`; }).join('')}</div><p class="note">Ⅰ〜Ⅴは、出られる艦のTier。　${icon('flag')} 勝つと次のLvが開く。</p>`, { onPress: ({ id }) => { chooseStage(Number(id)); } });
    return false;
  }
  if (name === 'name') {
    dialog(`<div class="about">${boatArt(looking, 'hero')}</div><input id="ship-name" maxlength="12" autocomplete="off" aria-label="艦の名前" placeholder="艦の名前" value="${esc(one.name)}"><div class="row"><button type="button" data-id="no">やめる</button><button type="button" class="main" data-id="yes">決める</button></div>`, { onPress: ({ id }) => { if (id === 'yes') { one.name = $('ship-name').value.trim().slice(0, 12); store(); } closeDialog(); draw(); } });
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
  if (button.dataset.tab) { tab = button.dataset.tab; training = squad = false; if (!has(looking) && tab !== 'boat') { looking = save.pick; refresh3d(); } draw(); return; }
  press(button);
});
export const showBoat = (id) => { looking = id; tab = 'boat'; training = squad = false; refresh3d(); draw(); };
export const showTab = (id) => { tab = id; draw(); };
