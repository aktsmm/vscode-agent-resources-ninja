// 多言語対応ヘルパー
// vscode.env.language を使用してローカライズ

import * as vscode from "vscode";

// 日本語メッセージ
const jaMessages = {
  noWorkspace: "ワークスペースを開いてください",
  installSuccess: "{0} をインストールしました",
  installFailed: "インストール失敗: {0}",
  installing: "{0} をインストール中...",
  installTargetPlaceholder: "{0} のインストール先を選択",
  installTargetWorkspaceLabel: "ワークスペース",
  installTargetWorkspaceDescription: "このワークスペース: {0}",
  installTargetUserProfileLabel: "ユーザープロファイル",
  installTargetUserProfileDescription: "ユーザー既定領域: {0}",
  installTargetCopilotHomeLabel: "グローバル リソース",
  installTargetCopilotHomeDescription: "共有リソースルート: {0}",
  installTargetCustomLabel: "カスタム",
  installTargetCustomDescription: "保存先フォルダーを選択",
  installTargetOpenLabel: "インストール先にする",
  uninstallSuccess: "{0} をアンインストールしました",
  uninstallFailed: "アンインストール失敗: {0}",
  skillWriteBusy:
    "このスキルは別の操作で書き換え中です。終わってからもう一度実行してください。",
  sharedRecoveryPending:
    "中断したスキル更新が残っています（{0}）。バックアップ: {1}。内容を確認して必要なファイルを戻し、バックアップを削除してから実行してください。Agent Resources Ninja の記録は、コマンド「中断した更新を確認」で解除します。",
  recoveryProcedure:
    "必要なファイルを対象フォルダーへ戻し、退避コピー（backup フォルダー）を削除してから、コマンド「中断した更新を確認」でこの行を選んで復旧記録を解除してください。",
  recoveryReviewTitle: "中断した更新（復旧記録）",
  recoveryReviewPlaceholder:
    "退避コピーがある行は退避先を開きます。無い行は復旧記録を解除できます",
  recoveryRowState: "退避コピー: {0} ・ 対象フォルダー: {1}",
  recoveryPresent: "あり",
  recoveryAbsent: "なし",
  recoveryReleaseAction: "復旧記録を解除",
  recoveryReleaseConfirmPresent:
    "「{0}」の退避コピーはありません。対象フォルダーの内容を確認してから解除してください。解除するのは復旧記録だけで、ファイルは変更しません。",
  recoveryReleaseConfirmMissing:
    "「{0}」は退避コピーも対象フォルダーもありません。解除するのは復旧記録だけです。必要なら解除後にインストールし直してください。",
  recoveryReleased: "「{0}」の復旧記録を解除しました",
  recoveryBackupRetained:
    "退避コピーが残っているため、解除しませんでした。先にコピーの内容を確認してください。",
  recoveryRecordChanged:
    "復旧記録が一覧を表示した後に変わったため、解除しませんでした。もう一度確認してください。",
  recoveryReleaseFailed: "復旧記録を解除できませんでした: {0}",
  recoveryNone: "中断した更新の復旧記録はありません。",
  recoveryRemote:
    "リモート接続中のワークスペースでは、復旧記録を確認できません。",
  recoveryInspectionIncomplete:
    "復旧記録の確認が完了しませんでした。ファイルは変更していません。出力ログと保存先を確認してください。",
  recoveryRestored:
    "中断されていた更新を戻し、「{0}」を更新前の状態にしました。",
  recoveryFound:
    "中断されたスキル更新の復旧記録が {0} 件見つかりました。処理中の別ウィンドウがある可能性もあります。ファイルは変更していません。",
  recoveryReviewAction: "中断した更新を確認",
  selectSkillToUninstall: "アンインストールするスキルを選択",
  searchPlaceholder: "リソース名またはキーワードを入力...",
  searchCommandTitle: "リソースを検索",
  commandPaletteSearchTitle: "Agent Resources Ninja: リソースを検索",
  installConfirm: '"{0}" をインストールしますか？',
  noInstalledSkills: "インストール済みのスキルはありません",
  installedSkillsPlaceholder: "インストール済みのスキル",
  skillNotFound: "SKILL.md が見つかりません: {0}",
  invalidSkillInfo: "リソース情報が不正です",
  updatingIndex: "リソースインデックスを更新中...",
  updatingSource: "{0} を更新中...",
  indexUpdated: "インデックスを更新しました ({0} → {1} リソース, {2})",
  updateFailed: "更新失敗: {0}",
  staleSourceIndexUpdating: "古いソースインデックスを更新中...",
  staleSourceIndexUpdated:
    "ソースインデックスを更新しました ({0}/{1} ソース)",
  staleSourceIndexPartialFailed:
    "ソースインデックスの更新結果: {0}/{2} 件更新、{1} 件失敗、{5} 件未試行。失敗: {3}。理由: {4}",
  sourceIndexResourcesUpdatedProgress: "{0} 件のリソースを更新",
  sourceIndexUpdated: "{0} を更新しました: {1} → {2} リソース ({3})",
  sourceIndexSourceUnavailable:
    "ソース {0} を自動更新できません: {1} 同じ原因では再通知せず、後で自動的に再確認します。",
  sourceIndexFailureEmptyScan:
    "スキャンしてもリソースが 0 件でした（リポジトリの構成が変わったか、公開が終了した可能性があります）。",
  sourceIndexFailureIdentityChanged:
    "同じ URL が別の GitHub リポジトリを指しています（リポジトリの差し替えの可能性があります）。",
  sourceIndexSourceSkipped:
    "{0} を自動更新の対象から外しました。手動で更新して成功すると解除されます。",
  actionOpenSourceUrl: "URL を開く",
  sourceAutoUpdateOffLabel: "自動更新オフ",
  sourceAutoUpdateOffHint:
    "このソースは自動更新の対象から外しています。「インデックス更新」で手動更新して成功すると、自動更新に戻ります。",
  actionShowFolder: "フォルダーを表示",
  actionShowGitignoreLock: "ロックファイルを表示",
  actionSkipSource: "更新しない",
  githubRateLimitReason: "GitHub API の rate limit に達しました",
  githubRateLimitResetAt: "再試行可能: {0}",
  githubSsoRequiredReason: "GitHub organization の SSO 認証が必要です",
  githubClassicPatForbiddenReason:
    "GitHub organization のポリシーにより classic PAT が拒否されました",
  githubAuthRequiredReason:
    "GitHub 認証またはリポジトリへのアクセス権が必要です",
  githubAuthHelp: "{0}\n\n現在の credential source: {1}\n{2}",
  githubAuthActiveGhCliAccount: "gh CLI のアクティブなアカウント: {0}",
  githubAuthSelectGhCliAccount: "切り替える gh CLI アカウントを選択",
  githubAuthSwitchConfirm:
    "gh CLI のアクティブなアカウントを {0} に切り替えます。続行しますか？",
  githubAuthRecoveryFailed:
    "GitHub 認証を復旧できませんでした。元の操作は再実行していません。",
  githubAuthSourceSecret: "VS Code SecretStorage",
  githubAuthSourceEnv: "GH_TOKEN / GITHUB_TOKEN 環境変数",
  githubAuthSourceGhCli: "gh CLI",
  githubAuthSourceConfig: "legacy resourceNinja.githubToken 設定",
  githubAuthSourceNone: "未設定",
  githubAuthGuidanceSecret:
    "保存済みトークンが古い場合はクリアしてください。その後、gh CLI または環境変数で再認証できます。",
  githubAuthGuidanceEnv:
    "GH_TOKEN が GITHUB_TOKEN より優先され、どちらも gh CLI より優先されます。環境変数を更新または解除してから VS Code を再読み込みしてください。",
  githubAuthGuidanceGhCli:
    "ターミナルで gh auth login を実行して認証を更新してください。organization SSO が必要な場合はトークンのSSO認可も確認してください。",
  githubAuthGuidanceConfig:
    "legacy設定のトークンが古い場合はクリアするか、GitHub Token設定を空にしてください。",
  githubAuthGuidanceNone:
    "gh CLIで認証するか、private repository用のfine-grained PATをGitHub Token設定へ保存してください。",
  githubAuthStatusAuthenticated: "GitHub認証は有効です（source: {0}）。",
  sharedStoreSyncPaused:
    "共有ストアへの同期を中断しました。共有ファイルの読み書きを安全に完了できないためです（{0}）。他のツールのデータを壊さないよう既存ファイルはそのままにしてあり、ローカルのリソースは引き続き使えます。",
  actionShowDetails: "詳細を表示",
  actionShowCoexistenceStatus: "共存ステータスを表示",
  actionConfigureGitHubAuth: "GitHub 認証を設定",
  actionOpenGitHubTokenPage: "GitHub のトークン設定を開く",
  actionOpenSsoSession: "organization の SSO 認可を開く",
  actionSwitchGhCliAccount: "別の gh CLI アカウントに切り替える",
  actionSwitchGhCliAccountConfirm: "このアカウントに切り替える",
  actionInstallGhCli: "GitHub CLI をインストール",
  actionClearStoredGitHubToken: "保存・設定済み GitHub トークンをクリア",
  updating: "{0} を更新中...",
  updateSourceSelectRequired:
    "Remote Resources ビューから更新するソースを選択してください。",
  sourceIdNotFound: "ソース ID が見つかりません。",
  copiedToClipboard: "コピーしました",
  copiedToClipboardWithValue: "コピーしました: {0}",
  resourceUrlUnavailable: "この項目のGitHub URLを特定できませんでした。",
  resourceTerminalUnavailable:
    "この項目を開くフォルダーを特定できませんでした。",
  enterRepoUrl: "GitHub リポジトリの URL を入力してください",
  repoUrlPlaceholder: "https://github.com/owner/repo",
  invalidRepoUrl: "有効な GitHub リポジトリ URL を入力してください",
  scanningRepo: "リポジトリ内のリソースをスキャン中...",
  sourceAdded: "ソースを追加しました ({0} リソース発見)",
  addSourceFailed: "ソース追加失敗: {0}",
  noSkillsInRepo: "このリポジトリにはリソースが見つかりませんでした",
  selectSourceToRemove: "削除するソースを選択",
  confirmRemoveSource:
    '"{0}" を削除しますか？このソースのすべてのリソースがインデックスから削除されます。インストール済みファイルは削除されません。',
  actionRemove: "削除",
  sourceRemoved: "ソースを削除しました ({0} リソース)",
  removeSourceFailed: "ソース削除失敗: {0}",
  webSearchPrompt: "GitHub でリソースを検索",
  webSearchPlaceholder: "keyword... or username keyword...",
  searchingGitHub: "GitHub を検索中...",
  noSearchResults: '"{0}" に一致するリソースが見つかりませんでした',
  searchResultsCount: "{0} 件のリソースが見つかりました",
  searchFailed: "検索失敗: {0}",
  actionInstall: "インストール",
  actionCancel: "キャンセル",
  actionDontAskAgain: "今後表示しない",
  actionAddSourceRepo: "このリポジトリをソースに追加",
  actionOpenGitHub: "GitHub で開く",
  authRequired: "GitHub認証またはリポジトリへのアクセス権を確認してください。",
  privateRepositoryAccessFailed: "{0}/{1} が見つからないか、アクセス権がありません。",
  ssoRateLimitFailed:
    "{0} を更新できませんでした。リポジトリが削除されたとは判定していません。{1} の SSO が未許可のため認証なしで取得し、上限（60回/時）に達しました。",
  ssoRateLimitRetryAt: "{0} 以降に再試行します。",
  ssoRateLimitUpdateManually: "手動で更新してください。",
  ssoSessionSteps:
    "ブラウザーで SSO にサインインし、ターミナルで {0} を実行してから「今すぐ再試行」を押してください。",
  ssoDialogSteps:
    "ブラウザーで SSO にサインインし、ターミナルで {0} を実行してから、操作をやり直してください。",
  actionCopyCommand: "コマンドをコピー",
  actionAuthorizeSso: "SSO を認可",
  actionRetryNow: "今すぐ再試行",
  actionShowFailureDetails: "詳細を表示",
  rateLimitResumeFailed:
    "レート制限後の再開で {0} 件のソースを更新できませんでした: {1}。理由: {2}",
  localSkillIndexProtected:
    "ローカルの index（{0}）が読めないか壊れているため、上書きしませんでした。修正するか削除してから再実行してください。",
  skillDownloadNotFoundNoAuth:
    'スキル "{0}" が見つかりません。プライベート リポジトリの場合は GitHub 認証が必要です。認証を設定するか、インデックスを更新してください。',
  skillDownloadNotFoundWithAuth:
    'スキル "{0}" が見つかりません。インデックスのパスが古いか、GitHub 認証に対象リポジトリの Contents: read 権限がない可能性があります。',
  actionUpdateIndex: "インデックス更新",
  actionReportBug: "バグ報告",
  openSettings: "設定を開く",
  resetSettingsTitle: "設定の初期化",
  resetSettingsPrompt: "初期化する項目を選択してください",
  resetCache: "キャッシュをクリア",
  resetAllSettings: "すべての設定をリセット",
  resetAllIncludingToken: "すべての設定をリセット（トークン含む）",
  resetConfirmSettings:
    "Resource Ninja のキャッシュと token 以外のすべての設定をリセットします。この操作は元に戻せません。続行しますか？",
  resetConfirmAll:
    "Resource Ninja のキャッシュ、すべての設定、GitHub Token をリセットします。この操作は元に戻せません。続行しますか？",
  resetConfirmAction: "リセットする",
  resetComplete: "初期化が完了しました。VS Codeを再起動してください。",
  githubTokenCleared:
    "SecretStorage と legacy 設定の GitHub トークンを削除しました。環境変数と gh CLI の認証は変更していません。",
  githubTokenNotStored:
    "SecretStorage または legacy 設定に GitHub トークンはありません。環境変数と gh CLI の認証は変更していません。",
  githubTokenClearFailed:
    "保存・設定済み GitHub トークンを完全に削除できませんでした。設定を確認して再試行してください。",
  ghCliTimedOut:
    "gh CLI の応答が 60 秒以内に返らなかったため、GitHub の認証情報を取得できませんでした。未認証のまま呼び出すと rate limit（1 時間 60 回）に達しやすくなります。しばらくしてから「GitHub 認証状態を表示」を実行するか、環境変数 GH_TOKEN を設定してください。",
  githubTokenLegacyPlaintextFound:
    "GitHub トークンを SecretStorage へ移行しました。settings.json に平文のコピーが残っています。",
  githubTokenLegacyPlaintextOnly:
    "settings.json に平文の GitHub トークンがあります。SecretStorage へは移行していないので、削除する前に値を控えてください。",
  githubTokenRemoveLegacyPlaintext: "平文のコピーを削除",
  githubTokenLegacyPlaintextRemoved:
    "settings.json から GitHub トークンの平文コピーを削除しました。",
  githubTokenLegacyPlaintextRemoveFailed:
    "settings.json の平文コピーを削除できませんでした。resourceNinja.githubToken を手動で削除してください。",
  authWithGhCli: "ターミナルで gh auth login を実行",
  installedFolder: "インストール済み",
  rateLimitExceeded:
    "GitHub API の制限に達しました。GitHub トークンで認証してください。",
  repoNotFound: "リポジトリが見つかりません: {0}",
  githubApiError: "GitHub API エラー: {0}",
  actionPreview: "プレビュー",
  actionNewSearch: "新しい検索",
  actionBack: "戻る",
  previewTitle: "リソース プレビュー",
  loading: "読み込み中...",
  addSourceButtonLabel: "ソース追加",
  githubButtonLabel: "GitHub",
  sourceLabel: "ソース",
  categoriesLabel: "カテゴリ",
  noneLabel: "なし",
  starsLabel: "スター",
  organizationLabel: "組織",
  standaloneWarningTitle: "警告:",
  standaloneWarningBody: "このスキルは他のスキルと組み合わせて動作します。",
  requiresLabel: "必要スキル:",
  bundleLabel: "バンドル:",
  bundleInstallRecommended: "（バンドル全体のインストール推奨）",
  previewFailed: "プレビューに失敗しました: {0}",
  sourceNotFoundInPreview:
    "ソースが見つかりません: {0}。手動でソースを追加してください。",
  sourceResolutionFailedInPreview:
    "ソースIDを特定できませんでした: {0}。ソース追加後の解決に失敗しました。",
  skillNotFoundAfterAddSource:
    'ソース追加後にスキル "{0}" が見つかりませんでした。手動でインストールしてください。',
  githubUrlNotDetermined: "{0} の GitHub URL を特定できませんでした",
  addToFavorites: "お気に入りに追加",
  removeFromFavorites: "お気に入りから削除",
  favorites: "お気に入り",
  noFavorites: "お気に入りはありません",
  openOnGitHub: "GitHub で開く",
  popularSkill: "人気スキル",
  orgManagedSkill: "組織管理",
  starsCount: "{0} スター",
  addSourceFromSearch: "このリポジトリをソースに追加",
  selectCategory: "カテゴリを選択",
  allCategories: "すべてのカテゴリ",
  recentlyInstalled: "最近インストールしたリソース",
  noRecentSkills: "最近インストールしたリソースはありません",
  skillsInCategory: "{0} のリソース ({1}件)",
  localSkillRegistered: "{0} をインストラクションファイルに登録しました",
  localSkillUnregistered: "{0} のインストラクションファイル登録を解除しました",
  localSkillRegistrationDelegated:
    "インストラクションファイルは Agent Skills Ninja が管理しているため、「{0}」についてはここでは書き込んでいません。",
  localSkillRegistrationDisabled:
    "インストラクションファイル同期が無効なため、「{0}」は書き込んでいません。",
  localSkillRegistrationExcluded:
    "設定 includeLocalResources が無効なため、ローカル リソース「{0}」はインストラクションファイルに載りません。何も書き込んでいません。",
  localSkillRegistrationAutomatic:
    "ローカル リソースは自動で載るため、「{0}」だけを外すことはできません。外すには設定 includeLocalResources を無効にしてください。",
  localSkillNotListed:
    "「{0}」はインストラクションファイルに載っていないため、何も変更していません。",
  localSkillAlreadyRegistered: "{0} は既に登録されています",
  createSkillPrompt: "スキル名を入力してください",
  createSkillPlaceholder: "my-awesome-skill",
  skillCreated: "{0} を作成しました",
  noLocalSkills: "ローカルリソースが見つかりません",
  emptyResourceEntries:
    'リソース項目はまだありません。"{0}" を使って workspace または global のリソースをインストールしてください。',
  emptySkillEntries:
    'スキルはまだありません。"{0}" を使ってワークスペーススキルをインストールしてください。agents、prompts、instructions、hooks はそれぞれのネイティブビューに表示されます。',
  noResourcesFound: "リソースが見つかりません",
  installResourcesHint: "「{0}」でインストールしてください",
  instructionFileUpdatedOnSettingChange:
    "設定変更によりリソース出力を更新しました",
  resourceOutputUpdateFailed:
    "リソースの変更は完了しましたが、出力の更新に失敗しました ({0})。Agent Resources Ninja の出力を確認してください。",
  pluginLocationRegisterPrompt:
    'plugin "{0}" のフォルダーのパスを、ユーザー設定 (settings.json) の chat.pluginLocations に追加してよいですか？登録しないと VS Code はこの plugin を読み込みません。',
  pluginLocationRegisterPromptMultiple:
    "インストールした {0} 個の plugin フォルダーのパスを、ユーザー設定 (settings.json) の chat.pluginLocations に追加してよいですか？登録しないと VS Code はこれらの plugin を読み込みません。",
  pluginLocationRegisterAction: "chat.pluginLocations に登録",
  pluginLocationSkipAction: "登録しない",
  pluginLocationRegistered:
    "{0} 個の plugin フォルダーのパスをユーザー設定の chat.pluginLocations に追加しました",
  pluginLocationOpenSettingAction: "chat.pluginLocations を開く",
  pluginLocationRegisterFailed:
    "chat.pluginLocations の更新に失敗しました: {0}",
  pluginLocationUnsupportedVersion:
    "plugin フォルダーを登録できませんでした: この VS Code ({0}) には chat.pluginLocations 設定がありません。VS Code 1.116 以降へ更新するまで、この plugin は読み込まれません。",
  pluginsDisabledNote:
    "chat.plugins.enabled が false のため、有効化するまで plugin は読み込まれません。",
  invocationFilterAll: "すべて表示",
  viewOptionsTitle: "絞り込みと並べ替え",
  viewOptionsPlaceholder: "選ぶとすぐ反映されます（Esc で閉じる）",
  viewOptionsFilterHeading: "呼び出しモードで絞り込み（スキルのみ）",
  viewOptionsSortHeading: "並べ替え",
  viewOptionsSelected: "選択中",
  sortDefaultLocal: "既定の順序",
  sortDefaultBrowse: "既定（インデックス順）",
  sortName: "名前順",
  sortStars: "スター数の多い順",
  sortInvocation: "呼び出しモード順",
  sortInvocationDetail: "手動専用 → モデル専用 → 自動",
  viewOptionsFilterPart: "絞り込み: {0}",
  viewOptionsSortPart: "並べ替え: {0}",
  viewOptionsActiveMessage: "{0}（タイトルのアイコンで変更）",
  referenceScopeUnsupported:
    "参照メモ「{0}」はグローバル リソース（{1}）にだけインストールできます。ワークスペースやカスタム フォルダーには対応していないため、何もインストールしていません。",
  referenceInstallConflict:
    "参照メモ「{0}」の保存先 {1} にはファイルが既にあります。上書きしないため、何もインストールしていません。インストール済みの項目は再インストール操作から確認してください。",
  legacyPluginFileKept:
    "以前の名前でインストールされた {0} は、編集されていないと確認できないため残しました。必要な内容を移してから削除してください。",
  referenceInstallIncomplete:
    "参照メモ「{0}」の管理情報を保存できませんでした。ファイル {1} は残っています。内容と管理情報を確認してください。",
  reinstallDestinationMismatch:
    "「{0}」の再インストール先 {2} は、元の場所 {1} の外です。元のファイルを削除してから別の場所へ書くことを避けるため、何も変更していません。インストールし直す場合は、Browse から保存先を選んでください。",
  skillOperationInProgress:
    "「{0}」は別のインストールまたは更新の処理中です。完了してからやり直してください。何も変更していません。",
  skillRecoveryPending:
    "「{0}」は前回の更新が中断され、保管されたコピーの確認が終わっていません。コマンド「中断した更新を確認」で復旧記録を解除するまで、このスキルにはインストールしません。何も変更していません。",
  singleReinstallBlockedKind:
    "「{0}」（{1}）は、現在のコピーを残したまま安全に置き換える方法がまだないため、1 件の再インストールでは何も変更していません。まとめて再インストールはごみ箱へ移してから入れ直します。個別に入れ直す場合は、削除してからインストールしてください。",
  singleReinstallRemote:
    "リモート接続中のワークスペースでは、スキルを 1 件ずつ安全に入れ替えられないため、「{0}」は何も変更していません。ローカルで開き直して実行してください。",
  singleReinstallAlreadyCurrent:
    "「{0}」は配布元と同じ内容です。変更はありません。",
  singleReinstallBaselineUnavailable:
    "「{0}」の配布元の版を確認できないため、何も変更していません。インデックスを更新してから再度お試しください。",
  singleReinstallFileConfirm:
    "「{0}」を再インストールしますか？\n{1}\n配布元の内容を取得・検証してから上書きします。失敗した場合は元のファイルとメタデータに戻します。保存済みの変更は上書きされます。",
  singleReinstallFileRestored:
    "「{0}」の再インストールに失敗したため、元のファイルとメタデータに戻しました。",
  singleReinstallFileRestoreFailed:
    "「{0}」の再インストールに失敗し、元に戻すことも確認できませんでした。元の内容は {1} に保存してあります。",
  singleReinstallFileChanged:
    "「{0}」は確認の後に変更されたため、何も変更していません。",
  singleReinstallFileUnreadable:
    "「{0}」の現在のファイルを安全に読めないため（リンク、大きすぎる、または読み取り不可）、何も変更していません。",
  singleReinstallFileDirty:
    "「{0}」に未保存の編集があります。保存するか閉じてから再度お試しください。何も変更していません。",
  legacyProfileDefaultReselect:
    "既定のインストール先が旧 VS Code ユーザープロファイル（{0}）ですが、新規インストール先の候補から外れています。別の場所へは書き込んでいません。保存先を選び直すか、設定 resourceNinja.legacyUserProfileInstallTarget で旧候補を戻してください。",
  legacyProfileChooseAction: "保存先を選ぶ",
  legacyProfileOpenSettingAction: "設定を開く",
  harnessRuleDeferred:
    "「{0}」は Claude Code のルールに同じ意味で変換できないため、何もインストールしていません（{1}）。常時読み込むルールとして入れたい場合は、確認で選んでください。",
  harnessAlwaysOnAction: "常時読込のルールとして入れる",
  harnessInstallAction: "インストールする",
  harnessLinkBlockedOverride:
    "AGENTS.override.md があるため、{0} は変更していません。次の案内を {1} に手で追記してください。",
  harnessLinkBlockedMarkers:
    "{0} の管理マーカーが壊れているため、AGENTS.md は変更していません。マーカーを確認してください。",
  harnessReasonNoApplyTo: "applyTo がありません",
  harnessReasonUnsupported: "applyTo を同じ意味に変換できません: {0}",
  harnessReasonInvalid: "フロントマターを読み取れません",
} as const;

