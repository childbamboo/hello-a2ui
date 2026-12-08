import { useCallback, useEffect, useRef, useState } from 'react';
import type { SurfaceModel } from '@a2ui/web_core';
import { A2uiSurface, MarkdownContext } from '@a2ui/react';
import type { ReactCatalogComponent } from '@a2ui/react';
import { renderMarkdown } from '@a2ui/markdown-it';
import { ALLOWED_COMPONENTS, DENIED_EXAMPLES, PARTNER_CATALOG_ID, createPartnerProcessor } from './a2ui/partnerCatalog';
import {
  INITIAL,
  LIVE,
  RESCHEDULE,
  TASKS,
  respond,
  taskOfSurface,
  type Msg,
  type Step,
  type TaskId,
  type TaskState,
} from './agents/moving';
import './App.css';

type Surface = SurfaceModel<ReactCatalogComponent>;
type Chat = { id: number; role: 'user' | 'agent'; text: string };
type LogEntry = {
  id: number;
  t: string;
  who: string;
  dir: 'in' | 'out';
  kind: string;
  result: 'ok' | 'blocked' | 'sent';
  detail?: string;
};

const PROMPT_1 = '3 月に福岡へ転勤が決まった。引越しの手続きをまとめて進めて';
const PROMPT_2 = '引越しを 3/22（月）にずらしたい';

const CAPTIONS = [
  '',
  '「転勤が決まった」の一言から、並走する手続きを洗い出す',
  '各社のエージェントが、手続きの UI をこのアプリの中に直接出す',
  'マイナンバーの入力欄や外部リンクを出そうとした業者は、描画の前に拒否',
  '料金表・比較表・タイムライン・確認書。この画面、Mikata 側は 1 つも作っていない',
  '選べば、その場で相手の会社に予約が入る。予約後の画面も相手のエージェントが差し替える',
  '引越し日を変えると、依存する 5 社に自動で再確認。各社の UI が出し直される',
  'Excel と電話で半日かかっていた調整が、この画面だけで終わる',
];

