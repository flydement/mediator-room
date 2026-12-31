import { useEffect, useRef, useState } from 'react';
import { CASE_MAP } from './cases';
import * as E from './engine';
import type { CaseState, Difficulty, Game } from './types';
import { Seal } from './Stage';
import CaseView, { stars } from './CaseView';
import { PLAYER, Portrait, expressionOf, lookOf } from './Portrait';
import { isMuted, play, setMuted, type Sfx } from './sfx';
import { getTextSpeed, setTextSpeed, type TextSpeed } from './Stage';

/** 按日志内容配音效。 */
const SOUND: [RegExp, Sfx][] = [[/摔门|拍桌子|火了|越闹越大/, 'slam'], [/签了字|司法确认/, 'stamp'], [/调解成功|锦旗|转给/, 'ding'], [/新案件/, 'page'], [/冷静|叹/, 'sigh']];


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
  const [textSpeed, setTextSpeedState] = useState<TextSpeed>(getTextSpeed());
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
  const restart = (d: Difficulty = g.difficulty ?? 'normal') => { E.clearSave(); setSpeed(0); setG(E.closeTutorial(E.startGame(E.newGame(undefined, d)))); };
  const [settings, setSettings] = useState(false);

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
          <button className="ghost" aria-label="设置" onClick={() => setSettings(true)}>⚙</button>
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

      {settings && (
        <div className="modal" onClick={e => { if (e.target === e.currentTarget) setSettings(false); }}><div className="card">
          <h2>设置</h2>
          <p>当前难度：<b>{E.DIFFICULTY[g.difficulty ?? 'normal'].name}</b>（{E.DIFFICULTY[g.difficulty ?? 'normal'].desc}）</p>
          <p className="muted">换难度会重开一局。本局案件：{g.schedule?.filter(a => !CASE_MAP[a[1]].transfer).length ?? 12} 件，每局从 {Object.keys(CASE_MAP).length - 2} 件里抽。</p>
          <div className="diffs">
            {(Object.keys(E.DIFFICULTY) as Difficulty[]).map(k => (
              <button key={k} onClick={() => { if (confirm(`以「${E.DIFFICULTY[k].name}」重开一局？`)) { restart(k); setSettings(false); } }}>{E.DIFFICULTY[k].name}</button>
            ))}
          </div>
          <h3>对白速度</h3>
          <div className="diffs">
            {([['slow', '慢'], ['normal', '中'], ['fast', '快'], ['instant', '立即']] as const).map(([k, n]) => (
              <button key={k} className={textSpeed === k ? 'on' : ''} onClick={() => { setTextSpeedState(k); setTextSpeed(k); }}>{n}</button>
            ))}
          </div>
          <h3>声音</h3>
          <button onClick={() => { setMuted(!mute); setMute(!mute); }}>{mute ? '🔇 已静音，点击打开' : '🔊 已打开，点击静音'}</button>
          <button className="primary" onClick={() => setSettings(false)}>关闭</button>
        </div></div>
      )}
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
          <p><b>选难度，开门营业：</b></p>
          <div className="diffs">
            {(Object.keys(E.DIFFICULTY) as Difficulty[]).map(k => (
              <button key={k} className={k === 'normal' ? 'primary' : ''} onClick={() => upd(x => E.setDifficulty(x, k))}>
                <b>{E.DIFFICULTY[k].name}</b><small>{E.DIFFICULTY[k].desc}</small>
              </button>
            ))}
          </div>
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
          <button className="primary" onClick={() => restart()}>再来一局</button>
        </div></div>
      )}
    </div>
  );
}

