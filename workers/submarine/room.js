// 無音潜航の通信対戦：1つの部屋（2人）の進行。
//
// 戦いの計算は、ふだんのゲームと同じ engine.js をサーバーの上で動かす。
// 端末へは「自分の艦・味方・聞こえた敵」だけを送る。敵の本当の場所は送らないので、のぞき見できない。
// Cloudflare のことは知らない（それは worker.js の役目）。だから Node だけでも試せる。
import { createBattle, step, fire, ping, dropDecoy, fate, watchers, clamp, wrap, flat, bearingTo } from '../../apps/submarine/engine.js';
import { makeOcean } from '../../apps/submarine/ocean.js';
import { think, assist } from '../../apps/submarine/ai.js';
import { TIERS, SUB_ORDER, SUBS, MAP_ORDER, ALLY_STAGE, TORPEDOES, RULES } from '../../apps/submarine/data.js';

export const TICK = 200;          // 何ミリ秒ごとに進めて送るか
const SPEED = 4;                  // 時間の速さ（ゲームの中の秒 ÷ 本当の秒）
const START = 4;                  // 2人がそろってから、動きだすまでの秒数
const SEE = 900;                  // 敵の姿をそのまま見せる距離（m）
const COME_BACK = 45;             // 対戦中に切れた相手を待つ秒数
const AWAY = 300;                 // 部屋で待つあいだに切れた人を待つ秒数（さそいを送るために、別のアプリを開くと切れる）
const WAIT = 600;                 // 対戦が始まらない部屋を閉じるまでの秒数

const ofTier = (tier) => SUB_ORDER.filter((id) => TIERS[id] === tier);
const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;
const number = (v, low, high, other) => (Number.isFinite(v) ? clamp(v, low, high) : other);

export class Room {
  // deliver(席の合図, 送る中身) は、worker.js が渡す
  constructor(code, deliver) {
    Object.assign(this, { code, deliver, seats: [null, null], tier: 1, many: 3, map: 'any', battle: null, idle: 0 });
    this.prepare();
  }
  // つぎの海を選んでおく。海底は、部屋で待つあいだに少しずつ作る（tick）
  prepare() {
    this.sea = makeOcean(this.map === 'any' ? MAP_ORDER[Math.floor(Math.random() * MAP_ORDER.length)] : this.map, Math.floor(Math.random() * 1e9), true);
    this.seaReady = false;
  }
  get ready() { return this.seaReady && this.seats.every((one) => one && one.here && one.ready); }
  send(i, message) { this.deliver(this.seats[i].token, message); }
  seatOf(token) { return this.seats.findIndex((seat) => seat && seat.token === token); }

  // ─────────────────────────────── 出入り

  // token は、切れたあとに同じ席へ戻るための合図。満員なら false
  join(token) {
    let i = this.seatOf(token);
    if (i < 0) {
      i = this.battle ? -1 : this.seats.indexOf(null);
      if (i < 0) return false;
      this.seats[i] = { token, boat: ofTier(this.tier)[0], ready: false, wins: 0 };
    }
    Object.assign(this.seats[i], { here: true, gone: 0 });
    this.idle = 0;
    if (this.battle) this.send(i, this.opening(i));
    this.lobby();
    return true;
  }
  leave(token) {
    const i = this.seatOf(token);
    if (i < 0) return;
    Object.assign(this.seats[i], { here: false, ready: false, gone: 0 });
    this.lobby();
  }
  lobby() {
    this.seats.forEach((seat, i) => {
      if (!seat || !seat.here) return;
      const show = (one) => one && { ready: one.ready, here: one.here, wins: one.wins };   // 相手がどの艦を選んだかは、知らせない
      this.send(i, { k: 'lobby', code: this.code, host: i === 0, tier: this.tier, many: this.many, map: this.map, you: { ...show(seat), boat: seat.boat }, foe: show(this.seats[1 - i]), playing: Boolean(this.battle) });
    });
  }

