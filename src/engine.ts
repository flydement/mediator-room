import { ARRIVALS, CASES, CASE_MAP, SCHEDULE_DAYS } from './cases';
import type { CaseState, Difficulty, Game, GameEvent, Meeting, Personality, ReplyKey, Strategy } from './types';

export const SLOT_NAMES = ['上午', '下午', '晚上'];
export const STRATEGY: Record<Strategy, { name: string; hint: string }> = {
  reason: { name: '说理讲法', hint: '用证据压低不合理预期。算计型、固执型吃这套，委屈型会被激怒。' },
  empathy: { name: '共情拉家常', hint: '降情绪、问出隐情。委屈型、固执型、冲动型有效，强势型觉得你偏袒。' },
  account: { name: '算账给方案', hint: '把诉求换成分期、折抵、分摊。算计型最吃，冲动型听不进。' },
};
const TABLE: Record<Strategy, Record<Personality, number>> = {
  reason: { 强势型: -1, 算计型: 2, 委屈型: -2, 固执型: 1, 冲动型: -1, 和事佬: 1 },
  empathy: { 强势型: -1, 算计型: 0, 委屈型: 2, 固执型: 1, 冲动型: 1, 和事佬: 1 },
  account: { 强势型: 1, 算计型: 2, 委屈型: 0, 固执型: 1, 冲动型: -1, 和事佬: 1 },
};
export const PERSONA_TIP: Record<Personality, string> = {
  强势型: '要面子。给台阶、单独沟通；别当众反驳。',
  算计型: '爱算账。把账算清、给折抵；别空口讲情。',
  委屈型: '要理解。先共情，让他说完；别打断。',
  固执型: '认死理。用权威证据或信任的人；别硬压。',
  冲动型: '一激就炸。先降温；别火上浇油。',
  和事佬: '愿让步但怕丢脸。私下给方案。',
};
const SUBSIDY = { 1: 200, 2: 400, 3: 800 } as const;
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/** 记下当事人的反应：分数、情绪变化、信任变化。界面据此换表情、放特效。 */
function mark(c: CaseState, who: 0 | 1, score: number, e0: number, t0: number, line?: string) {
  const r = c.react ?? [null, null];
  const n = Math.max(r[0]?.n ?? 0, r[1]?.n ?? 0) + 1;
  r[who] = { n, score, de: c.emotion[who] - e0, dt: c.trust[who] - t0, line };
  c.react = r;
}
const REACT_LINES: Record<number, string[]> = {
  2: ['……嗯。你这么说，我心里好受点。', '这话说到我心坎上了。', '行，我听你的。'],
  1: ['行吧，你接着说。', '……也有点道理。', '那你说说看。'],
  0: ['……', '哼。', '再说吧。'],
  [-1]: ['你这话我不爱听。', '说得轻巧。', '这跟我有什么关系？'],
  [-2]: ['你这是向着谁说话呢！', '我不谈了！', '你根本不懂！'],
};
export const reactLine = (score: number, n: number) => { const l = REACT_LINES[Math.max(-2, Math.min(2, score))]; return l[n % l.length]; };

