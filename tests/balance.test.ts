import { describe, expect, it } from 'vitest';
import { playOut, playRandom } from './bot';

describe('平衡性（机器人各打 20 局）', () => {
  const smart = Array.from({ length: 20 }, (_, i) => playOut(1000 + i));
  const rand = Array.from({ length: 20 }, (_, i) => playRandom(2000 + i));
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const title = (g: { over: string | null }) => g.over!.split('\n')[0];
  if (process.env.BALANCE_LOG) {
    console.log('smart', smart.map(title), smart.map(g => g.stats.ok));
    console.log('random', rand.map(title), rand.map(g => g.stats.ok));
  }

  it('每局都能结束', () => { [...smart, ...rand].forEach(g => expect(g.over).toBeTruthy()); });
  it('按性格认真玩：平均调成 9 件以上，多数能拿金牌', () => {
    expect(avg(smart.map(g => g.stats.ok))).toBeGreaterThanOrEqual(9);
    expect(smart.filter(g => title(g) === '金牌和事佬').length).toBeGreaterThanOrEqual(10);
  });
  it('乱点：调成的少，拿不到金牌（选择有分量）', () => {
    expect(avg(rand.map(g => g.stats.ok))).toBeLessThan(avg(smart.map(g => g.stats.ok)) / 2);
    expect(rand.some(g => title(g) === '金牌和事佬')).toBe(false);
  });
  it('认真玩不会破产', () => { smart.forEach(g => expect(g.funds).toBeGreaterThan(0)); });
});
