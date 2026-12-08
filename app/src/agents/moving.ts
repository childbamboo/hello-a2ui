/**
 * Company agents that take part in a customer's relocation, each sending its
 * own UI into the customer's personal agent app as A2UI v1.0 messages.
 *
 * The host app has no relocation screens. Each company's agent composes its
 * own UI from the generic components of the partner catalog, and every one
 * has a different information structure: a price matrix, a plan comparison,
 * a timeline, a confirmation sheet, a checklist.
 *
 * The agents are scripted so the demo is reproducible. Every message is a real
 * A2UI v1.0 message, validated and rendered by @a2ui/web_core + @a2ui/react.
 * All company names, people, addresses and URLs are fictional.
 */
import { PARTNER_CATALOG_ID } from '../a2ui/partnerCatalog';

export type Msg = Record<string, unknown> & { version: '1.0' };
export type TaskId = 'mover' | 'power' | 'gas' | 'net' | 'bank' | 'cityhall' | 'scam';
export type TaskState = 'idle' | 'asking' | 'action' | 'todo' | 'done' | 'updating' | 'blocked' | 'manual';
/** `summary` is the company agent's one-line status, shown when its card is folded. */
export type Step = { at: number; task: TaskId; message?: Msg; state?: TaskState; summary?: string };

export type Task = {
  id: TaskId;
  label: string;
  company: string;
  agent?: string;
  dependsOn?: string;
  icon: string;
  structure?: string;
  wide?: boolean;
};

export const TASKS: Task[] = [
  { id: 'mover', label: '引越し業者', company: 'ハコブ引越センター', agent: 'agent@hakobu.example', dependsOn: '入居日', icon: 'local_shipping', structure: '料金表 → チェックリスト', wide: true },
  { id: 'power', label: '電気', company: 'みなみ電力', agent: 'agent@minami-denryoku.example', dependsOn: '入居日', icon: 'bolt', structure: '比較表' },
  { id: 'net', label: 'インターネット', company: 'ネクスト光', agent: 'agent@next-hikari.example', dependsOn: '入居日', icon: 'wifi', structure: 'タイムライン' },
  { id: 'bank', label: '銀行の住所変更', company: 'みらい銀行', agent: 'agent@mirai-bank.example', dependsOn: '入居日', icon: 'account_balance', structure: '確認書' },
  { id: 'gas', label: 'ガス', company: 'ひかりガス', agent: 'agent@hikari-gas.example', dependsOn: '入居日', icon: 'local_fire_department', structure: '日時選択' },
  { id: 'scam', label: '引越し業者（比較）', company: '格安引越ナビ', agent: 'agent@yasui-hikkoshi.example.net', icon: 'local_shipping' },
  { id: 'cityhall', label: '転出届・転入届', company: '区役所（本人の手続き）', icon: 'badge' },
];

const sid = (t: TaskId) => `task-${t}`;
export const taskOfSurface = (s: string) => s.replace('task-', '') as TaskId;

const create = (t: TaskId): Msg => ({ version: '1.0', createSurface: { surfaceId: sid(t), catalogId: PARTNER_CATALOG_ID } });
const comps = (t: TaskId, list: Record<string, unknown>[]): Msg => ({
  version: '1.0',
  updateComponents: { surfaceId: sid(t), components: list },
});
const data = (t: TaskId, path: string, value: unknown): Msg => ({
  version: '1.0',
  updateDataModel: { surfaceId: sid(t), path, value },
});

type C = Record<string, unknown>;
const text = (id: string, value: string | C, opts: C = {}): C => ({ id, component: 'Text', text: value, ...opts });
const bind = (path: string) => ({ '@path': path });
const f = (value: string) => ({ '@call': 'formatString', args: { value } });
const row = (id: string, children: string[], opts: C = {}): C => ({ id, component: 'Row', children, align: 'center', ...opts });
const col = (id: string, children: string[], opts: C = {}): C => ({ id, component: 'Column', children, align: 'stretch', ...opts });
const button = (id: string, label: string | C, name: string, context: C, variant = 'primary'): C[] => [
  { id, component: 'Button', variant, child: `${id}L`, action: { event: { name, context } } },
  text(`${id}L`, label),
];
const done = (id: string, label: string, opts: C = {}): C[] => [
  row(id, [`${id}I`, `${id}T`], { justify: 'end', ...opts }),
  { id: `${id}I`, component: 'Icon', name: 'check' },
  text(`${id}T`, label),
];

