import { describe, expect, it } from 'vitest';
import { CASES, CASE_MAP } from '../src/cases';
import * as E from '../src/engine';
import type { CaseState, Game } from '../src/types';

const fresh = (seed = 42) => E.closeTutorial(E.startGame(E.newGame(seed)));
const get = (g: Game, id: string) => g.cases.find(c => c.id === id)!;
const mediable = CASES.filter(c => !c.transfer);
const blank = (id: string, over: Partial<CaseState> = {}): CaseState => ({
  id, opened: true, closed: false, deadlineDay: 99, clues: [], emotion: [50, 50], trust: [0, 0],
  points: 4, picks: [null, null, null, null], engaged: true, ...over,
});

describe('案件数据', () => {
  it('每件可调解的案子都有 4 个条款、每条 4 个选项，锁指向存在的线索', () => {
    for (const d of mediable) {
      expect(d.slots).toHaveLength(4);
      d.slots.forEach(s => expect(s.opts).toHaveLength(4));
      d.slots.flatMap(s => s.opts).forEach(o => { if (o.lock) expect(d.clues.map(k => k.id)).toContain(o.lock); });
    }
  });

  it('验收 §12.3：每件案子至少有 2 条可行解', () => {
    for (const d of mediable) {
      const c = blank(d.id, { clues: d.clues.map(k => k.id), emotion: [40, 40], trust: [70, 70] });
      let ok = 0;
      for (let n = 0; n < 256; n++) {
        c.picks = [0, 1, 2, 3].map(i => (n >> (i * 2)) & 3);
        const a = E.assess(c);
        if (a.sat[0] >= a.need[0] && a.sat[1] >= a.need[1]) ok++;
      }
      expect(ok, d.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('验收 §12.3：调查和沟通会改变结果（不调查就签不下来）', () => {
    for (const d of mediable) {
      const picks = d.slots.map(s => s.opts.findIndex(o => !o.lock && o.a === 1 && o.b === 1)).map(i => (i < 0 ? 2 : i));
      const a = E.assess(blank(d.id, { picks }));
      expect(a.sat[0] >= a.need[0] && a.sat[1] >= a.need[1], d.id).toBe(false);
    }
  });
});

describe('流程', () => {
  it('C01 能完整调完：受理 → 取证 → 沟通 → 面对面 → 签字', () => {
    let g = fresh();
    g = E.accept(g, 'C01');
    g = E.investigate(g, 'C01', 'k1');
    g = E.investigate(g, 'C01', 'k2');
    g = E.talk(g, 'C01', 0, 'empathy');
    g = E.talk(g, 'C01', 0, 'empathy');
    g = E.talk(g, 'C01', 1, 'reason');
    g = E.talk(g, 'C01', 1, 'reason');
    for (let i = 0; i < 4; i++) g = E.pick(g, 'C01', i, 3);
    g = E.startMeeting(g, 'C01');
    for (let r = 0; r < 3 && get(g, 'C01').meet; r++) {
      const m = get(g, 'C01').meet!;
      const want = CASE_MAP.C01.parties[m.who].p === '委屈型' ? 'empathy' : 'reason';
      g = E.reply(g, 'C01', m.opts.includes(want) ? want : m.opts.find(o => o !== 'trap')!);
    }
    expect(get(g, 'C01').signed).toBeTruthy();
  });

  it('沟通后记下反应：分数、情绪变化和一句台词，供表情与飘字使用', () => {
    let g = E.accept(fresh(), 'C01');
    g = E.talk(g, 'C01', 0, 'reason'); // 张阿姨是委屈型，讲理会激怒她
    const r = get(g, 'C01').react![0]!;
    expect(r.score).toBeLessThan(0);
    expect(r.de).toBeGreaterThan(0);
    expect(r.line).toBeTruthy();
    g = E.talk(g, 'C01', 0, 'empathy');
    expect(get(g, 'C01').react![0]!.n).toBeGreaterThan(r.n);
    expect(get(g, 'C01').react![0]!.de).toBeLessThan(0);
  });

  it('情绪过高时面对面被打断', () => {
    let g = E.accept(fresh(), 'C01');
    get(g, 'C01').emotion = [90, 40];
    for (let i = 0; i < 4; i++) g = E.pick(g, 'C01', i, 3);
    g = E.startMeeting(g, 'C01');
    expect(get(g, 'C01').meet).toBeUndefined();
    expect(g.slot).toBe(1);
  });

  it('转办：选错扣口碑不结案，选对结案并给补贴', () => {
    let g = fresh();
    while (g.day < 8) g = E.skipDay(g);
    g.event = null;
    const funds = g.funds;
    g = E.transfer(g, 'T01', '人民法院');
    expect(get(g, 'T01').closed).toBe(false);
    g = E.transfer(g, 'T01', '劳动监察');
    expect(get(g, 'T01').result).toBe('transfer');
    expect(g.funds).toBe(funds + 100);
  });

  it('一件都不接，结局不会是金牌', () => {
    let g = fresh();
    while (!g.over) g = g.event ? E.resolveEvent(g, 0) : E.skipDay(g);
    expect(g.over).not.toMatch(/金牌/);
    expect(g.stats.ignored).toBeGreaterThan(10);
  });

  it('同一种子随机结果一样（读档不能刷运气）', () => {
    const a = fresh(7);
    const b = fresh(7);
    expect([E.rand(a), E.rand(a)]).toEqual([E.rand(b), E.rand(b)]);
  });

  it('陈伯每周最多出马 2 次', () => {
    let g = fresh();
    while (g.day < 7) g = E.skipDay(g);
    g.event = null;
    g = E.hire(g, 'chen');
    const id = g.cases.find(c => !CASE_MAP[c.id].transfer && !c.closed)!.id;
    g = E.accept(g, id);
    g = E.askChen(g, id, 0);
    g = E.askChen(g, id, 1);
    g = E.askChen(g, id, 0);
    expect(g.chenWeek.n).toBe(2);
  });

  it('旧存档读进来能补齐新字段', () => {
    const store: Record<string, string> = {};
    globalThis.localStorage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => { store[k] = v; },
      removeItem: (k: string) => { delete store[k]; },
    } as unknown as Storage;
    const old = JSON.parse(JSON.stringify(fresh()));
    delete old.staff.chen;
    delete old.chenWeek;
    delete old.seed;
    E.save(old);
    const g = E.load()!;
    expect(g.staff.chen).toBe(false);
    expect(g.chenWeek).toEqual({ week: 0, n: 0 });
    expect(typeof g.seed).toBe('number');
  });
});

describe('v0.7', () => {
  it('每局抽 11 件可调解案件 + C01 + 2 件转办，不重复，难度按天递增', () => {
    for (const seed of [1, 2, 3, 99]) {
      const s = E.buildSchedule(seed);
      const ids = s.map(x => x[1]);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).toContain('C01'); expect(ids).toContain('T01'); expect(ids).toContain('T02');
      expect(s.length).toBe(14);
      const diffs = s.filter(x => !CASE_MAP[x[1]].transfer).map(x => CASE_MAP[x[1]].diff);
      expect([...diffs].sort()).toEqual(diffs);
    }
    expect(E.buildSchedule(1)).not.toEqual(E.buildSchedule(2));
  });

  it('理争点：正确选项就是隐情，说中给满意度 +1', () => {
    for (const d of CASES.filter(c => !c.transfer)) {
      for (const i of [0, 1] as const) {
        const co = E.careOptions(blank(d.id), i);
        expect(co.opts).toHaveLength(3);
        expect(co.opts[co.correct]).toBe(d.parties[i].secret);
      }
    }
    let g = E.accept(fresh(), 'C01');
    const before = E.assess(get(g, 'C01')).sat[0];
    g = E.setCare(g, 'C01', 0, E.careOptions(get(g, 'C01'), 0).correct);
    expect(E.assess(get(g, 'C01')).sat[0]).toBe(before + 1);
  });

  it('难度改变期限与门槛', () => {
    const e = E.startGame(E.newGame(5, 'easy')), h = E.startGame(E.newGame(5, 'hard'));
    expect(e.cases[0].deadlineDay).toBeGreaterThan(h.cases[0].deadlineDay);
    expect(E.assess(h.cases[0]).need[0]).toBeGreaterThan(E.assess(e.cases[0]).need[0]);
  });
});
