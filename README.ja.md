<p align="center">
  <img src="assets/social-preview.png" alt="skill-crate — セキュリティ監査・トークン予算・Eval付きの厳選実務スキル集" width="100%" />
</p>

<h1 align="center">skill-crate</h1>

<p align="center">
  <strong>Claude Code・OpenAI Codex・Antigravity・Cursor 横断の「反AIスロップ」厳選エンジニアリングスキル12本 ＋ ゼロ依存 CLI インストーラ・セキュリティリンター・決定論的 Eval ハーネス・MCP サーバー。</strong>
</p>

<p align="center">
  <a href="README.md">English README</a> ·
  <a href="#クイックスタート">クイックスタート</a> ·
  <a href="#収録された厳選12スキル">12スキル一覧</a> ·
  <a href="#5分でスキルをpr投稿する">スキルPR投稿</a> ·
  <a href="#mcpサーバー">MCPサーバー</a>
</p>

---

## 解決する課題

世の中の多くのスキル集は数百本の未検証 Markdown を詰め込んだだけで、以下の3つの問題を抱えています。
1. **コンテキスト浪費とAIスロップ**：冗長な長文プロンプトでトークンを圧迫し指示追従率を下げる
2. **サプライチェーンリスク**：ステルス Unicode Tags (`U+E0000+`) や HTML コメント隠し指示、`curl | bash`、秘密鍵混入のチェックがない
3. **発火の曖昧さと単一ツール固定**：説明文が曖昧で無関係なタスクに誤発火し、特定エージェントでしか使えない

`skill-crate` は、**平均 557 本文トークン・セキュリティ監査 100% パス・クロススキル発火 F1 = 100.0%** を自動検証した 12 本の実務スキルと、手元のスキル監査にも使えるゼロ依存 CLI / MCP を提供します。

<p align="center">
  <img src="assets/crate-scorecard.svg" alt="skill-crate 評価スコアカード" width="100%" />
</p>

---

## クイックスタート

```bash
# 収録された12スキルをトークン数付きで一覧表示
npx skill-crate list

# オフライン BM25 検索
npx skill-crate search "zero downtime migration"

# 任意のスキルやパックを各エージェントへ 1 コマンド導入（SHA-256 ロックファイル管理付き）
npx skill-crate add pr-forensics migration-guard --to claude
npx skill-crate add pack:core --to codex
npx skill-crate add all --to all

# 導入済みスキルの改ざん・欠損チェック
npx skill-crate status

# 外部スキルのセキュリティ＆品質リント（完全オフライン）
npx skill-crate lint ./path/to/SKILL.md --strict

# 外部CDNゼロのインタラクティブ HTML スキルカタログを出力
npx skill-crate eval --html crate-catalog.html
```

---

## 収録された厳選12スキル

| スキルID | カテゴリ | パック | 本文トークン | 発火F1 | 用途 |
| :--- | :--- | :--- | ---: | :---: | :--- |
| `pr-forensics` | `review` | `pack:core` | 537 | 100% | 影響範囲・リスク順の PR レビュー（破壊的API・テスト欠落・握り潰し検知） |
| `tdd-vertical-slice` | `testing` | `pack:core` | 514 | 100% | 過剰設計を避けた Red-Green-Refactor 縦切り TDD |
| `bug-bisect` | `testing` | `pack:core` | 530 | 100% | 最小再現テスト → `git bisect` 原因特定 → 回帰テスト固定 |
| `release-notes-pro` | `ops` | `pack:core` | 581 | 100% | 実コミット根拠のみの SemVer リリースノート＆移行手順生成 |
| `flaky-hunter` | `testing` | `pack:quality` | 573 | 100% | 共有状態・タイマー・非同期競合による Flaky テストの根本駆除 |
| `api-contract-check` | `architecture` | `pack:quality` | 539 | 100% | REST / OpenAPI / GraphQL / SDK の後方互換性・破壊的変更監査 |
| `perf-bottleneck` | `architecture` | `pack:quality` | 600 | 100% | 計測ファーストの CPU / メモリ / N+1 ボトルネック解消（前後p50/p95必須） |
| `zero-slop-ui` | `frontend` | `pack:quality` | 596 | 100% | テンプレ量産UIを避けた意図的デザイン・WCAGアクセシビリティ監査 |
| `sql-query-tuning` | `database` | `pack:quality` | 581 | 100% | `EXPLAIN ANALYZE` 起点のSQL最適化・複合インデックス・キーセットページング |
| `migration-guard` | `database` | `pack:ops` | 546 | 100% | Expand-and-Contract による無停止DBマイグレーション＆ロック回避 |
| `dep-upgrade-safe` | `ops` | `pack:ops` | 545 | 100% | 段階的メジャー依存アップデート・破壊変更調査・ロックファイル検証 |
| `incident-postmortem` | `ops` | `pack:ops` | 547 | 100% | 非難なしの SRE ポストモーテム（UTC時系列・影響定量・再発防止アクション） |

---

## 5分でスキルをPR投稿する

新しい実務スキル（Docker / Kubernetes / Rust / Go / Terraform / GraphQL 等）の PR を歓迎しています。

```bash
git clone https://github.com/amu815/skill-crate.git
cd skill-crate
npm install && npm run build

# 1. SKILL.md / meta.json / eval.json の雛形を1コマンド生成
node dist/cli.js new your-skill-name

# 2. 内容を書いてローカルで型・テスト・リント・Evalを一括検証
npm run typecheck && npm test && npm run validate-registry
```

---

## MCPサーバー

`.mcp.json`（Claude Code / Cursor / Antigravity）または `~/.codex/config.toml` に `skill-crate mcp` を追加すると、`crate_search` / `crate_get_skill` / `crate_lint_skill` / `crate_eval_summary` をオンデマンドで呼び出せます。

## 関連ゼロ依存ツール（5部作）

- **[`ctx-xray`](https://github.com/amu815/ctx-xray)** — 開始前：設定・トークン税・ステルスUnicode注入をX線診断
- **[`mcp-sieve`](https://github.com/amu815/mcp-sieve)** — 実行中：遅延ロード MCP ゲートウェイでスキーマ消費を最大99%削減
- **[`agent-baton`](https://github.com/amu815/agent-baton)** — 切替時：エージェント間のセッション引き継ぎ＆Dead-End保持
- **[`diff-radar`](https://github.com/amu815/diff-radar)** — マージ前：巨大diff / AI生成PRをリスク順でローカル高速レビュー
- **`skill-crate`** — セキュリティ監査・Eval検証済みの厳選実務 `SKILL.md` ライブラリ＆CLI

## ライセンス

MIT License © [amu815](https://github.com/amu815)
