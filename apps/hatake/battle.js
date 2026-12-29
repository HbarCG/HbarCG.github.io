// 畑の勇者：戦闘の場面。計算は engine.js に任せ、ここでは見せ方と操作だけを受け持つ。
import * as THREE from './three.module.min.js';
import * as G from './engine.js';
import { SKILLS, FOES, AREAS, VEGGIES, RULES } from './data.js';
import { makeVeggie, makeFoe, animate, flash, disposeModel } from './models.js';
import { buildArena, disposeScene } from './world.js';
import { Particles, Rings, ELEMENT_LOOK } from './effects.js';
import { $, el, elemMark, bar, ask } from './ui.js';
import { cue } from './audio.js';

const ease = (t) => t * t * (3 - 2 * t);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const point = new THREE.Vector3();

export class BattleView {
  constructor({ state, group, areaIndex, boss, environment, camera }) {
    this.battle = G.createBattle(state, group, { boss, areaIndex });
    this.state = state;
    this.camera = camera;
    this.environment = environment;
    this.boss = boss;
    const arena = buildArena(AREAS[areaIndex], environment);
    this.scene = arena.scene;
    this.particles = new Particles(this.scene);
    this.rings = new Rings(this.scene);
    this.models = new Map();
    this.tweens = [];
    this.time = 0;
    this.shake = 0;
    this.auto = false;
    this.warned = new Set();   // 「危ない」と知らせた味方
    this.targets = null;
    this.eye = new THREE.Vector3(6, 3, 14);
    this.look = new THREE.Vector3(0, 1, 0);
    this.shot = null;
    this.answer = null;
    for (const side of ['ally', 'foe']) {
      const units = this.battle.units.filter((unit) => unit.side === side);
      units.forEach((unit, i) => {
        const model = side === 'ally' ? makeVeggie(unit.kind, G.stageOf(unit.lv), { shiny: unit.shiny, old: G.lifeLeft(state.roster[unit.rosterIndex]) <= RULES.oldAge })
          : unit.wild ? makeVeggie(unit.kind, 0, { wild: true }) : makeFoe(FOES[unit.kind]);
        const gap = side === 'ally' ? 1.6 : 1.95;
        const middle = (units.length - 1) / 2;
        const home = new THREE.Vector3((i - middle) * gap, 0, side === 'ally' ? 2.8 - Math.abs(i - middle) * 0.35 : -3.2 - Math.abs(i - middle) * 0.5);
        // 味方は、背中だけでなく顔も見えるよう斜めに構える
        const facing = side === 'ally' ? Math.PI * 0.74 : unit.wild ? 0.15 : 0.45;
        model.position.copy(home);
        model.rotation.y = facing;
        this.scene.add(model);
        this.models.set(unit, { model, home, facing, down: false });
      });
    }
    this.buildPanel();
  }

  // ─────────────────────────────── 毎コマの更新

  // 画面の縦横比に合わせ、全員が入る距離までカメラを引く
  homeShot() {
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * Math.min(1.5, this.camera.aspect);
    const allies = this.battle.units.filter((unit) => unit.side === 'ally').length;
    const width = 1.15 + Math.max(1, allies - 1) * 0.8;
    const distance = Math.max(this.boss ? 9 : 7.6, width / half);
    const drift = Math.sin(this.time * 0.25) * 0.5;
    return { eye: [1.3 + drift, 2.4 + distance * 0.36, 2.3 + distance * 0.95], look: [0, this.boss ? 1.1 : 0.6, -0.5] };
  }