/** mulberry32：存进存档，读档后结果一样，不能靠读档刷运气。 */
export function rand(g: Game): number {
  let t = (g.seed = (g.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const FIXED_EVENTS: Record<number, GameEvent> = {
  5: { id: 'e1', title: '调解中被录像发群', text: '有人把你和当事人的谈话拍了发进业主群，评论区很热闹。', choices: [
    { label: '主动发一条说明，引导正面传播', effect: 'rep+4' }, { label: '不理会，继续办案', effect: 'rep-2' }] },
  9: { id: 'e2', title: '调解员被投诉', text: '有居民投诉你“偏袒”一方，街道来问情况。', choices: [
    { label: '道歉复盘，把过程整理成文字', effect: 'rep+2;funds-100' }, { label: '解释清楚就行', effect: 'rep+0' }, { label: '硬扛，不回应', effect: 'rep-5' }] },
  13: { id: 'e3', title: '法院诉调对接邀约', text: '法院想把一件物业纠纷委托给你，补贴高，但要求也高。', choices: [
    { label: '接下来，整理材料', effect: 'funds+400;rep+3;slot' }, { label: '婉拒，专心手头的案子', effect: 'rep+0' }] },
  17: { id: 'e4', title: '街道突击检查', text: '街道来看卷宗是否规范、制度是否上墙。', choices: [
    { label: '连夜整理卷宗、补上墙制度', effect: 'rep+5;funds-100;slot' }, { label: '糊弄过去', effect: 'rep-4;funds-200' }] },
  22: { id: 'e5', title: '邻里节活动', text: '社区办“普法集市”，邀请你摆个调解摊位。', choices: [
    { label: '摆摊，花一个时段宣传调解', effect: 'rep+6;slot' }, { label: '没空，不参加', effect: 'rep+0' }] },
  26: { id: 'e6', title: '同区新开“金牌调解室”', text: '隔壁街道新开一间调解室，可能分走案源。', choices: [
    { label: '主动上门交流合作', effect: 'rep+4' }, { label: '做出自己的特色，不理会', effect: 'rep+2' }] },
};

// 条件事件：满足条件的第一个未发生事件，在没有固定事件的日子触发
const COND_EVENTS: GameEvent[] = [
  { id: 'e7', title: '网红博主来拍', text: '一位本地博主想拍“和事佬的一天”。能涨知名度，也可能被说“和稀泥”。',
    when: g => g.rep >= 60 && g.day >= 10, choices: [
      { label: '配合拍摄，当事人一律打码', effect: 'rep+8' }, { label: '只拍调解室环境，不拍当事人', effect: 'rep+3' }, { label: '婉拒', effect: 'rep+0' }] },
  { id: 'e8', title: '调解案例入选汇编', text: '区司法局想把你的案子编进《人民调解案例汇编》，还邀请你去讲一堂课。',
    when: g => g.rep >= 100, choices: [
      { label: '花一个时段写案例总结，去讲课', effect: 'rep+10;funds+500;slot' }, { label: '太忙，下次吧', effect: 'rep+0' }] },
  { id: 'e9', title: '街道临时活动经费', text: '街道看到调解室账上吃紧，问你要不要申请一笔临时活动经费。',
    when: g => g.funds < 1500, choices: [
      { label: '写申请，说明用途', effect: 'funds+1500;slot' }, { label: '咬牙撑着', effect: 'rep+0' }] },
];
export const EVENTS = { fixed: FIXED_EVENTS, cond: COND_EVENTS };

export const DIFFICULTY: Record<Difficulty, { name: string; desc: string; need: number; deadline: number; trap: number; emotion: number; points: number }> = {
  easy: { name: '轻松', desc: '期限更长，当事人更好说话。适合先看故事。', need: -1, deadline: 3, trap: 12, emotion: -10, points: 4 },
  normal: { name: '标准', desc: '按设计文档的基准数值。', need: 0, deadline: 0, trap: 20, emotion: 0, points: 4 },
  hard: { name: '较难', desc: '期限短、火气大、决策点少，签字门槛更高。', need: 3, deadline: -4, trap: 28, emotion: 12, points: 3 },
};

/** 按种子抽本局案件：每个到达日从同难度的案件池里挑，不重复。 */
export function buildSchedule(seed: number, difficulty: Difficulty = 'normal'): [number, string][] {
  const tmp = { seed } as Game;
  const pools: Record<number, string[]> = { 1: [], 2: [], 3: [] };
  CASES.filter(c => !c.transfer && c.id !== 'C01').forEach(c => pools[c.diff].push(c.id));
  for (const k of [1, 2, 3]) pools[k] = pools[k].map(id => [rand(tmp), id] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const out: [number, string][] = [[1, 'C01'], [8, 'T01'], [16, 'T02']];
  // 轻松少几件；较难案源更密（文档 §8.2：成长期起月接案量上升）
  const days = difficulty === 'easy' ? SCHEDULE_DAYS.filter((_, i) => i % 4 !== 3)
    : difficulty === 'hard' ? [...SCHEDULE_DAYS, { day: 3, diff: 1 as const }, { day: 6, diff: 1 as const }, { day: 10, diff: 2 as const }, { day: 12, diff: 2 as const }, { day: 20, diff: 3 as const }] : SCHEDULE_DAYS;
  for (const s of days) { const id = pools[s.diff].shift(); if (id) out.push([s.day, id]); }
  return out.sort((a, b) => a[0] - b[0]);
}

export function newGame(seed = Date.now() & 0x7fffffff, difficulty: Difficulty = 'normal'): Game {
  return {
    difficulty, schedule: buildSchedule(seed, difficulty),
    seed, half: false, tutorialSeen: false, chenWeek: { week: 0, n: 0 },
    day: 1, slot: 0, funds: 5000, rep: 0, credits: 2, cases: [], log: ['3 月 1 日，调解室开张。街道提供了 30㎡ 活动室，网格员很快会送案子来。'],
    staff: { zhou: false, he: false, chen: false }, stats: { accepted: 0, ok: 0, fail: 0, perfOk: 0, perfAll: 0, ignored: 0, fairSum: 0, fairN: 0 },
    event: null, over: null, selected: null, eventsDone: [],
  };
}

export const WEEK = '一二三四五六日';
export const weekday = (day: number) => (day - 1) % 7; // 3 月 1 日按周一算
export const dateStr = (day: number) => `3 月 ${Math.min(day, 30)} 日`;
export const dayNote = (day: number) => ({ 0: '网格员例会', 2: '律师坐班：说理讲法 +1', 4: '法院诉调对接：司法确认不耗时段', 5: '周末：在家率高' } as Record<number, string>)[weekday(day)] ?? '';
export const repLevel = (rep: number) => rep >= 700 ? 5 : rep >= 350 ? 4 : rep >= 150 ? 3 : rep >= 50 ? 2 : 1;
export const REP_NAMES = ['', '巷口调解室', '街道调解工作站', '区级金牌调解室', '市域治理样本', '全国模范调解室'];

function say(g: Game, s: string) { g.log.unshift(`[${dateStr(g.day)} ${SLOT_NAMES[g.slot]}] ${s}`); g.log.length = Math.min(g.log.length, 80); }

function applyEffect(g: Game, effect: string) {
  for (const part of effect.split(';')) {
    const m = part.match(/^(rep|funds)([+-]\d+)$/);
    if (m) { if (m[1] === 'rep') g.rep = Math.max(0, g.rep + Number(m[2])); else g.funds += Number(m[2]); }
    if (part === 'slot') useSlot(g);
  }
}

export function resolveEvent(g0: Game, idx: number): Game {
  const g = clone(g0);
  if (!g.event) return g;
  const ch = g.event.choices[idx];
  say(g, `事件「${g.event.title}」：${ch.label}（${ch.effect.replace(';', '，')}）`);
  g.eventsDone.push(g.event.id);
  g.event = null;
  applyEffect(g, ch.effect);
  return g;
}

export function arrivalsFor(g: Game, day: number): string[] { return (g.schedule ?? ARRIVALS).filter(a => a[0] === day).map(a => a[1]); }

function newCaseState(id: string, day: number, g: Game): CaseState {
  const d = CASE_MAP[id]; const df = DIFFICULTY[g.difficulty ?? 'normal'];
  return { id, needMod: df.need, opened: false, closed: false, deadlineDay: day + Math.max(4, d.deadline + df.deadline), clues: [], emotion: [clamp(d.parties[0].emotion + df.emotion), clamp(d.parties[1].emotion + df.emotion)],
    trust: [0, 0], points: df.points, picks: [null, null, null, null], engaged: false };
}

/** 用掉一个时段；晚上结束后进入次日。 */
export function useSlot(g: Game) {
  g.half = false;
  g.slot += 1;
  if (g.slot >= 3) { g.slot = 0; nextDay(g); }
}

/** 用掉半个时段（文档 §3.1：走访、分开谈、回访各 0.5 时段）。 */
export function useHalf(g: Game) {
  if (g.half) useSlot(g); else g.half = true;
}

export function skipSlot(g0: Game): Game { const g = clone(g0); say(g, '整理卷宗，喝了口茶。'); useSlot(g); return g; }
export function skipDay(g0: Game): Game { const g = clone(g0); say(g, '收工，把今天的事记进日志。'); g.slot = 0; g.half = false; nextDay(g); return g; }

function nextDay(g: Game) {
  g.day += 1;
  if (g.day > 30) { finish(g); return; }
  for (const c of g.cases) {
    if (c.closed) continue;
    if (!c.signed) {
      // 情绪随时间自然回落，临近期限时升高
      const near = c.deadlineDay - g.day <= 2;
      c.emotion = c.emotion.map(e => clamp(e + (near ? 4 : -2))) as [number, number];
      if (c.opened) c.points = Math.min(DIFFICULTY[g.difficulty ?? 'normal'].points, c.points + 1); // 新一天可再约谈
      if (g.day > c.deadlineDay) {
        closeCase(g, c, 'timeout', c.opened ? '拖过了期限' : '一直没受理');
        say(g, CASE_MAP[c.id].transfer ? `「${CASE_MAP[c.id].title}」没人接手，当事人自己去找了别的部门，口碑 −2。` : `案件「${CASE_MAP[c.id].title}」超过期限，当事人放弃了调解。`);
        if (CASE_MAP[c.id].transfer) g.rep = Math.max(0, g.rep - 2);
      }
    }
  }
  if (g.day % 7 === 0) { g.credits += 1; }
  for (const id of arrivalsFor(g, g.day)) {
    g.cases.push(newCaseState(id, g.day, g)); say(g, `网格员送来新案件：「${CASE_MAP[id].title}」。`);
  }
  const ev = FIXED_EVENTS[g.day] ?? COND_EVENTS.find(e => !g.eventsDone.includes(e.id) && e.when?.(g));
  if (ev && !g.eventsDone.includes(ev.id)) { const { when: _w, ...plain } = ev; g.event = plain; }
}

export function selectCase(g0: Game, id: string | null): Game { return { ...g0, selected: id }; }

export function startGame(g0: Game): Game {
  const g = clone(g0);
  for (const id of arrivalsFor(g, 1)) g.cases.push(newCaseState(id, 1, g));
  g.selected = g.cases[0]?.id ?? null;
  return g;
}

export function accept(g0: Game, id: string): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!;
  if (c.opened) return g;
  c.opened = true; c.engaged = true; g.stats.accepted += 1;
  say(g, `受理「${CASE_MAP[id].title}」，登记了双方的诉求。`);
  return g;
}

export function investigate(g0: Game, id: string, clueId: string): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!;
  if (c.clues.includes(clueId) || c.closed) return g;
  const clue = CASE_MAP[id].clues.find(x => x.id === clueId)!;
  c.clues.push(clueId); c.engaged = true;
  say(g, `${clue.kind}：${clue.label}。${clue.text}`);
  useHalf(g);
  return g;
}

export function talk(g0: Game, id: string, who: 0 | 1, s: Strategy): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!; const d = CASE_MAP[id];
  if (c.points <= 0 || c.closed) return g;
  const p = d.parties[who];
  let score = TABLE[s][p.p];
  if (s === 'reason' && c.clues.filter(k => CASE_MAP[id].clues.find(x => x.id === k)?.core).length >= 2) score += 1;
  if (s === 'reason' && g.staff.zhou) score += 1;
  if (s === 'reason' && weekday(g.day) === 2) score += 1;
  if (s === 'empathy' && g.staff.he) score += 1;
  score = Math.max(-2, Math.min(2, score));
  c.points -= 1; c.engaged = true;
  const e0 = c.emotion[who], t0 = c.trust[who];
  c.emotion[who] = clamp(c.emotion[who] - score * 10);
  c.trust[who] = clamp(c.trust[who] + score * 10 + 5);
  let extra = '';
  if (c.trust[who] >= 40 && !c.clues.includes(`s${who}`)) { c.clues.push(`s${who}`); extra = `${p.name}说出了心里话：${p.secret}。`; }
  const mood = score >= 2 ? '听进去了' : score === 1 ? '有些松动' : score === 0 ? '没什么反应' : score === -1 ? '有点不高兴' : '被激怒了';
  mark(c, who, score, e0, t0, extra ? `其实……${p.secret}。` : reactLine(score, g.day + c.points));
  say(g, `对${p.name}用「${STRATEGY[s].name}」：${mood}。${extra}`);
  useHalf(g);
  return g;
}

export function cool(g0: Game, id: string, who: 0 | 1): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!;
  const e0 = c.emotion[who]; c.emotion[who] = clamp(c.emotion[who] - 25); c.engaged = true;
  mark(c, who, 1, e0, c.trust[who], '（喝了口水，长出一口气）');
  say(g, `请${CASE_MAP[id].parties[who].name}坐下来喝杯水，冷静了一会儿。`);
  useHalf(g);
  return g;
}

