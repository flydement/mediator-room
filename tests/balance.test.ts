import { describe, expect, it } from 'vitest';
import { playOut, playRandom } from './bot';
import type { Difficulty, Game } from '../src/types';

const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const title = (g: Game) => g.over!.split('\n')[0];
const rate = (gs: Game[]) => avg(gs.map(g => g.stats.ok / Math.max(1, g.stats.accepted + g.stats.ignored)));
const gold = (gs: Game[]) => gs.filter(g => title(g) === '金牌和事佬').length;
const runs = (d: Difficulty, slip = 0) => Array.from({ length: 20 }, (_, i) => playOut(1000 + i, d, slip));

describe('平衡性（机器人各打 20 局）', () => {
  const normal = runs('normal'), expertHard = runs('hard');
  // 普通玩家：三成决定随手选
  const easy = runs('easy', 0.3), mid = runs('normal', 0.3), hard = runs('hard', 0.3);
  const rand = Array.from({ length: 20 }, (_, i) => playRandom(2000 + i));
  if (process.env.BALANCE_LOG) {
    for (const [n, gs] of [['expert', normal], ['expertHard', expertHard], ['easy', easy], ['normal', mid], ['hard', hard], ['random', rand]] as const)
      console.log(n, 'ok', avg(gs.map(g => g.stats.ok)).toFixed(1), 'rate', rate(gs).toFixed(2), 'gold', gold(gs), 'funds', Math.min(...gs.map(g => g.funds)));
  }

  it('每局都能结束', () => { [...easy, ...normal, ...mid, ...hard, ...rand].forEach(g => expect(g.over).toBeTruthy()); });
  it('标准难度按性格认真玩：平均调成 9 件以上，多数能拿金牌', () => {
    expect(avg(normal.map(g => g.stats.ok))).toBeGreaterThanOrEqual(9);
    expect(gold(normal)).toBeGreaterThanOrEqual(10);
  });
  it('普通玩家感受得到难度梯度：轻松 > 标准 > 较难', () => {
    expect(rate(easy)).toBeGreaterThanOrEqual(rate(mid));
    expect(rate(mid)).toBeGreaterThan(rate(hard));
    expect(gold(easy)).toBeGreaterThan(gold(hard));
  });
  it('较难：高手仍有机会拿金牌，但不是每局', () => {
    expect(gold(expertHard)).toBeGreaterThan(0);
    expect(gold(expertHard)).toBeLessThan(expertHard.length);
  });
  it('乱点：调成的少，拿不到金牌（选择有分量）', () => {
    expect(avg(rand.map(g => g.stats.ok))).toBeLessThan(avg(normal.map(g => g.stats.ok)) / 2);
    expect(gold(rand)).toBe(0);
  });
  it('标准难度认真玩不会破产', () => { normal.forEach(g => expect(g.funds).toBeGreaterThan(0)); });
});
