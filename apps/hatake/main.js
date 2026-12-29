// 畑の勇者：全体の進行。はじめの画面・野外の移動・戦闘への切り替え・保存を受け持つ。
import * as THREE from './three.module.min.js';
import * as G from './engine.js';
import { VEGGIES, FOES, AREAS, STARTERS, ELEMENTS, RULES } from './data.js';
import { makeVeggie, makeFoe, makeGate, animate, disposeModel } from './models.js';
import { buildField, refreshPlots, disposeScene, makeEnvironment, aimSun, windTime, focus, focusSize } from './world.js';
import { BattleView, resultDialog } from './battle.js';
import { $, el, ask, toast, openSheet, sheetOpen, setupSheet, elemMark, introduce, farewell } from './ui.js';
import * as sound from './audio.js';

const SAVE_KEY = 'hatake-save';
const PLAYER_SPEED = 5.6;

let state = null;
let field = null;
let areaIndex = 0;
let player = null;          // { model, x, z, heading, speed }
let foes = [];              // 野外を歩く敵の組
let battleView = null;
let busy = true;            // 会話・切り替えの最中は歩けない
let safeUntil = 0;          // この時刻までは敵に当たらない
let spawnAt = 0;
let clock = 0;

// ─────────────────────────────── 描画の用意

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('stage'), antialias: true, powerPreference: 'high-performance' });
} catch {
  $('title-body').replaceChildren(el('p', {}, 'このブラウザでは3Dを表示できません。別のブラウザか、新しいスマートフォンでお試しください。'));
  $('fade').classList.remove('closed');
  throw new Error('WebGL を使えません');
}
// メモリ不足などで3Dの描画が止まることがある。そのときは保存して読み込み直し、続きから遊べるようにする
$('stage').addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  save();
  // 読み込み直しをくり返さないよう、すぐにまた止まったときは案内だけ出す
  if (performance.now() < 20000 && sessionStorage.getItem('hatake-resumed')) {
    ask({ title: '画面を描けません', body: '記録は保存してあります。ほかのアプリやタブを閉じてから、もう一度開いてください。', choices: [{ label: '読み込み直す', value: true }] }).then(() => location.reload());
    return;
  }
  sessionStorage.setItem('hatake-resume', '1');
  sessionStorage.setItem('hatake-resumed', '1');
  setTimeout(() => location.reload(), 300);
});
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const environment = makeEnvironment(renderer);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 260);
let pixelRatio = Math.min(1.75, devicePixelRatio || 1);

function resize() {
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 54 : 42;
  // 戦闘中は、下の操作欄に隠れないよう絵を上へずらす
  if (battleView) camera.setViewOffset(innerWidth, innerHeight, 0, $('battle-panel').offsetHeight * 0.42, innerWidth, innerHeight);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  // 「野菜」「畑」の画面を開いている間は描画を休んでいるので、大きさが変わったときだけ1枚描く
  if (sheetOpen() && field) renderer.render(battleView ? battleView.scene : field.scene, camera);
}
addEventListener('resize', resize);

// 野菜の顔写真（一覧や選択画面で使う）。3Dをその場で1枚だけ撮る
const thumbs = {};
function thumb(kind, stage = 0, shiny = false) {
  const key = `${kind}${stage}${shiny}`;
  if (thumbs[key]) return thumbs[key];
  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.add(new THREE.HemisphereLight('#ffffff', '#b0c090', 1.2));
  const light = new THREE.DirectionalLight('#fff2d8', 2.4);
  light.position.set(3, 5, 5);
  const model = makeVeggie(kind, stage, { shiny });
  model.rotation.y = -0.25;
  scene.add(light, model);
  const eye = new THREE.PerspectiveCamera(23, 1, 0.1, 50);
  eye.position.set(0, 1.35, 5);
  eye.lookAt(0, 0.98, 0);
  // 画面とは別の小さな場所に描く。画面の大きさを変えないので、スマホでも重くならない
  const size = 192;
  const target = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, eye);
  const pixels = new Uint8Array(size * size * 4);
  renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
  renderer.setRenderTarget(null);
  renderer.setClearColor(0xd6ecd8, 1);
  target.dispose();
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const image = new ImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const from = ((size - 1 - y) * size + x) * 4;   // 上下が逆に読めるので戻す
      const to = (y * size + x) * 4;
      const alpha = pixels[from + 3];
      for (let k = 0; k < 3; k += 1) image.data[to + k] = alpha ? 255 * (Math.min(1, pixels[from + k] / alpha) ** (1 / 2.2)) : 0;
      image.data[to + 3] = alpha;
    }
  }
  canvas.getContext('2d').putImageData(image, 0, 0);
  thumbs[key] = canvas.toDataURL('image/png');
  disposeModel(model);
  return thumbs[key];
}
renderer.setClearColor(0xd6ecd8, 1);

