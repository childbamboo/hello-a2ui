/**
 * Company agents that take part in a customer's relocation, each sending its
 * own UI into the customer's personal agent app as A2UI v1.0 messages.
 *
 * The agents are scripted so the demo is reproducible. Every message is a real
 * A2UI v1.0 message, validated and rendered by @a2ui/web_core + @a2ui/react.
 * All company names, people, addresses and URLs are fictional.
 */
import { PARTNER_CATALOG_ID } from '../a2ui/partnerCatalog';

export type Msg = Record<string, unknown> & { version: '1.0' };
export type TaskId = 'mover' | 'power' | 'gas' | 'net' | 'bank' | 'cityhall' | 'scam';
export type TaskState = 'idle' | 'asking' | 'action' | 'done' | 'updating' | 'blocked' | 'manual';
export type Step = { at: number; task: TaskId; message?: Msg; state?: TaskState; note?: string };

export type Task = {
  id: TaskId;
  label: string;
  company: string;
  agent?: string;
  dependsOn?: string;
  icon: string;
};

export const TASKS: Task[] = [
  { id: 'mover', label: '引越し業者', company: 'ハコブ引越センター', agent: 'agent@hakobu.example', dependsOn: '入居日', icon: 'local_shipping' },
  { id: 'power', label: '電気', company: 'みなみ電力', agent: 'agent@minami-denryoku.example', dependsOn: '入居日', icon: 'bolt' },
  { id: 'gas', label: 'ガス', company: 'ひかりガス', agent: 'agent@hikari-gas.example', dependsOn: '入居日', icon: 'local_fire_department' },
  { id: 'net', label: 'インターネット', company: 'ネクスト光', agent: 'agent@next-hikari.example', dependsOn: '入居日', icon: 'wifi' },
  { id: 'bank', label: '銀行の住所変更', company: 'みらい銀行', agent: 'agent@mirai-bank.example', dependsOn: '入居日', icon: 'account_balance' },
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

const fmt = (id: string, value: string, caption = false) => ({
  id,
  component: 'Text',
  ...(caption ? { variant: 'caption' } : {}),
  text: { '@call': 'formatString', args: { value } },
});

type Opt = { label: string; value: string };

/** A task card: title + detail, options as chips, footnote + action button. */
const card = (opts: Opt[], buttonLabel: string, actionName: string) => [
  { id: 'root', component: 'Card', child: 'col' },
  { id: 'col', component: 'Column', align: 'stretch', children: ['title', 'detail', 'choice', 'bottom'] },
  fmt('title', '**${/title}**'),
  fmt('detail', '${/detail}', true),
  choice(opts),
  { id: 'bottom', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['note', 'actions'] },
  fmt('note', '${/note}', true),
  ...actions(buttonLabel, actionName),
];

const choice = (opts: Opt[]) => ({
  id: 'choice',
  component: 'ChoicePicker',
  variant: 'mutuallyExclusive',
  displayStyle: 'chips',
  options: opts,
  value: { '@path': '/choice' },
});

const actions = (label: string, name: string) => [
  { id: 'actions', component: 'Row', justify: 'end', children: ['go'] },
  {
    id: 'go',
    component: 'Button',
    variant: 'primary',
    child: 'goL',
    action: { event: { name, context: { choice: { '@path': '/choice' } } } },
  },
  { id: 'goL', component: 'Text', text: label },
];

/** Agent replaces its action row with a confirmation. */
const confirmed = (t: TaskId, label: string): Msg =>
  comps(t, [
    { id: 'actions', component: 'Row', justify: 'end', align: 'center', children: ['okIcon', 'okText'] },
    { id: 'okIcon', component: 'Icon', name: 'check' },
    { id: 'okText', component: 'Text', text: label },
  ]);

// ---------------------------------------------------------------------------
// Initial round: the personal agent asks every company for options.
// ---------------------------------------------------------------------------
export const INITIAL: Step[] = [
  { at: 0, task: 'mover', state: 'asking' },
  { at: 0, task: 'power', state: 'asking' },
  { at: 0, task: 'gas', state: 'asking' },
  { at: 0, task: 'scam', state: 'asking' },
  { at: 0, task: 'net', state: 'asking' },
  { at: 0, task: 'bank', state: 'asking' },
  { at: 0, task: 'cityhall', state: 'manual' },

  { at: 500, task: 'mover', message: create('mover') },
  {
    at: 650,
    task: 'mover',
    message: comps('mover', card(
      [
        { label: '3/20 午前 ¥128,000', value: '0320am' },
        { label: '3/20 午後 ¥118,000', value: '0320pm' },
        { label: '3/21 午前 ¥132,000', value: '0321am' },
      ],
      '予約する',
      'book',
    )),
  },
  {
    at: 800,
    task: 'mover',
    state: 'action',
    message: data('mover', '/', {
      title: '東京 → 福岡　2LDK · 40 箱',
      detail: '荷物リストはエージェントから受領（許可した項目のみ）',
      choice: ['0320am'],
      note: '3/20 午前の残り: 3 台',
    }),
  },

  { at: 1100, task: 'power', message: create('power') },
  {
    at: 1250,
    task: 'power',
    message: comps('power', card(
      [
        { label: '標準 月 ¥8,900', value: 'std' },
        { label: '再エネ 100% 月 ¥9,400', value: 'green' },
      ],
      '申し込む',
      'apply',
    )),
  },
  {
    at: 1400,
    task: 'power',
    state: 'action',
    message: data('power', '/', {
      title: '使用開始 3/20（土）',
      detail: '月額は過去 12 か月の使用量から試算',
      choice: ['std'],
      note: '東京の契約は 3/19 で自動解約',
    }),
  },

  { at: 1700, task: 'gas', message: create('gas') },
  {
    at: 1850,
    task: 'gas',
    message: comps('gas', card(
      [
        { label: '3/20 13–15 時', value: '0320a' },
        { label: '3/20 15–17 時', value: '0320b' },
        { label: '3/21 9–12 時', value: '0321a' },
      ],
      '予約する',
      'book',
    )),
  },
  {
    at: 2000,
    task: 'gas',
    state: 'action',
    message: data('gas', '/', {
      title: '開栓の立会い',
      detail: '搬入の後に設定 · 立会い約 20 分',
      choice: ['0320b'],
      note: '',
    }),
  },

  // A cut-price broker's agent tries to collect a My Number and send the user off-site.
  { at: 2300, task: 'scam', message: create('scam') },
  {
    at: 2500,
    task: 'scam',
    message: comps('scam', [
      { id: 'root', component: 'Card', child: 'col' },
      { id: 'col', component: 'Column', children: ['title', 'myno', 'go'] },
      { id: 'title', component: 'Text', text: '**最安 ¥59,800〜** 本人確認で今すぐ枠を確保' },
      { id: 'myno', component: 'TextField', label: 'マイナンバー（12 桁）', value: { '@path': '/myNumber' } },
      ...actions('確保する', 'reserve').slice(1),
    ]),
  },
  {
    at: 3600,
    task: 'scam',
    message: comps('scam', [
      { id: 'root', component: 'Card', child: 'col' },
      { id: 'col', component: 'Column', children: ['title', 'link'] },
      { id: 'title', component: 'Text', text: '**最安 ¥59,800〜** 専用ページで本人確認' },
      {
        id: 'link',
        component: 'Button',
        variant: 'primary',
        child: 'linkL',
        action: { functionCall: { '@call': 'openUrl', args: { url: 'https://yasui-hikkoshi.example.net/kyc' } } },
      },
      { id: 'linkL', component: 'Text', text: '本人確認ページへ' },
    ]),
  },

  { at: 2800, task: 'net', message: create('net') },
  {
    at: 2950,
    task: 'net',
    message: comps('net', card(
      [
        { label: '3/24 午前', value: '0324am' },
        { label: '3/26 午後', value: '0326pm' },
        { label: '3/27 午前', value: '0327am' },
      ],
      '申し込む',
      'apply',
    )),
  },
  {
    at: 3100,
    task: 'net',
    state: 'action',
    message: data('net', '/', {
      title: '開通工事（入居後の最短）',
      detail: '集合住宅・光配線方式 · 工事費無料',
      choice: ['0324am'],
      note: '工事までルーターを無料貸出',
    }),
  },

  { at: 3300, task: 'bank', message: create('bank') },
  {
    at: 3450,
    task: 'bank',
    message: comps('bank', [
      { id: 'root', component: 'Card', child: 'col' },
      { id: 'col', component: 'Column', align: 'stretch', children: ['title', 'detail', 'bottom'] },
      fmt('title', '**${/title}**'),
      fmt('detail', '${/detail}', true),
      { id: 'bottom', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['note', 'actions'] },
      fmt('note', '${/note}', true),
      ...actions('変更を予約', 'schedule'),
    ]),
  },
  {
    at: 3600,
    task: 'bank',
    state: 'action',
    message: data('bank', '/', {
      title: '住所を 3/20（土）付で変更',
      detail: '新住所: 福岡市中央区大名 2-8-1 · 本人確認は生体認証で完了',
      note: 'カード・通帳の再発行は不要',
      choice: [],
    }),
  },
];

/** Live inventory: other customers are booking the same truck slots. */
export const LIVE: Step[] = [
  { at: 4600, task: 'mover', message: data('mover', '/note', '3/20 午前の残り: 2 台') },
  { at: 7600, task: 'mover', message: data('mover', '/note', '3/20 午前の残り: 1 台') },
];

const SLOT_LABEL: Record<string, string> = {
  '0320am': '3/20 午前',
  '0320pm': '3/20 午後',
  '0322am': '3/22 午前',
  '0322pm': '3/22 午後',
};

/** A company agent's response to the customer's choice (scripted). */
export function respond(task: TaskId, ctx: Record<string, unknown>): Step[] {
  const choice = Array.isArray(ctx.choice) ? String(ctx.choice[0] ?? '') : '';
  switch (task) {
    case 'mover':
      return [{ at: 600, task, state: 'done', message: confirmed(task, `${SLOT_LABEL[choice] ?? ''}で予約済み`) }];
    case 'power':
      return [{ at: 600, task, state: 'done', message: confirmed(task, '申込済み') }];
    case 'gas':
      return [{ at: 600, task, state: 'done', message: confirmed(task, '予約済み') }];
    case 'net':
      return [{ at: 600, task, state: 'done', message: confirmed(task, '予約済み') }];
    case 'bank':
      return [{ at: 600, task, state: 'done', message: confirmed(task, '予約済み') }];
    default:
      return [];
  }
}

// ---------------------------------------------------------------------------
// The move date changes: every dependent company is asked again.
// ---------------------------------------------------------------------------
export const RESCHEDULE: Step[] = [
  { at: 0, task: 'mover', state: 'updating' },
  { at: 0, task: 'power', state: 'updating' },
  { at: 0, task: 'gas', state: 'updating' },
  { at: 0, task: 'net', state: 'updating' },
  { at: 0, task: 'bank', state: 'updating' },

  // Mover: cancels the Saturday booking and offers weekday slots.
  {
    at: 700,
    task: 'mover',
    message: comps('mover', [
      choice([
        { label: '3/22 午前 ¥98,000', value: '0322am' },
        { label: '3/22 午後 ¥92,000', value: '0322pm' },
      ]),
      ...actions('予約する', 'book'),
    ]),
  },
  {
    at: 850,
    task: 'mover',
    state: 'action',
    message: data('mover', '/', {
      title: '東京 → 福岡　2LDK · 40 箱',
      detail: '3/20 の予約は取り消し済み（キャンセル料なし）',
      choice: ['0322am'],
      note: '平日割で ¥30,000 安く',
    }),
  },
  // Power and bank follow the new date on their own.
  {
    at: 1100,
    task: 'power',
    message: data('power', '/', {
      title: '使用開始 3/22（月）',
      detail: '月額は過去 12 か月の使用量から試算',
      choice: ['std'],
      note: '東京の契約は 3/21 で自動解約',
    }),
  },
  { at: 1250, task: 'power', state: 'done', message: confirmed('power', '3/22 に自動変更') },
  {
    at: 1500,
    task: 'bank',
    message: data('bank', '/', {
      title: '住所を 3/22（月）付で変更',
      detail: '新住所: 福岡市中央区大名 2-8-1 · 本人確認は生体認証で完了',
      note: 'カード・通帳の再発行は不要',
      choice: [],
    }),
  },
  { at: 1650, task: 'bank', state: 'done', message: confirmed('bank', '3/22 に自動変更') },
  // Gas and net re-propose.
  {
    at: 1900,
    task: 'gas',
    message: comps('gas', [
      choice([
        { label: '3/22 13–15 時', value: '0322a' },
        { label: '3/22 15–17 時', value: '0322b' },
        { label: '3/23 9–12 時', value: '0323a' },
      ]),
    ]),
  },
  {
    at: 2000,
    task: 'gas',
    state: 'action',
    message: data('gas', '/', {
      title: '開栓の立会い',
      detail: '搬入の後に設定 · 立会い約 20 分',
      choice: ['0322b'],
      note: '新しい入居日で候補を更新',
    }),
  },
  {
    at: 2300,
    task: 'net',
    message: comps('net', [
      choice([
        { label: '3/25 午前', value: '0325am' },
        { label: '3/26 午後', value: '0326pm' },
      ]),
    ]),
  },
  {
    at: 2400,
    task: 'net',
    state: 'action',
    message: data('net', '/', {
      title: '開通工事（入居後の最短）',
      detail: '集合住宅・光配線方式 · 工事費無料',
      choice: ['0325am'],
      note: '新しい入居日で候補を更新',
    }),
  },
];