export function keyPerson(g0: Game, id: string, who: 0 | 1): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!;
  if (g.credits <= 0) return g;
  g.credits -= 1; c.engaged = true;
  const e0 = c.emotion[who], t0 = c.trust[who];
  c.emotion[who] = clamp(c.emotion[who] - 15); c.trust[who] = clamp(c.trust[who] + 12);
  mark(c, who, 1, e0, t0, `既然${CASE_MAP[id].keyPerson}都开口了……`);
  say(g, `请来${CASE_MAP[id].keyPerson}劝${CASE_MAP[id].parties[who].name}，效果不错（关系点 −1）。`);
  useSlot(g);
  return g;
}

export interface Assessment { sat: [number, number]; need: [number, number]; clarity: number; feasibility: number; fairness: number; complete: boolean }
export function assess(c: CaseState, bonus = 0): Assessment {
  const d = CASE_MAP[c.id];
  let sa = 0, sb = 0, clear = 0, feas = 0, n = 0;
  d.slots.forEach((s, i) => {
    const p = c.picks[i]; if (p === null) return;
    const o = s.opts[p]; sa += o.a; sb += o.b; clear += o.c; n += 1;
    feas += o.lock || o.c === 0 ? (o.lock ? 1 : 0.4) : 0.8;
  });
  const tb = (t: number) => Math.min(2, Math.floor(t / 35));
  const ua = c.clues.includes('s1') ? 1 : 0; // 知道对方的难处，更愿意让步
  const ub = c.clues.includes('s0') ? 1 : 0;
  const cb = (i: 0 | 1) => (c.care?.[i] != null && c.care[i] === careOptions(c, i).correct ? 1 : 0); // 说中心结
  const sat: [number, number] = [sa + tb(c.trust[0]) + ua + bonus + cb(0), sb + tb(c.trust[1]) + ub + bonus + cb(1)];
  const base = 3 + d.diff + (c.needMod ?? 0);
  const need: [number, number] = [base + (c.emotion[0] > 60 ? 1 : 0), base + (c.emotion[1] > 60 ? 1 : 0)];
  return { sat, need, clarity: n ? clear / n : 0, feasibility: n ? feas / n : 0, fairness: n ? 1 - Math.min(1, Math.abs(sa - sb) / 8) : 0, complete: n === d.slots.length };
}