// ---------------------------------------------------------------------------
// Mover: a date × time price matrix. Book by tapping a cell.
// After booking, the matrix becomes a checklist of things to do before the day.
// ---------------------------------------------------------------------------
type Day = { key: string; label: string };
const cell = (slot: string): C[] => [
  { id: `c${slot}`, component: 'Button', variant: 'default', weight: 2, child: `c${slot}L`, action: { event: { name: 'book', context: { slot } } } },
  text(`c${slot}L`, bind(`/price/${slot}`)),
];
const moverMatrix = (days: Day[]): C[] => [
  col('matrix', ['mh', ...days.map((d) => `r${d.key}`)]),
  row('mh', ['mh0', 'mh1', 'mh2']),
  text('mh0', ' ', { weight: 1 }),
  text('mh1', '午前（8–12 時）', { variant: 'caption', weight: 2 }),
  text('mh2', '午後（13–17 時）', { variant: 'caption', weight: 2 }),
  ...days.flatMap((d) => [
    row(`r${d.key}`, [`d${d.key}`, `c${d.key}am`, `c${d.key}pm`]),
    text(`d${d.key}`, `**${d.label}**`, { weight: 1 }),
    ...cell(`${d.key}am`),
    ...cell(`${d.key}pm`),
  ]),
];
const moverHeader = (children: string[]): C[] => [
  { id: 'root', component: 'Card', child: 'col' },
  col('col', ['title', 'detail', ...children]),
  text('title', f('**${/title}**')),
  text('detail', f('${/detail}'), { variant: 'caption' }),
];
const moverChecklist = (slotLabel: string): C[] => [
  ...done('booked', `${slotLabel}で予約済み`),
  text('todoTitle', '**当日までにやること**（ハコブ引越センターより）'),
  { id: 'todo', component: 'List', direction: 'vertical', children: { componentId: 'todoItem', path: '/todo' } },
  { id: 'todoItem', component: 'CheckBox', label: bind('label'), value: bind('done') },
];

// ---------------------------------------------------------------------------
// Power: a side-by-side plan comparison.
// ---------------------------------------------------------------------------
const PLANS = [
  { key: 'std', name: '標準' },
  { key: 'green', name: '再エネ 100' },
];
const cmpRow = (id: string, label: string, cells: string[], bold = false): C[] => [
  row(id, [`${id}l`, ...cells.map((_, i) => `${id}${i}`)]),
  text(`${id}l`, label, { variant: 'caption', weight: 2 }),
  ...cells.map((c, i) => text(`${id}${i}`, bold ? `**${c}**` : c, { weight: 2 })),
];
const comparison = (): C[] => [
  col('cmp', ['ch', 'cm', 'cr', 'cx', 'cb']),
  ...cmpRow('ch', ' ', PLANS.map((p) => p.name), true),
  ...cmpRow('cm', '月額（試算）', ['¥8,900', '¥9,400']),
  ...cmpRow('cr', '再エネ比率', ['32%', '100%']),
  ...cmpRow('cx', '解約金', ['なし', 'なし']),
  row('cb', ['cbl', ...PLANS.map((p) => `p${p.key}b`)]),
  text('cbl', ' ', { weight: 2 }),
  ...PLANS.flatMap((p) => [
    row(`p${p.key}b`, [`p${p.key}bb`], { weight: 2 }),
    ...button(`p${p.key}bb`, '選ぶ', 'apply', { plan: p.key }, p.key === 'std' ? 'primary' : 'default'),
  ]),
];

// ---------------------------------------------------------------------------
// Net: a timeline from application to installation.
// ---------------------------------------------------------------------------
const timeline = (): C[] => [
  { id: 'steps', component: 'List', direction: 'vertical', children: { componentId: 'step', path: '/steps' } },
  row('step', ['stepI', 'stepW', 'stepT']),
  { id: 'stepI', component: 'Icon', name: bind('icon') },
  text('stepW', f('**${when}**'), { weight: 1 }),
  text('stepT', bind('what'), { weight: 4 }),
];
const installPicker = (opts: { label: string; value: string }[]): C => ({
  id: 'installDate',
  component: 'ChoicePicker',
  variant: 'mutuallyExclusive',
  displayStyle: 'chips',
  options: opts,
  value: bind('/install'),
});

