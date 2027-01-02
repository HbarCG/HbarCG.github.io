// AFTERGLOW：画面の細かさの加減。重ければ粗く、余力があれば細かくする。画面のことは知らない、計算だけの係。
// 1. 1秒ほどの平均で、1コマが遅ければ1段下げ、3回つづけて軽ければ1段上げる
// 2. 上げて重くなったら、元へ戻して、しばらくは上げない
// 3. 下げても速くならないときは、原因は細かさではない（省電力で30コマに抑えられている、など）。元の細かさへ戻し、その速さをふつうとみなす
export const LEVELS = [0.5, 0.58, 0.66, 0.75, 0.86, 1];
const SPAN = 1200, REST = 40000, BEST = 16.7;

export class Pace {
  constructor(at = 3) { this.reset(at); }
  reset(at = this.at) { Object.assign(this, { at, top: LEVELS.length - 1, norm: BEST, trial: '', before: 0, miss: 0, origin: at, good: 0, rest: 0, skip: 20, sum: 0, n: 0 }); }
  get scale() { return LEVELS[this.at]; }
  move(to, trial) { this.at = to; this.trial = trial; this.good = 0; this.skip = 12; return true; }   // 変えた直後の数コマは、数えない

  // 1コマごとに呼ぶ。細かさを変えたら true
  tick(ms) {
    if (ms > 200) return false;
    if (this.skip > 0) { this.skip -= 1; return false; }
    this.sum += Math.min(ms, 60); this.n += 1; this.rest = Math.max(0, this.rest - ms); if (!this.rest && this.top < LEVELS.length - 1) { this.top += 1; this.rest = REST; }
    if (this.sum < SPAN) return false;
    const avg = this.sum / this.n, trial = this.trial; this.sum = 0; this.n = 0; this.trial = '';
    if (avg < this.norm * 0.85) this.norm = Math.max(BEST, avg);
    if (trial === 'up' && avg > this.norm * 1.2 && avg > this.before * 1.12) { this.top = this.at - 1; this.rest = REST; return this.move(this.at - 1, ''); }
    if (trial === 'down') {
      this.miss = avg > this.before * 0.93 ? this.miss + 1 : 0;
      if (this.miss >= 3 || (this.miss >= 2 && this.at === 0)) { this.norm = Math.min(40, avg); this.miss = 0; return this.move(this.origin, ''); }
    }
    if (avg > this.norm * 1.3) { if (!this.at) return false; if (!this.miss) this.origin = this.at; this.before = avg; return this.move(this.at - 1, 'down'); }
    this.miss = 0; this.good = avg < this.norm * 1.1 ? this.good + 1 : 0;
    if (this.good >= 3 && this.at < this.top) { this.before = avg; return this.move(this.at + 1, 'up'); }
    return false;
  }
}