  // ─────────────────────────────── 端末から届いた合図

  message(token, m) {
    const i = this.seatOf(token);
    const seat = this.seats[i];
    if (!seat || !m || typeof m !== 'object') return;
    if (m.c === 'quit') { this.quit(i); return; }
    if (!this.battle) {
      if (m.c === 'tier' && i === 0 && [1, 2, 3, 4, 5].includes(m.tier)) {
        this.tier = m.tier;
        for (const one of this.seats) if (one) Object.assign(one, { boat: ofTier(m.tier)[0], ready: false });
      } else if (m.c === 'rule' && i === 0) {   // 1つの軍の隻数と、海域
        if (Number.isInteger(m.many)) this.many = clamp(m.many, 1, RULES.team);
        if (m.map === 'any' || MAP_ORDER.includes(m.map)) { this.map = m.map; this.prepare(); }
        for (const one of this.seats) if (one) one.ready = false;
      } else if (m.c === 'boat' && TIERS[m.id] === this.tier && Object.hasOwn(SUBS, m.id)) Object.assign(seat, { boat: m.id, ready: false });
      else if (m.c === 'ready') seat.ready = m.on === true;
      else return;
      this.idle = 0;
      if (this.ready) this.begin(); else this.lobby();
      return;
    }
    const sub = this.battle.subs.find((one) => one.team === i && one.player);
    if (sub.dead || this.battle.result) return;
    if (m.c === 'ctl') this.control(seat, sub, m);
    if (m.c === 'ping') ping(this.battle, sub);
    if (m.c === 'decoy') dropDecoy(this.battle, sub);
    if (m.c === 'fire' && ['fast', 'quiet', 'shkval', 'rocket'].includes(m.w) && (m.w !== 'rocket' || sub.spec.rockets) && TORPEDOES[m.w]) fire(this.battle, sub, m.w, sub.tracks.get(m.t), number(m.b, -7, 7, sub.heading));
  }
  // 舵・速力・深さ・副長への号令。おかしな値は、いまの値のままにする
  control(seat, sub, m) {
    seat.auto = m.auto === true;
    sub.mend = Number.isInteger(m.mend) && sub.zones[m.mend] ? m.mend : null;   // 乗員に先に直させる区画
    seat.stance = ['advance', 'wait', 'leave'].includes(m.stance) ? m.stance : 'advance';
    seat.target = m.target;
    seat.way = m.way && Number.isFinite(m.way.x) && Number.isFinite(m.way.z) ? { x: clamp(m.way.x, -4600, 4600), z: clamp(m.way.z, -4600, 4600) } : null;
    if (seat.auto) { sub.ai.think = Math.min(sub.ai.think || 0, 0.2); return; }
    sub.order = number(m.order, -0.25, 1, sub.order);
    sub.helm = number(m.helm, -1, 1, 0);
    sub.course = m.course === null ? null : wrap(number(m.course, -7, 7, sub.heading));
    sub.orderDepth = number(m.deep, 14, sub.spec.crush, sub.orderDepth);
    sub.silent = m.silent === true;
    if (m.blow === true && !sub.blow && sub.air > 0) { sub.air -= 1; sub.blow = true; }
    if (m.blow !== true) sub.blow = false;
  }

  // ─────────────────────────────── 対戦の始まりと終わり

