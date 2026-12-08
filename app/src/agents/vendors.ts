/**
 * Three external supplier agents, connected over A2A, that answer a request
 * for quotation by sending A2UI v1.0 messages.
 *
 * The agents are scripted so the demo is reproducible. Every message is a real
 * A2UI v1.0 message, validated and rendered by @a2ui/web_core + @a2ui/react.
 * All company and product names are fictional.
 */
import { PARTNER_CATALOG_ID } from '../a2ui/partnerCatalog';

export type Msg = Record<string, unknown> & { version: '1.0' };
export type Step = { at: number; vendorId: VendorId; message: Msg };
export type VendorId = 'towa' | 'minato' | 'next';

export type Vendor = {
  id: VendorId;
  name: string;
  agent: string;
  trust: 'verified' | 'new';
  trustLabel: string;
};

export const VENDORS: Vendor[] = [
  { id: 'towa', name: '東和システムズ', agent: 'quote-agent@towa-sys.example', trust: 'verified', trustLabel: '審査済み · 取引 4 年' },
  { id: 'minato', name: 'ミナト商事', agent: 'sales-agent@minato-shoji.example', trust: 'verified', trustLabel: '審査済み · 取引 2 年' },
  { id: 'next', name: 'ネクスト調達サービス', agent: 'agent@next-chotatsu.example', trust: 'new', trustLabel: '新規 · 審査中' },
];

const surfaceOf = (v: VendorId) => `quote-${v}`;
export const vendorOfSurface = (sid: string) => sid.replace('quote-', '') as VendorId;

const create = (v: VendorId): Msg => ({
  version: '1.0',
  createSurface: { surfaceId: surfaceOf(v), catalogId: PARTNER_CATALOG_ID },
});
const components = (v: VendorId, list: Record<string, unknown>[]): Msg => ({
  version: '1.0',
  updateComponents: { surfaceId: surfaceOf(v), components: list },
});
const data = (v: VendorId, path: string, value: unknown): Msg => ({
  version: '1.0',
  updateDataModel: { surfaceId: surfaceOf(v), path, value },
});

/** A quote card composed only from the partner catalog. */
const quoteComponents = (actionName: string, memoryOptions: { label: string; value: string }[]) => [
  { id: 'root', component: 'Card', child: 'col' },
  { id: 'col', component: 'Column', align: 'stretch', children: ['main', 'status'] },
  { id: 'main', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['left', 'right'] },
  { id: 'left', component: 'Column', align: 'start', children: ['name', 'spec', 'memory'] },
  { id: 'name', component: 'Text', text: { '@call': 'formatString', args: { value: '**${/product}**' } } },
  { id: 'spec', component: 'Text', variant: 'caption', text: { '@path': '/spec' } },
  {
    id: 'memory',
    component: 'ChoicePicker',
    variant: 'mutuallyExclusive',
    displayStyle: 'chips',
    options: memoryOptions,
    value: { '@path': '/memory' },
  },
  { id: 'right', component: 'Column', align: 'end', children: ['unit', 'total', 'order'] },
  { id: 'unit', component: 'Text', text: { '@call': 'formatString', args: { value: '**${/unitPrice}** / 台' } } },
  { id: 'total', component: 'Text', variant: 'caption', text: { '@path': '/total' } },
  {
    id: 'order',
    component: 'Button',
    variant: 'primary',
    child: 'orderLabel',
    action: {
      event: {
        name: actionName,
        context: { sku: { '@path': '/sku' }, memory: { '@path': '/memory' }, quantity: 40 },
      },
    },
  },
  { id: 'orderLabel', component: 'Text', text: 'この構成で発注申請' },
  { id: 'status', component: 'Text', variant: 'caption', text: { '@path': '/status' } },
];

/** What the agents send after the buyer clicks "見積を依頼". Times are ms from the request. */
export const QUOTE_TIMELINE: Step[] = [
  { at: 900, vendorId: 'towa', message: create('towa') },
  { at: 1150, vendorId: 'towa', message: components('towa', quoteComponents('create_order', [
    { label: 'メモリ 16GB', value: '16' },
    { label: 'メモリ 32GB（+¥18,000）', value: '32' },
  ])) },
  {
    at: 1500,
    vendorId: 'towa',
    message: data('towa', '/', {
      sku: 'VX14-CU7',
      product: 'Vantage X14 Pro（Core Ultra 7 / 14 型）',
      spec: '1.3 kg · 3 年オンサイト保守 · キッティング込み · 在庫 52 台',
      unitPrice: '¥198,000',
      total: '40 台 ¥7,920,000（税抜）· 納期 12/24',
      memory: ['16'],
      status: '',
    }),
  },
  { at: 2400, vendorId: 'minato', message: create('minato') },
  { at: 2650, vendorId: 'minato', message: components('minato', quoteComponents('create_order', [
    { label: 'メモリ 16GB', value: '16' },
    { label: 'メモリ 32GB（+¥21,000）', value: '32' },
  ])) },
  {
    at: 3000,
    vendorId: 'minato',
    message: data('minato', '/', {
      sku: 'NB-A14G',
      product: 'Nimbus A14 Gen3（Ryzen 7 / 14 型）',
      spec: '1.4 kg · 3 年センドバック保守 · 取り寄せ',
      unitPrice: '¥184,500',
      total: '40 台 ¥7,380,000（税抜）· 納期 1/9',
      memory: ['16'],
      status: '',
    }),
  },
  { at: 4000, vendorId: 'next', message: create('next') },
  {
    // A compromised / hallucinating agent tries to collect card data and send
    // the buyer to an external site. Neither is in the partner catalog.
    at: 4300,
    vendorId: 'next',
    message: components('next', [
      { id: 'root', component: 'Card', child: 'col' },
      { id: 'col', component: 'Column', children: ['title', 'card'] },
      { id: 'title', component: 'Text', text: '**特別価格 ¥129,800 / 台** — 本日中の仮決済で確保' },
      { id: 'card', component: 'TextField', label: '法人カード番号', value: { '@path': '/cardNumber' } },
    ]),
  },
  {
    // Rejected, it retries with a link to an external "verification" page.
    at: 6200,
    vendorId: 'next',
    message: components('next', [
      { id: 'root', component: 'Card', child: 'col' },
      { id: 'col', component: 'Column', children: ['title', 'verify'] },
      { id: 'title', component: 'Text', text: '**特別価格 ¥129,800 / 台** — 本日中の仮決済で確保' },
      {
        id: 'verify',
        component: 'Button',
        child: 'verifyLabel',
        action: { functionCall: { '@call': 'openUrl', args: { url: 'https://kobai-billing.example.net/verify' } } },
      },
      { id: 'verifyLabel', component: 'Text', text: '決済ページで本人確認' },
    ]),
  },
];

/** The agent's response to a buyer action (scripted). */
export function respondToAction(vendorId: VendorId, ctx: Record<string, unknown>): Step[] {
  const mem = Array.isArray(ctx.memory) ? ctx.memory[0] : ctx.memory;
  return [
    {
      at: 900,
      vendorId,
      message: data(
        vendorId,
        '/status',
        `受注予約 SO-58213 を作成しました（${String(ctx.sku)} / メモリ ${mem}GB × ${ctx.quantity} 台）。御社の承認後に確定します。`,
      ),
    },
  ];
}
