// 平衡性机器人：用合理但不作弊的打法跑完一局，检验数值是否可玩。
import { CASE_MAP } from '../src/cases';
import * as E from '../src/engine';
import type { CaseState, Difficulty, Game, Strategy } from '../src/types';

const BEST: Record<string, Strategy> = { 强势型: 'account', 算计型: 'account', 委屈型: 'empathy', 固执型: 'reason', 冲动型: 'empathy', 和事佬: 'empathy' };

function bestPicks(c: CaseState): number[] | null {
  const d = CASE_MAP[c.id];
  let best: number[] | null = null; let bestScore = -1e9;
  for (let n = 0; n < 256; n++) {
    const picks = [0, 1, 2, 3].map(i => (n >> (i * 2)) & 3);
    if (picks.some((p, i) => { const l = d.slots[i].opts[p].lock; return l && !c.clues.includes(l); })) continue;
    const a = E.assess({ ...c, picks });
    const m = Math.min(a.sat[0] - a.need[0], a.sat[1] - a.need[1]);
    const score = m * 10 + a.clarity * 5 + a.feasibility * 3;
    if (score > bestScore) { bestScore = score; best = picks; }
  }
  return best;
}

/** 走一步：返回新状态；没有可做的事就歇一个时段。 */
let noise = 0; let nr = 1;
const slip = () => { nr = (nr * 1103515245 + 12345) & 0x7fffffff; return (nr % 1000) / 1000 < noise; };
const pickR = <T,>(a: readonly T[]) => { nr = (nr * 1103515245 + 12345) & 0x7fffffff; return a[nr % a.length]; };

export function step(g: Game): Game {
  if (g.event) return E.resolveEvent(g, 0);
  // 面对面进行中：挑让对方情绪最低且不摔门的回话
  const inMeet = g.cases.find(c => c.meet);
  if (inMeet) {
    // 只按界面上能看到的性格提示选，不偷看结果
    const m = inMeet.meet!; const p = CASE_MAP[inMeet.id].parties[m.who].p;
    const pref = { 强势型: 'face', 算计型: 'account', 委屈型: 'empathy', 固执型: 'reason', 冲动型: 'empathy', 和事佬: 'face' }[p];
    if (slip()) return E.reply(g, inMeet.id, pickR(m.opts));
    return E.reply(g, inMeet.id, (m.opts.find(o => o === pref) ?? m.opts.find(o => o !== 'trap'))!);
  }
  const open = g.cases.filter(c => !c.closed).sort((a, b) => a.deadlineDay - b.deadlineDay);
  for (const c of open) {
    const d = CASE_MAP[c.id];
    if (d.transfer) return E.transfer(g, c.id, d.transfer.to);
    if (!c.opened) return E.accept(g, c.id);
    if (c.signed) {
      if (c.signed.reneged) return E.remind(g, c.id);
      if (g.day >= c.signed.dueDay) return E.followUp(g, c.id);
      continue;
    }
    const need = d.clues.filter(k => k.core && !c.clues.includes(k.id));
    if (need.length) return E.investigate(g, c.id, need[0].id);
    const hot = c.emotion[0] > 80 ? 0 : c.emotion[1] > 80 ? 1 : -1;
    if (hot >= 0) return E.cool(g, c.id, hot as 0 | 1);
    const low = c.trust[0] < 35 ? 0 : c.trust[1] < 35 ? 1 : -1;
    if (low >= 0 && c.points > 0) return E.talk(g, c.id, low as 0 | 1, slip() ? pickR(['reason', 'empathy', 'account'] as const) : BEST[d.parties[low].p]);
    const picks = bestPicks(c);
    if (!picks) continue;
    let n = g; picks.forEach((p, i) => { n = E.pick(n, c.id, i, p); });
    const a = E.assess(n.cases.find(x => x.id === c.id)!);
    if (a.sat[0] < a.need[0] || a.sat[1] < a.need[1]) {
      if (c.points > 0) { const w = a.sat[0] - a.need[0] < a.sat[1] - a.need[1] ? 0 : 1; return E.talk(n, c.id, w as 0 | 1, BEST[d.parties[w].p]); }
      continue;
    }
    return E.startMeeting(n, c.id);
  }
  return E.tick(g);
}

/** noise：每个决定有多大概率随手乱选（0 = 高手，0.3 = 普通玩家）。 */
export function playOut(seed: number, diff: Difficulty = 'normal', slipRate = 0): Game {
  noise = slipRate; nr = seed;
  let g = E.closeTutorial(E.startGame(E.newGame(seed, diff)));
  g = E.hire(g, 'he');
  for (let i = 0; i < 2000 && !g.over; i++) {
    if (g.day === 7 && !g.staff.chen) g = E.hire(g, 'chen');
    g = step(g);
  }
  return g;
}

/** 随手乱点的玩家：随机做一件合法的事。 */
export function playRandom(seed: number): Game {
  let g = E.closeTutorial(E.startGame(E.newGame(seed)));
  let r = seed;
  const rnd = (n: number) => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r % n; };
  for (let i = 0; i < 3000 && !g.over; i++) {
    if (g.event) { g = E.resolveEvent(g, rnd(g.event.choices.length)); continue; }
    const m = g.cases.find(c => c.meet);
    if (m) { g = E.reply(g, m.id, m.meet!.opts[rnd(m.meet!.opts.length)]); continue; }
    const open = g.cases.filter(c => !c.closed);
    const c = open[rnd(open.length + 1)];
    if (!c) { g = E.tick(g); continue; }
    const d = CASE_MAP[c.id];
    if (d.transfer) { g = E.transfer(g, c.id, rnd(2) ? d.transfer.to : E.AGENCIES[rnd(3)]); continue; }
    if (!c.opened) { g = E.accept(g, c.id); continue; }
    if (c.signed) { g = c.signed.reneged ? E.remind(g, c.id) : g.day >= c.signed.dueDay ? E.followUp(g, c.id) : E.tick(g); continue; }
    const a = rnd(4);
    if (a === 0) { const k = d.clues[rnd(d.clues.length)]; g = c.clues.includes(k.id) ? E.tick(g) : E.investigate(g, c.id, k.id); }
    else if (a === 1 && c.points > 0) g = E.talk(g, c.id, rnd(2) as 0 | 1, (['reason', 'empathy', 'account'] as const)[rnd(3)]);
    else {
      for (let i2 = 0; i2 < 4; i2++) { const o = rnd(4); const l = d.slots[i2].opts[o].lock; g = E.pick(g, c.id, i2, l && !c.clues.includes(l) ? 2 : o); }
      g = E.startMeeting(g, c.id);
      if (!g.cases.find(x => x.id === c.id)!.meet) g = E.tick(g);
    }
  }
  return g;
}
