// AFTERGLOW：港の画面（市場・依頼・造船所・船団・酒場・クレイドル）と、星図。
import { SYSTEMS, GOODS, MARKETS, HULLS, MAKERS, LINES, TUNING, SLOTS, GEAR, GRADES, QUIRKS, SHARES, gearOf, PILOTS, ROLES, MODULES, BASE, RANKS, ARK_PEOPLE, TRADE, PEOPLES, BOND, PERKS, CLUSTERS, rankOf, hops } from './data.js';
import * as S from './state.js';
import * as F from './finds.js';
import * as G from './growth.js';
import * as R from './trust.js';
import { meters, changed, fitEffects, tuneEffects, trial, versus } from './compare.js';
import { picture } from './gallery.js';
import { face } from './faces.js';
import { emblem, kind, sign } from './icons.js';
import { cue } from './audio.js';

const $ = (id) => document.getElementById(id);
const num = (n) => Math.round(n).toLocaleString('ja-JP');
const coin = (n) => `<span class="coin">${num(n)}</span>`;
// ふだんは名前・数字・印だけを出す。説明の文は more() で包み、下の「i」を押しているあいだだけ見せる
let wordy = false;
const more = (html) => (wordy ? html : '');
const head = (en, side = '') => `<h3>${en}${side ? `<small>${side}</small>` : ''}</h3>`;
const pips = (n, max = 5) => `<span class="pips" role="img" aria-label="${n}/${max}">${'<i class="on"></i>'.repeat(n)}${'<i></i>'.repeat(Math.max(0, max - n))}</span>`;
// 値段だけを書いた「買う」ボタン
const buyButton = (act, price, off = false, verb = '買う') => `<button type="button" data-do="${act}" aria-label="${verb} ${num(price)}" ${off ? 'disabled' : ''}>${coin(price)}</button>`;
// まだ買えない品には、値段のかわりに「LICENSE 3」の札を出す
export const lock = (why) => `<span class="lock">${sign('lock')}${why}</span>`;
const wait = (sec) => (sec >= 60 ? `${Math.ceil(sec / 60)}分` : `${Math.ceil(sec)}秒`);
let game, tab = 'market', row = null, amount = 1, yard = 'gear', shipId = null, slot = 'gun', chosen = null, maker = null, picked = null, lot = null;
// 付けかえ・改造・乗りかえの直前の性能。{ uid, st, hull }。次に別の所をさわるまで、どう変わったかを見せておく
let before = null;

export function setup(g) {
  game = g;
  $('dock').addEventListener('click', onClick);
  $('dock').addEventListener('input', (e) => { if (e.target.id === 'amount') { amount = +e.target.value; paintTrade(); } });
  $('dock').addEventListener('change', (e) => { const { role, pilot, goal } = e.target.dataset; if (role) { const why = S.setRole(game.s, S.shipBy(game.s, +role), e.target.value); if (why) game.toast(why, 'bad'); } else if (pilot) S.assign(game.s, S.shipBy(game.s, +pilot), e.target.value); else if (goal !== undefined) game.s.base.goal = e.target.value || null; else return; cue('press'); game.save(); render(); });
}
export function open(first = null) { tab = first || (MARKETS[game.s.place.system] ? 'market' : 'jobs'); row = null; shipId = game.s.active; maker = S.shopMaker(game.s.place.system) || 'holloway'; picked = null; before = null; $('dock').hidden = false; render(); }
export const close = () => { $('dock').hidden = true; game.showShip(null); };
export const isOpen = () => !$('dock').hidden;

const TABS = () => { const { s } = game, here = s.place.system; return [['market', 'MARKET', '市場', MARKETS[here]], ['jobs', 'JOBS', '依頼', here !== 'mimi'], ['yard', 'SHIPYARD', '造船所', here !== 'mimi'], ['fleet', 'FLEET', '船団', true], ['bar', 'BAR', '酒場', here !== 'mimi' && here !== 'yuran'], ['base', 'CRADLE', '基地', s.base]].filter((t) => t[3]); };

let timer = 0;
// 港にいるあいだも時間は進むので、ときどき描きなおす（入力のとちゅうは待つ）
export function refresh(dt) { timer -= dt; if (timer > 0 || !isOpen() || document.activeElement?.matches?.('#dock select, #amount')) return; timer = 1; if (!$('purse')) return; $('purse').textContent = num(game.s.money); if (tab === 'base' || tab === 'fleet') render(true); const left = $('restock'); if (left) left.textContent = wait(F.stockOf(game.s, game.s.place.system).left); }

// 描けなかったときも、空の画面で止めない。何が起きたかを出し、開きなおすか、宇宙へ出られるようにする
export function render(quiet = false) {
  try { draw(quiet); } catch (error) {
    console.error(error); const where = String(error?.stack || '').match(/[\w-]+\.js[^\s)]*/)?.[0] || '', text = document.createElement('p'); text.className = 'note'; text.textContent = `${error?.message || error} ${where}`;
    $('dock').classList.remove('hangar'); $('dock').innerHTML = '<header><h2>SIGNAL LOST</h2></header><div id="dock-body"><p>港の画面を出せなかった。記録は残っている。</p></div><footer><button type="button" class="main" data-do="again">開きなおす</button><button type="button" data-do="leave">LAUNCH</button></footer>'; $('dock-body').append(text);
  }
}
function draw(quiet) {
  const { s } = game, here = s.place.system, tabs = TABS();
  if (!tabs.some((t) => t[0] === tab)) tab = tabs[0][0];
  const body = $('dock-body'), scroll = quiet || body?.dataset.tab === tab ? body?.scrollTop || 0 : 0, ship = S.activeShip(s), stats = S.shipStats(ship), goal = game.goal();
  $('dock').innerHTML = `<header><h2>${SYSTEMS[here].station.en}</h2><p class="purse"><small aria-label="積荷" data-heat="${Math.round(S.heat(s) * 5)}">${kind('cargo')}${S.cargoUsed(s)}/${stats.cargo}</small><span id="purse">${num(s.money)}</span></p></header>
    ${goal ? `<button type="button" class="goal${goal.here ? ' here' : ''}" data-do="${goal.here ? 'story' : 'map'}">${goal.text}${more(goal.hint ? `<small>${goal.hint}</small>` : '')}</button>` : ''}
    <nav>${tabs.map(([id, name, jp]) => `<button type="button" title="${jp}" data-do="tab:${id}"${id === tab ? ' aria-current="true"' : ''}>${sign(id)}<span>${name}</span>${id === 'base' && s.base?.raid ? '<i></i>' : ''}</button>`).join('')}</nav>
    <div id="dock-body" data-tab="${tab}">${VIEWS[tab](s, here, ship, stats)}</div>
    <footer><button type="button" data-do="map" aria-label="星図">${sign('route')}</button><button type="button" data-do="menu" aria-label="設定">${sign('gear')}</button><button type="button" class="info" data-do="info" aria-label="説明を出す" aria-pressed="${wordy}"${wordy ? ' aria-current="true"' : ''}><b>i</b></button><button type="button" class="main" data-do="leave">LAUNCH</button></footer>`;
  $('dock-body').scrollTop = scroll;
  // 造船所では、選んだ船を港の前に浮かべて見せる
  $('dock').classList.toggle('hangar', tab === 'yard'); game.showShip(tab !== 'yard' ? null : yard === 'buy' ? offer(s, here)?.hull : yard === 'book' ? picked : yard === 'build' ? Object.keys(G.PLANS).find((id) => G.PLANS[id].kind === 'ship' && G.planDone(s, id)) || S.activeShip(s).hull : S.shipBy(s, shipId)?.hull);
  // 開いた品の売り買いの欄が、画面の下に隠れないようにする
  if (tab === 'market' && row) { paintTrade(); if (!quiet) $('trade').scrollIntoView({ block: 'nearest' }); }
}

