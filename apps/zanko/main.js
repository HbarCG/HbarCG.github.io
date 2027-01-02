// AFTERGLOW：全体の進行（題・飛行・跳躍・入港・物語の段取り・保存）。
import * as THREE from './three.module.min.js';
import { SYSTEMS, GOODS, PILOTS, HULLS, MAKERS, TRADE, MODULES, DEEDS, CLUSTERS } from './data.js';
import * as S from './state.js';
import * as F from './finds.js';
import * as G from './growth.js';
import * as R from './trust.js';
import { World } from './space.js';
import { Mission } from './mission.js';
import { CHAPTERS, OPENING, ENDING, MURMURS } from './story.js';
import * as I from './input.js';
import * as H from './hud.js';
import * as T from './talk.js';
import * as D from './dock.js';
import * as C from './contact.js';
import * as A from './audio.js';

const $ = (id) => document.getElementById(id);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const num = (n) => Math.round(n).toLocaleString('ja-JP');
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

let s = S.readSave();
const saved = Boolean(s);
if (!s) s = S.newGame();
T.setWiped(() => s.flags.record === 'open');

let mode = 'title';         // title / space / jump / dock / scene / down
let paused = false, held = false, world, mission = null, carry = null, hits = [], sites = [], nearKind = null, route = null, routeHeld = false, murmurAt = 60, spoken = [], saveT = 0, customs = null, blocked = 0, raiders = null;
const lightly = () => s.opts.light ?? I.touch;

const game = {
  get s() { return s; }, get world() { return world; }, get mission() { return mission; },
  toast: T.toast, save, goal, pay: (n) => pay(n), bond: (...a) => C.bond(...a), showShip: (hull) => { if (mode === 'dock' || mode === 'scene') { world.showShip(hull); shiftView(); } }, talkHere, openMap, openMenu, leave: () => leave(),
  openBase() { S.openBase(s); T.toast('クレイドルが、あなたの港になった', 'good'); },
  join(id) {
    if (s.pilots[id]) return;
    s.pilots[id] = { xp: 500 };
    // 自分の船に乗ってやって来る
    const ship = S.makeShip(s.nextUid, id === 'lise' ? 'shirasagi' : 'hayate'); s.nextUid += 1;
    Object.assign(ship.fit, { gun: 'pulse3', shield: 'shield3', engine: 'engine3', plate: 'plate3' }); ship.name = id === 'lise' ? 'リーゼの白い機体' : 'イリヤのツムジ'; ship.pilot = id; s.ships.push(ship);
    S.setRole(s, ship, 'wing'); T.toast(`${PILOTS[id].name}が仲間になった`, 'good');
  },
  async ending() {
    s.flags.arrived = true; s.base.pop = Math.max(s.base.pop, 9040); save();
    D.close(); A.setScene('ending'); await T.pages(ENDING, { last: true }); A.setScene(null);
    T.toast('物語は終わり、航路はつづく', 'good');
  },
};

function save() { if (mode === 'title') return; s.savedAt = Date.now(); if (world?.player && mode === 'space') S.activeShip(s).hp = Math.max(0.05, world.player.hpRate); S.store(s); }

// ─────────────────────────────── 物語

const stageNow = () => CHAPTERS[s.story.ch]?.stages[s.story.stage];
const tally = () => ({ baseLevel: S.baseLevel(s), wings: S.wings(s).length, guards: s.ships.filter((o) => o.role === 'guard' && o.pilot).length });
function goal() {
  const chapter = CHAPTERS[s.story.ch], stage = stageNow(); if (!stage) return null;
  const need = stage.need?.(s, tally()) || '';
  return { no: chapter.no, title: chapter.en, text: need || stage.goal, hint: stage.hint, need, type: stage.type, system: need ? null : stage.at, here: !need && stage.type === 'dock' && s.place.docked && s.place.system === stage.at, stage };
}
function advance() {
  s.story.stage += 1; s.story.phase = 0; s.story.tries = 0;
  if (s.story.stage >= CHAPTERS[s.story.ch].stages.length) { G.earn(s, G.EXP.chapter(s.story.ch)); R.raiseAt(s, s.place.system, 4); s.story.ch += 1; s.story.stage = 0; }
  save();
}
async function openChapter() { if (s.story.stage) return; const c = CHAPTERS[s.story.ch]; T.chapterCard(c.no, c.en, c.title); await sleep(2700); }

async function talkHere() {
  const g = goal(); if (!g?.here || mode !== 'dock') return;
  mode = 'scene'; D.close(); await openChapter();
  await T.scene(g.stage.talk(s), s.flags, pay);
  if (g.stage.reward) pay(g.stage.reward.money);
  await g.stage.then?.(s, game);
  advance(); mode = 'dock'; D.open();
}

const missionUi = {
  say: (who, text, tip) => T.comm(who, text, tip), objective: (text) => { $('objective').dataset.mission = text; paintObjective(); }, quiet: (on) => { A.setHush(on === true); A.setScene(typeof on === 'string' ? on : null); document.body.classList.toggle('quiet', Boolean(on)); },   // 音楽を消すか、物語の曲に変える
  pay, sound: (name) => A.cue(name), hold: (on) => { held = on; if (world.player) world.player.proof = on; document.body.classList.toggle('held', on); },
  choice: (list, done) => { paused = true; I.release(); T.choice(list, (i) => { paused = false; done(i); }); },
};
async function startMission(stage) {
  world.stopCruise(); route = null;
  mission = new Mission(world, s, missionUi, I.touch); const mine = mission;
  if (!s.story.stage) { const c = CHAPTERS[s.story.ch]; T.chapterCard(c.no, c.en, c.title); }
  missionUi.objective(stage.goal);
  const result = await mission.run(stage.run);
  if (mission === mine) mission = null;
  $('objective').dataset.mission = '';
  if (result !== 'done') return;
  advance(); A.cue('ring');
  paintObjective();
}
function pay(n) { s.money += n; A.cue('coin'); T.toast(`+${num(n)}`, 'good'); }

// ─────────────────────────────── 宇宙へ出る・門をくぐる・港に入る

const mates = (role) => s.ships.filter((o) => o.role === role && o.pilot && o.uid !== s.active);
function enterSpace(from, near = null) {
  const id = s.place.system; s.place.docked = false; world.showShip(null);
  if (world.id !== id || !world.station) world.enter(id, s); else world.clear();
  world.s = s; world.peaceTime(); world.calm = false; world.encounterT = 20 + Math.random() * 20;
  const ship = S.activeShip(s);
  const player = world.launch(ship, { from, wings: mates('wing').slice(0, S.wingMax(s)), guards: id === 'yuran' ? mates('guard') : [] });
  if (carry) { player.hp = Math.min(player.maxHp, carry.hp); player.sh = Math.min(player.maxSh, carry.sh); player.missiles = carry.missiles; carry = null; }
  if (near) { const head = near.clone().sub(world.station.pos).normalize(); player.pos.copy(near).addScaledVector(head, 950); player.look(head.negate()); world.crafts.forEach((c) => { if (c.ai === 'wing') c.pos.copy(player.pos).add(world.slotOf(c.slot)); }); world.cam.pos.copy(player.pos).addScaledVector(head, -40); }
  world.cradle?.set(s.base?.mods || {}, s.base?.pop || 0);
  // 積荷が高価だと、門や港を出たところで待ち伏せされる
  world.heat = world.system.perk === 'fog' ? 0 : S.heat(s); world.ambush = !near && !world.calm && world.system.perk !== 'haven' && Math.random() < (world.heat * (0.15 + 0.45 * world.system.pirates)) / (S.shipStats(ship).line === 'stealth' ? 2 : 1); if (world.ambush) world.encounterT = 1.5 + Math.random() * 2.5;
  hits = []; customs = null; raiders = null; held = false; paused = false; mode = 'space';
  if (!s.visited.includes(id)) { s.visited.push(id); G.earn(s, G.EXP.star); T.toast(SYSTEMS[id].en); }
  const found = S.reveal(s); if (found.length) { const zones = [...new Set(found.map((o) => SYSTEMS[o].cluster))].filter((z) => !Object.keys(CLUSTERS[z].stars).some((o) => s.open.includes(o) && !found.includes(o))); T.toast(zones.length ? `NEW CLUSTER　${zones.map((z) => CLUSTERS[z].en).join('・')}` : `星図に載った　${found.map((o) => SYSTEMS[o].en).join('・')}`, 'good'); }
  C.enter();
  placeJobs(); placeFinds(); show('space'); D.close(); paintObjective(); save();
}
const show = (name) => { document.body.dataset.mode = name; };

