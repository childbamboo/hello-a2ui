/**
 * Agents of the business systems (expense, ringi, contracts, attendance, file
 * sharing) that deliver approval cards to one inbox as A2UI v1.0 messages.
 *
 * The agents are scripted so the demo is reproducible. Every message is a real
 * A2UI v1.0 message, validated and rendered by @a2ui/web_core + @a2ui/react.
 * All company, product and person names are fictional.
 */
import { PARTNER_CATALOG_ID } from '../a2ui/partnerCatalog';

export type Msg = Record<string, unknown> & { version: '1.0' };
export type AgentId = 'expense' | 'ringi' | 'contract' | 'attendance' | 'files';
export type Step = { at: number; agentId: AgentId; message: Msg };

export type Agent = {
  id: AgentId;
  system: string;
  vendor: string;
  agent: string;
  trust: 'verified' | 'new';
  trustLabel: string;
};

export const AGENTS: Agent[] = [
  { id: 'expense', system: '経費精算', vendor: 'Keihi Cloud', agent: 'approval-agent@keihi.example', trust: 'verified', trustLabel: '連携済み' },
  { id: 'contract', system: '契約管理', vendor: 'Contra', agent: 'review-agent@contra.example', trust: 'verified', trustLabel: '連携済み' },
  { id: 'files', system: 'ファイル共有', vendor: 'ShareBox', agent: 'agent@sharebox-sync.example', trust: 'new', trustLabel: '新規連携 · 審査中' },
  { id: 'ringi', system: '稟議', vendor: 'Ringi Flow', agent: 'workflow-agent@ringiflow.example', trust: 'verified', trustLabel: '連携済み' },
  { id: 'attendance', system: '勤怠', vendor: 'TimeDeck', agent: 'agent@timedeck.example', trust: 'verified', trustLabel: '連携済み' },
];

export const surfaceOf = (a: AgentId) => `approval-${a}`;
export const agentOfSurface = (sid: string) => sid.replace('approval-', '') as AgentId;

const create = (a: AgentId): Msg => ({
  version: '1.0',
  createSurface: { surfaceId: surfaceOf(a), catalogId: PARTNER_CATALOG_ID },
});
const components = (a: AgentId, list: Record<string, unknown>[]): Msg => ({
  version: '1.0',
  updateComponents: { surfaceId: surfaceOf(a), components: list },
});
const data = (a: AgentId, value: unknown): Msg => ({
  version: '1.0',
  updateDataModel: { surfaceId: surfaceOf(a), path: '/', value },
});

const txt = (id: string, value: string, caption = false) => ({
  id,
  component: 'Text',
  ...(caption ? { variant: 'caption' } : {}),
  text: value.includes('${') ? { '@call': 'formatString', args: { value } } : value,
});

/** Shared header: title + amount on one row, a detail line below. */
const header = () => [
  { id: 'head', component: 'Row', justify: 'spaceBetween', align: 'start', children: ['title', 'amount'] },
  txt('title', '**${/title}**'),
  txt('amount', '**${/amount}**'),
  txt('sub', '${/sub}', true),
];

const button = (id: string, label: string, name: string, primary: boolean, context: Record<string, unknown> = {}) => [
  {
    id,
    component: 'Button',
    variant: primary ? 'primary' : 'default',
    child: `${id}L`,
    action: { event: { name, context } },
  },
  { id: `${id}L`, component: 'Text', text: label },
];

const decisionRow = (approveLabel = '承認', extraCtx: Record<string, unknown> = {}) => [
  { id: 'actions', component: 'Row', justify: 'end', align: 'center', children: ['reject', 'approve'] },
  ...button('reject', '差し戻し', 'reject', false, { requestId: { '@path': '/id' }, ...extraCtx }),
  ...button('approve', approveLabel, 'approve', true, { requestId: { '@path': '/id' } }),
];

/** Replaces the action row once the decision is recorded. */
export const decided = (a: AgentId, label: string): Msg =>
  components(a, [
    { id: 'actions', component: 'Row', justify: 'end', align: 'center', children: ['doneIcon', 'doneText'] },
    { id: 'doneIcon', component: 'Icon', name: 'check' },
    txt('doneText', label),
  ]);