const VIEWS = {
  // ── 市場
  market(s, here) {
    // 配達で預かった荷（触れると JOBS へ）と、ここでは売れない荷を、上に出す。船倉を何が使っているか分かるように
    const goods = Object.keys(GOODS).filter((g) => S.quote(s, here, g) || s.cargo[g]).sort((a, b) => Boolean(S.quote(s, here, a)) - Boolean(S.quote(s, here, b)));
    const boxes = S.parcels(s).map((job) => `<tr data-do="tab:jobs" class="parcel" tabindex="0"><th>${GOODS[job.good]?.name || '預かり荷'}<span class="have">×${job.n}</span></th><td><em>配達</em></td><td>→ ${SYSTEMS[job.system].en}</td></tr>`).join('');
    return `${loopLine(s, here)}<table class="market"><tbody>${boxes}${goods.map((g) => {
      const q = S.quote(s, here, g), have = s.cargo[g] || 0, far = S.bestSale(s, g, here), rate = q ? q.buy / GOODS[g].base : 1, gain = q && far ? far.price - q.buy : 0;
      // 右はしは、ここより高く売れる港と、その差
      const near = !q && !far && S.nearestMarket(s, g, here), best = far && (gain > 0 || !q) ? `${SYSTEMS[far.place].en} <span class="gain">${q ? `+${gain}` : far.price}</span>` : near ? SYSTEMS[near].en : '';
      return `<tr data-do="row:${g}" class="${row === g ? 'open' : ''}${q ? '' : ' away'}" tabindex="0"><th>${GOODS[g].name}${have ? `<span class="have">×${have}</span>` : ''}${GOODS[g].banned ? '<em>禁制</em>' : ''}</th><td>${q ? `<b class="${rate < 0.8 ? 'cheap' : rate > 1.25 ? 'dear' : ''}">${q.buy}</b>${q.mood > 0.12 ? '<i class="up" aria-label="値上がり">▲</i>' : q.mood < -0.12 ? '<i class="down" aria-label="値下がり">▼</i>' : ''}` : '—'}</td><td>${best}</td></tr>${row === g && q ? '<tr class="trade"><td colspan="3" id="trade"></td></tr>' : ''}`;
    }).join('')}</tbody></table>${s.stats.trades || row ? '' : '<p class="hint">荷に触れて、売り買い</p>'}${S.heat(s) > 0.1 ? `<p class="line heat">狙われやすさ${pips(Math.round(S.heat(s) * 5))}</p>` : ''}${more('<p class="hint">右は、ここより高く売れる港と、その差。値段のない荷は、この港では売れない。一度にたくさん動かすほど、値段は不利になる。</p><p class="hint">LOOP：もうけて売る港を3つ以上回すと、売り上げに上乗せがつく。同じ2港の往復では切れる。</p><p class="hint">積荷の総額が高いほど、海賊に狙われる。</p>')}`;
  },
  // ── 依頼
  jobs(s, here) {
    const rank = rankOf(s.guild), next = RANKS[rank + 1];
    const card = (job, mine) => `<li class="line job"><div><b>${job.name}</b><small>${SYSTEMS[job.system].en}${job.kind === 'deliver' ? '' : `<span class="stars">LV.${job.level}</span>`}${job.kind === 'sweep' && mine ? ` ${job.done}/${job.want}` : ''}${job.kind === 'deliver' ? `<span class="load" title="使う船倉">${kind('cargo')}${job.n}</span>` : ''}</small>${more(`<p>${job.text}</p>`)}</div>${coin(job.pay)}<button type="button" data-do="${mine ? 'drop' : 'take'}:${job.id}">${mine ? 'やめる' : '受ける'}</button></li>`;
    return `<p class="rank"><b>${RANKS[rank].name}</b>${next ? `<small>${next.name} まで ${next.points - s.guild}</small>` : ''}</p>${s.jobs.length ? `${head('ACTIVE')}<ul class="list">${s.jobs.map((j) => card(j, true)).join('')}</ul>${head('BOARD')}` : ''}<ul class="list">${S.board(s, here).map((j) => card(j)).join('') || '<li class="empty">依頼なし</li>'}</ul>`;
  },
  // ── 造船所
  yard(s, here) {
    const ship = S.shipBy(s, shipId) || S.activeShip(s), planned = Object.keys(s.plans || {}).length > 0; shipId = ship.uid;
    const strip = s.ships.length < 2 ? '' : `<div class="ships">${s.ships.map((o) => `<button type="button" data-do="ship:${o.uid}"${o.uid === ship.uid ? ' aria-current="true"' : ''}>${emblem(HULLS[o.hull].maker)}${HULLS[o.hull].en}${o.uid === s.active ? '<i aria-label="乗船中"></i>' : ''}</button>`).join('')}</div>`;
    const sub = `<div class="subtabs">${[['gear', 'GEAR', '装備'], ['tune', 'TUNE', '改造'], ['buy', 'SHIPS', '船を買う'], ...(planned ? [['build', 'BUILD', '設計図から造る']] : []), ['book', 'CATALOG', '図鑑']].map(([id, n, jp]) => `<button type="button" data-do="yard:${id}"${id === yard ? ' aria-current="true"' : ''} title="${jp}">${n}</button>`).join('')}</div>${yard === 'book' ? '' : license(s)}`;
    if (yard === 'build' && planned) return sub + workshop(s);
    if (yard === 'buy') return sub + showroom(s, here);
    if (yard === 'book') return sub + catalog(s);
    const st = S.shipStats(ship), fix = S.repairCost(ship), hull = HULLS[ship.hull], active = S.activeShip(s), mine = ship === active, was = before?.uid === ship.uid ? before : mine ? null : { st: S.shipStats(active), hull: active.hull };
    const sheet = `${before?.uid === ship.uid && before.hull === ship.hull ? `<div class="changed" role="status"><p class="facts">${changed(st, before.st)}</p></div>` : ''}<p class="maker-line" style="--tone:${MAKERS[hull.maker].color}">${emblem(hull.maker)}${hull.en}${badge(hull.line)}${quirk(ship.quirk)}</p>${meters(st, was?.st, { hp: ship.hp, title: was && was.hull !== ship.hull ? versus(was.hull, ship.hull) : '', small: was?.hull === ship.hull })}${parts(st)}${trait(hull.line)}
      <p class="line acts">${ship.hp < 0.995 ? `<button type="button" data-do="fix" ${s.money < fix ? 'disabled' : ''}>修理 ${coin(fix)}</button>` : ''}${mine ? '' : `<button type="button" class="main" data-do="board:${ship.uid}">乗る</button><button type="button" data-do="swap:${ship.uid}">装備を入れかえる</button><button type="button" data-do="sellship:${ship.uid}" ${ship.pilot ? 'disabled' : ''}>売る ${coin(S.shipResale(ship))}</button>`}</p>`;
    if (yard === 'tune') return `${sub}${strip}${sheet}<ul class="list">${Object.entries(TUNING).map(([id, t]) => { const lv = ship.tune[id], cost = S.tunePrice(s, ship, id); return `<li class="line"><div><b>${t.en}</b>${pips(lv)}${lv < 5 ? `<p class="facts">${tuneEffects(ship, id)}</p>` : ''}</div>${lv >= 5 ? '<span class="on-now">MAX</span>' : S.tuneBlock(s, lv) ? lock(S.tuneBlock(s, lv)) : buyButton(`tune:${id}`, cost, s.money < cost, '改造')}</li>`; }).join('')}</ul>`;
    const now = ship.fit[slot], fits = (id) => gearOf(id).slot === slot, tier = (a, b) => gearOf(a.id || a).tier - gearOf(b.id || b).tier, stock = F.stockOf(s, here);
    const own = [...new Set(s.stash)].filter(fits).sort(tier), fresh = stock.gear.filter((o) => fits(o.id)).sort(tier), plain = F.standard(s, here).filter((id) => fits(id) && id !== now && !own.includes(id)).sort(tier);
    const buy = (act, price, id) => (S.gearBlock(s, id) ? lock(S.gearBlock(s, id)) : buyButton(act, price, s.money < price));
    const block = (en, rows, side) => (rows.length ? `${head(en, side)}<ul class="list gear">${rows.join('')}</ul>` : '');
    return `${sub}${strip}${sheet}<div class="slots">${Object.entries(SLOTS).map(([id, n]) => `<button type="button" data-do="slot:${id}"${id === slot ? ' aria-current="true"' : ''}><small>${n.en}</small>${ship.fit[id] ? gearName(ship.fit[id]) : '<em>—</em>'}${stock.gear.some((o) => gearOf(o.id).slot === id) ? '<i aria-label="入荷あり"></i>' : ''}</button>`).join('')}</div>
      ${block('EQUIPPED', now ? [gearRow(now, S.canStrip(slot) ? `<button type="button" data-do="strip:${slot}">外す</button>` : '', ship)] : [])}
      ${block('STORAGE', own.map((id) => gearRow(id, `<span class="pair"><button type="button" data-do="sellgear:${id}">売る ${coin(S.resale(id))}</button><button type="button" data-do="fit:${id}">付ける${s.stash.filter((o) => o === id).length > 1 ? `（${s.stash.filter((o) => o === id).length}）` : ''}</button></span>`, ship)))}
      ${block('ON OTHER SHIPS', s.ships.filter((o) => o !== ship && o.fit[slot] && o.fit[slot] !== now).map((o) => gearRow(o.fit[slot], `<button type="button" data-do="move:${o.uid}" aria-label="${HULLS[o.hull].en} と付け替える">⇄ ${HULLS[o.hull].en}</button>`, ship)))}
      ${block('IN STOCK', fresh.map((o) => gearRow(o.id, buy(`lot:${o.lot}`, o.price, o.id), ship)), restock(stock.left))}
      ${block('STANDARD', plain.map((id) => gearRow(id, buy(`fit:${id}`, GEAR[id].price, id), ship)))}
      ${more('<p class="hint">IN STOCK は、時間で入れかわる。宇宙の SIGNAL からも、装備が見つかる。⇄ は、ほかの船の装備と付け替える。</p>')}`;
  },
  // ── 船団
  fleet(s) {
    const free = Object.keys(s.pilots).filter((id) => !S.shipOf(s, id)), others = s.ships.filter((o) => o.uid !== s.active);
    return `<p class="rank">WINGMEN <b>${S.wings(s).length}/${S.wingMax(s)}</b></p>
      ${others.length ? `<ul class="list">${others.map((o) => { const p = o.pilot && PILOTS[o.pilot], k = o.pilot && S.pilotSkill(s, o.pilot), job = o.job; return `<li class="mate">${p ? face(p.face) : '<span class="face none"></span>'}<div><b>${HULLS[o.hull].en}</b>${badge(HULLS[o.hull].line)}
        <p class="line"><select aria-label="乗り手" data-pilot="${o.uid}"><option value="">乗り手なし</option>${[o.pilot, ...free].filter(Boolean).map((id) => `<option value="${id}"${id === o.pilot ? ' selected' : ''}>${PILOTS[id].name}</option>`).join('')}</select><select aria-label="役目" data-role="${o.uid}" ${p ? '' : 'disabled'}>${Object.entries(ROLES).map(([id, r]) => `<option value="${id}"${id === o.role ? ' selected' : ''}>${r.name}</option>`).join('')}</select></p>
        ${p && job ? `<p class="note">${SYSTEMS[job.from].en} → ${SYSTEMS[job.to].en}　${GOODS[job.good].name}×${job.n}<progress max="${job.time}" value="${job.time - job.left}"></progress></p>` : ''}${p ? more(`<p class="note">${ROLES[o.role].note}　戦い${k.fight.toFixed(1)} 商い${k.trade.toFixed(1)} 操船${k.fly.toFixed(1)}</p>`) : ''}</div></li>`; }).join('')}</ul>` : '<p class="empty">2隻目を買い、BAR で乗り手を雇うと、ここで役目を決められる</p>'}
      ${free.length ? `<p class="hint">待機中：${free.map((id) => PILOTS[id].name).join('、')}</p>` : ''}
      ${s.log.length ? `${head('LOG')}<ul class="log">${s.log.slice(0, wordy ? 14 : 4).map((l) => `<li class="${l.kind}">${l.text}</li>`).join('')}</ul>` : ''}`;
  },
  // ── 酒場
  bar(s, here) {
    const list = Object.entries(PILOTS).filter(([id, p]) => p.at === here && !s.pilots[id]), crew = Object.keys(s.pilots);
    const skill = (name, n) => `<span>${name}${pips(n)}</span>`;
    return `${peopleCards(s, here)}${list.length ? `${head('FOR HIRE')}<ul class="list">${list.map(([id, p]) => `<li class="mate">${face(p.face)}<div><b>${p.name}</b>${more(`<small>${p.from}</small><p>「${p.line}」</p>`)}<p class="skills">${skill('戦い', p.fight)}${skill('商い', p.trade)}${skill('操船', p.fly)}</p></div><button type="button" data-do="hire:${id}" ${s.money < p.fee || S.hireBlock(s, id) ? 'disabled' : ''}>${S.hireBlock(s, id) ? 'FRIEND から' : `雇う ${coin(p.fee)}`}</button></li>`).join('')}</ul>` : ''}
      ${broker(s, here)}
      ${crew.length ? `${head('CREW')}<ul class="list crew">${crew.map((id) => { const p = PILOTS[id], k = S.pilotSkill(s, id), ship = S.shipOf(s, id); return `<li class="mate">${face(p.face)}<div><b>${p.name}</b><small>LV.${k.level}${ship ? `　${HULLS[ship.hull].en}` : ''}</small></div></li>`; }).join('')}</ul>` : ''}
      ${rumor(s, here)}`;
  },
  // ── クレイドル
  base(s, here) {
    const b = s.base, at = here === 'yuran', room = Math.round(S.homesFor(s)), raid = b.raid;
    return `${raid ? `<p class="raid">海賊が来る　あと${Math.max(0, Math.ceil(raid.left))}秒　敵 ${raid.power.toFixed(1)} / 守り ${S.defence(s).toFixed(1)}${more(`<small>${at ? '出港すると迎え撃てる。' : '門をぬけて駆けつけることもできる。'}</small>`)}</p>` : ''}
      <dl class="figures"><div><dt>住人</dt><dd>${num(b.pop)}<small>/${num(room)}</small></dd></div><div><dt>収入/分</dt><dd>${num(S.income(s) * 60)}</dd></div><div><dt>守り</dt><dd>${S.defence(s).toFixed(1)}</dd></div><div><dt>動力</dt><dd>${S.powerUsed(s)}<small>/${S.powerMax(s)}</small></dd></div></dl>
      ${!s.flags.arrived && s.story.ch >= 8 ? `<p class="note">${num(ARK_PEOPLE)}人を迎える：HABITAT 3・FARM 3</p>` : ''}
      ${head('STORAGE')}${more(`<p class="hint">${at ? '積荷を下ろして使う。' : '下ろすには、クレイドルへ行く。補給の船にまかせてもよい。'}</p>`)}
      <ul class="store">${Object.keys(GOODS).filter((g) => b.store[g] || (at && s.cargo[g])).map((g) => `<li><span>${GOODS[g].name}</span><b>${Math.floor(b.store[g] || 0)}</b>${at && s.cargo[g] ? `<button type="button" data-do="store:${g}">＋${s.cargo[g]}</button>` : ''}${at && b.store[g] >= 1 ? `<button type="button" data-do="unstore:${g}" aria-label="${GOODS[g].name}を積む">積む</button>` : ''}</li>`).join('') || '<li class="empty">—</li>'}</ul>
      ${s.ships.some((o) => o.role === 'supply') ? `<p class="line"><select aria-label="補給の船に集めさせる資材" data-goal><option value="">補給：おまかせ</option>${Object.entries(MODULES).filter(([id]) => b.mods[id] < BASE.maxLevel).map(([id, m]) => `<option value="${id}"${b.goal === id ? ' selected' : ''}>補給：${m.en}</option>`).join('')}</select></p>` : ''}
      ${head('MODULES')}<ul class="list">${Object.entries(MODULES).map(([id, m]) => { const lv = b.mods[id], { cost, time } = S.moduleCost(s, id), why = S.buildBlock(s, id), now = b.build?.id === id; return `<li class="module"><div class="line"><div><b>${m.en}</b>${pips(lv)}</div>${lv >= 5 ? '<span class="on-now">MAX</span>' : now ? `<progress max="${b.build.time}" value="${b.build.time - b.build.left}"></progress>` : `<button type="button" data-do="build:${id}" ${why ? 'disabled' : ''}>${why === '動力が足りない' ? '動力不足' : why === '工事中' ? why : '造る'}</button>`}</div>${more(`<p><small>${m.name}　${m.effect}</small></p>`)}${lv < 5 && !now ? `<p class="cost">${Object.entries(cost).map(([k, n]) => `<span class="${(k === 'money' ? s.money : b.store[k] || 0) < n ? 'short' : ''}">${k === 'money' ? coin(n) : `${GOODS[k].name}${Math.floor(b.store[k] || 0)}/${n}`}</span>`).join('')}${more(`<span>${time}秒</span>`)}</p>` : ''}</li>`; }).join('')}</ul>`;
  },
};
const restock = (left) => `<span aria-label="入れかわるまで">↻ <span id="restock">${wait(left)}</span></span>`;
const trait = (line) => more(`<p class="trait">${kind(line)}<span><b>${LINES[line].trait}</b>${LINES[line].text}</span></p>`);
// 系統の札
const badge = (line) => `<span class="badge ${line}">${kind(line)}${LINES[line].en}</span>`;
const quirk = (id) => (id ? `<span class="quirk" title="${QUIRKS[id].note}">${QUIRKS[id].name}</span>` : '');
// 装備の名前。調整ちがいには、等級が付く
export const gearName = (id) => { const g = gearOf(id); return `${g.name}${g.grade ? ` ${GRADES[g.grade].name}` : ''}`; };
export const slotOf = (id) => gearOf(id).slot;
const parts = (st) => more(`<p class="parts">砲${st.guns}門${st.turrets ? `　砲塔${st.turrets}` : ''}${st.missiles ? `　誘導弾${st.missiles}` : ''}${st.bays ? `　無人機${st.bays}` : ''}　加速${st.boost}秒</p>`);
// 装備の1行。ship に付けたときの数字と、いまとの差を出す
// 同じ印が重なったときは「高出力×2」のようにまとめる
const count = (mods) => [...new Set(mods)].map((m) => { const n = mods.filter((o) => o === m).length; return n > 1 ? `${m}×${n}` : m; }).join('・');
export function gearRow(id, button = '', ship = S.activeShip(game.s)) {
  const g = gearOf(id), facts = fitEffects(ship, g.slot, id);
  return `<li class="line" style="--tone:${MAKERS[g.by].color}"><div>${emblem(g.by)}<p><b>${g.name}</b><span class="tier">${'I'.repeat(g.tier).replace('IIIII', 'V').replace('IIII', 'IV')}</span>${g.unique ? '<span class="grade g4">UNIQUE</span>' : g.grade ? `<span class="grade g${g.grade}">${GRADES[g.grade].name}</span>` : ''}</p>${g.mods ? `<p class="mods">${count(g.mods)}</p>` : ''}${facts ? `<p class="facts">${facts}</p>` : ''}${g.note && (wordy || !facts) ? `<small>${g.note}</small>` : ''}</div>${button}</li>`;
}
// 船の1行（見つけた船を見せるとき）
export const shipRow = (ship) => { const h = HULLS[ship.hull], m = MAKERS[h.maker]; return `<li class="found-ship" style="--tone:${m.color}">${picture(ship.hull)}<div><p class="maker-line">${emblem(h.maker)}${h.en}</p><p>${badge(h.line)}${quirk(ship.quirk)}</p></div></li>`; };
// 出回りやすさを、星系ごと・造船所ごとの帯で示す
const shareBar = (s, place) => `<div class="share">${Object.entries(SHARES[place]).filter(([id]) => R.metMaker(s, id)).map(([id, n]) => `<span style="--tone:${MAKERS[id].color};flex:${n}" title="${MAKERS[id].name}">${emblem(id)}<b>${n > 30 ? MAKERS[id].name : ''}</b></span>`).join('')}</div>`;

