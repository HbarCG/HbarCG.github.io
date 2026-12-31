// 置いたサーバーで、2人分の対戦を自動で動かしてみる： node check.mjs [アドレス] [秒数]
// 部屋に入れるか、対戦が始まるか、0.2秒ごとの知らせがとぎれないかを確かめる。
const server = (process.argv[2] || 'http://localhost:8787').replace(/^http/, 'ws');
const seconds = Number(process.argv[3]) || 20;
const pick = (letters, n) => Array.from({ length: n }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
const code = pick('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 4);
const gaps = [];
let drops = 0;
let ended = null;

function join(create) {
  const line = new WebSocket(`${server}/${code}?token=${pick('abcdefghijkmnpqrstuvwxyz23456789', 24)}${create ? '&new' : ''}`, { headers: { Origin: 'https://hbarcg.github.io' } });
  const one = { line, count: 0, last: 0, foe: false, started: false };
  one.tell = (message) => line.readyState === 1 && line.send(JSON.stringify(message));
  line.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.k === 'no') { console.log('入れない：', m.why); process.exit(1); }
    if (m.k === 'lobby') one.foe = Boolean(m.foe);
    if (m.k === 'start') one.started = true;
    if (m.k === 's') {
      const now = performance.now();
      if (one.last) gaps.push(now - one.last);
      Object.assign(one, { last: now, count: one.count + 1, time: m.t });
      const end = m.events.find((event) => event.type === 'end');
      if (end) ended = end.why;
    }
  };
  line.onclose = () => { if (!done) { drops += 1; console.log('切れた', one.count, '回目の知らせのあと'); } };
  return one;
}
let done = false;
const until = async (name, test) => { for (let i = 0; i < 150; i += 1) { if (test()) { console.log('ok  ', name); return; } await new Promise((r) => setTimeout(r, 100)); } console.log('NG  ', name); process.exit(1); };

const a = join(true);
await until('部屋を作る', () => a.line.readyState === 1);
const b = join(false);
await until('2人そろう', () => a.foe && b.foe);
for (const one of [a, b]) one.tell({ c: 'ready', on: true });
await until('対戦が始まる', () => a.started && b.started);
// ゲームと同じように、2秒ごとに合図を送る。操艦は副長にまかせる
const beat = setInterval(() => { for (const one of [a, b]) one.tell({ c: 'ctl', auto: true, stance: 'advance' }); }, 2000);
for (let i = 0; i < seconds * 10 && !ended; i += 1) await new Promise((r) => setTimeout(r, 100));
clearInterval(beat);
done = true;
for (const one of [a, b]) { one.tell({ c: 'quit' }); }
gaps.sort((x, y) => x - y);
console.log(`知らせ ${a.count} / ${b.count} 回、ゲームの時間 ${a.time} 秒、間隔 ふつう${Math.round(gaps[Math.floor(gaps.length / 2)])}ms 遅いほうの1% ${Math.round(gaps[Math.floor(gaps.length * 0.99)])}ms 最長${Math.round(gaps.at(-1))}ms、切断 ${drops} 回${ended ? `、決着：${ended}` : ''}`);
setTimeout(() => process.exit(drops || a.count < 20 ? 1 : 0), 500);
