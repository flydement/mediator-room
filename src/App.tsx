import { useEffect, useState } from 'react';
import { CASE_MAP } from './cases';
import * as E from './engine';
import type { CaseState, Game, Strategy } from './types';

const stars = (n: number) => '★'.repeat(n);
const bar = (v: number, color: string) => (
  <span className="bar"><i style={{ width: `${v}%`, background: color }} /></span>
);

function column(g: Game, c: CaseState): '待受理' | '待走访' | '待调解' | '待回访' | '已结案' {
  if (c.closed) return '已结案';
  if (!c.opened) return '待受理';
  if (c.signed) return '待回访';
  return c.clues.length >= 2 ? '待调解' : '待走访';
}

export default function App() {
  const [g, setG] = useState<Game>(() => E.load() ?? E.startGame(E.newGame()));
  const upd = (fn: (g: Game) => Game) => setG(prev => fn(prev));
  useEffect(() => { E.save(g); }, [g]);

  const sel = g.cases.find(c => c.id === g.selected) ?? null;
  const open = g.cases.filter(c => !c.closed).length;
  const lvl = E.repLevel(g.rep);

  return (
    <div className="app">
      <header>
        <h1>和事佬调解室</h1>
        <div className="hud">
          <span>📅 {E.dateStr(g.day)} 周{E.WEEK[E.weekday(g.day)]} · {E.SLOT_NAMES[g.slot]}{E.dayNote(g.day) ? `（${E.dayNote(g.day)}）` : ''}</span>
          <span>💰 ¥{g.funds}</span>
          <span>🏮 口碑 {g.rep}（{E.REP_NAMES[lvl]}）</span>
          <span>🤝 关系点 {g.credits}</span>
          <span>📂 在办 {open}</span>
        </div>
        <div className="hud-btn">
          <button onClick={() => upd(E.skipSlot)}>歇一个时段</button>
          <button onClick={() => upd(E.skipDay)}>收工到明天</button>
          <button className="ghost" onClick={() => { if (confirm('重新开始？存档会被覆盖。')) { E.clearSave(); setG(E.startGame(E.newGame())); } }}>重开</button>
        </div>
      </header>

      <main>
        <aside>
          <h2>案件板</h2>
          {['待受理', '待走访', '待调解', '待回访', '已结案'].map(col => {
            const list = g.cases.filter(c => column(g, c) === col);
            if (!list.length) return null;
            return (
              <section key={col}>
                <h3>{col}（{list.length}）</h3>
                {list.map(c => {
                  const d = CASE_MAP[c.id];
                  const left = c.deadlineDay - g.day;
                  return (
                    <div key={c.id} className={`note ${g.selected === c.id ? 'on' : ''} ${c.result ?? ''}`} onClick={() => upd(x => E.selectCase(x, c.id))}>
                      <b>{d.title}</b>
                      <small>{d.type} {stars(d.diff)}{!c.closed && !c.signed ? ` · 剩 ${Math.max(0, left)} 天` : ''}{c.signed && !c.closed ? ` · ${g.day >= c.signed.dueDay ? '可回访' : `第 ${c.signed.dueDay} 天回访`}` : ''}{c.result === 'ok' ? ' · 成功' : c.result === 'transfer' ? ' · 已转办' : c.result ? ' · 未成' : ''}</small>
                    </div>
                  );
                })}
              </section>
            );
          })}
          {!g.cases.length && <p className="muted">暂时没有案件。</p>}
          <h2>团队</h2>
          <div className="staff">
            <div>老主任（顾问）：可在案件里「找关键人」。</div>
            <div>
              小周（法理，¥3,500/月）：
              {g.staff.zhou ? '已入职' : <button disabled={g.day < 7} onClick={() => upd(x => E.hire(x, 'zhou'))}>{g.day < 7 ? '第 7 天解锁' : '招募'}</button>}
            </div>
            <div>
              何社工（共情，¥3,200/月）：
              {g.staff.he ? '已入职' : <button disabled={g.day < 7} onClick={() => upd(x => E.hire(x, 'he'))}>{g.day < 7 ? '第 7 天解锁' : '招募'}</button>}
            </div>
          </div>
        </aside>

        <section className="center">
          {sel ? <CaseView g={g} c={sel} upd={upd} /> : <p className="muted">从左边选一张案件卡。</p>}
        </section>

        <aside className="logbox">
          <h2>日志</h2>
          {g.log.map((l, i) => <p key={i} className={i === 0 ? 'new' : ''}>{l}</p>)}
        </aside>
      </main>

      {g.event && (
        <div className="modal"><div className="card">
          <h2>{g.event.title}</h2><p>{g.event.text}</p>
          {g.event.choices.map((ch, i) => <button key={i} onClick={() => upd(x => E.resolveEvent(x, i))}>{ch.label}</button>)}
        </div></div>
      )}
      {g.over && (
        <div className="modal"><div className="card">
          <h2>30 天结束</h2>
          {g.over.split('\n').map((l, i) => i === 0 ? <h1 key={i}>{l}</h1> : <p key={i}>{l}</p>)}
          <button onClick={() => { E.clearSave(); setG(E.startGame(E.newGame())); }}>再来一年</button>
        </div></div>
      )}
    </div>
  );
}

