import type { PartyDef, Personality } from './types';

/** 表情差分（文档 §11：皱眉、叹气、抹泪、点头）。 */
export type Expression = 'smile' | 'calm' | 'frown' | 'angry' | 'cry' | 'sigh' | 'shock';
export const EXPR_NAME: Record<Expression, string> = {
  smile: '缓和', calm: '平静', frown: '皱眉', angry: '发火', cry: '抹泪', sigh: '叹气', shock: '愣住',
};

export function expressionOf(emotion: number, p: Personality, lastScore?: number): Expression {
  if (lastScore !== undefined && lastScore <= -2) return emotion >= 60 && p === '委屈型' ? 'cry' : 'angry';
  if (lastScore !== undefined && lastScore >= 2 && emotion < 70) return 'smile';
  if (emotion >= 80) return p === '委屈型' ? 'cry' : 'angry';
  if (emotion >= 60) return p === '委屈型' || p === '和事佬' ? 'sigh' : 'frown';
  if (emotion >= 35) return lastScore !== undefined && lastScore < 0 ? 'frown' : 'calm';
  return 'smile';
}

const FEMALE = /阿姨|女士|大妈|奶奶|母亲|广场舞|妈妈/;
export const isFemale = (p: Pick<PartyDef, 'name' | 'role'>) => FEMALE.test(p.name + p.role);

const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
const CLOTHES = ['#3f5f8a', '#7a3b2e', '#56704a', '#8a6d3b', '#5b4a6e', '#2f6b6b', '#9a4f3a', '#6b6b6b'];
const SKIN = ['#f2d3b3', '#eac39f', '#e2b48c', '#f5dcc4'];

export interface Look { female: boolean; age: number; seed: number; glasses?: boolean; apron?: boolean }
export const lookOf = (p: Pick<PartyDef, 'name' | 'role' | 'age' | 'p'>): Look => {
  const seed = hash(p.name);
  return { female: isFemale(p), age: p.age, seed, glasses: p.p === '固执型' || p.p === '算计型' && seed % 2 === 0 || (p.age >= 68 && seed % 3 === 0) };
};
/** 玩家：调解员，蓝布围裙。 */
export const PLAYER: Look = { female: false, age: 30, seed: 3, apron: true };