// 受けている賞金首を、この宙域のどこかに置く
function placeJobs() {
  sites = [];
  for (const job of s.jobs.filter((j) => j.kind === 'bounty' && j.system === s.place.system)) {
    let at; do { at = new THREE.Vector3((Math.random() - 0.5) * 6400, (Math.random() - 0.5) * 700, -500 - Math.random() * 3800); } while (at.distanceTo(world.station.pos) < 1700 || at.distanceTo(world.gate.pos) < 1700 || at.distanceTo(world.belt.pos) < 1300);
    const pack = `job${job.id}`, bosses = [];
    for (let i = 0; i < (job.twin ? 2 : 1); i += 1) { const c = world.spawn(job.model, { at: at.clone().add(new THREE.Vector3(i * 60, 0, 0)), level: job.level, name: job.twin ? ['ラウ', 'リウ'][i] : job.name, hull: 1.7, home: at }); Object.assign(c, { asleep: true, pack, job, boss: true, wake: 1000 }); bosses.push(c); }
    for (const c of world.pack(Math.min(5, 1 + Math.floor(job.level / 2)), { at, level: Math.max(1, job.level - 1) })) Object.assign(c, { asleep: true, pack, home: at.clone(), wake: 900 });
    sites.push({ job, pos: at, bosses });
  }
}

// ── 宇宙の信号：近づくと正体がわかり、そばに寄ると中身が手に入る
const placeFinds = () => { world.setFinds(F.signalsOf(s, s.place.system)); };
let findT = 0;
function stepFinds(dt) {
  const p = world.player; if (mission || !p || p.dead || world.calm) return;
  findT -= dt; const foes = world.hostiles(1400).length > 0;
  if (findT < 0) {
    findT = 3;   // 時間がたつと、信号は入れかわる。そばにいるあいだは、そのまま残す
    const ids = F.signalsOf(s, s.place.system).map((o) => o.id).join(), shown = world.finds.map((o) => o.signal.id).join();
    if (ids !== shown && !foes && !world.finds.some((o) => o.wanted || o.pos.distanceTo(p.pos) < 1600)) placeFinds();
    if (world.finds.length && !s.flags.signal && p.age > 7 && !world.cruise && !foes) { s.flags.signal = true; T.comm('nana', s.flags.record === 'open' ? '未確認の信号を拾いました。漂流船か、隠し荷か、罠です。' : '未確認の信号を拾いました。落とし物かもしれませんし、落とし穴かもしれません。', '「NAV」の SIGNAL から向かえる。船や装備が見つかる'); }
  }
  for (const o of world.finds) {
    const d = o.pos.distanceTo(p.pos), { kind, guard } = o.signal;
    // 自動航行で通りすぎるだけなら、気づかれない
    if (!o.known && (o.wanted || !world.cruise) && d < (o.wanted ? 1100 : 560)) {
      o.known = true; A.cue('signal'); T.toast(F.KINDS[kind].en, 'good');
      if (guard) { o.guards = world.pack(guard, { at: o.pos.clone().add(new THREE.Vector3(90, 50, 60)), level: Math.min(S.foeCap(s) + 1, Math.max(1, Math.round(world.system.level - 0.4 + (o.signal.lead ? 0.7 : 0)))) }); T.comm(null, pick(['そいつは、おれたちが先に見つけた。', '餌に食いついたぞ。囲め！', 'さわるな。まだ数えてないんだ。']), null, { name: '見張りの海賊', face: 'doga' }); A.cue('alarm'); } else if (kind === 'trader') T.comm(null, pick(['いい品があるよ。出どころは聞かないでおくれ。', '港より高い。そのかわり、港にはない。', '遠くから運んできたんだ。見るだけでもどうだい。']), null, { name: '流しの商人', face: 'braid' });
    }
    // 見張りを片づけたら、めざしていた信号へ、もう一度自動で飛ぶ
    if (o.wanted && o.known && !foes && !world.cruise && d > 330 && p.age > 2) { const guards = o.guards; o.wanted = false; if (guards) { go({ kind: 'find', find: o, pos: o.pos, r: 60, label: F.KINDS[kind].en }); o.wanted = false; } }
    if (kind === 'trader' || d > 330) continue;
    o.scan += dt; if (o.scan > 1.3) { takeFind(o); return; }
  }
}
function takeFind(o) {
  const got = F.collect(s, s.place.system, o.signal); world.dropFind(o); A.cue('scoop'); save();
  const lines = got.map((g) => (g.ship ? D.shipRow(g.ship) : g.gear ? D.gearRow(g.gear) : g.plan ? D.planFound(g.plan) : g.lead ? `<li class="line lead"><div><b>FLIGHT LOG</b><small>航海の記録。${SYSTEMS[g.lead.place].name}に、${F.leadHint(g.lead)}があるらしい</small></div></li>` : `<li class="line"><div><b>${g.money ? `現金　${num(g.money)}` : `${GOODS[g.good].name}　×${g.n}`}</b></div></li>`));
  const name = got.find((g) => g.ship || g.gear || g.plan);
  if (world.hostiles(1500).length) { T.toast(name ? name.plan ? D.shardLine(name.plan) : `${name.ship ? name.ship.name : D.gearName(name.gear)}を手に入れた` : '積荷を回収した', 'good'); return; }
  A.cue(name?.plan ? 'plan' : 'ring');
  panel(`<h2>${F.KINDS[o.signal.kind].en}</h2><ul class="list gear found">${lines.join('') || '<li class="empty">空っぽだった</li>'}</ul>${name ? `<p class="note">${name.plan ? (name.plan.n >= name.plan.of ? 'そろった。SHIPYARD の BUILD で造れる' : 'かけらを集めると、港で造れる') : name.ship ? '港の SHIPYARD で乗りかえられる' : '港の SHIPYARD で付けられる'}</p>` : ''}<div class="row"><button type="button" class="main" data-id="close">受け取る</button></div>`, closePanel);
}
function openTrader(o) {
  const stock = F.traderStock(s, o.signal);
  panel(`<h2>FREE TRADER<small class="coin">${num(s.money)}</small></h2><ul class="list gear found">${stock.map((g) => D.gearRow(g.id, `<button type="button" data-id="buy:${g.id}" aria-label="買う ${num(g.price)}" ${s.money < g.price ? 'disabled' : ''}><span class="coin">${num(g.price)}</span></button>`)).join('') || '<li class="empty">売り切れ</li>'}</ul>`, (id) => {
    if (!id.startsWith('buy:')) { closePanel(); return; } if (F.buyTrade(s, o.signal, id.slice(4))) { A.cue('loot'); save(); } openTrader(o);
  });
}

