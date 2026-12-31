// 無音潜航：両軍の編成。選んだ艦と格の近い艦を集め、両軍を同じ顔ぶれにして公平にする。
import { SUB_ORDER, TIERS, RULES, inTier } from './data.js';

// range は、その戦いに出られるTierの幅
export function makeRosters(mine, rand, range = [1, 5]) {
  const close = SUB_ORDER.filter((id) => Math.abs(TIERS[id] - TIERS[mine]) <= 1);
  const near = inTier(range, mine) ? close.filter((id) => inTier(range, id)) : close;   // 幅の外の艦で出たときは、格の近さだけで集める
  // 出てくる艦は、自分の艦のほかに4種まで（種類が多すぎると、覚えられず、描くのも重くなる）
  const kinds = [mine];
  while (kinds.length < 5) { const pick = near[Math.floor(rand() * near.length)]; if (!kinds.includes(pick)) kinds.push(pick); }
  const roster = [...kinds];
  while (roster.length < RULES.team) {
    const pick = kinds[Math.floor(rand() * kinds.length)];
    if (roster.filter((id) => id === pick).length < 3) roster.push(pick);
  }
  const mirror = [...roster];
  for (let i = mirror.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [mirror[i], mirror[j]] = [mirror[j], mirror[i]];
  }
  return [roster, mirror];
}