export function pick(g0: Game, id: string, slotIdx: number, opt: number | null): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!; c.picks[slotIdx] = opt; return g;
}

export const REPLY: Record<ReplyKey, string> = {
  empathy: '先认一句委屈：“这事搁谁身上都难受。”',
  reason: '把话拉回事实：“咱们先看看证据怎么说。”',
  account: '算笔明白账：“钱和时间，我们一条条列清楚。”',
  face: '给个台阶：“您是讲理的人，街坊都知道。”',
  trap: '',
};
const TRAPS = ['“这点事，至于吗？”', '“你先别激动！听我说。”', '“要我说，你也有不对。”'];
const FACE: Record<Personality, number> = { 强势型: 2, 算计型: -1, 委屈型: 0, 固执型: 0, 冲动型: 0, 和事佬: 2 };
const shuffle = <T,>(g: Game, a: T[]) => a.map(v => [rand(g), v] as const).sort((x, y) => x[0] - y[0]).map(x => x[1]);

function meetRound(g: Game, c: CaseState, round: number, mood: number, history: Meeting["history"]): Meeting {
  const d = CASE_MAP[c.id];
  const who: 0 | 1 = round === 0 ? 0 : round === 1 ? 1 : (c.emotion[0] >= c.emotion[1] ? 0 : 1);
  const p = d.parties[who];
  const line = round === 0 ? `“${p.claim}。今天必须给个说法！”`
    : round === 1 ? `“${p.claim}。凭什么都怪我？”`
    : c.clues.includes(`s${who}`) ? `（声音低下来）“其实……${p.secret}。”` : '“反正我的难处，没人在乎。”';
  const opts = shuffle(g, [...shuffle<ReplyKey>(g, ['empathy', 'reason', 'account', 'face']).slice(0, 3), 'trap' as ReplyKey]);
  return { round, who, line, opts, mood, history };
}
export const trapText = (m: Meeting) => TRAPS[m.round % TRAPS.length];

