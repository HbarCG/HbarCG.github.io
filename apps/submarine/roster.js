// 無音潜航：両軍の編成。選んだ艦と格の近い艦を集め、両軍を同じ顔ぶれにして公平にする。
import { SUB_ORDER, TIERS, RULES } from './data.js';

export function makeRosters(mine, rand) {
  const near = SUB_ORDER.filter((id) => Math.abs(TIERS[id] - TIERS[mine]) <= 1);
  const roster = [mine];
  while (roster.length < RULES.team) {
    const pick = near[Math.floor(rand() * near.length)];
    // 同じ艦ばかりにならないようにする（候補が3種しかない格もあるので、3隻まで）
    if (roster.filter((id) => id === pick).length < 3) roster.push(pick);
  }
  const mirror = [...roster];
  for (let i = mirror.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [mirror[i], mirror[j]] = [mirror[j], mirror[i]];
  }
  return [roster, mirror];
}
