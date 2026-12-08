import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageProcessor } from '@a2ui/web_core';
import type { SurfaceModel } from '@a2ui/web_core';
import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1';
import { A2uiSurface, MarkdownContext } from '@a2ui/react';
import type { ReactCatalogComponent } from '@a2ui/react';
import { renderMarkdown } from '@a2ui/markdown-it';
import { respond, type UserInput, type A2uiMessage } from './agent/travelAgent';
import './App.css';

type Surface = SurfaceModel<ReactCatalogComponent>;

type ChatItem =
  | { id: number; kind: 'user'; text: string }
  | { id: number; kind: 'agent'; text: string; typing: boolean }
  | { id: number; kind: 'thinking'; label: string }
  | { id: number; kind: 'surface'; surfaceId: string }
  | { id: number; kind: 'action'; label: string };

type LogItem = {
  id: number;
  dir: 'down' | 'up';
  title: string;
  json: string;
  t: string;
};

const PROMPT = '来週木曜 12/17、大阪で 14 時から商談です。出張の手配をお願いします';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let seq = 0;
const nextId = () => ++seq;

function describe(msg: A2uiMessage): string {
  if ('createSurface' in msg) {
    const m = msg.createSurface as { surfaceId: string };
    return `createSurface · ${m.surfaceId}`;
  }
  if ('updateComponents' in msg) {
    const m = msg.updateComponents as { surfaceId: string; components: unknown[] };
    return `updateComponents · ${m.components.length} components`;
  }
  if ('updateDataModel' in msg) {
    const m = msg.updateDataModel as { path: string };
    return `updateDataModel · ${m.path}`;
  }
  return Object.keys(msg).filter((k) => k !== 'version')[0] ?? 'message';
}

const BUTTON_LABELS: Record<string, string> = {
  select_train: '「これにする」をクリック',
  submit_application: '「申請する」をクリック',
  edit: '「便を変更」をクリック',
  share: '「チームに共有」をクリック',
  open_calendar: '「予定を確認」をクリック',
};