// 造船所の信頼の棒。白い目盛りは、次の船を見せてもらえるところ（どんな船かは、まだ分からない）
const trustBar = (s, id) => { const t = Math.max(0, R.trustOf(s, id)), next = R.nextTrust(s, id); return `<span class="trust" style="--tone:${MAKERS[id].color}" role="img" aria-label="${MAKERS[id].name} の信頼 ${Math.round(t)}">${emblem(id)}<span class="track"><i style="width:${t}%"></i>${next === null ? '' : `<u style="left:${next}%"></u>`}</span></span>`; };
// この港で、いま買える船。並ぶ船は、時間で入れかわる。信頼と段の足りない船は、並ばない
const offer = (s, here) => { const { hulls } = F.stockOf(s, here); return hulls.find((o) => o.lot === lot) || hulls.find((o) => !s.ships.some((ship) => ship.hull === o.hull)) || hulls[0]; };
function showroom(s, here) {
  const { hulls, left } = F.stockOf(s, here), on = offer(s, here), mine = S.activeShip(s); R.know(s, hulls.map((o) => o.hull));
  const tags = (o) => `${o.used ? '<span class="quirk used">USED</span>' : ''}${quirk(o.quirk)}`;
  const row = (o) => {
    const h = HULLS[o.hull], tone = `style="--tone:${MAKERS[h.maker].color}"`; if (o.lot !== on.lot) return `<li><button type="button" class="hull" ${tone} data-do="lotship:${o.lot}">${picture(o.hull)}<span><b>${h.en}</b><span>${badge(h.line)}${tags(o)}</span></span>${coin(o.price)}</button></li>`;
    const st = trial(o.hull, mine.fit, o.quirk), short = s.money < o.price;
    return `<li class="on" ${tone}><p class="hull-head">${emblem(h.maker)}<b>${h.en}</b>${badge(h.line)}${tags(o)}</p>${more(`<p>${h.note}${o.quirk ? `　${QUIRKS[o.quirk].note}。` : ''}</p>`)}${trait(h.line)}${meters(st, S.shipStats(mine), { title: versus(mine.hull, o.hull) })}${parts(st)}<button type="button" class="main wide" data-do="buyship:${o.lot}" ${short ? 'disabled' : ''}>${short ? `あと ${num(o.price - s.money)}` : `買う ${coin(o.price)}`}</button></li>`;
  };
  const makers = Object.keys(SHARES[here]).filter((id) => R.metMaker(s, id)).sort((a, b) => SHARES[here][b] - SHARES[here][a]);
  return `<div class="trusts">${makers.map((id) => trustBar(s, id)).join('')}</div>${more('<p class="hint">造船所ごとの信頼。その星で依頼や商いをする、品を買う、海賊を追いはらうと上がる。星人の造船所は、仲のよさがそのまま信頼になる。上がると、いままで見せてくれなかった船と装備が並ぶ。</p>')}${head('ON SALE', restock(left))}${hulls.length ? `<ul class="list hulls">${hulls.map(row).join('')}</ul>` : '<p class="empty">まだ、船を見せてもらえない</p>'}`;
}

