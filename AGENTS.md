# AGENTS.md

sloqui で作業するエージェント向けの決めごとです。目指す体験は README.md を読んでください。

## 構成

- `server/`：Hono の API サーバー（ポート 15176）。`server/index.ts` が起動を受け持つ
- `src/`：React + Vite の画面（ポート 15175、`/api` は 15176 へ転送）
- `data/`：保存先の JSON ファイル（最後に開いたフォルダ・ファイルごとに選んだセッション）。git 管理外
- `data/orphan-cwd/`：セッションを動かしていたフォルダ（cwd）が消えていたときに、代わりに CLI を動かすフォルダ。要るときにサーバーが作る
- ポートはほかのツール（gh-chillbox・reloqui など）と重ならないように 15xxx から選んでいる。3000 番台は使わない

### ディレクトリの分け方

`src/` と `server/` は、機能の単位でフォルダを分ける。ファイルを直下にフラットに置かない。

- `src/viewer/`：画面の骨組み（一覧と iframe の表示）
- `src/folder/`：開くフォルダの入力と補完
- `src/search/`：path とキーワードの検索
- `src/markdown/`：md を HTML にする
- `src/slides/`：md を Marp のスライドにする
- `src/prompt/`：表示した場所を元の行に戻し、コメントからエージェントへのプロンプトを作る
- `src/slopper/`：ファイルを書いたセッション（Slopper）を選ぶ
- `src/dump/`：過去のセッションを選び、slop dump を書いてもらう
- `src/settings/`：設定のページ（`/config`）。slop dump で CLI に足す環境変数を決める
- `server/slopper/`：Claude Code（`~/.claude/projects`）・Codex（`~/.codex/sessions`）の記録から、ファイルを書いたセッションを探す。rg が要る
- `server/dump/`：過去のセッションに引き継ぎの文書（slop dump）を書いてもらい、保存する（指示文・ファイル名・保存）
- `server/folder/`：フォルダの補完と読み込み
- `server/store/`：`data/` への保存

## コマンド

```sh
pnpm dev        # 画面と API を起動（API はファイル変更で再起動する）
pnpm test       # vitest
pnpm lint       # biome check
pnpm exec tsc -p tsconfig.json
pnpm build
```

依存の追加（`pnpm add`）は人間が行う。必要になったらコマンドを提示して頼む。

## 進め方

- TDD で進める。Red は「モジュールがない」ではなく、空のスタブを置いて**期待値の不一致**で失敗させてから実装する
- テストのコメントは日本語で、何を検証しているかを書く
- 構造的変更（振る舞いを変えない整理）と振る舞いの変更は、別のコミットにする。構造的変更を先にする
- コミットメッセージは `構造的変更：〜` または `振る舞いの変更：〜` で始める。Claude / Anthropic などの文言や Co-Authored-By は入れない
- `main` で作業する。push は人間が指示したときだけ
- 完了の報告では、unit test・lint・型チェック・build・実際に動かした確認のどれをしたかを分けて書く。動かしていないものは「未確認」と書く

## 設計の約束

### View：AI の出力を読める形にする

- AI の出力は外から来た文章として扱う。Markdown は HTML にしてから消毒して表示し、リンクは新しいタブで開く
- 整理や構造化をしても、元の出力は変えずに残す。表示のどこが元のどこに当たるかを追えるようにする

### Dialogue：任意の箇所から対話する

- 質問やコメントは、元の情報の箇所（行・文章・見出しなど）に紐づけて残す
- 論点ごとにスレッドを分け、どの箇所の話かを失わないようにする

### Slopper：ドキュメントを書いたセッションと話す

- ドキュメントを書いた Claude Code・Codex のセッションを Slopper と呼ぶ。`server/slopper/` の `ClaudeSlopper`・`CodexSlopper` が `ask(session, prompt)` を持つ
- 最初は元のセッションを fork して話し、元の作業セッションには書き込まない。2 回目からは fork した先で続ける
- 答えるだけにしてもらう。Claude Code は読み取りの道具（Read・Grep・Glob）と WebSearch だけを渡し、Codex は読み取り専用の sandbox で動かす
- slop dump のときだけ、Claude Code に dump 先の 1 ファイルへの Write を許す（`--permission-mode dontAsk` で、ほかの操作は聞かずに断る）。返事はユーザーのフックで短くされることがあるので、本文はファイルで受け取る
- 指示文は stdin で渡し、シェルは通さない。5 分でタイムアウトさせる
- どのセッション・cwd で動かすかは画面から受け取らず、サーバーが記録から見つけた候補の中から取る
- slop dump で、セッションの cwd が消えていたら CLI を動かさず、画面で確かめてもらってから `data/orphan-cwd/` で動かす。続きの会話もそこで動かせるよう、保存する cwd もそのフォルダにする

### Prompt：対話をエージェントへの指示にする

- プロンプトは、対話で人間が出した判断や方針から作る。AI が補った内容とは分けて見えるようにする
- 作ったプロンプトは自動でエージェントに渡さない。人間が確認して渡す
