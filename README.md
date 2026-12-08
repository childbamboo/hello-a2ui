# hello-a2ui — 「チャットの返事が業務アプリになる」A2UI デモ

![screenshot](docs/screenshot.png)

🎬 デモ動画: [`docs/a2ui-demo.mp4`](docs/a2ui-demo.mp4)（1920×1080 / 27 秒）

[A2UI](https://a2ui.org)（Agent-to-User Interface）v1.0 を使ったデモアプリです。
出張手配エージェントに「来週木曜、大阪で商談。手配して」と頼むと、**文章ではなく、その場で必要な UI** が返ってきます。

| ステップ | エージェントが送る UI | ユーザー操作 → エージェント |
| --- | --- | --- |
| 1. 依頼 | 新幹線の候補カード（検索結果が 1 件ずつストリーミングで増える）＋座席の希望チップ＋帰りの便チェック | 「これにする」→ `select_train`（便 ID・座席・帰りの便の有無） |
| 2. 申請 | 値が入った出張申請フォーム（目的・日付・承認者・費用・規程チェック） | 目的を書き換えて「申請する」→ `submit_application`（**書き換えた値**が context に乗る） |
| 3. 完了 | ステータスカード。承認 → 発券 → カレンダー登録をエージェントが**同じ UI に**リアルタイムで送り続ける | — |

右側の「A2UI ストリーム」には、エージェントとアプリの間を流れる JSON がそのまま表示されます。

- ⬇ **Agent → App**: `createSurface` / `updateComponents` / `updateDataModel`（UI の構造とデータ）
- ⬆ **App → Agent**: `action`（ユーザー操作。バインドされたフォームの値つき）

## このデモで伝えたいこと（A2UI が効くところ）

1. **UI を「コード」ではなく「データ」で送る**: エージェントが送るのは許可済みの部品カタログ（Card / List / TextField / ChoicePicker …）の組み合わせだけ。任意の HTML や JS は実行されないので、社外や他社のエージェントでも安全に UI を出せる。
2. **見た目はアプリ側が決める**: 色・角丸などは CSS 変数（`--a2ui-*`）でホストアプリが決める。同じ JSON を React / Angular / Lit / Flutter などそれぞれの部品で描画できる。
3. **ストリーミングと差分更新**: 骨組み → データ → リストの 1 件ずつ、と段階的に描画できる。描画後も `updateDataModel` で同じ UI を更新し続けられる（承認ステータスの更新など）。
4. **双方向**: ボタン操作は構造化された `action` イベントとしてエージェントに返る。フォーム入力はデータモデルにバインドされ、そのまま context に乗る。

## 動かし方

```bash
cd app
npm install
npm run dev
```

http://localhost:5173 を開いて「▶ デモを再生」を押します。

## 構成

- `app/src/agent/travelAgent.ts` — A2UI v1.0 のメッセージを送るエージェント。デモを毎回同じ流れで再現できるように**台本で動かしています**（LLM は呼んでいません）。本番では `@a2ui/agent` / `a2ui-agent-sdk` を使った LLM エージェントが、SSE・WebSocket・A2A などで同じ形式のメッセージを送ります。
- `app/src/App.tsx` — `@a2ui/web_core` の `MessageProcessor` と `@a2ui/react` の `A2uiSurface` で描画するチャット画面と、JSON インスペクタ。
- `app/scripts/record-demo.cjs` — Playwright でデモ動画を録画するスクリプト（`npm run dev` を起動した状態で `node scripts/record-demo.cjs <出力先>` を実行）。

使用パッケージ: `@a2ui/react@0.17.0`, `@a2ui/web_core@0.17.0`, `@a2ui/markdown-it`, `material-symbols`