function CaseView({ g, c, upd }: { g: Game; c: CaseState; upd: (fn: (g: Game) => Game) => void }) {
  const d = CASE_MAP[c.id];
  const a = E.assess(c);
  const [tab, setTab] = useState<'info' | 'talk' | 'plan'>('info');
  const can = !c.closed && !c.signed && c.opened && !c.meet;
  const hint = E.nextHint(g, c);
  const att = E.attitudes(c);

  return (
    <div className="case">
      <h2>{d.id} {d.title} <small>{d.type} {stars(d.diff)}</small></h2>
      <p>{d.intro}</p>
      {hint && <p className="hint">💡 {hint}</p>}
      {d.transfer && !c.closed && (
        <div className="transfer">
          <p>选择处理方式（耗 1 个时段）：</p>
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
                <b>{p.name}</b> <small>{p.age} 岁 · {p.role} · {p.p}</small>
                <div className="row">情绪 {bar(c.emotion[i], c.emotion[i] > 80 ? '#c0392b' : c.emotion[i] > 60 ? '#e67e22' : '#6b9b5a')} {c.emotion[i]}</div>
                <div className="row">信任 {bar(c.trust[i], '#4a7fb5')} {c.trust[i]}</div>
                <div>诉求：{p.claim}</div>
                <div className="muted">{E.PERSONA_TIP[p.p]}</div>
                {c.clues.includes(`s${i}`) && <div className="secret">隐情：{p.secret}</div>}
              </div>
            ))}
          </div>

          {c.meet && (
            <div className="meet">
              <h3>面对面 · 第 {c.meet.round + 1}/3 回合</h3>
              {c.meet.history.map((h, i) => <p key={i} className={h.startsWith('你') ? 'me' : h.startsWith('（') ? 'react' : ''}>{h}</p>)}
              <p className="speaker"><b>{d.parties[c.meet.who].name}</b>（{d.parties[c.meet.who].p}，情绪 {c.emotion[c.meet.who]}）：{c.meet.line}</p>
              <div className="replies">
                {c.meet.opts.map(k => (
                  <button key={k} onClick={() => upd(x => E.reply(x, c.id, k))}>{k === 'trap' ? E.trapText(c.meet!) : E.REPLY[k]}</button>
                ))}
              </div>
            </div>
          )}

          <div className="tabs">
            {([['info', '走访取证'], ['talk', '背对背沟通'], ['plan', '面对面 · 协议']] as const).map(([k, n]) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>
            ))}
          </div>

          {tab === 'info' && (
            <div>
              <p className="muted">每项耗 1 个时段。核心证据 2—3 条就能打开局面，别把时间浪费在次要材料上。</p>
              {d.clues.map(k => {
                const got = c.clues.includes(k.id);
                return (
                  <div key={k.id} className="clue">
                    <button disabled={got || !can} onClick={() => upd(x => E.investigate(x, c.id, k.id))}>{k.kind}：{k.label}</button>
                    {got && <span>{k.text}</span>}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'talk' && (
            <div>
              <p className="muted">本案还剩 {c.points} 个决策点。冷却不耗决策点，找关键人耗 1 个关系点。</p>
              {d.parties.map((p, i) => (
                <div key={i} className="talkrow">
                  <b>{p.name}</b>
                  {(Object.keys(E.STRATEGY) as Strategy[]).map(s => (
                    <button key={s} title={E.STRATEGY[s].hint} disabled={!can || c.points <= 0} onClick={() => upd(x => E.talk(x, c.id, i as 0 | 1, s))}>{E.STRATEGY[s].name}</button>
                  ))}
                  <button disabled={!can} onClick={() => upd(x => E.cool(x, c.id, i as 0 | 1))}>冷却降温</button>
                  <button disabled={!can || g.credits <= 0} onClick={() => upd(x => E.keyPerson(x, c.id, i as 0 | 1))}>找{d.keyPerson}</button>
                </div>
              ))}
            </div>
          )}

          {tab === 'plan' && (
            <div>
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
            </div>
          )}

          {c.signed && !c.closed && (
            <div className="followup">
              <p>协议已签。清晰度 {Math.round(c.signed.clarity * 100)}%，可执行性 {Math.round(c.signed.feasibility * 100)}%。</p>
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
      {c.closed && <p className="done">本案已结：{({ ok: '调解成功', timeout: '超期放弃', fail: '未能调成', transfer: '已正确转办' } as const)[c.result ?? 'fail']}。</p>}
    </div>
  );
}