  begin() {
    const pool = ofTier(this.tier);
    const mates = Array.from({ length: this.many - 1 }, () => pool[Math.floor(Math.random() * pool.length)]);   // 味方の顔ぶれは、両軍同じ
    this.setting = { map: this.sea.mapId, seed: this.sea.seed, rosters: this.seats.map((seat) => [seat.boat, ...mates]) };
    this.battle = createBattle({ mapId: this.setting.map, seed: this.setting.seed, rosters: this.setting.rosters, duel: true, sea: this.sea });
    this.start = START;
    this.paths = [[], []];   // 2人の航跡。終わったあとの海図に描く
    for (const seat of this.seats) Object.assign(seat, { ready: false, auto: false, stance: 'advance', target: null, way: null });
    this.seats.forEach((seat, i) => this.send(i, this.opening(i)));
  }
  // はじめに1度だけ送る。敵の艦種は書かない
  opening(i) {
    const { subs } = this.battle;
    return { k: 'start', wait: this.start, map: this.setting.map, seed: this.setting.seed, mine: subs.filter((sub) => sub.team === i).map((sub) => ({ id: sub.id, type: sub.type, name: sub.name })), foes: subs.filter((sub) => sub.team !== i).map((sub) => sub.id) };
  }
  end(winner, why) {
    const { battle } = this;
    if (battle.result) return;
    battle.result = { winner, why, time: battle.time };
    battle.events.push({ type: 'end', winner, why });
    this.score();
  }
  score() {
    const { winner } = this.battle.result;
    if (winner >= 0 && this.seats[winner]) this.seats[winner].wins += 1;
  }
  quit(i) {
    if (this.battle && !this.battle.result) { this.end(1 - i, '相手が降りた'); this.flush(); }
    this.seats[i] = null;
    this.tidy();
    this.lobby();
  }
  // 部屋を作った人が抜けたら、残った人が代わりに艦の格を決められるようにする
  tidy() { if (!this.battle && !this.seats[0]) this.seats = [this.seats[1], null]; }

  // ─────────────────────────────── 0.2秒ごとの進行。false を返したら、部屋を閉じてよい

  tick() {
    const dt = TICK / 1000;
    this.seats.forEach((seat, i) => {
      if (!seat || seat.here) return;
      seat.gone += dt;
      if (seat.gone > (this.battle ? COME_BACK : AWAY)) this.quit(i);
    });
    if (!this.seats.some(Boolean)) return false;
    const { battle } = this;
    if (!battle) {
      if (!this.seaReady) this.seaReady = this.sea.fill(8);
      if (this.ready) this.begin();
      this.idle += dt;
      return this.idle < WAIT;
    }
    if (battle.result) { this.battle = null; this.prepare(); this.tidy(); this.lobby(); return true; }   // 終わったら、そのまま部屋に残って再戦できる
    if (this.start > 0) { this.start -= dt; return true; }
    this.beat = (this.beat || 0) + 1;
    if (this.beat % 8 === 0) for (const sub of battle.subs) if (sub.player) this.paths[sub.team].push(Math.round(sub.x), Math.round(sub.z));
    for (let n = 0; n < SPEED; n += 1) {
      for (const sub of battle.subs) {
        if (sub.dead) continue;
        const seat = sub.player && this.seats[sub.team];
        if (!sub.player) think(battle, sub, dt, ALLY_STAGE);   // どちらの軍の艦長も、同じ腕
        else if (!seat || !seat.here || seat.auto) this.mate(sub, seat, dt);
        else sub.careful = false;
      }
      step(battle, dt);
      if (battle.result) { this.score(); break; }
      const lost = [0, 1].filter((team) => battle.subs.some((sub) => sub.player && sub.team === team && sub.dead));
      if (lost.length) this.end(lost.length > 1 ? -1 : 1 - lost[0], lost.length > 1 ? '相打ち' : '相手の艦を沈めた');
      if (battle.result) break;
    }
    this.flush();
    return true;
  }
  // 副長にまかせているとき、または通信が切れているとき
  mate(sub, seat, dt) {
    sub.careful = true;
    const way = seat && seat.here && seat.way;
    if (way && flat(sub, way) < 200) seat.way = null;
    assist(this.battle, sub, dt, way ? 'goto' : (seat && seat.here && seat.stance) || 'advance', way || (seat && sub.tracks.get(seat.target)));
  }
  flush() {
    this.seats.forEach((seat, i) => { if (seat && seat.here) this.send(i, this.report(i)); });
    this.battle.events.length = 0;
  }

  // ─────────────────────────────── その席から見えるものだけを書き出す