// ─────────────────────────────── 保存

function save() {
  if (!state) return;
  state.savedAt = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* 保存できない設定でも遊べる */ }
}
function load() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!data || ![1, 2, 3].includes(data.version)) return null;
    const upgraded = G.upgradeSave(data);
    // 記録がこわれていても始められるよう、いない野菜の番号を取りのぞく
    upgraded.party = upgraded.party.filter((i) => upgraded.roster[i]);
    if (!upgraded.party.length && upgraded.roster.length) upgraded.party = [0];
    G.rebirth(upgraded);
    return upgraded;
  } catch { return null; }
}

// 留守の間に育った分を畑に加える
function welcomeBack() {
  const ticks = G.growWhileAway(state);
  if (ticks) {
    toast(`留守の間に、畑が${ticks}回分育った`, 3500);
    if (field) refreshPlots(field, state);
  }
  updateHud();
  save();
}
document.addEventListener('visibilitychange', () => {
  if (!state) return;
  if (document.hidden) save(); else welcomeBack();
});

// ─────────────────────────────── 画面の切り替え

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
async function cover() { $('fade').classList.add('closed'); await pause(420); }
async function uncover() { await pause(60); $('fade').classList.remove('closed'); }

function updateHud() {
  const area = AREAS[areaIndex];
  $('area-name').textContent = area.endless ? `${area.name}　深さ${state.depth + 1}` : area.name;
  $('points').textContent = state.points;
  $('dew').textContent = state.dew;
  const bonus = G.streakBonus(state);
  $('streak').hidden = bonus <= 1;
  $('streak').textContent = `連戦 ×${bonus.toFixed(1)}`;
  const ripe = state.farm.plots.filter(G.isRipe).length;
  const care = state.farm.plots.filter(G.canCare).length;   // 世話ができる苗と、生まれそうな苗の数
  $('ripe-badge').hidden = !(ripe + care);
  $('ripe-badge').textContent = ripe + care;
}

const leader = () => state.roster[state.party[0]];
// 主人公の見た目が変わったかを見分ける文字列
const lookOf = (member) => [member.id, member.kind, G.stageOf(member.lv), G.lifeLeft(member) <= RULES.oldAge].join();

function placePlayer(x, z) {
  if (player) { field.scene.remove(player.model); disposeModel(player.model); }
  const member = leader();
  const stage = G.stageOf(member.lv);
  player = { model: makeVeggie(member.kind, stage, { shiny: member.shiny, old: G.lifeLeft(member) <= RULES.oldAge }), look: lookOf(member), x, z, heading: Math.PI, speed: 0 };
  field.scene.add(player.model);
}

function enterArea(index) {
  clearFoes();
  if (player) { disposeModel(player.model); player = null; }
  if (field) disposeScene(field.scene);
  areaIndex = index;
  const area = AREAS[index];
  field = buildField(area, index, environment, state);
  placePlayer(field.start.x, field.start.z);
  if (field.bossSpot) setupBossSpot();
  if (!area.safe) for (let i = 0; i < 7; i += 1) spawnFoes();
  safeUntil = clock + 2;
  spawnAt = clock + 15;
  cameraNow = null;
  updateHud();
  sound.playMusic(area.safe ? 'village' : 'field');
}

