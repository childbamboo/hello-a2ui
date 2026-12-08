import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SurfaceModel } from '@a2ui/web_core';
import { A2uiSurface, MarkdownContext } from '@a2ui/react';
import type { ReactCatalogComponent } from '@a2ui/react';
import { renderMarkdown } from '@a2ui/markdown-it';
import { ALLOWED_COMPONENTS, createPartnerProcessor } from './a2ui/partnerCatalog';
import {
  INITIAL,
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
type Comp = Record<string, unknown> & { id: string; component: string };

/** What crossed the boundary, in plain words (replaces a raw protocol log). */
type Event = { id: number; dir: 'in' | 'out' | 'ng'; who: string; what: string };

/** The panel that explains the screen currently in focus. */
type Focus =
  | { kind: 'recv'; task: TaskId }
  | { kind: 'send'; task: TaskId; payload: Record<string, unknown> }
  | { kind: 'blocked'; task: TaskId };

const PROMPT_1 = '3 月に福岡へ転勤が決まった。引越しの手続きをまとめて進めて';
const PROMPT_2 = '引越しを 3/22（月）にずらしたい';

const CAPTIONS = [
  '',
  '各社のエージェントが、自分の画面をあなたのエージェントに出す',
  '危ない画面は、描画の前に拒否',
  '日付を 1 つ変えると、5 社が自動で出し直す',
];

const STATE_LABEL: Record<TaskState, string> = {
  idle: '',
  asking: '問い合わせ中',
  action: '選択待ち',
  todo: 'やること 3 件',
  done: '確定',
  updating: '再確認中',
  blocked: 'ブロック',
  manual: '本人が手続き',
};

/**
 * Which received components to show for each company's screen, and which
 * element on screen they correspond to. `need` picks the variant whose
 * components arrived most recently.
 */
type Excerpt = { need: string; ids: string[]; hl: string[]; dom?: string; lead: string };
const EXCERPTS: Partial<Record<TaskId, Excerpt[]>> = {
  mover: [
    { need: 'todo', ids: ['todo', 'todoItem'], hl: ['todoItem'], dom: '受け取り', lead: 'チェックリストも、業者のエージェントが送ってきた部品。List が CheckBox を項目の数だけ並べる。' },
    { need: 'r0322', ids: ['r0322', 'c0322pm', 'c0322pmL'], hl: ['c0322pm', 'c0322pmL'], dom: '¥92,000', lead: '料金表という画面は Mikata にない。届くのは Row と Button の組み合わせだけ。' },
    { need: 'r0320', ids: ['r0320', 'c0320pm', 'c0320pmL'], hl: ['c0320pm', 'c0320pmL'], dom: '¥118,000', lead: '料金表という画面は Mikata にない。届くのは Row と Button の組み合わせだけ。' },
  ],
  power: [{ need: 'cb', ids: ['cm', 'cm0', 'cm1', 'pstdbb'], hl: ['pstdbb'], dom: '選ぶ', lead: '比較表も、Row を縦に積んだだけ。どの行を出すかは電力会社が決める。' }],
  net: [{ need: 'steps', ids: ['steps', 'step', 'stepW'], hl: ['steps', 'step'], lead: 'タイムラインは、List がデータの件数だけ Row を繰り返したもの。' }],
  bank: [{ need: 'kva', ids: ['kva', 'kval', 'kvav'], hl: ['kvav'], dom: '福岡市中央区', lead: '確認書は、ラベルと値の Text を Row で並べたもの。値はデータから差し込まれる。' }],
  gas: [{ need: 'slot', ids: ['slot', 'go'], hl: ['slot'], dom: '15–17', lead: 'ガスは選択肢を 1 つ出すだけ。画面の大きさも相手が決める。' }],
};

type Section = 'mine' | 'done' | 'none';
const sectionOf = (st: TaskState): Section | null =>
  st === 'done' ? 'done' : st === 'blocked' || st === 'manual' ? 'none' : st === 'updating' ? null : 'mine';
const SECTIONS: { id: Section; title: string }[] = [
  { id: 'mine', title: 'あなたの番' },
  { id: 'done', title: '済み' },
  { id: 'none', title: '対応不要' },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let seq = 0;
const kindOf = (m: Msg) => Object.keys(m).find((k) => k !== 'version') ?? 'message';
const short = (c: Comp) => JSON.stringify(c);

export default function App() {
  const [caption, setCaption] = useState(0);
  const [chat, setChat] = useState<Chat[]>([{ id: ++seq, role: 'agent', text: 'こんにちは。今日は何を進めましょうか？' }]);
  const [input, setInput] = useState('');
  const [suggest, setSuggest] = useState<string | null>(PROMPT_1);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [moveDate, setMoveDate] = useState('3/20（土）');
  const [dateFlash, setDateFlash] = useState(false);
  const [states, setStates] = useState<Partial<Record<TaskId, TaskState>>>({});
  const [events, setEvents] = useState<Event[]>([]);
  const [surfaces, setSurfaces] = useState<Map<string, Surface>>(new Map());
  // Every component each company has sent, with the order it arrived in.
  const [specs, setSpecs] = useState<Partial<Record<TaskId, Record<string, { c: Comp; n: number }>>>>({});
  const [rejected, setRejected] = useState<{ comps: Comp[]; reason: string }[]>([]);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [summaries, setSummaries] = useState<Partial<Record<TaskId, string>>>({});
  const [opened, setOpened] = useState<TaskId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // A card being re-checked stays where it was until the company answers.
  const lastSection = useRef<Partial<Record<TaskId, Section>>>({});
  const chatEnd = useRef<HTMLDivElement>(null);
  const onActionRef = useRef<(a: { name: string; surfaceId: string; context?: unknown }) => void>(() => {});

  const addEvent = useCallback((e: Omit<Event, 'id'>) => setEvents((l) => [...l, { ...e, id: ++seq }].slice(-9)), []);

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
    chatEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chat, suggest]);

  /** Every inbound agent message goes through the A2UI validator first. */
  const deliver = useCallback(
    (step: Step) => {
      const task = TASKS.find((t) => t.id === step.task)!;
      if (step.message) {
        const kind = kindOf(step.message);
        const uc = (step.message as { updateComponents?: { components: Comp[] } }).updateComponents;
        const errors = processor.processMessagesWithErrors([step.message]);
        if (errors.length) {
          const reason = errors[0].error.message;
          setRejected((r) => [...r, { comps: uc?.components ?? [], reason }]);
          setStates((s) => ({ ...s, [task.id]: 'blocked' }));
          setCaption(2);
          setFocus({ kind: 'blocked', task: task.id });
          const what = /TextField/.test(reason) ? 'TextField（入力欄）' : /openUrl/.test(reason) ? 'openUrl（外部リンク）' : '許可外の部品';
          addEvent({ dir: 'ng', who: task.company, what: `${what} を拒否` });
          return;
        }
        if (uc) {
          const n = ++seq;
          setSpecs((sp) => {
            const prev = { ...(sp[task.id] ?? {}) };
            for (const c of uc.components) prev[c.id] = { c, n };
            return { ...sp, [task.id]: prev };
          });
          addEvent({ dir: 'in', who: task.company, what: `画面の部品 ${uc.components.length} 個` });
        } else if (kind === 'updateDataModel') {
          addEvent({ dir: 'in', who: task.company, what: 'データ（金額・日付）' });
        }
      }
      if (step.summary) {
        const sm = step.summary;
        setSummaries((s) => ({ ...s, [task.id]: sm }));
      }
      if (step.state) {
        const st = step.state;
        setStates((s) => (s[task.id] === 'blocked' ? s : { ...s, [task.id]: st }));
      }
    },
    [processor, addEvent],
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

  /** Sends the customer's choice to the company; `auto` = the customer's agent chose on their behalf. */
  const act = (taskId: TaskId, name: string, context: Record<string, unknown>, auto = false) => {
    const task = TASKS.find((t) => t.id === taskId)!;
    const payload = { name, context };
    addEvent({ dir: 'out', who: task.company, what: `${auto ? '代理 · ' : ''}${name} ${JSON.stringify(context)}` });
    if (auto) {
      void play(respond(taskId, context));
      return;
    }
    setFocus({ kind: 'send', task: taskId, payload });
    void play(respond(taskId, context)).then(async () => {
      await sleep(900);
      setFocus((f) => (f?.kind === 'send' && f.task === taskId && EXCERPTS[taskId] ? { kind: 'recv', task: taskId } : f));
    });
  };
  onActionRef.current = (action) => act(taskOfSurface(action.surfaceId), action.name, (action.context ?? {}) as Record<string, unknown>);

  const done = TASKS.filter((t) => t.id !== 'scam' && (states[t.id] === 'done' || states[t.id] === 'todo')).length;
  const total = TASKS.filter((t) => t.id !== 'scam').length;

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
      const initial = play(INITIAL);
      await sleep(4600);
      // The customer's own agent settles what needs no judgement, using saved preferences.
      act('power', 'apply', { plan: 'std' }, true);
      act('bank', 'schedule', {}, true);
      await say('agent', '電気と銀行は、いつもの条件（標準プラン・登録済みの本人確認）で確定しておきました。');
      await initial;
      await say('agent', '「格安引越ナビ」がマイナンバーの入力を求めてきたため、表示をブロックしました。残りは選ぶだけです。');
      setSuggest(PROMPT_2);
    } else {
      setCaption(3);
      setFocus(null);
      setOpened(null);
      setMoveDate('3/22（月）');
      setDateFlash(true);
      setTimeout(() => setDateFlash(false), 1800);
      await say('agent', '入居日を 3/22（月）に変更し、関係する 5 社のエージェントに再確認します。');
      await play(RESCHEDULE);
      setNotice('5 社に再確認 → 2 社は自動で更新、3 社は新しい候補を出し直し');
      await say('agent', '電気と銀行は自動で更新しました。引越し・ネット・ガスは新しい候補から選んでください。平日割で引越し代が ¥30,000 下がります。');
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

  // ---- The explanation panel -------------------------------------------------
  const excerpt = (task: TaskId): Excerpt | undefined => {
    const sp = specs[task] ?? {};
    const options = (EXCERPTS[task] ?? []).filter((e) => sp[e.need]);
    return options.sort((a, b) => sp[b.need].n - sp[a.need].n)[0];
  };
  const focusEx = focus?.kind === 'recv' ? excerpt(focus.task) : undefined;

  // Mark the on-screen element the highlighted JSON lines describe.
  useLayoutEffect(() => {
    document.querySelectorAll('.hl-target').forEach((el) => el.classList.remove('hl-target'));
    if (!focus || focus.kind !== 'recv' || !focusEx) return;
    const root = document.querySelector(`[data-task="${focus.task}"] .surface`);
    if (!root) return;
    if (!focusEx.dom) {
      root.classList.add('hl-target');
      return;
    }
    const el = [...root.querySelectorAll('button, .a2ui-text, label')].find((e) => e.textContent?.includes(focusEx.dom!));
    (el?.closest('a2ui-checkbox') ?? el)?.classList.add('hl-target');
  });

  const focusTask = focus ? TASKS.find((t) => t.id === focus.task)! : null;

  const sectionFor = (id: TaskId): Section => {
    const sec = sectionOf(states[id] ?? 'idle') ?? lastSection.current[id] ?? 'mine';
    lastSection.current[id] = sec;
    return sec;
  };

  const renderCard = (t: (typeof TASKS)[number]) => {
    const st = states[t.id] ?? 'idle';
    const s = surfaces.get(`task-${t.id}`);
    const inFocus = focus?.task === t.id;
    return (
      <article key={t.id} data-task={t.id} className={`task st-${st} ${t.wide ? 'wide' : ''} ${inFocus ? 'in-focus' : ''}`}>
        <div className="t-head">
          <span className="t-label">{t.label}</span>
          <span className="t-company">{t.company}</span>
          {t.structure && s && st !== 'blocked' && EXCERPTS[t.id] && (
            <button className="peek" onClick={() => setFocus(inFocus && focus?.kind === 'recv' ? null : { kind: 'recv', task: t.id })}>
              正体を見る
            </button>
          )}
          <span className={`status s-${st}`}>{STATE_LABEL[st]}</span>
        </div>
        {st === 'blocked' ? (
          <div className="blocked">
            <strong>この業者の画面は表示していません</strong>
            <span>マイナンバーの入力欄と、外部の「本人確認ページ」へのリンクを出そうとしました。</span>
          </div>
        ) : st === 'manual' ? (
          <div className="manual">マイナンバーカードで本人が申請（エージェントは代行しない）· 入居日から 14 日以内</div>
        ) : s ? (
          <div className="surface">
            <A2uiSurface surface={s} />
          </div>
        ) : st === 'asking' ? (
          <div className="asking">
            <span className="spin" /> {t.agent} に問い合わせ中
          </div>
        ) : null}
      </article>
    );
  };

  return (
    <MarkdownContext.Provider value={renderMarkdown}>
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <span className="word">Mikata</span>
            <span className="product">あなたのエージェント</span>
          </div>
          {caption > 0 && (
            <div className="caption" key={caption}>
              <span className="num">{String(caption).padStart(2, '0')}</span>
              {CAPTIONS[caption]}
            </div>
          )}
        </header>

        <div className={`body ${focus ? "focused" : ""}`}>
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
              <button disabled={busy || !input.trim()} aria-label="送信">
                <span className="material-symbols-outlined">arrow_upward</span>
              </button>
            </form>
          </section>

          {/* ---- The project the agent manages, with each company's UI ---- */}
          <main className="main">
            {!started ? (
              <div className="empty">エージェントに頼んだ用事が、ここにまとまります。</div>
            ) : (
              <>
                <div className="p-head">
                  <div>
                    <h1>福岡への引越し</h1>
                    <div className="keys">
                      <span className={`key ${dateFlash ? 'flash' : ''}`}>
                        入居日 <b>{moveDate}</b>
                        <em>← 5 社がこの日付に依存</em>
                      </span>
                      <span className="key">新居 福岡市中央区大名</span>
                    </div>
                  </div>
                  <div className="progress">
                    <b>{done}</b> / {total} 確定
                    <div className="bar">
                      <div style={{ width: `${(done / total) * 100}%` }} />
                    </div>
                  </div>
                </div>

                {notice && <div className="notice">{notice}</div>}
                {SECTIONS.map((sec) => {
                  const list = TASKS.filter((t) => sectionFor(t.id) === sec.id);
                  if (!list.length) return null;
                  return (
                    <section key={sec.id} className={`sec sec-${sec.id}`}>
                      <h2>
                        {sec.title}
                        <span>{list.length}</span>
                      </h2>
                      {sec.id === 'done' ? (
                        <div className="rows">
                          {list.map((t) => {
                            const st = states[t.id] ?? 'idle';
                            const s = surfaces.get(`task-${t.id}`);
                            return (
                              <div key={t.id} data-task={t.id} className={`row-item st-${st}`}>
                                <button className="row-line" onClick={() => setOpened(opened === t.id ? null : t.id)}>
                                  <span className="t-label">{t.label}</span>
                                  <span className="t-company">{t.company}</span>
                                  <span className="r-sum">{summaries[t.id]}</span>
                                  <span className={`status s-${st}`}>{STATE_LABEL[st]}</span>
                                </button>
                                {opened === t.id && s && (
                                  <div className="surface">
                                    <A2uiSurface surface={s} />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="tasks">{list.map(renderCard)}</div>
                      )}
                    </section>
                  );
                })}
              </>
            )}
          </main>

          {/* ---- What this screen actually is ---- */}
          <aside className={`explain ${focus ? "open" : ""}`}>
            <div className="x-head">
              この画面の正体
              {focus && (
                <button className="x-close" onClick={() => setFocus(null)} aria-label="閉じる">
                  ✕
                </button>
              )}
            </div>
            {!focus || !focusTask ? (
              <p className="x-idle">
                各社から届くのは、画面ではなく<b>部品の組み合わせ（JSON）</b>です。Mikata は部品を描くだけで、引越しの画面は 1 つも持っていません。
              </p>
            ) : focus.kind === 'recv' && focusEx ? (
              <div className="x-body" key={`r-${focus.task}-${focusEx.need}`}>
                <div className="x-route">
                  {focusTask.company} <span>→</span> Mikata
                </div>
                <p className="x-lead">{focusEx.lead}</p>
                <pre className="x-code">
                  {focusEx.ids
                    .map((id) => specs[focus.task]?.[id]?.c)
                    .filter((c): c is Comp => !!c)
                    .map((c) => (
                      <code key={c.id} className={focusEx.hl.includes(c.id) ? 'hl' : ''}>
                        {short(c)}
                      </code>
                    ))}
                </pre>
                <p className="x-foot">色の付いた行が、画面の色の付いた部分です。</p>
              </div>
            ) : focus.kind === 'send' ? (
              <div className="x-body" key={`s-${focus.task}-${JSON.stringify(focus.payload)}`}>
                <div className="x-route">
                  Mikata <span>→</span> {focusTask.company}
                </div>
                <p className="x-lead">押したときに相手へ返るのは、この値だけ。名前や住所は送りません。</p>
                <pre className="x-code">
                  <code className="hl">{JSON.stringify(focus.payload)}</code>
                </pre>
              </div>
            ) : focus.kind === 'blocked' ? (
              <div className="x-body ng" key={`b-${rejected.length}`}>
                <div className="x-route">
                  {focusTask.company} <span>→</span> Mikata
                </div>
                <p className="x-lead">
                  社外のエージェントに使わせる部品は <b>{ALLOWED_COMPONENTS.length} 種類だけ</b>。入力欄（TextField）や外部リンク（openUrl）は、その中にありません。描画する前に拒否し、相手にはエラーを返します。
                </p>
                <pre className="x-code">
                  {rejected.flatMap(({ comps }) =>
                    comps
                      .filter((c) => c.component === 'TextField' || JSON.stringify(c).includes('openUrl'))
                      .map((c) => (
                        <code key={c.id + c.component} className="ng">
                          {short(c)}
                        </code>
                      )),
                  )}
                </pre>
              </div>
            ) : null}

            <div className="x-log">
              <div className="x-log-head">やりとり</div>
              {events.map((e) => (
                <div key={e.id} className={`ev ev-${e.dir}`}>
                  <span className="ev-dir">{e.dir === 'in' ? '受信' : e.dir === 'out' ? '送信' : '拒否'}</span>
                  <span className="ev-who">{e.who}</span>
                  <span className="ev-what">{e.what}</span>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </div>
    </MarkdownContext.Provider>
  );
}
