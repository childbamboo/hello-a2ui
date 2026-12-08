# hello-a2ui — 各社の手続き UI が、あなたのエージェントに集まる

![screenshot](docs/screenshot.png)

🎬 デモ動画: [`docs/a2ui-demo.mp4`](docs/a2ui-demo.mp4)（1920×1080 / 30 秒）

[A2UI](https://a2ui.org)（Agent-to-User Interface）v1.0 のデモです。
舞台は、生活者が使う架空のパーソナルエージェントアプリ「Mikata」。
「3 月に福岡へ転勤が決まった。引越しの手続きをまとめて進めて」と頼むと、エージェントが並走する手続きを洗い出し、引越し業者・電力・ガス・ネット回線・銀行の**各社のエージェントが、自社の手続き UI を A2UI（JSON）でこのアプリの中に直接出します**。

これまで、こうした手続きは各社のサイトを回り、Excel や ToDo で進み具合を管理するしかありませんでした。

| | 何が起きるか | これまで |
| --- | --- | --- |
| 1 | 一言から手続き 7 件を洗い出し、各社のエージェントに問い合わせる | 自分で調べて Excel に書き出す |
| 2 | 各社の UI（空き枠・プラン・工事日）がアプリの中に並び、その場で予約・申込できる。空き枠はライブで減っていく | 各社のサイトやアプリを 1 つずつ開く |
| 3 | マイナンバーの入力欄や外部の「本人確認ページ」を出そうとした業者は、描画の前に拒否される | 怪しいサイトかどうかを自分で見抜く |
| 4 | **引越し日を 3/20 → 3/22 にずらすと、入居日に依存する 5 社に自動で再確認**。電気と銀行は自動で更新、引越し・ガス・ネットは新しい候補の UI が出し直される | 各社に電話・再申込し、Excel を手で直す |

## 拒否は演出ではなく、A2UI の検証そのもの

`app/src/a2ui/partnerCatalog.ts` で、企業のエージェントに使わせるカタログ `partner/v1` を定義しています。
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

http://localhost:5173 を開き、チャット欄の提案（「3 月に福岡へ転勤が決まった…」）を押します。各社の UI が揃ったら、もう一つの提案（「引越しを 3/22（月）にずらしたい」）を押します。

## 構成

- `app/src/a2ui/partnerCatalog.ts` — 社外エージェント用カタログと、検証を有効にした `MessageProcessor`
- `app/src/agents/moving.ts` — 引越し業者・電力・ガス・ネット・銀行・不審な業者のエージェントが送る A2UI v1.0 メッセージ。デモを毎回同じ流れで再現するため**台本で動かしています**（LLM は呼んでいません）。本番では、各社のエージェントが A2A などで同じ形式のメッセージを送ります。
- `app/src/App.tsx` — ホスト側（パーソナルエージェントのアプリ）の画面：会話、手続きプロジェクト、ポリシーと通信ログ
- `app/scripts/record-demo.cjs` — Playwright でデモ動画を録画するスクリプト（`npm run dev` を起動した状態で `node scripts/record-demo.cjs <出力先>` を実行）

企業名・アプリ名・住所・URL はすべて架空です。「Mikata」は特定の実在サービスを指すものではありません。

使用パッケージ: `@a2ui/react@0.17.0`, `@a2ui/web_core@0.17.0`, `@a2ui/markdown-it`, `material-symbols`, `@fontsource-variable/inter`
