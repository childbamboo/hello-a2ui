import { useCallback, useEffect, useRef, useState } from 'react';
import type { SurfaceModel } from '@a2ui/web_core';
import { A2uiSurface, MarkdownContext } from '@a2ui/react';
import type { ReactCatalogComponent } from '@a2ui/react';
import { renderMarkdown } from '@a2ui/markdown-it';
import {
  ALLOWED_COMPONENTS,
  DENIED_EXAMPLES,
  PARTNER_CATALOG_ID,
  createPartnerProcessor,
} from './a2ui/partnerCatalog';
import {
  AGENTS,
  INBOX_TIMELINE,
  agentOfSurface,
  respondToAction,
  surfaceOf,
  type AgentId,
  type Msg,
  type Step,
} from './agents/approvals';
import './App.css';

type Surface = SurfaceModel<ReactCatalogComponent>;
type CardState = 'waiting' | 'live' | 'blocked' | 'done' | 'archived';
type LogEntry = {
  id: number;
  t: string;
  who: string;
  dir: 'in' | 'out';
  kind: string;
  result: 'ok' | 'blocked' | 'sent';
  detail?: string;
};

const CAPTIONS = [
  '',
  '経費・契約・稟議・勤怠。各システムのエージェントが、承認カードを 1 つの受信箱に届ける',
  'カードは JSON で届き、描画するのは自社のコンポーネント。システムごとの画面開発は不要',
  'パスワード入力欄や外部ログインページを出そうとしたエージェントは、描画の前に拒否',
  '承認すると、相手のエージェントに返るのは「承認」という結果だけ',
  '差し戻しの理由も、許可した選択肢から。返るのは選ばれた値だけ',
  '同じ JSON が、そのままスマホでも',
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let seq = 0;
const now = () =>
  new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const kindOf = (m: Msg) => Object.keys(m).find((k) => k !== 'version') ?? 'message';

function explain(reason: string) {
  if (reason.includes('TextField')) return 'パスワードの入力欄を表示しようとした';
  if (reason.includes('openUrl')) return '外部のログインページへ誘導しようとした';
  return '許可されていない部品を使おうとした';
}

export default function App() {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [caption, setCaption] = useState(0);
  const [cards, setCards] = useState<Partial<Record<AgentId, CardState>>>({});
  const [order, setOrder] = useState<AgentId[]>([]);
  const [blocked, setBlocked] = useState<Partial<Record<AgentId, string[]>>>({});
  const [log, setLog] = useState<LogEntry[]>([]);
  const [result, setResult] = useState<Partial<Record<AgentId, string>>>({});
  const [surfaces, setSurfaces] = useState<Map<string, Surface>>(new Map());
  const logEnd = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const onActionRef = useRef<(a: { name: string; surfaceId: string; context?: unknown }) => void>(
    () => {},
  );

  const addLog = useCallback((e: Omit<LogEntry, 'id' | 't'>) => {
    setLog((l) => [...l, { ...e, id: ++seq, t: now() }]);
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

  /** Every inbound agent message goes through the A2UI validator first. */
  const deliver = useCallback(
    (step: Step) => {
      const agent = AGENTS.find((a) => a.id === step.agentId)!;
      const kind = kindOf(step.message);
      if (kind === 'createSurface') {
        setOrder((o) => (o.includes(agent.id) ? o : [...o, agent.id]));
        setCards((c) => ({ ...c, [agent.id]: c[agent.id] ?? 'waiting' }));
      }
      const errors = processor.processMessagesWithErrors([step.message]);
      if (errors.length === 0) {
        addLog({ who: agent.system, dir: 'in', kind, result: 'ok' });
        if (kind === 'updateComponents')
          setCards((c) => (c[agent.id] === 'waiting' ? { ...c, [agent.id]: 'live' } : c));
        return;
      }
      setBlocked((b) => ({ ...b, [agent.id]: [...(b[agent.id] ?? []), ...errors.map((e) => e.error.message)] }));
      setCards((c) => ({ ...c, [agent.id]: 'blocked' }));
      setCaption(3);
      addLog({
        who: agent.system,
        dir: 'in',
        kind,
        result: 'blocked',
        detail: errors.map((e) => `${e.error.path ?? ''}\n${e.error.message}`).join('\n'),
      });
      addLog({
        who: agent.system,
        dir: 'out',
        kind: 'error',
        result: 'sent',
        detail: JSON.stringify(errors[0], null, 2),
      });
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
    const agentId = agentOfSurface(action.surfaceId);
    const agent = AGENTS.find((a) => a.id === agentId)!;
    const context = (action.context ?? {}) as Record<string, unknown>;
    addLog({
      who: agent.system,
      dir: 'out',
      kind: `action · ${action.name}`,
      result: 'sent',
      detail: JSON.stringify({ context }, null, 2),
    });
    setCaption((c) => (c === 6 ? 6 : action.name === 'reject' ? 5 : 4));
    setResult((r) => ({ ...r, [agentId]: action.name === 'reject' ? '差し戻し済み' : '承認済み' }));
    void play(respondToAction(agentId, action.name, context)).then(async () => {
      setCards((c) => ({ ...c, [agentId]: 'done' }));
      await sleep(1600);
      setCards((c) => ({ ...c, [agentId]: 'archived' }));
    });
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      await sleep(700);
      setCaption(1);
      AGENTS.forEach((a) => addLog({ who: a.system, dir: 'out', kind: 'A2A · 承認依頼を取得', result: 'sent' }));
      setTimeout(() => setCaption((c) => (c === 1 ? 2 : c)), 1800);
      await play(INBOX_TIMELINE);
    })();
  }, [play, addLog]);

  const switchDevice = (d: 'desktop' | 'mobile') => {
    setDevice(d);
    if (d === 'mobile') setCaption(6);
  };

  const pending = order.filter((id) => cards[id] === 'live' || cards[id] === 'waiting').length;

  const list = (
    <div className="cards">
      {AGENTS.map((a) => a.id).filter((id) => order.includes(id)).map((id) => {
        const a = AGENTS.find((x) => x.id === id)!;
        const st = cards[id];
        const s = surfaces.get(surfaceOf(id));
        return (
          <article key={id} className={`card st-${st}`}>
            <div className="c-head">
              <span className={`sys sys-${id}`}>{a.system}</span>
              <span className="c-vendor">{a.vendor}</span>
              <span className="c-agent">{a.agent}</span>
              {st === 'archived' ? (
                <span className="trust done">
                  <span className="material-symbols-outlined">check</span>
                  {result[id]}
                </span>
              ) : (
                <span className={`trust ${a.trust}`}>{a.trustLabel}</span>
              )}
            </div>
            {st === 'archived' ? null : st === 'blocked' ? (
              <div className="blocked">
                <span className="material-symbols-outlined">block</span>
                <div>
                  <strong>このカードは表示されませんでした</strong>
                  <ul>
                    {(blocked[id] ?? []).map((r) => (
                      <li key={r}>
                        <b>{explain(r)}</b>
                        <code>{r.replace(`'${PARTNER_CATALOG_ID}'`, 'partner/v1')}</code>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : s ? (
              <div className="surface">
                <A2uiSurface surface={s} />
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );

  return (
    <MarkdownContext.Provider value={renderMarkdown}>
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <span className="mark">P</span>
            <span className="word">PORTAL</span>
            <span className="product">承認</span>
          </div>
          {caption > 0 ? (
            <div className="caption" key={caption}>
              <span className="num">{caption}</span>
              {CAPTIONS[caption]}
            </div>
          ) : (
            <div className="search">
              <span className="material-symbols-outlined">search</span>申請・承認・ドキュメントを検索
            </div>
          )}
          <div className="top-right">
            <div className="seg" role="group" aria-label="表示">
              <button className={device === 'desktop' ? 'on' : ''} onClick={() => switchDevice('desktop')}>
                <span className="material-symbols-outlined">desktop_windows</span>PC
              </button>
              <button className={device === 'mobile' ? 'on' : ''} onClick={() => switchDevice('mobile')}>
                <span className="material-symbols-outlined">smartphone</span>スマホ
              </button>
            </div>
            <span className="avatar">KS</span>
          </div>
        </header>

        <div className="body">
          <nav className="side">
            {[
              ['inbox', '承認待ち', pending],
              ['send', '自分の申請', 0],
              ['group', '代理承認', 0],
              ['history', '処理済み', 0],
              ['hub', '連携先', 0],
            ].map(([icon, label, n]) => (
              <div key={label as string} className={`nav ${label === '承認待ち' ? 'active' : ''}`}>
                <span className="material-symbols-outlined">{icon}</span>
                {label}
                {Number(n) > 0 && <span className="count">{n}</span>}
              </div>
            ))}
          </nav>

          <main className={`main ${device}`}>
            {device === 'desktop' ? (
              <>
                <div className="m-head">
                  <h1>承認待ち</h1>
                  <span className="m-count">{pending} 件</span>
                  <span className="m-sub">5 つのシステムから · 各社のエージェントが A2UI で送信</span>
                </div>
                {order.length === 0 && (
                  <div className="empty">
                    <span className="spin" /> 連携システムから承認依頼を取得しています…
                  </div>
                )}
                {list}
              </>
            ) : (
              <div className="phone">
                <div className="notch" />
                <div className="p-status">
                  <span>9:41</span>
                  <span className="material-symbols-outlined">signal_cellular_alt</span>
                </div>
                <div className="p-head">
                  承認待ち <span className="m-count">{pending} 件</span>
                </div>
                <div className="p-body">{list}</div>
              </div>
            )}
          </main>

          <aside className="gateway">
            <div className="gw-head">
              <span className="material-symbols-outlined">shield</span>
              連携エージェントのポリシー
              <span className="live">適用中</span>
            </div>
            <div className="policy">
              <div className="p-row">
                <span className="p-label">外部エージェント用カタログ</span>
                <code>partner/v1</code>
              </div>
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
              <div className="p-note">
                エージェントに返すのは action に指定された値だけ。画面のデータは送らない。
              </div>
            </div>
            <div className="log-head">
              <span>通信ログ</span>
              <span className="muted">A2UI v1.0</span>
            </div>
            <div className="log">
              {log.map((e) => (
                <div key={e.id} className={`entry r-${e.result} d-${e.dir}`}>
                  <div className="e-line">
                    <span className="e-t">{e.t}</span>
                    <span className="e-dir">{e.dir === 'in' ? '受信' : '送信'}</span>
                    <span className="e-kind">{e.kind}</span>
                    <span className="e-res">
                      {e.result === 'ok' ? '検証 OK' : e.result === 'blocked' ? '拒否' : ''}
                    </span>
                  </div>
                  <div className="e-who">{e.who}</div>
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