function setupBossSpot() {
  const { x, z } = field.bossSpot;
  const area = AREAS[areaIndex];
  if (field.boss) { field.scene.remove(field.boss); disposeModel(field.boss); field.boss = null; }
  field.things = field.things.filter((thing) => thing.action !== 'boss' && thing.tag !== 'exit');
  if (state.cleared >= areaIndex) {
    const gate = makeGate(area.colors.leaf);
    gate.position.set(x, field.height(x, z), z);
    field.scene.add(gate);
    field.things.push({ x, z, r: 2.6, label: '先へ進む', action: 'travel', tag: 'exit' });
  } else {
    field.boss = makeFoe(FOES[area.boss]);
    field.boss.position.set(x, field.height(x, z), z);
    field.scene.add(field.boss);
    field.things.push({ x, z, r: 4.2, label: `${FOES[area.boss].name}に挑む`, action: 'boss' });
  }
}

// ─────────────────────────────── 野外の敵

function clearFoes() {
  for (const foe of foes) { foe.model.removeFromParent(); disposeModel(foe.model); foe.tag.remove(); }
  foes = [];
}

function spawnFoes() {
  const long = field.halfLength;
  let x; let z;
  for (let i = 0; i < 20; i += 1) {
    x = (Math.random() - 0.5) * 2 * (field.halfWidth - 2);
    z = -long + 9 + Math.random() * (long * 2 - 20);
    if (Math.hypot(x - player.x, z - player.z) > 9 && !field.blocks.some((block) => Math.hypot(block.x - x, block.z - z) < block.r + 1)) break;
  }
  const group = G.rollGroup(state, areaIndex, Math.min(1, Math.max(0, (long - 9 - z) / (long * 2 - 20))));
  const { kind, lv, wild } = group[0];
  const model = wild ? makeVeggie(kind, 0, { wild: true }) : makeFoe(FOES[kind]);
  const strongest = Math.max(...state.party.map((i) => state.roster[i].lv));
  const tag = el('span', { class: wild ? 'wild' : lv >= strongest + 4 ? 'danger' : '' }, wild ? `野良の${VEGGIES[kind].name} Lv${lv}` : `Lv${lv}${group.length > 1 ? ` ×${group.length}` : ''}`);
  $('tags').append(tag);
  field.scene.add(model);
  foes.push({ group, model, tag, wild, x, z, heading: Math.random() * 6, turnAt: 0, speed: 0 });
}

function moveFoes(dt) {
  for (const foe of foes) {
    const dx = player.x - foe.x;
    const dz = player.z - foe.z;
    const distance = Math.hypot(dx, dz);
    const chasing = distance < 5.5 && !foe.wild && clock > safeUntil;
    if (chasing) foe.heading = Math.atan2(dx, dz);
    else if (clock > foe.turnAt) {
      foe.heading = Math.random() * Math.PI * 2;
      foe.pace = Math.random() < 0.4 ? 0 : 1.1;
      foe.turnAt = clock + 1.5 + Math.random() * 2.5;
    }
    foe.speed = chasing ? 3.4 : foe.pace;
    const next = blocked(foe.x + Math.sin(foe.heading) * foe.speed * dt, foe.z + Math.cos(foe.heading) * foe.speed * dt, 0.5);
    foe.x = next.x;
    foe.z = Math.min(field.halfLength - 7, Math.max(-field.halfLength + 8, next.z));
    foe.model.position.set(foe.x, field.height(foe.x, foe.z), foe.z);
    foe.model.rotation.y = turnTo(foe.model.rotation.y, foe.heading, dt * 7);
    foe.model.visible = distance < 45;
    animate(foe.model, clock, Math.min(1, foe.speed / 3));
    placeTag(foe, distance);
    if (distance < 1.25 && clock > safeUntil && !busy) { startBattle(foe.group, { foe }); return; }
  }
  // 村には敵が出ない
  if (!AREAS[areaIndex].safe && clock > spawnAt && foes.length < 8) { spawnFoes(); spawnAt = clock + 12; }
}