export default function App() {
  const [chat, setChat] = useState<ChatItem[]>([]);
  const [log, setLog] = useState<LogItem[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState({ down: 0, up: 0, bytes: 0 });
  const busyRef = useRef(false);
  const chatEnd = useRef<HTMLDivElement>(null);
  const logEnd = useRef<HTMLDivElement>(null);
  const runTurnRef = useRef<(i: UserInput) => Promise<void>>(async () => {});

  const pushLog = useCallback((dir: LogItem['dir'], title: string, payload: unknown) => {
    const json = JSON.stringify(payload, null, 2);
    setLog((l) => [
      ...l,
      { id: nextId(), dir, title, json, t: new Date().toLocaleTimeString('ja-JP') },
    ]);
    setStats((s) => ({
      down: s.down + (dir === 'down' ? 1 : 0),
      up: s.up + (dir === 'up' ? 1 : 0),
      bytes: s.bytes + JSON.stringify(payload).length,
    }));
  }, []);

  const [processor] = useState(
    () =>
      new MessageProcessor([basicCatalog], (action) => {
        // Renderer → Agent: a user interaction, as a structured A2UI event.
        const envelope = { version: '1.0', action };
        if (busyRef.current) return;
        pushLog('up', `action · ${action.name}`, envelope);
        runTurnRef.current({
          type: 'action',
          name: action.name,
          surfaceId: action.surfaceId,
          context: (action.context ?? {}) as Record<string, unknown>,
        });
      }),
  );
  const [surfaces, setSurfaces] = useState<Map<string, Surface>>(new Map());

  useEffect(() => {
    const sync = () => setSurfaces(new Map(processor.model.surfacesMap) as Map<string, Surface>);
    const a = processor.onSurfaceCreated(sync);
    const b = processor.onSurfaceDeleted(sync);
    return () => {
      a.unsubscribe();
      b.unsubscribe();
    };
  }, [processor]);

  // Keep the newest content in view, including when a surface grows as data streams in.
  const chatInner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = chatInner.current;
    if (!el) return;
    const scroll = () => chatEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    const ro = new ResizeObserver(scroll);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    logEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [log]);

  const runTurn = useCallback(
    async (userInput: UserInput) => {
      busyRef.current = true;
      setBusy(true);
      if (userInput.type === 'text') {
        setChat((c) => [...c, { id: nextId(), kind: 'user', text: userInput.text }]);
      } else {
        setChat((c) => [
          ...c,
          { id: nextId(), kind: 'action', label: BUTTON_LABELS[userInput.name] ?? userInput.name },
        ]);
      }
      await sleep(400);

      for (const ev of respond(userInput)) {
        if (ev.kind === 'thinking') {
          const id = nextId();
          setChat((c) => [...c, { id, kind: 'thinking', label: ev.label }]);
          await sleep(ev.ms);
          setChat((c) => c.filter((x) => x.id !== id));
        } else if (ev.kind === 'text') {
          const id = nextId();
          setChat((c) => [...c, { id, kind: 'agent', text: '', typing: true }]);
          const chars = Array.from(ev.text);
          for (let i = 1; i <= chars.length; i += 2) {
            const partial = chars.slice(0, i).join('');
            setChat((c) => c.map((x) => (x.id === id ? { ...x, text: partial } : x)));
            await sleep(18);
          }
          setChat((c) =>
            c.map((x) => (x.id === id ? { ...x, text: ev.text, typing: false } : x)),
          );
        } else {
          await sleep(ev.delayMs ?? 300);
          pushLog('down', describe(ev.message), ev.message);
          processor.processMessages([ev.message] as never);
          if ('createSurface' in ev.message) {
            const sid = (ev.message.createSurface as { surfaceId: string }).surfaceId;
            setChat((c) => [...c, { id: nextId(), kind: 'surface', surfaceId: sid }]);
          }
        }
      }
      busyRef.current = false;
      setBusy(false);
    },
    [processor, pushLog],
  );
  runTurnRef.current = runTurn;

  const send = (text: string) => {
    if (!text.trim() || busy) return;
    setInput('');
    void runTurn({ type: 'text', text });
  };

  const typePrompt = async () => {
    if (busy || chat.length) return;
    const chars = Array.from(PROMPT);
    for (let i = 1; i <= chars.length; i++) {
      setInput(chars.slice(0, i).join(''));
      await sleep(35);
    }
    await sleep(350);
    send(PROMPT);
  };

  return (
    <MarkdownContext.Provider value={renderMarkdown}>
      <div className="shell">
        <header className="topbar">
          <div className="brand">
            <span className="logo">A2UI</span>
            <div>
              <h1>チャットの返事が「業務アプリ」になる</h1>
              <p>
                エージェントは UI を <b>コードではなく JSON（データ）</b> で送る。アプリはそれを
                ネイティブ部品で安全に描画する。
              </p>
            </div>
          </div>
          <div className="pill">A2UI v1.0 · @a2ui/react</div>
        </header>

        <main className="grid">
          <section className="chat">
            <div className="chat-head">
              <span className="dot" /> 出張手配エージェント
              <span className="muted">— 社内アプリ</span>
            </div>
            <div className="chat-body">
              <div className="chat-inner" ref={chatInner}>
              {chat.length === 0 && (
                <div className="empty">
                  <p>文章で答える代わりに、その場で必要な UI を組み立てて返すエージェントです。</p>
                  <button className="cta" onClick={typePrompt}>
                    ▶ デモを再生
                  </button>
                </div>
              )}
              {chat.map((item) => {
                switch (item.kind) {
                  case 'user':
                    return (
                      <div key={item.id} className="msg user">
                        {item.text}
                      </div>
                    );
                  case 'agent':
                    return (
                      <div key={item.id} className="msg agent">
                        {item.text}
                        {item.typing && <span className="caret" />}
                      </div>
                    );
                  case 'thinking':
                    return (
                      <div key={item.id} className="thinking">
                        <span className="spinner" /> {item.label}
                      </div>
                    );
                  case 'action':
                    return (
                      <div key={item.id} className="action-chip">
                        👆 {item.label} <span>→ action イベントをエージェントへ送信</span>
                      </div>
                    );
                  case 'surface': {
                    const s = surfaces.get(item.surfaceId);
                    return s ? (
                      <div key={item.id} className="surface-wrap">
                        <div className="surface-tag">A2UI surface · {item.surfaceId}</div>
                        <A2uiSurface surface={s} />
                      </div>
                    ) : null;
                  }
                }
              })}
              <div ref={chatEnd} />
              </div>
            </div>
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="例：来週木曜、大阪で商談。出張の手配をお願い"
                disabled={busy}
              />
              <button disabled={busy || !input.trim()}>送信</button>
            </form>
          </section>

          <section className="inspector">
            <div className="insp-head">
              <span>A2UI ストリーム</span>
              <span className="counts">
                <span className="down">⬇ {stats.down}</span>
                <span className="up">⬆ {stats.up}</span>
                <span>{(stats.bytes / 1024).toFixed(1)} KB</span>
              </span>
            </div>
            <div className="legend">
              <span className="down">⬇ Agent → App：UI 構造とデータ</span>
              <span className="up">⬆ App → Agent：ユーザー操作</span>
            </div>
            <div className="insp-body">
              {log.length === 0 && (
                <div className="insp-empty">ここにエージェントとアプリの間を流れる JSON が表示されます</div>
              )}
              {log.map((l, i) => (
                <div key={l.id} className={`log ${l.dir}${i < log.length - 3 ? ' old' : ''}`}>
                  <div className="log-title">
                    <span>
                      {l.dir === 'down' ? '⬇' : '⬆'} {l.title}
                    </span>
                    <span className="t">{l.t}</span>
                  </div>
                  <pre>{l.json}</pre>
                </div>
              ))}
              <div ref={logEnd} />
            </div>
          </section>
        </main>
      </div>
    </MarkdownContext.Provider>
  );
}
