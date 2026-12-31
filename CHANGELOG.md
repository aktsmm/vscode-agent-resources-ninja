# Changelog

All notable changes to the "Agent Resources Ninja" extension will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.87] - 2026-12-31

### Fixed

- **Re-adding a Preset Source Restores It / プリセットの配布元を追加し直すと元に戻る** - Adding the URL of a bundled preset whose ID differs from `owner-repo` created a second source beside it, or, after you removed the preset, a plain source without its settings. The preset is now restored with its ID and settings, unless that ID belongs to another source. If an earlier version already created such a copy, remove it and add the URL again / ID が `owner-repo` と異なる同梱プリセットの URL を追加すると、同じ配布元がもう 1 件できたり、プリセットを削除した後は設定のない配布元になったりしていました。今は ID が別の配布元に使われていなければ、ID と設定を引き継いでプリセットを戻します。以前の版で重複ができていた場合は、それを削除してから URL を追加し直してください。

## [0.2.86] - 2026-12-31

This release includes the changes prepared as 0.2.85, which was not published separately / 個別には公開しなかった 0.2.85 の内容を含みます。

### Added

- **Interrupted Updates Are Restored / 中断した更新を元に戻す** - When VS Code stopped in the middle of an update and the skill folder was missing, the next start puts the previous copy back. Anything less certain, and interrupted updates from earlier versions, are left for you to review / 更新の途中で VS Code が終了してスキルのフォルダが無くなっていた場合、次の起動で更新前のコピーに戻します。それ以外の状態や、以前の版で中断した更新は、確認できるように残します。
- **Review Interrupted Updates / 中断した更新を確認** - A new command lists the recovery records of interrupted skill updates. A row with a retained copy opens it; a row without one can be released, so a skill is no longer blocked forever. Only the record is removed, never your files / 中断したスキル更新の復旧記録を一覧するコマンドを追加しました。退避コピーがある行は退避先を開き、無い行は記録を解除できます（削除するのは記録だけで、ファイルには触れません）。解除できずに更新がずっと止まることがなくなります。
- **Reinstall User / Global Skills / ユーザー・グローバルのスキルを 1 件ずつ再インストール** - One skill outside the workspace can now be reinstalled. As in a workspace, the new copy is verified before the current one is replaced / ワークスペース外のスキルも 1 件ずつ再インストールできます。ワークスペースと同じく、新しい内容を検証してから入れ替えます。
- **Reinstall One MCP Config or Hook File / MCP 設定や hooks の単一ファイルを 1 件ずつ再インストール** - The file is replaced after the download succeeds and restored on failure. `.vscode/mcp.json` is not changed. Hook folders and plugins still use Reinstall All / ダウンロードに成功してから置き換え、失敗したら元に戻します。`.vscode/mcp.json` は変更しません。hook のフォルダと plugin は引き続き「まとめて再インストール」を使います。

### Fixed

- **Removed Resources Stay Removed / 配布元で削除された項目が戻らない** - After a source was read completely, entries only the bundled catalog still lists (deleted or renamed upstream) no longer come back / 配布元をすべて読めた後は、同梱カタログにだけ残る項目（配布元で削除・改名されたもの）が一覧に戻らないようにしました。
- **Descriptions Follow Upstream / 説明文を配布元に合わせる** - Updating a source kept the old description even after the author changed it. The upstream description is now used (matched by kind and path), and the stored one is kept only when upstream has none. Japanese descriptions are preserved. An English description edited with the chat tool is replaced by the upstream one at the next update / source を更新しても、作者が変えた説明文が古いままでした。今は配布元の説明を使い（種類と path で照合）、配布元に説明がないときだけ保存済みを残します。日本語の説明は引き継ぎます。チャットのツールで書き換えた英語の説明は、次の更新で配布元の内容に戻ります。
- **Newer Scans Are Not Undone / 取り直した内容を戻さない** - The bundled catalog and the shared index no longer replace entries you scanned more recently / 同梱カタログや共有の一覧が、手元で後から取得した項目を古い内容に戻さないようにしました。
- **A Failed Read Keeps the Entry / 読めなかった項目を残す** - A resource whose file could not be fetched during an update stays in the index instead of disappearing / 更新中にファイルを取得できなかったリソースは、一覧から消さずに残します。
- **Installed Descriptions Come from SKILL.md / インストール時の説明は SKILL.md から** - Also in the Japanese UI / 日本語表示でも同じです。
- **Unreadable Files Are Not Overwritten / 読めないファイルを上書きしない** - A `.skill-meta.json` that cannot be read or is not valid JSON was replaced with a new one, losing its source and revision; a damaged local index was replaced with the bundled one. Both are now left as they are / 読めない・壊れている `.skill-meta.json` を新しい内容で上書きして配布元や版の記録が消えたり、壊れたローカル index を同梱版で上書きしたりしていました。今はどちらもそのまま残します。
- **Translations Survive Reinstall / 再インストールしても日本語の説明を保つ** - Reinstalling no longer drops the installed Japanese description / 再インストールしても、入っていた日本語の説明を失わないようにしました。
- **Edited Plugin Files Are Not Removed / 編集した plugin のファイルを消さない** - Installing a plugin's agent, instruction, prompt or hook moved the file from its earlier name to the Recycle Bin even when you had edited it. It is now kept, with a notice, unless it is confirmed unedited / plugin の agent・instruction・prompt・hook を入れると、以前の名前のファイルを編集していてもごみ箱へ移していました。編集されていないと確認できない場合は残して知らせます。
- **git.path Is Used / git.path を使う** - Reading public repositories with git now uses your VS Code `git.path` setting (user or machine value) / git で公開リポジトリを読むとき、VS Code の `git.path`（ユーザー・マシン設定）を使います。
- **Retry After a Network or Server Error / 通信やサーバーの一時的な失敗は再試行できる** - A reinstall that failed only because GitHub could not be reached now offers Retry / GitHub に届かなかっただけの再インストール失敗に、再試行が出るようになりました。
- **No Success Message When Nothing Was Written / 書き込んでいないのに成功通知を出さない** - Registering or removing a local resource, changing instruction settings and removing the managed block now say what really happened / ローカル リソースの登録・解除、インストラクション設定の変更、管理ブロックの削除で、実際の結果を表示します。
- **Report Bug for Group Updates / グループ更新の失敗にも不具合報告** - A failed Update Changed Only offers Report Bug with counts and failure kinds only / 差分更新の失敗から、件数と失敗の種類だけを含む不具合報告を開けます。
- **Line Endings Are Ignored Only in Known Text Files / 改行の違いを無視するのは既知のテキスト形式だけ** - In other files, or in invalid UTF-8, a changed line ending or BOM now counts as a local edit / それ以外の形式や不正な UTF-8 では、改行や BOM の違いも編集とみなします。
- **Clearer Refusal in Remote Workspaces / リモート接続時の案内** - The single reinstall refusal in a remote workspace no longer says the skill is outside the workspace / リモート接続で 1 件の再インストールを断るときに、ワークスペース外と表示しないようにしました。

### Removed

- **Retired Catalog Entries / 配布元で廃止された項目** - `ce-commit` and `ce-worktree` of compound-engineering were retired upstream and are removed from the bundled catalog / compound-engineering の `ce-commit` と `ce-worktree` は配布元で廃止されたため、同梱カタログから削除しました。

## [0.2.84] - 2026-12-29

### Added

- **Public Repositories Are Read with git When the API Cannot Be Used / API が使えないときは公開リポジトリを git で読む** - When GitHub rejects your login for organization SSO or the API is rate limited, index updates, installs, reinstalls and update checks now read public repositories with your installed `git`, without your credentials or git settings (only proxy and CA settings). Private repositories, missing git or a failed clone behave as before. The repository ID on the public page must match the recorded one / organization の SSO でログインが拒否されたり API の上限に達したりしたときは、インストール済みの `git` で公開リポジトリを読み、索引の更新・インストール・再インストール・更新確認を続けます。認証情報や git の設定は使いません（proxy と CA の設定だけ引き継ぎます）。private リポジトリ、git がない、clone に失敗した場合はこれまでどおりです。公開ページのリポジトリ ID が記録と一致する場合だけ使います。

### Fixed

- **Authorize SSO No Longer Opens a 404 Page / SSO を認可 で 404 にならないように** - For gh CLI, OAuth and app logins, GitHub's authorization link does not work. **Authorize SSO** now opens the organization's sign-in page and shows the next steps: sign in, run `gh auth refresh -h github.com` (**Copy command**), then **Retry now**. Classic personal access tokens keep the authorization link / gh CLI・OAuth・アプリのログインでは GitHub の認可リンクが使えないため、**SSO を認可** は組織のサインイン画面を開き、次の手順（サインインし、`gh auth refresh -h github.com` を実行（**コマンドをコピー**）、**今すぐ再試行**）を示します。classic の個人用アクセストークンは従来どおり認可リンクです。
- **One Organization's SSO Limit No Longer Skips Other Sources / ある組織の SSO 上限で他の配布元を飛ばさない** - When the anonymous limit runs out because one organization rejects your login, only that organization's sources wait; the others are still updated. Each deferred source keeps its own retry time / ある organization がログインを拒否して認証なしの上限に達した場合、待つのはその organization の配布元だけで、他は更新を続けます。後回しにした配布元は、それぞれの再試行時刻を保持します。

## [0.2.83] - 2026-12-27

### Fixed

- **A Rate Limit Caused by SSO Now Says So / SSO が原因の rate limit は原因を表示** - When GitHub rejects your login for organization SSO and the anonymous 60/hour limit then runs out, the notice says the repository was not judged deleted and offers **Authorize SSO**, **Retry now** and **Show details**. A retry time is shown only when one is armed / organization の SSO でログインが拒否され、認証なしの上限（60 回/時）も使い切ったときは、リポジトリが削除されたとは判定していないことを伝え、**SSO を認可** / **今すぐ再試行** / **詳細を表示** を出します。再試行時刻は予約できたときだけ示します。
- **Authorize SSO Works for Enterprise Organizations / Enterprise の SSO 認可ボタンが出るように** - GitHub's `/enterprises/…/sso` authorization link (used by MicrosoftDocs and microsoft) was ignored, so the authorize button never appeared / MicrosoftDocs や microsoft が返す `/enterprises/…/sso` の認可リンクを捨てていたため、認可ボタンが出ませんでした。
- **Clearer Not-Found Message / 404 の文言** - "{owner}/{repo} was not found or you don't have access." / 「{owner}/{repo} が見つからないか、アクセス権がありません。」
- **Failed Automatic Resumes Are Reported / 自動再開の失敗を通知** - Sources an armed resume will retry are no longer listed as stale, automatic notices repeat at most once a day per cause, and one `[FAILED]` line per source records status, cause, authentication and quota without secrets / 再開を予約した source は「古い」確認に出さず、自動の通知は原因ごとに 1 日 1 回までです。失敗は source ごとに 1 行、status・原因・認証の有無・残り回数を秘密情報なしで記録します。

## [0.2.82] - 2026-12-27

### Fixed

- **Source Updates No Longer Ask for License Files That Do Not Exist / 存在しないライセンスファイルを問い合わせない** - Updating a source used to ask GitHub for up to three license files per resource, even when the repository had none. Each miss cost GitHub API calls, so large sources could use up the hourly limit and report "rate limit", especially when your GitHub login is rejected (for example by organization SSO) and the update continues without it. Only license files that exist in the repository are read now; the index is unchanged / 配布元の更新は、ライセンスファイルがなくてもリソースごとに最大3通りを GitHub に問い合わせていました。空振りのたびに API 回数を使うため、大きな配布元では1時間の上限に達して「rate limit」になっていました。特に、ログインが拒否されて（組織の SSO など）認証なしで取得を続ける場合です。今はリポジトリにあるライセンスファイルだけを読みます。索引の内容は変わりません。
- **Bundled Catalog Drops Three Removed Skills / 配布元で削除された 3 件をカタログから削除** - `ce-compound-refresh`, `ce-promote` and `ce-test-xcode` were removed upstream from Compound Engineering on 2026-12-25 and can no longer be installed / Compound Engineering の上流で 2026-12-25 に削除されたため、同梱カタログからも削除しました。

## [0.2.81] - 2026-12-24

### Fixed

- **Install Asks Before Replacing Edited Copies / 編集したものへの再インストールは確認** - Installing from Browse (single, multi-select, plugin or curated set) over an existing copy with local edits, or one that cannot be verified, now asks first. **Keep Edited Items** is the default and installs only the rest. Before, it was overwritten without a question / 検索一覧からのインストール（1 件・複数選択・プラグインやおすすめセット）で、編集した、または確認できない既存のものがある場合は先に確認します。既定の **編集したものは残す** では、残りだけをインストールします。以前は確認なしで上書きしていました。

## [0.2.80] - 2026-12-24

### Fixed

- **Enter Keeps Your Edits / Enter では編集が残る** - In every dialog that can overwrite local edits, the keeping choice is now the first (default) button: bulk reinstall (**Reinstall Without Them**), group updates (**Keep Edited Items** / **Keep Them**), a skill update that would discard edits, single and Global Home file reinstall (**Keep My Copy**), renamed-upstream prompts and MCP server keys (**Keep Existing**). Before, pressing Enter as the dialog appeared overwrote the edits / ローカル編集を上書きし得る確認画面は、残す側を最初の（既定の）ボタンにしました。対象は一括再インストール、グループ更新、編集を失うスキル更新、1 件と Global Home のファイルの再インストール、改名の確認、MCP server key です。以前は、確認画面が出た瞬間に Enter を押すと編集が上書きされました。

## [0.2.79] - 2026-12-24

### Changed

- **Group ↻ Updates Only What Changed / グループの ↻ は変わった分だけ更新** - On Skills, Agents, Prompts, Instructions and Cursor Rules groups (Workspace and User / Global) the ↻ button checks upstream without writing and updates only changed copies. Edited copies and copies without a version record are asked about first, and **Reinstall All** is on the right-click menu next to **Update Changed Only**. Hook, MCP and plugin groups still reinstall everything after saying so / ワークスペースと User / Global の Skills・Agents・Prompts・Instructions・Cursor ルールのグループは、↻ で配布元を読み取りだけで確認し、変わったものだけを更新します。編集したものと版の記録がないものは先に確認します。右クリックには **変わった分だけ更新** と **すべて再インストール** があります。hook・MCP・プラグインのグループは、全件を入れ直すことを示してから再インストールします。
- **User / Global Skills Are Swapped Safely / User / Global のスキルも安全に入れ替え** - Changed skills are downloaded and verified beside the folder before the old copy is replaced, as workspace skills already were. Skills in synchronized, network or linked folders are left alone with the reason. Single files (including OneDrive ones) are written after a copy is saved / 変わったスキルは、ワークスペースと同じく、別の場所に取得して検証してから入れ替えます。同期・ネットワーク・リンク経由の場所のスキルは、理由を示して変更しません。1 ファイルの種類は（OneDrive 内も含め）控えを取ってから書き込みます。
- **Shared Skill Folder Lock With Agent Skills Ninja / Agent Skills Ninja とスキルフォルダのロックを共有** - Installs, updates, reinstalls and uninstalls of a skill folder wait for the other extension, and an interrupted update blocks both until its copy is handled. Both extensions need a version with this lock for full protection / スキルフォルダのインストール・更新・再インストール・アンインストールは、もう一方の拡張の書き換えと重ならないようにし、中断した更新の控えが残る間は両方とも書き換えません。両方の拡張がこのロックに対応した版で完全に保護されます。

### Fixed

- **Update Failing on a Briefly Locked Folder / 一瞬ロックされたフォルダで更新が失敗** - Moving the old skill folder is retried when antivirus or an indexer holds it for a moment, and launching VS Code from PowerShell 7 no longer makes the Windows location check time out / ウイルス対策や検索インデックスがフォルダを一瞬つかんでいる場合は、旧フォルダの移動をやり直します。PowerShell 7 から VS Code を起動した場合に、場所の確認が時間切れになる問題も直しました。
- **Removal and Reset Keep What You Approved / 削除と初期化で承認した内容だけを扱う** - A skill folder is removed only if it still matches what you were asked about, with no unsaved edits or unreadable files, and resetting the cache keeps the folders that hold recovery copies / 確認した内容から変わっている・未保存の編集がある・読み取れないファイルがあるスキルフォルダは削除しません。キャッシュの初期化では、復旧用の控えを残します。
- **Incomplete Install During a Reinstall / 再インストール中の不完全なインストール** - Reinstalling one resource no longer asks Reinstall / Delete while holding the folder lock: it retries, puts the old copy back and offers **Retry**. After a first install, Delete keeps a copy you changed in the meantime / 1 件の再インストールでは、フォルダをロックしたまま「再インストール／削除」を尋ねません。自動で再試行し、元のコピーを戻して **再試行** を出します。新規インストール後の「削除」は、その間に編集したコピーを残します。
- **Not-Found Install Releases the Folder at Once / 見つからないインストールはすぐにフォルダを解放** - The "not found" notification after an install no longer holds the shared folder lock until you answer it / インストール後の「見つかりません」の通知に答えるまで、共有フォルダのロックを持ち続けないようにしました。
- **Running Beside Agent Skills Ninja / Agent Skills Ninja と同時に使う場合** - Scans and watchers no longer list or write into the other extension's update staging folders, `.gitignore` sync waits longer for its shared lock, refusals name the owning extension and backup, and batch results say when items were kept because they changed meanwhile / もう一方の拡張が更新中に使う作業フォルダを一覧に出したり書き込んだりしないようにし、`.gitignore` の同期は共有ロックを長めに待ちます。拒否の理由には持ち主の拡張と控えの場所を示し、一括の結果には確認後に変わったため残した件数を出します。

## [0.2.78] - 2026-12-23

### Changed

- **Bulk Reinstall Starts at Once and Never Waits on a Notification / 一括再インストールはすぐ始まり、通知を待たない** - Every bulk reinstall shows cancellable progress immediately, refreshes the index itself and reports items it cannot resolve in the result. It no longer stops behind an "Update the index?" notification that hides after a few seconds. Retry is a button on the result. One bulk operation runs at a time / 一括再インストールはすぐに中止できる進捗を出し、インデックスは自分で更新して、解決できない項目は結果で知らせます。数秒で隠れる「インデックスを更新しますか？」の通知を待って止まることがなくなりました。再試行は結果の通知のボタンです。一括操作は同時に 1 つだけ実行します。
- **Bulk Reinstall Asks Before Overwriting Edits / 一括再インストールは編集を上書きする前に確認** - Edited or unverifiable resources are listed with "Overwrite and Reinstall" or "Reinstall Without Them". If GitHub cannot be reached or is rate limited, the run stops with the cause and changes nothing. Files that tools generate (`__pycache__`, `*.pyc`, `.DS_Store`) are no longer treated as edits by bulk, single or uninstall checks / 編集済み・確認できないリソースは一覧を示し、「上書きして再インストール」か「該当リソースを除いて再インストール」を選びます。GitHub に接続できない、またはレート制限中の場合は、原因を示して中止し、何も変更しません。`__pycache__`・`*.pyc`・`.DS_Store` などの生成ファイルは、一括・単体・アンインストールのどの確認でも編集とみなしません。
- **Icons and Row Buttons / アイコンと行のボタン** - Output regeneration uses the pencil icon and the update check the circular arrow; the row buttons are back in the positions they had before 0.2.77. The ↻ on the workspace Skills group also offers **Update Changed Only** / 出力の再生成は鉛筆、更新の確認は丸矢印のアイコンにし、行のボタンは 0.2.77 より前の並びに戻しました。ワークスペースのスキルグループの ↻ からは **変更分だけ更新** も選べます。

### Fixed

- **Restoring a Copy After a Failed Reinstall / 失敗した再インストールの復元** - Background metadata updates no longer write into a folder that is being replaced, restoring retries after a locked folder, and a copy that still could not be put back is reported at the next startup / 入れ替え中のフォルダにはメタデータの自動更新が書き込まないようにし、フォルダがロックされていた場合は復元をやり直します。それでも戻せなかったコピーは次の起動時に知らせます。

## [0.2.77] - 2026-12-23

### Added

- **Uninstall Without Needless Prompts / 無駄な確認のないアンインストール** - A new setting `resourceNinja.uninstallConfirmation` (`auto` by default, `always`, `never`). In `auto`, a resource that reinstalling would restore exactly (registered source, listed, not edited) moves to the Trash without asking, and the notification offers **Reinstall**; edited, local, removed or unverifiable resources are confirmed with the reason. Without a Trash (remote windows) you are always asked and the files are deleted for good / 新しい設定 `resourceNinja.uninstallConfirmation`（既定 `auto`、`always`、`never`）。`auto` では、入れ直せば元に戻るもの（配布元が登録済みで一覧にあり、未編集）は確認せずごみ箱へ移し、通知に **再インストール** を出します。編集済み・自作・上流から削除・確認できないものは理由を示して確認します。ごみ箱を使えない環境（リモート接続先）では必ず確認し、完全に削除します。
- **Uninstall Several Resources / まとめてアンインストール** - `Ctrl` / `Shift` selection works in both installed views, and **Select and Uninstall** in their `...` menu covers every kind. One confirmation names what cannot be restored and offers to move only the rest / 両方のインストール済みビューで `Ctrl` / `Shift` の複数選択ができ、`...` メニューの **選択してアンインストール** は全種別が対象です。確認は 1 回で、元に戻せないものの名前を示し、戻せるものだけを移すこともできます。

- **Search Installed Resources / インストール済みリソースを検索** - A search button on the workspace and User / Global views searches every installed resource of every kind by name, description and source in every workspace folder, shows its kind and location, and opens or previews it / ワークスペースと User / Global の両ビューに検索ボタンを追加しました。全ワークスペースフォルダーを含む全種別のインストール済みリソースを名前・説明・ソースで検索し、種別と場所を表示して、開くかプレビューできます。
- **Malformed Sidecar Values Are Ignored / サイドカーの壊れた値は無視** - A non-text name, source or description in `.skill-meta.json` no longer breaks the installed views or search / `.skill-meta.json` の name・source・description などが文字列でなくても、インストール済みビューと検索が壊れないようにしました。

- **Upstream Renames and Removals Are Followed / 上流の改名・削除に追従** - When an installed resource is gone upstream, the extension now says whether it was renamed or removed: first from a `skill-redirects.json` at the source repository root (`{"version":1,"redirects":[{"from":"...","to":"...","date":"YYYY-MM-DD"}]}`, applied only to installs older than the date) and from redirects in the bundled catalog, then from Git rename history, otherwise with a link to the last commit. A replacement is only proposed, never installed automatically. If an installed path now holds a different skill (for example `project-workspace` in `aktsmm/Agent-Skills`), bulk updates hold it and single updates and reinstalls ask first / インストール済みリソースが上流から無くなった場合に、改名か削除かを示します。配布元リポジトリ直下の `skill-redirects.json`（`{"version":1,"redirects":[{"from":"...","to":"...","date":"YYYY-MM-DD"}]}`、日付より前に入れたものにだけ適用）と同梱カタログの redirects を優先し、次に Git の改名履歴、どちらも無ければ最後のコミットへのリンクを示します。置き換えは提案するだけで、自動では行いません。同じパスが別のスキルになった場合（`aktsmm/Agent-Skills` の `project-workspace` など）は、まとめて更新では保留し、個別の更新・再インストールでは確認します。

- **AI Installs and Hooks Ask First / AI からのインストールと hook は確認する** - The install and add-source language model tools now show their own confirmation. Installing a hook, from the UI or by AI, states that its commands will run on this machine without asking again / AI 向けのインストール・ソース追加ツールは専用の確認を表示します。hook のインストールは、UI からでも AI からでも、そのコマンドが以後確認なしにこの PC で実行されることを示します。

### Changed

- **Clearer, Consistent Wording / 表記をそろえる** - "Uninstall" for resources ("Delete" only for files and sources), **Bundles** instead of Curated Install Sets, **Regenerate Resource Output**, **Edit When to Use**, Japanese settings headings, 「スキル」「共存」「ファイル マネージャー」, and no decorative emoji in notifications and tooltips, matching Agent Skills Ninja / リソースは「アンインストール」（「削除」はファイルとソースだけ）、「おすすめセット」は **バンドル**、**出力を再生成**、**使いどころ（When to Use）を編集**、設定見出しの日本語化、「スキル」「共存」「ファイル マネージャー」にそろえ、通知とツールチップの装飾絵文字をなくしました。Agent Skills Ninja と同じ表記です。

- **Easier Search and Recovery / 検索と失敗時の操作を改善** - Searches keep the score order and show "top 100 of N"; no match offers **Search on GitHub** and **Update Index**; "New search" moves below GitHub results; favorite actions show add or remove; installed rows open (double-click and preview button) instead of reinstalling; failures offer **Show Details** and **Retry**; index updates, adding a source and GitHub search can be cancelled; empty views show action buttons (with **Open Folder** when no folder is open) / 検索は一致度順を保ち「上位 100 / N 件」を表示します。0 件のときは **GitHub で検索** と **インデックスを更新** を出し、GitHub 検索の「新しい検索」は結果の下へ、お気に入りは追加／解除を状態に合わせて表示します。導入済みの行（ダブルクリックとプレビューのボタン）は再インストールではなく開きます。失敗には **詳細を表示** と **再試行** を付け、インデックス更新・ソース追加・GitHub 検索は中止できます。空の一覧には次の操作のボタン（フォルダー未オープン時は **フォルダーを開く**）を出します。

- **The Missing-Resource Warning Appears Once / 「インデックスに見つからない」警告は一度だけ** - Each missing item is warned about once, not again in other folders or later startups, and **Update** is not offered when updating cannot help (renamed, removed or unregistered source) / 同じ項目の警告は一度だけで、別のフォルダや次の起動では出しません。更新しても解決しない場合（改名・削除・ソース未登録）は **更新** を出しません。

- **Carried-Over Stale Updates Run Quietly / 持ち越した更新は静かに進める** - Sources left for a later startup by the 5-per-startup cap, and deferred rate-limit resumes of automatic updates, run without notifications and are dropped when stale updates are set to never / 1 回 5 件の上限で次の起動へ回したソースと、自動更新のレート制限後の再開は通知を出さず、古いソースの更新が `never` なら実行しません。

- **Bulk Work Stops Before the API Quota Runs Out / API 枠を使い切る前に一括処理を止める** - Bulk installs, reinstalls, update checks and source updates stop when GitHub reports that the quota is nearly spent, and show when it resets / 一括インストール・再インストール・更新確認・ソース更新は、GitHub の残り回数がわずかになると停止し、リセット時刻を表示します。

- **Bundled Catalog Cleanup / 同梱カタログの整理** - Removed 135 entries that no longer exist upstream (five were renames and were retargeted), retired `anthropics/claude-code` (its plugins moved out), added the `google/skills` plugin resources, and moved `Wirasm/PRPs-agentic-eng` to `Wirasm/prp`. A release check now verifies every bundled path upstream / 上流に無い 135 件を整理し（改名 5 件は新しい場所へ）、プラグインが移動した `anthropics/claude-code` を退役させ、`google/skills` の plugin リソースを追加し、`Wirasm/PRPs-agentic-eng` を `Wirasm/prp` へ変更しました。同梱の全パスが上流にあるかはリリース前に検査します。

### Fixed

- **Shared Sources Are No Longer Lost / 共有ソースが消えない** - With `useSharedSourcesManifest`, a save keeps every entry it does not know, deletes only sources you removed, and never re-adds a source another writer removed (also not through a bundled preset). Each extension keeps its own preset include paths and scanner, and the sibling's scan time no longer makes sources look stale again / `useSharedSourcesManifest` 利用時、保存は知らないエントリを残し、自分で削除したソースだけを消し、他で削除されたソースは（同梱プリセットからも）戻しません。プリセットの対象パスと scanner は拡張ごとに保ち、相手の走査時刻で古いと判定し直すこともありません。

- **Concurrent Updates No Longer Overwrite Each Other / 並行した更新が上書きし合わない** - Scan results are applied to the latest saved index, which is written atomically / 走査結果は保存済みの最新インデックスへ反映し、アトミックに書き込みます。

