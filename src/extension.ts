// Agent Resources Ninja - VS Code Extension

import * as vscode from "vscode";
import * as path from "path";
import * as os from "os";
import { realpath } from "fs/promises";
import { createHash } from "crypto";
import {
  SkillIndex,
  Skill,
  Source,
  ResourceKind,
  buildGitHubRawUrl,
  buildGitHubResourceUrl,
  loadSkillIndex,
  getSkillGitHubUrlAsync,
  getIndexResources,
  getIndexSources,
  getLocalizedDescription,
  getResourceKind,
  getResourceKindIcon,
  getResourceKindLabel,
  getSourceBranch,
  normalizeGitHubRepoUrl,
  setProtectedIndexMessage,
} from "./skillIndex";
import {
  getInvocationIconId,
  getInvocationLabelText,
  normalizeSkillInvocation,
} from "./skillInvocationMode";
import {
  InstalledQuickPickItem,
  InstalledSearchEntry,
  searchInstalledResources,
  searchSkills,
  searchSkillsWithTotal,
  SkillQuickPickItem,
  toInstalledSearchEntries,
} from "./skillSearch";
import {
  initializeGitHubAuth,
  migrateConfiguredGitHubTokenToSecretStorage,
  offerToRemoveLegacyPlaintextGitHubToken,
  resetLegacyPlaintextPrompt,
  syncConfiguredGitHubToken,
  deleteConfiguredGitHubTokens,
  deleteStoredGitHubToken,
  clearStoredGitHubTokenWithFeedback,
  checkGitHubAuth,
  resetGhCliTokenState,
  getGitHubToken,
  resolveGitHubToken,
} from "./githubAuth";
import {
  installSkill,
  InstallSkillOptions,
  InstallSkillResult,
  InstallTargetScope,
  InstalledSkillScanResult,
  getResourceTargetUri,
  isFileNotFoundError,
  isSkillNotFoundHandledError,
  SkillMeta,
  uninstallSkill,
  resolveSkillUninstallUri,
  resolveUninstallPathTarget,  uninstallSkillByPath,
  unregisterPluginLocations,
  getInstalledSkills,
  getInstalledSkillsWithMeta,
  getInstalledSkillsWithMetaResult,
  isLocalInstalledSkillMeta,
  normalizeSkillMetaSource,
  refreshSkillMetadata,
  refreshSingleSkillMetadata,
  stripSkillMetaLocalPaths,
  releaseCodexInstructionsLinkForRemovedFile,
  readJsonObject,
  getUninstallAllowedRootUris,
  extractDescriptionFromSkillMd,
} from "./skillInstaller";
import {
  HARNESS_INSTALL_SCOPES,
  HarnessInstallScope,
  HarnessInstructionDeferredError,
  formatHarnessInstallPreview,
  getCodexGuidanceFiles,
  getHarnessInstructionDirectory,
  isCodexHarnessScope,
  isHarnessInstallScope,
  previewCodexInstructionsLink,
} from "./harnessInstructions";
import { createVsCodeHarnessFileSystem } from "./harnessInstructionsFs";
import {
  USER_PROFILE_DESTINATION_LABEL,
  allowsNewInstall,
  classifyInstallDestination,
  decideDefaultUserDataTarget,
  formatInstallDestinationDetail,
  isLegacyUserProfileLocation,
  isReinstallDestinationInOriginalRoot,
} from "./installDestinations";
import {
  findInstallCollisions,
  keepFirstOfEachCollision,
} from "./installCollisions";
import {
  formatHookConfigUpdateSummary,
  restoreHookConfigFromBackup,
  updateHookConfigForUninstall,
} from "./hookConfigManager";
import {
  formatMcpConfigUpdateSummary,
  getMcpConfigLifecycleStatus,
  updateMcpConfigForUninstall,
} from "./mcpConfigManager";
import {
  isInstructionFileUpdateFailure,
  resolvePrimaryRefCatalogUri,
  updateInstructionFile,
  updateInstructionFileAtUri,
  removeSkillSectionFromFile,
} from "./instructionManager";
import {
  BrowseSkillsProvider,
  scanWorkspaceResources,
  SkillTreeItem,
  WorkspaceSkillsProvider,
} from "./treeProvider";
import {
  normalizeResourceRootIdentity,
  UserResourceTreeItem,
  UserResourcesProvider,
} from "./userResourcesProvider";
import {
  describeViewOptions,
  showSkillViewOptionsPicker,
} from "./skillViewOptionsPicker";
import {
  filterSkillsByInvocation,
  getSkillViewOptions,
  isViewOptionsActive,
  restoreSkillViewOptions,
  setSkillViewOptions,
  sortSkills,
  type SkillViewOptions,
  type SkillViewScope,
} from "./skillListOptions";
import {
  updateIndexFromSources,
  updateIndexFromSourcesWithResult,
  updateIndexFromSingleSource,
  getQuotaStopError,
  addSource,
  removeSource,
  searchGitHub,
  showAuthHelp,
  getGitHubAuthSourceLabel,
  fetchGitHubTextContent,
  hasForeignScanner,
} from "./indexUpdater";
import { createOneShotGitHubAuthRetry } from "./authRecovery";
import { messages, isJapanese } from "./i18n";
import {
  showSkillPreview,
  getSkillId,
  setInstalledResourceResolver,
} from "./skillPreview";
import {
  LocalSkill,
  getConfiguredWorkspaceResourceRoots,
  registerLocalSkill,
  scanLocalSkills,
  unregisterLocalSkill,
  type LocalRegistrationOutcome,
} from "./localSkillScanner";
import { createChatParticipant } from "./chatParticipant";
import { registerMcpTools } from "./mcpTools";
import { logger, registerLogger } from "./logger";
import {
  createGitignoreInventory,
  formatGitignoreFailure,
  GITIGNORE_LOCK_NAME,
  observeGitignoreSynchronization,
  reconcileSkillGitignores,
} from "./gitignoreManager";
import {
  buildReinstallBatchReport,
  buildGroupUpdateReport,
  openBugReport,
  previewAndOpenBugReport,
} from "./bugReport";
import {
  AgentNinjaExtensionApi,
  clearBeacon,
  getEffectiveOwner,
  getPublishedSelfBeacon,
  isSiblingActive,
  publishBeacon,
  readSiblingBeacon,
  SELF_EXTENSION_ID,
  subscribeOwnershipChanges,
} from "./coexistence";
import {
  AGENT_PLUGINS_MANIFEST_SCHEMA,
  detectResourceKindFromPath,
  getPluginIdFromPath,
  getPluginRootFsPathFromManifestPath,
  getResourceIdentityKeys,
  getResourceMetadataPath,
  isFileBackedHookResourcePath,
  isSkillTransactionPath,
} from "./resourceKinds";
import {
  scanUserResources,
  withoutContainedSkills,
  UserResource,
  getUserResourceRootUris,
  getGlobalHomeRootLabel,
} from "./userResourceScanner";
import {
  DEFAULT_GLOBAL_HOME_DIRECTORY,
  DEFAULT_WORKSPACE_AGENTS_DIRECTORY,
  DEFAULT_WORKSPACE_HOOKS_DIRECTORY,
  DEFAULT_WORKSPACE_INSTRUCTIONS_DIRECTORY,
  DEFAULT_WORKSPACE_MCP_DIRECTORY,
  DEFAULT_WORKSPACE_PROMPTS_DIRECTORY,
  DISABLED_INSTRUCTION_FILE,
  getConfiguredAutoUpdateResourcesOnUpgrade,
  getConfiguredGlobalHomeDirectory,
  getConfiguredAutoUpdateInstruction,
  getConfiguredInstructionFilePath,
  readSiblingSetValue,
  getConfiguredLegacyUserProfileInstallTarget,
  getConfiguredAutoDetectWorkspaceSkillRoots,
  findAutoDetectedSkillRoots,
  getInstructionBlockKinds,
  getConfiguredStaleSourceIndexUpdateMode,
  getConfiguredSkillsDirectory,
  getConfiguredAdditionalSkillRoots,
  getConfiguredUserAgentsDirectory,
  getConfiguredUserInstructionsDirectory,
  getConfiguredUserPromptsDirectory,
  getConfiguredWorkspaceAgentsDirectory,
  getConfiguredWorkspaceHooksDirectory,
  getConfiguredWorkspaceInstructionsDirectory,
  getConfiguredWorkspaceMcpDirectory,
  getConfiguredWorkspacePromptsDirectory,
  resolveConfiguredUri,
  resolveGlobalInstructionFileUri,
  resolveSkillsDirectoryUri,
  resolveInstructionFileUri,
} from "./customizationPaths";
import { getVsCodeUserDataPath } from "./userDataPaths";
import {
  isContainedPath,
  isDeletableWithin,
  isRealPathStrictlyInside,
  isOpenDocumentWithin,
  approveRemoval,
  isSkillPathBusy,
  removeUnderSkillFolderLock,
  runWithSkillFolderLock,
  setRemovalSnapshot,
  setSkillFolderLocker,
  setSkillInstallGuard,
} from "./pathSafety";
import {
  formatBatchCancellationSuffix,
  formatBatchFailureMessage,
} from "./batchProgress";
import {
  createUnstartedReinstallRecord,
  decideIndexRefreshRecovery,
  type HeldCopy,
  isReinstallRetryable,
  ReinstallAttemptError,
  ReinstallBatchRecord,
  ReinstallTask,
  retryReinstallBatch,
  runReinstallTask,
  classifyReinstallFailure,
} from "./reinstallRecovery";
import {
  removeSharedRecoveryMarker,
  withSkillFolderLock,
  writeSharedRecoveryMarker,
} from "./skillFolderLock";
import { runGroupUpdate, type GroupUpdateUi } from "./groupUpdate";
import {
  COMPARABLE_UPDATE_KINDS,
  createGroupUpdateItem,
  type GroupUpdateContext,
  type GroupUpdateTarget,
} from "./groupUpdateItems";
import {
  findUnrestoredHolds,
  holdInstalledCopy,
  isBeingReplaced,
} from "./reinstallHold";
import {
  createBulkGate,
  planBulkReinstall,
  runBulkItems,
  type BulkEditState,
} from "./bulkReinstall";
import {
  getPluginLocationsToRegister,
  mergePluginLocations,
  supportsPluginLocations,
  toPluginLocationKey,
} from "./pluginLocations";
import {
  normalizeInlineOutputFormat,
  resolveOutputFormat,
} from "./toolDetector";
import {
  claimRateLimitResumeRecord,
  clearRateLimitResumeRecord,
  finishRateLimitResume,
  getRateLimitResumeEntry,
  getStandaloneSharedModeSummary,
  RATE_LIMIT_RESUME_CLAIM_STALE_MS,
  RateLimitResumeRecord,
  readRateLimitResumeRecord,
  readSharedResourceIndex,
  readSharedResourceIndexResult,
  renewRateLimitResumeClaim,
  updateRateLimitResumeRecord,
} from "./sharedResourceIndexStore";
import {
  readSharedSourcesManifest,
  SharedSourcesManifestReadResult,
} from "./sharedSourcesManifestStore";

/**
 * A rejected manifest is not the same as an absent one: reporting it as "not
 * initialized" invites the user to reset sharing, which is exactly the action that
 * would overwrite the sibling extension's sources.
 */
function describeSharedSourcesManifestStatus(
  result: SharedSourcesManifestReadResult,
): string {
  if (result.status === "missing") {
    return "not initialized";
  }
  if (result.status === "rejected") {
    return `unreadable and left untouched (${result.reason})`;
  }
  const rejectedSuffix =
    result.rejectedEntryCount > 0
      ? `, ${result.rejectedEntryCount} entries ignored as unverifiable`
      : "";
  return `${result.manifest.sources.length} sources${rejectedSuffix}`;
}
import {
  addNoticedMissing,
  describeUnresolvedResource,
  isUnresolvableStatus,
  MAX_MISSING_CHECKS_PER_STARTUP,
  NOTICED_MISSING_RESOURCES_KEY,
  selectUnnoticedMissing,
  toNoticeText,
} from "./missingResourceNotices";
import {
  findReassignment,
  getInstalledUpstreamStatus,
  locateInstalledResource,
  type InstalledUpstreamMeta,
  type InstalledUpstreamOptions,
} from "./installedUpstream";
import type { UpstreamStatus } from "./upstreamMoves";
import { encodeGitHubPathForUrl, encodeGitRefForPath } from "./gitHubRefSafety";
import { getLowGitHubQuota, resetGitHubQuota } from "./githubFetch";
import { readStoredIdSet } from "./retiredSources";
import {
  collectStaleSources,
  selectStaleSourcesForStartup,
} from "./sourceFreshness";
import {
  createRevisionResolver,
  createSharedRevisionJsonReader,
  parseSourceRevision,
  type RevisionFile,
  type SourceRevision,
} from "./resourceRevision";
import {
  detectLocalEdits,
  getUninstallConfirmationMode,
  getUninstallPrompt,
  folderContentStamp,
  holdsOnlyApproved,
  listNestedInstalls,
  needsUninstallConfirmation,
  type UninstallSafety,
} from "./uninstallPolicy";
import {
  decideSingleReinstall,
  isExplicitSingleReinstall,
} from "./singleReinstallPolicy";
import { captureSingleFile, replaceSingleFile } from "./singleFileReplace";
import {
  applyWorkspaceSkillUpdate,
  discardWorkspaceSkillUpdate,
  findWorkspaceRecoveryRecords,
  releaseWorkspaceRecoveryRecord,
  restoreInterruptedSwap,
  type WorkspaceRecoveryRecord,
  hasPendingSkillRecovery,
  isKnownSynchronizedLocation,
  listWorkspaceSkillUpdateFiles,
  prepareWorkspaceSkillUpdate,
  readWorkspaceSkillUpdateFile,
  type DirtyDocumentGuard,
} from "./workspaceSkillUpdate";
import { createWorkspaceSkillUpdateAdapter, sanitizeWorkspaceUpdateDisplayText } from "./workspaceSkillUpdateAdapter";
import {
  describeWorkspaceUpdateCheck,
  findChangedWorkspaceSkills,
  isDocumentInsideDirectory,
  type WorkspaceUpdateCheckSummary,
} from "./workspaceSkillUpdateCheck";
import { createWorkspaceUpdateSchedule } from "./workspaceUpdateSchedule";
import {
  formatGitHubFailureLogLine,
  getGitHubEffectiveFailureKind,
  getGitHubFailureCauseKey,
  getSourceOwner,
  getSsoDeferredOwner,
  GH_SSO_REFRESH_COMMAND,
  GitHubResponseError,
  isGitHubAuthFailureMessage,
  isGitHubResponseError,
  isGitHubSsoRateLimit,
  registerPublicRepoReader,
} from "./githubResponse";
import { chooseGitPath, createGitSnapshotReader } from "./gitSnapshot";
import { resetGitHubCredentialBlocklist } from "./githubCredentialBlocklist";
import {
  getSourceIdsAwaitingResume,
  planRateLimitResume,
  planRateLimitResumeArming,
  runSourceIndexUpdateBatch,
} from "./sourceIndexUpdateBatch";
import {
  isEmptySourceScanError,
  isSourceRepositoryChangedError,
} from "./sourceUpdateReconcile";
import {
  AUTO_FAILURE_NOTICE_KEY,
  clearFailure,
  clearRecoveredSources,
  getMutedSourceIds,
  isEligibleForAutoUpdate,
  muteSource,
  normalizeFailureState,
  pruneFailureState,
  SOURCE_INDEX_FAILURES_KEY,
  takeDailyNotice,
  takeUnshownFailures,
  triageSourceFailures,
  type PersistentSourceFailureKind,
  type SourceFailureState,
} from "./sourceIndexFailures";
import {
  formatIndexedResourceChanges,
  formatSourceIndexResetAt,
  getIndexedResourceChanges,
  getSourceIndexUpdateNotificationKind,
  scaleSourceIndexProgressIncrement,
} from "./sourceIndexUpdatePresentation";
import {
  COPILOT_MARKETPLACE_MANIFEST_PATHS,
  CopilotMarketplacePluginIdentity,
  MarketplaceCleanupResult,
  findCopilotCliExecutable,
  getCanonicalCopilotCliPluginRoot,
  installCopilotCliPlugin,
  normalizeGitHubOwnerRepo,
  parseCopilotCliPluginList,
  resolveMarketplacePluginIdentityFromCandidates,
  uninstallCopilotCliPlugin,
} from "./copilotCliPlugins";
import {
  DefaultPluginHost,
  formatPluginHostState,
  resolvePluginHostChoices,
} from "./pluginHosts/recommendation";
import {
  canExecuteWithoutShell,
  CodexExecutableProbe,
  findCodexExecutableProbe,
  findExecutableOnPath,
} from "./pluginHosts/executable";
import {
  getClaudeCodeAvailability,
  installClaudeCodePlugin,
  mutateClaudeCodePlugin,
  parseClaudePluginListJson,
} from "./pluginHosts/adapters/claudeCode";
import {
  getCodexAvailability,
  installCodexPlugin,
  parseCodexPluginListJson,
  uninstallCodexPlugin,
} from "./pluginHosts/adapters/codex";
import {
  getCursorLocalPluginPath,
  isCursorEditor,
} from "./pluginHosts/adapters/cursor";
import {
  ExecutionIntentAuthority,
  MutationExecutor,
  buildSanitizedEnvironment,
} from "./pluginHosts/executionGate";
import {
  PluginHostCommandResult,
  PluginHostCommandRunner,
  createApprovedCommandRunner,
  runPluginHostProcess,
} from "./pluginHosts/commandRunner";
import {
  PluginHostAction,
  PluginHostId,
  PluginHostState,
  PluginInstallScope,
} from "./pluginHosts/types";
import {
  collectPluginHostStates,
  withPluginStateTimeout,
} from "./pluginHosts/state";

// 現在の拡張機能バージョン
const EXTENSION_VERSION =
  vscode.extensions.getExtension("yamapan.agent-resources-ninja")?.packageJSON
    ?.version || "0.0.0";
const STALE_SOURCE_PROMPT_DATE_KEY = "resourceNinja.staleSourceLastPromptDate";
const STALE_SOURCE_CURSOR_KEY = "resourceNinja.staleSourceUpdateCursor";
/** Sources an approved or automatic update left for later startups. */
const STALE_SOURCE_PENDING_KEY = "resourceNinja.staleSourceUpdatePending";
const MAX_SOURCE_UNAVAILABLE_NOTICES = 3;
const CURSOR_PLUGIN_RECEIPTS_KEY = "resourceNinja.cursorPluginReceipts";
// 絞り込み・並べ替えの保存先。Installed と User-Global は「local」を共有する
const VIEW_OPTIONS_STATE_KEYS: Record<SkillViewScope, string> = {
  local: "resourceNinja.viewOptions.local",
  browse: "resourceNinja.viewOptions.browse",
};
const VIEW_FILTER_CONTEXT_KEYS: Record<SkillViewScope, string> = {
  local: "resourceNinja.invocationFilterActive",
  browse: "resourceNinja.browseFilterActive",
};
const CODEX_REPAIR_COMMAND =
  "winget install --id OpenAI.Codex -e --source winget --force";

let activeExtensionContext: vscode.ExtensionContext | undefined;
const pluginExecutionAuthority = new ExecutionIntentAuthority();
const pluginMutationExecutor = new MutationExecutor(pluginExecutionAuthority);
const loggedCodexFallbacks = new Set<string>();

interface CursorPluginReceipt {
  rootPath: string;
  targetPath: string;
  pluginName: string;
  source: string;
  remotePath: string;
  fingerprint: string;
  installedAt: string;
}

function formatCodexExecutableReason(
  probe: CodexExecutableProbe,
  japanese: boolean,
): string {
  switch (probe.reason) {
    case "path":
      return japanese ? "Codex CLIをPATHで検出" : "Codex CLI detected on PATH";
    case "winget-link-not-on-path":
      return japanese
        ? "WinGet linkでNative実行（shell alias/PATH未反映）"
        : "Native via WinGet link (shell alias/PATH unavailable)";
    case "winget-package-no-link":
      return japanese
        ? "公式WinGet packageからNative実行（shell aliasなし）"
        : "Native via official WinGet package fallback (shell alias missing)";
    case "unsupported-winget-package":
      return japanese
        ? "WinGet packageはあるが対応実行ファイルなし"
        : "WinGet package found without a supported executable";
    case "not-found":
    default:
      return japanese ? "Codex CLI未検出" : "Codex CLI not found";
  }
}

function logCodexFallback(probe: CodexExecutableProbe): void {
  if (!probe.executablePath || !probe.source || probe.source === "path") {
    return;
  }
  const key = `${probe.reason}|${probe.executablePath}`;
  if (loggedCodexFallbacks.has(key)) {
    return;
  }
  loggedCodexFallbacks.add(key);
  logger.info(
    `[Resource Ninja] Codex CLI fallback: ${probe.reason} (${probe.executablePath})`,
  );
}

function normalizeInstalledRemotePath(
  remotePath: string | undefined,
): string | undefined {
  const normalized = remotePath?.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  return normalized || undefined;
}

function isIndexTrackedInstalledSkill(
  meta: Pick<SkillMeta, "remotePath" | "reinstallDisabled">,
): boolean {
  return (
    meta.reinstallDisabled !== true &&
    !!normalizeInstalledRemotePath(meta.remotePath)
  );
}

function isRemoteInstalledSkillMeta(
  meta: Pick<SkillMeta, "source" | "remotePath" | "reinstallDisabled">,
): boolean {
  return (
    meta.reinstallDisabled !== true &&
    !!normalizeInstalledRemotePath(meta.remotePath) &&
    !!meta.source &&
    meta.source !== "unknown" &&
    meta.source !== "local"
  );
}

function getReinstallDisabledMessage(name: string, reason?: string): string {
  const reasonSuffix = reason ? ` (${reason})` : "";
  return isJapanese()
    ? `${name} は再インストール確認から除外されています${reasonSuffix}。再度有効にするには、インストールメタデータの reinstallDisabled を解除してください。`
    : `${name} is disabled for reinstall checks${reasonSuffix}. Clear reinstallDisabled in its install metadata to enable it again.`;
}

function findIndexedSkillForInstalledMeta(
  index: SkillIndex,
  meta: Pick<SkillMeta, "name" | "source" | "remotePath">,
): Skill | undefined {
  const normalizedRemotePath = normalizeInstalledRemotePath(meta.remotePath);
  const resources = getIndexResources(index);

  if (normalizedRemotePath) {
    return resources.find(
      (skill: Skill) =>
        getResourceKind(skill) === "skill" &&
        skill.source === meta.source &&
        normalizeInstalledRemotePath(skill.path) === normalizedRemotePath,
    );
  }

  let skill = resources.find(
    (candidate: Skill) =>
      getResourceKind(candidate) === "skill" &&
      candidate.name === meta.name &&
      candidate.source === meta.source,
  );
  if (!skill && meta.source === "unknown") {
    skill = resources.find(
      (candidate: Skill) =>
        getResourceKind(candidate) === "skill" && candidate.name === meta.name,
    );
  }

  return skill;
}

function isKnownIndexedSourceId(
  sourceId: string | undefined,
): sourceId is string {
  return !!sourceId && sourceId !== "unknown" && sourceId !== "local";
}

function getLocalDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getSourceUpdateDisplayName(source: Source): string {
  return source.name || source.id;
}

function formatSourceUpdateFailureReason(error: unknown): string {
  if (!isGitHubResponseError(error)) {
    return error instanceof Error ? error.message : String(error);
  }

  switch (getGitHubEffectiveFailureKind(error)) {
    case "rate-limit":
      return error.resetAt
        ? `${messages.githubRateLimitReason()} (${messages.githubRateLimitResetAt(
            formatSourceIndexResetAt(error.resetAt, isJapanese() ? "ja" : "en"),
          )})`
        : messages.githubRateLimitReason();
    case "sso-required":
      return messages.githubSsoRequiredReason();
    case "classic-pat-forbidden":
      return messages.githubClassicPatForbiddenReason();
    case "auth-required":
      return messages.githubAuthRequiredReason();
    default:
      return error.message;
  }
}

function shouldOfferGitHubAuth(error: unknown): boolean {
  if (
    isGitHubResponseError(error) &&
    [
      "rate-limit",
      "sso-required",
      "classic-pat-forbidden",
      "auth-required",
    ].includes(getGitHubEffectiveFailureKind(error))
  ) {
    return true;
  }
  return isGitHubAuthFailureMessage(
    error instanceof Error ? error.message : String(error),
  );
}

/**
 * Stated separately from the failure reason: the reason line follows the root
 * cause, so an SSO rejection that later surfaced as a rate limit would otherwise
 * leave the user with no idea a retry is already scheduled.
 */
function formatRateLimitResumeNotice(retryNotBefore: string): string {
  const at = formatSourceIndexResetAt(
    retryNotBefore,
    isJapanese() ? "ja" : "en",
  );
  return isJapanese()
    ? `レート制限の解除後、${at} に自動で再開します。`
    : `Will resume automatically after the rate limit resets at ${at}.`;
}

/** When the first of these sources retries, or undefined if none is deferred. */
function earliestResumeAt(
  record: RateLimitResumeRecord | undefined,
  sourceIds: readonly string[],
): string | undefined {
  return record
    ? sourceIds
        .filter((id) => record.sourceIds.includes(id))
        .map((id) => getRateLimitResumeEntry(record, id).notBefore)
        .sort((left, right) => Date.parse(left) - Date.parse(right))[0]
    : undefined;
}

function formatRateLimitResumeProgress(sourceCount: number): string {
  return isJapanese()
    ? `レート制限後の再開中: ${sourceCount} 件のソース`
    : `Resuming after the rate limit: ${sourceCount} source(s)`;
}

function formatUnsupportedSourceNotice(name: string): string {
  return isJapanese()
    ? `「${name}」は未対応の走査方式のため更新していません`
    : `"${name}" uses a scanner this extension does not support, so it was not updated`;
}

function formatSourceUpdateBusyNotice(): string {
  return isJapanese()
    ? "別のソース更新が実行中のため、今回の更新は開始しませんでした。完了後にもう一度実行してください。"
    : "Another source update is already running, so this one did not start. Try again once it finishes.";
}

/** The user was promised a retry, so both terminal outcomes have to close the loop. */
function formatRateLimitResumeOutcome(
  outcome: "recovered" | "rate-limited-again",
  succeededCount: number,
): string {
  if (outcome === "recovered") {
    return isJapanese()
      ? `レート制限で保留していた ${succeededCount} 件のソースを更新しました。`
      : `Updated ${succeededCount} source(s) that were deferred by the rate limit.`;
  }
  return isJapanese()
    ? "再開もレート制限に達しました。自動再試行は行いません。残りは「インデックス更新」で手動実行してください。"
    : "The resume hit the rate limit again, so no further automatic retry runs. Finish the rest with Update Index.";
}

async function formatUnauthenticatedRateLimitHint(): Promise<string> {
  const resolved = await resolveGitHubToken();
  if (resolved.token) {
    return "";
  }
  return isJapanese()
    ? "未認証は 60 リクエスト/時間、GitHub トークンを設定すると 5,000 リクエスト/時間になります。"
    : "Unauthenticated requests get 60/hour; a GitHub token raises it to 5,000/hour.";
}

function describeHarnessDeferral(error: HarnessInstructionDeferredError): string {
  switch (error.reason) {
    case "no-applyTo":
      return messages.harnessReasonNoApplyTo();
    case "invalid-frontmatter":
      return messages.harnessReasonInvalid();
    case "unsupported-applyTo":
    default:
      return messages.harnessReasonUnsupported(error.detail ?? "");
  }
}

/** A notice for an AGENTS.md link that was deliberately not written, or undefined when nothing needs saying. */
function formatHarnessLinkNotice(
  link: InstallSkillResult["harnessLink"],
): string | undefined {
  if (link?.action !== "blocked") {
    return undefined;
  }
  return link.blockedReason === "override-file"
    ? messages.harnessLinkBlockedOverride(link.agentsPath, link.overridePath)
    : messages.harnessLinkBlockedMarkers(link.agentsPath);
}

/** What deleting an installed resource removes: its folder, or its file and sidecar. */
function getInstalledResourceTargets(kind: ResourceKind, fullPath: string) {
  const isDirectoryBackedHook =
    kind === "hook" && !isFileBackedHookResourcePath(fullPath);
  // A plugin is scanned by its manifest, but the installed unit is the whole folder.
  const pluginRootFsPath =
    kind === "plugin"
      ? getPluginRootFsPathFromManifestPath(fullPath)
      : undefined;
  const isDirectoryTarget =
    kind === "skill" || isDirectoryBackedHook || pluginRootFsPath !== undefined;
  const targetUri = vscode.Uri.file(
    pluginRootFsPath ??
      (kind === "skill" || isDirectoryBackedHook
        ? path.dirname(fullPath)
        : fullPath),
  );
  const targets = isDirectoryTarget
    ? [targetUri]
    : [targetUri, vscode.Uri.file(getResourceMetadataPath(fullPath, kind))];
  return { targetUri, isDirectoryTarget, pluginRootFsPath, targets };
}

/** Copies a reinstall could not put back stay on disk; say so once. */
async function reportUnrestoredCopies(
  context: vscode.ExtensionContext,
): Promise<void> {
  const holds = (
    await Promise.all(
      ["reinstall-hold", "reinstall-backups"].map((folder) =>
        findUnrestoredHolds(
          vscode.Uri.joinPath(context.globalStorageUri, folder),
        ),
      ),
    )
  ).flat();
  const key = "resourceNinja.reportedReinstallHolds";
  const reported = context.globalState.get<string[]>(key, []);
  const fresh = holds.filter((hold) => !reported.includes(hold.location));
  if (fresh.length === 0) {
    return;
  }
  await context.globalState.update(
    key,
    [...reported, ...fresh.map((hold) => hold.location)].slice(-50),
  );
  const names = fresh
    .flatMap((hold) =>
      (hold.targets.length > 0 ? hold.targets : [hold.location]).map(
        (target) => path.basename(target),
      ),
    )
    .slice(0, 3)
    .join(", ");
  logger.warn(
    `[Resource Ninja] Copies not put back: ${fresh.map((hold) => hold.location).join(", ")}`,
  );
  const open = isJapanese() ? "フォルダーを開く" : "Open Folder";
  const choice = await vscode.window.showWarningMessage(
    isJapanese()
      ? `完了しなかった再インストールのコピーが残っています: ${names}`
      : `Copies from a reinstall that did not finish are still kept: ${names}`,
    open,
  );
  if (choice === open) {
    await vscode.commands.executeCommand(
      "revealFileInOS",
      vscode.Uri.file(fresh[0].location),
    );
  }
}

/** Refusal reason when something else changed a folder between approval and removal. */
function keptChangedMessage(): string {
  return isJapanese()
    ? "確認した後に内容が変わったため残しました"
    : "Kept because it changed after you approved it";
}

/** A folder approved for removal is deleted only while it holds nothing new or changed. */
function approveFolderRemoval(
  folder: vscode.Uri,
  approved: string | undefined,
  isCancelled: () => boolean = () => false,
  skipNestedInstalls = false,
): () => void {
  return approveRemoval(folder.fsPath, {
    verify: async () => {
      const current = await folderContentStamp(folder, skipNestedInstalls);
      if (!holdsOnlyApproved(current, approved)) {
        throw new Error(keptChangedMessage());
      }
    },
    finalCheck: () => {
      if (isCancelled()) {
        throw new Error(isJapanese() ? "中止したため残しました" : "Kept: cancelled");
      }
      if (
        vscode.workspace.textDocuments.some(
          (document) =>
            document.isDirty &&
            document.uri.scheme === "file" &&
            isOpenDocumentWithin(folder.fsPath, document.uri.fsPath),
        )
      ) {
        throw new Error(
          isJapanese() ? "未保存の編集があるため残しました" : "Kept: it has unsaved edits",
        );
      }
    },
  });
}

/**
 * Stamps folders as they are when the user is asked; calling the result approves their
 * removal, and the returned release ends that approval.
 */
async function approveAsShown(
  folders: readonly vscode.Uri[],
  skipNestedInstalls = false,
): Promise<(isCancelled: () => boolean) => () => void> {
  const stamps: Array<[vscode.Uri, string | undefined]> = [];
  for (const folder of folders) {
    stamps.push([folder, await folderContentStamp(folder, skipNestedInstalls)]);
  }
  return (isCancelled) => {
    const releases = stamps.map(([folder, stamp]) =>
      approveFolderRemoval(folder, stamp, isCancelled, skipNestedInstalls),
    );
    return () => releases.forEach((release) => release());
  };
}

/** Global storage folders that hold copies the user may still need. */
const RECOVERY_STORAGE_FOLDERS = new Set([
  "reinstall-hold",
  "reinstall-backups",
  "update-backups",
]);

/** Copies what a bulk reinstall is about to remove, so a failed download keeps it. */
async function holdReinstallCopy(
  context: vscode.ExtensionContext,
  targets: readonly vscode.Uri[],
  /** Only for tasks that hold the folder lock; anything else would block itself. */
  markFolders: boolean,
  afterRestore?: () => Promise<unknown>,
): Promise<HeldCopy> {
  const holdDirectory = vscode.Uri.joinPath(
    context.globalStorageUri,
    "reinstall-hold",
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
  );
  // Folders being replaced are marked, so the sibling extension leaves them alone
  // and a crash leaves the pointer to the held copy.
  const marked = new Set<string>();
  for (const target of markFolders ? targets : []) {
    const isFolder = await vscode.workspace.fs.stat(target).then(
      (stat) => (stat.type & vscode.FileType.Directory) !== 0,
      () => false,
    );
    if (isFolder) {
      marked.add(target.fsPath);
    }
  }
  const held = await holdInstalledCopy(targets, holdDirectory, {
    beforeRestore: async (target) => {
      if (marked.has(target.fsPath)) {
        await runWithSkillFolderLock(target.fsPath, (swap) =>
          swap.assertStillOwned(),
        );
      }
    },
    beforeRetire: async () => {
      for (const fsPath of marked) {
        await runWithSkillFolderLock(fsPath, (swap) =>
          swap.clearSwap(holdDirectory.fsPath),
        );
      }
    },
  });
  try {
    for (const fsPath of marked) {
      await runWithSkillFolderLock(fsPath, (swap) =>
        swap.markSwap(holdDirectory.fsPath),
      );
    }
  } catch (error) {
    await held.discard().catch(() => undefined);
    throw error;
  }
  return {
    ...held,
    restore: async () => {
      await held.restore();
      await afterRestore?.();
    },
  };
}

/** Holds a skill folder for one reinstall task; nested installs reuse the lock. */
function lockSkillFolderFor(
  folder: () => Promise<vscode.Uri>,
): <R>(run: () => Promise<R>) => Promise<R> {
  return async (run) => runWithSkillFolderLock((await folder()).fsPath, run);
}

async function deleteInstalledResourceByPath(
  kind: ResourceKind,
  fullPath: string,
  allowedRootFsPath: string,
): Promise<void> {
  const { targetUri, isDirectoryTarget, pluginRootFsPath } =
    getInstalledResourceTargets(kind, fullPath);
  if (
    !isDeletableWithin(allowedRootFsPath, targetUri.fsPath) ||
    !isRealPathStrictlyInside(allowedRootFsPath, targetUri.fsPath)
  ) {
    throw new Error(
      `Refused to delete ${targetUri.fsPath} outside ${allowedRootFsPath}`,
    );
  }
  await removeUnderSkillFolderLock(targetUri.fsPath, () =>
    vscode.workspace.fs.delete(targetUri, {
      recursive: isDirectoryTarget,
      useTrash: true,
    }),
  );

  // Keyed off the folder that was actually removed, so a caller that reinstalls
  // elsewhere drops the entry for the location the plugin left.
  if (pluginRootFsPath) {
    await unregisterPluginLocations(
      [targetUri.fsPath],
      path.basename(pluginRootFsPath),
    );
  }

  if (!isDirectoryTarget) {
    try {
      await vscode.workspace.fs.delete(
        vscode.Uri.file(getResourceMetadataPath(fullPath, kind)),
        { useTrash: true },
      );
    } catch {
      // Sidecar metadata may not exist for older installs.
    }
    if (kind === "instruction") {
      await releaseCodexInstructionsLinkForRemovedFile(fullPath);
    }
  }
}

/**
 * Whether an install wrote everything it was asked to. An install that reported
 * download errors leaves a partial folder behind, and registering that folder in
 * `chat.pluginLocations` would activate a plugin whose files are missing. The
 * errors themselves were already reported to the user by the install.
 */
function installWasClean(
  installResult: InstallSkillResult | undefined,
): boolean {
  return !!installResult && !installResult.errors?.length;
}

/**
 * VS Code loads local Agent Plugins only from folders listed in
 * `chat.pluginLocations`, so an installed plugin stays inactive until its folder
 * is registered there.
 */
async function offerPluginLocationRegistration(
  pluginUris: vscode.Uri[],
): Promise<void> {
  if (pluginUris.length === 0) {
    return;
  }

  // Checked before any configuration read and before any prompt: on a build
  // without the setting the answer cannot be honored, so the question is never
  // worth asking. The user still has to be told, or the plugin silently never
  // loads and only a log they never read explains why.
  if (!supportsPluginLocations(vscode.version)) {
    const notice = messages.pluginLocationUnsupportedVersion(vscode.version);
    logger.info(`[Resource Ninja] ${notice}`);
    if (
      vscode.workspace
        .getConfiguration("resourceNinja")
        .get<string>("registerPluginLocation", "prompt") !== "never"
    ) {
      vscode.window.showWarningMessage(notice);
    }
    return;
  }

  const mode = vscode.workspace
    .getConfiguration("resourceNinja")
    .get<string>("registerPluginLocation", "prompt");
  if (mode === "never") {
    return;
  }

  const chatConfig = vscode.workspace.getConfiguration("chat");
  const pluginsDisabled =
    chatConfig.get<boolean>("plugins.enabled", true) === false;
  const disabledNote = pluginsDisabled
    ? ` ${messages.pluginsDisabledNote()}`
    : "";
  const compatibleUris: vscode.Uri[] = [];
  for (const uri of pluginUris) {
    try {
      const manifest = JSON.parse(
        Buffer.from(
          await vscode.workspace.fs.readFile(
            vscode.Uri.joinPath(uri, "plugin.json"),
          ),
        ).toString("utf8"),
      ) as Record<string, unknown>;
      if (manifest.$schema === AGENT_PLUGINS_MANIFEST_SCHEMA) {
        compatibleUris.push(uri);
      }
    } catch {
      logger.info(
        `[Resource Ninja] Skipped chat.pluginLocations for non-Agent-Plugin package: ${uri.fsPath}`,
      );
    }
  }
  if (compatibleUris.length === 0) {
    return;
  }
  const keys = Array.from(
    new Set(compatibleUris.map((uri) => toPluginLocationKey(uri.fsPath))),
  );

  // Nothing to offer when every folder is already registered and enabled.
  if (
    getPluginLocationsToRegister(
      chatConfig.get<Record<string, boolean>>("pluginLocations"),
      keys,
    ).length === 0
  ) {
    logger.info(
      `[Resource Ninja] Plugin locations already registered: ${keys.join(", ")}`,
    );
    return;
  }

  const register = async () => {
    try {
      // Re-read here, never before the prompt: the user may have sat on the dialog
      // while another window or install changed the setting, and a stale snapshot
      // would silently discard that change.
      const writeConfig = vscode.workspace.getConfiguration("chat");
      const merged = mergePluginLocations(
        writeConfig.get<Record<string, boolean>>("pluginLocations"),
        keys,
      );
      // The key is a machine-specific absolute path, so it must never be written
      // into shared workspace settings.
      await writeConfig.update(
        "pluginLocations",
        merged,
        vscode.ConfigurationTarget.Global,
      );
      logger.info(
        `[Resource Ninja] Registered plugin locations: ${keys.join(", ")}`,
      );
      const openSettingAction = messages.pluginLocationOpenSettingAction();
      void vscode.window
        .showInformationMessage(
          `${messages.pluginLocationRegistered(keys.length)}${disabledNote}`,
          openSettingAction,
        )
        .then(async (choice) => {
          if (choice === openSettingAction) {
            await vscode.commands.executeCommand(
              "workbench.action.openSettings",
              "chat.pluginLocations",
            );
          }
        });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error(
        `[Resource Ninja] Failed to register plugin locations: ${errorMessage}`,
      );
      void vscode.window.showErrorMessage(
        messages.pluginLocationRegisterFailed(errorMessage),
      );
    }
  };

  if (mode === "always") {
    await register();
    return;
  }
  const registerAction = messages.pluginLocationRegisterAction();
  const prompt =
    keys.length === 1
      ? messages.pluginLocationRegisterPrompt(path.basename(keys[0]))
      : messages.pluginLocationRegisterPromptMultiple(keys.length);
  // Not awaited: bulk runs hold a lock and must not wait for this answer.
  void vscode.window
    .showInformationMessage(
      `${prompt}${disabledNote}`,
      registerAction,
      messages.pluginLocationSkipAction(),
    )
    .then(async (choice) => {
      if (choice === registerAction) {
        await register();
      }
    });
}

type CreateResourceScope = "workspace" | "userData" | "globalHome" | "custom";
type DefaultInstallTargetScope =
  | Exclude<InstallTargetScope, "custom" | HarnessInstallScope>
  | "ask";
const MAX_CREATE_RESOURCE_SLUG_LENGTH = 80;
const MAX_CREATE_RESOURCE_DESCRIPTION_LENGTH = 1000;
const MAX_CREATE_RESOURCE_PATH_LENGTH = 240;
const RESETTABLE_RESOURCE_NINJA_SETTINGS = [
  "autoUpdateInstruction",
  "autoUpdateResourcesOnUpgrade",
  "coexistenceMode",
  "instructionFile",
  "customInstructionPath",
  "includeLocalResources",
  "instructionBlock.includeAgents",
  "instructionBlock.includeInstructions",
  "instructionBlock.includeExplicitOnlySkills",
  "instructionBlock.globalHome.includeAgents",
  "instructionBlock.globalHome.includeInstructions",
  "kindsExcluded",
  "registerPluginLocation",
  "defaultPluginHost",
  "resourcesDirectory",
  "resourcesDirectoryPreset",
  "additionalSkillRoots",
  "autoDetectWorkspaceSkillRoots",
  "autoManageGitignore",
  "workspaceAgentsDirectory",
  "workspaceInstructionsDirectory",
  "workspacePromptsDirectory",
  "workspaceHooksDirectory",
  "workspaceMcpDirectory",
  "userAgentsDirectory",
  "userInstructionsDirectory",
  "userPromptsDirectory",
  "globalResourceHomePreset",
  "globalHomeDirectory",
  "showAlternateGlobalHomes",
  "language",
  "useRefOutput",
  "outputFormat",
  "refCatalogFormat",
  "singleClickInstall",
  "defaultInstallTarget",
  "legacyUserProfileInstallTarget",
  "showBuiltInResources",
  "remoteResourceViewMode",
  "useSharedSourcesManifest",
  "useSharedResourceIndex",
  "staleSourceIndexUpdateMode",
  "uninstallConfirmation",
] as const;

function getInstructionTargetLabel(
  config: vscode.WorkspaceConfiguration,
  isJa: boolean,
): string {
  const instructionTarget = getConfiguredInstructionFilePath(config);
  if (instructionTarget === DISABLED_INSTRUCTION_FILE) {
    return isJa ? "無効" : "disabled";
  }
  return instructionTarget;
}

function isInstructionTargetEnabled(
  config: vscode.WorkspaceConfiguration,
): boolean {
  return getConfiguredInstructionFilePath(config) !== DISABLED_INSTRUCTION_FILE;
}

function getGlobalInstructionTargetLabel(
  workspaceUri: vscode.Uri,
  config: vscode.WorkspaceConfiguration,
): string {
  return (
    resolveGlobalInstructionFileUri(workspaceUri, config)?.fsPath ||
    getConfiguredInstructionFilePath(config)
  );
}

function sanitizeResourceName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function getResourceFileName(kind: ResourceKind, slug: string): string {
  switch (kind) {
    case "agent":
      return `${slug}.agent.md`;
    case "instruction":
      return `${slug}.instructions.md`;
    case "prompt":
      return `${slug}.prompt.md`;
    case "hook":
      return "README.md";
    case "mcp":
      return `${slug}.mcp.json`;
    case "skill":
    default:
      return "SKILL.md";
  }
}

function normalizeTemplateText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .split(String.fromCharCode(0))
    .join("")
    .trim();
}

function yamlString(value: string): string {
  return JSON.stringify(normalizeTemplateText(value).replace(/\s+/g, " "));
}

function markdownText(value: string): string {
  return normalizeTemplateText(value) || "TODO: Describe this resource.";
}

function getMcpServerKey(name: string): string {
  return sanitizeResourceName(name) || "server";
}

function getCreateResourceNameValidationMessage(
  value: string,
  isJa: boolean,
): string | null {
  const slug = sanitizeResourceName(value || "");
  if (!slug) {
    return isJa ? "リソース名は必須です" : "Resource name is required";
  }
  if (slug.length > MAX_CREATE_RESOURCE_SLUG_LENGTH) {
    return isJa
      ? `リソース名は ${MAX_CREATE_RESOURCE_SLUG_LENGTH} 文字以内の slug にしてください`
      : `Resource name slug must be ${MAX_CREATE_RESOURCE_SLUG_LENGTH} characters or fewer`;
  }
  return null;
}

function getCreateResourcePathValidationMessage(
  resourceUri: vscode.Uri,
  isJa: boolean,
): string | null {
  if (resourceUri.fsPath.length <= MAX_CREATE_RESOURCE_PATH_LENGTH) {
    return null;
  }
  return isJa
    ? `作成先パスが長すぎます。リソース名または保存先を短くしてください（最大 ${MAX_CREATE_RESOURCE_PATH_LENGTH} 文字）`
    : `Destination path is too long. Shorten the resource name or destination (max ${MAX_CREATE_RESOURCE_PATH_LENGTH} characters)`;
}

function getCreateResourceDescriptionValidationMessage(
  value: string,
  isJa: boolean,
): string | null {
  if (value.length <= MAX_CREATE_RESOURCE_DESCRIPTION_LENGTH) {
    return null;
  }
  return isJa
    ? `説明は ${MAX_CREATE_RESOURCE_DESCRIPTION_LENGTH} 文字以内にしてください`
    : `Description must be ${MAX_CREATE_RESOURCE_DESCRIPTION_LENGTH} characters or fewer`;
}

function getResourceRootUri(
  workspaceUri: vscode.Uri,
  config: vscode.WorkspaceConfiguration,
  kind: ResourceKind,
  scope: CreateResourceScope,
  customRoot?: vscode.Uri,
): vscode.Uri {
  if (scope === "custom" && customRoot) {
    return customRoot;
  }

  if (scope === "globalHome") {
    const root = resolveConfiguredUri(
      workspaceUri,
      getConfiguredGlobalHomeDirectory(config),
      DEFAULT_GLOBAL_HOME_DIRECTORY,
    );
    const folder =
      kind === "skill" ? "skills" : kind === "mcp" ? "mcp" : `${kind}s`;
    return vscode.Uri.joinPath(root, folder);
  }

  if (scope === "userData") {
    const userDataRoot = vscode.Uri.file(
      getVsCodeUserDataPath({ appName: vscode.env.appName }),
    );
    const globalHomeRoot = resolveConfiguredUri(
      workspaceUri,
      getConfiguredGlobalHomeDirectory(config),
      DEFAULT_GLOBAL_HOME_DIRECTORY,
    );

    if (kind === "skill" || kind === "hook" || kind === "mcp") {
      return vscode.Uri.joinPath(
        globalHomeRoot,
        kind === "skill" ? "skills" : kind === "hook" ? "hooks" : "mcp",
      );
    }
    if (kind === "agent") {
      return resolveConfiguredUri(
        workspaceUri,
        getConfiguredUserAgentsDirectory(config) ||
          getConfiguredUserPromptsDirectory(config),
        path.join(userDataRoot.fsPath, "prompts"),
      );
    }
    if (kind === "instruction") {
      return resolveConfiguredUri(
        workspaceUri,
        getConfiguredUserInstructionsDirectory(config),
        path.join(userDataRoot.fsPath, "instructions"),
      );
    }
    return resolveConfiguredUri(
      workspaceUri,
      getConfiguredUserPromptsDirectory(config),
      path.join(userDataRoot.fsPath, "prompts"),
    );
  }

  if (kind === "skill") {
    return resolveSkillsDirectoryUri(workspaceUri, config);
  }
  if (kind === "agent") {
    return resolveConfiguredUri(
      workspaceUri,
      getConfiguredWorkspaceAgentsDirectory(config),
      DEFAULT_WORKSPACE_AGENTS_DIRECTORY,
    );
  }
  if (kind === "instruction") {
    return resolveConfiguredUri(
      workspaceUri,
      getConfiguredWorkspaceInstructionsDirectory(config),
      DEFAULT_WORKSPACE_INSTRUCTIONS_DIRECTORY,
    );
  }
  if (kind === "prompt") {
    return resolveConfiguredUri(
      workspaceUri,
      getConfiguredWorkspacePromptsDirectory(config),
      DEFAULT_WORKSPACE_PROMPTS_DIRECTORY,
    );
  }
  if (kind === "hook") {
    return resolveConfiguredUri(
      workspaceUri,
      getConfiguredWorkspaceHooksDirectory(config),
      DEFAULT_WORKSPACE_HOOKS_DIRECTORY,
    );
  }
  if (kind === "mcp") {
    return resolveConfiguredUri(
      workspaceUri,
      getConfiguredWorkspaceMcpDirectory(config),
      DEFAULT_WORKSPACE_MCP_DIRECTORY,
    );
  }
  return vscode.Uri.joinPath(workspaceUri, ".github", `${kind}s`);
}

function getCreateResourceUri(
  workspaceUri: vscode.Uri,
  config: vscode.WorkspaceConfiguration,
  kind: ResourceKind,
  scope: CreateResourceScope,
  slug: string,
  customRoot?: vscode.Uri,
): vscode.Uri {
  const root = getResourceRootUri(
    workspaceUri,
    config,
    kind,
    scope,
    customRoot,
  );
  if (kind === "skill" || kind === "hook") {
    return vscode.Uri.joinPath(root, slug, getResourceFileName(kind, slug));
  }
  return vscode.Uri.joinPath(root, getResourceFileName(kind, slug));
}

function getCreateResourceTemplate(
  kind: ResourceKind,
  name: string,
  description: string,
): string {
  const frontmatterName = yamlString(name);
  const frontmatterDescription = yamlString(description);
  const bodyDescription = markdownText(description);

  switch (kind) {
    case "agent":
      return `---\ndescription: ${frontmatterDescription}\ntools: []\n---\n\n# ${name}\n\n## Role\n\nDescribe what this agent does.\n\n## Instructions\n\n- Keep responses focused on the requested task.\n- Ask for clarification only when the requirement cannot be inferred.\n`;
    case "instruction":
      return `---\napplyTo: "**"\n---\n\n# ${name}\n\n${bodyDescription}\n\n## Guidance\n\n- Add project or workflow-specific instructions here.\n`;
    case "prompt":
      return `---\ndescription: ${frontmatterDescription}\n---\n\n# ${name}\n\nDescribe the repeatable prompt workflow here.\n\n## Input\n\n- Define the expected input.\n\n## Output\n\n- Define the expected output.\n`;
    case "hook":
      return `# ${name}\n\n${bodyDescription}\n\n## When to use\n\nUse this hook when a repeatable automation should run around a workflow event.\n\n## Behavior\n\n- Describe the trigger.\n- Describe the action.\n- Describe expected success and failure handling.\n`;
    case "mcp":
      return `{
  "servers": {
    ${JSON.stringify(getMcpServerKey(name))}: {
      "type": "stdio",
      "command": "replace-with-command",
      "args": []
    }
  }
}
`;
    case "skill":
    default:
      return `---\nname: ${frontmatterName}\ndescription: ${frontmatterDescription}\nlicense: YOUR-LICENSE\nmetadata:\n  author: your-name\n  version: "1.0"\n---\n\n# ${name}\n\n## When to use this skill\n\nUse this skill when:\n- The user needs to...\n- Working with...\n- The task involves...\n\n## Instructions\n\n1. Step one\n2. Step two\n3. Step three\n\n## Examples\n\n\`\`\`\nAdd examples here\n\`\`\`\n`;
  }
}

export async function activate(
  context: vscode.ExtensionContext,
): Promise<AgentNinjaExtensionApi> {
  activeExtensionContext = context;
  registerLogger(context);
  logger.info("Agent Resources Ninja is now active!");
  setProtectedIndexMessage((indexPath) =>
    messages.localSkillIndexProtected(indexPath),
  );
  // Public repositories are read with git when the API cannot be used.
  registerPublicRepoReader(
    createGitSnapshotReader({
      // Only the user (or machine) value: a workspace must not choose what runs.
      gitPath: () =>
        chooseGitPath(
          vscode.workspace
            .getConfiguration("git")
            .inspect<unknown>("path")?.globalValue,
        ),
      log: (message) => logger.info(`[Resource Ninja] ${message}`),
      expectedRepoId: async (owner, repo) => {
        const index = await loadSkillIndex(context, { readOnly: true });
        const wanted = `https://github.com/${owner}/${repo}`.toLowerCase();
        return index.sources.find(
          (source) =>
            source.repoId !== undefined &&
            normalizeGitHubRepoUrl(source.url)
              .toLowerCase()
              .replace(/\.git$/, "") === wanted,
        )?.repoId;
      },
    }),
  );
  // Skill folder writes are shared with Agent Skills Ninja.
  setSkillFolderLocker((fsPath, task) =>
    withSkillFolderLock(fsPath, (lease) =>
      task({
        assertStillOwned: () => lease.assertStillOwned(),
        markSwap: (backupPath) =>
          writeSharedRecoveryMarker(fsPath, backupPath),
        clearSwap: (backupPath) =>
          removeSharedRecoveryMarker(fsPath, backupPath),
      }),
    ),
  );
  context.subscriptions.push({
    dispose: () => setSkillFolderLocker(undefined),
  });
  setRemovalSnapshot(async (fsPath) => {
    const approve = await approveAsShown([vscode.Uri.file(fsPath)]);
    return () => approve(() => false);
  });
  context.subscriptions.push({
    dispose: () => setRemovalSnapshot(undefined),
  });
  await publishBeacon(context);

  const currentGitignoreRoots = (): vscode.Uri[] =>
    (vscode.workspace.workspaceFolders || []).flatMap((folder) => {
      const config = vscode.workspace.getConfiguration(
        "resourceNinja",
        folder.uri,
      );
      return [
        resolveSkillsDirectoryUri(folder.uri, config),
        ...getConfiguredAdditionalSkillRoots(config).map((root) =>
          resolveConfiguredUri(folder.uri, root, root),
        ),
      ];
    });
  const storedGitignoreRoots = context.workspaceState.get<unknown>(
    "gitignoreManagedRoots",
    [],
  );
  const gitignoreInventory = createGitignoreInventory({
    initialRoots: [
      ...(Array.isArray(storedGitignoreRoots) ? storedGitignoreRoots : [])
        .filter(
          (value): value is string =>
            typeof value === "string" && path.isAbsolute(value),
        )
        .map((value) => vscode.Uri.file(value)),
      ...currentGitignoreRoots(),
    ],
    currentRoots: currentGitignoreRoots,
    reconcile: (current, previous) =>
      reconcileSkillGitignores(current, previous, vscode.workspace),
    save: (roots) =>
      context.workspaceState.update(
        "gitignoreManagedRoots",
        roots.map((root) => root.fsPath),
      ),
    onFailure: () => logger.warn("[Gitignore] inventory-update-failed"),
  });
  const gitignoreFailures = new Map<string, string>();
  context.subscriptions.push(
    new vscode.Disposable(
      observeGitignoreSynchronization((root, result) => {
        if (activeExtensionContext !== context) {
          return;
        }
        if (
          (result.status === "updated" || result.status === "unchanged") &&
          result.managedBlock
        ) {
          void gitignoreInventory.remember(root);
        }
        const key =
          process.platform === "win32"
            ? root.fsPath.toLowerCase()
            : root.fsPath;
        if (result.status !== "failed" && !result.warning) {
          gitignoreFailures.delete(key);
          return;
        }
        const reason = result.warning || result.reason || "io-failure";
        logger.warn(`[Gitignore] ${reason}`);
        const dedupeKey = `${reason}:${result.cleanup ? "cleanup" : "sync"}`;
        if (gitignoreFailures.get(key) === dedupeKey) {
          return;
        }
        gitignoreFailures.set(key, dedupeKey);
        const details = messages.actionShowDetails();
        const showFolder = messages.actionShowFolder();
        const showLock = messages.actionShowGitignoreLock();
        const actions =
          result.reason === "busy"
            ? [details, showLock, showFolder]
            : [details, showFolder];
        void vscode.window
          .showWarningMessage(
            formatGitignoreFailure(result, {
              rootLabel: root.fsPath,
              japanese: isJapanese(),
            }),
            ...actions,
          )
          .then(async (action) => {
            if (action === details) {
              logger.show();
            } else if (action === showFolder) {
              await vscode.commands.executeCommand("revealFileInOS", root);
            } else if (action === showLock) {
              await vscode.commands.executeCommand(
                "revealFileInOS",
                vscode.Uri.joinPath(root, GITIGNORE_LOCK_NAME),
              );
            }
          });
      }),
    ),
  );

  // GitHub 認証を初期化し、旧設定のトークンを SecretStorage へ移行
  initializeGitHubAuth(context);
  const logMigrationFailure = (error: unknown) =>
    logger.warn(
      `Failed to migrate GitHub token into SecretStorage: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  try {
    if (await migrateConfiguredGitHubTokenToSecretStorage()) {
      logger.info(
        "Migrated legacy resourceNinja.githubToken setting into SecretStorage.",
      );
    }
  } catch (migrationError) {
    logMigrationFailure(migrationError);
  }
  // Not awaited: an unanswered prompt must not hold back activation.
  void offerToRemoveLegacyPlaintextGitHubToken().catch(logMigrationFailure);
  void reportUnrestoredCopies(context).catch((error) =>
    logger.warn("[Resource Ninja] Failed to check held copies:", error),
  );

  context.subscriptions.push(
    new vscode.Disposable(() => {
      activeExtensionContext = undefined;
      void clearBeacon(context);
    }),
  );

  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];

  // 設定値のマイグレーション（旧フォーマット名 → 新フォーマット名）
  const formatMigrated = await migrateOutputFormatSetting(workspaceFolder?.uri);

  let skillIndex: SkillIndex | undefined;

  // 最近インストールしたスキル（🆕 表示用）
  const recentlyInstalled = new Set<string>();
  const recentlyInstalledResources = new Map<string, Skill>();
  const recentInstallTimeouts = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();

  // ステータスバーアイテム
  const statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Left,
    100,
  );
  context.subscriptions.push(statusBarItem);
  context.subscriptions.push(
    new vscode.Disposable(() => {
      for (const timeout of recentInstallTimeouts.values()) {
        clearTimeout(timeout);
      }
      recentInstallTimeouts.clear();
      recentlyInstalled.clear();
      recentlyInstalledResources.clear();
    }),
  );

  // 統合ワークスペーススキルビュー
  const workspaceProvider = new WorkspaceSkillsProvider(
    workspaceFolder?.uri,
    recentlyInstalled,
  );
  const browseProvider = new BrowseSkillsProvider(context, recentlyInstalled);
  const userResourcesProvider = new UserResourcesProvider(
    workspaceFolder?.uri,
    recentlyInstalled,
  );

  const resumeSessionId = `${process.pid}-${Math.random().toString(36).slice(2)}`;
  let rateLimitResumeTimer: ReturnType<typeof setTimeout> | undefined;
  let rateLimitResumeDisposed = false;
  let sourceUpdateInFlight = false;
  context.subscriptions.push(
    new vscode.Disposable(() => {
      rateLimitResumeDisposed = true;
      if (rateLimitResumeTimer) {
        clearTimeout(rateLimitResumeTimer);
        rateLimitResumeTimer = undefined;
      }
    }),
  );

  // One guard for the manual update, the startup stale refresh and the resume,
  // so the three cannot overlap and multiply the request load inside one host.
  const runExclusiveSourceUpdate = async <T>(
    run: () => Promise<T>,
  ): Promise<T | undefined> => {
    if (sourceUpdateInFlight) {
      logger.info(
        "[Source Index] Skipped a source update because another one is already running.",
      );
      return undefined;
    }
    sourceUpdateInFlight = true;
    try {
      return await run();
    } finally {
      sourceUpdateInFlight = false;
      // Event-driven rather than polled: whatever was waiting for the guard is
      // picked up here instead of re-arming a timer while the guard is held.
      void armRateLimitResumeTimer().catch((error) => {
        logger.warn(
          "[Source Index] Failed to re-arm the rate-limit resume timer:",
          error,
        );
      });
    }
  };

  const armRateLimitResumeTimer = async (): Promise<void> => {
    const record = await readRateLimitResumeRecord();
    if (rateLimitResumeTimer) {
      clearTimeout(rateLimitResumeTimer);
      rateLimitResumeTimer = undefined;
    }

    // Reading the record is async, so the host can be disposed meanwhile.
    const arming = planRateLimitResumeArming(record, {
      sessionId: resumeSessionId,
      claimStaleMs: RATE_LIMIT_RESUME_CLAIM_STALE_MS,
      disposed: rateLimitResumeDisposed,
    });
    if (arming.action === "skip") {
      return;
    }

    logger.info(
      `[Source Index] Rate-limit resume armed for ${record?.sourceIds.length} source(s) in ${Math.round(arming.delayMs / 1000)}s (not before ${record?.retryNotBefore}${arming.waitingOnForeignClaim ? ", waiting on another window's claim" : ""}).`,
    );
    rateLimitResumeTimer = setTimeout(() => {
      rateLimitResumeTimer = undefined;
      void tryResumeRateLimitedUpdate().catch((error) => {
        logger.warn("[Source Index] Rate-limit resume failed:", error);
      });
    }, arming.delayMs);
  };

  /** Merges a run into the resume record; returns it only when a retry is armed. */
  const recordSourceUpdateOutcome = async (
    result: {
      succeeded: readonly Source[];
      failures: readonly { entry: Source; error: unknown }[];
      skipped: readonly Source[];
      cancelled?: boolean;
    },
    origin: "manual" | "stale" = "manual",
  ): Promise<RateLimitResumeRecord | undefined> => {
    // A cancelled run stops early, but sources the rate limit already deferred
    // still wait for their retry; sources cancel skipped stay as they were.
    const ssoOwners = new Set(
      result.failures.map((failure) => getSsoDeferredOwner(failure.error)),
    );
    const planned = planRateLimitResume(
      result.failures,
      result.cancelled
        ? result.skipped.filter((source) =>
            ssoOwners.has(getSourceOwner(source) ?? ""),
          )
        : result.skipped,
    );
    const done = [
      ...result.succeeded,
      ...result.failures.map((failure) => failure.entry),
    ]
      .map((source) => source.id)
      .filter((id) => !planned?.retry[id]);
    try {
      const record = await updateRateLimitResumeRecord({
        done,
        deferred: planned,
        origin,
      });
      if (planned) {
        logger.warn(
          `[Source Index] Rate limit detected at ${planned.createdAt}; ${planned.sourceIds.length} source(s) deferred, the first until ${planned.retryNotBefore}.`,
        );
      }
      await armRateLimitResumeTimer();
      // Callers promise a retry only when one is actually armed.
      return planned && rateLimitResumeTimer ? record : undefined;
    } catch (error) {
      logger.warn("[Source Index] Failed to save the resume record:", error);
      return undefined;
    }
  };

  async function tryResumeRateLimitedUpdate(): Promise<void> {
    let pending = await readRateLimitResumeRecord();
    if (pending?.attempts) {
      // Automatic retry is spent; keep the store clean instead of re-reading a
      // record that no trigger is ever allowed to consume.
      // The owner is the record exactly as it was read; an unclaimed record has no claimant, and
      // naming this session instead would never match it, so the record (and this warning) stayed forever.
      await clearRateLimitResumeRecord({
        createdAt: pending.createdAt,
        claimedBy: pending.claimedBy,
      });
      logger.warn(
        "[Source Index] Automatic rate-limit resume is exhausted; run Update Index manually to finish the remaining sources.",
      );
      return;
    }

    // An automatic (stale) update never resumes once the user turned those off.
    if (
      pending &&
      getConfiguredStaleSourceIndexUpdateMode(
        vscode.workspace.getConfiguration("resourceNinja"),
      ) === "never"
    ) {
      const record = pending;
      const stale = record.sourceIds.filter(
        (id) => getRateLimitResumeEntry(record, id).origin !== "manual",
      );
      if (stale.length > 0) {
        pending = await updateRateLimitResumeRecord({
          done: stale,
          origin: "manual",
        });
        logger.info(
          "[Source Index] Dropped the deferred stale update: stale updates are set to never.",
        );
        if (!pending) {
          return;
        }
      }
    }

    // The claim is taken inside the guard, so a rejected run never leaves the
    // record claimed with nothing running.
    await runExclusiveSourceUpdate(async () => {
      const claimed = await claimRateLimitResumeRecord(resumeSessionId);
      if (!claimed) {
        return;
      }

      let claimLost = false;
      const heartbeat = setInterval(() => {
        void renewRateLimitResumeClaim(resumeSessionId, claimed.createdAt).then(
          (renewed) => {
            if (!renewed) {
              // Another window owns the record now; stop touching shared state.
              claimLost = true;
              clearInterval(heartbeat);
              logger.warn(
                "[Source Index] Lost the rate-limit resume claim; this window will not update the shared record.",
              );
            }
          },
        );
      }, RATE_LIMIT_RESUME_CLAIM_STALE_MS / 3);

      // Only the sources whose own time has come; the others stay pending.
      const due = claimed.sourceIds.filter(
        (id) =>
          Date.parse(getRateLimitResumeEntry(claimed, id).notBefore) <=
          Date.now(),
      );
      try {
        if (!skillIndex) {
          skillIndex = await loadSkillIndex(context);
        }
        const knownIds = new Set(skillIndex.sources.map((source) => source.id));
        const sourceIds = due.filter((id) => knownIds.has(id));
        if (sourceIds.length === 0) {
          if (!claimLost) {
            await finishRateLimitResume(resumeSessionId, claimed, due);
          }
          return;
        }

        logger.info(
          `[Source Index] Resuming ${sourceIds.length} rate-limited source(s) at ${new Date().toISOString()} (deferred since ${claimed.createdAt}, not before ${claimed.retryNotBefore}).`,
        );
        // Window-location progress: the user did not start this run, so it must
        // be visible without stealing focus.
        const result = await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Window,
            title: formatRateLimitResumeProgress(sourceIds.length),
          },
          async () =>
            updateIndexFromSourcesWithResult(
              context,
              skillIndex!,
              undefined,
              // Non-forced so a source another window already refreshed is not rescanned.
              { forceScan: false, sourceIds },
            ),
        );
        skillIndex = result.index;
        browseProvider.refresh();

        if (claimLost) {
          return;
        }

        const manual = due.some(
          (id) => getRateLimitResumeEntry(claimed, id).origin === "manual",
        );
        // Each tried source has used its one automatic try. Sources the limit
        // skipped were never tried, so they wait for their new time instead.
        const skippedIds = new Set(result.skipped.map((source) => source.id));
        await finishRateLimitResume(
          resumeSessionId,
          claimed,
          due.filter((id) => !skippedIds.has(id)),
          planRateLimitResume(result.failures, result.skipped)?.retry,
        );
        if (planRateLimitResume(result.failures, result.skipped)) {
          logger.warn(
            "[Source Index] The resume hit the rate limit again; the tried sources get no further automatic retry.",
          );
        }
        logger.info(
          `[Source Index] Resume completed: ${result.succeeded.length} succeeded, ${result.failures.length} failed.`,
        );
        if (result.succeeded.length > 0 && manual) {
          void vscode.window.showInformationMessage(
            formatRateLimitResumeOutcome("recovered", result.succeeded.length),
          );
        }
        if (result.failures.length > 0) {
          await reportResumeFailure(result.failures, result.skipped);
        }
      } catch (error) {
        logger.warn("[Source Index] Rate-limit resume failed:", error);
        // Left due and claimed by this window, it would resume again at once.
        if (!claimLost) {
          await finishRateLimitResume(resumeSessionId, claimed, due).catch(
            (finishError) =>
              logger.warn(
                "[Source Index] Failed to close the resume record:",
                finishError,
              ),
          );
        }
        if (
          await takeAutomaticNotice(
            getGitHubFailureCauseKey(error, claimed.sourceIds.join(",")),
          )
        ) {
          void vscode.window.showWarningMessage(
            messages.rateLimitResumeFailed(
              due.length,
              due.slice(0, 3).join(", "),
              formatSourceUpdateFailureReason(error),
            ),
          );
        }
      } finally {
        clearInterval(heartbeat);
      }
    });
  }

  async function takeAutomaticNotice(cause: string): Promise<boolean> {
    const { state, show } = takeDailyNotice(
      context.globalState.get(AUTO_FAILURE_NOTICE_KEY),
      cause,
      getLocalDateString(),
    );
    await context.globalState.update(AUTO_FAILURE_NOTICE_KEY, state);
    return show;
  }

  // Not awaited by callers: an unanswered notification must not hold the update
  // guard, or "Retry now" would be refused as busy.
  async function showSsoRateLimitNotice(
    error: GitHubResponseError,
    source: { name: string; url: string },
    retryAt: string | undefined,
    retryNow: () => unknown,
  ): Promise<void> {
    const owner =
      source.url.match(/github\.com\/([^/]+)/i)?.[1] ??
      error.rootCauseOwner ??
      "";
    const authorize = messages.actionAuthorizeSso();
    const copy = messages.actionCopyCommand();
    const retry = messages.actionRetryNow();
    const details = messages.actionShowFailureDetails();
    // A classic PAT is authorized by the link; gh and app tokens need a new grant.
    const needsRefresh = error.ssoCredential !== "classic-pat";
    const text = [
      messages.ssoRateLimitFailed(source.name, owner),
      retryAt
        ? messages.ssoRateLimitRetryAt(
            formatSourceIndexResetAt(retryAt, isJapanese() ? "ja" : "en"),
          )
        : messages.ssoRateLimitUpdateManually(),
      ...(needsRefresh
        ? [messages.ssoSessionSteps(GH_SSO_REFRESH_COMMAND)]
        : []),
    ].join(isJapanese() ? "" : " ");
    try {
      for (;;) {
        const action = await vscode.window.showWarningMessage(
          text,
          ...(error.ssoAuthorizationUrl ? [authorize] : []),
          ...(needsRefresh ? [copy] : []),
          retry,
          details,
        );
        // A click closes the notification, so show it again until the retry.
        if (action === authorize && error.ssoAuthorizationUrl) {
          // The credential may be authorized right after this, so stop suppressing it.
          resetGitHubCredentialBlocklist();
          await vscode.env.openExternal(
            vscode.Uri.parse(error.ssoAuthorizationUrl),
          );
          continue;
        }
        if (action === copy) {
          await vscode.env.clipboard.writeText(GH_SSO_REFRESH_COMMAND);
          continue;
        }
        if (action === retry) {
          // `gh auth refresh` issues a new token; do not retry with the cached one.
          resetGhCliTokenState();
          await retryNow();
        } else if (action === details) {
          logger.show(true);
        }
        return;
      }
    } catch (failure) {
      // Callers do not await this, so a failed "Retry now" must report itself.
      logger.warn("[Source Index] The notice action failed:", failure);
      void vscode.window.showErrorMessage(
        messages.updateFailed(formatSourceUpdateFailureReason(failure)),
      );
    }
  }

  /** "Retry now" is a manual action, so its outcome is always shown. */
  async function retrySourcesNow(sourceIds: string[]): Promise<void> {
    if (!skillIndex) {
      skillIndex = await loadSkillIndex(context);
    }
    const result = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: messages.updatingIndex(),
        cancellable: true,
      },
      async (progress, token) =>
        runExclusiveSourceUpdate(() =>
          updateIndexFromSourcesWithResult(context, skillIndex!, progress, {
            forceScan: true,
            sourceIds,
            isCancelled: () => token.isCancellationRequested,
          }),
        ),
    );
    if (!result) {
      void vscode.window.showInformationMessage(formatSourceUpdateBusyNotice());
      return;
    }
    const before = skillIndex;
    skillIndex = result.index;
    browseProvider.refresh();
    await forgetRecoveredSourceFailures(before!, skillIndex);
    const record = await recordSourceUpdateOutcome(result);
    if (result.cancelled) {
      return;
    }
    if (result.failures.length === 0) {
      void vscode.window.showInformationMessage(
        messages.staleSourceIndexUpdated(
          result.succeeded.length,
          sourceIds.length,
        ),
      );
      return;
    }
    const rest = await showSsoRateLimitNotices(result, record);
    if (rest.failures.length === 0) {
      return;
    }
    const details = messages.actionShowDetails();
    void vscode.window
      .showWarningMessage(
        messages.staleSourceIndexPartialFailed(
          result.succeeded.length,
          rest.failures.length,
          sourceIds.length,
          rest.failures
            .slice(0, 3)
            .map((failure) => getSourceUpdateDisplayName(failure.entry))
            .join(", "),
          formatSourceUpdateFailureReason(rest.failures[0].error),
          rest.skipped.length,
        ),
        details,
      )
      .then((action) => {
        if (action === details) {
          logger.show(true);
        }
      });
  }

  /**
   * One notice per owner that SSO pushed onto the anonymous limit; returns the
   * other failures and skipped sources, which need their own report.
   */
  async function showSsoRateLimitNotices(
    result: {
      failures: readonly { entry: Source; error: unknown }[];
      skipped: readonly Source[];
    },
    record: RateLimitResumeRecord | undefined,
    allow?: (error: unknown, sourceId: string) => Promise<boolean>,
  ): Promise<{
    failures: { entry: Source; error: unknown }[];
    skipped: Source[];
  }> {
    const owners = new Set<string>();
    for (const failure of result.failures) {
      const owner = getSsoDeferredOwner(failure.error);
      if (!owner || owners.has(owner)) {
        continue;
      }
      owners.add(owner);
      const ids = [
        ...result.failures
          .filter((other) => getSsoDeferredOwner(other.error) === owner)
          .map((other) => other.entry),
        ...result.skipped.filter((source) => getSourceOwner(source) === owner),
      ].map((source) => source.id);
      if (allow && !(await allow(failure.error, failure.entry.id))) {
        continue;
      }
      void showSsoRateLimitNotice(
        failure.error as GitHubResponseError,
        failure.entry,
        record?.sourceIds.includes(failure.entry.id)
          ? getRateLimitResumeEntry(record, failure.entry.id).notBefore
          : undefined,
        () => retrySourcesNow(ids),
      );
    }
    return {
      failures: result.failures.filter(
        (failure) => !getSsoDeferredOwner(failure.error),
      ),
      skipped: result.skipped.filter(
        (source) => !owners.has(getSourceOwner(source) ?? ""),
      ),
    };
  }

  /** A resume runs on its own, so its failures are reported once a day per cause. */
  async function reportResumeFailure(
    failures: readonly { entry: Source; error: unknown }[],
    skipped: readonly Source[],
  ): Promise<void> {
    const rest = await showSsoRateLimitNotices(
      { failures, skipped },
      undefined,
      (error, sourceId) =>
        takeAutomaticNotice(getGitHubFailureCauseKey(error, sourceId)),
    );
    const first = rest.failures[0];
    if (
      !first ||
      !(await takeAutomaticNotice(
        getGitHubFailureCauseKey(first.error, first.entry.id),
      ))
    ) {
      return;
    }
    const rateLimitedAgain =
      isGitHubResponseError(first.error) && first.error.kind === "rate-limit";
    const details = messages.actionShowDetails();
    void vscode.window
      .showWarningMessage(
        rateLimitedAgain
          ? formatRateLimitResumeOutcome("rate-limited-again", 0)
          : messages.rateLimitResumeFailed(
              rest.failures.length,
              rest.failures
                .slice(0, 3)
                .map((failure) => getSourceUpdateDisplayName(failure.entry))
                .join(", "),
              formatSourceUpdateFailureReason(first.error),
            ),
        details,
      )
      .then((action) => {
        if (action === details) {
          logger.show(true);
        }
      });
  }

  const refreshInstructionSync = async (): Promise<void> => {
    workspaceProvider.refresh();
    userResourcesProvider.refresh();
    browseProvider.refresh();

    if (!workspaceFolder) {
      return;
    }

    const config = vscode.workspace.getConfiguration("resourceNinja");
    if (
      getConfiguredAutoUpdateInstruction(config) &&
      isInstructionTargetEnabled(config)
    ) {
      await updateInstructionFile(workspaceFolder.uri, context);
    }
  };

  subscribeOwnershipChanges(context, refreshInstructionSync);

  function markRecentlyInstalled(skill: Skill): void {
    const keys = getResourceIdentityKeys(skill);
    for (const key of keys) {
      const existingTimeout = recentInstallTimeouts.get(key);
      if (existingTimeout) {
        clearTimeout(existingTimeout);
      }

      recentlyInstalled.add(key);
      recentlyInstalledResources.set(key, skill);
    }

    const timeout = setTimeout(() => {
      let changed = false;
      for (const key of keys) {
        recentInstallTimeouts.delete(key);
        recentlyInstalledResources.delete(key);
        changed = recentlyInstalled.delete(key) || changed;
      }
      if (changed) {
        workspaceProvider.refresh();
        browseProvider.refresh();
        userResourcesProvider.refresh();
      }
    }, 15000);

    for (const key of keys) {
      recentInstallTimeouts.set(key, timeout);
    }

    workspaceProvider.refresh();
    browseProvider.refresh();
    userResourcesProvider.refresh();
  }

  function shouldAutoUpdateInstructionForSkill(
    skill: Skill,
    installTarget: { targetScope: InstallTargetScope },
  ): boolean {
    if (getResourceKind(skill) !== "skill") {
      return false;
    }
    return canInstructionSyncForTarget(installTarget);
  }

  function canInstructionSyncForTarget(installTarget: {
    targetScope: InstallTargetScope;
  }): boolean {
    return (
      installTarget.targetScope === "workspace" ||
      installTarget.targetScope === "userData" ||
      installTarget.targetScope === "globalHome"
    );
  }

  function getInstalledPluginId(resource: {
    remotePath?: string;
    relativePath?: string;
    fullPath?: string;
  }): string | undefined {
    return (
      getPluginIdFromPath(resource.remotePath) ||
      getPluginIdFromPath(resource.relativePath) ||
      getPluginIdFromPath(resource.fullPath)
    );
  }

  function getSourceDisplayName(index: SkillIndex, sourceId: string): string {
    return (
      index.sources.find((source: Source) => source.id === sourceId)?.name ||
      sourceId
    );
  }

  function getSourceRefreshSummary(
    index: SkillIndex,
    sourceIds: Array<string | undefined>,
  ): string {
    const knownSourceIds = Array.from(
      new Set(sourceIds.filter(isKnownIndexedSourceId)),
    );
    if (knownSourceIds.length === 0) {
      return isJapanese() ? "全インデックス" : "the full index";
    }
    if (knownSourceIds.length === 1) {
      return getSourceDisplayName(index, knownSourceIds[0]);
    }
    return isJapanese()
      ? `${knownSourceIds.length} 個の該当ソース`
      : `${knownSourceIds.length} affected sources`;
  }

  async function refreshIndexForKnownSources(
    index: SkillIndex,
    sourceIds: Array<string | undefined>,
    reasonLabel?: string,
    failures?: Map<string, unknown>,
  ): Promise<SkillIndex> {
    const refreshed = await refreshKnownSourceIndexes(
      index,
      sourceIds,
      reasonLabel,
      failures,
    );
    await forgetRecoveredSourceFailures(index, refreshed);
    return refreshed;
  }

  async function refreshKnownSourceIndexes(
    index: SkillIndex,
    sourceIds: Array<string | undefined>,
    reasonLabel?: string,
    failures?: Map<string, unknown>,
  ): Promise<SkillIndex> {
    const requestedIds = Array.from(
      new Set(sourceIds.filter(isKnownIndexedSourceId)),
    );
    const registeredIds = new Set(index.sources.map((source) => source.id));
    const knownSourceIds = requestedIds.filter((id) => registeredIds.has(id));
    const unregistered = requestedIds.filter((id) => !registeredIds.has(id));
    if (unregistered.length > 0) {
      logger.warn(
        `[Resource Ninja] Skipped refreshing unregistered source(s): ${unregistered.join(", ")}`,
      );
      // Only unknown sources were asked for; refreshing everything cannot find them.
      if (knownSourceIds.length === 0) {
        return index;
      }
    }

    if (knownSourceIds.length === 0) {
      return vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: isJapanese() ? "インデックスを更新中..." : "Updating index...",
          cancellable: false,
        },
        async (progress) => updateIndexFromSources(context, index, progress),
      );
    }

    if (knownSourceIds.length === 1) {
      const sourceId = knownSourceIds[0];
      const sourceLabel = getSourceDisplayName(index, sourceId);
      return vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: reasonLabel
            ? isJapanese()
              ? `${reasonLabel} のため ${sourceLabel} を更新中...`
              : `Updating ${sourceLabel} for ${reasonLabel}...`
            : messages.updatingSource(sourceLabel),
          cancellable: false,
        },
        async (progress) =>
          updateIndexFromSingleSource(context, index, sourceId, progress, {
            forceScan: true,
          }),
      );
    }

    return vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: isJapanese()
          ? "該当ソースのインデックスを更新中..."
          : "Updating affected source indexes...",
        cancellable: false,
      },
      async (progress) => {
        let nextIndex = index;
        let completed = 0;
        for (const sourceId of knownSourceIds) {
          progress.report({
            message: `${getSourceDisplayName(nextIndex, sourceId)} (${completed + 1}/${knownSourceIds.length})`,
            increment: 100 / knownSourceIds.length,
          });
          try {
            const quotaStop = getQuotaStopError();
            if (quotaStop) {
              throw quotaStop;
            }
            nextIndex = await updateIndexFromSingleSource(
              context,
              nextIndex,
              sourceId,
              progress,
              { forceScan: true },
            );
          } catch (error) {
            logger.warn(
              `[Resource Ninja] Failed to refresh source ${sourceId}:`,
              error,
            );
            failures?.set(sourceId, error);
            if (isGitHubResponseError(error) && error.kind === "rate-limit") {
              for (const rest of knownSourceIds.slice(completed + 1)) {
                failures?.set(rest, error);
              }
              break;
            }
          }
          completed++;
        }
        return nextIndex;
      },
    );
  }

  /** Hooks run commands on their own once installed, so say so before writing them. */
  async function confirmHookInstall(skills: Skill[]): Promise<boolean> {
    const hooks = skills.filter((skill) => getResourceKind(skill) === "hook");
    if (hooks.length === 0) {
      return true;
    }
    const ja = isJapanese();
    const confirm = ja ? "hook をインストール" : "Install Hook";
    const names = hooks
      .slice(0, 5)
      .map((hook) => `${hook.name} (${hook.source})`)
      .join("\n");
    return (
      (await vscode.window.showWarningMessage(
        ja
          ? `hook はコマンドを自動で実行します（${hooks.length} 件）`
          : `Hooks run commands automatically (${hooks.length})`,
        {
          modal: true,
          detail: ja
            ? `${names}\n\nインストールすると hooks.json に登録され、エージェントの操作に合わせて確認なしにこの PC でコマンドが実行されます。内容を確認し、信頼できる配布元の hook だけをインストールしてください。`
            : `${names}\n\nInstalling registers them in hooks.json, after which their commands run on this machine during agent actions without asking again. Review the contents and install hooks only from sources you trust.`,
        },
        confirm,
      )) === confirm
    );
  }

  async function createUpstreamOptions(): Promise<InstalledUpstreamOptions> {
    const token = await getGitHubToken();
    return {
      token,
      redirectCache: new Map(),
      resolveBranch: (source, remotePath) =>
        getSourceBranch(source, token, remotePath, true),
    };
  }

  /**
   * A failed index refresh must not abort the reinstall that asked for it.
   * `failures` receives every source that could not be refreshed.
   */
  async function refreshIndexForRecovery(
    index: SkillIndex,
    sourceIds: Array<string | undefined>,
    reasonLabel?: string,
    failures: Map<string, unknown> = new Map(),
  ): Promise<SkillIndex> {
    let next = index;
    try {
      next = await refreshIndexForKnownSources(
        index,
        sourceIds,
        reasonLabel,
        failures,
      );
    } catch (error) {
      for (const id of sourceIds.filter(isKnownIndexedSourceId)) {
        failures.set(id, error);
      }
    }
    if (failures.size > 0) {
      const [error] = failures.values();
      logger.warn("[Resource Ninja] Index refresh failed:", error);
      void vscode.window.showWarningMessage(
        isJapanese()
          ? `インデックスを更新できませんでした（${failures.size} 件のソース）: ${formatSourceUpdateFailureReason(error)}`
          : `Could not update the index (${failures.size} source(s)): ${formatSourceUpdateFailureReason(error)}`,
      );
    }
    return next;
  }

  /** States what an index update cannot fix and proposes, never applies, a replacement. */
  async function showUnresolvableResources(
    index: SkillIndex,
    entries: Array<{
      meta: InstalledUpstreamMeta;
      status: UpstreamStatus | "unregistered";
    }>,
    options: InstalledUpstreamOptions,
  ): Promise<void> {
    const ja = isJapanese();
    const described = entries.map(({ meta, status }) =>
      describeUnresolvedResource(meta.name, status, ja),
    );
    let replacementUrl: string | undefined;
    let commitUrl: string | undefined;
    for (const [position, { meta, status }] of entries.entries()) {
      const commit =
        typeof status === "object" && "commitUrl" in status
          ? status.commitUrl
          : undefined;
      commitUrl ??= commit;
      logger.info(
        `[Resource Ninja] ${described[position]}${commit ? ` ${commit}` : ""}`,
      );
      if (
        !replacementUrl &&
        typeof status === "object" &&
        status.kind === "renamed"
      ) {
        const location = await locateInstalledResource(index, meta, options);
        if (location) {
          replacementUrl = `https://github.com/${location.owner}/${location.repo}/tree/${encodeGitRefForPath(location.ref)}/${encodeGitHubPathForUrl(status.to)}`;
        }
      }
    }

    const detailAction = messages.actionShowDetails();
    const replacementAction = ja ? "新しい場所を開く" : "Open Replacement";
    const commitAction = ja ? "コミットを開く" : "Open Commit";
    const listed = `${described.slice(0, 3).join(", ")}${described.length > 3 ? "..." : ""}`;
    const action = await vscode.window.showWarningMessage(
      ja
        ? `インデックスを更新しても解決しないリソースがあります: ${listed}`
        : `Updating the index cannot resolve: ${listed}`,
      detailAction,
      ...(replacementUrl ? [replacementAction] : []),
      ...(commitUrl ? [commitAction] : []),
    );
    if (action === detailAction) {
      logger.show(true);
    } else if (action === replacementAction && replacementUrl) {
      await vscode.env.openExternal(vscode.Uri.parse(replacementUrl));
    } else if (action === commitAction && commitUrl) {
      await vscode.env.openExternal(vscode.Uri.parse(commitUrl));
    }
  }

  /** Splits missing items into those an index update may fix and those it cannot. */
  async function classifyMissingResources<T extends InstalledUpstreamMeta>(
    index: SkillIndex,
    metas: T[],
    options: InstalledUpstreamOptions,
  ): Promise<{
    updatable: T[];
    unresolvable: Array<{ meta: T; status: UpstreamStatus | "unregistered" }>;
  }> {
    const updatable: T[] = [];
    const unresolvable: Array<{
      meta: T;
      status: UpstreamStatus | "unregistered";
    }> = [];
    for (const meta of metas) {
      const status = await getInstalledUpstreamStatus(index, meta, options);
      if (status === "unregistered" || isUnresolvableStatus(status)) {
        unresolvable.push({ meta, status });
      } else {
        updatable.push(meta);
      }
    }
    return { updatable, unresolvable };
  }

  /** The new name or path when upstream renamed or replaced this installed skill. */
  async function findSkillReassignment(
    index: SkillIndex,
    meta: InstalledUpstreamMeta,
    options: InstalledUpstreamOptions,
  ): Promise<string | undefined> {
    const remotePath = normalizeInstalledRemotePath(meta.remotePath);
    const indexed = getIndexResources(index).find(
      (skill: Skill) =>
        getResourceKind(skill) === "skill" &&
        skill.source === meta.source &&
        normalizeInstalledRemotePath(skill.path) === remotePath,
    );
    return findReassignment(index, meta, indexed?.name, options);
  }

  /** Reinstalling a reassigned item would replace it, so the user decides. */
  async function confirmReassignedReinstall(
    entries: Array<{ name: string; reassignedTo: string }>,
  ): Promise<boolean> {
    const ja = isJapanese();
    const confirm = ja ? "それでも再インストール" : "Reinstall Anyway";
    const keep = ja ? "今のまま残す" : "Keep Them";
    const listed = entries
      .slice(0, 5)
      .map((entry) => `${entry.name} → ${entry.reassignedTo}`)
      .join("\n");
    const more = entries.length > 5 ? "\n..." : "";
    return (
      (await vscode.window.showWarningMessage(
        ja
          ? `${entries.length} 件は配布元で改名されたか、同じ場所が別の内容になっています`
          : `${entries.length} item(s) were renamed or replaced upstream`,
        {
          modal: true,
          detail: ja
            ? `${listed}${more}\n\n再インストールすると別の内容に置き換わる可能性があります。キャンセルするとこれらは保留します。`
            : `${listed}${more}\n\nReinstalling could replace them with different content. Cancel keeps them as they are.`,
        },
        keep,
        confirm,
      )) === confirm
    );
  }

  const runInBulkGate = createBulkGate(() => {
    void vscode.window.showInformationMessage(
      isJapanese()
        ? "別の一括処理が実行中、または確認中です。終わってからもう一度実行してください。"
        : "Another bulk operation is running or waiting for confirmation. Try again when it finishes.",
    );
  });

  /** Lists upstream files for edit checks, sharing one snapshot per commit. */
  function createUpstreamFileLister() {
    let resolver: ReturnType<typeof createRevisionResolver> | undefined;
    return async (revision: SourceRevision) => {
      if (getLowGitHubQuota()) {
        throw Object.assign(new Error("GitHub quota is low"), {
          kind: "rate-limit",
        });
      }
      resolver ??= createRevisionResolver(await getGitHubToken());
      return resolver.listFiles(revision);
    };
  }

  /** Whether reinstalling would discard something the user changed. */
  async function checkInstalledEdits(
    fullPath: string | undefined,
    kind: ResourceKind | undefined,
    listFiles: (revision: SourceRevision) => Promise<RevisionFile[]>,
  ): Promise<{ state: BulkEditState; error?: unknown }> {
    if (!fullPath || !kind) {
      return { state: "unverified" };
    }
    const { targetUri, isDirectoryTarget } = getInstalledResourceTargets(
      kind,
      fullPath,
    );
    const unsaved = vscode.workspace.textDocuments.some(
      (document) =>
        document.isDirty &&
        document.uri.scheme === "file" &&
        isOpenDocumentWithin(targetUri.fsPath, document.uri.fsPath),
    );
    if (unsaved) {
      return { state: "edited" };
    }
    const meta = await readJsonObject<SkillMeta>(
      vscode.Uri.file(getResourceMetadataPath(fullPath, kind)),
    );
    if (meta.status !== "loaded") {
      return { state: "unverified" };
    }
    // 独自の説明（When to Use）は入れ直すと消えるので、編集とみなす
    if (meta.value.customWhenToUse) {
      return { state: "edited" };
    }
    // A broken copy is what a reinstall repairs.
    if (meta.value.incomplete) {
      return { state: "clean" };
    }
    let failure: unknown;
    const state = await detectLocalEdits({
      target: targetUri,
      isDirectory: isDirectoryTarget,
      revision: parseSourceRevision(meta.value.sourceRevision),
      listFiles,
      onListError: (error) => {
        failure = error;
      },
    });
    return { state, error: failure };
  }

  function getVerificationFailureCause(error: unknown): string {
    const ja = isJapanese();
    switch (classifyReinstallFailure(error)) {
      case "rate-limit":
        return ja ? "GitHub のレート制限" : "GitHub rate limit";
      case "server-error":
        return ja ? "GitHub のサーバーエラー" : "GitHub server error";
      case "auth-required":
      case "sso-required":
      case "classic-pat-forbidden":
        return ja
          ? "GitHub の認証が必要です"
          : "GitHub authentication is required";
      default:
        return ja ? "GitHub に接続できません" : "GitHub could not be reached";
    }
  }

  async function confirmEditedReinstall(
    entries: Array<{ name: string; state: BulkEditState }>,
  ): Promise<"overwrite" | "skip" | undefined> {
    const ja = isJapanese();
    const overwrite = ja
      ? "上書きして再インストール"
      : "Overwrite and Reinstall";
    const skip = ja
      ? "該当リソースを除いて再インストール"
      : "Reinstall Without Them";
    const listed = entries
      .slice(0, 10)
      .map((entry) =>
        entry.state === "edited"
          ? entry.name
          : ja
            ? `${entry.name}（未確認）`
            : `${entry.name} (not verified)`,
      )
      .join("\n");
    const choice = await vscode.window.showWarningMessage(
      ja
        ? `${entries.length} 個のリソースにローカル編集がある（または確認できない）ようです。再インストールで上書きしますか？`
        : `${entries.length} resource(s) have local edits (or could not be checked). Overwrite them when reinstalling?`,
      { modal: true, detail: entries.length > 10 ? `${listed}\n...` : listed },
      // The first button is the default for Enter, so keeping edits comes first.
      skip,
      overwrite,
    );
    return choice === overwrite
      ? "overwrite"
      : choice === skip
        ? "skip"
        : undefined;
  }

  /** The folder `uninstallSkill` removes, which is what the edit check must see. */
  async function getSkillRemovalPath(
    meta: SkillMeta,
    wsFolder: vscode.WorkspaceFolder,
  ): Promise<string> {
    return vscode.Uri.joinPath(
      await resolveSkillUninstallUri(meta.name, wsFolder.uri),
      "SKILL.md",
    ).fsPath;
  }

  async function reinstallSkillForBulk(
    meta: SkillMeta,
    index: SkillIndex,
    wsFolder: vscode.WorkspaceFolder,
  ): Promise<ReinstallBatchRecord<InstallSkillResult>> {
    const skill = findIndexedSkillForInstalledMeta(index, meta);
    if (!skill) {
      return createUnstartedReinstallRecord<InstallSkillResult>(
        meta.name,
        "not-found",
        "skill",
      );
    }
    const task: ReinstallTask<InstallSkillResult> = {
      name: meta.name,
      resourceKind: "skill",
      exclusive: lockSkillFolderFor(() =>
        resolveSkillUninstallUri(meta.name, wsFolder.uri),
      ),
      preserve: async () =>
        holdReinstallCopy(context, [
          await resolveSkillUninstallUri(meta.name, wsFolder.uri),
        ], true),
      remove: async () => {
        await uninstallSkill(meta.name, wsFolder.uri);
      },
      install: async () => {
        const installResult = await installSkill(skill, wsFolder.uri, context, {
          suppressRecoveryPrompt: true,
          previousDescriptions: meta,
        });
        if (!installWasClean(installResult)) {
          throw new ReinstallAttemptError(
            installResult.transientCause ?? "incomplete",
            `Incomplete install: ${meta.name}`,
          );
        }
        return installResult;
      },
    };
    const result = await runReinstallTask(task);
    if (result.success) {
      markRecentlyInstalled(skill);
    } else {
      logger.error(
        `Failed to reinstall ${meta.name} (${result.failureKind || "other"})`,
        result.error,
      );
    }
    return { task, result };
  }

  interface BulkReinstallRequest<T> {
    /** Names the run in result messages. */
    scopeLabel: string;
    progressTitle: string;
    items: readonly T[];
    name(item: T): string;
    kind(item: T): ResourceKind | undefined;
    meta(item: T): InstalledUpstreamMeta;
    findInIndex(index: SkillIndex, item: T): Skill | undefined;
    /** The installed SKILL.md or file that the reinstall replaces. */
    installedPath(item: T): string | undefined | Promise<string | undefined>;
    runOne(
      item: T,
      index: SkillIndex,
    ): Promise<ReinstallBatchRecord<InstallSkillResult> | undefined>;
    /** Left as it is and not counted as a failure. */
    hasNothingToDo?(item: T, index: SkillIndex): boolean;
    /** False for automatic callers: no questions, edited items are skipped. */
    interactive: boolean;
    /** Slow lookups the callbacks need; runs after progress is on screen. */
    prepare?(): Promise<void>;
    /** Refreshes views and outputs; also runs after a retry. */
    afterRun(): Promise<void>;
    successMessage?(success: number, total: number, localOnly: number): string;
  }

  /**
   * The one path for every bulk reinstall. Progress is shown before anything is
   * looked up, only modal questions are asked, and result notifications are
   * never awaited.
   */
  async function runBulkReinstall<T>(
    request: BulkReinstallRequest<T>,
  ): Promise<boolean> {
    const outcome = await runInBulkGate(() => performBulkReinstall(request));
    if (!outcome) {
      return false;
    }
    const { run, targets, skipped, index, approvals } = outcome;
    await request.afterRun();

    const nothingToDo = (items: readonly T[]) =>
      items.filter((item) => request.hasNothingToDo?.(item, index)).length;
    const skippedNote =
      skipped > 0
        ? isJapanese()
          ? ` ローカル編集などがある ${skipped} 個はそのままです。`
          : ` ${skipped} with local edits were left as they are.`
        : "";
    const report = (
      records: ReinstallBatchRecord<InstallSkillResult>[],
      allowRetry: boolean,
    ): boolean => {
      const success = records.filter((record) => record.result.success).length;
      const failed = records
        .filter(
          (record) =>
            !record.result.success && record.result.failureKind !== "cancelled",
        )
        .map((record) => record.task.name);
      const { completed, cancelled, rateLimited } = run;
      if (failed.length === 0 && !cancelled && !rateLimited) {
        const message = request.successMessage?.(
          success,
          targets.length,
          nothingToDo(targets),
        );
        if (message) {
          void vscode.window.showInformationMessage(`${message}${skippedNote}`);
        }
        return true;
      }
      const total = cancelled
        ? completed - nothingToDo(targets.slice(0, completed))
        : targets.length - nothingToDo(targets);
      const retryable =
        allowRetry &&
        !rateLimited &&
        records.some(
          (record) =>
            record.result.stage === "install" &&
            isReinstallRetryable(record.result.failureKind),
        );
      showReinstallBatchFailure(
        `${getBatchFailureMessage(
          request.scopeLabel,
          success,
          total,
          failed,
        )}${cancelled ? getBatchCancellationSuffix(completed, targets.length) : ""}${rateLimited ? getBatchRateLimitSuffix(completed, targets.length) : ""}${getReinstallRecoverySuffix(records)}${skippedNote}`,
        records,
        retryable
          ? async () => {
              const retried = await runInBulkGate(() =>
                Promise.resolve(
                  vscode.window.withProgress(
                    {
                      location: vscode.ProgressLocation.Notification,
                      title: request.progressTitle,
                    },
                    async () => {
                      // Restored copies must still match what was checked.
                      const releases = approvals.map((approve) => approve(() => false));
                      return retryReinstallBatch(records).finally(() =>
                        releases.forEach((release) => release()),
                      );
                    },
                  ),
                ),
              );
              if (retried) {
                await request.afterRun();
                report(retried, false);
              }
            }
          : undefined,
      );
      return false;
    };
    return report(run.records, request.interactive);
  }

  async function performBulkReinstall<T>(request: BulkReinstallRequest<T>) {
    return vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: request.progressTitle,
        cancellable: true,
      },
      async (progress, token) => {
        const ja = isJapanese();
        progress.report({
          message: ja ? "配布元の一覧を確認中..." : "Checking the sources...",
        });
        await request.prepare?.();
        let index = await loadSkillIndex(context);
        const options = await createUpstreamOptions();
        const listFiles = createUpstreamFileLister();
        const approvals: Array<Awaited<ReturnType<typeof approveAsShown>>> = [];
        const isRemote = (item: T): boolean => {
          const meta = request.meta(item);
          return (
            isKnownIndexedSourceId(meta.source) &&
            !!normalizeInstalledRemotePath(meta.remotePath)
          );
        };
        const plan = await planBulkReinstall(request.items, {
          isCancelled: () => token.isCancellationRequested,
          refreshMissing: async (items) => {
            const missing = items.filter(
              (item) => isRemote(item) && !request.findInIndex(index, item),
            );
            if (missing.length === 0 || !request.interactive) {
              return;
            }
            const metas = missing
              .slice(0, MAX_MISSING_CHECKS_PER_STARTUP)
              .map((item) => request.meta(item));
            const { updatable, unresolvable } = await classifyMissingResources(
              index,
              metas,
              options,
            );
            if (unresolvable.length > 0) {
              void showUnresolvableResources(index, unresolvable, options).catch(
                (error) =>
                  logger.warn(
                    "[Resource Ninja] Failed to show missing resources:",
                    error,
                  ),
              );
            }
            if (updatable.length > 0 && !token.isCancellationRequested) {
              const sourceIds = updatable.map((meta) => meta.source);
              progress.report({
                message: ja
                  ? `${getSourceRefreshSummary(index, sourceIds)} を更新中...`
                  : `Updating ${getSourceRefreshSummary(index, sourceIds)}...`,
              });
              index = await refreshIndexForRecovery(index, sourceIds);
            }
          },
          findReassigned: async (item) => {
            if (!isRemote(item)) {
              return undefined;
            }
            const indexed = request.findInIndex(index, item);
            return findReassignment(
              index,
              request.meta(item),
              indexed && getResourceKind(indexed) === "skill"
                ? indexed.name
                : undefined,
              options,
            );
          },
          confirmReassigned: async (entries) => {
            if (
              request.interactive &&
              (await confirmReassignedReinstall(
                entries.map((entry) => ({
                  name: request.name(entry.item),
                  reassignedTo: entry.reassignedTo,
                })),
              ))
            ) {
              return true;
            }
            const heldNames = entries
              .map((entry) => toNoticeText(request.name(entry.item)))
              .join(", ");
            logger.info(
              `[Resource Ninja] Held reassigned resources: ${heldNames}`,
            );
            void vscode.window.showInformationMessage(
              ja
                ? `改名・置き換えのため ${entries.length} 件を保留しました: ${heldNames}`
                : `Held ${entries.length} renamed or replaced item(s): ${heldNames}`,
            );
            return false;
          },
          checkEdits: async (item, position, total) => {
            if (
              request.hasNothingToDo?.(item, index) ||
              !request.findInIndex(index, item)
            ) {
              return { state: "clean" };
            }
            progress.report({
              message: ja
                ? `ローカルの編集を確認中 (${position + 1}/${total})`
                : `Checking local edits (${position + 1}/${total})`,
            });
            const installedPath = await request.installedPath(item);
            const result = await checkInstalledEdits(
              installedPath,
              request.kind(item),
              listFiles,
            );
            // The folder as checked is what may be removed.
            const kind = request.kind(item);
            const folder =
              installedPath && kind
                ? getInstalledResourceTargets(kind, installedPath)
                : undefined;
            if (folder?.isDirectoryTarget) {
              // Nested installs are restored from the hold, so they may change meanwhile.
              approvals.push(await approveAsShown([folder.targetUri], true));
            }
            return result;
          },
          confirmEdited: async (entries) =>
            request.interactive
              ? confirmEditedReinstall(
                  entries.map((entry) => ({
                    name: request.name(entry.item),
                    state: entry.state,
                  })),
                )
              : "skip",
        });
        if (plan.status === "unverifiable") {
          logger.warn(
            `[Resource Ninja] Stopped a bulk reinstall: could not verify ${request.name(plan.item)}`,
            plan.error,
          );
          void vscode.window.showErrorMessage(
            ja
              ? `ローカルの編集を確認できないため中止しました（${getVerificationFailureCause(plan.error)}）。何も変更していません。`
              : `Stopped because local edits could not be checked (${getVerificationFailureCause(plan.error)}). Nothing was changed.`,
          );
          return undefined;
        }
        if (plan.status === "cancelled") {
          return undefined;
        }
        const releases = approvals.map((approve) =>
          approve(() => token.isCancellationRequested),
        );
        const run = await runBulkItems(plan.targets, {
          isCancelled: () => token.isCancellationRequested,
          isQuotaLow: () => !!getLowGitHubQuota(),
          report: (item, position, total) =>
            progress.report({
              message: `${request.name(item)} (${position + 1}/${total})`,
              increment: 100 / total,
            }),
          runOne: (item) =>
            request.hasNothingToDo?.(item, index)
              ? Promise.resolve(undefined)
              : request.runOne(item, index),
          unstarted: (item, kind) =>
            request.hasNothingToDo?.(item, index)
              ? undefined
              : createUnstartedReinstallRecord<InstallSkillResult>(
                  request.name(item),
                  kind,
                  request.kind(item),
                ),
          isRateLimited: (record) =>
            record.result.failureKind === "rate-limit",
        }).finally(() => releases.forEach((release) => release()));
        return {
          run,
          targets: plan.targets,
          skipped: plan.skipped.length,
          approvals,
          index,
        };
      },
    );
  }

  /** Records items before they are shown, so no later window repeats them. */
  async function takeUnnoticedMissing<T extends InstalledUpstreamMeta>(
    metas: T[],
  ): Promise<T[]> {
    const stored = context.globalState.get(NOTICED_MISSING_RESOURCES_KEY);
    const unnoticed = selectUnnoticedMissing(metas, stored).slice(
      0,
      MAX_MISSING_CHECKS_PER_STARTUP,
    );
    if (unnoticed.length > 0) {
      await context.globalState.update(
        NOTICED_MISSING_RESOURCES_KEY,
        addNoticedMissing(stored, unnoticed),
      );
    }
    return unnoticed;
  }

  /** Warns about each installed skill missing from the index once, ever. */
  async function notifyMissingInstalledResources(
    index: SkillIndex,
    installedMeta: SkillMeta[],
  ): Promise<void> {
    const unnoticed = await takeUnnoticedMissing(
      installedMeta.filter(
        (meta) =>
          isIndexTrackedInstalledSkill(meta) &&
          !findIndexedSkillForInstalledMeta(index, meta),
      ),
    );
    if (unnoticed.length === 0) {
      return;
    }
    const options = await createUpstreamOptions();
    const { updatable, unresolvable } = await classifyMissingResources(
      index,
      unnoticed,
      options,
    );
    if (unresolvable.length > 0) {
      void showUnresolvableResources(index, unresolvable, options).catch(
        (error) =>
          logger.warn(
            "[Resource Ninja] Failed to show missing resources:",
            error,
          ),
      );
    }
    if (updatable.length === 0) {
      return;
    }

    const names = updatable.map((meta) => toNoticeText(meta.name));
    const listed = `${names.slice(0, 3).join(", ")}${names.length > 3 ? "..." : ""}`;
    const updateIndexAction = isJapanese()
      ? "インデックスを更新"
      : "Update Index";
    const action = await vscode.window.showWarningMessage(
      isJapanese()
        ? `${names.length} 個のスキルがインデックスに見つかりません: ${listed}`
        : `${names.length} skill(s) not found in index: ${listed}`,
      updateIndexAction,
    );
    if (action !== updateIndexAction) {
      return;
    }
    const failures = new Map<string, unknown>();
    const refreshed = await runExclusiveSourceUpdate(() =>
      refreshIndexForRecovery(
        skillIndex ?? index,
        updatable.map((meta) => meta.source),
        isJapanese()
          ? "見つからないインストール済みリソース"
          : "missing installed resources",
        failures,
      ),
    );
    if (!refreshed) {
      void vscode.window.showInformationMessage(formatSourceUpdateBusyNotice());
      return;
    }
    skillIndex = refreshed;
    browseProvider.refresh();
    // A source that failed to refresh says nothing about its resources.
    const stillMissing = updatable.filter(
      (meta) =>
        !failures.has(meta.source ?? "") &&
        !findIndexedSkillForInstalledMeta(refreshed, meta),
    );
    if (stillMissing.length > 0) {
      const missingNames = stillMissing
        .map((meta) => toNoticeText(meta.name))
        .join(", ");
      void vscode.window.showInformationMessage(
        isJapanese()
          ? `更新後もインデックスにありません。上流で削除・改名された可能性があります: ${missingNames}`
          : `Still not in the index after updating; they may have been removed or renamed upstream: ${missingNames}`,
      );
    }
  }

  let startupIndexMaintenanceStarted = false;

  function readSourceFailureState(): SourceFailureState {
    return normalizeFailureState(
      context.globalState.get<unknown>(SOURCE_INDEX_FAILURES_KEY),
    );
  }

  async function writeSourceFailureState(
    state: SourceFailureState,
  ): Promise<void> {
    await context.globalState.update(SOURCE_INDEX_FAILURES_KEY, state);
    syncMutedSourcesToTree(state);
  }

  function syncMutedSourcesToTree(state: SourceFailureState): void {
    if (skillIndex) {
      browseProvider.setMutedSourceIds(
        getMutedSourceIds(state, skillIndex.sources),
      );
    }
  }

  /** A manual update stamps only the sources that succeeded, so comparing the index before and after finds the recovered ones. */
  async function forgetRecoveredSourceFailures(
    before: SkillIndex,
    after: SkillIndex,
  ): Promise<void> {
    const current = readSourceFailureState();
    const next = clearRecoveredSources(current, before.sources, after.sources);
    if (next !== current) {
      await writeSourceFailureState(next);
    }
  }

  function describeSourceScanFailure(
    kind: PersistentSourceFailureKind,
  ): string {
    return kind === "identity-changed"
      ? messages.sourceIndexFailureIdentityChanged()
      : messages.sourceIndexFailureEmptyScan();
  }

  async function notifySourceUnavailable(
    source: Source,
    kind: PersistentSourceFailureKind,
  ): Promise<void> {
    const detailAction = messages.actionShowDetails();
    const openAction = messages.actionOpenSourceUrl();
    const skipAction = messages.actionSkipSource();
    const removeAction = messages.actionRemove();
    const action = await vscode.window.showWarningMessage(
      messages.sourceIndexSourceUnavailable(
        getSourceUpdateDisplayName(source),
        describeSourceScanFailure(kind),
      ),
      detailAction,
      openAction,
      skipAction,
      removeAction,
    );
    if (action === detailAction) {
      logger.show(true);
    } else if (action === openAction) {
      await vscode.env.openExternal(vscode.Uri.parse(source.url));
    } else if (action === skipAction) {
      await writeSourceFailureState(
        muteSource(readSourceFailureState(), source),
      );
      void vscode.window.showInformationMessage(
        messages.sourceIndexSourceSkipped(getSourceUpdateDisplayName(source)),
      );
    } else if (action === removeAction) {
      await vscode.commands.executeCommand("resourceNinja.removeSource", {
        source,
      });
    }
  }

  async function runStartupIndexMaintenance(): Promise<void> {
    if (startupIndexMaintenanceStarted) {
      return;
    }
    startupIndexMaintenanceStarted = true;

    // Resuming also re-arms when the deadline has not passed yet, otherwise a
    // host that opened before it would leave the record with no trigger at all.
    await tryResumeRateLimitedUpdate();

    try {
      let index = skillIndex || (await loadSkillIndex(context));
      skillIndex = index;
      syncMutedSourcesToTree(readSourceFailureState());
      logger.info(
        `Loaded ${getIndexResources(index).length} resources from index`,
      );

      if (workspaceFolder) {
        const installedMeta = await getInstalledSkillsWithMeta(
          workspaceFolder.uri,
        );
        // Not awaited: an unanswered notification must not hold back index upkeep.
        void notifyMissingInstalledResources(index, installedMeta).catch(
          (error) =>
            logger.warn(
              "[Resource Ninja] Failed to check installed resources against the index:",
              error,
            ),
        );
      }

      const config = vscode.workspace.getConfiguration("resourceNinja");
      const staleUpdateMode = getConfiguredStaleSourceIndexUpdateMode(config);
      if (staleUpdateMode === "never") {
        await context.globalState.update(STALE_SOURCE_PENDING_KEY, undefined);
        return;
      }

      const sharedIndex = await readSharedResourceIndex();
      const storedFailureState = readSourceFailureState();
      const prunedFailureState = pruneFailureState(
        storedFailureState,
        index.sources,
      );
      // A cause recorded during a run that hit its notice limit is shown now, with
      // no scan, so it is never delayed until the source is stale again.
      const pendingNotices = takeUnshownFailures(
        prunedFailureState,
        index.sources,
        MAX_SOURCE_UNAVAILABLE_NOTICES,
      );
      const failureStateAtStart = pendingNotices.state;
      // Records of removed or retired sources are dropped for good, even when no
      // source is stale this time, so a source that returns later starts clean.
      if (
        pendingNotices.notices.length > 0 ||
        Object.keys(failureStateAtStart).length !==
          Object.keys(storedFailureState).length
      ) {
        await writeSourceFailureState(failureStateAtStart);
      }
      for (const item of pendingNotices.notices) {
        void notifySourceUnavailable(item.source, item.kind).catch((error) =>
          logger.warn("[Source Index] Failed to show the source notice:", error),
        );
      }
      // Sources an armed resume will retry are not stale news yet.
      const awaitingResume = getSourceIdsAwaitingResume(
        await readRateLimitResumeRecord(),
        {
          sessionId: resumeSessionId,
          claimStaleMs: RATE_LIMIT_RESUME_CLAIM_STALE_MS,
        },
      );
      const staleSources = collectStaleSources(index, sharedIndex?.scanMeta, {
        selfExtensionId: SELF_EXTENSION_ID,
      })
        .map((entry) => entry.source)
        .filter(
          (source) =>
            !awaitingResume.has(source.id) &&
            isEligibleForAutoUpdate(failureStateAtStart, source),
        );
      if (staleSources.length === 0) {
        await context.globalState.update(STALE_SOURCE_PENDING_KEY, undefined);
        return;
      }

      // The rest of an earlier approved or automatic run: finish it without
      // asking again and without notifications.
      const pendingIds = readStoredIdSet(
        context.globalState.get(STALE_SOURCE_PENDING_KEY),
      );
      const pendingSources = staleSources.filter((source) =>
        pendingIds.has(source.id),
      );
      const continuing = pendingSources.length > 0;
      const candidates = continuing ? pendingSources : staleSources;

      if (!continuing && staleUpdateMode === "prompt") {
        const today = getLocalDateString();
        if (
          context.globalState.get<string>(STALE_SOURCE_PROMPT_DATE_KEY) ===
          today
        ) {
          return;
        }
        const examples = staleSources
          .slice(0, 3)
          .map((source) => source.name || source.id)
          .join(", ");
        const updateAction = isJapanese()
          ? "古いソースを更新"
          : "Update Stale Sources";
        const neverAction = isJapanese() ? "今後確認しない" : "Never Ask";
        const choice = await vscode.window.showWarningMessage(
          isJapanese()
            ? `${staleSources.length} 件のソースインデックスが30日以上更新されていません: ${examples}${staleSources.length > 3 ? "..." : ""}`
            : `${staleSources.length} source index(es) have not been updated in over 30 days: ${examples}${staleSources.length > 3 ? "..." : ""}`,
          updateAction,
          isJapanese() ? "今日はしない" : "Not Today",
          neverAction,
        );

        if (choice === neverAction) {
          await config.update(
            "staleSourceIndexUpdateMode",
            "never",
            vscode.ConfigurationTarget.Global,
          );
          return;
        }
        if (choice !== updateAction) {
          await context.globalState.update(STALE_SOURCE_PROMPT_DATE_KEY, today);
          return;
        }
      }

      logger.info(
        `[Source Index] [${new Date().toISOString()}] Updating ${candidates.length} stale source(s)`,
      );
      const { selected, deferred, nextCursorSourceId } =
        selectStaleSourcesForStartup(candidates, {
          startAfterSourceId: context.globalState.get<string>(
            STALE_SOURCE_CURSOR_KEY,
          ),
        });
      for (const source of deferred) {
        logger.info(
          `[Source Index] [DEFERRED] ${getSourceUpdateDisplayName(source)}`,
        );
      }
      if (deferred.length > 0) {
        logger.info(
          `[Source Index] Deferred ${deferred.length} stale source(s) to a later startup.`,
        );
      }
      if (nextCursorSourceId) {
        await context.globalState.update(
          STALE_SOURCE_CURSOR_KEY,
          nextCursorSourceId,
        );
      }
      // With the quota nearly spent, a source is still read with git if it can be.
      let quotaStop: GitHubResponseError | undefined;
      const batchResult = await vscode.window.withProgress(
        {
          location: continuing
            ? vscode.ProgressLocation.Window
            : vscode.ProgressLocation.Notification,
          title: messages.staleSourceIndexUpdating(),
          cancellable: false,
        },
        async (progress) =>
          runExclusiveSourceUpdate(() =>
            runSourceIndexUpdateBatch(
              selected,
              index,
              async (nextIndex, source) =>
                updateIndexFromSingleSource(
                  context,
                  nextIndex,
                  source.id,
                  {
                    report(value) {
                      progress.report({
                        ...value,
                        increment: scaleSourceIndexProgressIncrement(
                          selected.length,
                          value.increment,
                        ),
                      });
                    },
                  },
                  { forceScan: true, quotaStop },
                ),
              (ignoreAnonymous) => {
                quotaStop = getQuotaStopError(ignoreAnonymous);
                return undefined;
              },
            ),
          ),
      );
      if (!batchResult) {
        return;
      }
      await context.globalState.update(
        STALE_SOURCE_PENDING_KEY,
        deferred.length > 0 ? deferred.map((source) => source.id) : undefined,
      );
      const { value: nextIndex, succeeded, failures, skipped } = batchResult;
      index = nextIndex;
      skillIndex = index;
      browseProvider.refresh();

      // Failures that a retry cannot fix are recorded and shown once per cause;
      // everything else (auth, network, rate limit, unreadable files) is reported
      // every time because the user can act on it.
      let failureState = pruneFailureState(
        readSourceFailureState(),
        nextIndex.sources,
      );
      for (const source of succeeded) {
        logger.info(
          `[Source Index] [OK] ${getSourceUpdateDisplayName(source)}`,
        );
        failureState = clearFailure(failureState, source.id);
      }
      for (const failure of failures) {
        logger.warn(
          formatGitHubFailureLogLine(failure.entry.id, failure.error),
          ...(isGitHubResponseError(failure.error) ? [] : [failure.error]),
        );
      }
      const triaged = triageSourceFailures(failureState, failures, {
        maxNotices: continuing ? 0 : MAX_SOURCE_UNAVAILABLE_NOTICES,
      });
      const transientFailures = triaged.transient;
      await writeSourceFailureState(triaged.state);
      for (const item of triaged.notices) {
        void notifySourceUnavailable(item.source, item.kind).catch((error) =>
          logger.warn(
            "[Source Index] Failed to show the source notice:",
            error,
          ),
        );
      }
      for (const source of skipped) {
        logger.info(
          `[Source Index] [SKIPPED] ${getSourceUpdateDisplayName(source)}`,
        );
      }

      const notificationKind = getSourceIndexUpdateNotificationKind(
        failures.length,
      );
      const resumeRecord = await recordSourceUpdateOutcome(batchResult, "stale");
      if (continuing) {
        return;
      }
      if (notificationKind === "success") {
        await vscode.window.showInformationMessage(
          messages.staleSourceIndexUpdated(succeeded.length, selected.length),
        );
      } else if (transientFailures.length > 0 || skipped.length > 0) {
        // "always" runs on its own, so it shows each cause at most once a day.
        const allow =
          staleUpdateMode === "always"
            ? (error: unknown, sourceId: string) =>
                takeAutomaticNotice(getGitHubFailureCauseKey(error, sourceId))
            : undefined;
        const rest = await showSsoRateLimitNotices(
          batchResult,
          resumeRecord,
          allow,
        );
        const restTransient = transientFailures.filter((failure) =>
          rest.failures.includes(failure),
        );
        const firstFailure = restTransient[0] ?? rest.failures[0];
        if (
          firstFailure &&
          (restTransient.length > 0 || rest.skipped.length > 0) &&
          (!allow || (await allow(firstFailure.error, firstFailure.entry.id)))
        ) {
          const detailAction = messages.actionShowDetails();
          const authAction = messages.actionConfigureGitHubAuth();
          const actions = shouldOfferGitHubAuth(firstFailure.error)
            ? [detailAction, authAction]
            : [detailAction];
          const resumeAt = earliestResumeAt(resumeRecord, [
            ...rest.failures.map((failure) => failure.entry.id),
            ...rest.skipped.map((source) => source.id),
          ]);
          const extraLines = resumeAt
            ? [
                formatRateLimitResumeNotice(resumeAt),
                await formatUnauthenticatedRateLimitHint(),
              ].filter(Boolean)
            : [];
          const action = await vscode.window.showWarningMessage(
            [
              messages.staleSourceIndexPartialFailed(
                succeeded.length,
                restTransient.length,
                selected.length,
                restTransient
                  .slice(0, 3)
                  .map((failure) => getSourceUpdateDisplayName(failure.entry))
                  .join(", "),
                formatSourceUpdateFailureReason(firstFailure.error),
                rest.skipped.length,
              ),
              ...extraLines,
            ].join(" "),
            ...actions,
          );
          if (action === detailAction) {
            logger.show(true);
          } else if (action === authAction) {
            await showAuthHelp(firstFailure.error);
          }
        }
      }

      if (transientFailures.length === 0 && staleUpdateMode !== "always") {
        await context.globalState.update(
          STALE_SOURCE_PROMPT_DATE_KEY,
          getLocalDateString(),
        );
      }
    } catch (error) {
      logger.warn(
        "[Resource Ninja] Startup source index maintenance failed:",
        error,
      );
    }
  }

  void runStartupIndexMaintenance();

  type ReinstallCommandOptions = {
    suppressSuccessMessage?: boolean;
    suppressRecoveryPrompt?: boolean;
    beforeRemove?: () => Promise<void>;
  };

  type ReinstallAllCommandOptions = {
    skipConfirmation?: boolean;
    suppressSuccessMessage?: boolean;
    suppressRecoveryPrompt?: boolean;
    /** Skip skills whose upstream folder is unchanged since they were installed. */
    onlyChanged?: boolean;
  };

  function normalizeReinstallCommandOptions(
    value?: boolean | ReinstallCommandOptions,
  ): ReinstallCommandOptions {
    if (typeof value === "boolean") {
      return { suppressSuccessMessage: value };
    }
    // 複数選択のツリーでは、メニューコマンドの第 2 引数に選択の配列が渡る。オプションとして読まない
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return {};
    }
    return value;
  }

  async function maybeOfferManualReinstallRetry<T>(
    record: ReinstallBatchRecord<T>,
    suppressPrompt: boolean,
  ): Promise<ReinstallBatchRecord<T>> {
    if (
      suppressPrompt ||
      record.result.stage !== "install" ||
      !isReinstallRetryable(record.result.failureKind)
    ) {
      return record;
    }
    const retryLabel = isJapanese() ? "再試行" : "Retry";
    const choice = await vscode.window.showWarningMessage(
      isJapanese()
        ? `${record.task.name} の再インストールに一時的な問題が発生しました。インストール済みのコピーは残しています。もう1回だけ試しますか？`
        : `A transient problem interrupted reinstalling ${record.task.name}. The installed copy was kept. Retry once?`,
      retryLabel,
    );
    if (choice !== retryLabel) {
      return record;
    }
    return (await retryReinstallBatch([record]))[0];
  }

  function getBatchFailureMessage(
    scopeLabel: string,
    success: number,
    total: number,
    failedNames: string[],
  ): string {
    return formatBatchFailureMessage(
      scopeLabel,
      success,
      total,
      failedNames,
      isJapanese(),
    );
  }

  function showReinstallBatchFailure(
    message: string,
    records: readonly ReinstallBatchRecord<InstallSkillResult>[],
    retry?: () => unknown,
  ): void {
    for (const record of records) {
      if (!record.result.success) {
        const error = record.result.error;
        logger.warn(
          `[Resource Ninja] Reinstall failed: ${record.task?.name} (${record.result.stage}, ${record.result.failureKind})`,
          error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 300) : "",
        );
      }
    }
    const reportable = records.some(
      (record) =>
        !record.result.success && record.result.failureKind !== "cancelled",
    );
    const retryAction = retry ? (isJapanese() ? "再試行" : "Retry") : undefined;
    if (!reportable && !retryAction) {
      void vscode.window.showWarningMessage(message);
      return;
    }

    const reportAction = messages.actionReportBug();
    const report = buildReinstallBatchReport(records, isJapanese());
    // A refusal by the shared lock says what to do, so it is shown as is. Items another
    // writer changed meanwhile are counted, so the user knows why they were kept.
    const changed = records.filter((record) =>
      (record.result.error as Error | undefined)?.message?.includes(keptChangedMessage()),
    ).length;
    const refusals = [
      ...(changed
        ? [
            isJapanese()
              ? `${changed} 件は確認した後に内容が変わったため残しました（別の操作が同じフォルダを書き換えた可能性があります）。もう一度実行してください。`
              : `${changed} item(s) changed after you approved them and were kept (another operation may have rewritten them). Run it again.`,
          ]
        : []),
      ...new Set(
        records
          .map((record) => record.result.error)
          .filter(
            (error): error is Error =>
              error instanceof Error &&
              (error.name === "SkillFolderBusyError" ||
                error.name === "SkillRecoveryPendingError"),
          )
          .map((error) => error.message),
      ),
    ].slice(0, 3);
    void Promise.resolve(
      vscode.window.showWarningMessage(
        [message, ...refusals].join(" "),
        ...(retryAction ? [retryAction] : []),
        ...(reportable ? [reportAction] : []),
      ),
    )
      .then((choice) => {
        if (retryAction && choice === retryAction) {
          return retry?.();
        }
        if (choice === reportAction) {
          return previewAndOpenBugReport(report, isJapanese());
        }
      })
      .catch((error: unknown) => {
        logger.warn("[Resource Ninja] Failed to handle the batch result:", error);
      });
  }

  /** Says what happened to the installed copies of the reinstalls that failed. */
  function getReinstallRecoverySuffix(
    records: ReadonlyArray<ReinstallBatchRecord<InstallSkillResult>>,
  ): string {
    const failed = records.filter((record) => !record.result.success);
    const ja = isJapanese();
    const notes: string[] = [];
    if (failed.some((record) => record.result.restored)) {
      notes.push(
        ja
          ? "失敗したものは、インストール済みのコピーをそのまま残しています。"
          : "Failed items keep their installed copy.",
      );
    }
    const heldAt = failed
      .map((record) => record.result.heldAt)
      .filter((location): location is string => !!location);
    if (heldAt.length > 0) {
      logger.error(
        `[Resource Ninja] Copies that could not be put back: ${heldAt.join(", ")}`,
        failed.find((record) => record.result.restoreError)?.result
          .restoreError,
      );
      notes.push(
        ja
          ? `元に戻せなかったコピーは ${heldAt[0]} などに残っています（出力ログに一覧）。`
          : `Copies that could not be put back remain in ${heldAt[0]} and others listed in the output log.`,
      );
    }
    if (failed.some((record) => record.result.removed)) {
      notes.push(
        ja
          ? "削除後に失敗したリソースはごみ箱から復元できます。"
          : "Resources that failed after removal can be restored from the trash.",
      );
    }
    return notes.length > 0 ? ` ${notes.join(" ")}` : "";
  }

  function getBatchCancellationSuffix(
    processed: number,
    requested: number,
  ): string {
    return formatBatchCancellationSuffix(processed, requested, isJapanese());
  }

  function getBatchRateLimitSuffix(processed: number, requested: number): string {
    const resetAt = getLowGitHubQuota()?.resetAt;
    const reset = resetAt
      ? ` (${messages.githubRateLimitResetAt(
          formatSourceIndexResetAt(resetAt, isJapanese() ? "ja" : "en"),
        )})`
      : "";
    return (
      (isJapanese()
        ? ` GitHub のレート制限により停止しました（${processed} 件処理、${requested - processed} 件未着手）。このバッチでは再試行しません。`
        : ` Stopped because GitHub rate-limited the batch (${processed} processed, ${requested - processed} not started). No further retries will be made in this batch.`) +
      reset
    );
  }

  function showStaleResourceGroupMessage(): void {
    void vscode.window.showWarningMessage(
      isJapanese()
        ? "このリソースグループは現在の設定と一致しません。ビューを更新して、現在のグループからもう一度実行してください。"
        : "This resource group no longer matches the current configuration. Refresh the view and run the action from the current group.",
    );
  }

  function isRemoteInstalledUserResource(resource: UserResource): boolean {
    return (
      !resource.isBuiltIn &&
      resource.reinstallDisabled !== true &&
      !!resource.remotePath &&
      !!resource.source &&
      resource.source !== "local"
    );
  }

  // 後方互換のためのエイリアス
  const installedProvider = workspaceProvider;

  const updateBuiltInResourcesContext = async (): Promise<void> => {
    const visible = vscode.workspace
      .getConfiguration("resourceNinja")
      .get<boolean>("showBuiltInResources", true);
    await vscode.commands.executeCommand(
      "setContext",
      "resourceNinja.builtInResourcesVisible",
      visible,
    );
  };
  void updateBuiltInResourcesContext();

  /** 導入済みリソースの実体。ワークスペース、User / Global の順に探す。 */
  async function findInstalledResource(
    skill: Skill,
  ): Promise<vscode.Uri | undefined> {
    const kind = getResourceKind(skill);
    const matches = (resource: {
      kind?: ResourceKind;
      name: string;
      source?: string;
      remotePath?: string;
    }) =>
      (resource.kind || "skill") === kind &&
      resource.source === skill.source &&
      (resource.remotePath
        ? resource.remotePath === skill.path
        : resource.name === skill.name);
    const found =
      (await workspaceProvider.getCurrentResources()).find(
        (resource) => resource.isInstalled && matches(resource),
      ) ??
      (await userResourcesProvider.getCurrentResources()).find(
        (resource) => !resource.isBuiltIn && matches(resource),
      );
    return found ? vscode.Uri.file(found.fullPath) : undefined;
  }
  setInstalledResourceResolver(findInstalledResource);
  context.subscriptions.push({
    dispose: () => setInstalledResourceResolver(undefined),
  });

  const installedTreeView = vscode.window.createTreeView(
    "resourceNinja.installedView",
    {
      treeDataProvider: workspaceProvider,
      showCollapseAll: false,
      // Ctrl / Shift で複数選択してまとめてアンインストールする
      canSelectMany: true,
    },
  );

  const browseTreeView = vscode.window.createTreeView(
    "resourceNinja.browseView",
    {
      treeDataProvider: browseProvider,
      showCollapseAll: true,
      // 複数選択して一括インストールできるようにする。メニューコマンドの第 2 引数に選択の配列が渡る
      canSelectMany: true,
    },
  );

  const userResourcesTreeView = vscode.window.createTreeView(
    "resourceNinja.userResourcesView",
    {
      treeDataProvider: userResourcesProvider,
      showCollapseAll: true,
      canSelectMany: true,
    },
  );

  /** 絞り込み・並べ替えをビューへ反映する。既定から外れている間はタイトルのアイコンを塗りつぶしにする。 */
  function applyViewOptions(
    scope: SkillViewScope,
    options: SkillViewOptions,
  ): void {
    setSkillViewOptions(scope, options);
    void vscode.commands.executeCommand(
      "setContext",
      VIEW_FILTER_CONTEXT_KEYS[scope],
      isViewOptionsActive(options),
    );
    // 絞り込み中であることをビュー上に出す。忘れたまま「スキルが無い」と誤解しないため
    const message = describeViewOptions(scope, options);
    if (scope === "local") {
      installedTreeView.message = message;
      userResourcesTreeView.message = message;
      workspaceProvider.refreshView();
      userResourcesProvider.refreshView();
    } else {
      browseTreeView.message = message;
      browseProvider.refreshView();
    }
  }

  // 保存済みの絞り込み・並べ替えを復元する
  for (const scope of ["local", "browse"] as const) {
    const restored = await restoreSkillViewOptions(
      scope,
      VIEW_OPTIONS_STATE_KEYS[scope],
      context.globalState,
      context.workspaceState,
    );
    if (isViewOptionsActive(restored)) {
      applyViewOptions(scope, restored);
    }
  }

  // ダブルクリックでインストール機能
  let lastClickTime = 0;
  let lastClickedItem: string | undefined;

  // ダブルクリック検出用コマンド
  const doubleClickCmd = vscode.commands.registerCommand(
    "resourceNinja.onSkillClick",
    async (
      skill: Skill,
      referenceTarget?: Pick<UserResource, "rootFsPath" | "fullPath">,
    ) => {
      if (!skill) return;

      const now = Date.now();
      const itemId = `${getResourceKind(skill)}:${skill.source}:${skill.path || skill.name}`;
      const isInstalled = browseProvider.isSkillInstalled(skill);

      // 同じアイテムを500ms以内にクリック → ダブルクリック
      if (lastClickedItem === itemId && now - lastClickTime < 500) {
        if (
          isInstalled ||
          (getResourceKind(skill) === "reference" && referenceTarget)
        ) {
          // 導入済みの行は開く。入れ直しは行の再インストールから行う
          const installedUri = referenceTarget
            ? vscode.Uri.file(referenceTarget.fullPath)
            : await findInstalledResource(skill);
          if (installedUri) {
            await vscode.commands.executeCommand("vscode.open", installedUri);
          } else {
            await showSkillPreview(skill, context);
          }
        } else {
          await vscode.commands.executeCommand(
            "resourceNinja.installDefault",
            skill,
          );
        }
        lastClickTime = 0;
        lastClickedItem = undefined;
      } else {
        lastClickTime = now;
        lastClickedItem = itemId;
      }
    },
  );

  // 設定変更を監視してビューをリフレッシュ
  const configWatcher = vscode.workspace.onDidChangeConfiguration(async (e) => {
    if (
      [
        "resourceNinja.autoManageGitignore",
        "resourceNinja.resourcesDirectory",
        "resourceNinja.resourcesDirectoryPreset",
        "resourceNinja.skillsDirectory",
        "resourceNinja.additionalSkillRoots",
        "skillNinja.skillsDirectory",
        "skillNinja.skillsDirectoryPreset",
        "skillNinja.additionalSkillRoots",
      ].some((setting) => e.affectsConfiguration(setting))
    ) {
      await gitignoreInventory.synchronize();
    }
    if (e.affectsConfiguration("resourceNinja.githubToken")) {
      // A different credential has its own quota.
      resetGitHubQuota();
      // 旧設定のトークンが変更されたら SecretStorage を同期（セッション中の編集を反映）
      try {
        await syncConfiguredGitHubToken();
      } catch (syncError) {
        logger.warn(
          `Failed to sync GitHub token to SecretStorage: ${
            syncError instanceof Error ? syncError.message : String(syncError)
          }`,
        );
      }
    }

    if (e.affectsConfiguration("resourceNinja.language")) {
      // 言語設定が変わったらインデックスを再読み込みしてツリービューをリフレッシュ
      // バンドル版の description_ja を反映させるため
      skillIndex = await loadSkillIndex(context);
      workspaceProvider.refresh();
      userResourcesProvider.refresh();
      browseProvider.refresh();
    }

    if (e.affectsConfiguration("resourceNinja.showBuiltInResources")) {
      await updateBuiltInResourcesContext();
      userResourcesProvider.refresh();
    }

    if (e.affectsConfiguration("resourceNinja.remoteResourceViewMode")) {
      browseProvider.refresh();
    }

    if (
      e.affectsConfiguration("resourceNinja.useSharedSourcesManifest") ||
      e.affectsConfiguration("resourceNinja.useSharedResourceIndex")
    ) {
      skillIndex = await loadSkillIndex(context);
      workspaceProvider.refresh();
      userResourcesProvider.refresh();
      browseProvider.refresh();
    }

    const resourcePathSettings = [
      "resourceNinja.resourcesDirectory",
      "resourceNinja.resourcesDirectoryPreset",
      "skillNinja.skillsDirectory",
      "skillNinja.skillsDirectoryPreset",
      "resourceNinja.additionalSkillRoots",
      "resourceNinja.workspaceAgentsDirectory",
      "resourceNinja.workspaceInstructionsDirectory",
      "resourceNinja.workspacePromptsDirectory",
      "resourceNinja.workspaceHooksDirectory",
      "resourceNinja.workspaceMcpDirectory",
      "resourceNinja.userAgentsDirectory",
      "resourceNinja.userInstructionsDirectory",
      "resourceNinja.userPromptsDirectory",
      "resourceNinja.globalResourceHomePreset",
      "resourceNinja.globalHomeDirectory",
      "resourceNinja.showAlternateGlobalHomes",
    ];
    if (
      resourcePathSettings.some((setting) => e.affectsConfiguration(setting))
    ) {
      workspaceProvider.refresh();
      userResourcesProvider.refresh();
      browseProvider.refresh();
    }

    // 姉妹拡張の出力設定は、こちらが未指定のときだけ引き継ぐので、その変更にも追従する
    const ownOutputConfig = vscode.workspace.getConfiguration("resourceNinja");
    const isOwnUnset = (key: string): boolean => {
      const value = ownOutputConfig.inspect(key);
      return (
        value?.globalValue === undefined &&
        value?.workspaceValue === undefined &&
        value?.workspaceFolderValue === undefined
      );
    };
    const inheritedChanged = (key: string): boolean =>
      e.affectsConfiguration(`skillNinja.${key}`) && isOwnUnset(key);
    const instructionTargetChanged =
      e.affectsConfiguration("resourceNinja.instructionFile") ||
      e.affectsConfiguration("resourceNinja.customInstructionPath") ||
      inheritedChanged("instructionFile") ||
      inheritedChanged("customInstructionPath") ||
      (inheritedChanged("outputFormat") &&
        isOwnUnset("instructionFile") &&
        readSiblingSetValue("outputFormat") === "none");

    // インストラクションファイルまたは出力フォーマットが変更されたら自動更新
    if (
      instructionTargetChanged ||
      inheritedChanged("outputFormat") ||
      inheritedChanged("refCatalogFormat") ||
      e.affectsConfiguration("resourceNinja.globalResourceHomePreset") ||
      e.affectsConfiguration("resourceNinja.globalHomeDirectory") ||
      e.affectsConfiguration("resourceNinja.useRefOutput") ||
      e.affectsConfiguration("resourceNinja.outputFormat") ||
      e.affectsConfiguration("resourceNinja.refCatalogFormat") ||
      e.affectsConfiguration("resourceNinja.coexistenceMode") ||
      e.affectsConfiguration("resourceNinja.instructionBlock.includeAgents") ||
      e.affectsConfiguration(
        "resourceNinja.instructionBlock.includeInstructions",
      ) ||
      e.affectsConfiguration(
        "resourceNinja.instructionBlock.includeExplicitOnlySkills",
      ) ||
      e.affectsConfiguration(
        "resourceNinja.instructionBlock.globalHome.includeAgents",
      ) ||
      e.affectsConfiguration(
        "resourceNinja.instructionBlock.globalHome.includeInstructions",
      ) ||
      e.affectsConfiguration("resourceNinja.kindsExcluded")
    ) {
      const workspaceFolders = vscode.workspace.workspaceFolders;
      if (workspaceFolders && workspaceFolders.length > 0) {
        // インストラクションファイルが変更された場合は古いファイルから削除
        if (instructionTargetChanged) {
          // （変更前の値は取得できないので、全ての候補ファイルから削除を試みる）
          const candidateFiles = [
            "AGENTS.md",
            "~/.copilot/copilot-instructions.md",
            ".github/copilot-instructions.md",
            ".github/instructions/SkillList.instructions.md",
            "CLAUDE.md",
            ".claude/CLAUDE.md",
            ".claude/CLAUDE.local.md",
            ".cursor/rules/skills.mdc",
            ".windsurfrules",
            ".clinerules",
          ];
          for (const file of candidateFiles) {
            try {
              await removeSkillSectionFromFile(
                resolveConfiguredUri(workspaceFolders[0].uri, file, file),
              );
            } catch {
              // ファイルが存在しない場合は無視
            }
          }
        }

        // 少し待ってから更新（設定が完全に反映されるのを待つ）
        setTimeout(async () => {
          try {
            const result = await updateInstructionFile(workspaceFolders[0].uri, context);
            // Nothing written (up to date, delegated, off or failed) is not a success.
            if (result.status === "updated") {
              vscode.window.showInformationMessage(
                messages.instructionFileUpdatedOnSettingChange(),
              );
            }
          } catch (err) {
            logger.error(
              "Failed to update resource output on setting change:",
              err,
            );
            const showDetails = messages.actionShowDetails();
            const action = await vscode.window.showWarningMessage(
              isJapanese()
                ? "設定変更後のresource output更新に失敗しました。以前のmanaged blockは削除済みの可能性があります。"
                : "Failed to update resource output after the settings change. The previous managed block may already have been removed.",
              showDetails,
            );
            if (action === showDetails) {
              logger.show(true);
            }
          }
        }, 500);
      }
    }
  });

  // GitHub Copilot Chat Participant
  createChatParticipant(context);

  // MCP Tools for Language Model API
  registerMcpTools(context);

  // Command: Refresh
  const refreshCmd = vscode.commands.registerCommand(
    "resourceNinja.refresh",
    async () => {
      await gitignoreInventory.synchronize();
      installedProvider.refresh();
      browseProvider.refresh();
      userResourcesProvider.refresh();
    },
  );

  const setBuiltInResourcesVisibility = async (
    nextValue: boolean,
  ): Promise<void> => {
    const config = vscode.workspace.getConfiguration("resourceNinja");
    const currentValue = config.get<boolean>("showBuiltInResources", true);
    if (currentValue !== nextValue) {
      await config.update(
        "showBuiltInResources",
        nextValue,
        vscode.ConfigurationTarget.Global,
      );
    }
    await updateBuiltInResourcesContext();
    workspaceProvider.refresh();
    userResourcesProvider.refresh();
    vscode.window.showInformationMessage(
      nextValue
        ? isJapanese()
          ? "組み込みリソースを表示します"
          : "Built-in resources are now visible"
        : isJapanese()
          ? "組み込みリソースを非表示にしました"
          : "Built-in resources are now hidden",
    );
  };

  const toggleBuiltInResourcesCmd = vscode.commands.registerCommand(
    "resourceNinja.toggleBuiltInResources",
    async () => {
      const currentValue = vscode.workspace
        .getConfiguration("resourceNinja")
        .get<boolean>("showBuiltInResources", true);
      await setBuiltInResourcesVisibility(!currentValue);
    },
  );

  const showBuiltInResourcesCmd = vscode.commands.registerCommand(
    "resourceNinja.showBuiltInResources",
    async () => {
      await setBuiltInResourcesVisibility(true);
    },
  );

  const hideBuiltInResourcesCmd = vscode.commands.registerCommand(
    "resourceNinja.hideBuiltInResources",
    async () => {
      await setBuiltInResourcesVisibility(false);
    },
  );

  const refreshUserResourcesCmd = vscode.commands.registerCommand(
    "resourceNinja.refreshUserResources",
    () => {
      userResourcesProvider.refresh();
    },
  );

  // Commands: Filter and sort the skill views (local = Installed / User-Global, browse = Browse)
  // 戻り値は確定後の設定。Extension Host テストが、ピッカー操作の結果を観測するために使う
  const createViewOptionsHandler =
    (scope: SkillViewScope) => async (): Promise<SkillViewOptions> => {
      await showSkillViewOptionsPicker(
        scope,
        getSkillViewOptions(scope),
        async (next) => {
          // 見た目を先に更新し、保存の遅れで反映が待たされないようにする
          applyViewOptions(scope, next);
          await context.globalState.update(
            VIEW_OPTIONS_STATE_KEYS[scope],
            next,
          );
        },
      );
      return getSkillViewOptions(scope);
    };
  const localViewOptionsHandler = createViewOptionsHandler("local");
  const browseViewOptionsHandler = createViewOptionsHandler("browse");
  const filterLocalSkillsCmd = vscode.commands.registerCommand(
    "resourceNinja.filterSkillsByInvocation",
    localViewOptionsHandler,
  );
  const filterLocalSkillsActiveCmd = vscode.commands.registerCommand(
    "resourceNinja.filterSkillsByInvocationActive",
    localViewOptionsHandler,
  );
  const filterBrowseSkillsCmd = vscode.commands.registerCommand(
    "resourceNinja.filterBrowseSkills",
    browseViewOptionsHandler,
  );
  const filterBrowseSkillsActiveCmd = vscode.commands.registerCommand(
    "resourceNinja.filterBrowseSkillsActive",
    browseViewOptionsHandler,
  );

  const toggleRemoteResourceViewModeCmd = vscode.commands.registerCommand(
    "resourceNinja.toggleRemoteResourceViewMode",
    async () => {
      const config = vscode.workspace.getConfiguration(
        "resourceNinja",
        workspaceFolder?.uri,
      );
      const current = config.get<string>(
        "remoteResourceViewMode",
        "repositoryFirst",
      );
      const next =
        current === "resourceTypeFirst"
          ? "repositoryFirst"
          : "resourceTypeFirst";
      await config.update(
        "remoteResourceViewMode",
        next,
        vscode.ConfigurationTarget.Global,
      );
      browseProvider.refresh();
      vscode.window.showInformationMessage(
        next === "resourceTypeFirst"
          ? isJapanese()
            ? "リモートリソースを種類別に表示します"
            : "Remote Resources now use resource-type-first layout"
          : isJapanese()
            ? "リモートリソースをリポジトリ別に表示します"
            : "Remote Resources now use repository-first layout",
      );
    },
  );

  const openUserResourceCmd = vscode.commands.registerCommand(
    "resourceNinja.openUserResource",
    async (item: UserResourceTreeItem) => {
      if (!item?.resource) {
        return;
      }
      await vscode.window.showTextDocument(
        vscode.Uri.file(item.resource.fullPath),
      );
    },
  );

  const revealUserResourceCmd = vscode.commands.registerCommand(
    "resourceNinja.revealUserResource",
    async (item: UserResourceTreeItem) => {
      const uri = item?.folderUri || item?.resourceUri;
      if (!uri) {
        return;
      }
      await vscode.commands.executeCommand("revealFileInOS", uri);
    },
  );

  const copyUserResourcePathCmd = vscode.commands.registerCommand(
    "resourceNinja.copyUserResourcePath",
    async (item: UserResourceTreeItem) => {
      if (!item?.resource) {
        return;
      }
      await vscode.env.clipboard.writeText(item.resource.fullPath);
      vscode.window.showInformationMessage(
        isJapanese()
          ? "リソースのパスをコピーしました"
          : "Copied resource path",
      );
    },
  );

  const deleteUserResourceCmd = vscode.commands.registerCommand(
    "resourceNinja.deleteUserResource",
    async (item: UserResourceTreeItem, selected?: UserResourceTreeItem[]) => {
      const wsFolder = vscode.workspace.workspaceFolders?.[0];
      if (!wsFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return false;
      }
      const candidates = selectedRows(item, selected)
        .map((row) =>
          row?.resource &&
          /^(userResource|userRemoteResource)$/.test(row.contextValue ?? "")
            ? createUserCandidate(row.resource, wsFolder)
            : undefined,
        )
        .filter((candidate): candidate is UninstallCandidate => !!candidate);
      await requestUninstall(candidates);
    },
  );

  const reinstallUserResource = async (
    item: UserResourceTreeItem,
    optionsOrSuppressSuccessMessage?: boolean | ReinstallCommandOptions,
  ): Promise<ReinstallBatchRecord<InstallSkillResult> | undefined> => {
    const { suppressSuccessMessage = false, suppressRecoveryPrompt = false, beforeRemove } =
      normalizeReinstallCommandOptions(optionsOrSuppressSuccessMessage);
    const resource = item?.resource;
    if (!resource || resource.isBuiltIn || resource.isReadOnly) {
      return undefined;
    }
    if (
      isExplicitSingleReinstall({
        suppressSuccessMessage,
        suppressRecoveryPrompt,
        beforeRemove,
      })
    ) {
      const decision = decideSingleReinstall(resource.kind, resource.remotePath);
      if (decision.mode === "blocked") {
        void vscode.window.showWarningMessage(
          messages.singleReinstallBlockedKind(resource.name, resource.kind),
        );
        return undefined;
      }
    }
    if (resource.reinstallDisabled) {
      if (!suppressSuccessMessage) {
        vscode.window.showInformationMessage(
          getReinstallDisabledMessage(
            resource.name,
            resource.reinstallDisabledReason,
          ),
        );
      }
      return createUnstartedReinstallRecord(
        resource.name,
        "other",
        resource.kind,
      );
    }
    if (!isRemoteInstalledUserResource(resource)) {
      if (!suppressSuccessMessage) {
        vscode.window.showWarningMessage(
          isJapanese()
            ? `${resource.name} はリモートインストール元のメタデータがないため再インストールできません`
            : `${resource.name} cannot be reinstalled because remote install metadata is missing`,
        );
      }
      return createUnstartedReinstallRecord(
        resource.name,
        "other",
        resource.kind,
      );
    }

    const wsFolder = vscode.workspace.workspaceFolders?.[0];
    if (!wsFolder) {
      vscode.window.showErrorMessage(messages.noWorkspace());
      return createUnstartedReinstallRecord(
        resource.name,
        "other",
        resource.kind,
      );
    }

    const targetScope: InstallTargetScope =
      resource.scope === "userData" ? "userData" : "globalHome";

    if (
      resource.kind === "skill" &&
      isExplicitSingleReinstall({
        suppressSuccessMessage,
        suppressRecoveryPrompt,
        beforeRemove,
      })
    ) {
      const { targetUri, isDirectoryTarget } = getInstalledResourceTargets(
        resource.kind,
        resource.fullPath,
      );
      const stored = await readJsonObject<SkillMeta>(
        vscode.Uri.joinPath(targetUri, ".skill-meta.json"),
      );
      if (stored.status === "loaded") {
        stripSkillMetaLocalPaths(stored.value);
      }
      await reinstallWorkspaceSkillInPlace(
        resource.name,
        isDirectoryTarget && stored.status === "loaded" ? stored.value : undefined,
        wsFolder,
        targetUri,
      );
      return undefined;
    }

    let index = await loadSkillIndex(context);
    let resources = getIndexResources(index);
    let fullSkill = resources.find(
      (s: Skill) =>
        getResourceKind(s) === resource.kind &&
        s.source === resource.source &&
        s.path === resource.remotePath,
    );
    if (!fullSkill && !suppressRecoveryPrompt) {
      const options = await createUpstreamOptions();
      const { unresolvable } = await classifyMissingResources(
        index,
        [resource],
        options,
      );
      if (unresolvable.length > 0) {
        void showUnresolvableResources(index, unresolvable, options);
        return createUnstartedReinstallRecord(
          resource.name,
          "not-found",
          resource.kind,
        );
      }
    }
    if (!fullSkill) {
      const sourceSummary = getSourceRefreshSummary(index, [resource.source]);
      const decision = await decideIndexRefreshRecovery({
        suppressRecoveryPrompt,
        message: isJapanese()
          ? `${resource.name} がインデックスに見つかりません。${sourceSummary} を更新しますか？`
          : `${resource.name} not found in index. Update ${sourceSummary} now?`,
        refreshLabel: isJapanese() ? "更新する" : "Update",
        declineLabel: isJapanese() ? "キャンセル" : "Cancel",
        showPrompt: (message, ...items) =>
          vscode.window.showWarningMessage(message, ...items),
      });

      if (decision === "skipped") {
        logger.warn(
          `[Resource Ninja] ${resource.name} not found in index; skipped the refresh prompt because a batch caller is waiting`,
        );
      }

      if (decision === "refresh") {
        index = await refreshIndexForRecovery(
          index,
          [resource.source],
          resource.name,
        );
        resources = getIndexResources(index);

        fullSkill = resources.find(
          (s: Skill) =>
            getResourceKind(s) === resource.kind &&
            s.source === resource.source &&
            s.path === resource.remotePath,
        );
      }

      if (!fullSkill) {
        if (!suppressSuccessMessage) {
          vscode.window.showErrorMessage(
            isJapanese()
              ? `${resource.name} がインデックスに見つかりません。ソースリポジトリを確認してください。`
              : `${resource.name} not found in index. Please check source repositories.`,
          );
        }
        return createUnstartedReinstallRecord(
          resource.name,
          "not-found",
          resource.kind,
        );
      }
    }

    // The scanned copy is removed before the install writes. Refuse up front when the
    // install would write outside the folder the copy came from, instead of deleting
    // in one place and creating in another.
    {
      let expectedDestination: string | undefined;
      try {
        expectedDestination = getResourceTargetUri(
          wsFolder.uri,
          vscode.workspace.getConfiguration("resourceNinja"),
          fullSkill,
          { targetScope },
        ).fsPath;
      } catch {
        expectedDestination = undefined;
      }
      if (
        !expectedDestination ||
        !isReinstallDestinationInOriginalRoot(
          resource.rootFsPath,
          expectedDestination,
        )
      ) {
        if (!suppressSuccessMessage) {
          vscode.window.showWarningMessage(
            messages.reinstallDestinationMismatch(
              resource.name,
              resource.rootFsPath,
              expectedDestination ?? "-",
            ),
          );
        }
        return createUnstartedReinstallRecord(
          resource.name,
          "other",
          resource.kind,
        );
      }
    }

    if (!suppressRecoveryPrompt) {
      const reassignedTo = await findReassignment(
        index,
        resource,
        resource.kind === "skill" ? fullSkill.name : undefined,
        await createUpstreamOptions(),
      );
      if (
        reassignedTo &&
        !(await confirmReassignedReinstall([
          { name: resource.name, reassignedTo },
        ]))
      ) {
        return undefined;
      }
    }

    const installOptions: InstallSkillOptions = {
      targetScope,
      suppressRecoveryPrompt,
      previousDescriptions: resource,
      ...(resource.kind === "reference"
        ? { expectedReferenceTarget: vscode.Uri.file(resource.fullPath) }
        : {}),
    };
    if (
      isExplicitSingleReinstall({
        suppressSuccessMessage,
        suppressRecoveryPrompt,
        beforeRemove,
      }) &&
      decideSingleReinstall(resource.kind, resource.remotePath).mode === "in-place-file"
    ) {
      await reinstallSingleFileInPlace({
        name: resource.name,
        existingFsPath: resource.fullPath,
        skill: fullSkill,
        wsFolder,
        installOptions: { targetScope, suppressRecoveryPrompt: true },
      });
      return undefined;
    }
    let record: ReinstallBatchRecord<InstallSkillResult> | undefined;
    try {
      // A plugin always installs into the fixed Global Home `plugins`
      // directory, so a plugin scanned from a configured user-data path is
      // recreated somewhere other than it was removed from. The destination is
      // taken from the install itself, because a setting that changes while the
      // progress notification is up would make a precomputed one name a folder
      // that was never created.
      const task: ReinstallTask<InstallSkillResult> = {
        name: resource.name,
        resourceKind: resource.kind,
        exclusive:
          resource.kind === "skill" || resource.kind === "plugin"
            ? lockSkillFolderFor(async () =>
                getInstalledResourceTargets(resource.kind, resource.fullPath)
                  .targetUri,
              )
            : undefined,
        preserve: () => {
          const { targets, pluginRootFsPath } = getInstalledResourceTargets(
            resource.kind,
            resource.fullPath,
          );
          return holdReinstallCopy(
            context,
            targets,
            resource.kind === "skill" || resource.kind === "plugin",
            pluginRootFsPath
              ? () =>
                  offerPluginLocationRegistration([
                    vscode.Uri.file(pluginRootFsPath),
                  ])
              : undefined,
          );
        },
        remove: async () => {
          await beforeRemove?.();
          if (installOptions.expectedReferenceTarget) {
            const currentTarget = getResourceTargetUri(
              wsFolder.uri,
              vscode.workspace.getConfiguration("resourceNinja"),
              fullSkill,
              installOptions,
            );
            if (
              normalizeResourceRootIdentity(currentTarget.fsPath) !==
              normalizeResourceRootIdentity(installOptions.expectedReferenceTarget.fsPath)
            ) {
              throw new Error("Reference destination changed after confirmation");
            }
          }
          await deleteInstalledResourceByPath(
            resource.kind,
            resource.fullPath,
            resource.rootFsPath,
          );
        },
        install: async () => {
          // Prompts would hold the folder lock; Retry is offered after it is released.
          const installResult = await installSkill(
            fullSkill,
            wsFolder.uri,
            context,
            { ...installOptions, suppressRecoveryPrompt: true },
          );
          if (!installWasClean(installResult)) {
            throw new ReinstallAttemptError(
              installResult.transientCause ?? "incomplete",
              `Incomplete install: ${resource.name}`,
            );
          }
          return installResult;
        },
      };
      let result;
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: isJapanese()
            ? `${resource.name} を再インストール中...`
            : `Reinstalling ${resource.name}...`,
          cancellable: false,
        },
        async () => {
          result = await runReinstallTask(task);
        },
      );
      record = {
        task,
        result: result!,
      };
      record = await maybeOfferManualReinstallRetry(
        record,
        suppressSuccessMessage || suppressRecoveryPrompt,
      );

      const config = vscode.workspace.getConfiguration("resourceNinja");
      if (
        record.result.removed &&
        resource.kind === "skill" &&
        getConfiguredAutoUpdateInstruction(config)
      ) {
        const targetUri = resolveGlobalInstructionFileUri(wsFolder.uri, config);
        if (targetUri) {
          await updateInstructionFileAtUri(
            wsFolder.uri,
            context,
            targetUri,
            getGlobalInstructionTargetLabel(wsFolder.uri, config),
          );
        }
      }

      // The delete above dropped the registration for the folder it removed, so
      // the destination the install reported goes back through the same path a
      // normal install uses and keeps honouring `registerPluginLocation` and the
      // version guard. A failed install leaves `installResult` unset, and an
      // install that could not download every file must not be registered
      // either, so nothing is put back for a folder with missing content.
      if (
        resource.kind === "plugin" &&
        record.result.success &&
        record.result.value
      ) {
        await offerPluginLocationRegistration([
          record.result.value.destinationUri,
        ]);
      }

      if (record.result.success) {
        markRecentlyInstalled(fullSkill);
      }
      userResourcesProvider.refresh();
      browseProvider.refresh();
      workspaceProvider.refresh();

      if (!record.result.success) {
        if (!suppressSuccessMessage) {
          vscode.window.showErrorMessage(
            isJapanese()
              ? `再インストール失敗 (${record.result.failureKind || "other"})。${getReinstallRecoverySuffix([record])}`
              : `Reinstall failed (${record.result.failureKind || "other"}).${getReinstallRecoverySuffix([record])}`,
          );
        }
        return record;
      }

      if (!suppressSuccessMessage) {
        vscode.window.showInformationMessage(
          isJapanese()
            ? `${resource.name} を再インストールしました`
            : `Reinstalled ${resource.name}`,
        );
      }
      return record;
    } catch (error) {
      if (record?.result.success && installWasClean(record.result.value)) {
        logger.warn(
          `[Resource Ninja] Post-reinstall operation failed for ${resource.name}:`,
          error,
        );
        vscode.window.showWarningMessage(
          isJapanese()
            ? `${resource.name} は再インストールされましたが、後続の設定または表示処理は完了しませんでした。出力ログを確認し、必要な処理を再実行してください。`
            : `${resource.name} was reinstalled, but a follow-up configuration or display operation did not complete. Check the output log and retry the affected operation.`,
        );
        return record;
      }
      if (!suppressSuccessMessage) {
        vscode.window.showErrorMessage(
          isJapanese()
            ? `再インストール失敗: ${String(error)}。元のファイルはごみ箱から復元できます。`
            : `Reinstall failed: ${String(error)}. You can restore the original files from the trash.`,
        );
      }
      return undefined;
    }
  };
  const reinstallUserResourceCmd = vscode.commands.registerCommand(
    "resourceNinja.reinstallUserResource",
    reinstallUserResource,
  );

  async function reinstallBrowseGlobalHomeReference(
    skill: Skill,
    expected?: Pick<UserResource, "rootFsPath" | "fullPath">,
  ): Promise<ReinstallBatchRecord<InstallSkillResult> | undefined> {
    const previous = browseProvider.getGlobalHomeReference(skill);
    const wsFolder = vscode.workspace.workspaceFolders?.[0];
    if (
      !previous ||
      !expected ||
      !wsFolder ||
      normalizeResourceRootIdentity(previous.rootFsPath) !==
        normalizeResourceRootIdentity(expected.rootFsPath) ||
      normalizeResourceRootIdentity(previous.fullPath) !==
        normalizeResourceRootIdentity(expected.fullPath)
    ) {
      if (!wsFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
      } else {
        showStaleResourceGroupMessage();
      }
      return undefined;
    }

    const confirm = isJapanese() ? "再インストール" : "Reinstall";
    const keep = isJapanese() ? "今のまま残す" : "Keep My Copy";
    const selection = await vscode.window.showWarningMessage(
      isJapanese()
        ? `${skill.name} の Global Home ファイルを再インストールします。元のファイルはごみ箱に移動され、変更内容は置き換えられます。`
        : `Reinstall the Global Home file for ${skill.name}? The original will be moved to the trash and local changes replaced.`,
      { modal: true },
      keep,
      confirm,
    );
    if (selection !== confirm) {
      return undefined;
    }

    const revalidate = async (): Promise<UserResource> => {
      const resources = await scanUserResources(wsFolder.uri, false);
      const remotePath = normalizeInstalledRemotePath(skill.path);
      const matches = resources.filter(
        (resource) =>
          resource.kind === "reference" &&
          resource.scope === "globalHome" &&
          !resource.isReadOnly &&
          !resource.isAlternateGlobalHome &&
          resource.source === skill.source &&
          normalizeInstalledRemotePath(resource.remotePath) === remotePath,
      );
      const current = matches.length === 1 ? matches[0] : undefined;
      const target = getResourceTargetUri(
        wsFolder.uri,
        vscode.workspace.getConfiguration("resourceNinja"),
        skill,
        { targetScope: "globalHome" },
      );
      if (
        !current ||
        !isRemoteInstalledUserResource(current) ||
        normalizeResourceRootIdentity(current.rootFsPath) !==
          normalizeResourceRootIdentity(expected.rootFsPath) ||
        normalizeResourceRootIdentity(current.fullPath) !==
          normalizeResourceRootIdentity(expected.fullPath) ||
        normalizeResourceRootIdentity(target.fsPath) !==
          normalizeResourceRootIdentity(expected.fullPath)
      ) {
        throw new Error("stale-global-home-reference");
      }
      return current;
    };
    let current: UserResource;
    try {
      current = await revalidate();
    } catch (error) {
      logger.warn("[Resource Ninja] Failed to revalidate Global Home reference:", error);
      showStaleResourceGroupMessage();
      return undefined;
    }
    return reinstallUserResource(
      new UserResourceTreeItem(
        current.name,
        current.description,
        vscode.TreeItemCollapsibleState.None,
        "remoteResource",
        current,
        current.scope,
        current.kind,
        current.scopeLabel,
        undefined,
        undefined,
        current.rootFsPath,
      ),
      { beforeRemove: async () => { await revalidate(); } },
    );
  }

  const reinstallUserGroup = async (
    item: UserResourceTreeItem | undefined,
    mode: "auto" | "all",
  ): Promise<void> => {
      if (!item) {
        return;
      }

      const targets =
        await userResourcesProvider.resolveCurrentGroupResources(item);
      if (!targets) {
        showStaleResourceGroupMessage();
        return;
      }

      const groupLabel =
        item.label?.toString() ||
        (isJapanese() ? "リソースグループ" : "Resource group");
      const comparable =
        item.nodeType === "kind" && !!item.kind && COMPARABLE_UPDATE_KINDS.has(item.kind);
      if (mode === "auto" && comparable) {
        await runChangedOnlyUpdate(
          groupLabel,
          // A contained skill is carried along with its parent skill.
          withoutContainedSkills(targets).map((resource) =>
            toGroupUpdateTarget(
              resource,
              resource.rootFsPath,
              !!resource.isBuiltIn || !!resource.isReadOnly,
            ),
          ),
        );
        return;
      }

      const remoteTargets = targets.filter(isRemoteInstalledUserResource);
      if (remoteTargets.length === 0) {
        vscode.window.showInformationMessage(
          isJapanese()
            ? "このグループにリモート由来の再インストール可能なリソースはありません"
            : "This group has no remote-installed resources to reinstall",
        );
        return;
      }

      const confirmLabel = isJapanese() ? "再インストール" : "Reinstall";
      const confirm = await vscode.window.showWarningMessage(
        isJapanese()
          ? `${groupLabel} の ${remoteTargets.length} 個のリモートリソースを再インストールしますか？`
          : `Reinstall ${remoteTargets.length} remote-installed resource(s) in ${groupLabel}?`,
        {
          modal: true,
          ...(comparable
            ? {}
            : {
                detail: isJapanese()
                  ? "この種類は変わった分だけの更新に対応していないため、全件を入れ直します。"
                  : "This type cannot be updated selectively, so it reinstalls everything.",
              }),
        },
        confirmLabel,
      );
      if (confirm !== confirmLabel) {
        return;
      }
      await runBulkReinstall({
        scopeLabel: groupLabel,
        progressTitle: isJapanese()
          ? `${groupLabel} を再インストール中...`
          : `Reinstalling ${groupLabel}...`,
        items: remoteTargets,
        name: (resource) => resource.name,
        kind: (resource) => resource.kind,
        meta: (resource) => resource,
        findInIndex: (index, resource) =>
          getIndexResources(index).find(
            (skill: Skill) =>
              getResourceKind(skill) === resource.kind &&
              skill.source === resource.source &&
              skill.path === resource.remotePath,
          ),
        installedPath: (resource) => resource.fullPath,
        runOne: async (resource) =>
          (await reinstallUserResource(
            new UserResourceTreeItem(
              resource.name,
              resource.description || "",
              vscode.TreeItemCollapsibleState.None,
              "remoteResource",
              resource,
              resource.scope,
              resource.kind,
              resource.scopeLabel,
            ),
            {
              suppressSuccessMessage: true,
              suppressRecoveryPrompt: true,
            },
          )) ??
          createUnstartedReinstallRecord<InstallSkillResult>(
            resource.name,
            "other",
            resource.kind,
          ),
        interactive: true,
        afterRun: async () => {
          userResourcesProvider.refresh();
          browseProvider.refresh();
          workspaceProvider.refresh();
        },
        successMessage: (success, total) =>
          isJapanese()
            ? `${groupLabel} の ${success}/${total} 個を再インストールしました`
            : `Reinstalled ${success}/${total} resources in ${groupLabel}`,
      });
  };
  const reinstallUserResourceGroupCmd = vscode.commands.registerCommand(
    "resourceNinja.reinstallUserResourceGroup",
    (item?: UserResourceTreeItem) => reinstallUserGroup(item, "auto"),
  );

  // Command: Refresh Local
  const refreshLocalCmd = vscode.commands.registerCommand(
    "resourceNinja.refreshLocal",
    async () => {
      await gitignoreInventory.synchronize();
      workspaceProvider.refresh();
    },
  );

  // Command: Open resource file
  const openSkillFileCmd = vscode.commands.registerCommand(
    "resourceNinja.openResourceFile",
    async (item: SkillTreeItem) => {
      if (!workspaceFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      // ローカルスキルの場合は fullPath を使用
      const skill = item.skill as Skill & {
        fullPath?: string;
        isLocal?: boolean;
      };
      if (skill?.fullPath) {
        try {
          await vscode.window.showTextDocument(vscode.Uri.file(skill.fullPath));
          return;
        } catch {
          // フォールバック
        }
      }

      // インストール済みスキル（.github/skills 配下）の場合
      const config = vscode.workspace.getConfiguration(
        "resourceNinja",
        workspaceFolder.uri,
      );
      const skillsDir = getConfiguredSkillsDirectory(config);

      // ラベルからステータスアイコンを削除してスキル名を取得
      const skillName = (item.label as string).replace(/^[✓○]\s*/, "");

      const skillPath = vscode.Uri.joinPath(
        workspaceFolder.uri,
        skillsDir,
        skillName,
        "SKILL.md",
      );
      try {
        await vscode.window.showTextDocument(skillPath);
      } catch {
        vscode.window.showWarningMessage(messages.skillNotFound(skillName));
      }
    },
  );

  const deletePluginResourcesCmd = vscode.commands.registerCommand(
    "resourceNinja.deletePluginResources",
    async (item?: SkillTreeItem | UserResourceTreeItem) => {
      const pluginId = item?.pluginId;
      if (!pluginId) {
        vscode.window.showErrorMessage(
          isJapanese() ? "プラグイン情報がありません" : "No plugin information",
        );
        return;
      }

      const wsFolder = vscode.workspace.workspaceFolders?.[0];
      // A group in the User / Global tree is deleted only through the current
      // state of that exact group; a read-only, stale, or other-home group is rejected.
      const isUserGroup =
        item instanceof UserResourceTreeItem ||
        (item as { nodeType?: string }).nodeType === "plugin";
      let userGroupTargets: UserResource[] | undefined;
      if (isUserGroup) {
        const groupItem = item as UserResourceTreeItem;
        userGroupTargets =
          groupItem.readOnlyGroup === true
            ? undefined
            : await userResourcesProvider.resolveCurrentGroupResources(
                groupItem,
              );
        if (!userGroupTargets) {
          showStaleResourceGroupMessage();
          return;
        }
      }
      const workspaceResources =
        wsFolder && !isUserGroup
          ? workspaceProvider
              .getWorkspaceSkills()
              .filter(
                (resource) =>
                  !resource.isBuiltIn &&
                  getInstalledPluginId(resource) === pluginId,
              )
          : [];
      const userPluginResources =
        userGroupTargets ??
        (await scanUserResources(wsFolder?.uri, false)).filter(
          (resource) =>
            !resource.isReadOnly && getInstalledPluginId(resource) === pluginId,
        );
      const resources = [
        ...workspaceResources.map((resource) => ({
          kind: resource.kind || ("skill" as ResourceKind),
          name: resource.name,
          fullPath: resource.fullPath,
          rootFsPath: wsFolder?.uri.fsPath || path.dirname(resource.fullPath),
        })),
        ...userPluginResources.map((resource) => ({
          kind: resource.kind,
          name: resource.name,
          fullPath: resource.fullPath,
          rootFsPath: resource.rootFsPath,
        })),
      ];

      if (resources.length === 0) {
        vscode.window.showInformationMessage(
          isJapanese()
            ? `プラグイン "${pluginId}" のインストール済みリソースは見つかりません`
            : `No installed resources found for plugin "${pluginId}"`,
        );
        return;
      }

      const approve = await approveAsShown(
        resources
          .map((resource) => getInstalledResourceTargets(resource.kind, resource.fullPath))
          .filter((target) => target.isDirectoryTarget)
          .map((target) => target.targetUri),
      );
      const moveToTrash = isJapanese() ? "ごみ箱へ移動" : "Move to Trash";
      const confirm = await vscode.window.showWarningMessage(
        isJapanese()
          ? `プラグイン "${pluginId}" の ${resources.length} 個のリソースをアンインストールしますか？ファイルはごみ箱へ移動します。`
          : `Uninstall ${resources.length} resources from plugin "${pluginId}"? Files will be moved to Trash.`,
        { modal: true },
        moveToTrash,
      );
      if (confirm !== moveToTrash) {
        return;
      }

      let failed = 0;
      let completed = 0;
      let cancelled = false;
      let deletedSkills = 0;
      const failedResources: string[] = [];
      const deletedFsPaths: string[] = [];
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: isJapanese()
            ? `プラグイン "${pluginId}" のリソースをアンインストール中...`
            : `Uninstalling resources from plugin "${pluginId}"...`,
          cancellable: true,
        },
        async (progress, token) => {
          const releaseApprovals = approve(() => token.isCancellationRequested);
          for (const resource of resources) {
            if (token.isCancellationRequested) {
              cancelled = true;
              break;
            }
            progress.report({
              message: `${resource.name} (${completed + 1}/${resources.length})`,
              increment: 100 / resources.length,
            });
            try {
              await deleteInstalledResourceByPath(
                resource.kind,
                resource.fullPath,
                resource.rootFsPath,
              );
              deletedFsPaths.push(resource.fullPath);
              if (resource.kind === "skill") {
                deletedSkills++;
              }
            } catch (error) {
              failed++;
              failedResources.push(resource.name);
              logger.error(
                `[Resource Ninja] Failed to delete plugin resource ${resource.name}:`,
                error,
              );
            }
            completed++;
          }
          releaseApprovals();
        },
      );

      await unregisterPluginLocations(deletedFsPaths, pluginId);

      workspaceProvider.refresh();
      userResourcesProvider.refresh();
      browseProvider.refresh();
      const config = vscode.workspace.getConfiguration(
        "resourceNinja",
        wsFolder?.uri,
      );
      if (
        wsFolder &&
        deletedSkills > 0 &&
        getConfiguredAutoUpdateInstruction(config)
      ) {
        await updateInstructionFile(wsFolder.uri, context);
      }
      const success = completed - failed;
      if (failedResources.length > 0 || cancelled) {
        const total = cancelled ? completed : resources.length;
        vscode.window.showWarningMessage(
          `${getBatchFailureMessage(
            isJapanese()
              ? `プラグイン "${pluginId}" のリソースのアンインストール`
              : `Uninstall plugin "${pluginId}" resources`,
            success,
            total,
            failedResources,
          )}${cancelled ? getBatchCancellationSuffix(completed, resources.length) : ""}`,
        );
      } else {
        vscode.window.showInformationMessage(
          isJapanese()
            ? `プラグイン "${pluginId}" の ${success}/${resources.length} 個のリソースをアンインストールしました`
            : `Deleted ${success}/${resources.length} resources from plugin "${pluginId}"`,
        );
      }
    },
  );

  // Command: Open skill folder
  const openSkillFolderCmd = vscode.commands.registerCommand(
    "resourceNinja.openResourceFolder",
    async (item: SkillTreeItem) => {
      if (!workspaceFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      // ローカルスキルの場合は fullPath からフォルダパスを取得
      const skill = item.skill as Skill & {
        fullPath?: string;
        isLocal?: boolean;
      };
      if (skill?.fullPath) {
        const folderPath = path.dirname(skill.fullPath);
        await vscode.commands.executeCommand(
          "revealFileInOS",
          vscode.Uri.file(folderPath),
        );
        return;
      }

      // インストール済みスキル（.github/skills 配下）の場合
      const config = vscode.workspace.getConfiguration(
        "resourceNinja",
        workspaceFolder.uri,
      );
      const skillsDir = getConfiguredSkillsDirectory(config);

      // ラベルからステータスアイコンを削除してスキル名を取得
      const skillName = (item.label as string).replace(/^[✓○]\s*/, "");

      const folderPath = vscode.Uri.joinPath(
        workspaceFolder.uri,
        skillsDir,
        skillName,
      );

      await vscode.commands.executeCommand("revealFileInOS", folderPath);
    },
  );

  // Command: Edit "When to Use" description
  const editWhenToUseCmd = vscode.commands.registerCommand(
    "resourceNinja.editWhenToUse",
    async (item: SkillTreeItem) => {
      if (!workspaceFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      const skill = item.skill;
      if (!skill?.name) {
        return;
      }
      if (getResourceKind(skill) !== "skill") {
        vscode.window.showWarningMessage(
          isJapanese()
            ? "使いどころ（When to Use）の編集はスキルのみ対応しています"
            : "When to Use editing is only available for skills",
        );
        return;
      }

      const config = vscode.workspace.getConfiguration(
        "resourceNinja",
        workspaceFolder.uri,
      );
      const skillsDir = getConfiguredSkillsDirectory(config);

      // メタデータファイルのパス
      const metaPath = vscode.Uri.joinPath(
        workspaceFolder.uri,
        skillsDir,
        skill.name,
        ".skill-meta.json",
      );

      // SKILL.md のパス
      const skillMdPath = vscode.Uri.joinPath(
        workspaceFolder.uri,
        skillsDir,
        skill.name,
        "SKILL.md",
      );

      // 既存のメタデータを読み込む（なければ生成）
      let meta: {
        name: string;
        source: string;
        description: string;
        description_ja?: string;
        whenToUse?: string;
        customWhenToUse?: string;
        categories: string[];
        installedAt: string;
      };
      const storedMeta = await readJsonObject(metaPath);
      if (
        storedMeta.status === "unreadable" ||
        storedMeta.status === "invalid"
      ) {
        // Writing a new one would lose where the copy came from and its revision.
        vscode.window.showErrorMessage(
          isJapanese()
            ? `${metaPath.fsPath} が読めないか壊れているため、変更しませんでした。修正してから再実行してください。`
            : `${metaPath.fsPath} is unreadable or invalid, so it was not changed. Fix it and try again.`,
        );
        return;
      }
      if (storedMeta.status === "loaded") {
        meta = storedMeta.value as typeof meta;
        // The sidecar can arrive from a third-party repository, so a path found
        // inside it is dropped instead of being written back.
        stripSkillMetaLocalPaths(meta as unknown as Record<string, unknown>);
      } else {
        // メタデータがない場合は SKILL.md から生成
        try {
          await vscode.workspace.fs.stat(skillMdPath);
          const description =
            await extractDescriptionFromSkillMd(skillMdPath);

          meta = {
            name: skill.name,
            source: normalizeSkillMetaSource({}),
            description: description,
            categories: [],
            installedAt: new Date().toISOString(),
          };
        } catch {
          vscode.window.showErrorMessage(
            isJapanese()
              ? "スキルファイルが見つかりません"
              : "Skill file not found",
          );
          return;
        }
      }

      // 現在の値を取得（カスタム > whenToUse > description）
      const currentValue =
        meta.customWhenToUse || meta.whenToUse || meta.description || "";

      // 入力ダイアログを表示
      const instructionTarget = getInstructionTargetLabel(config, isJapanese());
      const instructionTargetEnabled = isInstructionTargetEnabled(config);
      const autoUpdateInstruction = getConfiguredAutoUpdateInstruction(config);
      const newValue = await vscode.window.showInputBox({
        title: isJapanese()
          ? `${skill.name} の使いどころ（When to Use）を編集`
          : `Edit When to Use for ${skill.name}`,
        prompt: isJapanese()
          ? !instructionTargetEnabled
            ? "説明文メタデータを保存します。インストラクションファイル同期先は無効です（空にするとデフォルトに戻ります）"
            : autoUpdateInstruction
              ? `生成される instruction block に表示する説明文を入力してください（同期先: ${instructionTarget}、空にするとデフォルトに戻ります）`
              : `説明文メタデータを保存します。自動更新は無効です。必要に応じて「リソース出力を再生成」で ${instructionTarget} を更新してください（空にするとデフォルトに戻ります）`
          : !instructionTargetEnabled
            ? "Save the description metadata. Instruction file sync target is disabled (leave empty to reset to default)"
            : autoUpdateInstruction
              ? `Enter the description shown in the generated instruction block (target: ${instructionTarget}; leave empty to reset to default)`
              : `Save the description metadata. Automatic instruction updates are disabled; run Regenerate Resource Output to refresh ${instructionTarget} when needed (leave empty to reset to default)`,
        value: currentValue,
        placeHolder: isJapanese()
          ? "例: エージェントワークフローの設計・レビュー・改善"
          : "e.g., Design, review, and improve agent workflows",
      });

      // キャンセルされた場合
      if (newValue === undefined) {
        return;
      }

      // メタデータを更新
      if (newValue.trim() === "") {
        // 空の場合はカスタム値を削除
        delete meta.customWhenToUse;
      } else {
        meta.customWhenToUse = newValue.trim();
      }

      // 保存
      await vscode.workspace.fs.writeFile(
        metaPath,
        Buffer.from(JSON.stringify(meta, null, 2), "utf-8"),
      );

      // 設定された instruction file を更新
      const shouldUpdateInstructionIndex =
        instructionTargetEnabled && autoUpdateInstruction;
      if (shouldUpdateInstructionIndex) {
        await updateInstructionFile(workspaceFolder.uri, context);
      }

      vscode.window.showInformationMessage(
        isJapanese()
          ? shouldUpdateInstructionIndex
            ? `${skill.name} の説明を更新し、${instructionTarget} を更新しました`
            : instructionTargetEnabled
              ? `${skill.name} の説明メタデータを保存しました。自動更新は無効です。必要に応じて「リソース出力を再生成」を実行してください。`
              : `${skill.name} の説明メタデータを保存しました。インストラクションファイル同期先は無効です。`
          : shouldUpdateInstructionIndex
            ? `Updated description for ${skill.name} and refreshed ${instructionTarget}`
            : instructionTargetEnabled
              ? `Saved description metadata for ${skill.name}. Automatic instruction updates are disabled; run Regenerate Resource Output when needed.`
              : `Saved description metadata for ${skill.name}. Instruction file sync target is disabled.`,
      );

      workspaceProvider.refresh();
    },
  );

  /**
   * 一括インストールで、同じ場所へ書き込まれる項目があれば、黙って上書きし合わないように確認する。
   * 宛先は実際のインストールと同じ getResourceTargetUri で求める。undefined は中止。
   */
  async function resolveBatchInstallCollisions<T extends { skill: Skill }>(
    items: readonly T[],
    workspaceUri: vscode.Uri,
    installTarget: InstallSkillOptions,
  ): Promise<T[] | undefined> {
    const config = vscode.workspace.getConfiguration("resourceNinja");
    const collisions = findInstallCollisions(
      items,
      ({ skill }) => {
        try {
          return getResourceTargetUri(workspaceUri, config, skill, installTarget)
            .fsPath;
        } catch {
          return undefined;
        }
      },
      process.platform === "linux",
    );
    if (collisions.length === 0) {
      return [...items];
    }

    const isJa = isJapanese();
    const describeGroup = (group: (typeof collisions)[number]) =>
      `${group.items.map(({ skill }) => skill.name).join(isJa ? "、" : ", ")}`;
    const summary = collisions.slice(0, 3).map(describeGroup).join(" / ");
    const more =
      collisions.length > 3
        ? isJa
          ? ` ほか ${collisions.length - 3} 組`
          : ` and ${collisions.length - 3} more`
        : "";
    const keepFirst = isJa ? "最初の 1 件だけインストール" : "Install the first of each";
    const choice = await vscode.window.showWarningMessage(
      isJa
        ? `選択したリソースのうち ${collisions.length} 組は、同じ場所へインストールされ、後のものが先のものを上書きします。\n${summary}${more}`
        : `${collisions.length} group(s) of the selected resources would be installed to the same location, and a later one would overwrite an earlier one.\n${summary}${more}`,
      { modal: true },
      keepFirst,
    );
    if (choice !== keepFirst) {
      return undefined;
    }
    return keepFirstOfEachCollision(items, collisions);
  }

  /**
   * Installing over an existing copy that was edited, has no record or came from elsewhere
   * asks first. Returns the items to install, or undefined when the user cancels.
   */
  async function confirmEditedInstall<T extends { skill: Skill }>(
    items: readonly T[],
    workspaceUri: vscode.Uri,
    installTarget: InstallSkillOptions,
  ): Promise<T[] | undefined> {
    const config = vscode.workspace.getConfiguration("resourceNinja");
    const existing: Array<{ item: T; fullPath: string; kind: ResourceKind }> = [];
    for (const item of items) {
      const kind = getResourceKind(item.skill);
      // The installer refuses to replace a reference note, so there is nothing to offer.
      if (kind === "reference") {
        continue;
      }
      let target: vscode.Uri;
      try {
        target = getResourceTargetUri(workspaceUri, config, item.skill, installTarget);
      } catch {
        continue; // The install reports an unusable destination itself.
      }
      const fullPath =
        kind === "skill"
          ? path.join(target.fsPath, "SKILL.md")
          : kind === "plugin"
            ? path.join(target.fsPath, "plugin.json")
            : target.fsPath;
      const unit = getInstalledResourceTargets(kind, fullPath).targetUri;
      if (
        await vscode.workspace.fs.stat(unit).then(
          () => true,
          () => false,
        )
      ) {
        existing.push({ item, fullPath, kind });
      }
    }
    if (existing.length === 0) {
      return [...items];
    }

    const ja = isJapanese();
    const listFiles = createUpstreamFileLister();
    const flagged = new Map<T, BulkEditState>();
    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: ja ? "インストール先の編集を確認中..." : "Checking the destination for local edits...",
      },
      async () => {
        for (const { item, fullPath, kind } of existing) {
          const meta = await readJsonObject<SkillMeta>(
            vscode.Uri.file(getResourceMetadataPath(fullPath, kind)),
          );
          const samePath = (value: string) =>
            value.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
          const sameOrigin =
            meta.status === "loaded" &&
            normalizeSkillMetaSource(meta.value) ===
              normalizeSkillMetaSource({ source: item.skill.source, remotePath: item.skill.path }) &&
            (!meta.value.remotePath ||
              samePath(meta.value.remotePath) === samePath(item.skill.path));
          const state = sameOrigin
            ? (await checkInstalledEdits(fullPath, kind, listFiles)).state
            : "unverified";
          if (state !== "clean") {
            flagged.set(item, state);
          }
        }
      },
    );
    if (flagged.size === 0) {
      return [...items];
    }

    const keep = ja ? "編集したものは残す" : "Keep Edited Items";
    const overwrite = ja ? "編集したものも上書き" : "Overwrite Edited Too";
    const listed = [...flagged]
      .slice(0, 10)
      .map(([item, state]) =>
        state === "edited"
          ? item.skill.name
          : ja
            ? `${item.skill.name}（未確認）`
            : `${item.skill.name} (not verified)`,
      )
      .join("\n");
    const choice = await vscode.window.showWarningMessage(
      ja
        ? `${flagged.size} 個は、インストール先に編集されたコピー（または確認できないコピー）があります。上書きしますか？`
        : `${flagged.size} item(s) already exist there with local edits (or could not be checked). Overwrite them?`,
      { modal: true, detail: flagged.size > 10 ? `${listed}\n...` : listed },
      keep,
      overwrite,
    );
    if (choice === keep) {
      const kept = items.filter((item) => !flagged.has(item));
      if (kept.length === 0) {
        void vscode.window.showInformationMessage(
          ja ? "インストール先のコピーはそのままです。" : "The existing copy was kept.",
        );
      }
      return kept;
    }
    return choice === overwrite ? [...items] : undefined;
  }

  /**
   * 選んだ複数のリソースを、1 回の確認でまとめてインストールする。
   * 入口は 3 つ（Browse の複数選択、Browse 上部の一覧、ソース行）で、確認・衝突チェック・結果通知は共通。
   * キュレーション済みのセット / プラグイン中身の選択（installBundle）とは別の流れで、
   * 複数のソースにまたがる選択も扱う。
   */
  async function installResourceBatch(
    candidates: readonly Skill[],
    label: string,
  ): Promise<void> {
    const wsFolder = vscode.workspace.workspaceFolders?.[0];
    if (!wsFolder) {
      vscode.window.showErrorMessage(messages.noWorkspace());
      return;
    }
    const isJa = isJapanese();

    const seen = new Set<string>();
    const resources = candidates.filter((skill) => {
      const key = getResourceIdentityKeys(skill)[0] || `${skill.source}:${skill.path}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
    const installable = resources.filter(
      (skill) => !browseProvider.isSkillInstalled(skill),
    );
    const alreadyInstalled = resources.length - installable.length;
    if (installable.length === 0) {
      vscode.window.showInformationMessage(
        isJa
          ? "インストールできるリソースが選択されていません（選択したものはインストール済みです）"
          : "Nothing to install: the selected resources are already installed",
      );
      return;
    }

    const installTarget = await pickInstallTarget(installable[0], installable);
    if (!installTarget) {
      return;
    }
    const pickedItems = installable.map((skill) => ({ skill }));
    const resolved = await resolveBatchInstallCollisions(
      pickedItems,
      wsFolder.uri,
      installTarget,
    );
    if (!resolved) {
      return;
    }
    const approved = await confirmEditedInstall(resolved, wsFolder.uri, installTarget);
    if (!approved?.length) {
      return;
    }
    const toInstall = approved.map(({ skill }) => skill);
    if (!(await confirmHookInstall(toInstall))) {
      return;
    }

    const kindCounts = toInstall.reduce((counts, skill) => {
      const kind = getResourceKind(skill);
      counts.set(kind, (counts.get(kind) || 0) + 1);
      return counts;
    }, new Map<ResourceKind, number>());
    const kindSummary = Array.from(kindCounts.entries())
      .map(([kind, count]) => `${getResourceKindLabel(kind, isJa)}: ${count}`)
      .join(", ");
    const hasMcpConfig = kindCounts.has("mcp");
    const mcpInstallOptions = hasMcpConfig
      ? await pickMcpInstallMode(kindCounts.get("mcp") || 0)
      : {};
    if (!mcpInstallOptions) {
      return;
    }

    const skippedNote =
      alreadyInstalled > 0
        ? isJa
          ? `\nインストール済みの ${alreadyInstalled} 個は対象外です。`
          : `\n${alreadyInstalled} already installed resource(s) are left out.`
        : "";
    const installLabel = isJa ? "インストール" : "Install";
    const confirm = await vscode.window.showInformationMessage(
      isJa
        ? `${label}: ${toInstall.length} 個のリソースをインストールしますか？\n${kindSummary}${skippedNote}`
        : `${label}: install ${toInstall.length} resource(s)?\n${kindSummary}${skippedNote}`,
      { modal: true },
      installLabel,
    );
    if (confirm !== installLabel) {
      return;
    }

    let completed = 0;
    let cancelled = false;
    let quotaStop: { resetAt?: string } | undefined;
    let installedSkills = 0;
    const failedResources: string[] = [];
    const harnessNotices = new Set<string>();
    const deferredHarnessRules: string[] = [];
    const mcpConfigSummaries: string[] = [];
    const installedPluginUris: vscode.Uri[] = [];

    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: isJa ? `${label} をインストール中...` : `Installing ${label}...`,
        cancellable: true,
      },
      async (progress, token) => {
        for (const skill of toInstall) {
          if (token.isCancellationRequested) {
            cancelled = true;
            break;
          }
          quotaStop = getLowGitHubQuota();
          if (quotaStop) {
            cancelled = true;
            break;
          }
          progress.report({
            message: `${skill.name} (${completed + 1}/${toInstall.length})`,
            increment: 100 / toInstall.length,
          });
          try {
            const installResult = await installSkill(skill, wsFolder.uri, context, {
              ...installTarget,
              ...mcpInstallOptions,
              suppressRecoveryPrompt: true,
            });
            if (!installWasClean(installResult)) {
              throw new Error(`Incomplete install: ${skill.name}`);
            }
            const mcpConfigSummary = formatMcpConfigUpdateSummary(
              installResult.mcpConfigUpdate,
            );
            if (mcpConfigSummary) {
              mcpConfigSummaries.push(`${skill.name}: ${mcpConfigSummary}`);
            }
            const harnessNotice = formatHarnessLinkNotice(
              installResult.harnessLink,
            );
            if (harnessNotice) {
              harnessNotices.add(harnessNotice);
            }
            markRecentlyInstalled(skill);
            if (getResourceKind(skill) === "skill") {
              installedSkills++;
            }
            if (getResourceKind(skill) === "plugin") {
              installedPluginUris.push(installResult.destinationUri);
            }
          } catch (error) {
            logger.error(`Failed to install ${skill.name}:`, error);
            failedResources.push(skill.name);
            if (error instanceof HarnessInstructionDeferredError) {
              deferredHarnessRules.push(
                `${skill.name} (${describeHarnessDeferral(error)})`,
              );
            }
          }
          completed++;
        }
      },
    );

    const failed = failedResources.length;
    if (deferredHarnessRules.length > 0) {
      vscode.window.showWarningMessage(
        messages.harnessRuleDeferred(
          deferredHarnessRules.slice(0, 3).join(", "),
          isJa ? "applyTo を変換できない" : "applyTo cannot be converted",
        ),
      );
    }
    for (const notice of harnessNotices) {
      vscode.window.showWarningMessage(notice);
    }
    const cancelSuffix = quotaStop
      ? getBatchRateLimitSuffix(completed, toInstall.length)
      : cancelled
        ? getBatchCancellationSuffix(completed, toInstall.length)
        : "";
    if (failed > 0) {
      const failedSummary = `${failedResources.slice(0, 3).join(", ")}${failed > 3 ? "..." : ""}`;
      vscode.window.showWarningMessage(
        isJa
          ? `${label}: ${completed - failed}/${completed} 個インストール完了（${failed} 個失敗: ${failedSummary}）${cancelSuffix}。原因は出力ログで確認してください。`
          : `${label}: ${completed - failed}/${completed} installed (${failed} failed: ${failedSummary})${cancelSuffix}. Check the output log for the cause.`,
      );
    } else if (cancelled) {
      vscode.window.showWarningMessage(
        `${label}: ${completed} ${isJa ? "件インストール完了" : "installed"}${cancelSuffix}`,
      );
    } else {
      vscode.window.showInformationMessage(
        isJa
          ? `${label} のインストール完了（${toInstall.length} 個のリソース）`
          : `${label} installed (${toInstall.length} resources)`,
      );
    }

    if (mcpConfigSummaries.length > 0) {
      vscode.window.showInformationMessage(mcpConfigSummaries.join("\n"));
    }

    try {
      await offerPluginLocationRegistration(installedPluginUris);
    } catch (error) {
      logger.warn(`[Resource Ninja] Batch plugin registration failed:`, error);
      vscode.window.showWarningMessage(
        isJa
          ? "リソースのインストールは完了しましたが、プラグインの登録は完了しませんでした。出力ログを確認し、登録を再実行してください。"
          : "Resources were installed, but plugin registration did not complete. Check the output log and retry registration.",
      );
    }

    const config = vscode.workspace.getConfiguration("resourceNinja");
    if (
      installedSkills > 0 &&
      canInstructionSyncForTarget(installTarget) &&
      getConfiguredAutoUpdateInstruction(config)
    ) {
      await updateInstructionFile(wsFolder.uri, context);
    }

    workspaceProvider.refresh();
    browseProvider.refresh();
  }

  /** 候補の一覧から、複数のリソースをチェックして選ぶ。何も選ばなければ undefined。 */
  async function pickResourcesToInstall(
    resources: readonly Skill[],
    title: string,
  ): Promise<Skill[] | undefined> {
    const isJa = isJapanese();
    const index = skillIndex ?? (await loadSkillIndex(context));
    const sources = getIndexSources(index);
    const items = resources
      .filter((skill) => !browseProvider.isSkillInstalled(skill))
      .map((skill) => {
        const kind = getResourceKind(skill);
        const source = sources.find((candidate) => candidate.id === skill.source);
        const invocation =
          kind === "skill" ? normalizeSkillInvocation(skill.invocation) : "auto";
        return {
          label: `$(${getInvocationIconId(
            kind === "skill" ? skill.invocation : undefined,
            getResourceKindIcon(kind),
          )}) ${skill.name}`,
          description: [
            source?.name || skill.source,
            getResourceKindLabel(kind, isJa),
            invocation === "auto" ? undefined : getInvocationLabelText(invocation, isJa),
          ]
            .filter(Boolean)
            .join(" · "),
          detail: getLocalizedDescription(skill, isJa),
          skill,
        };
      });
    if (items.length === 0) {
      vscode.window.showInformationMessage(
        isJa
          ? "インストールできるリソースがありません（すべてインストール済みか、絞り込みで 0 件です）"
          : "No installable resources (all are installed, or the filter matches none)",
      );
      return undefined;
    }
    const picked = await vscode.window.showQuickPick(items, {
      canPickMany: true,
      title,
      placeHolder: isJa
        ? "インストールするリソースにチェック（複数選択可）"
        : "Check the resources to install (multiple selection)",
      matchOnDescription: true,
      matchOnDetail: true,
    });
    return picked && picked.length > 0 ? picked.map((item) => item.skill) : undefined;
  }

  /**
   * An explicit single reinstall of one plain file (agent, prompt, instruction, cursor
   * rule). The current file and its metadata sidecar stay in place until the download is
   * verified and written, and are put back when anything fails. Nothing is moved to the
   * trash first.
   */
  async function reinstallSingleFileInPlace(input: {
    name: string;
    existingFsPath: string;
    skill: Skill;
    wsFolder: vscode.WorkspaceFolder;
    installOptions: InstallSkillOptions;
  }): Promise<boolean> {
    const { name, existingFsPath, skill, wsFolder, installOptions } = input;
    const kind = getResourceKind(skill);
    let expected = "";
    try {
      expected = getResourceTargetUri(
        wsFolder.uri,
        vscode.workspace.getConfiguration("resourceNinja"),
        skill,
        installOptions,
      ).fsPath;
    } catch {
      expected = "";
    }
    if (
      !expected ||
      normalizeResourceRootIdentity(expected) !==
        normalizeResourceRootIdentity(existingFsPath)
    ) {
      void vscode.window.showWarningMessage(
        messages.reinstallDestinationMismatch(
          name,
          path.dirname(existingFsPath),
          expected || "-",
        ),
      );
      return false;
    }
    if (
      vscode.workspace.textDocuments.some(
        (document) =>
          document.isDirty &&
          document.uri.scheme === "file" &&
          isOpenDocumentWithin(existingFsPath, document.uri.fsPath),
      )
    ) {
      void vscode.window.showWarningMessage(messages.singleReinstallFileDirty(name));
      return false;
    }
    const captured = await captureSingleFile(
      existingFsPath,
      getResourceMetadataPath(existingFsPath, kind),
    );
    if (captured.status !== "captured") {
      void vscode.window.showWarningMessage(
        messages.singleReinstallFileUnreadable(name),
      );
      return false;
    }
    const confirm = isJapanese() ? "再インストール" : "Reinstall";
    const keep = isJapanese() ? "今のまま残す" : "Keep My Copy";
    const choice = await vscode.window.showWarningMessage(
      messages.singleReinstallFileConfirm(name, existingFsPath),
      { modal: true },
      keep,
      confirm,
    );
    if (choice !== confirm) {
      return false;
    }
    let outcome: Awaited<ReturnType<typeof replaceSingleFile>> | undefined;
    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: isJapanese()
            ? `${name} を再インストール中...`
            : `Reinstalling ${name}...`,
        },
        async () => {
          outcome = await replaceSingleFile(
            captured.snapshot,
            path.join(context.globalStorageUri.fsPath, "reinstall-backups"),
            async () =>
              installWasClean(
                await installSkill(skill, wsFolder.uri, context, installOptions),
              ),
          );
        },
      );
    } finally {
      workspaceProvider.refresh();
      userResourcesProvider.refresh();
      browseProvider.refresh();
    }
    switch (outcome?.status) {
      case "updated":
        markRecentlyInstalled(skill);
        void vscode.window.showInformationMessage(
          isJapanese()
            ? `${name} を再インストールしました`
            : `Reinstalled ${name}`,
        );
        return true;
      case "restored":
        void vscode.window.showErrorMessage(
          messages.singleReinstallFileRestored(name),
        );
        return false;
      case "restore-failed":
        void vscode.window.showErrorMessage(
          messages.singleReinstallFileRestoreFailed(name, outcome.backup),
        );
        return false;
      default:
        void vscode.window.showWarningMessage(
          messages.singleReinstallFileChanged(name),
        );
        return false;
    }
  }

  async function pickInstallTarget(
    skill: Skill,
    selection: Skill[] = [skill],
  ): Promise<
    | {
        targetScope: InstallTargetScope;
        customTargetUri?: vscode.Uri;
      }
    | undefined
  > {
    const activeWorkspaceFolder = workspaceFolder;
    if (!activeWorkspaceFolder) {
      vscode.window.showErrorMessage(messages.noWorkspace());
      return undefined;
    }

    const previewTargetPath = (
      skill: Skill,
      targetScope: InstallTargetScope,
    ): string => {
      if (targetScope === "custom") {
        return isJapanese() ? "選択したフォルダー" : "Selected folder";
      }

      const config = vscode.workspace.getConfiguration("resourceNinja");
      const targetUri = getResourceTargetUri(
        activeWorkspaceFolder.uri,
        config,
        skill,
        {
          targetScope,
        },
      );
      const relative = path.relative(
        activeWorkspaceFolder.uri.fsPath,
        targetUri.fsPath,
      );
      if (
        relative &&
        !relative.startsWith("..") &&
        !path.isAbsolute(relative)
      ) {
        return relative.replace(/\\/g, "/");
      }
      return targetUri.fsPath;
    };

    // Reference notes install only to the Copilot global home; no other scope is offered.
    if (getResourceKind(skill) === "reference") {
      const referenceTarget = await vscode.window.showQuickPick(
        [
          {
            label: `$(home) ${messages.installTargetCopilotHomeLabel()}`,
            description: messages.installTargetCopilotHomeDescription(
              previewTargetPath(skill, "globalHome"),
            ),
            targetScope: "globalHome" as InstallTargetScope,
          },
        ],
        { placeHolder: messages.installTargetPlaceholder(skill.name) },
      );
      return referenceTarget ? { targetScope: "globalHome" } : undefined;
    }

    const userDataPreview = previewTargetPath(skill, "userData");
    const globalHomePreview = previewTargetPath(skill, "globalHome");

    const isJa = isJapanese();
    const pickerConfig = vscode.workspace.getConfiguration("resourceNinja");
    const userDataRootFsPath = getVsCodeUserDataPath({
      appName: vscode.env.appName,
    });
    const legacyUserProfileEnabled =
      getConfiguredLegacyUserProfileInstallTarget(pickerConfig);
    const targetFsPath = (scope: InstallTargetScope): string =>
      getResourceTargetUri(activeWorkspaceFolder.uri, pickerConfig, skill, {
        targetScope: scope,
      }).fsPath;
    // `undefined` means the folder could not be inspected; a missing one is empty.
    const hasEntries = async (fsPath: string): Promise<boolean | undefined> => {
      try {
        const entries = await vscode.workspace.fs.readDirectory(
          vscode.Uri.file(path.dirname(fsPath)),
        );
        return entries.length > 0;
      } catch (error) {
        return isFileNotFoundError(error) ? false : undefined;
      }
    };
    const workspacePath = targetFsPath("workspace");
    const userDataPath = targetFsPath("userData");
    const globalHomePath = targetFsPath("globalHome");
    const userDataLegacy = isLegacyUserProfileLocation(
      userDataPath,
      userDataRootFsPath,
    );
    const workspaceState = classifyInstallDestination({
      hasExistingEntries: await hasEntries(workspacePath),
    });
    const userDataState = classifyInstallDestination({
      legacyUserProfile: userDataLegacy,
      legacyInstallTargetEnabled: legacyUserProfileEnabled,
      hasExistingEntries: await hasEntries(userDataPath),
    });
    const globalHomeState = classifyInstallDestination({
      hasExistingEntries: await hasEntries(globalHomePath),
    });
    // The same root names the side view uses, followed by the real path.
    const destinationDetail = (
      rootLabel: string,
      state: Parameters<typeof formatInstallDestinationDetail>[0],
      fsPath: string,
    ): string =>
      `${rootLabel} · ${formatInstallDestinationDetail(state, fsPath, isJa)}`;

    type InstallTargetPickItem = vscode.QuickPickItem & {
      targetScope?: InstallTargetScope;
      customTargetUri?: vscode.Uri;
    };
    const offerUserProfile =
      userDataPreview !== globalHomePreview && allowsNewInstall(userDataState);
    const pickItems: InstallTargetPickItem[] = [
      {
        label: `$(repo) ${messages.installTargetWorkspaceLabel()}`,
        description: messages.installTargetWorkspaceDescription(
          previewTargetPath(skill, "workspace"),
        ),
        detail: destinationDetail(
          activeWorkspaceFolder.name,
          workspaceState,
          workspacePath,
        ),
        targetScope: "workspace" as InstallTargetScope,
      },
      // Kinds with no VS Code user-data location of their own resolve to the
      // global home, so offering both scopes would list the same folder twice.
      ...(userDataPreview === globalHomePreview || !offerUserProfile
        ? []
        : [
            {
              label: `$(account) ${messages.installTargetUserProfileLabel()}`,
              description:
                messages.installTargetUserProfileDescription(userDataPreview),
              detail: destinationDetail(
                USER_PROFILE_DESTINATION_LABEL,
                userDataState,
                userDataPath,
              ),
              targetScope: "userData" as InstallTargetScope,
            },
          ]),
      {
        label: `$(home) ${messages.installTargetCopilotHomeLabel()}`,
        description:
          messages.installTargetCopilotHomeDescription(globalHomePreview),
        detail: destinationDetail(
          getGlobalHomeRootLabel(pickerConfig),
          globalHomeState,
          globalHomePath,
        ),
        targetScope: "globalHome" as InstallTargetScope,
      },
      {
        label: `$(folder) ${messages.installTargetCustomLabel()}`,
        description: messages.installTargetCustomDescription(),
        targetScope: "custom" as InstallTargetScope,
      },
    ];

    if (userDataPreview !== globalHomePreview && !offerUserProfile) {
      // Not selectable on purpose: the folder stays visible in the side view,
      // and this line says why it is missing here.
      pickItems.push({
        label: isJa
          ? `閲覧のみ（旧 User Profile・新規インストール対象外）: ${userDataPath}`
          : `Browse only (legacy User Profile, not offered for new installs): ${userDataPath}`,
        kind: vscode.QuickPickItemKind.Separator,
      });
    }

    const offerHarnessTargets =
      selection.length > 0 &&
      selection.every((entry) => getResourceKind(entry) === "instruction");
    if (offerHarnessTargets) {
      const harnessItem = (
        scope: HarnessInstallScope,
        icon: string,
        name: string,
      ): InstallTargetPickItem => {
        const directory = getHarnessInstructionDirectory(
          scope,
          activeWorkspaceFolder.uri.fsPath,
        );
        const codexFiles = isCodexHarnessScope(scope)
          ? getCodexGuidanceFiles(scope, activeWorkspaceFolder.uri.fsPath)
          : undefined;
        const personal =
          scope === "claudeUserRules" || scope === "codexUserInstructions";
        const summary = codexFiles
          ? isJa
            ? "AGENTS.md に管理リンクを追加 · 自動読込は保証されません"
            : "Adds a managed link to AGENTS.md · not auto-loaded"
          : isJa
            ? "自動検出 · applyTo は同じ意味に変換できるものだけ"
            : "Auto-discovered · applyTo converted only when equivalent";
        return {
          label: `${icon} ${name}`,
          description: personal
            ? `${isJa ? "全プロジェクトに影響" : "Affects every project"} · ${summary}`
            : summary,
          detail: codexFiles
            ? `${directory} · AGENTS.md: ${codexFiles.agentsPath}`
            : directory,
          targetScope: scope,
        };
      };
      pickItems.push(
        {
          label: isJa
            ? "他のエージェント向け（ワークスペース）"
            : "Other agents (workspace)",
          kind: vscode.QuickPickItemKind.Separator,
        },
        harnessItem("claudeRules", "$(terminal)", "Claude Code rules"),
        harnessItem("codexInstructions", "$(terminal)", "Codex instructions"),
        {
          label: isJa
            ? "他のエージェント向け（個人用・明示選択のみ）"
            : "Other agents (personal, explicit choice only)",
          kind: vscode.QuickPickItemKind.Separator,
        },
        harnessItem("claudeUserRules", "$(account)", "Claude Code rules (personal)"),
        harnessItem(
          "codexUserInstructions",
          "$(account)",
          "Codex instructions (personal)",
        ),
      );
    }

    // Standard skill folders that already hold skills but were never configured.
    // An explicit choice only: nothing about them is tracked after the install.
    if (
      selection.length > 0 &&
      selection.every((entry) => getResourceKind(entry) === "skill") &&
      activeWorkspaceFolder.uri.scheme === "file" &&
      getConfiguredAutoDetectWorkspaceSkillRoots(pickerConfig)
    ) {
      const detectedRoots = await findAutoDetectedSkillRoots(
        activeWorkspaceFolder.uri.fsPath,
        getConfiguredWorkspaceResourceRoots(
          activeWorkspaceFolder.uri,
          pickerConfig,
        )
          .filter((root) => root.detectionBase === "skills")
          .map((root) => root.rootUri.fsPath),
      );
      if (detectedRoots.length > 0) {
        pickItems.push({
          label: isJa
            ? "検出したスキル フォルダー（明示選択のみ）"
            : "Detected skill folders (explicit choice only)",
          kind: vscode.QuickPickItemKind.Separator,
        });
        for (const detected of detectedRoots) {
          pickItems.push({
            label: `$(folder) ${path
              .relative(activeWorkspaceFolder.uri.fsPath, detected)
              .replace(/\\/g, "/")}`,
            description: isJa
              ? "設定外のフォルダー · 生成物・更新の対象にはなりません"
              : "Not configured · excluded from generated output and updates",
            detail: detected,
            targetScope: "custom" as InstallTargetScope,
            customTargetUri: vscode.Uri.file(detected),
          });
        }
      }
    }

    const selected = await vscode.window.showQuickPick(pickItems, {
      placeHolder: messages.installTargetPlaceholder(skill.name),
      matchOnDetail: true,
    });

    if (!selected?.targetScope) {
      return undefined;
    }

    if (isHarnessInstallScope(selected.targetScope)) {
      return (await confirmHarnessInstall(selected.targetScope, selection))
        ? { targetScope: selected.targetScope }
        : undefined;
    }

    if (selected.targetScope === "custom" && selected.customTargetUri) {
      return { targetScope: "custom", customTargetUri: selected.customTargetUri };
    }

    if (selected.targetScope !== "custom") {
      return { targetScope: selected.targetScope };
    }

    const folders = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      openLabel: messages.installTargetOpenLabel(),
    });

    const customTargetUri = folders?.[0];
    if (!customTargetUri) {
      return undefined;
    }

    return { targetScope: "custom", customTargetUri };
  }

  async function confirmHarnessInstall(
    scope: HarnessInstallScope,
    selection: Skill[],
  ): Promise<boolean> {
    const activeWorkspaceFolder = workspaceFolder;
    if (!activeWorkspaceFolder) {
      return false;
    }
    const isJa = isJapanese();
    const config = vscode.workspace.getConfiguration("resourceNinja");
    const destinationDirectory = getHarnessInstructionDirectory(
      scope,
      activeWorkspaceFolder.uri.fsPath,
    );
    let codex: Awaited<ReturnType<typeof previewCodexInstructionsLink>> | undefined;
    if (isCodexHarnessScope(scope)) {
      try {
        codex = await previewCodexInstructionsLink(
          createVsCodeHarnessFileSystem(),
          getCodexGuidanceFiles(scope, activeWorkspaceFolder.uri.fsPath),
        );
      } catch (error) {
        logger.warn(
          "[Resource Ninja] AGENTS.md could not be inspected for the preview",
          error instanceof Error ? error.name : "",
        );
        vscode.window.showErrorMessage(
          isJa
            ? "AGENTS.md を確認できなかったため、何もインストールしていません。"
            : "AGENTS.md could not be inspected, so nothing was installed.",
        );
        return false;
      }
    }
    const fileNames = selection.map((entry) =>
      path.basename(
        getResourceTargetUri(activeWorkspaceFolder.uri, config, entry, {
          targetScope: scope,
        }).fsPath,
      ),
    );
    const action = messages.harnessInstallAction();
    const choice = await vscode.window.showInformationMessage(
      isJa
        ? "インストール先と AGENTS.md の変更を確認してください"
        : "Review the destination and the AGENTS.md change",
      {
        modal: true,
        detail: formatHarnessInstallPreview({
          scope,
          destinationDirectory,
          fileNames,
          codex,
          isJa,
        }),
      },
      action,
    );
    return choice === action;
  }

  function getDefaultInstallTarget(): DefaultInstallTargetScope {
    const configured = vscode.workspace
      .getConfiguration("resourceNinja")
      .get<string>("defaultInstallTarget", "workspace");
    if (
      configured === "ask" ||
      configured === "workspace" ||
      configured === "userData" ||
      configured === "globalHome"
    ) {
      return configured;
    }
    return "workspace";
  }

  function hasUserDataGlobalHomeAlias(skill: Skill): boolean {
    if (!workspaceFolder) {
      return false;
    }
    const config = vscode.workspace.getConfiguration("resourceNinja");
    return (
      getResourceTargetUri(workspaceFolder.uri, config, skill, {
        targetScope: "userData",
      }).fsPath ===
      getResourceTargetUri(workspaceFolder.uri, config, skill, {
        targetScope: "globalHome",
      }).fsPath
    );
  }

  async function resolveDefaultInstallTarget(skill: Skill): Promise<
    | {
        targetScope: InstallTargetScope;
        customTargetUri?: vscode.Uri;
      }
    | undefined
  > {
    const defaultTarget = getDefaultInstallTarget();
    if (defaultTarget === "ask" || getResourceKind(skill) === "reference") {
      return pickInstallTarget(skill);
    }
    if (defaultTarget === "userData" && hasUserDataGlobalHomeAlias(skill)) {
      void vscode.window.showInformationMessage(
        isJapanese()
          ? "このリソース種別には VS Code ユーザープロファイルの保存先がないため、グローバルリソースホームへインストールします。"
          : "This resource type has no VS Code User Profile destination. Installing in Global Resource Home instead.",
      );
      return { targetScope: "globalHome" };
    }
    if (defaultTarget === "userData" && workspaceFolder) {
      const config = vscode.workspace.getConfiguration("resourceNinja");
      const userDataFsPath = getResourceTargetUri(
        workspaceFolder.uri,
        config,
        skill,
        { targetScope: "userData" },
      ).fsPath;
      const decision = decideDefaultUserDataTarget({
        aliasesGlobalHome: false,
        legacyUserProfile: isLegacyUserProfileLocation(
          userDataFsPath,
          getVsCodeUserDataPath({ appName: vscode.env.appName }),
        ),
        legacyInstallTargetEnabled:
          getConfiguredLegacyUserProfileInstallTarget(config),
      });
      if (decision === "reselect") {
        // Never redirect to another folder on the user's behalf.
        const choose = messages.legacyProfileChooseAction();
        const openSetting = messages.legacyProfileOpenSettingAction();
        const answer = await vscode.window.showWarningMessage(
          messages.legacyProfileDefaultReselect(path.dirname(userDataFsPath)),
          choose,
          openSetting,
        );
        if (answer === openSetting) {
          void vscode.commands.executeCommand(
            "workbench.action.openSettings",
            "resourceNinja.legacyUserProfileInstallTarget",
          );
          return undefined;
        }
        return answer === choose ? pickInstallTarget(skill) : undefined;
      }
    }
    return { targetScope: defaultTarget };
  }

  type McpInstallMode = "copyOnly" | "mergeIntoWorkspace";

  async function confirmMcpServerOverwrite(
    serverKeys: string[],
    configUri: vscode.Uri,
  ): Promise<string[]> {
    const overwrite = isJapanese() ? "上書きする" : "Overwrite";
    const skip = isJapanese() ? "既存を保持" : "Keep Existing";
    const message = isJapanese()
      ? `${configUri.fsPath} には同じ MCP server key が既にあります: ${serverKeys.join(
          ", ",
        )}\n上書きしますか？`
      : `${configUri.fsPath} already contains these MCP server keys: ${serverKeys.join(
          ", ",
        )}\nOverwrite them?`;
    const choice = await vscode.window.showWarningMessage(
      message,
      { modal: true },
      skip,
      overwrite,
    );
    return choice === overwrite ? serverKeys : [];
  }

  async function pickMcpInstallMode(mcpResourceCount: number): Promise<
    | {
        mcpInstallMode: McpInstallMode;
        confirmMcpServerOverwrite?: (
          serverKeys: string[],
          configUri: vscode.Uri,
        ) => Promise<string[]>;
      }
    | undefined
  > {
    const selected = await vscode.window.showQuickPick(
      [
        {
          label: isJapanese()
            ? "$(file) コピーのみ（レビューして手動で有効化）"
            : "$(file) Copy only (review and enable manually)",
          description: isJapanese()
            ? "Workspace MCP Directory に保存"
            : "Save under the Workspace MCP Directory",
          detail: isJapanese()
            ? ".vscode/mcp.json は変更しません。既存設定を最も安全に保てます。"
            : ".vscode/mcp.json is not modified. This keeps existing configuration safest.",
          mode: "copyOnly" as McpInstallMode,
          picked: true,
        },
        {
          label: isJapanese()
            ? "$(merge) コピーして .vscode/mcp.json にマージ"
            : "$(merge) Copy and merge into .vscode/mcp.json",
          description: isJapanese()
            ? "MCP server をこのワークスペースで有効化"
            : "Enable MCP servers in this workspace",
          detail: isJapanese()
            ? "既存 server key がある場合は上書き確認を表示し、書き込み前に backup を作成します。"
            : "Existing server keys require overwrite confirmation, and a backup is created before writing.",
          mode: "mergeIntoWorkspace" as McpInstallMode,
        },
      ],
      {
        placeHolder: isJapanese()
          ? `${mcpResourceCount} 個の MCP config の扱いを選択`
          : `Choose how to handle ${mcpResourceCount} MCP config resource(s)`,
        title: isJapanese()
          ? "MCP config の有効化方法"
          : "MCP Config Activation",
      },
    );

    if (!selected) {
      return undefined;
    }
    return selected.mode === "mergeIntoWorkspace"
      ? {
          mcpInstallMode: "mergeIntoWorkspace",
          confirmMcpServerOverwrite,
        }
      : { mcpInstallMode: "copyOnly" };
  }

  async function maybeRemoveMergedMcpConfig(
    workspaceUri: vscode.Uri,
    mcpConfigUri: vscode.Uri,
  ): Promise<
    Awaited<ReturnType<typeof updateMcpConfigForUninstall>> | undefined
  > {
    const status = await getMcpConfigLifecycleStatus(
      workspaceUri,
      mcpConfigUri,
    );
    const mergedServerKeys = status.serverKeys.filter(
      (serverKey) => !status.missingServerKeys.includes(serverKey),
    );
    if (mergedServerKeys.length === 0) {
      return undefined;
    }

    const removeLabel = isJapanese()
      ? ".vscode/mcp.json から削除"
      : "Remove from .vscode/mcp.json";
    const keepLabel = isJapanese()
      ? "MCP config ファイルのみ削除"
      : "Delete staged file only";
    const choice = await vscode.window.showWarningMessage(
      isJapanese()
        ? `この MCP config は .vscode/mcp.json にマージ済みです。server (${mergedServerKeys.join(", ")}) も削除しますか？`
        : `This MCP config is merged into .vscode/mcp.json. Remove server(s) (${mergedServerKeys.join(", ")}) as well?`,
      { modal: true },
      removeLabel,
      keepLabel,
    );
    if (choice !== removeLabel) {
      return undefined;
    }

    return updateMcpConfigForUninstall(
      workspaceUri,
      mcpConfigUri,
      mergedServerKeys,
    );
  }

  interface PluginHostExecutableProbe {
    executablePath: string;
    version: string;
    cwd: string;
    environment: Record<string, string>;
    targetPaths: string[];
  }

  function getPluginHostHome(hostId: PluginHostId): string {
    switch (hostId) {
      case "claude-code":
        return (
          process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude")
        );
      case "codex":
        return process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
      case "copilot-cli":
      default:
        return process.env.COPILOT_HOME || path.join(os.homedir(), ".copilot");
    }
  }

  function getPluginHostEnvironment(
    hostId: PluginHostId,
  ): Record<string, string> {
    const commonKeys = [
      "PATH",
      "PATHEXT",
      "SystemRoot",
      "COMSPEC",
      "TEMP",
      "TMP",
      "HOME",
      "USERPROFILE",
      "APPDATA",
      "LOCALAPPDATA",
      "LANG",
    ];
    const hostKeys =
      hostId === "claude-code"
        ? ["CLAUDE_CONFIG_DIR", "ANTHROPIC_API_KEY"]
        : hostId === "codex"
          ? ["CODEX_HOME", "OPENAI_API_KEY"]
          : ["COPILOT_HOME", "GH_TOKEN", "GITHUB_TOKEN"];
    return buildSanitizedEnvironment(process.env, [...commonKeys, ...hostKeys]);
  }

  async function probePluginHostExecutable(
    hostId: PluginHostId,
    executablePath: string,
    cwd: string,
  ): Promise<PluginHostExecutableProbe> {
    const resolvedExecutable = await realpath(executablePath);
    const environment = getPluginHostEnvironment(hostId);
    const versionResult = await runPluginHostProcess(
      resolvedExecutable,
      ["--version"],
      {
        cwd,
        environment,
        timeoutMs: 15_000,
        outputLimit: 8 * 1024,
      },
    );
    if (versionResult.exitCode !== 0 || versionResult.error) {
      throw new Error(
        versionResult.error ||
          versionResult.stderr.trim() ||
          "Could not read plugin host version.",
      );
    }
    const version = versionResult.stdout.trim().split(/\r?\n/, 1)[0];
    if (!version) {
      throw new Error("Plugin host returned an empty version.");
    }
    return {
      executablePath: resolvedExecutable,
      version,
      cwd,
      environment,
      targetPaths: [path.resolve(getPluginHostHome(hostId))],
    };
  }

  function createGatedPluginHostRunner(input: {
    probe: PluginHostExecutableProbe;
    hostId: PluginHostId;
    action: PluginHostAction;
    scope?: PluginInstallScope;
    resourceIdentity: string;
    sourceOrigin: string;
    readonlyCommands: readonly (readonly string[])[];
    mutationCommands: readonly (readonly string[])[];
  }): PluginHostCommandRunner {
    return createApprovedCommandRunner({
      authority: pluginExecutionAuthority,
      executor: pluginMutationExecutor,
      hostId: input.hostId,
      action: input.action,
      scope: input.scope,
      executablePath: input.probe.executablePath,
      executableVersion: input.probe.version,
      cwd: input.probe.cwd,
      environment: input.probe.environment,
      resourceIdentity: input.resourceIdentity,
      sourceOrigin: input.sourceOrigin,
      resolutionMode: "host-resolved",
      targetPaths: input.probe.targetPaths,
      readonlyCommands: input.readonlyCommands,
      mutationCommands: input.mutationCommands,
    });
  }

  function getGitHubOwnerRepo(source: Source): string | undefined {
    try {
      const url = new URL(source.url);
      if (url.hostname.toLowerCase() !== "github.com") {
        return undefined;
      }
      return normalizeGitHubOwnerRepo(url.pathname.replace(/^\/+|\/+$/g, ""));
    } catch {
      return undefined;
    }
  }

  const pluginMarketplaceCache = new Map<
    string,
    {
      expiresAt: number;
      value: Promise<{ ownerRepo: string; contents: string[] }>;
    }
  >();

  function getPluginMarketplaceData(
    source: Source,
    manifestPath?: string,
  ): Promise<{ ownerRepo: string; contents: string[] }> {
    const cached = pluginMarketplaceCache.get(source.id);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
    const pending = (async () => {
      const ownerRepo = getGitHubOwnerRepo(source);
      if (!ownerRepo) {
        throw new Error("The plugin source is not a GitHub repository.");
      }
      const { token } = await resolveGitHubToken();
      const branch = await getSourceBranch(source, token, manifestPath);
      const [owner, repo] = ownerRepo.split("/");
      const contents: string[] = [];
      for (const marketplacePath of COPILOT_MARKETPLACE_MANIFEST_PATHS) {
        const content = await fetchGitHubTextContent(
          owner,
          repo,
          branch,
          marketplacePath,
          token,
        );
        if (content !== undefined) {
          contents.push(content);
        }
      }
      return { ownerRepo, contents };
    })();
    pluginMarketplaceCache.set(source.id, {
      expiresAt: Date.now() + 30_000,
      value: pending,
    });
    pending.catch(() => {
      if (pluginMarketplaceCache.get(source.id)?.value === pending) {
        pluginMarketplaceCache.delete(source.id);
      }
    });
    return pending;
  }

  async function resolveCopilotCliPluginIdentity(
    skill: Skill,
  ): Promise<CopilotMarketplacePluginIdentity> {
    const pluginRoot = getCanonicalCopilotCliPluginRoot(skill);
    if (!pluginRoot) {
      throw new Error(
        isJapanese()
          ? "このリソースは Copilot CLI marketplace の実プラグインとして特定できません。"
          : "This resource cannot be identified as a concrete Copilot CLI marketplace plugin.",
      );
    }
    if (!skillIndex) {
      skillIndex = await loadSkillIndex(context);
    }
    const source = skillIndex.sources.find(
      (candidate) => candidate.id === skill.source,
    );
    if (!source) {
      throw new Error(
        isJapanese()
          ? "Copilot CLI marketplace の GitHub ソースを解決できません。"
          : "The GitHub source for the Copilot CLI marketplace could not be resolved.",
      );
    }
    const { ownerRepo, contents: marketplaceContents } =
      await getPluginMarketplaceData(source, skill.pluginManifestPath);
    const identity = resolveMarketplacePluginIdentityFromCandidates(
      marketplaceContents,
      pluginRoot,
      ownerRepo,
    );
    if (identity) {
      return identity;
    }
    throw new Error(
      isJapanese()
        ? "Copilot CLI が認識する marketplace.json に、このプラグインと一意に一致する entry がありません。VS Code 向けとしてインストールしてください。"
        : "No marketplace.json recognized by Copilot CLI has one unique entry for this plugin. Install it for VS Code instead.",
    );
  }

  async function probeVsCodePluginState(
    skill: Skill,
  ): Promise<PluginHostState> {
    if (!workspaceFolder) {
      return {
        hostId: "vscode-copilot",
        status: "unknown",
        reason: "No workspace is open.",
      };
    }
    const [workspaceResources, userResources] = await Promise.all([
      scanLocalSkills(workspaceFolder.uri, true, true),
      scanUserResources(workspaceFolder.uri, false),
    ]);
    const targetKeys = new Set(getResourceIdentityKeys(skill));
    const installed = [...workspaceResources, ...userResources].find(
      (resource) =>
        getResourceKind(resource) === "plugin" &&
        getResourceIdentityKeys(resource).some((key) => targetKeys.has(key)),
    );
    if (!installed) {
      return { hostId: "vscode-copilot", status: "not-installed" };
    }
    let enabled: boolean | undefined;
    if (
      supportsPluginLocations(vscode.version) &&
      installed.fullPath &&
      getPluginRootFsPathFromManifestPath(installed.fullPath)
    ) {
      const pluginRoot = getPluginRootFsPathFromManifestPath(
        installed.fullPath,
      )!;
      const chatConfig = vscode.workspace.getConfiguration("chat");
      const locations =
        chatConfig.get<Record<string, boolean>>("pluginLocations");
      const key = toPluginLocationKey(pluginRoot);
      const locationEnabled = locations?.[key] === true;
      const pluginsEnabled =
        chatConfig.get<boolean>("plugins.enabled", true) !== false;
      enabled = locationEnabled && pluginsEnabled;
    }
    return {
      hostId: "vscode-copilot",
      status: "installed",
      enabled,
      version:
        typeof (installed as { version?: unknown }).version === "string"
          ? (installed as { version: string }).version
          : undefined,
    };
  }

  async function runPluginHostReadOnly(input: {
    hostId: PluginHostId;
    executablePath: string;
    args: readonly string[];
  }): Promise<PluginHostCommandResult> {
    const executablePath = await realpath(input.executablePath);
    return runPluginHostProcess(executablePath, input.args, {
      cwd: workspaceFolder?.uri.fsPath ?? os.homedir(),
      environment: getPluginHostEnvironment(input.hostId),
      timeoutMs: 10_000,
      outputLimit: 64 * 1024,
    });
  }

  async function probeCliPluginState(input: {
    hostId: "copilot-cli" | "claude-code" | "codex";
    executablePath: string;
    pluginId: string;
  }): Promise<PluginHostState> {
    const args =
      input.hostId === "copilot-cli"
        ? ["--no-color", "plugin", "list"]
        : ["plugin", "list", "--json"];
    const result = await runPluginHostReadOnly({
      hostId: input.hostId,
      executablePath: input.executablePath,
      args,
    });
    if (result.exitCode !== 0 || result.error || result.timedOut) {
      return {
        hostId: input.hostId,
        status: "error",
        reason:
          result.error || result.stderr.trim() || "Plugin state probe failed.",
      };
    }
    if (input.hostId === "copilot-cli") {
      const states = parseCopilotCliPluginList(result.stdout);
      if (!states) {
        return {
          hostId: input.hostId,
          status: "unknown",
          reason: "Copilot CLI plugin list output was not recognized.",
        };
      }
      const state = states.find((candidate) => candidate.id === input.pluginId);
      return state
        ? {
            hostId: input.hostId,
            status: "installed",
            enabled: state.enabled,
            version: state.version,
          }
        : { hostId: input.hostId, status: "not-installed" };
    }
    if (input.hostId === "claude-code") {
      const states = parseClaudePluginListJson(result.stdout);
      if (!states) {
        return {
          hostId: input.hostId,
          status: "unknown",
          reason: "Claude Code plugin JSON was not recognized.",
        };
      }
      const state = states.find((candidate) => candidate.id === input.pluginId);
      return state
        ? {
            hostId: input.hostId,
            status: "installed",
            enabled: state.enabled,
            version: state.version,
          }
        : { hostId: input.hostId, status: "not-installed" };
    }
    const states = parseCodexPluginListJson(result.stdout);
    if (!states) {
      return {
        hostId: input.hostId,
        status: "unknown",
        reason: "Codex plugin JSON was not recognized.",
      };
    }
    const state = states.find(
      (candidate) => candidate.pluginId === input.pluginId,
    );
    return state
      ? {
          hostId: input.hostId,
          status: "installed",
          enabled: state.enabled,
          version: state.version,
        }
      : { hostId: input.hostId, status: "not-installed" };
  }

  async function probeCursorPluginState(
    skill: Skill,
  ): Promise<PluginHostState> {
    const targetPath = getCursorLocalPluginPath(os.homedir(), skill.name);
    const receipts = context.globalState.get<CursorPluginReceipt[]>(
      CURSOR_PLUGIN_RECEIPTS_KEY,
      [],
    );
    const receipt = receipts.find(
      (candidate) =>
        candidate.targetPath === targetPath &&
        candidate.source === skill.source &&
        candidate.remotePath === skill.path,
    );
    if (!receipt || !targetPath) {
      return { hostId: "cursor", status: "not-installed" };
    }
    try {
      await vscode.workspace.fs.stat(vscode.Uri.file(targetPath));
      return { hostId: "cursor", status: "installed" };
    } catch {
      return {
        hostId: "cursor",
        status: "error",
        reason: "The owned Cursor plugin path is missing.",
      };
    }
  }

  async function probePluginHostStates(input: {
    skill: Skill;
    identity?: CopilotMarketplacePluginIdentity;
    copilotCliExecutable?: string;
    claudeExecutable?: string;
    codexExecutable?: string;
    cursorDetected: boolean;
  }): Promise<Map<PluginHostId, PluginHostState>> {
    const probes: Array<{
      hostId: PluginHostId;
      operation: Promise<PluginHostState>;
    }> = [
      {
        hostId: "vscode-copilot",
        operation: probeVsCodePluginState(input.skill),
      },
    ];
    if (input.identity && input.copilotCliExecutable) {
      probes.push({
        hostId: "copilot-cli",
        operation: probeCliPluginState({
          hostId: "copilot-cli",
          executablePath: input.copilotCliExecutable,
          pluginId: `${input.identity.pluginName}@${input.identity.marketplaceName}`,
        }),
      });
    }
    if (input.identity && input.claudeExecutable) {
      probes.push({
        hostId: "claude-code",
        operation: probeCliPluginState({
          hostId: "claude-code",
          executablePath: input.claudeExecutable,
          pluginId: `${input.identity.pluginName}@${input.identity.marketplaceName}`,
        }),
      });
    }
    if (input.identity && input.codexExecutable) {
      probes.push({
        hostId: "codex",
        operation: probeCliPluginState({
          hostId: "codex",
          executablePath: input.codexExecutable,
          pluginId: `${input.identity.pluginName}@${input.identity.marketplaceName}`,
        }),
      });
    }
    if (input.cursorDetected) {
      probes.push({
        hostId: "cursor",
        operation: probeCursorPluginState(input.skill),
      });
    }
    return collectPluginHostStates(probes, 12_000);
  }

  function formatCliCleanup(cleanup: MarketplaceCleanupResult): string {
    if (cleanup.status === "not-needed") {
      return "";
    }
    if (cleanup.status === "removed") {
      return isJapanese()
        ? " 追加した marketplace は削除しました。"
        : " The marketplace added by this operation was removed.";
    }
    const label =
      cleanup.status === "skipped"
        ? isJapanese()
          ? "cleanup を安全に実行できませんでした"
          : "Cleanup was skipped because ownership could not be proven"
        : isJapanese()
          ? "cleanup に失敗しました"
          : "Cleanup failed";
    return ` ${label}: ${cleanup.reason}`;
  }

  async function installPluginInCopilotCli(skill: Skill): Promise<boolean> {
    try {
      const identity = await resolveCopilotCliPluginIdentity(skill);
      const executable = await findCopilotCliExecutable();
      if (!executable) {
        vscode.window.showErrorMessage(
          isJapanese()
            ? "Copilot CLI 実行ファイルが PATH に見つかりません。Copilot CLI をインストールしてから再実行してください。"
            : "No Copilot CLI executable was found on PATH. Install Copilot CLI and try again.",
        );
        return false;
      }
      const probe = await probePluginHostExecutable(
        "copilot-cli",
        executable,
        workspaceFolder?.uri.fsPath ?? os.homedir(),
      );

      const installAction = isJapanese()
        ? "Copilot CLI にインストール"
        : "Install in Copilot CLI";
      const choice = await vscode.window.showWarningMessage(
        isJapanese()
          ? `${identity.pluginName}@${identity.marketplaceName} を Copilot CLI にインストールします。必要に応じて marketplace (${identity.ownerRepo}) も登録します。プラグインには skills、agents、hooks、MCP/LSP servers が含まれ、Copilot CLI 実行時に読み込まれる可能性があります。\n\n実行: ${probe.executablePath}\nVersion: ${probe.version}`
          : `Install ${identity.pluginName}@${identity.marketplaceName} in Copilot CLI. Its marketplace (${identity.ownerRepo}) will also be registered if needed. Plugins can include skills, agents, hooks, and MCP/LSP servers that Copilot CLI may load at runtime.\n\nExecutable: ${probe.executablePath}\nVersion: ${probe.version}`,
        { modal: true },
        installAction,
      );
      if (choice !== installAction) {
        return false;
      }
      const pluginId = `${identity.pluginName}@${identity.marketplaceName}`;
      const runner = createGatedPluginHostRunner({
        probe,
        hostId: "copilot-cli",
        action: "install",
        scope: "user",
        resourceIdentity: pluginId,
        sourceOrigin: identity.ownerRepo,
        readonlyCommands: [["--no-color", "plugin", "marketplace", "list"]],
        mutationCommands: [
          ["--no-color", "plugin", "marketplace", "add", identity.ownerRepo],
          ["--no-color", "plugin", "install", pluginId],
          [
            "--no-color",
            "plugin",
            "marketplace",
            "remove",
            identity.marketplaceName,
          ],
        ],
      });

      const result = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: isJapanese()
            ? `${identity.pluginName} を Copilot CLI にインストール中...`
            : `Installing ${identity.pluginName} in Copilot CLI...`,
          cancellable: false,
        },
        () => installCopilotCliPlugin(identity, runner),
      );
      if (!result.ok) {
        const message = `${result.reason}${formatCliCleanup(result.cleanup)}`;
        logger.error(
          `[Resource Ninja] Copilot CLI plugin install failed (${result.phase}): ${message}`,
        );
        vscode.window.showErrorMessage(
          isJapanese()
            ? `Copilot CLI へのインストールに失敗しました: ${message}`
            : `Copilot CLI plugin installation failed: ${message}`,
        );
        return false;
      }
      vscode.window.showInformationMessage(
        isJapanese()
          ? `${identity.pluginName}@${identity.marketplaceName} を Copilot CLI にインストールしました。`
          : `Installed ${identity.pluginName}@${identity.marketplaceName} in Copilot CLI.`,
      );
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error(
        `[Resource Ninja] Failed to resolve Copilot CLI plugin: ${message}`,
      );
      vscode.window.showErrorMessage(message);
      return false;
    }
  }

  async function pickRemotePlugin(
    manifestKinds?: readonly string[],
  ): Promise<Skill | undefined> {
    if (!skillIndex) {
      skillIndex = await loadSkillIndex(context);
    }
    const plugins = getIndexResources(skillIndex).filter(
      (resource) =>
        getResourceKind(resource) === "plugin" &&
        resource.pluginManifestKind !== "marketplace" &&
        (!manifestKinds ||
          manifestKinds.includes(resource.pluginManifestKind ?? "")),
    );
    const selected = await vscode.window.showQuickPick(
      plugins.map((plugin) => ({
        label: plugin.name,
        description: plugin.source,
        detail: plugin.pluginRoot || plugin.path,
        plugin,
      })),
      {
        placeHolder: isJapanese()
          ? "Copilot CLI で管理するプラグインを選択"
          : "Select a plugin to manage in Copilot CLI",
        matchOnDescription: true,
        matchOnDetail: true,
      },
    );
    return selected?.plugin;
  }

  async function pickInstalledRemotePlugin(input: {
    hostId: "claude-code" | "codex";
    executablePath: string;
    manifestKind: string;
  }): Promise<Skill | undefined> {
    const result = await runPluginHostReadOnly({
      hostId: input.hostId,
      executablePath: input.executablePath,
      args: ["plugin", "list", "--json"],
    });
    if (result.exitCode !== 0 || result.error || result.timedOut) {
      vscode.window.showWarningMessage(
        isJapanese()
          ? "Hostのインストール済み状態を取得できません。Unknownとしてカタログから選択します。"
          : "Installed host state could not be read. Select from the catalog with Unknown state.",
      );
      return pickRemotePlugin([input.manifestKind]);
    }
    const installedIds =
      input.hostId === "claude-code"
        ? parseClaudePluginListJson(result.stdout)?.map((state) => state.id)
        : parseCodexPluginListJson(result.stdout)
            ?.filter((state) => state.installed !== false)
            .map((state) => state.pluginId);
    if (!installedIds) {
      vscode.window.showWarningMessage(
        isJapanese()
          ? "Hostのplugin list形式を認識できません。Unknownとしてカタログから選択します。"
          : "The host plugin list format was not recognized. Select from the catalog with Unknown state.",
      );
      return pickRemotePlugin([input.manifestKind]);
    }
    if (installedIds.length === 0) {
      vscode.window.showInformationMessage(
        isJapanese()
          ? "このHostにインストール済みのpluginはありません。"
          : "No plugins are installed in this host.",
      );
      return undefined;
    }
    if (!skillIndex) {
      skillIndex = await loadSkillIndex(context);
    }
    const candidates = getIndexResources(skillIndex).filter(
      (resource) =>
        getResourceKind(resource) === "plugin" &&
        resource.pluginManifestKind === input.manifestKind,
    );
    const resolvedCandidates = await Promise.allSettled(
      candidates.map(async (plugin) => {
        const identity = await withPluginStateTimeout(
          resolveCopilotCliPluginIdentity(plugin),
          12_000,
          undefined,
        );
        if (!identity) {
          return undefined;
        }
        const pluginId = `${identity.pluginName}@${identity.marketplaceName}`;
        return installedIds.includes(pluginId)
          ? { plugin, pluginId }
          : undefined;
      }),
    );
    const matched = resolvedCandidates.flatMap((result) =>
      result.status === "fulfilled" && result.value ? [result.value] : [],
    );
    if (matched.length === 0) {
      vscode.window.showWarningMessage(
        isJapanese()
          ? "インストール済みpluginに対応するカタログentryが見つかりません。"
          : "No catalog entry matches the installed plugin identity.",
      );
      return undefined;
    }
    const selected = await vscode.window.showQuickPick(
      matched.map(({ plugin, pluginId }) => ({
        label: plugin.name,
        description: pluginId,
        detail: isJapanese() ? "インストール済み" : "Installed",
        plugin,
      })),
      {
        placeHolder: isJapanese()
          ? "管理するインストール済みpluginを選択"
          : "Select an installed plugin to manage",
      },
    );
    return selected?.plugin;
  }

  async function uninstallPluginFromCopilotCli(
    skillOrItem?: Skill | SkillTreeItem,
  ): Promise<boolean> {
    const skill =
      skillOrItem instanceof SkillTreeItem
        ? skillOrItem.skill
        : skillOrItem || (await pickRemotePlugin());
    if (!skill || getResourceKind(skill) !== "plugin") {
      return false;
    }
    try {
      const identity = await resolveCopilotCliPluginIdentity(skill);
      const executable = await findCopilotCliExecutable();
      if (!executable) {
        vscode.window.showErrorMessage(
          isJapanese()
            ? "Copilot CLI 実行ファイルが PATH に見つかりません。"
            : "No Copilot CLI executable was found on PATH.",
        );
        return false;
      }
      const probe = await probePluginHostExecutable(
        "copilot-cli",
        executable,
        workspaceFolder?.uri.fsPath ?? os.homedir(),
      );
      const uninstallAction = isJapanese()
        ? "Copilot CLI からアンインストール"
        : "Uninstall from Copilot CLI";
      const choice = await vscode.window.showWarningMessage(
        isJapanese()
          ? `${identity.pluginName}@${identity.marketplaceName} を Copilot CLI からアンインストールします。marketplace 登録は残します。\n\n実行: ${probe.executablePath}\nVersion: ${probe.version}`
          : `Remove ${identity.pluginName}@${identity.marketplaceName} from Copilot CLI. The marketplace registration will be kept.\n\nExecutable: ${probe.executablePath}\nVersion: ${probe.version}`,
        { modal: true },
        uninstallAction,
      );
      if (choice !== uninstallAction) {
        return false;
      }
      const pluginId = `${identity.pluginName}@${identity.marketplaceName}`;
      const runner = createGatedPluginHostRunner({
        probe,
        hostId: "copilot-cli",
        action: "uninstall",
        scope: "user",
        resourceIdentity: pluginId,
        sourceOrigin: identity.ownerRepo,
        readonlyCommands: [["--no-color", "plugin", "marketplace", "list"]],
        mutationCommands: [["--no-color", "plugin", "uninstall", pluginId]],
      });
      const result = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: isJapanese()
            ? `${identity.pluginName} を Copilot CLI からアンインストール中...`
            : `Removing ${identity.pluginName} from Copilot CLI...`,
          cancellable: false,
        },
        () => uninstallCopilotCliPlugin(identity, runner),
      );
      if (!result.ok) {
        vscode.window.showErrorMessage(
          isJapanese()
            ? `Copilot CLI からのアンインストールに失敗しました: ${result.reason}`
            : `Copilot CLI plugin removal failed: ${result.reason}`,
        );
        return false;
      }
      vscode.window.showInformationMessage(
        isJapanese()
          ? `${identity.pluginName}@${identity.marketplaceName} を Copilot CLI からアンインストールしました。`
          : `Removed ${identity.pluginName}@${identity.marketplaceName} from Copilot CLI.`,
      );
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      vscode.window.showErrorMessage(message);
      return false;
    }
  }

  async function installPluginInClaudeCode(skill: Skill): Promise<boolean> {
    try {
      const claudeExecutable = await findExecutableOnPath("claude");
      const claudeNativeExecutable =
        claudeExecutable && canExecuteWithoutShell(claudeExecutable)
          ? claudeExecutable
          : undefined;
      const claudeExtensionDetected = !!vscode.extensions.getExtension(
        "anthropic.claude-code",
      );
      const availability = getClaudeCodeAvailability({
        extensionDetected: claudeExtensionDetected,
        executablePath: claudeNativeExecutable,
        nativeExecutionEnabled: true,
      });
      if (availability === "unavailable") {
        vscode.window.showErrorMessage(
          isJapanese()
            ? "Claude Code のVS Code拡張またはstandalone CLIが見つかりません。"
            : "Neither the Claude Code VS Code extension nor standalone CLI was found.",
        );
        return false;
      }
      let identity: CopilotMarketplacePluginIdentity | undefined;
      let identityError: string | undefined;
      try {
        identity = await resolveCopilotCliPluginIdentity(skill);
      } catch (error) {
        identityError = error instanceof Error ? error.message : String(error);
        logger.warn(
          `[Resource Ninja] Claude Code marketplace identity unavailable: ${identityError}`,
        );
      }
      const openAction = isJapanese()
        ? "Claude Codeを開く"
        : "Open Claude Code";
      if (!claudeNativeExecutable || !identity) {
        const choice = await vscode.window.showInformationMessage(
          isJapanese()
            ? `${skill.name} はClaude Codeの /plugins UIでインストールできます。${identityError ? ` 自動解決できない理由: ${identityError}` : ""}`
            : `${skill.name} can be installed from Claude Code's /plugins UI.${identityError ? ` Automatic resolution failed: ${identityError}` : ""}`,
          ...(claudeExtensionDetected ? [openAction] : []),
        );
        if (choice !== openAction) {
          return false;
        }
        const prompt = encodeURIComponent(
          identity
            ? `/plugins で ${identity.pluginName}@${identity.marketplaceName} を確認`
            : `/plugins で ${skill.name} を検索`,
        );
        await vscode.env.openExternal(
          vscode.Uri.parse(
            `vscode://anthropic.claude-code/open?prompt=${prompt}`,
          ),
        );
        return false;
      }

      const scopeItems = [
        {
          label: isJapanese()
            ? "User - すべてのproject"
            : "User - all projects",
          scope: "user" as PluginInstallScope,
        },
        ...(vscode.workspace.isTrusted
          ? [
              {
                label: isJapanese()
                  ? "Project - repositoryで共有"
                  : "Project - shared in the repository",
                scope: "project" as PluginInstallScope,
              },
              {
                label: isJapanese()
                  ? "Local - このrepositoryの自分だけ"
                  : "Local - only you in this repository",
                scope: "local" as PluginInstallScope,
              },
            ]
          : []),
      ];
      const selectedScope = await vscode.window.showQuickPick(scopeItems, {
        placeHolder: isJapanese()
          ? "Claude Code pluginのscopeを選択"
          : "Choose the Claude Code plugin scope",
      });
      if (!selectedScope) {
        return false;
      }
      const probe = await probePluginHostExecutable(
        "claude-code",
        claudeNativeExecutable,
        workspaceFolder?.uri.fsPath ?? os.homedir(),
      );
      const pluginId = `${identity.pluginName}@${identity.marketplaceName}`;
      const installAction = isJapanese()
        ? "Claude Codeにインストール"
        : "Install in Claude Code";
      const choice = await vscode.window.showWarningMessage(
        isJapanese()
          ? `${pluginId} をClaude Codeへ${selectedScope.scope} scopeでインストールします。pluginはskills、agents、hooks、MCP/LSP servers、monitorsを有効化し得ます。\n\n実行: ${probe.executablePath}\nVersion: ${probe.version}`
          : `Install ${pluginId} in Claude Code with ${selectedScope.scope} scope. The plugin can activate skills, agents, hooks, MCP/LSP servers, and monitors.\n\nExecutable: ${probe.executablePath}\nVersion: ${probe.version}`,
        { modal: true },
        installAction,
      );
      if (choice !== installAction) {
        return false;
      }
      const runner = createGatedPluginHostRunner({
        probe,
        hostId: "claude-code",
        action: "install",
        scope: selectedScope.scope,
        resourceIdentity: pluginId,
        sourceOrigin: identity.ownerRepo,
        readonlyCommands: [
          ["plugin", "marketplace", "list", "--json"],
          ["plugin", "list", "--json"],
        ],
        mutationCommands: [
          [
            "plugin",
            "marketplace",
            "add",
            identity.ownerRepo,
            "--scope",
            selectedScope.scope,
          ],
          ["plugin", "install", pluginId, "--scope", selectedScope.scope],
          [
            "plugin",
            "marketplace",
            "remove",
            identity.marketplaceName,
            "--scope",
            selectedScope.scope,
          ],
        ],
      });
      const result = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: isJapanese()
            ? `${identity.pluginName} をClaude Codeへインストール中...`
            : `Installing ${identity.pluginName} in Claude Code...`,
          cancellable: false,
        },
        () =>
          installClaudeCodePlugin({
            runner,
            pluginName: identity.pluginName,
            marketplaceName: identity.marketplaceName,
            marketplaceSource: identity.ownerRepo,
            scope: selectedScope.scope,
          }),
      );
      if (!result.ok) {
        vscode.window.showErrorMessage(
          isJapanese()
            ? `Claude Codeへのインストールに失敗しました: ${result.reason}`
            : `Claude Code plugin installation failed: ${result.reason}`,
        );
        return false;
      }
      vscode.window.showInformationMessage(
        isJapanese()
          ? `${pluginId} をClaude Codeへインストールしました。既存sessionでは /reload-plugins が必要な場合があります。`
          : `Installed ${pluginId} in Claude Code. Existing sessions may require /reload-plugins.`,
      );
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      vscode.window.showErrorMessage(message);
      return false;
    }
  }

  async function installPluginInCodex(skill: Skill): Promise<boolean> {
    if (!skillIndex) {
      skillIndex = await loadSkillIndex(context);
    }
    const source = skillIndex.sources.find(
      (candidate) => candidate.id === skill.source,
    );
    const ownerRepo = source ? getGitHubOwnerRepo(source) : undefined;
    if (!ownerRepo) {
      vscode.window.showErrorMessage(
        isJapanese()
          ? "Codex plugin marketplaceのGitHub sourceを解決できません。"
          : "The GitHub source for the Codex plugin marketplace could not be resolved.",
      );
      return false;
    }
    const codexExecutableProbe = await findCodexExecutableProbe();
    const codexExecutable = codexExecutableProbe.executablePath;
    logCodexFallback(codexExecutableProbe);
    const codexExtensionDetected =
      !!vscode.extensions.getExtension("openai.chatgpt");
    const availability = getCodexAvailability({
      extensionDetected: codexExtensionDetected,
      executablePath: codexExecutable,
      nativeExecutionEnabled: true,
    });
    if (availability === "unavailable") {
      const repairAction = isJapanese()
        ? "troubleshooting commandをコピー"
        : "Copy troubleshooting command";
      const selected = await vscode.window.showErrorMessage(
        isJapanese()
          ? `CodexのVS Code拡張またはCLIが見つかりません。${formatCodexExecutableReason(codexExecutableProbe, true)}`
          : `Neither the Codex VS Code extension nor CLI was found. ${formatCodexExecutableReason(codexExecutableProbe, false)}`,
        ...(process.platform === "win32" ? [repairAction] : []),
      );
      if (selected === repairAction) {
        await copyCodexRepairCommand();
      }
      return false;
    }
    const openAction = isJapanese()
      ? "Plugins Directoryを開く"
      : "Open Plugins Directory";
    let identity: CopilotMarketplacePluginIdentity | undefined;
    let identityError: string | undefined;
    try {
      identity = await resolveCopilotCliPluginIdentity(skill);
    } catch (error) {
      identityError = error instanceof Error ? error.message : String(error);
      logger.warn(
        `[Resource Ninja] Codex marketplace identity unavailable: ${identityError}`,
      );
    }
    if (!codexExecutable || !identity) {
      const choice = await vscode.window.showInformationMessage(
        isJapanese()
          ? `${skill.name} はChatGPT Plugins Directoryでインストールできます。${identityError ? ` 自動解決できない理由: ${identityError}` : ""}`
          : `${skill.name} can be installed from the ChatGPT Plugins Directory.${identityError ? ` Automatic resolution failed: ${identityError}` : ""}`,
        openAction,
      );
      if (choice === openAction) {
        await vscode.env.openExternal(
          vscode.Uri.parse("https://chatgpt.com/plugins"),
        );
      }
      return false;
    }
    const probe = await probePluginHostExecutable(
      "codex",
      codexExecutable,
      workspaceFolder?.uri.fsPath ?? os.homedir(),
    );
    const pluginId = `${identity.pluginName}@${identity.marketplaceName}`;
    const installAction = isJapanese()
      ? "Codexにインストール"
      : "Install in Codex";
    const choice = await vscode.window.showWarningMessage(
      isJapanese()
        ? `${pluginId} をCodexへインストールします。pluginはskills、hooks、MCP serversを含み得ます。hooksはCodex側のtrust確認に従います。\n\n${formatCodexExecutableReason(codexExecutableProbe, true)}\n実行: ${probe.executablePath}\nVersion: ${probe.version}`
        : `Install ${pluginId} in Codex. The plugin can include skills, hooks, and MCP servers. Plugin hooks remain subject to Codex trust review.\n\n${formatCodexExecutableReason(codexExecutableProbe, false)}\nExecutable: ${probe.executablePath}\nVersion: ${probe.version}`,
      { modal: true },
      installAction,
    );
    if (choice !== installAction) {
      return false;
    }
    const runner = createGatedPluginHostRunner({
      probe,
      hostId: "codex",
      action: "install",
      scope: "user",
      resourceIdentity: pluginId,
      sourceOrigin: ownerRepo,
      readonlyCommands: [
        ["plugin", "marketplace", "list", "--json"],
        ["plugin", "list", "--json"],
      ],
      mutationCommands: [
        ["plugin", "marketplace", "add", ownerRepo, "--json"],
        ["plugin", "add", pluginId, "--json"],
        ["plugin", "marketplace", "remove", identity.marketplaceName, "--json"],
      ],
    });
    const result = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: isJapanese()
          ? `${identity.pluginName} をCodexへインストール中...`
          : `Installing ${identity.pluginName} in Codex...`,
        cancellable: false,
      },
      () =>
        installCodexPlugin({
          runner,
          pluginName: identity.pluginName,
          marketplaceName: identity.marketplaceName,
          marketplaceSource: ownerRepo,
        }),
    );
    if (!result.ok) {
      vscode.window.showErrorMessage(
        isJapanese()
          ? `Codexへのインストールに失敗しました: ${result.reason}`
          : `Codex plugin installation failed: ${result.reason}`,
      );
      return false;
    }
    vscode.window.showInformationMessage(
      isJapanese()
        ? `${pluginId} をCodexへインストールしました。`
        : `Installed ${pluginId} in Codex.`,
    );
    return true;
  }

  async function managePluginInClaudeCode(
    skillOrItem?: Skill | SkillTreeItem,
  ): Promise<boolean> {
    const executable = await findExecutableOnPath("claude");
    if (!executable || !canExecuteWithoutShell(executable)) {
      vscode.window.showErrorMessage(
        isJapanese()
          ? "Claude Code standalone CLIが見つかりません。"
          : "The standalone Claude Code CLI was not found.",
      );
      return false;
    }
    const skill =
      skillOrItem instanceof SkillTreeItem
        ? skillOrItem.skill
        : skillOrItem ||
          (await pickInstalledRemotePlugin({
            hostId: "claude-code",
            executablePath: executable,
            manifestKind: "claude-plugin",
          }));
    if (!skill || skill.pluginManifestKind !== "claude-plugin") {
      return false;
    }
    try {
      const identity = await resolveCopilotCliPluginIdentity(skill);
      const executable = await findExecutableOnPath("claude");
      if (!executable) {
        vscode.window.showErrorMessage(
          isJapanese()
            ? "Claude Code standalone CLIが見つかりません。"
            : "The standalone Claude Code CLI was not found.",
        );
        return false;
      }
      const action = await vscode.window.showQuickPick(
        [
          { label: isJapanese() ? "更新" : "Update", value: "update" as const },
          {
            label: isJapanese() ? "有効化" : "Enable",
            value: "enable" as const,
          },
          {
            label: isJapanese() ? "無効化" : "Disable",
            value: "disable" as const,
          },
          {
            label: isJapanese() ? "アンインストール" : "Uninstall",
            value: "uninstall" as const,
          },
        ],
        {
          placeHolder: isJapanese()
            ? "Claude Code pluginの操作を選択"
            : "Choose a Claude Code plugin action",
        },
      );
      if (!action) {
        return false;
      }
      const scopes = [
        { label: "User", scope: "user" as PluginInstallScope },
        ...(vscode.workspace.isTrusted
          ? [
              { label: "Project", scope: "project" as PluginInstallScope },
              { label: "Local", scope: "local" as PluginInstallScope },
            ]
          : []),
      ];
      const selectedScope = await vscode.window.showQuickPick(scopes, {
        placeHolder: isJapanese()
          ? "対象scopeを選択"
          : "Choose the target scope",
      });
      if (!selectedScope) {
        return false;
      }
      const probe = await probePluginHostExecutable(
        "claude-code",
        executable,
        workspaceFolder?.uri.fsPath ?? os.homedir(),
      );
      const pluginId = `${identity.pluginName}@${identity.marketplaceName}`;
      const confirmAction = isJapanese() ? "実行" : "Run";
      const choice = await vscode.window.showWarningMessage(
        isJapanese()
          ? `${pluginId} に ${action.value} を実行します。Scope: ${selectedScope.scope}\n\n実行: ${probe.executablePath}\nVersion: ${probe.version}`
          : `Run ${action.value} for ${pluginId}. Scope: ${selectedScope.scope}\n\nExecutable: ${probe.executablePath}\nVersion: ${probe.version}`,
        { modal: true },
        confirmAction,
      );
      if (choice !== confirmAction) {
        return false;
      }
      const argv = [
        "plugin",
        action.value,
        pluginId,
        "--scope",
        selectedScope.scope,
      ];
      const runner = createGatedPluginHostRunner({
        probe,
        hostId: "claude-code",
        action: action.value,
        scope: selectedScope.scope,
        resourceIdentity: pluginId,
        sourceOrigin: identity.ownerRepo,
        readonlyCommands: [["plugin", "marketplace", "list", "--json"]],
        mutationCommands: [argv],
      });
      const result = await mutateClaudeCodePlugin({
        runner,
        action: action.value,
        pluginId,
        marketplaceName: identity.marketplaceName,
        marketplaceSource: identity.ownerRepo,
        scope: selectedScope.scope,
      });
      if (!result.ok) {
        vscode.window.showErrorMessage(result.reason);
        return false;
      }
      vscode.window.showInformationMessage(
        isJapanese()
          ? `${pluginId}: ${action.value} を完了しました。`
          : `${pluginId}: ${action.value} completed.`,
      );
      return true;
    } catch (error) {
      vscode.window.showErrorMessage(
        error instanceof Error ? error.message : String(error),
      );
      return false;
    }
  }

  async function managePluginInCodex(
    skillOrItem?: Skill | SkillTreeItem,
  ): Promise<boolean> {
    const executableProbe = await findCodexExecutableProbe();
    const executable = executableProbe.executablePath;
    if (!executable) {
      const repairAction = isJapanese()
        ? "troubleshooting commandをコピー"
        : "Copy troubleshooting command";
      const selected = await vscode.window.showErrorMessage(
        isJapanese()
          ? `Codex CLIが見つかりません。${formatCodexExecutableReason(executableProbe, true)}`
          : `Codex CLI was not found. ${formatCodexExecutableReason(executableProbe, false)}`,
        ...(process.platform === "win32" ? [repairAction] : []),
      );
      if (selected === repairAction) {
        await copyCodexRepairCommand();
      }
      return false;
    }
    logCodexFallback(executableProbe);
    const skill =
      skillOrItem instanceof SkillTreeItem
        ? skillOrItem.skill
        : skillOrItem ||
          (await pickInstalledRemotePlugin({
            hostId: "codex",
            executablePath: executable,
            manifestKind: "codex-plugin",
          }));
    if (!skill || skill.pluginManifestKind !== "codex-plugin") {
      return false;
    }
    try {
      const identity = await resolveCopilotCliPluginIdentity(skill);
      const probe = await probePluginHostExecutable(
        "codex",
        executable,
        workspaceFolder?.uri.fsPath ?? os.homedir(),
      );
      const pluginId = `${identity.pluginName}@${identity.marketplaceName}`;
      const confirmAction = isJapanese()
        ? "Codexからアンインストール"
        : "Remove from Codex";
      const choice = await vscode.window.showWarningMessage(
        isJapanese()
          ? `${pluginId} をCodexからアンインストールします。\n\n${formatCodexExecutableReason(executableProbe, true)}\n実行: ${probe.executablePath}\nVersion: ${probe.version}`
          : `Remove ${pluginId} from Codex.\n\n${formatCodexExecutableReason(executableProbe, false)}\nExecutable: ${probe.executablePath}\nVersion: ${probe.version}`,
        { modal: true },
        confirmAction,
      );
      if (choice !== confirmAction) {
        return false;
      }
      const argv = ["plugin", "remove", pluginId, "--json"];
      const runner = createGatedPluginHostRunner({
        probe,
        hostId: "codex",
        action: "uninstall",
        scope: "user",
        resourceIdentity: pluginId,
        sourceOrigin: identity.ownerRepo,
        readonlyCommands: [["plugin", "marketplace", "list", "--json"]],
        mutationCommands: [argv],
      });
      const result = await uninstallCodexPlugin({
        runner,
        pluginId,
        marketplaceName: identity.marketplaceName,
        marketplaceSource: identity.ownerRepo,
      });
      if (!result.ok) {
        vscode.window.showErrorMessage(result.reason);
        return false;
      }
      vscode.window.showInformationMessage(
        isJapanese()
          ? `${pluginId} をCodexからアンインストールしました。`
          : `Removed ${pluginId} from Codex.`,
      );
      return true;
    } catch (error) {
      vscode.window.showErrorMessage(
        error instanceof Error ? error.message : String(error),
      );
      return false;
    }
  }

  async function copyCodexRepairCommand(): Promise<void> {
    if (process.platform !== "win32") {
      vscode.window.showInformationMessage(
        isJapanese()
          ? "このWinGet troubleshooting commandはWindows専用です。"
          : "This WinGet troubleshooting command is available only on Windows.",
      );
      return;
    }
    await vscode.env.clipboard.writeText(CODEX_REPAIR_COMMAND);
    vscode.window.showInformationMessage(
      isJapanese()
        ? "Codex CLIのtroubleshooting commandをコピーしました。WinGet alias/PATH修復を保証するものではありません。"
        : "Copied the Codex CLI troubleshooting command. It does not guarantee that WinGet will repair the alias or PATH.",
    );
  }

  async function getProjectedRealPath(targetPath: string): Promise<string> {
    const suffix: string[] = [];
    let ancestor = targetPath;
    while (true) {
      try {
        const ancestorRealPath = await realpath(ancestor);
        return path.join(ancestorRealPath, ...suffix);
      } catch {
        const parent = path.dirname(ancestor);
        if (parent === ancestor) {
          throw new Error(`No existing ancestor for ${targetPath}`);
        }
        suffix.unshift(path.basename(ancestor));
        ancestor = parent;
      }
    }
  }

  async function fingerprintDirectory(rootUri: vscode.Uri): Promise<string> {
    const hash = createHash("sha256");
    const visit = async (
      directory: vscode.Uri,
      relativeRoot: string,
    ): Promise<void> => {
      const entries = await vscode.workspace.fs.readDirectory(directory);
      entries.sort(([left], [right]) => left.localeCompare(right));
      for (const [name, type] of entries) {
        const relativePath = relativeRoot ? `${relativeRoot}/${name}` : name;
        if ((type & vscode.FileType.SymbolicLink) !== 0) {
          throw new Error(
            `Cursor plugin contains a symbolic link: ${relativePath}`,
          );
        }
        const uri = vscode.Uri.joinPath(directory, name);
        if ((type & vscode.FileType.Directory) !== 0) {
          hash.update(`D\0${relativePath}\0`, "utf8");
          await visit(uri, relativePath);
        } else if ((type & vscode.FileType.File) !== 0) {
          hash.update(`F\0${relativePath}\0`, "utf8");
          hash.update(await vscode.workspace.fs.readFile(uri));
        }
      }
    };
    await visit(rootUri, "");
    return hash.digest("hex");
  }

  async function installPluginInCursor(skill: Skill): Promise<boolean> {
    const targetPath = getCursorLocalPluginPath(os.homedir(), skill.name);
    if (
      !targetPath ||
      !isCursorEditor(vscode.env.appName, vscode.env.uriScheme)
    ) {
      vscode.window.showErrorMessage(
        isJapanese()
          ? "Cursor local plugin installはCursor上でのみ利用できます。"
          : "Cursor local plugin install is available only while running Cursor.",
      );
      return false;
    }
    const cursorRoot = path.dirname(targetPath);
    const projectedRoot = await getProjectedRealPath(cursorRoot);
    const projectedTarget = await getProjectedRealPath(targetPath);
    const homeRealPath = await realpath(os.homedir());
    if (
      !isDeletableWithin(homeRealPath, projectedRoot) ||
      !isDeletableWithin(projectedRoot, projectedTarget)
    ) {
      throw new Error("Cursor plugin target escapes the user home directory.");
    }
    try {
      await vscode.workspace.fs.stat(vscode.Uri.file(targetPath));
      vscode.window.showErrorMessage(
        isJapanese()
          ? `Cursor plugin targetは既に存在します。上書きしません: ${targetPath}`
          : `The Cursor plugin target already exists and will not be overwritten: ${targetPath}`,
      );
      return false;
    } catch {
      // Missing target is required for an owned install.
    }
    const installAction = isJapanese()
      ? "Cursor local pluginとしてコピー"
      : "Copy as Cursor local plugin";
    const choice = await vscode.window.showWarningMessage(
      isJapanese()
        ? `${skill.name} packageを ${targetPath} へコピーします。pluginはrules、skills、agents、hooks、MCP serversを含み得ます。完了後にCursorをreloadしてください。`
        : `Copy the ${skill.name} package to ${targetPath}. The plugin can contain rules, skills, agents, hooks, and MCP servers. Reload Cursor afterward.`,
      { modal: true },
      installAction,
    );
    if (choice !== installAction || !workspaceFolder) {
      return false;
    }
    const processExecutable = await realpath(process.execPath);
    const createSpec = () => ({
      hostId: "cursor" as const,
      action: "copy" as const,
      scope: "user" as const,
      executablePath: processExecutable,
      executableVersion: process.version,
      cwd: workspaceFolder.uri.fsPath,
      argv: ["copy-plugin", skill.source, skill.path, targetPath],
      environment: {},
      resourceIdentity: `${skill.source}:${skill.path}`,
      sourceOrigin: skill.source,
      resolutionMode: "local-copy" as const,
      targetPaths: [cursorRoot, targetPath],
    });
    const intent = pluginExecutionAuthority.approve(
      pluginExecutionAuthority.prepare(createSpec()),
    );
    let installResult: Awaited<ReturnType<typeof installSkill>> | undefined;
    await pluginMutationExecutor.execute(
      intent,
      async () => {
        const currentTarget = await getProjectedRealPath(targetPath);
        const currentRoot = await getProjectedRealPath(cursorRoot);
        const currentHome = await realpath(os.homedir());
        if (
          !isDeletableWithin(currentHome, currentRoot) ||
          !isDeletableWithin(currentRoot, currentTarget)
        ) {
          throw new Error("Cursor plugin target changed after approval.");
        }
        try {
          await vscode.workspace.fs.stat(vscode.Uri.file(targetPath));
          throw new Error("Cursor plugin target appeared after approval.");
        } catch (error) {
          if (
            error instanceof Error &&
            error.message === "Cursor plugin target appeared after approval."
          ) {
            throw error;
          }
        }
        return createSpec();
      },
      async () => {
        await vscode.workspace.fs.createDirectory(vscode.Uri.file(cursorRoot));
        installResult = await installSkill(
          skill,
          workspaceFolder.uri,
          context,
          {
            targetScope: "custom",
            customTargetUri: vscode.Uri.file(cursorRoot),
          },
        );
      },
    );
    if (!installResult || !installWasClean(installResult)) {
      if (isDeletableWithin(cursorRoot, targetPath)) {
        await vscode.workspace.fs.delete(vscode.Uri.file(targetPath), {
          recursive: true,
          useTrash: true,
        });
      }
      return false;
    }
    const fingerprint = await fingerprintDirectory(vscode.Uri.file(targetPath));
    const receipts = context.globalState.get<CursorPluginReceipt[]>(
      CURSOR_PLUGIN_RECEIPTS_KEY,
      [],
    );
    await context.globalState.update(CURSOR_PLUGIN_RECEIPTS_KEY, [
      ...receipts.filter((receipt) => receipt.targetPath !== targetPath),
      {
        rootPath: cursorRoot,
        targetPath,
        pluginName: skill.name,
        source: skill.source,
        remotePath: skill.path,
        fingerprint,
        installedAt: new Date().toISOString(),
      },
    ]);
    vscode.window.showInformationMessage(
      isJapanese()
        ? `${skill.name} をCursor local pluginとしてコピーしました。Cursorをreloadしてください。`
        : `Copied ${skill.name} as a Cursor local plugin. Reload Cursor to activate it.`,
    );
    return true;
  }

  async function uninstallPluginFromCursor(): Promise<boolean> {
    if (!isCursorEditor(vscode.env.appName, vscode.env.uriScheme)) {
      vscode.window.showErrorMessage(
        isJapanese()
          ? "Cursor local plugin uninstallはCursor上でのみ利用できます。"
          : "Cursor local plugin uninstall is available only while running Cursor.",
      );
      return false;
    }
    const receipts = context.globalState.get<CursorPluginReceipt[]>(
      CURSOR_PLUGIN_RECEIPTS_KEY,
      [],
    );
    if (receipts.length === 0) {
      vscode.window.showInformationMessage(
        isJapanese()
          ? "Agent Resources Ninjaが所有するCursor pluginはありません。"
          : "No Cursor plugins are owned by Agent Resources Ninja.",
      );
      return false;
    }
    const selected = await vscode.window.showQuickPick(
      receipts.map((receipt) => ({
        label: receipt.pluginName,
        description: receipt.source,
        detail: receipt.targetPath,
        receipt,
      })),
      {
        placeHolder: isJapanese()
          ? "アンインストールするCursor local pluginを選択"
          : "Select a Cursor local plugin to remove",
      },
    );
    if (!selected) {
      return false;
    }
    const { receipt } = selected;
    const expectedTarget = getCursorLocalPluginPath(
      os.homedir(),
      receipt.pluginName,
    );
    const expectedRoot = expectedTarget
      ? path.dirname(expectedTarget)
      : undefined;
    if (
      !expectedTarget ||
      !expectedRoot ||
      receipt.rootPath !== expectedRoot ||
      receipt.targetPath !== expectedTarget ||
      !isDeletableWithin(expectedRoot, expectedTarget)
    ) {
      throw new Error(
        "Cursor plugin receipt points outside the local plugin root.",
      );
    }
    const cursorRoot = expectedRoot;
    const cursorRootRealPath = await realpath(cursorRoot);
    const homeRealPath = await realpath(os.homedir());
    const targetRealPath = await realpath(receipt.targetPath);
    if (
      !isDeletableWithin(homeRealPath, cursorRootRealPath) ||
      !isDeletableWithin(cursorRootRealPath, targetRealPath)
    ) {
      throw new Error(
        "Cursor plugin target escapes the fixed local plugin root.",
      );
    }
    const currentFingerprint = await fingerprintDirectory(
      vscode.Uri.file(receipt.targetPath),
    );
    if (currentFingerprint !== receipt.fingerprint) {
      vscode.window.showErrorMessage(
        isJapanese()
          ? "Cursor pluginはインストール後に変更されています。自動削除しません。"
          : "The Cursor plugin changed after installation and will not be deleted automatically.",
      );
      return false;
    }
    const removeAction = isJapanese() ? "アンインストール" : "Uninstall";
    const choice = await vscode.window.showWarningMessage(
      isJapanese()
        ? `${receipt.pluginName} をCursor local pluginsからアンインストールします。`
        : `Uninstall ${receipt.pluginName} from Cursor local plugins.`,
      { modal: true },
      removeAction,
    );
    if (choice !== removeAction) {
      return false;
    }
    const processExecutable = await realpath(process.execPath);
    const createSpec = () => ({
      hostId: "cursor" as const,
      action: "delete" as const,
      scope: "user" as const,
      executablePath: processExecutable,
      executableVersion: process.version,
      cwd: workspaceFolder?.uri.fsPath ?? os.homedir(),
      argv: ["delete-plugin", receipt.targetPath],
      environment: {},
      resourceIdentity: `${receipt.source}:${receipt.remotePath}`,
      sourceOrigin: receipt.source,
      resolutionMode: "local-copy" as const,
      targetPaths: [cursorRoot, receipt.targetPath],
    });
    const intent = pluginExecutionAuthority.approve(
      pluginExecutionAuthority.prepare(createSpec()),
    );
    await pluginMutationExecutor.execute(
      intent,
      async () => {
        const currentRootRealPath = await realpath(cursorRoot);
        const currentHomeRealPath = await realpath(os.homedir());
        const currentTargetRealPath = await realpath(receipt.targetPath);
        if (
          !isDeletableWithin(currentHomeRealPath, currentRootRealPath) ||
          !isDeletableWithin(currentRootRealPath, currentTargetRealPath)
        ) {
          throw new Error("Cursor plugin target changed after approval.");
        }
        const fingerprint = await fingerprintDirectory(
          vscode.Uri.file(receipt.targetPath),
        );
        if (fingerprint !== receipt.fingerprint) {
          throw new Error("Cursor plugin changed after approval.");
        }
        return createSpec();
      },
      async () => {
        await vscode.workspace.fs.delete(vscode.Uri.file(receipt.targetPath), {
          recursive: true,
          useTrash: true,
        });
      },
    );
    await context.globalState.update(
      CURSOR_PLUGIN_RECEIPTS_KEY,
      receipts.filter((item) => item.targetPath !== receipt.targetPath),
    );
    vscode.window.showInformationMessage(
      isJapanese()
        ? `${receipt.pluginName} をCursor local pluginsからアンインストールしました。`
        : `Uninstalled ${receipt.pluginName} from Cursor local plugins.`,
    );
    return true;
  }

  async function installResource(
    skillOrItem: any,
    mode: "ask" | "default",
  ): Promise<boolean> {
    const wsFolder = vscode.workspace.workspaceFolders?.[0];
    if (!wsFolder) {
      vscode.window.showErrorMessage(messages.noWorkspace());
      return false;
    }

    const skill = skillOrItem?.skill || skillOrItem;

    if (!skill && skillIndex) {
      await vscode.commands.executeCommand("resourceNinja.search");
      return false;
    }

    if (!skill?.name) {
      vscode.window.showErrorMessage(messages.invalidSkillInfo());
      return false;
    }

    const resourceKind = getResourceKind(skill);
    if (resourceKind === "plugin" && mode === "ask") {
      if (!skillIndex) {
        skillIndex = await loadSkillIndex(context);
      }
      const pluginSourceResolved = getIndexSources(skillIndex).some(
        (source) => source.id === skill.source && !!getGitHubOwnerRepo(source),
      );
      const pluginPackageResolved =
        !!skill.pluginRoot &&
        !!skill.pluginManifestPath &&
        (skill as Skill & { incomplete?: boolean }).incomplete !== true &&
        pluginSourceResolved;
      const pluginHostSetting = vscode.workspace
        .getConfiguration("resourceNinja")
        .inspect<DefaultPluginHost>("defaultPluginHost");
      const userDefault = pluginHostSetting?.globalValue ?? "auto";
      const workspaceSuggestion =
        pluginHostSetting?.workspaceFolderValue ??
        pluginHostSetting?.workspaceValue;
      const copilotCliExecutable = await findCopilotCliExecutable();
      const claudeExecutable = await findExecutableOnPath("claude");
      const claudeNativeExecutable =
        claudeExecutable && canExecuteWithoutShell(claudeExecutable)
          ? claudeExecutable
          : undefined;
      const claudeExtensionDetected = !!vscode.extensions.getExtension(
        "anthropic.claude-code",
      );
      const claudeDetected =
        claudeExtensionDetected || !!claudeNativeExecutable;
      const claudeCompatible =
        skill.pluginManifestKind === "claude-plugin" && pluginPackageResolved;
      const codexExecutableProbe = await findCodexExecutableProbe();
      const codexExecutable = codexExecutableProbe.executablePath;
      logCodexFallback(codexExecutableProbe);
      const codexExtensionDetected =
        !!vscode.extensions.getExtension("openai.chatgpt");
      const codexDetected = codexExtensionDetected || !!codexExecutable;
      const codexCompatible =
        skill.pluginManifestKind === "codex-plugin" && pluginPackageResolved;
      const cursorDetected = isCursorEditor(
        vscode.env.appName,
        vscode.env.uriScheme,
      );
      const cursorCompatible =
        (skill.pluginManifestKind === "agent-plugins" ||
          skill.pluginManifestKind === "cursor-plugin") &&
        pluginPackageResolved;
      const vscodeCompatible =
        skill.pluginManifestKind === "agent-plugins" && pluginPackageResolved;
      let stateIdentity: CopilotMarketplacePluginIdentity | undefined;
      if (
        pluginPackageResolved &&
        (copilotCliExecutable || claudeNativeExecutable || codexExecutable)
      ) {
        try {
          stateIdentity = await withPluginStateTimeout(
            resolveCopilotCliPluginIdentity(skill),
            12_000,
            undefined,
          );
        } catch (error) {
          logger.info(
            `[Resource Ninja] Plugin host state identity unavailable: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
      }
      const hostStates = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Window,
          title: isJapanese()
            ? "Plugin hostの状態を確認中..."
            : "Checking plugin host state...",
          cancellable: false,
        },
        () =>
          probePluginHostStates({
            skill,
            identity: stateIdentity,
            copilotCliExecutable,
            claudeExecutable: claudeNativeExecutable,
            codexExecutable,
            cursorDetected,
          }),
      );
      const unavailableState = (hostId: PluginHostId): PluginHostState => ({
        hostId,
        status: "unknown",
        reason: stateIdentity
          ? "The host state could not be read."
          : "The marketplace identity could not be resolved.",
      });
      const choices = resolvePluginHostChoices({
        candidates: [
          ...(vscodeCompatible
            ? [
                {
                  hostId: "vscode-copilot" as const,
                  supportLevel: "native" as const,
                  compatible: true,
                  detected: !!vscode.extensions.getExtension(
                    "github.copilot-chat",
                  ),
                  available: supportsPluginLocations(vscode.version),
                  state: hostStates.get("vscode-copilot"),
                },
              ]
            : []),
          ...(stateIdentity && copilotCliExecutable
            ? [
                {
                  hostId: "copilot-cli" as const,
                  supportLevel: "native" as const,
                  compatible: true,
                  detected: true,
                  available: true,
                  state:
                    hostStates.get("copilot-cli") ??
                    unavailableState("copilot-cli"),
                },
              ]
            : []),
          ...(claudeCompatible &&
          claudeDetected &&
          (stateIdentity || !claudeNativeExecutable)
            ? [
                {
                  hostId: "claude-code" as const,
                  supportLevel: claudeNativeExecutable
                    ? ("native" as const)
                    : ("handoff" as const),
                  compatible: true,
                  detected: true,
                  available: true,
                  state: claudeNativeExecutable
                    ? (hostStates.get("claude-code") ??
                      unavailableState("claude-code"))
                    : unavailableState("claude-code"),
                  reason: isJapanese()
                    ? claudeNativeExecutable
                      ? "standalone Claude Code CLIでNative install"
                      : "Claude Codeの /plugins UIへHandoff"
                    : claudeNativeExecutable
                      ? "Native install through standalone Claude Code CLI"
                      : "Handoff to Claude Code's /plugins UI",
                },
              ]
            : []),
          ...(codexCompatible &&
          codexDetected &&
          (stateIdentity || !codexExecutable)
            ? [
                {
                  hostId: "codex" as const,
                  supportLevel: codexExecutable
                    ? ("native" as const)
                    : ("handoff" as const),
                  compatible: true,
                  detected: true,
                  available: true,
                  state: codexExecutable
                    ? (hostStates.get("codex") ?? unavailableState("codex"))
                    : unavailableState("codex"),
                  reason: isJapanese()
                    ? codexExecutable
                      ? formatCodexExecutableReason(codexExecutableProbe, true)
                      : "ChatGPT DesktopのPlugins DirectoryへHandoff"
                    : codexExecutable
                      ? formatCodexExecutableReason(codexExecutableProbe, false)
                      : "Handoff to the ChatGPT Desktop Plugins Directory",
                },
              ]
            : []),
          ...(cursorCompatible && cursorDetected
            ? [
                {
                  hostId: "cursor" as const,
                  supportLevel: "native" as const,
                  compatible: true,
                  detected: true,
                  available: true,
                  state: hostStates.get("cursor") ?? unavailableState("cursor"),
                  reason: isJapanese()
                    ? "Cursor local plugin folderへNative copy"
                    : "Native copy to Cursor's local plugin folder",
                },
              ]
            : []),
        ],
        userDefault,
        workspaceSuggestion,
      });
      if (choices.length === 0) {
        vscode.window.showInformationMessage(
          isJapanese()
            ? "このpackageをNative管理できるhostが見つかりません。managed copyのインストール先を選択します。"
            : "No native host can manage this package. Choose a managed-copy install target.",
        );
      }
      const hostItems = choices.map((choice) => {
        const isInstalled = choice.state?.status === "installed";
        const badges = [
          choice.recommended
            ? isJapanese()
              ? "おすすめ"
              : "Recommended"
            : undefined,
          choice.detected
            ? isJapanese()
              ? "検出済み"
              : "Detected"
            : undefined,
          choice.suggestedByWorkspace
            ? isJapanese()
              ? "Workspace の提案"
              : "Workspace suggestion"
            : undefined,
        ].filter((badge): badge is string => !!badge);
        const badgePrefix = badges.length > 0 ? `${badges.join(" · ")} — ` : "";
        const stateLabel = formatPluginHostState(choice.state, isJapanese());
        const detail = choice.reason
          ? `${stateLabel} · ${choice.reason}`
          : stateLabel;
        if (choice.hostId === "claude-code") {
          return {
            label: `$(sparkle) ${
              isInstalled
                ? isJapanese()
                  ? "Claude Codeで管理"
                  : "Manage in Claude Code"
                : isJapanese()
                  ? "Claude Codeでインストール"
                  : "Install with Claude Code"
            }`,
            description: `${badgePrefix}${detail}`,
            value: isInstalled
              ? ("claudeCodeManage" as const)
              : ("claudeCode" as const),
          };
        }
        if (choice.hostId === "codex") {
          return {
            label: `$(hubot) ${
              isInstalled
                ? isJapanese()
                  ? "Codexで管理"
                  : "Manage in Codex"
                : isJapanese()
                  ? "Codexでインストール"
                  : "Install with Codex"
            }`,
            description: `${badgePrefix}${detail}`,
            value: isInstalled ? ("codexManage" as const) : ("codex" as const),
          };
        }
        if (choice.hostId === "cursor") {
          return {
            label: `$(cursor) ${
              isInstalled
                ? isJapanese()
                  ? "Cursor local pluginをアンインストール"
                  : "Uninstall Cursor local plugin"
                : isJapanese()
                  ? "Cursorでインストール"
                  : "Install with Cursor"
            }`,
            description: `${badgePrefix}${detail}`,
            value: isInstalled
              ? ("cursorUninstall" as const)
              : ("cursor" as const),
          };
        }
        if (choice.hostId === "copilot-cli") {
          return {
            label: `$(terminal) ${
              isInstalled
                ? isJapanese()
                  ? "Copilot CLIからアンインストール"
                  : "Uninstall from Copilot CLI"
                : isJapanese()
                  ? "Copilot CLI にインストール"
                  : "Install in Copilot CLI"
            }`,
            description: `${badgePrefix}${stateLabel} · ${
              isJapanese()
                ? "marketplace add + plugin@marketplace を Copilot CLI に委譲"
                : "Delegate marketplace add + plugin@marketplace to Copilot CLI"
            }`,
            value: isInstalled
              ? ("copilotCliUninstall" as const)
              : ("copilotCli" as const),
          };
        }
        return {
          label: `$(code) ${
            isInstalled
              ? isJapanese()
                ? "VS Code / GitHub Copilot Chatへ再インストール"
                : "Reinstall for VS Code / GitHub Copilot Chat"
              : isJapanese()
                ? "VS Code / GitHub Copilot Chat にインストール"
                : "Install for VS Code / GitHub Copilot Chat"
          }`,
          description: `${badgePrefix}${stateLabel} · ${
            isJapanese()
              ? "Global Home にコピーし、chat.pluginLocations への登録を確認"
              : "Copy to Global Home and offer chat.pluginLocations registration"
          }`,
          value: "vscode" as const,
        };
      });
      if (hostItems.length > 0) {
        const destination = await vscode.window.showQuickPick(hostItems, {
          placeHolder: isJapanese()
            ? "プラグインの利用先を選択"
            : "Choose where to install the plugin",
        });
        if (!destination) {
          return false;
        }
        if (destination.value === "copilotCli") {
          return installPluginInCopilotCli(skill);
        }
        if (destination.value === "copilotCliUninstall") {
          return uninstallPluginFromCopilotCli(skill);
        }
        if (destination.value === "claudeCode") {
          return installPluginInClaudeCode(skill);
        }
        if (destination.value === "claudeCodeManage") {
          return managePluginInClaudeCode(skill);
        }
        if (destination.value === "codex") {
          return installPluginInCodex(skill);
        }
        if (destination.value === "codexManage") {
          return managePluginInCodex(skill);
        }
        if (destination.value === "cursor") {
          return installPluginInCursor(skill);
        }
        if (destination.value === "cursorUninstall") {
          return uninstallPluginFromCursor();
        }
      }
    }

    const installTarget =
      mode === "default"
        ? await resolveDefaultInstallTarget(skill)
        : await pickInstallTarget(skill);
    if (!installTarget) {
      return false;
    }
    if (!(await confirmEditedInstall([{ skill }], wsFolder.uri, installTarget))?.length) {
      return false;
    }

    const mcpInstallOptions =
      resourceKind === "mcp"
        ? mode === "default"
          ? { mcpInstallMode: "copyOnly" as const }
          : await pickMcpInstallMode(1)
        : {};
    if (!mcpInstallOptions) {
      return false;
    }
    if (!(await confirmHookInstall([skill]))) {
      return false;
    }

    let installResult: Awaited<ReturnType<typeof installSkill>> | undefined;
    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: messages.installing(skill.name),
        },
        async () => {
          installResult = await installSkill(skill, wsFolder.uri, context, {
            ...installTarget,
            ...mcpInstallOptions,
          });

          const config = vscode.workspace.getConfiguration("resourceNinja");
          if (
            shouldAutoUpdateInstructionForSkill(skill, installTarget) &&
            getConfiguredAutoUpdateInstruction(config)
          ) {
            await updateInstructionFile(wsFolder.uri, context);
          }
        },
      );

      if (installResult && !installWasClean(installResult)) {
        workspaceProvider.refresh();
        browseProvider.refresh();
        return false;
      }

      markRecentlyInstalled(skill);

      statusBarItem.text = `$(check) ${skill.name} ${
        isJapanese() ? "インストール完了" : "installed"
      }`;
      statusBarItem.show();
      setTimeout(() => statusBarItem.hide(), 4000);

      vscode.window.showInformationMessage(messages.installSuccess(skill.name));
      const harnessLinkNotice = formatHarnessLinkNotice(
        installResult?.harnessLink,
      );
      if (harnessLinkNotice) {
        vscode.window.showWarningMessage(harnessLinkNotice);
      }
      const hookConfigSummary = formatHookConfigUpdateSummary(
        installResult?.hookConfigUpdate,
      );
      if (hookConfigSummary) {
        logger.info(`[Resource Ninja] Hook config: ${hookConfigSummary}`);
        vscode.window.showInformationMessage(hookConfigSummary);
      }
      // An install that could not download every file leaves a partial folder,
      // and the warning the install already showed is the user's notice of it.
      if (
        resourceKind === "plugin" &&
        installResult &&
        installWasClean(installResult)
      ) {
        await offerPluginLocationRegistration([installResult.destinationUri]);
      }
      const mcpConfigSummary = formatMcpConfigUpdateSummary(
        installResult?.mcpConfigUpdate,
      );
      if (mcpConfigSummary) {
        logger.info(`[Resource Ninja] MCP config: ${mcpConfigSummary}`);
        vscode.window.showInformationMessage(mcpConfigSummary);
      } else if (resourceKind === "mcp") {
        const message = isJapanese()
          ? "MCP config を確認用にコピーしました。.vscode/mcp.json へのマージは明示操作が必要です。"
          : "Copied MCP config for review. Merge into .vscode/mcp.json remains an explicit choice.";
        logger.info(`[Resource Ninja] ${message}`);
        vscode.window.showInformationMessage(message);
      }
      workspaceProvider.refresh();
      browseProvider.refresh();
      userResourcesProvider.refresh();

      // 親スキルの子として表示されるスキルも探すため、展開できる行を深さ 4 まで辿る
      const findInstalledItem = async (
        items: SkillTreeItem[],
        depth: number,
      ): Promise<SkillTreeItem | undefined> => {
        const match = items.find((item) => item.skill?.name === skill.name);
        if (match || depth === 0) {
          return match;
        }
        for (const item of items) {
          if (item.collapsibleState === vscode.TreeItemCollapsibleState.None) {
            continue;
          }
          const found = await findInstalledItem(
            await workspaceProvider.getChildren(item),
            depth - 1,
          );
          if (found) {
            return found;
          }
        }
        return undefined;
      };
      const installedItem = await findInstalledItem(
        await workspaceProvider.getChildren(),
        4,
      );
      if (installedItem) {
        // reveal の失敗はインストール失敗として扱わず、警告ログのみ
        try {
          await installedTreeView.reveal(installedItem, {
            select: true,
            focus: true,
          });
        } catch (revealError) {
          logger.warn(
            `Failed to reveal installed item in tree view: ${
              revealError instanceof Error
                ? revealError.message
                : String(revealError)
            }`,
          );
        }
      }
      return true;
    } catch (error) {
      if (isSkillNotFoundHandledError(error)) {
        return false;
      }
      if (error instanceof HarnessInstructionDeferredError) {
        const alwaysOn = messages.harnessAlwaysOnAction();
        const answer = await vscode.window.showWarningMessage(
          messages.harnessRuleDeferred(
            skill.name,
            describeHarnessDeferral(error),
          ),
          alwaysOn,
        );
        if (answer !== alwaysOn) {
          return false;
        }
        try {
          const retryResult = await installSkill(skill, wsFolder.uri, context, {
            ...installTarget,
            claudeAlwaysOnWhenDeferred: true,
          });
          markRecentlyInstalled(skill);
          workspaceProvider.refresh();
          browseProvider.refresh();
          userResourcesProvider.refresh();
          vscode.window.showInformationMessage(
            messages.installSuccess(skill.name),
          );
          return installWasClean(retryResult);
        } catch (retryError) {
          vscode.window.showErrorMessage(
            messages.installFailed(
              retryError instanceof Error ? retryError.message : String(retryError),
            ),
          );
          return false;
        }
      }
      if (installWasClean(installResult)) {
        logger.warn(
          `[Resource Ninja] Post-install operation failed for ${skill.name}:`,
          error,
        );
        vscode.window.showWarningMessage(
          isJapanese()
            ? `${skill.name} はインストールされましたが、後続の更新または表示処理は完了しませんでした。出力ログを確認し、必要な処理を再実行してください。`
            : `${skill.name} was installed, but a follow-up update or display operation did not complete. Check the output log and retry the affected operation.`,
        );
        return true;
      }
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (shouldOfferGitHubAuth(error)) {
        await showAuthHelp(error);
      } else {
        logger.error(`[Resource Ninja] Failed to install ${skill.name}:`, error);
        showFailureWithActions(messages.installFailed(errorMessage), () =>
          installResource(skillOrItem, mode),
        );
      }
      return false;
    }
  }

  /** 失敗の通知。出力ログを開くか、もう一度実行できる。 */
  function showFailureWithActions(
    message: string,
    retry?: () => unknown,
  ): void {
    const details = messages.actionShowDetails();
    const retryLabel = isJapanese() ? "再試行" : "Retry";
    void vscode.window
      .showErrorMessage(message, details, ...(retry ? [retryLabel] : []))
      .then(async (choice) => {
        if (choice === details) {
          logger.show(true);
        } else if (retry && choice === retryLabel) {
          await retry();
        }
      });
  }

  // Command: Search resources
  const searchCmd = vscode.commands.registerCommand(
    "resourceNinja.search",
    async () => {
      if (!skillIndex) {
        skillIndex = await loadSkillIndex(context);
      }

      const quickPick = vscode.window.createQuickPick<
        SkillQuickPickItem | (vscode.QuickPickItem & { followUp: string })
      >();
      // スコア順を VS Code のラベル順に並べ替えさせない。型定義にない設定なので失敗は無視する
      try {
        (quickPick as unknown as { sortByLabel: boolean }).sortByLabel = false;
      } catch {
        // 並び順がラベル順になるだけ
      }
      quickPick.placeholder = messages.searchPlaceholder();
      quickPick.matchOnDescription = true;
      quickPick.matchOnDetail = true;
      quickPick.buttons = [
        {
          iconPath: new vscode.ThemeIcon("filter"),
          tooltip: isJapanese()
            ? "リソース種別で絞り込み"
            : "Filter by resource kind",
        },
      ];

      const kindFilterOrder: Array<ResourceKind | undefined> = [
        undefined,
        "skill",
        "agent",
        "instruction",
        "prompt",
        "hook",
        "mcp",
        "plugin",
        "cursor-rule",
        "reference",
      ];
      let kindFilter: ResourceKind | undefined;

      const getFilterLabel = (): string => {
        if (!kindFilter) {
          return isJapanese() ? "すべてのリソース" : "All resources";
        }
        return getResourceKindLabel(kindFilter, isJapanese());
      };

      const showResults = (value: string): void => {
        const { items, total } = searchSkillsWithTotal(
          skillIndex!,
          value,
          kindFilter,
        );
        quickPick.placeholder =
          total > items.length
            ? isJapanese()
              ? `上位 ${items.length} / ${total} 件を表示中です。絞り込むと探しやすくなります。`
              : `Showing top ${items.length} of ${total} matches. Refine your query to narrow the list.`
            : messages.searchPlaceholder();
        if (total === 0) {
          // 一致しないときは、次にできることを出す
          quickPick.items = [
            {
              label: `$(globe) ${isJapanese() ? "GitHub で検索" : "Search on GitHub"}`,
              followUp: "resourceNinja.webSearch",
              alwaysShow: true,
            },
            {
              label: `$(sync) ${isJapanese() ? "インデックスを更新" : "Update Index"}`,
              followUp: "resourceNinja.updateIndex",
              alwaysShow: true,
            },
          ];
          return;
        }
        // 一致判定と並びは検索側で決めるので、QuickPick 側で隠させない
        quickPick.items = items.map((item) => ({ ...item, alwaysShow: true }));
      };

      const refreshSearchResults = (): void => {
        quickPick.title = `${isJapanese() ? "検索対象" : "Filter"}: ${getFilterLabel()}`;
        showResults(quickPick.value);
      };

      refreshSearchResults();

      quickPick.onDidChangeValue(showResults);

      quickPick.onDidTriggerButton(() => {
        const currentIndex = kindFilterOrder.indexOf(kindFilter);
        kindFilter =
          kindFilterOrder[(currentIndex + 1) % kindFilterOrder.length];
        refreshSearchResults();
      });

      quickPick.onDidAccept(async () => {
        const selected = quickPick.selectedItems[0];
        if (selected && "followUp" in selected) {
          quickPick.hide();
          await vscode.commands.executeCommand(
            selected.followUp,
            selected.followUp === "resourceNinja.webSearch"
              ? quickPick.value
              : undefined,
          );
          return;
        }
        if (selected) {
          quickPick.hide();
          const isFavorite = context.globalState
            .get<string[]>("favorites", [])
            .includes(getSkillId(selected.skill));

          // アクションメニューを表示
          const action = await vscode.window.showQuickPick(
            [
              { label: `$(add) ${messages.actionInstall()}`, value: "install" },
              { label: `$(eye) ${messages.actionPreview()}`, value: "preview" },
              {
                label: isFavorite
                  ? `$(star-full) ${messages.removeFromFavorites()}`
                  : `$(star) ${messages.addToFavorites()}`,
                value: "favorite",
              },
              {
                label: `$(link-external) ${messages.openOnGitHub()}`,
                value: "github",
              },
              { label: `$(close) ${messages.actionCancel()}`, value: "cancel" },
            ],
            {
              placeHolder: `${selected.skill.name}: ${
                selected.skill.description || ""
              }`,
            },
          );

          if (action?.value === "install") {
            await vscode.commands.executeCommand(
              "resourceNinja.install",
              selected.skill,
            );
          } else if (action?.value === "preview") {
            await showSkillPreview(selected.skill, context);
          } else if (action?.value === "favorite") {
            await vscode.commands.executeCommand(
              "resourceNinja.toggleFavorite",
              selected.skill,
            );
          } else if (action?.value === "github") {
            const url = await getSkillGitHubUrlAsync(
              selected.skill,
              skillIndex?.sources || [],
            );
            if (url) {
              await vscode.env.openExternal(vscode.Uri.parse(url));
            }
          }
        }
      });

      quickPick.onDidHide(() => quickPick.dispose());
      quickPick.show();
    },
  );

  // Command: Search installed resources (workspace + user / global)
  const searchInstalledCmd = vscode.commands.registerCommand(
    "resourceNinja.searchInstalled",
    async () => {
      const quickPick =
        vscode.window.createQuickPick<InstalledQuickPickItem>();
      // スコア順を VS Code のラベル順に並べ替えさせない。型定義にない設定なので失敗は無視する
      try {
        (quickPick as unknown as { sortByLabel: boolean }).sortByLabel = false;
      } catch {
        // 並び順がラベル順になるだけ
      }
      quickPick.title = isJapanese()
        ? "インストール済みリソースを検索"
        : "Search Installed Resources";
      quickPick.placeholder = isJapanese()
        ? "名前・説明・ソースで検索"
        : "Search by name, description, or source";
      quickPick.busy = true;
      let hidden = false;
      let entries: InstalledSearchEntry[] | undefined;

      quickPick.onDidChangeValue((value) => {
        if (entries) {
          quickPick.items = searchInstalledResources(entries, value);
        }
      });
      quickPick.onDidAccept(async () => {
        const selected = quickPick.selectedItems[0];
        if (!selected) {
          return;
        }
        quickPick.hide();
        const { fullPath, resource } = selected.entry;
        const uri = vscode.Uri.file(fullPath);
        let action: "open" | "preview" | undefined = "open";
        if (/\.(md|mdc|markdown)$/i.test(fullPath)) {
          const choice = await vscode.window.showQuickPick(
            [
              {
                label: `$(go-to-file) ${isJapanese() ? "開く" : "Open"}`,
                value: "open" as const,
              },
              {
                label: `$(eye) ${messages.actionPreview()}`,
                value: "preview" as const,
              },
            ],
            { placeHolder: resource.name },
          );
          action = choice?.value;
        }
        if (action) {
          await vscode.commands.executeCommand(
            action === "preview" ? "markdown.showPreview" : "vscode.open",
            uri,
          );
        }
      });
      quickPick.onDidHide(() => {
        hidden = true;
        quickPick.dispose();
      });
      quickPick.show();

      try {
        // ワークスペースのビューは先頭フォルダーだけなので、残りのフォルダーはここで走査する
        const folders = vscode.workspace.workspaceFolders ?? [];
        const workspaceResources = await Promise.all(
          folders.map(async (folder, index) => {
            const resources =
              index === 0
                ? await workspaceProvider.getCurrentResources()
                : (await scanWorkspaceResources(folder.uri)).resources;
            return folders.length > 1
              ? resources.map((resource) => ({
                  ...resource,
                  relativePath: `${folder.name}/${resource.relativePath}`,
                }))
              : resources;
          }),
        );
        const found = toInstalledSearchEntries(
          workspaceResources.flat(),
          await userResourcesProvider.getCurrentResources(),
        );
        if (hidden) {
          return;
        }
        if (found.length === 0) {
          quickPick.hide();
          vscode.window.showInformationMessage(
            isJapanese()
              ? "インストール済みのリソースがありません"
              : "No installed resources found",
          );
          return;
        }
        entries = found;
        quickPick.items = searchInstalledResources(entries, quickPick.value);
        quickPick.busy = false;
      } catch (error) {
        quickPick.hide();
        const reason = error instanceof Error ? error.message : String(error);
        vscode.window.showErrorMessage(
          isJapanese()
            ? `インストール済みリソースを読み込めませんでした: ${reason}`
            : `Could not load installed resources: ${reason}`,
        );
      }
    },
  );

  // Command: Install skill
  const installCmd = vscode.commands.registerCommand(
    "resourceNinja.install",
    async (skillOrItem?: any) => {
      return installResource(skillOrItem, "ask");
    },
  );

  const installDefaultCmd = vscode.commands.registerCommand(
    "resourceNinja.installDefault",
    async (skillOrItem?: any) => {
      return installResource(skillOrItem, "default");
    },
  );

  const installPluginInCopilotCliCmd = vscode.commands.registerCommand(
    "resourceNinja.installPluginInCopilotCli",
    async (skillOrItem?: Skill | SkillTreeItem) => {
      const skill =
        skillOrItem instanceof SkillTreeItem
          ? skillOrItem.skill
          : skillOrItem || (await pickRemotePlugin());
      if (!skill || getResourceKind(skill) !== "plugin") {
        return false;
      }
      return installPluginInCopilotCli(skill);
    },
  );

  const uninstallPluginFromCopilotCliCmd = vscode.commands.registerCommand(
    "resourceNinja.uninstallPluginFromCopilotCli",
    uninstallPluginFromCopilotCli,
  );

  const managePluginInClaudeCodeCmd = vscode.commands.registerCommand(
    "resourceNinja.managePluginInClaudeCode",
    managePluginInClaudeCode,
  );

  const managePluginInCodexCmd = vscode.commands.registerCommand(
    "resourceNinja.managePluginInCodex",
    managePluginInCodex,
  );

  const copyCodexRepairCommandCmd = vscode.commands.registerCommand(
    "resourceNinja.copyCodexRepairCommand",
    copyCodexRepairCommand,
  );

  const uninstallPluginFromCursorCmd = vscode.commands.registerCommand(
    "resourceNinja.uninstallPluginFromCursor",
    uninstallPluginFromCursor,
  );

  // Command: Uninstall skill
  const uninstallCmd = vscode.commands.registerCommand(
    "resourceNinja.uninstall",
    async (item?: SkillTreeItem, selected?: SkillTreeItem[]) => {
      const wsFolder = vscode.workspace.workspaceFolders?.[0];
      if (!wsFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      if (item?.skill) {
        const candidates = selectedRows(item, selected)
          .map((row) => createWorkspaceRowCandidate(row, wsFolder))
          .filter((candidate): candidate is UninstallCandidate => !!candidate);
        await requestUninstall(candidates);
        return;
      }
      await pickWorkspaceResourcesToUninstall();
    },
  );

  /** With several rows selected, VS Code passes the selection as a second argument. */
  function selectedRows<T>(item: T, selected: unknown): T[] {
    return Array.isArray(selected) &&
      selected.length > 1 &&
      selected.includes(item)
      ? (selected as T[])
      : [item];
  }

  interface UninstallCandidate {
    name: string;
    kind: ResourceKind;
    /** The scanned file: SKILL.md for a skill, the manifest for a plugin. */
    fullPath: string;
    /** The folder or file that is moved to the trash. */
    targetFsPath: string;
    isDirectory: boolean;
    /** `permanently` is set only after the user confirmed deleting without a trash. */
    remove(
      permanently: boolean,
    ): Promise<{ notes: string[]; removedMergedMcp?: boolean }>;
  }

  interface ReinstallPlan {
    candidate: UninstallCandidate;
    skill: Skill;
    options: InstallSkillOptions;
    meta: InstalledUpstreamMeta;
  }

  function getUninstallTarget(
    kind: ResourceKind,
    fullPath: string,
  ): { targetFsPath: string; isDirectory: boolean } {
    const pluginRoot =
      kind === "plugin"
        ? getPluginRootFsPathFromManifestPath(fullPath)
        : undefined;
    if (pluginRoot) {
      return { targetFsPath: pluginRoot, isDirectory: true };
    }
    return kind === "skill" ||
      (kind === "hook" && !isFileBackedHookResourcePath(fullPath))
      ? { targetFsPath: path.dirname(fullPath), isDirectory: true }
      : { targetFsPath: fullPath, isDirectory: false };
  }

  function createWorkspaceRowCandidate(
    item: SkillTreeItem,
    wsFolder: vscode.WorkspaceFolder,
  ): UninstallCandidate | undefined {
    const skill = item.skill as (Skill & Partial<LocalSkill>) | undefined;
    const fullPath = skill?.fullPath ?? item.resourceUri?.fsPath;
    if (
      !skill ||
      !fullPath ||
      !/^installed(Remote)?(Skill|Resource)$/.test(item.contextValue ?? "")
    ) {
      return undefined;
    }
    return createWorkspaceCandidate(
      {
        name: skill.name,
        kind: getResourceKind(skill),
        fullPath,
        relativePath: skill.relativePath || skill.path,
      },
      wsFolder,
    );
  }

  function createWorkspaceCandidate(
    resource: {
      name: string;
      kind: ResourceKind;
      fullPath: string;
      relativePath?: string;
    },
    wsFolder: vscode.WorkspaceFolder,
  ): UninstallCandidate {
    const { name, relativePath } = resource;
    return {
      name,
      kind: resource.kind,
      fullPath: resource.fullPath,
      ...getUninstallTarget(resource.kind, resource.fullPath),
      remove: async (permanently) => {
        const normalizedRelativePath = relativePath?.replace(/\\/g, "/");
        const mcpConfigUri =
          relativePath &&
          detectResourceKindFromPath(normalizedRelativePath!) === "mcp"
            ? path.isAbsolute(relativePath)
              ? vscode.Uri.file(path.normalize(relativePath))
              : vscode.Uri.joinPath(
                  wsFolder.uri,
                  ...normalizedRelativePath!.split("/").filter(Boolean),
                )
            : undefined;
        // relativePath がある場合はそれを使って削除（より確実）
        const uninstallResult = relativePath
          ? await uninstallSkillByPath(relativePath, wsFolder.uri, {
              permanently,
            })
          : await uninstallSkill(name, wsFolder.uri, { permanently });
        const mcpResult = mcpConfigUri
          ? await maybeRemoveMergedMcpConfig(wsFolder.uri, mcpConfigUri)
          : undefined;
        const notes = [
          formatHookConfigUpdateSummary(uninstallResult?.hookConfigUpdate),
          formatMcpConfigUpdateSummary(mcpResult),
        ].filter((note): note is string => !!note);
        return { notes, removedMergedMcp: !!mcpResult?.changed };
      },
    };
  }

  function createUserCandidate(
    resource: UserResource,
    wsFolder: vscode.WorkspaceFolder,
  ): UninstallCandidate | undefined {
    if (resource.isBuiltIn || resource.isReadOnly) {
      return undefined;
    }
    const target = getUninstallTarget(resource.kind, resource.fullPath);
    return {
      name: resource.name,
      kind: resource.kind,
      fullPath: resource.fullPath,
      ...target,
      remove: async (permanently) => {
        const resourceUri = vscode.Uri.file(resource.fullPath);
        const targetUri = vscode.Uri.file(target.targetFsPath);
        const pluginRootFsPath =
          resource.kind === "plugin"
            ? getPluginRootFsPathFromManifestPath(resource.fullPath)
            : undefined;
        if (
          !isDeletableWithin(resource.rootFsPath, targetUri.fsPath) ||
          !isRealPathStrictlyInside(resource.rootFsPath, targetUri.fsPath)
        ) {
          throw new Error(
            `Refused to delete ${targetUri.fsPath} outside ${resource.rootFsPath}`,
          );
        }
        const hookConfigUpdate =
          resource.kind === "hook" &&
          !isFileBackedHookResourcePath(resource.fullPath)
            ? await updateHookConfigForUninstall(wsFolder.uri, resourceUri)
            : undefined;
        try {
          await removeUnderSkillFolderLock(targetUri.fsPath, () =>
            vscode.workspace.fs.delete(targetUri, {
              recursive: target.isDirectory,
              useTrash: !permanently,
            }),
          );
        } catch (error) {
          if (
            hookConfigUpdate?.changed &&
            (await restoreHookConfigFromBackup(hookConfigUpdate))
          ) {
            throw new Error(
              isJapanese()
                ? `${String(error)} hooks.json はバックアップから復元しました。`
                : `${String(error)} hooks.json was restored from backup.`,
            );
          }
          throw error;
        }
        if (pluginRootFsPath) {
          await unregisterPluginLocations(
            [targetUri.fsPath],
            path.basename(pluginRootFsPath),
          );
        }
        if (!target.isDirectory) {
          try {
            await vscode.workspace.fs.delete(
              vscode.Uri.file(
                path.normalize(
                  getResourceMetadataPath(resource.fullPath, resource.kind),
                ),
              ),
              { useTrash: !permanently },
            );
          } catch {
            // Sidecar metadata is optional.
          }
        }
        const hookSummary = formatHookConfigUpdateSummary(hookConfigUpdate);
        return { notes: hookSummary ? [hookSummary] : [] };
      },
    };
  }

  /** The install options that write the resource back to where it was removed from. */
  function findReinstallOptions(
    skill: Skill,
    candidate: UninstallCandidate,
    wsFolder: vscode.WorkspaceFolder,
  ): InstallSkillOptions | undefined {
    const config = vscode.workspace.getConfiguration("resourceNinja");
    const wanted = normalizeResourceRootIdentity(
      candidate.kind === "skill" || candidate.kind === "plugin"
        ? candidate.targetFsPath
        : candidate.fullPath,
    );
    const parent = path.dirname(candidate.targetFsPath);
    const attempts: InstallSkillOptions[] = [
      ...HARNESS_INSTALL_SCOPES.map((targetScope) => ({ targetScope })),
      { targetScope: "workspace" },
      { targetScope: "globalHome" },
      { targetScope: "userData" },
      { targetScope: "custom", customTargetUri: vscode.Uri.file(parent) },
      {
        targetScope: "custom",
        customTargetUri: vscode.Uri.file(path.dirname(parent)),
      },
    ];
    return attempts.find((options) => {
      try {
        return (
          normalizeResourceRootIdentity(
            getResourceTargetUri(wsFolder.uri, config, skill, options).fsPath,
          ) === wanted
        );
      } catch {
        return false;
      }
    });
  }

  /** Whether the resource can be installed again as it is now, and how. */
  async function classifyUninstall(
    candidate: UninstallCandidate,
    index: SkillIndex,
    wsFolder: vscode.WorkspaceFolder,
    listFiles: (revision: SourceRevision) => Promise<RevisionFile[]>,
    checkEdits: boolean,
  ): Promise<{
    candidate: UninstallCandidate;
    safety: UninstallSafety;
    plan?: ReinstallPlan;
  }> {
    const unavailable = { candidate, safety: "unavailable" as const };
    const metaResult = await readJsonObject<SkillMeta>(
      vscode.Uri.file(
        getResourceMetadataPath(candidate.fullPath, candidate.kind),
      ),
    );
    if (metaResult.status !== "loaded") {
      return unavailable;
    }
    const meta = metaResult.value;
    stripSkillMetaLocalPaths(meta as unknown as Record<string, unknown>);
    const source = normalizeSkillMetaSource(meta);
    if (
      meta.reinstallDisabled ||
      source === "local" ||
      source === "unknown" ||
      !getIndexSources(index).some((entry) => entry.id === source)
    ) {
      return unavailable;
    }
    const skill =
      candidate.kind === "skill"
        ? findIndexedSkillForInstalledMeta(index, { ...meta, source })
        : getIndexResources(index).find(
            (entry: Skill) =>
              getResourceKind(entry) === candidate.kind &&
              entry.source === source &&
              entry.path === meta.remotePath,
          );
    if (!skill) {
      return unavailable;
    }
    const options = findReinstallOptions(skill, candidate, wsFolder);
    if (!options) {
      return { candidate, safety: "unverified" };
    }
    const plan: ReinstallPlan = {
      candidate,
      skill,
      options,
      meta: {
        name: meta.name || candidate.name,
        source,
        remotePath: meta.remotePath,
        installedAt: meta.installedAt,
        sourceRevision: meta.sourceRevision,
      },
    };
    if (!checkEdits) {
      return { candidate, safety: "reinstallable", plan };
    }
    const unsaved = vscode.workspace.textDocuments.some(
      (document) =>
        document.isDirty &&
        document.uri.scheme === "file" &&
        isOpenDocumentWithin(candidate.targetFsPath, document.uri.fsPath),
    );
    // 独自の説明（When to Use）は入れ直すと消えるので、編集とみなす
    const edits =
      unsaved || meta.customWhenToUse
        ? "edited"
        : await detectLocalEdits({
          target: vscode.Uri.file(candidate.targetFsPath),
          isDirectory: candidate.isDirectory,
          revision: parseSourceRevision(meta.sourceRevision),
          listFiles,
        });
    return {
      candidate,
      safety:
        edits === "clean"
          ? "reinstallable"
          : edits === "edited"
            ? "edited"
            : "unverified",
      plan,
    };
  }

  /**
   * Folders that other installs live in: managed roots, and nested skills with
   * their own metadata. Removing such a folder removes those too.
   */
  async function findNestedInstalls(
    candidates: ReadonlyArray<UninstallCandidate>,
    wsFolder: vscode.WorkspaceFolder,
  ): Promise<Map<UninstallCandidate, string[]>> {
    const config = vscode.workspace.getConfiguration("resourceNinja");
    const roots = getUninstallAllowedRootUris(wsFolder.uri, config).map(
      (root) => root.fsPath,
    );
    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      roots.push(
        ...getConfiguredWorkspaceResourceRoots(folder.uri, config).map(
          (root) => root.rootUri.fsPath,
        ),
      );
      if (
        folder.uri.scheme === "file" &&
        getConfiguredAutoDetectWorkspaceSkillRoots(config)
      ) {
        roots.push(
          ...(await findAutoDetectedSkillRoots(folder.uri.fsPath, roots)),
        );
      }
    }
    const nested = new Map<UninstallCandidate, string[]>();
    for (const candidate of candidates) {
      if (!candidate.isDirectory) {
        continue;
      }
      const found = await listNestedInstalls(
        vscode.Uri.file(candidate.targetFsPath),
        roots,
        // A plugin's own resources are part of it, not separate installs.
        candidate.kind !== "plugin",
      );
      if (found.length > 0) {
        nested.set(candidate, found);
      }
    }
    return nested;
  }

  /** Bulk reinstall and uninstall never run at the same time. */
  async function requestUninstall(
    candidates: UninstallCandidate[],
  ): Promise<void> {
    await runInBulkGate(() => runUninstall(candidates));
  }

  async function runUninstall(candidates: UninstallCandidate[]): Promise<void> {
    const wsFolder = vscode.workspace.workspaceFolders?.[0];
    if (!wsFolder) {
      vscode.window.showErrorMessage(messages.noWorkspace());
      return;
    }
    // A selected folder already takes the selected items inside it.
    const targets = candidates.filter(
      (candidate, position) =>
        candidates.findIndex(
          (other) =>
            normalizeResourceRootIdentity(other.targetFsPath) ===
            normalizeResourceRootIdentity(candidate.targetFsPath),
        ) === position &&
        !candidates.some(
          (other) =>
            other !== candidate &&
            other.isDirectory &&
            normalizeResourceRootIdentity(other.targetFsPath) !==
              normalizeResourceRootIdentity(candidate.targetFsPath) &&
            isDocumentInsideDirectory(
              other.targetFsPath,
              candidate.targetFsPath,
            ),
        ),
    );
    if (targets.length === 0) {
      return;
    }
    const ja = isJapanese();
    const mode = getUninstallConfirmationMode(
      vscode.workspace
        .getConfiguration("resourceNinja")
        .get("uninstallConfirmation"),
    );
    const trashAvailable = !vscode.env.remoteName;
    const index = skillIndex ?? (await loadSkillIndex(context));
    const listFiles = createUpstreamFileLister();
    let checkCancelled = false;
    const checked = await vscode.window.withProgress(
      {
        location:
          targets.length > 1
            ? vscode.ProgressLocation.Notification
            : vscode.ProgressLocation.Window,
        title: ja ? "入れ直せるか確認中..." : "Checking whether it can be reinstalled...",
        cancellable: targets.length > 1,
      },
      async (progress, token) => {
        const results = [];
        for (const candidate of targets) {
          if (token?.isCancellationRequested) {
            checkCancelled = true;
            return [];
          }
          progress?.report({
            message: `${candidate.name} (${results.length + 1}/${targets.length})`,
          });
          results.push(
            await classifyUninstall(
              candidate,
              index,
              wsFolder,
              listFiles,
              mode !== "never" || !trashAvailable,
            ),
          );
        }
        const nested = await findNestedInstalls(targets, wsFolder);
        return results.map((entry) => {
          const inside = nested.get(entry.candidate);
          return {
            ...entry,
            nested: inside,
            // Reinstalling the outer folder does not bring these back.
            safety:
              inside && entry.safety === "reinstallable"
                ? ("unverified" as const)
                : entry.safety,
          };
        });
      },
    );
    if (checkCancelled) {
      return;
    }
    // What is removed must still be what was checked and confirmed.
    const stamps = new Map<string, string | undefined>();
    for (const entry of checked) {
      if (entry.candidate.isDirectory) {
        stamps.set(
          entry.candidate.targetFsPath,
          await folderContentStamp(vscode.Uri.file(entry.candidate.targetFsPath)),
        );
      }
    }

    let chosen = checked;
    if (
      needsUninstallConfirmation(
        mode,
        checked.map((entry) => entry.safety),
        trashAvailable,
      )
    ) {
      const prompt = getUninstallPrompt(
        checked.map((entry) => ({
          name: entry.candidate.name,
          safety: entry.safety,
          nested: entry.nested,
        })),
        trashAvailable,
        ja,
      );
      const answer = await vscode.window.showWarningMessage(
        prompt.message,
        { modal: true, ...(prompt.detail ? { detail: prompt.detail } : {}) },
        prompt.confirmLabel,
        ...(prompt.reinstallableOnlyLabel
          ? [prompt.reinstallableOnlyLabel]
          : []),
      );
      if (answer && answer === prompt.reinstallableOnlyLabel) {
        chosen = checked.filter((entry) => entry.safety === "reinstallable");
      } else if (answer !== prompt.confirmLabel) {
        return;
      }
    }

    const removed: typeof chosen = [];
    const notes: string[] = [];
    const failedNames: string[] = [];
    let lastError = "";
    let completed = 0;
    let cancelled = false;
    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: ja ? "アンインストール中..." : "Uninstalling...",
        cancellable: chosen.length > 1,
      },
      async (progress, token) => {
        for (const entry of chosen) {
          if (token.isCancellationRequested) {
            cancelled = true;
            break;
          }
          progress.report({
            message: `${entry.candidate.name} (${completed + 1}/${chosen.length})`,
            increment: 100 / chosen.length,
          });
          try {
            const release = stamps.has(entry.candidate.targetFsPath)
              ? approveFolderRemoval(
                  vscode.Uri.file(entry.candidate.targetFsPath),
                  stamps.get(entry.candidate.targetFsPath),
                  () => token.isCancellationRequested,
                )
              : undefined;
            const report = await entry.candidate
              .remove(!trashAvailable)
              .finally(() => release?.());
            notes.push(...report.notes);
            if (entry.plan && report.removedMergedMcp) {
              entry.plan.options = {
                ...entry.plan.options,
                mcpInstallMode: "mergeIntoWorkspace",
              };
            }
            removed.push(entry);
          } catch (error) {
            logger.error(
              `[Resource Ninja] Failed to uninstall ${entry.candidate.name}:`,
              error,
            );
            failedNames.push(entry.candidate.name);
            lastError = String(error);
          }
          completed++;
        }
      },
    );

    await refreshAfterUninstallChange(
      wsFolder,
      removed.some((entry) => entry.candidate.kind === "skill"),
    );
    if (chosen.length === 1 && failedNames.length === 1) {
      showFailureWithActions(messages.uninstallFailed(lastError), () =>
        requestUninstall(candidates),
      );
    } else if (failedNames.length > 0 || cancelled) {
      vscode.window.showWarningMessage(
        `${getBatchFailureMessage(
          ja ? "アンインストール" : "Uninstall",
          removed.length,
          cancelled ? completed : chosen.length,
          failedNames,
        )}${cancelled ? getBatchCancellationSuffix(completed, chosen.length) : ""}`,
      );
    }
    if (notes.length > 0) {
      logger.info(`[Resource Ninja] Uninstall: ${notes.join("; ")}`);
      vscode.window.showInformationMessage(notes.join("\n"));
    }
    if (removed.length === 0) {
      return;
    }
    const plans = removed
      .map((entry) => entry.plan)
      .filter((plan): plan is ReinstallPlan => !!plan);
    const reinstall = ja ? "再インストール" : "Reinstall";
    const single = removed[0].candidate.name;
    void vscode.window
      .showInformationMessage(
        removed.length === 1
          ? ja
            ? `「${single}」をアンインストールしました`
            : `Uninstalled "${single}"`
          : ja
            ? `${removed.length} 件をアンインストールしました`
            : `Uninstalled ${removed.length} items`,
        ...(plans.length > 0 ? [reinstall] : []),
      )
      .then(async (answer) => {
        if (answer === reinstall) {
          await runInBulkGate(() => reinstallRemoved(plans));
        }
      });
  }

  async function refreshAfterUninstallChange(
    wsFolder: vscode.WorkspaceFolder,
    changedSkills: boolean,
  ): Promise<void> {
    workspaceProvider.refresh();
    userResourcesProvider.refresh();
    browseProvider.refresh();
    const config = vscode.workspace.getConfiguration(
      "resourceNinja",
      wsFolder.uri,
    );
    if (changedSkills && getConfiguredAutoUpdateInstruction(config)) {
      await updateInstructionFile(wsFolder.uri, context);
    }
  }

  /** Identifies what is at the reinstall target now; undefined when nothing is. */
  async function readInstallStamp(
    candidate: UninstallCandidate,
  ): Promise<string | undefined> {
    let stat: vscode.FileStat;
    try {
      stat = await vscode.workspace.fs.stat(
        vscode.Uri.file(candidate.targetFsPath),
      );
    } catch {
      return undefined;
    }
    let meta = "";
    try {
      meta = Buffer.from(
        await vscode.workspace.fs.readFile(
          vscode.Uri.file(
            getResourceMetadataPath(candidate.fullPath, candidate.kind),
          ),
        ),
      ).toString("utf8");
    } catch {
      // Sidecar metadata is optional.
    }
    return `${stat.ctime}:${stat.mtime}:${meta}`;
  }

  /** The "Reinstall" button of the uninstall notification. */
  async function reinstallRemoved(
    plans: ReinstallPlan[],
    leftovers = new Map<ReinstallPlan, string>(),
  ): Promise<void> {
    const wsFolder = vscode.workspace.workspaceFolders?.[0];
    if (
      !wsFolder ||
      !(await confirmHookInstall(plans.map((plan) => plan.skill)))
    ) {
      return;
    }
    const ja = isJapanese();
    const index = skillIndex ?? (await loadSkillIndex(context));
    const upstream = await createUpstreamOptions();
    const reassigned: Array<{ name: string; reassignedTo: string }> = [];
    for (const plan of plans) {
      const reassignedTo = await findReassignment(
        index,
        plan.meta,
        plan.candidate.kind === "skill" ? plan.skill.name : undefined,
        upstream,
      );
      if (reassignedTo) {
        reassigned.push({ name: plan.candidate.name, reassignedTo });
      }
    }
    if (
      reassigned.length > 0 &&
      !(await confirmReassignedReinstall(reassigned))
    ) {
      return;
    }
    const failedNames: string[] = [];
    const kept: ReinstallPlan[] = [];
    const pluginUris: vscode.Uri[] = [];
    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: ja ? "再インストール中..." : "Reinstalling...",
      },
      async (progress) => {
        for (const plan of plans) {
          progress.report({
            message: plan.candidate.name,
            increment: 100 / plans.length,
          });
          try {
            // 通知を押すまでに入れ直されていたら、そのコピーを上書きしない。
            // 失敗した試行が残したもの（変化なし）は、再試行で上書きする
            const present = await readInstallStamp(plan.candidate);
            if (present !== undefined && present !== leftovers.get(plan)) {
              kept.push(plan);
              continue;
            }
            const result = await installSkill(plan.skill, wsFolder.uri, context, {
              ...plan.options,
              suppressRecoveryPrompt: true,
            });
            if (!installWasClean(result)) {
              throw new Error(`Incomplete install: ${plan.candidate.name}`);
            }
            markRecentlyInstalled(plan.skill);
            if (plan.candidate.kind === "plugin") {
              pluginUris.push(result.destinationUri);
            }
          } catch (error) {
            logger.error(
              `[Resource Ninja] Failed to reinstall ${plan.candidate.name}:`,
              error,
            );
            failedNames.push(plan.candidate.name);
            const left = await readInstallStamp(plan.candidate);
            if (left !== undefined) {
              leftovers.set(plan, left);
            }
          }
        }
      },
    );
    await offerPluginLocationRegistration(pluginUris);
    await refreshAfterUninstallChange(
      wsFolder,
      plans.some((plan) => plan.candidate.kind === "skill"),
    );
    if (kept.length > 0) {
      vscode.window.showWarningMessage(
        ja
          ? `同じ場所に別のコピーがあるため、再インストールしませんでした: ${kept.map((plan) => plan.candidate.name).join(", ")}`
          : `Not reinstalled because a newer copy is already there: ${kept.map((plan) => plan.candidate.name).join(", ")}`,
      );
    }
    if (failedNames.length > 0) {
      // ごみ箱がない環境では完全に削除しているので、復元の案内は出さない
      const recovery = vscode.env.remoteName
        ? ""
        : ja
          ? "元のファイルはごみ箱から復元できます。"
          : " You can restore the original files from the trash.";
      showFailureWithActions(
        ja
          ? `再インストールに失敗しました: ${failedNames.join(", ")}。${recovery}`
          : `Reinstall failed: ${failedNames.join(", ")}.${recovery}`,
        () =>
          reinstallRemoved(
            plans.filter((plan) => failedNames.includes(plan.candidate.name)),
            leftovers,
          ),
      );
      return;
    }
    const reinstalled = plans.filter((plan) => !kept.includes(plan));
    if (reinstalled.length === 0) {
      return;
    }
    vscode.window.showInformationMessage(
      reinstalled.length === 1
        ? ja
          ? `「${reinstalled[0].candidate.name}」を再インストールしました`
          : `Reinstalled "${reinstalled[0].candidate.name}"`
        : ja
          ? `${reinstalled.length} 件を再インストールしました`
          : `Reinstalled ${reinstalled.length} items`,
    );
  }

  async function pickCandidatesToUninstall(
    entries: Array<{ candidate: UninstallCandidate; detail: string }>,
  ): Promise<void> {
    if (entries.length === 0) {
      vscode.window.showInformationMessage(messages.noInstalledSkills());
      return;
    }
    const ja = isJapanese();
    const picked = await vscode.window.showQuickPick(
      entries.map((entry) => ({
        label: entry.candidate.name,
        description: getResourceKindLabel(entry.candidate.kind, ja),
        detail: entry.detail,
        candidate: entry.candidate,
      })),
      {
        canPickMany: true,
        matchOnDescription: true,
        matchOnDetail: true,
        placeHolder: ja
          ? "アンインストールするリソースを選択（複数選択可）"
          : "Select resources to uninstall (multiple selection)",
      },
    );
    if (picked && picked.length > 0) {
      await requestUninstall(picked.map((item) => item.candidate));
    }
  }

  async function pickWorkspaceResourcesToUninstall(): Promise<void> {
    const wsFolder = vscode.workspace.workspaceFolders?.[0];
    if (!wsFolder) {
      vscode.window.showErrorMessage(messages.noWorkspace());
      return;
    }
    const resources = await workspaceProvider.getCurrentResources();
    await pickCandidatesToUninstall(
      resources
        .filter((resource) => resource.isInstalled && !resource.isBuiltIn)
        .map((resource) => ({
          candidate: createWorkspaceCandidate(
            { ...resource, kind: resource.kind || "skill" },
            wsFolder,
          ),
          detail: resource.relativePath,
        })),
    );
  }

  const uninstallMultipleUserCmd = vscode.commands.registerCommand(
    "resourceNinja.uninstallMultipleUserResources",
    async () => {
      const wsFolder = vscode.workspace.workspaceFolders?.[0];
      if (!wsFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }
      const resources = await userResourcesProvider.getCurrentResources();
      await pickCandidatesToUninstall(
        resources.flatMap((resource) => {
          const candidate = createUserCandidate(resource, wsFolder);
          return candidate
            ? [{ candidate, detail: `${resource.scopeLabel} · ${resource.relativePath}` }]
            : [];
        }),
      );
    },
  );

  // Command: Reinstall all skills
  // ローカル Workspace スキルの変更確認（14 日ごと / 手動）と、通知からの明示的な更新
  const WORKSPACE_UPDATE_LAST_SUCCESS_KEY = "resourceNinja.workspaceUpdateLastSuccess";
  const WORKSPACE_UPDATE_LAST_STRUCTURAL_KEY = "resourceNinja.workspaceUpdateLastStructural";
  const workspaceUpdateSkipReasons = new Set([
    "invalid-or-local-baseline", "missing-metadata", "different-source",
    "unsupported-baseline", "remote-extension-host", "unknown-extension-host",
    "network-location", "known-synchronized-location", "shared-location",
    "network-or-unknown-volume", "unknown-volume", "different-volume",
    "linked-or-invalid-directory", "linked-or-special-entry", "pending-recovery",
    "dirty-or-unknown-document", "approval-required-or-invalid-candidate",
    "update-in-progress", "child-conflicts-with-upstream", "unsafe-or-oversize-file",
  ]);
  const isRateLimitError = (error: unknown): boolean =>
    isGitHubResponseError(error) &&
    (error.kind === "rate-limit" || error.rootCauseKind === "rate-limit");
  const workspaceUpdateGuard: DirtyDocumentGuard = async (target) => {
    try {
      for (const document of vscode.workspace.textDocuments) {
        if (
          document.uri.scheme === "file" &&
          document.isDirty &&
          isOpenDocumentWithin(target.fsPath, document.uri.fsPath)
        ) {
          return "dirty";
        }
      }
      return "clean";
    } catch {
      return "unknown";
    }
  };
  let workspaceUpdateAdapter:
    | ReturnType<typeof createWorkspaceSkillUpdateAdapter>
    | undefined;
  // An install must not write over a skill whose interrupted update still has a retained copy.
  setSkillInstallGuard((fsPath) => {
    const folder = vscode.workspace.workspaceFolders?.find(
      (candidate) =>
        candidate.uri.scheme === "file" &&
        isDocumentInsideDirectory(candidate.uri.fsPath, fsPath),
    );
    return folder
      ? hasPendingSkillRecovery({
          workspace: folder.uri,
          target: vscode.Uri.file(fsPath),
          getSkillsRoots: async () => getUserResourceRootUris(folder.uri),
        })
      : Promise.resolve(false);
  });
  context.subscriptions.push({ dispose: () => setSkillInstallGuard(undefined) });
  const getWorkspaceUpdateAdapter = () =>
    (workspaceUpdateAdapter ??= createWorkspaceSkillUpdateAdapter(context, {
      prepare: async (target) =>
        prepareWorkspaceSkillUpdate({
          workspace: target.workspace,
          scope: target.scope,
          target: target.target,
          getSkillsRoots: async () =>
            getUserResourceRootUris(
              target.scope === "user"
                ? vscode.workspace.workspaceFolders?.[0]?.uri
                : target.workspace,
            ),
          token: await getGitHubToken(),
          initialRevision: target.initialRevision
            ? { ...target.initialRevision }
            : undefined,
          sourceId: target.sourceId,
          forceReplace: target.repair === true,
        }),
      apply: applyWorkspaceSkillUpdate,
      discard: discardWorkspaceSkillUpdate,
      getVerifiedDiffs: async (candidate) => {
        const diffs = [];
        for (const file of await listWorkspaceSkillUpdateFiles(candidate)) {
          if (file.large) {
            // Never read into memory: an identical pair is skipped, a differing one is listed without text.
            if (!file.identical) {
              diffs.push({ path: file.path, unavailable: "large" as const });
            }
            continue;
          }
          const local = file.local
            ? await readWorkspaceSkillUpdateFile(candidate, "local", file.path)
            : undefined;
          const staged = file.staged
            ? await readWorkspaceSkillUpdateFile(candidate, "staged", file.path)
            : undefined;
          if (
            local &&
            staged &&
            local.byteLength === staged.byteLength &&
            Buffer.compare(local, staged) === 0
          ) {
            continue;
          }
          diffs.push({ path: file.path, local, staged });
        }
        return diffs;
      },
      guard: workspaceUpdateGuard,
      classifyBlocked: (reason) =>
        reason === "rate-limit"
          ? "rate-limit"
          : workspaceUpdateSkipReasons.has(reason)
            ? "skip"
            : "failure",
      isRateLimit: isRateLimitError,
      isCancelled: () => false,
    }));
  let workspaceUpdatePresentationTail: Promise<void> = Promise.resolve();
  const workspaceUpdateReservedTargets = new Set<string>();
  const presentWorkspaceUpdates = (
    targets: WorkspaceUpdateCheckSummary["targets"],
    mode?: "always" | "single",
  ) => {
    const key = (target: WorkspaceUpdateCheckSummary["targets"][number]) =>
      `${target.workspace.toString()}\0${target.target.toString()}`;
    const unique = targets.filter((target) => {
      const identity = key(target);
      if (workspaceUpdateReservedTargets.has(identity)) {
        return false;
      }
      workspaceUpdateReservedTargets.add(identity);
      return true;
    });
    if (!unique.length) {
      return Promise.resolve(undefined);
    }
    const result = workspaceUpdatePresentationTail.then(async () => {
      try {
        if (mode === "always" && !(await promptForSkillUpdate(unique.length))) {
          return [];
        }
        return await getWorkspaceUpdateAdapter().present(
          unique,
          mode === "always" ? "bulk" : mode === "single" ? "single" : undefined,
        );
      } finally {
        unique.forEach((target) => workspaceUpdateReservedTargets.delete(key(target)));
      }
    });
    workspaceUpdatePresentationTail = result.then(() => undefined, () => undefined);
    return result;
  };
  const sharedStartupRevisionReader = createSharedRevisionJsonReader();
  /**
   * The upstream revision of an install that recorded none. Only an exact source
   * and path match in the index identifies it; a name alone never does.
   */
  const resolveLegacyWorkspaceBaseline = async (
    meta: InstalledSkillScanResult["metas"][number],
    resolver: ReturnType<typeof createRevisionResolver>,
    token: string | undefined,
    signal: AbortSignal | undefined,
    loadIndex: () => Promise<SkillIndex>,
  ): Promise<SourceRevision | undefined> => {
    if (
      !meta.source ||
      typeof meta.remotePath !== "string" ||
      !meta.remotePath
    ) {
      return undefined;
    }
    const index = await loadIndex();
    const sources = getIndexSources(index).filter(
      (entry) => entry.id === meta.source,
    );
    const remotePath = normalizeInstalledRemotePath(meta.remotePath);
    const skills = getIndexResources(index).filter(
      (entry: Skill) =>
        getResourceKind(entry) === "skill" &&
        entry.source === meta.source &&
        normalizeInstalledRemotePath(entry.path) === remotePath,
    );
    if (sources.length !== 1 || skills.length !== 1) {
      return undefined;
    }
    const [source] = sources;
    const [skill] = skills;
    const ownerRepo = source && getGitHubOwnerRepo(source);
    const [owner, repo] = ownerRepo?.split("/") ?? [];
    if (!source || !skill || !remotePath || !owner || !repo) {
      return undefined;
    }
    const branch = await getSourceBranch(source, token, skill.path, true, signal);
    return resolver({
      owner,
      repo,
      branch,
      remotePath,
    });
  };
  const findWorkspaceSkillUpdates = async (
    workspaces: readonly vscode.Uri[],
    signal?: AbortSignal,
    includeMissingBaseline = false,
    shareStartupReads = false,
  ): Promise<WorkspaceUpdateCheckSummary> => {
    const token = await getGitHubToken();
    const resolver = createRevisionResolver(
      token,
      signal,
      undefined,
      shareStartupReads ? sharedStartupRevisionReader : undefined,
    );
    let legacyIndex: Promise<SkillIndex> | undefined;
    let upstreamOptions: Promise<InstalledUpstreamOptions> | undefined;
    return findChangedWorkspaceSkills(workspaces, {
      scan: getInstalledSkillsWithMetaResult,
      resolve: resolver,
      resolveMissingBaseline: (meta) =>
        resolveLegacyWorkspaceBaseline(
          meta,
          resolver,
          token,
          signal,
          () => (legacyIndex ??= loadSkillIndex(context, { readOnly: true })),
        ),
      isRateLimit: isRateLimitError,
      isQuotaLow: () => !!getLowGitHubQuota(),
      isBlockedLocation: isKnownSynchronizedLocation,
      findReassignment: async (meta) =>
        findSkillReassignment(
          await (legacyIndex ??= loadSkillIndex(context, { readOnly: true })),
          meta,
          await (upstreamOptions ??= createUpstreamOptions()),
        ),
      isCancelled: () => signal?.aborted === true,
      log: (message, error) =>
        logger.warn(message, error instanceof Error ? error.name : ""),
    }, includeMissingBaseline);
  };
  const workspaceUpdateSchedule = createWorkspaceUpdateSchedule<WorkspaceUpdateCheckSummary>({
    getLastSuccess: () =>
      context.workspaceState.get<unknown>(WORKSPACE_UPDATE_LAST_SUCCESS_KEY),
    saveLastSuccess: (time) =>
      context.workspaceState.update(WORKSPACE_UPDATE_LAST_SUCCESS_KEY, time),
    getLastStructural: () =>
      context.workspaceState.get<unknown>(WORKSPACE_UPDATE_LAST_STRUCTURAL_KEY),
    saveLastStructural: (time) =>
      context.workspaceState.update(WORKSPACE_UPDATE_LAST_STRUCTURAL_KEY, time),
    now: () => Date.now(),
    check: async (includeMissingBaseline, signal) => {
      const workspaces = (vscode.workspace.workspaceFolders ?? [])
        .filter((folder) => folder.uri.scheme === "file")
        .map((folder) => folder.uri);
      const summary = await findWorkspaceSkillUpdates(
        workspaces,
        signal,
        includeMissingBaseline,
        !includeMissingBaseline,
      );
      if (workspaces.length !== (vscode.workspace.workspaceFolders ?? []).length) {
        summary.complete = false;
      }
      // A depth-limited scan is not a success, but repeating it at every startup cannot fix it.
      return {
        complete: summary.complete && !summary.scanLimited,
        structural: summary.complete && summary.scanLimited,
        value: summary,
      };
    },
  });
  const runWorkspaceSkillUpdateCheck = async (
    interactive: boolean,
  ): Promise<void> => {
    const ja = isJapanese();
    if (!vscode.workspace.workspaceFolders?.length) {
      if (interactive) {
        vscode.window.showErrorMessage(messages.noWorkspace());
      }
      return;
    }
    if (vscode.env.remoteName !== undefined) {
      if (interactive) {
        void vscode.window.showInformationMessage(
          ja
            ? "リモート環境のワークスペーススキルは、この更新の対象外です。"
            : "Workspace skills in remote environments are not supported by this update.",
        );
      }
      return;
    }
    const result = await vscode.window.withProgress(
      {
        location: interactive
          ? vscode.ProgressLocation.Notification
          : vscode.ProgressLocation.Window,
        title: ja ? "スキルの変更を確認中..." : "Checking skill changes...",
        cancellable: interactive,
      },
      async (_progress, token) => {
        const abort = new AbortController();
        token.onCancellationRequested(() => abort.abort());
        return workspaceUpdateSchedule.run(interactive, interactive, abort.signal);
      },
    );
    if (result.status === "not-due" || result.status === "cancelled") {
      return;
    }
    const summary = result.value;
    const notices = describeWorkspaceUpdateCheck(summary, ja);
    if (notices.blocked) {
      logger.info(
        `[Workspace update] ${summary.blockedByLocation.length} changed skill(s) are in a synchronized folder and are not offered for update`,
      );
      void vscode.window.showInformationMessage(notices.blocked);
    }
    if (notices.scanLimited && summary.complete) {
      void vscode.window.showInformationMessage(notices.scanLimited);
    }
    if (summary.targets.length > 0 || (!interactive && summary.blockedByLocation.length > 0)) {
      if (notices.unverifiedWarning) {
        void vscode.window.showWarningMessage(notices.unverifiedWarning);
      }
    }
    if (summary.targets.length > 0) {
      const outcomes = await presentWorkspaceUpdates(summary.targets);
      if (!outcomes) {
        if (interactive) {
          void vscode.window.showInformationMessage(
            ja
              ? "更新の通知がすでに表示されています。先にそちらを操作してください。"
              : "An update notification is already open. Use it first.",
          );
        }
        return;
      }
      if (outcomes.some((outcome) => outcome.status !== "unchanged")) {
        installedProvider.refresh();
        browseProvider.refresh();
      }
      if (
        outcomes.some((outcome) => outcome.status === "updated") &&
        getConfiguredAutoUpdateInstruction(
          vscode.workspace.getConfiguration("resourceNinja"),
        )
      ) {
        const updatedWorkspaces = new Map<string, vscode.Uri>();
        for (const outcome of outcomes) {
          if (outcome.status === "updated") {
            updatedWorkspaces.set(
              outcome.target.workspace.toString(),
              outcome.target.workspace,
            );
          }
        }
        for (const workspace of updatedWorkspaces.values()) {
          try {
            await updateInstructionFile(workspace, context);
          } catch (error) {
            logger.warn(
              "[Workspace update] Instruction output was not regenerated after the update",
              error instanceof Error ? error.name : "",
            );
          }
        }
      }
      return;
    }
    if (!interactive) {
      return;
    }
    const detail = notices.detail;
    if (summary.rateLimited) {
      void vscode.window.showWarningMessage(
        ja
          ? "GitHub のレート制限のため確認を中断しました。時間をおいて再実行してください。"
          : "The check stopped because of the GitHub rate limit. Try again later.",
      );
    } else if (!summary.complete) {
      void vscode.window.showWarningMessage(
        ja
          ? `一部のスキルを確認できませんでした。${detail}`
          : `Some skills could not be checked. ${detail}`,
      );
    } else {
      void vscode.window.showInformationMessage(
        ja
          ? `更新できるスキルはありません。${detail}`
          : `No skill updates are available. ${detail}`,
      );
    }
  };
  const runWorkspaceSkillUpgradeCheck = async (
    workspace: vscode.Uri,
    mode: "prompt" | "always",
  ): Promise<boolean> => {
    if (vscode.env.remoteName !== undefined || workspace.scheme !== "file") {
      return false;
    }
    let summary: WorkspaceUpdateCheckSummary;
    try {
      summary = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Window,
          title: isJapanese()
            ? "拡張機能アップデート後のスキルの変更を確認中..."
            : "Checking skill changes after extension upgrade...",
          cancellable: false,
        },
        () => findWorkspaceSkillUpdates([workspace], undefined, false, true),
      );
    } catch (error) {
      logger.warn(
        "[Workspace update] Upgrade check failed",
        error instanceof Error ? error.name : "",
      );
      void vscode.window.showWarningMessage(
        isJapanese()
          ? "拡張機能アップデート後のスキル確認に失敗しました。手動で再確認してください。"
          : "The skill update check after extension upgrade failed. Retry it manually.",
      );
      return false;
    }
    const ja = isJapanese();
    const notices = describeWorkspaceUpdateCheck(summary, ja);
    if (notices.blocked) {
      void vscode.window.showInformationMessage(notices.blocked);
    }
    if (notices.scanLimited && summary.complete) {
      void vscode.window.showInformationMessage(notices.scanLimited);
    }
    if (summary.targets.length === 0) {
      if (!summary.complete || summary.unverified > 0) {
        void vscode.window.showWarningMessage(
          ja
            ? `アップデートを確認できないスキルがあります。変更なし ${summary.upToDate} 件、確認不能 ${summary.unverified} 件。再確認するには「ワークスペーススキルの更新を確認」を実行してください。`
            : `Some skills could not be checked for updates. ${summary.upToDate} unchanged, ${summary.unverified} not checkable. Run "Check Workspace Skill Updates" to retry.`,
        );
      } else if (!notices.blocked && !notices.scanLimited) {
        void vscode.window.showInformationMessage(
          ja
            ? "拡張機能アップデート後の変更はありません。"
            : "No skill changes were found after the extension upgrade.",
        );
      }
      return summary.complete;
    }
    if (!summary.complete || summary.rateLimited) {
      void vscode.window.showWarningMessage(
        isJapanese()
          ? `skill の変更確認が完了していません。変更候補 ${summary.targets.length} 件は更新しませんでした。時間をおいて手動で再確認してください。`
          : `The skill update check was incomplete. No candidates were updated. Retry the check manually later.`,
      );
      return false;
    }

    if (summary.unverified > 0) {
      void vscode.window.showWarningMessage(
        isJapanese()
          ? `確認できないスキルが ${summary.unverified} 件あります。比較基準のない項目は手動で初回同期できます。`
          : `${summary.unverified} skill(s) could not be checked. Items without a baseline can be synced manually.`,
      );
    }
    const outcomes = await presentWorkspaceUpdates(
      summary.targets,
      mode === "always" ? "always" : undefined,
    );
    if (!outcomes) {
      void vscode.window.showInformationMessage(
        isJapanese()
          ? "更新の通知がすでに表示されています。先にそちらを操作してください。"
          : "An update notification is already open. Use it first.",
      );
      return summary.complete;
    }
    if (outcomes.some((outcome) => outcome.status === "updated")) {
      try {
        await refreshSkillMetadata(workspace);
      } catch (error) {
        logger.warn(
          "[Workspace update] Metadata was not refreshed after the upgrade check",
          error instanceof Error ? error.name : "",
        );
      }
    }
    if (outcomes.some((outcome) => outcome.status !== "unchanged")) {
      installedProvider.refresh();
      browseProvider.refresh();
    }
    if (
      outcomes.some((outcome) => outcome.status === "updated") &&
      getConfiguredAutoUpdateInstruction(
        vscode.workspace.getConfiguration("resourceNinja"),
      )
    ) {
      try {
        await updateInstructionFile(workspace, context);
      } catch (error) {
        logger.warn(
          "[Workspace update] Instruction output was not regenerated after the upgrade check",
          error instanceof Error ? error.name : "",
        );
      }
    }
    return summary.complete;
  };
  const checkWorkspaceSkillUpdatesCmd = vscode.commands.registerCommand(
    "resourceNinja.checkWorkspaceSkillUpdates",
    () =>
      runWorkspaceSkillUpdateCheck(true).catch((error) => {
        logger.warn(
          "[Workspace update] The check failed",
          error instanceof Error ? error.name : "",
        );
        void vscode.window.showErrorMessage(
          isJapanese()
            ? "スキルの更新確認に失敗しました。出力ログを確認してください。"
            : "The skill update check failed. See the output log.",
        );
      }),
  );
  const reinstallAllCmd = vscode.commands.registerCommand(
    "resourceNinja.reinstallAll",
    async (options: ReinstallAllCommandOptions = {}) => {
      const wsFolder = vscode.workspace.workspaceFolders?.[0];
      if (!wsFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      const allInstalledMeta = await getInstalledSkillsWithMeta(wsFolder.uri);
      const installedMeta = allInstalledMeta.filter(
        (meta) => !meta.reinstallDisabled,
      );
      if (installedMeta.length === 0) {
        vscode.window.showInformationMessage(
          allInstalledMeta.length > 0
            ? isJapanese()
              ? "再インストール可能なスキルはありません。無効化された項目はインストールメタデータで確認できます。"
              : "No skills are eligible for reinstall. Check install metadata for disabled entries."
            : messages.noInstalledSkills(),
        );
        return false;
      }

      if (options.onlyChanged === true) {
        await runWorkspaceSkillUpdateCheck(true);
        return false;
      }
      if (!options.skipConfirmation) {
        const forcedLabel = isJapanese() ? "再インストール" : "Reinstall";
        const changedLabel = isJapanese()
          ? "変更分だけ更新"
          : "Update Changed Only";
        const confirm = await vscode.window.showWarningMessage(
          isJapanese()
            ? `${installedMeta.length} 個のスキルを再インストールしますか？`
            : `Reinstall ${installedMeta.length} skills?`,
          {
            modal: true,
            detail: isJapanese()
              ? "「再インストール」はすべて入れ直します。ローカル編集があるものは、上書きするか先に確認します。「変更分だけ更新」は配布元が変わったスキルを確認し、通知から選んだものだけを更新します。"
              : "Reinstall replaces every skill and asks first before overwriting local edits. Update Changed Only checks which skills changed upstream and updates only the ones you choose from the notification.",
          },
          forcedLabel,
          changedLabel,
        );

        if (!confirm) {
          return false;
        }
        if (confirm === changedLabel) {
          await runWorkspaceSkillUpdateCheck(true);
          return false;
        }
      }

      const ja = isJapanese();
      return runBulkReinstall({
        scopeLabel: ja ? "スキル再インストール" : "Skill reinstall",
        progressTitle: ja ? "スキルを再インストール中..." : "Reinstalling skills...",
        items: installedMeta,
        name: (meta) => meta.name,
        kind: () => "skill" as const,
        meta: (meta) => meta,
        findInIndex: (index: SkillIndex, meta: SkillMeta) =>
          findIndexedSkillForInstalledMeta(index, meta),
        installedPath: (meta) => getSkillRemovalPath(meta, wsFolder),
        // No upstream recorded and no index match: nothing to reinstall.
        hasNothingToDo: (meta, index) =>
          !findIndexedSkillForInstalledMeta(index, meta) &&
          isLocalInstalledSkillMeta(meta),
        runOne: (meta, index) => reinstallSkillForBulk(meta, index, wsFolder),
        interactive: options.suppressRecoveryPrompt !== true,
        afterRun: async () => {
          // Instruction ファイルを更新
          const config = vscode.workspace.getConfiguration("resourceNinja");
          if (getConfiguredAutoUpdateInstruction(config)) {
            await updateInstructionFile(wsFolder.uri, context);
          }
          installedProvider.refresh();
          browseProvider.refresh();
        },
        successMessage: options.suppressSuccessMessage
          ? undefined
          : (success, _total, localOnly) => {
              const localNoteJa =
                localOnly > 0
                  ? `。配布元のない ${localOnly} 個はそのまま`
                  : "";
              const localNoteEn =
                localOnly > 0 ? `; ${localOnly} local-only left as is` : "";
              return ja
                ? `${success} 個のスキルを再インストールしました${localNoteJa}`
                : `Reinstalled ${success} skills${localNoteEn}`;
            },
      });
    },
  );

  /**
   * An explicit single reinstall of a workspace or User / Global skill. The current copy
   * stays in place until upstream is downloaded and verified in a staging folder; a swap
   * failure restores it. Anything the staged flow cannot guarantee is reported
   * and leaves the skill untouched, never falling back to delete-and-install.
   */
  const reinstallWorkspaceSkillInPlace = async (
    name: string,
    meta: SkillMeta | undefined,
    wsFolder: vscode.WorkspaceFolder,
    userFolder?: vscode.Uri,
  ): Promise<void> => {
    const skillFile =
      typeof meta?.skillFilePath === "string" ? meta.skillFilePath : "";
    const remotePath =
      typeof meta?.remotePath === "string" ? meta.remotePath : "";
    if (
      !meta ||
      (!skillFile && !userFolder) ||
      !remotePath ||
      !meta.source ||
      meta.source === "local" ||
      meta.source === "unknown" ||
      meta.incomplete === true
    ) {
      void vscode.window.showWarningMessage(
        messages.singleReinstallBaselineUnavailable(name),
      );
      return;
    }
    if (vscode.env.remoteName !== undefined) {
      void vscode.window.showWarningMessage(
        messages.singleReinstallRemote(name),
      );
      return;
    }
    let initialRevision: SourceRevision | undefined;
    if (meta.sourceRevision === undefined || meta.sourceRevision === null) {
      const token = await getGitHubToken();
      try {
        initialRevision = await resolveLegacyWorkspaceBaseline(
          meta,
          createRevisionResolver(token),
          token,
          undefined,
          () => loadSkillIndex(context, { readOnly: true }),
        );
      } catch (error) {
        logger.warn(
          "[Resource Ninja] Could not resolve the upstream revision for a single reinstall",
          error instanceof Error ? error.name : "",
        );
      }
      if (!initialRevision) {
        void vscode.window.showWarningMessage(
          messages.singleReinstallBaselineUnavailable(name),
        );
        return;
      }
    } else if (!parseSourceRevision(meta.sourceRevision)) {
      void vscode.window.showWarningMessage(
        messages.singleReinstallBaselineUnavailable(name),
      );
      return;
    }
    const reassignedTo = await findSkillReassignment(
      await loadSkillIndex(context, { readOnly: true }),
      meta,
      await createUpstreamOptions(),
    );
    const outcomes = await presentWorkspaceUpdates(
      [
        {
          ...(userFolder
            ? {
                workspace: vscode.Uri.file(path.dirname(userFolder.fsPath)),
                target: userFolder,
                scope: "user" as const,
              }
            : {
                workspace: wsFolder.uri,
                target: vscode.Uri.file(path.dirname(skillFile)),
              }),
          label: name,
          repair: true,
          ...(reassignedTo ? { reassignedTo } : {}),
          ...(initialRevision
            ? { initialRevision, sourceId: meta.source }
            : {}),
        },
      ],
      "single",
    );
    if (!outcomes) {
      void vscode.window.showInformationMessage(
        isJapanese()
          ? "更新の通知がすでに表示されています。先にそちらを操作してください。"
          : "An update notification is already open. Use it first.",
      );
      return;
    }
    if (outcomes.some((outcome) => outcome.status === "unchanged")) {
      void vscode.window.showInformationMessage(
        messages.singleReinstallAlreadyCurrent(name),
      );
    }
    if (outcomes.some((outcome) => outcome.status !== "unchanged")) {
      workspaceProvider.refresh();
      userResourcesProvider.refresh();
      browseProvider.refresh();
    }
    if (
      outcomes.some((outcome) => outcome.status === "updated") &&
      getConfiguredAutoUpdateInstruction(
        vscode.workspace.getConfiguration("resourceNinja"),
      )
    ) {
      try {
        await updateInstructionFile(wsFolder.uri, context);
        const config = vscode.workspace.getConfiguration("resourceNinja");
        const globalUri = userFolder
          ? resolveGlobalInstructionFileUri(wsFolder.uri, config)
          : undefined;
        if (globalUri) {
          await updateInstructionFileAtUri(
            wsFolder.uri,
            context,
            globalUri,
            getGlobalInstructionTargetLabel(wsFolder.uri, config),
          );
        }
      } catch (error) {
        logger.warn(
          "[Resource Ninja] Instruction output was not regenerated after a single reinstall",
          error instanceof Error ? error.name : "",
        );
      }
    }
  };

  // Command: Reinstall single remote-installed resource
  const reinstallResource = async (
    item?: SkillTreeItem,
    optionsOrSuppressSuccessMessage?: boolean | ReinstallCommandOptions,
  ): Promise<ReinstallBatchRecord<InstallSkillResult> | undefined> => {
    const {
      suppressSuccessMessage = false,
      suppressRecoveryPrompt = false,
      beforeRemove,
    } = normalizeReinstallCommandOptions(optionsOrSuppressSuccessMessage);
    const explicitSingleReinstall = isExplicitSingleReinstall({
      suppressSuccessMessage,
      suppressRecoveryPrompt,
      beforeRemove,
    });
    if (
      item?.contextValue === "installedRemoteResource" &&
      item.skill &&
      getResourceKind(item.skill) === "reference"
    ) {
      return reinstallBrowseGlobalHomeReference(
        item.skill,
        item.globalHomeReferenceTarget,
      );
    }
    const wsFolder = vscode.workspace.workspaceFolders?.[0];
    if (!wsFolder) {
      vscode.window.showErrorMessage(messages.noWorkspace());
      return undefined;
    }

    const skill = item?.skill as (Skill & Partial<LocalSkill>) | undefined;
    if (!skill?.name) {
      if (!suppressSuccessMessage) {
        vscode.window.showErrorMessage(messages.invalidSkillInfo());
      }
      return undefined;
    }
    if (skill.reinstallDisabled) {
      if (!suppressSuccessMessage) {
        vscode.window.showInformationMessage(
          getReinstallDisabledMessage(
            skill.name,
            skill.reinstallDisabledReason,
          ),
        );
      }
      return undefined;
    }

    const resourceKind = getResourceKind(skill);
    if (explicitSingleReinstall) {
      const decision = decideSingleReinstall(resourceKind, skill.remotePath || skill.path);
      if (decision.mode === "blocked") {
        void vscode.window.showWarningMessage(
          messages.singleReinstallBlockedKind(skill.name, resourceKind),
        );
        return undefined;
      }
    }
    let source = skill.source;
    let remotePath = skill.remotePath || skill.path;
    let relativePath = skill.relativePath || skill.path;
    const normalizedRemotePath = normalizeInstalledRemotePath(remotePath);
    const installedWorkspaceResource = workspaceProvider
      .getWorkspaceSkills()
      .find((resource) => {
        if (resource.kind !== resourceKind || !resource.isInstalled) {
          return false;
        }
        const candidateRemotePath = normalizeInstalledRemotePath(
          resource.remotePath,
        );
        if (
          normalizedRemotePath &&
          candidateRemotePath &&
          normalizedRemotePath === candidateRemotePath
        ) {
          return !source || source === "unknown" || resource.source === source;
        }
        return (
          resource.name === skill.name &&
          (!source || source === "unknown" || resource.source === source)
        );
      });
    if (installedWorkspaceResource?.reinstallDisabled) {
      if (!suppressSuccessMessage) {
        vscode.window.showInformationMessage(
          getReinstallDisabledMessage(
            installedWorkspaceResource.name,
            installedWorkspaceResource.reinstallDisabledReason,
          ),
        );
      }
      return undefined;
    }

    let installedSkillMeta: SkillMeta | undefined;
    if (resourceKind === "skill") {
      const installedMeta = await getInstalledSkillsWithMeta(wsFolder.uri);
      // The row's own folder first, so a copy with the same upstream path
      // cannot redirect the removal to another folder.
      const rowPath = skill.fullPath
        ? normalizeResourceRootIdentity(skill.fullPath)
        : undefined;
      const meta =
        installedMeta.find(
          (m) =>
            !!rowPath &&
            !!m.skillFilePath &&
            normalizeResourceRootIdentity(m.skillFilePath) === rowPath,
        ) ||
        installedMeta.find(
          (m) =>
            !!normalizedRemotePath &&
            normalizeInstalledRemotePath(m.remotePath) ===
              normalizedRemotePath &&
            (!source || source === "unknown" || m.source === source),
        ) ||
        installedMeta.find(
          (m) =>
            m.name === skill.name ||
            (!!skill.relativePath && m.relativePath === skill.relativePath),
        );
      if (!meta && !installedWorkspaceResource) {
        if (!suppressSuccessMessage) {
          vscode.window.showErrorMessage(
            isJapanese()
              ? `${skill.name} のメタデータが見つかりません`
              : `Metadata not found for ${skill.name}`,
          );
        }
        return undefined;
      }
      if (meta?.reinstallDisabled) {
        if (!suppressSuccessMessage) {
          vscode.window.showInformationMessage(
            getReinstallDisabledMessage(
              meta.name,
              meta.reinstallDisabledReason,
            ),
          );
        }
        return undefined;
      }
      if (explicitSingleReinstall) {
        await reinstallWorkspaceSkillInPlace(skill.name, meta, wsFolder);
        return undefined;
      }
      installedSkillMeta = meta;
      if (meta) {
        source = meta.source;
        remotePath = meta.remotePath || remotePath;
        relativePath = meta.skillFilePath || meta.relativePath || relativePath;
      } else if (installedWorkspaceResource) {
        source = installedWorkspaceResource.source || source;
        remotePath = installedWorkspaceResource.remotePath || remotePath;
        relativePath =
          installedWorkspaceResource.fullPath ||
          installedWorkspaceResource.relativePath ||
          relativePath;
      }
    } else if (installedWorkspaceResource) {
      source = installedWorkspaceResource.source || source;
      remotePath = installedWorkspaceResource.remotePath || remotePath;
      relativePath =
        installedWorkspaceResource.fullPath ||
        installedWorkspaceResource.relativePath ||
        relativePath;
    }

    if (!source || source === "local" || !remotePath) {
      if (!suppressSuccessMessage) {
        vscode.window.showWarningMessage(
          isJapanese()
            ? `${skill.name} はリモートインストール元のメタデータがないため再インストールできません`
            : `${skill.name} cannot be reinstalled because remote install metadata is missing`,
        );
      }
      return undefined;
    }

    let index = await loadSkillIndex(context);
    let resources = getIndexResources(index);
    let fullSkill = resources.find(
      (s: Skill) =>
        getResourceKind(s) === resourceKind &&
        s.source === source &&
        s.path === remotePath,
    );
    const upstreamMeta: InstalledUpstreamMeta = {
      name: skill.name,
      source,
      remotePath,
      installedAt: installedSkillMeta?.installedAt,
      sourceRevision: installedSkillMeta?.sourceRevision,
    };
    if (!fullSkill && !suppressRecoveryPrompt) {
      const options = await createUpstreamOptions();
      const { unresolvable } = await classifyMissingResources(
        index,
        [upstreamMeta],
        options,
      );
      if (unresolvable.length > 0) {
        void showUnresolvableResources(index, unresolvable, options);
        return undefined;
      }
    }
    // インデックスに見つからない場合は自動で更新を試みる
    if (!fullSkill) {
      const sourceSummary = getSourceRefreshSummary(index, [source]);
      const decision = await decideIndexRefreshRecovery({
        suppressRecoveryPrompt,
        message: isJapanese()
          ? `${skill.name} がインデックスに見つかりません。${sourceSummary} を更新しますか？`
          : `${skill.name} not found in index. Update ${sourceSummary} now?`,
        refreshLabel: isJapanese() ? "更新する" : "Update",
        declineLabel: isJapanese() ? "キャンセル" : "Cancel",
        showPrompt: (message, ...items) =>
          vscode.window.showWarningMessage(message, ...items),
      });

      if (decision === "skipped") {
        logger.warn(
          `[Resource Ninja] ${skill.name} not found in index; skipped the refresh prompt because a batch caller is waiting`,
        );
      }

      if (decision === "refresh") {
        index = await refreshIndexForRecovery(index, [source], skill.name);
        resources = getIndexResources(index);

        fullSkill = resources.find(
          (s: Skill) =>
            getResourceKind(s) === resourceKind &&
            s.source === source &&
            s.path === remotePath,
        );
      }

      if (!fullSkill) {
        if (!suppressSuccessMessage) {
          vscode.window.showErrorMessage(
            isJapanese()
              ? `${skill.name} がインデックスに見つかりません。ソースリポジトリを確認してください。`
              : `${skill.name} not found in index. Please check source repositories.`,
          );
        }
        return undefined;
      }
    }

    if (!suppressRecoveryPrompt) {
      const reassignedTo = await findReassignment(
        index,
        upstreamMeta,
        resourceKind === "skill" ? fullSkill.name : undefined,
        await createUpstreamOptions(),
      );
      if (
        reassignedTo &&
        !(await confirmReassignedReinstall([
          { name: skill.name, reassignedTo },
        ]))
      ) {
        return undefined;
      }
    }

    const installOptions = {
      suppressRecoveryPrompt,
      previousDescriptions: installedSkillMeta ?? installedWorkspaceResource,
    };
    // A rule or instruction installed for Claude Code / Codex lives outside the
    // Copilot folders; reinstalling it here would delete it and write elsewhere.
    if (resourceKind === "instruction" && relativePath) {
      const removedFsPath = path.isAbsolute(relativePath)
        ? relativePath
        : path.join(wsFolder.uri.fsPath, relativePath);
      const configuredInstructionsRoot = resolveConfiguredUri(
        wsFolder.uri,
        getConfiguredWorkspaceInstructionsDirectory(
          vscode.workspace.getConfiguration("resourceNinja"),
        ),
        DEFAULT_WORKSPACE_INSTRUCTIONS_DIRECTORY,
      );
      const harnessRoot = (["claudeRules", "codexInstructions"] as const)
        .map((scope) =>
          getHarnessInstructionDirectory(scope, wsFolder.uri.fsPath),
        )
        .find((root) => isContainedPath(root, removedFsPath));
      if (
        harnessRoot &&
        !isReinstallDestinationInOriginalRoot(
          harnessRoot,
          configuredInstructionsRoot.fsPath,
        )
      ) {
        if (!suppressSuccessMessage) {
          vscode.window.showWarningMessage(
            messages.reinstallDestinationMismatch(
              skill.name,
              harnessRoot,
              configuredInstructionsRoot.fsPath,
            ),
          );
        }
        return undefined;
      }
    }
    if (
      explicitSingleReinstall &&
      decideSingleReinstall(resourceKind, remotePath).mode === "in-place-file"
    ) {
      const existingFsPath = path.isAbsolute(relativePath)
        ? relativePath
        : path.join(wsFolder.uri.fsPath, relativePath);
      await reinstallSingleFileInPlace({
        name: skill.name,
        existingFsPath,
        skill: fullSkill,
        wsFolder,
        installOptions: { suppressRecoveryPrompt: true },
      });
      return undefined;
    }
    let record: ReinstallBatchRecord<InstallSkillResult> | undefined;
    try {
      // The uninstall below removes the plugin folder and its registration. The
      // destination is taken from the install itself, because a setting that
      // changes while the progress notification is up would make a precomputed
      // one name a folder that was never created.
      let uninstallResult:
        | Awaited<ReturnType<typeof uninstallSkillByPath>>
        | Awaited<ReturnType<typeof uninstallSkill>>
        | undefined;
      const task: ReinstallTask<InstallSkillResult> = {
        name: skill.name,
        resourceKind,
        exclusive:
          resourceKind === "skill" || resourceKind === "plugin"
            ? lockSkillFolderFor(async () =>
                relativePath
                  ? resolveUninstallPathTarget(relativePath, wsFolder.uri)
                      .skillPath
                  : resolveSkillUninstallUri(skill.name, wsFolder.uri),
              )
            : undefined,
        preserve: async () => {
          if (!relativePath) {
            return holdReinstallCopy(context, [
              await resolveSkillUninstallUri(skill.name, wsFolder.uri),
            ], true);
          }
          const target = resolveUninstallPathTarget(relativePath, wsFolder.uri);
          const targets = [target.skillPath];
          if (target.kind !== "skill" && !target.pluginRootFsPath) {
            targets.push(
              vscode.Uri.file(
                getResourceMetadataPath(
                  path.resolve(wsFolder.uri.fsPath, relativePath),
                  target.kind,
                ),
              ),
            );
          }
          // The uninstall also drops hook and plugin registrations.
          const sharedFolder = resourceKind === "skill" || resourceKind === "plugin";
          return holdReinstallCopy(context, targets, sharedFolder, async () => {
            const hookUpdate = uninstallResult?.hookConfigUpdate;
            if (hookUpdate?.changed) {
              await restoreHookConfigFromBackup(hookUpdate);
            }
            if (target.pluginRootFsPath) {
              await offerPluginLocationRegistration([target.skillPath]);
            }
          });
        },
        remove: async () => {
          uninstallResult = relativePath
            ? await uninstallSkillByPath(relativePath, wsFolder.uri)
            : await uninstallSkill(skill.name, wsFolder.uri);
        },
        install: async () => {
          // Prompts would hold the folder lock; Retry is offered after it is released.
          const installResult = await installSkill(
            fullSkill,
            wsFolder.uri,
            context,
            { ...installOptions, suppressRecoveryPrompt: true },
          );
          if (!installWasClean(installResult)) {
            throw new ReinstallAttemptError(
              installResult.transientCause ?? "incomplete",
              `Incomplete install: ${skill.name}`,
            );
          }
          return installResult;
        },
      };
      let result;
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: isJapanese()
            ? `${skill.name} を再インストール中...`
            : `Reinstalling ${skill.name}...`,
        },
        async () => {
          result = await runReinstallTask(task);
        },
      );
      record = {
        task,
        result: result!,
      };
      record = await maybeOfferManualReinstallRetry(
        record,
        suppressSuccessMessage || suppressRecoveryPrompt,
      );

      const config = vscode.workspace.getConfiguration("resourceNinja");
      if (
        record.result.removed &&
        resourceKind === "skill" &&
        getConfiguredAutoUpdateInstruction(config)
      ) {
        await updateInstructionFile(wsFolder.uri, context);
      }
      const hookConfigSummary = formatHookConfigUpdateSummary(
        uninstallResult?.hookConfigUpdate,
      );
      if (hookConfigSummary && !suppressSuccessMessage) {
        vscode.window.showInformationMessage(hookConfigSummary);
      }

      // The uninstall above dropped the registration for the folder it removed,
      // so the destination the install reported goes back through the same path
      // a normal install uses and keeps honouring `registerPluginLocation` and
      // the version guard. A failed install leaves `installResult` unset, and an
      // install that could not download every file must not be registered
      // either, so nothing is put back for a folder with missing content.
      if (
        resourceKind === "plugin" &&
        record.result.success &&
        record.result.value
      ) {
        await offerPluginLocationRegistration([
          record.result.value.destinationUri,
        ]);
      }

      if (record.result.success) {
        markRecentlyInstalled(fullSkill);
      }

      if (!record.result.success) {
        workspaceProvider.refresh();
        browseProvider.refresh();
        if (!suppressSuccessMessage) {
          vscode.window.showErrorMessage(
            isJapanese()
              ? `再インストール失敗 (${record.result.failureKind || "other"})。${getReinstallRecoverySuffix([record])}`
              : `Reinstall failed (${record.result.failureKind || "other"}).${getReinstallRecoverySuffix([record])}`,
          );
        }
        return record;
      }

      // ステータスバーに表示
      statusBarItem.text = `$(sync) ${skill.name} ${
        isJapanese() ? "再インストール完了" : "reinstalled"
      }`;
      statusBarItem.show();
      setTimeout(() => statusBarItem.hide(), 4000);

      if (!suppressSuccessMessage) {
        vscode.window.showInformationMessage(
          isJapanese()
            ? `${skill.name} を再インストールしました`
            : `Reinstalled ${skill.name}`,
        );
      }
      workspaceProvider.refresh();
      browseProvider.refresh();
      return record;
    } catch (error) {
      if (record?.result.success && installWasClean(record.result.value)) {
        logger.warn(
          `[Resource Ninja] Post-reinstall operation failed for ${skill.name}:`,
          error,
        );
        vscode.window.showWarningMessage(
          isJapanese()
            ? `${skill.name} は再インストールされましたが、後続の設定または表示処理は完了しませんでした。出力ログを確認し、必要な処理を再実行してください。`
            : `${skill.name} was reinstalled, but a follow-up configuration or display operation did not complete. Check the output log and retry the affected operation.`,
        );
        return record;
      }
      if (!suppressSuccessMessage) {
        vscode.window.showErrorMessage(
          isJapanese()
            ? `再インストール失敗: ${String(error)}。元のファイルはごみ箱から復元できます。`
            : `Reinstall failed: ${String(error)}. You can restore the original files from the trash.`,
        );
      }
      return undefined;
    }
  };
  const reinstallCmd = vscode.commands.registerCommand(
    "resourceNinja.reinstall",
    reinstallResource,
  );

  // Command: Reinstall remote-installed resources in a workspace resource-kind group
  /** The checked revision is applied per item; the group row is re-resolved before this runs. */
  async function runChangedOnlyUpdate(
    label: string,
    targets: GroupUpdateTarget[],
  ): Promise<void> {
    const ja = isJapanese();
    if (targets.length === 0) {
      vscode.window.showInformationMessage(
        ja ? "このグループに確認できるリソースはありません" : "This group has nothing to check",
      );
      return;
    }
    await runInBulkGate(async () => {
      const wsFolder = vscode.workspace.workspaceFolders?.[0];
      let loaded: Promise<GroupUpdateContext> | undefined;
      const load = () =>
        (loaded ??= (async () => {
          const index = skillIndex ?? (await loadSkillIndex(context));
          const token = await getGitHubToken();
          const resolver = createRevisionResolver(token);
          const listFiles = createUpstreamFileLister();
          return {
            index,
            indexResources: getIndexResources(index),
            findSkill: (meta) =>
              findIndexedSkillForInstalledMeta(index, meta as unknown as SkillMeta),
            resolve: async (target) => {
              if (getLowGitHubQuota()) {
                throw Object.assign(new Error("GitHub quota is low"), {
                  kind: "rate-limit",
                });
              }
              return resolver(target);
            },
            listFiles,
            upstream: await createUpstreamOptions(),
            token,
            backups: {
              pending: path.join(context.globalStorageUri.fsPath, "reinstall-backups"),
              kept: path.join(context.globalStorageUri.fsPath, "update-backups"),
            },
            getSkillsRoots: async () => getUserResourceRootUris(wsFolder?.uri),
            guard: workspaceUpdateGuard,
            workspaceFolders: (vscode.workspace.workspaceFolders ?? [])
              .filter((folder) => folder.uri.scheme === "file")
              .map((folder) => folder.uri),
          } satisfies GroupUpdateContext;
        })());
      const summary = await runGroupUpdate(
        targets.map((target) => createGroupUpdateItem(target, load)),
        groupUpdateUi,
        label,
        ja,
      );
      for (const { name, reason } of [...summary.failed, ...summary.skipped]) {
        logger.info(`[Resource Ninja] Not updated: ${name}: ${reason}`);
      }
      if (summary.updated.length === 0 && summary.latest.length === 0) {
        return;
      }
      workspaceProvider.refresh();
      userResourcesProvider.refresh();
      browseProvider.refresh();
      if (
        summary.updated.length > 0 &&
        wsFolder &&
        getConfiguredAutoUpdateInstruction(
          vscode.workspace.getConfiguration("resourceNinja"),
        )
      ) {
        await updateInstructionFile(wsFolder.uri, context).catch((error) =>
          logger.warn("[Resource Ninja] Instruction output was not regenerated", error),
        );
      }
    });
  }

  const groupUpdateUi: GroupUpdateUi = {
    progress: (title, task) =>
      Promise.resolve(
        vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title,
            cancellable: true,
          },
          (progress, token) =>
            task(
              (message) => progress.report({ message }),
              () => token.isCancellationRequested,
            ),
        ),
      ),
    confirm: async (message, detail, button, keep) =>
      (await vscode.window.showWarningMessage(
        message,
        { modal: true, detail },
        ...(keep ? [keep, button] : [button]),
      )) === button,
    notify: (level, message, report) => {
      if (report) {
        const reportAction = messages.actionReportBug();
        void Promise.resolve(vscode.window.showWarningMessage(message, reportAction))
          .then((choice) =>
            choice === reportAction
              ? previewAndOpenBugReport(
                  buildGroupUpdateReport(report, isJapanese()),
                  isJapanese(),
                )
              : undefined,
          )
          .catch((error: unknown) =>
            logger.warn("[Resource Ninja] Failed to open the bug report:", error),
          );
        return;
      }
      void (level === "warning"
        ? vscode.window.showWarningMessage(message)
        : vscode.window.showInformationMessage(message));
    },
  };

  function toGroupUpdateTarget(
    resource: { name: string; kind: ResourceKind; fullPath?: string },
    rootFsPath: string,
    readOnly: boolean,
  ): GroupUpdateTarget {
    const targets = resource.fullPath
      ? getInstalledResourceTargets(resource.kind, resource.fullPath)
      : undefined;
    return {
      name: resource.name,
      kind: resource.kind,
      fullPath: resource.fullPath,
      rootFsPath,
      readOnly,
      targetUri: targets?.targetUri,
      isDirectory: targets?.isDirectoryTarget,
    };
  }

  const reinstallWorkspaceGroup = async (
    item: SkillTreeItem | undefined,
    mode: "auto" | "all",
  ): Promise<void> => {
      if (
        !item ||
        item.contextValue !== "workspaceResourceType" ||
        !item.resourceKind ||
        !item.rootFsPath
      ) {
        showStaleResourceGroupMessage();
        return;
      }

      const wsFolder = vscode.workspace.workspaceFolders?.find(
        (folder) =>
          normalizeResourceRootIdentity(folder.uri.fsPath) ===
          normalizeResourceRootIdentity(item.rootFsPath!),
      );
      if (!wsFolder) {
        showStaleResourceGroupMessage();
        return;
      }
      const currentGroup = (await workspaceProvider.getChildren()).find(
        (candidate) =>
          candidate.contextValue === "workspaceResourceType" &&
          candidate.resourceKind === item.resourceKind &&
          !!candidate.rootFsPath &&
          normalizeResourceRootIdentity(candidate.rootFsPath) ===
            normalizeResourceRootIdentity(item.rootFsPath!),
      );
      if (!currentGroup) {
        showStaleResourceGroupMessage();
        return;
      }

      const children = await workspaceProvider.getChildren(currentGroup);
      const kindLabel = item.resourceKind
        ? getResourceKindLabel(item.resourceKind, isJapanese())
        : isJapanese()
          ? "リソース"
          : "Resources";
      const comparable = COMPARABLE_UPDATE_KINDS.has(item.resourceKind);
      if (mode === "auto" && comparable) {
        await runChangedOnlyUpdate(
          kindLabel,
          children.flatMap((child) => {
            const resource = child.skill as (Skill & Partial<LocalSkill>) | undefined;
            return resource
              ? [
                  toGroupUpdateTarget(
                    {
                      name: resource.name,
                      kind: item.resourceKind!,
                      fullPath: resource.fullPath,
                    },
                    wsFolder.uri.fsPath,
                    child.contextValue === "builtInResource",
                  ),
                ]
              : [];
          }),
        );
        return;
      }
      const remoteInstalledItems = children.filter(
        (child) =>
          child.contextValue === "installedRemoteSkill" ||
          child.contextValue === "installedRemoteResource",
      );

      if (remoteInstalledItems.length === 0) {
        vscode.window.showInformationMessage(
          isJapanese()
            ? "このグループにリモート由来の再インストール可能なリソースはありません"
            : "This group has no remote-installed resources to reinstall",
        );
        return;
      }

      const confirmLabel = isJapanese() ? "再インストール" : "Reinstall";
      const confirm = await vscode.window.showWarningMessage(
        isJapanese()
          ? `${kindLabel} グループの ${remoteInstalledItems.length} 個のリモートリソースを再インストールしますか？`
          : `Reinstall ${remoteInstalledItems.length} remote-installed resource(s) in ${kindLabel}?`,
        {
          modal: true,
          ...(comparable
            ? {}
            : {
                detail: isJapanese()
                  ? "この種類は変わった分だけの更新に対応していないため、全件を入れ直します。"
                  : "This type cannot be updated selectively, so it reinstalls everything.",
              }),
        },
        confirmLabel,
      );
      if (confirm !== confirmLabel) {
        return;
      }
      let groupInstalledMeta: SkillMeta[] = [];
      const findGroupMeta = (child: SkillTreeItem) => {
        const childSkill = child.skill as
          | (Skill & Partial<LocalSkill>)
          | undefined;
        const remotePath = childSkill?.remotePath || childSkill?.path;
        return groupInstalledMeta.find(
          (meta) =>
            meta.source === childSkill?.source &&
            normalizeInstalledRemotePath(meta.remotePath) ===
              normalizeInstalledRemotePath(remotePath),
        );
      };
      const toUpstreamMeta = (child: SkillTreeItem): InstalledUpstreamMeta => {
        const childSkill = child.skill as
          | (Skill & Partial<LocalSkill>)
          | undefined;
        const remotePath = childSkill?.remotePath || childSkill?.path;
        const installed = findGroupMeta(child);
        return {
          name: childSkill?.name || String(child.label),
          source: childSkill?.source,
          remotePath,
          installedAt: installed?.installedAt,
          sourceRevision: installed?.sourceRevision,
        };
      };
      await runBulkReinstall({
        scopeLabel: kindLabel,
        progressTitle: isJapanese()
          ? `${kindLabel} グループを再インストール中...`
          : `Reinstalling ${kindLabel} group...`,
        items: remoteInstalledItems,
        name: (child) => String(child.skill?.name || child.label),
        kind: (child) =>
          child.skill ? getResourceKind(child.skill) : undefined,
        meta: toUpstreamMeta,
        findInIndex: (index, child) => {
          const meta = toUpstreamMeta(child);
          return getIndexResources(index).find(
            (skill: Skill) =>
              child.skill !== undefined &&
              getResourceKind(skill) === getResourceKind(child.skill) &&
              skill.source === meta.source &&
              skill.path === meta.remotePath,
          );
        },
        installedPath: (child) => {
          const local = child.skill as Partial<LocalSkill> | undefined;
          return (
            local?.fullPath ??
            (local?.relativePath
              ? path.resolve(wsFolder.uri.fsPath, local.relativePath)
              : findGroupMeta(child)?.skillFilePath)
          );
        },
        runOne: async (child) =>
          (await reinstallResource(child, {
            suppressSuccessMessage: true,
            suppressRecoveryPrompt: true,
          })) ??
          createUnstartedReinstallRecord<InstallSkillResult>(
            String(child.skill?.name || child.label),
            "other",
            child.skill?.kind,
          ),
        interactive: true,
        prepare: async () => {
          groupInstalledMeta = await getInstalledSkillsWithMeta(wsFolder.uri);
        },
        afterRun: async () => {
          workspaceProvider.refresh();
          browseProvider.refresh();
        },
        successMessage: (success) =>
          isJapanese()
            ? `${kindLabel} グループの ${success} 個のリソースを再インストールしました`
            : `Reinstalled ${success} resource(s) in ${kindLabel}`,
      });
  };
  const reinstallResourceGroupCmd = vscode.commands.registerCommand(
    "resourceNinja.reinstallResourceGroup",
    (item?: SkillTreeItem) => reinstallWorkspaceGroup(item, "auto"),
  );
  // Right-click on a group row, in both views, with the same wording as Agent Skills Ninja.
  const runGroupMenu = (
    item: SkillTreeItem | UserResourceTreeItem | undefined,
    mode: "auto" | "all",
  ) =>
    item instanceof UserResourceTreeItem
      ? reinstallUserGroup(item, mode)
      : reinstallWorkspaceGroup(item, mode);
  const groupMenuCmds = [
    vscode.commands.registerCommand(
      "resourceNinja.updateChangedResourceGroup",
      (item?: SkillTreeItem | UserResourceTreeItem) => runGroupMenu(item, "auto"),
    ),
    vscode.commands.registerCommand(
      "resourceNinja.reinstallAllResourceGroup",
      (item?: SkillTreeItem | UserResourceTreeItem) => runGroupMenu(item, "all"),
    ),
  ];

  // Command: Uninstall all skills (with warning)
  const uninstallAllCmd = vscode.commands.registerCommand(
    "resourceNinja.uninstallAll",
    () =>
      runInBulkGate(async () => {
      const wsFolder = vscode.workspace.workspaceFolders?.[0];
      if (!wsFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      const installed = await getInstalledSkills(wsFolder.uri);
      if (installed.length === 0) {
        vscode.window.showInformationMessage(messages.noInstalledSkills());
        return;
      }

      const approve = await approveAsShown(
        await Promise.all(
          installed.map((name) => resolveSkillUninstallUri(name, wsFolder.uri)),
        ),
      );

      // 2段階確認
      const confirm1 = await vscode.window.showWarningMessage(
        isJapanese()
          ? `${installed.length} 個のスキルをすべてアンインストールしますか？`
          : `Uninstall all ${installed.length} skills?`,
        { modal: true },
        isJapanese() ? "続ける" : "Continue",
      );

      if (!confirm1) {
        return;
      }

      const confirm2 = await vscode.window.showWarningMessage(
        isJapanese()
          ? `すべてのスキルをごみ箱へ移動します。必要な場合は復元できます。`
          : `Move ALL skills to Trash? They can be restored if needed.`,
        { modal: true },
        isJapanese() ? "すべて移動" : "Move All",
      );

      if (!confirm2) {
        return;
      }

      let success = 0;
      let completed = 0;
      let cancelled = false;
      const failedSkills: string[] = [];
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: isJapanese()
            ? "すべてのスキルをアンインストール中..."
            : "Uninstalling all skills...",
          cancellable: true,
        },
        async (progress, token) => {
          const releaseApprovals = approve(() => token.isCancellationRequested);
          for (const skillName of installed) {
            if (token.isCancellationRequested) {
              cancelled = true;
              break;
            }
            progress.report({
              message: `${skillName} (${completed + 1}/${installed.length})`,
              increment: 100 / installed.length,
            });
            try {
              await uninstallSkill(skillName, wsFolder.uri);
              success++;
            } catch (error) {
              logger.error(`Failed to uninstall ${skillName}:`, error);
              failedSkills.push(skillName);
            }
            completed++;
          }
          releaseApprovals();
        },
      );

      const config = vscode.workspace.getConfiguration("resourceNinja");
      if (success > 0 && getConfiguredAutoUpdateInstruction(config)) {
        await updateInstructionFile(wsFolder.uri, context);
      }

      workspaceProvider.refresh();
      browseProvider.refresh();
      if (failedSkills.length > 0 || cancelled) {
        const total = cancelled ? completed : installed.length;
        vscode.window.showWarningMessage(
          `${getBatchFailureMessage(
            isJapanese() ? "すべてアンインストール" : "Uninstall all",
            success,
            total,
            failedSkills,
          )}${cancelled ? getBatchCancellationSuffix(completed, installed.length) : ""}`,
        );
      } else {
        vscode.window.showInformationMessage(
          isJapanese()
            ? `${success} 個のスキルをアンインストールしました`
            : `Uninstalled ${success} skills`,
        );
      }
      }),
  );

  // Command: Install Curated Set / plugin contents checklist
  const installBundleCmd = vscode.commands.registerCommand(
    "resourceNinja.installBundle",
    async (item?: SkillTreeItem) => {
      const wsFolder = vscode.workspace.workspaceFolders?.[0];
      if (!wsFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      const bundle = item?.bundle;
      if (!bundle) {
        vscode.window.showErrorMessage(
          isJapanese()
            ? "選択インストール情報がありません"
            : "No grouped install information",
        );
        return;
      }
      const isPluginPick = bundle.id.startsWith("plugin:");

      const index = await loadSkillIndex(context);
      const resources = getIndexResources(index);

      // インストール順序を決定（installOrderがあればそれを使用、なければskills配列）
      const installOrder = bundle.installOrder || bundle.skills;
      const bundleResources = installOrder
        .map((skillName) => {
          const skill =
            resources.find(
              (s: Skill) => s.name === skillName && s.source === bundle.source,
            ) ||
            resources.find(
              (s: Skill) => s.path === skillName && s.source === bundle.source,
            );
          return { skillName, skill };
        })
        .filter(
          (entry): entry is { skillName: string; skill: Skill } =>
            !!entry.skill,
        );
      const missingResources = installOrder.filter(
        (skillName) =>
          !bundleResources.some((entry) => entry.skillName === skillName),
      );

      if (bundleResources.length === 0) {
        vscode.window.showErrorMessage(
          isJapanese()
            ? `${bundle.name} にインストール可能なリソースが見つかりません`
            : `No installable resources found in ${bundle.name}`,
        );
        return;
      }

      if (missingResources.length > 0) {
        logger.warn(
          `[Resource Ninja] Install set ${bundle.id} has missing resources:`,
          missingResources,
        );
      }

      const selectableItems = bundleResources.map(({ skill }) => {
        const kind = getResourceKind(skill);
        const description = getResourceKindLabel(kind, isJapanese());
        const detail =
          isJapanese() && skill.description_ja
            ? skill.description_ja
            : skill.description ||
              (isJapanese() ? "説明なし" : "No description");
        return {
          label: `$(${getResourceKindIcon(kind)}) ${skill.name}`,
          description,
          detail:
            kind === "mcp"
              ? isJapanese()
                ? `${detail} / MCP config はコピーのみ、または .vscode/mcp.json へのマージを選べます`
                : `${detail} / MCP config can be copied only or merged into .vscode/mcp.json`
              : detail,
          picked: true,
          skill,
        };
      });

      const pickedItems = await vscode.window.showQuickPick(selectableItems, {
        canPickMany: true,
        placeHolder: isJapanese()
          ? isPluginPick
            ? `${bundle.name} からインストールする中身を選択（すべて選択済み、不要なら解除）`
            : `${bundle.name} からインストールするリソースを選択（すべて選択済み、不要なら解除）`
          : isPluginPick
            ? `Select indexed contents to install from ${bundle.name} (everything is preselected)`
            : `Select resources to install from ${bundle.name} (everything is preselected)`,
        title: isJapanese()
          ? isPluginPick
            ? "プラグイン中身の選択"
            : "バンドル対象の選択"
          : isPluginPick
            ? "Select Plugin Contents"
            : "Select Bundle Resources",
      });

      if (!pickedItems || pickedItems.length === 0) {
        return;
      }

      const installTarget = await pickInstallTarget(
        pickedItems[0].skill,
        pickedItems.map(({ skill: pickedSkill }) => pickedSkill),
      );
      if (!installTarget) {
        return;
      }
      const resolvedItems = await resolveBatchInstallCollisions(
        pickedItems,
        wsFolder.uri,
        installTarget,
      );
      if (!resolvedItems) {
        return;
      }
      const selectedItems = await confirmEditedInstall(
        resolvedItems,
        wsFolder.uri,
        installTarget,
      );
      if (!selectedItems?.length) {
        return;
      }
      if (
        !(await confirmHookInstall(selectedItems.map(({ skill }) => skill)))
      ) {
        return;
      }
      const destinationNotice =
        installTarget.targetScope === "userData" &&
        selectedItems.some(({ skill }) => hasUserDataGlobalHomeAlias(skill))
          ? isJapanese()
            ? "\n一部のリソースはユーザープロファイルではなくグローバルリソースホームに保存されます。"
            : "\nSome resources will be saved in Global Resource Home, not the VS Code User Profile."
          : "";

      if (missingResources.length > 0) {
        vscode.window.showWarningMessage(
          isJapanese()
            ? `${bundle.name}: ${missingResources.length} 個のリソースがインデックス内で見つからなかったためスキップします`
            : `${bundle.name}: ${missingResources.length} resources were not found in the index and will be skipped`,
        );
      }

      const selectedKindCounts = selectedItems.reduce(
        (counts, selectedItem) => {
          const kind = getResourceKind(selectedItem.skill);
          counts.set(kind, (counts.get(kind) || 0) + 1);
          return counts;
        },
        new Map<ResourceKind, number>(),
      );
      const selectedKindSummary = Array.from(selectedKindCounts.entries())
        .map(
          ([kind, count]) =>
            `${getResourceKindLabel(kind, isJapanese())}: ${count}`,
        )
        .join(", ");
      const hasMcpConfig = selectedKindCounts.has("mcp");
      const mcpInstallOptions = hasMcpConfig
        ? await pickMcpInstallMode(selectedKindCounts.get("mcp") || 0)
        : {};
      if (!mcpInstallOptions) {
        return;
      }

      // 確認ダイアログ
      const confirm = await vscode.window.showInformationMessage(
        isJapanese()
          ? isPluginPick
            ? `「${bundle.name}」から選択した ${selectedItems.length} 個の中身をインストールしますか？\n${selectedKindSummary}\nこれはプラグイン本体ではなく、インデックス済み中身の選択 install です。${hasMcpConfig ? "\nMCP config は選択した方法で処理します。" : ""}${destinationNotice}`
            : `バンドル「${bundle.name}」から選択した ${selectedItems.length} 個のリソースをインストールしますか？\n${selectedKindSummary}${hasMcpConfig ? "\nMCP config は選択した方法で処理します。" : ""}${destinationNotice}`
          : isPluginPick
            ? `Install ${selectedItems.length} selected contents from "${bundle.name}"?\n${selectedKindSummary}\nThis installs indexed contents only, not the plugin package itself.${hasMcpConfig ? "\nMCP config files will use the selected activation mode." : ""}${destinationNotice}`
            : `Install ${selectedItems.length} selected resources from bundle "${bundle.name}"?\n${selectedKindSummary}${hasMcpConfig ? "\nMCP config files will use the selected activation mode." : ""}${destinationNotice}`,
        { modal: true },
        isJapanese() ? "インストール" : "Install",
      );

      if (!confirm) {
        return;
      }

      let completed = 0;
      let failed = 0;
      let cancelled = false;
      let quotaStop: { resetAt?: string } | undefined;
      let installedSkills = 0;
      const failedResources: string[] = [];
      const bundleHarnessNotices = new Set<string>();
      const bundleDeferredRules: string[] = [];
      const mcpConfigSummaries: string[] = [];
      const installedPluginUris: vscode.Uri[] = [];

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: isJapanese()
            ? isPluginPick
              ? `${bundle.name} の中身をインストール中...`
              : `${bundle.name} をインストール中...`
            : isPluginPick
              ? `Installing selected contents from ${bundle.name}...`
              : `Installing ${bundle.name}...`,
          cancellable: true,
        },
        async (progress, token) => {
          for (const selectedItem of selectedItems) {
            if (token.isCancellationRequested) {
              cancelled = true;
              break;
            }
            quotaStop = getLowGitHubQuota();
            if (quotaStop) {
              cancelled = true;
              break;
            }
            const skill = selectedItem.skill;
            progress.report({
              message: `${skill.name} (${completed + 1}/${selectedItems.length})`,
              increment: 100 / selectedItems.length,
            });

            try {
              const installResult = await installSkill(
                skill,
                wsFolder.uri,
                context,
                {
                  ...installTarget,
                  ...mcpInstallOptions,
                  suppressRecoveryPrompt: true,
                },
              );
              if (!installWasClean(installResult)) {
                throw new Error(`Incomplete install: ${skill.name}`);
              }
              const mcpConfigSummary = formatMcpConfigUpdateSummary(
                installResult.mcpConfigUpdate,
              );
              if (mcpConfigSummary) {
                mcpConfigSummaries.push(`${skill.name}: ${mcpConfigSummary}`);
              }
              markRecentlyInstalled(skill);
              const bundleHarnessNotice = formatHarnessLinkNotice(
                installResult.harnessLink,
              );
              if (bundleHarnessNotice) {
                bundleHarnessNotices.add(bundleHarnessNotice);
              }
              if (getResourceKind(skill) === "skill") {
                installedSkills++;
              }
              if (getResourceKind(skill) === "plugin") {
                installedPluginUris.push(installResult.destinationUri);
              }
            } catch (error) {
              logger.error(`Failed to install ${skill.name}:`, error);
              failed++;
              failedResources.push(skill.name);
              if (error instanceof HarnessInstructionDeferredError) {
                bundleDeferredRules.push(
                  `${skill.name} (${describeHarnessDeferral(error)})`,
                );
              }
            }
            completed++;
          }
        },
      );

      if (bundleDeferredRules.length > 0) {
        vscode.window.showWarningMessage(
          messages.harnessRuleDeferred(
            bundleDeferredRules.slice(0, 3).join(", "),
            isJapanese()
              ? "applyTo を変換できない"
              : "applyTo cannot be converted",
          ),
        );
      }
      for (const notice of bundleHarnessNotices) {
        vscode.window.showWarningMessage(notice);
      }

      // 結果を表示
      if (failed > 0) {
        const updateSource = isJapanese()
          ? "このソースのインデックスを更新"
          : "Update This Source Index";
        const failedSummary = failedResources.slice(0, 3).join(", ");
        const stopSuffix = quotaStop
          ? getBatchRateLimitSuffix(completed, selectedItems.length)
          : cancelled
            ? getBatchCancellationSuffix(completed, selectedItems.length)
            : "";
        const choice = await vscode.window.showWarningMessage(
          isJapanese()
            ? `${bundle.name}: ${completed - failed}/${
                completed
              } 個インストール完了（${failed} 個失敗: ${failedSummary}${
                failedResources.length > 3 ? "..." : ""
              }）${stopSuffix}。原因は出力ログで確認してください。`
            : `${bundle.name}: ${completed - failed}/${
                completed
              } installed (${failed} failed: ${failedSummary}${
                failedResources.length > 3 ? "..." : ""
              })${stopSuffix}. Check the output log for the cause.`,
          updateSource,
        );
        if (choice === updateSource) {
          await vscode.window.withProgress(
            {
              location: vscode.ProgressLocation.Notification,
              title: isJapanese()
                ? `${bundle.name} のソースインデックスを更新中...`
                : `Updating source index for ${bundle.name}...`,
              cancellable: false,
            },
            async (progress) => {
              const currentIndex = await loadSkillIndex(context);
              const refreshedIndex = await updateIndexFromSingleSource(
                context,
                currentIndex,
                bundle.source,
                progress,
                { forceScan: true },
              );
              await forgetRecoveredSourceFailures(currentIndex, refreshedIndex);
            },
          );
          browseProvider.refresh();
        }
      } else if (cancelled) {
        vscode.window.showWarningMessage(
          `${bundle.name}: ${completed}/${completed} ${
            isJapanese() ? "件インストール完了" : "installed"
          }${
            quotaStop
              ? getBatchRateLimitSuffix(completed, selectedItems.length)
              : getBatchCancellationSuffix(completed, selectedItems.length)
          }`,
        );
      } else {
        const skippedSummary = missingResources.length
          ? isJapanese()
            ? `、${missingResources.length} 個スキップ`
            : `, ${missingResources.length} skipped`
          : "";
        vscode.window.showInformationMessage(
          isJapanese()
            ? isPluginPick
              ? `${bundle.name} の中身インストール完了（${selectedItems.length} 個のリソース${skippedSummary}）`
              : `${bundle.name} のインストール完了（${selectedItems.length} 個のリソース${skippedSummary}）`
            : isPluginPick
              ? `${bundle.name} contents installed (${selectedItems.length} resources${skippedSummary})`
              : `${bundle.name} installed (${selectedItems.length} resources${skippedSummary})`,
        );
      }

      if (mcpConfigSummaries.length > 0) {
        vscode.window.showInformationMessage(mcpConfigSummaries.join("\n"));
      }

      // One prompt for the whole batch instead of one per installed plugin.
      try {
        await offerPluginLocationRegistration(installedPluginUris);
      } catch (error) {
        logger.warn(
          `[Resource Ninja] Batch plugin registration failed:`,
          error,
        );
        vscode.window.showWarningMessage(
          isJapanese()
            ? "リソースのインストールは完了しましたが、プラグインの登録は完了しませんでした。出力ログを確認し、登録を再実行してください。"
            : "Resources were installed, but plugin registration did not complete. Check the output log and retry registration.",
        );
      }

      // Instruction ファイルを更新
      const config = vscode.workspace.getConfiguration("resourceNinja");
      if (
        installedSkills > 0 &&
        canInstructionSyncForTarget(installTarget) &&
        getConfiguredAutoUpdateInstruction(config)
      ) {
        await updateInstructionFile(wsFolder.uri, context);
      }

      workspaceProvider.refresh();
      browseProvider.refresh();
    },
  );

  // Commands: install several resources at once (Browse multi-select / title list / source row)
  const installSelectedResourcesCmd = vscode.commands.registerCommand(
    "resourceNinja.installSelectedResources",
    // 複数選択のツリーでは、メニューコマンドの第 2 引数に選択の配列が渡る。選択として読む
    async (clicked?: SkillTreeItem, selection?: readonly SkillTreeItem[]) => {
      const selected =
        Array.isArray(selection) && selection.length > 0
          ? selection
          : browseTreeView.selection.length > 0
            ? browseTreeView.selection
            : clicked
              ? [clicked]
              : [];
      const skills = selected
        .filter(
          (entry): entry is SkillTreeItem & { skill: Skill } =>
            entry instanceof SkillTreeItem &&
            !!entry.skill &&
            entry.contextValue === "skill",
        )
        .map((entry) => entry.skill);
      if (skills.length === 0) {
        vscode.window.showInformationMessage(
          isJapanese()
            ? "インストールできるリソースが選択されていません"
            : "No installable resources are selected",
        );
        return;
      }
      await installResourceBatch(
        skills,
        isJapanese() ? "選択したリソース" : "Selected resources",
      );
    },
  );

  const getBrowseCandidates = async (): Promise<Skill[]> => {
    const index = skillIndex ?? (await loadSkillIndex(context));
    const { filter, sort } = getSkillViewOptions("browse");
    return sortSkills(
      filterSkillsByInvocation(getIndexResources(index), filter),
      sort,
    );
  };

  const installMultipleCmd = vscode.commands.registerCommand(
    "resourceNinja.installMultiple",
    async () => {
      const picked = await pickResourcesToInstall(
        await getBrowseCandidates(),
        isJapanese() ? "複数のリソースをインストール" : "Install Multiple Resources",
      );
      if (picked) {
        await installResourceBatch(
          picked,
          isJapanese() ? "選択したリソース" : "Selected resources",
        );
      }
    },
  );

  const installSourceResourcesCmd = vscode.commands.registerCommand(
    "resourceNinja.installSourceResources",
    async (item?: SkillTreeItem) => {
      const source = item?.source;
      if (!source) {
        vscode.window.showErrorMessage(
          isJapanese() ? "ソースが選択されていません" : "No source is selected",
        );
        return;
      }
      const kind = item?.resourceKind;
      const candidates = (await getBrowseCandidates()).filter(
        (skill) =>
          skill.source === source.id && (!kind || getResourceKind(skill) === kind),
      );
      const picked = await pickResourcesToInstall(candidates, source.name);
      if (picked) {
        await installResourceBatch(picked, source.name);
      }
    },
  );

  const installPluginResourcesCmd = vscode.commands.registerCommand(
    "resourceNinja.installPluginResources",
    async (item?: SkillTreeItem) => {
      if (!item?.bundle) {
        vscode.window.showErrorMessage(
          isJapanese()
            ? "プラグイン中身のグループ情報がありません"
            : "No grouped plugin contents information",
        );
        return;
      }
      await vscode.commands.executeCommand("resourceNinja.installBundle", item);
    },
  );

  // Command: Uninstall multiple resources (QuickPick)
  const uninstallMultipleCmd = vscode.commands.registerCommand(
    "resourceNinja.uninstallMultiple",
    pickWorkspaceResourcesToUninstall,
  );

  // Command: Reinstall multiple skills (QuickPick)
  const reinstallMultipleCmd = vscode.commands.registerCommand(
    "resourceNinja.reinstallMultiple",
    async () => {
      const wsFolder = vscode.workspace.workspaceFolders?.[0];
      if (!wsFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      const allInstalledMeta = await getInstalledSkillsWithMeta(wsFolder.uri);
      const installedMeta = allInstalledMeta.filter(
        (meta) => !meta.reinstallDisabled,
      );
      if (installedMeta.length === 0) {
        vscode.window.showInformationMessage(
          allInstalledMeta.length > 0
            ? isJapanese()
              ? "再インストール可能なスキルはありません。無効化された項目はインストールメタデータで確認できます。"
              : "No skills are eligible for reinstall. Check install metadata for disabled entries."
            : messages.noInstalledSkills(),
        );
        return;
      }

      const index = await loadSkillIndex(context);
      // A skill with no upstream cannot be reinstalled, so it is not offered.
      const reinstallableMeta = installedMeta.filter(
        (meta) =>
          !isLocalInstalledSkillMeta(meta) ||
          findIndexedSkillForInstalledMeta(index, meta),
      );
      if (reinstallableMeta.length === 0) {
        vscode.window.showInformationMessage(
          isJapanese()
            ? "再インストール可能なスキルはありません。配布元のないローカルスキルは対象外です。"
            : "No skills are eligible for reinstall. Local-only skills have no upstream.",
        );
        return;
      }

      const selected = await vscode.window.showQuickPick(
        reinstallableMeta.map((meta) => ({
          label: meta.incomplete ? `$(warning) ${meta.name}` : meta.name,
          description: meta.incomplete
            ? `${meta.source} · ${isJapanese() ? "不完全" : "Incomplete"}`
            : meta.source,
          picked: false,
          meta,
        })),
        {
          canPickMany: true,
          placeHolder: isJapanese()
            ? "再インストールするスキルを選択（複数選択可）"
            : "Select skills to reinstall (multiple selection)",
        },
      );

      if (!selected || selected.length === 0) {
        return;
      }
      await runBulkReinstall({
        scopeLabel: isJapanese() ? "スキル再インストール" : "Skill reinstall",
        progressTitle: isJapanese()
          ? "スキルを再インストール中..."
          : "Reinstalling skills...",
        items: selected.map((item) => item.meta),
        name: (meta) => meta.name,
        kind: () => "skill" as const,
        meta: (meta) => meta,
        findInIndex: (index: SkillIndex, meta: SkillMeta) =>
          findIndexedSkillForInstalledMeta(index, meta),
        installedPath: (meta) => getSkillRemovalPath(meta, wsFolder),
        runOne: (meta, index) => reinstallSkillForBulk(meta, index, wsFolder),
        interactive: true,
        afterRun: async () => {
          const config = vscode.workspace.getConfiguration("resourceNinja");
          if (getConfiguredAutoUpdateInstruction(config)) {
            await updateInstructionFile(wsFolder.uri, context);
          }
          workspaceProvider.refresh();
          browseProvider.refresh();
        },
        successMessage: (success) =>
          isJapanese()
            ? `${success} 個のスキルを再インストールしました`
            : `Reinstalled ${success} skills`,
      });
    },
  );

  // Command: Show installed skills
  const showInstalledCmd = vscode.commands.registerCommand(
    "resourceNinja.showInstalled",
    async () => {
      const wsFolder = vscode.workspace.workspaceFolders?.[0];
      if (!wsFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      const installed = await getInstalledSkills(wsFolder.uri);
      if (installed.length === 0) {
        vscode.window.showInformationMessage(messages.noInstalledSkills());
        return;
      }

      const selected = await vscode.window.showQuickPick<vscode.QuickPickItem>(
        installed.map((name: string) => ({
          label: name,
          description: `$(folder) ${messages.installedFolder()}`,
        })),
        {
          placeHolder: messages.installedSkillsPlaceholder(),
          canPickMany: false,
        },
      );

      if (selected) {
        const config = vscode.workspace.getConfiguration(
          "resourceNinja",
          wsFolder.uri,
        );
        const skillsDir = getConfiguredSkillsDirectory(config);
        const skillPath = vscode.Uri.joinPath(
          wsFolder.uri,
          skillsDir,
          selected.label,
          "SKILL.md",
        );

        try {
          await vscode.window.showTextDocument(skillPath);
        } catch {
          vscode.window.showWarningMessage(
            messages.skillNotFound(selected.label),
          );
        }
      }
    },
  );

  // Command: Update index
  const updateIndexCmd = vscode.commands.registerCommand(
    "resourceNinja.updateIndex",
    async () => {
      if (!skillIndex) {
        skillIndex = await loadSkillIndex(context);
      }

      const oldResources = getIndexResources(skillIndex).map(
        ({ source, kind, path, name }) => ({ source, kind, path, name }),
      );
      const oldCount = oldResources.length;
      const withChanges = (message: string): string => {
        const changes = formatIndexedResourceChanges(
          getIndexedResourceChanges(
            oldResources,
            getIndexResources(skillIndex),
          ),
          isJapanese() ? "ja" : "en",
        );
        return changes ? `${message} ${changes}` : message;
      };
      // 失敗ではないが更新されなかったソースは名前を示す
      const withUnchanged = (
        message: string,
        unchanged: readonly Source[] | undefined,
      ): string => {
        if (!unchanged?.length) {
          return message;
        }
        const names = unchanged.map(getSourceUpdateDisplayName).join(", ");
        return isJapanese()
          ? `${message} 更新していないソース（0 件の結果か未対応の走査方式）: ${names}`
          : `${message} Not updated (empty result or unsupported scanner): ${names}`;
      };
      const totalSources = skillIndex.sources.length;
      const initialSourceIds = skillIndex.sources.map((source) => source.id);
      const retryAfterAuthRecovery = createOneShotGitHubAuthRetry();
      const runUpdateAll = async (
        sourceIds?: readonly string[],
      ): Promise<
        Awaited<ReturnType<typeof updateIndexFromSourcesWithResult>> | undefined
      > =>
        vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: messages.updatingIndex(),
            cancellable: true,
          },
          async (progress, token) =>
            runExclusiveSourceUpdate(() =>
              updateIndexFromSourcesWithResult(context, skillIndex!, progress, {
                forceScan: true,
                sourceIds,
                isCancelled: () => token.isCancellationRequested,
              }),
            ),
        );

      try {
        const updateResult = await runUpdateAll();
        if (!updateResult) {
          // The user asked for this one, so a guard rejection cannot be silent.
          await vscode.window.showInformationMessage(
            formatSourceUpdateBusyNotice(),
          );
          return undefined;
        }
        const indexBeforeManualUpdate = skillIndex;
        skillIndex = updateResult.index;
        // Show the new list right away instead of after the result notification is closed.
        browseProvider.refresh();
        if (indexBeforeManualUpdate) {
          await forgetRecoveredSourceFailures(
            indexBeforeManualUpdate,
            skillIndex,
          );
        }
        const newCount = getIndexResources(skillIndex).length;
        const diff = newCount - oldCount;
        const diffText = diff > 0 ? `+${diff}` : diff === 0 ? "±0" : `${diff}`;
        for (const source of updateResult.succeeded) {
          logger.info(
            `[Source Index] [OK] ${getSourceUpdateDisplayName(source)}`,
          );
        }
        for (const source of updateResult.skipped) {
          logger.info(
            `[Source Index] [SKIPPED] ${getSourceUpdateDisplayName(source)}`,
          );
        }

        const record = await recordSourceUpdateOutcome(updateResult);
        if (updateResult.cancelled) {
          void vscode.window.showInformationMessage(
            withChanges(
              isJapanese()
                ? `インデックスの更新を中止しました（更新 ${updateResult.succeeded.length} 件、未更新 ${updateResult.skipped.length} 件）`
                : `Index update cancelled (${updateResult.succeeded.length} updated, ${updateResult.skipped.length} not updated)`,
            ),
          );
        } else if (updateResult.failures.length === 0) {
          void vscode.window.showInformationMessage(
            withUnchanged(
              withChanges(messages.indexUpdated(oldCount, newCount, diffText)),
              updateResult.unchanged,
            ),
          );
        } else {
          // SSO-deferred owners get their own notice; the rest is reported here.
          const rest = await showSsoRateLimitNotices(updateResult, record);
          if (rest.failures.length === 0) {
            browseProvider.refresh();
            return updateResult;
          }
          const firstFailure = rest.failures[0];
          const detailAction = messages.actionShowDetails();
          const authAction = messages.actionConfigureGitHubAuth();
          const actions = shouldOfferGitHubAuth(firstFailure.error)
            ? [detailAction, authAction]
            : [detailAction];
          const resumeAt = earliestResumeAt(record, [
            ...rest.failures.map((failure) => failure.entry.id),
            ...rest.skipped.map((source) => source.id),
          ]);
          const extraLines = resumeAt
            ? [
                formatRateLimitResumeNotice(resumeAt),
                await formatUnauthenticatedRateLimitHint(),
              ].filter(Boolean)
            : [];
          const action = await vscode.window.showWarningMessage(
            withUnchanged(
              withChanges(
                [
                  messages.staleSourceIndexPartialFailed(
                    updateResult.succeeded.length,
                    rest.failures.length,
                    totalSources,
                    rest.failures
                      .slice(0, 3)
                      .map((failure) =>
                        getSourceUpdateDisplayName(failure.entry),
                      )
                      .join(", "),
                    formatSourceUpdateFailureReason(firstFailure.error),
                    rest.skipped.length,
                  ),
                  ...extraLines,
                ].join(" "),
              ),
              updateResult.unchanged,
            ),
            ...actions,
          );
          if (action === detailAction) {
            logger.show(true);
          } else if (action === authAction) {
            const outcome = await showAuthHelp(firstFailure.error);
            const failedSourceIds = updateResult.failures.map(
              (failure) => failure.entry.id,
            );
            await retryAfterAuthRecovery(outcome, async () => {
              const retryResult = await runUpdateAll(failedSourceIds);
              if (!retryResult) {
                await vscode.window.showInformationMessage(
                  formatSourceUpdateBusyNotice(),
                );
                return;
              }
              skillIndex = retryResult.index;
              browseProvider.refresh();
              await recordSourceUpdateOutcome(retryResult);
              if (retryResult.cancelled) {
                return;
              }
              if (retryResult.failures.length === 0) {
                const retryCount = getIndexResources(skillIndex).length;
                const retryDiff = retryCount - oldCount;
                await vscode.window.showInformationMessage(
                  withChanges(
                    messages.indexUpdated(
                      oldCount,
                      retryCount,
                      retryDiff > 0
                        ? `+${retryDiff}`
                        : retryDiff === 0
                          ? "±0"
                          : `${retryDiff}`,
                    ),
                  ),
                );
              } else {
                await vscode.window.showWarningMessage(
                  withChanges(
                    messages.updateFailed(
                      formatSourceUpdateFailureReason(
                        retryResult.failures[0].error,
                      ),
                    ),
                  ),
                );
              }
            });
          }
        }
        browseProvider.refresh();
        return updateResult;
      } catch (error: unknown) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        if (shouldOfferGitHubAuth(error)) {
          const outcome = await showAuthHelp(error);
          await retryAfterAuthRecovery(outcome, async () => {
            const retryResult = await runUpdateAll(initialSourceIds);
            if (!retryResult) {
              await vscode.window.showInformationMessage(
                formatSourceUpdateBusyNotice(),
              );
              return;
            }
            skillIndex = retryResult.index;
            browseProvider.refresh();
            await recordSourceUpdateOutcome(retryResult);
            if (retryResult.cancelled) {
              return;
            }
            if (retryResult.failures.length === 0) {
              const retryCount = getIndexResources(skillIndex).length;
              const retryDiff = retryCount - oldCount;
              await vscode.window.showInformationMessage(
                withChanges(
                  messages.indexUpdated(
                    oldCount,
                    retryCount,
                    retryDiff > 0
                      ? `+${retryDiff}`
                      : retryDiff === 0
                        ? "±0"
                        : `${retryDiff}`,
                  ),
                ),
              );
            } else {
              await vscode.window.showWarningMessage(
                withChanges(
                  messages.updateFailed(
                    formatSourceUpdateFailureReason(
                      retryResult.failures[0].error,
                    ),
                  ),
                ),
              );
            }
          });
        } else {
          showFailureWithActions(messages.updateFailed(errorMessage), () =>
            vscode.commands.executeCommand("resourceNinja.updateIndex"),
          );
        }
        return undefined;
      }
    },
  );

  // Command: Update single source
  const updateSourceIndexCmd = vscode.commands.registerCommand(
    "resourceNinja.updateSourceIndex",
    async (item?: SkillTreeItem) => {
      const isSourceItem =
        item?.contextValue === "source" ||
        item?.contextValue === "remoteKindSource";
      if (!isSourceItem) {
        vscode.window.showErrorMessage(messages.updateSourceSelectRequired());
        return;
      }

      const sourceId = item.source?.id;
      if (!sourceId) {
        vscode.window.showErrorMessage(messages.sourceIdNotFound());
        return;
      }

      if (!skillIndex) {
        skillIndex = await loadSkillIndex(context);
      }

      const indexedSource = getIndexSources(skillIndex).find(
        (source) => source.id === sourceId,
      );
      if (indexedSource && hasForeignScanner(indexedSource)) {
        vscode.window.showInformationMessage(
          formatUnsupportedSourceNotice(
            getSourceUpdateDisplayName(indexedSource),
          ),
        );
        return;
      }

      const oldResources = getIndexResources(skillIndex)
        .filter((resource) => resource.source === sourceId)
        .map(({ source, kind, path, name }) => ({ source, kind, path, name }));
      const oldCount = oldResources.length;
      const retryAfterAuthRecovery = createOneShotGitHubAuthRetry();

      const runSourceIndexUpdate = async (
        allowEmptyResult: boolean,
      ): Promise<void> => {
        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: messages.updatingSource(item.source?.name || sourceId),
            cancellable: true,
          },
          async (progress, token) => {
            const indexBefore = skillIndex!;
            skillIndex = await updateIndexFromSingleSource(
              context,
              indexBefore,
              sourceId,
              progress,
              {
                forceScan: true,
                allowEmptyResult,
                isCancelled: () => token.isCancellationRequested,
              },
            );
            await forgetRecoveredSourceFailures(indexBefore, skillIndex);
            await recordSourceUpdateOutcome({
              succeeded: indexedSource ? [indexedSource] : [],
              failures: [],
              skipped: [],
            });
          },
        );
        const newResources = getIndexResources(skillIndex).filter(
          (resource) => resource.source === sourceId,
        );
        const newCount = newResources.length;
        const diff = newCount - oldCount;
        const diffText = diff > 0 ? `+${diff}` : diff === 0 ? "±0" : `${diff}`;
        const changes = formatIndexedResourceChanges(
          getIndexedResourceChanges(oldResources, newResources),
          isJapanese() ? "ja" : "en",
        );
        vscode.window.showInformationMessage(
          `${messages.sourceIndexUpdated(
            item.source?.name || sourceId,
            oldCount,
            newCount,
            diffText,
          )}${changes ? ` ${changes}` : ""}`,
        );
        browseProvider.refresh();
      };

      try {
        await runSourceIndexUpdate(false);
      } catch (error: unknown) {
        if (error instanceof vscode.CancellationError) {
          return;
        }
        if (isEmptySourceScanError(error)) {
          const applyAction = isJapanese()
            ? "空の結果を反映"
            : "Apply Empty Result";
          const choice = await vscode.window.showWarningMessage(
            isJapanese()
              ? `${item.source?.name || sourceId} のスキャンでリソースが 0 件でした。既存のインデックス（${oldCount} 件）を保持しています。`
              : `Scanning ${item.source?.name || sourceId} returned no resources. The existing index (${oldCount}) was kept.`,
            applyAction,
          );
          if (choice === applyAction) {
            try {
              await runSourceIndexUpdate(true);
            } catch (retryError: unknown) {
              if (shouldOfferGitHubAuth(retryError)) {
                const outcome = await showAuthHelp(retryError);
                await retryAfterAuthRecovery(outcome, async () => {
                  try {
                    await runSourceIndexUpdate(true);
                  } catch (recoveryRetryError: unknown) {
                    await vscode.window.showErrorMessage(
                      messages.updateFailed(
                        recoveryRetryError instanceof Error
                          ? recoveryRetryError.message
                          : String(recoveryRetryError),
                      ),
                    );
                  }
                });
              } else {
                vscode.window.showErrorMessage(
                  messages.updateFailed(
                    retryError instanceof Error
                      ? retryError.message
                      : String(retryError),
                  ),
                );
              }
            }
          }
          return;
        }

        const errorMessage =
          error instanceof Error ? error.message : String(error);
        logger.warn(
          formatGitHubFailureLogLine(sourceId, error),
          ...(isGitHubResponseError(error) ? [] : [error]),
        );
        if (isGitHubSsoRateLimit(error)) {
          void showSsoRateLimitNotice(
            error,
            item.source ?? { name: sourceId, url: "" },
            undefined,
            () =>
              vscode.commands.executeCommand(
                "resourceNinja.updateSourceIndex",
                item,
              ),
          );
        } else if (shouldOfferGitHubAuth(error)) {
          const outcome = await showAuthHelp(error);
          await retryAfterAuthRecovery(outcome, async () => {
            try {
              await runSourceIndexUpdate(false);
            } catch (retryError: unknown) {
              await vscode.window.showErrorMessage(
                messages.updateFailed(
                  retryError instanceof Error
                    ? retryError.message
                    : String(retryError),
                ),
              );
            }
          });
        } else {
          showFailureWithActions(messages.updateFailed(errorMessage), () =>
            vscode.commands.executeCommand(
              "resourceNinja.updateSourceIndex",
              item,
            ),
          );
        }
      }
    },
  );

  // Command: Add source
  const addSourceCmd = vscode.commands.registerCommand(
    "resourceNinja.addSource",
    async (urlArg?: string | unknown) => {
      const normalizeRepoUrl = (value: string): string | undefined => {
        const trimmed = value.trim();
        if (!trimmed) return undefined;

        if (trimmed.startsWith("http")) {
          const match = trimmed.match(
            /^(https:\/\/github\.com\/[^/]+\/[^/]+)(?:\/(?:tree|blob)\/.*)?\/?$/i,
          );
          return match ? match[1] : undefined;
        }

        return trimmed.match(/^[^/]+\/[^/]+$/)
          ? `https://github.com/${trimmed}`
          : undefined;
      };

      // 引数で URL が渡された場合はそれを使用、なければ入力を求める
      // TreeViewから呼ばれた場合、urlArgがオブジェクトになる可能性があるため型チェック
      let repoUrl: string | undefined =
        typeof urlArg === "string" ? normalizeRepoUrl(urlArg) : undefined;

      // 渡された URL のバリデーション
      if (typeof urlArg === "string" && !repoUrl) {
        vscode.window.showErrorMessage(messages.invalidRepoUrl());
        return;
      }

      if (!repoUrl) {
        repoUrl = await vscode.window.showInputBox({
          prompt: messages.enterRepoUrl(),
          placeHolder: messages.repoUrlPlaceholder(),
          validateInput: (value) => {
            if (!normalizeRepoUrl(value)) {
              return messages.invalidRepoUrl();
            }
            return null;
          },
        });
        if (repoUrl) {
          repoUrl = normalizeRepoUrl(repoUrl);
        }
      }

      if (!repoUrl) {
        return;
      }

      if (!skillIndex) {
        skillIndex = await loadSkillIndex(context);
      }
      const retryAfterAuthRecovery = createOneShotGitHubAuthRetry();

      const runAddSource = async (
        allowRepositoryChange: boolean,
      ): Promise<void> => {
        const result = await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: messages.scanningRepo(),
            cancellable: true,
          },
          async (_progress, token) => {
            return await addSource(context, skillIndex!, repoUrl, {
              allowRepositoryChange,
              isCancelled: () => token.isCancellationRequested,
            });
          },
        );

        skillIndex = result.index;
        vscode.window.showInformationMessage(
          result.unsupported
            ? formatUnsupportedSourceNotice(repoUrl!)
            : messages.sourceAdded(result.addedSkills),
        );
        // 更新されたインデックスを直接設定
        browseProvider.setIndex(skillIndex);
      };

      try {
        await runAddSource(false);
      } catch (error: unknown) {
        if (error instanceof vscode.CancellationError) {
          return;
        }
        if (isSourceRepositoryChangedError(error)) {
          const approveAction = isJapanese()
            ? "別リポジトリへの差し替えを承認"
            : "Approve Repository Change";
          const choice = await vscode.window.showWarningMessage(
            error.message,
            { modal: true },
            approveAction,
          );
          if (choice === approveAction) {
            try {
              await runAddSource(true);
            } catch (retryError: unknown) {
              vscode.window.showErrorMessage(
                messages.addSourceFailed(
                  retryError instanceof Error
                    ? retryError.message
                    : String(retryError),
                ),
              );
            }
          }
          return;
        }

        const errorMessage =
          error instanceof Error ? error.message : String(error);
        if (isGitHubSsoRateLimit(error)) {
          const name = repoUrl!.replace(/^https:\/\/github\.com\//i, "");
          void showSsoRateLimitNotice(
            error,
            { name, url: repoUrl! },
            undefined,
            () =>
              vscode.commands.executeCommand(
                "resourceNinja.addSource",
                repoUrl,
              ),
          );
        } else if (shouldOfferGitHubAuth(error)) {
          const outcome = await showAuthHelp(error);
          await retryAfterAuthRecovery(outcome, async () => {
            try {
              await runAddSource(false);
            } catch (retryError: unknown) {
              await vscode.window.showErrorMessage(
                messages.addSourceFailed(
                  retryError instanceof Error
                    ? retryError.message
                    : String(retryError),
                ),
              );
            }
          });
        } else if (errorMessage.includes("No resources found")) {
          vscode.window.showWarningMessage(messages.noSkillsInRepo());
        } else {
          logger.error("[Resource Ninja] Failed to add source:", error);
          showFailureWithActions(messages.addSourceFailed(errorMessage), () =>
            vscode.commands.executeCommand("resourceNinja.addSource", repoUrl),
          );
        }
      }
    },
  );

  // Command: Web search (improved with continuous search and preview)
  const webSearchCmd = vscode.commands.registerCommand(
    "resourceNinja.webSearch",
    async (initialQuery?: unknown) => {
      // 連続検索のためのループ
      let continueSearch = true;
      // 検索 0 件の案内などから、入力済みの語で始められる
      let recoveryQuery: string | undefined =
        typeof initialQuery === "string" && initialQuery.trim()
          ? initialQuery.trim()
          : undefined;
      const retryAfterAuthRecovery = createOneShotGitHubAuthRetry();
      while (continueSearch) {
        const query =
          recoveryQuery ??
          (await vscode.window.showInputBox({
            prompt: messages.webSearchPrompt(),
            placeHolder: messages.webSearchPlaceholder(),
          }));
        recoveryQuery = undefined;

        if (!query) {
          return;
        }

        try {
          let cancelled = false;
          const results = await vscode.window.withProgress(
            {
              location: vscode.ProgressLocation.Notification,
              title: messages.searchingGitHub(),
              cancellable: true,
            },
            async (_progress, progressToken) => {
              const controller = new AbortController();
              progressToken.onCancellationRequested(() => {
                cancelled = true;
                controller.abort();
              });
              const token = await getGitHubToken();
              try {
                return await searchGitHub(query, token, controller.signal);
              } catch (error) {
                if (cancelled) {
                  return [];
                }
                throw error;
              }
            },
          );
          if (cancelled) {
            return;
          }

          if (results.length === 0) {
            const retry = await vscode.window.showInformationMessage(
              messages.noSearchResults(query),
              messages.actionNewSearch(),
              messages.actionCancel(),
            );
            if (retry !== messages.actionNewSearch()) {
              continueSearch = false;
            }
            continue;
          }

          interface WebSearchQuickPickItem extends vscode.QuickPickItem {
            result: (typeof results)[0];
            action?: string;
            buttons?: vscode.QuickInputButton[];
          }

          // アイテムボタンの定義
          const openGitHubButton: vscode.QuickInputButton = {
            iconPath: new vscode.ThemeIcon("link-external"),
            tooltip: messages.actionOpenGitHub(),
          };
          const copyUrlButton: vscode.QuickInputButton = {
            iconPath: new vscode.ThemeIcon("copy"),
            tooltip: isJapanese() ? "URLをコピー" : "Copy URL",
          };

          // スター数でソート（人気順）
          const sortedResults = [...results].sort((a, b) => {
            const starsA = a.stars ?? 0;
            const starsB = b.stars ?? 0;
            return starsB - starsA;
          });

          // 結果選択ループ
          let selectMore = true;
          while (selectMore) {
            const items: WebSearchQuickPickItem[] = [
              // 検索結果（スター数・組織情報でハイライト）
              ...sortedResults.map((r) => {
                // ラベルにバッジを追加
                let label = `$(package) ${r.name}`;
                const badges: string[] = [];
                if (r.kind) {
                  badges.push(getResourceKindLabel(r.kind, isJapanese()));
                }

                if (r.stars && r.stars >= 100) {
                  badges.push(`$(star-full) ${r.stars}`);
                }
                if (r.isOrg) {
                  badges.push("$(organization)");
                }

                if (badges.length > 0) {
                  label = `${badges.join(" ")} ${label}`;
                }

                return {
                  label,
                  description: r.repo,
                  detail:
                    r.description + (r.stars ? ` (${r.stars} stars)` : ""),
                  result: r,
                  buttons: [openGitHubButton, copyUrlButton],
                };
              }),
              // Enter で再検索にならないよう、新しい検索は末尾に置く
              {
                label: `$(search) ${messages.actionNewSearch()}`,
                description: "",
                detail: "",
                result: sortedResults[0],
                action: "new-search",
              },
            ];

            // createQuickPick API でボタン対応
            const quickPick =
              vscode.window.createQuickPick<WebSearchQuickPickItem>();
            quickPick.items = items;
            quickPick.placeholder = messages.searchResultsCount(results.length);
            quickPick.matchOnDescription = true;
            quickPick.matchOnDetail = true;

            const selected = await new Promise<
              WebSearchQuickPickItem | undefined
            >((resolve) => {
              quickPick.onDidAccept(() => {
                resolve(quickPick.selectedItems[0]);
                quickPick.hide();
              });
              quickPick.onDidHide(() => {
                resolve(undefined);
                quickPick.dispose();
              });
              quickPick.onDidTriggerItemButton(async (e) => {
                const item = e.item;
                const branch = item.result.defaultBranch || "main";
                const url = buildGitHubResourceUrl(
                  item.result.repoUrl,
                  branch,
                  {
                    kind: item.result.kind,
                    path: item.result.path,
                  },
                );

                if (e.button === openGitHubButton) {
                  // GitHub を開く（QuickPick は閉じない）
                  await vscode.env.openExternal(vscode.Uri.parse(url));
                } else if (e.button === copyUrlButton) {
                  // URL をクリップボードにコピー
                  await vscode.env.clipboard.writeText(url);
                  vscode.window.showInformationMessage(
                    isJapanese()
                      ? `URLをコピーしました: ${item.result.name}`
                      : `URL copied: ${item.result.name}`,
                  );
                }
              });
              quickPick.show();
            });

            if (!selected) {
              selectMore = false;
              continueSearch = false;
              break;
            }

            if (selected.action === "new-search") {
              selectMore = false;
              break;
            }

            // アクション選択
            const action = await vscode.window.showQuickPick(
              [
                {
                  label: `$(eye) ${messages.actionPreview()}`,
                  value: "preview",
                },
                {
                  label: `$(add) ${messages.actionAddSourceRepo()}`,
                  value: "add-source",
                },
                {
                  label: `$(link-external) ${messages.actionOpenGitHub()}`,
                  value: "open",
                },
                {
                  label: `$(copy) ${isJapanese() ? "URLをコピー" : "Copy URL"}`,
                  value: "copy-url",
                },
                {
                  label: `$(arrow-left) ${messages.actionBack()}`,
                  value: "back",
                },
              ],
              {
                placeHolder: `${selected.result.name} (${selected.result.repo})`,
              },
            );

            if (!action || action.value === "back") {
              // 結果一覧に戻る
              continue;
            }

            if (action.value === "preview") {
              // プレビュー表示
              const branch = selected.result.defaultBranch || "main";
              const githubUrl = buildGitHubResourceUrl(
                selected.result.repoUrl,
                branch,
                {
                  kind: selected.result.kind,
                  path: selected.result.path,
                },
              );
              const rawUrl = buildGitHubRawUrl(
                selected.result.repoUrl,
                branch,
                {
                  kind: selected.result.kind,
                  path: selected.result.path,
                },
              );
              const skill: Skill = {
                kind: selected.result.kind,
                name: selected.result.name,
                description: selected.result.description || "",
                source: selected.result.repo,
                url: githubUrl,
                rawUrl: rawUrl,
                path: selected.result.path,
                categories: [],
                stars: selected.result.stars,
                owner: selected.result.repo.split("/")[0],
                isOrg: selected.result.isOrg,
              };
              await showSkillPreview(skill, context);
              // 結果一覧に戻る
              continue;
            } else if (action.value === "add-source") {
              await vscode.commands.executeCommand(
                "resourceNinja.addSource",
                selected.result.repoUrl,
              );
              selectMore = false;
              continueSearch = false;
            } else if (action.value === "open") {
              const branch = selected.result.defaultBranch || "main";
              const url = buildGitHubResourceUrl(
                selected.result.repoUrl,
                branch,
                {
                  kind: selected.result.kind,
                  path: selected.result.path,
                },
              );
              await vscode.env.openExternal(vscode.Uri.parse(url));
              // 結果一覧に戻る
              continue;
            } else if (action.value === "copy-url") {
              const branch = selected.result.defaultBranch || "main";
              const url = buildGitHubResourceUrl(
                selected.result.repoUrl,
                branch,
                {
                  kind: selected.result.kind,
                  path: selected.result.path,
                },
              );
              await vscode.env.clipboard.writeText(url);
              vscode.window.showInformationMessage(
                isJapanese()
                  ? `URLをコピーしました: ${selected.result.name}`
                  : `URL copied: ${selected.result.name}`,
              );
              // 結果一覧に戻る
              continue;
            }
          }
        } catch (error: unknown) {
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          if (shouldOfferGitHubAuth(error)) {
            const outcome = await showAuthHelp(error);
            const retried = await retryAfterAuthRecovery(outcome, async () => {
              recoveryQuery = query;
            });
            if (retried) {
              continue;
            }
          } else {
            logger.error("[Resource Ninja] GitHub search failed:", error);
            showFailureWithActions(messages.searchFailed(errorMessage), () =>
              vscode.commands.executeCommand("resourceNinja.webSearch", query),
            );
          }
          continueSearch = false;
        }
      }
    },
  );

  // Command: Remove source
  const removeSourceCmd = vscode.commands.registerCommand(
    "resourceNinja.removeSource",
    async (item?: SkillTreeItem) => {
      if (!skillIndex) {
        skillIndex = await loadSkillIndex(context);
      }

      let sourceId: string | undefined;
      let sourceName: string | undefined;

      if (item && item.source) {
        sourceId = item.source.id;
        sourceName = item.source.name;
      } else {
        interface SourceQuickPickItem extends vscode.QuickPickItem {
          sourceId: string;
        }

        const sources: SourceQuickPickItem[] = skillIndex.sources.map(
          (s: Source) => ({
            label: s.name,
            description: s.url,
            detail: `${
              skillIndex!.skills.filter((sk: Skill) => sk.source === s.id)
                .length
            } skills`,
            sourceId: s.id,
          }),
        );

        const selected = await vscode.window.showQuickPick(sources, {
          placeHolder: messages.selectSourceToRemove(),
        });

        if (!selected) {
          return;
        }

        sourceId = selected.sourceId;
        sourceName = selected.label;
      }

      const confirm = await vscode.window.showWarningMessage(
        messages.confirmRemoveSource(sourceName!),
        { modal: true },
        messages.actionRemove(),
      );

      if (confirm !== messages.actionRemove()) {
        return;
      }

      try {
        const result = await removeSource(context, skillIndex, sourceId!);
        skillIndex = result.index;
        vscode.window.showInformationMessage(
          messages.sourceRemoved(result.removedSkills),
        );
        browseProvider.refresh();
      } catch (error: unknown) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        vscode.window.showErrorMessage(
          messages.removeSourceFailed(errorMessage),
        );
      }
    },
  );

  // Command: Preview skill
  const previewCmd = vscode.commands.registerCommand(
    "resourceNinja.preview",
    async (skillOrItem?: Skill | SkillTreeItem) => {
      let skill: Skill | undefined;

      if (skillOrItem && "skill" in skillOrItem) {
        skill = skillOrItem.skill;
      } else if (skillOrItem && "name" in skillOrItem) {
        skill = skillOrItem as Skill;
      } else {
        // QuickPick で選択
        if (!skillIndex) {
          skillIndex = await loadSkillIndex(context);
        }

        const items: SkillQuickPickItem[] = searchSkills(skillIndex, "");
        const selected = await vscode.window.showQuickPick(items, {
          placeHolder: messages.searchPlaceholder(),
          matchOnDescription: true,
          matchOnDetail: true,
        });

        skill = selected?.skill;
      }

      if (skill) {
        await showSkillPreview(skill, context);
      }
    },
  );

  // Command: Toggle favorite
  const toggleFavoriteCmd = vscode.commands.registerCommand(
    "resourceNinja.toggleFavorite",
    async (skillOrItem?: Skill | SkillTreeItem) => {
      let skill: Skill | undefined;

      if (skillOrItem && "skill" in skillOrItem) {
        skill = skillOrItem.skill;
      } else if (skillOrItem && "name" in skillOrItem) {
        skill = skillOrItem as Skill;
      }

      if (!skill) {
        return;
      }

      const skillId = getSkillId(skill);
      const favorites = context.globalState.get<string[]>("favorites", []);
      const isFavorite = favorites.includes(skillId);

      if (isFavorite) {
        // 削除
        const newFavorites = favorites.filter((f) => f !== skillId);
        await context.globalState.update("favorites", newFavorites);
        vscode.window.showInformationMessage(messages.removeFromFavorites());
      } else {
        // 追加
        favorites.push(skillId);
        await context.globalState.update("favorites", favorites);
        vscode.window.showInformationMessage(messages.addToFavorites());
      }

      browseProvider.refresh();
    },
  );

  // Command: Show favorites
  const showFavoritesCmd = vscode.commands.registerCommand(
    "resourceNinja.showFavorites",
    async () => {
      if (!skillIndex) {
        skillIndex = await loadSkillIndex(context);
      }

      const favorites = context.globalState.get<string[]>("favorites", []);

      if (favorites.length === 0) {
        vscode.window.showInformationMessage(messages.noFavorites());
        return;
      }

      const favoriteSkills = getIndexResources(skillIndex).filter((s) =>
        favorites.includes(getSkillId(s)),
      );

      if (favoriteSkills.length === 0) {
        vscode.window.showInformationMessage(messages.noFavorites());
        return;
      }

      interface FavoriteQuickPickItem extends vscode.QuickPickItem {
        skill: Skill;
      }

      const items: FavoriteQuickPickItem[] = favoriteSkills.map((s) => ({
        label: `$(star-full) ${s.name}`,
        description: s.source,
        detail: s.description,
        skill: s,
      }));

      const selected = await vscode.window.showQuickPick(items, {
        placeHolder: messages.favorites(),
        matchOnDescription: true,
        matchOnDetail: true,
      });

      if (selected) {
        const action = await vscode.window.showQuickPick(
          [
            { label: `$(eye) ${messages.actionPreview()}`, value: "preview" },
            { label: `$(add) ${messages.actionInstall()}`, value: "install" },
            {
              label: `$(star) ${messages.removeFromFavorites()}`,
              value: "unfavorite",
            },
          ],
          { placeHolder: selected.skill.name },
        );

        if (action?.value === "preview") {
          await showSkillPreview(selected.skill, context);
        } else if (action?.value === "install") {
          await vscode.commands.executeCommand(
            "resourceNinja.install",
            selected.skill,
          );
        } else if (action?.value === "unfavorite") {
          await vscode.commands.executeCommand(
            "resourceNinja.toggleFavorite",
            selected.skill,
          );
        }
      }
    },
  );

  // Command: Browse by category
  const browseByCategoryCmd = vscode.commands.registerCommand(
    "resourceNinja.browseByCategory",
    async () => {
      if (!skillIndex) {
        skillIndex = await loadSkillIndex(context);
      }

      const categoryCounts = new Map<string, number>();
      const indexResources = getIndexResources(skillIndex);
      for (const skill of indexResources) {
        for (const category of skill.categories || []) {
          categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1);
        }
      }

      const categories = Array.from(categoryCounts.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([category, count]) => ({
          label: category,
          description: `${count}`,
          category,
        }));

      const selectedCategory = await vscode.window.showQuickPick(
        [
          {
            label: messages.allCategories(),
            description: `${indexResources.length}`,
            category: "",
          },
          ...categories,
        ],
        { placeHolder: messages.selectCategory() },
      );

      if (!selectedCategory) {
        return;
      }

      const resources = selectedCategory.category
        ? indexResources.filter((skill) =>
            skill.categories?.includes(selectedCategory.category),
          )
        : indexResources;
      const items: SkillQuickPickItem[] = resources.map((skill) => ({
        label: `$(package) ${skill.name}`,
        description: skill.source,
        detail: skill.description,
        skill,
      }));

      const selected = await vscode.window.showQuickPick(items, {
        placeHolder: messages.skillsInCategory(
          selectedCategory.label,
          resources.length,
        ),
        matchOnDescription: true,
        matchOnDetail: true,
      });

      if (selected) {
        await showSkillPreview(selected.skill, context);
      }
    },
  );

  // Command: Show recent resources
  const showRecentCmd = vscode.commands.registerCommand(
    "resourceNinja.showRecent",
    async () => {
      if (recentlyInstalled.size === 0) {
        vscode.window.showInformationMessage(messages.noRecentSkills());
        return;
      }

      if (!skillIndex) {
        skillIndex = await loadSkillIndex(context);
      }

      const recentResources = Array.from(
        new Map(
          Array.from(recentlyInstalledResources.values()).map((skill) => [
            getSkillId(skill),
            skill,
          ]),
        ).values(),
      );

      if (recentResources.length === 0) {
        vscode.window.showInformationMessage(messages.noRecentSkills());
        return;
      }

      const items: SkillQuickPickItem[] = recentResources.map((skill) => ({
        label: `$(history) ${skill.name}`,
        description: skill.source,
        detail: skill.description,
        skill,
      }));

      const selected = await vscode.window.showQuickPick(items, {
        placeHolder: messages.recentlyInstalled(),
        matchOnDescription: true,
        matchOnDetail: true,
      });

      if (selected) {
        await showSkillPreview(selected.skill, context);
      }
    },
  );

  // Command: Open on GitHub
  const openOnGitHubCmd = vscode.commands.registerCommand(
    "resourceNinja.openOnGitHub",
    async (skillOrItem?: SkillTreeItem | Skill) => {
      let url: string | undefined;

      if (skillOrItem instanceof SkillTreeItem) {
        if (skillOrItem.skill) {
          url = await getSkillGitHubUrlAsync(
            skillOrItem.skill,
            skillIndex?.sources || [],
          );
        } else if (skillOrItem.source) {
          url = skillOrItem.source.url;
        }
      } else if (skillOrItem && "name" in skillOrItem) {
        const skill = skillOrItem as Skill;
        url = await getSkillGitHubUrlAsync(skill, skillIndex?.sources || []);
      }

      if (url) {
        await vscode.env.openExternal(vscode.Uri.parse(url));
      }
    },
  );

  // Command: Register local skill in AGENTS.md
  const registerLocalSkillCmd = vscode.commands.registerCommand(
    "resourceNinja.registerLocalResource",
    async (item?: SkillTreeItem) => {
      if (!workspaceFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      if (!item?.skill || !("isLocal" in item.skill)) {
        return;
      }

      const localSkill = item.skill as LocalSkill;

      if (localSkill.isRegistered) {
        vscode.window.showInformationMessage(
          messages.localSkillAlreadyRegistered(localSkill.name),
        );
        return;
      }

      const outcome = await registerLocalSkill(
        localSkill,
        workspaceFolder.uri,
        context,
      );
      if (outcome === "updated" || outcome === "unchanged") {
        vscode.window.showInformationMessage(
          messages.localSkillRegistered(localSkill.name),
        );
      } else {
        showUnchangedRegistration(outcome, localSkill.name);
      }
      workspaceProvider.refresh();
    },
  );

  /** A request that wrote nothing says why instead of claiming success. */
  function showUnchangedRegistration(
    outcome: LocalRegistrationOutcome,
    name: string,
  ): void {
    // Failures were already reported by the writer.
    const message =
      outcome === "deferred"
        ? messages.localSkillRegistrationDelegated(name)
        : outcome === "disabled"
          ? messages.localSkillRegistrationDisabled(name)
          : outcome === "excluded"
            ? messages.localSkillRegistrationExcluded(name)
            : outcome === "kept"
              ? messages.localSkillRegistrationAutomatic(name)
              : outcome === "unchanged"
                ? messages.localSkillNotListed(name)
                : undefined;
    if (message) {
      void vscode.window.showInformationMessage(message);
    }
  }

  // Command: Unregister local skill from AGENTS.md
  const unregisterLocalSkillCmd = vscode.commands.registerCommand(
    "resourceNinja.unregisterLocalResource",
    async (item?: SkillTreeItem) => {
      if (!workspaceFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      if (!item?.skill || !("isLocal" in item.skill)) {
        return;
      }

      const localSkill = item.skill as LocalSkill;

      const outcome = await unregisterLocalSkill(
        localSkill,
        workspaceFolder.uri,
        context,
      );
      if (outcome === "updated") {
        vscode.window.showInformationMessage(
          messages.localSkillUnregistered(localSkill.name),
        );
      } else {
        showUnchangedRegistration(outcome, localSkill.name);
      }
      workspaceProvider.refresh();
    },
  );

  const createResourceHandler = async () => {
    if (!workspaceFolder) {
      vscode.window.showErrorMessage(messages.noWorkspace());
      return;
    }

    const isJa = isJapanese();
    const config = vscode.workspace.getConfiguration("resourceNinja");
    const kindPick = await vscode.window.showQuickPick(
      (
        [
          "skill",
          "agent",
          "instruction",
          "prompt",
          "hook",
          "mcp",
        ] as ResourceKind[]
      ).map((kind) => ({
        label: getResourceKindLabel(kind, isJa),
        description: kind,
        detail:
          kind === "skill"
            ? isJa
              ? "手順・判断基準をまとめた SKILL.md"
              : "A SKILL.md with reusable instructions and examples"
            : kind === "hook"
              ? isJa
                ? "workflow event 用の README.md"
                : "A README.md for workflow event automation"
              : kind === "mcp"
                ? isJa
                  ? "確認後に有効化する MCP server 設定 JSON"
                  : "An MCP server config JSON to review before activation"
                : isJa
                  ? `${kind} 用 Markdown ファイル`
                  : `A ${kind} Markdown file`,
        resourceKind: kind,
      })),
      {
        placeHolder: isJa
          ? "作成するリソース種別を選択"
          : "Select resource type to create",
      },
    );
    if (!kindPick) {
      return;
    }
    const kind = kindPick.resourceKind;

    const targetOptions: Array<{
      label: string;
      description: string;
      detail: string;
      scope: CreateResourceScope;
    }> = [
      {
        label: isJa ? "Workspace" : "Workspace",
        description: isJa ? "このリポジトリ" : "This repository",
        detail: getResourceRootUri(
          workspaceFolder.uri,
          config,
          kind,
          "workspace",
        ).fsPath,
        scope: "workspace",
      },
    ];

    if (kind !== "skill" && kind !== "hook") {
      const userProfileRoot = getResourceRootUri(
        workspaceFolder.uri,
        config,
        kind,
        "userData",
      );
      // The old VS Code User Profile is not offered for new files unless the
      // compatibility setting is on; a folder the user configured elsewhere is.
      if (
        !isLegacyUserProfileLocation(
          userProfileRoot.fsPath,
          getVsCodeUserDataPath({ appName: vscode.env.appName }),
        ) ||
        getConfiguredLegacyUserProfileInstallTarget(config)
      ) {
        targetOptions.push({
          label: isJa ? "User Profile" : "User Profile",
          description: isJa ? "VS Code User Data" : "VS Code User Data",
          detail: userProfileRoot.fsPath,
          scope: "userData",
        });
      }
    }

    targetOptions.push(
      {
        label: isJa ? "グローバル リソース" : "Global Resource Home",
        description: isJa
          ? "選択中の共有リソースルート"
          : "Selected global resource home",
        detail: getResourceRootUri(
          workspaceFolder.uri,
          config,
          kind,
          "globalHome",
        ).fsPath,
        scope: "globalHome",
      },
      {
        label: isJa ? "Custom Folder" : "Custom Folder",
        description: isJa ? "フォルダを選択" : "Choose a folder",
        detail: isJa
          ? "選択したフォルダ配下に作成"
          : "Create under the selected folder",
        scope: "custom",
      },
    );

    const targetPick = await vscode.window.showQuickPick(targetOptions, {
      placeHolder: isJa ? "保存先を選択" : "Select destination",
    });
    if (!targetPick) {
      return;
    }

    let customRoot: vscode.Uri | undefined;
    if (targetPick.scope === "custom") {
      const selected = await vscode.window.showOpenDialog({
        canSelectFiles: false,
        canSelectFolders: true,
        canSelectMany: false,
        openLabel: isJa ? "保存先にする" : "Use as Destination",
      });
      customRoot = selected?.[0];
      if (!customRoot) {
        return;
      }
    }

    const resourceName = await vscode.window.showInputBox({
      prompt: isJa ? "リソース名を入力してください" : "Enter resource name",
      placeHolder:
        kind === "agent"
          ? "reviewer-agent"
          : kind === "instruction"
            ? "typescript-guidelines"
            : kind === "prompt"
              ? "release-notes"
              : kind === "hook"
                ? "pre-review"
                : kind === "mcp"
                  ? "local-mcp-server"
                  : messages.createSkillPlaceholder(),
      validateInput: (value) => {
        const nameValidation = getCreateResourceNameValidationMessage(
          value || "",
          isJa,
        );
        if (nameValidation) {
          return nameValidation;
        }
        const slug = sanitizeResourceName(value || "");
        const pathValidation = getCreateResourcePathValidationMessage(
          getCreateResourceUri(
            workspaceFolder.uri,
            config,
            kind,
            targetPick.scope,
            slug,
            customRoot,
          ),
          isJa,
        );
        if (pathValidation) {
          return pathValidation;
        }
        return null;
      },
    });

    if (!resourceName) {
      return;
    }

    const slug = sanitizeResourceName(resourceName);
    const descriptionInput = await vscode.window.showInputBox({
      prompt: isJa ? "説明を入力してください" : "Enter description",
      placeHolder: isJa
        ? `このリソースの用途を短く説明（${MAX_CREATE_RESOURCE_DESCRIPTION_LENGTH} 文字以内）`
        : `Briefly describe what this resource is for (${MAX_CREATE_RESOURCE_DESCRIPTION_LENGTH} chars max)`,
      validateInput: (value) =>
        getCreateResourceDescriptionValidationMessage(value || "", isJa),
    });
    if (descriptionInput === undefined) {
      return;
    }
    const description =
      descriptionInput.trim() ||
      (isJa
        ? `${resourceName} の用途を記述してください。`
        : `Describe what ${resourceName} is for.`);

    const resourceUri = getCreateResourceUri(
      workspaceFolder.uri,
      config,
      kind,
      targetPick.scope,
      slug,
      customRoot,
    );

    try {
      await vscode.workspace.fs.stat(resourceUri);
      const openExisting = await vscode.window.showWarningMessage(
        isJa
          ? `${resourceUri.fsPath} は既に存在します。開きますか？`
          : `${resourceUri.fsPath} already exists. Open it?`,
        isJa ? "開く" : "Open",
        isJa ? "キャンセル" : "Cancel",
      );
      if (openExisting === (isJa ? "開く" : "Open")) {
        const doc = await vscode.workspace.openTextDocument(resourceUri);
        await vscode.window.showTextDocument(doc);
      }
      return;
    } catch {
      // File does not exist; continue creating it.
    }

    try {
      await vscode.workspace.fs.createDirectory(
        vscode.Uri.file(path.dirname(resourceUri.fsPath)),
      );
      const content = getCreateResourceTemplate(kind, slug, description);
      await vscode.workspace.fs.writeFile(
        resourceUri,
        Buffer.from(content, "utf8"),
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      vscode.window.showErrorMessage(
        isJa
          ? `リソースを作成できませんでした: ${errorMessage}`
          : `Failed to create resource: ${errorMessage}`,
      );
      return;
    }

    vscode.window.showInformationMessage(
      isJa
        ? `${getResourceKindLabel(kind, true)} '${slug}' を作成しました`
        : `Created ${getResourceKindLabel(kind, false)} '${slug}'`,
    );
    workspaceProvider.refresh();
    userResourcesProvider.refresh();

    const doc = await vscode.workspace.openTextDocument(resourceUri);
    await vscode.window.showTextDocument(doc);
  };

  const createResourceCmd = vscode.commands.registerCommand(
    "resourceNinja.createResource",
    createResourceHandler,
  );

  const createSkillCmd = vscode.commands.registerCommand(
    "resourceNinja.createSkill",
    createResourceHandler,
  );

  // Command: Update resource output manually
  const updateInstructionCmd = vscode.commands.registerCommand(
    "resourceNinja.updateInstruction",
    async () => {
      if (!workspaceFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      try {
        const config = vscode.workspace.getConfiguration(
          "resourceNinja",
          workspaceFolder.uri,
        );
        if (!isInstructionTargetEnabled(config)) {
          const openSettings = await vscode.window.showInformationMessage(
            isJapanese()
              ? "インストラクションファイル同期は設定で無効です。"
              : "Instruction file sync is disabled in settings.",
            messages.openSettings(),
          );
          if (openSettings === messages.openSettings()) {
            await vscode.commands.executeCommand("resourceNinja.openSettings");
          }
          return;
        }
        const instructionTarget = getInstructionTargetLabel(
          config,
          isJapanese(),
        );
        const result = await updateInstructionFile(
          workspaceFolder.uri,
          context,
          { notifyOnFailure: false },
        );
        if (isInstructionFileUpdateFailure(result)) {
          vscode.window.showErrorMessage(
            isJapanese()
              ? `リソース出力の更新に失敗しました (${result.status})。Agent Resources Ninja の出力を確認してください。`
              : `Failed to update resource output (${result.status}). Check the Agent Resources Ninja output channel.`,
          );
          return;
        }
        vscode.window.showInformationMessage(
          result.status === "unchanged"
            ? isJapanese()
              ? `リソース出力は最新です: ${instructionTarget}`
              : `Resource output is already up to date: ${instructionTarget}`
            : result.status === "deferred"
              ? isJapanese()
                ? `リソース出力の更新は Agent Skills Ninja に委譲されています: ${instructionTarget}`
                : `Resource output updates are delegated to Agent Skills Ninja: ${instructionTarget}`
              : isJapanese()
                ? `リソース出力を再生成しました: ${instructionTarget}`
                : `Resource output updated: ${instructionTarget}`,
        );
      } catch (error) {
        vscode.window.showErrorMessage(
          isJapanese()
            ? `リソース出力の更新に失敗しました: ${error}`
            : `Failed to update resource output: ${error}`,
        );
      }
    },
  );

  const updateGlobalInstructionCmd = vscode.commands.registerCommand(
    "resourceNinja.updateGlobalInstruction",
    async () => {
      if (!workspaceFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      try {
        const config = vscode.workspace.getConfiguration(
          "resourceNinja",
          workspaceFolder.uri,
        );
        if (!isInstructionTargetEnabled(config)) {
          const openSettings = await vscode.window.showInformationMessage(
            isJapanese()
              ? "インストラクションファイル同期は設定で無効です。"
              : "Instruction file sync is disabled in settings.",
            messages.openSettings(),
          );
          if (openSettings === messages.openSettings()) {
            await vscode.commands.executeCommand("resourceNinja.openSettings");
          }
          return;
        }
        const fileUri = resolveGlobalInstructionFileUri(
          workspaceFolder.uri,
          config,
        );
        if (!fileUri) {
          return;
        }
        const instructionTarget = getGlobalInstructionTargetLabel(
          workspaceFolder.uri,
          config,
        );
        const result = await updateInstructionFileAtUri(
          workspaceFolder.uri,
          context,
          fileUri,
          instructionTarget,
          { notifyOnFailure: false },
        );
        if (isInstructionFileUpdateFailure(result)) {
          vscode.window.showErrorMessage(
            isJapanese()
              ? `グローバル リソース出力の更新に失敗しました (${result.status})。Agent Resources Ninja の出力を確認してください。`
              : `Failed to update global resource output (${result.status}). Check the Agent Resources Ninja output channel.`,
          );
          return;
        }
        vscode.window.showInformationMessage(
          result.status === "unchanged"
            ? isJapanese()
              ? `グローバル リソース出力は最新です: ${instructionTarget}`
              : `Global resource output is already up to date: ${instructionTarget}`
            : result.status === "deferred"
              ? isJapanese()
                ? `グローバル リソース出力の更新は Agent Skills Ninja に委譲されています: ${instructionTarget}`
                : `Global resource output updates are delegated to Agent Skills Ninja: ${instructionTarget}`
              : isJapanese()
                ? `グローバル リソース出力を再生成しました: ${instructionTarget}`
                : `Global resource output updated: ${instructionTarget}`,
        );
      } catch (error) {
        vscode.window.showErrorMessage(
          isJapanese()
            ? `グローバル リソース出力の更新に失敗しました: ${error}`
            : `Failed to update global resource output: ${error}`,
        );
      }
    },
  );

  const collectRecoveryRecords = async () => {
    const roots = (vscode.workspace.workspaceFolders ?? [])
      .filter((folder) => folder.uri.scheme === "file")
      .map((folder) => folder.uri);
    // Updating User / Global skills leaves the same records beside their folders.
    for (const root of getUserResourceRootUris(vscode.workspace.workspaceFolders?.[0]?.uri)) {
      const skills = vscode.Uri.joinPath(root, "skills");
      if (await vscode.workspace.fs.stat(skills).then(() => true, () => false)) {
        roots.push(skills);
      }
    }
    const results = await Promise.all(roots.map((root) => findWorkspaceRecoveryRecords(root)));
    return {
      records: [
        ...new Map(
          results.flatMap((result) => result.records).map((record) => [record.record, record]),
        ).values(),
      ],
      incomplete: results.some((result) => result.incomplete),
    };
  };

  /** Rows open the retained copy; a record without one can be released. */
  const reviewRecoveryRecords = async (): Promise<void> => {
    if (vscode.env.remoteName !== undefined) {
      void vscode.window.showInformationMessage(messages.recoveryReviewRemote());
      return;
    }
    const { records, incomplete } = await collectRecoveryRecords();
    if (incomplete) {
      void vscode.window.showWarningMessage(messages.recoveryInspectionIncomplete());
    }
    if (!records.length) {
      void vscode.window.showInformationMessage(messages.recoveryNone());
      return;
    }
    const exists = (fsPath: string) =>
      Promise.resolve(vscode.workspace.fs.stat(vscode.Uri.file(fsPath))).then(
        () => true,
        (error: { code?: string }) =>
          error?.code !== "FileNotFound" && error?.code !== "ENOENT",
      );
    const safe = (value: string) => sanitizeWorkspaceUpdateDisplayText(value, 32767);
    const items = await Promise.all(
      records.map(async (record) => {
        const hasBackup = await exists(record.backup);
        const hasTarget = await exists(record.target);
        return {
          // The name and state stay visible; long paths go below them.
          label: safe(path.basename(record.target)),
          description: messages.recoveryRowState(hasBackup, hasTarget),
          detail: safe(record.target),
          record,
          hasBackup,
          hasTarget,
        };
      }),
    );
    const picked = await vscode.window.showQuickPick(items, {
      title: messages.recoveryReviewTitle(),
      placeHolder: messages.recoveryReviewPlaceholder(),
      matchOnDetail: true,
    });
    if (!picked) {
      return;
    }
    if (picked.hasBackup) {
      await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(picked.record.backup));
      void vscode.window.showInformationMessage(messages.recoveryProcedure());
      return;
    }
    const release = messages.recoveryReleaseAction();
    const choice = await vscode.window.showWarningMessage(
      messages.recoveryReleaseConfirm(picked.label, picked.hasTarget),
      { modal: true, detail: safe(picked.record.record) },
      release,
    );
    if (choice !== release) {
      return;
    }
    try {
      const result = await releaseWorkspaceRecoveryRecord(picked.record, (target, task) =>
        withSkillFolderLock(target, task, picked.record.backup),
      );
      if (result === "released") {
        void vscode.window.showInformationMessage(messages.recoveryReleased(picked.label));
        workspaceProvider.refresh();
        userResourcesProvider.refresh();
      } else {
        void vscode.window.showWarningMessage(messages.recoveryReleaseRefused(result));
      }
    } catch (error) {
      logger.warn("[Workspace update] Recovery record was not released", error);
      void vscode.window.showWarningMessage(
        messages.recoveryReleaseFailed(error instanceof Error ? error.message : String(error)),
      );
    }
  };
  const reviewRecoveryRecordsCmd = vscode.commands.registerCommand(
    "resourceNinja.reviewRecoveryRecords",
    reviewRecoveryRecords,
  );

  const showCoexistenceStatusCmd = vscode.commands.registerCommand(
    "resourceNinja.showCoexistenceStatus",
    async () => {
      const config = vscode.workspace.getConfiguration("resourceNinja");
      const selfBeacon = getPublishedSelfBeacon(context);
      const siblingBeacon = await readSiblingBeacon(context);
      const siblingDetected = await isSiblingActive(context);
      const owner = await getEffectiveOwner(context);
      const sourcesManifest = await readSharedSourcesManifest();
      const sharedIndex = await readSharedResourceIndexResult();
      const sharedSummary = getStandaloneSharedModeSummary(context);
      const excludedKinds = config.get<string[]>("kindsExcluded", []);
      const standaloneExcludedKinds = siblingDetected ? [] : excludedKinds;
      const workspaceInstructionKinds = getInstructionBlockKinds(
        config,
        "workspace",
        {
          ignoreLegacyKindsExcluded: siblingDetected,
        },
      );
      const globalInstructionKinds = getInstructionBlockKinds(
        config,
        "globalHome",
        {
          ignoreLegacyKindsExcluded: siblingDetected,
        },
      );
      const markdown = [
        "# Resource Ninja Coexistence Status",
        "",
        `- Mode: ${config.get<string>("coexistenceMode", "auto")}`,
        `- Owner: ${owner}`,
        `- Sibling active: ${siblingDetected ? "yes" : "no"}`,
        `- Shared dir: ${sharedSummary.sharedDir}`,
        `- Shared sources manifest: ${describeSharedSourcesManifestStatus(sourcesManifest)}`,
        `- Shared resource index: ${
          sharedIndex.status === "valid"
            ? sharedIndex.index.lastFullScan
            : sharedIndex.status === "missing"
              ? "not initialized"
              : `unreadable and left untouched (${sharedIndex.reason})`
        }`,
        `- Instruction block kinds (workspace): ${workspaceInstructionKinds.join(", ")}`,
        `- Instruction block kinds (global home): ${globalInstructionKinds.join(", ")}`,
        ...(standaloneExcludedKinds.length > 0
          ? [
              `- Legacy standalone exclusions: ${standaloneExcludedKinds.join(", ")}`,
              "- Hint: Run Resource NINJA: Recompute Coexistence Ownership after uninstalling the skill-only sibling extension. Legacy `resourceNinja.kindsExcluded` exclusions apply only in standalone mode and never remove `skill`.",
            ]
          : siblingDetected && excludedKinds.length > 0
            ? [
                `- Legacy standalone exclusions configured: ${excludedKinds.join(", ")} (ignored while the skill-only sibling extension is active)`,
              ]
            : []),
        "",
        "## Self Beacon",
        "",
        "```json",
        JSON.stringify(selfBeacon || sharedSummary.beacon, null, 2),
        "```",
        "",
        "## Sibling Beacon",
        "",
        "```json",
        JSON.stringify(siblingBeacon || null, null, 2),
        "```",
      ].join("\n");

      const doc = await vscode.workspace.openTextDocument({
        content: markdown,
        language: "markdown",
      });
      await vscode.window.showTextDocument(doc, { preview: false });
    },
  );

  const recomputeOwnershipCmd = vscode.commands.registerCommand(
    "resourceNinja.recomputeOwnership",
    async () => {
      await publishBeacon(context);
      if (workspaceFolder) {
        await refreshInstructionSync();
      }
      const owner = await getEffectiveOwner(context);
      vscode.window.showInformationMessage(
        isJapanese()
          ? `共存状態を再評価しました。現在の owner は ${owner} です。`
          : `Recomputed coexistence state. Current owner: ${owner}.`,
      );
    },
  );

  const cleanupOrphanBlockCmd = vscode.commands.registerCommand(
    "resourceNinja.cleanupOrphanBlock",
    async () => {
      if (!workspaceFolder) {
        vscode.window.showErrorMessage(messages.noWorkspace());
        return;
      }

      const config = vscode.workspace.getConfiguration("resourceNinja");
      const instructionUri = resolveInstructionFileUri(
        workspaceFolder.uri,
        config,
      );
      if (!instructionUri) {
        vscode.window.showInformationMessage(
          isJapanese()
            ? "クリーンアップ対象の instruction file が設定されていません。"
            : "No instruction file is configured for cleanup.",
        );
        return;
      }

      const removeAction = isJapanese() ? "削除する" : "Remove Block";
      const confirmed = await vscode.window.showWarningMessage(
        isJapanese()
          ? `管理マーカーブロックだけを削除します。その他の内容は保持します。\n${instructionUri.fsPath}`
          : `Remove only the managed marker block and preserve all other content?\n${instructionUri.fsPath}`,
        { modal: true },
        removeAction,
      );
      if (confirmed !== removeAction) {
        return;
      }

      let removed: boolean;
      try {
        removed = await removeSkillSectionFromFile(instructionUri);
      } catch (error) {
        await vscode.window.showErrorMessage(
          isJapanese()
            ? `${instructionUri.fsPath} を書き換えられなかったため、何も削除していません: ${error instanceof Error ? error.message : String(error)}`
            : `Nothing was removed because ${instructionUri.fsPath} could not be rewritten: ${error instanceof Error ? error.message : String(error)}`,
        );
        return;
      }
      await vscode.window.showInformationMessage(
        removed
          ? isJapanese()
            ? `管理マーカーブロックを削除しました: ${instructionUri.fsPath}`
            : `Removed managed marker block from ${instructionUri.fsPath}`
          : isJapanese()
            ? `管理マーカーブロックは見つかりませんでした: ${instructionUri.fsPath}`
            : `No managed marker block was found in ${instructionUri.fsPath}`,
      );
    },
  );

  async function openInstructionFileForScope(
    scope: "workspace" | "globalHome",
  ): Promise<void> {
    if (!workspaceFolder) {
      vscode.window.showErrorMessage(messages.noWorkspace());
      return;
    }

    const config = vscode.workspace.getConfiguration(
      "resourceNinja",
      workspaceFolder.uri,
    );
    const filePath = getConfiguredInstructionFilePath(config);
    if (filePath === DISABLED_INSTRUCTION_FILE) {
      const openSettings = await vscode.window.showInformationMessage(
        isJapanese()
          ? "インストラクションファイル同期は設定で無効です。"
          : "Instruction file sync is disabled in settings.",
        messages.openSettings(),
      );
      if (openSettings === messages.openSettings()) {
        await vscode.commands.executeCommand("resourceNinja.openSettings");
      }
      return;
    }

    const fileUri =
      scope === "globalHome"
        ? resolveGlobalInstructionFileUri(workspaceFolder.uri, config)
        : resolveInstructionFileUri(workspaceFolder.uri, config);
    if (!fileUri) {
      return;
    }
    const targetLabel =
      scope === "globalHome"
        ? getGlobalInstructionTargetLabel(workspaceFolder.uri, config)
        : filePath;

    const { format } = await resolveOutputFormat(workspaceFolder.uri);
    const preferredOutputUri =
      format === "ref"
        ? resolvePrimaryRefCatalogUri(workspaceFolder.uri, scope, config)
        : fileUri;

    const tryOpenDocument = async (uri: vscode.Uri): Promise<boolean> => {
      try {
        await vscode.workspace.fs.stat(uri);
        const doc = await vscode.workspace.openTextDocument(uri);
        await vscode.window.showTextDocument(doc);
        return true;
      } catch {
        return false;
      }
    };

    const regenerateManagedOutput = async (): Promise<void> => {
      if (scope === "globalHome") {
        await updateInstructionFileAtUri(
          workspaceFolder.uri,
          context,
          fileUri,
          targetLabel,
        );
        return;
      }
      await updateInstructionFile(workspaceFolder.uri, context);
    };

    try {
      if (await tryOpenDocument(preferredOutputUri)) {
        return;
      }

      if (format === "ref") {
        try {
          await regenerateManagedOutput();
        } catch (error) {
          logger.warn(
            "[Resource Ninja] Failed to regenerate managed output before opening fallback:",
            error,
          );
        }

        if (await tryOpenDocument(preferredOutputUri)) {
          return;
        }

        if (await tryOpenDocument(fileUri)) {
          return;
        }
      } else if (await tryOpenDocument(fileUri)) {
        return;
      }

      throw new Error("output-not-found");
    } catch {
      // 出力先がなければ同期先ファイルの作成を提案
      const isJa = isJapanese();
      const createLabel = isJa ? "作成" : "Create";
      const settingsLabel = messages.openSettings();
      const cancelLabel = isJa ? "キャンセル" : "Cancel";
      const create = await vscode.window.showInformationMessage(
        isJa
          ? `${targetLabel} の出力が見つかりません。生成リソース出力を再生成しても開けなかったため、同期先ファイルを作成しますか？
${fileUri.fsPath}`
          : `${targetLabel} output was not found. Managed output regeneration did not create an openable target. Create the sync target file?
${fileUri.fsPath}`,
        createLabel,
        settingsLabel,
        cancelLabel,
      );
      if (create === createLabel) {
        try {
          // 空の同期先ファイルを作成
          await vscode.workspace.fs.createDirectory(
            vscode.Uri.file(path.dirname(fileUri.fsPath)),
          );
          await vscode.workspace.fs.writeFile(
            fileUri,
            Buffer.from("# Agent Resources\n\n"),
          );
          const doc = await vscode.workspace.openTextDocument(fileUri);
          await vscode.window.showTextDocument(doc);
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          vscode.window.showErrorMessage(
            isJa
              ? `出力先ファイルを作成できませんでした: ${errorMessage}`
              : `Failed to create output file: ${errorMessage}`,
          );
        }
      } else if (create === settingsLabel) {
        await vscode.commands.executeCommand("resourceNinja.openSettings");
      }
    }
  }

  async function openInstructionFileWithScopePicker(): Promise<void> {
    if (!workspaceFolder) {
      vscode.window.showErrorMessage(messages.noWorkspace());
      return;
    }

    const config = vscode.workspace.getConfiguration(
      "resourceNinja",
      workspaceFolder.uri,
    );
    const scopeChoice = await vscode.window.showQuickPick(
      [
        {
          label: isJapanese()
            ? "ワークスペースのリソース出力"
            : "Workspace Resource Output",
          description: getInstructionTargetLabel(config, isJapanese()),
          scope: "workspace" as const,
        },
        {
          label: isJapanese()
            ? "Global のリソース出力"
            : "Global Resource Output",
          description: getGlobalInstructionTargetLabel(
            workspaceFolder.uri,
            config,
          ),
          scope: "globalHome" as const,
        },
      ],
      {
        placeHolder: isJapanese()
          ? "開くリソース出力のスコープを選択"
          : "Select the resource output scope to open",
      },
    );

    if (!scopeChoice) {
      return;
    }

    await openInstructionFileForScope(scopeChoice.scope);
  }

  const openResourceOutputCmd = vscode.commands.registerCommand(
    "resourceNinja.openResourceOutput",
    async () => openInstructionFileWithScopePicker(),
  );

  // Command: Open workspace output (instruction file or ref catalog)
  const openInstructionFileCmd = vscode.commands.registerCommand(
    "resourceNinja.openInstructionFile",
    async () => openInstructionFileForScope("workspace"),
  );

  // Command: Open Global Resource Home output (instruction file or ref catalog)
  const openGlobalInstructionFileCmd = vscode.commands.registerCommand(
    "resourceNinja.openGlobalInstructionFile",
    async () => openInstructionFileForScope("globalHome"),
  );

  // Command: Open settings
  const openSettingsCmd = vscode.commands.registerCommand(
    "resourceNinja.openSettings",
    async () => {
      await vscode.commands.executeCommand(
        "workbench.action.openSettings",
        "@ext:yamapan.agent-resources-ninja",
      );
    },
  );

  // Command: Reset settings
  const resetSettingsCmd = vscode.commands.registerCommand(
    "resourceNinja.resetSettings",
    async () => {
      const options = [
        { label: messages.resetCache(), value: "cache" },
        { label: messages.resetAllSettings(), value: "settings" },
        { label: messages.resetAllIncludingToken(), value: "all" },
      ];

      const selected = await vscode.window.showQuickPick(options, {
        placeHolder: messages.resetSettingsPrompt(),
        title: messages.resetSettingsTitle(),
      });

      if (!selected) {
        return;
      }

      if (selected.value === "settings" || selected.value === "all") {
        const confirmation = await vscode.window.showWarningMessage(
          selected.value === "all"
            ? messages.resetConfirmAll()
            : messages.resetConfirmSettings(),
          { modal: true },
          messages.resetConfirmAction(),
        );
        if (confirmation !== messages.resetConfirmAction()) {
          return;
        }
      }

      const config = vscode.workspace.getConfiguration("resourceNinja");

      // キャッシュをクリア（GlobalStorage内のファイル削除）
      if (
        selected.value === "cache" ||
        selected.value === "settings" ||
        selected.value === "all"
      ) {
        try {
          // Recovery copies (and the markers pointing at them) survive a reset.
          for (const [name] of await vscode.workspace.fs.readDirectory(
            context.globalStorageUri,
          )) {
            if (!RECOVERY_STORAGE_FOLDERS.has(name)) {
              await vscode.workspace.fs.delete(
                vscode.Uri.joinPath(context.globalStorageUri, name),
                { recursive: true },
              );
            }
          }
        } catch {
          // フォルダが存在しない場合は無視
        }
      }

      // 設定をリセット（トークン以外）
      if (selected.value === "settings" || selected.value === "all") {
        for (const setting of RESETTABLE_RESOURCE_NINJA_SETTINGS) {
          await config.update(
            setting,
            undefined,
            vscode.ConfigurationTarget.Global,
          );
        }
      }

      // トークンもリセット（旧設定 + SecretStorage）
      if (selected.value === "all") {
        await deleteConfiguredGitHubTokens();
        await deleteStoredGitHubToken();
        await resetLegacyPlaintextPrompt();
      }

      const restart = await vscode.window.showInformationMessage(
        messages.resetComplete(),
        "Reload Window",
      );
      if (restart === "Reload Window") {
        await vscode.commands.executeCommand("workbench.action.reloadWindow");
      }
    },
  );

  const clearGitHubTokenCmd = vscode.commands.registerCommand(
    "resourceNinja.clearGitHubToken",
    clearStoredGitHubTokenWithFeedback,
  );

  const showGitHubAuthStatusCmd = vscode.commands.registerCommand(
    "resourceNinja.showGitHubAuthStatus",
    async () => {
      // 端末での gh のログインや切り替えを、キャッシュや timeout 後の待機に邪魔されず確認する。
      resetGitHubQuota();
      resetGhCliTokenState();
      const auth = await checkGitHubAuth();
      if (auth.authenticated) {
        await vscode.window.showInformationMessage(
          messages.githubAuthStatusAuthenticated(
            getGitHubAuthSourceLabel(auth.method),
          ),
        );
        return;
      }
      await showAuthHelp(auth.error);
    },
  );

  // Command: Copy URL (for Browse view)
  const copyUrlCmd = vscode.commands.registerCommand(
    "resourceNinja.copyUrl",
    async (item: SkillTreeItem) => {
      const url = item.skill
        ? await getSkillGitHubUrlAsync(
            item.skill,
            (await loadSkillIndex(context)).sources,
          )
        : item.source?.url;
      if (url) {
        await vscode.env.clipboard.writeText(url);
        await vscode.window.showInformationMessage(
          messages.copiedToClipboardWithValue(url),
        );
      } else {
        await vscode.window.showWarningMessage(
          messages.resourceUrlUnavailable(),
        );
      }
    },
  );

  // Command: Copy Path (for Installed/Local skills)
  const copyPathCmd = vscode.commands.registerCommand(
    "resourceNinja.copyPath",
    async (item: SkillTreeItem) => {
      if (item.resourceUri) {
        const path = item.resourceUri.fsPath;
        await vscode.env.clipboard.writeText(path);
        vscode.window.showInformationMessage(
          messages.copiedToClipboardWithValue(path),
        );
      }
    },
  );

  // Command: Open in Terminal (for Installed/Local skills)
  const openInTerminalCmd = vscode.commands.registerCommand(
    "resourceNinja.openInTerminal",
    async (item: SkillTreeItem) => {
      if (item.resourceUri) {
        try {
          const stat = await vscode.workspace.fs.stat(item.resourceUri);
          const cwd =
            stat.type === vscode.FileType.Directory
              ? item.resourceUri
              : vscode.Uri.file(path.dirname(item.resourceUri.fsPath));
          const terminal = vscode.window.createTerminal({
            name: `Resource: ${item.label}`,
            cwd,
          });
          terminal.show();
        } catch {
          await vscode.window.showWarningMessage(
            messages.resourceTerminalUnavailable(),
          );
        }
      }
    },
  );

  // Command: Report Bug
  const reportBugCmd = vscode.commands.registerCommand(
    "resourceNinja.reportBug",
    async () => {
      const extensionVersion =
        vscode.extensions.getExtension("yamapan.agent-resources-ninja")
          ?.packageJSON?.version || "unknown";

      const isJa = isJapanese();
      const githubAuth = await resolveGitHubToken();

      const issueTitle = isJa ? "[バグ報告] " : "[Bug] ";
      const issueBody = isJa
        ? `**問題の説明**\n` +
          `<!-- 発生したバグについて説明してください -->\n\n` +
          `**再現手順**\n` +
          `1. \n2. \n3. \n\n` +
          `**期待される動作**\n` +
          `<!-- どのような動作を期待していましたか？ -->\n\n` +
          `**実際の動作**\n` +
          `<!-- 実際に何が起こりましたか？ -->\n\n` +
          `**スクリーンショット**\n` +
          `<!-- 可能であれば、問題がわかるスクリーンショットを添付してください -->\n\n` +
          `**環境**\n` +
          `- 拡張機能バージョン: ${extensionVersion}\n` +
          `- VS Code: ${vscode.version}\n` +
          `- OS: ${process.platform}\n` +
          `- GitHub 認証ソース: ${githubAuth.source}\n`
        : `**Issue Description**\n` +
          `<!-- Please describe the bug you encountered -->\n\n` +
          `**Steps to Reproduce**\n` +
          `1. \n2. \n3. \n\n` +
          `**Expected Behavior**\n` +
          `<!-- What did you expect to happen? -->\n\n` +
          `**Actual Behavior**\n` +
          `<!-- What actually happened? -->\n\n` +
          `**Screenshots**\n` +
          `<!-- If possible, please attach screenshots that show the issue -->\n\n` +
          `**Environment**\n` +
          `- Extension Version: ${extensionVersion}\n` +
          `- VS Code: ${vscode.version}\n` +
          `- OS: ${process.platform}\n` +
          `- GitHub Credential Source: ${githubAuth.source}\n`;

      await openBugReport(issueTitle, issueBody);
    },
  );

  context.subscriptions.push(
    searchCmd,
    searchInstalledCmd,
    installCmd,
    installDefaultCmd,
    installPluginInCopilotCliCmd,
    uninstallPluginFromCopilotCliCmd,
    managePluginInClaudeCodeCmd,
    managePluginInCodexCmd,
    copyCodexRepairCommandCmd,
    uninstallPluginFromCursorCmd,
    uninstallCmd,
    checkWorkspaceSkillUpdatesCmd,
    reinstallAllCmd,
    reinstallCmd,
    reinstallResourceGroupCmd,
    ...groupMenuCmds,
    uninstallAllCmd,
    installBundleCmd,
    installPluginResourcesCmd,
    installSelectedResourcesCmd,
    installMultipleCmd,
    installSourceResourcesCmd,
    uninstallMultipleCmd,
    reinstallMultipleCmd,
    showInstalledCmd,
    refreshCmd,
    toggleBuiltInResourcesCmd,
    showBuiltInResourcesCmd,
    hideBuiltInResourcesCmd,
    toggleRemoteResourceViewModeCmd,
    filterLocalSkillsCmd,
    filterLocalSkillsActiveCmd,
    filterBrowseSkillsCmd,
    filterBrowseSkillsActiveCmd,
    refreshLocalCmd,
    refreshUserResourcesCmd,
    openUserResourceCmd,
    revealUserResourceCmd,
    copyUserResourcePathCmd,
    reinstallUserResourceCmd,
    reinstallUserResourceGroupCmd,
    deleteUserResourceCmd,
    uninstallMultipleUserCmd,
    deletePluginResourcesCmd,
    openSkillFileCmd,
    updateIndexCmd,
    updateSourceIndexCmd,
    addSourceCmd,
    webSearchCmd,
    removeSourceCmd,
    previewCmd,
    toggleFavoriteCmd,
    showFavoritesCmd,
    browseByCategoryCmd,
    showRecentCmd,
    openOnGitHubCmd,
    registerLocalSkillCmd,
    unregisterLocalSkillCmd,
    createResourceCmd,
    createSkillCmd,
    updateInstructionCmd,
    updateGlobalInstructionCmd,
    showCoexistenceStatusCmd,
    reviewRecoveryRecordsCmd,
    recomputeOwnershipCmd,
    cleanupOrphanBlockCmd,
    openResourceOutputCmd,
    openInstructionFileCmd,
    openGlobalInstructionFileCmd,
    openSettingsCmd,
    resetSettingsCmd,
    clearGitHubTokenCmd,
    showGitHubAuthStatusCmd,
    copyUrlCmd,
    copyPathCmd,
    openInTerminalCmd,
    reportBugCmd,
    openSkillFolderCmd,
    editWhenToUseCmd,
    doubleClickCmd,
    configWatcher,
    installedTreeView,
    browseTreeView,
    userResourcesTreeView,
  );

  const refreshViews = () => {
    workspaceProvider.refresh();
    userResourcesProvider.refresh();
  };

  context.subscriptions.push(
    vscode.workspace.onDidCreateFiles(() => refreshViews()),
    vscode.workspace.onDidDeleteFiles(() => refreshViews()),
  );

  // SKILL.md の変更を監視してメタデータと出力を自動更新
  // （resourcesDirectory と additionalSkillRoots の両方。設定変更時は張り直す）
  const pendingUpdates = new Map<string, NodeJS.Timeout>();
  const skillMdWatchers: vscode.Disposable[] = [];

  const handleSkillMdChange = async (uri: vscode.Uri) => {
    // Files being staged or backed up by an update are not installed skills.
    if (isSkillTransactionPath(uri.fsPath)) {
      return;
    }
    const key = uri.fsPath;

    // 既存のタイマーをクリア
    if (pendingUpdates.has(key)) {
      clearTimeout(pendingUpdates.get(key));
    }

    // 500ms のデバウンス（同じファイルへの連続保存を1回にまとめる）
    pendingUpdates.set(
      key,
      setTimeout(async () => {
        pendingUpdates.delete(key);

        // 入れ替え中のフォルダへは書き込まない（書き込むと復元が失敗する）
        const updated =
          !isBeingReplaced(uri.fsPath) &&
          !isSkillPathBusy(uri.fsPath) &&
          (await refreshSingleSkillMetadata(uri));
        if (updated) {
          // ビューを更新
          workspaceProvider.refresh();
          browseProvider.refresh();
        }

        // メタデータを持たないスキルや、一覧の掲載可否だけが変わる frontmatter の
        // 編集は updated にならないため、出力は常に生成し直す（変化がなければ書かない）。
        const autoUpdate = getConfiguredAutoUpdateInstruction(
          vscode.workspace.getConfiguration("resourceNinja"),
        );
        if (autoUpdate && workspaceFolder) {
          await updateInstructionFile(workspaceFolder.uri, context);
          workspaceProvider.refresh();
        }
      }, 500),
    );
  };

  const disposeSkillMdWatchers = () => {
    for (const watcher of skillMdWatchers.splice(0)) {
      watcher.dispose();
    }
  };

  const registerSkillMdWatchers = () => {
    disposeSkillMdWatchers();
    if (!workspaceFolder) {
      return;
    }

    const config = vscode.workspace.getConfiguration("resourceNinja");
    const skillsDir = getConfiguredSkillsDirectory(config);
    const roots = new Set([
      skillsDir,
      ...getConfiguredAdditionalSkillRoots(config),
    ]);
    for (const root of roots) {
      const watcher = vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(
          resolveConfiguredUri(workspaceFolder.uri, root, skillsDir),
          "**/SKILL.md",
        ),
      );
      watcher.onDidChange(handleSkillMdChange);
      watcher.onDidCreate(handleSkillMdChange);
      watcher.onDidDelete(handleSkillMdChange);
      skillMdWatchers.push(watcher);
    }
  };

  registerSkillMdWatchers();
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        event.affectsConfiguration("resourceNinja.resourcesDirectory") ||
        event.affectsConfiguration("resourceNinja.resourcesDirectoryPreset") ||
        event.affectsConfiguration("skillNinja.skillsDirectory") ||
        event.affectsConfiguration("skillNinja.skillsDirectoryPreset") ||
        event.affectsConfiguration("resourceNinja.additionalSkillRoots") ||
        event.affectsConfiguration("skillNinja.additionalSkillRoots")
      ) {
        registerSkillMdWatchers();
      }
    }),
    new vscode.Disposable(() => {
      disposeSkillMdWatchers();
      for (const timer of pendingUpdates.values()) {
        clearTimeout(timer);
      }
      pendingUpdates.clear();
    }),
  );
  void checkVersionAndRefreshMetadata(
    context,
    workspaceFolder?.uri,
    formatMigrated,
    runWorkspaceSkillUpgradeCheck,
  )
    .catch((error) =>
      logger.error(
        "[Resource Ninja] Startup version maintenance failed:",
        error,
      ),
    );
  if (vscode.env.remoteName === undefined) {
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    context.subscriptions.push({ dispose: () => clearTimeout(retryTimer) });
    /** Puts back copies left by a window that died mid-switch; returns the busy ones. */
    const restoreInterrupted = async (records: WorkspaceRecoveryRecord[]) => {
      const restored: string[] = [];
      const busy: WorkspaceRecoveryRecord[] = [];
      for (const record of records) {
        try {
          const result = await restoreInterruptedSwap(
            record,
            (target, task) => withSkillFolderLock(target, task, undefined, record.backup),
            () => removeSharedRecoveryMarker(record.target, record.backup),
          );
          if (result === "restored") {
            restored.push(path.basename(record.target));
          }
        } catch (error) {
          if (error instanceof Error && error.name === "SkillFolderBusyError") {
            busy.push(record);
          }
          logger.warn("[Workspace update] Interrupted update was not restored", error);
        }
      }
      if (restored.length) {
        workspaceProvider.refresh();
        userResourcesProvider.refresh();
        void vscode.window.showInformationMessage(
          messages.recoveryRestored(sanitizeWorkspaceUpdateDisplayText(restored.join(", "), 500)),
        );
      }
      return busy;
    };
    void collectRecoveryRecords().then(async (found) => {
      const busy = await restoreInterrupted(found.records);
      if (busy.length) {
        // A dead window's folder lock can be reclaimed after a minute.
        retryTimer = setTimeout(() => void restoreInterrupted(busy), 75_000);
      }
      const { records, incomplete } = await collectRecoveryRecords();
      if (incomplete) {
        logger.warn("[Workspace update] Recovery record inspection was incomplete");
        void vscode.window.showWarningMessage(messages.recoveryInspectionIncomplete());
      }
      if (!records.length) { return; }
      const review = messages.recoveryReviewAction();
      const action = await vscode.window.showWarningMessage(
        messages.recoveryFound(records.length),
        review,
      );
      if (action === review) {
        await reviewRecoveryRecords();
      }
    }).catch((error) => {
      logger.warn("[Workspace update] Recovery record inspection failed", error instanceof Error ? error.name : "");
      void vscode.window.showWarningMessage(
        isJapanese() ? "復旧記録を確認できませんでした。ファイルは変更していません。" : "Recovery records could not be inspected. No files were changed.",
      );
    });
  }
  void runWorkspaceSkillUpdateCheck(false).catch((error) =>
    logger.error("[Resource Ninja] Scheduled workspace update check failed:", error),
  );
  return {
    getAgentNinjaBeacon: () => getPublishedSelfBeacon(context),
  };
}

/**
 * バージョンアップ時にメタデータを再抽出し、スキルの差分を確認
 * 拡張機能のバージョンが変わった場合、インストール済みスキルの whenToUse を再抽出
 * 設定に応じて差分を確認し、置換前に承認を求める
 */
async function checkVersionAndRefreshMetadata(
  context: vscode.ExtensionContext,
  workspaceUri: vscode.Uri | undefined,
  formatMigrated: boolean = false,
  checkChangedSkills?: (
    workspace: vscode.Uri,
    mode: "prompt" | "always",
  ) => Promise<boolean>,
): Promise<void> {
  if (!workspaceUri) return;

  const LAST_VERSION_KEY = "resourceNinja.lastVersion";
  const lastVersion = context.globalState.get<string>(LAST_VERSION_KEY);

  // フォーマットがマイグレーションされた場合は、インストラクションファイルを更新
  if (formatMigrated) {
    logger.info(
      "[Resource Ninja] Format migrated, updating instruction file...",
    );
    try {
      await updateInstructionFile(workspaceUri, context);
      vscode.window.showInformationMessage(
        isJapanese()
          ? "出力フォーマット設定が更新されました。リソース出力を新フォーマットで再生成しました。"
          : "Output format setting migrated. Regenerated resource output with the new format.",
      );
    } catch (error) {
      logger.error(
        "[Resource Ninja] Failed to update resource output after format migration:",
        error,
      );
    }
  }

  if (lastVersion === EXTENSION_VERSION) {
    // バージョンが同じなら何もしない
    return;
  }

  logger.info(
    `[Resource Ninja] Version changed: ${lastVersion || "none"} → ${EXTENSION_VERSION}`,
  );

  // バージョンを更新
  await context.globalState.update(LAST_VERSION_KEY, EXTENSION_VERSION);

  // 初回起動（lastVersion がない）の場合はスキップ
  if (!lastVersion) {
    logger.info("[Resource Ninja] First activation, skipping metadata refresh");
    return;
  }

  // インストール済みスキルを取得
  const installedSkills = await getInstalledSkillsWithMeta(workspaceUri);
  const remoteSkillCount = installedSkills.filter((s) =>
    isRemoteInstalledSkillMeta(s),
  ).length;

  // スキル自動更新設定を確認
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const autoUpdateSkills = getConfiguredAutoUpdateResourcesOnUpgrade(config);

  // 差分の確認画面を待たずにメタデータを再抽出する。
  try {
    const updatedCount = await refreshSkillMetadata(workspaceUri);

    if (updatedCount > 0) {
      logger.info(
        `[Resource Ninja] Refreshed metadata for ${updatedCount} skills`,
      );

      // instruction ファイルを更新
      const autoUpdate = getConfiguredAutoUpdateInstruction(config);

      if (autoUpdate) {
        await updateInstructionFile(workspaceUri, context);
        logger.info("[Resource Ninja] Instruction file updated");
      }

      // 通知
      vscode.window.showInformationMessage(
        isJapanese()
          ? `v${EXTENSION_VERSION} にアップデートしました。${updatedCount} 個のスキルのメタデータを更新しました。`
          : `Updated to v${EXTENSION_VERSION}. Refreshed metadata for ${updatedCount} skill(s).`,
      );
    }
  } catch (error) {
    logger.error("[Resource Ninja] Failed to refresh metadata:", error);
  }

  if (remoteSkillCount > 0 && autoUpdateSkills !== "never") {
    try {
      await checkChangedSkills?.(
        workspaceUri,
        autoUpdateSkills === "always" ? "always" : "prompt",
      );
    } catch (error) {
      logger.error("[Resource Ninja] Failed to check changed skills:", error);
    }
  }
}

/**
 * スキル更新の確認ダイアログを表示
 */
async function promptForSkillUpdate(skillCount: number): Promise<boolean> {
  const message = isJapanese()
    ? `配布元に変更のある ${skillCount} 個のリモートスキルがあります。変更分だけ更新しますか？保存済みのローカル編集や未保存の項目はスキップします。共有・同期の検出は完全ではありません。`
    : `${skillCount} remote skill(s) have upstream changes. Update only the changed skills? Saved local edits and unsaved files are skipped. Sharing and synchronization detection is incomplete.`;

  const result = await vscode.window.showInformationMessage(
    message,
    { modal: false },
    isJapanese() ? "更新する" : "Update",
    isJapanese() ? "スキップ" : "Skip",
  );

  return result === (isJapanese() ? "更新する" : "Update");
}

/**
 * 出力設定のマイグレーション
 * v0.8.3 で命名を変更:
 *   - markdown → legacy
 *   - compressed-index → compact
 *   - markdown-with-index → full
 * v0.2.20 で Ref 切り替えを分離:
 *   - outputFormat = ref → useRefOutput = true + outputFormat = full
 * @returns マイグレーションが行われた場合は true
 */
async function migrateOutputFormatSetting(
  workspaceUri: vscode.Uri | undefined,
): Promise<boolean> {
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const inspected = config.inspect<string>("outputFormat");
  const useRefInspected = config.inspect<boolean>("useRefOutput");

  // マイグレーションマップ（旧値 → 新値）
  const migrationMap: Record<string, string> = {
    markdown: "legacy",
    "compressed-index": "compact",
    "markdown-with-index": "full",
  };

  let migrated = false;
  const targets: Array<{
    outputFormatValue: string | undefined;
    useRefOutputValue: boolean | undefined;
    target: vscode.ConfigurationTarget;
    targetConfig: vscode.WorkspaceConfiguration;
  }> = [
    {
      outputFormatValue: inspected?.globalValue,
      useRefOutputValue: useRefInspected?.globalValue,
      target: vscode.ConfigurationTarget.Global,
      targetConfig: config,
    },
    {
      outputFormatValue: inspected?.workspaceValue,
      useRefOutputValue: useRefInspected?.workspaceValue,
      target: vscode.ConfigurationTarget.Workspace,
      targetConfig: config,
    },
  ];

  if (workspaceUri) {
    targets.push({
      outputFormatValue: inspected?.workspaceFolderValue,
      useRefOutputValue: useRefInspected?.workspaceFolderValue,
      target: vscode.ConfigurationTarget.WorkspaceFolder,
      targetConfig: vscode.workspace.getConfiguration(
        "resourceNinja",
        workspaceUri,
      ),
    });
  }

  for (const {
    outputFormatValue,
    useRefOutputValue,
    target,
    targetConfig,
  } of targets) {
    if (!outputFormatValue) {
      continue;
    }

    if (outputFormatValue === "ref") {
      if (useRefOutputValue !== true) {
        await targetConfig.update("useRefOutput", true, target);
      }
      await targetConfig.update("outputFormat", "full", target);
      logger.info(
        `[Resource Ninja] Migrated output settings (${vscode.ConfigurationTarget[target]}): outputFormat ref → useRefOutput true + outputFormat full`,
      );
      migrated = true;
      continue;
    }

    if (!migrationMap[outputFormatValue]) {
      continue;
    }

    const newValue = normalizeInlineOutputFormat(outputFormatValue);
    if (newValue === outputFormatValue) {
      continue;
    }
    await targetConfig.update("outputFormat", newValue, target);
    logger.info(
      `[Resource Ninja] Migrated outputFormat (${vscode.ConfigurationTarget[target]}): ${outputFormatValue} → ${newValue}`,
    );
    migrated = true;
  }

  return migrated;
}

export async function deactivate(): Promise<void> {
  if (activeExtensionContext) {
    await clearBeacon(activeExtensionContext);
  }
}
