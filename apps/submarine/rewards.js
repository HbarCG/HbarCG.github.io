// 無音潜航：戦いの結果と、箱を開ける演出。どちらも絵と数字で見せる。
import { SUBS } from './data.js';
import { STARS } from './story.js';
import { RARITY, GEAR, STATS, PAINTS, BOXES, MEDALS, RANKS, MAX_LEVEL, levelNeed, CORPS, CORPS_MAX, corpsNeed, openBox, gearMods, gearScore, boatOf, itemOf, freePoints, nextBoat, pathOf, canBuy } from './growth.js';
import { $, dialog, closeDialog, calm, buzz } from './dialog.js';
import { medalArt } from './dock.js';
import { art } from './gallery.js';
import { icon, insignia } from './icons.js';
import * as A from './audio.js';

const wait = (ms) => new Promise((done) => { setTimeout(done, calm() ? 0 : ms); });

// 性能の伸びを、印と数字だけで並べる
export const chips = (mods) => `<span class="chips">${Object.entries(mods).map(([key, value]) => `<span data-help="stat:${key}">${icon(key)}+${STATS[key].unit === 'dB' ? `${value.toFixed(1)}dB` : `${Math.max(1, Math.round(value))}${STATS[key].unit}`}</span>`).join('')}</span>`;

// 数字を少しずつ増やして見せる
async function countUp(element, to, ms) {
  if (calm()) { element.textContent = to; return; }
  const start = performance.now();
  let last = 0;
  await new Promise((done) => {
    const tick = () => {
      if (!element.isConnected) { done(); return; }
      const t = Math.min(1, (performance.now() - start) / ms);
      element.textContent = Math.round(to * (1 - (1 - t) ** 3));
      if (performance.now() - last > 60 && t < 1) { last = performance.now(); A.cue('tick'); }
      if (t < 1) requestAnimationFrame(tick); else done();
    };
    tick();
  });
}

const LINE_ICONS = { 任務: 'star', 対地攻撃: 'missile', 撃沈: 'sunk', 命中: 'warhead', 回避: 'turn', 探知の支援: 'ear', 海域の確保: 'zone', 勝利: 'flag', 引き分け: 'flag', 敗北: 'flag', 生還: 'life' };
const ring = (level) => `<b class="lv" id="lv">${level}</b>`;