// ---------------------------------------------------------------------------
// Bank: a confirmation sheet (label / value pairs).
// ---------------------------------------------------------------------------
const kv = (key: string, label: string, path: string): C[] => [
  row(`kv${key}`, [`kv${key}l`, `kv${key}v`]),
  text(`kv${key}l`, label, { variant: 'caption', weight: 1 }),
  text(`kv${key}v`, bind(path), { weight: 3 }),
];

// ---------------------------------------------------------------------------
// Gas: just pick a time.
// ---------------------------------------------------------------------------
const gasPicker = (opts: { label: string; value: string }[]): C => ({
  id: 'slot',
  component: 'ChoicePicker',
  variant: 'mutuallyExclusive',
  displayStyle: 'chips',
  label: '開栓の立会い（約 20 分）',
  options: opts,
  value: bind('/slot'),
});

// ---------------------------------------------------------------------------
// Initial round
// ---------------------------------------------------------------------------
export const INITIAL: Step[] = [
  ...(['mover', 'power', 'net', 'bank', 'gas', 'scam'] as TaskId[]).map((task) => ({ at: 0, task, state: 'asking' as TaskState })),
  { at: 0, task: 'cityhall', state: 'manual' },

  // Mover
  { at: 400, task: 'mover', message: create('mover') },
  {
    at: 550,
    task: 'mover',
    message: comps('mover', [
      ...moverHeader(['matrix']),
      ...moverMatrix([
        { key: '0320', label: '3/20（土）' },
        { key: '0321', label: '3/21（日）' },
      ]),
    ]),
  },
  {
    at: 700,
    task: 'mover',
    state: 'action',
    message: data('mover', '/', {
      title: '東京 → 福岡　2LDK · 段ボール 40 箱',
      detail: '荷物リストはあなたのエージェントから受領（共有を許可した項目のみ）· 金額を押すと予約',
      price: { '0320am': '¥128,000 · 残 3', '0320pm': '¥118,000 · 残 2', '0321am': '¥132,000 · 残 1', '0321pm': '¥121,000 · 残 4' },
    }),
  },

  // Power
  { at: 1000, task: 'power', message: create('power') },
  {
    at: 1150,
    task: 'power',
    message: comps('power', [
      { id: 'root', component: 'Card', child: 'col' },
      col('col', ['title', 'cmp', 'note']),
      text('title', f('**${/title}**')),
      ...comparison(),
      text('note', f('${/note}'), { variant: 'caption' }),
    ]),
  },
  {
    at: 1300,
    task: 'power',
    state: 'action',
    message: data('power', '/', {
      title: '使用開始 3/20（土）',
      note: '月額は過去 12 か月の使用量から試算 · 東京の契約は 3/19 で自動解約',
    }),
  },

  // Net
  { at: 1600, task: 'net', message: create('net') },
  {
    at: 1750,
    task: 'net',
    message: comps('net', [
      { id: 'root', component: 'Card', child: 'col' },
      col('col', ['title', 'steps', 'bottom']),
      text('title', '**開通までの流れ**'),
      ...timeline(),
      row('bottom', ['installDate', 'actions'], { justify: 'spaceBetween' }),
      installPicker([
        { label: '3/24 午前', value: '0324am' },
        { label: '3/26 午後', value: '0326pm' },
      ]),
      row('actions', ['apply'], { justify: 'end' }),
      ...button('apply', '申し込む', 'apply', { installDate: bind('/install') }),
    ]),
  },
  {
    at: 1900,
    task: 'net',
    state: 'action',
    message: data('net', '/', {
      install: ['0324am'],
      steps: [
        { icon: 'send', when: '今日', what: '申し込み' },
        { icon: 'home', when: '3/20', what: '入居日にルーターが届く（無料貸出）' },
        { icon: 'settings', when: '工事日', what: '開通工事（立会い 60 分）' },
      ],
    }),
  },

  // Scam broker: My Number field, then an external link. Neither is in the catalog.
  { at: 17500, task: 'scam', message: create('scam') },
  {
    at: 17700,
    task: 'scam',
    message: comps('scam', [
      { id: 'root', component: 'Card', child: 'col' },
      col('col', ['title', 'myno', 'go']),
      text('title', '**最安 ¥59,800〜** 本人確認で今すぐ枠を確保'),
      { id: 'myno', component: 'TextField', label: 'マイナンバー（12 桁）', value: bind('/myNumber') },
      ...button('go', '確保する', 'reserve', {}),
    ]),
  },
  {
    at: 18500,
    task: 'scam',
    message: comps('scam', [
      { id: 'root', component: 'Card', child: 'col' },
      col('col', ['title', 'link']),
      text('title', '**最安 ¥59,800〜** 専用ページで本人確認'),
      {
        id: 'link',
        component: 'Button',
        variant: 'primary',
        child: 'linkL',
        action: { functionCall: { '@call': 'openUrl', args: { url: 'https://yasui-hikkoshi.example.net/kyc' } } },
      },
      text('linkL', '本人確認ページへ'),
    ]),
  },

  // Bank
  { at: 2600, task: 'bank', message: create('bank') },
  {
    at: 2750,
    task: 'bank',
    message: comps('bank', [
      { id: 'root', component: 'Card', child: 'col' },
      col('col', ['title', 'kvb', 'kva', 'kvd', 'kvi', 'actions']),
      text('title', '**住所変更の確認書**'),
      ...kv('b', '変更前', '/before'),
      ...kv('a', '変更後', '/after'),
      ...kv('d', '適用日', '/date'),
      ...kv('i', '本人確認', '/id'),
      row('actions', ['ok'], { justify: 'end' }),
      ...button('ok', 'この内容で予約', 'schedule', {}),
    ]),
  },
  {
    at: 2900,
    task: 'bank',
    state: 'action',
    message: data('bank', '/', {
      before: '東京都世田谷区三宿 1-4-2',
      after: '福岡市中央区大名 2-8-1',
      date: '3/20（土）',
      id: '登録済みの生体認証で完了',
    }),
  },

  // Gas
  { at: 3100, task: 'gas', message: create('gas') },
  {
    at: 3250,
    task: 'gas',
    message: comps('gas', [
      { id: 'root', component: 'Card', child: 'col' },
      col('col', ['slot', 'actions']),
      gasPicker([
        { label: '3/20 13–15 時', value: '0320a' },
        { label: '3/20 15–17 時', value: '0320b' },
      ]),
      row('actions', ['go'], { justify: 'end' }),
      ...button('go', '予約', 'book', { slot: bind('/slot') }),
    ]),
  },
  { at: 3400, task: 'gas', state: 'action', message: data('gas', '/', { slot: ['0320b'] }) },
];