// 図鑑。店で見た船と、手に入れた船だけが載る。まだ知らないものがあることは、書かない
function catalog(s) {
  const makers = Object.keys(MAKERS).filter((id) => R.metMaker(s, id)); if (!makers.includes(maker)) maker = makers[0];
  const m = MAKERS[maker], list = (s.known || []).filter((id) => HULLS[id]?.maker === maker).sort((a, b) => HULLS[a].price - HULLS[b].price), mine = S.activeShip(s), have = (id) => (s.ships.some((o) => o.hull === id) ? '<small>所有</small>' : ''), tag = (id) => (G.isPlan(id) ? '<span class="lock plan">BLUEPRINT</span>' : coin(HULLS[id].price));
  if (!list.includes(picked)) picked = list[0];
  const tabs = makers.length < 2 ? '' : `<div class="makers">${makers.map((id) => `<button type="button" data-do="maker:${id}" style="--tone:${MAKERS[id].color}"${id === maker ? ' aria-current="true"' : ''} aria-label="${MAKERS[id].name}">${emblem(id)}</button>`).join('')}</div>`;
  const row = (id) => {
    const h = HULLS[id]; if (id !== picked) return `<li><button type="button" class="hull" data-do="look:${id}">${picture(id)}<span><b>${h.en}</b>${badge(h.line)}</span>${have(id)}${tag(id)}</button></li>`;
    return `<li class="on"><p class="hull-head"><b>${h.en}</b>${badge(h.line)}${have(id)}${tag(id)}</p>${more(`<p>${h.note}</p>`)}${trait(h.line)}${meters(trial(id, mine.fit), id === mine.hull ? null : S.shipStats(mine), { title: id === mine.hull ? '' : versus(mine.hull, id) })}</li>`;
  };
  const got = s.relics || [];
  return `${tabs}<div class="maker-head" style="--tone:${m.color}">${emblem(maker)}<div><h3>${m.name}</h3>${trustBar(s, maker)}${more(`<p>${m.line}</p>`)}</div></div>${list.length ? `<ul class="list hulls">${list.map(row).join('')}</ul>` : '<p class="empty">まだ、船を見ていない</p>'}
    ${got.length ? `${head('UNIQUES')}<ul class="list gear">${got.map((id) => gearRow(id)).join('')}</ul>` : ''}`;
}