/** 开始面对面：情绪 >80 会被打断。之后 3 个对话回合，最后请双方签字。 */
export function startMeeting(g0: Game, id: string): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!; const d = CASE_MAP[id];
  if (!assess(c).complete || c.signed || c.closed || c.meet) return g;
  c.engaged = true;
  if (Math.max(...c.emotion) > 80) {
    const who = c.emotion[0] > c.emotion[1] ? 0 : 1;
    const e0 = c.emotion[who];
    c.emotion = c.emotion.map(e => clamp(e + 5)) as [number, number];
    mark(c, who, -2, e0, c.trust[who], '（拍桌子）我不跟他坐一张桌子！');
    say(g, `${d.parties[who].name}情绪太激动，一进门就拍桌子走了。先降温再约。`);
    useSlot(g); return g;
  }
  c.meet = meetRound(g, c, 0, 0, []);
  return g;
}

export function reply(g0: Game, id: string, key: ReplyKey): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!; const d = CASE_MAP[id];
  const m = c.meet; if (!m) return g;
  const p = d.parties[m.who]; const other = (1 - m.who) as 0 | 1;
  let score: number;
  if (key === 'trap') score = -2;
  else if (key === 'face') score = FACE[p.p];
  else {
    score = TABLE[key][p.p];
    if (key === 'reason' && d.clues.filter(k => k.core && !k.id.startsWith('s') && c.clues.includes(k.id)).length >= 2) score += 1;
    if (key === 'reason' && weekday(g.day) === 2) score += 1;
  }
  if (key === 'empathy' && g.staff.he) score += 1;
  score = Math.max(-2, Math.min(2, score));
  const e0 = c.emotion[m.who], t0 = c.trust[m.who];
  c.emotion[m.who] = clamp(c.emotion[m.who] - score * 8 + (key === 'trap' ? DIFFICULTY[g.difficulty ?? 'normal'].trap : 0), 0, 100);
  c.trust[m.who] = clamp(c.trust[m.who] + score * 5);
  if (key === 'empathy' && d.parties[other].p === '强势型') c.emotion[other] = clamp(c.emotion[other] + 6); // 被认为偏袒
  const text = key === 'trap' ? trapText(m) : REPLY[key];
  const rl = reactLine(score, m.round + g.day);
  mark(c, m.who, score, e0, t0, rl);
  const history = [...m.history, { who: m.who, text: m.line }, { who: 'me' as const, text }, { who: m.who, text: rl }];
  if (c.emotion[m.who] >= 100) {
    c.emotion[m.who] = 90; c.meet = undefined; g.rep = Math.max(0, g.rep - 2);
    say(g, `面对面时${p.name}摔门走了（口碑 −2）。一句话能点燃一间屋，下次先降温。`);
    useSlot(g); return g;
  }
  const mood = m.mood + score;
  if (m.round < 2) { c.meet = meetRound(g, c, m.round + 1, mood, history); return g; }
  c.meet = undefined;
  if (Math.max(...c.emotion) > 80) {
    say(g, `面对面谈到最后，${d.parties[c.emotion[0] > c.emotion[1] ? 0 : 1].name}气还没消，不肯签字。`);
    useSlot(g); return g;
  }
  const bonus = mood >= 4 ? 1 : mood <= -4 ? -3 : mood <= -2 ? -1 : 0;
  say(g, `面对面谈完，现场气氛${bonus > 0 ? '不错（双方各多让一步）' : bonus < 0 ? '很僵（双方更难让步）' : '一般'}。`);
  return doSign(g, c, bonus);
}