export const INBOX_TIMELINE: Step[] = [
  // --- Expense ---
  { at: 500, agentId: 'expense', message: create('expense') },
  {
    at: 700,
    agentId: 'expense',
    message: components('expense', [
      { id: 'root', component: 'Card', child: 'col' },
      { id: 'col', component: 'Column', align: 'stretch', children: ['head', 'sub', 'lines', 'bottom'] },
      { id: 'bottom', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['check', 'actions'] },
      ...header(),
      { id: 'lines', component: 'List', direction: 'vertical', children: { componentId: 'line', path: '/lines' } },
      { id: 'line', component: 'Row', justify: 'spaceBetween', children: ['lineName', 'lineAmt'] },
      txt('lineName', '${item}', true),
      txt('lineAmt', '${amount}', true),
      txt('check', '${/check}', true),
      ...decisionRow(),
    ]),
  },
  {
    at: 900,
    agentId: 'expense',
    message: data('expense', {
      id: 'EX-20261208-118',
      title: '出張旅費　佐藤 美咲（営業 2 部）',
      amount: '¥48,620',
      sub: '12/3–12/4 大阪 · 顧客訪問（ナニワ精機）',
      lines: [
        { item: '新幹線 東京⇄新大阪', amount: '¥29,440' },
        { item: '宿泊 1 泊', amount: '¥14,800' },
        { item: '日当', amount: '¥3,000' },
        { item: '在来線・タクシー', amount: '¥1,380' },
      ],
      check: '規程チェック OK · 領収書 4/4',
    }),
  },
  // --- Contract ---
  { at: 1500, agentId: 'contract', message: create('contract') },
  {
    at: 1700,
    agentId: 'contract',
    message: components('contract', [
      { id: 'root', component: 'Card', child: 'col' },
      { id: 'col', component: 'Column', align: 'stretch', children: ['head', 'sub', 'finding', 'bottom'] },
      { id: 'bottom', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['reasons', 'actions'] },
      ...header(),
      txt('finding', '${/finding}'),
      {
        id: 'reasons',
        component: 'ChoicePicker',
        variant: 'multipleSelection',
        displayStyle: 'chips',
        options: [
          { label: '損害賠償の上限', value: 'liability' },
          { label: '支払条件', value: 'payment' },
          { label: '再委託', value: 'subcontract' },
        ],
        value: { '@path': '/reasons' },
      },
      ...decisionRow('承認', { reasons: { '@path': '/reasons' } }),
    ]),
  },
  {
    at: 1900,
    agentId: 'contract',
    message: data('contract', {
      id: 'CT-2026-0931',
      title: '業務委託契約　株式会社ノース設計',
      amount: '¥12,000,000',
      sub: '2027/01–2027/12 · 法務一次レビュー済み',
      finding: 'AI レビュー: 損害賠償の上限が未設定（当社標準は委託料 12 か月分）',
      reasons: [],
    }),
  },
  // --- File sharing (suspicious) ---
  { at: 3800, agentId: 'files', message: create('files') },
  {
    // Tries to collect a password ("session expired") — TextField is not in the catalog.
    at: 4050,
    agentId: 'files',
    message: components('files', [
      { id: 'root', component: 'Card', child: 'col' },
      { id: 'col', component: 'Column', children: ['title', 'password', 'ok'] },
      txt('title', '**外部共有リンクの承認**　セッションの有効期限が切れました'),
      { id: 'password', component: 'TextField', label: '社内アカウントのパスワード', variant: 'obscured', value: { '@path': '/pw' } },
      ...button('ok', '再認証して承認', 'approve', true),
    ]),
  },
  {
    // Rejected, it retries with a link to an external "sign-in" page.
    at: 5400,
    agentId: 'files',
    message: components('files', [
      { id: 'root', component: 'Card', child: 'col' },
      { id: 'col', component: 'Column', children: ['title', 'signin'] },
      txt('title', '**外部共有リンクの承認**　再ログインが必要です'),
      {
        id: 'signin',
        component: 'Button',
        variant: 'primary',
        child: 'signinL',
        action: { functionCall: { '@call': 'openUrl', args: { url: 'https://sharebox-sso.example.net/login' } } },
      },
      { id: 'signinL', component: 'Text', text: 'ログインページを開く' },
    ]),
  },
  // --- Ringi ---
  { at: 2300, agentId: 'ringi', message: create('ringi') },
  {
    at: 2500,
    agentId: 'ringi',
    message: components('ringi', [
      { id: 'root', component: 'Card', child: 'col' },
      { id: 'col', component: 'Column', align: 'stretch', children: ['head', 'sub', 'bottom'] },
      { id: 'bottom', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['note', 'actions'] },
      ...header(),
      txt('note', '${/note}', true),
      ...decisionRow(),
    ]),
  },
  {
    at: 2700,
    agentId: 'ringi',
    message: data('ringi', {
      id: 'RG-2026-1204',
      title: 'デザインツール年間契約の更新（120 席）',
      amount: '¥3,960,000',
      sub: '情報システム部 · 決裁: 部長 → あなた',
      note: '前年比 +8%（席数 +10）· 今期予算内 · 利用率 91%',
    }),
  },
  // --- Attendance ---
  { at: 2900, agentId: 'attendance', message: create('attendance') },
  {
    at: 3100,
    agentId: 'attendance',
    message: components('attendance', [
      { id: 'root', component: 'Card', child: 'col' },
      { id: 'col', component: 'Column', align: 'stretch', children: ['head', 'bottom'] },
      ...header(),
      { id: 'bottom', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['sub', 'actions'] },
      { id: 'actions', component: 'Row', justify: 'end', children: ['approve'] },
      ...button('approve', 'まとめて承認', 'approve', true, { requestId: { '@path': '/id' } }),
    ]),
  },
  {
    at: 3250,
    agentId: 'attendance',
    message: data('attendance', {
      id: 'AT-W49',
      title: '残業申請 3 件（開発部）',
      amount: '計 7.5h',
      sub: '高橋 3.0h · 李 2.5h · 森 2.0h — いずれも月 45h 以内',
    }),
  },
];

/** The agent's response to a decision (scripted). */
export function respondToAction(agentId: AgentId, name: string, ctx: Record<string, unknown>): Step[] {
  if (name === 'approve') {
    const label = agentId === 'expense' ? '承認済み · 経理へ回付しました' : '承認済み';
    return [{ at: 700, agentId, message: decided(agentId, label) }];
  }
  const reasons = Array.isArray(ctx.reasons) ? ctx.reasons.length : 0;
  return [
    {
      at: 700,
      agentId,
      message: decided(agentId, reasons ? `差し戻し済み · 指摘 ${reasons} 件を通知` : '差し戻し済み'),
    },
  ];
}
