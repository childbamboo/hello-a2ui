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
  QUOTE_TIMELINE,
  VENDORS,
  respondToAction,
  vendorOfSurface,
  type Msg,
  type Step,
  type VendorId,
} from './agents/vendors';
import './App.css';

type Surface = SurfaceModel<ReactCatalogComponent>;
type VendorStatus = 'idle' | 'waiting' | 'live' | 'blocked';
type LogEntry = {
  id: number;
  t: string;
  vendor: string;
  dir: 'in' | 'out';
  kind: string;
  result: 'ok' | 'blocked' | 'sent';
  detail?: string;
};

const CAPTIONS = [
  '',
  '購買申請から、社外 3 社のエージェントに見積を依頼（A2A）',
  '各社のエージェントは UI を JSON で返す。描画するのは自社のコンポーネント',
  '許可していない部品（カード番号の入力欄・外部リンク）は、描画の前に拒否',
  'ユーザーの操作は、指定された値だけが相手のエージェントに返る',
  'テーマを変えても、社外エージェントの UI は自社のデザインに追従',
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let seq = 0;
const now = () =>
  new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function explain(reason: string) {
  if (reason.includes('TextField')) return '入力欄（法人カード番号）を表示しようとした';
  if (reason.includes('openUrl')) return '外部サイト（決済ページ）へ誘導しようとした';
  return '許可されていない部品を使おうとした';
}

function kindOf(m: Msg) {
  return Object.keys(m).find((k) => k !== 'version') ?? 'message';
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [caption, setCaption] = useState(0);
  const [prStatus, setPrStatus] = useState<'draft' | 'quoting' | 'approval'>('draft');
  const [status, setStatus] = useState<Record<VendorId, VendorStatus>>({
    towa: 'idle',
    minato: 'idle',
    next: 'idle',
  });
  const [blockedReason, setBlockedReason] = useState<Record<string, string[]>>({});
  const [log, setLog] = useState<LogEntry[]>([]);
  const [surfaces, setSurfaces] = useState<Map<string, Surface>>(new Map());
  const logEnd = useRef<HTMLDivElement>(null);
  const handleActionRef = useRef<(a: { name: string; surfaceId: string; context?: unknown }) => void>(
    () => {},
  );

  const addLog = useCallback((e: Omit<LogEntry, 'id' | 't'>) => {
    setLog((l) => [...l, { ...e, id: ++seq, t: now() }]);
  }, []);

  const [processor] = useState(() =>
    createPartnerProcessor((action) => handleActionRef.current(action)),
  );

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
      const vendor = VENDORS.find((v) => v.id === step.vendorId)!;
      const kind = kindOf(step.message);
      const errors = processor.processMessagesWithErrors([step.message]);
      if (errors.length === 0) {
        addLog({ vendor: vendor.name, dir: 'in', kind, result: 'ok' });
        setStatus((s) => ({ ...s, [vendor.id]: 'live' }));
        return;
      }
      const reasons = errors.map((e) => e.error.message);
      setBlockedReason((r) => ({ ...r, [vendor.id]: [...(r[vendor.id] ?? []), ...reasons] }));
      setTimeout(() => document.getElementById(`vendor-${vendor.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
      setStatus((s) => ({ ...s, [vendor.id]: 'blocked' }));
      addLog({
        vendor: vendor.name,
        dir: 'in',
        kind,
        result: 'blocked',
        detail: errors.map((e) => `${e.error.path ?? ''}\n${e.error.message}`).join('\n'),
      });
      addLog({
        vendor: vendor.name,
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
      let t = 0;
      for (const s of steps) {
        await sleep(s.at - t);
        t = s.at;
        deliver(s);
        if (s.vendorId === 'next' && kindOf(s.message) === 'updateComponents') setCaption(3);
      }
    },
    [deliver],
  );

  handleActionRef.current = (action) => {
    const vendorId = vendorOfSurface(action.surfaceId);
    const vendor = VENDORS.find((v) => v.id === vendorId)!;
    const context = (action.context ?? {}) as Record<string, unknown>;
    addLog({
      vendor: vendor.name,
      dir: 'out',
      kind: `action · ${action.name}`,
      result: 'sent',
      detail: JSON.stringify({ context }, null, 2),
    });
    setCaption(4);
    setPrStatus('approval');
    void play(respondToAction(vendorId, context));
  };

  const requestQuotes = async () => {
    if (prStatus !== 'draft') return;
    setPrStatus('quoting');
    setCaption(1);
    setStatus({ towa: 'waiting', minato: 'waiting', next: 'waiting' });
    VENDORS.forEach((v) =>
      addLog({ vendor: v.name, dir: 'out', kind: 'A2A · 見積依頼', result: 'sent' }),
    );
    setTimeout(() => setCaption(2), 1200);
    await play(QUOTE_TIMELINE);
  };

  const switchTheme = (t: 'light' | 'dark') => {
    setTheme(t);
    if (prStatus === 'approval') setCaption(5);
  };

  return (
    <MarkdownContext.Provider value={renderMarkdown}>
      <div className={`app ${theme}`}>
        <header className="topbar">
          <div className="brand">
            <span className="mark">K</span>
            <span className="word">KOBAI</span>
            <span className="product">購買</span>
          </div>
          {caption > 0 ? (
            <div className="caption" key={caption}>
              <span className="num">{caption}</span>
              {CAPTIONS[caption]}
            </div>
          ) : (
            <div className="search">
              <span className="material-symbols-outlined">search</span>申請・発注・取引先を検索
            </div>
          )}
          <div className="top-right">
            <div className="seg" role="group" aria-label="テーマ">
              <button className={theme === 'light' ? 'on' : ''} onClick={() => switchTheme('light')}>
                ライト
              </button>
              <button className={theme === 'dark' ? 'on' : ''} onClick={() => switchTheme('dark')}>
                ダーク
              </button>
            </div>
            <span className="avatar">TN</span>
          </div>
        </header>

        <div className="body">
          <nav className="side">
            {[
              ['home', 'ホーム'],
              ['description', '購買申請'],
              ['local_shipping', '発注'],
              ['storefront', 'サプライヤー'],
              ['task_alt', '承認'],
              ['shield', 'Agent Gateway'],
            ].map(([icon, label]) => (
              <div key={label} className={`nav ${label === '購買申請' ? 'active' : ''}`}>
                <span className="material-symbols-outlined">{icon}</span>
                {label}
              </div>
            ))}
          </nav>

          <main className="main">
            <div className="crumb">購買申請 / PR-2026-0417</div>
            <section className="pr">
              <div className="pr-top">
                <div>
                  <h1>開発チーム向けノート PC 40 台の調達</h1>
                  <div className="meta">
                    <span>
                      <em>申請者</em>田中 直樹
                    </span>
                    <span>
                      <em>予算</em>¥8,400,000
                    </span>
                    <span>
                      <em>希望納期</em>2027/01/15
                    </span>
                    <span className={`badge ${prStatus}`}>
                      {prStatus === 'draft' ? '下書き' : prStatus === 'quoting' ? '見積中' : '承認待ち'}
                    </span>
                  </div>
                </div>
                <button className="primary" disabled={prStatus !== 'draft'} onClick={requestQuotes}>
                  社外エージェントに見積を依頼（3 社）
                </button>
              </div>
            </section>

            <div className="sec-head">
              <h2>サプライヤーからの提案</h2>
              <span>社外エージェントが A2UI で送信 · 自社のコンポーネントで描画</span>
            </div>

            <div className="vendors">
              {VENDORS.map((v) => {
                const st = status[v.id];
                const s = surfaces.get(`quote-${v.id}`);
                return (
                  <div key={v.id} id={`vendor-${v.id}`} className={`vendor st-${st}`}>
                    <div className="v-head">
                      <span className="v-name">{v.name}</span>
                      <span className="v-agent">{v.agent}</span>
                      <span className={`trust ${v.trust}`}>{v.trustLabel}</span>
                    </div>
                    {st === 'idle' && <div className="placeholder">未依頼</div>}
                    {st === 'waiting' && !s && (
                      <div className="placeholder">
                        <span className="spin" /> 応答を待っています…
                      </div>
                    )}
                    {st !== 'blocked' && s && (
                      <div className="surface">
                        <A2uiSurface surface={s} />
                      </div>
                    )}
                    {st === 'blocked' && (
                      <div className="blocked">
                        <span className="material-symbols-outlined">block</span>
                        <div>
                          <strong>この提案は表示されませんでした</strong>
                          <p>許可されていない部品・機能が含まれていたため、描画の前に拒否しました。</p>
                          <ul>
                            {(blockedReason[v.id] ?? []).map((r) => (
                              <li key={r}>
                                <b>{explain(r)}</b>
                                <code>{r.replace(`'${PARTNER_CATALOG_ID}'`, 'partner/v1')}</code>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </main>

          <aside className="gateway">
            <div className="gw-head">
              <span className="material-symbols-outlined">shield</span>
              Agent Gateway
              <span className="live">ポリシー適用中</span>
            </div>
            <div className="policy">
              <div className="p-row">
                <span className="p-label">社外エージェント用カタログ</span>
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
              {log.length === 0 && <div className="log-empty">まだ通信はありません</div>}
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
                  <div className="e-vendor">{e.vendor}</div>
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
