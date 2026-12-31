import { useEffect, useRef, useState } from 'react';
import { CASE_MAP } from './cases';
import * as E from './engine';
import { EXPR_NAME, PLAYER, Portrait, expressionOf, lookOf } from './Portrait';
import { play } from './sfx';
import type { CaseState, Game, Reaction } from './types';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** 打字机对白：点一下直接显示全文。 */
export function Typewriter({ text, speed = 28 }: { text: string; speed?: number }) {
  const [n, setN] = useState(reduced() ? text.length : 0);
  useEffect(() => {
    if (reduced()) { setN(text.length); return; }
    setN(0);
    let i = 0;
    const t = setInterval(() => {
      i += 1; setN(i);
      if (i % 3 === 0) play('blip');
      if (i >= text.length) clearInterval(t);
    }, speed);
    return () => clearInterval(t);
  }, [text, speed]);
  return <span onClick={() => setN(text.length)}>{text.slice(0, n)}{n < text.length && <i className="caret">▍</i>}</span>;
}

/** 情绪/信任变化飘字。 */
function Floaters({ r }: { r: Reaction | null }) {
  if (!r || (!r.de && !r.dt)) return null;
  return (
    <div className="floaters" key={r.n}>
      {r.de !== 0 && <span className={r.de < 0 ? 'f-good' : 'f-bad'}>情绪 {r.de > 0 ? '+' : ''}{r.de}</span>}
      {r.dt !== 0 && <span className={r.dt > 0 ? 'f-trust' : 'f-bad'}>信任 {r.dt > 0 ? '+' : ''}{r.dt}</span>}
    </div>
  );
}

const animOf = (r: Reaction | null) => !r ? '' : r.score <= -2 ? 'shake' : r.score >= 1 ? 'nod' : r.score < 0 ? 'flinch' : '';

/** 一位当事人：立绘 + 表情 + 特效 + 最近一句话。 */
export function PartyFigure({ c, i, size = 150, dim, showLine = true }: { c: CaseState; i: 0 | 1; size?: number; dim?: boolean; showLine?: boolean }) {
  const p = CASE_MAP[c.id].parties[i];
  const r = c.react?.[i] ?? null;
  const expr = expressionOf(c.emotion[i], p.p, r?.score);
  return (
    <figure className="figure">
      <div className="fig-wrap" key={r?.n ?? 0}>
        <Portrait look={lookOf(p)} expr={expr} size={size} dim={dim} anim={animOf(r)} label={`${p.name}，${EXPR_NAME[expr]}`} />
        <Floaters r={r} />
      </div>
      <figcaption><b>{p.name}</b> <small>{EXPR_NAME[expr]}</small></figcaption>
      {showLine && r?.line && <div className={`bubble small ${r.score < 0 ? 'hot' : ''}`} key={`l${r.n}`}>{r.line}</div>}
    </figure>
  );
}