const screen = new THREE.Vector3();
function placeTag(foe, distance) {
  screen.set(foe.x, foe.model.position.y + foe.model.userData.height + 0.35, foe.z).project(camera);
  const show = distance < 15 && screen.z < 1 && !busy;
  foe.tag.hidden = !show;
  if (show) foe.tag.style.transform = `translate(${(screen.x * 0.5 + 0.5) * innerWidth}px, ${(-screen.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
}

// ─────────────────────────────── 移動

// 円の障害物と、歩ける範囲の端で止める
function blocked(x, z, r) {
  for (const block of field.blocks) {
    const dx = x - block.x;
    const dz = z - block.z;
    const d = Math.hypot(dx, dz) || 0.001;
    const min = block.r + r;
    if (d < min) { x = block.x + (dx / d) * min; z = block.z + (dz / d) * min; }
  }
  return { x: Math.max(-field.halfWidth, Math.min(field.halfWidth, x)), z: Math.max(-field.halfLength, Math.min(field.halfLength, z)) };
}

function turnTo(from, to, amount) {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + gap * Math.min(1, amount);
}

const stick = { id: null, x: 0, y: 0, dx: 0, dy: 0 };
const keys = new Set();
const stage = $('stage');
stage.addEventListener('pointerdown', (event) => {
  sound.wake();
  if (battleView) { battleView.tapStage(event.clientX, event.clientY); return; }
  if (busy || stick.id !== null) return;
  Object.assign(stick, { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0 });
  stage.setPointerCapture(event.pointerId);
  $('stick').hidden = false;
  $('stick').style.left = `${stick.x}px`;
  $('stick').style.top = `${stick.y}px`;
  $('stick').firstElementChild.style.transform = '';
  $('hint').hidden = true;
});
stage.addEventListener('pointermove', (event) => {
  if (event.pointerId !== stick.id) return;
  const dx = event.clientX - stick.x;
  const dy = event.clientY - stick.y;
  const d = Math.hypot(dx, dy) || 1;
  const reach = Math.min(d, 50);
  stick.dx = (dx / d) * (reach < 7 ? 0 : reach / 50);
  stick.dy = (dy / d) * (reach < 7 ? 0 : reach / 50);
  $('stick').firstElementChild.style.transform = `translate(${(dx / d) * reach}px, ${(dy / d) * reach}px)`;
});
function releaseStick(event) {
  if (event && event.pointerId !== stick.id) return;
  Object.assign(stick, { id: null, dx: 0, dy: 0 });
  $('stick').hidden = true;
}
stage.addEventListener('pointerup', releaseStick);
stage.addEventListener('pointercancel', releaseStick);
addEventListener('blur', () => keys.clear());
addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
addEventListener('keydown', (event) => {
  keys.add(event.key.toLowerCase());
  if ((event.key === 'Enter' || event.key === ' ') && !busy && !$('btn-action').hidden && event.target === document.body) $('btn-action').click();
});

function movePlayer(dt) {
  const held = (...names) => names.some((name) => keys.has(name));
  let mx = stick.dx + (held('arrowright', 'd') ? 1 : 0) - (held('arrowleft', 'a') ? 1 : 0);
  let mz = stick.dy + (held('arrowdown', 's') ? 1 : 0) - (held('arrowup', 'w') ? 1 : 0);
  if (busy) { mx = 0; mz = 0; }
  const power = Math.min(1, Math.hypot(mx, mz));
  if (power > 0.05) {
    player.heading = Math.atan2(mx, mz);
    const step = PLAYER_SPEED * power * dt;
    const next = blocked(player.x + Math.sin(player.heading) * step, player.z + Math.cos(player.heading) * step, 0.45);
    player.x = next.x;
    player.z = next.z;
  }
  player.speed += (power - player.speed) * Math.min(1, dt * 12);
  player.model.position.set(player.x, field.height(player.x, player.z), player.z);
  player.model.rotation.y = turnTo(player.model.rotation.y, player.heading, dt * 12);
  animate(player.model, clock, player.speed);
}

let cameraNow = null;
function moveCamera(dt) {
  const portrait = camera.aspect < 1;
  const y = player.model.position.y;
  const back = portrait ? 11.5 : 10.5;
  const goal = { x: player.x * 0.94, y: y + (portrait ? 6.6 : 5), z: player.z + back };
  if (!cameraNow) cameraNow = { ...goal, ly: y };
  const follow = 1 - Math.exp(-dt * 6);
  for (const axis of ['x', 'y', 'z']) cameraNow[axis] += (goal[axis] - cameraNow[axis]) * follow;
  cameraNow.ly += (y - cameraNow.ly) * follow;
  camera.position.set(cameraNow.x, cameraNow.y, cameraNow.z);
  camera.lookAt(cameraNow.x, cameraNow.ly + 1.5, cameraNow.z - back - 1.6);
  camera.updateMatrixWorld();
  aimSun(field.sun, player.x, player.z - 1);
  // 主人公の手前の木を透かす
  screen.set(player.x, y + 0.8, player.z);
  const depth = -screen.clone().applyMatrix4(camera.matrixWorldInverse).z;
  screen.project(camera);
  focus.value.set((screen.x * 0.5 + 0.5) * innerWidth * pixelRatio, (screen.y * 0.5 + 0.5) * innerHeight * pixelRatio, depth);
  focusSize.value = innerHeight * pixelRatio * 0.17;
}

// ─────────────────────────────── 近くのものを調べる

let nearThing = null;
function lookAround() {
  let best = null;
  if (!busy) {
    for (const thing of field.things) if (Math.hypot(thing.x - player.x, thing.z - player.z) < thing.r) best = thing;
    for (const chest of field.chests) if (Math.hypot(chest.x - player.x, chest.z - player.z) < 1.4) { openChest(chest); break; }
  }
  if (best !== nearThing) {
    nearThing = best;
    $('btn-action').hidden = !best;
    if (best) $('btn-action').textContent = best.label;
  }
}
$('btn-action').addEventListener('click', () => { sound.wake(); if (nearThing && !busy) act(nearThing.action); });

function openChest(chest) {
  field.chests.splice(field.chests.indexOf(chest), 1);
  chest.object.removeFromParent();
  state.chests.push(chest.id);
  const amount = 25 * areaIndex ** 2 + 15;
  state.points += amount;
  state.dew += 1;
  sound.cue('level');
  toast(`宝箱をあけた！\n養分 +${amount}　朝露 +1`);
  updateHud();
  save();
}

// 会話や画面を開いている間は歩けないようにする
async function during(work) {
  if (busy) return;
  busy = true;
  releaseStick();
  lookAround();
  try { await work(); } catch (error) {
    // 思わぬ失敗でも、操作できない画面のまま残さない
    console.error(error);
    $('sheet').hidden = true;
    if (!battleView) $('hud').hidden = false;
    toast('うまく動かなかったので、元の画面に戻しました');
  } finally { busy = false; }
}

const act = (action) => during(async () => {
  if (action === 'farm') await openMenu('farm');
  else if (action === 'talk') await talk();
  else if (action === 'rest') {
    await cover();
    G.goHome(state);
    save();
    updateHud();
    sound.cue('heal');
    await uncover();
    toast('ぐっすり眠って、みんな元気になった');
  } else if (action === 'travel') await travel();
  else if (action === 'boss') {
    const area = AREAS[areaIndex];
    const go = await ask({
      title: `${FOES[area.boss].name}（Lv${area.bossLv}）`,
      body: 'この場所の主だ。戦いが始まると逃げられない。\n傷んだ野菜は、もう戻らない。',
      choices: [{ label: '挑む', value: true, style: 'btn--grow' }, { label: 'まだやめておく', value: false }],
    });
    if (go) await fight([{ kind: area.boss, lv: area.bossLv }], { boss: true });
  }
});

async function talk() {
  const name = G.nameOf(leader());
  const lines = [
    `よう、${name}。戦いで得た「養分」の使い道は2つある。\n野菜に使えば、その場でレベルが上がる。だが、その野菜が傷めばそれまでだ。`,
    '野菜の命は、およそ36戦。枯れどきになる前に、畑で次の代を育てておけ。育つまでに10勝かかるからな。',
    '6戦をこえた野菜は、親になれる。子は、親の素質と性質を受けつぎ、わざも1つずつもらえる。強い親どうしを、かけあわせるんだ。',
    '親子やきょうだいをかけあわせると、血が濃くなって素質が伸びにくい。奥の土地の野良は素質が高いぞ。仲間にして、新しい血を入れろ。',
    '畑の苗は、2勝ごとに世話ができる。様子をよく見て、ほしがる世話をしてやれば、素質がぐんと伸びる。',
    '体力が0になった野菜は、傷んで二度と戻らん。だが、畑にかえせば養分なしで種をまける。どんな終わりも、次の代の始まりだ。',
    '虫の主を倒すたびに、行ける場所がふえる。最初のうちは野菜に、余裕が出たら畑に。わしなら、そうする。',
    '敵が赤く光ったら、大技をためている合図だ。弱点をつけば崩せる。主は2回つかねばならん。できなければ「まもる」。受けるダメージが大きく減る。',
    '村に帰らず勝ち続けると、もらえる養分がふえていく。だが、傷んだ体で欲ばりすぎるなよ。引きぎわを決めるのも、強さのうちだ。',
    '属性を覚えておけ。日は水に強く、水は土に強く、土は日に強い。',
    '野良の野菜は、弱らせてからさそうと仲間になりやすい。仲間にした種類は、畑でも育てられるようになる。',
    state.cleared >= 4 ? 'クロバネを追い払ったおまえさんには、「底なしの畑」が待っておる。勝つたびに深くなる、終わりのない畑だ。' : 'わしも昔は、カラスどもに恐れられたもんだが……。丘のクロバネだけは、わしを見て笑いおる。',
  ];
  const index = state.talk || 0;
  state.talk = (index + 1) % lines.length;
  await ask({ title: 'かかし', body: lines[index], choices: [{ label: 'なるほど', value: true }] });
}

async function travel() {
  const list = AREAS.map((area, index) => ({ area, index })).filter(({ area, index }) => index !== areaIndex && (area.endless ? state.cleared >= 4 : index <= state.cleared + 1));
  const picked = await ask({
    title: 'どこへ行く？', body: '',
    choices: [
      ...list.map(({ area, index }) => ({
        label: area.name, value: index, style: index === state.cleared + 1 ? 'btn--grow' : '',
        note: area.safe ? `ひとやすみして、元気を取り戻せる${state.streak ? '（連戦ボーナスは終わる）' : ''}` : `敵 Lv${G.areaLevels(state, index).join('〜')}`,
      })),
      { label: 'やめる', value: -1 },
    ],
  });
  if (picked < 0) return;
  await cover();
  if (AREAS[picked].safe) G.goHome(state);
  enterArea(picked);
  save();
  await uncover();
  if (AREAS[picked].intro) toast(AREAS[picked].intro, 3000);
  if (AREAS[picked].safe) toast('村に帰った。みんな元気になった');
}

async function openMenu(tab) {
  $('hud').hidden = true;
  await openSheet(tab);
  $('hud').hidden = false;
  const member = leader();
  if (player.look !== lookOf(member)) {
    const { heading } = player;
    placePlayer(player.x, player.z);
    player.heading = heading;
    player.model.rotation.y = heading;
  }
  refreshPlots(field, state);
  updateHud();
  save();
}
$('btn-team').addEventListener('click', () => during(() => openMenu('team')));
$('btn-farm').addEventListener('click', () => during(() => openMenu('farm')));
$('btn-sound').addEventListener('click', () => { sound.setOn(!sound.isOn()); showSound(); });
function showSound() {
  $('btn-sound').textContent = sound.isOn() ? '音 入' : '音 切';
  $('btn-sound').setAttribute('aria-pressed', String(sound.isOn()));
}

// ─────────────────────────────── 戦闘

function startBattle(group, { foe }) {
  during(async () => {
    foes.splice(foes.indexOf(foe), 1);
    await fight(group, {});
    foe.model.removeFromParent();
    disposeModel(foe.model);
    foe.tag.remove();
  });
}

async function fight(group, { boss = false }) {
  $('hint').hidden = true;
  sound.cue('encounter');
  sound.playMusic(boss ? 'boss' : 'battle');
  await cover();
  $('hud').hidden = true;
  $('tags').hidden = true;
  battleView = new BattleView({ state, group, areaIndex, boss, environment, camera });
  resize();
  await uncover();
  const view = battleView;
  const report = await view.run();
  const reborn = G.rebirth(state);   // だれもいなくなっても、必ず次の1体が育つ
  save();

  let next = null;
  for (const one of report.gone) await farewell(one);
  if (report.result === 'lose') {
    await ask({ title: '村へ', body: `${reborn ? '戦える野菜は、もういない。' : '旅の一行は、みな倒れた。'}\n土の力と養分は、そのまま残っている。`, choices: [{ label: '村へ帰る', value: true }] });
  }
  if (reborn) {
    const { parent, member } = reborn;
    await ask({
      title: '次の代へ', body: `${parent ? `かかしは、${parent.name}を畑にかえした。\n` : ''}幾日もすぎて、土の中から声がした。`,
      choices: [{ label: '耳をすます', value: true }],
    });
    await introduce(member);
  }
  if (report.result === 'win') next = await resultDialog(state, report);
  // 勝ったあとの育成は、戦いの場面を背にして行う
  if (next) { await openSheet(next); save(); }
  await cover();
  view.dispose();
  battleView = null;
  resize();
  $('hud').hidden = false;
  $('tags').hidden = false;
  if (report.result === 'lose') { G.goHome(state); enterArea(0); }
  else {
    const { x, z, heading } = player;
    placePlayer(x, z);
    player.heading = heading;
    player.model.rotation.y = heading;
    if (boss) setupBossSpot();
    sound.playMusic('field');
  }
  safeUntil = clock + 2.5;
  updateHud();
  save();
  await uncover();
  if (boss && report.result === 'win') await afterBoss();
}

async function afterBoss() {
  if (areaIndex === 4) {
    await ask({
      title: '丘に朝が来た', body: `クロバネは、夜といっしょに飛び去っていった。\n${state.battles}回の戦いと、${state.farm.plots.length}区画の畑。${Math.max(...state.tree.map((one) => one.gen))}代、${state.tree.length}体の野菜がつないだ旅だった。土にかえった${state.tree.filter((one) => one.end).length}体が、ここまで連れてきてくれた。\n\nはじまりの畑では、もう次の芽が出ている。`,
      choices: [{ label: 'おしまい。そして、つづく', value: true, style: 'btn--farm' }],
    });
    toast('「底なしの畑」へ行けるようになった', 3500);
  } else toast(`${AREAS[areaIndex + 1].name}へ行けるようになった`, 3500);
}

// ─────────────────────────────── はじめの画面

setupSheet({ get state() { return state; }, thumb, changed: () => {} });

let parade = [];
function showTitle() {
  // 背景に村を出し、野菜たちを並べておく
  state = G.newGame('tomato');
  field = buildField(AREAS[0], 0, environment, state);
  ['carrot', 'tomato', 'eggplant'].forEach((kind, i) => {
    const model = makeVeggie(kind);
    model.position.set((i - 1) * 1.5, field.height((i - 1) * 1.5, 4), i === 1 ? 4.4 : 3.9);
    model.rotation.y = (1 - i) * 0.3;
    field.scene.add(model);
    parade.push(model);
  });
  state = null;
  const saved = load();
  if (saved) {
    const top = saved.roster[saved.party[0]];
    $('title-body').replaceChildren(
      el('button', { type: 'button', class: 'btn btn--grow', onclick: () => begin(saved) }, 'つづきから', el('small', {}, `${top.name}（${VEGGIES[top.kind].name} ${top.gen}代目）Lv${top.lv}・${saved.battles}勝`)),
      el('button', { type: 'button', class: 'btn', onclick: async () => {
        const ok = await ask({ title: 'はじめから遊ぶ？', body: '新しい野菜を選ぶと、いまの記録は消えます。', choices: [{ label: 'はじめから', value: true }, { label: 'やめる', value: false, style: 'btn--grow' }] });
        if (ok) showStarters();
      } }, 'はじめから'));
    if (sessionStorage.getItem('hatake-resume')) {
      sessionStorage.removeItem('hatake-resume');
      pixelRatio = 1;   // 止まったあとは、軽い設定で始める
      resize();
      begin(saved);
    }
  } else showStarters();
}

function showStarters() {
  let picked = 'tomato';
  const line = el('p', { class: 'note' });
  const start = el('button', { type: 'button', class: 'btn btn--grow', onclick: () => begin(G.newGame(picked), true) });
  const buttons = STARTERS.map((kind) => el('button', { type: 'button', onclick: () => choose(kind) },
    el('img', { src: thumb(kind), alt: '' }), elemMark(VEGGIES[kind].elem), ` ${VEGGIES[kind].name}`));
  function choose(kind) {
    picked = kind;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(STARTERS[i] === kind)));
    const { elem, name } = VEGGIES[kind];
    line.textContent = `${ELEMENTS[elem].name}の野菜。${VEGGIES[kind].line}`;
    start.textContent = `${name}と旅に出る`;
  }
  choose(picked);
  $('title-body').replaceChildren(el('p', {}, el('b', {}, '主人公の野菜を選ぶ')), el('div', { class: 'starters' }, ...buttons), line, start);
}

let started = false;     // 続けて押されても、始めるのは1回だけ
async function begin(data, fresh = false) {
  if (started) return;
  started = true;
  sound.wake();
  await cover();
  state = data;
  parade.forEach(disposeModel);
  parade = [];
  $('title').hidden = true;
  $('hud').hidden = false;
  enterArea(0);
  if (!fresh) welcomeBack();
  save();
  await uncover();
  if (fresh) {
    await ask({
      title: 'はじまりの畑',
      body: `虫やカラスに荒らされた畑を取り戻すため、${VEGGIES[data.starter].name}は旅に出ることにした。\n\n戦いで得た「養分」は、野菜に使えばすぐ強くなり、畑に使えば次の代が育つ。\n野菜には寿命がある。素質とわざを子につなぎ、代を重ねて、最後の主クロバネを目指そう。`,
      choices: [{ label: '出発する', value: true, style: 'btn--grow' }],
    });
    $('hint').textContent = matchMedia('(pointer: coarse)').matches ? '画面をなぞって歩く。奥の門から旅へ' : 'ドラッグか矢印キーで歩く。奥の門から旅へ';
    $('hint').hidden = false;
  }
  busy = false;
}

// ─────────────────────────────── くり返し

// 1コマ分、場面を進める
let failed = false;
function step(dt) {
  if (battleView) { battleView.update(dt); return; }
  if (!field) return;
  if (player && state) {
    movePlayer(dt);
    moveCamera(dt);
    moveFoes(dt);
    lookAround();
    if (field.boss) {
      animate(field.boss, clock);
      field.boss.rotation.y = Math.atan2(player.x - field.boss.position.x, player.z - field.boss.position.z);
    }
  } else {
    parade.forEach((model) => animate(model, clock));
    const narrow = camera.aspect < 1;
    camera.position.set(Math.sin(clock * 0.15) * 0.8, narrow ? 2.6 : 2.2, narrow ? 13.5 : 11);
    camera.lookAt(0, narrow ? 0.2 : 0.9, 4);
  }
}

let last = performance.now();
let slow = 0;
let frames = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const real = (now - last) / 1000;
  last = now;
  const dt = Math.min(0.05, real);
  // 「野菜」「畑」の画面を開いている間は、うしろの3Dを描かない（スマホの負担を減らす）
  if (sheetOpen()) return;
  clock += dt;
  windTime.value = clock;

  // 動きの計算で思わぬ失敗があっても、絵は描き続ける（画面が止まったままにならないように）
  try { step(dt); } catch (error) {
    if (!failed) console.error(error);
    failed = true;
  }
  if (battleView) renderer.render(battleView.scene, camera);
  else if (field) renderer.render(field.scene, camera);

  // 重い端末では、絵の細かさを自動で下げる
  if (real < 2 && !document.hidden) { slow += real > 0.027 ? 1 : 0; frames += 1; }
  if (frames >= 45) {
    if (slow > 25 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.35); resize(); }
    frames = 0;
    slow = 0;
  }
}

resize();
showSound();
showTitle();
requestAnimationFrame(loop);
$('fade').classList.remove('closed');

// 動作確認用：アドレスの最後に #test を付けたときだけ、中の状態に外から触れられるようにする
if (location.hash === '#test') {
  window.hatake = {
    get state() { return state; }, get field() { return field; }, get player() { return player; }, get battle() { return battleView; }, get busy() { return busy; }, renderer, camera,
    go: (index) => enterArea(index), fight: (group, options = {}) => during(() => fight(group, options)), hud: updateHud,
  };
}
