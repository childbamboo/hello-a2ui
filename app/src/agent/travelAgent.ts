/**
 * A scripted "business-travel agent" that speaks A2UI v1.0.
 *
 * In production this would be an LLM-backed agent (e.g. built with
 * @a2ui/agent or a2ui-agent-sdk) that streams messages over SSE/WebSocket/A2A.
 * For a reproducible demo, the agent's output is scripted here, but every
 * message it emits is a real A2UI v1.0 message rendered by @a2ui/react.
 */

export const CATALOG_ID =
  'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';

export type A2uiMessage = Record<string, unknown> & { version: '1.0' };

export type AgentEvent =
  | { kind: 'thinking'; label: string; ms: number }
  | { kind: 'text'; text: string }
  | { kind: 'a2ui'; message: A2uiMessage; delayMs?: number };

export type UserInput =
  | { type: 'text'; text: string }
  | {
      type: 'action';
      name: string;
      surfaceId: string;
      context: Record<string, unknown>;
    };

const v = '1.0' as const;

const createSurface = (surfaceId: string): A2uiMessage => ({
  version: v,
  createSurface: { surfaceId, catalogId: CATALOG_ID },
});

const updateComponents = (
  surfaceId: string,
  components: Record<string, unknown>[],
): A2uiMessage => ({
  version: v,
  updateComponents: { surfaceId, components },
});

const updateDataModel = (
  surfaceId: string,
  path: string,
  value: unknown,
): A2uiMessage => ({
  version: v,
  updateDataModel: { surfaceId, path, value },
});

const OPTIONS_RAW = [
  {
    id: 'N215',
    train: 'のぞみ 215号',
    time: '09:30 → 11:57',
    note: '到着後 1h33m の余裕 · 昼食も取れます',
    price: 14720,
    badge: '⭐ おすすめ',
  },
  {
    id: 'N221',
    train: 'のぞみ 221号',
    time: '10:30 → 12:57',
    note: '余裕 33m · 乗換え遅延時にリスク',
    price: 14720,
    badge: '⚠ ギリギリ',
  },
  {
    id: 'N205',
    train: 'のぞみ 205号',
    time: '08:00 → 10:27',
    note: '余裕 3h · 朝早め・現地で作業時間を確保',
    price: 14720,
    badge: '🌅 早め',
  },
];

const OPTIONS = OPTIONS_RAW.map((o) => ({
  ...o,
  priceLabel: `¥${o.price.toLocaleString('ja-JP')}`,
}));

function* planTrip(): Generator<AgentEvent> {
  const sid = 'trip-options';
  yield { kind: 'thinking', label: '社内カレンダーと規程を確認中…', ms: 900 };
  yield { kind: 'thinking', label: '新幹線の空席を検索中…', ms: 900 };
  yield {
    kind: 'text',
    text: '14:00 の商談（梅田）に間に合う便を 3 つに絞りました。駅からの移動 25 分も考慮済みです。',
  };

  yield { kind: 'a2ui', message: createSurface(sid), delayMs: 350 };
  // 1) Skeleton + header first — progressive rendering.
  yield {
    kind: 'a2ui',
    delayMs: 450,
    message: updateComponents(sid, [
      { id: 'root', component: 'Card', child: 'col' },
      {
        id: 'col',
        component: 'Column',
        align: 'stretch',
        children: ['header', 'sub', 'list', 'div', 'prefsTitle', 'seat', 'ret'],
      },
      {
        id: 'header',
        component: 'Row',
        align: 'center',
        children: ['hIcon', 'hText'],
      },
      { id: 'hIcon', component: 'Icon', name: 'event' },
      {
        id: 'hText',
        component: 'Text',
        text: { '@call': 'formatString', args: { value: '### ${/route}' } },
      },
      {
        id: 'sub',
        component: 'Text',
        variant: 'caption',
        text: { '@path': '/meeting' },
      },
      // Dynamic list: one template, rendered per item in /options
      {
        id: 'list',
        component: 'List',
        direction: 'vertical',
        align: 'stretch',
        children: { componentId: 'optCard', path: '/options' },
      },
      { id: 'optCard', component: 'Card', child: 'optRow' },
      {
        id: 'optRow',
        component: 'Row',
        justify: 'spaceBetween',
        align: 'center',
        children: ['optInfo', 'optBtn'],
      },
      {
        id: 'optInfo',
        component: 'Column',
        align: 'start',
        children: ['optTitle', 'optNote'],
      },
      {
        id: 'optTitle',
        component: 'Text',
        text: {
          '@call': 'formatString',
          args: { value: '**${time}**　${train}　`${badge}`' },
        },
      },
      {
        id: 'optNote',
        component: 'Text',
        variant: 'caption',
        text: {
          '@call': 'formatString',
          args: { value: '${note} · 指定席 ${priceLabel}' },
        },
      },
      {
        id: 'optBtn',
        component: 'Button',
        variant: 'primary',
        child: 'optBtnLabel',
        action: {
          event: {
            name: 'select_train',
            context: {
              trainId: { '@path': 'id' },
              seat: { '@path': '/prefs/seat' },
              withReturn: { '@path': '/prefs/withReturn' },
            },
          },
        },
      },
      { id: 'optBtnLabel', component: 'Text', text: 'これにする' },
      { id: 'div', component: 'Divider' },
      {
        id: 'prefsTitle',
        component: 'Text',
        variant: 'caption',
        text: '座席の希望（あなたの過去の傾向から初期値を設定）',
      },
      {
        id: 'seat',
        component: 'ChoicePicker',
        variant: 'mutuallyExclusive',
        displayStyle: 'chips',
        options: [
          { label: '🪟 窓側', value: 'window' },
          { label: '🚶 通路側', value: 'aisle' },
          { label: '🔌 コンセント付き', value: 'power' },
        ],
        value: { '@path': '/prefs/seat' },
      },
      {
        id: 'ret',
        component: 'CheckBox',
        label: '帰りの便（17:00 以降）もあわせて手配する',
        value: { '@path': '/prefs/withReturn' },
      },
    ]),
  };
  yield {
    kind: 'a2ui',
    delayMs: 250,
    message: updateDataModel(sid, '/', {
      route: '東京 → 新大阪 · 12/17（木）',
      meeting: '📍 商談 14:00 @ 梅田（株式会社ナニワ精機 様）',
      options: [],
      prefs: { seat: ['window'], withReturn: true },
    }),
  };
  // 2) Stream search results in, one at a time.
  for (let i = 0; i < OPTIONS.length; i++) {
    yield {
      kind: 'a2ui',
      delayMs: 600,
      message: updateDataModel(sid, `/options/${i}`, OPTIONS[i]),
    };
  }
}