function doSign(g: Game, c: CaseState, bonus: number): Game {
  const d = CASE_MAP[c.id]; const a = assess(c, bonus);
  const refuse = [0, 1].filter(i => a.sat[i] < a.need[i]);
  if (refuse.length) {
    refuse.forEach(i => { const e0 = c.emotion[i]; c.emotion[i] = clamp(c.emotion[i] + 10); mark(c, i as 0 | 1, -1, e0, c.trust[i], '这个方案，我不签。'); });
    const names = refuse.map(i => d.parties[i as 0 | 1].name).join('、');
    const hint = refuse.map(i => `${d.parties[i as 0 | 1].name}的底线：${d.parties[i as 0 | 1].bottom}`).join('；');
    say(g, `${names}不肯签。${hint}。`);
    useSlot(g); return g;
  }
  c.signed = { day: g.day, dueDay: g.day + 3, clarity: a.clarity, feasibility: a.feasibility, fairness: a.fairness, margin: Math.min(a.sat[0] - a.need[0], a.sat[1] - a.need[1]) };
  g.stats.fairSum += a.fairness; g.stats.fairN += 1;
  say(g, `双方在协议上签了字。三天后回访履行情况。`);
  useSlot(g);
  return g;
}

function closeCase(g: Game, c: CaseState, result: NonNullable<CaseState['result']>, note?: string) {
  const d = CASE_MAP[c.id];
  c.closed = true; c.result = result; c.note = note ?? c.note;
  if (result === 'ok') {
    const bonus = SUBSIDY[d.diff]; g.funds += bonus; g.rep += 8 + d.diff * 4; g.stats.ok += 1;
    say(g, `「${d.title}」调解成功，以案定补 ¥${bonus}，口碑上升。`);
    if (g.stats.ok === 3) { g.rep += 10; say(g, '老人给调解室送来一面锦旗，口碑 +10。'); }
  } else if (result !== 'transfer') {
    if (c.opened) g.stats.fail += 1; else g.stats.ignored += 1; // 没人理的案子也算进考核
    if (c.engaged) { g.funds += 100; g.rep = Math.max(0, g.rep - 3); say(g, `「${d.title}」未能调成，按提供服务补 ¥100，口碑 −3。`); }
  }
}

/** 回访：到期日才能做。 */
export function followUp(g0: Game, id: string): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!; const d = CASE_MAP[id];
  if (!c.signed || c.closed || g.day < c.signed.dueDay) return g;
  g.stats.perfAll += 1;
  const p = clamp(0.4 + 0.3 * c.signed.clarity + 0.2 * c.signed.feasibility + 0.05 * Math.min(2, c.signed.margin) + (c.signed.confirmed ? 0.25 : 0), 0, 0.97);
  if (rand(g) < p) { g.stats.perfOk += 1; say(g, `回访：双方都按协议履行了。`); closeCase(g, c, 'ok', c.signed.confirmed ? '签约并司法确认，按时履行' : '签约后按时履行'); }
  else if (!c.signed.reneged) { c.signed.reneged = true; say(g, `回访：有一方口头答应却没做。需要再提醒一次（二次调解）。`); }
  else { say(g, `回访：仍没有履行，建议当事人申请司法确认或起诉。`); closeCase(g, c, 'fail', '签了协议但没履行，条款可能不够清楚'); }
  useHalf(g);
  return g;
}

export function remind(g0: Game, id: string): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!;
  if (!c.signed?.reneged || c.closed) return g;
  if (rand(g) < (c.signed.confirmed ? 0.85 : 0.55)) { g.stats.perfOk += 1; say(g, '二次调解后，对方补上了该做的事。'); closeCase(g, c, 'ok', '反悔后二次调解挽回'); }
  else { say(g, '二次调解仍没谈拢，只能引导对方走司法程序。'); closeCase(g, c, 'fail', '反悔后二次调解失败'); }
  useHalf(g);
  return g;
}

export function hire(g0: Game, who: 'zhou' | 'he' | 'chen'): Game {
  const g = clone(g0);
  if (g.staff[who]) return g;
  g.staff[who] = true;
  say(g, who === 'zhou' ? '小周入职：说理讲法效果 +1，月补贴 ¥3,500。' : who === 'he' ? '何社工入职：共情拉家常效果 +1，月补贴 ¥3,200。' : '陈伯答应帮忙：每周最多出马 2 次，每次补贴 ¥150。');
  return g;
}

export function monthly(g: Game) {
  const succ = g.stats.ok / Math.max(1, g.stats.ok + g.stats.fail + g.stats.ignored);
  const coef = Math.round((0.7 + 0.6 * succ) * 100) / 100;
  const income = Math.round(2500 * coef);
  const cost = 500 + (g.staff.zhou ? 3500 : 0) + (g.staff.he ? 3200 : 0);
  g.funds += income - cost;
  say(g, `月度结算：街道考核系数 ${coef}，购买服务费 +¥${income}，房租与补贴 −¥${cost}。`);
  return coef;
}

