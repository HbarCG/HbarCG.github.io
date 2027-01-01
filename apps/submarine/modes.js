// 無音潜航：遭遇戦のルール。点の数えかた、沈んだ艦の復帰、勝ち負けを決める。画面のことは知らない。
// 「決戦」だけは、もとからある決まり（engine.js の holdZone と judge）で進むので、ここでは名前だけを持つ。
import { TIERS } from './data.js';
import { addUnit, flat, revive } from './engine.js';

export const MODES = {
  clash: { name: '決戦', icon: 'sunk', text: '全滅させるか、中央の海域を取る。' },
  tons: { name: '撃沈競争', icon: 'torpedo', text: '時間内に多く沈める。強い艦ほど高い点。', more: '沈めた艦のTierがⅠなら10点、1つ上がるごとに5点ふえる。沈んでも、代わりの艦で戻る。' },
  hold: { name: '陣取り', icon: 'zone', text: '3つの海域を取り合う。先に100点。', more: '取った海域の数だけ、点が入りつづける。A・B・Cの文字は、いま持っている海域。沈んでも、代わりの艦で戻る。' },
  guard: { name: '戦艦を守れ', icon: 'ship', text: '相手の戦艦を、先に沈める。', more: '数字は戦艦に残っている力。沈んでも、代わりの艦で戻る。' },
};
const AWAY = 60;                          // 沈んでから、代わりの艦で戻るまでの秒数（ゲームの中の時間）
const WORTH = [10, 15, 20, 25, 30];       // 撃沈競争の点。Tierが1つ上がるごとに5点ふえる
export const worthOf = (type) => WORTH[(TIERS[type] || 1) - 1];
const AREA = { r: 750, take: 1.3 };       // 陣取り：海域の半径、1隻が1秒に進める量（100で取れる）
const payOf = (battle) => 0.13 - 0.06 * battle.share;   // 海域1つごとに1秒に入る点。隻数が少ないと取るのに時間がかかるので、多めに入る
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function beginMode(battle, id) {
  if (!MODES[id] || id === 'clash') return;
  const minutes = { tons: 12 + 8 * battle.share, hold: 25, guard: 14 + 14 * battle.share }[id];
  battle.mode = { id, limit: Math.round(minutes) * 60, score: [0, 0], flags: [], told: -99 };
  battle.mode.prize = { tons: 1, hold: 2.4, guard: 2 }[id];   // 勝敗の戦功の倍率。撃沈の少ない決まりでも、時間あたりの稼ぎがそろうように
  battle.areas = [];
  battle.zone.points = [0, 0];
  if (id === 'hold') battle.areas = [-2500, 0, 2500].map((x, i) => ({ ...openSea(battle, x, 0, 130), name: 'ABC'[i], r: AREA.r, grip: 0, points: [0, 0], holder: -1, contested: false }));
  if (id === 'guard') placeFlags(battle);
  battle.script = (dt) => { if (!battle.result) tick(battle, dt); };
}

// その場所の近くで、十分に深いところ
function openSea(battle, x, z, deep) {
  for (let r = 0; r < 1500; r += 100) for (let k = 0; k < 8; k += 1) {
    const at = { x: x + Math.cos((k * Math.PI) / 4) * r, z: z + Math.sin((k * Math.PI) / 4) * r };
    if (battle.ocean.floor(at.x, at.z) > deep) return at;
  }
  return { x, z };
}

// 両軍の戦艦。自分の陣地の奥を、行ったり来たりする
function placeFlags(battle) {
  battle.sky = 'day';
  battle.units = [0, 1].map((team) => {
    const z = (team ? -1 : 1) * 3500;
    const ends = [-1000, 1000].map((x) => openSea(battle, x, z, 60));
    const ship = addUnit(battle, 'battleship', team, { ...ends[0], heading: Math.PI / 2, speed: 8 }, 3);
    Object.assign(ship, { tag: 'flag', name: team ? '敵' : '味方' });
    ship.spec = { ...ship.spec, tough: ship.spec.tough * (0.4 + 0.6 * battle.share) };   // 隻数が少ない戦いでは、少ない魚雷で沈む
    Object.assign(ship.ai, { route: [ends[1], ends[0]], at: 0, loop: true, pace: 8 });
    return ship;
  });
  battle.mode.flags = battle.units;
  battle.zone.points = [100, 100];
}

// ─────────────────────────────── 進行