function* buildApplication(ctx: Record<string, unknown>): Generator<AgentEvent> {
  const sid = 'trip-application';
  const opt = OPTIONS.find((o) => o.id === ctx.trainId) ?? OPTIONS[0];
  const withReturn = ctx.withReturn !== false;
  const seatRaw = Array.isArray(ctx.seat) ? ctx.seat[0] : ctx.seat;
  const seat =
    seatRaw === 'aisle' ? '通路側' : seatRaw === 'power' ? 'コンセント付き' : '窓側';
  const fare = opt.price * (withReturn ? 2 : 1);
  const allowance = 3000;

  yield { kind: 'thinking', label: '出張規程をチェック中…', ms: 800 };
  yield {
    kind: 'text',
    text: `${opt.train}（${seat}）で仮押さえしました。規程チェックも OK です ✅\n申請フォームを用意したので、内容だけ確認してください。`,
  };
  yield { kind: 'a2ui', message: createSurface(sid), delayMs: 300 };
  yield {
    kind: 'a2ui',
    delayMs: 400,
    message: updateComponents(sid, [
      { id: 'root', component: 'Card', child: 'col' },
      {
        id: 'col',
        component: 'Column',
        align: 'stretch',
        children: ['title', 'purpose', 'row2', 'div', 'costs', 'policy', 'actions'],
      },
      { id: 'title', component: 'Text', text: '### 📝 出張申請' },
      {
        id: 'purpose',
        component: 'TextField',
        label: '目的',
        value: { '@path': '/form/purpose' },
        '@checks': [
          {
            condition: {
              '@call': 'required',
              args: { value: { '@path': '/form/purpose' } },
            },
            message: '目的を入力してください',
          },
        ],
      },
      {
        id: 'row2',
        component: 'Row',
        children: ['date', 'approver'],
      },
      {
        id: 'date',
        component: 'DateTimeInput',
        label: '出張日',
        enableDate: true,
        value: { '@path': '/form/date' },
        weight: 1,
      },
      {
        id: 'approver',
        component: 'TextField',
        label: '承認者',
        value: { '@path': '/form/approver' },
        weight: 1,
      },
      { id: 'div', component: 'Divider' },
      {
        id: 'costs',
        component: 'Text',
        text: {
          '@call': 'formatString',
          args: {
            value:
              '交通費 **${/cost/fareLabel}**　＋　日当 **${/cost/allowanceLabel}**　＝　合計 **${/cost/totalLabel}**',
          },
        },
      },
      {
        id: 'policy',
        component: 'Text',
        variant: 'caption',
        text: { '@path': '/cost/policy' },
      },
      {
        id: 'actions',
        component: 'Row',
        justify: 'end',
        children: ['editBtn', 'submitBtn'],
      },
      { id: 'editBtn', component: 'Button', variant: 'borderless', child: 'editLbl', action: { event: { name: 'edit' } } },
      { id: 'editLbl', component: 'Text', text: '便を変更' },
      {
        id: 'submitBtn',
        component: 'Button',
        variant: 'primary',
        child: 'submitLbl',
        action: {
          event: {
            name: 'submit_application',
            context: {
              purpose: { '@path': '/form/purpose' },
              date: { '@path': '/form/date' },
              approver: { '@path': '/form/approver' },
              total: { '@path': '/cost/total' },
              trainId: opt.id,
            },
          },
        },
      },
      { id: 'submitLbl', component: 'Text', text: '申請する' },
    ]),
  };
  const yen = (n: number) => `¥${n.toLocaleString('ja-JP')}`;
  yield {
    kind: 'a2ui',
    delayMs: 250,
    message: updateDataModel(sid, '/', {
      form: {
        purpose: 'ナニワ精機 様 新規提案（生産管理 SaaS）',
        date: '2026-12-17',
        approver: '山田 部長',
      },
      cost: {
        fare,
        total: fare + allowance,
        fareLabel: `${yen(fare)}${withReturn ? '（往復）' : '（片道）'}`,
        allowanceLabel: yen(allowance),
        totalLabel: yen(fare + allowance),
        policy: '✅ 新幹線指定席：規程上限内　✅ 日帰り：宿泊不要　✅ 事前申請：3 日前までに提出',
      },
    }),
  };
}