async function jumpTo(id) {
  if (mode !== 'space' || mission || id === s.place.system) return;
  const cost = Math.min(s.money, S.jumpCost(s.place.system, id));
  endRaid(); mode = 'jump'; I.release(); route = null; D.clearPick(); T.closeComm();
  const p = world.player; p.proof = true; carry = { hp: p.hp, sh: p.sh, missiles: p.missiles }; S.activeShip(s).hp = p.hpRate;
  A.cue('jump'); world.warpGoal = 1; await sleep(1500);
  s.money -= cost; s.place.system = id; s.stats.jumps += 1;
  mode = 'space'; enterSpace('gate'); mode = 'jump'; world.warp = 1; await sleep(500); world.warpGoal = 0; await sleep(300); mode = 'space';
}

function leave(then = null) {
  D.close(); mode = 'jump'; A.cue('undock'); fade(async () => { world.cam.turn = 0; enterSpace('station'); D.clearPick(); then?.(); });
}
// 暗くしているあいだに場面を替える。途中で失敗しても、暗いままにはせず、港へ戻して遊びつづけられるようにする
async function fade(during) {
  $('fade').classList.add('on'); await sleep(420);
  try { await during(); } catch (error) { console.error(error); try { toPort(); } catch (again) { console.error(again); stuck(again); } }
  await sleep(80); $('fade').classList.remove('on');
}
// 港へも戻れないとき。止まったままにせず、開きなおせるようにする
function stuck(error) {
  mode = 'down'; panel('<h2>SIGNAL LOST</h2><p>記録は残っている。</p><p class="note"></p><div class="row"><button type="button" class="main" data-id="ok">開きなおす</button></div>', () => dispatchEvent(new Event('zanko-again')), true);
  $('panel').querySelector('.note').textContent = `${error?.message || error} ${String(error?.stack || '').match(/[\w-]+\.js[^\s)]*/)?.[0] || ''}`;
}
function toPort() {
  mission?.abort(); mission = null; route = null; carry = null; held = false; closePanel(); if (s.place.system === 'mimi') s.place.system = 'ordona';
  if (world.id !== s.place.system) world.enter(s.place.system, s); arrive(); T.toast('港へ戻った', 'bad');
}

function dock() {
  if (mode !== 'space' || mission) return;
  endRaid(); const ship = S.activeShip(s); ship.hp = Math.max(0.05, world.player.hpRate); carry = null; I.release(); T.closeComm(); route = null; mode = 'jump'; world.player.proof = true; A.cue('dockin');
  fade(async () => { arrive(); });
}
function arrive() {
  s.place.docked = true; world.clear(); world.showShip(null); world.view = 'dock'; world.cradle?.set(s.base?.mods || {}, s.base?.pop || 0); show('dock'); H.clear(); shiftView();
  S.remember(s, s.place.system);
  for (const job of S.deliverJobs(s, s.place.system)) { T.toast(`配達おわり：${job.name} +${num(job.pay)}`, 'good'); A.cue('coin'); }
  mode = 'dock'; save(); D.open(); const g = goal(); if (g?.here) talkHere();
}
// 港の画面に隠れないよう、景色を寄せる
// 毎コマ、いまの景色に合っているかを見る（出港したときに港の寄せが残ると、照準が真ん中からずれるため）
function shiftView() {
  const c = world.camera, w = innerWidth, h = innerHeight, port = world.view === 'dock' || world.view === 'hangar';
  const x = !port || w <= h ? 0 : (w > 820 && h > 480 ? Math.min(620, w * 0.5) : w * 0.58) / 2, y = !port || w > h ? 0 : h * (world.view === 'hangar' ? 0.34 : 0.37), now = c.view?.enabled ? c.view : null;
  if (!port) { if (now) c.clearViewOffset(); } else if (!now || now.offsetX !== x || now.offsetY !== y || now.fullWidth !== w || now.fullHeight !== h) c.setViewOffset(w, h, x, y, w, h);
}

// ─────────────────────────────── 撃墜された

function down(reason) {
  if (mode === 'down') return;
  const wasMission = Boolean(mission); mode = 'down'; I.release(); endRaid(); if (mission) s.story.tries = (s.story.tries || 0) + 1; mission?.abort(); mission = null; T.closeComm();
  setTimeout(() => {
    if (wasMission) { panel(`<h2>${reason || `${S.activeShip(s).name}は、航行不能になった`}</h2><p>少し前からやりなおす。</p><div class="row"><button type="button" class="main" data-id="again">もう一度</button><button type="button" data-id="port">港へ戻る</button></div>`, (id) => { closePanel(); S.activeShip(s).hp = 1; carry = null; if (id === 'again') { const stage = stageNow(); fade(async () => enterSpace('station', stage.spot === 'launch' ? null : new THREE.Vector3(...stage.spot))); } else rescue(false); }, true); return; }
    const cost = Math.min(4000, Math.round(s.money * 0.08)), lost = {};
    for (const [good, n] of Object.entries(s.cargo)) if (GOODS[good]) { const k = Math.ceil(n / 2); S.takeCargo(s, good, k); lost[good] = k; }
    s.money -= cost; s.stats.lost += 1;
    panel(`<h2>撃墜された</h2><p>救難艇に拾われ、近くの港へ運ばれた。</p><p class="note">救難の費用 ${num(cost)}${Object.keys(lost).length ? `　失った荷 ${Object.entries(lost).map(([g, n]) => `${GOODS[g].name}${n}`).join('、')}` : ''}</p><div class="row"><button type="button" class="main" data-id="ok">港で目をさます</button></div>`, () => { closePanel(); S.activeShip(s).hp = 0.6; rescue(); }, true);
  }, 1700);
}
function rescue() { if (s.place.system === 'mimi') { s.place.system = 'ordona'; } fade(async () => { if (world.id !== s.place.system) world.enter(s.place.system, s); arrive(); }); }

// ─────────────────────────────── クレイドルへの襲撃

function beginRaid() {
  const { base } = s; base.raid.here = true;
  const many = Math.round(3 + base.raid.power * 0.9), level = Math.min(9, 2 + Math.round(base.raid.power * 0.55));
  const at = world.station.pos.clone().add(new THREE.Vector3(500, 200, 1700));
  raiders = world.pack(many, { at, level }); raiders.forEach((c) => { c.sight = 4000; }); T.comm('nana', `海賊の船団です。${many}隻。クレイドルを守ってください。`); A.cue('alarm');
}
function endRaid() { if (!s.base?.raid?.here) return; const left = raiders ? raiders.filter((c) => !c.dead).length / raiders.length : 0; s.base.raid.power *= left; S.settleRaid(s, tell, left === 0 ? true : null); raiders = null; }
const tell = (text, kind, event) => { T.toast(text, kind); if (event === 'raid') A.cue('alarm'); if (event === 'build') { A.cue('upgrade'); world.cradle?.set(s.base.mods, s.base.pop); } };

// ─────────────────────────────── 宇宙で起きたことの知らせを受ける