type MessageKey = keyof typeof jaMessages;
type MessageDictionary = Readonly<Record<MessageKey, string>>;

// 英語メッセージ（デフォルト）
const enMessages: MessageDictionary = {
  noWorkspace: "Please open a workspace",
  installSuccess: "{0} installed successfully",
  installFailed: "Installation failed: {0}",
  installing: "Installing {0}...",
  installTargetPlaceholder: "Select where to install {0}",
  installTargetWorkspaceLabel: "Workspace",
  installTargetWorkspaceDescription: "This workspace: {0}",
  installTargetUserProfileLabel: "User Profile",
  installTargetUserProfileDescription: "Default user location: {0}",
  installTargetCopilotHomeLabel: "Global Resource Home",
  installTargetCopilotHomeDescription: "Shared resource root: {0}",
  installTargetCustomLabel: "Custom",
  installTargetCustomDescription: "Choose a destination folder",
  installTargetOpenLabel: "Use as install target",
  uninstallSuccess: "{0} uninstalled successfully",
  uninstallFailed: "Uninstall failed: {0}",
  skillWriteBusy:
    "This skill is being changed by another operation. Try again when it finishes.",
  sharedRecoveryPending:
    "An interrupted skill update is pending ({0}). Backup: {1}. Restore anything you need from it, delete the backup, then try again. Release an Agent Resources Ninja record with the command \"Review Interrupted Updates\".",
  recoveryProcedure:
    'Restore anything you need into the skill folder, delete the retained copy (the backup folder), then run "Review Interrupted Updates" again and select this row to release the record.',
  recoveryReviewTitle: "Interrupted updates (recovery records)",
  recoveryReviewPlaceholder:
    "A row with a retained copy opens it; a row without one can be released",
  recoveryRowState: "Retained copy: {0} · Skill folder: {1}",
  recoveryPresent: "present",
  recoveryAbsent: "missing",
  recoveryReleaseAction: "Release Record",
  recoveryReleaseConfirmPresent:
    'No retained copy remains for "{0}". Check the skill folder before releasing. Only the recovery record is removed; no files are changed.',
  recoveryReleaseConfirmMissing:
    'Neither a retained copy nor the skill folder exists for "{0}". Only the recovery record is removed; install the skill again if you need it.',
  recoveryReleased: 'Released the recovery record for "{0}"',
  recoveryBackupRetained:
    "A retained copy still exists, so nothing was released. Check the copy first.",
  recoveryRecordChanged:
    "The recovery record changed after it was listed, so nothing was released. Review it again.",
  recoveryReleaseFailed: "The recovery record could not be released: {0}",
  recoveryNone: "There are no recovery records for interrupted updates.",
  recoveryRemote:
    "Recovery records cannot be reviewed in a remote workspace.",
  recoveryInspectionIncomplete:
    "Recovery record inspection was incomplete. No files were changed; inspect the storage locations and output log.",
  recoveryRestored:
    'Restored "{0}" to how it was before an interrupted update.',
  recoveryFound:
    "{0} interrupted skill update recovery record(s) were found. Another window may still be updating. No files were changed.",
  recoveryReviewAction: "Review Interrupted Updates",
  selectSkillToUninstall: "Select skill to uninstall",
  searchPlaceholder: "Enter resource name or keyword...",
  searchCommandTitle: "Search Resources",
  commandPaletteSearchTitle: "Agent Resources Ninja: Search Resources",
  installConfirm: 'Install "{0}"?',
  noInstalledSkills: "No installed skills found",
  installedSkillsPlaceholder: "Installed Skills",
  skillNotFound: "SKILL.md not found: {0}",
  invalidSkillInfo: "Invalid resource information",
  updatingIndex: "Updating resource index...",
  updatingSource: "Updating {0}...",
  indexUpdated: "Index updated ({0} → {1} resources, {2})",
  updateFailed: "Update failed: {0}",
  staleSourceIndexUpdating: "Updating stale source indexes...",
  staleSourceIndexUpdated: "Updated source indexes ({0}/{1} sources)",
  staleSourceIndexPartialFailed:
    "Source index update result: {0}/{2} updated, {1} failed, {5} not attempted. Failed: {3}. Reason: {4}",
  sourceIndexResourcesUpdatedProgress: "Updated {0} resource(s)",
  sourceIndexUpdated: "Updated {0}: {1} → {2} resource(s) ({3})",
  sourceIndexSourceUnavailable:
    "Source {0} cannot be updated automatically: {1} This cause is not shown again, and the source is checked again automatically later.",
  sourceIndexFailureEmptyScan:
    "Scanning returned no resources (the repository layout may have changed or it may no longer be published).",
  sourceIndexFailureIdentityChanged:
    "The same URL now points to a different GitHub repository (the repository may have been replaced).",
  sourceIndexSourceSkipped:
    "{0} was excluded from automatic updates. A successful manual update restores it.",
  actionOpenSourceUrl: "Open URL",
  sourceAutoUpdateOffLabel: "auto-update off",
  sourceAutoUpdateOffHint:
    "This source is excluded from automatic updates. A successful manual Update Index restores it.",
  actionShowFolder: "Show Folder",
  actionShowGitignoreLock: "Show Lock File",
  actionSkipSource: "Stop Updating",
  githubRateLimitReason: "GitHub API rate limit exceeded",
  githubRateLimitResetAt: "retry after {0}",
  githubSsoRequiredReason: "GitHub organization SSO authorization is required",
  githubClassicPatForbiddenReason:
    "GitHub organization policy rejected the classic PAT",
  githubAuthRequiredReason:
    "GitHub authentication or repository permission is required",
  githubAuthHelp: "{0}\n\nActive credential source: {1}\n{2}",
  githubAuthActiveGhCliAccount: "Active gh CLI account: {0}",
  githubAuthSelectGhCliAccount: "Select a gh CLI account to switch to",
  githubAuthSwitchConfirm: "Switch the active gh CLI account to {0}?",
  githubAuthRecoveryFailed:
    "GitHub authentication could not be recovered. The original operation was not retried.",
  githubAuthSourceSecret: "VS Code SecretStorage",
  githubAuthSourceEnv: "GH_TOKEN / GITHUB_TOKEN environment variables",
  githubAuthSourceGhCli: "gh CLI",
  githubAuthSourceConfig: "legacy resourceNinja.githubToken setting",
  githubAuthSourceNone: "none detected",
  githubAuthGuidanceSecret:
    "Clear the stored token if it is stale. You can then authenticate again with gh CLI or an environment variable.",
  githubAuthGuidanceEnv:
    "GH_TOKEN takes precedence over GITHUB_TOKEN, and both override gh CLI. Update or unset the environment variable, then reload VS Code.",
  githubAuthGuidanceGhCli:
    "Run gh auth login in the terminal to refresh authentication. If the organization requires SSO, also authorize the token for SSO.",
  githubAuthGuidanceConfig:
    "Clear the stale legacy token or empty the GitHub Token setting.",
  githubAuthGuidanceNone:
    "Authenticate with gh CLI, or save a fine-grained PAT with access to the private repository in the GitHub Token setting.",
  githubAuthStatusAuthenticated:
    "GitHub authentication is working (source: {0}).",
  sharedStoreSyncPaused:
    "Syncing to the shared store is paused because a shared file read or write could not complete safely ({0}). Existing files were left untouched so another tool's data is not destroyed, and your local resources keep working.",
  actionShowDetails: "Show Details",
  actionShowCoexistenceStatus: "Show Coexistence Status",
  actionConfigureGitHubAuth: "Configure GitHub Authentication",
  actionOpenGitHubTokenPage: "Open GitHub Token Settings",
  actionOpenSsoSession: "Open Organization SSO Authorization",
  actionSwitchGhCliAccount: "Switch to Another gh CLI Account",
  actionSwitchGhCliAccountConfirm: "Switch to This Account",
  actionInstallGhCli: "Install GitHub CLI",
  actionClearStoredGitHubToken: "Clear Stored and Configured GitHub Token",
  updating: "Updating {0}...",
  updateSourceSelectRequired:
    "Please select a source to update from the Remote Resources view.",
  sourceIdNotFound: "Source ID not found.",
  copiedToClipboard: "Copied to clipboard",
  copiedToClipboardWithValue: "Copied: {0}",
  resourceUrlUnavailable: "Could not determine a GitHub URL for this item.",
  resourceTerminalUnavailable:
    "Could not determine a folder to open for this item.",
  enterRepoUrl: "Enter GitHub repository URL",
  repoUrlPlaceholder: "https://github.com/owner/repo",
  invalidRepoUrl: "Please enter a valid GitHub repository URL",
  scanningRepo: "Scanning repository for resources...",
  sourceAdded: "Source added ({0} resources found)",
  addSourceFailed: "Failed to add source: {0}",
  noSkillsInRepo: "No resources found in this repository",
  selectSourceToRemove: "Select source to remove",
  confirmRemoveSource:
    'Remove "{0}"? All resources from this source will be removed from the index. Installed files will not be deleted.',
  actionRemove: "Remove",
  sourceRemoved: "Source removed ({0} resources)",
  removeSourceFailed: "Failed to remove source: {0}",
  webSearchPrompt: "Search resources on GitHub",
  webSearchPlaceholder: "keyword... or username keyword...",
  searchingGitHub: "Searching GitHub...",
  noSearchResults: 'No resources found for "{0}"',
  searchResultsCount: "{0} resources found",
  searchFailed: "Search failed: {0}",
  actionInstall: "Install",
  actionCancel: "Cancel",
  actionDontAskAgain: "Don't ask again",
  actionAddSourceRepo: "Add this repository as source",
  actionOpenGitHub: "Open on GitHub",
  authRequired: "Check GitHub authentication or repository access.",
  privateRepositoryAccessFailed:
    "{0}/{1} was not found or you don't have access.",
  ssoRateLimitFailed:
    "Couldn't update {0}. This does not mean the repository is gone. {1} rejected your credential (SSO not authorized), and the anonymous limit (60/hour) is used up.",
  ssoRateLimitRetryAt: "It retries after {0}.",
  ssoRateLimitUpdateManually: "Update manually.",
  ssoSessionSteps:
    "Sign in on the SSO page, run {0} in a terminal, then choose Retry now.",
  ssoDialogSteps:
    "Sign in on the SSO page, run {0} in a terminal, then try again.",
  actionCopyCommand: "Copy command",
  actionAuthorizeSso: "Authorize SSO",
  actionRetryNow: "Retry now",
  actionShowFailureDetails: "Show details",
  rateLimitResumeFailed:
    "Resuming after the rate limit failed for {0} source(s): {1}. Reason: {2}",
  localSkillIndexProtected:
    "The local index ({0}) is unreadable or invalid, so it was not overwritten. Fix or delete it, then try again.",
  skillDownloadNotFoundNoAuth:
    'Skill "{0}" was not found. Private repositories require GitHub authentication. Configure authentication or update the resource index.',
  skillDownloadNotFoundWithAuth:
    'Skill "{0}" was not found. The index path may be outdated, or GitHub authentication may not have Contents: read access to the repository.',
  actionUpdateIndex: "Update Index",
  actionReportBug: "Report Bug",
  openSettings: "Open Settings",
  resetSettingsTitle: "Reset Settings",
  resetSettingsPrompt: "Select items to reset",
  resetCache: "Clear Cache",
  resetAllSettings: "Reset All Settings",
  resetAllIncludingToken: "Reset All Settings (including token)",
  resetConfirmSettings:
    "Reset the Resource Ninja cache and all settings except the token. This cannot be undone. Continue?",
  resetConfirmAll:
    "Reset the Resource Ninja cache, all settings, and the GitHub token. This cannot be undone. Continue?",
  resetConfirmAction: "Reset",
  resetComplete: "Reset complete. Please restart VS Code.",
  githubTokenCleared:
    "Removed the GitHub token from SecretStorage and the legacy setting. Environment variables and gh CLI authentication were not changed.",
  githubTokenNotStored:
    "No GitHub token is stored in SecretStorage or the legacy setting. Environment variables and gh CLI authentication were not changed.",
  githubTokenClearFailed:
    "Could not completely remove the stored and configured GitHub token. Check your settings and try again.",
  ghCliTimedOut:
    "The gh CLI did not respond within 60 seconds, so no GitHub credential could be read. Calls made without one hit the rate limit (60 per hour) quickly. Try again later with 'Show GitHub Authentication Status', or set the GH_TOKEN environment variable.",
  githubTokenLegacyPlaintextFound:
    "The GitHub token was migrated to SecretStorage. A plaintext copy is still in settings.json.",
  githubTokenLegacyPlaintextOnly:
    "A plaintext GitHub token is stored in settings.json. It was not migrated to SecretStorage, so copy the value before removing it.",
  githubTokenRemoveLegacyPlaintext: "Remove plaintext copy",
  githubTokenLegacyPlaintextRemoved:
    "Removed the plaintext GitHub token from settings.json.",
  githubTokenLegacyPlaintextRemoveFailed:
    "Could not remove the plaintext copy. Please delete resourceNinja.githubToken from settings.json manually.",
  authWithGhCli: "Run gh auth login in Terminal",
  installedFolder: "Installed",
  rateLimitExceeded:
    "GitHub API rate limit exceeded. Please authenticate with a GitHub token.",
  repoNotFound: "Repository not found: {0}",
  githubApiError: "GitHub API error: {0}",
  actionPreview: "Preview",
  actionNewSearch: "New Search",
  actionBack: "Back",
  previewTitle: "Resource Preview",
  loading: "Loading...",
  addSourceButtonLabel: "Add Source",
  githubButtonLabel: "GitHub",
  sourceLabel: "Source",
  categoriesLabel: "Categories",
  noneLabel: "None",
  starsLabel: "Stars",
  organizationLabel: "Organization",
  standaloneWarningTitle: "Warning:",
  standaloneWarningBody: "This skill requires other skills to work properly.",
  requiresLabel: "Requires:",
  bundleLabel: "Bundle:",
  bundleInstallRecommended: "(Install full bundle recommended)",
  previewFailed: "Preview failed: {0}",
  sourceNotFoundInPreview:
    "Source not found: {0}. Please add the source manually.",
  sourceResolutionFailedInPreview:
    "Unable to resolve source ID after adding source: {0}",
  skillNotFoundAfterAddSource:
    'Skill "{0}" not found after adding source. Please try installing manually.',
  githubUrlNotDetermined: "GitHub URL could not be determined for {0}",
  addToFavorites: "Add to Favorites",
  removeFromFavorites: "Remove from Favorites",
  favorites: "Favorites",
  noFavorites: "No favorites yet",
  openOnGitHub: "Open on GitHub",
  popularSkill: "Popular",
  orgManagedSkill: "Organization",
  starsCount: "{0} stars",
  addSourceFromSearch: "Add this repository to sources",
  selectCategory: "Select Category",
  allCategories: "All Categories",
  recentlyInstalled: "Recently Installed Resources",
  noRecentSkills: "No recently installed resources",
  skillsInCategory: "{0} resources ({1})",
  localSkillRegistered: "{0} registered in the instruction file",
  localSkillUnregistered: "{0} removed from the instruction file",
  localSkillRegistrationDelegated:
    'Agent Skills Ninja manages the instruction file, so nothing was written for "{0}" here.',
  localSkillRegistrationDisabled:
    'Instruction file sync is disabled, so nothing was written for "{0}".',
  localSkillRegistrationExcluded:
    'includeLocalResources is off, so the local resource "{0}" is not listed in the instruction file. Nothing was written.',
  localSkillRegistrationAutomatic:
    'Local resources are listed automatically, so "{0}" cannot be removed on its own. Turn off includeLocalResources to remove local resources.',
  localSkillNotListed:
    '"{0}" is not listed in the instruction file, so nothing was changed.',
  localSkillAlreadyRegistered: "{0} is already registered",
  createSkillPrompt: "Enter skill name",
  createSkillPlaceholder: "my-awesome-skill",
  skillCreated: "{0} created",
  noLocalSkills: "No local resources found",
  emptyResourceEntries:
    'No resource entries listed yet. Use "{0}" to install workspace or global resources.',
  emptySkillEntries:
    'No skill entries listed yet. Use "{0}" to install workspace skills. Agents, prompts, instructions, and hooks stay in their native resource views.',
  noResourcesFound: "No resources found",
  installResourcesHint: "Use '{0}' to install resources",
  instructionFileUpdatedOnSettingChange:
    "Resource output updated due to setting change",
  resourceOutputUpdateFailed:
    "The resource change completed, but resource output update failed ({0}). Check the Agent Resources Ninja output channel.",
  pluginLocationRegisterPrompt:
    'Add the folder path of plugin "{0}" to chat.pluginLocations in your user settings (settings.json)? VS Code does not load the plugin until it is registered.',
  pluginLocationRegisterPromptMultiple:
    "Add the folder paths of {0} installed plugins to chat.pluginLocations in your user settings (settings.json)? VS Code does not load these plugins until they are registered.",
  pluginLocationRegisterAction: "Register in chat.pluginLocations",
  pluginLocationSkipAction: "Skip",
  pluginLocationRegistered:
    "Added {0} plugin folder paths to chat.pluginLocations in your user settings",
  pluginLocationOpenSettingAction: "Open chat.pluginLocations",
  pluginLocationRegisterFailed: "Failed to update chat.pluginLocations: {0}",
  pluginLocationUnsupportedVersion:
    "Could not register the plugin folder: this VS Code ({0}) has no chat.pluginLocations setting. The plugin will not load until you update to VS Code 1.116 or newer.",
  pluginsDisabledNote:
    "chat.plugins.enabled is false, so the plugin will not load until it is enabled.",
  invocationFilterAll: "Show all",
  viewOptionsTitle: "Filter and Sort",
  viewOptionsPlaceholder: "Changes apply immediately (Esc to close)",
  viewOptionsFilterHeading: "Filter by invocation mode (skills only)",
  viewOptionsSortHeading: "Sort",
  viewOptionsSelected: "Selected",
  sortDefaultLocal: "Default order",
  sortDefaultBrowse: "Default (index order)",
  sortName: "Name",
  sortStars: "Most stars",
  sortInvocation: "Invocation mode",
  sortInvocationDetail: "Manual only → Model only → Auto",
  viewOptionsFilterPart: "Filter: {0}",
  viewOptionsSortPart: "Sort: {0}",
  viewOptionsActiveMessage: "{0} (change it with the icon in the view title)",
  referenceScopeUnsupported:
    'Reference note "{0}" can only be installed to the Global Resource Home ({1}). Workspace and custom folders are not supported, so nothing was installed.',
  referenceInstallConflict:
    'The destination {1} for reference note "{0}" already holds a file. It was not overwritten and nothing was installed. Use the reinstall action to review an installed item.',
  legacyPluginFileKept:
    "Kept {0}, installed under its earlier name, because it could not be confirmed unedited. Move anything you need, then delete it.",
  referenceInstallIncomplete:
    'Metadata for reference note "{0}" could not be saved. The file at {1} remains; review it and its metadata.',
  reinstallDestinationMismatch:
    'The reinstall destination {2} for "{0}" is outside its current folder {1}. To avoid deleting the file and writing it somewhere else, nothing was changed. To install it again, choose a destination from Browse.',
  skillOperationInProgress:
    'Another install or update is working on "{0}". Try again after it finishes. Nothing was changed.',
  skillRecoveryPending:
    'An earlier update of "{0}" was interrupted and its retained copy has not been reviewed. Nothing is installed over it until you release the record with "Review Interrupted Updates". Nothing was changed.',
  singleReinstallBlockedKind:
    'Nothing was changed: "{0}" ({1}) has no safe way yet to replace the current copy while keeping it, so a single reinstall is not available. Reinstall All moves current copies to the trash first. To reinstall one item, uninstall it and install it again.',
  singleReinstallRemote:
    'Nothing was changed: "{0}" cannot be replaced safely in a remote workspace. Open it locally and try again.',
  singleReinstallAlreadyCurrent:
    '"{0}" already matches upstream. Nothing changed.',
  singleReinstallBaselineUnavailable:
    'Nothing was changed: the upstream version of "{0}" could not be determined. Update the index and try again.',
  singleReinstallFileConfirm:
    'Reinstall "{0}"?\n{1}\nUpstream is downloaded and verified before the file is overwritten. If that fails, the original file and its metadata are put back. Saved changes will be overwritten.',
  singleReinstallFileRestored:
    'Reinstalling "{0}" failed, so the original file and its metadata were put back.',
  singleReinstallFileRestoreFailed:
    'Reinstalling "{0}" failed and the original could not be verified as restored. A copy of the original is kept at {1}.',
  singleReinstallFileChanged:
    'Nothing was changed: "{0}" changed after it was checked.',
  singleReinstallFileUnreadable:
    'Nothing was changed: the current file for "{0}" cannot be read safely (linked, too large or unreadable).',
  singleReinstallFileDirty:
    '"{0}" has unsaved edits. Save or close it and try again. Nothing was changed.',
  legacyProfileDefaultReselect:
    "The default install target is the legacy VS Code User Profile ({0}), which is no longer offered for new installs. Nothing was written elsewhere. Choose a destination again, or turn the old option back on with resourceNinja.legacyUserProfileInstallTarget.",
  legacyProfileChooseAction: "Choose destination",
  legacyProfileOpenSettingAction: "Open setting",
  harnessRuleDeferred:
    'Nothing was installed: "{0}" cannot be converted to a Claude Code rule with the same meaning ({1}). Choose the always-loaded option in the confirmation if you want it that way.',
  harnessAlwaysOnAction: "Install as always-loaded rule",
  harnessInstallAction: "Install",
  harnessLinkBlockedOverride:
    "AGENTS.override.md exists, so {0} was not changed. Add the following guidance to {1} yourself.",
  harnessLinkBlockedMarkers:
    "The managed markers in {0} are damaged, so AGENTS.md was not changed. Check the markers.",
  harnessReasonNoApplyTo: "no applyTo",
  harnessReasonUnsupported: "applyTo cannot be converted with the same meaning: {0}",
  harnessReasonInvalid: "the front matter cannot be read",
};