/** 调解室场景背景（文档 §11：掉漆圆桌、“和”字书法、锦旗、吊扇、窗外晾衣绳）。 */
export function Room({ banners, children }: { banners: number; children: React.ReactNode }) {
  return (
    <div className="room">
      <svg className="room-bg" viewBox="0 0 800 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="800" height="360" fill="#efe4c8" />
        <rect y="250" width="800" height="110" fill="#c9a777" />
        <rect y="246" width="800" height="6" fill="#9c7a4c" />
        {/* 窗与晾衣绳 */}
        <rect x="560" y="40" width="180" height="130" fill="#bfe0f0" stroke="#8b5a2b" strokeWidth="8" />
        <line x1="650" y1="40" x2="650" y2="170" stroke="#8b5a2b" strokeWidth="5" />
        <path d="M565 70 q85 24 170 0" stroke="#666" strokeWidth="1.5" fill="none" />
        <rect x="590" y="74" width="18" height="26" fill="#e27d60" /><rect x="630" y="80" width="22" height="20" fill="#85cdca" /><rect x="690" y="78" width="16" height="28" fill="#f2d16b" />
        {/* “和”字 */}
        <rect x="110" y="40" width="90" height="140" fill="#fbf6e9" stroke="#8b5a2b" strokeWidth="3" />
        <text x="155" y="135" fontSize="64" textAnchor="middle" fill="#3a2b1c" fontFamily="KaiTi, STKaiti, serif">和</text>
        {/* 锦旗 */}
        {Array.from({ length: Math.min(banners, 3) }).map((_, i) => (
          <g key={i} transform={`translate(${250 + i * 70} 50)`} className="banner">
            <path d="M0 0 h50 v90 l-25 -14 l-25 14 z" fill="#b5332f" />
            <text x="25" y="30" fontSize="12" textAnchor="middle" fill="#f6d36b" writingMode="tb">排忧解难</text>
          </g>
        ))}
        {/* 吊扇 */}
        <line x1="420" y1="0" x2="420" y2="24" stroke="#555" strokeWidth="3" />
        <g className="fan" style={{ transformOrigin: '420px 28px' }}>
          <ellipse cx="420" cy="28" rx="70" ry="5" fill="#777" />
        </g>
        <circle cx="420" cy="28" r="8" fill="#555" />
        {/* 饮水机、盆栽 */}
        <rect x="40" y="170" width="44" height="80" fill="#e8eef2" stroke="#9aa" /><rect x="48" y="130" width="28" height="40" rx="6" fill="#9fd0f0" />
        <rect x="740" y="210" width="34" height="40" fill="#a0522d" /><circle cx="757" cy="196" r="24" fill="#5c8a4a" />
      </svg>
      <div className="room-stage">{children}</div>
      <svg className="room-table" viewBox="0 0 800 80" preserveAspectRatio="none" aria-hidden="true">
        <ellipse cx="400" cy="30" rx="330" ry="28" fill="#8b5a2b" /><ellipse cx="400" cy="24" rx="330" ry="24" fill="#a8743f" />
        <ellipse cx="300" cy="20" rx="14" ry="6" fill="#fff" /><rect x="292" y="8" width="16" height="12" fill="#fff" rx="3" />
        <ellipse cx="500" cy="20" rx="14" ry="6" fill="#fff" /><rect x="492" y="8" width="16" height="12" fill="#fff" rx="3" />
      </svg>
    </div>
  );
}

const TONE: Record<string, string> = { empathy: '共情', reason: '讲理', account: '算账', face: '台阶', trap: '直说' };

/** 面对面：两位当事人立绘对坐，当前发言人高亮，玩家从下方选回话。 */
export function MeetingStage({ g, c, upd }: { g: Game; c: CaseState; upd: (fn: (g: Game) => Game) => void }) {
  const m = c.meet!;
  const d = CASE_MAP[c.id];
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => { logRef.current?.scrollTo({ top: 1e6, behavior: 'smooth' }); }, [m.history.length]);
  return (
    <div className="meet-stage">
      <Room banners={Math.floor(g.stats.ok / 3)}>
        <div className={`seat left ${m.who === 0 ? 'speaking' : ''}`}><PartyFigure c={c} i={0} size={170} dim={m.who !== 0} showLine={false} /></div>
        <div className="speech">
          <div className="round">面对面 · 第 {m.round + 1}/3 回合</div>
          <div className={`bubble big ${m.who === 0 ? 'from-left' : 'from-right'}`}>
            <b>{d.parties[m.who].name}</b>：<Typewriter text={m.line} />
          </div>
        </div>
        <div className={`seat right ${m.who === 1 ? 'speaking' : ''}`}><PartyFigure c={c} i={1} size={170} dim={m.who !== 1} showLine={false} /></div>
      </Room>
      <div className="meet-bottom">
        <div className="chatlog" ref={logRef}>
          {!m.history.length && <p className="muted">（双方在圆桌两边坐下，屋里很安静。）</p>}
          {m.history.map((h, i) => (
            <p key={i} className={h.who === 'me' ? 'me' : ''}><b>{h.who === 'me' ? '你' : d.parties[h.who].name}</b>：{h.text}</p>
          ))}
        </div>
        <div className="reply-panel">
          <Portrait look={PLAYER} expr="calm" size={70} />
          <div className="replies">
            <small className="muted">{d.parties[m.who].name}是{d.parties[m.who].p}：{E.PERSONA_TIP[d.parties[m.who].p]}</small>
            {c.emotion[m.who] >= 70 && <small className="danger">⚠ {d.parties[m.who].name}情绪 {c.emotion[m.who]}，一句说错就可能摔门。</small>}
            {m.opts.map(k => (
              <button key={k} onClick={() => { play('tap'); upd(x => E.reply(x, c.id, k)); }}>
                <span className="tone">{TONE[k]}</span>{k === 'trap' ? E.trapText(m) : E.REPLY[k]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 盖章特效。 */
export function Seal({ text, color = '#c0392b' }: { text: string; color?: string }) {
  return <div className="seal" style={{ color, borderColor: color }}>{text}</div>;
}