function* complete(ctx: Record<string, unknown>): Generator<AgentEvent> {
  const sid = 'trip-done';
  yield { kind: 'thinking', label: 'ワークフローに申請を登録中…', ms: 900 };
  yield {
    kind: 'text',
    text: `「${String(ctx.purpose ?? '')}」で申請しました。${String(ctx.approver ?? '承認者')}の承認が下りたら、自動で発券してカレンダーにも入れておきます。`,
  };
  yield { kind: 'a2ui', message: createSurface(sid), delayMs: 300 };
  yield {
    kind: 'a2ui',
    delayMs: 350,
    message: updateComponents(sid, [
      { id: 'root', component: 'Card', child: 'col' },
      {
        id: 'col',
        component: 'Column',
        align: 'stretch',
        children: ['head', 'no', 'div', 'steps', 'actions'],
      },
      { id: 'head', component: 'Row', align: 'center', children: ['ok', 'headText'] },
      { id: 'ok', component: 'Icon', name: 'check' },
      { id: 'headText', component: 'Text', text: '### 申請を送信しました' },
      {
        id: 'no',
        component: 'Text',
        variant: 'caption',
        text: { '@call': 'formatString', args: { value: '申請番号 ${/no} · 合計 ${/total}' } },
      },
      { id: 'div', component: 'Divider' },
      {
        id: 'steps',
        component: 'List',
        direction: 'vertical',
        children: { componentId: 'step', path: '/steps' },
      },
      { id: 'step', component: 'Row', align: 'center', children: ['stepIcon', 'stepText'] },
      { id: 'stepIcon', component: 'Icon', name: { '@path': 'icon' } },
      {
        id: 'stepText',
        component: 'Text',
        text: { '@call': 'formatString', args: { value: '**${label}**　${status}' } },
      },
      { id: 'actions', component: 'Row', justify: 'end', children: ['shareBtn', 'calBtn'] },
      { id: 'shareBtn', component: 'Button', variant: 'borderless', child: 'shareLbl', action: { event: { name: 'share' } } },
      { id: 'shareLbl', component: 'Text', text: 'チームに共有' },
      { id: 'calBtn', component: 'Button', variant: 'primary', child: 'calLbl', action: { event: { name: 'open_calendar' } } },
      { id: 'calLbl', component: 'Text', text: '予定を確認' },
    ]),
  };
  const total = typeof ctx.total === 'number' ? ctx.total : 32440;
  yield {
    kind: 'a2ui',
    delayMs: 250,
    message: updateDataModel(sid, '/', {
      no: 'TRV-2026-1217-042',
      total: `¥${total.toLocaleString('ja-JP')}`,
      steps: [
        { icon: 'check', label: '申請', status: '送信済み' },
        { icon: 'notifications', label: '部長承認', status: '待ち（Slack で通知済み）' },
      ],
    }),
  };
  // Live update: the agent keeps pushing state changes into the same surface.
  yield {
    kind: 'a2ui',
    delayMs: 1400,
    message: updateDataModel(sid, '/steps/1', {
      icon: 'check',
      label: '部長承認',
      status: '承認されました 🎉',
    }),
  };
  yield {
    kind: 'a2ui',
    delayMs: 900,
    message: updateDataModel(sid, '/steps/2', {
      icon: 'payment',
      label: '発券',
      status: 'のぞみ 往復 · 法人カード決済済み',
    }),
  };
  yield {
    kind: 'a2ui',
    delayMs: 900,
    message: updateDataModel(sid, '/steps/3', {
      icon: 'calendarToday',
      label: 'カレンダー',
      status: '移動・商談の予定を登録しました',
    }),
  };
}

/** Routes a user turn (free text or an A2UI action) to the scripted flow. */
export function* respond(input: UserInput): Generator<AgentEvent> {
  if (input.type === 'text') {
    yield* planTrip();
    return;
  }
  switch (input.name) {
    case 'select_train':
      yield* buildApplication(input.context);
      return;
    case 'submit_application':
      yield* complete(input.context);
      return;
    case 'edit':
      yield { kind: 'text', text: '了解です。上の候補から別の便を選んでください。' };
      return;
    default:
      yield { kind: 'text', text: '（デモではこの操作はここまでです 🙏）' };
  }
}