- **Bulk Reinstall Handles Missing Sources / 一括再インストールの失敗を修正** - An unregistered source no longer stops the recovery with "Source not found", group reinstalls offer the same index recovery as **Reinstall All**, and failures record the resource kind ([#10](https://github.com/aktsmm/vscode-agent-resources-ninja/issues/10)) / 未登録のソースで「Source not found」になって止まらず、グループの再インストールも **すべて再インストール** と同じくインデックス更新を提案し、失敗にはリソース種別を記録します。

- **Faster User Resource Scan / ユーザーリソースの走査を高速化** - Files are read in parallel without opening a document for each / ファイルごとにドキュメントを開かず、並列に読み込みます。

- **Packaging Fails on Type Errors / 型エラーがあるとパッケージできない** - `vscode:prepublish` now runs the type check and lint, and CI runs on pull requests / `vscode:prepublish` で型検査と lint を実行し、PR では CI を実行します。

- **Uninstall Keeps Other Skills in View / 他のスキルを巻き込むアンインストールを明示** - A folder that holds other installed skills, or is itself a skills folder (a `SKILL.md` directly in it), names them in the confirmation, and **Reinstall** no longer overwrites a copy installed again in the meantime / 中に別のインストール済みスキルがあるフォルダや、直下に `SKILL.md` があってスキル置き場そのものになっているフォルダは、確認で内側を示します。通知の **再インストール** は、その間に入れ直されたコピーを上書きしません。

- **Sources Left Unchanged Are Named / 更新されなかったソースを表示** - A manual index update lists sources kept because the scan returned nothing or their scanner is not supported, instead of reporting them as updated / 手動のインデックス更新は、走査結果が 0 件で保持したソースや未対応の走査方式のソースを名前で示し、更新済みとして扱いません。

- **Output Settings Follow Agent Skills Ninja / 出力設定を Agent Skills Ninja から引き継ぐ** - When `instructionFile`, `outputFormat` / `useRefOutput`, `refCatalogFormat` or `autoUpdateInstruction` is not set here, values you explicitly set for Agent Skills Ninja are used (its `outputFormat: none` writes nothing) / `instructionFile`・`outputFormat` / `useRefOutput`・`refCatalogFormat`・`autoUpdateInstruction` をこちらで指定していない場合は、Agent Skills Ninja で明示した値を使います（`outputFormat: none` は書き出さない）。

- **Removing the Plaintext Token Keeps the Stored One / 平文トークンを消しても保存済みは残る** - Emptying `resourceNinja.githubToken` no longer deletes the SecretStorage token; startup offers to remove leftover plaintext, and only **Clear Stored and Configured GitHub Token** removes both / `resourceNinja.githubToken` を空にしても SecretStorage のトークンは消しません。残った平文は起動時に削除を提案し、両方を消すのは **保存・設定済み GitHub トークンをクリア** だけです。

- **Bulk Reinstall Keeps Copies That Fail / 一括再インストールは失敗してもコピーを残す** - Reinstall All, group and multiple-selection reinstall keep a copy before removing, put it back when the download fails or is incomplete (with hook registrations), and keep separately installed child skills / すべて再インストール・グループ・複数選択の再インストールは、削除前にコピーを控え、取得に失敗・不完全なら（hook の登録も含めて）元に戻します。別途インストールした子スキルは残ります。

- **Unsaved Edits Are Seen Through Links / リンク経由の未保存の編集も検出** - A file opened through a junction, symlink or short path now counts as unsaved for uninstall, reinstall, updates and Codex instructions / ジャンクション・シンボリックリンク・短いパス経由で開いたファイルの未保存の編集も、アンインストール・再インストール・更新・Codex の指示の書き込みで検出します。

## [0.2.76] - 2026-12-02

### Fixed

- **A Slow gh CLI No Longer Silently Leaves GitHub Calls Unauthenticated / gh CLI の起動が遅くても GitHub 呼び出しが黙って未認証にならない** - On a PC where starting a process takes tens of seconds, the 5-second limit on `gh auth token` always expired, so GitHub was called without a credential (60 requests per hour) and updates failed with a rate-limit error. The gh lookup now waits up to 60 seconds, shares one lookup between concurrent callers, and reuses the result for 60 seconds. After a timeout it backs off for 2 minutes instead of waiting again on every call, shows one warning per session, and no longer reports a slow gh as "not installed". A gh that is not logged in is remembered for 15 seconds, so a refresh over many sources does not start it once per request. A token GitHub rejects with 401 is read again, a successful account switch resets the cache, and **Show GitHub Authentication Status** always re-reads gh. A request that is already running still waits for gh no longer than 5 seconds; the lookup finishes in the background / プロセスの起動に数十秒かかる PC では、`gh auth token` の 5 秒制限が常に切れ、GitHub が資格情報なし（1 時間 60 回）で呼ばれて、更新が rate limit で失敗していました。gh の取得は最大 60 秒待ち、並行する呼び出しで 1 回の取得を共有し、結果を 60 秒再利用します。timeout 後は呼び出しごとに待ち直さず 2 分間待機し、警告を 1 セッションに 1 回だけ表示し、遅い gh を「未導入」とも案内しません。gh が未ログインなどで答えを返さなかった場合は 15 秒だけ覚えておき、多数の source を更新するときにリクエストごとに gh を起動しません。GitHub が 401 で拒否した token は再取得し、アカウント切り替えに成功するとキャッシュを捨て、**GitHub 認証状態を表示**は常に gh を読み直します。実行中のリクエストが gh を待つのは従来どおり最大 5 秒で、取得は裏で続きます。

- **Leftover Shared-Folder Lock Staging Files Are Cleaned Up / 共有フォルダーに残るロックの一時ファイルを掃除する** - Processes killed while taking the shared index lock left `index.lock.<id>` and `index.lock.refresh-<id>` files in the shared `agent-ninja` folder, and nothing removed them. After the lock is acquired, once per process, files with exactly those names that are more than 24 hours old are deleted (at most 20 per run, errors ignored). `index.lock` itself, `.reclaim-` files, folders and any other name are never touched. The rule is identical to the one in Agent Skills Ninja, and the task no longer starts if the lock was lost during the cleanup / 共有ロックの取得中に終了させられたプロセスが、共有 `agent-ninja` フォルダーに `index.lock.<id>` と `index.lock.refresh-<id>` を残し、誰も削除していませんでした。ロック取得後、プロセスごとに 1 回、この名前に完全一致して 24 時間より古いファイルを削除します（1 回につき最大 20 件、エラーは無視）。`index.lock` 本体、`.reclaim-` ファイル、フォルダー、その他の名前には触れません。規則は Agent Skills Ninja と同一で、掃除中にロックを失った場合は処理を開始しません。

## [0.2.75] - 2026-12-01

### Fixed

- **Resource Folders Inside A Skill No Longer Trip The Scan Depth Limit / skill 内のリソースフォルダーがスキャンの深さ上限に引っかからない** - Reaching the scan depth limit (3 levels) was reported as "some skills may not have been found" even when the deep folder was only a skill's own `scripts` or `assets`. The scan now looks below the limit before reporting it: if the whole subtree can be read within a small budget and holds no `SKILL.md`, the scan counts as complete. A skill really nested too deep, an unreadable folder, or a tree beyond the budget is still reported / スキャンの深さ上限（3 階層）に達すると、深いフォルダーが skill 自身の `scripts` や `assets` だけでも「一部の skill を検出できていない可能性」と報告していました。上限の先を確認してから報告するようにし、小さな読み取り上限の範囲で部分木をすべて読めて `SKILL.md` がなければ、スキャンは完了として扱います。実際に深すぎる位置にある skill、読めないフォルダー、上限を超える大きさの部分木は、従来どおり報告します。

- **A Spent Rate-Limit Resume Record Is Finally Removed / 使い切った rate limit 再開記録がやっと削除される** - When the automatic resume after a GitHub rate limit had already been tried once, the record stayed in the shared folder forever: the cleanup named the current window as its owner, but nobody had claimed the record, so it never matched. Every startup then logged "Automatic rate-limit resume is exhausted" again. The cleanup now uses the owner exactly as read from the record (an unclaimed record has none), so the record is removed once and the warning stops. The deferred sources are still refreshed by **Update Index** / GitHub のレート制限後の自動再開を 1 回使い切った記録が、共有フォルダーに残り続けていました。削除処理が「現在のウィンドウ」を所有者として指定していましたが、その記録は誰も claim していなかったため、一致せず消えませんでした。そのため起動のたびに「Automatic rate-limit resume is exhausted」が出ていました。記録から読み取った所有者（claim されていなければなし）をそのまま使うようにしたので、記録は 1 回で削除され、警告も止まります。保留された配布元は、これまでどおり **Update Index** で更新できます。

- **Quieter Startup Skill Update Check / 起動時の skill 更新確認の通知を整理** - The startup check no longer counts your own skills (no upstream) as "not checkable", so the warning only appears for remote skills that really could not be compared. A changed skill inside a OneDrive, Dropbox or Google Drive folder, which the extension can never update, is no longer offered in the Update All prompt (which ended as "skipped 1"); it is listed once per check interval as a read-only notice and in the manual check result with the reason. A skill folder nested deeper than the scan limit no longer keeps the 14-day clock from advancing at every startup: the check backs off for the same interval and says that some skills may not have been found, while a network or scan failure still retries at the next startup. The manual check always runs and now shows each kind of count separately / 自作の skill（配布元なし）を「確認不能」に数えなくなり、警告は、比較できなかったリモート skill がある場合だけ出ます。OneDrive・Dropbox・Google Drive 配下にある、拡張機能からは更新できない変更済み skill は、「まとめて更新」の案内（結果は「スキップ 1 件」）に出さず、確認間隔ごとに 1 回の読み取り専用の通知として表示し、手動確認の結果にも理由つきで表示します。スキャンの深さ上限を超える階層の skill フォルダーがあっても、毎回の起動で 14 日の時計が進まない状態にならず、同じ間隔だけ再確認を控えたうえで、一部の skill を検出できていない可能性を案内します。ネットワークやスキャンの失敗は従来どおり次回の起動で再試行します。手動確認は常に実行され、件数は種類ごとに分けて表示します。

## [0.2.74] - 2026-11-27

### Changed

- **Large Skill Files Can Be Updated / 大きいファイルを含むスキルも更新できる** - A skill with files above 20 MiB (up to 100 MiB per file, 500 MiB in total) is no longer refused. Between two looks at the same file it is compared by size and modification time instead of being read into memory, and against upstream it is streamed into its Git blob id, so installs record a baseline and a saved edit of a large file is still found. Just before the switch, large files that are part of upstream are streamed once more, so a same-size, same-time rewrite stops the update. A large file has no text preview; it is listed as "cannot be previewed" when it differs from upstream. Anything above the caps is still refused before anything is written, and is shown as skipped / 20 MiB を超えるファイル（1 ファイル 100 MiB、合計 500 MiB まで）を含むスキルも、拒否されなくなりました。同じファイルを時間を置いて比べるときは、メモリに読み込まず、サイズと更新時刻で比べます。配布元とは Git blob ID をストリーミングで計算して照合するため、インストール時に比較基準を記録でき、大きいファイルの保存済みの編集も検出できます。入れ替えの直前には、配布元に含まれる大きいファイルをもう一度ストリーミングで照合するため、サイズも更新時刻も同じ書き換えは更新を中止します。大きいファイルにはテキスト差分がなく、配布元と異なる場合は「差分を表示できません」と表示します。上限を超えるものは、何も書き込まずに従来どおり拒否し、失敗ではなくスキップとして表示します。

### Fixed

- **Independent Child Skills Are Carried Over / 独立した子スキルを引き継ぐ** - A folder inside a skill that upstream does not ship and that holds a skill of its own (a `SKILL.md` and a `.skill-meta.json` naming the skill and its source) is no longer a saved local edit. It is copied byte for byte into the new copy after the new version is verified, so the update no longer needs the overwrite confirmation, **Update All** no longer skips the parent, and the child no longer ends up only in the retained old copy. The confirmation says how many are carried. A folder without such a sidecar stays a local addition, and an update that would collide with the path of a carried child stops before staging / スキルの中にある、配布元にないフォルダーのうち、自分の skill（`SKILL.md` と、skill 名と配布元を持つ `.skill-meta.json`）を持つものは、保存済みのローカル編集として扱わなくなりました。新しい版を検証した後に、バイト単位で新しいコピーへ引き継ぐため、上書きの確認は不要になり、**まとめて更新** も親をスキップせず、子が旧コピー側にだけ残ることもありません。確認画面に引き継ぐ件数を表示します。同様の管理情報がないフォルダーは従来どおりローカル追加として扱い、引き継ぐ子スキルと同じパスを新しい版が使う場合は、ステージングの前に更新を中止します。

- **A Brief File Lock No Longer Undoes a Finished Update / 一時的なファイルロックで完了した更新が失敗扱いにならない** - After the new copy is verified, the update removes its recovery record. On Windows, antivirus or an indexer can hold that file for a moment, which turned a successful switch into "recovery required". Removing the record now retries a few times with a short delay for temporary lock errors only; any other error, or a lock that does not clear, still stops as before / 新しいコピーを検証した後、更新は復旧用の記録を削除します。Windows ではウイルス対策やインデクサーがこのファイルを一時的に掴むことがあり、成功した入れ替えが「復旧が必要」になっていました。一時的なロックによるエラーに限り、短い間隔で数回再試行するようにしました。それ以外のエラーや、解消しないロックは従来どおり停止します。

- **A Slow Share Check Is Retried and Explained / 共有確認が遅いときは再試行し、理由を分かりやすく表示する** - Before an update, Windows is asked whether the skill folder is shared. That query can occasionally time out on a cold start, which blocked the update with only a generic failure. It is now tried once more, and if it still fails the update stops before anything is written with "Could not check whether this location is shared; try again" / 更新の前に、Windows へスキルのフォルダーが共有されているかを問い合わせます。この問い合わせは、起動直後などにまれにタイムアウトし、一般的な失敗表示のまま更新が止まっていました。もう一度だけ試し、それでも失敗した場合は、何も書き込まずに「この場所が共有されているか確認できませんでした。しばらくしてからもう一度お試しください」と表示して中止します。

## [0.2.73] - 2026-11-27

### Added

- **Detected Skill Folders / 標準 skill フォルダーの自動検出** - `.github/skills`, `.agents/skills` and `.claude/skills` that already hold a `SKILL.md` and are not configured are now listed in Installed Skills and offered in the install-target picker for skills. They are display and an explicit target only: not added to the generated skill list, `.gitignore` management, install metadata, updates or reinstall, and a folder reached through a symbolic link is never detected. Turn it off with `resourceNinja.autoDetectWorkspaceSkillRoots` / 設定されていない `.github/skills`・`.agents/skills`・`.claude/skills` に `SKILL.md` があれば、インストール済みスキルに表示し、スキルのインストール先の選択にも出します。表示と明示的なインストール先だけで、生成されるスキル一覧・`.gitignore` の管理・インストール情報・更新・再インストールには含めません。シンボリックリンク経由のフォルダーは検出しません。`resourceNinja.autoDetectWorkspaceSkillRoots` で止められます。

### Changed

- **Single Skill Reinstall Keeps the Current Copy / 1 件のスキル再インストールは現在のコピーを残したまま** - Reinstalling one workspace skill now downloads and verifies upstream in a staging folder first, shows the differences, asks before overwriting saved edits, and swaps it in; a failure restores the previous copy or keeps a backup. A skill with no recorded baseline is bound to its exact index entry, and a copy that already matches upstream is reported as unchanged. Reinstall All, group and multiple-selection reinstall keep the trash-first repair behavior / ワークスペースのスキルを 1 件再インストールするときは、先に配布元を検証用フォルダーへ取得・検証し、差分を表示し、保存済みの編集を上書きする前に確認してから入れ替えます。失敗時は元のコピーを復元するか、バックアップを残します。比較基準のないスキルはインデックスの正確な項目に結び付け、配布元と同じ内容なら変更なしと表示します。まとめて・グループ・複数選択の再インストールは、従来どおりごみ箱へ移してから入れ直す修復操作です。
- **Single Reinstall Of A Plain File Keeps The Current Copy / 1 ファイルの再インストールは現在のコピーを残したまま** - Reinstalling one agent, prompt, instruction or cursor rule saves the current file and its metadata first, downloads and verifies upstream, and overwrites only then, after a confirmation. If anything fails or the install is incomplete, both are written back and verified; if that cannot be verified the saved copy is kept and its location shown. Unsaved editor changes, a change after the check, a link, a file above 5 MiB or a changed destination stop it before anything is written / エージェント・プロンプト・Instructions・Cursor ルールを 1 件再インストールするときは、先に現在のファイルとメタデータを保存し、配布元を取得・検証してから、確認のうえで上書きします。失敗または不完全な場合は両方を書き戻して検証し、確認できないときは保存したコピーを残して場所を表示します。未保存の編集、確認後の変更、リンク、5 MiB 超のファイル、保存先の変更がある場合は、書き込む前に中止します。
- **Single Reinstall Is Refused Where No Safe Replacement Exists / 安全に置き換えられない対象の 1 件再インストールは中止** - Reinstalling a single hook, MCP config or plugin, or a skill outside the workspace (user or global), no longer removes the current copy first. It stops with the reason before changing anything; Reinstall All or uninstall and install again remain available. See `docs/changed-only-updates.md` / 1 件のフック・MCP 設定・プラグイン、またはワークスペース外（ユーザー／グローバル）のスキルを再インストールするとき、先に現在のコピーを削除しなくなりました。理由を示して何も変更せずに中止します。まとめて再インストール、または削除してからのインストールは引き続き使えます。詳細は `docs/changed-only-updates.md` を参照してください。

### Fixed

- **Installs and Updates No Longer Overlap / インストールと更新が同じフォルダーで重ならない** - A skill install, a reinstall and an update now claim their folder, and a parent or child folder, inside one extension host. A second operation on an overlapping path stops before writing anything and says another install or update is running. A skill whose interrupted update still has a retained copy is not installed over until the recovery record is cleared / スキルのインストール・再インストール・更新は、1 つの拡張ホスト内で対象フォルダーと親子関係のフォルダーを占有します。重なる 2 つ目の操作は、何も書き込まず、別のインストールまたは更新の処理中であることを示して中止します。中断された更新の保管コピーが残っているスキルには、復旧記録を解除するまでインストールしません。

## [0.2.72] - 2026-11-21
### Added

- **Instructions for Codex and Claude Code / Codex・Claude Code 向け Instructions** - When every selected resource is an instruction, **Install Resource** can install to `.claude/rules/` (Claude Code) or to an `instructions/` folder next to `AGENTS.md` (Codex), in the workspace or, as an explicit choice, in your personal `~/.claude` / `$CODEX_HOME`. A preview shows the files and the `AGENTS.md` change first. Codex gets one managed link block (not a file list; it is not auto-loaded and `applyTo` is not applied); text outside the markers is preserved, `AGENTS.override.md` is never edited, reinstalling does not duplicate the block, and removing the last instruction removes only that block. For Claude Code, `applyTo` becomes `paths` only when the meaning is the same; anything unclear is not installed unless you choose an always-loaded rule / 選択したリソースがすべて Instructions のとき、**Install Resource** から `.claude/rules/`（Claude Code）または `AGENTS.md` と同じ階層の `instructions/`（Codex）へインストールできます。保存先は Workspace、または明示選択の個人用 `~/.claude` / `$CODEX_HOME` です。事前にファイルと `AGENTS.md` の変更をプレビューします。Codex にはファイル一覧ではなく管理リンクのブロックを1つ追加し（自動読込ではなく、`applyTo` も適用されません）、マーカー外の本文は保持し、`AGENTS.override.md` は変更せず、再インストールでブロックは重複せず、最後の Instructions を削除したときだけそのブロックを外します。Claude Code では `applyTo` を意味が一致する場合だけ `paths` に変換し、不明なものは常時適用ルールとして入れると選ばない限りインストールしません。
- **Destination Names, Paths and States / 保存先の名前・実パス・状態** - The install picker names each destination like the side view and shows its real path and state: empty and created on first install, browse only, or read-only. The side view shows the same state / インストール先の選択画面が、サイドビューと同じ名前と実パス、状態（空で初回作成／閲覧のみ／読み取り専用）を表示します。サイドビューにも同じ状態を表示します。
- **`legacyUserProfileInstallTarget` Setting / 設定 `legacyUserProfileInstallTarget`** - Turns the old VS Code User Profile back on as a destination for new installs and new files / 旧 VS Code User Profile を新規インストール／新規作成の保存先候補に戻します。

### Changed

- **Old VS Code User Profile Is Hidden From New Installs / 旧 User Profile を新規インストール候補から既定で除外** - The user-data folder (for example `%APPDATA%\Code\User\instructions`, `User\prompts`) is no longer offered for new installs and new files unless `legacyUserProfileInstallTarget` is on. Files there stay visible and are never moved or deleted. When `defaultInstallTarget` is `userData`, the install asks you to choose a destination instead of writing elsewhere. Workspace and a configured Global Resource Home are unchanged / user-data フォルダー（例: `%APPDATA%\Code\User\instructions`、`User\prompts`）は、`legacyUserProfileInstallTarget` を有効にしない限り新規インストールと新規作成の候補から外れます。既存ファイルは表示され、移動も削除もしません。`defaultInstallTarget` が `userData` の場合は、別の場所へ書かずに保存先の選び直しを案内します。Workspace と設定済みの Global Resource Home は変わりません。

### Fixed

- **Reinstall Never Deletes Then Writes Elsewhere / 再インストールで削除後に別の場所へ書かない** - A reinstall of a user or global resource now stops before removing anything when the install would write outside the folder the copy was found in. Instructions installed for Claude Code or Codex in the workspace are not reinstalled into the Copilot folders / User／Global のリソースの再インストールは、元のコピーが見つかったフォルダーの外へ書く場合、何も削除せずに中止します。ワークスペースの Claude Code／Codex 向け Instructions も Copilot のフォルダーへは再インストールしません。

## [0.2.71] - 2026-11-19

### Added

- **Interrupted Update Notice / 中断された更新の通知** - When the extension activates, it checks for recovery records associated with open local workspaces and shows their locations without modifying files. Restoration and cleanup remain manual / 拡張機能の有効化時、開いているローカル workspace の復旧記録を確認し、ファイルを変更せず保存先を表示します。復元と整理は手動で行います。

### Changed

- **Upgrade Checks Update Changed Skills Only / アップグレード時は変更された skill だけを確認・更新** - After an extension version change, the configured check compares the first local workspace's installed remote skills with their recorded upstream revisions. Only changed skills are offered, and replacing them requires confirmation; installs without a baseline remain untouched by automatic checks. An explicitly started manual check can offer a confirmed first sync for eligible legacy installs. The separate periodic check keeps its existing scope / 拡張機能のバージョン変更後、最初のローカル workspace の remote skill を記録済み revision と比較します。変更が確認された skill だけを候補にし、置換前に確認します。比較基準のないインストールは自動確認では変更しません。手動で確認を開始した場合に限り、対象条件を満たす旧インストールを初回同期できます。別の定期確認の対象範囲は従来どおりです。

### Fixed

- **Safer Reference Installation / 参照メモの安全なインストール** - Installation no longer overwrites an existing reference, even from the same source. Reinstall also rejects a destination that changed after confirmation / 同じソースの参照メモでも、インストール時に既存ファイルを上書きしません。再インストール時は、確認後に保存先が変わった場合も拒否します。
- **Updated Skill Metadata / 更新した skill のメタデータ** - Changed skill updates and manual first synchronization refresh the staged metadata from the downloaded skill before replacement / 変更分の更新と手動の初回同期では、置換前に取得した skill からメタデータを更新します。
- **Browse Reference Targets / Browse の参照メモの操作先** - Global Home reference notes are identified by source and path, and both Browse reinstall actions confirm and revalidate the destination. Ambiguous or stale targets are not replaced / Global Home の参照メモを取得元とパスで識別し、Browse の両再インストール操作で保存先を確認・再検証します。曖昧または古い対象は置換しません。
- **Reinstall Batch Failures Keep Their Actual Outcome / 再インストール一括処理の未着手結果を正しく分類** - Items that did not start or returned without a typed result are no longer reported as missing from the index. They retain a generic failure classification instead of inflating the `not found` count / 未着手、または型付き結果を返さなかった項目を、インデックス未検出として報告しないようにしました。`not found` 件数を誤って増やさず、汎用の失敗として記録します。

## [0.2.70] - 2026-11-19

### Added

- **Update Changed Workspace Skills / 変更分のワークスペース skill を更新** - About every 14 days (when the extension activates in a workspace) or on **Check Workspace Skill Updates**, skills whose upstream changed are detected without writing anything. The notification offers **Update All** (changed skills without local edits) and **Details** (per-skill diff and individual update; overwriting saved local edits asks first). Closing it changes nothing. The new version is verified before the switch and the old one is restored on failure, or kept with its location shown. Shared, synchronized, network and linked locations are excluded / 約 14 日ごと（ワークスペースで拡張機能が有効化されたとき）または **ワークスペース skill の更新を確認** で、配布元が変わったスキルを何も書き込まずに検出します。通知から **まとめて更新**（ローカル編集のない変更分）と **詳細**（差分表示と 1 件ずつの更新。保存済みのローカル編集の上書きは先に確認）を選べ、閉じても何も変更しません。新版を検証してから入れ替え、失敗時は旧版を復元するか、保管先を示して残します。共有先・同期先・ネットワーク・リンク経由の場所は対象外です。
- **Reference Notes, Read On Demand / 参照メモ（必要なときだけ読む）** - Repository authors can mark files as on-demand reference notes with `.github/references/*.md` or an explicit `.github/references/references.json` list (never inferred from the file name, prose or `syncToGlobal`). They appear as a separate **Reference** kind and install only to `<Global Resource Home>/references/` with the exact file name; workspace installs are refused, a different file at the destination is not overwritten, and an earlier instruction copy is left for you to review. Generated instruction output never lists them / リポジトリ作者は `.github/references/*.md` または `.github/references/references.json` の明示リストでファイルを参照メモに指定できます（ファイル名・本文・`syncToGlobal` からは推測しません）。独立した **参照メモ** 種別として表示され、`<Global Resource Home>/references/` へ元のファイル名のままインストールします。ワークスペースへのインストールは拒否し、保存先の別ファイルは上書きせず、以前のインストラクションのコピーは確認のため残します。生成されるインストラクション出力には載りません。

### Fixed

- **Remember View Options per Profile / ビューの絞り込みをプロファイルに保存** - Filter and sort choices now follow the VS Code profile across workspaces. Existing workspace choices are imported only when no profile choice exists, and explicit resets remain saved; the choices are not registered for Settings Sync / 絞り込みと並べ替えの選択を VS Code プロファイル単位で保存します。既存のワークスペース設定はプロファイルに選択がない場合だけ引き継ぎ、明示的な初期化も保存します。Settings Sync には登録しません。
- **Install Baselines Match Their Downloads / インストールの比較基準と取得内容を一致** - When a baseline is available, supported resource installs use its exact commit and record it only if the installed bytes match the complete Git object. Symlinks, submodules and incomplete or unverified copies have no baseline / 対応リソースのインストールで比較基準を取得できた場合は、そのコミットから取得し、実際の内容が Git object 全体と一致した場合だけ記録します。シンボリックリンク、サブモジュール、不完全・未検証のコピーには記録しません。
- **Batch Reinstalls Stop at GitHub Rate Limits / 一括再インストールは GitHub のレート制限で停止** - A rate limit stops further batch requests and retries, preserving the results of attempted and unstarted resources / レート制限を受けた場合は、そのバッチの追加取得と再試行を止め、処理済みと未着手の結果を保持します。

## [0.2.69] - 2026-10-28

### Fixed

- **Local-only skills no longer count as reinstall failures / 配布元のないローカルスキルを再インストールの失敗として数えない** - "Reinstall All Workspace Skills" (including Update Changed Only) treated skills you created yourself, which have no recorded upstream, as "not found" failures. They are now left untouched, counted separately and never trigger the failure warning, and are no longer offered in the reinstall picker / 「ワークスペースのスキルを一括再インストール」（変更分だけ更新を含む）が、自作などで配布元の記録がないスキルを「見つからない」失敗として扱っていました。これらは変更せず別カウントにし、失敗の警告を出しません。再インストールの選択画面にも表示しません。

## [0.2.68] - 2026-10-26

### Added

- **Update Changed Only for Workspace Skills / ワークスペースのスキルを変更分だけ更新** - "Reinstall All Workspace Skills" now offers **Update Changed Only** next to Reinstall. It compares each skill's upstream folder with the revision recorded when it was installed and replaces only the skills that changed; a skill with no recorded baseline is reinstalled once to record one, and a failed check never skips a skill. Installs now record that baseline (`sourceRevision` in `.skill-meta.json`, the same field Agent Skills Ninja uses). Reinstall stays as the repair path that replaces everything. See `docs/changed-only-updates.md` for the per-kind decisions and what is not covered yet / 「ワークスペースのスキルを一括再インストール」に、再インストールと並べて「変更分だけ更新」を追加しました。各スキルの配布元フォルダーを、インストール時に記録した revision と比較し、変わったスキルだけを入れ直します。基準が記録されていないスキルは、基準を記録するために 1 回入れ直します。確認に失敗したスキルをスキップすることはありません。インストール時に、この基準（`.skill-meta.json` の `sourceRevision`。Agent Skills Ninja と同じフィールド）を記録するようになりました。すべてを入れ直す再インストールは、修復用としてそのまま残ります。種別ごとの判断とまだ対象外の範囲は `docs/changed-only-updates.md` を参照してください。

### Changed

- **User/Global Output Writes Share the Sibling's Writer Lock / ユーザー/グローバル出力の書き込みを姉妹拡張と同じロックで直列化** - Updating a user/global instruction file or reference catalog now runs under the shared store lock that Agent Skills Ninja already takes for the same files, so two extension hosts no longer interleave a read-modify-write. If the other extension holds the lock past the retry budget, or the lock is lost before the write, the update ends as `locked` with every existing byte untouched and is retried by the next automatic update. Workspace outputs are unchanged. See `docs/output-write-locking.md` / ユーザー/グローバルの instruction ファイルや参照カタログの更新は、Agent Skills Ninja が同じファイルに対してすでに取っている共有ストアのロックの下で実行します。2 つの拡張ホストが読み取り・変更・書き込みを交互に実行することがなくなります。相手が再試行の上限を超えてロックを保持している場合や、書き込み前にロックを失った場合は、既存のバイトを一切変えずに `locked` で終了し、次の自動更新で再試行します。ワークスペースの出力は変わりません。詳細は `docs/output-write-locking.md` を参照してください。

## [0.2.67] - 2026-10-26

### Added

- **Preview Before a Batch Failure Draft Opens / 一括失敗の下書きを開く前にプレビュー** - Choosing Report Bug on a batch reinstall failure now first shows the exact issue title and body in a confirmation dialog, and the GitHub draft opens only after you choose Open GitHub Draft. The diagnostics also count the failed resources by a fixed kind list and the failed stages by a fixed stage list; anything outside the lists is counted as `other`, so resource names, paths and raw errors still never reach the draft / 一括再インストールの失敗通知で「バグ報告」を選ぶと、まず Issue のタイトルと本文を確認ダイアログに表示し、「GitHub の下書きを開く」を選んだ場合だけ下書きを開きます。診断には、失敗したリソースを固定のリソース種別リスト、失敗した段階を固定の段階リストで数えた件数が加わります。リスト外の値は `other` として数えるため、リソース名・パス・生のエラーが下書きに入ることはありません。
- **Release Gates for the Built VSIX / 生成済み VSIX のリリース gate** - `npm run verify:vsix` installs the built VSIX into a temporary profile with the VS Code CLI, reads it back, and compares the installed compiled entrypoint, both NLS files and the resource index with the VSIX bytes; `npm run test:locales` runs the Extension Host smoke test in English and Japanese, each in its own isolated directories; the release hygiene test rejects a development bundle that still points at a sourcemap. Negative tests prove a changed, missing or development asset is reported / `npm run verify:vsix` は生成済み VSIX を一時プロファイルへインストールして読み戻し、インストールされたコンパイル済みエントリポイント、NLS 2 ファイル、リソースインデックスを VSIX のバイト列と比較します。`npm run test:locales` は Extension Host の smoke test を英語と日本語で、それぞれ隔離したディレクトリで実行します。リリース衛生テストは、sourcemap を参照する開発用バンドルを拒否します。変更・欠落・開発用の資産が検出されることを否定テストで確認しています。

### Fixed

- **Japanese Extension Host Smoke Passes / 日本語の Extension Host smoke が通る** - Two smoke assertions only accepted the English tool messages, so the Japanese run failed although the product answered correctly in Japanese. They accept both languages now / 2 件の smoke の検証が英語のツール応答しか受け付けず、製品が日本語で正しく応答していても日本語の実行が失敗していました。両方の言語を受け付けるようにしました。

## [0.2.66] - 2026-10-26

### Added

- **Skills Inside Skills Are Grouped Under Their Parent / スキル内のスキルを親の下にまとめる** - A skill folder that sits inside another skill folder (for example `deploy-model/capacity`) is now shown as a child of that parent in the Installed and User-Global views instead of a separate entry with a long relative path. A contained skill is not counted as unregistered and is left out of the generated skill lists, so the tree and the instruction block share one rule. When a filter hides the parent, the child stays visible at the top level; a parent row shows how many skills it holds / SKILL.md を持つフォルダーの中にさらに SKILL.md を持つフォルダー（例: `deploy-model/capacity`）がある場合、Installed / User-Global ビューで長い相対パスの別項目として並べず、親スキルの子として表示します。内包スキルは未登録として数えず、生成するスキル一覧にも載せないため、ツリーと instruction block が同じ規則を使います。絞り込みで親が非表示になった場合、子は最上位に表示されます。親の行には内包スキルの件数を表示します。

### Fixed

- **Gitignore Scan Races No Longer Read as Corrupt Metadata / Gitignore 走査中の競合を「メタデータ不正」と表示しない** - A skill folder replaced or locked while the Gitignore synchronizer was scanning (`ENOENT`, `EBUSY`, `EPERM`) was reported as `.skill-meta.json is corrupt`, which pointed users at the wrong cause. Only unparsable or incomplete metadata is reported that way now; a folder that changed during the scan and file access failures get their own wording, and the cause is detected without relying on `instanceof Error` / Gitignore 同期の走査中にスキルフォルダーが入れ替わったりロックされたりした場合（`ENOENT`、`EBUSY`、`EPERM`）も「`.skill-meta.json` が壊れている」と表示され、原因が逆に伝わっていました。この表示は解析できない・不完全なメタデータに限り、走査中のフォルダー変更とファイルアクセスの失敗は別の文言で表示します。原因の判定は `instanceof Error` に依存しません。

## [0.2.65] - 2026-10-26

### Added

- **Codex Home in the Tree / Codex ホームをツリーに表示** - With `showAlternateGlobalHomes` on, `~/.codex/skills` now appears as a read-only "Codex (~/.codex)" group next to the other known homes. Only the `skills` folder is scanned, so Codex sessions, plugin caches and config stay out of the tree; installs, the generated instruction block and updates still use the selected Global Resource Home / `showAlternateGlobalHomes` が on のとき、`~/.codex/skills` を他の既知ホームと並べて読み取り専用の「Codex (~/.codex)」グループとして表示します。走査するのは `skills` フォルダーだけなので、Codex のセッション、プラグインキャッシュ、設定はツリーに出ません。インストール、生成 instruction block、更新は引き続き選択中の Global Resource Home を使います。

## [0.2.64] - 2026-10-23

### Fixed

- **Downloaded Files Are Written Byte for Byte / ダウンロードしたファイルをバイト列のまま書き込む** - Files fetched from GitHub were read as text and written back as UTF-8, so binary files shipped in a resource (`.pptx`, `.tar.gz`, images) were corrupted and a UTF-8 BOM was dropped from text files. Folder downloads, single-file installs and the `SKILL.md` recovery now keep the response as bytes and write it unchanged, and a regression test compares the written bytes with the source / GitHub から取得したファイルを文字列として読み、UTF-8 で書き戻していたため、リソースに含まれるバイナリ（`.pptx`、`.tar.gz`、画像など）が壊れ、テキストファイルの UTF-8 BOM も失われていました。フォルダーのダウンロード、単一ファイルのインストール、`SKILL.md` の復旧は、応答をバイト列のまま保持して無変換で書き込みます。書き込まれたバイト列を取得元と比べる回帰テストを追加しました。

## [0.2.63] - 2026-10-23

### Changed

- **Index Entries Are Reduced to Declared Types on Read / index 項目は読み込み時に宣言された型へ揃える** - The local cache, the bundled catalog and a sibling's shared index are files another writer can change, and search, listing and the tools read `description`, `categories` and similar fields without checking them. One entry with a mistyped field (for example a numeric `description` or a string `categories`) could stop a search for every resource. Each entry is now reduced to the types it declares when the index is loaded: wrong-typed optional fields are dropped, `description` / `categories` fall back to empty, text is length-bounded, and an entry whose name, source, path or kind cannot be identified is ignored with a warning instead of being guessed. The reduction is idempotent, so a read and a later write agree, and the bundled catalog is pinned as unchanged by it / ローカルキャッシュ、同梱カタログ、姉妹拡張の共有 index は他の書き手が変更しうるファイルですが、検索・一覧・ツールは `description` や `categories` などを確認せずに読んでいました。型が壊れた 1 件（`description` が数値、`categories` が文字列など）で、全リソースの検索が止まるおそれがありました。index の読み込み時に、各項目を宣言された型へ揃えます。型の違う任意項目は捨て、`description` / `categories` は空に戻し、文字列は長さを制限します。name / source / path / kind が特定できない項目は、推測せず警告して無視します。この処理は冪等なので読み込みと後の書き込みが一致し、同梱カタログが変わらないことをテストで固定しています。
- **Agent Tools Target Resources by ID, Not Name / エージェント向けツールは名前でなく ID で対象を指す** - `installResource` and `localizeResource` now take `source` and `path` (the Source and Path columns that `searchResources` shows) and `uninstallResource` takes `path` (the Path column of `listResources`), so a same-name resource in two sources, or in two folders, can be chosen exactly. `localizeResource` used to edit the first same-name entry. An ambiguous name never picks the first match; the tool returns the candidates and changes nothing. A partial name is no longer treated as a match in the tools or in chat `/install` (it used to install or delete the only resource whose name merely contained the text); close names are listed as suggestions only. An unknown `kind` now stops the tool instead of being ignored, and `uninstallResource` also accepts the absolute folder path or a `SKILL.md` path / `installResource` と `localizeResource` が `source` と `path`（`searchResources` が表示する Source / Path 列）、`uninstallResource` が `path`（`listResources` の Path 列）を受け取るようになり、複数の source や複数のフォルダーにある同名リソースを正確に選べます。`localizeResource` は以前、同名の先頭の項目を書き換えていました。名前が曖昧なときは先頭を選ばず、候補を返して何も変更しません。部分一致は、ツールでも chat の `/install` でも対象として扱わなくなりました（以前は、名前にその文字列を含むリソースが 1 件だけならインストールや削除の対象にしていました）。名前が近いものは候補として表示するだけです。未知の `kind` は無視せずツールが止まり、`uninstallResource` は絶対パスのフォルダーや `SKILL.md` のパスでも指定できます。
- **Agent Install Does Not Overwrite Silently / エージェント経由のインストールは黙って上書きしない** - If the destination already exists, `installResource` stops and reports it; pass `overwrite: true` only after the user agreed to replace it (local edits are lost). After an install, the tool reads the written file back and reports a failure if it is missing, and it shows the destination the install actually wrote to / 配置先が既に存在する場合、`installResource` は上書きせず報告して止まります。ユーザーが置き換えに同意した場合だけ `overwrite: true` を付けてください（ローカルの編集は失われます）。インストール後は書き込まれたファイルを読み戻し、無ければ失敗として報告します。表示する配置先も、実際に書き込まれた場所です。

## [0.2.62] - 2026-10-21

### Changed

- **Dead Source Warnings Once per Cause / 使えない source の警告は原因ごとに 1 回** - A source whose scan returns no resources, or whose URL now points to a different repository, used to raise the same warning at every startup. It is now classified by error type (not by message text), reported once per cause with Open URL / Stop Updating / Remove, and checked again later (7 days for a changed repository, 30 days for an empty source). A successful manual update clears the record. Unreadable candidate files and registry fetch failures are treated as failed reads, not as an empty source, so they stay actionable and are never silenced. A source you chose to stop updating is marked "auto-update off" in the tree until a manual update succeeds / スキャン結果が 0 件、または URL が別リポジトリを指す source は、起動のたびに同じ警告を出していました。メッセージ文ではなくエラーの型で分類し、原因ごとに 1 回だけ URL を開く / 更新しない / 削除つきで通知し、後で再確認します（リポジトリの差し替えは 7 日、空の source は 30 日）。手動更新が成功すると記録を解除します。候補ファイルが読めない場合や registry の取得失敗は「空」ではなく読み取り失敗として扱うため、通知は消えず、対処できる状態のままです。「更新しない」を選んだ source は、ツリーに「自動更新オフ」と表示し、手動更新が成功すると戻ります。
- **Gitignore Warning Shows the Cause / Gitignore の警告に原因を表示** - The synchronization warning now names the cause and the folder in English and Japanese, and offers Show Folder and, for a leftover lock, Show Lock File. A failure while removing the managed block is worded apart, because the exclusions stay in `.gitignore`. The lock is never deleted automatically / 同期の警告に原因と対象フォルダーを日英で表示し、フォルダーの表示と、ロックが残っている場合のロックファイルの表示を選べます。管理ブロックを外せなかった場合は、除外設定が `.gitignore` に残るため別の文言にします。ロックは自動では削除しません。

### Removed

- **OpenAI Codex Preset Retired / OpenAI Codex プリセットを退役** - `openai/codex` no longer publishes resources under `.codex/skills/`, so the preset could only fail. The catalog now lists it as retired (index v1.32.0), and it is removed from the local index and no longer re-imported from the shared stores. It stays in the shared file for any extension that has not retired it yet / `openai/codex` が `.codex/skills/` でリソースを公開しなくなり、プリセットは失敗するだけになっていました。カタログで退役扱い（index v1.32.0）にし、ローカル index から外し、共有ストアから再び取り込まないようにしました。まだ退役していない拡張のために、共有ファイルには残します。

## [0.2.61] - 2026-10-20

### Added

- **Other Global Homes in the Tree / 他のグローバルホームも表示** - User / Global Resource Home now also lists the known homes that are not selected (`~/.copilot`, `~/.claude`, `~/.agents`) as separate read-only groups, limited to their `skills`, `agents`, `instructions`, `prompts`, and `hooks` folders so plugin caches and project data stay out. Installs, the generated instruction block, and updates still use the selected home only. Each group is now named by its tool and folder (for example `GitHub Copilot CLI (~/.copilot)`) instead of a generic "Global Resource Home", and the selected one is marked "install target". Turn it off with the new `showAlternateGlobalHomes` setting / User / Global Resource Home に、選択されていない既知のホーム（`~/.copilot` / `~/.claude` / `~/.agents`）も別の読み取り専用グループとして表示します。対象は `skills` / `agents` / `instructions` / `prompts` / `hooks` だけで、プラグインのキャッシュやプロジェクトデータは含めません。インストール、生成 instruction block、更新は引き続き選択中のホームだけが対象です。各グループは汎用的な「Global Resource Home」ではなく、ツールとフォルダー（例: `GitHub Copilot CLI (~/.copilot)`）で名前を付け、選択中のものには「インストール先」と表示します。新しい `showAlternateGlobalHomes` 設定で無効にできます。新しい `showAlternateGlobalHomes` 設定で無効にできます。

### Fixed

- **Backup Copies No Longer Show as Duplicates / バックアップのコピーが重複して表示されない** - The global home scan walked `~/.copilot/backup/...` and listed every backed-up skill, agent, and instruction a second time. The same plugin that ships several manifests (for example `.claude-plugin` and `.codex-plugin`) is now one row, not three. Backup folders (`backup`, `backups`, `backup-*`, `.bak`, `archive`, `trash`, `tmp`), browser profile folders, and state folders such as `workspaces` and `plugin-data` are now skipped, but only directly under the home root, so a `backup` folder inside your own skill is still scanned / グローバルホームのスキャンが `~/.copilot/backup/...` まで辿り、バックアップ済みのスキル・エージェント・インストラクションを二重に表示していました。複数のマニフェスト（`.claude-plugin` と `.codex-plugin` など）を持つ同じプラグインは、3 行ではなく 1 行にまとめます。バックアップフォルダー（`backup` / `backups` / `backup-*` / `.bak` / `archive` / `trash` / `tmp`）、ブラウザーのプロファイルフォルダー、`workspaces` や `plugin-data` などの状態フォルダーは、ホーム直下にあるときだけ除外します。自作スキルの中にある `backup` フォルダーは引き続き対象です。

## [0.2.60] - 2026-10-20

### Added

- **Workspace Skill Folder Preset / ワークスペースのスキルフォルダのプリセット** - New `resourcesDirectoryPreset` (`custom` / `github` / `claude` / `agents`) picks `.github/skills`, `.claude/skills`, or `.agents/skills` from the settings UI without typing a path. The default `custom` keeps using `resourcesDirectory`, so existing setups do not change; switching does not move installed skills, and the previous folder can be kept listed through `additionalSkillRoots` / 設定画面の新しい `resourcesDirectoryPreset`（`custom` / `github` / `claude` / `agents`）で、パスを入力せずに `.github/skills`・`.claude/skills`・`.agents/skills` を選べます。既定の `custom` は従来どおり `resourcesDirectory` を使うため、既存の設定は変わりません。切り替えてもインストール済みのスキルは移動せず、元のフォルダは `additionalSkillRoots` に足せば引き続き表示できます。
- **Install Several Resources at Once / 複数のリソースを一括インストール** - Remote Resources now supports multi-select. Install the selected rows from the context menu, check resources from the whole filtered list with the view-title icon (or **Install Multiple Resources** in the Command Palette), or check resources from one source with the icon on the source row. All three confirm once, leave installed resources out, and share the same destination check / Remote Resources が複数選択に対応しました。選択した行をコンテキストメニューからインストールするか、ビュータイトルのアイコン（またはコマンドパレットの「複数のリソースをインストール」）で絞り込み後の全体からチェックするか、ソース行のアイコンでそのソースからチェックします。どの入口も確認は 1 回で、インストール済みは対象外にし、同じ宛先チェックを通ります。
- **Filter and Sort Skills by Invocation Mode / 呼び出しモードでスキルを絞り込み・並べ替え** - Installed, User-Global, and Remote Resources each get a Filter and Sort icon in the view title. Pick Manual only (`disable-model-invocation: true`), Model only (`user-invocable: false`), or Auto, and sort by name, invocation mode, or (Remote) stars; the picker stays open so you can change both in one go, and an active filter is shown above the tree. Only skills are filtered; agents, prompts, and other kinds always stay. Group actions in User-Global act on the rows you see / Installed・User-Global・Remote Resources の各ビュータイトルに「絞り込みと並べ替え」アイコンを追加しました。手動専用（`disable-model-invocation: true`）、モデル専用（`user-invocable: false`）、自動で絞り込み、名前順・呼び出しモード順・（Remote は）スター数順で並べ替えます。ピッカーは開いたままなので両方を続けて変えられ、絞り込み中はツリーの上部に表示します。絞り込みの対象は skill だけで、agent・prompt などの種別は常に残します。User-Global のグループ操作は、見えている行を対象にします。
- **Invocation Mode in the Resource Index / リソースインデックスに呼び出しモードを保存** - Update Index now records each skill's `invocation` (`auto` is stored explicitly), `argumentHint`, and `context: fork` from its SKILL.md, and search results, the preview, and tree tooltips show them. An index that was never refreshed says so instead of showing an empty tree. The fields use the same names as Agent Skills Ninja, so the shared index stays consistent / インデックス更新で各 skill の SKILL.md から `invocation`（`auto` も明示的に保存）・`argumentHint`・`context: fork` を保存し、検索結果・プレビュー・ツリーのツールチップに表示します。更新前のインデックスでは、空のツリーではなく「インデックスに情報がありません」と案内します。項目名は Agent Skills Ninja と揃えているため、共有インデックスの内容が食い違いません。

### Changed

- **Bundled Catalog Carries Invocation Modes / 同梱カタログに呼び出しモードを追加** - The bundled Resource Index v1.31.0 now includes the invocation fields for 2,059 skills (19 manual-only) without changing any other entry, the catalog version, or its scan date; skills removed upstream are left as unknown until the next Update Index / 同梱の Resource Index v1.31.0 に、2,059 件の skill の呼び出しモード項目を追加しました（手動専用は 19 件）。他のエントリ、カタログの版、走査日は変えません。上流で削除された skill は、次回のインデックス更新まで「不明」のままです。

### Fixed

- **Skill Folder Follows Agent Skills Ninja's Preset / Agent Skills Ninja のプリセットに追従** - When Agent Skills Ninja is installed and this extension's own directory settings are left at their defaults, its `skillsDirectoryPreset` is now honored (and its resource-scoped settings are read for the workspace folder). Before, choosing `claude` there still left this extension listing `.github/skills` / Agent Skills Ninja を併用し、この拡張側のフォルダ設定が既定のままのとき、`skillsDirectoryPreset` の選択に従います（resource スコープの設定もワークスペースフォルダ指定で読みます）。以前は、そちらで `claude` を選んでも、この拡張は `.github/skills` を一覧にしていました。
- **Batch Installs No Longer Overwrite Each Other / 一括インストールで互いに上書きしない** - Choosing several resources from a curated set or plugin contents now checks the real destinations first. Resources that land in the same place (for example `Code Review` and `code-review`, which share one folder) are listed, and you can install only the first of each instead of silently overwriting / キュレーション済みセットやプラグイン中身から複数を選ぶと、先に実際の宛先を確認します。同じ場所に書き込まれるリソース（例: 同じフォルダになる `Code Review` と `code-review`）を知らせ、黙って上書きせず、最初の 1 件だけをインストールできます。
- **Reinstall Ignores the Selection Array / 再インストールが選択の配列を読まない** - With multi-select enabled, the menu passes the selected rows as a second argument; the reinstall command no longer reads it as options / 複数選択を有効にしたため、メニューコマンドの第 2 引数に選択の配列が渡ります。再インストールのコマンドは、それをオプションとして読まなくなりました。
- **Malformed Invocation Fields Can't Break the Preview / 不正な呼び出しモード項目でプレビューが壊れない** - A cached or shared index is untrusted, so a non-string `argumentHint` threw while the preview was built. Argument hints are now treated as untrusted everywhere: non-strings are dropped, control characters become spaces, and the length is capped at 200, both when Update Index stores them and when they are shown (the one longer bundled hint was shortened to match) / キャッシュや共有インデックスは信用できないため、文字列でない `argumentHint` がプレビューの生成中に例外を起こしていました。引数ヒントは、文字列以外を捨て、制御文字を空白にし、長さを 200 文字までにする扱いに統一しました（インデックス更新で保存するときも、表示するときも）。200 文字を超えていた同梱の 1 件も揃えました。
- **Sibling Folder-Scoped Roots Are Read per Folder / 姉妹拡張のフォルダ単位の追加ルートを反映** - Agent Skills Ninja's `skillNinja.additionalSkillRoots` is a folder-scoped setting, but it was read without the workspace folder, so a folder-level value never reached this extension. It is now read for the workspace folder, like its directory preset / Agent Skills Ninja の `skillNinja.additionalSkillRoots` はフォルダ単位の設定ですが、ワークスペースフォルダを指定せずに読んでいたため、フォルダ単位の値がこの拡張に届いていませんでした。ディレクトリのプリセットと同じく、ワークスペースフォルダを指定して読みます。

## [0.2.59] - 2026-10-19

### Added

- **Manual-only Skills Stay Out of Instruction Blocks / 手動専用スキルを一覧から除外** - Skills whose SKILL.md sets `disable-model-invocation: true` are no longer listed in generated instruction blocks by default, because a listed skill invites the model to use it on its own; `instructionBlock.includeExplicitOnlySkills` opts back in. They stay in the tree as "Manual-only" and are never shown as unregistered / SKILL.md に `disable-model-invocation: true` を持つ手動専用スキルを、生成する instruction block へ既定で載せなくしました（一覧に載せるとモデルが自分で使おうとするため）。`instructionBlock.includeExplicitOnlySkills` で載せられます。ツリーには「手動専用」として残り、「未登録」とは表示されません。

### Fixed

- **SKILL.md Edits Always Refresh the Output / SKILL.md 編集で出力を必ず更新** - Saving, creating, or deleting a SKILL.md now regenerates the instruction block even when the skill has no `.skill-meta.json` change, in `resourcesDirectory` and every `additionalSkillRoots` entry (watchers are re-created when those settings change), so a frontmatter edit such as `disable-model-invocation` is reflected without a manual refresh / SKILL.md の保存・作成・削除で、`.skill-meta.json` に変化がなくても instruction block を再生成します。対象は `resourcesDirectory` と `additionalSkillRoots` の全ルートで、これらの設定を変えると監視も張り直します。`disable-model-invocation` などの frontmatter 編集が手動更新なしで反映されます。

## [0.2.58] - 2026-10-13

### Added

- **Safe Workspace Skill Gitignore / Workspace skill の安全な gitignore 管理** - Added resource-scoped `autoManageGitignore`, enabled by default, to ignore external skill folders and local skill metadata while preserving user rules and the Skills Ninja block; disabling removes only our block, previous destinations are reconciled, and dirty or malformed files are preserved / 既定 ON の `autoManageGitignore` を追加し、外部 skill のフォルダーと自作 skill の metadata だけを除外します。既存ルールと Skills Ninja のブロックを保持し、OFF は自ブロックだけを除去します。旧保存先も同期し、未保存・不正構造のファイルは上書きしません。

### Changed

- **Scoped Catalog Refresh / 対象ソース限定のカタログ更新** - Refreshed PRP, Google Skills, and Azure Skills to Resource Index v1.31.0 with 2,788 resources, including current PRP companion paths and discover-azure-skills, without changing unrelated sources or the catalog-wide scan date / PRP・Google Skills・Azure Skills を再走査し、現行 PRP companion パスと discover-azure-skills を含む 2,788 件の Resource Index v1.31.0 に更新しました。他ソースとカタログ全体の走査日は維持します。

### Fixed

- **CSP-Compatible Preview Actions / CSP に対応したプレビュー操作** - Preview buttons now register click listeners inside the nonce-authorized script instead of blocked inline handlers, without relaxing the content security policy / プレビューのボタン操作を nonce 付き script 内の click listener に変更し、CSP を緩めずにインラインハンドラーの拒否を解消しました。
- **Development Dependency Security / 開発依存の脆弱性修正** - Updated the Extension Host test CLI and brace-expansion and shell-quote overrides to resolve reported High and Critical development dependency vulnerabilities / Extension Host test CLI と brace-expansion・shell-quote の override を更新し、報告された開発依存の High・Critical 脆弱性に対応しました。

## [0.2.57] - 2026-09-24

### Fixed

- **Accurate Install Outcomes / 導入結果を正確に通知** - Incomplete skill and hook downloads no longer count as successful installs, and a follow-up instruction, registration, or view failure no longer misreports an already completed download as an install failure / スキルやフックの部分取得を成功として数えず、後続の instruction 更新・登録・表示の失敗で取得済みのリソースをインストール失敗と誤報しないようにしました。
- **Reinstall Identity Guard / 再インストール元の照合を厳格化** - A recorded source and remote path must match the index before reinstalling; a same-name resource at a new path or in another source cannot silently replace the old copy / 保存済みのソースと配布元パスが索引と一致する場合だけ再インストールし、新パスや別ソースの同名リソースで旧コピーを黙って置き換えないようにしました。
- **Private Batch Failure Reports / 一括失敗を安全に報告** - Failed batch reinstalls offer an optional Report Bug draft containing only counts and known failure categories, never resource names, paths, or raw errors; cancelling alone does not offer a report / 一括再インストールの失敗時は件数と既知の失敗種別だけを含む任意のバグ報告下書きを開けます。リソース名・パス・生のエラーは転記せず、キャンセルのみでは報告を提案しません。
- **Index Update Names Beyond Counts / 件数以外の索引更新結果** - Update Index notifications and the language-model tool now list added and removed resource names even when the total is unchanged, without treating an index path change as proof of an upstream rename / Update Index の通知と言語モデル用ツールに、総数が同じでも追加・削除されたリソース名を示します。索引パスの変更だけで上流の rename と断定しません。
- **Actual User Profile Install Destination / User Profile の実保存先を通知** - Default installs disclose when User Profile resolves to Global Resource Home, and mixed-kind set confirmations warn when some selected resources will land there / 既定の User Profile が Global Resource Home と同じ保存先になる場合は実際の保存先を通知し、異なる種別を含むセットでは確認時に保存先の違いを知らせます。
- **Azure Skills Catalog Refresh / Azure Skills カタログの更新** - Removed the upstream-deleted `azure-cost` entry from the Azure source and its install set, refreshed that source's metadata, and kept other sources and the catalog-wide scan date unchanged / 上流から削除された `azure-cost` を Azure ソースと導入セットから除き、このソースのメタデータだけを更新しました。他ソースとカタログ全体の走査日は維持します。
- **Dev Dependency Audit / 開発時依存の監査** - Updated the transitive `js-yaml` override to 5.4.2, verified a clean install and full audit, and retained public npm URLs in the lockfile / 間接依存の `js-yaml` を5.4.2へ更新し、クリーン導入と full audit を確認しました。lockfile の公開 npm URL は維持しています。

## [0.2.56] - 2026-09-07

### Fixed

- 🧭 **Group Actions Re-resolve the Current Root / グループ操作で現在のrootを再解決** - Workspace and User/Global group actions no longer trust a TreeItem retained across refresh or destination-setting changes. Group rows carry a normalized root identity, reload current provider state before acting, tolerate Windows path casing, and reject missing, read-only, stale, or different-root items instead of falling back by a reused display label / Workspace と User/Global のグループ操作が、refresh や保存先設定変更をまたいだ古い TreeItem を信用しないようにしました。グループ行が正規化した root identity を保持し、操作前に現在の provider state を再読込します。Windows の path case 差を許容しつつ、missing・read-only・stale・別rootの項目は、再利用された表示labelで fallbackせず拒否します。

- 🔒 **Shared Reinstall Exclusions Are Respected / 共有された再インストール除外を尊重** - Installed metadata written by Agent Skills Ninja can mark a missing resource with `reinstallDisabled`, its reason, and timestamp. Agent Resources Ninja now preserves and displays those fields, excludes the resource from startup checks and batch pickers, removes reinstall actions from Workspace, Browse, and User/Global views, and rejects direct command invocation with the recorded reason / Agent Skills Ninja が missing resource に記録する `reinstallDisabled`、理由、時刻を保持・表示するようにしました。対象 resource を起動時確認と batch picker から除外し、Workspace、Browse、User/Global view の再インストール操作を外し、直接 command 実行も記録済み理由付きで拒否します。

- 🛡️ **Unreadable Resource Metadata Is Preserved / 読み取れないリソースメタデータを保護** - Missing sidecars are now distinguished from permission, lock, I/O, malformed JSON, and non-object failures. Workspace and user resources remain visible with remote actions disabled, while skill and non-skill installs stop instead of overwriting metadata they could not safely read / sidecar の不在と、権限・lock・I/O・不正 JSON・object 以外の失敗を区別するようにしました。workspace / user resource は表示を維持しつつ remote 操作を無効化し、skill / non-skill install は安全に読めない metadata を上書きせず停止します。

- ⚠️ **Resource Output Failures No Longer Look Successful / リソース出力失敗の誤成功表示を防止** - Instruction and reference-catalog files are preflight-read before any mutation, and output updates now return explicit updated, unchanged, disabled, deferred, unreadable, locked, or failed results. Manual commands, automatic sync, local registration, and language-model tools keep a successful resource change while reporting output failure separately / instruction と reference catalog を変更前にすべて事前読取し、出力更新が updated / unchanged / disabled / deferred / unreadable / locked / failed を明示的に返すようにしました。手動 command、自動同期、local registration、language-model tool は resource 変更の成功を維持しつつ、出力失敗を別に報告します。

- 🔁 **Bounded Non-destructive Reinstall Retry / 上限付きで再削除しない再インストール retry** - Workspace, user, group, all, and multiple reinstall paths now preserve per-resource stage, attempt count, and failure kind. Only server and transport failures receive one automatic retry and at most one manual retry, retry never removes the resource again, non-retryable failures remain in the final summary, and unstarted cancellations are recorded with zero attempts / workspace、user、group、all、multiple の再インストールで resource ごとの stage、attempt 数、failure kind を保持します。server / transport failure だけを自動1回・手動最大1回 retry し、retry では resource を再度削除しません。retry 対象外の失敗も最終 summary に残し、未着手 cancellation は attempt 0 として記録します。

## [0.2.55] - 2026-08-24

### Changed

- ⚡ **The Bundled Resource Index Is Parsed Once / 同梱リソースインデックスの解析を 1 回に** - Every command path loads the resource index, and each load re-read and re-parsed the bundled `resources/skill-index.json` alongside the local one. It is now parsed once and handed out as a copy, a burst of callers during activation shares the single read, the cached parse is revalidated against the file's size and timestamp so a rebuilt bundle is picked up without a reload, and a read that fails is retried on the next call instead of becoming the answer for the session / すべての command 経路がリソースインデックスを読み込み、そのたびに同梱の `resources/skill-index.json` をローカル分と一緒に再読み込み・再解析していました。解析は 1 回だけになり、呼び出し側へはコピーを渡します。activation 時の同時呼び出しは 1 回の読み込みを共有し、キャッシュはファイルのサイズと更新時刻で再検証されるため、再生成された同梱ファイルを reload なしで取り込みます。読み込みに失敗した場合は、その結果をセッション中固定せず次回呼び出しで再試行します。

### Fixed

- ↩️ **Generated Blocks Keep the File's Line Endings / 生成ブロックがファイルの改行コードを保つ** - The managed instruction block, the reference catalogs, and the hook and MCP config files were always written with LF, which dropped an LF-only block into a CRLF file and re-serialized JSON configs with LF. The instruction and catalog writers now match the target file's ending only when that file uses a single ending, so a file that already mixes them keeps every line this extension does not own. The JSON config writers, whose content is generated in full, follow the ending the file used / 管理対象の instruction ブロック、参照カタログ、hook と MCP の設定ファイルは常に LF で書き込み、CRLF のファイルへ LF のブロックを差し込み、JSON 設定も LF で再シリアライズしていました。instruction とカタログの writer は、対象ファイルが単一の改行コードを使っているときだけそれに合わせるため、すでに混在しているファイルではこの拡張機能が所有しない行をそのまま残します。内容を全生成する JSON 設定の writer は、そのファイルが使っていた改行コードに従います。

- 🔁 **Instruction and Catalog Files Are Only Written When They Change / instruction・catalog ファイルは内容が変わったときだけ書く** - Refreshing resources rewrote the managed instruction file and every reference catalog even when the bytes were identical. That churned modification times on files inside the user's workspace and home directory, woke file watchers and folder sync on every refresh, and added avoidable writes to the window where the sibling extension edits the same file. Both writers now compare against what is already on disk and skip the write when nothing changed / リソースを更新するたびに、内容が同じでも管理対象の instruction ファイルと参照カタログを書き直していました。ワークスペースやホーム配下のファイルの更新時刻が変わり、更新のたびに file watcher とフォルダー同期が起き、sibling 拡張機能が同じファイルを編集する競合区間に不要な書き込みを増やしていました。両方の writer がディスク上の内容と比較し、変化が無ければ書き込みを行いません。

- ⚙️ **Legacy Setting Names Take Effect Again / 旧設定名がふたたび効く** - `resourceNinja.includeLocalSkills` and `resourceNinja.autoUpdateSkillsOnUpgrade` were unreachable, because their replacements declare a default and `WorkspaceConfiguration.get` answers with that default instead of reporting the setting as unset. Both aliases now read user-set values through `inspect`, and the current name still wins whenever it is set at any scope / `resourceNinja.includeLocalSkills` と `resourceNinja.autoUpdateSkillsOnUpgrade` が到達不能でした。後継設定が既定値を宣言しているため、`WorkspaceConfiguration.get` は未設定を報告せず既定値を返すからです。両 alias は `inspect` でユーザー設定値を読むようになり、現行名がどの scope でも設定されていれば優先されます。

- 🎯 **No Duplicate Install Destination in the Target Picker / インストール先ピッカーの重複を解消** - The install target picker no longer lists `User Profile` and `Global Resource Home` as separate choices when they resolve to the same folder. Skills, hooks, MCP configs, plugins, and Cursor rules have no VS Code user-data location of their own and always install under the global resource root, so the picker showed two entries with an identical path and either one produced the same result / インストール先ピッカーが、同じフォルダーに解決される `ユーザープロファイル` と `グローバル リソース` を別々の選択肢として並べないようにしました。skill、hook、MCP 設定、plugin、Cursor rule は VS Code ユーザーデータ側の保存先を持たず常にグローバルリソースルート配下へ入るため、同一パスの項目が 2 つ表示され、どちらを選んでも結果が同じでした。

- 🧊 **Batch and Automatic Reinstall No Longer Wait on a Notification / バッチ・自動再インストールが通知待ちで止まらない** - A reinstall that another command awaits no longer opens the "update the index?" notification for a resource that is missing from the current index. That notification only settles when it is answered, so a single missing entry could hold a group reinstall at its last item indefinitely while ignoring the cancel button, and could stall the automatic reinstall that runs after an extension upgrade with no visible progress at all. Every awaited reinstall path now records the resource as failed in the existing summary and writes the reason to the output channel, while the user-initiated confirmations stay modal / 別の command から await される再インストールが、index で見つからない resource に対して「index を更新しますか？」通知を出さないようにしました。この通知は応答するまで解決しないため、1 件の未検出で group 再インストールが最後の項目のまま止まりキャンセルも効かず、拡張機能アップグレード後の自動再インストールも進捗が見えないまま停止し得ました。await される再インストール経路では該当 resource を既存の summary に失敗として記録し、理由を output channel へ出力します。ユーザー操作の確認ダイアログは modal のまま維持します。

## [0.2.54] - 2026-08-18

### Added

- 🌐 **Localized Chat Resource Labels / チャットのリソース表示をローカライズ** - The `@resources` participant now resolves its display name, description, and built-in command descriptions through the VS Code locale while keeping its invocation token unchanged / `@resources` participant の表示名、説明、組み込み command の説明を VS Code の locale で表示し、呼び出し token はこれまでどおり変更しません。

- 🧭 **Production Reachability Guard / production 到達性ガード** - Authentication and shared-lock runtime exports are now checked from the extension entry graph. Exports without a production consumer fail the resource suite unless they are documented environment seams for tests / 認証と共有 lock の runtime export を extension entry の graph から検査します。production consumer が無い export は、理由付きの環境 test seam でない限り resource suite を失敗させます。

- 📚 **Tracked Contributor and Release Guidance / contributor・release 規約を追跡可能に** - Essential development contracts now live in `CONTRIBUTING.md`, and versioning, packaging, publishing, and verification use `docs/release-runbook.md` as a tracked source of truth. Fresh clones no longer depend on ignored local `.github` instructions for these procedures / 主要な開発契約を `CONTRIBUTING.md`、versioning・package・publish・検証手順を `docs/release-runbook.md` の追跡可能な SSOT にしました。fresh clone がこれらの手順を ignored local `.github` instructions だけに依存しません。

### Fixed

- 🔑 **Recoverable gh CLI Account Switching / gh CLI アカウント切り替えによる認証復旧** - When the active `gh` account cannot access GitHub, the extension can show the active account, let the user choose and confirm a verified alternate account, and retry the failed remote operation once. Tokens are never shown or logged, and startup, installation, and diagnostic operations are not retried automatically / active な `gh` account が GitHub にアクセスできない場合、active account を表示し、検証済みの別 account をユーザーが選択・確認してから切り替え、失敗した remote 操作を 1 回だけ再試行できるようにしました。token は表示・記録せず、startup、インストール、診断操作を自動再試行しません。

- 🛣️ **Private Content on Multi-segment Branches / 複数セグメント branch の private content** - Raw-content authentication no longer guesses the branch boundary from a URL. Internal callers now provide the exact Contents API URL from their known repository, ref, and path, so a branch such as `feature/x` remains intact; preview resolves that route lazily only after an anonymous raw 404 / raw content の認証時に URL から branch 境界を推測しないようにしました。内部 caller が既知の repository、ref、path から正確な Contents API URL を渡すため、`feature/x` のような branch も保持されます。preview は匿名 raw request が 404 の場合だけ遅延して認証経路を解決します。

- 💾 **Persistent Shared-store Write Failures Were Silent / shared store の永続書き込み失敗を通知** - Permission, read-only filesystem, quota, I/O, and disk-full failures now pause only shared synchronization and use the existing one-time warning instead of surfacing only in logs. Local resources keep working, repeated failures do not nag, and a successful write clears the notice / 権限不足、read-only filesystem、quota、I/O、disk full による失敗は shared sync だけを中断し、ログだけでなく既存の one-time warning へ流します。ローカルリソースは引き続き利用でき、同じ失敗を繰り返し通知せず、書き込み成功後は通知状態を解除します。

## [0.2.53] - 2026-08-18

### Fixed

- 🔗 **A Branch Name Could Break the Links We Show** - The URL builder behind resource previews and "open on GitHub" inserted the branch into the path without escaping it, so a branch containing `#` or `?` produced a link that pointed at the repository root instead of the resource. The branch is now escaped per path segment, exactly like the raw-content and API URLs already were, so an ordinary name such as `feature/x` keeps working / リソースのプレビューや GitHub で開く導線が使う URL 生成は、branch をエスケープせずパスへ入れていたため、`#` や `?` を含む branch ではリソースではなくリポジトリのトップを指すリンクになっていました。raw コンテンツ URL や API URL と同じく、branch をパスセグメント単位でエスケープします。`feature/x` のような通常の branch 名はこれまでどおり動作します。

- 🧭 **An Escalated Request Could Carry Extra Query Parameters** - When public raw content answered 404, the retry rebuilt a GitHub Contents API URL and copied the branch segment straight into `?ref=`. A raw URL that had reached that point unescaped could therefore add its own parameters to the API request. The ref is now decoded once and re-encoded for the query, so an already-escaped ref round-trips unchanged and an unescaped one can no longer alter the request / 公開 raw コンテンツが 404 を返したときの再試行は、GitHub Contents API の URL を組み立て直し、branch セグメントをそのまま `?ref=` へ入れていました。そのため未エスケープのまま届いた raw URL が API リクエストへ自分のパラメータを足せました。ref は一度デコードしてから query 用に再エンコードします。エスケープ済みの ref はそのまま往復し、未エスケープの ref はリクエストを変更できません。

- 🤝 **We Could Write a Shared File We Would Then Refuse** - The shared sources manifest was capped at 1 MB on read while the sibling extension allows 2 MB, so a file it wrote legitimately could be unreadable here — and a file we cannot read is one we refuse to overwrite, which stops sharing for good. The cap now matches the sibling. The writer also merges the entries already on disk with our own without re-checking the limits the reader enforces, so it could publish a file our own next read would reject. The merged result is now serialized once, checked against the same entry and byte limits used on read, and refused instead of written when it exceeds them / 共有 sources マニフェストは読み取り側を 1 MB で打ち切っていましたが、姉妹拡張は 2 MB まで許容するため、相手が正当に書いたファイルをこちらだけ読めない状態がありました。読めないファイルには上書きしない設計のため、その時点で共有が恒久的に止まります。上限を姉妹拡張と揃えました。書き込み側も、ディスク上のエントリと自分のエントリを merge する際に読み取り側の上限を再検査していなかったため、次の読み取りで自分が拒否するファイルを公開し得ました。merge 結果は 1 度だけ直列化し、読み取りと同じ件数・バイト上限で検査して、超過する場合は書かずに拒否します。

- 📏 **Two More Shared Files Could Be Written Past Their Own Read Limit** - The shared resource index enforced its resource and metadata counts on both sides but its 32 MB size only on read, and the rate-limit resume record enforced its 64 KB size only on read while the record it accepts can be larger than that. Either file could therefore be published in a state its own reader discards, which pauses sharing in one case and silently strands every deferred source in the other. Both writers now serialize once and check the bytes they are about to write against the same limit the reader applies, and a resume record that cannot be written is discarded rather than left behind, so a refusal means no resume instead of resuming an older set of sources / 共有リソースインデックスは件数の上限を読み書き両方で見ていましたが、32 MB のサイズ上限は読み取り側だけでした。rate limit の再開レコードも 64 KB の上限が読み取り側だけで、受理できるレコードはそれを超え得ました。どちらも、自分の読み取りが捨てる状態のまま公開でき、前者では共有が止まり、後者では延期した source が痕跡なく再開されなくなります。両方の書き込み側で、書こうとしている payload を 1 度だけ直列化し、読み取りと同じ上限で検査します。書けなかった再開レコードは残さず破棄するため、拒否は「再開しない」を意味し、古い source 集合を再開してしまうことはありません。

- 🔤 **A `#` or a Space in a File Name Broke Its URL** - Resource paths come from the repository tree, where `#` and spaces are legal, but the raw-content and repository URLs inserted them without escaping. A `#` ended the URL early, so the download or preview silently addressed a different file. Every URL composed from a repository path now escapes it per segment, while a path taken back out of an existing URL is left alone because it is already encoded, and a static check fails the build if a new raw URL skips the escape / リソースの path はリポジトリのツリー由来で、`#` や空白も正当なファイル名ですが、raw コンテンツ URL とリポジトリ URL はそれをエスケープせず埋め込んでいました。`#` は URL をそこで終わらせるため、ダウンロードやプレビューが黙って別のファイルを指していました。リポジトリの path から組み立てる URL はすべてセグメント単位でエスケープします。既存 URL から取り出した path は既にエンコード済みのためそのまま扱い、新しい raw URL がエスケープを飛ばした場合は静的チェックでビルドを失敗させます。

## [0.2.52] - 2026-08-18

### Fixed

- 🛡️ **Shared Index Structure Was Not Fully Bounded** - The shared resource index had a 32 MB file limit and per-field validation, but no cap on resource count, metadata-map entries, or fields in one resource. A locally writable file could therefore force large activation-time filtering and object traversal without reaching the byte limit. Readers and writers now share limits of 10,000 resources, 10,000 translation or scan records, and 64 fields per resource; metadata values are validated before runtime use, malformed auxiliary scan fields cannot transfer sibling ownership, and rejected bootstrap writes raise the existing one-time sync warning / 共有リソースインデックスには 32 MB のファイル上限とフィールド単位の検証がありましたが、リソース総数、metadata map の件数、1 リソース内のフィールド数には上限がありませんでした。そのため、端末上で書き換え可能なファイルから、byte 上限に達しないまま起動時の大量 filter と object 走査を発生させられました。reader と writer の両方へ 10,000 resources、10,000 translation / scan records、1 resource あたり 64 fields の共通上限を設けます。metadata 値は runtime 利用前に検証し、補助的な scan field の破損で sibling ownership を移さず、bootstrap write の拒否は既存の一度だけの同期警告へ流します。

- 📦 **A Newly Bundled Source Could Arrive Empty** - During activation, the shared index can omit a source introduced by the newer bundled catalog. The recovery path restored the source after reading shared state but not the resources belonging to it, then published an empty source back to the shared stores. Newly bundled sources and their resources are now restored together by identity and published only after shared state has been read / 起動時、より新しい bundled catalog で追加された source が shared index にまだ存在しない場合があります。復旧処理は shared state の読み取り後に source だけを戻し、その配下のリソースを戻さないまま空の source を共有ストアへ書き戻していました。新規 bundled source とそのリソースを identity 単位でまとめて復元し、shared state の読み取り後にだけ公開します。

- 🤝 **Foreign Scanners Could Replace Another Extension's Index** - A scanner name implemented only by the sibling extension was preserved on disk but erased from the runtime source, so an update treated it as undeclared, ran this extension's fallback scanner, replaced the resources, and advanced freshness. Foreign scanner declarations now remain visible as a runtime guard without changing the shared scanner value; bulk, single-source, and duplicate add paths preserve the existing resources and timestamps without scanning / 姉妹拡張だけが実装する scanner 名は disk 上では保持していましたが、runtime source から消していたため、更新時には未宣言として扱われ、この拡張の fallback scanner でリソースを置き換え、鮮度も進めていました。共有 scanner 値を変更せず、foreign scanner 宣言を runtime のガードとして保持します。一括更新、単一 source 更新、既登録 source の追加では走査せず、既存リソースと timestamp を維持します。

- 🔒 **Fallback Lock Contention Escaped the Retry Loop** - On a filesystem without hard-link support, another process winning the fallback `wx` create raised raw `EEXIST` and aborted the entire shared-store operation. The fallback now classifies that result as ordinary contention and returns to the bounded retry loop / hard link 非対応のファイルシステムで、別プロセスが fallback の `wx` 作成を先に取ると、生の `EEXIST` が共有ストア操作全体を中断していました。fallback でも通常の競合として分類し、上限付き retry loop へ戻るようにしました。

- 🔑 **Japanese Rate-Limit Errors Missed Authentication Help** - Command handlers searched only English fragments such as `rate limit` and `authentication`, so the shipped Japanese rate-limit message fell through to a plain error. Authentication-message classification is now centralized and tested against the actual English and Japanese localized strings / command handler は `rate limit` や `authentication` など英語の断片だけを検索していたため、出荷中の日本語 rate-limit 文言は通常エラー表示へ落ちていました。認証メッセージ判定を一元化し、英語・日本語の実ローカライズ文字列でテストします。

- 🔍 **HTTP Status and Ref Matching Were Too Loose** - Skill install recovery treated any message containing `404` as Not Found, including names and byte counts, while GitHub Contents API refs were inserted into the query without URL encoding. Status matching now requires token boundaries and API refs are query-encoded / skill の復旧処理は名前や byte 数を含め、`404` を含むだけのメッセージを Not Found として扱っていました。また GitHub Contents API の ref は URL encode せず query へ入れていました。status は token 境界付きで判定し、API ref は query 用に encode します。

## [0.2.51] - 2026-08-18

### Fixed

- 🧭 **The Shared Store Could Point a Download at Another Repository** - A source entry in the shared `sources.json` is written by any tool on the machine, but its repository owner, repository name and branch were only length-checked. An owner or repository of `..`, or a branch such as `../../other/repo/main`, was accepted and then interpolated straight into a `raw.githubusercontent.com` path, so a download could be steered somewhere the source never named. Owner, repository and branch are now validated as their own values, an entry that fails is never used at runtime while still being written back untouched, and every raw URL escapes the branch per path segment so an ordinary name like `feature/x` keeps working / 共有 `sources.json` の source エントリは端末上のどのツールからも書き込めますが、repository の owner、repository 名、branch は長さしか検査していませんでした。owner や repository が `..`、branch が `../../other/repo/main` のような値でも通り、そのまま `raw.githubusercontent.com` のパスへ展開されるため、source が指していない場所からダウンロードさせられる余地がありました。owner / repository / branch をそれぞれ独立に検証し、検証に落ちたエントリは実行時に一切使わず、書き戻しではそのまま保持します。raw URL は branch をパスセグメント単位でエスケープするため、`feature/x` のような通常の branch 名はこれまでどおり動作します。

- 🔒 **A Lock Could Be Taken and Still Be Written Through** - The cross-process lock carried no generation, so an extension that lost the lock could not tell, kept writing, and deleted whoever held it next on the way out. The lock now carries a generation that is published atomically, is never taken from a living process inside the stale window, is refreshed by a heartbeat while it is held, is checked again immediately before a commit, and is only deleted by the holder it belongs to. The payload, the timing windows and the reclaim file name deliberately match the skill-only sibling extension, and a contract test fails if either side drifts / プロセス間 lock に世代が無いため、lock を失った拡張がそれを検知できないまま書き込みを続け、終了時には次の保持者の lock まで削除していました。lock は取得ごとの世代を持ち、原子的に公開され、stale 期間内は生存プロセスから奪わず、保持中は heartbeat で更新し、commit の直前に再確認し、自分の世代の lock だけを削除します。payload、各種しきい値、回収ファイル名は skill 専用の姉妹拡張と意図的に一致させており、どちらかがずれた場合は契約テストが失敗します。

- 🤝 **Each Extension Deleted the Other's Scanner Setting** - Both extensions implement scanners the other does not, and an unrecognised scanner name was dropped instead of kept, so every save silently erased the other side's configuration. A scanner we cannot run is now treated as another writer's data: it never reaches our runtime, and it survives our rewrite untouched / 両拡張は互いに実装していない scanner を持ちますが、認識できない scanner 名は保持されず破棄されていたため、保存のたびに相手側の設定を黙って消していました。実行できない scanner は他の書き手のデータとして扱い、こちらの実行時には一切使わず、書き戻しでもそのまま残します。

- 🔔 **One Shared File Pausing Took the Other Down With It** - The two shared files are synced one after the other inside a single guard, so a lock failure while writing the sources manifest skipped the resource index entirely and produced no pause notice at all. Each file is now guarded on its own. Losing a race for the shared lock is left to the next sync and only recorded in the log, because it resolves itself and is not the permanent pause the notification exists for / 2 つの共有ファイルは 1 つの guard の中で順に同期していたため、sources マニフェスト書き込み時の lock 失敗がリソースインデックスの同期ごと飛ばし、pause 通知も一切出ませんでした。ファイルごとに個別に guard します。共有 lock の取得競合は次回の同期で解消するため、通知は出さずログにのみ記録します。通知は恒久的に同期が止まった場合のためのものです。

- 🔁 **The Same Source Id Twice Produced Two Sources** - A shared manifest listing one id more than once turned into duplicate entries in the runtime list. The first entry for an id now wins and the repeats are ignored / 共有マニフェストに同じ id が複数回並んでいると、実行時の一覧に重複したエントリができていました。同じ id は最初のエントリを採用し、以降は無視します。

- ↔️ **We Could Publish an Entry We Would Then Refuse to Read** - Entries coming in were validated but our own entries going out were not, so a source carrying a branch the reader rejects would have been written to the shared file and then dropped whole on the next read. Outgoing entries are now held to the same rule, and an unusable branch is dropped on its own so the source survives and falls back to the repository default / 受け取るエントリは検証していた一方、こちらから書き出す自分のエントリは検証していなかったため、読み取り側が拒否する branch を持つ source をそのまま共有ファイルへ書き、次の読み取りでエントリごと落とす可能性がありました。書き出すエントリにも同じ規則を適用し、使えない branch だけを落として source 自体は残し、repository の既定 branch へフォールバックします。

- 🔍 **Search Could Throw on a Damaged Index** - Resource search read the source list straight off the index in three places, so an index whose `sources` was missing, was not an array, or held holes could throw instead of returning results. Search now uses the guarded accessor everywhere and skips entries that are not usable, and a wholly unusable index simply returns nothing / リソース検索は 3 箇所でインデックスから source 一覧を直接参照していたため、`sources` が欠損・非配列・要素が壊れているインデックスで例外が出ることがありました。全箇所でガード付きのアクセサを使い、利用できない要素は読み飛ばします。インデックス全体が使えない場合は空の結果を返します。

### Changed

- 🔑 **Token Setup Led With the Legacy Option** - The GitHub Token section listed the VS Code setting first even though the surrounding text recommends GitHub CLI, and its example used a placeholder shaped like a real classic token. GitHub CLI is now the first option, the environment variable is second, the VS Code setting is last and labelled as kept for backward compatibility, and the example no longer resembles a token / GitHub Token の節は、本文で GitHub CLI を推奨しているにもかかわらず VS Code 設定を最初に並べており、例のプレースホルダーも実在の classic token と同じ形をしていました。GitHub CLI を方法 1、環境変数を方法 2、VS Code 設定を最後に置いて後方互換のために残していることを明記し、例はトークンに見えない表記へ変更しました。

## [0.2.50] - 2026-08-18

### Fixed

- 🧯 **The Shared Cache Deleted What the Other Extension Owned** - The shared sources manifest and the shared resource index are enabled by two independent settings, so turning on only the shared index left the sibling extension's sources absent from this extension's list. Every write then rebuilt the file from this extension's own view, deleting the sibling's resources and scan records, and the scan-metadata update runs after every source scan. Ownership is now read from each source's scan record: entries this extension owns are rewritten as before, and anything it does not own is kept because it cannot be rebuilt from here. A resource already loaded into the runtime index is written once rather than duplicated on every save / 共有 sources マニフェストと共有リソースインデックスは独立した 2 つの設定で有効化するため、共有インデックスだけを有効にすると、姉妹拡張の source がこの拡張の一覧に存在しない状態になります。その状態では書き込みのたびにこの拡張自身の内容からファイルを作り直し、姉妹拡張のリソースと scan 記録を削除していました。scan メタデータの更新は source をスキャンするたびに走るため、頻度も高い経路でした。所有権を各 source の scan 記録から判定するようにし、この拡張が所有するエントリは従来どおり書き直し、所有していないものはここから再生成できないため保持します。ランタイムのインデックスへ読み込み済みのリソースは、保存のたびに増殖せず 1 件だけ書き込みます。

- 🧱 **A Corrupt Shared Index Was Overwritten With Only Our Own Data** - The shared resource index got the same treatment the shared sources manifest already had: a file that could not be read was indistinguishable from one that did not exist, so both the periodic sync and the scan-metadata update rebuilt it from this extension's own view and wrote it back, discarding every resource and scan record only the sibling extension held. Scan metadata is written after every source scan, so this ran often. Both paths now tell the two cases apart and refuse to write over a file they could not read, leaving it exactly as it is / 共有リソースインデックスにも、共有 sources マニフェストで既に対処済みだったのと同じ問題が残っていました。読み取れないファイルと存在しないファイルを区別できないため、定期同期と scan メタデータ更新の両方がこの拡張自身の内容から作り直して書き戻し、姉妹拡張だけが持つリソースと scan 記録をすべて捨てていました。scan メタデータの更新は source をスキャンするたびに走るため、頻度も高い経路でした。両経路で 2 つの状態を区別し、読み取れなかったファイルには書き込まず、そのまま残すようにしました。

- 🔔 **Sharing Could Stop Working Without Saying So** - Refusing to write over an unreadable shared file is the right call, but it means syncing stops for good, and the only trace was a line in the output channel. Sharing looked healthy while it had silently stopped. Each shared file now reports the pause once, with actions to open the coexistence status or the log. The same reason stays quiet on later saves, a different reason speaks again, and the two shared files are tracked separately so one recovering does not silence the other / 読み取れない共有ファイルに上書きしないのは正しい判断ですが、その結果として同期は恒久的に停止し、痕跡は出力チャネルの 1 行だけでした。共有は正常に見えたまま、実際には止まっていました。共有ファイルごとに、停止したことを 1 回だけ通知し、共存ステータスまたはログを開くアクションを添えるようにしました。同じ理由では以降の保存で沈黙し、理由が変われば再度通知します。2 つの共有ファイルは別々に記録するため、片方が回復してももう片方の通知を消しません。

- 📂 **Your Own Sources Could Disappear When Sharing Was Turned On** - The shared sources manifest was treated as the complete truth about which sources exist, so any source it did not list was removed from the runtime index — and because that result is written straight back to the local index cache, the removal became permanent locally. Sharing is off by default, so every source added before turning it on was missing from that file, and enabling the setting on a machine where the sibling extension had already written it deleted them all. A source is now only removed on the strength of the shared file once this extension's own sources have actually reached it; until then the file's silence says nothing about them. An entry that is physically present but failed validation also counts as unusable rather than deleted, so a source is no longer lost just because its stored entry could not be read / 共有 sources マニフェストを「どの source が存在するかの完全な正」として扱っていたため、そこに載っていない source はランタイムのインデックスから取り除かれ、その結果がローカルのインデックスキャッシュへそのまま書き戻されるため、削除がローカルで恒久化していました。共有は既定で無効なので、有効化前に追加した source はこのファイルに載っておらず、姉妹拡張が先にファイルを書いていた端末で設定を有効にすると、それらがすべて消えていました。共有ファイルを根拠に source を削除するのは、この拡張自身の source が実際にそのファイルへ反映されて以降に限るようにしました。それまでは、ファイルに載っていないことは何の情報でもありません。物理的に存在するが検証に落ちたエントリも、削除ではなく「使用不可」として扱うため、保存されたエントリが読めないだけで source を失うことはなくなりました。

- 🏷️ **A Rescan Kept Someone Else's Name on the Timestamp** - Re-adding a repository that was already registered refreshed its index time but left the recorded writer untouched, so a source the sibling extension had indexed still claimed the sibling as its indexer after this extension rescanned it. Freshness ignores another extension's timestamp as evidence of its own scan, which meant the rescan did not count and the source stayed eligible for another refresh. The rescan now records this extension as the indexer, and a static guard fails the build if any future scan path writes an index time without recording who wrote it / 登録済みリポジトリを再度追加すると、インデックス時刻は更新される一方で記録された書き込み元はそのままだったため、姉妹拡張がインデックスした source は、この拡張が再スキャンした後も姉妹拡張がインデックス元であると主張し続けていました。鮮度判定は他拡張の時刻を自分の scan 実績として扱わないため、この再スキャンは実績として数えられず、その source は更新対象のまま残っていました。再スキャン時にこの拡張をインデックス元として記録するようにし、今後どこかの scan 経路がインデックス時刻だけを書いて記録元を残さない場合はビルドが失敗する静的ガードを追加しました。

- 🤝 **Sources Known Only to the Sibling Extension Were Lost** - The shared sources manifest is written by both this extension and the skill-only sibling extension, but a file this extension failed to read was indistinguishable from one that was not there at all. Both cases returned "nothing", and the caller answered by writing its own source list over the top, so every source only the sibling knew about disappeared. Reading now reports `missing`, `valid` or `rejected` separately, and the bootstrap that replaces the file only ever runs when the file is genuinely absent. A second path did the same damage without a corrupt file involved: the periodic sync wrote the in-memory source list wholesale. Every write now re-reads the file under the existing cross-process lock and merges into it, keying on source id — this extension's values win on the fields it owns, entries and fields written by anyone else survive untouched, and an entry is only removed when the view being written is still current. A source that this extension cannot validate is never used at runtime, but it is still carried through a rewrite verbatim rather than dropped / 共有 sources マニフェストはこの拡張と skill 専用の姉妹拡張の両方が書き込みますが、読み取りに失敗したファイルと最初から存在しないファイルを区別できていませんでした。どちらも「無い」として扱われ、呼び出し側が自分の source 一覧で上書きするため、姉妹拡張だけが知っている source がすべて消えていました。読み取りは `missing` / `valid` / `rejected` を区別し、ファイルを置き換える bootstrap は本当にファイルが存在しないときだけ実行するようにしました。破損ファイルが無くても同じ喪失を起こす経路がもう 1 つあり、定期同期がメモリ上の source 一覧をそのまま書き戻していました。書き込みは既存のプロセス間ロックの下でファイルを読み直し、source id を key に merge します。この拡張が所有するフィールドは自分の値が優先され、他者が書いたエントリとフィールドはそのまま残り、削除は書き込み時点の内容が最新である場合に限ります。検証できない source は実行時には一切使いませんが、破棄せずそのまま書き戻します。

- 🚫 **A Reader Moved Aside Files It Could Not Parse** - When the shared sources manifest or the shared resource index could not be parsed, the reader renamed it to `<file>.broken-<timestamp>`. That accumulated unbounded leftovers in a directory shared with another extension, and because the rename was never re-checked it could move aside a file the other process had just repaired. Readers no longer modify anything: an unusable file is reported and left exactly where it is. Files left behind by earlier versions are not touched, since deleting by pattern in a shared directory would also catch the sibling's temporary files / 共有 sources マニフェストと共有リソースインデックスは、parse に失敗すると読み取り側が `<file>.broken-<timestamp>` へリネームしていました。別拡張と共有するディレクトリに際限なくゴミが溜まるうえ、リネーム前の再確認が無いため、他プロセスが直した直後の正常なファイルを退避させ得ました。読み取り側は一切変更を加えず、使えないファイルは報告するだけでその場に残すようにしました。旧バージョンが残したファイルには触れません。共有ディレクトリでパターン削除を行うと姉妹拡張の一時ファイルまで巻き込むためです。

- 🛡️ **Shared Files Were Parsed Without Limits or Validation** - Any tool on the machine can write to the shared directory, but `sources.json` and `index.json` were read and parsed with no size limit, and a source entry was only checked for its numeric repository id and its scanner. Everything else — including the URL and the include/exclude path prefixes that decide what gets downloaded — was taken as written. Both files are now sized through the open file handle before being read, so the check cannot be raced by a rewrite, and an oversized file is rejected whole rather than truncated. Each entry is validated field by field: the id charset and length, a plain `https://github.com/<owner>/<repo>` URL, and path prefixes that must be relative, free of `..` segments and not absolute or UNC. An entry that fails is reported and ignored, and keys that would rewrite an object's prototype never reach the runtime / 共有ディレクトリは端末上のどのツールからも書き込めますが、`sources.json` と `index.json` はサイズ上限なしで読み込み・parse されており、source エントリの検証もリポジトリ数値 id と scanner だけでした。ダウンロード先を決める URL や include / exclude のパス接頭辞を含め、それ以外は書かれたまま採用していました。両ファイルとも読み込み前に開いたファイルハンドル経由でサイズを確認するようにし、stat と read の間の書き換えで検査を回避されないようにしたうえで、上限超過は切り詰めずファイル全体を拒否します。各エントリは項目ごとに検証します。id の文字種と長さ、`https://github.com/<owner>/<repo>` 形式のみの URL、相対で `..` を含まず絶対パスや UNC でないパス接頭辞が対象です。検証に落ちたエントリは報告のうえ無視し、オブジェクトのプロトタイプを書き換えるキーは実行経路へ渡しません。

### Changed

- 🕓 **A Source Nobody Ever Scanned No Longer Looks Fresh** - Per-source freshness fell back to the bundled catalog's publication date when a source had no scan time of its own. That date says when the catalog was published, not when anything was scanned, so a source that had never been indexed on this machine reported itself up to date and was never offered for a refresh. The fallback is gone: a source is only as fresh as the last scan of that source. Because both extensions write scan times into the same shared file, each timestamp now also records which extension wrote it, and a timestamp stamped by the other extension is not treated as this extension's own scan evidence — it falls back to the shared index, so work the sibling already did is not repeated. Timestamps written before this change carry no attribution and continue to count as this extension's own, so existing sources do not all turn stale at once. Sources that were previously masked as fresh may now appear in the stale-source prompt, which stays capped and follows the existing `resourceNinja.staleSourceIndexUpdateMode` setting (`prompt` by default) / source 単位の鮮度判定は、その source 自身の scan 時刻が無いとき同梱カタログの発行日にフォールバックしていました。この日付はカタログの発行時期であって scan 時刻ではないため、この端末で一度もインデックスしていない source が最新として報告され、更新候補にも挙がりませんでした。フォールバックを廃止し、source の鮮度はその source の最終 scan だけで判断するようにしました。両拡張が同じ共有ファイルへ scan 時刻を書き込むため、各時刻に「どの拡張が書いたか」を併せて記録し、他拡張が付けた時刻はこの拡張自身の scan 実績として扱いません。その場合は共有インデックス側へフォールバックするので、姉妹拡張が済ませた作業をやり直すことはありません。この変更より前に書かれた時刻は帰属情報を持たないため引き続き自拡張のものとして扱い、既存 source が一斉に stale 化しないようにしています。これまで新鮮と誤判定されていた source が stale 一覧に現れることがありますが、件数の上限と既存の `resourceNinja.staleSourceIndexUpdateMode` 設定（既定は `prompt`）はそのままです。

## [0.2.49] - 2026-08-17

### Added

- ⏳ **Automatic Resume After a GitHub Rate Limit** - A refresh stopped by a rate limit used to abandon every source it had not reached, so the same work had to be started again by hand. The run now records the source that hit the limit together with the ones it never attempted, and resumes them automatically once the window resets. The deadline follows GitHub's documented order — `retry-after`, then `x-ratelimit-reset` once the window is exhausted, then a conservative one-minute minimum — so a secondary rate limit that sends only `retry-after` is no longer left without one. Nothing retries before that deadline, a small margin and jitter keep a clock skew from firing early, and a resume that is rate-limited again records the new deadline instead of chaining retries. Reading a pending record always re-arms the timer, so a window opened before the deadline cannot leave it stranded, and the claim is taken under the existing cross-process lock so two windows reaching the deadline together cannot both resume. The warning now states when the retry will happen, and adds the 60-versus-5,000 requests-per-hour difference when no GitHub credential is configured. The resume reports status-bar progress while it runs and closes the loop it promised: it says how many deferred sources it recovered, or that it was rate-limited again and will not retry automatically. A manual update that cannot start because another update is already running now says so instead of doing nothing. The resume record shares a directory with the skill-only sibling extension, so it is read as untrusted input: an oversized file is rejected before it is parsed, the source list is bounded and deduplicated, and over-long claim fields are dropped / rate limit で中断した更新は、到達しなかった source をすべて捨てていたため、同じ作業を手動でやり直す必要がありました。制限に当たった source と未試行の source を記録し、制限解除後に自動で再開するようにしました。解除時刻は GitHub の文書どおり `retry-after`、枠を使い切った場合の `x-ratelimit-reset`、いずれも無い場合は 60 秒の最小待機、の順で決めます。`retry-after` しか返さない secondary rate limit でも期限が決まります。期限前には再試行せず、わずかなマージンとジッターで時計ずれによる早すぎる発火を防ぎ、再開が再び制限された場合は新しい期限を記録するだけで連鎖しません。保留中のレコードを読んだときは必ずタイマーを張り直すため、期限前に開いたウィンドウがレコードを取り残すことはありません。claim は既存のクロスプロセスロック内で行うため、同時に期限へ達した 2 つのウィンドウが両方とも再開することはありません。警告には再開予定時刻を表示し、GitHub の資格情報が未設定のときは 60 リクエスト/時間と 5,000 リクエスト/時間の差も併記します。再開処理は実行中はステータスバーに進捗を出し、約束した結末まで伝えます。保留していたソースを何件更新できたか、または再びレート制限に達して自動再試行を行わないことを通知します。別の更新が実行中で手動更新を開始できない場合も、無反応ではなくその旨を表示します。再開レコードは skill 専用の姉妹拡張と同じディレクトリを共有するため untrusted input として読み、サイズ超過のファイルは parse 前に拒否し、source 一覧は上限付きで重複排除し、長すぎる claim 値は破棄します。

### Changed

- 🕓 **Oldest Sources Refresh First** - The full index update walked sources in stored order, so a run cut short by a rate limit always spent its budget on the same head of the list and the tail could stay stale indefinitely. It now walks them oldest first, with never-indexed sources ahead of everything else and ties keeping their stored order, and the not-attempted list is derived from that same order. Membership is unchanged; only the order is. The startup stale refresh keeps its existing cursor rotation / フルインデックス更新は保存順に source を走査していたため、rate limit で中断した実行は毎回同じ先頭部分に予算を使い、末尾がいつまでも古いままになり得ました。未インデックスの source を先頭に、同着は保存順を保ったまま、古い順に走査するようにし、未試行リストも同じ順序から導出します。対象そのものは変わらず、順序だけが変わります。起動時の stale 更新は既存のカーソル回転を維持します。

### Fixed

- 🧹 **Empty Retired Sources in Remote Resources** - A preset source that was retired or consolidated in a newer resource index stayed in the cached index forever, because the bundled-index merge only added and updated entries. Such sources kept showing in Remote Resources as a `0 resources` row (for example `Goose Skills (Official / AAIF)` and `GitHub Copilot for Azure Skills (Official)`). The merge now also drops a cached source that is absent from the bundled index and has no resources and no bundles left. A retired source whose successor is bundled is additionally consolidated, but only for the resources the successor already ships — an entry that exists nowhere else is kept, because its path belongs to the old repository and cannot be served from the new one. User-added sources and any source that still has indexed content are never removed / 新しい resource index で退役または統合された preset source が cached index に残り続けていました。bundled index の merge が追加と更新しか行わなかったためです。該当 source は Remote Resources に `0 resources` の行として表示され続けていました（例: `Goose Skills (Official / AAIF)`、`GitHub Copilot for Azure Skills (Official)`）。merge 時に、bundled index に存在せずリソースも bundle も残っていない cached source を取り除くようにしました。後継 source が同梱されている退役 source は統合しますが、後継側に同じリソースが揃っているものだけが対象です。他に存在しないリソースは、path が旧リポジトリのもので後継からは配信できないため残します。ユーザー追加 source と、まだ内容が残っている source は削除しません。

- 🕒 **Index Freshness Reported Backwards** - The index carried one `lastUpdated` field with two conflicting meanings: a source scan wrote today's date into it, while the bundled-catalog merge overwrote it with the catalog publication date on the next activation. An index scanned minutes ago could therefore report itself weeks old, which drove the "index is out of date" warning. Scans now record a separate `lastScannedAt` instant and `lastUpdated` means the bundled catalog date only. The index-wide warning reads the scan timestamp first and falls back to `lastUpdated` for indexes written by earlier versions, while per-source staleness deliberately keeps using each source's own timestamp so that scanning one source cannot mark every other source fresh. Removing a source no longer counts as a scan, and the four scan paths now agree on one timestamp instead of mixing UTC and local dates / index は `lastUpdated` 1 つに 2 つの意味を持たせていました。source の scan が当日日付を書き込む一方、同梱カタログの merge が次回起動時にカタログ発行日で上書きしていました。このため直前に scan した index が数週間前として報告され、「インデックスが古い」警告の判定を狂わせていました。scan は独立した `lastScannedAt` を記録し、`lastUpdated` は同梱カタログの日付だけを表すようにしました。index 全体の警告は scan 時刻を優先して旧バージョンが書いた index では `lastUpdated` へフォールバックします。source 単位の鮮度判定は各 source 自身の時刻を使い続けます。1 つの source を scan しただけで他の source まで新鮮と判定させないためです。source の削除は scan として扱わなくなり、4 つの scan 経路は UTC と ローカル日付の混在をやめて同じ時刻表現に揃えました。

- 🔎 **Unexplained Empty Sources** - A source row with no indexed resources looked identical to a healthy one, so a retired preset and a source whose last scan came back empty were indistinguishable. Such a row now carries a warning icon and a tooltip stating when the source was last indexed, or that it has never been indexed on this machine, plus the hint to run Update Index. Sources that carry bundles are not flagged / インデックス済みリソースが無い source 行が正常な行と同じ見た目だったため、退役した preset と最後の scan が空で返った source を区別できませんでした。該当行に警告アイコンと、最終インデックス時刻（またはこの端末で未インデックスであること）と「インデックス更新」の案内を出す tooltip を付けました。bundle を持つ source は警告対象にしません。

## [0.2.48] - 2026-08-17

### Fixed

- 🔐 **Remembered GitHub SSO Rejections** - A credential rejected by organization SSO or classic-PAT policy is now remembered per repository owner for 10 minutes, so it is no longer re-sent on every request of the same scan and the 403-then-anonymous-retry cycle stops after the first rejection. The credential fallback walk now classifies and records its own responses, skips candidates already known to be rejected, and a plain permission failure never blocklists an owner. A blocked credential still escalates a raw 404 onto the API URL without its Authorization header, so the 404 keeps the meaning branch fallback depends on while a later credential can still authenticate. The record lives only in memory, is keyed by a token fingerprint that is never logged, and is cleared when an index update, source add, install, resource preview, GitHub search, credential reset, or SSO authorization starts, while shared helpers that run per source or per file deliberately keep it. Starting suppression writes exactly one output-channel line naming the owner and the rejection reason, so a later `404` stays traceable / organization SSO や classic PAT policy に拒否された credential を repository owner 単位で 10 分間記憶し、同じ scan の毎 request で再送しないようにしました。403 と匿名 retry の反復は最初の拒否で止まります。credential fallback walk は自身の response も分類して記録し、拒否済みの候補を飛ばします。単なる権限不足では owner をブロックしません。ブロック済み credential でも raw 404 の API URL への escalation は行い、Authorization だけを外すため、branch fallback が依存する 404 の意味を保ったまま後続の credential が認証できます。記録は memory 上のみで、log に出さない token fingerprint を key にし、index 更新、source 追加、install、resource preview、GitHub 検索、credential reset、SSO 認可の開始時に消去し、source や file ごとに実行される共通 helper では意図的に保持します。抑止開始時には owner と拒否理由を示す output channel の 1 行だけを記録し、後から `404` の原因を追えるようにしました。

- 🧭 **Root-Cause GitHub Failure Reasons** - When one credential is rejected for SSO and a later one only reports a rate limit, the authentication dialog, source-update failure reasons, and Language Model tool results now name the SSO rejection instead of the rate limit, using one shared reason mapping across every surface. The surfaced failure kind is unchanged, so rate-limit batch abort and 404 branch fallback keep behaving exactly as before. An SSO failure also offers a new **Open Organization SSO Authorization** action, built from the `X-GitHub-SSO` header and accepted only for an `https://github.com` organization SSO path. The pending authorization value is stored non-enumerably so serializing the error cannot leak it / ある credential が SSO で拒否され、後続の credential が rate limit だけを返した場合に、認証 dialog と source 更新の失敗理由が rate limit ではなく SSO 拒否を示すようにしました。表面化する failure kind は変更していないため、rate limit による batch 中断と 404 の branch fallback は従来どおり動作します。SSO 失敗時には新しい **organization の SSO 認可を開く** アクションを表示します。URL は `X-GitHub-SSO` header から生成し、`https://github.com` の organization SSO path のみを受け付けます。保留中の認可値は非列挙プロパティとして保持するため、error の serialize で漏れません。認証 dialog、source 更新の失敗理由、Language Model tool の結果は同じ理由 mapping を共有します。

## [0.2.47] - 2026-08-16

### Fixed

- 🧩 **Reliable Resource Actions and Localized Agent UX** - Workspace uninstall and reinstall now move existing resources to the trash, explain how to restore them after a failed reinstall, and require accurate confirmation in both GUI and destructive Language Model tool paths. Single, batch, upgrade-triggered, and Language Model installs no longer report success for partial downloads or cancelled/failed reinstalls. Source-row **Copy URL** now copies the source repository instead of silently doing nothing; **Open in Terminal** opens a file-backed resource's parent directory; orphan marker cleanup confirms the exact file and reports a no-op honestly; and failed output regeneration now offers diagnostics. Language Model tool search, recommendation, install, uninstall, GitHub search, and source-management results now follow `resourceNinja.language`, use resource-oriented terminology, preserve valid Markdown tables, and contain no replacement-character corruption / Workspaceのuninstall/reinstallは既存resourceをごみ箱へ移動し、reinstall失敗時の復元方法を案内するとともに、GUIと破壊的Language Model toolの両方で正確な確認を要求するようにしました。単体、batch、upgrade起点、Language Model経由のinstallは、partial downloadやcancel/失敗したreinstallを成功と表示しません。Source行の **URLをコピー** はsilent no-opではなくsource repository URLをコピーし、**ターミナルで開く** はfile-backed resourceの親directoryを開きます。orphan marker cleanupは対象fileを確認し、変更が無い場合も正しく通知します。output再生成失敗からdiagnosticsも開けます。Language Model toolの検索、推奨、install、uninstall、GitHub検索、source管理結果は`resourceNinja.language`に従い、resource-orientedな用語、正しいMarkdown table、文字化けのない表示へ統一しました。

- 🧭 **Recoverable GitHub Authentication UX** - GitHub authentication failures now show the active credential source and source-specific recovery steps instead of a generic token prompt. Rate-limit reset time, organization SSO, classic-PAT policy, private-repository access, and branch/access failures keep their distinct reasons across install, source update, add-source, search, and Language Model tool surfaces. `GH_TOKEN` now takes precedence over `GITHUB_TOKEN`, matching GitHub CLI. The GitHub Token setting is machine-scoped so a PAT cannot be newly saved in workspace settings; the clear/reset flows remove SecretStorage plus legacy global/workspace/folder setting values while leaving environment variables and GitHub CLI credentials untouched. A new **Show GitHub Authentication Status** command reports the active source without exposing token values, and a handled install recovery no longer produces a second generic error toast / GitHub認証失敗時にgenericなtoken案内ではなく、現在のcredential sourceとsource別の復旧手順を表示するようにしました。rate-limitの再試行時刻、organization SSO、classic PAT policy、private repository access、branch/access failureの原因を、install、source update、source追加、search、Language Model toolの各surfaceで区別します。`GH_TOKEN`を`GITHUB_TOKEN`より優先し、GitHub CLIと一致させました。GitHub Token設定はMachine scopeとし、PATを新たにworkspace settingsへ保存できないようにしました。Clear/ResetはSecretStorageに加えてlegacyのGlobal/Workspace/WorkspaceFolder設定値を削除しますが、環境変数とGitHub CLI credentialは変更しません。新しい **GitHub 認証状態を表示** commandはtoken値を出さずactive sourceを表示し、installの専用復旧dialog後にgeneric error toastが重複表示される問題も解消します。

- 🔑 **GitHub CLI Stored-Credential Fallback** - When a configured or environment-provided GitHub token is stale, GitHub API authentication failures can now continue with the credential stored by GitHub CLI for `github.com`. The `gh auth token --hostname github.com` child process receives a copy of the environment with only `GH_TOKEN` and `GITHUB_TOKEN` removed, so those variables no longer shadow the stored credential; the parent environment remains unchanged, and a GitHub Enterprise token cannot be selected for requests to GitHub.com / 設定または環境変数の GitHub token が期限切れの場合、GitHub API の認証失敗後に GitHub CLI が `github.com` 用に保存している credential へ切り替えられるようにしました。`gh auth token --hostname github.com` の子プロセスには `GH_TOKEN` と `GITHUB_TOKEN` だけを除いた環境のコピーを渡すため、これらの変数が保存済み credential を隠さず、親プロセスの環境は変更しません。また、GitHub.com への request で GitHub Enterprise token が選ばれることも防ぎます。

## [0.2.46] - 2026-08-15

### Fixed

- ⏱️ **Bounded GitHub Operations** - GitHub fetches now share one 60-second operation budget across per-request retries, backoff waits, raw-to-API escalation, anonymous fallback, and credential-source fallback. An already-canceled caller stops before the first request, cancellation during any stage remains an `AbortError`, and an exhausted operation budget reports `ETIMEDOUT` even when a custom request or sleep implementation ignores `AbortSignal`. Existing per-request timeouts and retry-count limits remain intact / GitHub fetchで、request単位のretry、backoff待機、rawからAPIへのescalation、anonymous fallback、credential source fallbackを通じて共通の60秒operation budgetを使うようにしました。既にcancel済みのcallerは最初のrequest前に停止し、各段階でのcancelは`AbortError`のまま維持され、custom requestやsleep実装が`AbortSignal`を無視してもoperation budget超過時は`ETIMEDOUT`を返します。既存のrequest単位timeoutとretry回数上限は維持します。

- 🔒 **Preview and External Index Hardening** - External `search-index.json` and `registry.json` rows now normalize names, paths, descriptions, tags, and finite non-negative star counts at the parser boundary, while the preview escapes the formatted star count again at the HTML sink. Markdown code/link placeholders and CSP nonces now use independent `crypto.randomBytes` tokens, so a resource cannot spoof the former fixed placeholder marker. Shared bug-report URLs cap titles and truncate encoded bodies to a conservative 7,500-character total with an explicit notice, avoiding oversized GitHub issue URLs across every caller / 外部`search-index.json` / `registry.json`のname、path、description、tag、有限で非負のstar数をparser境界で正規化し、previewのHTML sinkでも整形済みstar数を再度escapeするようにしました。Markdownのcode/link placeholderとCSP nonceは独立した`crypto.randomBytes` tokenを使うため、resource側から旧固定placeholder markerを偽装できません。共有bug report URLではtitleを制限し、encoded bodyを明示的な通知付きで全長7,500文字以内へ切り詰めることで、全呼び出し元の過大なGitHub issue URLを防ぎます。

## [0.2.45] - 2026-08-15

### Changed

- 🛡️ **Safer Resource Operations and Recoverable Batches** - Resource installation and recursive deletion now resolve the nearest existing ancestor with `lstat` and `realpath`, reject broken links, and refuse junction or symlink paths that escape the allowed root. GitHub failures now distinguish server and transport errors, retry only those bounded transient kinds, mark internal timeouts as `ETIMEDOUT`, and expire every unverified default-branch fallback after 30 seconds, including an API response with missing branch data. Batch installs, reinstalls, skill deletions, and plugin-resource deletions can now be canceled between resources. Partial summaries use behavior-tested processed counts, report unprocessed items separately, and no longer claim failed deletions succeeded / リソースのインストールと再帰削除で、存在する最寄り祖先を `lstat` と `realpath` で解決し、壊れたリンクを拒否するとともに、許可ルート外を指す junction / symlink 経由の操作を拒否するようにしました。GitHub の失敗は server error と transport error を区別し、この一時的な種別だけを上限付きで再試行します。内部 timeout には `ETIMEDOUT` を付け、API responseにbranch情報が無い場合を含む未確認のdefault branch fallbackは30秒で失効します。一括install / reinstall / skill削除 / plugin resource削除はリソース間でキャンセルできます。部分完了summaryはbehavior test済みの処理済み件数を分母にして未処理件数を別表示し、削除失敗を成功と誤表示しません。

- 📦 **Clean Development Dependency Audit** - Refreshed development dependencies within their existing compatible ranges, including fixed `brace-expansion` and `js-yaml` releases. The complete dependency audit and the runtime-only audit now both report zero vulnerabilities; the lockfile keeps public registry URLs and SHA-512 integrity / 既存の互換range内でdevelopment dependenciesを更新し、修正版`brace-expansion`と`js-yaml`を取り込みました。全依存auditとruntime限定auditはいずれも脆弱性0件となり、lockfileは公開registry URLとSHA-512 integrityを維持します。

### Fixed

- 🪝 **Hook Config Metadata and Legacy Migration** - JSON hook configs now store their resource metadata in an adjacent `<hook>.json.resource-ninja.json` sidecar instead of attempting to write below the JSON file as though it were a directory. File-backed hook detection is shared by metadata and deletion, including custom target folders, so deleting a hook JSON never targets its parent directory. Installer, workspace scanner, user scanner, deletion, and legacy plugin-hook migration share this contract. A filesystem-backed fixture verifies that migration removes an owned legacy hook and sidecar while preserving an unowned file / JSON hook configのresource metadataを、JSON fileをdirectory扱いした配下ではなく、隣接する`<hook>.json.resource-ninja.json` sidecarへ保存するよう修正しました。custom target folderを含め、file-backed hook判定をmetadataと削除で共有するため、hook JSON削除時に親directoryを対象にしません。installer、workspace scanner、user scanner、削除、legacy plugin hook移行はこの契約を共有します。filesystem-backed fixtureで、所有権が一致するlegacy hookとsidecarだけを削除し、所有していないfileは保持することを検証します。

## [0.2.44] - 2026-08-14

### Added

- 🧰 **Codex WinGet Provenance and Alias Troubleshooting** - Codex CLI detection now distinguishes PATH, a WinGet Links executable not inherited by the current process, the official WinGet package executable when no link exists, unsupported package contents, and absence. Windows PATH candidates are restricted to shell-free executables, and multiple package installs are selected deterministically by executable timestamp, package timestamp, then path. The host picker and install/manage confirmations show the actual provenance while Native plugin lifecycle continues through the absolute executable path. A new **Copy Codex CLI Troubleshooting Command** command copies the official `winget install --id OpenAI.Codex -e --source winget --force` recovery attempt without running it or promising that WinGet will repair the alias / Codex CLI検出でPATH、現在processのPATHに含まれないWinGet Links実体、linkがない場合の公式WinGet package実体、未対応package内容、未検出を区別するようにしました。WindowsのPATH候補はshell不要の実行形式に限定し、複数packageは実行ファイル時刻、package時刻、pathの順で決定論的に選びます。host pickerとinstall/manage確認dialogには実際の検出経路を表示し、Native lifecycleはabsolute executable pathで継続します。新しい**Codex CLI のトラブルシューティングコマンドをコピー**は公式の`winget install --id OpenAI.Codex -e --source winget --force`をコピーしますが、自動実行せず、WinGetがaliasを修復することも保証しません。

- 🗂️ **Official GitHub Copilot Plugins Catalog** - Added the official `github/copilot-plugins` repository as a filtered preset source, indexing its `.github/plugin/marketplace.json` plus the five resources physically stored under `plugins/`: two plugin/marketplace rows, two skills, and one hook. External marketplace entries such as WorkIQ and Advanced Security remain catalog metadata instead of becoming fake resources that point at the wrong repository. Refreshed drifted official/community sources and removed stale or duplicate compatibility rows; the resource index advances to v1.28.0 with 2648 resources across 24 sources. The index-wide freshness date remains 2026-07-30 because these were source-filtered scans / 公式`github/copilot-plugins` repositoryをfilter付きpreset sourceとして追加し、`.github/plugin/marketplace.json`と`plugins/`配下に実体がある5resource（plugin/marketplace 2件、skill 2件、hook 1件）を収録しました。WorkIQやAdvanced Securityなど外部repositoryのmarketplace entryは、誤ったrepositoryを指す偽resourceにせずcatalog metadataとして扱います。driftした公式/community sourceを更新し、staleまたは重複したcompatibility rowを除去した結果、resource indexはv1.28.0、2648 resources、24 sourcesへ更新しました。今回はsource-filtered scanのためindex全体のfreshness dateは2026-07-30のまま維持します。

- 🪝 **Plugin Hook Install Namespacing** - Plugin-owned generic `hooks/hooks.json` resources now install as `<plugin>-hooks.json`, using one shared runtime/generator rule. Nested plugin children now bind to the longest matching plugin root before a repository-root marketplace fallback, so `build-perf-cpp` skills and hooks belong to its own manifest while manifest-free Spark skills remain marketplace-owned. This removes the previously grandfathered cross-source `hook:hooks.json` collision for existing Anthropic, AWS, Compound Engineering, and OMX resources as well as the new Copilot source / plugin所有のgenericな`hooks/hooks.json`を、runtime/generator共通規則で`<plugin>-hooks.json`へインストールするようにしました。nested plugin childはrepository rootのmarketplace fallbackより最長一致plugin rootを優先するため、`build-perf-cpp`のskill/hookは自身のmanifestへ帰属し、manifestを持たないSpark skillだけがmarketplace帰属になります。これにより新しいCopilot sourceだけでなく、Anthropic、AWS、Compound Engineering、OMXでgrandfatherされていたcross-source `hook:hooks.json` collisionも解消しました。

- 📊 **Per-host Plugin State and Installed-first Management** - The plugin host picker now checks each available host independently and shows Installed with version, Enabled/Disabled only when known, Not installed, or State unavailable/error. Recommended remains first, then installed compatible hosts are ordered before hosts without the plugin, while a failed state probe is never auto-recommended. VS Code state is read directly from installed resource metadata and combines the exact `chat.pluginLocations` entry with the global plugin switch instead of relying on an uninitialized TreeView cache. Claude Code and Codex management now start from host-reported installed IDs and resolve only exact verified `plugin@marketplace` catalog identities, including marketplace aliases that differ from manifest names. Every host probe and identity resolution has a bounded timeout, and one failure does not block the rest / plugin host pickerで利用可能な各hostの状態を独立確認し、version付きインストール済み、確定できる場合だけ有効/無効、未インストール、状態不明/取得失敗を表示します。おすすめは最上段を維持し、それ以外ではインストール済み互換hostを未導入hostより上へ置き、状態probe失敗hostは自動でおすすめしません。VS Code状態は未初期化のTreeView cacheに頼らずinstalled resource metadataを直接読み、正確な`chat.pluginLocations` entryとglobal plugin switchを組み合わせます。Claude Code/Codex管理はhostが返すinstalled IDを起点に、manifest名と異なるmarketplace aliasも含めて検証済み`plugin@marketplace` catalog identityだけを表示します。各host probeとidentity解決にはtimeoutを設け、1hostの失敗が他を止めません。

- 🚀 **Native Claude Code, Codex, and Cursor Lifecycle** - The earlier safe handoffs in this Unreleased section are now promoted when the corresponding host is available. A standalone Claude Code CLI provides marketplace install, list, update, enable, disable, and uninstall with user/project/local scopes; extension-only environments still open Claude's `/plugins` UI. Codex CLI 0.146+ provides marketplace add/list plus plugin add/list/remove, with the ChatGPT Plugins Directory retained as the extension-only fallback. Cursor, when this extension runs inside Cursor, now copies complete Agent Plugin or Cursor Plugin packages into `~/.cursor/plugins/local/<name>`, stores an ownership fingerprint, refuses overwrite, and deletes only unchanged copies it owns. Every CLI mutation runs through a one-use approved command runner bound to executable realpath/version, argv, cwd, sanitized environment, origin, and target paths / このUnreleased節で先に追加した安全なHandoffを、対応hostが利用可能な場合はNative lifecycleへ昇格しました。standalone Claude Code CLIではuser/project/local scopeのmarketplace install、list、update、enable、disable、uninstallを提供し、拡張だけの環境では従来どおり`/plugins` UIを開きます。Codex CLI 0.146以降ではmarketplace add/listとplugin add/list/removeを提供し、拡張だけの場合はChatGPT Plugins Directoryへフォールバックします。Cursor上でこの拡張を動かす場合は、完全なAgent Plugin / Cursor Plugin packageを`~/.cursor/plugins/local/<name>`へコピーし、所有fingerprintを保存して上書きを拒否し、未変更の所有copyだけを削除します。全CLI mutationは、実行ファイルrealpath/version、argv、cwd、sanitize済みenvironment、origin、target pathへ束縛されたone-use approved runnerを通ります。

- 🧭 **Recommended Plugin Hosts and Safe Fallbacks** - Plugin installs now order compatible hosts with a new `resourceNinja.defaultPluginHost` preference: `auto` recommends a detected native host, `ask` leaves every choice neutral, and explicit User preferences appear first. Workspace values are suggestion badges only and never preselect an external action. VS Code / GitHub Copilot Chat, GitHub Copilot CLI, standalone Claude Code CLI, Codex CLI 0.146+, and Cursor local plugins use native paths. Claude Code or Codex environments that have only the VS Code extension fall back to their official plugin UI. Complete source-resolved packages are required before any external host appears / plugin installの互換hostを、新しい`resourceNinja.defaultPluginHost`設定で並べられるようにしました。`auto`は検出済みNative hostをおすすめし、`ask`は全候補を中立表示、User設定で明示したhostは最上段へ置きます。Workspace値は提案badgeとして表示するだけで、外部操作を事前選択しません。VS Code / GitHub Copilot Chat、GitHub Copilot CLI、standalone Claude Code CLI、Codex CLI 0.146以降、Cursor local pluginsはNative導線を使い、Claude CodeまたはCodexのVS Code拡張だけがある環境では公式plugin UIへフォールバックします。外部hostを表示する前に、完全でsource解決済みのpackageであることを必須にします。

- 🧱 **Multi-host Plugin Foundation** - Added a pure plugin artifact, host capability, adapter registry, recommendation resolver, executable discovery, and one-use execution intent foundation. Artifact metadata separates completeness, provenance, marketplace identity, local-copy versus host-resolved content, and per-host support levels so manifest discovery alone is never treated as a successful install. The execution gate binds executable realpath and version, arguments, working directory, sanitized environment, target paths, origin, and resource identity; rejects replay or post-approval changes; and now controls Copilot CLI, Claude Code, Codex, and Cursor local-copy mutations / pureなplugin artifact、host capability、adapter registry、おすすめresolver、実行ファイル検出、one-use execution intent基盤を追加しました。artifact metadataは完全性、provenance、marketplace identity、local-copyとhost-resolved、host別対応レベルを分離し、manifestを見つけただけでinstall成功と扱わないようにします。execution gateは実行ファイルrealpath/version、引数、working directory、sanitize済みenvironment、target path、origin、resource identityを束縛し、再利用や承認後の差し替えを拒否します。現在はCopilot CLI、Claude Code、Codex、Cursor local-copy mutationをこの境界で制御します。

- 🧩 **Copilot CLI Plugin Manifest Layout** - Plugin discovery now recognizes `.github/plugin/plugin.json` and `.github/plugin/marketplace.json`, including the extra marker depth when resolving the package root for scanning and deletion. A Copilot CLI plugin using its documented `.github/plugin/` layout can therefore appear as an installable plugin instead of being missed / plugin 検出で `.github/plugin/plugin.json` と `.github/plugin/marketplace.json` を認識し、scan と削除の package root 解決でも marker の深さを正しく扱うようにしました。Copilot CLI の公式 `.github/plugin/` layout を使う plugin も見落とされず、インストール可能な plugin として表示されます。

- 🧭 **Copilot CLI Marketplace Plugin Management** - An explicit Agent Plugin install now lets you choose the existing VS Code path or delegate to GitHub Copilot CLI. The CLI path reads the repository's official `marketplace.json`, requires one exact plugin-root match, validates the plugin and marketplace names, checks that an existing marketplace alias still points to the same GitHub repository, and runs `marketplace add` plus `plugin@marketplace` without a shell. It never uses direct repository install or writes Copilot CLI's registry files itself. A modal warns that plugins may load skills, agents, hooks, MCP servers, and LSP servers. Failed installs remove only a marketplace added by that operation and only after re-proving its repository ownership; an explicit uninstall command removes the plugin but keeps its marketplace / Agent Plugin の明示インストール時に、従来の VS Code 向け導線か GitHub Copilot CLI への委譲を選べるようにしました。CLI 導線はリポジトリの正式な `marketplace.json` を読み、plugin root と一意に一致する entry、plugin / marketplace 名、既存 marketplace alias の GitHub repository 一致を検証してから、shell を介さず `marketplace add` と `plugin@marketplace` を実行します。リポジトリからの direct install や Copilot CLI registry file の直接編集は行いません。確認ダイアログでは skills、agents、hooks、MCP servers、LSP servers が読み込まれ得ることを警告します。失敗時はその操作が追加し、かつ cleanup 直前にも repository 所有を確認できた marketplace だけを削除します。明示的な uninstall command は plugin のみを削除し、marketplace は残します。

- 🔌 **Register Installed Plugin Locations** - Installing a `plugin` resource can now add its folder to the VS Code `chat.pluginLocations` setting, which is the only place VS Code loads local Agent Plugins from, so an installed plugin no longer stays inactive. The new `resourceNinja.registerPluginLocation` setting chooses `always`, `prompt` (default), or `never`; a batch install asks once for every plugin it installed; the entry is always written to user settings because the key is a machine-specific absolute path; nothing is asked and nothing is written when every folder is already registered and enabled; registering forces the folders you asked for to `true` — including one you had previously disabled, because otherwise the plugin still would not load after a message said it was registered — while every other entry keeps its value, so a location you disabled and did not ask to register stays disabled; the setting is re-read after you answer the prompt, so a change made in another window while the dialog was open is not discarded; deleting a plugin group removes only the registered entries the deleted files actually lived under, which now includes a plugin installed to a custom target folder, and never an unrelated entry; and `chat.plugins.enabled` is never changed, only reported when it is off; nothing is asked and nothing is written on a VS Code older than 1.116, which is the first version that registers `chat.pluginLocations`, so the question is never raised where the answer could not be honored; the prompt names `chat.pluginLocations` and says the entry goes into your user settings; and the success notification carries an **Open chat.pluginLocations** button so you can see and undo what was written / `plugin` リソースのインストール時に、そのフォルダーを VS Code の `chat.pluginLocations` 設定へ登録できるようにしました。VS Code はここに登録されたパスからのみローカル Agent Plugin を読み込むため、インストール済み plugin が読み込まれないままになる問題を解消します。新設定 `resourceNinja.registerPluginLocation` で `always` / `prompt`（既定）/ `never` を選べ、まとめてインストールした場合も確認は 1 回だけです。キーはマシン固有の絶対パスのため常にユーザー設定へ書き込み、すべてのフォルダーが既に登録済みかつ有効なら確認も書き込みも行いません。登録操作では、指定したフォルダーを（以前に無効化していた場合も含めて）`true` にします。そうしないと「登録しました」と表示されても plugin が読み込まれないためです。指定していない他のエントリは値をそのまま保つので、自分で無効化した場所は無効のまま残ります。設定は確認ダイアログに答えた後で読み直すため、ダイアログを開いている間に別ウィンドウで加えられた変更を破棄しません。plugin グループの削除時は、削除したファイルが実際に配置されていた登録済みエントリだけを削除し、custom ターゲットへインストールした plugin も対象になります。無関係なエントリは削除しません。`chat.plugins.enabled` は変更せず、false の場合に通知でお知らせするだけです。`chat.pluginLocations` を登録する最初のバージョンは VS Code 1.116 のため、それより古いバージョンでは確認も書き込みも行わず、反映できない質問をしません。確認メッセージには `chat.pluginLocations` という設定名と、ユーザー設定へ書き込むことを明記しました。登録完了の通知には **chat.pluginLocations を開く** ボタンを追加し、書き込んだ内容の確認と取り消しができます。

### Fixed

- 🔌 **Deleting A Plugin Any Other Way Also Clears Its Location** - Removing an installed plugin folder used to clear its `chat.pluginLocations` entry only through **Delete Plugin Resources**. Deleting the plugin row from the User / Global Resource Home view, or uninstalling it from the browse view, left the setting pointing at a folder that no longer exists. The unregistration now lives in one shared helper that every delete path calls, so the entry goes with the folder no matter which action removed it; this includes a skill uninstall, because the skills directory is a configurable path and a folder deleted under it can be a plugin, and it stays a no-op for a folder the setting never listed. It still removes only the registered entries the deleted folder actually lived under — including a plugin installed to a custom target — and never an unrelated one, and it now also removes the entries registered inside a deleted directory, so deleting a folder that holds plugin folders no longer leaves every one of them registered at a path that is gone, while a sibling whose path merely shares a prefix is left alone. It still writes to your user settings, and still does nothing on a VS Code older than 1.116. Reinstalling a plugin now offers the registration again for the folder the install actually created, instead of leaving the plugin installed but no longer loaded: the destination is the one the install itself reports having written to, so a setting changed while the reinstall was in progress can no longer register a folder that was never created, which matters because a plugin found under a configured user data directory is always reinstalled into the fixed global resource home `plugins` directory, so the old entry is dropped with the old folder and the new location is the one offered. The offer goes through the normal install prompt, so `resourceNinja.registerPluginLocation` still decides and a reinstall never registers silently when you chose `never`. Every install path now takes the destination from the install itself, including a batch install, which used to recompute it after the install had already run and so could register a folder a setting change had moved. Removing an entry now stops at the nearest folder carrying the plugin's name, so a workspace folder that happens to repeat that name keeps its own registration. And a plugin whose files could not all be downloaded is no longer registered at all: the partial folder is left for you to inspect, the warning about the missing files is unchanged, and a batch install counts it with the failures it already reports instead of quietly activating an empty plugin / インストール済み plugin のフォルダーを削除したとき、`chat.pluginLocations` のエントリが消えるのは **プラグインのリソースを削除** からだけでした。User / Global Resource Home ビューで plugin の行を削除した場合や、ブラウズビューからアンインストールした場合は、存在しないフォルダーを指したまま設定が残っていました。登録解除処理を共有ヘルパーへ集約してすべての削除経路から呼ぶようにしたため、どの操作で削除してもエントリがフォルダーと一緒に削除されます。skills ディレクトリは設定で変更できてその配下の削除対象が plugin になり得るため、skill のアンインストールも同じヘルパーを呼びます（設定に載っていないフォルダーでは何もしません）。削除したフォルダーが実際に属していた登録エントリだけを対象とする点（カスタムターゲットへインストールした plugin を含む）、無関係なエントリに触れない点、ユーザー設定へ書き込む点、VS Code 1.116 未満では何もしない点は従来どおりです。加えて、削除したディレクトリの内側に登録されていたエントリも削除するようになり、plugin フォルダーを含むディレクトリを削除したときに、存在しないパスの登録が残らなくなりました（パスの先頭が一致するだけの兄弟フォルダーには触れません）。再インストールでは、インストールが実際に作成したフォルダーに対して登録を再度提案するようにし、plugin がインストール済みなのに読み込まれない状態を解消しました。宛先はインストール自身が報告した書き込み先を使うため、再インストール中に設定が変わっても、作成されていないフォルダーを登録することはありません。設定した user data ディレクトリ配下で見つかった plugin は必ず固定のグローバルリソースホーム `plugins` ディレクトリへ再インストールされるため、古いフォルダーとともに古いエントリを削除し、新しい場所を提案します。提案は通常のインストールと同じ導線を通るため、`resourceNinja.registerPluginLocation` の設定が引き続き効き、`never` を選んでいる場合に再インストールが黙って登録することはありません。宛先はどのインストール経路でもインストール自身の報告値を使うようにし、インストール後に宛先を計算し直していたまとめてインストールでも、設定変更でインストール先が変わったフォルダーを登録することがなくなりました。エントリの削除は plugin 名を持つ最も近いフォルダーで止まるようにし、同じ名前を繰り返すワークスペースフォルダーの登録が巻き添えで消えなくなりました。さらに、一部のファイルをダウンロードできなかった plugin は登録しないようにしました。中身を確認できるようフォルダーはそのまま残し、欠落を知らせる警告も従来どおり表示し、まとめてインストールでは既存の失敗件数に数えるため、空の plugin が黙って有効化されることはありません

- 🧩 **Installed Plugins Appear In The Installed View** - A `plugin` resource installed as a whole package under `.github/plugins/<name>/` was copied to disk but never scanned, so it did not show up anywhere in this extension and its **Delete Plugin Resources** action — the action that also removes the folder from `chat.pluginLocations` — could not be reached. The workspace scan now reads each installed plugin's manifest, including the `.claude-plugin/`, `.codex-plugin/`, `.cursor-plugin/`, and `.plugin/` marker forms as well as `plugin.json`, `gemini-extension.json`, `apm.yml`, and `apm.yaml`, and the plugin appears under **Plugin Origins**. Only the manifest is read: the skills, agents, and MCP config a plugin ships stay part of their package instead of being listed a second time as standalone resources, and installing an individual child resource out of a plugin is unchanged. Deleting an installed plugin now moves the whole plugin folder to the trash instead of only its manifest, so the copied package is no longer left behind as an orphaned directory; the folder is resolved from the manifest — including the marker forms, where the plugin root is the directory above `.claude-plugin/` and friends — and the delete still refuses any target that resolves outside the resource root the plugin was scanned from. The User / Global Resource Home scan now follows the same rule: it used to walk into an installed plugin folder and list that plugin's own skills, agents, hooks, and MCP config as standalone user resources, so the same plugin showed a different resource count depending on scope and invited you to delete a piece of a package that VS Code already loads through `chat.pluginLocations`. It now stops at the plugin folder and lists only the manifest, so a plugin looks identical in every scope; the plugin itself still appears under **Plugin Origins**, and **Delete Plugin Resources** still removes the whole folder and its `chat.pluginLocations` entry. A package that ships several accepted manifests at once — `awslabs/agent-plugins` ships both `.claude-plugin/` and `.codex-plugin/`, and a package can carry a root `plugin.json` beside `gemini-extension.json` or `apm.yml` — is now one row instead of one row per manifest, and every scope picks the same manifest through a single shared precedence that ranks the marker forms above the root forms. The User / Global Resource Home guard is also scoped correctly now: it collapses only `<Global Resource Home>/plugins/<name>/`, so a `plugins` directory nested deeper in the tree, such as one inside a skill, keeps its recursive walk instead of having its contents hidden, and the directory name is matched case-insensitively so an install directory that a case-insensitive filesystem serves as `Plugins` is collapsed like any other / `.github/plugins/<name>/` へパッケージ一式としてインストールした `plugin` リソースは、ファイルはコピーされてもスキャン対象外だったため拡張機能上のどこにも表示されず、`chat.pluginLocations` からの登録解除も行う **プラグインのリソースを削除** も実行できませんでした。ワークスペーススキャンがインストール済み plugin の manifest（`plugin.json` / `gemini-extension.json` / `apm.yml` / `apm.yaml` と `.claude-plugin/` / `.codex-plugin/` / `.cursor-plugin/` / `.plugin/` のマーカー形式）を読み取るようにし、**プラグイン由来** に表示されるようにしました。読み取るのは manifest だけで、plugin に含まれる skills / agents / MCP config は単独リソースとして二重に並ばずパッケージの一部のままです。plugin 内の個別リソースをインストールする動作は変更していません。また、インストール済み plugin の削除では manifest だけでなく plugin フォルダー全体をごみ箱へ移動するようにし、コピーされたパッケージが孤立したディレクトリとして残らないようにしました。フォルダーは manifest から解決し（マーカー形式では `.claude-plugin/` などの 1 つ上のディレクトリが plugin root です）、削除対象がスキャン元のリソース root の外に解決される場合は、これまでどおり削除を拒否します。ユーザー / グローバル リソース ホームのスキャンも同じ扱いに揃えました。従来はインストール済み plugin のフォルダー内部まで再帰的に走査し、その plugin 自身の skills / agents / hooks / MCP config を単独のユーザーリソースとして列挙していたため、同じ plugin でもスコープによってリソース数が変わり、VS Code が `chat.pluginLocations` 経由ですでに読み込んでいるパッケージの一部を個別に削除できてしまう状態でした。今後は plugin フォルダーで走査を止めて manifest だけを列挙するため、どのスコープでも同じ見え方になります。plugin 自体は引き続き **プラグイン由来** に表示され、**プラグインのリソースを削除** はフォルダー全体と `chat.pluginLocations` の登録を削除します。また、`awslabs/agent-plugins` のように `.claude-plugin/` と `.codex-plugin/` を同梱する場合や、root の `plugin.json` と `gemini-extension.json` / `apm.yml` を併せ持つ場合など、1 つのパッケージが複数の manifest を持っていても manifest ごとに行が増えず 1 行になり、marker 形式を root 形式より優先する単一の共通ルールにより、どのスコープでも同じ manifest が選ばれます。User / Global Resource Home 側の判定範囲も修正し、`<Global Resource Home>/plugins/<name>/` だけを畳むようにしました。skill の中など、より深い階層にある `plugins` ディレクトリは中身が隠れず再帰的に走査され、大文字小文字を区別しないファイルシステムで `Plugins` として見えるインストール先も同様に畳まれます。

## [0.2.43] - 2026-08-13

### Added

- 📚 **Refreshed Azure Skills Catalog** - The bundled resource index now carries 2572 resources, picking up `azure-kubernetes-app-deploy` that the upstream `microsoft/azure-skills` repository added after the previous scan / 同梱リソース index を 2572 件に更新し、前回スキャン以降に上流 `microsoft/azure-skills` へ追加された `azure-kubernetes-app-deploy` を取り込みました。

- 🧩 **Agent Plugins 1.0.0 Manifests** - A `plugin.json` is now recorded as the `agent-plugins` manifest kind instead of a generic plugin manifest when it declares `$schema` exactly `https://agent-plugins.org/schemas/1.0.0/plugin.schema.json` and satisfies the manifest rules the specification makes fatal: a `name` of 1-64 characters of lowercase letters, digits, hyphens, and periods that starts and ends with a letter or digit and contains no `--` or `..`; string `version`, `description`, `homepage`, `repository`, and `license` when present; a `keywords` array of strings; and an `author` object whose only fields are `name`, `email`, and `url`, each a string. Nothing else is checked, because the specification requires an unknown top-level field and a non-object `extensions` to be ignored rather than rejected, forbids inspecting the contents of `extensions` members, and forbids rejecting a manifest merely because `version` is not SemVer, `license` is not an SPDX identifier, or a URL or email field is not in a recognized format. A manifest that declares the schema but breaks one of the fatal rules keeps the plain `plugin` manifest kind and stays in the catalog, with the violated rule prefixed to its description as `[Agent Plugins 1.0.0: <reason>]` and also written to the **Agent Resources Ninja** Output Channel on every index update that parses it, so an install is never offered as conformant when a conformant client would reject the whole plugin. A conformant manifest that carries no description of its own is described as `Agent Plugins 1.0.0 manifest for <name>`. The schema value is only compared as an exact string because the specification forbids retrieving the schema while a plugin is being loaded, so nothing is fetched and a future Agent Plugins schema version is recorded as a plain plugin. `.claude-plugin/`, `.codex-plugin/`, `.cursor-plugin/`, and `.plugin/` marker manifests keep their existing path-derived kind / `$schema` が `https://agent-plugins.org/schemas/1.0.0/plugin.schema.json` と完全一致し、かつ仕様が fatal とする manifest ルール（小文字英字・数字・ハイフン・ピリオドで 1〜64 文字、先頭と末尾は英数字、`--` と `..` を含まない `name`、存在する場合は文字列の `version` / `description` / `homepage` / `repository` / `license`、文字列配列の `keywords`、`name` / `email` / `url` だけを持ち各値が文字列の `author` オブジェクト）を満たす `plugin.json` を、汎用の plugin manifest ではなく `agent-plugins` manifest kind として記録するようにしました。これ以外は検査しません。仕様は未知のトップレベルフィールドと非オブジェクトの `extensions` を拒否せず無視することを求め、`extensions` の中身の検査を禁じ、`version` が SemVer でない、`license` が SPDX 識別子でない、URL や email の形式が認識できないという理由だけでの拒否も禁じているためです。schema を宣言していても fatal なルールに違反する manifest は通常の `plugin` manifest kind のままカタログに残し、違反したルールを description の先頭に `[Agent Plugins 1.0.0: <理由>]` として付け、その manifest を解析するインデックス更新のたびに **Agent Resources Ninja** Output Channel にも出力します。仕様準拠クライアントが plugin 全体を拒否するものを、適合済みとして提示しません。適合していて説明を持たない manifest は `Agent Plugins 1.0.0 manifest for <name>` と表示します。仕様は plugin 読み込み時に schema を取得することを禁じているため、値は文字列の完全一致だけで判定し、取得は行いません。将来の Agent Plugins schema バージョンは通常の plugin として記録します。`.claude-plugin/` / `.codex-plugin/` / `.cursor-plugin/` / `.plugin/` のマーカー manifest は従来どおりパス由来の kind を保ちます。
- 🔌 **Plugin MCP and Hook Locations** - A plugin's `.mcp.json` is now indexed as an MCP config resource, and a `hooks.json` at the plugin root is now indexed as a hook resource, so Copilot-style plugins expose the same child resources as the `mcp.json` and `hooks/<name>.json` layouts already did / plugin 直下の `.mcp.json` を MCP config リソースとして、plugin root の `hooks.json` を hook リソースとして index するようにしました。Copilot 形式の plugin でも、`mcp.json` や `hooks/<name>.json` 配置と同じ子リソースが見えるようになります。

### Changed

- 🗂️ **Nested Plugin Manifests** - `plugin.json`, `gemini-extension.json`, `apm.yml`, and `apm.yaml` are now recognized by file name at any depth instead of only at the repository root, and the plugin root resolves to the directory that holds the manifest. A `plugins/<name>/plugin.json` layout is therefore indexed as its own plugin package rooted at `plugins/<name>` rather than being missed or attributed to the repository root / `plugin.json` / `gemini-extension.json` / `apm.yml` / `apm.yaml` を、リポジトリ root だけでなく任意の階層でファイル名から認識するようにし、plugin root は manifest を含むディレクトリとして解決するようにしました。`plugins/<name>/plugin.json` 形式は、見落としやリポジトリ root への誤帰属ではなく、`plugins/<name>` を root とする独立した plugin package として index されます。

### Fixed

- 🛡️ **Downloads Stay Inside The Install Root** - File and directory names come from third-party repositories, and a name such as `..\..\..\evil.txt` is a single valid file name in git that turns into real separators on Windows, so a download could write outside the resource being installed. Every remote entry name is now checked before it becomes a local path: `.`, `..`, a name containing `/`, `\`, `:`, a NUL byte or another control character, a name ending in a dot or a space, and a Windows reserved device name such as `CON` or `COM1` are skipped with a warning in the **Agent Resources Ninja** Output Channel while the remaining entries still install, as the Agent Plugins 1.0.0 specification requires. Each resolved destination is additionally asserted to stay inside the download root, and every recursive delete reachable from an uninstall or an install rollback now refuses to run when its target resolves outside the root that operation is allowed to touch. A file named exactly `.skill-meta.json` or `.resource-ninja.json` that arrives inside a downloaded directory is now skipped instead of installed, while a repository file that merely ends with that suffix, such as `payload.resource-ninja.json`, still installs normally. More importantly, a filesystem path is never taken from sidecar content anywhere in the read path: every reader of `.skill-meta.json` now drops the recorded `skillFilePath` and `relativePath`, and the scan overwrites them with where it actually found the resource, so a sidecar already sitting on disk — placed by a repository before the download-time skip existed, or restored from a backup — can no longer supply the absolute path a later uninstall would delete; an uninstall handed an absolute path is now bounded by the roots this extension installs into (the workspace folder, the configured resources directory and additional resource roots, the configured global resource home, and the VS Code user data directories) instead of by the delete target's own parent. A resource whose dependent file was rejected is no longer reported as a clean install either: the rejection is recorded as `incomplete` in `.skill-meta.json` and raised to the caller, exactly as an install that only wrote the generated template already was. `CONIN$`, `CONOUT$`, and the superscript forms `COM¹` and `LPT¹` that Win32 resolves to the `COM1` and `LPT1` devices are rejected as reserved names as well / ファイル名やディレクトリ名は第三者リポジトリ由来で、`..\..\..\evil.txt` のような名前は git 上は 1 つの正当なファイル名でありながら Windows では実際の区切り文字になるため、インストール対象の外へ書き込めてしまう状態でした。リモートの entry 名をローカルパスにする前に検証し、`.` / `..`、`/` `\` `:` や NUL などの制御文字を含む名前、末尾がドットまたは空白の名前、`CON` や `COM1` などの Windows 予約デバイス名をスキップして **Agent Resources Ninja** Output Channel に警告を出し、Agent Plugins 1.0.0 仕様どおり残りの entry はインストールを継続します。解決後の書き込み先がダウンロード root の内側に収まることも併せて検証し、アンインストールとインストールのロールバックから到達する再帰削除は、対象がその操作に許された root の外へ解決された場合に実行を拒否するようにしました。ダウンロードしたディレクトリに含まれる `.skill-meta.json` / `.resource-ninja.json` は、その 2 つのファイル名完全一致のときだけインストールせずにスキップし、`payload.resource-ninja.json` のように末尾が一致するだけのリポジトリファイルは通常どおりインストールします。さらに重要な点として、読み取り経路のどこでも sidecar の内容からファイルシステムパスを受け取らないようにしました。`.skill-meta.json` の全読み取り箱所で記録済みの `skillFilePath` / `relativePath` を破棄し、走査側が実際に見つけた場所で上書きするため、ダウンロード時のスキップが入る前に置かれたりバックアップから戻ったりして既にディスク上にある sidecar でも、後のアンインストールで削除される絶対パスを与えられなくなります。絶対パスを渡されたアンインストールは、削除対象自身の親ではなく、この拡張機能がインストール先に使う root（ワークスペースフォルダー、設定されたリソースディレクトリと追加リソース root、設定されたグローバルリソース home、VS Code のユーザーデータディレクトリ）で境界を取ります。依存ファイルが拒否されたリソースも成功としては返さず、生成テンプレートだけが残ったインストールと同じく `.skill-meta.json` へ `incomplete` を記録して呼び出し元へ失敗を返します。Win32 が `COM1` / `LPT1` デバイスとして解決する `COM¹` / `LPT¹` などの上付き数字形式と、`CONIN$` / `CONOUT$` も予約名として拒否します。

## [0.2.42] - 2026-08-08

### Fixed

- 🔒 **Overlapping Updates No Longer Drop An Entry** - `AGENTS.md`, `hooks.json`, and `mcp.json` are rewritten in full, and commands, configuration changes, the chat participant, and the language-model tools all trigger those rewrites independently. Two overlapping passes could read the same starting state and let the later write discard what the earlier one had just added, so a freshly installed resource could silently go missing from the generated block. Each of those files now has a serialized in-process update queue that also covers the section-removal and hook-config restore paths. Two VS Code windows on the same workspace are still independent processes / `AGENTS.md` / `hooks.json` / `mcp.json` は毎回まるごと書き直しており、コマンド、設定変更、チャット参加者、言語モデル用ツールがそれぞれ独立にその書き直しを起動します。処理が重なると同じ開始状態を読み、後の書き込みが直前の追加を捨てることがあり、インストール直後のリソースが生成ブロックから黙って消える場合がありました。これら 3 ファイルごとにプロセス内の直列化キューを設け、セクション削除と hook config 復元の経路も対象にしました。同じワークスペースを開いた 2 つの VS Code ウィンドウは別プロセスのままです。

- 🛡️ **Untrusted Resource Text Cannot Break The Generated Block** - Resource names, descriptions, sources, and paths come from third-party repositories and are written into the generated instruction file and ref catalogs, which an agent loads on every turn. They are now collapsed to a single line, stripped of HTML comment delimiters, and escaped in the table cell, the markdown link label, and the link destination, so a resource can no longer break out of its row, inject a heading, or terminate the managed section. The resource tables returned to the language model are escaped the same way. Six descriptions in the bundled index already contained a line break / リソースの name / description / source / path は第三者リポジトリ由来で、エージェントが毎ターン読み込む instruction file と ref カタログに書き込まれます。これらを 1 行へ畳み、HTML コメント記号を無効化し、テーブルセル・Markdown リンクのラベル・リンク先をエスケープするようにしました。行から抜け出して見出しを注入したり、管理ブロックを終端させたりできなくなります。言語モデルへ返すリソース表も同じ経路でエスケープします。同梱インデックスの 6 件は既に改行を含んでいました。

- 🧱 **Placeholder Installs Are Failures** - A skill install that could only write the generated template is no longer reported as success. It records `incomplete` in `.skill-meta.json`, raises a failure so batch summaries count it, and offers `Reinstall` / `Update Index` / `Report Bug` / `Delete`. Bulk operations and the language-model install tool stay silent and report the failure in their own summary / 生成テンプレートしか書けなかった skill インストールを成功として扱わなくなりました。`.skill-meta.json` に `incomplete` を記録し、失敗として扱うためバッチ集計にも反映され、`再インストール` / `インデックス更新` / `バグ報告` / `削除` を提示します。一括操作と言語モデル用インストールツールではダイアログを出さず、それぞれのサマリで失敗として報告します。
- 🔑 **Credential Fallback From Any Source** - A failed GitHub request now walks every credential source instead of only continuing when the failed token came from SecretStorage, so a stale environment variable, `gh` CLI, or legacy setting no longer makes a private repository look like a 404. Tokens already tried are excluded so the walk cannot ping-pong between sources / GitHub リクエストの失敗時に、失敗したトークンが SecretStorage 由来のときだけでなく全ての認証ソースを順に試すようになりました。環境変数、`gh` CLI、旧設定のトークンが古い場合でも private repository が 404 に見えなくなります。試行済みトークンは除外するため、同じソース間を往復しません。

### Added

- ⏱️ **Rate-limit Backoff** - GitHub requests now retry `429`, `502`, `503`, and `504` with a single bounded backoff layer that honors `Retry-After` and `x-ratelimit-reset`, gives up rather than waiting more than 20 seconds, and never retries `401` / `403` / `404` so it cannot fight the credential fallback. Cancellation is honored during the wait / GitHub リクエストが `429` / `502` / `503` / `504` を単一のバックオフ層で再試行するようになりました。`Retry-After` と `x-ratelimit-reset` を尊重し、20 秒を超える待機は諦めます。`401` / `403` / `404` は再試行しないため認証フォールバックと衝突しません。待機中のキャンセルも効きます。
- ⚠️ **Incomplete Resource Visibility** - A resource whose content was never downloaded now shows a warning icon and an `Incomplete` status on every metadata-backed listing: the workspace tree, the user and global resource tree, the reinstall picker, the `/list` chat reply, and the workspace resource tables the language-model tools return, which are also told not to rely on its contents. In every generated list (`AGENTS.md` block, ref catalogs, and the legacy / compact / full sections) the description cell is prefixed with `[incomplete]` so an agent does not trust a broken resource. Skills installed before this flag existed are detected from content already read during the scan / 実体をダウンロードできなかったリソースを、metadata を持つ一覧面すべてで警告アイコンと `不完全` 表示にしました。対象はワークスペースツリー、ユーザー/グローバルリソースツリー、再インストールピッカー、`/list` のチャット応答、言語モデル用ツールが返すワークスペースリソース表で、モデルには内容を信用しないよう伝えます。生成される一覧（`AGENTS.md` ブロック、ref カタログ、legacy / compact / full セクション）では説明欄の先頭に `[incomplete]` を付け、エージェントが壊れたリソースを信用しないようにします。このフラグ導入前に入れた skill も、スキャン時に既に読んでいる本文から判定します。
- 🧪 **Release Guards** - The regression suite now checks that the newest released `CHANGELOG` heading matches `package.json`, and that `CHANGELOG.md`, both READMEs, and both NLS files contain no `U+FFFD` replacement characters. Two replacement characters that had shipped in the `0.2.41` changelog were repaired / 回帰テストで、`CHANGELOG` の最新リリース見出しが `package.json` と一致すること、および `CHANGELOG.md` / README 2 種 / NLS 2 種に `U+FFFD` 置換文字が無いことを検証するようにしました。`0.2.41` の changelog に混入していた置換文字 2 件も修正しました。
- 🔭 **Retry Diagnostics** - Each backoff wait, each credential-source switch, and each retry abandoned because the required wait exceeded the cap is now written to the **Agent Resources Ninja** Output Channel, so a slow source update is explainable instead of silent. Diagnostics carry only the host and path, never a token or a query string, and the request-timeout error was narrowed the same way / バックオフの待機、認証ソースの切り替え、待機上限超過による再試行の打ち切りを **Agent Resources Ninja** Output Channel に出力するようにしました。source 更新が遅いときに理由を追えます。出力するのは host と path だけで、トークンや query string は含みません。リクエストのタイムアウトエラーも同じ形式に絞りました。

### Changed

- 📏 **Marker Fits The Row Budget** - The `[incomplete]` marker is now counted inside the generated row's character budget instead of being prepended after truncation, so a marked row no longer exceeds the documented 200 / 100 character limits / `[incomplete]` マーカーを切り詰めの後ろに付け足すのをやめ、生成行の文字数予算に含めて計算するようにしました。マーカー付きの行が 200 / 100 文字の上限を超えなくなります。

## [0.2.41] - 2026-08-07

### Added

- 🔑 **GitHub Token in SecretStorage** - The GitHub token is now kept in VS Code SecretStorage instead of a settings value. An existing token in the legacy setting is migrated on activation and kept in sync when the setting changes, and a new `Clear Stored GitHub Token` / `保存済み GitHub トークンをクリア` command removes it. The command is available from the Command Palette and is offered directly from the install and index-update recovery dialogs, and it only clears SecretStorage so environment variables and the `gh` CLI credential are left untouched / GitHub トークンを設定値ではなく VS Code SecretStorage で保持するようにしました。旧設定にトークンがある場合は起動時に移行し、設定変更時も同期します。新しい `Clear Stored GitHub Token` コマンドで削除でき、コマンドパレットのほかインストールや index 更新の復旧ダイアログからも実行できます。削除するのは SecretStorage だけで、環境変数や `gh` CLI の認証情報は変更しません。
- 🛡️ **Repository Identity Check** - A source records the GitHub repository id whenever a scan can resolve it, and refuses to update when the URL later resolves to a different repository, so a deleted or renamed-away repository name cannot be re-registered by someone else and silently served as the same source. When GitHub does not return an id the check stays disabled and the skip is logged. Re-adding the source shows a confirmation dialog with an explicit `Approve Repository Change` / `別リポジトリへの差し替えを承認` action / source はスキャンで解決できたときに GitHub の repository id を記録し、以降その URL が別 repository に解決された場合は更新を拒否します。削除や rename 後に同名 repository が第三者へ再登録されても、同じ source として黙って配信されません。id を取得できない場合は検証を無効化してログに残します。同じ source を再追加すると確認ダイアログが出て、明示的に承認できます。
- 🧭 **Declarative Source Scanner** - A source can declare which scan strategy it uses instead of relying on repository-name matching. Repository-name matching remains only as a fallback for sources that do not declare one / source は repository 名の一致に頼らず、使用するスキャン方式を宣言できるようになりました。repository 名一致は未宣言 source 向けの fallback としてのみ残ります。

### Changed

- 🧯 **Empty Scan Protection** - A scan that succeeds but returns no resources no longer wipes that source. A full refresh keeps the existing resources and records it in the output channel, and a single-source refresh reports the result with an `Apply Empty Result` / `空の結果を反映` action so shrinking the index stays an explicit choice / スキャンが成功してもリソースが 0 件だった場合、その source を消さなくなりました。全体更新は既存リソースを保持して output channel に記録し、単一 source 更新は結果を報告して明示操作でのみ縮退できます。
- ⏳ **Stale Refresh Cap** - The startup refresh of stale source indexes now updates at most 5 sources per launch and rotates the starting point, so a large workspace no longer spends its GitHub quota in one go and a repeatedly failing source cannot starve the ones behind it. Deferred sources are listed in the output channel / 起動時の stale source index 更新は 1 回あたり最大 5 source までにし、開始位置をローテーションします。GitHub の quota を一度に使い切らず、失敗し続ける source が後続を止めることもありません。繰り越した source は output channel に出力します。
- 🔗 **Renamed Repository Follow-up** - A source scan resolves the canonical owner and repository name before building request URLs and writes the result back, so a renamed upstream repository keeps working without editing the source / source スキャンはリクエスト URL を組み立てる前に canonical な owner / repository 名を解決して書き戻すため、upstream の rename 後も source を編集せずに使えます。

### Fixed

- 🔐 **GitHub Failure Diagnosis** - An organization SSO failure on a request that was escalated to the authenticated API is now retried anonymously, an exhausted anonymous rate limit is no longer reported as `SSO required`, and code search failures are classified instead of always claiming a rate limit. Rate-limit failures now correctly stop a batch update early / 認証付き API へ昇格したリクエストで発生した組織 SSO エラーも匿名リトライの対象になりました。匿名側のレート制限枯渇が `SSO 認証が必要` と誤表示されることがなくなり、コード検索の失敗も一律 rate limit と断定せず分類します。rate limit 失敗はバッチ更新を正しく早期停止させます。
- 🧩 **Bundled Preset Precedence** - The bundled preset index no longer overwrites the repository facts a scan resolved, so a followed rename is not reverted on every launch, and preset merging tolerates older index files that omit categories or bundles / 同梱プリセット index がスキャンで解決した repository 情報を上書きしなくなり、追従した rename が起動のたびに巻き戻ることがなくなりました。categories や bundles を持たない古い index file もマージできます。

## [0.2.40] - 2026-07-30

### Changed

- ☁️ **Canonical Azure Source** - Consolidated the retired `microsoft/GitHub-Copilot-for-Azure` plugin payload source into `microsoft/azure-skills`, removing 38 stale duplicate resources and refreshing Resource Index v1.27.0 to 2571 resources across 23 sources / 廃止された `microsoft/GitHub-Copilot-for-Azure` plugin payload source を `microsoft/azure-skills` へ統合し、stale な重複リソース38件を削除しました。Resource Index v1.27.0 は23 sources・2571 resourcesです。

### Fixed

- 🔄 **Retired Source Metadata Migration** - Added a compatibility alias so installed skill metadata using the retired Azure source ID resolves to the canonical source during index matching and reinstall / 廃止済み Azure source ID を使うインストール済み skill metadata が index 照合・再インストール時に canonical source へ解決される互換 alias を追加しました。
- 🚦 **Manual Source Update Results** - Explicit full-index updates now force-scan configured sources, advance progress only after each source completes, stop after a classified GitHub rate-limit failure, preserve failed and unattempted source entries, log per-source `OK` / `FAILED` / `SKIPPED` diagnostics, and return one localized partial-result summary to notifications and the Language Model Tool. The authentication recovery action opens the relevant setting directly without a duplicate error dialog / 明示的な全 index 更新は設定済み source を force scan し、各 source の完了後だけ進捗を進め、分類済み GitHub rate limit 後に停止して失敗・未試行 source の既存 entry を保持するようにしました。source ごとの `OK` / `FAILED` / `SKIPPED` 診断を記録し、通知と Language Model Tool へ日英の1件の部分結果 summary を返します。認証復旧 action は重複エラーダイアログを出さず該当設定を直接開きます。

## [0.2.39] - 2026-07-29

### Added

- 🔍 **Source-scoped Installability Audit** - Added `--sources` and `RESOURCE_NINJA_SOURCES` filtering with hard failures for empty or unknown source IDs, allowing stale source migrations to be validated without auditing or pruning unrelated resources / `--sources` と `RESOURCE_NINJA_SOURCES` による絞り込みを追加し、空または未知の source ID はエラーにしました。stale source migration を他リソースの監査・prune と切り離して検証できます。
- 🛡️ **Rate-limit-safe Preset Updates** - Added a credential-free, non-interactive shallow Git fallback when the GitHub Trees API returns `403` or `429`, plus explicit source-synchronized bundle metadata so complete-source bundles update atomically with their allowed resource kinds / GitHub Trees API が `403` または `429` を返した場合に credential を使わない非対話の shallow Git fallback を追加し、complete-source bundle が許可された resource kind と原子的に同期する明示メタデータを追加しました。

### Changed

- 🔄 **PAI to LifeOS Migration** - Kept the compatible `pai-packs` source ID while migrating it to `danielmiessler/LifeOS` under `LifeOS/install/skills` and updating the `pai-kai` bundle to valid LifeOS successor skills / 互換用 `pai-packs` source ID を維持したまま `danielmiessler/LifeOS` の `LifeOS/install/skills` へ移行し、`pai-kai` bundle を実在する LifeOS successor skills へ更新しました。
- ☁️ **Azure Preset Refresh** - Regenerated both official Azure preset sources, removed retired entries such as `azure-rbac`, added current upstream skills, and refreshed Resource Index v1.26.0 to 2609 resources across 24 sources / Microsoft公式Azure preset 2 sourceを再生成し、`azure-rbac` など廃止済みentryを除去して現行upstream skillsを追加しました。Resource Index v1.26.0 は24 sources・2609 resourcesです。

### Fixed

- 🔐 **Private Raw Resource Downloads** - Kept public raw GitHub requests anonymous, retried authenticated private raw downloads once only after an anonymous `404` with redirects disabled, and routed multi-resource file downloads through the shared helper / public raw GitHub request は匿名のまま維持し、匿名 `404` の場合だけ redirect を無効化した認証付き request を1回再試行するようにしました。multi-resource の file download も共通 helper 経由に統一しました。
- 🩹 **Authentication-aware Skill Recovery** - Centralized single-file and directory skill `404` cleanup, distinguished missing authentication from stale paths or missing Contents access, preserved Update Index and Report Bug actions, and kept suppressed recovery free of UI while preventing token leakage in bug reports / skill の単一ファイル・directory `404` cleanup を共通化し、未認証と stale path / Contents 権限不足を区別しました。インデックス更新・バグ報告を維持し、suppression 時は UI を出さず、bug report に token 値を含めません。
- 🧹 **Atomic Non-skill Install Cleanup** - Deferred non-skill directory creation until source resolution and rolled back only newly created file, plugin, hook, and empty parent artifacts after fatal download or metadata failures, while preserving every pre-existing install path / non-skill directory作成をsource解決後まで遅延し、致命的なdownload/metadata失敗時は今回新規作成したfile・plugin・hook・空parentだけをrollbackするようにしました。既存install pathはすべて保持します。
- 🔒 **Development Dependency Security** - Updated transitive development overrides for `brace-expansion`, `js-yaml`, and patched `shell-quote@1.10.0`, added a clean packaged-runtime audit gate, and kept the remaining no-fix `brace-expansion` development advisory visible in the full audit / transitive development overrideの`brace-expansion`、`js-yaml`、修正版`shell-quote@1.10.0`を更新し、packaged runtime用のclean audit gateを追加しました。修正版未提供の`brace-expansion` development advisoryはfull auditで引き続き表示します。

### Tests

- 🧪 Added raw authentication retry, exact-host, suppression, token non-leakage, source filter, scoped apply, LifeOS bundle integrity, Git tree fallback, source-synchronized bundle, and live Azure tree coverage / raw 認証再試行、exact host、suppression、token 非漏洩、source filter、scoped apply、LifeOS bundle 整合、Git tree fallback、source同期bundle、Azure live treeの回帰検証を追加しました。

## [0.2.38] - 2026-07-07

### Fixed

- **Global Home Runtime Directory Noise** - Excluded GitHub Copilot cloud-agent working copies and other runtime state directories under the global home (`~/.copilot`) from resource scanning. In particular, `repos/copilot-worktrees/<repo>/<branch>/.github/skills/**` worktrees checked out by the Copilot cloud agent no longer leak into the tree as global-home resources, while genuine `~/.copilot/skills` and built-in resources keep showing / グローバルホーム（`~/.copilot`）配下の GitHub Copilot cloud agent 作業コピーやランタイム状態ディレクトリを resource スキャンから除外しました。特に Copilot cloud agent が展開する `repos/copilot-worktrees/<repo>/<branch>/.github/skills/**` の worktree がグローバルリソースとしてツリーに混入しなくなり、本来の `~/.copilot/skills` や組み込みリソースは引き続き表示されます。

### Changed

- **Localization Cleanup** - Removed 7 unused `config.*.description` keys from `package.nls.json` and `package.nls.ja.json` that were superseded by `markdownDescription`, keeping the localized settings surface free of dead entries / `markdownDescription` に置き換わって未使用になっていた `config.*.description` キー 7 件を `package.nls.json` と `package.nls.ja.json` から削除し、ローカライズされた設定サーフェスから dead entry を排除しました。

### Tests

- Extended `scripts/test-global-home-routing.js` to assert that `repos` is part of the global-home runtime skip set so Copilot cloud-agent worktrees stay excluded from scanning / `scripts/test-global-home-routing.js` を拡張し、`repos` がグローバルホームのランタイムスキップ対象に含まれること（Copilot cloud agent の worktree がスキャンから除外され続けること）を検証しました。
- Added a dead-key guard in `scripts/test-localization-ux.js` that fails when a `package.nls.json` key is not referenced as `%key%` in `package.json`, preventing future unused localization keys / `scripts/test-localization-ux.js` に dead-key guard を追加し、`package.nls.json` のキーが `package.json` で `%key%` として参照されていない場合に失敗するようにして、将来の未使用ローカライズキーを防止します。

## [0.2.37] - 2026-06-30

### Changed

- **Skill Index Resilience** - Added safe resource index accessors and routed Browse view, Chat Participant, MCP tools, selected command flows, preview, search, instruction sync, and shared-index export through them so malformed runtime index shapes fall back to empty resource arrays with OutputChannel diagnostics instead of `undefined.skills`-style crashes / 安全な resource index accessor を追加し、Browse view、Chat Participant、MCP tools、主要 command flow、preview、search、instruction sync、shared-index export を accessor 経由に寄せました。これにより runtime の index shape が壊れていても `undefined.skills` 系で落ちず、空 resource 配列 fallback と OutputChannel 診断へ退避します。

### Tests

- Added bundled index content validation, direct user-facing/read-only `.skills` read guards, safe accessor and load-recovery regression coverage, index updater mutation-boundary checks, and script-side index shape checks for audit, preset update, and migration flows / bundled index content validation、ユーザー向け・読み取り系 runtime の `.skills` 直参照 guard、安全 accessor と load recovery の回帰テスト、index updater mutation boundary check、audit / preset update / migration flow の script-side index shape check を追加しました。

## [0.2.36] - 2026-06-25

### Added

- **SecretStorage-first GitHub Authentication** - GitHub tokens are now resolved in the order SecretStorage → `GITHUB_TOKEN` / `GH_TOKEN` environment variable → GitHub CLI → legacy `resourceNinja.githubToken` setting. The legacy setting value is migrated into VS Code SecretStorage on startup, synced when changed, and removed on reset, while remaining a backward-compatible fallback / GitHub トークンを SecretStorage → `GITHUB_TOKEN` / `GH_TOKEN` 環境変数 → GitHub CLI → 旧 `resourceNinja.githubToken` 設定 の順で解決するようにしました。旧設定値は起動時に SecretStorage へ移行し、変更時は同期、reset 時は削除しつつ、後方互換の fallback として維持します。

### Changed

- **Install Flow Hardening** - Bounded the `gh auth token` lookup with a timeout, routed Web Search token retrieval through the shared resolver, isolated post-install tree reveal failures so they no longer fail an otherwise successful install, and guarded resource search against an unloaded or malformed index / `gh auth token` 取得に timeout を付け、Web Search のトークン取得を共有 resolver 経由に統一し、インストール後の tree reveal 失敗を分離して成功済みインストールを失敗扱いにしないようにし、未ロード/不正な index に対する resource 検索を guard しました。

### Tests

- Added `scripts/test-github-auth.js` (9 cases) covering SecretStorage precedence, legacy migration, config-change sync, bounded gh CLI exec, and token deletion, and wired it into the `test:resources` suite. Revalidated typecheck, lint, bundle build, resource regression, manifest consistency, localization guards, and npm audit before release / SecretStorage 優先順位、旧設定移行、設定変更同期、bounded gh CLI exec、トークン削除をカバーする `scripts/test-github-auth.js`（9 ケース）を追加し、`test:resources` suite に組み込みました。リリース前に typecheck、lint、bundle build、resource 回帰、manifest consistency、localization guard、npm audit を再検証しました。

## [0.2.35] - 2026-06-24

### Added

- **Stale Source Index Freshness** - Added per-source `lastIndexedAt` metadata, 30-day stale source detection, and startup handling with `resourceNinja.staleSourceIndexUpdateMode` (`always` / `prompt` / `never`) so stale source repositories can be refreshed without reinstalling local files / source ごとの `lastIndexedAt` metadata、30日超の stale source 検出、`resourceNinja.staleSourceIndexUpdateMode`（`always` / `prompt` / `never`）による起動時処理を追加し、ローカルファイルを再インストールせず source repository index を更新できるようにしました。
- **Chat and MCP Runtime i18n Guards** - Localized short Chat Participant and MCP tool responses through runtime helpers, and added guards for source freshness, shared manifest round-trip, startup flow coordination, and i18n helper usage / Chat Participant と MCP tool の短い応答を runtime helper 経由でローカライズし、source freshness、shared manifest round-trip、startup flow coordination、i18n helper 利用の guard を追加しました。

### Fixed

- **Source Refresh Retry Safety** - Stale source prompts now record the daily prompt state only after the user defers or prompt-driven refreshes succeed, keeping failed sources retryable, and MCP tool errors now return sanitized error messages / stale source prompt はユーザーが延期した場合または prompt 経由更新が成功した場合だけ日次状態を記録するようにし、失敗 source を retry 対象に残します。MCP tool error もサニタイズした error message を返すようにしました。
- **Release Script Reliability** - Simplified the package/prepublish scripts to run the production build directly, keeping typecheck and lint as explicit release gates so VSIX packaging is less sensitive to nested npm wrapper behavior on Windows / package/prepublish script を production build 直接実行に簡素化し、typecheck と lint は明示的な release gate として扱うことで、Windows の nested npm wrapper 挙動に VSIX packaging が影響されにくくしました。

### Tests

- Revalidated typecheck, lint, bundle build, resource regression, manifest consistency, localization guards, source freshness tests, shared source manifest tests, When to Use extraction, search logic, npm audit, and VS Code Extension Host smoke before release / リリース前に typecheck、lint、bundle build、resource 回帰、manifest consistency、localization guard、source freshness test、shared source manifest test、When to Use 抽出、検索ロジック、npm audit、VS Code Extension Host smoke を再検証しました。

## [0.2.34] - 2026-06-21

### Added

- **Private Source Repository Support** - Added private GitHub repository indexing for user-added resource sources by falling back from unauthenticated raw file reads to authenticated GitHub Contents API reads for `SKILL.md`, resource files, `bundle.json`, `LICENSE*`, `registry.json`, `docs/search-index.json`, and `.claude/commands/**/*.md` / user-added source repository で private GitHub repository を index できるよう、`SKILL.md`、resource files、`bundle.json`、`LICENSE*`、`registry.json`、`docs/search-index.json`、`.claude/commands/**/*.md` の取得を未認証 raw 読み取りから認証付き GitHub Contents API へ fallback するようにしました。
- **Source Removal Tool** - Added the Agent Mode tool `#removeResourceSource` so agents can remove a source repository by source ID, source name, repository URL, or `owner/repo` without deleting installed workspace, user, or global resource files / Agent Mode tool `#removeResourceSource` を追加し、source ID、source name、repository URL、`owner/repo` から source repository を index から削除できるようにしました。インストール済みの workspace / user / global resource files は削除しません。

### Fixed

- **Source Scan Safety** - Added explicit Git Trees API truncation detection to avoid partial indexes, improved private repository authentication errors, and normalized root-level resource content paths so root `LICENSE` files are fetched correctly / Git Trees API の truncated response を明示エラーにして partial index を避け、private repository authentication error を分かりやすくし、root-level resource の content path を正規化して root `LICENSE` を正しく取得できるようにしました。

### Tests

- Added regression coverage for private source Contents API fallback, public raw fetch behavior, source removal persistence, shared-store synchronization, Git tree truncation failures, and root-level license path normalization / private source の Contents API fallback、public raw fetch、source removal persistence、shared-store synchronization、Git tree truncation failure、root-level license path normalization の回帰テストを追加しました。

## [0.2.33] - 2026-06-21

### Added

- **Oh My Codex Bundled Source** - Added `Yeachan-Heo/oh-my-codex` as a community bundled preset source, path-filtered to the `plugins/oh-my-codex/` distribution plugin so OMX skills, prompts, hooks, and Codex plugin metadata can be discovered without indexing repository internals / `Yeachan-Heo/oh-my-codex` を community bundled preset source として追加し、`plugins/oh-my-codex/` の配布 plugin に path filter することで、repo 内部実装を index せず OMX skills、prompts、hooks、Codex plugin metadata を discovery できるようにしました。

## [0.2.32] - 2026-06-16

### Added

- **Additional Skill Roots** - Added `resourceNinja.additionalSkillRoots` so workspace skill discovery can include separate roots such as `copilot-skills/skills` and `copilot-skills/m-skills` without changing the default install directory / `resourceNinja.additionalSkillRoots` を追加し、既定のインストール先を変えずに `copilot-skills/skills` や `copilot-skills/m-skills` など別 root の workspace skill を discovery 対象にできるようにしました。

### Fixed

- **Skill Root Boundary Checks** - Replaced raw prefix checks with path-boundary-aware workspace root matching so sibling folders such as `.github/skills-old` are not treated as installed skill roots / 生の prefix 判定を path boundary aware な workspace root 判定へ置き換え、`.github/skills-old` のような sibling folder を installed skill root と誤判定しないようにしました。
- **Additional Root Documentation** - Clarified that additional skill roots are root directories, not glob patterns, affect discovery and generated instruction output only, and also honor `skillNinja.additionalSkillRoots` for sibling-extension compatibility / additional skill roots は glob ではなく root directory であり、discovery と生成 instruction output のみに影響し、sibling extension 互換として `skillNinja.additionalSkillRoots` も尊重することを明記しました。

### Security

- **Dependency Audit Cleanup** - Updated development dependencies so `npm audit --audit-level=moderate` reports zero vulnerabilities before packaging / packaging 前の `npm audit --audit-level=moderate` が 0 vulnerabilities になるよう development dependencies を更新しました。

### Tests

- Added regression guards for additional skill root discovery, boundary-aware root matching, README/settings consistency, and mocked path helper consumers, then revalidated compile, resource regression, extension-host smoke, and npm audit before release prep / additional skill root discovery、boundary-aware root matching、README/settings consistency、path helper 利用側 mock の回帰ガードを追加し、release prep 前に compile、resource 回帰、extension-host smoke、npm audit を再検証しました。

## [0.2.31] - 2026-06-14

### Added

- **Google Skills Bundled Source** - Added the official `google/skills` repository as a bundled preset source (31 Google Cloud / Google product skills such as `gemini-api`, `gcloud`, `bigquery-basics`, `cloud-run-basics`, `firebase-basics`), bumping the preset index to `v1.23.0` and updating README source tables, Related Projects, and the skill-index instruction Official basis / 公式 `google/skills` リポジトリを bundled preset source として追加し（`gemini-api`、`gcloud`、`bigquery-basics`、`cloud-run-basics`、`firebase-basics` など Google Cloud / Google プロダクト向け skill 31 件）、preset index を `v1.23.0` に更新し、README の source 表 / Related Projects / skill-index instruction の Official 基準を同期しました。

### Fixed

- **Directory Listing Failure Recovery for Skills** - When the GitHub Contents API directory listing fails with a non-404 error (e.g. SAML / classic PAT 403) and no `SKILL.md` was written, the installer now tries to recover the real `SKILL.md` directly from its raw URL before falling back to the generated template, and never attaches a token to `raw.githubusercontent.com` so public raw fetches are not blocked by org token policies / GitHub Contents API の directory listing が 404 以外（SAML / classic PAT 403 など）で失敗し `SKILL.md` が取得できなかった場合に、template fallback に進む前に raw URL から実体の `SKILL.md` を直接復旧するようにし、`raw.githubusercontent.com` には token を付けず組織 token policy で public raw 取得が落ちないようにしました。

### Tests

- Added `test-skill-installer-remote-fallback.js` covering raw `SKILL.md` recovery, no-token-on-raw enforcement, HTTP-error and short-content rejection, and `remotePath` slash normalization, and wired it into `test:resources` / raw `SKILL.md` 復旧、raw への token 非付与、HTTP エラー / 短すぎる内容の拒否、`remotePath` のスラッシュ正規化を検証する `test-skill-installer-remote-fallback.js` を追加し、`test:resources` に組み込みました。

## [0.2.30] - 2026-05-28

### Fixed

- **Source-Aware Missing Index Recovery** - Reinstall flows now tell users which source index will be refreshed when an installed resource is missing from the current index, and they refresh only the affected source whenever that upstream repository is known instead of presenting a generic full-index update path / 再インストール対象が現在のインデックスに見つからない場合、どの source を更新するかをユーザーへ明示し、upstream repository が分かるときは generic な全体更新ではなく該当 source だけを更新するようにしました。
- **Install-Time Metadata Normalization** - Normalized `source` when writing `.skill-meta.json` and non-skill install sidecars so freshly installed local resources do not keep stale `unknown` metadata until a later refresh path happens to clean them up / `.skill-meta.json` と non-skill sidecar metadata の書き込み時に `source` を正規化し、あとから refresh が走るまで stale な `unknown` が残る経路をなくしました。
- **Plugin Sidecar Preservation in Local Scans** - Local resource scanning now preserves plugin root and manifest metadata from install sidecars, so plugin-derived resources can reconnect to their original package context during reinstall and grouping flows / ローカルリソースのスキャン時に install sidecar 由来の plugin root / manifest metadata を保持するようにし、plugin 由来リソースが再インストールや grouping で元の package context を失わないようにしました。
- **Hook Uninstall Rollback Safety** - Hook uninstall now keeps a `hooks.json` backup and restores it automatically when the hook directory delete fails after config mutation, preventing partial uninstall state where configuration is removed but the installed hook files remain / hook のアンインストールでは `hooks.json` のバックアップを保持し、設定更新後に hook directory の削除が失敗した場合は自動で復元するようにして、設定だけが先に消えてファイルが残る partial uninstall 状態を防ぎました。
- **Batch Reinstall Failure Guards** - Added explicit regression guards for partial-failure reporting in batch reinstall paths so mixed success and failure cases keep warning summaries instead of silently regressing to false-success notifications / batch reinstall で success と failure が混在した場合の warning 集計を回帰テストで固定し、誤って false-success 通知へ戻らないようにしました。

### Tests

- Revalidated compile, resource regression, hook config rollback coverage, README/release UX, manifest consistency, search logic, When to Use extraction, extension-host smoke, npm audit, and one-shot packaging build before release / リリース前に compile、resource 回帰、hook config rollback の動的テスト、README/release UX、manifest consistency、search logic、When to Use 抽出、extension-host smoke、npm audit、one-shot packaging build を再検証しました。

## [0.2.29] - 2026-05-28

### Fixed

- **Localized Search CTA Parity** - Replaced hardcoded `Agent Resources Ninja: Search Resources` literals in generated instruction output and Workspace Resources empty-state hints with runtime-localized copy so package NLS, runtime i18n, README, and TreeView guidance stay aligned across English and Japanese / 生成される instruction output と Workspace Resources の empty-state hint に残っていた `Agent Resources Ninja: Search Resources` 直書きを runtime-localized copy に置き換え、package NLS、runtime i18n、README、TreeView 導線が英日でずれないようにしました。
- **Smoke Launch Guard for Windows Update Mutex** - Added a Windows preflight wrapper for `npm test` that detects the `vscode-updating` mutex and aborts with a clear message instead of launching the known popup/EPIPE path while update activity is still in progress / `npm test` に Windows 向け preflight wrapper を追加し、`vscode-updating` mutex を検出した場合は更新処理中の既知 popup/EPIPE 経路を起動せず、明示メッセージで中断するようにしました。
- **Isolated Extension Host Smoke Sandbox** - Pointed `.vscode-test.mjs` at the machine-installed VS Code executable and isolated `.vscode-test/manual-local-launch` user-data and extensions paths so successful smoke runs are less likely to inherit stale shared test state / `.vscode-test.mjs` を machine-installed な VS Code executable と `.vscode-test/manual-local-launch` 配下の分離 user-data / extensions path に向け、smoke 実行が stale な共有 test state を引き継ぎにくいようにしました。

### Tests

- Added regression guards for the Windows smoke mutex preflight and isolated sandbox contract, then revalidated compile, manifest consistency, README release UX, localization UX, and scope-action UX. `npm test` now exits early with a guarded status while the local `vscode-updating` mutex is held instead of launching the known popup path / Windows smoke mutex preflight と isolated sandbox 契約の回帰ガードを追加し、compile、manifest consistency、README release UX、localization UX、scope-action UX を再検証しました。`npm test` はローカルの `vscode-updating` mutex 保持中、既知 popup 経路を起動せず guard status で早期終了するようになりました。

## [0.2.28] - 2026-05-26

### Fixed

- **Temporary Remote Install Recovery** - Restored remote install behavior for temporary search or preview entries without a persisted source by reconstructing owner or repo or branch or path from raw GitHub URLs, tree URLs, and blob URLs instead of falling back to placeholder content or aborting non-skill installs / 永続 source を持たない検索 or preview 由来の temporary entry でも、raw GitHub URL と tree or blob URL から owner or repo or branch or path を復元して remote install できるようにし、placeholder content へのフォールバックや non-skill install 中断を防ぎました。
- **GitHub Source URL Normalization** - Normalized saved GitHub source URLs to repository roots across add-source, runtime index persistence, and temporary install fallback flows so tree or blob URLs do not survive as source metadata / add-source、runtime index 保存、temporary install fallback の各経路で GitHub source URL を repository root に正規化し、tree or blob URL が source metadata として残らないようにしました。
- **Bundled Remote Catalog Hygiene** - Pruned unreachable bundled remote resources, removed the now-empty goose-official preset source, synchronized release-facing resource counts, and tightened coexistence cleanup so stale `agent-ninja` compressed catalog blocks are stripped from shared ref README files while the current `resource-ninja-catalog` block remains / 到達不能な bundled remote resource を prune し、空になった goose-official preset source を削除して release 向け件数表示を同期しました。さらに shared ref README では stale な `agent-ninja` compressed catalog block を除去しつつ、現在の `resource-ninja-catalog` block は維持するよう coexistence cleanup を強化しました。
- **Release Preflight Guardrails** - Added release preflight guidance and regression coverage for raw-only installability audit and `vsce verify-pat`, reducing the risk of stale presets and expired Marketplace credentials being discovered late in publish / raw-only installability audit と `vsce verify-pat` の release preflight と回帰ガードを追加し、stale preset や期限切れ Marketplace credential の発見が publish 直前まで遅れるリスクを下げました。

### Tests

- Added regression guards for temporary remote install recovery, bundled remote installability audit, compressed coexistence catalog cleanup, and release preflight docs, then revalidated compile, resource regression, manifest consistency, README release UX, raw-only audit, and release hygiene flows before release / temporary remote install recovery、bundled remote installability audit、compressed coexistence catalog cleanup、release preflight docs の回帰ガードを追加し、リリース前に compile、resource 回帰、manifest consistency、README release UX、raw-only audit、release hygiene 系を再検証しました。

## [0.2.27] - 2026-05-23

### Fixed

- **Metadata-less Personal Skill Source Symmetry** - Normalized metadata-less personal skills under Global Resource Home and related user-managed locations to `local` instead of leaving them as `unknown`, so startup index-mismatch warnings no longer treat those personal skills as remote-source anomalies / Global Resource Home や関連する user-managed location 配下の metadata-less personal skill を `unknown` のまま残さず `local` に正規化するようにし、起動時の index mismatch warning がそれらの personal skill を remote-source 異常として扱わないようにしました。
- **Skill Metadata Refresh Source Cleanup** - Applied the same source normalization during bulk metadata refresh, single-skill refresh, installed metadata fallback, and manual metadata bootstrap so stale `unknown` values are cleaned up consistently instead of surviving on one code path / bulk metadata refresh、single-skill refresh、installed metadata fallback、manual metadata bootstrap の各経路でも同じ source 正規化を適用し、stale な `unknown` が一部のコードパスだけに残らないようにしました。
- **Upgrade Remote Skill Count Guard** - Tightened the upgrade prompt's remote-skill count to require both a real remote source and `remotePath`, preventing local personal skills from being counted as remotely reinstallable after the normalization change / アップグレード時の remote skill 件数判定を、実際の remote source と `remotePath` の両方を持つものに限定し、正規化変更後に local personal skill が remote 再インストール対象として誤カウントされないようにしました。

### Tests

- Added regression guards for metadata-less personal skill source normalization and upgrade remote-skill counting, then revalidated compile, resource regression, When to Use extraction, search logic, VS Code extension-host smoke, and npm audit before release / metadata-less personal skill の source 正規化と upgrade remote-skill count の回帰ガードを追加し、リリース前に compile、resource 回帰、When to Use 抽出、検索ロジック、VS Code extension-host smoke、npm audit を再検証しました。

## [0.2.26] - 2026-05-21

### Fixed

- **Remote Source Refresh Across Layouts** - Fixed `Update This Source` so it accepts source nodes from both Remote Resources layouts, including the resource-type-first `remoteKindSource` rows that previously failed with a selection error / `Update This Source` が Remote Resources の両レイアウトで source ノードを受け付けるように修正し、従来は選択エラーで失敗していた resource-type-first の `remoteKindSource` 行からも更新できるようにしました。
- **Explicit Source Refresh Bypasses Shared Dedup** - Manual single-source refresh now forces a rescan instead of being skipped by the 5-minute shared index dedup window, so upstream additions such as newly published Agent-Skills entries appear immediately after an explicit refresh / 手動の単一ソース更新は 5 分間の shared index dedup によるスキップを迂回して必ず再スキャンするようにし、Agent-Skills の新規追加のような upstream 変更が明示更新直後に反映されるようにしました。
- **Remote Refresh Regression Guard and Docs Sync** - Added a regression guard for the explicit source refresh contract and documented that source refresh works from either Remote Resources layout in both README editions / 明示ソース更新の契約を固定する回帰ガードを追加し、README / README_ja に Remote Resources のどちらのレイアウトからでも source 更新できることを追記しました。

### Tests

- Revalidated compile, resource regression, manifest consistency, README release UX, browse-view action scope regression, When to Use extraction, search logic, VS Code extension-host smoke, and npm audit before release / リリース前に compile、resource 回帰、manifest consistency、README release UX、browse view action scope 回帰、When to Use 抽出、検索ロジック、VS Code extension-host smoke、npm audit を再検証しました。

## [0.2.25] - 2026-05-20

### Changed

- **Built-in Resources Default Visibility** - Enabled built-in VS Code / GitHub Copilot Chat / GitHub Copilot CLI resources by default in User / Global Resource Home so built-in discovery no longer depends on a first-run manual toggle / User / Global Resource Home で VS Code / GitHub Copilot Chat / GitHub Copilot CLI の built-in resources を既定で表示するようにし、初回表示で手動 toggle しないと発見できない状態を解消しました。
- **Welcome Toggle Alignment** - Updated the User / Global Resource Home empty-state welcome links to use a visibility toggle instead of a stale show-only action, and shortened the copy so the empty-state compactness guard still passes / User / Global Resource Home の empty-state welcome を stale な show-only action ではなく visibility toggle に合わせ、compactness guard を満たすよう文言も短縮しました。

### Tests

- Revalidated resource regression, welcome UX, localization, manifest consistency, compile, extension-host smoke, and npm audit before release / リリース前に resource 回帰、welcome UX、localization、manifest consistency、compile、extension-host smoke、npm audit を再検証しました。

## [0.2.24] - 2026-05-19

### Fixed

- **MCP Uninstall Recovery Ordering** - Reordered MCP uninstall cleanup so the staged MCP file is deleted before `.vscode/mcp.json` is mutated, preventing partial uninstall failures from leaving orphaned workspace config state / MCP アンインストール時の cleanup 順序を見直し、`.vscode/mcp.json` を変更する前に staged MCP ファイルを削除するようにしました。これにより部分失敗で workspace 設定だけが先に壊れる orphan state を防ぎます。
- **Shared Skill Metadata Contract Guard** - Fixed `.skill-meta.json` handling so reinstall continues to preserve the shared `registrationDisabled` and `remotePath` fields used by Agent Skills Ninja for coexistence registration state and cross-extension index matching / `.skill-meta.json` の扱いを修正し、Agent Skills Ninja が共存時の登録状態判定と cross-extension index matching に使う共有フィールド `registrationDisabled` と `remotePath` を、再インストール時も保持し続けるようにしました。
- **PowerShell Helper Task Invocation** - Fixed the tracked `temp-confirm-location-branch` helper task to call `pwsh` with an explicit `-Command`, so the task works in VS Code instead of passing a bare script string as the first argument / tracked helper task `temp-confirm-location-branch` が `pwsh` を裸の script 文字列で呼んでいた問題を修正し、明示的な `-Command` 付きで VS Code 上でも正しく動作するようにしました。

### Tests

- Added regression guards for MCP uninstall sequencing, shared `.skill-meta.json` coexistence fields, and PowerShell task invocation, then revalidated compile, resource regression, extension-host smoke, helper-task execution, targeted metadata contract tests, and npm audit / MCP アンインストール順序、共有 `.skill-meta.json` 共存フィールド、PowerShell task 呼び出し形式の回帰ガードを追加し、compile、resource 回帰、extension-host smoke、helper task 実行、metadata 契約テスト、npm audit を再検証しました。

## [0.2.23] - 2026-05-19

## [0.2.22] - 2026-05-19

### Fixed

- **Browse View Double-Click Reinstall** - Browse view double-click now mirrors the row action for remote resources: uninstalled rows install with the default target, already-installed remote rows reinstall from recorded source metadata, and local-only rows no longer appear as remotely reinstallable / Browse view のダブルクリックは remote resource の行アクションと一致するようにし、未インストール行は default target で install、インストール済み remote 行は記録済み source metadata から reinstall、local-only 行は remote 再インストール対象に見えないようにしました。
- **Browse UX Documentation Sync** - Documented the Browse view install/reinstall split in README and README_ja so the Remote Resources behavior is explained where click / double-click install is introduced / README と README_ja に Browse view の install / reinstall 分岐を追記し、click / double-click install の説明箇所で Remote Resources の挙動が分かるようにしました。
- **Release Hygiene Follow-up** - Restored the missing `release-notes-v0.2.22.md` artifact and synchronized the current release metadata files so release-facing guards keep the version contract intact / 欠落していた `release-notes-v0.2.22.md` を補完し、現行リリース用メタデータを同期して release-facing guard が version 契約を維持できるようにしました。

### Tests

- Revalidated compile, resource regression, README/release-note guards, extension-host smoke, ref catalog guards, and npm audit after the Browse double-click and release-hygiene follow-up / Browse のダブルクリック修正と release hygiene の追補後に、compile、resource 回帰、README/release-note guard、extension-host smoke、ref catalog guard、npm audit を再検証しました。

### Fixed

- **Browse View Install Button on Installed Remote Rows** - Replaced the misleading Install button with a Reinstall action for already-installed remote resources in the Browse view, so users can update installed resources without confusion while local-only rows no longer show install/reinstall at all / Browse ビューでインストール済みリモートリソースに表示されていた紛らわしい Install ボタンを Reinstall に置き換えました。ローカルのみの行には install/reinstall を表示しなくなりました。
- **Reinstall from Browse View** - Reinstall now resolves installed workspace resources by remotePath matching when invoked from Browse view rows, enabling reinstall of resources originally installed by Agent Skills Ninja or earlier versions / Browse ビューからの再インストール時に remotePath マッチングでワークスペース内のインストール済みリソースを解決できるようにし、旧 Agent Skills Ninja やそれ以前のバージョンで入れたリソースの再インストールを可能にしました。

### Tests

- Added regression guards for browse-installed-remote context split, reinstall inline action visibility, and workspace-state-based reinstall resolution / Browse view の installed remote context 分離、reinstall inline action 表示条件、workspace state ベースの reinstall 解決の回帰テストを追加しました。

## [0.2.21] - 2026-05-19

### Changed

- Replaced the unified Ref catalog root with native README indexes for every resource kind, so Ref output now writes to paths such as `.github/skills/README.md`, `.github/agents/README.md`, and `~/.copilot/prompts/README.md` instead of `.github/resource-catalog/*.md` / Ref 出力の統一 catalog root を廃止し、すべての resource kind を native README index へ統一しました。これにより `.github/resource-catalog/*.md` ではなく `.github/skills/README.md`、`.github/agents/README.md`、`~/.copilot/prompts/README.md` などへ出力します。
- Removed the `resourceNinja.refCatalogDirectory` setting and simplified Ref output to a single native-README placement rule, while keeping `resourceNinja.refCatalogFormat` as the detail-level switch / `resourceNinja.refCatalogDirectory` 設定を削除し、Ref 出力の配置ルールを native README へ一本化しました。詳細粒度の切り替えは `resourceNinja.refCatalogFormat` に集約しています。
- Ref README indexes now use managed `resource-ninja-catalog` sections so cleanup can remove only generated content while preserving any manually authored README text outside the managed block / Ref 用 README index は `resource-ninja-catalog` の managed section を使うようにし、cleanup では生成部分だけを消して README の手書き内容を保持できるようにしました。
- Aligned Resource Output wording across README, README_ja, Japanese settings copy, coexistence runbooks, and instruction-target UX so command names and user-visible guidance no longer mix the old instruction-file terminology / README、README_ja、日本語 settings copy、coexistence runbook、instruction-target UX の Resource Output 文言を揃え、旧 instruction-file 用語がコマンド名や利用者向けガイダンスに混ざらないようにしました。

### Tests

- Revalidated compile, extension-host smoke, resource regression, README/localization/coexistence guards, manifest consistency, and npm audit before release / リリース前に compile、extension-host smoke、resource 回帰、README/localization/coexistence guard、manifest consistency、npm audit を再検証しました。

## [0.2.20] - 2026-05-18

### Changed

- Split Ref mode from inline output formatting by adding `resourceNinja.useRefOutput`, leaving `resourceNinja.outputFormat` for `full` / `compact` / `legacy`, and updating the settings copy so the two responsibilities are separate / `resourceNinja.useRefOutput` を追加して Ref モードと inline 出力形式を分離し、`resourceNinja.outputFormat` は `full` / `compact` / `legacy` 専用に整理しました。設定文言も責務が混ざらないよう更新しました。
- Managed output now regenerates immediately when output-related settings change even if `resourceNinja.autoUpdateInstruction` is off; that setting now controls resource-change sync only / 出力関連の設定変更時は `resourceNinja.autoUpdateInstruction` が off でも managed output を即時再生成するようにし、この設定は resource 変更時の自動同期だけを制御する形に整理しました。
- Added a quick decision guide for Ref output vs inline output, and separated Ref catalog enum descriptions from inline format copy so future settings wording can evolve independently / Ref 出力と inline 出力の選び分けを README に判断表として追加し、Ref catalog の enum 説明を inline 出力の文言から分離して、将来の設定文言変更が相互にずれないようにしました。

## [0.2.19] - 2026-05-18

### Added

- **Ref Output Format for Managed Instruction Blocks** - Added `resourceNinja.outputFormat = ref` plus per-kind resource catalogs so AGENTS.md / CLAUDE.md / copilot-instructions.md style always-loaded files can stay lightweight while details move into catalog files such as `.github/resource-catalog/skills.md` or `.catalog/resources/skills.md` / `resourceNinja.outputFormat = ref` と kind 別 resource catalog を追加し、AGENTS.md / CLAUDE.md / copilot-instructions.md のような always-loaded file を軽量に保ちつつ、詳細は `.github/resource-catalog/skills.md` や `.catalog/resources/skills.md` へ分離できるようにしました。

### Changed

- **Skill-Only IMPORTANT Wording** - In `ref` mode, only the Skills reference keeps the IMPORTANT wording, while agents / instructions / prompts / hooks / MCP configs / plugins / cursor rules use plain `See ...` references / `ref` モードでは Skills 参照だけに IMPORTANT wording を残し、agents / instructions / prompts / hooks / MCP configs / plugins / cursor rules は単純な `See ...` 参照にしました。
- **Catalog Metadata Links** - Ref catalogs now include resource file links plus repository / remote URLs when install metadata or bundled index metadata can resolve them, and fall back to `local` when the resource is user-created / ref catalog では resource file link に加え、install metadata や bundled index metadata から解決できる場合は repository / remote URL も表示し、ユーザー作成 resource は `local` へフォールバックするようにしました。
- **Generated Catalog Safety** - Ref catalogs now carry a generated marker, and cleanup only removes marked Resource NINJA catalogs so manually authored files in the same catalog directory are preserved / ref catalog に generated marker を付与し、cleanup では marker 付きの Resource NINJA catalog だけを削除することで、同じ catalog directory にある手書きファイルを保持するようにしました。
- **Open Resource Output Flow** - The open-output commands now prefer the ref skills catalog when `outputFormat = ref`, regenerate managed output if the catalog is missing, and only then fall back to the sync target file; toolbar, welcome copy, and command labels now describe this behavior as opening resource output rather than opening the instruction file directly / `outputFormat = ref` のとき、出力を開くコマンドは instruction file ではなく ref skills catalog を優先して開きます。catalog が未生成なら managed output を再生成し、それでも無ければ同期先ファイルへフォールバックします。これに合わせてツールバー、welcome copy、コマンド名も「instruction file を開く」ではなく「resource output を開く」挙動に揃えました。
- **Scoped Output Command Split** - View toolbar and empty-state open actions now stay scoped to their current view, while the Command Palette adds `Open Resource Output...` as an explicit scope picker for workspace vs global output / view のツールバーと empty state の open action は現在の view 文脈に固定し、Command Palette には workspace と global 出力を明示選択できる `Open Resource Output...` を追加しました。

### Tests

- **Ref Catalog Coverage** - Added regression coverage for `ref` setting exposure, recommended tool defaults, catalog directory resolution rules, documentation sync, generated catalog safety markers, and managed section generation hooks, then revalidated compile and resource-facing regression suites / `ref` 設定公開、推奨ツール既定、catalog directory 解決ルール、ドキュメント同期、generated catalog safety marker、managed section generation hook の回帰テストを追加し、compile と resource 系回帰スイートで再検証しました。

## [0.2.18] - 2026-05-17

### Fixed

- **Plugin Manifest Source Coverage** - Official plugin-distributed sources such as Microsoft Azure now index their plugin manifests alongside skills / MCP configs, so the Remote Resources plugin section can show actual plugin packages instead of hiding them behind skill-only groupings / Microsoft Azure などの公式 plugin 配布 source で、skills / MCP config だけでなく plugin manifest も同時に index するようにしました。これにより Remote Resources の plugin section で実際の plugin package を表示できます。
- **Plugin Package Root Propagation** - Child resources now preserve plugin root / manifest metadata even when their install path does not start with `plugins/`, so plugin grouping works for top-level marketplace layouts as well as nested plugin payloads / child resource が `plugins/` で始まらない install path でも plugin root / manifest metadata を保持するようにし、top-level marketplace layout と nested plugin payload の両方で plugin grouping が機能するようにしました。
- **Stale Official Install Sets** - Synced the Azure and AWS curated install sets with the current upstream indexed resource lists, including newly added skills such as `azure-reliability` and the latest AWS plugin skills / Azure と AWS の curated install set を現在の upstream index に同期し、`azure-reliability` などの追加 skill や最新の AWS plugin skills を含めるようにしました。

### Tests

- **Plugin Source Regression Coverage** - Revalidated Azure plugin sources, Azure skills marketplace sources, plugin bundle completeness, plugin manifest parsing, full plugin index modeling, UI scope actions, and compile after widening official plugin manifest coverage / 公式 plugin manifest coverage を広げたあと、Azure plugin source、Azure skills marketplace source、plugin bundle 完全性、plugin manifest parser、full plugin index model、UI scope actions、compile を再検証しました。

## [0.2.17] - 2026-05-17

### Changed

- **Plugin Package vs Contents UX** - Remote Resources now separates plugin package install, indexed plugin contents selection, curated install sets, and installed plugin-origin grouping with distinct labels such as `Pick from a Plugin`, `Curated Install Sets`, and `Plugin Origins` / Remote Resources と Installed views で、plugin package install、インデックス済み plugin 中身の選択、curated install set、installed 側の plugin 由来グループを別ラベルに分離しました。`Pick from a Plugin`、`Curated Install Sets`、`Plugin Origins` などで役割を明確化しています。
- **Microsoft Azure Resource Set Naming** - Renamed Microsoft Azure plugin-derived bundle and source labels so they read as skills / MCP resource sets instead of full plugin package installs / Microsoft Azure の plugin 由来 bundle と source の表示名を、plugin 本体の install ではなく skills / MCP resource set と読める名称へ変更しました。
- **Bundle Summary and Checklist Affordance** - Curated sets and plugin-content picks now show resource-kind count summaries such as `31 skills + 1 MCP`, and checklist installs explicitly state that everything is preselected unless the user deselects items / curated set と plugin-content pick に `31 skills + 1 MCP` のような resource kind 件数サマリーを表示し、チェックリスト install では全件が事前選択済みで不要なものだけ外せばよいことを明示するようにしました。

### Tests

- **Plugin UX Regression Coverage** - Revalidated manifest consistency, README release UX, search/source disambiguation, plugin-derived bundle safety, Azure source indexing, localization UX, smoke test, and audit after clarifying plugin package vs indexed contents vs curated sets / plugin package と indexed contents と curated set の区別を明確化したあと、manifest consistency、README release UX、検索時の source 識別、plugin-derived bundle safety、Azure source indexing、localization UX、smoke test、audit を再検証しました。

## [0.2.16] - 2026-05-17

### Added

- **Installed Extension Resource Discovery** - User / Global Resource Home now discovers read-only resources packaged in installed marketplace extensions, including `resources/agents`, `resources/skills`, `resources/prompts`, `resources/instructions`, `resources/hooks`, and `resources/mcp`, plus manifest-declared `chatAgents` / `chatPromptFiles` files / User / Global Resource Home で、インストール済み marketplace 拡張に同梱された読み取り専用リソースを検出するようにしました。`resources/agents`、`resources/skills`、`resources/prompts`、`resources/instructions`、`resources/hooks`、`resources/mcp` に加え、manifest の `chatAgents` / `chatPromptFiles` で宣言されたファイルも対象です。

### Changed

- **Read-only Extension Grouping** - Installed extension resources are grouped separately from built-in resources, shown by extension and kind, and remain openable/copyable without exposing delete or reinstall actions / installed extension resources を built-in resources と分離し、拡張ごと・種別ごとに表示するようにしました。開く・表示・パスコピーは可能ですが、削除や再インストールは出しません。
- **Localization and Docs Alignment** - Localized the Installed Extensions scope label and updated README / README_ja plus welcome copy so the User / Global view behavior matches the current read-only discovery model / Installed Extensions のスコープ名をローカライズし、README / README_ja と welcome copy を更新して、User / Global view の現在の読み取り専用 discovery 挙動と一致させました。

### Tests

- **Release Validation** - Revalidated compile, resource regression, manifest consistency, view welcome UX, localization UX, npm audit, and VS Code integration tests after adding installed extension discovery and manifest-aware exact-file scanning / installed extension discovery と manifest-aware exact-file scanning の追加後、compile、resource 回帰、manifest consistency、view welcome UX、localization UX、npm audit、VS Code integration test を再検証しました。

## [0.2.15] - 2026-05-13

### Fixed

- **Installed Skill Index False Positives** - Startup and bulk reinstall flows now skip local-only skills that lack remote install metadata, so manually managed or sibling-managed skills under Global Resource Home are no longer incorrectly reported as missing from the bundled index / 起動時と一括再インストール時の index 整合性チェックで、remote install metadata を持たない local-only skill を除外するようにしました。これにより Global Resource Home 配下の手動管理 skill や sibling-managed skill が、bundled index にないものとして誤警告されなくなりました。
- **Release Build Log Clarity** - One-shot bundle builds now log `[build]` instead of `[watch]`, avoiding false watch-mode cues during release and CI verification / one-shot bundle build のログを `[watch]` ではなく `[build]` に変更し、release と CI の検証中に watch 実行と誤解しにくくしました。

### Changed

- **Bug Report Helper Consolidation** - Centralized GitHub Issue URL generation and browser launch into a shared helper so report-bug flows in commands and installer recovery paths stay consistent / GitHub Issue URL の生成とブラウザ起動を shared helper に集約し、command と installer recovery path の bug report 導線を一貫化しました。
- **Managed Block Reset Wording** - Renamed the cleanup command and related copy to describe the actual behavior as removing the generated managed marker block, and documented the safe reset flow in README / README_ja and coexistence fixture docs / cleanup command と関連文言を、生成済み managed marker block を削除する実際の挙動に合わせて見直しました。README / README_ja と coexistence fixture docs にも安全な reset 手順を追記しました。

### Tests

- **Release Regression Coverage** - Revalidated typecheck, lint, production build, resource regression, manifest consistency, coexistence coverage, installed-skill index guards, When to Use extraction, search logic, npm audit, and attempted VS Code extension-host tests with the existing local update-state failure captured as a release note fallback / typecheck、lint、production build、resource 回帰、manifest consistency、coexistence coverage、installed-skill index guard、When to Use 抽出、検索ロジック、npm audit を再検証し、VS Code extension-host test は既存の local update-state failure を release note に記録する fallback で扱いました。

## [0.2.14] - 2026-05-13

### Changed

- **Instruction Block Agent Listing Default** - `resourceNinja.instructionBlock.includeAgents` now defaults to off, so generated instruction blocks list only mandatory `skill` entries unless agents are explicitly enabled / `resourceNinja.instructionBlock.includeAgents` の既定値を off にし、agents を明示的に有効化しない限り、生成 instruction block は必須の `skill` のみを掲載するようにしました。
- **Settings UI Clarification** - Instruction-block settings now explain that they add agents or instructions to generated instruction blocks such as `AGENTS.md`, while `skill` stays mandatory and prompts/hooks/MCP configs/plugins/Cursor rules remain in their native views / instruction-block 設定の文言を更新し、`AGENTS.md` などの生成 instruction block に agents / instructions を追加する設定であること、`skill` は必須、prompts/hooks/MCP configs/plugins/Cursor rules はネイティブ view に残ることを明確化しました。

### Tests

- **Instruction Block Default-Off Coverage** - Revalidated instruction-block policy defaults, manifest consistency, README/settings alignment, coexistence fixtures, resource regressions, smoke test, and npm audit after switching the workspace agent listing default to off / workspace の agent 掲載既定値を off に切り替えたあと、instruction-block policy 既定値、manifest consistency、README/settings 整合、coexistence fixture、resource 回帰、smoke test、npm audit を再検証しました。

## [0.2.13] - 2026-05-13

### Changed

- **Instruction Block Kind Policy** - Shared instruction blocks now default to listing `skill` plus `agent`, keep `instruction` opt-in, leave prompts/hooks/MCP/plugins/cursor rules in their native views, and add Global Resource Home overrides that can inherit the workspace policy without duplicate input / 共有 instruction block の既定掲載ポリシーを `skill` + `agent` に変更し、`instruction` は opt-in、prompts/hooks/MCP/plugins/cursor rules はネイティブ view に残すようにしました。Global Resource Home 向けには workspace 方針を継承できる override も追加しました。
- **Legacy Exclusion Compatibility** - `resourceNinja.kindsExcluded` is now documented and treated as a legacy standalone compatibility layer; it no longer removes `skill` and is ignored while the skill-only sibling extension is active / `resourceNinja.kindsExcluded` を旧 standalone 互換レイヤーとして扱うよう整理しました。`skill` は除外されず、skill-only sibling extension と同居中は無視されます。

### Tests

- **Instruction Block Policy Coverage** - Added regression coverage for workspace/global instruction-block defaults and overrides, legacy exclusion compatibility, manifest settings exposure, and updated coexistence fixtures/docs / workspace/global の instruction-block 既定値と override、legacy exclusion 互換、manifest settings 公開、coexistence fixture/docs の回帰テストを追加しました。

## [0.2.12] - 2026-05-12

### Added

- **Coexistence Owner Handoff** - Added shared-block coexistence controls for the skill-only sibling extension, including owner recompute/status commands, standalone exclusions hints, and Resource-side B/F fixtures for the uninstall handoff cases / skill-only sibling extension との shared block coexistence 制御を追加し、owner 再計算/状態表示コマンド、standalone exclusions hint、uninstall handoff 用の Resource 側 B/F fixture を実装しました。
- **Shared Coexistence Stores** - Added shared `sources.json` and `index.json` stores plus locking helpers so Resource NINJA can reuse the sibling extension's SSOT safely during coexistence / coexistence 中に sibling extension と同じ SSOT を安全に共有できるよう、共有 `sources.json` と `index.json` store、および lock helper を追加しました。

### Changed

- **Instruction Sync Documentation Alignment** - Updated README / README_ja, settings copy, and instruction-target UX to describe the generated instruction block and the default shared `agent-ninja` markers instead of the old skill-only wording / README / README_ja、settings copy、instruction-target UX を更新し、旧 skill-only wording ではなく生成 instruction block と既定の共有 `agent-ninja` marker を説明するようにしました。
- **Release Hygiene and VSIX Size** - Tightened `.vscodeignore`, excluded docs/output/local artifacts from VSIX payloads, and added release guards for both release/dev VSIX payloads plus icon asset presence / `.vscodeignore` を見直し、docs/output/ローカル artifact を VSIX payload から除外しました。release/dev 両 VSIX payload と icon asset 実在を検証する guard も追加しました。

### Tests

- **Coexistence and Packaging Validation** - Added coexistence regression coverage, README/settings order drift guards, README absolute-link guards for marketplace rendering, dev/release VSIX hygiene checks, and revalidated compile, resource regression, README UX, localization UX, instruction-target UX, coexistence tests, and npm audit / coexistence 回帰、README/settings order drift guard、Marketplace 向け README absolute-link guard、dev/release VSIX hygiene check を追加し、compile、resource 回帰、README UX、localization UX、instruction-target UX、coexistence test、npm audit を再検証しました。

## [0.2.11] - 2026-05-11

### Fixed

- **Global Resource Home Copilot CLI Parity** - User / Global Resource Home now prioritizes product resource folders such as `skills/` and `instructions/` before Copilot CLI runtime logs/state, so `~/.copilot/skills/*/SKILL.md` remains visible even when the home contains many session files. Product-native instruction files such as `copilot-instructions.md`, Copilot hook config files such as `hooks/*.json`, and `mcp-config.json` are also recognized. Global Resource Home scope rows now show the selected product root and compact path / User / Global Resource Home で Copilot CLI の runtime log/state より `skills/` や `instructions/` などの product resource folder を先にスキャンし、`~/.copilot` に多数の session file があっても `~/.copilot/skills/*/SKILL.md` が表示されるようにしました。`copilot-instructions.md` などの product-native instruction file、`hooks/*.json` の Copilot hook config、`mcp-config.json` も認識します。Global Resource Home の scope row には選択中の product root と短いパスを表示します。

### Tests

- **Release Validation** - Revalidated resource regression, typecheck, lint, bundle build, VS Code extension test, search smoke, When to Use extraction, npm audit, and Copilot CLI Global Resource Home preflight / resource 回帰、型チェック、lint、bundle build、VS Code extension test、検索 smoke、When to Use 抽出、npm audit、Copilot CLI Global Resource Home preflight を再検証しました。

## [0.2.10] - 2026-05-10

### Fixed

- **Configured Workspace Scan Roots** - Workspace Resources now scans configured workspace directories first and only falls back to workspace-wide discovery when those roots have no matches, preventing arbitrary local files from becoming the default resource source / Workspace Resources は設定済み workspace directories を先にスキャンし、そこに一致がない場合だけ workspace-wide discovery に fallback するようにしました。任意のローカルファイルが既定の resource source になる挙動を防ぎます。

### Changed

- **Instruction Index Fallback Safety** - `resourceNinja.includeLocalResources` now defaults to off and explicitly controls whether fallback-discovered local `SKILL.md` files outside the configured Workspace Skill Directory are included in the generated Agent Skills index / `resourceNinja.includeLocalResources` の既定値を off にし、設定済み Workspace Skill Directory 外で fallback 検出されたローカル `SKILL.md` を生成 Agent Skills index に含めるかを明示制御するようにしました。

### Tests

- **Scan Policy Regression Coverage** - Added configured-root scan policy regression tests and revalidated manifest consistency, search logic, When to Use extraction, typecheck, lint, and bundle build / configured-root scan policy の回帰テストを追加し、manifest consistency、検索ロジック、When to Use 抽出、型チェック、lint、bundle build を再検証しました。

## [0.2.9] - 2026-05-09

### Added

- **User / Global Reinstall Actions** - Added per-resource reinstall in User / Global Resource Home for remote-installed resources, plus group reinstall for kind groups and plugin groups so reinstall UX now matches Workspace Resources / User / Global Resource Home でも、リモートソースからインストールされたリソースに対する個別再インストールと、種別グループ・プラグイングループの一括再インストールを追加し、Workspace Resources と同等の再インストール導線にしました。

### Changed

- **Plugin Group Detection Fallbacks** - Plugin grouping in Workspace Resources and User / Global Resource Home now falls back across `remotePath`, `relativePath`, and `fullPath`, reducing cases where installed plugin resources appear in one view but not the other / Workspace Resources と User / Global Resource Home の plugin grouping で `remotePath` だけでなく `relativePath` と `fullPath` も使って判定するようにし、あるビューでは見えるのに別ビューでは見えないケースを減らしました。

### Tests

- Added regression coverage for User / Global Resource Home reinstall commands and context visibility, and revalidated full resource regression, smoke test, and audit / User / Global Resource Home の再インストールコマンドと context 表示の回帰テストを追加し、resource 回帰、smoke test、audit を再実行しました。

## [0.2.8] - 2026-05-09

### Added

- **Workspace Resource Group Reinstall** - Added a right-click action on Workspace Resources kind groups (for example Skill or Agent) to reinstall all installed resources in that group that were downloaded from remote sources, while keeping the existing per-resource reinstall action on individual remote-installed rows / Workspace Resources の種別グループ（例: Skill / Agent）を右クリックして、そのグループ内のリモートソースからインストールされたリソースを一括再インストールできる導線を追加しました。個別行の再インストール導線も維持しています。

### Tests

- **Resource Group Reinstall Coverage** - Added regression checks for context-menu exposure, command-palette hiding, localization keys, per-resource delegation, and the empty-group message / context menu 表示、Command Palette 非表示、localization key、個別 reinstall への委譲、空グループ時メッセージを回帰テストで固定しました。

## [0.2.7] - 2026-05-09

### Added

- ✨ **Universal One-Click Install** - Click and double-click installs in Remote Resources now apply to every resource kind, including agents, instructions, prompts, hooks, MCP config, plugin manifests, and Cursor rules. MCP config resources install as a copy-only review file under the Workspace MCP Directory; merging into `.vscode/mcp.json` remains an explicit context-menu action / Remote Resources のシングルクリック / ダブルクリックが skill 以外の agents、instructions、prompts、hooks、MCP config、plugin manifest、Cursor rules を含むすべての resource kind に適用されるようになりました。MCP config はワークスペース MCP ディレクトリへの review コピーで完了し、`.vscode/mcp.json` へのマージはコンテキストメニューでの明示操作のままです。
- 🛡️ **MCP Merge-Aware Uninstall** - When uninstalling an MCP config that has been merged into `.vscode/mcp.json`, Resource Ninja now offers an explicit modal to also remove the matching server entries with backup before deletion / `.vscode/mcp.json` にマージ済みの MCP config をアンインストールするときに、マージ済み server を `.vscode/mcp.json` から削除するか確認する明示モーダルを追加し、削除前に backup を作成するようにしました。
- 🪝 **Hook Static Diagnostics in Resource Rows** - Hook resource rows now show static diagnostics such as configured / not configured status, config source, registered events, and missing-script warnings without ever executing hooks / hook 行に静的診断を追加し、設定済み / 未設定、config source、登録イベント、missing script 警告を表示します。フックを実行することはありません。
- 🧭 **MCP Lifecycle Status in Resource Rows** - Installed MCP config resources show whether they are staged for review, merged into `.vscode/mcp.json`, or need review, in both row description and tooltip / インストール済み MCP config 行に staged / merged / Needs review のライフサイクル状態を description と tooltip に表示するようにしました。
- ✅ **Installed Badge for Every Resource Kind** - Remote Resources rows display Installed / Recently installed badges and check icons for agents, hooks, MCP, plugin, and Cursor rule resources, not only skills / Remote Resources 行に skill だけでなく agent、hook、MCP、plugin、Cursor rule のインストール状態を表示するようにしました。

### Fixed

- 🐛 **MCP Default Click Was Not Truly One-Click** - Default click and double-click installs no longer prompt for the MCP activation picker; the picker is reserved for the explicit Install Resource command, keeping click installs predictable / シングルクリック / ダブルクリックの default install が MCP の有効化方法ピッカーで止まっていた挙動を修正し、ピッカーは明示の Install Resource コマンドだけで表示するようにしました。

### Changed

- 📝 **Release Hygiene** - Updated `.gitignore` and `.vscodeignore` to keep transient `vsce ls` output, scratch backups, and tmp files out of both repository and Marketplace package / `.gitignore` と `.vscodeignore` を見直し、`vsce ls` の一時出力、スクラッチ backup、tmp ファイルが repo にも Marketplace package にも入らないようにしました。
- 📚 **README and Settings Wording** - README and README_ja now describe one-click default install for every resource kind, MCP staged/merged status, and hook static diagnostics, with no implication that hooks are executed / README と README_ja を更新し、すべての resource kind の one-click default install、MCP の staged / merged 状態、hook の静的診断を説明し、hook を実行する誤解が出ないようにしました。

### Tests

- 🧪 **Representative Resource Flow Coverage** - Added `scripts/test-representative-flows.js` covering install path, idempotent reinstall, uninstall path, click-install command, MCP copy-only default click, hook static diagnostics surfacing, and merged MCP uninstall confirmation for every resource kind / 代表 resource kind ごとに install path、idempotent reinstall、uninstall path、click install command、MCP copy-only default、hook 診断、MCP merged uninstall 確認を回帰する `scripts/test-representative-flows.js` を追加しました。
- 🧪 **Lifecycle Helper Coverage** - Extended `test-mcp-config-merge.js` and `test-hook-config.js` to cover the new merge-aware uninstall helper, lifecycle status helpers, and hook diagnostics output / `test-mcp-config-merge.js` と `test-hook-config.js` を拡張し、merge-aware uninstall helper、lifecycle 状態 helper、hook 診断出力までカバーしました。

## [0.2.6] - 2026-05-09

### Changed

- **Plugin Grouping UX** - Renamed the plugin browse section to Grouped by Plugin and grouped plugin manifests with indexed child resources, including root-level plugin packages such as Superpowers / plugin browse section を Grouped by Plugin / プラグイン別へ整理し、Superpowers のような root-level plugin package も含めて manifest とインデックス済み子リソースをまとめて表示するようにしました
- **Plugin Origin Visibility** - Resource-kind rows now show plugin origin in descriptions and tooltips, so plugin-contained skills, agents, and rules remain discoverable by kind while preserving package context / resource kind 別の行に plugin 由来を description と tooltip で表示し、plugin 内の skills、agents、rules を種別別に探しつつ package context も分かるようにしました
- **Plugin Action Copy** - Polished plugin install wording from Plugin Contents to Plugin Resources where the action installs the selected plugin resource group / 選択した plugin resource group をインストールする action の文言を Plugin Contents から Plugin Resources へ整理しました
- **README Plugin Guidance** - README and README_ja now explain plugin grouping, plugin origin, and resource-kind visibility more directly / README と README_ja で plugin grouping、plugin origin、resource kind 別表示の関係をより明確に説明しました

### Tests

- **Plugin Package Regression Coverage** - Added regression coverage for manifest-derived plugin packages, root-level plugin grouping, package-origin row details, and updated plugin grouping labels / manifest 由来 plugin package、root-level plugin grouping、package 由来の行表示、更新後の plugin grouping label に対する回帰テストを追加しました

## [0.2.5] - 2026-05-09

### Added

- **Cursor Official Plugins Source** - Added `cursor/plugins` as an official preset source, indexing plugin manifests plus plugin-contained skills, agents, and Cursor rules / `cursor/plugins` を公式プリセット source として追加し、plugin manifest と plugin 内の skills、agents、Cursor rules を index するようにしました
- **Plugin Manifest Resource Support** - Plugin manifests are now first-class resources that can be installed as managed copies while keeping hooks, executables, and MCP config inactive until explicit user action / Plugin manifest を first-class resource として扱い、managed copy としてインストールできます。hooks、実行ファイル、MCP config は明示操作まで自動有効化しません
- **Cursor Rule Support** - Added Cursor rule resource detection, search, filtering, preview URLs, install targets, icons, and User / Global Resource Home scanning for `.mdc` files / `.mdc` の Cursor rule resource 検出、検索、絞り込み、preview URL、インストール先、アイコン、User / Global Resource Home スキャンに対応しました

### Fixed

- **Plugin Preview URLs** - Fixed plugin preview and GitHub open URLs so plugin manifests preview the manifest file and open the plugin root instead of falling back to a non-existent `SKILL.md` / plugin preview と GitHub open URL を修正し、存在しない `SKILL.md` へ落ちず manifest file を preview し plugin root を開くようにしました
- **Cursor Rule Preview URLs** - Fixed `.mdc` Cursor rules so preview/raw URLs use the actual rule file path instead of appending `SKILL.md` / `.mdc` Cursor rule の preview/raw URL が `SKILL.md` を付加せず実ファイル path を使うように修正しました
- **Plugin Metadata Persistence** - Merged index persistence now detects plugin manifest metadata and plugin install-set safety metadata changes / merged index の永続化判定で plugin manifest metadata と plugin install-set safety metadata の変更を検出するようにしました

### Changed

- **Release Readiness Docs** - README and README_ja now describe plugin manifests, Cursor rules, Cursor official plugins, and managed-copy safety boundaries / README と README_ja に plugin manifest、Cursor rules、Cursor 公式 plugins、managed-copy safety boundary を反映しました
- **Release Regression Coverage** - Added Cursor plugin source, plugin manifest parser, full plugin model, preview URL, target path, and release consistency regression coverage / Cursor plugin source、plugin manifest parser、full plugin model、preview URL、target path、release consistency の回帰テストを追加しました

## [0.2.4] - 2026-05-05

### Changed

- **Per-resource reinstall actions** - Workspace Resources now shows reinstall as an inline action only on remote-installed resources with source metadata, instead of placing the bulk reinstall command in the view title toolbar / Workspace Resources では一括再インストールをビュータイトルから外し、source metadata を持つ remote-installed resource の行にだけリソース単位の再インストール action を表示するようにしました
- **Workspace resource action scope** - Reinstall now supports remote-installed skills, agents, instructions, prompts, hooks, and MCP config resources while local/manual resources without remote metadata do not show the action / 再インストールは remote-installed の skills、agents、instructions、prompts、hooks、MCP config resources に対応し、remote metadata のない local/manual resource には表示しないようにしました

### Tests

- **Workspace Resources UX Coverage** - Added menu and manifest regression coverage that keeps reinstall scoped to remote-installed resource rows and keeps local/manual resources free of misleading reinstall actions / reinstall を remote-installed resource 行に限定し、local/manual resource に誤解を招く再インストール action を出さない UI 回帰テストを追加

## [0.2.3] - 2026-05-05

### Changed

- **Nested Skill Contents** - Remote index updates now treat files under a detected `SKILL.md` root as internal skill contents, preventing helper prompts and instructions in folders such as `templates` from appearing as separate Remote Resources / Remote index 更新で検出済み `SKILL.md` root 配下のファイルを skill 内部構成として扱い、`templates` などの補助 prompt / instruction が Remote Resources に別リソースとして出ないようにしました

### Tests

- **Nested Resource Regression Coverage** - Added regression coverage that keeps standalone prompts and agents visible while pruning non-skill resources nested under a skill root / standalone prompt / agent は維持しつつ、skill root 配下の non-skill resource を除外する回帰テストを追加

## [0.2.2] - 2026-05-04

### Fixed

- **Resource Preview URLs** - Fixed MCP, agent, prompt, instruction, and hook preview/open/copy URLs so single-file resources use their actual raw/blob file paths instead of appending `SKILL.md` / MCP、agent、prompt、instruction、hook の preview/open/copy URL を修正し、単一ファイルリソースでは `SKILL.md` を付けず実ファイルの raw/blob path を使うようにしました
- **MCP preview metadata** - Fixed bundled MCP config descriptions so JSON content does not appear as `{` in Remote Resources / Remote Resources で bundled MCP config の説明が `{` と表示されないように修正

### Changed

- **MCP Settings Clarity** - Clarified Workspace MCP Directory as a staging/review directory before optional `.vscode/mcp.json` merge / Workspace MCP Directory が任意の `.vscode/mcp.json` merge 前の staging / review 用ディレクトリであることを明確化
- **README Release Readiness** - Refined README / README_ja first-screen copy for current resource-management behavior and MCP review flow / README / README_ja の冒頭説明を現在の resource management と MCP review flow に合わせて整理

### Tests

- **Preview URL Regression Coverage** - Added resource preview URL regression tests for MCP, agent, prompt, hook, and directory skill resources, and wired them into `npm run test:resources` / MCP、agent、prompt、hook、directory skill の preview URL 回帰テストを追加し、`npm run test:resources` に組み込み

## [0.2.1] - 2026-05-04

### Fixed

- **Language switch refresh** - User / Global Resource Home now refreshes when the UI language setting changes, matching Workspace Resources and Remote Resources / UI 言語設定変更時に User / Global Resource Home も Workspace Resources / Remote Resources と同じく再描画するように修正
- **Report Bug locale handling** - Report Bug now uses the shared runtime language helper so `auto` follows the active VS Code locale / Report Bug が共通の runtime 言語判定を使い、`auto` が VS Code の有効 locale に追随するように修正
- **Installer auth fallback test** - Updated the auth fallback regression test stubs for current MCP and customization path dependencies / auth fallback 回帰テストの stub を現在の MCP / customization path 依存に追随

### Changed

- **README release positioning** - README and README_ja now lead with the three resource-management views, explicit install target safety, and read-only built-in resources instead of generated Agent Skills index output formats / README / README_ja の冒頭を生成 Agent Skills index の出力形式ではなく、3 つの resource view、明示的な install target、安全な組み込みリソース説明へ整理
- **Release hygiene guardrails** - Release hygiene tests now ensure VSIX packaging keeps `dist/extension.js` while excluding sourcemaps and development artifacts / release hygiene テストで `dist/extension.js` を残しつつ sourcemap と開発用 artifact を VSIX から除外することを検証

## [0.2.0] - 2026-05-03

### Added

- **Mixed remote resource presets** - Bundled `github/awesome-copilot` now indexes skills, agents, instructions, prompts, and hooks instead of skills only / 同梱 `github/awesome-copilot` インデックスが skills だけでなく agents、instructions、prompts、hooks も含むように更新
- **Plugin-browsable Awesome Copilot resources** - `github/awesome-copilot` plugin resources are available from both top-level resource kinds and a dedicated Plugins section / `github/awesome-copilot` の plugin リソースを top-level resource kind と専用 Plugins セクションの両方から参照可能にしました
- **Plugin cleanup and recovery flow** - Plugin-installed resources can be deleted by plugin from Workspace/User/Global resource views, and failed bundle installs offer a source index refresh / plugin から入れたリソースを Workspace/User/Global resource view で plugin 単位削除でき、bundle install 失敗時は該当 source の index 更新を提案します
- **Expanded official presets** - Added path-filtered official resources from Gemini CLI, Codex, Claude Code, Cline, and Goose / Gemini CLI、Codex、Claude Code、Cline、Goose の公式リポジトリから path filter 済みリソースを追加
- **AWS and Elastic official presets** - Added path-filtered skills from AWS Labs Agent Plugins and Elastic Agent Skills / AWS Labs Agent Plugins と Elastic Agent Skills から path filter 済み skills を追加
- **GitHub Copilot for Azure plugin presets** - Added path-filtered official Azure plugin skills from `microsoft/GitHub-Copilot-for-Azure` / `microsoft/GitHub-Copilot-for-Azure` から path filter 済み Azure 公式プラグイン skills を追加
- **Microsoft Azure Skills Plugin preset** - Added official resources from `microsoft/azure-skills`, including top-level Azure skills and the Azure MCP config as a reviewable MCP resource / `microsoft/azure-skills` から top-level Azure skills と確認用 Azure MCP config を公式リソースとして追加
- **Microsoft Azure Skills bundle** - Added a selectable Azure Skills Plugin bundle that includes Azure skills and the Azure MCP config while preserving MCP review/no-auto-activation safety / Azure skills と Azure MCP config を含む選択式 Azure Skills Plugin bundle を追加し、MCP は確認用コピー・自動有効化なしの安全境界を維持
- **Duplicate resource search UX** - Search results now show friendly source names and source/path details for duplicate resource names, preferring distribution-ready paths over embedded plugin paths when relevance ties / 重複 resource name の検索結果に読みやすい source 名と source/path 詳細を表示し、関連度が同じ場合は embedded plugin path より distribution-ready path を優先
- **MCP config collision safety** - Generic MCP config file names such as `mcp.json` and `.mcp.json` now install with a source prefix to avoid overwriting configs from other sources / `mcp.json` や `.mcp.json` などの汎用 MCP config は source prefix 付きで保存し、別 source の設定上書きを回避
- **Clearer install set and plugin-content UX** - Renamed bundle-facing UI to install sets, renamed plugin grouping to plugin contents / plugin-derived groups, added plugin-content checklist install, and exposed create/settings/instruction index actions from the relevant resource views / bundle 向け UI をインストールセットへ寄せ、plugin grouping をプラグイン内リソース/プラグイン由来として整理。プラグイン内リソースのチェックリストインストールと、作成・設定・instruction index 操作の導線を関連ビューに追加
- **Scope and localization hardening** - Localized instruction-file creation prompts, refreshed instruction indexes after User / Global skill deletion and plugin cleanup, cleaned up hook plugin folders, and added dedicated UI scope regression tests / instruction file 作成プロンプトを英日ローカライズし、User / Global skill 削除や plugin cleanup 後に instruction index を更新。hook plugin フォルダー cleanup と UI scope 専用回帰テストを追加
- **Create Resource destination consistency** - Create Resource previews and actual creation paths now use the same configured Workspace, User Profile, and Global Resource Home roots as install/scan paths / Create Resource のプレビューと実際の作成先を install/scan と同じ Workspace、User Profile、Global Resource Home の設定済みルートに統一
- **Global Resource Home terminology** - Clarified user-facing labels so the shared resource root is shown as Global Resource Home, while existing settings keys remain compatible / 共有リソースルートの user-facing 表示を Global Resource Home に統一し、既存の設定キー互換性は維持
- **Create Resource template hardening** - Generated resource templates now quote YAML frontmatter values, normalize body text, escape MCP server keys, and include dedicated regression coverage / 新規リソース作成テンプレートで YAML frontmatter 値を quote し、本文を正規化、MCP server key を escape。専用回帰テストも追加
- **Create Resource flow hardening** - Description cancellation now stops creation, workspace destination previews use configured roots directly, and file write failures show localized errors / 説明入力のキャンセル時は作成を中止し、workspace 保存先プレビューは設定済み root を直接表示。ファイル書き込み失敗時はローカライズ済みエラーを表示
- **Create Resource validation hardening** - Resource names, generated destination paths, and descriptions now have explicit limits with localized validation messages / リソース名、生成先パス、説明文に明示的な上限を設け、ローカライズ済み validation message を表示
- **Curated prompt/instruction presets** - Added Code and Sorts Copilot agents/instructions/prompts and Taches Claude Code resources / Code and Sorts の Copilot agents/instructions/prompts と Taches Claude Code resources を追加
- **Install target path previews** - Install target picker now shows resource-kind-aware destination previews / インストール先選択にリソース種別ごとの保存先プレビューを表示
- **Default click install target** - Remote resource single-click and double-click installs now use a configurable default target, with Workspace as the default / リモートリソースのシングルクリック/ダブルクリックインストールで設定可能な既定インストール先を使い、既定を Workspace にしました
- **User Profile routing tests** - Added regression coverage for User Profile agent/instruction/prompt install paths / User Profile 配下の agent、instruction、prompt 保存先に対する回帰テストを追加
- **Create Resource flow** - The toolbar create action now creates skills, agents, instructions, prompts, or hooks with Workspace, User Profile, Global Resource Home, and custom folder targets / ツールバーの作成アクションで skills、agents、instructions、prompts、hooks を作成でき、Workspace、User Profile、Global Resource Home、カスタムフォルダーを保存先に選べるようにしました
- **Global Resource Home presets** - Added selectable Global Resource Home presets for GitHub Copilot/Copilot CLI, Claude-compatible resources, and open agent resources / GitHub Copilot/Copilot CLI、Claude 互換、Open Agent 系の代表的な Global Resource Home preset を選択できるようにしました
- **Copilot CLI instruction sync target** - Added `~/.copilot/copilot-instructions.md` as a first-class Agent Skills index sync target for Copilot CLI local instructions / Copilot CLI の local instructions 向けに `~/.copilot/copilot-instructions.md` を Agent Skills index の同期先として追加
- **Global Resource Home routing coverage** - Added regression coverage for Global Resource Home preset resolution, override precedence, instruction sync scope, and mixed-case/mixed-separator path boundaries / Global Resource Home preset 解決、override 優先順位、instruction sync scope、大小文字混在・区切り文字混在 path boundary の回帰テストを追加

### Changed

- **Runtime diagnostics logging** - Moved extension diagnostics from process console output to the Agent Resources Ninja output channel to reduce local test runner pipe errors / 拡張機能の診断ログをプロセス標準出力から Agent Resources Ninja の Output Channel に移し、ローカルテスト時の pipe エラーを起こしにくくしました
- **Built-in resource visibility** - Built-in VS Code / GitHub Copilot Chat / GitHub Copilot CLI resources are hidden by default and can be toggled into source-specific groups in User / Global Resource Home / VS Code / GitHub Copilot Chat / GitHub Copilot CLI の組み込みリソースは既定で非表示にし、必要なときだけ User / Global Resource Home の由来別グループに表示できるようにしました
- **Workspace resource grouping** - Workspace Resources now groups installed and local resources by resource kind, and files nested inside skill folders no longer count as standalone agents, prompts, instructions, or hooks / Workspace Resources はインストール済み・ローカルリソースをリソース種別ごとに表示し、skill フォルダー内のファイルは独立した agents、prompts、instructions、hooks として数えないようにしました
- **Workspace resource context menus** - Workspace Resources now separates skill-only actions from generic resource actions so agents, prompts, instructions, and hooks get safe open/uninstall/register actions without skill-only metadata commands / Workspace Resources のコンテキストメニューで skill 専用操作と汎用リソース操作を分離し、agents、prompts、instructions、hooks には安全な open/uninstall/register 操作だけを表示するようにしました
- **Remote resource browsing** - Remote Resources can switch between repository-first and resource-type-first layouts / Remote Resources はリポジトリ起点とリソース種別起点の表示を切り替えられるようにしました
- **Search UX relevance** - QuickPick search now supports resource-kind filtering and ranks stronger matches before source-type preference / QuickPick 検索でリソース種別フィルターに対応し、source 種別より一致度を優先して表示するようにしました
- **Selectable plugin bundles** - Official plugin-derived bundles can be installed through a checklist and install target picker. Hooks and MCP config resources are selectable resources; MCP config files are copied for review and are not auto-merged into `.vscode/mcp.json` / 公式 plugin 由来 bundle をチェックリストとインストール先選択で導入できるようにしました。hooks と MCP config は選択可能なリソースとして扱い、MCP config は確認用にコピーして `.vscode/mcp.json` へ自動マージしません
- **Built-in scan guardrails** - Workspace scanning now excludes `.vscode-test` archives even when built-in resources are visible, keeping test-only VS Code SKILL copies out of workspace UX / built-in 表示時でも Workspace scan から `.vscode-test` archive を除外し、テスト用 VS Code 内の SKILL コピーが Workspace UX に混ざらないようにしました
- **MCP resource UX polish** - MCP config resources now appear in resource-kind ordering and bundle pickers use kind-specific icons plus an explicit no-auto-activation notice / MCP config resources をリソース種別順へ追加し、bundle 選択 UI では種別別アイコンと自動有効化しない旨を明示しました
- **Goose official source** - Updated the Goose preset source from `block/goose` to the current `aaif-goose/goose` repository / Goose プリセットソースを `block/goose` から現在の `aaif-goose/goose` リポジトリに更新
- **Preset duplicate pruning** - Remote preset generation now removes display-equivalent duplicate resources while preferring shorter distribution-ready paths / リモートプリセット生成で表示上同一の重複リソースを除去し、短い配布向けパスを優先するようにしました
- **User / Global Resource Home scope** - User / Global Resource Home now scans only VS Code User Data and the selected Global Resource Home; workspace `.github` stays in Workspace Resources / User / Global Resource Home は VS Code User Data と選択中の Global Resource Home のみを対象にし、workspace `.github` は Workspace Resources 側に分離
- **Instruction sync scope** - Global Resource Home instruction targets now index Global Resource Home skills, while workspace instruction targets continue to index workspace skills / Global Resource Home の instruction target では Global Resource Home skills を、workspace の instruction target では従来通り workspace skills を一覧化するようにしました
- **Instruction sync classification** - Home-relative and external absolute instruction targets are now treated as Global Resource Home targets even when the selected Global Resource Home preset points somewhere else / home-relative と workspace 外の absolute instruction target は、選択中の Global Resource Home preset が別の場所でも Global Resource Home target として扱うようにしました
- **Settings toolbar UX** - Removed the extension settings gear from the Workspace Resources view title because settings are extension-wide rather than workspace-resource-specific / 設定は Workspace Resources 固有ではなく拡張機能全体の操作であるため、Workspace Resources のタイトル右側から設定ギアを外しました
- **User Profile install routing** - User Profile installs `.agent.md` files into the VS Code User `prompts` folder by default so they appear in the agent picker; explicit agent directory overrides are still honored / User Profile への `.agent.md` インストールは既定で agent picker が検出する VS Code User `prompts` に保存し、明示的な agent directory override は引き続き尊重
- **Install feedback consistency** - Recently installed badges now work across resource kinds and install targets, and bundle failure prompts are shown only after progress has closed / 最近インストールしたリソースのバッジをリソース種別・インストール先を問わず表示し、bundle 失敗時の通知は progress が閉じた後に表示するようにしました
- **Source filtering** - Preset sources can now define `includePaths` and `excludePaths` so official product repositories do not index internal samples or test fixtures / プリセットソースに `includePaths` / `excludePaths` を追加し、公式プロダクトリポジトリの内部サンプルやテスト fixture を除外
- **Settings clarity** - Settings now explain the default click install target and clarify that `resourcesDirectory` controls workspace skills while other resource kinds use native `.github` paths / 設定画面でクリックインストールの既定先を説明し、`resourcesDirectory` は workspace skills 用で他のリソース種別は `.github` 配下のネイティブパスを使うことを明確化
- **Settings screen alignment** - Settings now distinguish the Agent Skills index sync from native agents/prompts/instructions/hooks paths, and show default install target routing before single-click install / 設定画面で Agent Skills index 同期と agents/prompts/instructions/hooks のネイティブ保存先を区別し、既定インストール先のルーティングをシングルクリック設定より先に表示するようにしました
- **Configurable resource roots** - Workspace agents/instructions/prompts/hooks, User Profile agents/instructions/prompts, and Global Resource Home roots can now be configured instead of using only built-in defaults / Workspace agents/instructions/prompts/hooks、User Profile agents/instructions/prompts、Global Resource Home の保存先を既定値だけでなく設定で変更できるようにしました
- **Settings ordering** - Install behavior and destination settings now appear before secondary instruction-sync and display settings / インストール動作と保存先設定を、instruction 同期や表示関連の補助設定より先に表示するようにしました
- **Settings order consistency** - Settings order values and README tables now match the install/destination-first UX exactly / 設定の `order` 値と README の設定表を、インストール動作と保存先を先に見せる UX に完全に揃えました
- **Settings and instruction-file navigation** - Reset Settings is now available from every resource view, resets every non-secret Resource Ninja setting, and Open Instruction File shows the resolved target path with a Settings fallback for global or compatibility targets / Reset Settings を全リソースビューから利用可能にし、token 以外の全 Resource Ninja 設定をリセット。Open Instruction File は global / 互換 target でも解決先パスと Settings 導線を表示
- **Settings reset safety** - Reset Settings now uses a warning icon, command label ellipsis, modal confirmation for destructive resets, and password-style GitHub token input / Reset Settings は warning icon と省略記号付きラベルを使い、破壊的 reset 前に modal confirmation を表示。GitHub Token は password 表示に変更
- **Instruction target UX** - Edit When To Use and manual instruction updates now show the configured instruction target instead of hardcoding AGENTS.md / Edit When To Use と手動 instruction 更新は AGENTS.md 固定ではなく、設定中の instruction target を表示
- **Instruction sync disabled UX** - Manual instruction updates no longer report success when sync is disabled, and Edit When To Use now distinguishes metadata-only saves from generated index updates / instruction sync 無効時に手動更新が成功表示を出さないようにし、Edit When To Use は metadata 保存のみと index 更新を区別
- **Support navigation consistency** - Report a Bug is now reachable from every resource view toolbar, and Settings / Reset / Support groups are ordered consistently / Report a Bug を全リソースビューの toolbar から利用可能にし、Settings / Reset / Support の並びを統一
- **Localization UX quality gate** - Added release tests for EN/JA key parity, placeholder parity, command label safety, Global Resource Home wording, MCP safety copy, and resource-oriented preview text / 日英キー・placeholder・危険操作ラベル・Global Resource Home 表記・MCP安全文言・resource-oriented preview 文言を検証する release test を追加
- **Command Palette clarity** - Context-only commands and the legacy Create Skill alias are hidden from the Command Palette while remaining available from views and compatibility paths / context 専用 command と互換用 Create Skill alias を Command Palette から非表示にし、ビューや互換経路からは利用可能なまま維持
- **GitHub token least privilege** - Settings and README token guidance no longer preselect or require broad repository scopes for public resource browsing / Settings と README の token 案内から広い repository scope の事前選択・必須表現を削除し、公開リソースでは scope 不要と明記
- **README release UX consistency** - README / README_ja now match the manifest for Agent Mode tool count, `#localizeResource`, MCP config resource coverage, and resource-oriented preview wording / README / README_ja の Agent Mode tool 数、`#localizeResource`、MCP config resource 対応、resource preview 文言を manifest と一致させました
- **README source table integrity** - Fixed the included source table so all 22 bundled sources, including `qdhenry/Claude-Command-Suite`, render inside the table and are checked against the bundled index / 収録 source 表を修正し、`qdhenry/Claude-Command-Suite` を含む 22 source が表内に表示されることを index と照合するテストで保証
- **Empty-state view guidance** - Added localized `viewsWelcome` actions for Workspace Resources, User / Global Resource Home, and Remote Resources so first-run empty views point to safe next actions / Workspace Resources、User / Global Resource Home、Remote Resources に localized `viewsWelcome` 導線を追加し、初回空状態から安全な次アクションへ進めるよう改善
- **Global instruction file routing** - User / Global Resource Home now opens and updates the product-native global instruction file (`~/.copilot/copilot-instructions.md`, `~/.claude/CLAUDE.md`, or `~/.agents/AGENTS.md`) instead of reusing the workspace instruction target / User / Global Resource Home の「インストラクションファイルを開く/更新」は workspace 側を再利用せず、Global Resource Home preset に応じた global instruction file を対象にするよう修正
- **Settings copy polish** - Output Format settings now use professional text without emoji or `OLD` labels, and Instruction File enum descriptions show the exact target paths users select / Output Format 設定から絵文字と `OLD` 表記を除去し、Instruction File の選択肢説明を実際の target path と一致させました
- **Global instruction toolbar clarity** - User / Global Resource Home toolbar actions now show explicit Open/Update Global Instruction File labels instead of sharing the workspace instruction labels / User / Global Resource Home の toolbar action は workspace 側と同じラベルを使わず、Global の対象であることが分かる Open/Update Global Instruction File 表示にしました
- **Lazy activation** - Removed startup activation and rely on VS Code contribution auto-activation for views/commands plus explicit Chat and Language Model Tool activation, reducing idle startup impact / 起動完了時の常時 activation をやめ、view/command は VS Code の contribution auto-activation、Chat/Language Model Tool は明示 activation に整理して、未使用時の起動負荷を減らしました
- **Safer Command Palette** - Context-only and destructive actions such as uninstall, remove source, and preview are hidden from the top-level Command Palette while remaining available in the relevant views / uninstall、remove source、preview など対象依存・破壊的操作は関連ビューには残しつつ、トップレベルの Command Palette からは非表示にしました
- **Selectable MCP activation** - MCP config installs now let users keep files staged for review or explicitly merge compatible servers into workspace `.vscode/mcp.json`; existing server keys require overwrite confirmation and existing files are backed up before writes / MCP config インストール時にレビュー用コピーまたは workspace `.vscode/mcp.json` への明示マージを選べるようにし、既存 server key の上書き確認と書き込み前 backup に対応しました
- **Release hygiene guardrails** - `.gitignore` and `.vscodeignore` now cover validation logs, exit files, stale backups, and local release artifacts; old `AGENTS.md.backup` and `compile-output.txt` were removed / `.gitignore` と `.vscodeignore` に検証ログ、終了コードファイル、古い backup、ローカルリリース成果物の除外を追加し、旧 `AGENTS.md.backup` と `compile-output.txt` を削除しました
- **Configured path consistency** - Workspace resource scans and uninstall now honor configured external or home-relative non-skill resource roots / Workspace resource のスキャンと削除が、外部パスや `~/` の非skill保存先設定にも追従するようにしました
- **Built-in agent detection** - Copilot Chat generated Ask, Explore, and Plan agent files are now classified as built-in resources instead of deletable installed agents / Copilot Chat が生成する Ask、Explore、Plan agent ファイルを、削除可能な installed agent ではなく組み込みリソースとして分類するようにしました
- **Built-in resource UX boundary** - Built-in resources are now centralized in User / Global Resource Home and grouped by origin such as VS Code, GitHub Copilot Chat, and GitHub Copilot CLI / 組み込みリソースは User / Global Resource Home に集約し、VS Code、GitHub Copilot Chat、GitHub Copilot CLI など由来別に表示するようにしました
- **Forward-compatible built-in detection** - Copilot Chat globalStorage, bundled `assets/prompts` `/create-*` skills, VS Code app roots, and versioned Copilot CLI `builtin-*` layouts are detected defensively for future built-in additions / Copilot Chat の globalStorage、同梱 `assets/prompts` の `/create-*` skill、VS Code app root、バージョン付き Copilot CLI `builtin-*` レイアウトを防御的に検出し、今後の組み込み追加にも追従しやすくしました
- **Built-in scan performance** - User / Global built-in scanning now limits extension `skills` roots to VS Code bundled extensions and avoids Node-only `path` / `Buffer` APIs in the scanner / User / Global の組み込みスキャンでは extension `skills` root を VS Code 同梱拡張に限定し、scanner から Node 専用の `path` / `Buffer` 依存を外しました
- **Installed source labels** - Installed non-skill resources now preserve sidecar source metadata so the tree avoids `installed from unknown` after double-click installs / 非skillリソースのインストール時に sidecar source metadata を表示へ反映し、ダブルクリックインストール後の `installed from unknown` を避けるようにしました
- **Workspace tree cleanup** - Workspace Resources no longer keeps obsolete built-in grouping code, and legacy missing source metadata now displays as installed instead of `installed from unknown` / Workspace Resources から不要になった組み込みグループ表示コードを削除し、古い source metadata がない場合も `installed from unknown` ではなく installed と表示するようにしました
- **Skill-entry wording clarity** - Skill-only actions and generated instruction empty states now explicitly say skill entry or When To Use, avoiding confusion with agents/prompts/instructions/hooks / skill 専用アクションと生成される instruction の空状態文言を skill entry / When To Use と明確化し、agents/prompts/instructions/hooks との混同を避けました
- **Stable installed display names** - Non-skill remote installs now keep their Remote Resources display name in sidecar metadata so local views do not switch to document headings / 非skillのリモートインストール時に Remote Resources の表示名を sidecar metadata に保存し、ローカル表示が本文見出しへ変わらないようにしました
- **User / Global Resource Home deletion** - Non-built-in User / Global Resource Home resources can now be deleted from the context menu, while built-in resources remain read-only / 組み込み以外の User / Global Resource Home resources をコンテキストメニューから削除できるようにし、組み込みリソースは読み取り専用のままにしました
- **Workspace resource list alignment** - Chat and Agent Mode list commands now report workspace skills, agents, prompts, instructions, and hooks instead of skills only / Chat と Agent Mode の list コマンドが skill のみではなく workspace の skills、agents、prompts、instructions、hooks を表示するようにしました
- **Agent Mode uninstall coverage** - The `#uninstallResource` tool can now remove non-skill workspace resources and asks for a more specific name when matches are ambiguous / `#uninstallResource` ツールで非skillの workspace resource も削除できるようにし、曖昧一致が複数ある場合はより具体的な名前を求めるようにしました
- **Skill-only toolbar gating** - Skill-only bulk reinstall/delete actions are hidden until installed skills exist / skill 専用の一括再インストール/削除アクションはインストール済み skill がある時だけ表示するようにしました
- **Bulk action wording** - Bulk reinstall/delete settings now clearly describe their current skill-only scope / 一括再インストール/削除とアップグレード時更新の表記を、現在の skill 対象範囲に合わせて明確化
- **Uninstall path handling** - Workspace skill uninstall now handles both configured-skill-relative paths and full workspace-relative paths without duplicating `.github/skills` / workspace skill の削除で、設定skillsディレクトリ相対パスとワークスペース相対パスの両方を扱い、`.github/skills` が二重化しないようにしました
- **Resource index metadata** - Bumped bundled resource index metadata to v1.22.0 for plugin-browsable resources / plugin から辿れるリソース追加に合わせ、同梱リソースインデックスのメタデータを v1.22.0 に更新

## [0.1.0] - 2026-04-25

### Added

- **Initial Agent Resources Ninja release** - Introduced a new resource-oriented VS Code extension derived from Agent Skills Ninja / Agent Skills Ninja から派生した、リソース指向の新しい VS Code 拡張機能として初回リリース
- **Resource views** - Added Workspace Resources, User / Global Resource Home, and Remote Resources views / Workspace Resources、User / Global Resource Home、Remote Resources ビューを追加
- **Resource kind support** - Added first-class handling for skills, agents, prompts, instructions, and hooks / skills、agents、prompts、instructions、hooks の種別管理に対応
- **Remote resource grouping** - Added Resource Types grouping to Remote Resources / Remote Resources に Resource Types グルーピングを追加
- **User resource scanning** - Added read-only scanning for VS Code User Data and `~/.copilot` resources / VS Code User Data と `~/.copilot` 配下のリソースを読み取り専用でスキャン
- **Explicit install targets** - Added install target selection for Workspace, User Profile, Global Resource Home, and Custom locations / Workspace、User Profile、Global Resource Home、Custom のインストール先選択を追加
- **Resource identity** - Added a distinct Agent Resources Ninja icon and resource-oriented display text / Agent Resources Ninja 用の差別化アイコンとリソース前提の表示文言を追加
- **Regression tests** - Added resource kind and install target path regression tests / ResourceKind 判定とインストール先パス解決の回帰テストを追加

### Changed

- **Product identity reset** - Reset release history for the new `agent-resources-ninja` product line / 新しい `agent-resources-ninja` 製品ラインとしてリリース履歴をリセット
- **Search coverage** - Expanded GitHub search queries from `SKILL.md` only to skills, agents, instructions, prompts, and hooks / GitHub 検索対象を `SKILL.md` だけでなく skills、agents、instructions、prompts、hooks に拡張
- **Dependency hardening** - Updated development tooling and dependency overrides so `npm audit` reports zero vulnerabilities / 開発ツールと依存 overrides を更新し、`npm audit` が 0 vulnerabilities になるよう整理

### Notes

- The original Agent Skills Ninja release history is intentionally not carried into this changelog. Migration context is tracked in [MIGRATION_NOTES.md](MIGRATION_NOTES.md). / 旧 Agent Skills Ninja のリリース履歴はこの CHANGELOG には引き継ぎません。移行経緯は [MIGRATION_NOTES.md](MIGRATION_NOTES.md) に記録します。

[Unreleased]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.47...HEAD
[0.2.47]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.46...v0.2.47
[0.2.46]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.45...v0.2.46
[0.2.45]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.44...v0.2.45
[0.2.44]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.43...v0.2.44
[0.2.9]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.8...v0.2.9
[0.2.8]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.7...v0.2.8
[0.2.7]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.6...v0.2.7
[0.2.6]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.5...v0.2.6
[0.2.5]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.4...v0.2.5
[0.2.4]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/aktsmm/vscode-agent-resources-ninja/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/aktsmm/vscode-agent-resources-ninja/releases/tag/v0.1.0