// ライセンスの段と、次の段までの棒
const license = (s) => `<p class="license"><b>LICENSE ${G.levelOf(s)}</b><span class="track"><i style="width:${Math.round(G.levelRate(s) * 100)}%"></i></span></p>${more('<p class="hint">物語・依頼・賞金首・商い・新しい星の発見で上がる。上がるほど、強い船と装備が買える。見つけた装備は、段に関わらず付けられる。</p>')}`;
// 設計図。かけらが集まったものから、材料を納めて造る
const planName = (id) => (G.PLANS[id].kind === 'ship' ? HULLS[id].en : GEAR[id].name);
function workshop(s) {
  const known = Object.keys(G.PLANS).filter((id) => G.shardsOf(s, id)).sort((a, b) => G.planDone(s, b) - G.planDone(s, a));
  const card = (id) => {
    const p = G.PLANS[id], isShip = p.kind === 'ship', done = G.planDone(s, id), by = isShip ? HULLS[id].maker : GEAR[id].by, why = G.planBlock(s, id), can = G.lacks(s, id).some(([g]) => s.cargo[g]);
    const goods = done ? `<p class="needs">${Object.entries(p.goods).map(([g, n]) => { const have = G.stockedFor(s, id, g); return `<span class="${have >= n ? 'ok' : ''}">${GOODS[g].name}<b>${have}/${n}</b></span>`; }).join('')}</p><p class="line acts">${can ? `<button type="button" data-do="supply:${id}">納める</button>` : ''}${/LICENSE/.test(why) ? lock(why) : `<button type="button" class="main" data-do="craft:${id}" ${why ? 'disabled' : ''}>造る ${coin(G.planPrice(id))}</button>`}</p>` : '';
    return `<li class="plan${done ? ' on' : ''}" style="--tone:${MAKERS[by].color}"><div class="line">${isShip ? picture(id) : emblem(by)}<div><b>${planName(id)}</b>${isShip ? badge(HULLS[id].line) : `<span class="tier">${SLOTS[GEAR[id].slot].en}</span>`}</div>${done ? '' : pips(G.shardsOf(s, id), p.parts)}</div>${done && isShip ? meters(trial(id, S.activeShip(s).fit), S.shipStats(S.activeShip(s)), { title: versus(S.activeShip(s).hull, id) }) : ''}${done && !isShip ? `<p class="facts">${fitEffects(S.activeShip(s), GEAR[id].slot, id)}</p>` : ''}${done && !isShip ? more(`<p>${GEAR[id].note}</p>`) : ''}${done && isShip ? more(`<p>${HULLS[id].note}</p>`) : ''}${goods}</li>`;
  };
  return `${head('BLUEPRINTS')}${more('<p class="hint">かけらは、宇宙の SIGNAL・賞金首・情報屋の話から見つかる。星団ごとに、ちがう設計図がある。材料は、少しずつ納められる。</p>')}<ul class="list plans">${known.map(card).join('')}</ul>`;
}
export const shardLine = ({ id, n, of }) => `BLUEPRINT　${planName(id)}　${n}/${of}`;
export const planFound = (o) => `<li class="found-ship plan" style="--tone:#8fd0ff">${G.PLANS[o.id].kind === 'ship' ? picture(o.id) : emblem(GEAR[o.id].by)}<div><p><b>BLUEPRINT</b></p><p>${planName(o.id)}${pips(o.n, o.of)}</p></div></li>`;

