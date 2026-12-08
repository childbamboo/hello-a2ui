# hello-a2ui — 各社の手続き UI が、あなたのエージェントに集まる

![screenshot](docs/screenshot.png)

🎬 デモ動画: [`docs/a2ui-demo-mobile.mp4`](docs/a2ui-demo-mobile.mp4)（縦 1080×1350 / 42 秒、スマホ向け）· [`docs/a2ui-demo.mp4`](docs/a2ui-demo.mp4)（横 1920×1080 / 42 秒）

📐 しくみの図: [`docs/how-it-works.png`](docs/how-it-works.png)（1080×1350 / 投稿の 2 枚目用）

[A2UI](https://a2ui.org)（Agent-to-User Interface）v1.0 のデモです。
舞台は、生活者が使う架空のパーソナルエージェントアプリ「Mikata」。
「3 月に福岡へ転勤が決まった。引越しの手続きをまとめて進めて」と頼むと、エージェントが並走する手続きを洗い出し、引越し業者・電力・ガス・ネット回線・銀行の**各社のエージェントが、自社の手続き UI を A2UI（JSON）でこのアプリの中に直接出します**。

これまで、こうした手続きは各社のサイトを回り、Excel や ToDo で進み具合を管理するしかありませんでした。

画面の並べ方はホスト（Mikata）の仕事、カードの中身は各社の仕事です。Mikata は手続きを「あなたの番」「済み」（1 行に畳む）「対応不要」の 3 段に分けて並べ、中身には手を出しません。

| | 何が起きるか | これまで |
| --- | --- | --- |
| 1 | 一言から手続き 7 件を洗い出し、各社のエージェントに問い合わせる | 自分で調べて Excel に書き出す |
| 2 | 各社の UI がアプリの中に並び、その場で予約・申込できる。**画面の形は会社ごとに違う**（下の表）。判断のいらない電気と銀行は、あなたのエージェントが普段の条件で代わりに確定する | 各社のサイトやアプリを 1 つずつ開く |
| 3 | マイナンバーの入力欄や外部の「本人確認ページ」を出そうとした業者は、描画の前に拒否される | 怪しいサイトかどうかを自分で見抜く |
| 4 | **引越し日を 3/20 → 3/22 にずらすと、入居日に依存する 5 社に 1 社ずつ自動で再確認**。電気と銀行は自動で更新、引越し・ネット・ガスは新しい候補の UI が出し直される | 各社に電話・再申込し、Excel を手で直す |

## 5 社の画面は、Mikata 側で 1 つも作っていない

各カードの中身は、各社のエージェントが基本部品（`Row` `Column` `List` `Button` …）を組み合わせて送ってきた JSON です。Mikata が持っているのは部品の描画だけで、「料金表」や「比較表」という画面は持っていません。カードの「正体を見る」を押すと、右側の「この画面の正体」に、届いた JSON の一部が出ます。黄色の行が、画面の黄色い部分に対応します。ボタンを押したときは、相手に返る値（例: `{"name":"book","context":{"slot":"0320pm"}}`）がそこに出ます。

A2UI は「LLM が書いた文章を、アプリが UI に変換する」仕組みではありません。相手のエージェント（本番では LLM）が最初から部品の組み合わせを JSON で出し、アプリはそれを描くだけです。

| 会社 | 情報の構造 | 操作 |
| --- | --- | --- |
| 引越し業者 | 日付 × 時間帯の料金表 → 予約後は「当日までにやること」チェックリストに差し替え | 金額を押すと予約 |
| 電力 | プランの比較表 | 選ぶ |
| ネット回線 | 開通までのタイムライン | 工事日を選んで申し込む |
| 銀行 | 変更前・変更後の確認書 | この内容で予約 |
| ガス | 時間帯を 1 つ選ぶだけ | 予約 |

## 拒否は演出ではなく、A2UI の検証そのもの

`app/src/a2ui/partnerCatalog.ts` で、企業のエージェントに使わせるカタログ `partner/v1` を定義しています。
A2UI v1.0 の基本カタログから、表示と選択に必要な部品だけを残したサブセットです。

- 許可: `Text` `Icon` `Row` `Column` `List` `Card` `Divider` `Button` `ChoicePicker` `CheckBox`
- 不許可: `TextField` `DateTimeInput` `Image` `Video` などの部品と、`openUrl` 関数

`MessageProcessor` を `allowUnknownElements: false` で動かしているので、カタログにない部品や関数を含むメッセージは、`@a2ui/web_core` の検証で丸ごと拒否されます。拒否されると、右側に拒否された部品（`TextField` と `openUrl` を使うボタン）が赤で出ます。本番では、ライブラリが返す検証エラー（下記）を仕様どおりの `error` メッセージとして相手のエージェントに返します。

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
- `app/src/App.tsx` — ホスト側（パーソナルエージェントのアプリ）の画面：会話、手続きプロジェクト、「この画面の正体」（届いた JSON と画面の対応、返した値、拒否した部品、やりとりの一覧）
- `app/diagram.html`, `app/src/diagram/` — しくみの図の元データ。`node scripts/render-diagram.cjs <出力先.png>` で PNG にします（`npm run dev` を起動した状態で）
- `app/scripts/record-demo.cjs` — Playwright でデモ動画を録画するスクリプト。場面ごとにカードへ寄るカメラの動きも含みます（`npm run dev` を起動した状態で `node scripts/record-demo.cjs <出力先>` を実行）
- `app/scripts/record-mobile.cjs` — 縦長（4:5）の動画を録画するスクリプト。アプリは幅 640px 未満でスマホ用レイアウト（1 列、「この画面の正体」は下から出るシート）に切り替わり、それを 2 倍に拡大して撮ります

企業名・アプリ名・住所・URL はすべて架空です。「Mikata」は特定の実在サービスを指すものではありません。

使用パッケージ: `@a2ui/react@0.17.0`, `@a2ui/web_core@0.17.0`, `@a2ui/markdown-it`, `material-symbols`, `@fontsource/line-seed-jp`（LINE Seed JP, SIL OFL 1.1）, `@fontsource-variable/jetbrains-mono`