// data: { title, tone, why, lines, total, rate, id, change, crew, prey }
export function showResult(save, data, { again, home }) {
  const { change, id } = data;
  const boat = boatOf(save, id);
  const next = nextBoat(save, id);
  const total = boxCount(save);
  const { key, from, to } = change.corps;   // この艦の系統で上がった、部隊の力
  const share = ({ level, exp }) => (level >= CORPS_MAX ? 100 : (exp / corpsNeed(level)) * 100);
  dialog(`<h2 class="result ${data.tone}">${data.title}</h2>${data.top || ''}
    ${data.story ? `<div class="stars">${data.stars.map((on, i) => `<span class="${on ? 'on' : ''}" data-say="${on ? '取った星' : 'まだ取っていない星'}|${i ? (data.story.stars[i - 1] === 'time' ? `${Math.round(data.story.limit / 60)}分以内に果たす。` : data.story.stars[i - 1] === 'shots' ? `使う魚雷を${data.story.shots}本までにおさえる。` : `${STARS[data.story.stars[i - 1]].text}。`) : '任務を果たす。'}">${icon('star', 'large')}${icon(i ? STARS[data.story.stars[i - 1]].icon : 'flag')}</span>`).join('')}</div>` : ''}
    ${data.story && data.tone === 'win' ? `<p class="why">${data.why}</p>` : ''}
    ${data.prey.length ? `<div class="prey">${data.prey.map((type) => `<span>${art(`side:${type}`, 'foe')}</span>`).join('')}</div>` : data.story && data.tone === 'win' ? '' : `<p class="why">${data.why}</p>`}
    <div class="gain">${data.lines.map(([name, n, value]) => `<span data-help="line:${name}" class="later">${icon(LINE_ICONS[name] || 'merit', 'large')}${n > 1 ? `<i>×${n}</i>` : ''}<b>${Math.round(value)}</b></span>`).join('')}</div>
    <p class="sum" data-help="sum">${icon('merit', 'gold large')}<b id="sum">0</b></p>
    <div class="grow" data-help="level">${art(`boat:${id}:${boat.paint}:0`)}${ring(change.from.level)}<div class="meter"><i id="lvbar" style="width:${change.from.level >= MAX_LEVEL ? 100 : (change.from.exp / levelNeed(change.from.level)) * 100}%"></i></div></div>
    <div class="grow corps-gain" style="--l:${CORPS[key].color}" data-say="部隊の力「${CORPS[key].name}」|${CORPS[key].text}。この系統の艦で戦うと上がり、部隊のどの艦にも効く。"><span>${icon(CORPS[key].icon)}${CORPS[key].name}</span><b class="lv" id="cplv">${from.level}</b><div class="meter"><i id="cpbar" style="width:${share(from)}%"></i></div></div>
    <div id="news"></div>
    ${data.crew ? `<details><summary>${icon('book')}成績</summary>${data.crew}</details>` : ''}
    <div class="row"><button type="button" data-id="home" data-say="母港へ|母港に帰って、艦や装備を整える。">${icon('home', 'large')}<small>母港</small></button><button type="button" data-id="again" data-say="もう一度|同じ戦いに、もう一度出る。">${icon('reload', 'large')}<small>もう一度</small></button>${total ? `<button type="button" class="main" data-id="box" aria-label="箱を開ける">${icon('box', 'large')}<small>箱 ${total}</small></button>` : ''}</div>`, {
    onPress: ({ id: act }) => {
      if (act === 'box') openNext(save, () => { closeDialog(); home(); });
      if (act === 'again') { closeDialog(); again(); }
      if (act === 'home') { closeDialog(); home(); }
    },
  });

  const box = $('dialog').firstElementChild;
  const news = (html, kind = '', say = '') => { if (!box.isConnected) return; const p = document.createElement('div'); p.className = `news ${kind}`; p.innerHTML = html; if (say) p.dataset.say = say; $('news').append(p); };
  (async () => {
    for (const line of box.querySelectorAll('.gain .later')) { line.classList.remove('later'); A.cue('tick'); await wait(190); if (!box.isConnected) return; }
    await countUp($('sum'), data.total, 700);
    // 練度の帯を、上がったぶんだけ何度も満たす
    for (let level = change.from.level; level <= change.to.level; level += 1) {
      if (!box.isConnected) return;
      const last = level === change.to.level;
      $('lvbar').style.width = `${last ? (level >= MAX_LEVEL ? 100 : (change.to.exp / levelNeed(level)) * 100) : 100}%`;
      await wait(520);
      if (last || !box.isConnected) break;
      $('lv').textContent = level + 1;
      $('lvbar').style.transition = 'none'; $('lvbar').style.width = '0%'; void $('lvbar').offsetWidth; $('lvbar').style.transition = '';
      box.querySelector('.grow').classList.remove('burst'); void box.offsetWidth; box.querySelector('.grow').classList.add('burst');
      A.cue('level'); buzz(40);
      await wait(260);
    }
    if (!box.isConnected) return;
    $('cpbar').style.width = `${to.level > from.level ? 100 : share(to)}%`;
    await wait(420);
    if (!box.isConnected) return;
    if (to.level > from.level) {
      $('cplv').textContent = to.level;
      $('cpbar').style.width = `${share(to)}%`;
      box.querySelector('.corps-gain').classList.add('burst');
      A.cue('gain');
    }
    if (change.to.level > change.from.level) news(`${icon('up', 'large')}<span>強化点<b>${freePoints(boat)}</b></span>`, 'good', '強化点|練度が上がった。母港の「艦」で、好きなところを強くできる。');
    if (change.rankTo > change.rankFrom) { news(`${insignia(change.rankTo)}<span>${RANKS[change.rankTo][1]}</span>`, 'gold', `昇進|階級が${RANKS[change.rankTo][1]}に上がった。`); A.cue('drop3'); await wait(250); }
    if (change.paint) { news(`${art(`boat:${id}:${change.paint}:0`)}<span>${PAINTS[change.paint].name}</span>`, 'gold', `新しい塗装|${PAINTS[change.paint].text}母港の「艦」で塗れる。`); A.cue('drop4'); await wait(300); }
    if (change.unlocked) news(`${icon('flag', 'large')}<span>敵 Lv.${change.unlocked}</span>`, 'gold', '次の強さが開いた|遭遇戦で、より強い敵を選べる。もらえるものも増える。');
    for (const one of change.medals) { news(`${medalArt(one, true)}<span>${MEDALS[one].name}</span>`, 'gold', `勲章「${MEDALS[one].name}」|${MEDALS[one].text}。`); A.cue('gain'); await wait(200); }
    for (const kind of change.boxes) { news(art(`crate:${kind}`), 'crate', `${BOXES[kind].name}|もらった箱。下の箱のボタンか、母港の「箱」で開ける。`); A.cue('tick'); await wait(120); }
    for (const one of change.paths) { news(`${art(`boat:${one}:black`)}<span>${icon('path')}${SUBS[one].name}</span>`, 'gold', `${SUBS[one].name}への道が開いた|条件がそろった。戦功${SUBS[one].cost}で配備できる。`); A.cue('drop3'); await wait(250); }
    // 次の艦まで：練度・撃沈・戦功の、いちばん足りないところまでの帯
    if (next && box.isConnected) {
      const bar = (mark, value, all) => `<span>${icon(mark)}<div class="meter"><i style="width:${Math.min(100, (value / all) * 100)}%"></i></div></span>`;
      const list = pathOf(save, next);
      const need = list.find((one) => !one.ok && one.from === id) || list.find((one) => !one.ok) || list[0];
      news(`${art(`boat:${next}:black`)}<div class="bars">${bar('up', need.nowLevel - 1, need.level - 1)}${bar('sunk', need.nowKills, need.kills)}${bar('merit', save.merit, SUBS[next].cost)}</div>`, `next ${canBuy(save, next) ? 'good' : ''}`, `次の艦：${SUBS[next].name}|${list.map((one) => `${SUBS[one.from].name}を練度${one.level}まで育て、${one.kills}隻沈める（いま練度${one.nowLevel}・${one.nowKills}隻）。`).join('')}そして戦功${SUBS[next].cost}（いま${save.merit}）。`);
    }
    box.classList.add('told');
  })();
}

