// 無音潜航：戦いの結果と、箱を開ける演出。どちらも絵と数字で見せる。
import { SUBS, SUB_ORDER } from './data.js';
import { STARS } from './story.js';
import { RARITY, GEAR, STATS, PAINTS, BOXES, MEDALS, RANKS, MAX_LEVEL, levelNeed, openBox, gearMods, gearScore, boatOf, itemOf, freePoints } from './growth.js';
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
  const next = SUB_ORDER.find((one) => !save.owned.includes(one));
  const total = Object.values(save.boxes).reduce((sum, n) => sum + n, 0);
  dialog(`<h2 class="result ${data.tone}">${data.title}</h2>
    ${data.story ? `<div class="stars">${data.stars.map((on, i) => `<span class="${on ? 'on' : ''}" data-say="${on ? '取った星' : 'まだ取っていない星'}|${i ? (data.story.stars[i - 1] === 'time' ? `${Math.round(data.story.limit / 60)}分以内に果たす。` : data.story.stars[i - 1] === 'shots' ? `使う魚雷を${data.story.shots}本までにおさえる。` : `${STARS[data.story.stars[i - 1]].text}。`) : '任務を果たす。'}">${icon('star', 'large')}${icon(i ? STARS[data.story.stars[i - 1]].icon : 'flag')}</span>`).join('')}</div>` : ''}
    ${data.story && data.tone === 'win' ? `<p class="why">${data.why}</p>` : ''}
    ${data.prey.length ? `<div class="prey">${data.prey.map((type) => `<span>${art(`side:${type}`, 'foe')}</span>`).join('')}</div>` : data.story && data.tone === 'win' ? '' : `<p class="why">${data.why}</p>`}
    <div class="gain">${data.lines.map(([name, n, value]) => `<span data-help="line:${name}" class="later">${icon(LINE_ICONS[name] || 'merit', 'large')}${n > 1 ? `<i>×${n}</i>` : ''}<b>${Math.round(value)}</b></span>`).join('')}</div>
    <p class="sum" data-help="sum">${icon('merit', 'gold large')}<b id="sum">0</b></p>
    <div class="grow" data-help="level">${art(`boat:${id}:${boat.paint}:0`)}${ring(change.from.level)}<div class="meter"><i id="lvbar" style="width:${change.from.level >= MAX_LEVEL ? 100 : (change.from.exp / levelNeed(change.from.level)) * 100}%"></i></div></div>
    <div id="news"></div>
    ${data.crew ? `<details><summary>${icon('book')}成績</summary>${data.crew}</details>` : ''}
    <div class="row"><button type="button" data-id="home" data-say="母港へ|母港に帰って、艦や装備を整える。">${icon('home', 'large')}<small>母港</small></button><button type="button" data-id="again" data-say="もう一度|同じ戦いに、もう一度出る。">${icon('reload', 'large')}<small>もう一度</small></button>${total ? `<button type="button" class="main" data-id="box" aria-label="箱を開ける">${icon('box', 'large')}<small>箱 ${total}</small></button>` : ''}</div>`, {
    onPress: ({ id: act }) => {
      if (act === 'box') openAll(save, () => { closeDialog(); home(); });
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
    if (change.to.level > change.from.level) news(`${icon('up', 'large')}<span>強化点<b>${freePoints(boat)}</b></span>`, 'good', '強化点|練度が上がった。母港の「艦」で、好きなところを強くできる。');
    if (change.rankTo > change.rankFrom) { news(`${insignia(change.rankTo)}<span>${RANKS[change.rankTo][1]}</span>`, 'gold', `昇進|階級が${RANKS[change.rankTo][1]}に上がった。`); A.cue('drop3'); await wait(250); }
    if (change.paint) { news(`${art(`boat:${id}:${change.paint}:0`)}<span>${PAINTS[change.paint].name}</span>`, 'gold', `新しい塗装|${PAINTS[change.paint].text}母港の「艦」で塗れる。`); A.cue('drop4'); await wait(300); }
    if (change.unlocked) news(`${icon('flag', 'large')}<span>敵 Lv.${change.unlocked}</span>`, 'gold', '次の強さが開いた|遭遇戦で、より強い敵を選べる。もらえるものも増える。');
    for (const one of change.medals) { news(`${medalArt(one, true)}<span>${MEDALS[one].name}</span>`, 'gold', `勲章「${MEDALS[one].name}」|${MEDALS[one].text}。`); A.cue('gain'); await wait(200); }
    for (const kind of change.boxes) { news(art(`crate:${kind}`), 'crate', `${BOXES[kind].name}|もらった箱。下の箱のボタンか、母港の「箱」で開ける。`); A.cue('tick'); await wait(120); }
    if (next && box.isConnected) news(`${art(`boat:${next}:black`)}<div class="meter"><i style="width:${Math.min(100, (save.merit / SUBS[next].cost) * 100)}%"></i></div>`, `next ${save.merit >= SUBS[next].cost ? 'good' : ''}`, `次の艦：${SUBS[next].name}|戦功が${SUBS[next].cost}たまると配備できる。いまは${save.merit}。`);
    box.classList.add('told');
  })();
}

// 箱をひとつ開けて、中身を1枚ずつ見せる
let store = () => {};
export const setStore = (fn) => { store = fn; };
export function openOne(save, kind, done) {
  const got = openBox(save, kind);
  store();
  const best = Math.max(...got.map((one) => one.rarity));
  dialog(`<div class="open" style="--c:${BOXES[kind].color}"><button type="button" class="chest" data-id="lift" aria-label="${BOXES[kind].name}を開ける">${art(`crate:${kind}`, 'shut')}${art(`crate:${kind}:open`, 'ajar')}</button><div class="cards"></div><div class="row" hidden></div></div>`, {
    wide: 'clear',
    onPress: async ({ id, uid, slot }, button) => {
      const root = $('dialog').querySelector('.open');
      if (id === 'lift' && !root.classList.contains('going')) {
        root.classList.add('going');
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
        const left = Object.values(save.boxes).reduce((a, b) => a + b, 0);
        const row = root.querySelector('.row');
        row.innerHTML = `<button type="button" data-id="close">閉じる</button>${left ? `<button type="button" class="main" data-id="next" aria-label="次の箱">${icon('box', 'large')}${left}</button>` : ''}`;
        row.hidden = false;
        row.lastElementChild.focus({ preventScroll: true });
      }
      if (id === 'fit') { boatOf(save, save.pick).fit[slot] = uid; store(); button.disabled = true; button.innerHTML = icon('check'); A.cue('bell'); }
      if (id === 'paint') { boatOf(save, save.pick).paint = uid; store(); button.disabled = true; button.innerHTML = icon('check'); A.cue('bell'); }
      if (id === 'next') openAll(save, done);
      if (id === 'close') { if (done) done(); else closeDialog(); }
    },
  });
}
export function openAll(save, done) {
  const kind = ['secret', 'naval', 'salvage'].find((one) => save.boxes[one] > 0);
  if (kind) openOne(save, kind, done); else done();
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
