import { CASE_MAP } from './cases';
import { Portrait, expressionOf, lookOf } from './Portrait';
import type { CaseState, Game } from './types';
import * as E from './engine';

const CN = '一二三四五六七八九十';

/** 人民调解协议书预览（文档 §5.3、§12.3：读得懂、不堆砌法条）。 */
export function AgreementDoc({ g, c }: { g: Game; c: CaseState }) {
  const d = CASE_MAP[c.id];
  const terms = d.slots.map((s, i) => ({ name: s.name, opt: c.picks[i] === null ? null : s.opts[c.picks[i]!] }));
  const day = c.signed?.day ?? g.day;
  return (
    <article className="doc" aria-label="调解协议书预览">
      <h3 className="doc-title">人民调解协议书</h3>
      <p className="doc-no">（2026）老街调字第 {d.id} 号</p>
      {d.parties.map((p, i) => (
        <p key={i}>当事人{i ? '乙' : '甲'}：{p.name.replace(/^.*? /, '')}，{p.age} 岁，{p.role}。</p>
      ))}
      <p><b>纠纷简要情况：</b>{d.intro.replace(/^网格员送来：/, '')}</p>
      <p><b>经调解，双方自愿达成如下协议：</b></p>
      <ol className="doc-terms">
        {terms.map((t, i) => (
          <li key={i} className={!t.opt ? 'empty' : t.opt.c === 0 ? 'vague' : ''}>
            <span className="doc-k">{CN[i]}、{t.name}：</span>
            {t.opt ? t.opt.t : '（待协商）'}
            {t.opt?.c === 0 && <em className="doc-warn">⚠ 表述含糊，日后容易扯皮</em>}
          </li>
        ))}
        <li><span className="doc-k">{CN[terms.length]}、</span>本协议自双方签字之日起生效。一方不履行的，另一方可以申请司法确认后强制执行，或者向人民法院起诉。</li>
      </ol>
      <div className="doc-sign">
        <span>甲方：{c.signed ? <i className="sig">{d.parties[0].name.replace(/^.*? /, '')}</i> : '＿＿＿＿'}</span>
        <span>乙方：{c.signed ? <i className="sig">{d.parties[1].name.replace(/^.*? /, '')}</i> : '＿＿＿＿'}</span>
        <span>调解员：{c.signed ? <i className="sig">和事佬</i> : '＿＿＿＿'}</span>
      </div>
      <p className="doc-date">{E.dateStr(day)}</p>
      {c.signed && <div className="doc-seal">老街人民调解委员会</div>}
      {c.signed?.confirmed && <div className="doc-seal court">已司法确认</div>}
    </article>
  );
}

/** 案件人物关系图（文档 §11）：当事人、走访对象、关键人和矛盾点。 */
export function RelationGraph({ c }: { c: CaseState }) {
  const d = CASE_MAP[c.id];
  const W = 560, H = 230;
  const A = { x: 150, y: 115 }, B = { x: 410, y: 115 };
  const others = d.clues.filter(k => k.kind === '走访' || k.kind === '查证');
  const pos = others.map((k, i) => {
    const side = k.id === 's0' ? 0 : k.id === 's1' ? 1 : i % 2;
    const n = others.filter((o, j) => j < i && (o.id === 's0' ? 0 : o.id === 's1' ? 1 : j % 2) === side).length;
    return { k, side, x: side ? 520 - (n % 2) * 40 : 40 + (n % 2) * 40, y: 30 + n * 58 };
  });
  const shortLabel = (l: string) => l.replace(/^(问|找|查|看)\s*/, '').replace('本人谈', '本人');
  return (
    <svg className="graph" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="人物关系图">
      <defs><marker id="dot" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="5" markerHeight="5"><circle cx="3" cy="3" r="3" fill="#8b5a2b" /></marker></defs>
      {/* 矛盾线 */}
      <line x1={A.x + 40} y1={A.y} x2={B.x - 40} y2={B.y} stroke="#c0392b" strokeWidth="3" strokeDasharray="8 6" className="conflict" />
      <rect x={W / 2 - 56} y={A.y - 34} width="112" height="22" rx="11" fill="#fff1ee" stroke="#c0392b" />
      <text x={W / 2} y={A.y - 19} textAnchor="middle" fontSize="12" fill="#c0392b">矛盾：{d.type}</text>
      <text x={W / 2} y={A.y + 22} textAnchor="middle" fontSize="11" fill="#7a6a52">关键人：{d.keyPerson}</text>
      {pos.map(({ k, side, x, y }) => {
        const got = c.clues.includes(k.id);
        const to = side ? B : A;
        return (
          <g key={k.id} opacity={got ? 1 : 0.45}>
            <line x1={x} y1={y} x2={to.x} y2={to.y} stroke={got ? (k.id.startsWith('s') ? '#2f6db5' : '#8b5a2b') : '#bbb'} strokeWidth="1.5" strokeDasharray={got ? '' : '3 4'} markerEnd="url(#dot)" />
            <rect x={x - 36} y={y - 12} width="72" height="24" rx="6" fill={got ? '#fffaf0' : '#eee'} stroke={got ? '#8b5a2b' : '#bbb'} />
            <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fill="#3a2b1c">{got ? shortLabel(k.label).slice(0, 6) : '？'}</text>
          </g>
        );
      })}
      {[A, B].map((p, i) => {
        const party = d.parties[i];
        return (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="40" fill="#fffaf0" stroke={c.emotion[i] > 80 ? '#c0392b' : '#8b5a2b'} strokeWidth="3" />
            <foreignObject x={p.x - 30} y={p.y - 38} width="60" height="70">
              <Portrait look={lookOf(party)} expr={expressionOf(c.emotion[i], party.p, c.react?.[i]?.score)} size={54} />
            </foreignObject>
            <text x={p.x} y={p.y + 58} textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#3a2b1c">{party.name}</text>
            {c.clues.includes(`s${i}`) && <text x={p.x} y={p.y + 74} textAnchor="middle" fontSize="11" fill="#b5532f">已知隐情</text>}
          </g>
        );
      })}
    </svg>
  );
}