  update(dt) {
    const step = dt * (this.auto ? 1.7 : 1);
    this.time += dt;
    for (const tween of [...this.tweens]) {
      tween.age += step;
      const t = Math.min(1, tween.age / tween.length);
      tween.run(t);
      if (t >= 1) {
        this.tweens.splice(this.tweens.indexOf(tween), 1);
        tween.done();
      }
    }
    for (const [unit, { model, down }] of this.models) {
      if (down) continue;
      animate(model, this.time);
      if (unit.charge) flash(model, 0.4 + Math.sin(this.time * 9) * 0.25, '#ff3a10');   // 大技をためている敵は赤く光る
    }
    this.particles.update(step);
    this.rings.update(step);

    const shot = this.shot || this.homeShot();
    const follow = 1 - Math.exp(-step * 4);
    this.eye.lerp(point.set(...shot.eye), follow);
    this.look.lerp(point.set(...shot.look), follow);
    this.camera.position.copy(this.eye);
    if (this.shake > 0 && !calm) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - step * 1.2);
    }
    this.camera.lookAt(this.look);
    this.camera.updateMatrixWorld();
    this.placeTags();
  }

  tween(seconds, run) {
    return new Promise((done) => this.tweens.push({ length: seconds, age: 0, run, done }));
  }

  wait(seconds) { return this.tween(seconds, () => {}); }

  // 3Dの位置を画面の位置にする
  toScreen(position) {
    point.copy(position).project(this.camera);
    return { x: (point.x * 0.5 + 0.5) * innerWidth, y: (-point.y * 0.5 + 0.5) * innerHeight };
  }

  headOf(unit, up = 0) {
    const { model } = this.models.get(unit);
    return new THREE.Vector3(model.position.x, model.position.y + model.userData.height + up, model.position.z);
  }

  chestOf(unit) {
    const { model } = this.models.get(unit);
    return new THREE.Vector3(model.position.x, model.position.y + model.userData.height * 0.5, model.position.z);
  }

  // ─────────────────────────────── 画面の部品

  buildPanel() {
    this.foeTags = new Map();
    $('foe-tags').replaceChildren();
    for (const unit of this.battle.units.filter((one) => one.side === 'foe')) {
      const tag = el('button', { type: 'button', class: `foe-tag ${unit.boss ? 'boss' : ''}`, tabindex: '-1', onclick: () => this.choose(unit) });
      $('foe-tags').append(tag);
      this.foeTags.set(unit, tag);
    }
    this.message('');
    $('commands').replaceChildren();
    this.refresh();
    $('battle').hidden = false;
  }

  refresh(actor = this.actor) {
    for (const [unit, tag] of this.foeTags) {
      tag.replaceChildren(
        el('span', { class: 'name' }, el('span', {}, unit.label || unit.name), elemMark(unit.elem)),
        el('span', {}, `Lv${unit.lv}`), bar(unit.hp, unit.maxHp));
      tag.hidden = unit.hp <= 0;
      const skill = this.targets && this.targets.skill;
      const picking = Boolean(this.targets) && this.targets.list.includes(unit);
      tag.classList.toggle('pick', picking);
      tag.tabIndex = picking ? 0 : -1;
      if (unit.charge) tag.append(el('span', { class: 'note charge' }, unit.charge.skill === 'ravage' ? '⚠ 大技 → 全員' : `⚠ 大技 → ${unit.charge.target.name}`));
      if (picking && this.targets.recruit) tag.append(el('span', { class: 'note' }, `仲間になる見込み ${Math.round(G.recruitChance(unit) * 100)}％`));
      else if (picking && skill && skill.elem) {
        const match = G.affinity(skill.elem, unit);
        if (match > 1) tag.append(el('span', { class: 'note' }, !unit.charge ? '弱点！' : unit.charge.hits > 1 ? `弱点！ あと${unit.charge.hits}回で崩せる` : '弱点！ 大技を崩せる'));
        if (match < 1) tag.append(el('span', { class: 'note bad' }, '効きにくい'));
      }
    }
    $('ally-cards').replaceChildren(...this.battle.units.filter((unit) => unit.side === 'ally').map((unit) => {
      const picking = this.targets && this.targets.list.includes(unit);
      return el('button', {
        type: 'button', tabindex: picking ? '0' : '-1',
        class: `ally-card ${unit === actor ? 'turn' : ''} ${unit.hp <= 0 ? 'down' : ''} ${picking ? 'pick' : ''}`,
        onclick: () => this.choose(unit),
      },
      el('span', { class: 'name' }, unit.name),
      el('span', { class: 'value' }, `体力 ${unit.hp}`, unit.buffs.atk && el('span', { class: 'up' }, ' 攻↑'), unit.buffs.def && el('span', { class: 'up' }, ' 守↑')),
      bar(unit.hp, unit.maxHp), bar(unit.mp, unit.maxMp, 'mp'));
    }));
  }

  placeTags() {
    const boxes = [];
    for (const [unit, tag] of this.foeTags) {
      // カメラが寄っている間は、札がじゃまになるので消す
      tag.style.visibility = this.shot ? 'hidden' : '';
      if (tag.hidden) continue;
      const { x, y } = this.toScreen(this.headOf(unit, 0.15));
      const width = unit.boss ? 176 : 116;
      const height = tag.offsetHeight;
      const left = Math.max(6, Math.min(innerWidth - width - 6, x - width / 2));
      let top = Math.max(8, y - height);
      // 札どうしが重なるときは上へずらす
      for (const other of boxes) if (Math.abs(other.left - left) < width + 4 && Math.abs(other.top - top) < height + 4) top = other.top - height - 6;
      if (top < 8) top = 8 + boxes.length * (height + 6);
      boxes.push({ left, top });
      tag.style.transform = `translate(${left}px, ${top}px)`;
    }
  }

  message(text) { $('battle-message').textContent = text; }

  number(unit, text, kind = '') {
    const { x, y } = this.toScreen(this.chestOf(unit));
    const node = el('span', { class: kind }, String(text));
    $('numbers').append(node);
    const wobble = (Math.random() - 0.5) * 40;
    node.animate([
      { transform: `translate(${x + wobble}px, ${y}px) translate(-50%, -50%) scale(.4)`, opacity: 0 },
      { transform: `translate(${x + wobble}px, ${y - 46}px) translate(-50%, -50%) scale(1.25)`, opacity: 1, offset: 0.22 },
      { transform: `translate(${x + wobble}px, ${y - 40}px) translate(-50%, -50%) scale(1)`, opacity: 1, offset: 0.7 },
      { transform: `translate(${x + wobble}px, ${y - 72}px) translate(-50%, -50%) scale(1)`, opacity: 0 },
    ], { duration: 950, easing: 'ease-out' }).onfinish = () => node.remove();
  }

  // ─────────────────────────────── 操作

  choose(unit) {
    if (this.targets && this.targets.list.includes(unit) && this.answer) this.answer(unit);
  }

  // 3Dの敵を直接さわって選ぶ
  tapStage(x, y) {
    if (!this.targets) return;
    const near = this.targets.list.map((unit) => ({ unit, at: this.toScreen(this.chestOf(unit)) }))
      .map(({ unit, at }) => ({ unit, d: Math.hypot(at.x - x, at.y - y) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 90) this.choose(near.unit);
  }

  menu(buttons, className = '') {
    return new Promise((resolve) => {
      this.answer = (value) => { cue('tap'); this.answer = null; $('commands').replaceChildren(); resolve(value); };
      $('commands').className = className;
      $('commands').replaceChildren(...buttons.map((button) => el('button', {
        type: 'button', class: button.style || '', disabled: button.disabled, onclick: () => { if (this.answer) this.answer(button.value); },
      }, button.mark || null, button.label, button.note && el('small', {}, button.note))));
    });
  }

  async pickTarget(list, options = {}) {
    if (list.length === 1 && !options.always) return list[0];
    this.targets = { list, ...options };
    this.message(options.text || 'だれに？');
    this.refresh();
    const picked = await this.menu([{ label: 'もどる', value: 'back', style: 'wide' }]);
    this.targets = null;
    this.refresh();
    return picked === 'back' ? null : picked;
  }

  // 味方の行動を人に選んでもらう
  async command(unit) {
    const foes = () => G.alive(this.battle, 'foe');
    // 傷んだら戻らないので、おまかせの途中でも、弱った味方がいれば一度止めて知らせる
    const danger = G.alive(this.battle, 'ally').find((one) => one.hp < one.maxHp * 0.3 && !this.warned.has(one));
    if (danger) {
      this.warned.add(danger);
      if (this.auto) {
        this.setAuto(false);
        this.message(`${danger.name}が危ない！ おまかせを止めた`);
        await this.wait(1.2);
      }
    }
    for (;;) {
      if (this.auto) return G.autoAction(this.battle, unit);
      const aimed = foes().some((foe) => foe.charge && (foe.charge.skill === 'ravage' || foe.charge.target === unit));
      this.message(aimed ? `${unit.name}が大技にねらわれている！` : `${unit.name}はどうする？`);
      const wild = foes().filter((foe) => foe.wild);
      const picked = await this.menu([
        { label: 'こうげき', value: 'attack', style: 'main' },
        { label: 'わざ', value: 'skill', note: `水気 ${unit.mp}/${unit.maxMp}` },
        { label: 'まもる', value: 'guard', style: aimed ? 'warn' : '', note: aimed ? '大技を大きく減らす' : '水気が少し戻る' },
        ...(wild.length ? [{ label: 'さそう', value: 'recruit', style: 'join wide', note: '弱らせてから' }] : []),
        { label: '朝露', value: 'dew', note: `のこり ${this.state.dew}`, disabled: this.state.dew <= 0 },
        { label: 'おまかせ', value: 'auto', note: '危なくなるまで' },
        { label: 'にげる', value: 'flee', disabled: this.boss },
      ]);
      if (picked === 'attack') {
        const target = await this.pickTarget(foes(), { text: 'どれを攻撃する？' });
        if (target) return { type: 'skill', skill: 'attack', target };
      } else if (picked === 'skill') {
        const action = await this.chooseSkill(unit);
        if (action) return action;
      } else if (picked === 'recruit') {
        const target = await this.pickTarget(wild, { text: '仲間にさそう？（札をタップ）', recruit: true, always: true });
        if (target) return { type: 'recruit', target };
      } else if (picked === 'auto') this.setAuto(true);
      else return { type: picked };
    }
  }

  async chooseSkill(unit) {
    this.message('どのわざ？');
    const id = await this.menu([
      ...unit.skills.map((key) => ({
        label: SKILLS[key].name, value: key, disabled: G.skillCost(unit, key) > unit.mp, mark: SKILLS[key].elem && elemMark(SKILLS[key].elem),
        note: `水気${G.skillCost(unit, key)}・${SKILLS[key].desc}`,
      })),
      { label: 'もどる', value: 'back', style: 'wide' },
    ], 'skills');
    if (id === 'back') return null;
    const skill = SKILLS[id];
    if (skill.target !== 'one') return { type: 'skill', skill: id };
    if (skill.type === 'attack') {
      const target = await this.pickTarget(G.alive(this.battle, 'foe'), { skill, text: 'どれに使う？' });
      return target && { type: 'skill', skill: id, target };
    }
    const allies = this.battle.units.filter((one) => one.side === 'ally' && one.hp > 0);
    const target = await this.pickTarget(allies, { skill, text: 'だれに使う？', always: true });
    return target && { type: 'skill', skill: id, target };
  }

  setAuto(on) {
    this.auto = on;
    if (on) {
      $('commands').className = '';
      $('commands').replaceChildren(el('button', { type: 'button', class: 'wide', onclick: () => { this.setAuto(false); $('commands').replaceChildren(); } }, 'おまかせをやめる'));
    }
  }

  // ─────────────────────────────── 行動を見せる

  lieDown(unit) {
    const entry = this.models.get(unit);
    entry.down = true;
    entry.model.rotation.z = Math.PI / 2;
    entry.model.position.y = 0.45;
    for (const material of Object.values(entry.model.userData.skin)) material.color.set('#8a7048');   // 傷んだ色
  }

  async show(user, action, events) {
    const entry = this.models.get(user);
    const { model, home, facing } = entry;
    const name = user.label || user.name;
    const toward = user.side === 'ally' ? -1 : 1;

    if (action.type === 'skill') {
      const skill = SKILLS[action.skill];
      if (action.skill === 'attack') this.message(`${name}のこうげき！`);
      else {
        this.message(`${name}の「${skill.name}」！`);
        cue('skill');
        // わざの前に力をためる。カメラは使う者に寄る
        const look = skill.type === 'attack' ? ELEMENT_LOOK[skill.elem || 'none'] : ELEMENT_LOOK.heal;
        const { x, z } = model.position;
        if (!this.auto) this.shot = { eye: [x + (user.side === 'ally' ? 3 : 1.9), 1.9 + model.userData.height * 0.2, z + (user.side === 'ally' ? -4.1 : 4 + model.userData.height)], look: [x, model.userData.height * 0.5, z] };
        this.rings.add(new THREE.Vector3(x, 0.06, z), look.colors[0], { size: 1.8, life: 0.6 });
        for (let i = 0; i < 3; i += 1) this.particles.emit({ at: this.chestOf(user), colors: look.colors, count: 12, speed: 2.6, up: 0.4, gravity: 0, size: 0.15, life: 0.42, converge: true });
        await this.tween(this.auto ? 0.45 : 0.8, (t) => { model.position.y = Math.sin(t * Math.PI) * 0.35; model.rotation.y = facing + (user.side === 'ally' ? ease(t) * Math.PI * 2 : 0); });
        model.rotation.y = facing;
        this.shot = null;
        if (!this.auto) await this.wait(0.12);
      }

      const hits = events.filter((event) => event.type === 'hit');
      if (hits.length && (skill.target === 'one')) {
        const target = this.models.get(hits[0].target);
        const reach = target.home.clone().add(new THREE.Vector3(0, 0, -toward * (0.9 + (target.model.userData.height + model.userData.height) * 0.2)));
        const heading = Math.atan2(reach.x - home.x, reach.z - home.z);
        await this.tween(0.26, (t) => {
          model.position.lerpVectors(home, reach, ease(t));
          model.position.y = Math.sin(t * Math.PI) * 0.7;
          model.rotation.y = heading;
        });
        this.impact(hits[0], skill);
        await this.tween(0.16, (t) => { model.rotation.x = Math.sin(t * Math.PI) * 0.5; });
        await this.tween(0.28, (t) => { model.position.lerpVectors(reach, home, ease(t)); model.position.y = Math.sin(t * Math.PI) * 0.4; });
        model.rotation.set(0, facing, 0);
      } else if (hits.length) {
        await this.tween(0.16, (t) => { model.position.z = home.z + toward * Math.sin(t * Math.PI) * 0.6; });
        model.position.copy(home);
        for (const hit of hits) {
          await this.shoot(user, hit.target, skill, skill.target === 'random' ? 0.13 : 0.16);
          this.impact(hit, skill);
        }
        await this.wait(0.2);
      }
    } else if (action.type === 'charge') {
      this.message(`${name}は大技をためている！`);
      cue('encounter');
      this.rings.add(new THREE.Vector3(home.x, 0.06, home.z), '#ff3a10', { size: 2.4, life: 0.8 });
      this.refresh();
      for (let i = 0; i < 2; i += 1) this.particles.emit({ at: this.chestOf(user), colors: ['#ff3a10', '#ffb02e'], count: 16, speed: 2.8, up: 0.3, gravity: 0, size: 0.18, life: 0.45, converge: true });
      await this.wait(0.7);
    } else if (action.type === 'hold') this.message(`${name}はまだためている…`);
    else if (action.type === 'stagger') {
      this.message(`${name}は体勢を立て直している`);
      await this.tween(0.5, (t) => { model.rotation.z = Math.sin(t * Math.PI * 4) * 0.18 * (1 - t); });
    } else if (action.type === 'guard') this.message(`${name}は身をまもっている`);
    else if (action.type === 'dew') this.message(`${name}は朝露をふりまいた`);
    else if (action.type === 'flee') this.message(events[0].ok ? 'うまく逃げきった！' : '逃げられない！');

    for (const event of events) {
      if (event.type === 'heal') {
        this.number(event.target, event.amount, 'heal');
        this.particles.emit({ at: this.chestOf(event.target), ...ELEMENT_LOOK.heal, count: 22, speed: 1.1, life: 1, spread: 0.7 });
        cue('heal');
      } else if (event.type === 'buff') {
        this.number(event.target, event.stat === 'atk' ? '攻撃アップ' : '守りアップ', 'text good');
        this.rings.add(new THREE.Vector3().copy(this.models.get(event.target).home).setY(0.06), event.stat === 'atk' ? '#ff8a3c' : '#5aa8ff', { size: 1.1, life: 0.7 });
      } else if (event.type === 'recruit') await this.showRecruit(event);
    }
    this.refresh();

    for (const event of events.filter((one) => one.type === 'hit' && one.down)) await this.showDown(event.target);
    await this.wait(0.42);
  }

  async shoot(user, target, skill, seconds) {
    const from = this.chestOf(user);
    const to = this.chestOf(target);
    const look = ELEMENT_LOOK[skill.elem || 'none'];
    await this.tween(seconds, (t) => {
      const at = from.clone().lerp(to, t);
      at.y += Math.sin(t * Math.PI) * 1.2;
      this.particles.emit({ at, colors: look.colors, count: 5, speed: 0.5, up: 0.2, gravity: 0, size: 0.32, life: 0.3 });
    });
  }

  impact(hit, skill) {
    const { target, damage, match, critical } = hit;
    const { model, home } = this.models.get(target);
    const look = ELEMENT_LOOK[skill.elem || 'none'];
    const strong = critical || match > 1 || skill.power > 2;
    this.particles.emit({ at: this.chestOf(target), colors: look.colors, count: strong ? 46 : 22, speed: strong ? 5 : 3.4, up: look.up, gravity: look.gravity, size: look.size * (strong ? 1.25 : 1), life: 0.75 });
    this.particles.emit({ at: this.chestOf(target), colors: ['#ffffff'], count: 5, speed: 0.6, up: 0, gravity: 0, size: 0.75, life: 0.16 });
    this.rings.add(new THREE.Vector3(home.x, 0.06, home.z), look.colors[0], { size: strong ? 2.6 : 1.5, life: 0.4 });
    this.shake = strong ? 0.4 : 0.14;
    cue(strong ? 'strong' : 'hit');
    this.number(target, damage, match > 1 || critical ? 'good' : match < 1 ? 'bad' : '');
    if (hit.held) this.message(`${target.name}は根性で踏みとどまった！`);
    else if (hit.broken) {
      this.message('弱点をついて、大技を崩した！');
      this.rings.add(new THREE.Vector3(home.x, 0.06, home.z), '#ffe27a', { size: 3.4, life: 0.6 });
    } else if (critical) this.message('会心の一撃！');
    else if (match > 1) this.message('弱点をついた！');
    else if (match < 1) this.message('あまり効いていない…');
    const away = target.side === 'ally' ? 1 : -1;
    this.tween(0.32, (t) => {
      flash(model, (1 - t) * 0.9);
      model.position.z = home.z + Math.sin(t * Math.PI) * 0.45 * away;
      model.rotation.x = Math.sin(t * Math.PI) * -0.3;
    });
    this.refresh();
  }

  async showDown(unit) {
    const { model } = this.models.get(unit);
    const name = unit.label || unit.name;
    if (unit.side === 'ally') {
      this.message(`${name}は傷んでしまった…`);
      await this.tween(0.4, (t) => { model.rotation.z = (ease(t) * Math.PI) / 2; model.position.y = ease(t) * 0.45; });
      this.lieDown(unit);
      return;
    }
    this.message(unit.wild ? `${name}は去っていった` : `${name}をたおした！`);
    this.models.get(unit).down = true;
    const size = model.scale.x;
    if (unit.boss) {
      // 主は、少しためてからはじける
      for (let i = 0; i < 5; i += 1) {
        this.particles.emit({ at: this.chestOf(unit), colors: ['#fff2a0', '#ffffff', '#ffb02e'], count: 26, speed: 5, up: 3, gravity: 5, size: 0.3, life: 0.8, spread: 1.4 });
        this.shake = 0.35;
        cue('hit');
        await this.wait(0.22);
      }
      cue('strong');
    }
    await this.tween(0.35, (t) => { model.scale.setScalar(size * (1 - ease(t)) + 0.001); model.rotation.y += 0.3; });
    this.particles.emit({ at: model.position.clone().setY(0.5), colors: ['#ffffff', '#e8f4d0', '#ffe27a'], count: unit.boss ? 120 : 26, speed: unit.boss ? 7 : 2.6, up: 2, gravity: 2, size: 0.3, life: 0.7 });
    model.visible = false;
  }

  async showRecruit({ target, ok }) {
    const { model, home } = this.models.get(target);
    this.message(`いっしょに行こう、と${target.name}をさそった…`);
    for (let i = 0; i < 3; i += 1) await this.tween(0.3, (t) => { model.position.y = home.y + Math.sin(t * Math.PI) * 0.25; model.rotation.z = Math.sin(t * Math.PI * 2) * 0.1; });
    if (ok) {
      this.message(`${VEGGIES[target.kind].name}が仲間になった！`);
      cue('evolve');
      for (const material of Object.values(model.userData.skin)) material.color.set('#ffffff');
      this.particles.emit({ at: this.chestOf(target), colors: ['#ff9ab0', '#ffe27a', '#8af0a0', '#ffffff'], count: 70, speed: 4, up: 3, gravity: 4, size: 0.22, life: 1.1 });
      this.shot = { eye: [home.x + 1.2, 1.6, home.z + 5], look: [home.x, 0.9, home.z] };
      await this.tween(1.3, (t) => { model.position.y = Math.abs(Math.sin(t * Math.PI * 3)) * 0.5; });
      this.shot = null;
    } else {
      this.message('まだ信じてもらえないようだ');
      await this.wait(0.7);
    }
  }

  // ─────────────────────────────── 全体の流れ

  async run() {
    const foes = this.battle.units.filter((unit) => unit.side === 'foe');
    this.message(foes[0].wild ? `${foes[0].name}があらわれた！ 仲間にできそうだ` : foes.length > 1 ? `${foes[0].name}たちがあらわれた！` : `${foes[0].name}があらわれた！`);
    const { home } = this.models.get(foes[0]);
    this.shot = { eye: [home.x + 2, this.boss ? 1.2 : 1.8, home.z + (this.boss ? 9 : 6.5)], look: [0, this.boss ? 1.6 : 0.8, home.z] };
    await this.wait(1.5);
    this.shot = null;

    while (!this.battle.result) {
      const unit = G.nextActor(this.battle);
      this.actor = unit;
      this.refresh();
      const action = unit.side === 'foe' ? G.foeAction(this.battle, unit) : await this.command(unit);
      const events = G.act(this.battle, unit, action);
      await this.show(unit, action, events);
    }
    this.actor = null;
    this.setAuto(false);
    $('commands').replaceChildren();
    const report = G.finishBattle(this.battle);
    if (report.result === 'win') {
      cue('win');
      this.message('勝った！');
      const winners = G.alive(this.battle, 'ally').map((unit) => this.models.get(unit));
      this.shot = { eye: [0.6, 2, -4.2 - (this.camera.aspect < 1 ? 2.5 : 0)], look: [0, 0.8, 2.6] };
      await this.tween(1.5, (t) => winners.forEach(({ model, facing }, i) => {
        model.rotation.y = facing + ease(Math.min(1, t * 2)) * (Math.PI - facing);
        model.position.y = Math.abs(Math.sin(t * Math.PI * 4 + i)) * 0.4 * (1 - t);
      }));
    } else if (report.result === 'lose') { cue('lose'); this.message('みんな、傷んでしまった…'); await this.wait(1.6); }
    return report;
  }

  dispose() {
    $('battle').hidden = true;
    $('numbers').replaceChildren();
    for (const { model } of this.models.values()) disposeModel(model);
    disposeScene(this.scene);
  }
}

// 勝ったあとの窓。ここで「野菜に使う」か「畑に使う」かを選べる
export function resultDialog(state, report) {
  const lines = [el('p', { class: 'gain' }, `養分 +${report.points}`), el('p', {}, `手持ちの養分：${state.points}`)];
  lines.push(el('p', { class: 'note' }, `${report.bonus > 1 ? `連戦ボーナス ×${report.bonus.toFixed(1)}。` : ''}このまま村に帰らず勝つと、次の養分は ×${G.streakBonus(state).toFixed(1)}`));
  if (report.joined) lines.push(el('p', {}, `${VEGGIES[report.joined.kind].name}の${report.joined.name}（Lv${report.joined.lv}）が仲間に加わった！ 素質の合計 ${G.geneTotal(report.joined)}`));
  if (report.dew) lines.push(el('p', {}, '朝露を1つ拾った'));
  const aged = state.roster.filter((member) => state.party.includes(state.roster.indexOf(member)) && G.lifeLeft(member) <= RULES.oldAge);
  if (aged.length) lines.push(el('p', { class: 'loss' }, aged.map((member) => `${member.name}は寿命まであと${G.lifeLeft(member)}戦`).join('\n')));
  if (report.ripe) lines.push(el('p', {}, `畑で${report.ripe}体が、もうすぐ生まれそうだ！`));
  return ask({
    title: '勝利！', body: lines, two: true,
    choices: [
      { label: '野菜に使う', note: 'すぐ強くなる', value: 'team', style: 'btn--grow' },
      { label: '畑に使う', note: '次の代を育てる', value: 'farm', style: 'btn--farm' },
      { label: 'ためておいて進む', value: null },
    ],
  });
}