/**
 * 現在の言語設定を取得
 */
function getCurrentLanguage(): string {
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const langSetting = config.get<string>("language", "auto");

  if (langSetting === "auto") {
    return vscode.env.language;
  }
  return langSetting;
}

/**
 * 現在の言語が日本語かどうかを判定
 */
export function isJapanese(): boolean {
  return getCurrentLanguage().startsWith("ja");
}

// 現在の言語に応じたメッセージを取得
function getMessages(): MessageDictionary {
  if (isJapanese()) {
    return jaMessages;
  }
  return enMessages;
}

// フォーマット関数
function format(template: string, ...args: (string | number)[]): string {
  return template.replace(/\{(\d+)\}/g, (_, index) => {
    const i = parseInt(index, 10);
    return args[i] !== undefined ? String(args[i]) : `{${index}}`;
  });
}

// ローカライズ関数
function localize(key: MessageKey, ...args: (string | number)[]): string {
  const messages = getMessages();
  const template = messages[key];
  return format(template, ...args);
}

// メッセージキー定義
export const messages = {
  // 一般
  noWorkspace: () => localize("noWorkspace"),

  // インストール関連
  installSuccess: (name: string) => localize("installSuccess", name),
  installFailed: (error: string) => localize("installFailed", error),
  installing: (name: string) => localize("installing", name),
  installTargetPlaceholder: (name: string) =>
    localize("installTargetPlaceholder", name),
  installTargetWorkspaceLabel: () => localize("installTargetWorkspaceLabel"),
  installTargetWorkspaceDescription: (pathValue: string) =>
    localize("installTargetWorkspaceDescription", pathValue),
  installTargetUserProfileLabel: () =>
    localize("installTargetUserProfileLabel"),
  installTargetUserProfileDescription: (pathValue: string) =>
    localize("installTargetUserProfileDescription", pathValue),
  installTargetCopilotHomeLabel: () =>
    localize("installTargetCopilotHomeLabel"),
  installTargetCopilotHomeDescription: (pathValue: string) =>
    localize("installTargetCopilotHomeDescription", pathValue),
  installTargetCustomLabel: () => localize("installTargetCustomLabel"),
  installTargetCustomDescription: () =>
    localize("installTargetCustomDescription"),
  installTargetOpenLabel: () => localize("installTargetOpenLabel"),

  // アンインストール関連
  uninstallSuccess: (name: string) => localize("uninstallSuccess", name),
  uninstallFailed: (error: string) => localize("uninstallFailed", error),
  skillWriteBusy: () => localize("skillWriteBusy"),
  sharedRecoveryPending: (extension: string, backup: string) =>
    localize("sharedRecoveryPending", extension, backup),
  recoveryProcedure: () => localize("recoveryProcedure"),
  recoveryReviewTitle: () => localize("recoveryReviewTitle"),
  recoveryReviewPlaceholder: () => localize("recoveryReviewPlaceholder"),
  recoveryRowState: (hasBackup: boolean, hasTarget: boolean) =>
    localize(
      "recoveryRowState",
      localize(hasBackup ? "recoveryPresent" : "recoveryAbsent"),
      localize(hasTarget ? "recoveryPresent" : "recoveryAbsent"),
    ),
  recoveryReleaseAction: () => localize("recoveryReleaseAction"),
  recoveryReleaseConfirm: (name: string, hasTarget: boolean) =>
    localize(
      hasTarget ? "recoveryReleaseConfirmPresent" : "recoveryReleaseConfirmMissing",
      name,
    ),
  recoveryReleased: (name: string) => localize("recoveryReleased", name),
  recoveryReleaseRefused: (result: "backup-retained" | "record-changed") =>
    localize(
      result === "backup-retained" ? "recoveryBackupRetained" : "recoveryRecordChanged",
    ),
  recoveryReleaseFailed: (reason: string) =>
    localize("recoveryReleaseFailed", reason),
  recoveryNone: () => localize("recoveryNone"),
  recoveryReviewRemote: () => localize("recoveryRemote"),
  recoveryInspectionIncomplete: () => localize("recoveryInspectionIncomplete"),
  recoveryRestored: (names: string) => localize("recoveryRestored", names),
  recoveryFound: (count: number) => localize("recoveryFound", count),
  recoveryReviewAction: () => localize("recoveryReviewAction"),
  selectSkillToUninstall: () => localize("selectSkillToUninstall"),

  // 検索関連
  searchPlaceholder: () => localize("searchPlaceholder"),
  searchCommandTitle: () => localize("searchCommandTitle"),
  commandPaletteSearchTitle: () => localize("commandPaletteSearchTitle"),
  installConfirm: (name: string) => localize("installConfirm", name),
  noInstalledSkills: () => localize("noInstalledSkills"),
  installedSkillsPlaceholder: () => localize("installedSkillsPlaceholder"),
  skillNotFound: (name: string) => localize("skillNotFound", name),
  invalidSkillInfo: () => localize("invalidSkillInfo"),

  // インデックス更新
  updatingIndex: () => localize("updatingIndex"),
  updatingSource: (name: string) => localize("updatingSource", name),
  indexUpdated: (oldCount: number, newCount: number, diff: string) =>
    localize("indexUpdated", oldCount, newCount, diff),
  updateFailed: (error: string) => localize("updateFailed", error),
  staleSourceIndexUpdating: () => localize("staleSourceIndexUpdating"),
  staleSourceIndexUpdated: (updated: number, total: number) =>
    localize("staleSourceIndexUpdated", updated, total),
  staleSourceIndexPartialFailed: (
    updated: number,
    failed: number,
    total: number,
    failedSources: string,
    reason: string,
    skipped: number,
  ) =>
    localize(
      "staleSourceIndexPartialFailed",
      updated,
      failed,
      total,
      failedSources,
      reason,
      skipped,
    ),
  sourceIndexResourcesUpdatedProgress: (count: number) =>
    localize("sourceIndexResourcesUpdatedProgress", count),
  sourceIndexUpdated: (
    name: string,
    oldCount: number,
    newCount: number,
    diff: string,
  ) => localize("sourceIndexUpdated", name, oldCount, newCount, diff),
  sourceIndexSourceUnavailable: (name: string, cause: string) =>
    localize("sourceIndexSourceUnavailable", name, cause),
  sourceIndexFailureEmptyScan: () => localize("sourceIndexFailureEmptyScan"),
  sourceIndexFailureIdentityChanged: () =>
    localize("sourceIndexFailureIdentityChanged"),
  sourceIndexSourceSkipped: (name: string) =>
    localize("sourceIndexSourceSkipped", name),
  actionOpenSourceUrl: () => localize("actionOpenSourceUrl"),
  sourceAutoUpdateOffLabel: () => localize("sourceAutoUpdateOffLabel"),
  sourceAutoUpdateOffHint: () => localize("sourceAutoUpdateOffHint"),
  actionShowFolder: () => localize("actionShowFolder"),
  actionShowGitignoreLock: () => localize("actionShowGitignoreLock"),
  actionSkipSource: () => localize("actionSkipSource"),
  githubRateLimitReason: () => localize("githubRateLimitReason"),
  githubRateLimitResetAt: (resetAt: string) =>
    localize("githubRateLimitResetAt", resetAt),
  githubSsoRequiredReason: () => localize("githubSsoRequiredReason"),
  githubClassicPatForbiddenReason: () =>
    localize("githubClassicPatForbiddenReason"),
  githubAuthRequiredReason: () => localize("githubAuthRequiredReason"),
  githubAuthHelp: (reason: string, source: string, guidance: string) =>
    localize("githubAuthHelp", reason, source, guidance),
  githubAuthActiveGhCliAccount: (account: string) =>
    localize("githubAuthActiveGhCliAccount", account),
  githubAuthSelectGhCliAccount: () => localize("githubAuthSelectGhCliAccount"),
  githubAuthSwitchConfirm: (account: string) =>
    localize("githubAuthSwitchConfirm", account),
  githubAuthRecoveryFailed: () => localize("githubAuthRecoveryFailed"),
  githubAuthSourceSecret: () => localize("githubAuthSourceSecret"),
  githubAuthSourceEnv: () => localize("githubAuthSourceEnv"),
  githubAuthSourceGhCli: () => localize("githubAuthSourceGhCli"),
  githubAuthSourceConfig: () => localize("githubAuthSourceConfig"),
  githubAuthSourceNone: () => localize("githubAuthSourceNone"),
  githubAuthGuidanceSecret: () => localize("githubAuthGuidanceSecret"),
  githubAuthGuidanceEnv: () => localize("githubAuthGuidanceEnv"),
  githubAuthGuidanceGhCli: () => localize("githubAuthGuidanceGhCli"),
  githubAuthGuidanceConfig: () => localize("githubAuthGuidanceConfig"),
  githubAuthGuidanceNone: () => localize("githubAuthGuidanceNone"),
  githubAuthStatusAuthenticated: (source: string) =>
    localize("githubAuthStatusAuthenticated", source),
  sharedStoreSyncPaused: (reason: string) =>
    localize("sharedStoreSyncPaused", reason),
  actionShowDetails: () => localize("actionShowDetails"),
  actionShowCoexistenceStatus: () => localize("actionShowCoexistenceStatus"),
  actionConfigureGitHubAuth: () => localize("actionConfigureGitHubAuth"),
  actionOpenGitHubTokenPage: () => localize("actionOpenGitHubTokenPage"),
  actionOpenSsoSession: () => localize("actionOpenSsoSession"),
  actionSwitchGhCliAccount: () => localize("actionSwitchGhCliAccount"),
  actionSwitchGhCliAccountConfirm: () =>
    localize("actionSwitchGhCliAccountConfirm"),
  actionInstallGhCli: () => localize("actionInstallGhCli"),
  actionClearStoredGitHubToken: () => localize("actionClearStoredGitHubToken"),
  updating: (name: string) => localize("updating", name),
  updateSourceSelectRequired: () => localize("updateSourceSelectRequired"),
  sourceIdNotFound: () => localize("sourceIdNotFound"),
  copiedToClipboard: () => localize("copiedToClipboard"),
  copiedToClipboardWithValue: (value: string) =>
    localize("copiedToClipboardWithValue", value),
  resourceUrlUnavailable: () => localize("resourceUrlUnavailable"),
  resourceTerminalUnavailable: () => localize("resourceTerminalUnavailable"),

  // ソース追加
  enterRepoUrl: () => localize("enterRepoUrl"),
  repoUrlPlaceholder: () => localize("repoUrlPlaceholder"),
  invalidRepoUrl: () => localize("invalidRepoUrl"),
  scanningRepo: () => localize("scanningRepo"),
  sourceAdded: (count: number) => localize("sourceAdded", count),
  addSourceFailed: (error: string) => localize("addSourceFailed", error),
  noSkillsInRepo: () => localize("noSkillsInRepo"),

  // ソース削除
  selectSourceToRemove: () => localize("selectSourceToRemove"),
  confirmRemoveSource: (name: string) => localize("confirmRemoveSource", name),
  actionRemove: () => localize("actionRemove"),
  sourceRemoved: (count: number) => localize("sourceRemoved", count),
  removeSourceFailed: (error: string) => localize("removeSourceFailed", error),

  // Web検索
  webSearchPrompt: () => localize("webSearchPrompt"),
  webSearchPlaceholder: () => localize("webSearchPlaceholder"),
  searchingGitHub: () => localize("searchingGitHub"),
  noSearchResults: (query: string) => localize("noSearchResults", query),
  searchResultsCount: (count: number) => localize("searchResultsCount", count),
  searchFailed: (error: string) => localize("searchFailed", error),

  // アクション
  actionInstall: () => localize("actionInstall"),
  actionCancel: () => localize("actionCancel"),
  actionAddSourceRepo: () => localize("actionAddSourceRepo"),
  actionOpenGitHub: () => localize("actionOpenGitHub"),

  // 認証
  authRequired: () => localize("authRequired"),
  privateRepositoryAccessFailed: (owner: string, repo: string) =>
    localize("privateRepositoryAccessFailed", owner, repo),
  ssoRateLimitFailed: (name: string, owner: string) =>
    localize("ssoRateLimitFailed", name, owner),
  ssoRateLimitRetryAt: (time: string) => localize("ssoRateLimitRetryAt", time),
  ssoRateLimitUpdateManually: () => localize("ssoRateLimitUpdateManually"),
  ssoSessionSteps: (command: string) => localize("ssoSessionSteps", command),
  ssoDialogSteps: (command: string) => localize("ssoDialogSteps", command),
  actionCopyCommand: () => localize("actionCopyCommand"),
  actionAuthorizeSso: () => localize("actionAuthorizeSso"),
  actionRetryNow: () => localize("actionRetryNow"),
  actionShowFailureDetails: () => localize("actionShowFailureDetails"),
  rateLimitResumeFailed: (count: number, names: string, reason: string) =>
    localize("rateLimitResumeFailed", count, names, reason),
  localSkillIndexProtected: (indexPath: string) =>
    localize("localSkillIndexProtected", indexPath),
  skillDownloadNotFoundNoAuth: (name: string) =>
    localize("skillDownloadNotFoundNoAuth", name),
  skillDownloadNotFoundWithAuth: (name: string) =>
    localize("skillDownloadNotFoundWithAuth", name),
  actionUpdateIndex: () => localize("actionUpdateIndex"),
  actionReportBug: () => localize("actionReportBug"),
  openSettings: () => localize("openSettings"),
  authWithGhCli: () => localize("authWithGhCli"),
  githubTokenCleared: () => localize("githubTokenCleared"),
  githubTokenNotStored: () => localize("githubTokenNotStored"),
  githubTokenClearFailed: () => localize("githubTokenClearFailed"),
  ghCliTimedOut: () => localize("ghCliTimedOut"),
  githubTokenLegacyPlaintextFound: () =>
    localize("githubTokenLegacyPlaintextFound"),
  githubTokenLegacyPlaintextOnly: () =>
    localize("githubTokenLegacyPlaintextOnly"),
  githubTokenRemoveLegacyPlaintext: () =>
    localize("githubTokenRemoveLegacyPlaintext"),
  githubTokenLegacyPlaintextRemoved: () =>
    localize("githubTokenLegacyPlaintextRemoved"),
  githubTokenLegacyPlaintextRemoveFailed: () =>
    localize("githubTokenLegacyPlaintextRemoveFailed"),
  actionDontAskAgain: () => localize("actionDontAskAgain"),

  // 初期化
  resetSettingsTitle: () => localize("resetSettingsTitle"),
  resetSettingsPrompt: () => localize("resetSettingsPrompt"),
  resetCache: () => localize("resetCache"),
  resetAllSettings: () => localize("resetAllSettings"),
  resetAllIncludingToken: () => localize("resetAllIncludingToken"),
  resetConfirmSettings: () => localize("resetConfirmSettings"),
  resetConfirmAll: () => localize("resetConfirmAll"),
  resetConfirmAction: () => localize("resetConfirmAction"),
  resetComplete: () => localize("resetComplete"),

  // TreeView
  installedFolder: () => localize("installedFolder"),

  // GitHub API エラー
  rateLimitExceeded: () => localize("rateLimitExceeded"),
  repoNotFound: (repo: string) => localize("repoNotFound", repo),
  githubApiError: (status: number) => localize("githubApiError", status),

  // 新機能: プレビュー、お気に入り、検索継続
  actionPreview: () => localize("actionPreview"),
  actionNewSearch: () => localize("actionNewSearch"),
  actionBack: () => localize("actionBack"),
  previewTitle: () => localize("previewTitle"),
  loading: () => localize("loading"),
  addSourceButtonLabel: () => localize("addSourceButtonLabel"),
  githubButtonLabel: () => localize("githubButtonLabel"),
  sourceLabel: () => localize("sourceLabel"),
  categoriesLabel: () => localize("categoriesLabel"),
  noneLabel: () => localize("noneLabel"),
  starsLabel: () => localize("starsLabel"),
  organizationLabel: () => localize("organizationLabel"),
  standaloneWarningTitle: () => localize("standaloneWarningTitle"),
  standaloneWarningBody: () => localize("standaloneWarningBody"),
  requiresLabel: () => localize("requiresLabel"),
  bundleLabel: () => localize("bundleLabel"),
  bundleInstallRecommended: () => localize("bundleInstallRecommended"),
  previewFailed: (error: string) => localize("previewFailed", error),
  sourceNotFoundInPreview: (source: string) =>
    localize("sourceNotFoundInPreview", source),
  sourceResolutionFailedInPreview: (source: string) =>
    localize("sourceResolutionFailedInPreview", source),
  skillNotFoundAfterAddSource: (name: string) =>
    localize("skillNotFoundAfterAddSource", name),
  githubUrlNotDetermined: (name: string) =>
    localize("githubUrlNotDetermined", name),
  addToFavorites: () => localize("addToFavorites"),
  removeFromFavorites: () => localize("removeFromFavorites"),
  favorites: () => localize("favorites"),
  noFavorites: () => localize("noFavorites"),

  // GitHubで開く・ハイライト
  openOnGitHub: () => localize("openOnGitHub"),
  popularSkill: () => localize("popularSkill"),
  orgManagedSkill: () => localize("orgManagedSkill"),
  starsCount: (count: number) => localize("starsCount", count),
  addSourceFromSearch: () => localize("addSourceFromSearch"),

  // カテゴリフィルタ・履歴
  selectCategory: () => localize("selectCategory"),
  allCategories: () => localize("allCategories"),
  recentlyInstalled: () => localize("recentlyInstalled"),
  noRecentSkills: () => localize("noRecentSkills"),
  skillsInCategory: (category: string, count: number) =>
    localize("skillsInCategory", category, count),

  // ローカルスキル
  localSkillRegistered: (name: string) =>
    localize("localSkillRegistered", name),
  localSkillUnregistered: (name: string) =>
    localize("localSkillUnregistered", name),
  localSkillRegistrationDelegated: (name: string) =>
    localize("localSkillRegistrationDelegated", name),
  localSkillRegistrationDisabled: (name: string) =>
    localize("localSkillRegistrationDisabled", name),
  localSkillRegistrationExcluded: (name: string) =>
    localize("localSkillRegistrationExcluded", name),
  localSkillRegistrationAutomatic: (name: string) =>
    localize("localSkillRegistrationAutomatic", name),
  localSkillNotListed: (name: string) => localize("localSkillNotListed", name),
  localSkillAlreadyRegistered: (name: string) =>
    localize("localSkillAlreadyRegistered", name),
  createSkillPrompt: () => localize("createSkillPrompt"),
  createSkillPlaceholder: () => localize("createSkillPlaceholder"),
  skillCreated: (name: string) => localize("skillCreated", name),
  noLocalSkills: () => localize("noLocalSkills"),
  emptyResourceEntries: (commandTitle: string) =>
    localize("emptyResourceEntries", commandTitle),
  emptySkillEntries: (commandTitle: string) =>
    localize("emptySkillEntries", commandTitle),
  noResourcesFound: () => localize("noResourcesFound"),
  installResourcesHint: (commandTitle: string) =>
    localize("installResourcesHint", commandTitle),

  // 設定変更時の自動更新
  instructionFileUpdatedOnSettingChange: () =>
    localize("instructionFileUpdatedOnSettingChange"),
  resourceOutputUpdateFailed: (status: string) =>
    localize("resourceOutputUpdateFailed", status),

  // plugin の chat.pluginLocations 登録
  pluginLocationRegisterPrompt: (name: string) =>
    localize("pluginLocationRegisterPrompt", name),
  pluginLocationRegisterPromptMultiple: (count: number) =>
    localize("pluginLocationRegisterPromptMultiple", count),
  pluginLocationRegisterAction: () => localize("pluginLocationRegisterAction"),
  pluginLocationSkipAction: () => localize("pluginLocationSkipAction"),
  pluginLocationRegistered: (count: number) =>
    localize("pluginLocationRegistered", count),
  pluginLocationOpenSettingAction: () =>
    localize("pluginLocationOpenSettingAction"),
  pluginLocationRegisterFailed: (error: string) =>
    localize("pluginLocationRegisterFailed", error),
  pluginLocationUnsupportedVersion: (version: string) =>
    localize("pluginLocationUnsupportedVersion", version),
  pluginsDisabledNote: () => localize("pluginsDisabledNote"),

  // Installed / User-Global / Browse 共通の絞り込みと並べ替え
  invocationFilterAll: () => localize("invocationFilterAll"),
  viewOptionsTitle: () => localize("viewOptionsTitle"),
  viewOptionsPlaceholder: () => localize("viewOptionsPlaceholder"),
  viewOptionsFilterHeading: () => localize("viewOptionsFilterHeading"),
  viewOptionsSortHeading: () => localize("viewOptionsSortHeading"),
  viewOptionsSelected: () => localize("viewOptionsSelected"),
  sortDefaultLocal: () => localize("sortDefaultLocal"),
  sortDefaultBrowse: () => localize("sortDefaultBrowse"),
  sortName: () => localize("sortName"),
  sortStars: () => localize("sortStars"),
  sortInvocation: () => localize("sortInvocation"),
  sortInvocationDetail: () => localize("sortInvocationDetail"),
  viewOptionsFilterPart: (label: string) =>
    localize("viewOptionsFilterPart", label),
  viewOptionsSortPart: (label: string) =>
    localize("viewOptionsSortPart", label),
  viewOptionsActiveMessage: (parts: string) =>
    localize("viewOptionsActiveMessage", parts),
  referenceScopeUnsupported: (name: string, home: string) =>
    localize("referenceScopeUnsupported", name, home),
  legacyPluginFileKept: (file: string) =>
    localize("legacyPluginFileKept", file),
  referenceInstallConflict: (name: string, target: string) =>
    localize("referenceInstallConflict", name, target),
  referenceInstallIncomplete: (name: string, target: string) =>
    localize("referenceInstallIncomplete", name, target),
  reinstallDestinationMismatch: (
    name: string,
    currentRoot: string,
    destination: string,
  ) => localize("reinstallDestinationMismatch", name, currentRoot, destination),
  skillOperationInProgress: (name: string) =>
    localize("skillOperationInProgress", name),
  skillRecoveryPending: (name: string) =>
    localize("skillRecoveryPending", name),
  singleReinstallBlockedKind: (name: string, kind: string) =>
    localize("singleReinstallBlockedKind", name, kind),
  singleReinstallRemote: (name: string) =>
    localize("singleReinstallRemote", name),
  singleReinstallAlreadyCurrent: (name: string) =>
    localize("singleReinstallAlreadyCurrent", name),
  singleReinstallBaselineUnavailable: (name: string) =>
    localize("singleReinstallBaselineUnavailable", name),
  singleReinstallFileConfirm: (name: string, target: string) =>
    localize("singleReinstallFileConfirm", name, target),
  singleReinstallFileRestored: (name: string) =>
    localize("singleReinstallFileRestored", name),
  singleReinstallFileRestoreFailed: (name: string, backup: string) =>
    localize("singleReinstallFileRestoreFailed", name, backup),
  singleReinstallFileChanged: (name: string) =>
    localize("singleReinstallFileChanged", name),
  singleReinstallFileUnreadable: (name: string) =>
    localize("singleReinstallFileUnreadable", name),
  singleReinstallFileDirty: (name: string) =>
    localize("singleReinstallFileDirty", name),
  legacyProfileDefaultReselect: (location: string) =>
    localize("legacyProfileDefaultReselect", location),
  legacyProfileChooseAction: () => localize("legacyProfileChooseAction"),
  legacyProfileOpenSettingAction: () =>
    localize("legacyProfileOpenSettingAction"),
  harnessRuleDeferred: (name: string, reason: string) =>
    localize("harnessRuleDeferred", name, reason),
  harnessAlwaysOnAction: () => localize("harnessAlwaysOnAction"),
  harnessInstallAction: () => localize("harnessInstallAction"),
  harnessLinkBlockedOverride: (agentsPath: string, overridePath: string) =>
    localize("harnessLinkBlockedOverride", agentsPath, overridePath),
  harnessLinkBlockedMarkers: (agentsPath: string) =>
    localize("harnessLinkBlockedMarkers", agentsPath),
  harnessReasonNoApplyTo: () => localize("harnessReasonNoApplyTo"),
  harnessReasonUnsupported: (detail: string) =>
    localize("harnessReasonUnsupported", detail),
  harnessReasonInvalid: () => localize("harnessReasonInvalid"),
};

export default messages;