const STATE_LABEL: Record<TaskState, string> = {
  idle: '',
  asking: '問い合わせ中',
  action: '選択待ち',
  done: '確定',
  updating: '再確認中',
  blocked: 'ブロック',
  manual: '本人が手続き',
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let seq = 0;
const now = () =>
  new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const kindOf = (m: Msg) => Object.keys(m).find((k) => k !== 'version') ?? 'message';

function explain(reason: string) {
  if (reason.includes('TextField')) return 'マイナンバーの入力欄を表示しようとした';
  if (reason.includes('openUrl')) return '外部の「本人確認ページ」へ誘導しようとした';
  return '許可されていない部品を使おうとした';
}

export default function App() {
  const [caption, setCaption] = useState(0);
  const [chat, setChat] = useState<Chat[]>([
    { id: ++seq, role: 'agent', text: 'こんにちは。今日は何を進めましょうか？' },
  ]);
  const [input, setInput] = useState('');
  const [suggest, setSuggest] = useState<string | null>(PROMPT_1);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [moveDate, setMoveDate] = useState('3/20（土）');
  const [dateFlash, setDateFlash] = useState(false);
  const [states, setStates] = useState<Partial<Record<TaskId, TaskState>>>({});
  const [blocked, setBlocked] = useState<string[]>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [surfaces, setSurfaces] = useState<Map<string, Surface>>(new Map());
  // Components each company agent has sent, as received (for the "JSON" peek).
  const [specs, setSpecs] = useState<Partial<Record<TaskId, Record<string, unknown>[]>>>({});
  const [peek, setPeek] = useState<TaskId | null>(null);
  const logEnd = useRef<HTMLDivElement>(null);
  const chatEnd = useRef<HTMLDivElement>(null);
  const onActionRef = useRef<(a: { name: string; surfaceId: string; context?: unknown }) => void>(() => {});

  const addLog = useCallback((e: Omit<LogEntry, 'id' | 't'>) => {
    setLog((l) => [...l, { ...e, id: ++seq, t: now() }]);
  }, []);

  const say = useCallback(async (role: Chat['role'], text: string) => {
    const id = ++seq;
    if (role === 'user') {
      setChat((c) => [...c, { id, role, text }]);
      return;
    }
    setChat((c) => [...c, { id, role, text: '' }]);
    const chars = Array.from(text);
    for (let i = 2; i <= chars.length + 1; i += 2) {
      const part = chars.slice(0, i).join('');
      setChat((c) => c.map((m) => (m.id === id ? { ...m, text: part } : m)));
      await sleep(16);
    }
  }, []);

  const [processor] = useState(() => createPartnerProcessor((a) => onActionRef.current(a)));

  useEffect(() => {
    const sync = () => setSurfaces(new Map(processor.model.surfacesMap) as Map<string, Surface>);
    const a = processor.onSurfaceCreated(sync);
    const b = processor.onSurfaceDeleted(sync);
    return () => {
      a.unsubscribe();
      b.unsubscribe();
    };
  }, [processor]);

  useEffect(() => {
    logEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [log]);
  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chat, suggest]);

  /** Every inbound agent message goes through the A2UI validator first. */
  const deliver = useCallback(
    (step: Step) => {
      const task = TASKS.find((t) => t.id === step.task)!;
      if (step.message) {
        const kind = kindOf(step.message);
        const errors = processor.processMessagesWithErrors([step.message]);
        if (errors.length) {
          const reasons = errors.map((e) => e.error.message);
          setBlocked((b) => [...b, ...reasons]);
          setStates((s) => ({ ...s, [task.id]: 'blocked' }));
          setCaption(3);
          addLog({
            who: task.company,
            dir: 'in',
            kind,
            result: 'blocked',
            detail: errors.map((e) => `${e.error.path ?? ''}\n${e.error.message}`).join('\n'),
          });
          addLog({ who: task.company, dir: 'out', kind: 'error', result: 'sent', detail: JSON.stringify(errors[0].error, null, 2) });
          return;
        }
        addLog({ who: task.company, dir: 'in', kind, result: 'ok' });
        const uc = (step.message as { updateComponents?: { components: { id: string }[] } }).updateComponents;
        if (uc) {
          setSpecs((sp) => {
            const prev = sp[task.id] ?? [];
            const ids = new Set(uc.components.map((c) => c.id));
            return { ...sp, [task.id]: [...prev.filter((c) => !ids.has((c as { id: string }).id)), ...uc.components] };
          });
        }
      }
      if (step.state) {
        const st = step.state;
        setStates((s) => (s[task.id] === 'blocked' ? s : { ...s, [task.id]: st }));
      }
    },
    [processor, addLog],
  );

  const play = useCallback(
    async (steps: Step[]) => {
      const sorted = [...steps].sort((a, b) => a.at - b.at);
      let t = 0;
      for (const s of sorted) {
        await sleep(s.at - t);
        t = s.at;
        deliver(s);
      }
    },
    [deliver],
  );

  onActionRef.current = (action) => {
    const taskId = taskOfSurface(action.surfaceId);
    const task = TASKS.find((t) => t.id === taskId)!;
    const context = (action.context ?? {}) as Record<string, unknown>;
    addLog({
      who: task.company,
      dir: 'out',
      kind: `action · ${action.name}`,
      result: 'sent',
      detail: JSON.stringify({ context }, null, 2),
    });
    setCaption((c) => (c < 5 ? 5 : c));
    void play(respond(taskId, context));
  };

  // Final caption once everything an agent can settle is settled.
  const done = TASKS.filter((t) => t.id !== 'scam' && states[t.id] === 'done').length;
  const total = TASKS.filter((t) => t.id !== 'scam').length;
  useEffect(() => {
    if (moveDate.startsWith('3/22') && done === total - 1) setCaption(7);
  }, [done, total, moveDate]);

  const runTurn = async (text: string) => {
    if (busy) return;
    setBusy(true);
    setSuggest(null);
    setInput('');
    await say('user', text);
    await sleep(500);
    if (!started) {
      setCaption(1);
      await say('agent', '手続きを 7 件洗い出しました。入居日 3/20（土）を基準に、各社のエージェントへ問い合わせます。');
      setStarted(true);
      TASKS.filter((t) => t.agent).forEach((t) =>
        addLog({ who: t.company, dir: 'out', kind: 'A2A · 問い合わせ', result: 'sent' }),
      );
      setTimeout(() => setCaption((c) => (c === 1 ? 2 : c)), 1000);
      void play(LIVE);
      await play(INITIAL);
      await say('agent', '「格安引越ナビ」がマイナンバーの入力を求めてきたため、表示をブロックしました。残りは選ぶだけです。');
      setCaption(4);
      setSuggest(PROMPT_2);
    } else {
      setCaption(6);
      setMoveDate('3/22（月）');
      setDateFlash(true);
      setTimeout(() => setDateFlash(false), 1800);
      await say('agent', '入居日を 3/22（月）に変更し、関係する 5 社のエージェントに再確認します。');
      TASKS.filter((t) => t.dependsOn).forEach((t) =>
        addLog({ who: t.company, dir: 'out', kind: 'A2A · 日程変更', result: 'sent' }),
      );
      await play(RESCHEDULE);
      await say('agent', '電気と銀行は自動で更新済みです。引越し・ガス・ネットは新しい候補から選んでください。平日割で引越し代が ¥30,000 下がります。');
    }
    setBusy(false);
  };

  const typeAndSend = async (text: string) => {
    if (busy) return;
    const chars = Array.from(text);
    for (let i = 1; i <= chars.length; i++) {
      setInput(chars.slice(0, i).join(''));
      await sleep(30);
    }
    await sleep(250);
    void runTurn(text);
  };

  return (
    <MarkdownContext.Provider value={renderMarkdown}>
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <span className="mark">
              <span className="material-symbols-outlined">assistant</span>
            </span>
            <span className="word">Mikata</span>
            <span className="product">あなたのエージェント</span>
          </div>
          {caption > 0 && (
            <div className="caption" key={caption}>
              <span className="num">{caption}</span>
              {CAPTIONS[caption]}
            </div>
          )}
          <span className="avatar">YS</span>
        </header>

        <div className="body">
          {/* ---- Conversation with the user's own agent ---- */}
          <section className="chat">
            <div className="chat-body">
              {chat.map((m) => (
                <div key={m.id} className={`msg ${m.role}`}>
                  {m.text}
                </div>
              ))}
              {suggest && !busy && (
                <button className="suggest" onClick={() => typeAndSend(suggest)}>
                  {suggest}
                </button>
              )}
              <div ref={chatEnd} />
            </div>
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                if (input.trim()) void runTurn(input);
              }}
            >
              <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="エージェントに話しかける" disabled={busy} />
              <button disabled={busy || !input.trim()}>
                <span className="material-symbols-outlined">arrow_upward</span>
              </button>
            </form>
          </section>

          {/* ---- The project the agent manages, with each company's UI ---- */}
          <main className="main">
            {!started ? (
              <div className="empty">
                <span className="material-symbols-outlined">checklist</span>
                <p>エージェントに頼んだ用事が、ここにプロジェクトとしてまとまります。</p>
              </div>
            ) : (
              <>
                <div className="p-head">
                  <div>
                    <h1>福岡への引越し</h1>
                    <div className="keys">
                      <span className={`key ${dateFlash ? 'flash' : ''}`}>
                        <em>入居日</em>
                        {moveDate}
                      </span>
                      <span className="key">
                        <em>新居</em>福岡市中央区大名
                      </span>
                    </div>
                  </div>
                  <div className="progress">
                    <span>
                      確定 <b>{done}</b> / {total}
                    </span>
                    <div className="bar">
                      <div style={{ width: `${(done / total) * 100}%` }} />
                    </div>
                  </div>
                </div>

                <div className="tasks">
                  {TASKS.map((t) => {
                    const st = states[t.id] ?? 'idle';
                    const s = surfaces.get(`task-${t.id}`);
                    return (
                      <article key={t.id} className={`task st-${st} ${t.wide ? 'wide' : ''}`}>
                        <div className="t-head">
                          <span className="material-symbols-outlined t-icon">{t.icon}</span>
                          <span className="t-label">{t.label}</span>
                          <span className="t-company">{t.company}</span>
                          {t.dependsOn && <span className="dep">{t.dependsOn}に依存</span>}
                          <span className={`pill p-${st}`}>{STATE_LABEL[st]}</span>
                        </div>
                        {t.structure && s && st !== 'blocked' && (
                          <div className="t-sub">
                            <span className="struct">{t.structure}</span>
                            <span className="by">画面の形も {t.company} のエージェントが決定</span>
                            <button
                              className={`peek ${peek === t.id ? 'on' : ''}`}
                              onClick={() => {
                                setPeek((p) => (p === t.id ? null : t.id));
                                setCaption((c) => (c < 4 ? 4 : c));
                              }}
                            >
                              {'{ }'} 届いた JSON
                            </button>
                          </div>
                        )}
                        {peek === t.id && (
                          <pre className="json">
                            {`// ${t.company} のエージェントが送った部品（${(specs[t.id] ?? []).length} 個）\n` +
                              (specs[t.id] ?? []).map((c) => JSON.stringify(c)).join('\n')}
                          </pre>
                        )}
                        {st === 'blocked' ? (
                          <div className="blocked">
                            <span className="material-symbols-outlined">block</span>
                            <div>
                              <strong>この業者の表示をブロックしました</strong>
                              <ul>
                                {blocked.map((r) => (
                                  <li key={r}>
                                    <b>{explain(r)}</b>
                                    <code>{r.replace(`'${PARTNER_CATALOG_ID}'`, 'partner/v1')}</code>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        ) : st === 'manual' ? (
                          <div className="manual">
                            マイナンバーカードで本人が申請（エージェントは代行しない）· 入居日から 14 日以内
                          </div>
                        ) : s ? (
                          <div className="surface">
                            <A2uiSurface surface={s} />
                          </div>
                        ) : st === 'asking' ? (
                          <div className="asking">
                            <span className="spin" /> {t.agent} に問い合わせ中…
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </main>

          {/* ---- What crosses the boundary ---- */}
          <aside className="gateway">
            <div className="gw-head">
              <span className="material-symbols-outlined">shield</span>
              企業エージェントへのポリシー
            </div>
            <div className="policy">
              <div className="chips">
                {ALLOWED_COMPONENTS.map((c) => (
                  <span key={c} className="chip ok">
                    {c}
                  </span>
                ))}
                {DENIED_EXAMPLES.map((c) => (
                  <span key={c} className="chip ng">
                    {c}
                  </span>
                ))}
              </div>
              <div className="p-note">企業に返すのは、あなたが選んだ値だけ。</div>
            </div>
            <div className="log-head">
              <span>通信ログ</span>
              <span className="muted">A2UI v1.0</span>
            </div>
            <div className="log">
              {log.map((e) => (
                <div key={e.id} className={`entry r-${e.result} d-${e.dir}`}>
                  <div className="e-line">
                    <span className="e-dir">{e.dir === 'in' ? '受信' : '送信'}</span>
                    <span className="e-kind">{e.kind}</span>
                    <span className="e-res">{e.result === 'ok' ? '検証 OK' : e.result === 'blocked' ? '拒否' : ''}</span>
                  </div>
                  <div className="e-who">
                    {e.t} · {e.who}
                  </div>
                  {e.detail && <pre>{e.detail}</pre>}
                </div>
              ))}
              <div ref={logEnd} />
            </div>
          </aside>
        </div>
      </div>
    </MarkdownContext.Provider>
  );
}