function hook() {
  // 音の置き場所：近いほど大きく、画面の左右に合わせ、遠いほどこもる
  const ear = new THREE.Vector3(), where = (at) => { const far = at.distanceTo(world.camera.position), side = ear.subVectors(at, world.camera.position).normalize().dot(ear2.set(1, 0, 0).applyQuaternion(world.camera.quaternion)); return [Math.min(1, 150 / (far + 60)), { pan: side * 0.8 * Math.min(1, far / 40), dull: Math.min(1, far / 1500) }]; }, ear2 = new THREE.Vector3();
  flyBy = (c) => A.cue('flyby', Math.min(1, c.size * 0.7), { ...where(c.pos)[1], dull: 0, rate: 1.1 / Math.max(0.7, c.size) ** 0.4 });
  world.hooks = {
    sound: (name, extra) => { if (name === 'shot') A.cue(`gun-${A.voiceOf(extra)}`, extra.rate > 9 ? 0.8 : 1, { rate: (1.05 - (extra.tier || 1) * 0.03) * (0.97 + Math.random() * 0.06) }); else if (!extra?.isVector3) A.cue(name); else { const [loud, how] = where(extra); A.cue(name, name.startsWith('tick') ? 0.5 + loud * 0.5 : loud, how); } },
    say: (text) => T.toast(text),
    hit: (kind) => { A.cue(kind); const from = world.player.by?.pos; if (from) { hits.push({ from: from.clone(), age: 0, shield: kind === 'shield' }); if (hits.length > 6) hits.shift(); } if (kind === 'hull' && navigator.vibrate) navigator.vibrate(25); },
    proof: () => { if (performance.now() - blocked > 4000) { blocked = performance.now(); T.toast('防壁に守られていて、効かない'); } },
    mined: (n) => { s.stats.mined += n; },
    woke: (c) => { const boss = world.crafts.find((o) => o.pack === c.pack && o.boss); if (boss) { T.comm(null, pick(['懸賞金が目当てか。高くつくぜ。', 'また稼ぎにきたのが一人。墓場は広いよ。', '名前を読みあげる手間がはぶけたな。', '組合の犬か。首輪が似合ってる。']), null, { name: boss.name, face: 'doga' }); world.target = boss; } },
    loot: (load) => {
      if (load.money) { s.money += load.money; A.cue('coin'); T.toast(`+${num(load.money)}`, 'good'); return true; }
      const n = S.addCargo(s, load.good, load.n); if (!n) { T.toast('船倉がいっぱい', 'bad'); return false; } A.cue('scoop'); T.toast(`${GOODS[load.good].name} +${n}`); return true;
    },
    perfect: () => A.cue('perfect'),
    warn: () => { A.cue('warn'); if ((s.flags.warned || 0) < 3) { s.flags.warned = (s.flags.warned || 0) + 1; T.toast(`赤い線が見えたら ${I.touch ? 'BOOST' : 'SHIFT'} で回避`); } },
    encounter, spill: (c) => C.spill(c),
    dead: (c, by) => {
      if (c.isPlayer) { down(); return; }
      if (c.wasp) return; if (by?.isPlayer) A.cue('kill');
      if (c.mate) { T.toast(`${c.name}が撃墜された。脱出は確認`, 'bad'); const fix = Math.min(s.money, Math.round(HULLS[c.ship.hull].price * 0.02)); s.money -= fix; return; }
      const mine = by?.isPlayer || by?.mate; if (c.fixed) return;
      if (mine || c.boss) {
        s.stats.kills += 1; G.earn(s, G.EXP.kill * (1 + (c.level || 1) * 0.3)); if (c.side === 'pirate') R.trustKill(s, s.place.system);
        if (c.side === 'pirate' || c.side === 'feral') { const n = Math.round((world.system.perk === 'bounty' ? 2 : 1) * (c.level || 1) * 45 * (0.7 + Math.random() * 0.7) * (c.size || 1)); world.crate(c.pos.clone(), { money: n }); if (Math.random() < 0.3) world.crate(c.pos.clone(), { good: pick(['metal', 'parts', 'wares', 'food', 'medicine']), n: 1 + Math.floor(Math.random() * 3) }); }
      }
      C.sunk(c, mine); if (mine && c.side === 'pirate' && world.system.people && !mission) S.changeBond(s, world.system.people, DEEDS.pirate);
      if (by?.mate && by.pilot) { s.pilots[by.pilot].xp += 5 * PILOTS[by.pilot].learn; if (Math.random() < 0.4 && !mission) T.comm(null, PILOTS[by.pilot].kill, null, PILOTS[by.pilot]); }
      for (const job of s.jobs.filter((j) => j.kind === 'sweep' && (j.side || 'pirate') === c.side && !c.meek && j.system === s.place.system && mine)) { job.done += 1; if (job.done >= job.want) { S.finishJob(s, job); pay(job.pay); T.toast(`依頼おわり：${job.name}`, 'good'); s.money -= job.pay; } }
      const site = sites.find((o) => o.bosses.includes(c));
      if (site && site.bosses.every((b) => b.dead)) { sites = sites.filter((o) => o !== site); S.finishJob(s, site.job); A.cue('license'); T.toast(`${site.job.name}を討ちとった +${num(site.job.pay)}`, 'good'); const gear = F.bossGear(s, site.job.level); if (gear) T.toast(`船の残骸から、${D.gearName(gear)}を見つけた`, 'good'); const plan = F.bossPlan(s); if (plan) T.toast(D.shardLine(plan), 'good'); save(); }
      if (s.base?.raid?.here && raiders?.every((r) => r.dead)) endRaid();
    },
  };
}

// 道すがらの出来事：待ち伏せ・襲われている船・臨検
function encounter() {
  const { law, level } = world.system, p = world.player, { heat } = world, ambush = world.ambush; world.ambush = false;
  if (mission) return;
  const banned = Object.keys(s.cargo).some((g) => GOODS[g]?.banned) && !p.stats.veil;
  if (!ambush && banned && Math.random() < law) { inspect(); return; }
  const cap = S.foeCap(s), rough = Math.min(cap + 1, Math.max(1, Math.round(level + Math.random() - 0.5))); if (!ambush && C.encounter(rough)) return;
  C.help('pirate');
  const strength = Math.min(cap, Math.max(1, Math.round(level + Math.random() * 1.2 - 0.6 + Math.min(1.5, s.story.ch * 0.2) - (s.story.ch < 3 ? 0.6 : 0))));
  // 積荷めあての海賊：高い荷ほど、数が多い
  if (ambush || Math.random() < heat * 0.6) { world.pack(Math.min(4, 2 + Math.round(heat * 1.6 * Math.random() + heat * 0.4)), { level: strength }); T.comm(null, pick(['いい荷を積んでるな。', '荷を置いていけ。', 'その船倉、軽くしてやるよ。']), null, { name: '海賊', face: 'doga' }); A.cue('alarm'); return; }
  if (Math.random() < 0.42) {
    const ship = world.spawn('hauler', { at: p.pos.clone().addScaledVector(p.fwd, 1300).add(new THREE.Vector3(200, 60, 0)), side: 'civil', ai: 'travel', level: strength + 1 }); ship.course = world.station.pos.clone();
    const pack = world.pack(2 + (strength > 3 ? 1 : 0), { at: ship.pos.clone().add(new THREE.Vector3(160, 40, 120)), level: strength }); pack.forEach((c) => { c.goalFixed = ship; });
    T.comm(null, '襲われている！　だれでもいい、助けてくれ！', null, { name: '貨物船', face: 'scarf' });
    const thank = setInterval(() => { if (mode !== 'space' || ship.dead) { clearInterval(thank); return; } if (pack.every((c) => c.dead)) { clearInterval(thank); const n = 250 + strength * 220; pay(n); T.comm(null, '恩に着る。少ないが、受け取ってくれ。', null, { name: '貨物船', face: 'scarf' }); } }, 1000);
  } else { world.pack(2 + Math.floor(Math.random() * (strength > 3 ? 3 : 2)), { level: strength }); if (Math.random() < 0.6) T.comm('nana', pick(s.flags.record === 'open' ? ['敵性反応です。', '識別信号のない船、接近中。'] : ['お客様です。歓迎の準備を。', '海賊です。こちらの積荷に、ご興味がおありのようです。', '反応あり。友好的とは言いがたい角度です。'])); A.cue('alarm'); }
}
function inspect() {
  const p = world.player; customs = Array.from({ length: 2 }, (_, i) => world.spawn('guard', { at: p.pos.clone().addScaledVector(p.fwd, 420).add(new THREE.Vector3(i * 70 - 35, 30, 0)), side: 'gov', ai: 'still', level: 4 }));
  world.stopCruise(); paused = true; T.comm(null, '総督府の臨検だ。機関を止めて、船倉を開けろ。', null, { name: '巡察隊', face: 'officer' }); I.release();
  T.choice(['禁制の荷を渡す（罰金つき）', '振りきって逃げる'], (i) => {
    paused = false;
    if (i === 0) { let fine = 0; for (const g of Object.keys(s.cargo)) if (GOODS[g]?.banned) { fine += s.cargo[g] * 30; S.takeCargo(s, g, s.cargo[g]); } s.money = Math.max(0, s.money - fine); T.toast(`荷を没収された。罰金 ${num(fine)}`, 'bad'); customs.forEach((c) => world.retreat(c)); } else { world.war('gov', 'you'); world.war('gov', 'ally'); customs.forEach((c) => { c.ai = 'fighter'; }); T.comm(null, '逃がすな！', null, { name: '巡察隊', face: 'officer' }); }
  });
}