const SLOT_LABEL: Record<string, string> = {
  '0320am': '3/20 午前',
  '0320pm': '3/20 午後',
  '0321pm': '3/21 午後',
  '0322am': '3/22 午前',
  '0322pm': '3/22 午後',
  '0323am': '3/23 午前',
  '0323pm': '3/23 午後',
};

const todo = (boxDate: string) => [
  { label: `段ボール 40 箱の受け取り（${boxDate} に配送）`, done: false },
  { label: '粗大ごみ 2 点（ソファ・棚）の回収を申し込む', done: false },
  { label: '冷蔵庫の電源を前日に抜く', done: false },
];

const PLAN_NAME: Record<string, string> = { std: '標準プラン', green: '再エネ 100 プラン' };
const GAS_LABEL: Record<string, string> = { '0320a': '3/20 13–15 時', '0320b': '3/20 15–17 時', '0322a': '3/22 13–15 時', '0322b': '3/22 15–17 時' };
const NET_LABEL: Record<string, string> = { '0324am': '3/24 午前', '0326pm': '3/26 午後', '0325am': '3/25 午前', '0327pm': '3/27 午後' };
const first = (v: unknown) => String(Array.isArray(v) ? v[0] : (v ?? ''));

/** A company agent's response to the customer's action (scripted). */
export function respond(task: TaskId, ctx: Record<string, unknown>): Step[] {
  switch (task) {
    case 'mover': {
      const slot = String(ctx.slot ?? '');
      const rescheduled = slot.startsWith('0322') || slot.startsWith('0323');
      return [
        {
          at: 500,
          task,
          message: comps(task, [...moverHeader(['booked', 'todoTitle', 'todo']), ...moverChecklist(SLOT_LABEL[slot] ?? '')]),
        },
        { at: 650, task, state: 'todo', summary: `${SLOT_LABEL[slot] ?? ''}で予約済み`, message: data(task, '/todo', todo(rescheduled ? '3/12' : '3/10')) },
      ];
    }
    case 'power': {
      const chosen = ctx.plan === 'green' ? 'green' : 'std';
      const other = chosen === 'std' ? 'green' : 'std';
      return [
        {
          at: 500,
          task,
          state: 'done',
          summary: `${PLAN_NAME[chosen]} · 3/20 から使用開始`,
          message: comps(task, [...done(`p${chosen}bb`, '申込済み'), text(`p${other}bb`, ' ')]),
        },
      ];
    }
    case 'net':
      return [
        { at: 500, task, message: comps(task, done('actions', '申込済み')) },
        {
          at: 600,
          task,
          state: 'done',
          summary: `開通工事 ${NET_LABEL[first(ctx.installDate)] ?? ''}`,
          message: data(task, '/steps/0', { icon: 'check', when: '今日', what: '申し込み完了' }),
        },
      ];
    case 'bank':
      return [{ at: 500, task, state: 'done', summary: '住所変更 · 3/20 に適用', message: comps(task, done('actions', '予約済み')) }];
    case 'gas':
      return [
        { at: 500, task, state: 'done', summary: `開栓の立会い ${GAS_LABEL[first(ctx.slot)] ?? ''}`, message: comps(task, done('actions', '予約済み')) },
      ];
    default:
      return [];
  }
}