// 箱をひとつ開けて、中身を1枚ずつ見せる
let store = () => {};
export const setStore = (fn) => { store = fn; };
const boxCount = (save) => Object.values(save.boxes).reduce((sum, n) => sum + n, 0);
const manyButton = (n) => `<button type="button" data-id="many">${icon('box', 'large')}<small>まとめて ${n}</small></button>`;
export function openOne(save, kind, done) {
  const got = openBox(save, kind);
  store();
  const best = Math.max(...got.map((one) => one.rarity));
  dialog(`<div class="open" style="--c:${BOXES[kind].color}"><button type="button" class="chest" data-id="lift" aria-label="${BOXES[kind].name}を開ける">${art(`crate:${kind}`, 'shut')}${art(`crate:${kind}:open`, 'ajar')}</button><div class="cards"></div><div class="row">${boxCount(save) ? manyButton(boxCount(save) + 1) : ''}</div></div>`, {
    wide: 'clear',
    onPress: async ({ id, uid, slot }, button) => {
      const root = $('dialog').querySelector('.open');
      if (id === 'lift' && !root.classList.contains('going')) {
        root.classList.add('going');
        root.querySelector('.row').hidden = true;
        // ふたのすき間から、いちばん良い中身の色がもれる
        root.style.setProperty('--glow', RARITY[best].color);
        A.cue('latch'); buzz(30);
        await wait(best >= 3 ? 1100 : 650);
        if (!root.isConnected) return;
        root.classList.add('opened');
        for (const one of got) {
          const card = document.createElement('div');
          card.className = `card r${one.rarity}`;
          card.style.setProperty('--r', RARITY[one.rarity].color);
          card.innerHTML = cardHtml(save, one);
          root.querySelector('.cards').append(card);
          A.cue(`drop${one.type === 'parts' ? 0 : one.rarity}`);
          if (one.rarity >= 3) buzz([40, 40, 120]);
          await wait(one.rarity >= 3 ? 750 : 380);
          if (!root.isConnected) return;
        }
        const left = boxCount(save);
        const row = root.querySelector('.row');
        row.innerHTML = `<button type="button" data-id="close">閉じる</button>${left > 1 ? manyButton(left) : ''}${left ? `<button type="button" class="main" data-id="next" aria-label="次の箱">${icon('box', 'large')}<small>次の箱</small></button>` : ''}`;
        row.hidden = false;
        row.lastElementChild.focus({ preventScroll: true });
      }
      wear(save, id, uid, slot, button);
      if (id === 'next') openNext(save, done);
      if (id === 'many') openMany(save, done, root.classList.contains('going') ? [] : got, root.classList.contains('going') ? [] : [kind]);
      if (id === 'close') { if (done) done(); else closeDialog(); }
    },
  });
}
// 出たものを、その場でいまの艦に積む・塗る
function wear(save, id, uid, slot, button) {
  if (id !== 'fit' && id !== 'paint') return;
  if (id === 'fit') boatOf(save, save.pick).fit[slot] = uid; else boatOf(save, save.pick).paint = uid;
  store();
  button.disabled = true;
  button.innerHTML = icon('check');
  A.cue('bell');
}
const BEST_FIRST = ['secret', 'naval', 'salvage'];
export function openNext(save, done) {
  const kind = BEST_FIRST.find((one) => save.boxes[one] > 0);
  if (kind) openOne(save, kind, done); else done();
}