function finish(g: Game) {
  for (const c of g.cases) if (!c.closed) { closeCase(g, c, c.signed ? 'ok' : 'timeout', c.signed ? '年底前已签约，待回访' : c.opened ? '年底前没调完' : '一直没受理'); }
  const coef = monthly(g);
  const rate = g.stats.ok / Math.max(1, g.stats.accepted + g.stats.ignored);
  const perf = g.stats.perfOk / Math.max(1, g.stats.perfAll);
  let title = '撤点换人';
  if (coef >= 0.9 && g.funds >= 0) title = rate >= 0.8 && perf >= 0.8 && g.stats.ok >= 6 ? '金牌和事佬' : g.rep >= 100 ? '社区法治样本' : '街坊信得过的调解室';
  if (g.stats.ok >= 5 && coef < 0.9) title = '最难缠案的终点站';
  g.over = `${title}\n成功 ${g.stats.ok} 件 / 受理 ${g.stats.accepted} 件 / 没接 ${g.stats.ignored} 件，履行率 ${Math.round(perf * 100)}%，口碑 ${g.rep}，资金 ¥${g.funds}。`;
}

export function save(g: Game) { try { localStorage.setItem('mediator-room-save-v2', JSON.stringify(g)); } catch { /* ignore */ } }
export function load(): Game | null {
  try {
    const s = localStorage.getItem('mediator-room-save-v2'); if (!s) return null;
    const old = JSON.parse(s) as Partial<Game>; const base = newGame();
    // 旧存档缺的新字段用默认值补上
    return { ...base, ...old, difficulty: old.difficulty ?? 'normal', schedule: old.schedule ?? ARRIVALS, tutorialSeen: true, staff: { ...base.staff, ...old.staff }, stats: { ...base.stats, ...old.stats }, chenWeek: old.chenWeek ?? base.chenWeek };
  } catch { return null; }
}
export function clearSave() { try { localStorage.removeItem('mediator-room-save-v2'); } catch { /* ignore */ } }

/** 司法确认：口碑 ≥50 解锁，不收费，提高履行率。 */
export const CONFIRM_REP = 50;
export function judicialConfirm(g0: Game, id: string): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!;
  if (!c.signed || c.closed || c.signed.confirmed || g.rep < CONFIRM_REP) return g;
  c.signed.confirmed = true;
  const fri = weekday(g.day) === 4;
  say(g, `陪当事人去法院申请司法确认，协议有了强制执行力。${fri ? '（周五诉调对接日，当场办好）' : ''}`);
  if (!fri) useSlot(g);
  return g;
}

export const AGENCIES = ['派出所（公安）', '劳动监察', '人民法院'];
/** 转办：选对部门得转办补贴；硬调扣口碑。 */
export function transfer(g0: Game, id: string, to: string | null): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!; const d = CASE_MAP[id];
  if (c.closed || !d.transfer) return g;
  if (to === null) {
    c.opened = true; c.engaged = true; g.stats.accepted += 1; g.rep = Math.max(0, g.rep - 8);
    say(g, `硬接下「${d.title}」想调解，结果越闹越大。${d.transfer.why}口碑 −8。`);
    closeCase(g, c, 'fail', '不属于调解范围却硬调');
  } else if (to === d.transfer.to) {
    g.funds += 100; g.rep += 3;
    say(g, `把「${d.title}」转给${to}，并陪当事人办了手续。转办补贴 ¥100，口碑 +3。`);
    closeCase(g, c, 'transfer', `正确转给${to}`);
  } else {
    g.rep = Math.max(0, g.rep - 2);
    say(g, `${to}说这事不归他们管，当事人白跑一趟，口碑 −2。`);
  }
  useHalf(g);
  return g;
}

export type Attitude = { word: string; tone: 'good' | 'mid' | 'bad'; worst: string | null };
/** 当事人对当前方案的态度，让结果可解释。 */
export function attitudes(c: CaseState): [Attitude, Attitude] {
  const d = CASE_MAP[c.id]; const a = assess(c);
  return [0, 1].map(i => {
    let worst: string | null = null; let min = 99;
    d.slots.forEach((s, si) => {
      const p = c.picks[si]; if (p === null) return;
      const v = i === 0 ? s.opts[p].a : s.opts[p].b;
      if (v < min) { min = v; worst = s.name; }
    });
    const gap = a.sat[i] - a.need[i];
    const w: Attitude = gap >= 0 ? { word: '愿意签', tone: 'good', worst: null }
      : gap >= -2 ? { word: '还差一点', tone: 'mid', worst } : { word: '不满意', tone: 'bad', worst };
    if (min >= 0) w.worst = null;
    return w;
  }) as [Attitude, Attitude];
}