// ─────────────────────────────── 行き先

function places() {
  const list = [], g = goal(), { station, gate, belt } = world;
  if (mission) return list;
  if (g?.type === 'space' && g.system === s.place.system && g.stage.spot !== 'launch') list.push({ kind: 'story', label: 'OBJECTIVE', note: g.text, pos: new THREE.Vector3(...g.stage.spot), r: 0 });
  for (const site of sites) list.push({ kind: 'job', label: site.job.name, note: 'BOUNTY', pos: site.bosses.find((b) => !b.dead)?.pos || site.pos, r: 700 });
  list.push({ kind: 'dock', label: station.name, note: g?.system === s.place.system && g.type === 'dock' ? g.text : '', pos: station.pos, r: station.r });
  for (const find of world.finds) { const { signal, known } = find, k = F.KINDS[signal.kind]; list.push({ kind: 'find', find, label: known ? k.en : 'SIGNAL', note: signal.lead ? F.leadHint({ load: signal.load }) : '', pos: find.pos, r: 60 }); }
  list.push({ kind: 'belt', label: 'ASTEROIDS', note: '', pos: belt.pos, r: 500 });
  list.push({ kind: 'gate', label: 'GATE', note: '', pos: gate.pos, r: gate.r });
  return list;
}
// 航路：この宙域の行き先、僚機への指示、星図を、ひとつの窓にまとめる
let navView = 'near';
function openNav(view = null) {
  if (mode === 'dock') { openMap(); return; }
  if (mode !== 'space' || paused && $('panel').hidden) return;
  if (mission && !world.crafts.some((c) => c.mate && c.ai === 'wing' && !c.wasp)) { T.toast('任務のとちゅう'); return; }
  navView = view || (mission ? 'near' : navView);
  const list = places(), hot = !mission && world.attacked(), far = (o) => o.pos.distanceTo(world.player.pos) >= (o.r || 0) + 260, wings = world.crafts.some((c) => c.mate && c.ai === 'wing' && !c.wasp);
  panel(`${mission ? '<h2>ORDERS</h2>' : `<div class="subtabs nav-tabs"><button type="button" data-id="near"${navView === 'near' ? ' aria-current="true"' : ''}>${world.system.en}</button><button type="button" data-id="star"${navView === 'star' ? ' aria-current="true"' : ''}>STAR MAP</button></div>`}
    ${hot ? '<p class="raid">UNDER ATTACK</p>' : ''}<div class="nav-wrap" data-view="${navView}"><div class="near">${list.length ? `<ul class="nav">${list.map((o, i) => `<li><button type="button" data-id="${i}" class="${o.kind}" ${hot && o.kind !== 'gate' && far(o) ? 'disabled' : ''}><b>${o.label}</b>${o.note ? `<small>${o.note}</small>` : ''}<span>${(o.pos.distanceTo(world.player.pos) / 1000).toFixed(1)}km</span></button></li>`).join('')}</ul>` : ''}
    ${wings ? `<p class="orders"><small>僚機</small>${Object.entries(ORDERS).map(([id, name]) => `<button type="button" data-id="order:${id}"${world.order === id ? ' aria-current="true"' : ''}>${name}</button>`).join('')}</p>` : ''}</div>${mission ? '' : `<div class="far">${D.mapHtml(game, false)}</div>`}</div>`, (id) => {
    if (id === 'near' || id === 'star') { openNav(id); return; }
    if (id.startsWith('order:')) { giveOrder(id.slice(6)); closePanel(); return; }
    closePanel(); if (id !== 'close') go(list[+id]);
  });
  if (!mission) $('panel').firstElementChild.classList.add('wide');
}
function go(o) {
  if (!o) return;
  if (o.kind === 'gate') { openNav('star'); return; }
  if (o.pos.distanceTo(world.player.pos) < (o.r || 0) + 260) { if (o.kind === 'dock') dock(); else if (o.find?.signal.kind === 'trader') openTrader(o.find); return; }
  for (const f of world.finds) f.wanted = f === o.find;
  world.startCruise({ pos: o.pos, r: o.r, name: o.label }, () => { if (o.kind === 'dock') dock(); else if (o.find) { o.find.wanted = false; if (o.find.signal.kind === 'trader') openTrader(o.find); } });
}
function travelTo(id) {
  if (s.place.docked) { leave(() => { route = id; }); return; }
  route = id; routeHeld = false; if (world.cruise) world.stopCruise();
  if (world.attacked() && world.player.pos.distanceTo(world.gate.pos) > world.gate.r + 330) T.toast('攻撃されている。門まで自分で飛べば、跳べる');
}
function followRoute() {
  if (!route || mode !== 'space' || world.cruise || mission || world.player.age < 0.6) return;
  const d = world.player.pos.distanceTo(world.gate.pos);
  if (d < world.gate.r + 330) { jumpTo(route); return; }
  // 襲われているあいだは自動で飛べない。自分で門まで飛べば、上の行で跳ぶ
  if (world.attacked()) { routeHeld = true; return; }
  if (routeHeld) { route = null; routeHeld = false; return; }
  world.startCruise({ pos: world.gate.pos, r: world.gate.r, name: 'GATE' });
  if (!world.cruise) route = null;
}

// ─────────────────────────────── 小さな窓（行き先・星図・設定）