// 残りの箱をまとめて開ける。got と kinds は、ふたを開ける前の1箱があるときの、その中身と種類
export function openMany(save, done, got = [], kinds = []) {
  got = [...got];
  kinds = [...kinds];
  for (const kind of BEST_FIRST) while (save.boxes[kind] > 0) { got.push(...openBox(save, kind)); kinds.push(kind); }
  store();
  if (!kinds.length) { done(); return; }
  const parts = got.reduce((sum, one) => sum + (one.parts || 0), 0);
  // よいものを上に並べ、下（ふつうのもの）から順に見せていく。持っていた塗装は、部品の数に入れてある
  const list = got.filter((one) => one.type === 'gear' || one.fresh && one.type === 'paint').sort((a, b) => b.rarity - a.rarity || (b.type === 'paint') - (a.type === 'paint'));
  const best = list.length ? list[0].rarity : 0;
  let skip = false;
  const beat = (ms) => (skip || ms <= 0 ? null : wait(ms));
  const name = (one) => (one.type === 'paint' ? `塗装「${PAINTS[one.paint].name}」` : GEAR[one.item.base].name);
  dialog(`<div class="open haul"><button type="button" class="chest" data-id="lift" aria-label="${kinds.length}箱をまとめて開ける">${kinds.slice(0, 5).reverse().map((kind, i, all) => `<span class="pile" style="--i:${i - (all.length - 1) / 2}">${art(`crate:${kind}`, 'shut')}${art(`crate:${kind}:open`, 'ajar')}</span>`).join('')}<b>×${kinds.length}</b></button>
    <p class="sum" data-help="stat:gear" hidden>${icon('gear', 'large')}+<b id="haul-parts">0</b></p><div class="tiles"></div><div class="look"></div><div class="row" hidden><button type="button" class="main" data-id="close">閉じる</button></div></div>`, {
    wide: 'clear',
    onPress: async ({ id, uid, slot, at }, button) => {
      const root = $('dialog').querySelector('.open');
      const tiles = root.querySelector('.tiles');
      const look = (i) => {
        const one = list[i];
        tiles.querySelectorAll('button').forEach((tile, k) => tile.setAttribute('aria-pressed', k === i));
        root.querySelector('.look').innerHTML = `<div class="card r${one.rarity}" style="--r:${RARITY[one.rarity].color}">${cardHtml(save, one)}</div>`;
      };
      if (id === 'lift' && root.classList.contains('going')) skip = true;   // もう一度触れると、最後まで一気に見せる
      if (id === 'lift' && !root.classList.contains('going')) {
        root.classList.add('going');
        root.style.setProperty('--glow', RARITY[best].color);
        A.cue('latch'); buzz(30);
        await beat(best >= 3 ? 1100 : 650);
        if (!root.isConnected) return;
        root.classList.add('opened');
        root.querySelector('.sum').hidden = false;
        tiles.innerHTML = list.map((one, i) => `<button type="button" class="r${one.rarity} wait" data-id="see" data-at="${i}" style="--r:${RARITY[one.rarity].color}" aria-label="${RARITY[one.rarity].name} ${name(one)}" data-say="${name(one)}（${RARITY[one.rarity].name}）|触れると、下に大きく出る。">${art(one.type === 'paint' ? `boat:${save.pick}:${one.paint}:0` : `gear:${one.item.base}`)}${one.fresh ? '<em>NEW</em>' : ''}</button>`).join('');
        countUp($('haul-parts'), parts, 700);
        // 箱が多いほど、1つずつは早く出す。画面の遅い端末では、遅れた分を待たずに追いつく
        const pace = Math.min(110, 1800 / list.length);
        const slow = Math.min(420, 3500 / list.filter((one) => one.rarity >= 3).length);
        let due = performance.now();
        for (let i = list.length - 1; i >= 0; i -= 1) {
          const { rarity } = list[i];
          tiles.children[i].classList.remove('wait');
          if (!skip) A.cue(`drop${rarity}`);
          if (rarity >= 3 && !skip) buzz([40, 40, 120]);
          due += rarity >= 3 ? slow : pace;
          await beat(due - performance.now());
          if (!root.isConnected) return;
        }
        if (list.length) look(0);
        root.classList.add('done');
        root.querySelector('.row').hidden = false;
        root.querySelector('.row .main').focus({ preventScroll: true });
      }
      if (id === 'see' && root.classList.contains('done')) look(Number(at));
      wear(save, id, uid, slot, button);
      if (id === 'close') { if (done) done(); else closeDialog(); }
    },
  });
}

function cardHtml(save, one) {
  const fresh = one.fresh ? '<em>NEW</em>' : '';
  if (one.type === 'parts') return `${art('gear:parts')}<b>+${one.parts}</b>`;
  if (one.type === 'paint') return `${fresh}${art(`boat:${save.pick}:${one.paint}:0`)}<b>${PAINTS[one.paint].name}</b>${one.fresh ? `<button type="button" data-id="paint" data-uid="${one.paint}">${icon('pen')}塗る</button>` : `<span class="chips"><span>${icon('gear')}+${one.parts}</span></span>`}`;
  const { item } = one;
  const { slot } = GEAR[item.base];
  const now = itemOf(save, boatOf(save, save.pick).fit[slot]);
  const more = gearScore(item) - (now ? gearScore(now) : 0);
  return `${fresh}${art(`gear:${item.base}`)}<b>${GEAR[item.base].name}</b>${chips(gearMods(item))}${more > 0 ? `<button type="button" data-id="fit" data-slot="${slot}" data-uid="${item.id}"><span class="up">▲</span>積む</button>` : ''}`;
}
