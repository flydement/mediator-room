import { useEffect, useRef, useState } from 'react';
import { CASE_MAP } from './cases';
import * as E from './engine';
import type { CaseState, Game, Strategy } from './types';
import { MeetingStage, PartyFigure, Seal } from './Stage';
import { AgreementDoc, RelationGraph } from './Docs';
import { PLAYER, Portrait, expressionOf, lookOf } from './Portrait';
import { isMuted, play, setMuted, type Sfx } from './sfx';

/** 按日志内容配音效。 */
const SOUND: [RegExp, Sfx][] = [[/摔门|拍桌子|火了|越闹越大/, 'slam'], [/签了字|司法确认/, 'stamp'], [/调解成功|锦旗|转给/, 'ding'], [/新案件/, 'page'], [/冷静|叹/, 'sigh']];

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
  // 时间流逝：1x 下一个时段 4 秒（一天 12 秒）；有弹窗或面对面时自动暂停
  const [speed, setSpeed] = useState(0);
  const busy = !!g.event || !!g.over || !g.tutorialSeen || g.cases.some(c => c.meet);
  useEffect(() => {
    if (!speed || busy) return;
    const t = setInterval(() => upd(E.tick), 4000 / speed);
    return () => clearInterval(t);
  }, [speed, busy]);
  const k = E.kpi(g);
  const [mute, setMute] = useState(isMuted());
  const [toast, setToast] = useState<{ n: number; text: string } | null>(null);
  const last = g.log[0];
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!last) return;
    const s = SOUND.find(([re]) => re.test(last)); if (s) play(s[1]);
    const text = last.replace(/^\[[^\]]*\]\s*/, '');
    setToast(t => ({ n: (t?.n ?? 0) + 1, text }));
    const id = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(id);
  }, [last]);
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const restart = () => { E.clearSave(); setSpeed(0); setG(E.closeTutorial(E.startGame(E.newGame()))); };

  const sel = g.cases.find(c => c.id === g.selected) ?? null;
  const open = g.cases.filter(c => !c.closed).length;
  const lvl = E.repLevel(g.rep);

  return (
    <div className={`app t-${g.slot}`}>
      <header>
        <h1>和事佬调解室</h1>
        <div className="hud">
          <span>📅 {E.dateStr(g.day)} 周{E.WEEK[E.weekday(g.day)]} · {E.SLOT_NAMES[g.slot]}{g.half ? '（过半）' : ''}{E.dayNote(g.day) ? `（${E.dayNote(g.day)}）` : ''}</span>
          <span>💰 ¥{g.funds}</span>
          <span>🏮 口碑 {g.rep}（{E.REP_NAMES[lvl]}）</span>
          <span>🤝 关系点 {g.credits}</span>
          <span>📂 在办 {open}</span>
        </div>
        <div className="hud-btn">
          <span className="speed" role="group" aria-label="时间速度">
            {[0, 1, 2, 4].map(v => <button key={v} className={speed === v ? 'on' : ''} onClick={() => setSpeed(v)}>{v ? `${v}x` : '⏸'}</button>)}
          </span>
          <button className="ghost" aria-label={mute ? '打开声音' : '关闭声音'} onClick={() => { setMuted(!mute); setMute(!mute); }}>{mute ? '🔇' : '🔊'}</button>
          <button onClick={() => upd(E.skipSlot)}>歇一个时段</button>
          <button onClick={() => upd(E.skipDay)}>收工到明天</button>
          <button className="ghost" onClick={() => { if (confirm('重新开始？存档会被覆盖。')) restart(); }}>重开</button>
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
                    <div key={c.id} className={`note ${g.selected === c.id ? 'on' : ''} ${c.result ?? ''}`} onClick={() => { play('page'); upd(x => E.selectCase(x, c.id)); }}>
                      <span className="note-faces">
                        {d.parties.map((p, i) => <Portrait key={i} look={lookOf(p)} expr={expressionOf(c.emotion[i], p.p)} size={30} />)}
                        <b>{d.title}</b>
                      </span>
                      <small>{d.type} {stars(d.diff)}{!c.closed && !c.signed ? ` · 剩 ${Math.max(0, left)} 天` : ''}{c.signed && !c.closed ? ` · ${g.day >= c.signed.dueDay ? '可回访' : `第 ${c.signed.dueDay} 天回访`}` : ''}{c.result === 'ok' ? ' · 成功' : c.result === 'transfer' ? ' · 已转办' : c.result ? ' · 未成' : ''}</small>
                    </div>
                  );
                })}
              </section>
            );
          })}
          {!g.cases.length && <p className="muted">暂时没有案件。</p>}
          <h2>本月考核</h2>
          <table className="kpi"><tbody>
            <tr><td>调解成功率</td><td className={k.done && k.success < 0.65 ? 'warn' : ''}>{k.done ? pct(k.success) : '—'}</td><td className="muted">目标 ≥65%</td></tr>
            <tr><td>协议履行率</td><td>{g.stats.perfAll ? pct(k.perf) : '—'}</td><td className="muted">目标 ≥70%</td></tr>
            <tr><td>群众满意度</td><td>{g.stats.fairN ? pct(k.satisfaction) : '—'}</td><td className="muted">协议公平性</td></tr>
            <tr><td>考核系数</td><td>{k.done ? k.coef : '—'}</td><td className="muted">0.7—1.3</td></tr>
          </tbody></table>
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
            <div>
              陈伯（乡贤，每次 ¥{E.CHEN_FEE}，每周 2 次）：
              {g.staff.chen ? `本周还能请 ${E.chenLeft(g)} 次` : <button disabled={g.day < 7} onClick={() => upd(x => E.hire(x, 'chen'))}>{g.day < 7 ? '第 7 天解锁' : '请他帮忙'}</button>}
            </div>
          </div>
        </aside>

        <section className="center">
          {sel ? <CaseView key={sel.id} g={g} c={sel} upd={upd} /> : <p className="muted">从左边选一张案件卡。</p>}
        </section>

        <aside className="logbox">
          <h2>日志</h2>
          {g.log.map((l, i) => <p key={i} className={i === 0 ? 'new' : ''}>{l}</p>)}
        </aside>
      </main>

      {toast && <div className="toast" key={toast.n} role="status">{toast.text}</div>}
      {g.event && (
        <div className="modal"><div className="card">
          <h2>{g.event.title}</h2><p>{g.event.text}</p>
          {g.event.choices.map((ch, i) => <button key={i} onClick={() => upd(x => E.resolveEvent(x, i))}>{ch.label}</button>)}
        </div></div>
      )}
      {!g.tutorialSeen && !g.over && (
        <div className="modal"><div className="card">
          <h2>欢迎来到和事佬调解室</h2>
          <p>你在老街开了一间调解室。街坊吵架了，会来找你。</p>
          <ol>
            <li><b>受理</b>：听双方说，登记下来。</li>
            <li><b>走访取证</b>：看现场、问邻居，找关键证据。</li>
            <li><b>背对背</b>：分开谈。按性格选说法，问出没说破的隐情。</li>
            <li><b>拼协议</b>：每个条款选一项。🔒 选项要先找到线索。</li>
            <li><b>面对面</b>：三句话说好，双方签字。</li>
            <li><b>回访</b>：三天后看他们有没有照做。</li>
          </ol>
          <p className="muted">你不判谁赢，只帮他们自己愿意把事了了。不属于调解范围的事，要转给对的部门。</p>
          <button className="primary" onClick={() => upd(E.closeTutorial)}>开门营业</button>
        </div></div>
      )}
      {g.over && (
        <div className="modal"><div className="card wide">
          <h2>30 天结束</h2>
          <div className="over-hero">
            <Portrait look={PLAYER} expr={/撤点/.test(g.over) ? 'sigh' : 'smile'} size={90} />
            <div>
              <h1>{g.over.split('\n')[0]}</h1>
              <p>{g.over.split('\n')[1]}</p>
            </div>
            <Seal text={/撤点/.test(g.over) ? '来年再战' : '年度表彰'} color={/撤点/.test(g.over) ? '#777' : '#c0392b'} />
          </div>
          <h3>案件复盘</h3>
          <table className="review"><tbody>
            {g.cases.map(c => (
              <tr key={c.id}>
                <td>{c.id}</td><td>{CASE_MAP[c.id].title}</td>
                <td className={c.result === 'ok' || c.result === 'transfer' ? 'good' : 'bad'}>{({ ok: '成功', fail: '未成', timeout: '超期', transfer: '转办' } as const)[c.result ?? 'fail']}</td>
                <td className="muted">{c.note ?? ''}</td>
              </tr>
            ))}
          </tbody></table>
          <button className="primary" onClick={restart}>再来一局</button>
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
