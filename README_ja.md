# 🥷 Agent Resources Ninja

<p align="center">
  <strong>AI コーディングアシスタント用 Agent Resources の検索・インストール・管理</strong>
</p>

> Agent Resources Ninja は、スキル、エージェント、プロンプト、インストラクション、フックなどの AI コーディング用リソースを管理する新しい VS Code 拡張機能です。

**Workspace Resources** でプロジェクト内リソースを、**ユーザー / グローバル リソース** でユーザー領域と共有ルートを、**Remote Resources** で同梱・GitHub ソースを扱えます。インストール先は明示選択でき、MCP config は任意マージ前に staging / review 用ディレクトリへコピーされ、VS Code / Copilot の組み込みリソースは読み取り専用として扱います。

生成リソース出力は既定で ref-first です。always-loaded file では **Use Ref Output** を on のまま使い、詳細一覧は `.github/skills/README.md` のようなネイティブ README インデックスへ逃がし、現在のスコープの生成出力を見たいときはビュー ツールバーの出力アクションを使います。

> **ライセンス注意**: 本拡張機能は CC BY-NC-SA 4.0 で配布されています。非商用利用は可能ですが、商用利用には許諾が必要です。詳細は [LICENSE](LICENSE) を確認してください。

[![Status](https://badgen.net/badge/Status/Stable/green)](https://marketplace.visualstudio.com/items?itemName=yamapan.agent-resources-ninja)
[![VS Marketplace](https://badgen.net/vs-marketplace/v/yamapan.agent-resources-ninja)](https://marketplace.visualstudio.com/items?itemName=yamapan.agent-resources-ninja)
[![Installs](https://badgen.net/vs-marketplace/i/yamapan.agent-resources-ninja)](https://marketplace.visualstudio.com/items?itemName=yamapan.agent-resources-ninja)
[![License](https://badgen.net/badge/License/CC%20BY-NC-SA%204.0/gray)](LICENSE)
[![GitHub](https://badgen.net/badge/GitHub/Source/black)](https://github.com/aktsmm/vscode-agent-resources-ninja)
[![Stars](https://badgen.net/github/stars/aktsmm/vscode-agent-resources-ninja)](https://github.com/aktsmm/vscode-agent-resources-ninja)

<p align="center">
  <b>GitHub Copilot • Claude Code • Cursor • Windsurf • Cline</b>
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#installation">Installation</a> •
  <a href="#usage">Usage</a> •
  <a href="#copilot-chat">Copilot Chat</a> •
  <a href="#settings">Settings</a> •
  <a href="#development">Development</a>
</p>

## 🥷 Features

### 🧭 リソース管理

- Activity Bar から **Workspace Resources**、**ユーザー / グローバル リソース**、**Remote Resources** を参照
- skills、agents、prompts、instructions、hooks、MCP config、plugin manifest、Cursor rule など複数のリソース種別を管理
- リモートリソースを source 別または Resource Type 別に参照
- Remote Resources はどちらのレイアウトでも source 単位の更新を実行可能
- VS Code User Data と選択中の Global Resource Home 配下の user/global リソースを確認
- インストール済み VS Code 拡張に同梱された chat agent や prompt などの読み取り専用リソースを確認
- インストール先を Workspace、User Profile、Global Resource Home、Custom から明示選択

### 📁 ローカルリソース管理

- ワークスペース内の skills、agents、prompts、instructions、hooks、MCP config、plugin manifest、Cursor rule リソースを自動検出
- 検出した workspace skills を生成される instruction index へ自動同期（`resourceNinja.includeLocalResources` 設定で制御）
- ローカル workspace skills の手動登録/解除コマンド
- テンプレートから skills、agents、prompts、instructions、hooks、MCP config リソースを新規作成
- Create Resource と Settings はすべてのリソースビューから利用できます。resource output の open/update は Workspace Resources と ユーザー / グローバル リソース の両方から利用できます。
- Create Resource は install/scan と同じ Workspace、User Profile、Global Resource Home の設定済みルートを使うため、プレビューされた保存先と実際の作成先が一致します。

### 🔍 リソース検索・発見

- リソースをキーワード検索（ローカル＆GitHub）
- QuickPick 検索結果を resource kind（skills、agents、instructions、prompts、hooks、MCP config、plugins、Cursor rules）で絞り込み
- **バンドル** は curated な選択式のまとまりです。プラグインをまるごとインストールしたい場合は **プラグイン** の行を使います。**プラグイン中身を選択** はインデックス済みの plugin 中身だけをまとめて表示し、プラグイン本体を入れずに子リソースを選んでインストールできます。子リソースは各 resource kind にも表示され、行の詳細で plugin 由来が分かります。Installed 側の view では plugin 由来リソースを **プラグイン由来** にまとめて表示します。
- 公式の plugin 配布 source は、upstream の manifest が `plugins/<name>/` 配下ではなく repository root や marketplace 向け top-level layout に置かれていても、plugin package 行と child resource 行の両方を表示できます。
- Remote Resources の行では agents、hooks、MCP config、plugins、Cursor rules などすべての resource kind でインストール済み状態を文字と色で表示します。
- MCP config の行は、確認用コピーなのか `.vscode/mcp.json` へマージ済みなのかを staged / merged 状態として詳細と tooltip に表示します。
- Hook の行は configured / not configured、設定ソース、イベント、script path 警告などの静的診断を表示します。Agent Resources Ninja は hook を実行しません。
- **複数キーワード検索** - 名前・パス・説明の関連度でスコアリング
- **並列フェッチ** - 50 件同時取得で高速化
- **フォールバック検索** - 結果 0 件時にキーワードを減らして自動リトライ
- 説明文・カテゴリタグ付きの検索結果
- スター数・組織バッジ表示
- 検索結果から直接インストール/プレビュー/お気に入り
- **インストール済みリソースを検索** - ワークスペースと User / Global のビューの検索ボタンから、名前・説明・ソースで探し、種別と場所を確認して開くかプレビューできます

### 📦 インストール・管理

- ワンクリックの default install は skill だけでなく agents、instructions、prompts、hooks、MCP config、plugin manifest、Cursor rules を含むすべての resource kind に適用されます。クリック / ダブルクリックインストールは **Default Install Target** を使い、コンテキストメニューの **Install Resource** は毎回インストール先を選択でき、Custom も選べます。
- **User Profile** と **Global Resource Home** が同じ保存先になるリソース種別では、既定のインストール時に実際の Global Resource Home への導入を通知します。異なる種別を含むセットではコピー前の確認文に保存先の違いを示します。
- **Remote Resources** では、未インストール行のダブルクリックはインストール、インストール済みの行は開く（またはプレビュー）です。再インストールは行のボタンから行い、local-only 行には remote install/reinstall action を出しません。
- インストール済みの参照メモは Browse で **Global Home** と表示します。再インストール前にローカル変更の置換を確認し、保存先が曖昧または古い場合は中止します。ワークスペースを開いている必要があります。
- 再インストールでは、記録済み source metadata（`remotePath`、plugin sidecar の項目、`.skill-meta.json` に保持済みの coexistence フラグ）を維持し、name だけの曖昧一致に落とさず同じ upstream resource へ再接続します。
- 編集した、または確認できない既存のものがある場所へインストールするときは、先に確認します。既定は残すほうです。
- MCP config リソースのクリック / ダブルクリックインストールは Workspace MCP Directory へレビュー用にコピーするのみで、`.vscode/mcp.json` は変更しません。互換 server を `.vscode/mcp.json` にマージしたい場合は、コンテキストメニューの **Install Resource** を使って merge オプションを選択してください。既存 server key の上書きは必ず確認します。
- `.vscode/mcp.json` にマージ済みの MCP config をアンインストールすると、対応する server entry も削除するか確認する明示モーダルを表示し、削除前に backup を作成します。
- インストール済み MCP config は、確認用コピーだけの状態か `.vscode/mcp.json` に反映済みかを行の詳細とツールチップで確認できます。
- インストール済み hook は、推奨設定が root `hooks.json` に入っているかと参照スクリプトの欠落を表示します。この診断は静的チェックのみで、hook 実行ではありません。
- Plugin manifest リソースは `.github/plugins/<plugin>` または Global Resource Home の `plugins/<plugin>` へ managed copy としてインストールします。plugin に含まれる hooks、実行可能ファイル、MCP config は確認用にコピーされ、自動実行や自動有効化はしません。
- resource 変更時に instruction file 内の生成 instruction block を自動更新（AGENTS.md / copilot-instructions.md / CLAUDE.md）
- **テーブル形式** - 「When to Use」列付きの表形式で skill entry を生成
- **「When to Use」自動抽出** - SKILL.md の `## When to Use` セクションから自動取得
- **説明を編集** - インストール済み skill の instruction file 向け説明を右クリックでカスタマイズ
- 対象ビューから workspace / user / global リソースをアンインストール
- **ワークスペース skill の一括再インストール** - インストール済み skill をソースメタデータから一括再インストール。インデックス項目が見つからない場合は、可能なら該当 source だけを更新し、source を特定できない場合だけ全体更新へフォールバックします。一括再インストール（すべて・選択・ワークスペースのグループ・ユーザー／グローバルのグループ）は、すぐに中止できる進捗を表示し、確認を挟まずにインデックスを更新し、通知の回答を待ちません。削除する前にローカルの編集を確認し（`__pycache__`・`*.pyc`・`.DS_Store` などは無視）、上書きするか、そのリソースを除くかを尋ねます。GitHub に接続できない、またはレート制限中の場合は、原因を示して中止し、何も変更しません。一括操作は同時に 1 つだけです。一括失敗時は **再試行** と、件数と既知の失敗種別だけを含む「バグ報告」の下書きを出します。投稿前に内容を確認してください。
- **リソースグループの更新** - ワークスペースと User / Global の Skills・Agents・Prompts・Instructions・Cursor ルールのグループにある ↻ は、配布元を確認して変わったものだけを更新します。編集したものと、版の記録なしでインストールしたものは先に確認し、配布元と同じものは版の記録だけ残します。スキルは新しい版を検証してから入れ替え、1 ファイルの種類は控えを取ってから書き込み、上書きした編集は控えに残します。グループの右クリックから **変わった分だけ更新** と **すべて再インストール** を選べます。hook・MCP・プラグインのグループは、全件を入れ直すことを示してから再インストールします。詳細は [docs/changed-only-updates.md](docs/changed-only-updates.md) を参照してください
- **変更分のスキルを更新** - インストール時に配布元の revision を記録します。約 2 週間ごとに、Workspace で拡張機能が有効化されたとき、**ローカル Workspace** のスキルの配布元の変更を（読み取りのみで）確認して通知します。**ワークスペース skill の更新を確認**（または「ワークスペースのスキルを一括再インストール」→ **変更分だけ更新**）ですぐ確認できます。**まとめて更新** はローカル編集のない変更分をまとめて更新し、**詳細** では差分を見ながら 1 件ずつ更新できます（保存済みのローカル編集の上書きは確認します）。1 ファイル 100 MiB までのファイルに対応し（大きいファイルにはテキスト差分がありません）、スキルの中に別途インストールした子スキルは、そのまま引き継ぎます。通知を閉じても何も変更しません。新版を先に検証し、失敗したら旧版を復元します。共有先・同期先・ネットワーク・リンク経由の場所は更新せず、別アプリの同時保存は完全には検出できません。再インストールは修復用として残ります。詳細は [docs/changed-only-updates.md](docs/changed-only-updates.md) を参照してください
- **1 件の再インストールは現在のコピーを残したまま** - 1 件の再インストールは、先に現在のコピーを削除しません。スキル（ワークスペースもユーザー／グローバルも）は検証用フォルダーへ取得・検証し、差分を表示して、確認後に入れ替えます（失敗時は元のコピーを復元するか、バックアップを残します）。エージェント・プロンプト・Instructions・Cursor ルール・MCP 設定・単一の hook 設定ファイルは、先に保存し、ダウンロードに成功してから置き換え、失敗したら書き戻します（`.vscode/mcp.json` は変更しません）。hook のフォルダとプラグインは、理由を示して何も変更せずに中止します。**まとめて再インストール**・グループ・複数選択の修復操作は、ごみ箱へ移してから入れ直しますが、先にコピーを控え、取得に失敗したり一部しか取れなかったりした場合は元のコピーを戻します。中に別途インストールした子スキルは残ります。詳細は [docs/changed-only-updates.md](docs/changed-only-updates.md) を参照してください
- **中断した更新** - スキルのフォルダを移した状態で VS Code が終了した場合、次の起動で元のコピーに戻します。それ以外の中断は **Agent Resources Ninja: 中断した更新を確認** に残ります。退避コピーがある記録は退避先を開きます。必要なファイルを戻して backup フォルダーを削除すると、記録を解除できます。解除してもファイルは変更しません
- **User / Global 側の再インストール** - ユーザー / グローバル リソース view でも、リモート由来のスキル（検証してから入れ替え）・エージェント・プロンプト・Instructions・Cursor ルール・MCP 設定・単一の hook 設定ファイルの個別行（1 ファイルの種類はその場で置き換え、失敗時は復元）と、種別グループ・プラグイングループ単位の再インストールを行えます。インストール済みリソースのスキャンと更新には、ワークスペースフォルダーを開いている必要があります。
- **標準 skill フォルダーの自動検出** - 設定されていない `.github/skills`・`.agents/skills`・`.claude/skills` に `SKILL.md` があれば、インストール済みスキルに表示し、インストール先の選択にも出します。表示と明示的なインストール先だけで、生成されるスキル一覧・`.gitignore` の管理・メタデータ・更新・再インストールには含めません。リンク経由のフォルダーは検出しません。`resourceNinja.autoDetectWorkspaceSkillRoots` で止められます。
- **スキル内のスキル** - SKILL.md を持つフォルダーの中にさらに SKILL.md を持つフォルダー（例: `deploy-model/capacity`）がある場合、Workspace と ユーザー / グローバル の view では親スキルの子として表示します。内包スキルは未登録として数えず、生成するスキル一覧にも載せません（一覧の単位は親スキルです）。絞り込みで親が非表示になった場合、子は最上位に表示されます
- **インストール通知** - NEW バッジ、ステータスバー表示、ツリービューで自動選択
- **フォルダを開く** - インストール済みリソースのフォルダにクイックアクセス
- **インデックス整合性チェック** - 未登録リソースを自動検出し、upstream repository が分かる場合は該当 source のインデックス更新を提案。source 不明時のみ全体更新へフォールバック

### 🔧 マルチツール対応

- ワークスペース内の AI ツールを**自動検出**（Cursor, Windsurf, Cline, Claude Code, GitHub Copilot）
- 検出されたツールに基づいて出力形式を自動選択
- 設定で手動オーバーライド可能
- 対応出力形式:
  - Markdown（AGENTS.md, CLAUDE.md, copilot-instructions.md）
  - Cursor Rules（.cursor/rules/）
  - Windsurf Rules（.windsurfrules）
  - Cline Rules（.clinerules）

### 💬 GitHub Copilot Chat 連携

- `@resources` コマンドでチャットから直接操作
- `/search`, `/install`, `/list`, `/recommend`
- プロジェクトに基づくリソース推奨

### 🤖 MCP ツール連携

- **Agent Mode** で自動的にツールとして利用可能
- **10 ツール**: `#searchResources`, `#installResource`, `#uninstallResource`, `#listResources`, `#recommendResources`, `#updateResourceIndex`, `#webSearchResources`, `#addResourceSource`, `#removeResourceSource`, `#localizeResource`
- 信頼度バッジ（Official / Curated / Community）
- skill のインストール時に必要に応じてリソース出力を自動更新

### 🌐 多言語・UI

- 日本語 / 英語 UI（自動検出 + 手動切替）
- Webview でリソースプレビュー
- お気に入り機能

## 🎬 Demo

![Demo](https://raw.githubusercontent.com/aktsmm/vscode-agent-resources-ninja/master/docs/screenshots/demo.gif)

## 📥 Installation

### VS Code Marketplace

```
ext install yamapan.agent-resources-ninja
```

または VS Code の拡張機能（`Ctrl+Shift+X`）で **"Agent Resources Ninja"** を検索

### 手動インストール

1. [Releases](https://github.com/aktsmm/vscode-agent-resources-ninja/releases) から `.vsix` をダウンロード
2. VS Code で `Ctrl+Shift+P` → `Extensions: Install from VSIX...`
3. ダウンロードした `.vsix` を選択

## 🧩 連携拡張

- [Agent Skills Ninja](https://marketplace.visualstudio.com/items?itemName=yamapan.agent-skill-ninja) は、skill 専用ワークフローに寄せたいときの連携拡張です。Resources 側の広いリソースモデルと併用できます。
- GitHub: https://github.com/aktsmm/vscode-agent-skill-ninja
- 両方を `coexistenceMode = auto` で使う場合、共有 `agent-ninja` block の owner は Agent Resources Ninja になり、Agent Skills Ninja はそこへ追従します。

## 📚 Included Resource Sources

プリセットインデックスには、公式・キュレーション・コミュニティの各ソースから skills、agents、prompts、instructions、hooks、MCP config、plugin manifest、Cursor rule リソースが初期状態で含まれます。

| Source                                                                                                                        | Type      | 説明                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------------------- |
| [anthropics/skills](https://github.com/anthropics/skills)                                                                     | Official  | Anthropic 公式 Claude Skills                                               |
| [openai/skills](https://github.com/openai/skills)                                                                             | Official  | OpenAI 公式 Codex Skills (1.7k+)                                           |
| [github/awesome-copilot](https://github.com/github/awesome-copilot)                                                           | Official  | plugin から公開された skills / agents を含む GitHub 公式 Copilot リソース  |
| [github/copilot-plugins](https://github.com/github/copilot-plugins)                                                           | Official  | GitHub公式plugin marketplaceと、このrepository内に実体があるpluginリソース |
| [cursor/plugins](https://github.com/cursor/plugins)                                                                           | Official  | Cursor 公式 plugin manifest、skills、agents、rules                         |
| [MicrosoftDocs/Agent-Skills](https://github.com/MicrosoftDocs/Agent-Skills)                                                   | Official  | Microsoft 公式 Azure Agent Skills                                          |
| [microsoft/azure-skills](https://github.com/microsoft/azure-skills)                                                           | Official  | Microsoft Azure 公式 skills と MCP config リソース                         |
| [awslabs/agent-plugins](https://github.com/awslabs/agent-plugins)                                                             | Official  | AWS Labs の Agent Plugins skills                                           |
| [elastic/agent-skills](https://github.com/elastic/agent-skills)                                                               | Official  | Elastic 公式 Agent Skills                                                  |
| [google-gemini/gemini-cli](https://github.com/google-gemini/gemini-cli)                                                       | Official  | Gemini CLI 公式 skills                                                     |
| [google/skills](https://github.com/google/skills)                                                                             | Official  | Google Cloud / Google プロダクト向けの Google 公式 Agent Skills            |
| [cline/cline](https://github.com/cline/cline)                                                                                 | Official  | Cline リポジトリの skills                                                  |
| [ComposioHQ/awesome-claude-skills](https://github.com/ComposioHQ/awesome-claude-skills)                                       | Curated   | Claude Skills キュレーションリスト                                         |
| [Code-and-Sorts/awesome-copilot-agents](https://github.com/Code-and-Sorts/awesome-copilot-agents)                             | Curated   | Copilot agents、instructions、prompts、skills                              |
| [obra/superpowers](https://github.com/obra/superpowers)                                                                       | Community | Superpowers plugin manifest と plugin 由来 skills                          |
| [glittercowboy/taches-cc-resources](https://github.com/glittercowboy/taches-cc-resources)                                     | Community | Claude Code resources と skills                                            |
| [Yeachan-Heo/oh-my-codex](https://github.com/Yeachan-Heo/oh-my-codex)                                                         | Community | Codex workflow plugin metadata、skills、prompts、hooks、OMX guidance       |
| [muratcankoylan/Agent-Skills-for-Context-Engineering](https://github.com/muratcankoylan/Agent-Skills-for-Context-Engineering) | Community | Context Engineering スキル (5k+)                                           |
| [danielmiessler/LifeOS](https://github.com/danielmiessler/LifeOS)                                                             | Community | LifeOS skills - PAI successor                                              |
| [EveryInc/compound-engineering-plugin](https://github.com/EveryInc/compound-engineering-plugin)                               | Community | Compound Engineering (3.5k+)                                               |
| [Wirasm/prp](https://github.com/Wirasm/prp)                                                                                   | Community | PRP (Prompt Recipe Patterns)                                               |
| [qdhenry/Claude-Command-Suite](https://github.com/qdhenry/Claude-Command-Suite)                                               | Community | Claude コマンド・スキル集                                                  |

Azure は canonical な `microsoft/azure-skills` source から Azure Skills Plugin 配布物と Azure MCP config を index します。Azure Skills bundle は選択式で、skills をまとめて入れられます。MCP config は確認用にコピーするか、`.vscode/mcp.json` へ明示的にマージするかを選べます。

Cursor 公式 plugins と Superpowers は、plugin manifest リソースとしても、plugin 内の skills、agents、rules、hooks、MCP config などの個別リソースとしても index します。plugin リソースのインストールは確認用の managed copy を作成するだけで、plugin hooks の実行や MCP config のマージは別途明示操作がない限り行いません。

複数 source が同じ resource name を提供する場合、検索結果には読みやすい source 名を表示し、重複候補には source/path の詳細を追加します。関連度が同じ場合は、embedded plugin path より distribution-ready な top-level path を先に表示します。

`mcp.json` や `.mcp.json` のような汎用 MCP config ファイル名は、別 source の MCP config を上書きしないよう `microsoft-azure-skills-mcp.json` のように source prefix 付きでインストールします。MCP ファイルはいったんコピーされ、`.vscode/mcp.json` へのマージは backup と上書き確認つきの明示選択です。

> `Update Index` コマンドで、これらのソースから最新のリソースとメタデータを再取得できます
> 公式プロダクト/プラグインリポジトリは path filter で配布向けの場所と選択した plugin manifest だけを対象にし、サンプルやテスト用 skill は同梱プリセットに含めません。
> `github/awesome-copilot` では、`plugins/` から公開されたリソースも、利用可能な場合は重複する raw plugin path ではなく配布向け top-level resource path から収録します。
>
> `github/copilot-plugins`ではmarketplace manifestと`plugins/`配下に実体があるリソースを収録します。外部repositoryで配布されるmarketplace entryはcatalog metadataとして扱い、偽のローカルresource行は生成しません。
> ディレクトリ型の `SKILL.md` root 配下のファイルは skill 内部の構成要素として扱い、`templates` 配下の補助 prompt / instruction などは Remote Resources に別リソースとして表示しません。

### 🧩 プラグイン形式

plugin manifest は 4 つの形式を判別し、どの形式かを index した manifest に記録します。

| 形式              | Manifest                     | 判別方法                                                                                                                                                                  |
| ----------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent Plugins 1.0 | `plugin.json`                | `$schema` が `https://agent-plugins.org/schemas/1.0.0/plugin.schema.json` と完全一致し、かつ下記のチェックをすべて満たす                                                  |
| Copilot           | `plugin.json`                | それ以外の `plugin.json`。Agent Plugins の `$schema` を持たない場合、将来バージョンなど別の `$schema` の場合、canonical な `$schema` を持つが下記のチェックに違反する場合 |
| Claude            | `.claude-plugin/plugin.json` | plugin root 内のマーカーディレクトリ                                                                                                                                      |
| Legacy OpenPlugin | `.plugin/plugin.json`        | plugin root 内のマーカーディレクトリ                                                                                                                                      |

`$schema` は文字列の完全一致だけで判定します。仕様は plugin 読み込み時に schema を取得することを禁じているため取得は行わず、将来の Agent Plugins schema バージョンを宣言した manifest は一致しないため通常の plugin として記録します。

`agent-plugins` は仕様適合を示すラベルのため、仕様が fatal とするルールを満たすことも条件になります。`name` は小文字英字・数字・ハイフン・ピリオドで 1〜64 文字、先頭と末尾は英数字、`--` と `..` を含まないこと。`version` / `description` / `homepage` / `repository` / `license` は存在する場合は文字列、`keywords` は文字列の配列、`author` は `name` / `email` / `url` だけを持ち各値が文字列のオブジェクトであることが必要です。これ以外は検査しません。未知のトップレベルフィールドと非オブジェクトの `extensions` は仕様どおり無視し、`extensions` の中身は検査せず、`version` が SemVer でない、`license` が SPDX 識別子でない、URL や email の形式が認識できないといった理由だけで拒否することもありません。

schema を宣言していても上記のルールに違反する manifest は通常の plugin として記録します。仕様に準拠したクライアントは plugin 全体を拒否し、その plugin は表示されないためです。この場合は description の先頭に `[Agent Plugins 1.0.0: <理由>]` を付けてリソース一覧のどこからでも理由が見えるようにし、同じ理由を **Agent Resources Ninja** Output Channel にも出力します。

manifest はファイル名で任意の階層から検出するため、`plugins/<name>/plugin.json` 形式は `plugins/<name>` を root とする独立した plugin package として index されます。`.codex-plugin/plugin.json`、`.cursor-plugin/plugin.json`、`gemini-extension.json`、`apm.yml`、`apm.yaml` もクライアント固有の manifest として認識し、それぞれの manifest kind を保ちます。

Agent Plugins 1.0 では構成要素の場所が固定されており、manifest 側から変更できません。plugin ランタイムが skills として読み込むのは `skills/` の直下ディレクトリのうち `SKILL.md` を持つものだけで、それ以上の再帰は行わない、というのが仕様側の要件です。本拡張は plugin ランタイムではなく index / install を行うツールのため、より深い階層で見つかった `SKILL.md` も独立した skill として表示します（公開されている skill リポジトリの多くがこの構成のためです）。MCP サーバーは `mcp.json` で宣言します。Copilot / Claude 形式の plugin は MCP 設定を `.mcp.json` に置くため、こちらも受け付けます。plugin root の `hooks.json` は `hooks/<name>.json` 配置と同様に hook リソースとして扱います。

v1 で可搬なのは skills と MCP サーバーだけです。agents、hooks、slash commands、rules、LSP はクライアント固有と明示されているため、plugin 内にあってもクライアント固有の付随物として扱います。index と確認用コピーの対象にはしますが、自動実行や自動有効化は行いません。

- 仕様: https://agent-plugins.org/specification
- VS Code ドキュメント: https://code.visualstudio.com/docs/agent-customization/agent-plugins

## 🥷 Usage

### サイドバーから操作

1. アクティビティバーの **螺旋手裏剣アイコン** をクリック
2. **Workspace Resources** - インストール済み＆ローカルリソース一覧

- skills、agents、instructions、prompts、hooks、MCP config リソースをリソース種別ごとに分類
- Remote Resources と同じ表示名でインストール済みワークスペースリソースを表示
- 生成される instruction index に登録可能なローカル workspace skills
- VS Code / Copilot の組み込みリソースは **ユーザー / グローバル リソース** に集約し、ワークスペース一覧には重複表示しません
- ツールバーから skills、agents、instructions、prompts、hooks、MCP config リソースを新規作成
- 作成時に Workspace、User Profile、Global Resource Home、カスタムフォルダーを保存先に選択
- 新しくインストールしたリソース（一時的なバッジ）
- ツールバー: リソース出力 / 新規作成 / ビューを更新 / 設定
- リモートからインストールしたリソースは、各行の inline action からリソース単位で再インストール可能
- skill 専用の一括コマンドは、メンテナンス用に Command Palette または overflow action から利用可能
- リソースフォルダを開く（右クリックメニュー）

3. **ユーザー / グローバル リソース** - このPC上のユーザー領域と共有リソースルートを確認

- VS Code User の `prompts`（`.agent.md` を含む）、`instructions`、旧 `agents`
- 選択中の preset（`~/.copilot`, `~/.claude`, `~/.agents`）配下の Global Resource Home リソース。`copilot-instructions.md` などの product-native instruction file、`skills/*/SKILL.md` 配下の skills、`agents/` 配下の agents、`hooks/*.json` の Copilot hook config file、Copilot CLI の `mcp-config.json` も含みます
- marketplace 拡張の `resources/agents`、`resources/skills`、`resources/prompts`、`resources/instructions`、`resources/hooks`、`resources/mcp`、および manifest の `chatAgents` / `chatPromptFiles` から検出した installed extension resources
- VS Code / GitHub Copilot Chat / GitHub Copilot CLI の組み込みリソースは既定で表示し、必要なら表示 toggle で隠せます。Copilot Chat の `assets/prompts` 配下に同梱される `/create-*` prompt skill も由来別グループで表示します
- 組み込みリソースは、VS Code / GitHub Copilot Chat / GitHub Copilot CLI の既知の場所からスキャンする読み取り専用定義です。発見用に表示し、変更対象にはしません。
- installed extension resources も読み取り専用で、確認用に表示します。
- `~/.copilot` 配下の Copilot CLI runtime logs、session state、OAuth cache、restart state は除外するため、CLI home に多数の session file があってもユーザー作成リソースを優先して表示できます。ホーム直下の backup フォルダー（`backup` / `backups` / `backup-*` / `.bak` など）と `workspaces`・`plugin-data` などの状態フォルダーも除外するため、バックアップのコピーが重複して表示されることはありません。
- `showAlternateGlobalHomes` が on のときは、選択外の既知ホーム（`~/.copilot`, `~/.claude`, `~/.agents`, `~/.codex`）も別の読み取り専用グループとして表示します（`skills` / `agents` / `instructions` / `prompts` / `hooks` のみ。`~/.codex` は `skills` のみ）。インストール先になるのは選択中のホームだけです
- 選択中のホームの組み込み以外の User / Global リソースは右クリックで開く、表示、パスコピー、削除が可能。他のホームのリソースは開く、表示、パスコピーのみ可能
- 組み込みリソースと installed extension resources は読み取り専用で、インストール先にはなりません
- workspace `.github` 配下は **Workspace Resources** 側で確認

4. **Remote Resources** - ソースリポジトリ別に Web 上のリソースを閲覧
   - **お気に入り** セクションが最上部に表示

- ツールバーからリポジトリ起点とリソース種別起点のレイアウトを切り替え
- リポジトリ起点ではソース、skills、agents、instructions、prompts、hooks、MCP config リソース、plugins、Cursor rules の順に分類
- リソース種別起点では skills、agents、instructions、prompts、hooks、MCP config リソース、plugins、Cursor rules、ソースの順に分類
- リポジトリセクションは Official → Curated → Community の順に表示
- すべての resource kind でインストール済みを緑アイコンと `Installed` 相当の行詳細で表示
- リストからダブルクリックでインストール。シングルクリック設定時は既定インストール先を使用

### アイコン凡例

| アイコン       | 意味                                               |
| -------------- | -------------------------------------------------- |
| check (緑)     | インストール済みリソース                           |
| circle (黄)    | ローカルリソース（instruction file 未登録）        |
| warning (赤)   | 不完全なリソース（実体を取得できていない）         |
| NEW badge      | 最近インストール（一時的なバッジ）                 |
| star-full (黄) | お気に入りセクション                               |
| verified (青)  | 公式ソース（Anthropic, OpenAI, GitHub, Microsoft） |
| star (黄)      | キュレーション awesome-list                        |
| repo           | コミュニティリポジトリ                             |

### 不完全なリソース

スキルの実体または一部のファイルを取得できなかったインストールは、成功ではなく不完全として扱います。`SKILL.md` を取得できなかった場合は生成テンプレートだけが残ることがあります。一覧に出る場所では `不完全` と表示されます。対象はワークスペースツリー、ユーザー/グローバルリソースツリー、再インストールピッカー、`/list` のチャット応答、言語モデル用ツールが返すワークスペースリソース表で、モデルには内容を信用しないよう伝えます。生成される instruction file と ref カタログでは、同じ理由で説明欄の先頭に `[incomplete]` を付けます。

インストールに失敗したときは **再インストール**、**インデックス更新**（index の path が移動した可能性）、**バグ報告**、**削除** を選べます。この状態が導入される前にインストールした skill も、次回のスキャン時に本文から判定します。

### コマンドパレット

| コマンド                                                                     | 説明                                                                          |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `Agent Resources Ninja: リソースを検索`                                      | リソースを検索してインストール                                                |
| `Agent Resources Ninja: インストール済みリソースを検索`                      | インストール済みリソースを検索して開くかプレビュー                            |
| `Agent Resources Ninja: インデックスを更新`                                  | 全ソースからインデックスを更新                                                |
| `Agent Resources Ninja: GitHub で検索`                                       | GitHub でリソースを検索                                                       |
| `Agent Resources Ninja: ソースリポジトリを追加`                              | 新しいソースリポジトリを追加                                                  |
| `Agent Resources Ninja: ワークスペースリソースを表示`                        | ワークスペースリソースを表示                                                  |
| `Agent Resources Ninja: 新規リソース作成`                                    | ローカルの skill、agent、prompt、instruction、hook、MCP config リソースを作成 |
| `Agent Resources Ninja: 複数のリソースをインストール`                        | リモートのリソースを複数チェックして、まとめてインストール                    |
| `Agent Resources Ninja: リソース出力を再生成`                                | 現在のスコープの生成リソース出力を手動再生成                                  |
| `Agent Resources Ninja: リソース出力を開く...`                               | Command Palette から開く対象の managed scope を選択                           |

view のツールバーと empty state のリンクは現在の view 文脈をそのまま使います。workspace view は workspace 出力を直接開き、ユーザー / グローバル リソース view は configured な global 出力を直接開きます。Command Palette のコマンドだけが明示選択用の QuickPick を出します。

### ツリーの操作

行を対象にする操作は、コマンドパレットではなくビューのメニューと行のアイコンにあります。

| 操作                                                 | 場所                                                   |
| ---------------------------------------------------- | ------------------------------------------------------ |
| アンインストール（`Ctrl` / `Shift` で複数選択）      | インストール済みビューの行のごみ箱アイコンか右クリック |
| 選択してアンインストール                             | インストール済みビューの `...` メニュー                |
| ワークスペーススキルをすべてアンインストール         | ワークスペースビューの `...` メニュー（常に確認）      |
| ワークスペーススキルの再インストール（選択）         | ワークスペースビューの `...` メニュー                  |
| リソースファイル / フォルダを開く、再インストール    | インストール済みビューの行のアイコン                   |
| ローカルスキルのインストラクションファイル登録・解除 | ワークスペースビューのローカルスキルの行               |
| ソースリポジトリを削除                               | リモートリソースのソースの行                           |

アンインストールしたリソースはごみ箱へ移動します。`resourceNinja.uninstallConfirmation` が `auto` のときは、入れ直して元に戻せない場合（編集あり、配布元にない、確認できない）だけ確認し、通知に **再インストール** を出します。

### クイックスタート

```
1. Ctrl+Shift+P → "Agent Resources Ninja: リソースを検索"
2. キーワードを入力（例: "pdf", "azure", "git"）
3. リソースを選択 → アクションを選択（リソースをインストール / リソースをプレビュー / お気に入りを切り替え / GitHub で開く）
4. コンテキストメニューではインストール先を選択。ダブルクリックでは既定インストール先へインストール
5. 完了！skill のインストールは、対応する生成済み instruction index を自動更新できます
```

### インストール先

| Target               | 主な用途                                    | 配置先                                                                                                                                    |
| -------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace            | プロジェクト固有のリソース                  | 設定された workspace directories。既定は `.github/skills`, `.github/agents`, `.github/instructions`, `.github/prompts`, `.github/hooks`   |
| User Profile         | VS Code ユーザー設定と共有 skills/hooks     | agents/prompts は既定で VS Code User `prompts`、instructions は VS Code User `instructions`; skills/hooks は選択中の Global Resource Home |
| Global Resource Home | Copilot CLI、Claude、agent 系の共有リソース | 選択中の preset（`~/.copilot`, `~/.claude`, `~/.agents`）または override。リソース種別ごとのサブフォルダーに配置                          |
| Custom               | 任意配置                                    | 選択したフォルダー                                                                                                                        |

インストール先選択では、選択中のリソース種別に応じた保存先プレビューが表示されます。VS Code / Copilot の組み込みリソースはスキャン表示専用で、インストール先にはなりません。

`plugin` リソースはパッケージ一式としてインストールされます。Workspace は `.github/plugins/<name>/`、User Profile と Global Resource Home は `<Global Resource Home>/plugins/<name>/`、Custom は `<選択したフォルダー>/<name>/` に配置します。

### 参照メモ（必要なときだけ読む、自動では読み込まない）

参照メモは、タスクで必要になったときだけエージェントが読むファイルで、インストラクションとして自動読み込みさせないものです。リポジトリの作者が明示的に指定し、本文の文章、`.instructions.md` という接尾辞、`syncToGlobal` などの公開用メタデータからは推測しません。

| ソース側の指定 | 結果 |
| --- | --- |
| `.github/references/` 直下の `*.md` | 参照メモ（kind は `reference`、表示は **参照メモ**） |
| `.github/references/references.json` に載せたリポジトリ相対パス。例: `{ "references": [".github/instructions/core/terminal-notes.instructions.md"] }` | インストラクションに見えるパスや接尾辞でも参照メモ |

`references.json` の規則: `references` が配列の JSON オブジェクトで、`.md` で終わるリポジトリ相対の POSIX パスを最大 200 件まで書けます（`..`、絶対パス、バックスラッシュは不可）。不正な項目やスキャンしたツリーにないファイルはログに警告を出して無視し、形式が違うファイルは何も指定しなかったものとして扱います。`references.json` 自体はリソースではありません。`.github/references/` の下位フォルダーのファイルは、列挙しない限り参照メモになりません。通常の `*.instructions.md` はインストラクションのままです。

参照メモのインストール先は Global Resource Home だけで、`<Global Resource Home>/references/<元のファイル名>`（既定は `~/.copilot/references/`）になります。ファイル名は `.instructions.md` の接尾辞も含めてそのまま保ち、取得元は `<ファイル名>.resource-ninja.json` に記録します。Workspace、User Profile、Custom は選択肢に出ず、ワークスペースへのインストールは instructions フォルダーへ振り替えず拒否します。生成されるインストラクションブロックやカタログに参照メモは載りません。保存先にファイルまたは管理情報がある場合、同じソース由来でもインストールでは上書きしません。インストール済みの参照メモは再インストール操作から置換を確認してください。メモの作成後に管理情報の保存が失敗した場合、メモは残り、確認を促すエラーが表示されます。

以前に同じメモをインストラクションとして入れている場合（例: `~/.copilot/instructions/<name>.instructions.md`）、拡張はそのコピーを移動も削除もしません。内容を確認して不要なら自分で削除してください。残すと、そのメモは引き続きインストラクションとして読み込まれます。ローカルだけのメモがエクスポートされることはありません。

### Agent Plugin のインストール

VS Code がローカルの Agent Plugin を読み込むのは `chat.pluginLocations` 設定に登録されたフォルダーだけなので、ファイルをコピーしただけでは読み込まれません。plugin のインストール完了後に、この拡張がフォルダーの登録を提案します。

| 手順 | 内容                                                                                                                       |
| ---- | -------------------------------------------------------------------------------------------------------------------------- |
| 1    | 選択したインストール先に plugin パッケージをコピーします。                                                                 |
| 2    | `chat.pluginLocations` へフォルダーを追加するか確認します。複数の plugin を一括インストールした場合も確認は 1 回だけです。 |
| 3    | キーがマシン固有の絶対パスのため、エントリは**ユーザー設定**へ書き込みます。                                               |
| 4    | この拡張から plugin を削除すると、エントリも取り除きます。                                                                 |

挙動は `resourceNinja.registerPluginLocation` で制御します。`prompt` は毎回確認（既定）、`always` は確認なしで登録、`never` は機能を無効にします。

この拡張の管理外の前提が 2 つあります。

- **VS Code 1.116 以降が必要です。** それ以前のビルドには Agent Plugins 自体がありません。`never` を選んでいない限り、提案をスキップして理由を通知します。
- **`chat.plugins.enabled` が `true` である必要があります。** この拡張が変更することはありません。無効な場合は、表示される通知がその旨を伝えます（確認ダイアログ、`always` の場合は完了通知のみ）。すべて登録済みの場合は何も表示されません。

> [!IMPORTANT]
> フォルダーの登録こそが、VS Code に plugin を読み込ませる操作です。登録済みかつ `chat.plugins.enabled` が有効になると、VS Code は plugin の skills を読み込み、plugin が宣言する MCP サーバーを起動します。しかも plugin の MCP サーバーは個別の信頼確認なしに暗黙的に信頼されます。登録前に plugin の中身を確認してください。コミュニティ由来のものは特に注意が必要です。

確認・取り消しは、ユーザー設定の `chat.pluginLocations` を開いて行います。完了通知のボタンから直接開けます。そこでエントリを削除すれば、ファイルを消さずに読み込みだけ止められます。

GitHub Copilot CLI で使う場合は、代わりに **Copilot CLI にインストール**を選びます。この拡張はリポジトリの `marketplace.json` を読み、選択した plugin に一意に一致する marketplace entry を確認してから、インストール済みの `copilot` 実行ファイルへ正式な手順を委譲します。

1. 同じ marketplace source が未登録の場合だけ `copilot plugin marketplace add OWNER/REPO`。
2. `copilot plugin install PLUGIN@MARKETPLACE`。

現行 CLI help にはリポジトリを直接指定する direct install 形式も残っていますが、その plugin 導線は marketplace 登録へ移行する deprecated path のため、この拡張では使いません。`~/.copilot/installed-plugins` や `config.json` も直接書き換えません。コマンド実行前の modal 確認には marketplace と plugin を表示します。この操作で marketplace を追加した後に plugin install が失敗した場合は、名前とリポジトリがまだ一致する登録だけを削除します。`--force` は使わず、この拡張が追加したと証明できない登録には触れません。plugin の削除は **Agent Resources Ninja: Agent Plugin を Copilot CLI からアンインストール**で CLI へ委譲し、marketplace 登録は残します。

Copilot CLI plugin には skills、agents、hooks、MCP servers、LSP servers が含まれる場合があります。後続セッションで Copilot CLI が読み込む可能性があるため、確認前にリポジトリを確認してください。有効な marketplace entry がないリポジトリは VS Code 向けとしてはインストールできますが、CLI コマンドを推測して実行することはありません。[GitHub Copilot CLI の plugin の検索とインストール](https://docs.github.com/ja/copilot/how-tos/copilot-cli/customize-copilot/plugins-finding-installing)と [Copilot CLI plugin reference](https://docs.github.com/ja/copilot/reference/copilot-cli-reference/cli-plugin-reference)も参照してください。

plugin 検出は `plugin.json`、`.plugin/plugin.json`、`.claude-plugin/plugin.json`、`.codex-plugin/plugin.json`、`.cursor-plugin/plugin.json` に加え、Copilot CLI 形式の `.github/plugin/plugin.json` にも対応します。

インストール先pickerでは、認識したmanifestをすべて同じ「インストール可能」と扱わず、Native installと製品へのHandoffを区別します。

| Host                          | 現在の対応レベル  | 動作                                                                                                                                                                                             |
| ----------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| VS Code / GitHub Copilot Chat | Native            | packageをコピーして`chat.pluginLocations`への登録を提案                                                                                                                                          |
| GitHub Copilot CLI            | Native            | marketplace登録とplugin lifecycleを`copilot`へ委譲                                                                                                                                               |
| Claude Code                   | Native / Handoff  | standalone `claude`があれば公式CLI経由でmarketplace、install、update、enable、disable、uninstallを管理。VS Code拡張だけなら`/plugins` UIを開く                                                   |
| Codex                         | Native / Handoff  | Codex CLIがあれば公式CLI経由でmarketplaceとplugin add/list/removeを管理。Windowsではshell aliasがなくても公式WinGet link/package実体を利用可能。Codex拡張だけならChatGPT Plugins Directoryを開く |
| Cursor                        | Native local copy | Cursor上でのみ表示。Agent Plugin / Cursor Pluginを`~/.cursor/plugins/local/<name>`へコピーし、所有fingerprintが一致する未変更copyだけ削除                                                        |

`resourceNinja.defaultPluginHost`でおすすめと表示順を制御します。`auto`は検出済みで互換性のあるNative hostを最上段にし、`ask`はおすすめを付けません。優先順位を変えるのはUser設定だけで、Workspace値は提案として表示するだけです。Claude CodeとCodexは、それぞれの拡張またはCLIが検出され、選択packageのsourceとmanifest metadataを解決できる場合だけ表示します。

pickerを開く前に、利用可能な各hostの状態を独立して確認します。各行にはhostがversionを返した場合の**インストール済み**、状態を確定できる場合だけ**有効 / 無効**、**未インストール**、または他hostを妨げない**状態不明 / 状態取得失敗**を表示します。おすすめは最上段を維持し、それ以外ではインストール済みの互換hostを未導入hostより上へ置きます。状態取得に失敗したhostは自動でおすすめしません。Claude CodeとCodexの管理commandはhost側のインストール済みIDを起点にし、検証済み`plugin@marketplace` identityが一致するcatalog entryだけを表示します。marketplace entry名とplugin manifest名が異なるaliasにも対応します。

CursorはMicrosoft VS Code上で動くAI拡張ではなく別エディターのため、Microsoft VS CodeではCursor local installを表示しません。

Native host contractはWindows上でClaude Code CLI 2.1.229、Claude Code VS Code拡張2.1.231、Codex CLI 0.146.1、Codex VS Code拡張26.727.40816、Cursor 3.15.19を使って確認しました。Claude/Codex lifecycleは隔離config homeと無害なskill-only marketplaceで検証しています。Cursorでは隔離Extension Hostでこの拡張が`1 passing`となりlocal plugin package pathの配置・cleanupも確認しましたが、Cursor logsにはplugin discovery eventが出ないため、local packageのactivation自体はUI確認が残ります。

WinGetではCodex CLIがインストール済みなのにshellから`codex`を実行できない場合、拡張はPATH、WinGet Links、公式WinGet package実体のどこから検出したかをhost pickerと確認dialogへ表示します。**Codex CLI のトラブルシューティングコマンドをコピー**は`winget install --id OpenAI.Codex -e --source winget --force`をコピーしますが、WinGetによるalias再作成やPATH更新を保証するものではありません。

知っておくとよい点がいくつかあります。

- 既に登録済みかつ有効なフォルダーへ再インストールした場合、確認は出ません。
- この拡張以外でフォルダーを移動・削除すると、エントリが残ります。自動修復はしないので手動で削除してください。
- `chat.pluginLocations` は VS Code 専用です。GitHub Copilot CLI で入れた plugin は別の場所にあり、上記の CLI コマンドで管理します。

### 検索のコツ 💡

| 例                 | 効果                               |
| ------------------ | ---------------------------------- |
| `azure`            | キーワード検索                     |
| `azure devops`     | 複数キーワード、関連度でランキング |
| `username keyword` | 最初の語をユーザー名として検索     |
| `user:anthropics`  | 明示的にユーザー指定               |
| `repo:owner/repo`  | リポジトリ指定                     |

> 結果が 0 件の場合、キーワードを減らして自動リトライします。

## 💬 Copilot Chat

GitHub Copilot Chat から `@resources` でリソース操作が可能です：

```
@resources /search MCP server      # リソース検索
@resources /install github-mcp     # リソースインストール
@resources /list                   # ワークスペースリソース一覧
@resources /recommend              # プロジェクトに基づく推奨
@resources what tools for Python?  # 自然言語で検索
```

### コマンド一覧

| コマンド          | 説明                       |
| ----------------- | -------------------------- |
| `/search <query>` | キーワードでリソース検索   |
| `/install <name>` | リソースをインストール     |
| `/list`           | ワークスペースリソース一覧 |
| `/recommend`      | ワークスペースに基づく推奨 |

> 検索結果にはインストールボタンが付いており、直接インストールできます

## 🤖 MCP Tools (Agent Mode)

GitHub Copilot の **Agent Mode** では、自動的に MCP ツールとして利用されます。

### ツール一覧

| Tool Reference          | 説明                                 |
| ----------------------- | ------------------------------------ |
| `#searchResources`      | キーワードでリソース検索             |
| `#installResource`      | リソースをインストール               |
| `#uninstallResource`    | リソースをアンインストール           |
| `#listResources`        | ワークスペースリソース一覧           |
| `#recommendResources`   | プロジェクトに合った推奨             |
| `#updateResourceIndex`  | リソースインデックスを更新           |
| `#webSearchResources`   | GitHub でリソースを Web 検索         |
| `#addResourceSource`    | 新しいリソースソースを追加           |
| `#removeResourceSource` | リソースソースをインデックスから削除 |
| `#localizeResource`     | リソース説明をローカライズ           |

ツールはリソースを正確な名前で指定します。同じ名前が複数の source やフォルダーにある場合は、名前だけでなく `#searchResources` が表示する `source` と `path`（アンインストールは `#listResources` が表示する `path`）を指定してください。名前が曖昧なとき、または部分一致のときは対象を決めず、候補を表示して何も変更しません。`#installResource` は、置き換えに同意したうえで `overwrite: true` を付けない限り、既存の配置先を変更しません。

### 使用例

```
💬 "Azure 関連のリソースを探して"
  → 自動的に #searchResources が呼び出され、結果を表示

💬 "bicep-mcp リソースをインストールして"
  → #installResource でインストール、instruction file 自動更新

💬 "GitHub で MCP サーバーを検索して"
  → #webSearchResources で GitHub リポジトリを検索

💬 "このプロジェクトにおすすめのリソースは？"
  → #recommendResources でワークスペースを分析して推奨
```

### 特徴

- **信頼度バッジ**: Official / Curated / Community を表示
- **おすすめリソース**: 検索結果から最適なリソースを推奨
- **インデックス更新情報**: 最終更新日と古い場合の警告
- **設定連動**: `resourceNinja.autoUpdateInstruction` / `resourceNinja.includeLocalResources` を尊重
- **トークン効率**: MCP ツール経由で操作することで、会話コンテキストを節約

### MCP ツールを無効化

MCP ツールが不要な場合は、GitHub Copilot Chat のツール一覧からオフにできます：

1. Copilot Chat パネル → Settings → Tools
2. 「Agent Resources Ninja」のツールをトグルオフ

## ⚙️ Settings

設定は、ユーザーが実際に決める順番に近い並びにしています。

| グループ             | 設定                                                                                                                                                                                                                                                                                                       | 目的                                                                |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| インストール動作     | `defaultInstallTarget`, `singleClickInstall`, `registerPluginLocation`                                                                                                                                                                                                                                     | クリック操作でどこへ保存するかを決める                              |
| Workspace roots      | `resourcesDirectory`, `additionalSkillRoots`, `workspace*Directory`                                                                                                                                                                                                                                        | ワークスペースで管理する project-specific resources                 |
| User roots           | `user*Directory`                                                                                                                                                                                                                                                                                           | VS Code User Profile の agents、prompts、instructions               |
| Global Resource Home | `globalResourceHomePreset`, `globalHomeDirectory`, `showAlternateGlobalHomes`                                                                                                                                                                                                                              | Copilot CLI、Claude 互換、Open Agent 系で共有するグローバルリソース |
| Instruction sync     | `autoUpdateInstruction`, `instructionFile`, `customInstructionPath`, `includeLocalResources`, `coexistenceMode`, `kindsExcluded`, `instructionBlock.includeAgents`, `instructionBlock.includeInstructions`, `instructionBlock.includeExplicitOnlySkills`, `instructionBlock.globalHome.includeAgents`, `instructionBlock.globalHome.includeInstructions` | 共有 instruction block の生成と掲載 kind ポリシー                   |
| Shared caches        | `useSharedSourcesManifest`, `useSharedResourceIndex`, `staleSourceIndexUpdateMode`                                                                                                                                                                                                                         | cross-extension SSOT と source index 鮮度管理                       |
| 表示とメンテナンス   | `outputFormat`, `refCatalogFormat`, `showBuiltInResources`, `remoteResourceViewMode`, `language`, `githubToken`                                                                                                                                                                                            | 表示、探索、GitHub API 利用の調整                                   |

通常は `globalResourceHomePreset` を選ぶだけで十分です。`globalHomeDirectory` は override なので、空でない場合は preset より優先されます。`custom` を選ぶ場合は、あわせて override path を指定してください。`showAlternateGlobalHomes` が on（既定）のときは、選択外の既知ホーム（`~/.copilot` / `~/.claude` / `~/.agents` / `~/.codex`）も、`skills` / `agents` / `instructions` / `prompts` / `hooks` だけ（`~/.codex` は `skills` のみ）を対象に、別の読み取り専用グループとして表示します。インストール、生成 instruction block、更新は引き続き選択中のホームだけが対象です。

preset は global instruction file の名前も決めます。`copilot` は `copilot-instructions.md`、`claude` は `CLAUDE.md`、`agents` と `custom` は `AGENTS.md` です。2026-08-24 に同梱の VS Code と Copilot CLI の bundle を調べたところ、`~/.agents/skills` の読み手は存在しますが、ホーム直下の `AGENTS.md` を読む経路は見つかりませんでした。`agents` / `custom` preset ではこのファイルを利用者側で参照する前提で書き出します。skill や agent など他の種別に影響はありません。

workspace skill を主 Workspace Skill Directory 以外に置く場合は、`additionalSkillRoots` を使います。例: `copilot-skills/skills`、`copilot-skills/m-skills`。各値は glob pattern ではなく root directory です。対象は discovery、生成 instruction output、任意の gitignore 管理で、インストール先は引き続き `resourcesDirectory` です。skill-only sibling extension との同居互換として、`skillNinja.additionalSkillRoots` も fallback として尊重します。

出力設定も同じです。こちらで `instructionFile`（と `customInstructionPath`）、`outputFormat` / `useRefOutput`、`refCatalogFormat`、`autoUpdateInstruction` を指定していない場合は、Agent Skills Ninja で明示的に指定した値を使います。Skills Ninja の `outputFormat: none` はこちらでも書き出さないことを意味します。Skills Ninja の既定値は引き継ぎません。

| 順序 | Setting                                                         | Default                | Description                                                                                                                   |
| :--: | --------------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
|  0   | `resourceNinja.defaultInstallTarget`                            | `workspace`            | クリック/ダブルクリックインストールの既定保存先                                                                               |
|  1   | `resourceNinja.singleClickInstall`                              | `false`                | シングルクリックでリソースをインストール                                                                                      |
|  2   | `resourceNinja.resourcesDirectory`                              | `.github/skills`       | Workspace skill directory                                                                                                     |
|  3   | `resourceNinja.resourcesDirectoryPreset`                        | `custom`               | Workspace skill directory preset (`custom` / `github` / `claude` / `agents`)                                                  |
|  4   | `resourceNinja.additionalSkillRoots`                            | `[]`                   | 追加の workspace skill discovery root                                                                                         |
|  5   | `resourceNinja.workspaceAgentsDirectory`                        | `.github/agents`       | Workspace agent directory                                                                                                     |
|  6   | `resourceNinja.workspaceInstructionsDirectory`                  | `.github/instructions` | Workspace instruction directory                                                                                               |
|  7   | `resourceNinja.workspacePromptsDirectory`                       | `.github/prompts`      | Workspace prompt directory                                                                                                    |
|  8   | `resourceNinja.workspaceHooksDirectory`                         | `.github/hooks`        | Workspace hook directory                                                                                                      |
|  9   | `resourceNinja.workspaceMcpDirectory`                           | `.github/mcp`          | 任意の `.vscode/mcp.json` マージ前に使う安全な Workspace MCP config staging directory                                         |
|  10  | `resourceNinja.userAgentsDirectory`                             | `""`                   | User Profile agent override。空の場合 `.agent.md` は VS Code User `prompts` に保存                                            |
|  11  | `resourceNinja.userInstructionsDirectory`                       | `""`                   | User Profile instruction directory override                                                                                   |
|  12  | `resourceNinja.userPromptsDirectory`                            | `""`                   | User Profile prompt directory override                                                                                        |
|  13  | `resourceNinja.globalResourceHomePreset`                        | `copilot`              | 代表的な Global Resource Home preset（`~/.copilot`, `~/.claude`, `~/.agents`）                                                |
|  14  | `resourceNinja.globalHomeDirectory`                             | `""`                   | 任意の Global Resource Home override                                                                                          |
|  15  | `resourceNinja.showAlternateGlobalHomes`                        | `true`                 | 選択外の既知ホーム（`~/.copilot` / `~/.claude` / `~/.agents` / `~/.codex`）も読み取り専用グループとして表示                                |
|  16  | `resourceNinja.autoUpdateInstruction`                           | `true`                 | resource 変更後に生成 instruction block を自動更新                                                                            |
|  17  | `resourceNinja.instructionFile`                                 | `AGENTS.md`            | 生成 instruction block の同期先 _(要: Auto Update)_                                                                           |
|  18  | `resourceNinja.customInstructionPath`                           | `""`                   | カスタム生成 instruction block パス _(instructionFile が 'custom' の時のみ)_                                                  |
|  19  | `resourceNinja.includeLocalResources`                           | `false`                | workspace-wide fallback で検出した `SKILL.md` を生成 instruction block に含める                                               |
|  20  | `resourceNinja.autoUpdateResourcesOnUpgrade`                    | `prompt`               | 拡張機能アップグレード時に配布元の変更を確認し、置換前に確認                                                                |
|  21  | `resourceNinja.coexistenceMode`                                 | `auto`                 | 共有 marker の ownership mode (`auto` / `independent`)                                                                        |
|  22  | `resourceNinja.kindsExcluded`                                   | `[]`                   | shared instruction block 用の旧 standalone 互換 exclusion                                                                     |
|  23  | `resourceNinja.useSharedSourcesManifest`                        | `false`                | skill-only sibling extension と source 一覧を共有する `sources.json` SSOT を有効化                                            |
|  24  | `resourceNinja.useSharedResourceIndex`                          | `false`                | skill-only sibling extension と scan cache を共有する `index.json` SSOT を有効化                                              |
|  25  | `resourceNinja.staleSourceIndexUpdateMode`                      | `prompt`               | 30日超更新されていない source index の起動時処理（`always` / `prompt` / `never`）                                             |
|  26  | `resourceNinja.useRefOutput`                                    | `true`                 | 生成リソース出力を kind 別 catalog 参照で軽量化するか                                                                         |
|  27  | `resourceNinja.outputFormat`                                    | `full`                 | Ref 出力が off のときに使う inline 出力形式（`full` / `compact` / `legacy`）                                                  |
|  28  | `resourceNinja.refCatalogFormat`                                | `full`                 | Ref 出力が on のときに README index 内で使う詳細形式（`full` / `compact` / `legacy`）                                         |
|  29  | `resourceNinja.showBuiltInResources`                            | `true`                 | User / Global Resource Home に組み込みリソースを表示                                                                          |
|  30  | `resourceNinja.remoteResourceViewMode`                          | `repositoryFirst`      | Remote Resources の表示レイアウト                                                                                             |
|  31  | `resourceNinja.language`                                        | `auto`                 | UI 言語（auto / en / ja）                                                                                                     |
|  32  | `resourceNinja.githubToken`                                     | `""`                   | GitHub Token（API 制限緩和 / private source repository 用）                                                                   |
|  33  | `resourceNinja.instructionBlock.includeAgents`                  | `false`                | workspace の instruction block に `agent` を含める                                                                            |
|  34  | `resourceNinja.instructionBlock.includeInstructions`            | `false`                | workspace の instruction block に `instruction` を含める                                                                      |
|  35  | `resourceNinja.instructionBlock.globalHome.includeAgents`       | `inherit`              | Global Resource Home 向け agent 掲載ポリシーの上書き（`inherit` / `on` / `off`）                                              |
|  36  | `resourceNinja.instructionBlock.globalHome.includeInstructions` | `inherit`              | Global Resource Home 向け instruction 掲載ポリシーの上書き（`inherit` / `on` / `off`）                                        |
|  37  | `resourceNinja.registerPluginLocation`                          | `prompt`               | インストール済み plugin のフォルダーを VS Code の `chat.pluginLocations` に登録するか（`always` / `prompt` / `never`）        |
|  38  | `resourceNinja.defaultPluginHost`                               | `auto`                 | 互換 plugin host のおすすめと表示順（`auto` / `ask` / `vscode-copilot` / `copilot-cli` / `claude-code` / `codex` / `cursor`） |
|  39  | `resourceNinja.autoManageGitignore`                             | `true`                 | workspace skill 保存先の Resources Ninja gitignore ブロックを管理                                                             |
|  40  | `resourceNinja.instructionBlock.includeExplicitOnlySkills`      | `false`                | 手動専用 skill（`disable-model-invocation: true`）を生成する instruction block に含める                                       |
|  41  | `resourceNinja.legacyUserProfileInstallTarget`                  | `false`                | 旧 VS Code User Profile（`%APPDATA%\Code\User\instructions`、`User\prompts`）を新規インストール／新規作成の候補として表示する |
|  42  | `resourceNinja.autoDetectWorkspaceSkillRoots`                   | `true`                 | `SKILL.md` がある `.github/skills`・`.agents/skills`・`.claude/skills` を表示とインストール先の候補に出す（生成物・更新は対象外） |
|  43  | `resourceNinja.uninstallConfirmation`                           | `auto`                 | アンインストール前に確認するか（`auto` / `always` / `never`）                                                                     |

### インストール先

インストール先の選択画面は、サイドビューと同じ名前と実パスで保存先を表示します。**Workspace**、**VS Code User Customizations**（旧 VS Code User Profile）、選択中の Global Resource Home（例: `GitHub Copilot CLI (~/.copilot)`）です。各行には、そこで何ができるかも表示します。

- **空 · 初回インストールで作成** - まだファイルがなく、最初のインストールでフォルダーを作ります。
- **閲覧のみ · 新規インストール対象外** - 既存ファイルは表示され、その場での再インストールもできますが、新規インストールの候補には出しません。
- **読み取り専用** - 他ツールのホームや組み込みリソースで、この拡張は書き込みません。

旧 VS Code User Profile は、既定では新規インストールと新規作成の候補から外れます。Copilot の個人用 Instructions は `~/.copilot/instructions`（Global Resource Home）に移ったためです。移動も削除もしません。旧フォルダーのファイルはサイドビューに残ります。候補に戻すには `legacyUserProfileInstallTarget` を ON にします。設定がオフのまま `defaultInstallTarget` が `userData` の場合は、別の場所へ書かずに保存先の選び直しを案内します。再インストールは、そのコピーが見つかったフォルダーへ書き戻す場合だけ行い、別の場所になる場合は何も削除せず中止します。

### Codex／Claude Code 向け Instructions

選択したリソースがすべて Instructions のとき、**Install Resource** に他のエージェント向けの保存先も表示します。ファイルと `AGENTS.md` の変更を事前にプレビューします。

| エージェント | Workspace                                                         | 個人用（明示選択のみ・全プロジェクトに影響）             |
| ------------ | ----------------------------------------------------------------- | -------------------------------------------------------- |
| Claude Code  | `.claude/rules/`（自動検出。`CLAUDE.md` は変更しません）          | `~/.claude/rules/`                                       |
| Codex        | `AGENTS.md` と同じ階層の `instructions/` と、`AGENTS.md` の管理ブロック1つ | `$CODEX_HOME`（既定 `~/.codex`）の `instructions/` と `AGENTS.md` |

- **Codex** には、自動で読み込む Instructions フォルダーがありません。管理ブロック（`<!-- resource-ninja-instructions-START -->` ～ `END`）はフォルダーへのリンク1つで、ファイルごとの一覧ではありません。そのため自動読込はされず、Copilot の `applyTo` も適用されません。読むかどうかは Codex の判断です。マーカー外の本文は変更しません。`AGENTS.override.md` がある場合は `AGENTS.md` を変更せず、追記すべきブロックを表示します。再インストールでブロックは重複せず、最後の Instructions を削除したときだけこのブロックを外します。
- **Claude Code** は `applyTo` ではなく `paths` を読みます。単純な glob は意味が一致する場合だけ変換します（`*.py` のような名前パターンは VS Code ではルート直下だけ、Claude Code では全体に一致するため `/*.py` にします）。`applyTo` がない・複数行・特殊な書式のものは、自動で常時適用にせず何もインストールしません。常時読み込むルールとして入れるかは選べます。
- ファイルが配置されたことは、エージェントが読んだ証拠ではありません。対象エージェントの新しいセッションで確認してください。

`autoManageGitignore` は外部 skill のフォルダーと自作 skill の metadata だけを除外し、既存ルールと Skills Ninja のブロックを保持します。OFF は Resources のブロックだけを除去します。導入後、保存先・設定変更、**ビュー更新**で現在と過去の管理先を同期し、起動だけでは作成しません。User/Global の保存先と skill 以外は対象外です。未保存の ignore file や不正な Ninja マーカーを検出した場合は原本を上書きせず停止します。警告には原因と対象フォルダーを表示し、**フォルダーを表示**、残った `.gitignore.agent-ninja.lock` が原因のときは**ロックファイルを表示**も選べます。ロックは自動では削除しません。他の VS Code ウィンドウや Agent Skills Ninja が動いていないことを確認してから、必要な場合だけ手動で削除してください。原因を解消後にビューを更新してください。拡張が停止中の設定変更も次のビュー更新で同期します。

`staleSourceIndexUpdateMode` は remote source index だけを更新します。インストール済みファイルは再インストールしません。再試行で直る失敗（認証、通信、rate limit、読めないファイル）は前回 timestamp のまま残り、次回起動で再試行して、そのたびに通知します。再試行しても変わらない失敗（スキャン結果が 0 件、同じ URL が別リポジトリを指す）は、原因ごとに 1 回だけ **URL を開く** / **更新しない** / **削除** つきで通知します。起動時には再通知せず（1 回の起動で通知するのは最大 3 件で、残りは次回の起動で通知します）、リポジトリの差し替えは 7 日ごと、空の source は index が 30 日経過したときに再確認し、手動更新が成功すると記録を解除します（それまで、更新しないと選んだ source にはツリーで「自動更新オフ」と表示します）。カタログが退役させた source は、この拡張の index から外れ、共有ストアからも再び取り込みませんが、まだ退役していない拡張のために共有ファイルには残します。

明示的な **Update Index** は、設定済み source を古い順にすべて force scan します。rate limit で中断した実行が、いちばん遅れている source に予算を使えるようにするためです。進捗は各 source の処理完了後に進み、結果は **Agent Resources Ninja** Output Channel に `OK` / `FAILED` / `SKIPPED` として記録されます。失敗した source の既存 entry は保持し、GitHub rate limit を検出した場合は残りの request を停止して未試行として報告したうえで、制限解除後の自動再開を予約します。通知と `#updateResourceIndex` tool は、部分成功を全成功と表示せず、日英の1件の結果 summary に統合します。総数が同じでも index の追加・削除 entry 名を示しますが、これだけで上流の rename と断定しません。summary の **GitHub 認証を設定** は、2つ目のエラーダイアログを表示せず該当設定を直接開きます。

更新が index を黙って壊さないよう、6 つの保護が入っています。

- **空スキャン保護** - スキャンは成功したがリソースが 0 件だった場合、既存のリソースを削除しません。全体更新はそのまま保持して Output Channel に記録し、単一 source の更新は結果を報告して **空の結果を反映** を提示します。縮退は意図的な操作のときだけ起きます。
- **リポジトリ同一性** - source は index した GitHub repository id を覚えています。後からその URL が別 repository に解決された場合は更新を拒否するため、削除や rename で空いた名前が第三者に再登録されて同じ source として配信されることがありません。同じ source を再追加すると **別リポジトリへの差し替えを承認** を選べます。repository の rename では id が変わらないため、rename は自動で追従し URL も更新されます。
- **起動時の上限** - 起動時の更新は 1 回あたり最大 5 source までとし、開始位置をローテーションします。GitHub の quota を一度に使い切らず、失敗し続ける source が後続を止めることもありません。繰り越した source は Output Channel に出力され、次回以降の起動で処理されます。
- **レート制限バックオフ** - `429` / `502` / `503` / `504` は上限付きのバックオフで再試行します。`Retry-After` と rate limit の reset を尊重し、20 秒を超える待機は諦めます。待機、次の認証ソースへの切り替え、再試行の打ち切りはいずれも Output Channel に記録されます。記録するのは host と path だけで、トークンや query string は出力しません。
- **自動再開** - rate limit で更新が止まった場合、制限に当たった source と未試行の source を記録し、制限解除後に自動で再試行します。期限は `Retry-After`、`x-ratelimit-reset`、1 分の最小待機の順で決まり、それより前には再試行しません。実行中はステータスバーに進捗を表示し、結果は成否どちらも通知します。自動の再試行は source ごとに 1 回だけで、連鎖しません。再開を予約している間は、その source を「古い」確認から外します。自動で出る失敗の通知は原因ごとに 1 日 1 回までで、自分で実行した操作は毎回通知します。
- **organization の SSO が原因で制限に達した場合** - SSO で認証が拒否され、認証なしの上限（60 回/時）も使い切ると、待つのはその organization の source だけで、他の source は更新を続けます。リポジトリが削除されたとは判定していないことを伝え、**SSO を認可** / **今すぐ再試行** / **詳細を表示** を出します。再試行の時刻は、自動再開を予約できたときだけ示します。gh CLI・OAuth・アプリのログインでは、**SSO を認可** は organization のサインイン画面を開きます（GitHub の認可リンクは classic の個人用アクセストークン専用です）。サインインし、`gh auth refresh -h github.com` を実行（**コマンドをコピー**）してから **今すぐ再試行** します。失敗した source ごとに、status・種類・原因・認証の有無・rate limit を Output Channel に `[FAILED]` の 1 行で記録します。トークンや認可リンクは出力しません。
- **公開リポジトリの git フォールバック** - API が使えないとき（SSO 拒否や rate limit）は、索引の更新・source の追加・インストール・再インストール・更新確認で、インストール済みの `git` を使って公開リポジトリを読みます（ファイル内容を含まない浅い clone。ファイルはこれまでどおり `raw.githubusercontent.com` から取得）。認証情報・ヘッダー・URL の書き換え設定は使わず、proxy と CA の設定だけ引き継ぎます。private リポジトリ、`git` がない、clone に失敗した場合はこれまでどおりです。git ではリポジトリ ID が分からないため、公開ページの ID を毎回読み、読めない・名前が違う・source に記録した ID と違う場合は git を使いません。commit 履歴による改名の追跡には API が必要です。
- **正直な鮮度判定** - source が新鮮と判定されるのは、この端末で実際に scan した場合だけです。同梱カタログの発行日は scan 時刻として扱わないため、一度も index していない source がカタログ日付に隠れて新鮮に見えることはなく、stale として報告されます。各時刻には「どの拡張が書いたか」も記録します。姉妹拡張が書いた時刻はこの拡張自身の scan としては数えず、代わりに共有 scan cache を参照するため、`useSharedResourceIndex` が有効なら姉妹拡張の直近の scan をすぐにやり直すことはありません。明示的な **Update Index** は常に再 scan します。

起動時の上限（1 回 5 source）で繰り越した source と、rate limit で中断した自動更新は、通知を出さずに続きを実行し（自動再開が失敗した場合は通知します）、`staleSourceIndexUpdateMode` が `never` なら実行しません。一括インストール・再インストール・更新確認・source 更新は、GitHub の残り回数がなくなる前に停止し、リセット時刻を表示します。

index の更新では、説明文をリポジトリから取り直します。上流に説明がないときだけ、保存済みの説明を残します。日本語の説明（`description_ja`）は引き継ぎ、インストール済みスキルの管理情報は `SKILL.md` の説明を使います。同梱カタログの発行後にこの端末で取得した項目は、古い同梱の内容で上書きしません。ローカルの index や `.skill-meta.json` が読めない、または JSON として壊れている場合は、そのまま残します。修正または削除するまで、更新はその旨を表示します。

### 上流の改名・削除

インストール済みリソースがインデックスに無いという通知は一度だけで、別のフォルダや次の起動では繰り返しません。インデックスを更新しても解決しない場合は、改名・削除・source 未登録のいずれかを示し、**更新** の代わりに新しい場所やコミットへのリンクを出します。改名は次の順で調べます。

1. 配布元リポジトリ直下の `skill-redirects.json`、または同梱カタログの redirects。各項目は、その日付より前に入れたものにだけ適用します。

   ```json
   { "version": 1, "redirects": [{ "from": "skills/old-name", "to": "skills/new-name", "date": "2026-01-31" }] }
   ```

2. そのパスを最後に変更したコミットの Git 改名記録。
3. どちらも無ければ削除として報告します。

自動で置き換えることはありません。インストール先のパスが別の skill になった（改名で空いた名前を再利用した）場合、**まとめて更新** は保留し、個別の更新・再インストールは置き換える前に確認します。

> 設定画面では上記の順序で表示されます

### Instruction File 同期の仕組み

`autoUpdateInstruction` が有効な場合：

1. **Workspace/User Profile/Global Resource Home skill のインストール/アンインストール** → instruction file が自動更新
2. **Workspace の同期先** では workspace skills、`~/.copilot/copilot-instructions.md` など **Global Resource Home の同期先** では Global Resource Home skills を一覧化
3. **設定済み workspace resource directories** → Workspace Resources ではここを先にスキャン
4. **workspace-wide fallback `SKILL.md` 検出** → `resourceNinja.includeLocalResources` が true の場合だけ生成 instruction block に追加
5. **登録/解除コマンド** → ローカル workspace skill の手動制御

インストール済みファイル自体はネイティブパスに残ります。生成される instruction block はコピーではなく index として機能します。

`useRefOutput`、`outputFormat`、`refCatalogFormat` など出力関連の設定変更は、`autoUpdateInstruction` が off でも生成リソース出力を即時再生成します。この設定はリソース変更時の自動同期だけを止めます。

既定では shared instruction block を意図的に薄く保ちます。`skill` は常に掲載、`agent` と `instruction` は opt-in、`prompt` / `hook` / `mcp` / `plugin` / `cursor-rule` はネイティブ view に残します。Global Resource Home 向けの同期先は workspace の方針を継承するか、必要なときだけ個別に上書きできます。

`SKILL.md` に `disable-model-invocation: true` を持つ skill は手動専用のため、`resourceNinja.instructionBlock.includeExplicitOnlySkills` を ON にしない限り生成ブロックに載せません（一覧に載せるとモデルが自分で使おうとするためです）。このフラグは更新のたびに `SKILL.md` から読み直すので、`resourcesDirectory` と `additionalSkillRoots` の全ルートで、保存するだけで反映されます（metadata の更新は不要です）。手動専用 skill はツリーに「手動専用」として残り、「未登録」とは表示されません。この方針は Resource NINJA が shared block の所有者のときだけ効きます。Agent Skills Ninja が所有者のときは、その拡張の方針に従います。`user-invocable: false` の skill はモデル専用で、一覧に載ります。

ビューでそれらを探すには、Installed・User-Global・Remote Resources のタイトルにある「絞り込みと並べ替え」アイコンを使います。skill を呼び出しモード（手動専用・モデル専用・自動）で絞り込み、名前順・呼び出しモード順・（Remote は）スター数順で並べ替えます。他の種別は絞り込みません。Remote Resources の呼び出しモードはインデックスから読むため、「インデックスに情報がありません」と表示されたら、一度「インデックス更新」を実行してください。

絞り込みと並べ替えの選択は、現在の VS Code プロファイルに保存されます。Installed / User-Global と Remote Resources は別々に保存され、プロファイルに選択がない場合は既存のワークスペースの選択を引き継ぎます。Settings Sync の同期対象には登録しません。

**ワークスペースのスキルフォルダのプリセット。** `resourcesDirectoryPreset` で、使うツールの標準フォルダを選べます。`.github/skills`（GitHub Copilot / VS Code）、`.claude/skills`（Claude Code）、`.agents/skills`（Codex・共通）です。既定の `custom` は従来どおり `resourcesDirectory` を使うため、既存の設定は変わりません。切り替えてもインストール済みのスキルは移動せず、元のフォルダは一覧に表示されなくなります。引き続き表示したい場合は `additionalSkillRoots` に追加してください。Agent Skills Ninja も入れていて、この拡張側の設定が既定のままなら、そちらの `skillsDirectoryPreset` の選択に従い、両拡張が同じフォルダを管理します。逆方向はまだ対応していません。Agent Skills Ninja は `resourcesDirectoryPreset` を読まないため、両方の拡張で同じプリセットを選んでください。

**複数のリソースをまとめてインストール。** Remote Resources は複数選択に対応しています。行を選んでコンテキストメニューの「選択したリソースをインストール」を使うか、ビュータイトルのクラウドアイコンで（絞り込み後の）全体からチェックするか、ソース行のアイコンでそのソースからチェックします。どの入口も確認は 1 回で、同じチェックを通ります。同じ場所へ書き込まれるリソース（例: `Code Review` と `code-review` は同じフォルダになります）は、インストール前に知らせ、最初の 1 件だけをインストールできます。

### Agent Skills Ninja との共存

[Agent Skills Ninja](https://marketplace.visualstudio.com/items?itemName=yamapan.agent-skill-ninja) を一緒に入れると、両拡張は 1 つの共有管理ブロックを協調して扱います。`coexistenceMode = auto` では、両方が有効な間は Resource NINJA がオーナーです。

両拡張を同居させたあとで skill-only sibling extension を uninstall した場合は、まず `Resource NINJA: Recompute Coexistence Ownership` を実行して owner 状態を更新してください。

旧 `resourceNinja.kindsExcluded` は standalone モードでの互換レイヤーとして引き続き使えますが、既定の掲載ポリシーは `instructionBlock.*` 設定で制御します。legacy exclusion で `skill` が消えることはなく、skill-only sibling extension と同居中は無視されます。

remote source 一覧と cache を両拡張で共有したい場合は、`resourceNinja.useSharedSourcesManifest` と `resourceNinja.useSharedResourceIndex` を有効化できます。どちらも既定では無効です。これらのファイルは端末上のどのツールからも書き込める場所にあるため、信頼できない入力として扱い、完全な正とはみなしません。

- **読めなかったファイルには上書きしません。** parse に失敗した、サイズ上限を超えた、または想定外の schema を持つ共有ファイルは、報告だけしてそのまま残し、この拡張自身の内容から作り直さずにそのファイルの同期を停止します。姉妹拡張だけが知る情報をすべて捨てることになるためです。2 つのファイルは独立に扱うため、片方が読めなくてももう片方は止まりません。ファイルが本当に存在しない場合は、失うものがないため現在の内容から作成します。
- **書き込みは置換ではなく merge です。** `sources.json` では、他拡張が書いたエントリとフィールドはそのまま残り、この拡張は自分が所有するフィールドだけを上書きし、削除するのはこの拡張で自分が削除した source だけです。他の writer が削除した source は、同梱プリセット経由でも書き戻しません。同梱プリセットの include / exclude パスと scanner は拡張ごとに保ちます。`index.json` は再生成可能な scan cache なので、この拡張が持つ source のエントリは現在の内容で書き直しますが、所有していない source のリソースと scan 記録は削除せず保持します。
- **検証に落ちた source エントリは削除せず無視します。** `sources.json` では source id、repository の owner と名前、branch、include / exclude パスを使用前に検査し、落ちたものは実行時に使わず、ファイルへはそのまま書き戻します。
- **載っていないことを削除とみなしません。** 共有は既定で無効なため、有効化前に追加した source は共有ファイルに存在しません。「載っていない」を削除とみなすのは、この拡張が以前そのファイルで見た source だけです。
- **同期が止まったことを黙っていません。** 共有ファイルを読めない場合はそのファイルの同期を停止し、ファイルごとに 1 回だけ **共存ステータスを表示** と **詳細を表示** 付きの通知を出します（理由が変われば再度通知します）。停止中もローカルのリソースはそのまま使えます。再開するには対象ファイルを修復または削除してください。現在の状態と理由は `Resource NINJA: Show Coexistence Status` で確認できます。

生成される同期先ファイルには管理セクションが入ります。`coexistenceMode = auto` では `agent-ninja-START` / `agent-ninja-END`、`independent` モードでは従来の `resource-ninja-START` / `resource-ninja-END` を使います。手動編集は管理セクション外で行うか、ファイル全体を手動管理したい場合は自動更新を無効にしてください。生成済みセクションを安全にリセットしたいときは、`Resource NINJA: 管理マーカーブロックを削除` を実行してから `リソース出力を再生成` で再生成してください。

診断コマンド: `Resource NINJA: Show Coexistence Status` / `Resource NINJA: Recompute Coexistence Ownership` / `Resource NINJA: Remove Managed Marker Block`。

既定の Ref 出力モードでは、共有管理セクションを軽く保ちながら kind ごとのネイティブ README インデックスへリンクします：

```markdown
<!-- agent-ninja-START -->

## Agent Resources

### Skills

> **IMPORTANT**: Prefer skill-led reasoning over pre-training-led reasoning.
> See [Skills](.github/skills/README.md) before working on tasks covered by these skills.

### Agents

> See [Agents](.github/agents/README.md)

<!-- agent-ninja-END -->
```

詳細テーブルは README index 側に出力します。`full` / `compact` 形式の inline Description 列では、従来どおり `{description:80} | {whenToUse:80}`（合計最大160文字）を使います。

## 出力フォーマット

現在は次の 2 段階で選びます。

1. **Use Ref Output** を on/off する
2. Ref 出力を off にした場合だけ **Output Format** を選ぶ

### クイック判断表

| やりたいこと                                               | Use Ref Output | Output Format | Ref Catalog Format                   |
| ---------------------------------------------------------- | -------------- | ------------- | ------------------------------------ |
| always-loaded file を軽く保ち、詳細を catalog へ逃がしたい | On             | 無視される    | `full` / `compact` / `legacy` を選ぶ |
| instruction file 自体に一番詳しい表を出したい              | Off            | `full`        | 無視される                           |
| instruction file 自体に短い一覧を出したい                  | Off            | `compact`     | 無視される                           |
| 互換用の簡易表だけを出したい                               | Off            | `legacy`      | 無視される                           |

### フォーマットオプション

| モード / 形式 | instruction file                                                        | README index (`refCatalogFormat`)                     |
| ------------- | ----------------------------------------------------------------------- | ----------------------------------------------------- |
| **Ref on**    | 軽量な参照ブロック + kind 別 README index _(always-loaded file の既定)_ | native README: `full` / `compact` / `legacy` から選択 |
| **Full**      | IMPORTANT prompt + 詳細テーブル                                         | —                                                     |
| **Compact**   | IMPORTANT prompt + 圧縮インデックス                                     | —                                                     |
| **Legacy**    | 互換性が必要な場合向けのシンプルテーブルのみ                            | —                                                     |

### IMPORTANT プロンプト

Ref 出力は instruction file を軽く保つための形式です。`coexistenceMode = auto` では **Skills** 参照だけに IMPORTANT を残し、`independent` モードでは skill-only block から skills catalog を参照します：

```markdown
## Agent Resources

### Skills

> **IMPORTANT**: Prefer skill-led reasoning over pre-training-led reasoning.
> See [Skills](.github/skills/README.md) before working on tasks covered by these skills.

### Agents

> See [Agents](.github/agents/README.md)
```

Ref 出力は常に native README へ出力します。Workspace index は `.github/skills/README.md`、`.github/agents/README.md`、`.github/instructions/README.md`、`.github/prompts/README.md`、`.github/hooks/README.md`、`.github/mcp/README.md`、`.github/plugins/README.md`、`.cursor/rules/README.md` を使います。Global Resource Home も同じ対応で `~/.copilot/skills/README.md`、`~/.copilot/agents/README.md`、`~/.copilot/prompts/README.md` のような path を使います。README index 内の詳細形式は `resourceNinja.refCatalogFormat` で切り替えます。`full` は source / remote metadata 付き、`compact` は path と短い説明、`legacy` はシンプルな resource / description table です。生成 README index は `resource-ninja-catalog` managed marker を使い、cleanup ではその managed section だけを削除するため、同じ README の手書き部分は保持されます。

### 出力例 - Ref フォーマット

```markdown
<!-- agent-ninja-START -->

## Agent Resources

### Skills

> **IMPORTANT**: Prefer skill-led reasoning over pre-training-led reasoning.
> See [Skills](.github/skills/README.md) before working on tasks covered by these skills.

### Agents

> See [Agents](.github/agents/README.md)

<!-- agent-ninja-END -->
```

catalog の例:

```markdown
<!-- resource-ninja-catalog: skill -->

# Agent Skills

> **IMPORTANT**: Prefer skill-led reasoning over pre-training-led reasoning.
> Read the relevant SKILL.md before working on tasks covered by these skills.

| Resource              | Source | Path                  | Repository | Remote URL | Description                                         |
| --------------------- | ------ | --------------------- | ---------- | ---------- | --------------------------------------------------- |
| [docx](docx/SKILL.md) | local  | `.github/skills/docx` | local      |            | Process Word documents (.docx). Use for .docx files |

<!-- /resource-ninja-catalog: skill -->
```

`independent` モードでは、互換性のため従来の `resource-ninja` skill-only block を維持します。

### フォーマットの変更方法

設定 → **Use Ref Output** → on/off を選択

Ref 出力を off にした場合: 設定 → **Output Format (出力フォーマット)** → `full`, `compact`, `legacy` から選択

Ref 出力を使う場合は、必要に応じて **Ref Catalog Detail Format** を調整してください。`.github/skills/README.md` や `~/.copilot/prompts/README.md` のような native README の配置先は resource kind ごとに固定です。

## Instruction File オプション

| 値                                               | ファイルパス                                     | 用途                          |
| ------------------------------------------------ | ------------------------------------------------ | ----------------------------- |
| `AGENTS.md`                                      | `AGENTS.md` (root)                               | 推奨：汎用                    |
| `~/.copilot/copilot-instructions.md`             | `~/.copilot/copilot-instructions.md`             | Copilot CLI global local      |
| `.github/copilot-instructions.md`                | `.github/copilot-instructions.md`                | GitHub Copilot                |
| `.github/instructions/SkillList.instructions.md` | `.github/instructions/SkillList.instructions.md` | Copilot Instructions フォルダ |
| `CLAUDE.md`                                      | `CLAUDE.md` (root)                               | Claude Code                   |
| `custom`                                         | 任意のパス (customInstructionPath で指定)        | カスタム                      |

## 🔑 GitHub Token 設定

> **推奨**: GitHub Token を設定すると API 制限が 60 → 5000 リクエスト/時間に緩和されます。private repository をリソースソースとして追加する場合にも必要です。

トークンは SecretStorage → `GH_TOKEN` → `GITHUB_TOKEN` → GitHub CLI → legacy な VS Code 設定 の順で解決されます。以下のうち、環境に合う最初の方法を選んでください。

👉 [GitHub Token を作成する](https://github.com/settings/tokens/new?description=Agent%20Resources%20Ninja)

公開リソースだけを扱う場合、scope は未選択のままで問題ありません。private repository を index する場合は、対象 repository に限定した fine-grained PAT に **Contents: Read** 権限を付けるのを推奨します。必要な場合のみ、より広い classic PAT の `repo` scope を使ってください。organization 配下の repository では SSO 承認や organization approval が必要なことがあります。

### 方法 1: GitHub CLI（推奨）

```bash
gh auth login
```

> GitHub CLI がインストールされていれば自動でトークンを取得します。VS Code 側の設定は不要です。
>
> 拡張は `gh` の応答を最大 60 秒待ち（プロセスの起動が遅い PC でも取得できるようにするため）、結果を 60 秒再利用します。`gh` が時間内に応答しない場合は、警告を 1 セッションに 1 回だけ表示し、リクエストのたびに待ち直さず 2 分間 `gh` を使いません。端末で login やアカウント切り替えをしたあとは、**GitHub 認証状態を表示**を実行すると変更がすぐ反映されます。

### 方法 2: 環境変数

VS Code を起動する環境で `GH_TOKEN`（または `GITHUB_TOKEN`）を設定し、VS Code を reload してください。`GH_TOKEN` は `GITHUB_TOKEN` より優先され、どちらも GitHub CLI より優先されます。

### 方法 3: VS Code 設定（legacy）

> **後方互換のために残しています。** 新規設定では方法 1 または方法 2 を使ってください。この Machine scope 設定値は起動時に VS Code SecretStorage へ転記され、入力すると SecretStorage へコピーされるため、Clear するまで実効上の最優先になります。設定を空にしたり消したりしても SecretStorage のコピーは残ります。平文の値が残っている間は、起動時に削除を提案します（**今後表示しない** はワークスペースごとに記憶します）。

設定画面から `Agent Resources Ninja: GitHub Token` を探し、トークンを入力：

```json
{
  "resourceNinja.githubToken": "<your-github-token>"
}
```

### 認証の復旧

GitHub raw file は最初に匿名で取得し、private file が `404` を返した場合は設定済み認証で再試行します。さらに `401`、`403`、private `404` の後は、次の異なる credential を試します。それでも `404` または「見つかりません」と表示される場合、private repository では **設定を開く** から認証を設定してから **インデックス更新** や **バグ報告** を選んでください。認証設定済みの場合は、index path が古いか、token に **Contents: Read** 権限がない可能性があります。bug report には認証状態と credential source だけを記録し、token 値は含めません。

organization SSO または classic PAT policy に拒否された credential は、その repository owner 単位で 10 分間記憶されます。同じ scan の毎 file で同じ拒否を繰り返さないためです。抑止が始まると **Agent Resources Ninja** output channel に owner と拒否理由を示す 1 行を記録するため、後から `404` の原因を追えます。index 更新、source 追加、resource の install、resource preview の表示、GitHub 検索、保存済み token のクリア、**SSO を認可** / **organization の SSO 認可を開く** のいずれかを開始すると、この記録は即座に消えます。repository scan や default branch の取得などの共通 helper は、source / file / lookup ごとに実行されるため意図的に消去しません。記録は memory 上のみに存在し、output channel に書かれない token fingerprint を key にします。

認証復旧時は **Agent Resources Ninja: 保存・設定済み GitHub トークンをクリア** を使ってください。SecretStorageのコピーとMachine scopeのlegacy `resourceNinja.githubToken`値を削除します。`GH_TOKEN` / `GITHUB_TOKEN`やGitHub CLI credentialは変更しません。旧`.vscode/settings.json`に既にあるtoken entryはMachine scope設定では無視されますが、平文のままファイルに残るため手動で削除してください。環境変数が古い場合は更新または解除してVS Codeをreloadしてください。`GH_TOKEN`は`GITHUB_TOKEN`より優先され、どちらもGitHub CLIより優先されます。

## 🛠️ Development

```bash
# 依存関係をインストール
npm install

# コンパイル
npm run compile

# 監視モードでビルド
npm run watch

# パッケージ作成
npm run package

# リント
npm run lint

# 集中回帰テスト
node scripts/test-resource-kinds.js
node scripts/test-resource-targets.js
node scripts/test-user-data-paths.js
node scripts/test-manifest-consistency.js
node scripts/test-logger.js
node scripts/test-skill-installer-auth-fallback.js
node scripts/test-skill-installer-remote-fallback.js
node scripts/test-audit-resource-installability.js
node scripts/test-update-preset-index-fallback.js
node scripts/test-temporary-install-source.js
node scripts/test-whenToUse.js
node scripts/test-search-logic.js

# Extension Host smoke test
npm test

- `npm test` は Windows の `vscode-updating` mutex を先に確認し、VS Code の更新処理が残っている間は既知の popup/EPIPE 経路を起動せず、明示メッセージで中断します。
- mutex が空いているときは、machine-installed な VS Code を使い、`.vscode-test/manual-local-launch` 配下の分離した user-data / extensions ディレクトリで smoke test を実行します。
- `npm run test:locales` は同じ smoke test を英語と日本語で 2 回、それぞれ分離した user-data ディレクトリとワークスペースで実行します。リリース前に使います。
- `npm run verify:vsix` は生成済み VSIX を VS Code CLI で一時プロファイルへインストールして読み戻し、インストールされたコンパイル済みエントリポイント、NLS ファイル、リソースインデックスを VSIX のバイト列と比較します。

# 依存関係監査
npm run audit:runtime
npm audit --audit-level=moderate
```

### Release 事前確認

パッケージ作成や Marketplace publish の前に、stale な bundled entry と期限切れ publisher credential を先に弾くため、少なくとも次を実行してください。

version 更新、package、publish、GitHub Release、成果物の独立検証までの完全な手順は [docs/release-runbook.md](docs/release-runbook.md) に従ってください。

```powershell
node scripts/audit-resource-installability.js --raw-only
node scripts/audit-resource-installability.js --raw-only --sources pai-packs
npm run test:resources
npm run audit:runtime
npm audit --audit-level=moderate
npm run release:vsce -- verify-pat
```

- `audit-resource-installability.js --raw-only` は bundled remote resource が raw GitHub content path からまだ取得できるかを検証します。
- `--sources <id[,id...]>` を追加するか `RESOURCE_NINJA_SOURCES` を設定すると、選択した source だけを監査できます。source 指定が空または未知の場合は full audit に戻らずエラーになります。
- GitHub Trees API が `403` または `429` を返した場合、`update-preset-index.js` は credential を使わない非対話の shallow Git clone へ fallback し、file content を checkout せず tracked path を取得します。`syncWithSource` を持つ bundle は、同じ更新内で許可された resource kind から再構築されます。
- packaged runtime dependency は `npm run audit:runtime` が常にcleanであることを確認します。修正版が未提供のdevelopment-only advisoryも見落とさないよう、full `npm audit` も省略しません。
- `npm run release:vsce -- verify-pat` は現在の process `VSCE_PAT` を先に検証し、VS Code が古い値を保持している場合は User 環境変数の `VSCE_PAT` へ自動で fallback します。

### デバッグ

1. VS Code で `F5` を押す
2. 新しい VS Code ウィンドウで拡張機能をテスト
3. コマンドパレット (`Ctrl+Shift+P`) で `Agent Resources Ninja` コマンドを実行

### 診断ログ

- 拡張機能の診断ログは **Output → Agent Resources Ninja** に出力されます。
- runtime code は診断ログをプロセス標準出力へ直接書きません。これにより、Extension Host や `vscode-test` のローカル実行で pipe 関連エラーが起きにくくなります。
- `npm test` が Windows の `vscode-updating` mutex 保持を報告した場合は、VS Code の更新処理が終わってから再実行してください。
- mutex guard 通過後も VS Code/Electron の `EPIPE` ダイアログが出る場合は、まず通常ターミナルで `npm test` を再実行し、その後 **Output → Agent Resources Ninja** で拡張機能側の診断ログを確認してください。

## 🤝 Contributing

開発規約と必須チェックは [CONTRIBUTING.md](CONTRIBUTING.md) を参照してください。リリース担当者は [release runbook](docs/release-runbook.md) に従い、生成済み VSIX の publish では特に `-VsceArgs` 配列形式を使用してください。

1. Fork this repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) © [yamapan](https://github.com/aktsmm)

- 非営利目的での利用・改変・再配布が可能
- 商用利用は要相談
- Microsoft 社員は業務利用可

> 本コンテンツの AI/ML トレーニング、データマイニング、その他の解析目的での使用を禁止します。

## 🔗 Related Projects

- [anthropics/skills](https://github.com/anthropics/skills) - Official Claude Skills
- [google/skills](https://github.com/google/skills) - Official Google Agent Skills（プリセット同梱）
- [github/awesome-copilot](https://github.com/github/awesome-copilot) - Official Copilot Resources
- [microsoft/skills](https://github.com/microsoft/skills) - 参考: Official Microsoft Skills（プリセット未同梱）
- [MicrosoftDocs/Agent-Skills](https://github.com/MicrosoftDocs/Agent-Skills) - Official Azure Agent Skills（プリセット同梱）
- [ComposioHQ/awesome-claude-skills](https://github.com/ComposioHQ/awesome-claude-skills) - Curated Skills List

## 👤 Author

yamapan (https://github.com/aktsmm)