  report(team) {
    const { battle } = this;
    const me = battle.subs.find((sub) => sub.team === team && sub.player);
    const near = (thing, far) => flat(me, thing) < far;
    const body = (sub) => ({
      id: sub.id, x: r1(sub.x), z: r1(sub.z), d: r1(sub.depth), h: r3(sub.heading), p: r3(sub.pitch), v: r1(sub.speed), y: r3(sub.yaw), r: r3(sub.rudder), f: r3(sub.fall),
      n: r1(sub.noise), c: sub.cavitating ? 1 : 0, b: sub.blow ? 1 : 0, m: r3(sub.mbt), g: Math.round(sub.targetDepth || 0), o: sub.zones.map((zone) => r3(zone.breach)), dead: sub.dead ? 1 : 0,
    });
    const outlook = (sub) => { const { wet, soon, hits } = fate(sub); return [r3(wet), soon ? 1 : 0, hits]; };
    return {
      k: 's', t: r1(battle.time), din: battle.din > 0 ? 1 : 0,
      me: {
        ...body(me), order: r3(me.order), helm: r3(me.helm), course: me.course === null ? null : r3(me.course), deep: Math.round(me.orderDepth), silent: me.silent ? 1 : 0,
        self: r1(me.selfNoise || 0), sf: me.surfaced ? 1 : 0, sn: me.snorkel ? 1 : 0, bat: r3(me.battery), water: Math.round(me.water), net: r1(me.net), stranded: r1(me.stranded || 0), air: me.air, sink: r3(me.sink), floor: Math.round(Math.min(9999, me.floorAhead || 9999)),
        stock: me.stock, shkval: me.shkval, rockets: me.rockets, decoys: me.decoys, pingAt: r1(me.pingAt), cause: me.cause, md: me.mending, pt: me.patches, w: me.zones.map((zone) => Math.round(zone.flood)), dn: me.zones.map((zone) => Math.max(0, Math.round(zone.down))), tubes: me.tubes.map((tube) => (tube.ready ? 1 : r3(Math.min(0.999, tube.left)))),
      },
      allies: battle.subs.filter((sub) => sub.team === team && sub !== me).map(body),
      // 敵の姿は、すぐ近くか、沈んだあとだけ
      foes: battle.subs.filter((sub) => sub.team !== team && (sub.dead || near(sub, SEE))).map((sub) => ({ ...body(sub), type: sub.type })),
      tracks: [...me.tracks.values()].map((track) => ({
        id: track.id, q: r3(track.q), held: track.held ? 1 : 0, shared: track.shared ? 1 : 0, mg: r1(track.margin), b: r3(track.bearing), x: Math.round(track.x), z: Math.round(track.z), d: Math.round(track.depth), vx: r1(track.vx), vz: r1(track.vz),
        type: track.q > 0.55 ? track.target.type : null, bat: track.q > 0.35 && track.target.spec.battery ? 1 : 0, v: track.held ? Math.round(track.target.speed) : 0, c: track.held && track.target.cavitating ? 1 : 0, fate: track.q > 0.35 ? outlook(track.target) : [0, 0, 3],
      })),
      watched: watchers(battle, me).map(({ sub, sure }) => [sub.id, sure ? 1 : 0, r3(Math.round(bearingTo(me, sub) / (Math.PI / 6)) * (Math.PI / 6))]),
      torpedoes: battle.torpedoes.filter((one) => one.team === team || me.threats.has(one.id) || near(one, 400)).map((one) => ({
        id: one.id, kind: one.kind, own: one.team === team ? 1 : 0, mine: one.owner === me ? 1 : 0, threat: me.threats.has(one.id) ? 1 : 0, x: r1(one.x), z: r1(one.z), d: r1(one.depth), h: r3(one.heading), p: r3(one.pitch), v: r1(one.speed), n: one.noise, run: Math.round(one.run), home: one.team === team && one.mode === 'home' ? 1 : 0, lure: one.team === team && one.onDecoy ? 1 : 0, wire: one.wire ? 1 : 0,
      })),
      decoys: battle.decoys.filter((one) => one.team === team || near(one, 1300)).map((one) => ({ id: one.id, own: one.team === team ? 1 : 0, x: r1(one.x), z: r1(one.z), d: r1(one.depth) })),
      pings: battle.pings.filter((one) => one.team === team || me.tracks.has(one.sub.id)).map((one) => ({ id: one.id, own: one.team === team ? 1 : 0, by: one.sub.id, x: r1(one.x), z: r1(one.z), d: r1(one.depth), at: r3(one.start) })),
      rockets: battle.rockets.filter((one) => one.team === team).map((one) => ({ id: one.id, mine: one.owner === me ? 1 : 0, x: r1(one.x), z: r1(one.z), y: r1(one.y), ax: Math.round(one.aim.x), az: Math.round(one.aim.z) })),
      zone: { p: [r1(battle.zone.points[team]), r1(battle.zone.points[1 - team])], h: battle.zone.holder < 0 ? -1 : battle.zone.holder === team ? 0 : 1, c: battle.zone.contested ? 1 : 0 },
      away: this.seats[1 - team] && this.seats[1 - team].here ? 0 : 1,
      events: battle.events.map((event) => this.tell(event, team, me)).filter(Boolean),
    };
  }
  // できごとのうち、その席の艦にわかることだけ
  tell(event, team, me) {
    const { type, sub } = event;
    const mine = sub === me;
    if (event.to) {
      if (event.to !== me) return null;
      return { type, id: (event.track || event.torpedo || {}).id, bearing: event.bearing, caught: event.caught };
    }
    switch (type) {
      case 'explosion': return { type, x: r1(event.x), z: r1(event.z), depth: r1(event.depth), onSub: event.onSub };
      case 'splash': return { type, x: r1(event.x), z: r1(event.z), mine: Boolean(event.rocket) && event.rocket.owner === me };
      case 'fire': return mine ? { type, sub: sub.id, kind: event.torpedo.kind } : null;
      case 'hit': return mine || sub.team === team || event.owner === me || (me.tracks.get(sub.id) || {}).held ? { type, sub: sub.id, owner: event.owner === me ? me.id : 0, kind: event.kind, fate: event.owner === me ? [fate(sub).wet, fate(sub).soon ? 1 : 0, fate(sub).hits] : null } : null;
      case 'sunk': return { type, sub: sub.id, boat: sub.type, killer: event.killer ? event.killer.id : 0, cause: event.cause };
      case 'implode': return { type, sub: sub.id };
      case 'end': return { type, winner: event.winner < 0 ? -1 : event.winner === team ? 0 : 1, why: this.reason(event, team), time: Math.round(this.battle.time), stats: me.stats, alive: !me.dead,
        paths: [this.paths[team], this.paths[1 - team]], lost: this.battle.subs.filter((one) => one.dead).map((one) => [Math.round(one.x), Math.round(one.z), one.team === team ? 0 : 1]), crew: this.battle.subs.map((one) => ({ own: one.team === team, you: one === me, pilot: one.player, type: one.type, dead: one.dead ? one.cause : '', stats: [one.stats.fired, one.stats.hits, one.stats.sinks] })) };
      default: return mine ? { type, sub: sub.id, knots: event.knots, strain: event.strain, kind: event.kind } : null;
    }
  }
  reason({ winner, why }, team) {
    if (winner < 0) return why;
    const won = winner === team;
    if (why === '相手の艦を沈めた') return won ? why : '自分の艦を失った';
    if (why === '相手が降りた') return won ? why : '対戦から降りた';
    if (/^時間切れ/.test(why)) return won ? '時間切れ。海域を多く確保していた' : '時間切れ。海域を多く取られていた';
    if (/全滅/.test(why)) return won ? '敵部隊を全滅させた' : '味方部隊が全滅した';
    return won ? '管制海域を確保した' : '管制海域を取られた';
  }
}