// 情報屋。船や一点ものの、ありかを売る
function broker(s, here) {
  const o = F.intel(s, here), leads = s.leads || [];
  if (!leads.length && !o) return '';
  return `${head('INFORMANT')}${leads.length ? `<ul class="list">${leads.map((l) => `<li class="line"><div><b>${SYSTEMS[l.place].en}</b><small>${F.leadHint(l)}</small></div></li>`).join('')}</ul>` : ''}${o ? `<p class="line"><span class="rumor">いい船か、装備のありか</span><button type="button" data-do="intel" ${s.money < o.price ? 'disabled' : ''}>聞く ${coin(o.price)}</button></p>` : ''}`;
}

// 星人との仲。まんなかが「なんでもない」で、右へ行くほど親しい
const bondName = (n) => (n <= BOND.attack ? 'HOSTILE' : n <= BOND.cold ? 'COLD' : n >= BOND.ally ? 'ALLY' : n >= BOND.friend ? 'FRIEND' : 'NEUTRAL');
function bondBar(s, id) { const n = S.bondOf(s, id); return `<span class="bond ${bondName(n).toLowerCase()}" role="img" aria-label="好感 ${Math.round(n)}"><i style="left:${Math.min(50, 50 + n / 2)}%;width:${Math.abs(n) / 2}%"></i></span><em class="${bondName(n).toLowerCase()}">${bondName(n)}</em>`; }
const crests = (list, mark) => (list.length ? `<span class="crests ${mark}" title="${mark === 'pal' ? '仲間' : '敵'}">${list.map((id) => `<span style="color:${PEOPLES[id].color}">${emblem(id)}</span>`).join('')}</span>` : '');
function peopleCards(s, here) {
  const host = SYSTEMS[here].people, known = Object.keys(PEOPLES).filter((id) => s.met.includes(id)); if (!known.length) return '';
  const card = (id) => { const p = PEOPLES[id], cost = S.giftPrice(s, id), own = id === host, full = S.bondOf(s, id) >= BOND.easy;
    return `<li class="people${own ? ' host' : ''}" style="--tone:${p.color}">${own ? face(p.face) : emblem(id)}<div><p class="top"><b>${p.en}</b>${crests(S.friendsOf(id), 'pal')}${crests(S.foesOf(id), 'foe')}</p><p class="bond-line">${bondBar(s, id)}</p>${own || wordy ? more(`<p>${p.name}。${p.line}</p>`) : ''}</div>${own && !full ? `<button type="button" data-do="gift:${id}" ${s.money < cost ? 'disabled' : ''}>贈り物 ${coin(cost)}</button>` : ''}</li>`; };
  return `${head('PEOPLES')}${more(`<p class="hint">＋は仲間、×は敵。親しくなると、産物と船が安くなり、襲われたときに助けに来る。船を襲うと悪くなり、その敵には喜ばれる。贈り物と商いで上がるのは ${BOND.easy} まで。その先は、助けるか、依頼で。</p>`)}<ul class="list peoples">${[...known].sort((a, b) => (b === host) - (a === host)).map(card).join('')}</ul>`;
}

// 回り航路：これまで回った港と、ここで売ったときの上乗せ
function loopLine(s, here) {
  const loop = s.loop || [], rate = S.loopRate(s, here); if (!loop.length) return '';
  const ports = loop.at(-1) === here ? loop : loop.slice(-2).includes(here) ? [loop.at(-1), here] : [...loop, here];
  return `<p class="loop${rate ? ' on' : ''}"><b>LOOP</b>${ports.slice(-3).map((id) => SYSTEMS[id].en).join(' → ')}${rate ? `<span>+${Math.round(rate * 100)}%</span>` : ' → ?'}</p>`;
}
// 酒場のうわさ：ここから始まる三角の航路か、2港の商売の種を、ひとつ教える
function rumor(s, here) {
  const near = s.open.filter((id) => MARKETS[id] && hops(here, id) <= 3), ports = near.filter((id) => id !== 'yuran'), list = [];
  if (ports.includes(here)) {
    const leg = (a, b) => Object.keys(MARKETS[a]).filter((g) => MARKETS[b][g] && !GOODS[g].banned).map((g) => ({ g, gain: S.quote(s, b, g).sell - S.quote(s, a, g).buy })).sort((x, y) => y.gain - x.gain)[0], rings = [];
    for (const b of ports) for (const c of ports) if (b !== here && c !== here && b !== c) { const legs = [leg(here, b), leg(b, c), leg(c, here)]; if (legs.every((l) => l?.gain > 0)) rings.push({ b, c, legs, sum: legs.reduce((n, l) => n + l.gain, 0) }); }
    for (const r of rings.sort((x, y) => y.sum - x.sum).slice(0, 2)) list.push(`<p class="rumor">${[here, r.b, r.c].map((id, i) => `${SYSTEMS[id].en} <b>${GOODS[r.legs[i].g].name}</b> → `).join('')}${SYSTEMS[here].en}</p>`);
    if (list.length) return head('RUMOR') + list[Math.floor(s.clock / 90) % list.length];
  }
  for (const from of near) for (const to of near) if (from !== to) for (const g of Object.keys(MARKETS[from])) if (MARKETS[to][g] && !GOODS[g].banned) { const a = S.quote(s, from, g).buy, b = S.quote(s, to, g).sell; if (b > a * 1.9) list.push(`<p class="rumor"><b>${GOODS[g].name}</b>　${SYSTEMS[from].en} ${a} → ${SYSTEMS[to].en} <span class="gain">${b}</span></p>`); }
  if (!list.length) return '';
  return head('RUMOR') + list[(Math.floor(s.clock / 90) + here.length) % list.length];
}