let onPanel = null;
function panel(html, act, locked = false) {
  if ($('panel').hidden) A.cue('open'); paused = mode !== 'dock'; I.release(); onPanel = act; const box = $('panel');
  box.innerHTML = `<div class="sheet">${html}${locked ? '' : '<button type="button" class="x" data-id="close" aria-label="閉じる">×</button>'}</div>`; box.hidden = false; box.dataset.locked = locked ? '1' : ''; (box.querySelector('[aria-current]') || box.querySelector('button'))?.focus({ preventScroll: true });
}
function closePanel() { if (!$('panel').hidden) A.cue('close'); $('panel').hidden = true; onPanel = null; paused = false; }
$('panel').addEventListener('click', (e) => {
  const star = e.target.closest('[data-star]'); if (star) { D.pickStar(star.dataset.star); A.cue('press'); if (mode === 'dock') openMap(); else openNav('star'); return; }
  const jump = e.target.closest('[data-jump]'); if (jump && !jump.disabled) { closePanel(); travelTo(jump.dataset.jump); return; }
  const hit = e.target.closest('[data-id]'); if (hit && !hit.disabled) { A.cue('press'); onPanel?.(hit.dataset.id); return; }
  if (e.target.id === 'panel' && !$('panel').dataset.locked) closePanel();
});
$('panel').addEventListener('keydown', (e) => { if (e.code === 'Enter') e.target.closest('[data-star]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
function openMap() { if (mode === 'space') { openNav('star'); return; } if (mode !== 'dock') return; panel(`<h2>STAR MAP</h2>${D.mapHtml(game, true)}`, (id) => { if (id === 'close') closePanel(); }); $('panel').firstElementChild.classList.add('wide'); }

const GUIDE = () => (I.touch ? [['なぞる', '向きを変える'], ['敵に触れる', '標的にする（主砲は自動）'], ['星人の船に触れる', 'ATTACK で襲う。荷が手に入り、仲は悪くなる'], ['BOOST', '加速。敵のそばでは、押した瞬間に回避'], ['赤い線', '強い一撃が来る。引きつけてかわすと反撃の好機'], ['MISSILE', '誘導弾'], ['目のボタン', '見回す。なぞると、視界だけが360度まわる'], ['NAV', '行き先を選ぶと、自動で飛ぶ'], ['SIGNAL', '船や装備が見つかる'], ['港の i', '説明を出す']] : [['マウス', '向きを変える'], ['左クリック', '主砲'], ['右クリック', '誘導弾'], ['W / Shift', '加速。敵のそばでは、押した瞬間に回避'], ['赤い線', '強い一撃が来る。引きつけてかわすと反撃の好機'], ['V', '見回す。マウスで、視界だけが360度まわる'], ['M', 'NAV。行き先を選ぶと、自動で飛ぶ'], ['E', '入港・門を開く'], ['SIGNAL', '船や装備が見つかる'], ['港の i', '説明を出す']]);
const MORE = '矢印：向き　スペース：主砲　F：誘導弾　T：標的（敵がいなければ星人の船。E で襲う）　S：減速　G：僚機　Esc：設定';
function openMenu(part = '') {
  const o = s.opts, row = (id, name, on) => `<button type="button" data-id="${id}" aria-pressed="${Boolean(on)}"><span>${name}</span><i></i></button>`, mixer = (id, name) => `<button type="button" data-id="${id}" aria-label="${name} ${A.level(id)}"><span>${name}</span><em>${[1, 2, 3].map((n) => `<b${n <= A.level(id) ? ' class="on"' : ''}></b>`).join('')}</em></button>`;
  if (part === 'guide') { panel(`<h2>CONTROLS</h2><dl class="guide">${GUIDE().map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${I.touch ? '' : `<p class="note">${MORE}</p>`}<div class="row"><button type="button" class="main" data-id="back">戻る</button></div>`, (id) => (id === 'back' ? openMenu() : closePanel())); return; }
  if (part === 'fresh') { panel('<h2>はじめからやりなおす</h2><p>いまの記録は消える。</p><div class="row"><button type="button" data-id="yes">消して、はじめから</button><button type="button" class="main" data-id="back">やめる</button></div>', (id) => { if (id === 'yes') { const { opts } = s; s = S.newGame(); s.opts = opts; S.store(s); location.reload(); } else if (mode === 'title') closePanel(); else openMenu(); }); return; }
  panel(`<h2>SETTINGS</h2><div class="switches">${mixer('music', '音楽')}${mixer('sfx', '効果音')}${row('autofire', '自動射撃', o.autofire ?? I.touch)}${row('easy', 'かんたん照準', o.easy)}${row('invert', '上下の操作を逆に', o.invert)}${row('light', '軽い描画', lightly())}</div><div class="row"><button type="button" data-id="guide">操作の説明</button>${mission ? '<button type="button" data-id="retry">任務をやりなおす</button>' : ''}<button type="button" data-id="title">題へ戻る</button><button type="button" class="main" data-id="close">閉じる</button></div>`, (id) => {
    if (id === 'close') { closePanel(); return; } if (id === 'guide') { openMenu('guide'); return; }
    if (id === 'title') { save(); location.reload(); return; }
    if (id === 'retry') { closePanel(); down('セブンが、時計を巻きもどす'); return; }
    if (id === 'music' || id === 'sfx') A.setLevel(id, (A.level(id) + 3) % 4); if (id === 'autofire') o.autofire = !(o.autofire ?? I.touch); if (id === 'easy') o.easy = !o.easy; if (id === 'invert') o.invert = !o.invert;
    if (id === 'light') { o.light = !lightly(); world.light = world.frugal = o.light; world.pace.reset(o.light ? 3 : 5); world.resize(innerWidth, innerHeight); }
    save(); openMenu();
  });
}

// ─────────────────────────────── 操作

function cycleTarget(nearest) {
  const p = world.player; if (!p) return; const list = world.hostiles(3000).filter((c) => !c.proof).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos)); if (!list.length) { const calm = world.crafts.filter((c) => C.canProvoke(c) && c.pos.distanceTo(p.pos) < 2200).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos)); world.target = calm[(calm.indexOf(world.target) + 1) % (calm.length || 1)] || null; return; }
  world.target = nearest ? list[0] : list[(list.indexOf(world.target) + 1) % list.length]; A.cue('press');
}
const ORDERS = { free: '自由', attack: '攻撃', form: '集合' };
function giveOrder(id) { world.order = id; T.toast(`僚機へ：${{ free: '近くの敵と自由に戦え', attack: '標的を一緒に撃て', form: '離れるな' }[world.order]}`); A.cue('radio'); }
function nextOrder() { const keys = Object.keys(ORDERS); giveOrder(keys[(keys.indexOf(world.order) + 1) % 3]); }
// 触れたところに近い敵を、標的にする
function tapTarget(x, y) {
  if (mode !== 'space' || paused || !world.player) return; let best = null, near = 58;
  // 敵のほか、星人の船も選べる（選ぶだけでは撃たない）
  for (const c of [...world.hostiles(3200), ...world.crafts.filter((o) => C.canProvoke(o) && o.pos.distanceTo(world.player.pos) < 2200)]) { if (c.proof) continue; const v = world.project(c.pos); if (v.behind) continue; const d = Math.hypot((v.x * 0.5 + 0.5) * innerWidth - x, (-v.y * 0.5 + 0.5) * innerHeight - y); if (d < near) { near = d; best = c; } }
  if (best) { world.target = best; A.cue('press'); }
}
function onKey(code) {
  A.wake();
  if (code === 'Escape') { if (!$('panel').hidden) { if (!$('panel').dataset.locked) closePanel(); } else if (mode === 'space' || mode === 'dock') openMenu(); return; }
  if (!$('panel').hidden) { if (code === 'KeyM' || code === 'KeyN') { if (!$('panel').dataset.locked) closePanel(); } return; }
  if (mode === 'dock') { if (code === 'KeyM') openMap(); return; }
  if (mode !== 'space' || paused) return;
  const act = { KeyF: () => I.press('missile'), KeyT: () => cycleTarget(), KeyR: () => cycleTarget(true), KeyN: () => openNav('near'), KeyC: () => (world.cruise ? I.press('cancel') : go(places()[0])), KeyM: () => openNav(), KeyE: () => context(), KeyG: nextOrder, KeyV: () => I.setLook(!I.look.on) }[code]; act?.();
}
function context() { if (nearKind === 'attack') C.provoke(world.target); else if (nearKind === 'dock') dock(); else if (nearKind === 'gate') openNav('star'); else if (nearKind) openTrader(nearKind); }
I.onLook(() => { const b = $('btn-look'); A.cue('tab'); b.classList.toggle('on', I.look.on); b.setAttribute('aria-pressed', I.look.on); }); $('btn-context').onclick = context; $('btn-nav').onclick = () => openNav(); $('btn-menu').onclick = () => openMenu(); $('btn-missile').onclick = () => I.press('missile'); $('btn-cancel').onclick = () => { route = null; I.press('cancel'); };
addEventListener('pointerdown', () => A.wake(), { capture: true });

// ─────────────────────────────── 画面の表示

