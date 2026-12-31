import { useState } from 'react';
import { CASE_MAP } from './cases';
import * as E from './engine';
import { AgreementDoc, RelationGraph } from './Docs';
import { MeetingStage, PartyFigure, Seal } from './Stage';
import { play } from './sfx';
import type { CaseState, Game, Strategy } from './types';

export const stars = (n: number) => '★'.repeat(n);
const bar = (v: number, color: string) => (
  <span className="bar"><i style={{ width: `${v}%`, background: color }} /></span>
);

export default function CaseView({ g, c, upd }: { g: Game; c: CaseState; upd: (fn: (g: Game) => Game) => void }) {
  const d = CASE_MAP[c.id];
  const a = E.assess(c);
  const [tab, setTab] = useState<'info' | 'talk' | 'plan'>('info');
  const can = !c.closed && !c.signed && c.opened && !c.meet;
  const hint = E.nextHint(g, c);
  const att = E.attitudes(c);

  return (
    <div className={`case ${c.meet ? "in-meet" : ""}`}>
      <h2>{d.id} {d.title} <small>{d.type} {stars(d.diff)}</small></h2>
      <p>{d.intro}</p>
      {hint && <p className="hint">💡 {hint}</p>}
      {d.transfer && !c.closed && (
        <div className="transfer">
          <p>选择处理方式（耗半个时段）：</p>
          {E.AGENCIES.map(a => <button key={a} onClick={() => upd(x => E.transfer(x, c.id, a))}>转办到{a}</button>)}
          <button onClick={() => upd(x => E.transfer(x, c.id, null))}>留下来自己调解</button>
        </div>
      )}
      {d.transfer && c.closed && <p className="muted">{d.transfer.why}</p>}
      {!c.opened && !d.transfer && <button className="primary" onClick={() => upd(x => E.accept(x, c.id))}>受理并登记</button>}

      {c.opened && (
        <>
          <div className="parties">
            {d.parties.map((p, i) => (
              <div className="party" key={i}>
                <PartyFigure c={c} i={i as 0 | 1} size={96} />
                <div className="party-info">
                <small>{p.age} 岁 · {p.role} · {p.p}</small>
                <div className="row">情绪 {bar(c.emotion[i], c.emotion[i] > 80 ? '#c0392b' : c.emotion[i] > 60 ? '#e67e22' : '#6b9b5a')} {c.emotion[i]}</div>
                <div className="row">信任 {bar(c.trust[i], '#4a7fb5')} {c.trust[i]}</div>
                <div>诉求：{p.claim}</div>
                <div className="muted">{E.PERSONA_TIP[p.p]}</div>
                {c.clues.includes(`s${i}`) && <div className="secret">隐情：{p.secret}</div>}
                </div>
              </div>
            ))}
          </div>

          {c.meet && <MeetingStage g={g} c={c} upd={upd} />}

          <div className="tabs">
            {([['info', '走访取证'], ['talk', '背对背沟通'], ['plan', '面对面 · 协议']] as const).map(([k, n]) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>
            ))}
          </div>

          {tab === 'info' && (
            <div>
              <RelationGraph c={c} />
              <p className="muted">每项耗半个时段。关键证据 2—3 条就能打开局面，别把时间浪费在次要材料上。</p>
              <div className="cards">
                {d.clues.map(k => {
                  const got = c.clues.includes(k.id);
                  return (
                    <button key={k.id} className={`evi ${got ? 'got' : ''} ${got && k.core ? 'core' : ''}`} disabled={got || !can}
                      onClick={() => { play('page'); upd(x => E.investigate(x, c.id, k.id)); }}>
                      <span className="evi-ico">{({ 现场: '📷', 走访: '🗣️', 查证: '📄' } as const)[k.kind]}</span>
                      <b>{k.label}</b>
                      {got ? <span className="evi-text">{k.text}</span> : <span className="muted">{k.kind} · 点击调查</span>}
                      {got && k.core && <span className="evi-tag">关键</span>}
                      {got && !k.core && <span className="evi-tag minor">次要</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'talk' && (
            <div>
              <p className="muted">每次谈话耗半个时段和 1 个决策点，本案还剩 {c.points} 个（每天回 1 个）。冷却不耗决策点，找关键人耗 1 个关系点。</p>
              {d.parties.map((p, i) => (
                <div key={i} className="talkrow">
                  <b>{p.name}</b>
                  {(Object.keys(E.STRATEGY) as Strategy[]).map(s => (
                    <button key={s} title={E.STRATEGY[s].hint} disabled={!can || c.points <= 0} onClick={() => upd(x => E.talk(x, c.id, i as 0 | 1, s))}>{E.STRATEGY[s].name}</button>
                  ))}
                  <button disabled={!can} onClick={() => upd(x => E.cool(x, c.id, i as 0 | 1))}>冷却降温</button>
                  <button disabled={!can || g.credits <= 0} onClick={() => upd(x => E.keyPerson(x, c.id, i as 0 | 1))}>找{d.keyPerson}</button>
                  {g.staff.chen && <button disabled={!can || E.chenLeft(g) <= 0} onClick={() => upd(x => E.askChen(x, c.id, i as 0 | 1))}>请陈伯出面（¥{E.CHEN_FEE}）</button>}
                </div>
              ))}
            </div>
          )}

          {tab === 'plan' && (
            <div>
              <div className="care">
                <h3>理争点：他们真正在意的是什么？</h3>
                {d.parties.map((p, i) => {
                  const known = c.clues.includes(`s${i}`);
                  const co = E.careOptions(c, i as 0 | 1);
                  const pickd = c.care?.[i];
                  return (
                    <div key={i} className="care-row">
                      <b>{p.name}</b>
                      {!known ? <span className="muted">还看不透他的心思。去背对背沟通或走访，找出隐情。</span> : (
                        <div className="opts">
                          {co.opts.map((o, oi) => (
                            <button key={oi} disabled={!can} className={pickd === oi ? (oi === co.correct ? 'on ok' : 'on') : ''}
                              onClick={() => upd(x => E.setCare(x, c.id, i as 0 | 1, oi))}>{o}</button>
                          ))}
                          {pickd != null && <small className={pickd === co.correct ? 'good' : 'warn'}>{pickd === co.correct ? '说中了心结，他更愿意让步（满意度 +1）' : '这不是他心里最在意的'}</small>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <h3>拼协议</h3>
              {d.slots.map((s, si) => (
                <div key={si} className="slot">
                  <b>{s.name}</b>
                  <div className="opts">
                    {s.opts.map((o, oi) => {
                      const locked = !!o.lock && !c.clues.includes(o.lock);
                      return (
                        <button key={oi} disabled={locked || !can} className={c.picks[si] === oi ? 'on' : ''}
                          title={locked ? '还没找到打开这条的突破口' : ''}
                          onClick={() => upd(x => E.pick(x, c.id, si, c.picks[si] === oi ? null : oi))}>
                          {locked ? '🔒 还缺一条线索' : o.t}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="attitude">
                {d.parties.map((p, i) => (
                  <span key={i} className={`att ${att[i].tone}`}>
                    {p.name}：{a.complete ? att[i].word : '方案没拼完'}{att[i].worst ? `（最不满：${att[i].worst}）` : ''}
                  </span>
                ))}
              </div>
              <div className="scores">
                清晰度 {Math.round(a.clarity * 100)}% · 可执行性 {Math.round(a.feasibility * 100)}% · 公平性 {Math.round(a.fairness * 100)}%
              </div>
              <button className="primary" disabled={!can || !a.complete} onClick={() => upd(x => E.startMeeting(x, c.id))}>
                开始面对面（3 回合后签字）
              </button>
              {Math.max(...c.emotion) > 80 && <p className="warn">有人情绪超过 80，面对面会被打断，先降温。</p>}
              <AgreementDoc g={g} c={c} />
            </div>
          )}

          {c.signed && !c.closed && (
            <div className="followup">
              <p>协议已签。清晰度 {Math.round(c.signed.clarity * 100)}%，可执行性 {Math.round(c.signed.feasibility * 100)}%。</p>
              <AgreementDoc g={g} c={c} />
              {!c.signed.reneged && <button className="primary" disabled={g.day < c.signed.dueDay} onClick={() => upd(x => E.followUp(x, c.id))}>{g.day < c.signed.dueDay ? `第 ${c.signed.dueDay} 天可回访` : '上门回访'}</button>}
              {!c.signed.confirmed && (
                <button disabled={g.rep < E.CONFIRM_REP} onClick={() => upd(x => E.judicialConfirm(x, c.id))}>
                  {g.rep < E.CONFIRM_REP ? `司法确认（口碑 ${E.CONFIRM_REP} 解锁）` : '申请司法确认（不收费，履行率↑）'}
                </button>
              )}
              {c.signed.confirmed && <span className="muted">已司法确认。</span>}
              {c.signed.reneged && <button className="primary" onClick={() => upd(x => E.remind(x, c.id))}>二次调解</button>}
            </div>
          )}
          
        </>
      )}
      {c.signed && !c.closed && <Seal text="已签协议" />}
      {c.closed && c.result === 'ok' && <Seal text="调解成功" />}
      {c.closed && c.result === 'transfer' && <Seal text="依法转办" color="#2f6b6b" />}
      {c.closed && (c.result === 'fail' || c.result === 'timeout') && <Seal text="未能调成" color="#777" />}
      {c.closed && <p className="done">本案已结：{({ ok: '调解成功', timeout: '超期放弃', fail: '未能调成', transfer: '已正确转办' } as const)[c.result ?? 'fail']}。</p>}
    </div>
  );
}
