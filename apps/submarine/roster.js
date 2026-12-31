// 無音潜航：両軍の編成。選んだ艦と格の近い艦を集め、両軍を同じ顔ぶれにして公平にする。
import { SUB_ORDER, TIERS, RULES, inTier } from './data.js';

// range は、その戦いに出られるTierの幅
// many は、1つの軍の隻数（1〜7）
export function makeRosters(mine, rand, range = [1, 5], many = RULES.team) {
  const close = SUB_ORDER.filter((id) => Math.abs(TIERS[id] - TIERS[mine]) <= 1);
  const near = inTier(range, mine) ? close.filter((id) => inTier(range, id)) : close;   // 幅の外の艦で出たときは、格の近さだけで集める
  // 出てくる艦は、自分の艦のほかに4種まで（種類が多すぎると、覚えられず、描くのも重くなる）
  const kinds = [mine];
  while (kinds.length < Math.min(5, many)) { const pick = near[Math.floor(rand() * near.length)]; if (!kinds.includes(pick)) kinds.push(pick); }
  const roster = [...kinds];
  while (roster.length < many) {
    const pick = kinds[Math.floor(rand() * kinds.length)];
    if (roster.filter((id) => id === pick).length < 3) roster.push(pick);
  }
  if (many === 1) return [roster, [near[Math.floor(rand() * near.length)]]];   // 1対1のときだけは、相手の艦もその場で決まる
  const mirror = [...roster];
  for (let i = mirror.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [mirror[i], mirror[j]] = [mirror[j], mirror[i]];
  }
  return [roster, mirror];
}