function paintObjective() {
  const g = goal(), box = $('objective'), text = box.dataset.mission || g?.text || ''; box.hidden = !text; if (!text) return;
  const where = !box.dataset.mission && g.system && g.system !== s.place.system ? `→ ${SYSTEMS[g.system].en}` : ''; const hint = !box.dataset.mission && g.hint && s.story.ch < 2 ? g.hint : '';
  const html = `${where ? `<small>${where}</small>` : ''}${text}${hint ? `<em>${hint}</em>` : ''}`; if (box.innerHTML !== html) box.innerHTML = html;
}
function marks() {
  const list = [];
  if (mission) { for (const m of mission.marks) { if (m.dead || m.safe) continue; list.push({ pos: m, label: m.name || mission.markLabel, craft: m.parts ? m : null, color: m.parts && !world.foe('you', m.side) ? H.GREEN : undefined }); } return list; }
  // 正体のわからない信号は、いちばん近いものだけを指す
  const list2 = places(), loud = (o) => ['story', 'job', 'dock'].includes(o.kind) || o.find?.wanted, near = list2.filter((o) => o.find && !o.find.known).sort((a, b) => a.pos.distanceTo(world.player.pos) - b.pos.distanceTo(world.player.pos))[0];
  for (const o of list2) { if (o.find && !o.find.known && !o.find.wanted && o !== near) continue; if (o.kind === 'belt' && o.pos.distanceTo(world.player.pos) < 1500) continue; list.push({ pos: o.pos, label: o.label, quiet: !loud(o) || (o.kind === 'dock' && nearKind === 'dock'), color: o.kind === 'story' ? H.AMBER : o.kind === 'job' ? H.RED : o.find ? H.CYAN : H.PALE }); }
  for (const c of world.crates) if (c.pos.distanceTo(world.player.pos) < 700) list.push({ pos: c.pos, label: c.load.money ? '金' : GOODS[c.load.good].name, color: H.GREEN });
  return list;
}
function paintHud(dt) {
  const p = world.player; if (!p || p.dead) { H.clear(); return; }
  if (held) { H.clear(); } else H.draw(world, marks(), { pointer: I.pointer(), hits, dt, sides: I.touch ? 150 : 56, touch: I.touch }); hits = hits.filter((h) => h.age < 0.9);
  const ds = p.pos.distanceTo(world.station.pos), dg = p.pos.distanceTo(world.gate.pos);
  nearKind = mission || world.cruise ? null : ds < world.station.r + 330 ? 'dock' : dg < world.gate.r + 260 ? 'gate' : world.finds.find((o) => o.known && o.signal.kind === 'trader' && o.pos.distanceTo(p.pos) < 420) || (C.canProvoke(world.target) && world.target.pos.distanceTo(p.pos) < 1700 ? 'attack' : null);
  const b = $('btn-context'), label = nearKind === 'dock' ? 'DOCK' : nearKind === 'gate' ? 'GATE' : nearKind === 'attack' ? 'ATTACK' : nearKind ? 'TRADE' : ''; b.classList.toggle('harm', nearKind === 'attack'); b.hidden = !label; if (b.firstChild.textContent !== label) b.firstChild.textContent = label;
  $('btn-cancel').hidden = !world.cruise; if (world.cruise) $('cruise-name').textContent = route ? SYSTEMS[route].en : world.cruise.goal.name;
  const money = num(s.money); if ($('money').textContent !== money) $('money').textContent = money;
  world.heat = world.system.perk === 'fog' ? 0 : S.heat(s); $('load').textContent = `${S.cargoUsed(s)}/${p.stats.cargo}`; $('load').parentElement.dataset.heat = Math.round(world.heat * 5); $('btn-missile').hidden = !p.stats.launcher?.dmg; $('racks').textContent = p.missiles; $('pad').style.setProperty('--fuel', p.fuel.toFixed(2));
}

// ─────────────────────────────── 1コマごと

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last; last = now; if (document.hidden || window.zanko?.frozen) return; if (ms < 200) world.watchPace(ms);
  // 1コマ失敗しても止めない。失敗が続くときは、港へ戻して立てなおす
  try { step(Math.min(0.05, ms / 1000)); faults = 0; } catch (error) { if (!faults) console.error(error); faults += 1; if (faults === 40 && mode !== 'title' && mode !== 'dock') fade(async () => toPort()); }
}
let faults = 0;
const IDLE = { x: 0, y: 0, throttle: 0, still: true, brake: true };
// ライセンスが上がったら知らせる
let level = 0, whose = null, shown = [];
function watchLicense() {
  const now = G.levelOf(s), list = R.shownHulls(s);
  if (whose === s && now > level) { A.cue('license'); T.toast(`LICENSE ${now}`, 'good'); }
  // 信頼が足りて、新しい船を見せてもらえるようになった造船所
  if (whose === s && list.length > shown.length) for (const id of new Set(list.filter((h) => !shown.includes(h) && !s.known.includes(h)).map((h) => HULLS[h].maker))) if (R.metMaker(s, id)) { A.cue('license'); T.toast(`${MAKERS[id].name}　新しい船を見せてくれる`, 'good'); }
  level = now; whose = s; shown = list;
}
function step(dt) {
  shiftView();
  if (paused) { world.draw(0); return; }
  if (mode === 'space' && world.player?.dead) down();   // 撃墜の知らせを取りこぼしても、ここで必ず救難へ進む
  if (mode === 'space' || mode === 'dock') watchLicense();
  if (mode === 'space' || mode === 'jump' || mode === 'down') {
    const input = mode === 'space' && !held ? (window.zanko?.bot || I.read)(s.opts) : { ...IDLE, brake: held };
    world.gaze = I.look; if (I.look.on && (mode !== 'space' || world.view !== 'chase' || held)) I.setLook(false);
    world.touch = I.touch; if (input.fire || input.missile || Math.abs(input.x) + Math.abs(input.y) > 0.5 || input.boost) { if (world.cruise && (I.touch ? input.boost : input.fire)) { input.cancel = true; route = null; } }
    world.slow = Math.max(0, (world.slow || 0) - dt); const dying = mode === 'down' ? 0.45 : world.slow > 0 ? 0.4 : 1; world.update(dt * dying, input);
    if (mode === 'space') {
      S.tick(s, dt, tell); mission?.update(dt); if (mission?.failed) { const why = mission.failed; down(why); }
      if (!world.target || (!world.foe('you', world.target.side) && world.hostiles(900).some((c) => !c.meek && !c.proof))) { const near = world.hostiles(1100).filter((c) => !c.proof); if (near.length) world.target = near.reduce((a, b) => (a.pos.distanceTo(world.player.pos) < b.pos.distanceTo(world.player.pos) ? a : b)); } else if (world.target.safe || world.target.dead) world.target = null;
      story(); followRoute(); stepFinds(dt); C.step(dt); murmur(dt);
      if (s.base?.raid && !s.base.raid.here && s.place.system === 'yuran' && !mission && world.player?.age > 3) beginRaid();
      paintHud(dt); saveT += dt; if (saveT > 15) { saveT = 0; if (!mission) save(); paintObjective(); }
      const fight = world.hostiles(1500).length > 0; document.body.classList.toggle('fight', fight); if (I.touch) { const b = document.querySelector('[data-hold="boost"]'), word = world.charge ? 'EVADE' : 'BOOST'; if (b.textContent !== word) { b.textContent = word; b.classList.toggle('evade', word === 'EVADE'); } } A.setMood(fight ? 'fight' : 'calm', fight ? strain() : 1);
      listen(dt);
    } else H.clear();
    return;
  }
  if (mode === 'dock' || mode === 'scene') { S.tick(s, dt, tell); D.refresh(dt); tuneIn(); A.setMood('dock'); A.drive(0); }
  world.time += dt; for (const c of world.crafts) world.move(c, dt); world.draw(dt);
}
// ── 飛んでいるあいだの音：機関の声、すれちがい、狙いが合った合図、船体の危険
let flyBy = null, wasOn = false, wasBoost = false, lowAt = 0;
// 戦いの激しさ（1〜3）。曲の厚みになる
function strain() { const foes = world.hostiles(1800).filter((c) => !c.meek); return foes.some((c) => c.boss || c.capital) ? 3 : foes.length > 2 || world.player?.hpRate < 0.4 ? 2 : 1; }
function tuneIn() { const at = SYSTEMS[s.place.system]; A.setPlace({ song: at.cluster, people: at.people || 'human', perk: at.perk || '', dark: Boolean(s.flags.dark) }); const h = HULLS[S.activeShip(s).hull]; A.setShip(h.maker, h.size); }
function listen(dt) {
  const p = world.player; if (!p) return; tuneIn();
  A.drive(world.cruise?.going ? 1.5 : p.throttle * 0.7 + (p.boosting ? 0.7 : 0.15), { boost: p.boosting, cruise: Boolean(world.cruise?.going), bend: Math.min(1, Math.hypot(p.spin.x, p.spin.y)) });
  if (p.boosting && !wasBoost) A.cue('ignite'); wasBoost = p.boosting;
  const near = Boolean(world.focus?.near); if (near && !wasOn) A.cue('aim'); wasOn = near;
  for (const c of world.crafts) { if (c === p || c.dead || c.hidden || c.capital || c.wasp) continue; const far = c.pos.distanceTo(p.pos); if (far < 55 + c.radius && c.vel.distanceTo(p.vel) > 70 && world.time - (c.passAt ?? -9) > 2.5) { c.passAt = world.time; flyBy(c); } }
  if (p.hpRate < 0.3 && !p.dead && (lowAt -= dt) < 0) { lowAt = 1.5; A.cue('low'); }
}
// 任務の現場に着いたら、物語をはじめる
function story() {
  if (mission || world.player?.dead || world.player.age < 1) return;
  const g = goal(); if (!g || g.need || g.type !== 'space' || g.system !== s.place.system) return;
  if (g.stage.spot !== 'launch' && world.player.pos.distanceTo(new THREE.Vector3(...g.stage.spot)) > 640) return;
  if (g.stage.spot !== 'launch' && world.hostiles(1200).length) return;
  startMission(g.stage);
}
function murmur(dt) {
  if (!world.cruise?.going || mission) return; murmurAt -= dt * 6; if (murmurAt > 0) return; murmurAt = 260 + Math.random() * 200;
  const all = s.flags.record === 'open' ? MURMURS.wiped : s.flags.dark ? MURMURS.dark : MURMURS.before, list = all.filter((m) => !spoken.includes(m)); if (!list.length) { spoken = []; return; } const line = pick(list); spoken.push(line); T.comm('nana', line);
}

