# hello-a2ui — 社外のエージェントを、自社プロダクトに安全に招き入れる

![screenshot](docs/screenshot.png)

🎬 デモ動画: [`docs/a2ui-demo.mp4`](docs/a2ui-demo.mp4)（1920×1080 / 22 秒）

[A2UI](https://a2ui.org)（Agent-to-User Interface）v1.0 のデモです。
架空の法人購買プロダクト「KOBAI」で、購買申請から**社外 3 社のエージェント**に見積を依頼します。
各社のエージェントは見積 UI を A2UI（JSON）で返し、KOBAI は自社のコンポーネントとデザインで描画します。

| | 何が起きるか | 誰に効くか |
| --- | --- | --- |
| 1 | 社外エージェント（A2A）の見積 UI が、自社の画面に自然に収まる | CPO |
| 2 | 新規取引先のエージェントが「法人カード番号の入力欄」を出そうとして拒否される。続けて「外部の決済ページへのリンク」を出そうとして、それも拒否される | CISO |
| 3 | 構成を選んで発注申請すると、エージェントには action に指定した値（SKU・メモリ・台数）だけが返る | CISO / CTO |
| 4 | テーマを切り替えると、社外エージェントの UI も自社のデザインに追従する | CPO / CTO |

## 拒否は演出ではなく、A2UI の検証そのもの

`app/src/a2ui/partnerCatalog.ts` で、社外エージェント用のカタログ `partner/v1` を定義しています。
A2UI v1.0 の基本カタログから、表示と選択に必要な部品だけを残したサブセットです。

- 許可: `Text` `Icon` `Row` `Column` `List` `Card` `Divider` `Button` `ChoicePicker`
- 不許可: `TextField` `DateTimeInput` `Image` `Video` などの部品と、`openUrl` 関数

`MessageProcessor` を `allowUnknownElements: false` で動かしているので、カタログにない部品や関数を含むメッセージは、`@a2ui/web_core` の検証で丸ごと拒否されます。拒否の理由は、仕様どおりの `error` メッセージとしてエージェントに返ります（右側の通信ログに出ている英語のエラーは、ライブラリが実際に返したものです）。

```
Unknown component type 'TextField' not found in catalog '.../partner/v1'.
Unrecognized function 'openUrl'
```

## 動かし方

```bash
cd app
npm install
npm run dev
```

http://localhost:5173 を開いて「社外エージェントに見積を依頼（3 社）」を押します。

## 構成

- `app/src/a2ui/partnerCatalog.ts` — 社外エージェント用カタログと、検証を有効にした `MessageProcessor`
- `app/src/agents/vendors.ts` — 3 社のエージェントが送る A2UI v1.0 メッセージ。デモを毎回同じ流れで再現するため**台本で動かしています**（LLM は呼んでいません）。本番では、各社のエージェントが A2A などで同じ形式のメッセージを送ります。
- `app/src/App.tsx` — ホスト側の画面（購買申請、提案の表示、Agent Gateway の通信ログ）
- `app/scripts/record-demo.cjs` — Playwright でデモ動画を録画するスクリプト（`npm run dev` を起動した状態で `node scripts/record-demo.cjs <出力先>` を実行）

企業名・製品名・URL はすべて架空です。

使用パッケージ: `@a2ui/react@0.17.0`, `@a2ui/web_core@0.17.0`, `@a2ui/markdown-it`, `material-symbols`, `@fontsource-variable/inter`