function tick(battle, dt) {
  const { mode } = battle;
  for (const sub of battle.subs) {
    if (sub.ship || !sub.dead) continue;
    if (!sub.counted) { sub.counted = true; if (mode.id === 'tons') score(battle, sub); }
    if (battle.time - sub.deadAt > AWAY) { revive(battle, sub); sub.counted = false; battle.events.push({ type: 'back', sub }); }
  }
  if (mode.id === 'tons') { const top = Math.max(40, ...mode.score); battle.zone.points = mode.score.map((n) => (n / top) * 100); }
  if (mode.id === 'hold') holdAreas(battle, dt);
  if (mode.id === 'guard') {
    battle.zone.points = mode.flags.map((ship) => (ship.dead ? 0 : 100 * (1 - Math.min(1, ship.flood))));
    // 戦艦は大きく、隠れられない。およその場所が、ときどき両軍に伝わる
    if (battle.time - mode.told > 45) { mode.told = battle.time; mode.seen = mode.flags.map(({ x, z }) => ({ x, z })); }
  }
  judge(battle);
}
export const backIn = (battle, sub) => Math.max(0, AWAY - (battle.time - sub.deadAt));

function score(battle, sub) {
  const points = worthOf(sub.type);
  battle.mode.score[1 - sub.team] += points;
  battle.events.push({ type: 'score', team: 1 - sub.team, points, sub });
}

function holdAreas(battle, dt) {
  const { mode } = battle;
  for (const area of battle.areas) {
    const inside = [0, 1].map((team) => battle.subs.filter((sub) => !sub.ship && !sub.dead && sub.team === team && far(sub, area) < area.r));
    area.contested = inside[0].length > 0 && inside[1].length > 0;
    const team = inside[0].length ? 0 : 1;
    if (!area.contested && inside[team].length) {   // grip は、味方のものなら＋100、敵のものなら−100
      const push = AREA.take * Math.min(3, inside[team].length) * dt;
      const before = area.grip;
      area.grip = Math.max(-100, Math.min(100, area.grip + (team ? -push : push)));
      for (const sub of inside[team]) sub.stats.zone += (Math.abs(area.grip - before) * 0.35) / inside[team].length;
    }
    const was = area.holder;
    if (area.grip >= 100) area.holder = 0; else if (area.grip <= -100) area.holder = 1;
    else if ((area.holder === 0 && area.grip <= 0) || (area.holder === 1 && area.grip >= 0)) area.holder = -1;
    if (area.holder !== was) battle.events.push({ type: 'area', area, was });
    area.points = [Math.max(0, area.grip), Math.max(0, -area.grip)];
    if (area.holder >= 0) mode.score[area.holder] = Math.min(100, mode.score[area.holder] + payOf(battle) * dt);
  }
  battle.zone.points = [...mode.score];
}

function judge(battle) {
  const { mode, time } = battle;
  const end = (winner, why) => { battle.result = { winner, why, time }; battle.events.push({ type: 'end', winner, why }); };
  const late = time >= mode.limit;
  const [a, b] = mode.score;
  if (mode.id === 'guard') {
    const [mine, foe] = mode.flags;
    if (mine.dead && foe.dead) end(-1, '両軍の戦艦が沈んだ');
    else if (foe.dead) end(0, '敵の戦艦を沈めた');
    else if (mine.dead) end(1, '味方の戦艦が沈んだ');
    else if (late) { const lead = foe.flood - mine.flood; end(Math.abs(lead) < 0.03 ? -1 : lead > 0 ? 0 : 1, '時間切れ。戦艦の傷の少ないほうが勝ち'); }
    return;
  }
  if (!late && (mode.id === 'tons' || Math.max(a, b) < 100)) return;
  const text = `${Math.floor(a)} 対 ${Math.floor(b)}`;
  end(Math.abs(a - b) < 1 ? -1 : a > b ? 0 : 1, text);
}

// ─────────────────────────────── 艦長たち（ai.js）が、敵のいないときに向かう場所

export function modeGoal(battle, sub) {
  const { mode, areas } = battle;
  const { ai } = sub;
  if (mode.id === 'hold') {
    // まだ取れていない、近い海域へ。味方と行き先が重ならないように分かれる
    if (!ai.area || battle.time > ai.areaUntil || (areas[ai.area - 1].holder === sub.team && battle.time > ai.areaUntil - 20)) {
      const cost = (area, i) => far(sub, area) + (area.holder === sub.team ? 3500 - 2500 * Math.min(1, area.contested ? 1 : 0) : 0)
        + 1600 * battle.subs.filter((mate) => mate !== sub && mate.team === sub.team && !mate.dead && mate.ai.area === i + 1).length;
      ai.area = areas.map((area, i) => [cost(area, i), i]).sort((p, q) => p[0] - q[0])[0][1] + 1;
      ai.areaUntil = battle.time + 40;
    }
    return areas[ai.area - 1];
  }
  if (mode.id === 'guard' && mode.seen) {
    // 3隻に1隻は味方の戦艦のそばに残り、あとは相手の戦艦へ向かう。自分の艦（副長）は、いつも相手へ
    const home = !sub.player && sub.id % 3 === 0;
    const at = mode.seen[home ? sub.team : 1 - sub.team];
    return home ? { x: at.x, z: at.z + (sub.team ? 900 : -900), r: 900 } : { ...at, r: 1200 };
  }
  return null;
}
