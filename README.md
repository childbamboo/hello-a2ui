# hello-a2ui — 各システムのエージェントが、1 つの承認受信箱に UI を届ける

![screenshot](docs/screenshot.png)

🎬 デモ動画: [`docs/a2ui-demo.mp4`](docs/a2ui-demo.mp4)（1920×1080 / 29 秒）

[A2UI](https://a2ui.org)（Agent-to-User Interface）v1.0 のデモです。
架空の社内ポータル「PORTAL」の**承認受信箱**に、経費精算・契約管理・稟議・勤怠・ファイル共有の各 SaaS のエージェントが、承認カードを A2UI（JSON）で届けます。
ポータルはそれを自社のコンポーネントで描画します。システムごとにログインし直したり、画面を作り込んだりする必要はありません。

| | 何が起きるか | 誰に効くか |
| --- | --- | --- |
| 1 | 5 つのシステムのエージェントから承認カードが届き、同じデザインで並ぶ | 経営者・CPO（毎日の承認業務そのもの） |
| 2 | 新規連携のファイル共有エージェントが「セッション切れ」を装ってパスワード入力欄を出そうとして拒否される。続けて外部ログインページへのリンクを出そうとして、それも拒否される | CISO |
| 3 | 経費を承認すると、エージェントに返るのは `requestId` だけ。カードの操作部分は、エージェントが「承認済み」の表示に差し替える | CISO / CTO |
| 4 | 契約は差し戻し理由をチップで選んで差し戻す。返るのは選ばれた値だけ | CISO / CTO |
| 5 | スマホ表示に切り替えても、同じ JSON がそのまま描画され、そのまま操作できる | CTO / CPO |

## 拒否は演出ではなく、A2UI の検証そのもの

`app/src/a2ui/partnerCatalog.ts` で、外部エージェント用のカタログ `partner/v1` を定義しています。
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

http://localhost:5173 を開くと、承認カードが届き始めます。右上の「PC / スマホ」で表示を切り替えられます。

## 構成

- `app/src/a2ui/partnerCatalog.ts` — 社外エージェント用カタログと、検証を有効にした `MessageProcessor`
- `app/src/agents/approvals.ts` — 5 つのシステムのエージェントが送る A2UI v1.0 メッセージ。デモを毎回同じ流れで再現するため**台本で動かしています**（LLM は呼んでいません）。本番では、各 SaaS のエージェントが A2A などで同じ形式のメッセージを送ります。
- `app/src/App.tsx` — ホスト側の画面（承認受信箱、スマホ表示、ポリシーと通信ログ）
- `app/scripts/record-demo.cjs` — Playwright でデモ動画を録画するスクリプト（`npm run dev` を起動した状態で `node scripts/record-demo.cjs <出力先>` を実行）

企業名・製品名・人名・URL はすべて架空です。

使用パッケージ: `@a2ui/react@0.17.0`, `@a2ui/web_core@0.17.0`, `@a2ui/markdown-it`, `material-symbols`, `@fontsource-variable/inter`