/** 新手引导：根据案件进度给出下一步。 */
export function nextHint(g: Game, c: CaseState): string {
  const d = CASE_MAP[c.id];
  if (c.closed) return '';
  if (d.transfer) return '先想一想：这件事是调解室能管的吗？';
  if (!c.opened) return '先点「受理并登记」。';
  if (c.signed) {
    if (g.day < c.signed.dueDay) return `等到 ${dateStr(c.signed.dueDay)} 回访。${g.rep >= CONFIRM_REP && !c.signed.confirmed ? '可先申请司法确认，履行更稳。' : ''}`;
    return c.signed.reneged ? '有人没履行，做一次二次调解。' : '到期了，去上门回访。';
  }
  const core = d.clues.filter(k => k.core && !k.id.startsWith('s') && c.clues.includes(k.id)).length;
  if (core < 2) return '去「走访取证」，找到 2 条关键证据。';
  if (!c.clues.includes('s0') && !c.clues.includes('s1')) return '去「背对背沟通」，按性格选手段。信任到 40，对方会说出隐情。';
  if (Math.max(...c.emotion) > 80) return '有人太激动，先「冷却降温」。';
  const a = assess(c);
  if (c.meet) return '面对面进行中：看清对方性格，选一句回话。别踩雷。';
  if (!a.complete) return '去「面对面 · 协议」，每个条款选一项。🔒 要先找到线索。';
  const att = attitudes(c);
  const no = [0, 1].filter(i => att[i].tone !== 'good').map(i => d.parties[i].name);
  if (no.length) return `${no.join('、')}还不满意。换条款，或再沟通加信任。`;
  return '双方都能接受了，开始面对面。三句话说好，就能签字。';
}

/** 陈伯：乡贤威望，每周最多 2 次，每次 ¥150。对强势型、固执型效果更好。 */
export const CHEN_FEE = 150;
export const week = (day: number) => Math.floor((day - 1) / 7);
export function chenLeft(g: Game) { return g.chenWeek.week === week(g.day) ? 2 - g.chenWeek.n : 2; }
export function askChen(g0: Game, id: string, who: 0 | 1): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!; const p = CASE_MAP[id].parties[who];
  if (!g.staff.chen || chenLeft(g) <= 0 || c.closed || c.signed) return g;
  if (g.chenWeek.week !== week(g.day)) g.chenWeek = { week: week(g.day), n: 0 };
  g.chenWeek.n += 1; g.funds -= CHEN_FEE; c.engaged = true;
  const strong = p.p === '强势型' || p.p === '固执型';
  const e0 = c.emotion[who], t0 = c.trust[who];
  c.emotion[who] = clamp(c.emotion[who] - 20); c.trust[who] = clamp(c.trust[who] + (strong ? 30 : 20));
  let extra = '';
  if (c.trust[who] >= 40 && !c.clues.includes(`s${who}`)) { c.clues.push(`s${who}`); extra = `${p.name}私下对陈伯说了实话：${p.secret}。`; }
  mark(c, who, 2, e0, t0, extra ? `陈伯，跟您说实话……${p.secret}。` : '陈伯您都来了，我还能说啥。');
  say(g, `请陈伯出面劝${p.name}（¥${CHEN_FEE}）。${strong ? '老街坊的面子，他得给。' : '他听进去了。'}${extra}`);
  useSlot(g);
  return g;
}

/** 时间自动流逝：不写日志，只走一个时段。 */
export function tick(g0: Game): Game { const g = clone(g0); useSlot(g); return g; }

export function closeTutorial(g0: Game): Game { return { ...g0, tutorialSeen: true }; }

export interface Kpi { success: number; perf: number; satisfaction: number; coef: number; done: number }
/** 文档 §7.1 的考核指标。 */
export function kpi(g: Game): Kpi {
  const done = g.stats.ok + g.stats.fail + g.stats.ignored;
  const success = done ? g.stats.ok / done : 0;
  const perf = g.stats.perfAll ? g.stats.perfOk / g.stats.perfAll : 0;
  const satisfaction = g.stats.fairN ? g.stats.fairSum / g.stats.fairN : 0;
  return { success, perf, satisfaction, coef: Math.round((0.7 + 0.6 * success) * 100) / 100, done };
}

const h32 = (s: string) => [...s].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 17);
/** 理争点选项：真正在意的（隐情）、表面诉求、别的案子里的干扰项。顺序固定，读档不变。 */
export function careOptions(c: CaseState, i: 0 | 1): { opts: string[]; correct: number } {
  const d = CASE_MAP[c.id]; const p = d.parties[i];
  const others = CASES.filter(x => x.id !== c.id && !x.transfer).flatMap(x => x.parties.map(q => q.secret));
  const decoy = others[h32(c.id + i) % others.length];
  const raw = [p.secret, `就是想要：${p.claim}`, decoy];
  const order = [0, 1, 2].sort((a, b) => h32(c.id + i + a) - h32(c.id + i + b));
  return { opts: order.map(k => raw[k]), correct: order.indexOf(0) };
}
export function setCare(g0: Game, id: string, i: 0 | 1, opt: number): Game {
  const g = clone(g0); const c = g.cases.find(x => x.id === id)!;
  if (c.signed || c.closed || c.meet) return g;
  const care = c.care ?? [null, null]; care[i] = opt; c.care = care;
  return g;
}
export function setDifficulty(g0: Game, d: Difficulty): Game {
  // 换难度等于重开一局，保留种子
  const g = startGame(newGame(g0.seed, d)); g.tutorialSeen = true; return g;
}