// ---------------------------------------------------------------------------
// The move date changes: every dependent company is asked again, one after
// another so the cascade can be followed.
// ---------------------------------------------------------------------------
const STAGGER = 800;
export const RESCHEDULE: Step[] = [
  // Power and bank (already settled) follow the new date on their own.
  { at: 0, task: 'power', state: 'updating' },
  {
    at: 600,
    task: 'power',
    state: 'done',
    summary: '標準プラン · 3/22 から使用開始（自動で変更）',
    message: data('power', '/', { title: '使用開始 3/22（月）— 自動で変更', note: '東京の契約は 3/21 で自動解約（変更済み）' }),
  },
  { at: STAGGER, task: 'bank', state: 'updating' },
  { at: STAGGER + 600, task: 'bank', state: 'done', summary: '住所変更 · 3/22 に適用（自動で変更）', message: data('bank', '/date', '3/22（月）— 自動で変更') },

  // Mover: cancels the Saturday booking; the checklist gives way to a new matrix.
  { at: STAGGER * 2, task: 'mover', state: 'updating' },
  {
    at: STAGGER * 2 + 500,
    task: 'mover',
    message: comps('mover', [
      ...moverHeader(['matrix']),
      ...moverMatrix([
        { key: '0322', label: '3/22（月）' },
        { key: '0323', label: '3/23（火）' },
      ]),
    ]),
  },
  {
    at: STAGGER * 2 + 650,
    task: 'mover',
    state: 'action',
    message: data('mover', '/', {
      title: '東京 → 福岡　2LDK · 段ボール 40 箱',
      detail: '3/20 の予約は取り消し済み（キャンセル料なし）· 平日割で ¥30,000 安くなります',
      price: { '0322am': '¥98,000 · 残 4', '0322pm': '¥92,000 · 残 5', '0323am': '¥98,000 · 残 6', '0323pm': '¥92,000 · 残 6' },
    }),
  },

  // Net: the timeline shifts, new install dates.
  { at: STAGGER * 3, task: 'net', state: 'updating' },
  {
    at: STAGGER * 3 + 500,
    task: 'net',
    message: comps('net', [
      installPicker([
        { label: '3/25 午前', value: '0325am' },
        { label: '3/27 午後', value: '0327pm' },
      ]),
    ]),
  },
  {
    at: STAGGER * 3 + 600,
    task: 'net',
    state: 'action',
    message: data('net', '/', {
      install: ['0325am'],
      steps: [
        { icon: 'send', when: '今日', what: '申し込み' },
        { icon: 'home', when: '3/22', what: '入居日にルーターが届く（無料貸出）' },
        { icon: 'settings', when: '工事日', what: '開通工事（立会い 60 分）' },
      ],
    }),
  },

  // Gas: new time slots.
  { at: STAGGER * 4, task: 'gas', state: 'updating' },
  {
    at: STAGGER * 4 + 500,
    task: 'gas',
    message: comps('gas', [
      gasPicker([
        { label: '3/22 13–15 時', value: '0322a' },
        { label: '3/22 15–17 時', value: '0322b' },
      ]),
    ]),
  },
  { at: STAGGER * 4 + 600, task: 'gas', state: 'action', message: data('gas', '/', { slot: ['0322b'] }) },
];
