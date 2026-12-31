export type Personality = '强势型' | '算计型' | '委屈型' | '固执型' | '冲动型' | '和事佬';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type Strategy = 'reason' | 'empathy' | 'account';

export interface PartyDef {
  name: string; age: number; role: string; p: Personality;
  claim: string; bottom: string; secret: string; emotion: number;
}
export interface Clue { id: string; kind: '现场' | '走访' | '查证'; label: string; text: string; core?: boolean }
export interface Opt { t: string; a: number; b: number; c: 0 | 1; lock?: string }
export interface Slot { name: string; opts: Opt[] }
export interface CaseDef {
  id: string; title: string; type: string; diff: 1 | 2 | 3; deadline: number;
  intro: string; parties: [PartyDef, PartyDef]; clues: Clue[]; slots: Slot[]; keyPerson: string;
  /** 不属于调解范围：应转办的部门与理由 */
  transfer?: { to: string; why: string };
}
export interface CaseState {
  id: string; opened: boolean; closed: boolean; deadlineDay: number;
  clues: string[]; emotion: [number, number]; trust: [number, number];
  points: number; picks: (number | null)[]; engaged: boolean;
  meet?: Meeting;
  /** 难度对签字门槛的修正 */
  needMod?: number;
  /** 理争点：玩家判断每位当事人“真正在意的是什么”（选项下标） */
  care?: [number | null, number | null];
  /** 每位当事人最近一次反应，用于表情与特效 */
  react?: [Reaction | null, Reaction | null];
  signed?: { day: number; dueDay: number; clarity: number; feasibility: number; fairness: number; margin: number; reneged?: boolean; confirmed?: boolean };
  result?: 'ok' | 'fail' | 'timeout' | 'transfer';
  /** 结案原因，用于年终复盘 */
  note?: string;
}
export interface GameEvent { id: string; title: string; text: string; choices: { label: string; effect: string }[]; day?: number; when?: (g: Game) => boolean }
export interface Game {
  day: number; slot: number;
  /** 当前时段已用掉一半 */
  half: boolean; funds: number; rep: number; credits: number;
  cases: CaseState[]; log: string[]; staff: { zhou: boolean; he: boolean; chen: boolean };
  /** 陈伯本周出马次数（每周最多 2 次） */
  chenWeek: { week: number; n: number };
  /** 可复现的随机种子 */
  seed: number;
  tutorialSeen: boolean;
  difficulty: Difficulty;
  /** 本局案件到达表 [天, 案件 id] */
  schedule: [number, string][];
  stats: { accepted: number; ok: number; fail: number; perfOk: number; perfAll: number; ignored: number; fairSum: number; fairN: number };
  event: GameEvent | null; over: string | null; selected: string | null; eventsDone: string[];
}

export interface Reaction { n: number; score: number; de: number; dt: number; line?: string }
export type ReplyKey = 'empathy' | 'reason' | 'account' | 'face' | 'trap';
export interface Meeting { round: number; who: 0 | 1; line: string; opts: ReplyKey[]; mood: number; history: { who: 0 | 1 | 'me'; text: string }[] }