export function Portrait({ look, expr, size = 160, dim, anim, label }: {
  look: Look; expr: Expression; size?: number; dim?: boolean; anim?: string; label?: string;
}) {
  const { female, age, seed } = look;
  const skin = SKIN[seed % SKIN.length];
  const cloth = look.apron ? '#e9dfc7' : CLOTHES[seed % CLOTHES.length];
  const hair = age >= 66 ? '#d8d4cc' : age >= 52 ? '#6d6760' : seed % 5 === 0 ? '#5a3a22' : '#2a2320';
  const old = age >= 55;
  const blushColor = expr === 'angry' ? '#e0574a' : '#f0a0a0';
  const blush = expr === 'angry' || expr === 'smile' || expr === 'cry';

  // 眉毛：左右两条，按表情倾斜
  const brow = {
    smile: [[-26, -2, -10, -5], [10, -5, 26, -2]], calm: [[-26, -3, -10, -4], [10, -4, 26, -3]],
    frown: [[-26, -6, -10, 0], [10, 0, 26, -6]], angry: [[-27, -9, -9, 1], [9, 1, 27, -9]],
    cry: [[-26, 0, -10, -7], [10, -7, 26, 0]], sigh: [[-26, -1, -10, -6], [10, -6, 26, -1]],
    shock: [[-26, -9, -10, -11], [10, -11, 26, -9]],
  }[expr];
  const eyeY = 100;
  const eyes = (() => {
    if (expr === 'smile') return <g stroke="#2a2320" strokeWidth="3" fill="none" strokeLinecap="round"><path d="M78 101 q8 -7 16 0" /><path d="M106 101 q8 -7 16 0" /></g>;
    if (expr === 'sigh') return <g stroke="#2a2320" strokeWidth="3" fill="none" strokeLinecap="round"><path d="M78 100 q8 5 16 0" /><path d="M106 100 q8 5 16 0" /></g>;
    if (expr === 'cry') return <g stroke="#2a2320" strokeWidth="3" fill="none" strokeLinecap="round"><path d="M78 101 q8 4 16 0" /><path d="M106 101 q8 4 16 0" /></g>;
    const r = expr === 'shock' ? 5.5 : expr === 'angry' ? 4 : 4.5;
    return <g fill="#2a2320"><ellipse cx="86" cy={eyeY} rx={r} ry={r + 1} /><ellipse cx="114" cy={eyeY} rx={r} ry={r + 1} />
      <circle cx="87.5" cy={eyeY - 1.5} r="1.4" fill="#fff" /><circle cx="115.5" cy={eyeY - 1.5} r="1.4" fill="#fff" /></g>;
  })();
  const mouth = {
    smile: <path d="M88 128 q12 10 24 0" stroke="#7a3328" strokeWidth="3" fill="#c9645a" strokeLinecap="round" />,
    calm: <path d="M91 129 q9 3 18 0" stroke="#7a3328" strokeWidth="3" fill="none" strokeLinecap="round" />,
    frown: <path d="M89 133 q11 -9 22 0" stroke="#7a3328" strokeWidth="3" fill="none" strokeLinecap="round" />,
    angry: <path d="M88 133 q12 -12 24 0 z" stroke="#7a3328" strokeWidth="3" fill="#7a3328" strokeLinejoin="round" />,
    cry: <path d="M89 133 q11 -8 22 0" stroke="#7a3328" strokeWidth="3" fill="none" strokeLinecap="round" />,
    sigh: <ellipse cx="100" cy="131" rx="5" ry="3.5" fill="#7a3328" />,
    shock: <ellipse cx="100" cy="132" rx="6" ry="7" fill="#7a3328" />,
  }[expr];

  return (
    <div className={`portrait ${dim ? 'dim' : ''} ${anim ?? ''}`} style={{ width: size, height: size * 1.3 }} aria-label={label} role={label ? 'img' : undefined}>
      <svg viewBox="0 0 200 260" width="100%" height="100%">
        {/* 长发在头后 */}
        {female && !old && <path d="M50 100 q-6 70 20 92 h60 q26 -22 20 -92 z" fill={hair} />}
        {/* 身体 */}
        <path d="M30 260 q4 -70 70 -78 q66 8 70 78 z" fill={cloth} />
        {look.apron && <><path d="M62 260 v-55 q38 -12 76 0 v55 z" fill="#3f5f8a" /><rect x="88" y="218" width="24" height="14" rx="2" fill="#fff8e6" /><text x="100" y="229" fontSize="8" textAnchor="middle" fill="#3f5f8a">调解员</text></>}
        {!look.apron && <path d={female ? 'M80 186 q20 16 40 0' : 'M84 184 l16 22 l16 -22'} stroke="#00000033" strokeWidth="4" fill="none" />}
        <rect x="88" y="150" width="24" height="34" fill={skin} />
        {/* 头 */}
        <ellipse cx="100" cy="106" rx="46" ry="54" fill={skin} />
        <ellipse cx="54" cy="108" rx="7" ry="11" fill={skin} /><ellipse cx="146" cy="108" rx="7" ry="11" fill={skin} />
        {/* 头发 */}
        {female
          ? old
            ? <><path d="M54 98 q-2 -52 46 -54 q48 2 46 54 q-14 -30 -46 -32 q-32 2 -46 32 z" fill={hair} /><circle cx="100" cy="46" r="15" fill={hair} /></>
            : <path d="M52 104 q-4 -60 48 -62 q52 2 48 62 q-6 -26 -28 -34 q-24 16 -62 10 q-4 8 -6 24 z" fill={hair} />
          : age >= 62 && seed % 2 === 0
            ? <path d="M55 92 q2 -22 16 -30 q-4 14 0 20 z M145 92 q-2 -22 -16 -30 q4 14 0 20 z" fill={hair} />
            : <path d="M54 96 q-2 -50 46 -52 q48 2 46 52 q-6 -20 -20 -26 q-26 8 -60 2 q-8 8 -12 24 z" fill={hair} />}
        {/* 皱纹 */}
        {old && <g stroke="#00000022" strokeWidth="1.5" fill="none"><path d="M80 78 q20 -4 40 0" /><path d="M72 112 q-3 4 0 8" /><path d="M128 112 q3 4 0 8" /></g>}
        {/* 眉 */}
        <g stroke={hair === '#d8d4cc' ? '#8d877e' : '#2a2320'} strokeWidth="3.5" strokeLinecap="round">
          {brow.map((b, i) => <line key={i} x1={100 + b[0]} y1={88 + b[1]} x2={100 + b[2]} y2={88 + b[3]} />)}
        </g>
        {eyes}
        {look.glasses && <g stroke="#3a2b1c" strokeWidth="2.2" fill="#ffffff22"><circle cx="86" cy="101" r="11" /><circle cx="114" cy="101" r="11" /><line x1="97" y1="101" x2="103" y2="101" /></g>}
        <path d="M100 106 q-4 10 0 14" stroke="#00000033" strokeWidth="2" fill="none" />
        {blush && <><ellipse cx="74" cy="118" rx="8" ry="4.5" fill={blushColor} opacity=".5" /><ellipse cx="126" cy="118" rx="8" ry="4.5" fill={blushColor} opacity=".5" /></>}
        {mouth}
        {/* 特效 */}
        {expr === 'cry' && <g className="tears" fill="#7fb6e6"><path d="M80 108 q-4 10 0 14 q4 -4 0 -14z" /><path d="M120 108 q-4 10 0 14 q4 -4 0 -14z" /></g>}
        {expr === 'angry' && <g className="vein" stroke="#d63b2f" strokeWidth="4" strokeLinecap="round" fill="none" transform="translate(140 56)"><path d="M0 6 q6 0 6 -6" /><path d="M10 0 q0 6 6 6" /><path d="M16 10 q-6 0 -6 6" /><path d="M6 16 q0 -6 -6 -6" /></g>}
        {expr === 'frown' && <path d="M150 74 q6 10 0 16 q-6 -6 0 -16z" fill="#9fd0f0" className="sweat" />}
        {expr === 'sigh' && <g className="puff" fill="#ffffffcc" stroke="#00000022"><circle cx="128" cy="140" r="5" /><circle cx="138" cy="146" r="3.5" /></g>}
        {expr === 'shock' && <g stroke="#3a2b1c" strokeWidth="3" strokeLinecap="round"><line x1="44" y1="60" x2="36" y2="50" /><line x1="56" y1="50" x2="52" y2="38" /><line x1="156" y1="60" x2="164" y2="50" /><line x1="144" y1="50" x2="148" y2="38" /></g>}
      </svg>
    </div>
  );
}