function paintTrade() {
  const { s } = game, here = s.place.system, box = $('trade'); if (!box) return;
  const have = s.cargo[row] || 0, room = S.cargoRoom(s);
  let can = Math.min(room, Math.floor(s.money / S.quote(s, here, row).buy)); while (can > 0 && S.bill(s, here, row, can) > s.money) can -= 1;
  const top = Math.max(1, can, have); amount = Math.min(Math.max(1, amount), top);
  if (!$('amount')) box.innerHTML = '<div class="step"><button type="button" data-do="less" aria-label="減らす">−</button><input type="range" id="amount" min="1" aria-label="個数"><button type="button" data-do="more" aria-label="増やす">＋</button><output id="count"></output></div><div class="deal"><button type="button" data-do="buy" id="do-buy"></button><button type="button" data-do="sell" id="do-sell"></button></div>';
  const input = $('amount'); input.max = top; input.value = amount; $('count').textContent = `${amount}個`;
  const nb = Math.min(amount, can), ns = Math.min(amount, have);
  $('do-buy').innerHTML = can ? `買う ${coin(S.bill(s, here, row, nb))}` : room ? 'お金不足' : '船倉がいっぱい'; $('do-buy').disabled = !can;
  const paid = have ? ((s.paid?.[row] || 0) / have) * ns : 0, get = ns ? S.saleOf(s, here, row, ns).gain : 0;
  $('do-sell').innerHTML = ns ? `売る ${coin(get)}<small class="${get >= paid ? 'gain' : 'loss'}">${get >= paid ? '+' : '−'}${num(Math.abs(get - paid))}</small>` : '売る'; $('do-sell').disabled = !ns;
}

const ACTIONS = {
  again: () => { dispatchEvent(new Event('zanko-again')); return 'keep'; },
  tab: (id) => { tab = id; row = null; $('dock-body').scrollTop = 0; $('dock-body').dataset.tab = ''; },
  row: (id) => { row = row === id ? null : id; const have = game.s.cargo[id] || 0; amount = have || Math.max(1, S.cargoRoom(game.s)); if (row && !S.quote(game.s, game.s.place.system, id)) { row = null; const at = S.bestSale(game.s, id, game.s.place.system)?.place || S.nearestMarket(game.s, id, game.s.place.system); game.toast(`${GOODS[id].name}は、この港では売れない${at ? `　→ ${SYSTEMS[at].en}` : ''}`, 'bad'); } },
  less: () => { amount -= 1; paintTrade(); return 'keep'; }, more: () => { amount += 1; paintTrade(); return 'keep'; },
  buy: () => { const { s } = game, here = s.place.system; let n = amount; while (n > 0 && (S.bill(s, here, row, n) > s.money || n > S.cargoRoom(s))) n -= 1; if (S.buyGoods(s, here, row, n)) cue('loot'); amount = s.cargo[row] || 1; },
  sell: () => { const { s } = game, r = S.sellGoods(s, s.place.system, row, Math.min(amount, s.cargo[row] || 0)); if (r) { cue(r.bonus ? 'ring' : 'coin'); game.toast(`${r.profit >= 0 ? '+' : '−'}${num(Math.abs(r.profit))}${r.bonus ? `　LOOP +${num(r.bonus)}` : ''}`, r.profit >= 0 ? 'good' : 'bad'); } },
  take: (id) => { const why = S.acceptJob(game.s, game.s.place.system, +id); if (why) game.toast(why, 'bad'); else cue('ring'); },
  drop: (id) => S.dropJob(game.s, +id),
  yard: (id) => { yard = id; $('dock-body').scrollTop = 0; }, maker: (id) => { maker = id; picked = null; }, look: (id) => { picked = id; }, lotship: (id) => { lot = id; },
  lot: (id) => { const { s } = game, gear = F.buyLot(s, s.place.system, id); if (!gear) return; if (S.fitGear(s, S.shipBy(s, shipId), gear)) { cue('fit'); game.toast(`${gearName(gear)}を付けた`); } else game.toast('積荷があふれるので付けられない。倉庫に入れた', 'bad'); },
  info: () => { wordy = !wordy; },
  intel: () => { const { s } = game, lead = F.buyIntel(s, s.place.system); if (lead) { cue('ring'); game.toast(`${SYSTEMS[lead.place].en}　${F.leadHint(lead)}`, 'good'); } },
  swap: (id) => { const ship = S.shipBy(game.s, +id); if (S.swapFit(game.s, ship)) { cue('fit'); game.toast(`${ship.name}と装備を入れかえた`); } else game.toast('積荷があふれるので、替えられない', 'bad'); }, ship: (id) => { shipId = +id; }, slot: (id) => { slot = id; },
  fix: () => { const ship = S.shipBy(game.s, shipId), cost = S.repairCost(ship); if (game.s.money >= cost) { game.s.money -= cost; ship.hp = 1; cue('repair'); } },
  board: (id) => { if (S.boardShip(game.s, S.shipBy(game.s, +id))) { cue('board'); game.toast(`${S.activeShip(game.s).name}に乗りかえた`); } else game.toast('積荷が入りきらない。先に売るか、下ろす', 'bad'); },
  sellship: (id) => { if (S.sellShip(game.s, S.shipBy(game.s, +id))) { shipId = game.s.active; cue('coin'); } },
  buyship: (id) => { const ship = F.buyHull(game.s, game.s.place.system, id); if (ship) { shipId = ship.uid; yard = 'gear'; $('dock-body').scrollTop = 0; cue('board'); game.toast(`${HULLS[ship.hull].en} を買った`, 'good'); } },
  supply: (id) => { const n = S.supplyPlan(game.s, id); if (n) cue('loot'); },
  craft: (id) => { const o = F.buildPlan(game.s, id); if (!o) return; cue('made'); game.toast(`${planName(id)} が完成した`, 'good'); if (o.ship) { shipId = o.ship.uid; yard = 'gear'; $('dock-body').scrollTop = 0; } },
  tune: (id) => { if (S.tuneShip(game.s, S.shipBy(game.s, shipId), id)) cue('upgrade'); },
  fit: (id) => { if (S.fitGear(game.s, S.shipBy(game.s, shipId), id)) cue('fit'); else game.toast('積荷があふれるので、替えられない', 'bad'); },
  move: (id) => { const from = S.shipBy(game.s, +id); if (S.moveGear(game.s, S.shipBy(game.s, shipId), from, slot)) cue('fit'); else game.toast('積荷があふれるので、替えられない', 'bad'); },
  strip: (id) => { if (S.canStrip(id) && S.fitGear(game.s, S.shipBy(game.s, shipId), null, id)) cue('fit'); else game.toast('積荷があふれるので、外せない', 'bad'); },
  sellgear: (id) => { if (S.sellGear(game.s, id)) cue('coin'); },
  gift: (id) => { if (S.giveGift(game.s, id)) { cue('ring'); game.toast(`${PEOPLES[id].en}　+`, 'good'); } },
  hire: (id) => { if (S.hire(game.s, id)) { cue('ring'); game.toast(`${PILOTS[id].name}「${PILOTS[id].join}」`, 'good'); } },
  store: (g) => { const put = S.storeIn(game.s, g, game.s.cargo[g] || 0); S.takeCargo(game.s, g, put); cue('loot'); if (!put) game.toast('資材庫がいっぱい', 'bad'); },
  unstore: (g) => { const n = S.addCargo(game.s, g, Math.floor(game.s.base.store[g])); game.s.base.store[g] -= n; if (n) cue('loot'); else game.toast('船倉がいっぱい', 'bad'); },
  build: (id) => { if (S.startBuild(game.s, id)) { cue('upgrade'); game.toast(`${MODULES[id].name}の工事をはじめた`, 'good'); } },
  story: () => { game.talkHere(); return 'keep'; }, map: () => { game.openMap(); return 'keep'; }, menu: () => { game.openMenu(); return 'keep'; }, leave: () => { game.leave(); return 'keep'; },
};
// 船の性能が変わる操作
const ALTER = ['fit', 'lot', 'move', 'strip', 'tune', 'swap', 'board', 'buyship', 'craft'];
function onClick(e) {
  const hit = e.target.closest('[data-do]'); if (!hit || hit.disabled) return;
  const [name, arg] = hit.dataset.do.split(':'), { s } = game, own = ['board', 'buyship', 'craft'].includes(name) ? S.activeShip(s) : S.shipBy(s, +(name === 'swap' ? arg : shipId)), was = own && { st: S.shipStats(own), hull: own.hull };
  cue(['tab', 'yard'].includes(name) ? 'tab' : 'press');
  if (ACTIONS[name]?.(arg) === 'keep') return;
  if (name === 'board') shipId = s.active;
  if (name === 'swap') shipId = +arg;
  if (!['info', 'sellgear', 'fix'].includes(name)) { const now = S.shipBy(s, shipId); before = ALTER.includes(name) && was && now && JSON.stringify(was.st) !== JSON.stringify(S.shipStats(now)) ? { uid: now.uid, ...was } : null; }
  game.save(); if (isOpen()) render();
}