// ─────────────────────────────── はじまり

async function begin(fresh) {
  A.wake(); $('title').hidden = true;
  if (fresh) { const { opts } = s; s = S.newGame(); s.opts = opts; mode = 'scene'; world.view = 'title'; A.setScene('tale'); await T.pages(OPENING); A.setScene(null); fade(async () => { world.sky.near = 1; enterSpace('station'); }); return; }
  if (s.base?.raid) s.base.raid.here = false;
  const away = Math.min(3600, (Date.now() - (s.savedAt || Date.now())) / 1000), before = s.money;
  if (away > 180 && (s.base || s.ships.some((o) => o.role === 'trade'))) { const at = s.base?.raidAt; if (s.base) { s.base.raidAt = Number.MAX_SAFE_INTEGER; } const until = performance.now() + 600; for (let t = 0; t < away * 0.5 && performance.now() < until; t += 4) S.tick(s, 4, () => {}); if (s.base) s.base.raidAt = Math.max(at || 0, s.clock + 300); setTimeout(() => T.toast(`留守のあいだの稼ぎ ${s.money - before >= 0 ? '+' : ''}${num(s.money - before)}`, 'good'), 1200); }
  fade(async () => { world.sky.near = 1; if (s.place.docked) { if (world.id !== s.place.system) world.enter(s.place.system, s); arrive(); } else { const ship = S.activeShip(s); carry = { hp: Math.max(0.2, ship.hp) * S.shipStats(ship).hull, sh: 999, missiles: S.shipStats(ship).missiles }; enterSpace('gate'); } });
}

function resize() { world.resize(innerWidth, innerHeight); H.resize(innerWidth, innerHeight); shiftView(); }
function start() {
  try { world = new World($('stage'), lightly()); } catch (error) { console.error(error); $('title-body').innerHTML = '<p>このブラウザでは3Dを表示できませんでした。別のブラウザで開いてみてください。</p>'; return; }
  world.frugal = s.opts.light === true;   // 設定で「軽い描画」を選んだとき（描画が切れたあとも）は、細かさの上限も下げる
  world.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  H.setup($('marks')); I.setup($('marks'), $('stick'), onKey, tapTarget); D.setup(game); C.setup(game); S.reveal(s); hook(); document.body.classList.toggle('touch', I.touch);
  resize(); addEventListener('resize', resize);
  // 題の景色：帝星を背にしたマグパイ
  world.enter('yuran', s); world.launch(S.activeShip(s), { from: 'gate' }); world.player.look(new THREE.Vector3(-0.42, 0.36, -0.83)); world.player.pos.set(2600, 900, 3000); world.player.throttle = 0.5; world.player.speed = 0.01; world.view = 'title'; world.sky.near = 2.4; if (s.flags.dark) world.sky.setStar('dead'); show('title');
  $('title-body').innerHTML = `${saved ? `<button type="button" class="main" data-go="on">CONTINUE${CHAPTERS[s.story.ch] ? `<small>CH.${CHAPTERS[s.story.ch].no} ${CHAPTERS[s.story.ch].en}</small>` : ''}</button><button type="button" data-go="fresh">NEW GAME</button>` : '<button type="button" class="main" data-go="new">START</button>'}<div class="title-row"><button type="button" data-go="sound" aria-pressed="${A.isOn()}">音 ${A.isOn() ? '入' : '切'}</button><button type="button" data-go="guide">操作</button></div>`;
  $('title-body').onclick = (e) => { const b = e.target.closest('[data-go]'); if (!b) return; const go2 = b.dataset.go; if (go2 === 'on') begin(false); if (go2 === 'new') begin(true); if (go2 === 'fresh') openMenu('fresh'); if (go2 === 'guide') openMenu('guide'); if (go2 === 'sound') { A.setOn(!A.isOn()); b.textContent = `音 ${A.isOn() ? '入' : '切'}`; b.setAttribute('aria-pressed', A.isOn()); } };
  $('fade').classList.remove('on');
  // 端末のメモリが足りないなどで描画が切れたら、絵が止まったままになる。記録して、軽い描画で開きなおせるようにする
  $('stage').addEventListener('webglcontextlost', () => { s.opts.light = true; if (mode !== 'title') save(); S.store(s); mode = 'down'; panel('<h2>描画が止まった</h2><p>記録は残っている。軽い描画で開きなおす。</p><div class="row"><button type="button" class="main" data-id="ok">再開</button></div>', () => location.reload(), true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); last = performance.now(); }); addEventListener('pagehide', save);
  requestAnimationFrame(frame); document.body.dataset.ready = '1'; dispatchEvent(new Event('zanko-ready'));   // 起動できた（boot.js が見ている）
  // アドレスの最後に #test を付けると、ブラウザのコンソールから中身を動かして確かめられる
  if (location.hash === '#test') window.zanko = { game, world, S, D, I, step, bot: null, modules: MODULES, jumpTo, dock, leave, go, places, C, encounter, travelTo, arrive, F, placeFinds, get mode() { return mode; }, get mission() { return mission; }, set(fn) { fn(s); } };
}
start();