// ─────────────────────────────── 星図

const clusterTone = (id) => CLUSTERS[id].color || PEOPLES[CLUSTERS[id].people].color;
export function mapHtml(g, docked) {
  const { s } = g, here = s.place.system, goal = g.goal(), at = chosen && s.open.includes(chosen) ? chosen : goal?.system || here; chosen = at;
  // 見ている星団の星と、となりの星団への矢印
  const sector = SYSTEMS[at].cluster, zone = CLUSTERS[sector], tone = clusterTone(sector), seen = Object.keys(zone.stars).filter((id) => s.open.includes(id)).map((id) => [id, SYSTEMS[id]]), lines = [], exits = [], low = new Set();   // low：下へ矢印が出る星。名前を上に書く
  for (const [id, sys] of seen) for (const next of sys.links) {
    if (!s.open.includes(next)) continue; const to = SYSTEMS[next], [x, y] = sys.map;
    if (to.cluster === sector) { if (id < next) lines.push(`<line x1="${x}" y1="${y}" x2="${to.map[0]}" y2="${to.map[1]}"/>`); continue; }
    const other = CLUSTERS[to.cluster], turn = Math.atan2(other.at[1] - zone.at[1], other.at[0] - zone.at[0]), dx = Math.cos(turn), dy = Math.sin(turn), ex = x + dx * 15, ey = y + dy * 15;
    if (dy > 0.5) low.add(id);
    exits.push(`<g class="exit" style="--tone:${clusterTone(to.cluster)}" data-star="${next}" tabindex="0" role="button" aria-label="${other.name}へ"><line x1="${x + dx * 4}" y1="${y + dy * 4}" x2="${ex}" y2="${ey}"/><path d="M0-2.200l3.600 2.200L0 2.200z" transform="translate(${ex} ${ey}) rotate(${turn * 57.3})"/><circle class="touch" cx="${ex}" cy="${ey}" r="8"/><text x="${ex + dx * 3}" y="${ey + (dy < -0.5 ? -4 : dy > 0.5 ? 8.5 : dx > 0 ? -4 : 7)}">${to.en}</text></g>`);
  }
  const info = SYSTEMS[at], far = hops(here, at), cost = S.jumpCost(here, at), jobs = s.jobs.filter((j) => j.system === at);
  const prices = Object.entries(s.seen[at] || {}).filter(([k]) => MARKETS[at][k] < 0.8 || MARKETS[at][k] > 1.3);
  return `<div class="map-wrap"><div class="chart" style="--tone:${tone}"><div class="sectors">${Object.entries(CLUSTERS).filter(([, c]) => Object.keys(c.stars).some((o) => s.open.includes(o))).map(([id, c]) => { const list = Object.keys(c.stars).filter((o) => s.open.includes(o)), goto = list.includes(here) ? here : list.includes(goal?.system) ? goal.system : list[0], mark = list.includes(goal?.system) ? ' goal' : list.some((o) => s.jobs.some((j) => j.system === o)) ? ' job' : ''; return `<button type="button" class="${list.includes(here) ? 'here' : ''}${mark}" style="--tone:${clusterTone(id)}" data-star="${goto}" ${id === sector ? 'aria-current="true"' : ''} aria-label="${c.name}">${emblem(c.people || id)}</button>`; }).join('')}</div><p class="sector"><b>${zone.en}</b></p><svg viewBox="-12 -12 124 124" role="img" aria-label="${zone.name}の星図"><g class="lanes">${lines.join('')}</g>${exits.join('')}${seen.map(([id, sys]) => `<g class="star${id === here ? ' here' : ''}${id === at ? ' picked' : ''}${s.visited.includes(id) ? '' : ' new'}"${sys.people ? ` style="--tone:${PEOPLES[sys.people].color}"` : ''} data-star="${id}" tabindex="0" role="button" aria-label="${sys.name}"><circle class="touch" cx="${sys.map[0]}" cy="${sys.map[1]}" r="9"/><circle cx="${sys.map[0]}" cy="${sys.map[1]}" r="${id === here ? 3 : 2.3}"/>${goal?.system === id ? `<path class="flag" d="M${sys.map[0]} ${sys.map[1] - 9}l3 3l-3 3l-3-3z"/>` : ''}${s.jobs.some((j) => j.system === id) ? `<circle class="job" cx="${sys.map[0] + 5}" cy="${sys.map[1] - 3}" r="1.3"/>` : ''}<text x="${sys.map[0]}" y="${sys.map[1] + (low.has(id) ? (id === here ? -7 : -4.5) : id === here ? 12 : 8)}">${sys.en}</text></g>`).join('')}</svg></div>
    <div class="map-info"><h3>${info.en}</h3>${info.people ? `<p class="bond-line" style="--tone:${PEOPLES[info.people].color}">${emblem(info.people)}${s.met.includes(info.people) ? bondBar(s, info.people) : '<em>？</em>'}</p>` : ''}${s.visited.includes(at) ? more(`<p>${info.line}</p>`) : ''}${info.perk && s.visited.includes(at) ? `<p class="perk"><b>${PERKS[info.perk].en}</b>${PERKS[info.perk].text}</p>` : ''}<p class="note">危険${pips(Math.min(6, info.level), 6)}${info.law > 0.5 ? '　臨検あり' : ''}</p>${goal?.system === at ? `<p class="tag">${goal.text}</p>` : ''}${jobs.map((j) => `<p class="tag job">${j.name}</p>`).join('')}${(s.leads || []).filter((l) => l.place === at).map((l) => `<p class="tag lead">${F.leadHint(l)}</p>`).join('')}${s.visited.includes(at) ? shareBar(s, at) : ''}${prices.length && wordy ? `<p class="note">${prices.map(([k, n]) => `${GOODS[k].name}${n}`).join('　')}</p>` : ''}
    ${at === here ? '' : `<button type="button" class="main" data-jump="${at}">跳躍 ${!cost ? 'FREE' : s.money < cost ? '（つけ）' : coin(cost)}</button>`}</div></div>`;
}
export const pickStar = (id) => { chosen = id; };
export const clearPick = () => { chosen = null; };
