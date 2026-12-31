// スキルインストール機能
// GitHub からスキルをダウンロードしてワークスペースに配置

import * as path from "path";
import { randomUUID } from "node:crypto";
import * as vscode from "vscode";
import {
  Skill,
  getResourceKind,
  loadSkillIndex,
  Source,
  getSourceBranch,
  RETIRED_SOURCE_ALIASES,
} from "./skillIndex";
import { isJapanese, messages } from "./i18n";
import {
  getGitHubToken,
  hasClearableGitHubToken,
  resolveGitHubToken,
} from "./githubAuth";
import { fetchGitHubWithOptionalAuthRetry } from "./githubFetch";
import {
  classifyRevision,
  createRevisionResolver,
  fileMatchesGitBlob,
  HASH_IN_MEMORY_LIMIT_BYTES,
  matchesGitBlob,
  MAX_SKILL_FILE_BYTES,
  MAX_SKILL_TOTAL_BYTES,
  type RevisionResolver,
  type RevisionStatus,
  type RevisionTarget,
  type SourceRevision,
} from "./resourceRevision";
import { mergeScannedDescription } from "./sourceUpdateReconcile";
import { normalizeTextBytes } from "./localContent";
import { resetGitHubCredentialBlocklist } from "./githubCredentialBlocklist";
import {
  containsHttpStatus,
  createGitHubResponseError,
  getPublicRepoFallback,
  getTransientGitHubFailure,
  type TransientGitHubFailure,
} from "./githubResponse";
import {
  GitHubDirectoryEntry,
  partitionGitHubDirectoryEntries,
  resolveSymlinkTargetPath,
} from "./githubDirectoryTraversal";
import {
  DEFAULT_GLOBAL_HOME_DIRECTORY,
  getConfiguredAdditionalSkillRoots,
  getConfiguredSkillsDirectory,
  getConfiguredGlobalHomeDirectory,
  getConfiguredUserAgentsDirectory,
  getConfiguredUserInstructionsDirectory,
  getConfiguredUserPromptsDirectory,
  getConfiguredWorkspaceAgentsDirectory,
  getConfiguredWorkspaceHooksDirectory,
  getConfiguredWorkspaceInstructionsDirectory,
  getConfiguredWorkspaceMcpDirectory,
  getConfiguredWorkspacePromptsDirectory,
  getRelativeSkillsPathForWorkspace,
  resolveConfiguredUri,
  resolveSkillsDirectoryUri,
} from "./customizationPaths";
import {
  detectResourceKindFromPath,
  getPluginRootFromManifestPath,
  getPluginOwnedHookInstallFileName,
  getPluginOwnedInstallFileName,
  getPluginRootFsPathFromManifestPath,
  getResourceMetadataPath,
  isHookConfigFilePath,
  isOwnMetadataSidecarFileName,
  sanitizeResourceInstallName,
} from "./resourceKinds";
import { getVsCodeUserDataPath } from "./userDataPaths";
import {
  beginSkillPathOperation,
  isContainedPath,
  isDeletableWithin,
  isRealPathStrictlyInside,
  isSafePathSegment,
  isSkillInstallBlocked,
  isSkillPathBusy,
  removeUnderSkillFolderLock,
  runWithSkillFolderLock,
  snapshotForRemoval,
} from "./pathSafety";
import {
  collectPluginLocationKeysForRemoval,
  removePluginLocations,
  supportsPluginLocations,
} from "./pluginLocations";
import { encodeGitHubPathForUrl, encodeGitRefForPath } from "./gitHubRefSafety";
import { logger } from "./logger";
import { synchronizeSkillGitignore } from "./gitignoreManager";
import { openBugReport as openBugReportIssue } from "./bugReport";
import {
  HookConfigUpdateResult,
  restoreHookConfigFromBackup,
  updateHookConfigForInstall,
  updateHookConfigForUninstall,
} from "./hookConfigManager";
import {
  McpConfigUpdateResult,
  updateMcpConfigForInstall,
} from "./mcpConfigManager";
import {
  HarnessInstallScope,
  HarnessInstructionDeferredError,
  applyCodexInstructionsLink,
  convertInstructionForClaudeRule,
  getCodexGuidanceFiles,
  getHarnessInstructionDirectory,
  isCodexHarnessScope,
  isHarnessInstallScope,
  reconcileCodexInstructionsLinkAfterRemoval,
  type CodexLinkPlan,
} from "./harnessInstructions";
import { createVsCodeHarnessFileSystem } from "./harnessInstructionsFs";

export type InstallTargetScope =
  | "workspace"
  | "userData"
  | "globalHome"
  | "custom"
  | HarnessInstallScope;

export interface InstallSkillOptions {
  targetScope?: InstallTargetScope;
  customTargetUri?: vscode.Uri;
  expectedReferenceTarget?: vscode.Uri;
  suppressRecoveryPrompt?: boolean;
  /** Descriptions of the copy a reinstall removed, so its translation is kept. */
  previousDescriptions?: Pick<Skill, "description" | "description_ja">;
  /** Claude rules only: install an instruction whose `applyTo` cannot be converted as an always-loaded rule. */
  claudeAlwaysOnWhenDeferred?: boolean;
  mcpInstallMode?: "copyOnly" | "mergeIntoWorkspace";
  confirmMcpServerOverwrite?: (
    serverKeys: string[],
    configUri: vscode.Uri,
  ) => Promise<string[]>;
}

export interface HarnessLinkOutcome {
  action: CodexLinkPlan["action"];
  blockedReason?: CodexLinkPlan["blockedReason"];
  agentsPath: string;
  overridePath: string;
}

export interface InstallSkillResult {
  /**
   * Where the install actually wrote. Callers that register the destination read
   * it from here instead of recomputing it, because the configuration can change
   * while the install is in progress.
   */
  destinationUri: vscode.Uri;
  /**
   * The download failures the install already reported to the user, carried on
   * the result so a caller can tell a clean install from one that left content
   * missing. Absent when nothing failed.
   */
  errors?: string[];
  /** Set when retrying may fix every download failure above. */
  transientCause?: TransientGitHubFailure;
  hookConfigUpdate?: HookConfigUpdateResult;
  mcpConfigUpdate?: McpConfigUpdateResult;
  /** Codex only: what happened to the AGENTS.md link. */
  harnessLink?: HarnessLinkOutcome;
}

/**
 * SKILL.md の実体を取得できず、生成テンプレートだけが残った状態。
 * 呼び出し元の既存 try/catch がそのまま失敗として数えられるように例外で表す。
 */
export class SkillInstallIncompleteError extends Error {
  /** Offers to reinstall or delete the copy; run after the folder lock is released. */
  recover?: () => Promise<InstallSkillResult>;
  /** Set when only transient failures left the copy incomplete, so Retry is offered. */
  rootCauseKind?: TransientGitHubFailure;

  constructor(
    public readonly skillName: string,
    public readonly skillPath: string,
  ) {
    super(`Skill install incomplete: ${skillName}`);
    this.name = "SkillInstallIncompleteError";
  }
}

export class SkillNotFoundHandledError extends Error {
  constructor(skillName: string) {
    super(`Skill not found: ${skillName}`);
    this.name = "SkillNotFoundHandledError";
  }
}

export function isSkillNotFoundHandledError(
  error: unknown,
): error is SkillNotFoundHandledError {
  return error instanceof SkillNotFoundHandledError;
}

export function isSkillInstallIncompleteError(
  error: unknown,
): error is SkillInstallIncompleteError {
  return error instanceof SkillInstallIncompleteError;
}

export interface UninstallOptions {
  /** Delete for good, for environments without a trash (after confirmation). */
  permanently?: boolean;
}

export interface UninstallSkillResult {
  hookConfigUpdate?: HookConfigUpdateResult;
}

export type JsonObjectReadResult<T extends Record<string, unknown>> =
  | { status: "loaded"; value: T }
  | { status: "missing" }
  | { status: "unreadable"; error: unknown }
  | { status: "invalid"; error: unknown };

export function isFileNotFoundError(error: unknown): boolean {
  const code = (error as { code?: unknown } | undefined)?.code;
  if (code === "ENOENT" || code === "FileNotFound") {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error);
  return /(?:ENOENT|FileNotFound)/i.test(message);
}

/** Windows editors may add one, and `JSON.parse` rejects it. */
function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, "");
}

export async function readJsonObject<T extends Record<string, unknown>>(
  uri: vscode.Uri,
): Promise<JsonObjectReadResult<T>> {
  let content: Uint8Array;
  try {
    content = await vscode.workspace.fs.readFile(uri);
  } catch (error) {
    return isFileNotFoundError(error)
      ? { status: "missing" }
      : { status: "unreadable", error };
  }

  try {
    const value: unknown = JSON.parse(
      stripBom(Buffer.from(content).toString("utf-8")),
    );
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return {
        status: "invalid",
        error: new TypeError("Expected a JSON object"),
      };
    }
    return { status: "loaded", value: value as T };
  } catch (error) {
    return { status: "invalid", error };
  }
}

function getParentDirectoryUri(resourceUri: vscode.Uri): vscode.Uri {
  return vscode.Uri.file(path.dirname(resourceUri.fsPath));
}

async function uriExists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch (error) {
    if (isFileNotFoundError(error)) {
      return false;
    }
    throw error;
  }
}

/**
 * Deleting the wrong directory is worse than a failed cleanup, so a target that
 * escapes the root the caller is allowed to touch is refused instead of deleted.
 */
function isDeleteTargetAllowed(
  targetUri: vscode.Uri,
  allowedRootUri: vscode.Uri,
  operation: string,
): boolean {
  if (
    isDeletableWithin(allowedRootUri.fsPath, targetUri.fsPath) &&
    isRealPathStrictlyInside(allowedRootUri.fsPath, targetUri.fsPath)
  ) {
    return true;
  }
  logger.error(
    `[Resource Ninja] Refused ${operation}: ${targetUri.fsPath} resolves outside ${allowedRootUri.fsPath}`,
  );
  return false;
}

function assertRealPathStrictlyInside(
  targetUri: vscode.Uri,
  allowedRootUri: vscode.Uri,
  operation: string,
): void {
  if (
    isContainedPath(allowedRootUri.fsPath, targetUri.fsPath) &&
    isRealPathStrictlyInside(allowedRootUri.fsPath, targetUri.fsPath)
  ) {
    return;
  }
  throw new Error(
    `Refused ${operation}: ${targetUri.fsPath} resolves outside ${allowedRootUri.fsPath}`,
  );
}

async function deleteUriIfCreated(
  uri: vscode.Uri,
  existedBeforeInstall: boolean,
  recursive: boolean,
  allowedRootUri: vscode.Uri,
): Promise<void> {
  if (existedBeforeInstall) {
    return;
  }
  if (!isDeleteTargetAllowed(uri, allowedRootUri, "install rollback delete")) {
    return;
  }
  try {
    await vscode.workspace.fs.delete(uri, { recursive });
  } catch {
    // Cleanup failure should not hide the install error.
  }
}

async function deleteDirectoryIfCreatedAndEmpty(
  uri: vscode.Uri,
  existedBeforeInstall: boolean,
): Promise<void> {
  if (existedBeforeInstall) {
    return;
  }
  try {
    const entries = await vscode.workspace.fs.readDirectory(uri);
    if (entries.length === 0) {
      await vscode.workspace.fs.delete(uri);
    }
  } catch {
    // Cleanup failure should not hide the install error.
  }
}

function getHookConfigRootUri(
  workspaceUri: vscode.Uri,
  config: vscode.WorkspaceConfiguration,
  hookReadmeUri: vscode.Uri,
  options: InstallSkillOptions = {},
): vscode.Uri {
  if (
    options.targetScope === "globalHome" ||
    options.targetScope === "userData"
  ) {
    return resolveConfiguredUri(
      workspaceUri,
      getConfiguredGlobalHomeDirectory(config),
      DEFAULT_GLOBAL_HOME_DIRECTORY,
    );
  }

  if (options.targetScope === "custom" && options.customTargetUri) {
    return options.customTargetUri;
  }

  if (hookReadmeUri.fsPath.startsWith(workspaceUri.fsPath)) {
    return workspaceUri;
  }

  return getParentDirectoryUri(getParentDirectoryUri(hookReadmeUri));
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, "\n");
}

interface GitHubRepositoryRef {
  owner: string;
  repo: string;
  repoUrl: string;
}

interface GitHubContentRef extends GitHubRepositoryRef {
  branch: string;
  remotePath: string;
}

function normalizeOwnerRepo(value: string): string {
  return value
    .trim()
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "");
}

function extractRepositoryRefFromGitHubUrl(
  url: string | undefined,
): GitHubRepositoryRef | undefined {
  if (!url) {
    return undefined;
  }

  const match = url.match(/github\.com\/([^/]+)\/([^/]+)/i);
  if (!match) {
    return undefined;
  }

  const owner = match[1];
  const repo = match[2].replace(/\.git$/i, "");
  return {
    owner,
    repo,
    repoUrl: `https://github.com/${owner}/${repo}`,
  };
}

function extractContentRefFromRawUrl(
  rawUrl: string | undefined,
): GitHubContentRef | undefined {
  if (!rawUrl) {
    return undefined;
  }

  const match = rawUrl.match(
    /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i,
  );
  if (!match) {
    return undefined;
  }

  const [, owner, repo, branch, remotePath] = match;
  return {
    owner,
    repo,
    branch,
    remotePath,
    repoUrl: `https://github.com/${owner}/${repo}`,
  };
}

function extractContentRefFromGitHubUrl(
  url: string | undefined,
): GitHubContentRef | undefined {
  if (!url) {
    return undefined;
  }

  const match = url.match(
    /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/(blob|tree)\/([^/]+)\/(.+)$/i,
  );
  if (!match) {
    return undefined;
  }

  const [, owner, rawRepo, , branch, remotePath] = match;
  const repo = rawRepo.replace(/\.git$/i, "");
  return {
    owner,
    repo,
    branch,
    remotePath,
    repoUrl: `https://github.com/${owner}/${repo}`,
  };
}

function findSourceByRepository(
  skill: Skill,
  sources: Source[],
): Source | undefined {
  const directSource = sources.find(
    (candidate) => candidate.id === skill.source,
  );
  if (directSource) {
    return directSource;
  }

  if (!skill.source.includes("/")) {
    return undefined;
  }

  const ownerRepo = normalizeOwnerRepo(skill.source).toLowerCase();
  return sources.find((candidate) => {
    const repoRef = extractRepositoryRefFromGitHubUrl(candidate.url);
    if (!repoRef) {
      return false;
    }
    return `${repoRef.owner}/${repoRef.repo}`.toLowerCase() === ownerRepo;
  });
}

function buildSkillNotFoundMessage(skillName: string, token?: string): string {
  return token
    ? messages.skillDownloadNotFoundWithAuth(skillName)
    : messages.skillDownloadNotFoundNoAuth(skillName);
}

function buildSkillNotFoundPossibleCause(hasToken: boolean): string {
  return hasToken
    ? "The resource index path may be outdated, or the configured GitHub authentication may not have Contents: read access to the repository."
    : "The resource index path may be outdated. If the repository is private, GitHub authentication with Contents: read access is required.";
}

async function handleSkillNotFound(
  skillPath: vscode.Uri,
  allowedRootUri: vscode.Uri,
  skill: Skill,
  source: Source | undefined,
  failedUrl: string,
  token: string | undefined,
  suppressRecoveryPrompt: boolean,
): Promise<never> {
  if (isDeleteTargetAllowed(skillPath, allowedRootUri, "install cleanup")) {
    try {
      await vscode.workspace.fs.delete(skillPath, { recursive: true });
    } catch {
      // Cleanup failure should not hide the original download error.
    }
  }

  if (!suppressRecoveryPrompt) {
    const openSettings = messages.openSettings();
    const updateIndex = messages.actionUpdateIndex();
    const reportBug = messages.actionReportBug();
    const clearStoredToken = messages.actionClearStoredGitHubToken();
    const hasStoredToken = await hasClearableGitHubToken();
    // Not awaited: the install holds the folder lock until this function returns.
    void Promise.resolve(
      vscode.window.showErrorMessage(
        buildSkillNotFoundMessage(skill.name, token),
        openSettings,
        updateIndex,
        reportBug,
        ...(hasStoredToken ? [clearStoredToken] : []),
      ),
    )
      .then(async (choice) => {
        if (choice === openSettings) {
          await vscode.commands.executeCommand(
            "workbench.action.openSettings",
            "resourceNinja.githubToken",
          );
        } else if (choice === updateIndex) {
          await vscode.commands.executeCommand("resourceNinja.updateIndex");
        } else if (choice === reportBug) {
          await openBugReport(
            skill,
            source,
            failedUrl,
            "404 Not Found",
            Boolean(token),
          );
        } else if (choice === clearStoredToken) {
          await vscode.commands.executeCommand("resourceNinja.clearGitHubToken");
        }
      })
      .catch((error) =>
        logger.warn("[Resource Ninja] Failed to handle the not-found action:", error),
      );
  }

  throw new SkillNotFoundHandledError(skill.name);
}

function createSyntheticSource(
  skill: Skill,
  repoRef: GitHubRepositoryRef,
  branch?: string,
): Source {
  return {
    id: skill.source,
    name: repoRef.repo,
    url: repoRef.repoUrl,
    type: "github",
    branch,
    description: skill.description || skill.name,
    description_ja: skill.description_ja,
  };
}

async function readSkillMetaIfExists(
  metaPath: vscode.Uri,
): Promise<Partial<SkillMeta> | undefined> {
  const result = await readJsonObject<Partial<SkillMeta>>(metaPath);
  if (result.status === "missing") {
    return undefined;
  }
  if (result.status !== "loaded") {
    throw result.error;
  }
  stripSkillMetaLocalPaths(result.value);
  return result.value;
}

/**
 * `.skill-meta.json` fields that name a location on this machine. They are
 * recomputed on every scan, so a value read back from the file is never merged:
 * the file itself can arrive from a third-party repository.
 */
export const SKILL_META_LOCAL_PATH_FIELDS = [
  "skillFilePath",
  "relativePath",
] as const;

/**
 * Drops every field listed above from a sidecar that was just read. A path only
 * ever comes from where the scan actually found the file, never from content.
 * Display fields of the wrong type are dropped too, so they cannot crash search,
 * sorting or the views. Returns whether a path field had to be removed.
 */
export function stripSkillMetaLocalPaths(
  meta: Record<string, unknown> | undefined,
): boolean {
  if (!meta) {
    return false;
  }
  for (const field of ["name", "source", "description", "description_ja"]) {
    if (field in meta && typeof meta[field] !== "string") {
      delete meta[field];
    }
  }
  if ("categories" in meta) {
    meta.categories = Array.isArray(meta.categories)
      ? meta.categories.filter((category) => typeof category === "string")
      : [];
  }
  let removed = false;
  for (const field of SKILL_META_LOCAL_PATH_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(meta, field)) {
      delete meta[field];
      removed = true;
    }
  }
  return removed;
}

function mergeSkillMeta(
  existingMeta: Partial<SkillMeta> | undefined,
  nextMeta: SkillMeta,
): SkillMeta {
  const carriedOverMeta: Partial<SkillMeta> = { ...(existingMeta ?? {}) };
  for (const field of SKILL_META_LOCAL_PATH_FIELDS) {
    delete carriedOverMeta[field];
  }

  return {
    ...carriedOverMeta,
    ...nextMeta,
  };
}

interface ResourceInstallMeta extends Record<string, unknown> {
  kind: string;
  name: string;
  source: string;
  description: string;
  description_ja?: string;
  categories?: string[];
  remotePath: string;
  installedAt: string;
  sourceRevision?: SourceRevision;
  incomplete?: boolean;
  reinstallDisabled?: boolean;
  reinstallDisabledReason?: string;
  reinstallDisabledAt?: string;
  pluginRoot?: string;
  pluginManifestPath?: string;
  pluginManifestKind?: string;
}

function getResourceMetadataUri(
  resourceUri: vscode.Uri,
  kind: ReturnType<typeof getResourceKind>,
): vscode.Uri {
  return vscode.Uri.file(
    path.normalize(getResourceMetadataPath(resourceUri.fsPath, kind)),
  );
}

async function writeNewReferenceFile(uri: vscode.Uri, content: Uint8Array): Promise<void> {
  const staged = vscode.Uri.joinPath(uri, "..", `.resource-ninja-${randomUUID()}.tmp`);
  let stagedExists = false;
  try {
    await vscode.workspace.fs.writeFile(staged, content);
    stagedExists = true;
    await vscode.workspace.fs.rename(staged, uri, { overwrite: false });
    stagedExists = false;
  } finally {
    if (stagedExists) {
      await vscode.workspace.fs.delete(staged);
    }
  }
}

async function writeResourceInstallMetadata(
  resourceUri: vscode.Uri,
  skill: Skill,
  sourceRevision?: SourceRevision,
  previousDescriptions?: InstallSkillOptions["previousDescriptions"],
): Promise<void> {
  const kind = getResourceKind(skill);
  if (kind === "skill") {
    return;
  }

  const metadataUri = getResourceMetadataUri(resourceUri, kind);
  if (kind === "reference") {
    await assertReferenceTargetAvailable(metadataUri, skill);
  }
  const existingResult =
    await readJsonObject<Partial<ResourceInstallMeta>>(metadataUri);
  if (
    existingResult.status === "unreadable" ||
    existingResult.status === "invalid"
  ) {
    throw existingResult.error;
  }
  const existingMeta =
    existingResult.status === "loaded" ? existingResult.value : {};
  stripSkillMetaLocalPaths(existingMeta);
  const { description_ja } = mergeScannedDescription(
    existingResult.status === "loaded"
      ? {
          description: existingMeta.description ?? "",
          description_ja: existingMeta.description_ja,
        }
      : previousDescriptions,
    { description: skill.description, description_ja: skill.description_ja },
    false,
  );
  const meta: ResourceInstallMeta = {
    ...existingMeta,
    kind,
    name: skill.name,
    source: normalizeSkillMetaSource({
      source: skill.source,
      remotePath: skill.path,
    }),
    description: skill.description,
    description_ja,
    categories: skill.categories,
    remotePath: skill.path,
    installedAt: new Date().toISOString(),
    sourceRevision,
    pluginRoot: skill.pluginRoot,
    pluginManifestPath: skill.pluginManifestPath,
    pluginManifestKind: skill.pluginManifestKind,
  };
  const content = Buffer.from(JSON.stringify(meta, null, 2), "utf-8");
  if (kind === "reference") {
    await writeNewReferenceFile(metadataUri, content);
  } else {
    await vscode.workspace.fs.writeFile(metadataUri, content);
  }
}

async function deleteResourceInstallMetadata(
  resourceUri: vscode.Uri,
  kind: ReturnType<typeof getResourceKind>,
): Promise<void> {
  try {
    await vscode.workspace.fs.delete(getResourceMetadataUri(resourceUri, kind));
  } catch {
    // Older installs may not have sidecar metadata.
  }
}

async function assertReferenceTargetAvailable(
  targetUri: vscode.Uri,
  skill: Skill,
): Promise<void> {
  if (!(await uriExists(targetUri))) {
    return;
  }
  throw new Error(
    messages.referenceInstallConflict(skill.name, targetUri.fsPath),
  );
}

/** Matches its recorded baseline or the file just installed, line endings aside. */
async function isUneditedLegacyFile(
  legacyUri: vscode.Uri,
  targetUri: vscode.Uri,
  metadata: Partial<ResourceInstallMeta>,
): Promise<boolean> {
  const legacy = await vscode.workspace.fs.readFile(legacyUri);
  const normalized = normalizeTextBytes(legacy, legacyUri.fsPath);
  const baseline = metadata.sourceRevision;
  if (
    baseline?.kind === "blob" &&
    (matchesGitBlob(legacy, baseline.contentSha) ||
      matchesGitBlob(normalized, baseline.contentSha))
  ) {
    return true;
  }
  const installed = normalizeTextBytes(
    await vscode.workspace.fs.readFile(targetUri),
    targetUri.fsPath,
  );
  return Buffer.from(normalized).equals(Buffer.from(installed));
}

export async function removeOwnedLegacyPluginResource(
  targetUri: vscode.Uri,
  skill: Skill,
): Promise<void> {
  const kind = getResourceKind(skill);
  if (
    !skill.pluginRoot ||
    (kind !== "hook" &&
      kind !== "agent" &&
      kind !== "instruction" &&
      kind !== "prompt")
  ) {
    return;
  }
  const originalFileName = path.posix.basename(skill.path.replace(/\\/g, "/"));
  if (path.basename(targetUri.fsPath) === originalFileName) {
    return;
  }
  const legacyUri = vscode.Uri.joinPath(
    getParentDirectoryUri(targetUri),
    originalFileName,
  );
  try {
    const metadataUri = getResourceMetadataUri(legacyUri, kind);
    const metadata = JSON.parse(
      Buffer.from(await vscode.workspace.fs.readFile(metadataUri)).toString(
        "utf8",
      ),
    ) as Partial<ResourceInstallMeta>;
    if (
      metadata.kind !== kind ||
      metadata.source !==
        normalizeSkillMetaSource({
          source: skill.source,
          remotePath: skill.path,
        }) ||
      metadata.remotePath !== skill.path ||
      metadata.pluginRoot !== skill.pluginRoot
    ) {
      return;
    }
    if (!(await isUneditedLegacyFile(legacyUri, targetUri, metadata))) {
      logger.warn(
        `[Resource Ninja] Kept ${legacyUri.fsPath}: it could not be confirmed unedited.`,
      );
      void vscode.window.showWarningMessage(
        messages.legacyPluginFileKept(legacyUri.fsPath),
      );
      return;
    }
    await vscode.workspace.fs.delete(legacyUri, { useTrash: true });
    await vscode.workspace.fs.delete(metadataUri, { useTrash: true });
    logger.info(
      `[Resource Ninja] Migrated owned plugin resource from ${legacyUri.fsPath} to ${targetUri.fsPath}`,
    );
  } catch {
    // Missing or unowned legacy files are never removed.
  }
}

function getInstallFileName(skill: Skill, fileName: string): string {
  const pluginHookFileName = getPluginOwnedHookInstallFileName({
    kind: getResourceKind(skill),
    source: skill.source,
    pluginRoot: skill.pluginRoot,
    resourcePath: skill.path,
    fileName,
  });
  if (pluginHookFileName !== fileName) {
    return pluginHookFileName;
  }
  const pluginOwnedFileName = getPluginOwnedInstallFileName({
    kind: getResourceKind(skill),
    pluginRoot: skill.pluginRoot,
    fileName,
  });
  if (pluginOwnedFileName !== fileName) {
    return pluginOwnedFileName;
  }
  if (getResourceKind(skill) !== "mcp") {
    return fileName;
  }

  const normalizedFileName = fileName.replace(/^\./, "");
  if (normalizedFileName.toLowerCase() !== "mcp.json") {
    return fileName;
  }

  return `${sanitizeResourceInstallName(skill.source)}-${normalizedFileName}`;
}

function getPluginInstallRootName(skill: Skill): string {
  return sanitizeResourceInstallName(
    skill.name || skill.pluginRoot || "plugin",
  );
}

export function getResourceTargetUri(
  workspaceUri: vscode.Uri,
  config: vscode.WorkspaceConfiguration,
  skill: Skill,
  options: InstallSkillOptions = {},
): vscode.Uri {
  const kind = getResourceKind(skill);
  const targetScope = options.targetScope || "workspace";
  const normalizedRemotePath = skill.path.replace(/\\/g, "/");
  const fileName = getInstallFileName(
    skill,
    path.posix.basename(normalizedRemotePath),
  );
  const isHookConfigFile =
    kind === "hook" && isHookConfigFilePath(normalizedRemotePath);
  const resourceFolderName = sanitizeResourceInstallName(
    kind === "skill"
      ? skill.name
      : path.posix.basename(path.posix.dirname(normalizedRemotePath)) ||
          skill.name,
  );

  if (isHarnessInstallScope(targetScope)) {
    if (kind !== "instruction") {
      throw new Error(
        `Codex and Claude Code destinations accept instructions only: ${skill.name}`,
      );
    }
    if (!isSafePathSegment(fileName)) {
      throw new Error(`Unsafe instruction file name: ${fileName}`);
    }
    return vscode.Uri.joinPath(
      vscode.Uri.file(
        getHarnessInstructionDirectory(targetScope, workspaceUri.fsPath),
      ),
      fileName,
    );
  }

  if (kind === "plugin") {
    const pluginFolderName = getPluginInstallRootName(skill);
    if (targetScope === "custom" && options.customTargetUri) {
      return vscode.Uri.joinPath(options.customTargetUri, pluginFolderName);
    }
    if (targetScope === "globalHome" || targetScope === "userData") {
      const root = resolveConfiguredUri(
        workspaceUri,
        getConfiguredGlobalHomeDirectory(config),
        DEFAULT_GLOBAL_HOME_DIRECTORY,
      );
      return vscode.Uri.joinPath(root, "plugins", pluginFolderName);
    }
    return vscode.Uri.joinPath(
      workspaceUri,
      ".github",
      "plugins",
      pluginFolderName,
    );
  }

  if (kind === "reference") {
    // Reference notes are read on demand from the global home, so no other scope
    // may stand in for it, and in particular never an instructions directory.
    const homeDirectory = getConfiguredGlobalHomeDirectory(config);
    if (targetScope !== "globalHome" && targetScope !== "userData") {
      throw new Error(
        messages.referenceScopeUnsupported(
          skill.name,
          `${homeDirectory}/references`,
        ),
      );
    }
    if (
      !fileName.toLowerCase().endsWith(".md") ||
      !isSafePathSegment(fileName)
    ) {
      throw new Error(`Unsafe reference file name: ${fileName}`);
    }
    return vscode.Uri.joinPath(
      resolveConfiguredUri(
        workspaceUri,
        homeDirectory,
        DEFAULT_GLOBAL_HOME_DIRECTORY,
      ),
      "references",
      fileName,
    );
  }

  if (kind === "cursor-rule") {
    if (targetScope === "custom" && options.customTargetUri) {
      return vscode.Uri.joinPath(options.customTargetUri, fileName);
    }
    if (targetScope === "globalHome" || targetScope === "userData") {
      const root = resolveConfiguredUri(
        workspaceUri,
        getConfiguredGlobalHomeDirectory(config),
        DEFAULT_GLOBAL_HOME_DIRECTORY,
      );
      return vscode.Uri.joinPath(root, "rules", fileName);
    }
    return vscode.Uri.joinPath(workspaceUri, ".cursor", "rules", fileName);
  }

  if (targetScope === "custom" && options.customTargetUri) {
    if (kind === "skill") {
      return vscode.Uri.joinPath(
        options.customTargetUri,
        sanitizeResourceInstallName(skill.name),
      );
    }
    if (kind === "hook") {
      if (isHookConfigFile) {
        return vscode.Uri.joinPath(options.customTargetUri, fileName);
      }
      return vscode.Uri.joinPath(
        options.customTargetUri,
        resourceFolderName,
        "README.md",
      );
    }
    return vscode.Uri.joinPath(options.customTargetUri, fileName);
  }

  if (targetScope === "globalHome") {
    const root = resolveConfiguredUri(
      workspaceUri,
      getConfiguredGlobalHomeDirectory(config),
      DEFAULT_GLOBAL_HOME_DIRECTORY,
    );
    switch (kind) {
      case "skill":
        return vscode.Uri.joinPath(
          root,
          "skills",
          sanitizeResourceInstallName(skill.name),
        );
      case "agent":
        return vscode.Uri.joinPath(root, "agents", fileName);
      case "instruction":
        return vscode.Uri.joinPath(root, "instructions", fileName);
      case "prompt":
        return vscode.Uri.joinPath(root, "prompts", fileName);
      case "hook":
        if (isHookConfigFile) {
          return vscode.Uri.joinPath(root, "hooks", fileName);
        }
        return vscode.Uri.joinPath(
          root,
          "hooks",
          resourceFolderName,
          "README.md",
        );
      case "mcp":
        return vscode.Uri.joinPath(root, "mcp", fileName);
      default:
        return vscode.Uri.joinPath(
          root,
          "hooks",
          resourceFolderName,
          "README.md",
        );
    }
  }

  if (targetScope === "userData") {
    const userDataRoot = vscode.Uri.file(
      getVsCodeUserDataPath({ appName: vscode.env.appName }),
    );
    const globalHomeRoot = resolveConfiguredUri(
      workspaceUri,
      getConfiguredGlobalHomeDirectory(config),
      DEFAULT_GLOBAL_HOME_DIRECTORY,
    );

    if (kind === "skill") {
      return vscode.Uri.joinPath(
        vscode.Uri.joinPath(globalHomeRoot, "skills"),
        sanitizeResourceInstallName(skill.name),
      );
    }
    if (kind === "hook") {
      if (isHookConfigFile) {
        return vscode.Uri.joinPath(globalHomeRoot, "hooks", fileName);
      }
      return vscode.Uri.joinPath(
        vscode.Uri.joinPath(globalHomeRoot, "hooks"),
        resourceFolderName,
        "README.md",
      );
    }
    if (kind === "mcp") {
      return vscode.Uri.joinPath(globalHomeRoot, "mcp", fileName);
    }
    switch (kind) {
      case "agent":
        return vscode.Uri.joinPath(
          resolveConfiguredUri(
            workspaceUri,
            getConfiguredUserAgentsDirectory(config) ||
              getConfiguredUserPromptsDirectory(config),
            path.join(userDataRoot.fsPath, "prompts"),
          ),
          fileName,
        );
      case "instruction":
        return vscode.Uri.joinPath(
          resolveConfiguredUri(
            workspaceUri,
            getConfiguredUserInstructionsDirectory(config),
            path.join(userDataRoot.fsPath, "instructions"),
          ),
          fileName,
        );
      case "prompt":
      default:
        return vscode.Uri.joinPath(
          resolveConfiguredUri(
            workspaceUri,
            getConfiguredUserPromptsDirectory(config),
            path.join(userDataRoot.fsPath, "prompts"),
          ),
          fileName,
        );
    }
  }

  if (kind === "skill") {
    const targetRoot = resolveSkillsDirectoryUri(workspaceUri, config);
    return vscode.Uri.joinPath(
      targetRoot,
      sanitizeResourceInstallName(skill.name),
    );
  }

  switch (kind) {
    case "agent":
      return vscode.Uri.joinPath(
        resolveConfiguredUri(
          workspaceUri,
          getConfiguredWorkspaceAgentsDirectory(config),
          ".github/agents",
        ),
        fileName,
      );
    case "instruction":
      return vscode.Uri.joinPath(
        resolveConfiguredUri(
          workspaceUri,
          getConfiguredWorkspaceInstructionsDirectory(config),
          ".github/instructions",
        ),
        fileName,
      );
    case "prompt":
      return vscode.Uri.joinPath(
        resolveConfiguredUri(
          workspaceUri,
          getConfiguredWorkspacePromptsDirectory(config),
          ".github/prompts",
        ),
        fileName,
      );
    case "hook":
      if (isHookConfigFile) {
        return vscode.Uri.joinPath(
          resolveConfiguredUri(
            workspaceUri,
            getConfiguredWorkspaceHooksDirectory(config),
            ".github/hooks",
          ),
          fileName,
        );
      }
      return vscode.Uri.joinPath(
        resolveConfiguredUri(
          workspaceUri,
          getConfiguredWorkspaceHooksDirectory(config),
          ".github/hooks",
        ),
        resourceFolderName,
        "README.md",
      );
    case "mcp":
      return vscode.Uri.joinPath(
        resolveConfiguredUri(
          workspaceUri,
          getConfiguredWorkspaceMcpDirectory(config),
          ".github/mcp",
        ),
        fileName,
      );
    default: {
      const segments = normalizedRemotePath.split("/").filter(Boolean);
      return vscode.Uri.joinPath(workspaceUri, ...segments);
    }
  }
}

/** Keep safety checks bound to the destination selected by the target resolver. */
function getResourceInstallRootUri(targetUri: vscode.Uri): vscode.Uri {
  return getParentDirectoryUri(targetUri);
}

/**
 * 絶対パス指定のアンインストールが触れてよい root。`getResourceTargetUri` が
 * 書き込み先に使う root と、scanner が列挙する root を同じ設定解決で並べる。
 * ここに含まれない絶対パスは、削除対象の親を root にすると必ず通ってしまうため
 * 拒否する。
 */
export function getUninstallAllowedRootUris(
  workspaceUri: vscode.Uri,
  config: vscode.WorkspaceConfiguration,
): vscode.Uri[] {
  const userDataUri = vscode.Uri.file(
    getVsCodeUserDataPath({ appName: vscode.env.appName }),
  );

  const roots: vscode.Uri[] = [
    workspaceUri,
    resolveSkillsDirectoryUri(workspaceUri, config),
    resolveConfiguredUri(
      workspaceUri,
      getConfiguredGlobalHomeDirectory(config),
      DEFAULT_GLOBAL_HOME_DIRECTORY,
    ),
    userDataUri,
  ];

  for (const additionalRoot of getConfiguredAdditionalSkillRoots(config)) {
    roots.push(resolveConfiguredUri(workspaceUri, additionalRoot, ""));
  }

  // Personal Claude Code rules and Codex instructions installed on request.
  for (const scope of ["claudeUserRules", "codexUserInstructions"] as const) {
    roots.push(
      vscode.Uri.file(getHarnessInstructionDirectory(scope, workspaceUri.fsPath)),
    );
  }

  const configuredDirectories: Array<[string | undefined, string]> = [
    [
      getConfiguredUserAgentsDirectory(config),
      path.join(userDataUri.fsPath, "prompts"),
    ],
    [
      getConfiguredUserInstructionsDirectory(config),
      path.join(userDataUri.fsPath, "instructions"),
    ],
    [
      getConfiguredUserPromptsDirectory(config),
      path.join(userDataUri.fsPath, "prompts"),
    ],
    [getConfiguredWorkspaceAgentsDirectory(config), ".github/agents"],
    [getConfiguredWorkspaceHooksDirectory(config), ".github/hooks"],
    [
      getConfiguredWorkspaceInstructionsDirectory(config),
      ".github/instructions",
    ],
    [getConfiguredWorkspaceMcpDirectory(config), ".github/mcp"],
    [getConfiguredWorkspacePromptsDirectory(config), ".github/prompts"],
  ];
  for (const [configuredPath, fallbackPath] of configuredDirectories) {
    roots.push(
      resolveConfiguredUri(workspaceUri, configuredPath, fallbackPath),
    );
  }

  return roots.filter((root) => root.fsPath.length > 0);
}

/**
 * The same directory listing read with git, shaped like the contents API, when
 * the API cannot be used for it. Files are pinned to the commit that was read.
 */
async function listDirectoryWithGit(
  error: unknown,
  owner: string,
  repo: string,
  apiPath: string,
  branch: string,
): Promise<GitHubDirectoryEntry[] | GitHubDirectoryEntry | undefined> {
  const snapshot = await getPublicRepoFallback(error)?.readTree({
    owner,
    repo,
    ref: branch,
  });
  if (!snapshot || snapshot.truncated) {
    return undefined;
  }
  const rawUrl = (filePath: string) =>
    `https://raw.githubusercontent.com/${owner}/${repo}/${snapshot.commitSha}/${encodeGitHubPathForUrl(filePath)}`;
  const self = apiPath
    ? snapshot.entries.find((entry) => entry.path === apiPath)
    : undefined;
  if (apiPath && self?.type !== "tree") {
    if (self?.mode === "120000") {
      // The raw content of a link is its target.
      const response = await fetchGitHubWithOptionalAuthRetry(rawUrl(apiPath), {
        accept: "text/plain",
      });
      if (!response.ok) {
        throw new Error(`Failed to list directory: ${response.status}`);
      }
      const target = await response.text();
      return { name: apiPath, type: "symlink", download_url: null, target };
    }
    throw new Error(
      self
        ? `Path is not a directory: ${apiPath}`
        : "Failed to list directory: 404",
    );
  }
  const prefix = apiPath ? `${apiPath}/` : "";
  return snapshot.entries
    .filter(
      (entry) =>
        entry.path.startsWith(prefix) &&
        !entry.path.slice(prefix.length).includes("/"),
    )
    .map((entry) => ({
      name: entry.path.slice(prefix.length),
      type:
        entry.type === "tree"
          ? "dir"
          : entry.mode === "120000"
            ? "symlink"
            : "file",
      download_url: entry.type === "blob" ? rawUrl(entry.path) : null,
    }));
}

/**
 * GitHub API でフォルダ内のファイル一覧を取得
 */
async function listGitHubDirectoryInternal(
  owner: string,
  repo: string,
  path: string,
  branch: string = "main",
  token?: string,
  visitedPaths: Set<string> = new Set(),
): Promise<GitHubDirectoryEntry[]> {
  const normalizedPath = path.replace(/^\/+|\/+$/g, "");
  const apiPath = normalizedPath === "." ? "" : normalizedPath;
  if (visitedPaths.has(apiPath)) {
    throw new Error(`Symlink loop detected: ${apiPath}`);
  }
  visitedPaths.add(apiPath);

  const encodedPath = apiPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;
  let data: GitHubDirectoryEntry[] | GitHubDirectoryEntry;
  try {
    const response = await fetchGitHubWithOptionalAuthRetry(url, {
      accept: "application/vnd.github.v3+json",
      token,
    });
    if (!response.ok) {
      if (
        response.status === 401 ||
        response.status === 403 ||
        response.status === 429
      ) {
        const bodyText = await response
          .clone()
          .text()
          .catch(() => "");
        throw createGitHubResponseError(
          response,
          bodyText,
          `Failed to list directory ${owner}/${repo}/${normalizedPath}`,
        );
      }
      throw Object.assign(
        new Error(`Failed to list directory: ${response.status}`),
        response.status >= 500 ? { rootCauseKind: "server-error" as const } : {},
      );
    }
    data = (await response.json()) as
      | GitHubDirectoryEntry[]
      | GitHubDirectoryEntry;
  } catch (error) {
    const fallback = await listDirectoryWithGit(
      error,
      owner,
      repo,
      apiPath,
      branch,
    );
    if (!fallback) {
      throw error;
    }
    data = fallback;
  }

  if (Array.isArray(data)) {
    return data;
  }

  if (data.type === "symlink" && data.target) {
    const resolvedTarget = resolveSymlinkTargetPath(apiPath, data.target);
    return listGitHubDirectory(
      owner,
      repo,
      resolvedTarget,
      branch,
      token,
      visitedPaths,
    );
  }

  throw new Error(`Path is not a directory: ${apiPath}`);
}

export async function listGitHubDirectory(
  owner: string,
  repo: string,
  path: string,
  branch: string = "main",
  token?: string,
  visitedPaths: Set<string> = new Set(),
): Promise<GitHubDirectoryEntry[]> {
  return await listGitHubDirectoryInternal(
    owner,
    repo,
    path,
    branch,
    token,
    visitedPaths,
  );
}

/**
 * サブディレクトリの最大ダウンロード数
 * 巨大なリポジトリ（例: Fabric の Patterns 240+ディレクトリ）で
 * GitHub API レート制限に当たるのを防止
 * 認証済み(5000回/時)なら余裕、未認証(60回/時)だと厳しいが
 * 未認証の場合はそもそも他の処理でも制限に当たるので300で許容
 */
const MAX_SUBDIRECTORY_DOWNLOADS = 300;

interface DownloadDirectoryResult {
  errors: string[];
  /** Entries the path guard refused; the resource is incomplete without them. */
  rejectedEntries: string[];
  /** One per error: its transient cause, or undefined when a retry cannot help. */
  causes: Array<TransientGitHubFailure | undefined>;
}

/** The cause to retry on, only when every failure is transient. */
function commonTransientCause(
  causes: DownloadDirectoryResult["causes"],
): TransientGitHubFailure | undefined {
  return causes.length && causes.every(Boolean) ? causes[0] : undefined;
}

function transientCauseField(causes: DownloadDirectoryResult["causes"]) {
  const transientCause = commonTransientCause(causes);
  return transientCause ? { transientCause } : {};
}

/**
 * フォルダを再帰的にダウンロード
 * ファイルをディレクトリより先にダウンロードし、
 * サブディレクトリのエラーは個別にキャッチして全体のクラッシュを防止
 */
export async function downloadDirectory(
  owner: string,
  repo: string,
  remotePath: string,
  localPath: vscode.Uri,
  branch: string = "main",
  token?: string,
  depth: number = 0,
  downloadRootPath: vscode.Uri = localPath,
  pinFileUrls = false,
  stopOnRateLimit = false,
): Promise<DownloadDirectoryResult> {
  const errors: string[] = [];
  // A rejected entry means the resource is missing a file the repository ships,
  // so it has to reach the caller instead of looking like a clean install.
  const rejectedEntries: string[] = [];
  const causes: DownloadDirectoryResult["causes"] = [];
  const addError = (message: string, error?: unknown) => {
    errors.push(message);
    causes.push(getTransientGitHubFailure(error));
  };
  // skips that entry and leaves the rest of the resource installable.
  const resolveSafeLocalPath = (
    entry: GitHubDirectoryEntry,
  ): vscode.Uri | undefined => {
    // Our own metadata sidecar decides where a later uninstall deletes, so a
    // remote copy is dropped rather than merged into the install. Only the two
    // exact names we write are skipped; other `*.resource-ninja.json` files a
    // repository ships are installed normally.
    if (isOwnMetadataSidecarFileName(entry.name)) {
      logger.warn(
        `[Resource Ninja] Skipped remote metadata sidecar "${entry.name}" from ${owner}/${repo}/${remotePath}`,
      );
      return undefined;
    }

    if (!isSafePathSegment(entry.name)) {
      const msg = `Rejected unsafe entry name "${entry.name}"`;
      logger.warn(
        `[Resource Ninja] Skipped unsafe entry name "${entry.name}" from ${owner}/${repo}/${remotePath}`,
      );
      rejectedEntries.push(msg);
      addError(msg);
      return undefined;
    }

    const localFilePath = vscode.Uri.joinPath(localPath, entry.name);
    if (
      !isContainedPath(downloadRootPath.fsPath, localFilePath.fsPath) ||
      !isRealPathStrictlyInside(downloadRootPath.fsPath, localFilePath.fsPath)
    ) {
      const msg = `Rejected entry "${entry.name}": resolves outside ${downloadRootPath.fsPath}`;
      logger.warn(
        `[Resource Ninja] Skipped entry "${entry.name}" from ${owner}/${repo}/${remotePath}: resolves outside ${downloadRootPath.fsPath}`,
      );
      rejectedEntries.push(msg);
      addError(msg);
      return undefined;
    }

    return localFilePath;
  };

  const downloadFileEntry = async (
    entry: GitHubDirectoryEntry,
  ): Promise<void> => {
    if (!entry.download_url) {
      return;
    }

    const localFilePath = resolveSafeLocalPath(entry);
    if (!localFilePath) {
      return;
    }

    logger.info(`[Resource Ninja] Downloading file: ${entry.name}`);
    const contentPath = [remotePath === "." ? "" : remotePath, entry.name]
      .filter(Boolean)
      .join("/");
    const rawUrl = pinFileUrls
      ? `https://raw.githubusercontent.com/${owner}/${repo}/${encodeGitRefForPath(branch)}/${encodeGitHubPathForUrl(contentPath)}`
      : entry.download_url;
    const content = await fetchFileBytes(
      rawUrl,
      token,
      buildGitHubContentsApiUrl(owner, repo, branch, contentPath),
      stopOnRateLimit,
    );
    assertRealPathStrictlyInside(
      localFilePath,
      downloadRootPath,
      "download write",
    );
    await vscode.workspace.fs.writeFile(localFilePath, content);
  };

  logger.info(
    `[Resource Ninja] Downloading directory: ${owner}/${repo}/${remotePath} (branch: ${branch}, depth: ${depth})`,
  );

  const entries = await listGitHubDirectory(
    owner,
    repo,
    remotePath,
    branch,
    token,
  );
  logger.info(`[Resource Ninja] Found ${entries.length} entries`);

  // ファイルとディレクトリを分離し、ファイルを先にダウンロード
  // （SKILL.md などの重要ファイルを確実に取得するため）
  const { files, directoriesToTraverse } =
    partitionGitHubDirectoryEntries(entries);
  if (pinFileUrls) {
    // Never record a baseline for a partial copy when the contents API
    // omits the download URL of a file (for example a large blob).
    for (const entry of entries) {
      if (
        (entry.type === "file" && !entry.download_url) ||
        !["file", "dir", "symlink"].includes(entry.type)
      ) {
        addError(`No downloadable content for ${entry.name}`);
      }
    }
  }

  // 1. ファイルを先にダウンロード
  for (const entry of files) {
    try {
      await downloadFileEntry(entry);
    } catch (error) {
      throwIfRateLimited(error, stopOnRateLimit);
      const msg = `Failed to download file ${entry.name}: ${error instanceof Error ? error.message : String(error)}`;
      logger.error(`[Resource Ninja] ${msg}`);
      addError(msg, error);
    }
  }

  // 2. サブディレクトリを再帰的にダウンロード（数の制限あり）
  if (directoriesToTraverse.length > MAX_SUBDIRECTORY_DOWNLOADS) {
    logger.warn(
      `[Resource Ninja] Too many subdirectories (${directoriesToTraverse.length}), limiting to ${MAX_SUBDIRECTORY_DOWNLOADS}`,
    );
    addError(
      `Skipped ${directoriesToTraverse.length - MAX_SUBDIRECTORY_DOWNLOADS} of ${directoriesToTraverse.length} subdirectories (limit: ${MAX_SUBDIRECTORY_DOWNLOADS})`,
    );
  }

  const dirsToDownload = directoriesToTraverse.slice(
    0,
    MAX_SUBDIRECTORY_DOWNLOADS,
  );

  for (const entry of dirsToDownload) {
    const localFilePath = resolveSafeLocalPath(entry);
    if (!localFilePath) {
      continue;
    }
    try {
      assertRealPathStrictlyInside(
        localFilePath,
        downloadRootPath,
        "download directory creation",
      );
      await vscode.workspace.fs.createDirectory(localFilePath);
      const subResult = await downloadDirectory(
        owner,
        repo,
        `${remotePath}/${entry.name}`,
        localFilePath,
        branch,
        token,
        depth + 1,
        downloadRootPath,
        pinFileUrls,
        stopOnRateLimit,
      );
      errors.push(...subResult.errors);
      causes.push(...subResult.causes);
      rejectedEntries.push(...subResult.rejectedEntries);
    } catch (error) {
      throwIfRateLimited(error, stopOnRateLimit);
      const msg = `Failed to download directory ${entry.name}: ${error instanceof Error ? error.message : String(error)}`;
      logger.error(`[Resource Ninja] ${msg}`);
      addError(msg, error);
      // サブディレクトリのエラーは致命的ではない - 続行
    }
  }

  return { errors, rejectedEntries, causes };
}

/**
 * スキル名をフォルダ名として安全な形式に変換
 */
/**
 * スキルをインストールする
 * GitHub からスキルファイルをダウンロードしてワークスペースに配置
 */
function deriveRepositoryRef(
  skill: Skill,
  sources: Source[],
): {
  source: Source | undefined;
  rawUrlRef: ReturnType<typeof extractContentRefFromRawUrl>;
  githubUrlRef: ReturnType<typeof extractContentRefFromGitHubUrl>;
  repositoryRef: GitHubRepositoryRef | undefined;
} {
  const source = findSourceByRepository(skill, sources);
  const rawUrlRef = extractContentRefFromRawUrl(skill.rawUrl);
  const githubUrlRef = extractContentRefFromGitHubUrl(skill.url);
  const repositoryRef =
    (source && extractRepositoryRefFromGitHubUrl(source.url)) ||
    rawUrlRef ||
    githubUrlRef ||
    (skill.source.includes("/")
      ? (() => {
          const normalized = normalizeOwnerRepo(skill.source);
          const parts = normalized.split("/");
          if (parts.length !== 2 || !parts[0] || !parts[1]) {
            return undefined;
          }
          return {
            owner: parts[0],
            repo: parts[1],
            repoUrl: `https://github.com/${parts[0]}/${parts[1]}`,
          } satisfies GitHubRepositoryRef;
        })()
      : undefined);
  return { source, rawUrlRef, githubUrlRef, repositoryRef };
}

function throwIfRateLimited(error: unknown, stopOnRateLimit: boolean): void {
  if (!stopOnRateLimit || !error || typeof error !== "object") {
    return;
  }
  const failure = error as { kind?: unknown; rootCauseKind?: unknown };
  if (failure.kind === "rate-limit" || failure.rootCauseKind === "rate-limit") {
    throw error;
  }
}

/**
 * Installs in a batch come from the same few repositories, so they share one
 * resolver (one commit and tree snapshot per branch) for a short window instead
 * of asking GitHub again for every skill. When a snapshot supplies the
 * baseline, its commit also supplies the installed files.
 */
const SHARED_REVISION_RESOLVER_TTL_MS = 30_000;
let sharedRevisionResolver:
  | {
      token: string | undefined;
      createdAt: number;
      resolve: RevisionResolver;
    }
  | undefined;

function getSharedRevisionResolver(
  token: string | undefined,
  now: number = Date.now(),
): RevisionResolver {
  if (
    !sharedRevisionResolver ||
    sharedRevisionResolver.token !== token ||
    now - sharedRevisionResolver.createdAt > SHARED_REVISION_RESOLVER_TTL_MS
  ) {
    sharedRevisionResolver = {
      token,
      createdAt: now,
      resolve: createRevisionResolver(token),
    };
  }
  return sharedRevisionResolver.resolve;
}

const MAX_BASELINE_FILES = 10_000;

/**
 * Compares one installed file with a Git blob. A file above the in-memory limit is
 * streamed instead of being refused, but only on the local file system, which is
 * the only place it can be read without loading it.
 */
async function entryMatchesGitBlob(
  entryUri: vscode.Uri,
  size: number,
  expectedSha: string,
): Promise<boolean> {
  if (size <= HASH_IN_MEMORY_LIMIT_BYTES) {
    return matchesGitBlob(
      await vscode.workspace.fs.readFile(entryUri),
      expectedSha,
    );
  }
  return (
    entryUri.scheme === "file" &&
    size <= MAX_SKILL_FILE_BYTES &&
    (await fileMatchesGitBlob(entryUri.fsPath, size, expectedSha))
  );
}

async function fileMatchesRevision(
  fileUri: vscode.Uri,
  revision: SourceRevision,
): Promise<boolean> {
  const stat = await vscode.workspace.fs.stat(fileUri);
  if (revision.kind !== "blob" || stat.type !== vscode.FileType.File) {
    return false;
  }
  return entryMatchesGitBlob(fileUri, stat.size, revision.contentSha);
}

export async function directoryMatchesRevision(
  resourcePath: vscode.Uri,
  revision: SourceRevision,
  resolver: RevisionResolver,
  ownMetadataName: string,
): Promise<boolean> {
  if (revision.kind !== "tree") {
    return false;
  }
  const expectedFiles = await resolver.listFiles(revision);
  if (expectedFiles.length > MAX_BASELINE_FILES) {
    return false;
  }
  const expected = new Map<string, string>();
  const expectedDirectories = new Set<string>();
  for (const file of expectedFiles) {
    const parts = file.path.split("/");
    if (
      parts.some((part) => !isSafePathSegment(part)) ||
      parts.some(isOwnMetadataSidecarFileName) ||
      (file.mode !== "100644" && file.mode !== "100755") ||
      expected.has(file.path)
    ) {
      return false;
    }
    expected.set(file.path, file.sha);
    for (let index = 1; index < parts.length; index++) {
      expectedDirectories.add(parts.slice(0, index).join("/"));
    }
  }

  let totalBytes = 0;
  let matchedFiles = 0;
  const visit = async (directory: vscode.Uri, prefix: string): Promise<boolean> => {
    const entries = await vscode.workspace.fs.readDirectory(directory);
    for (const [name, type] of entries) {
      if (!prefix && name === ownMetadataName && type === vscode.FileType.File) {
        continue;
      }
      if (!isSafePathSegment(name)) {
        return false;
      }
      const relativePath = prefix ? `${prefix}/${name}` : name;
      const entryUri = vscode.Uri.joinPath(directory, name);
      if (type === vscode.FileType.Directory) {
        if (
          !expectedDirectories.has(relativePath) ||
          !(await visit(entryUri, relativePath))
        ) {
          return false;
        }
      } else if (type === vscode.FileType.File) {
        const expectedSha = expected.get(relativePath);
        if (!expectedSha) {
          return false;
        }
        const stat = await vscode.workspace.fs.stat(entryUri);
        totalBytes += stat.size;
        if (
          stat.type !== vscode.FileType.File ||
          stat.size > MAX_SKILL_FILE_BYTES ||
          totalBytes > MAX_SKILL_TOTAL_BYTES ||
          !(await entryMatchesGitBlob(entryUri, stat.size, expectedSha))
        ) {
          return false;
        }
        matchedFiles++;
      } else {
        return false;
      }
    }
    return true;
  };
  return (await visit(resourcePath, "")) && matchedFiles === expected.size;
}

async function verifiedInstallRevision(
  resourcePath: vscode.Uri,
  revision: SourceRevision | undefined,
  token: string | undefined,
  ownMetadataName: string,
  stopOnRateLimit: boolean,
): Promise<SourceRevision | undefined> {
  if (!revision) {
    return undefined;
  }
  try {
    const matches =
      revision.kind === "blob"
        ? await fileMatchesRevision(resourcePath, revision)
        : await directoryMatchesRevision(
            resourcePath,
            revision,
            getSharedRevisionResolver(token),
            ownMetadataName,
          );
    if (matches) {
      return revision;
    }
    logger.warn(
      "[Resource Ninja] Installed resource does not match the complete selected Git object; no comparison baseline was recorded.",
    );
  } catch (error) {
    throwIfRateLimited(error, stopOnRateLimit);
    logger.warn(
      "[Resource Ninja] Could not verify the installed resource against the selected Git object; no comparison baseline was recorded.",
      error,
    );
  }
  return undefined;
}

/** Reads the revision a skill would be installed from now, or undefined when it cannot be read. */
async function tryResolveSourceRevision(
  target: RevisionTarget,
  token: string | undefined,
  resolver: (target: RevisionTarget) => Promise<SourceRevision> = getSharedRevisionResolver(
    token,
  ),
  stopOnRateLimit = false,
): Promise<SourceRevision | undefined> {
  try {
    return await resolver(target);
  } catch (error) {
    throwIfRateLimited(error, stopOnRateLimit);
    // A baseline is an optimization: failing to read one never fails an install.
    logger.info(
      `[Resource Ninja] Source revision unavailable for ${target.owner}/${target.repo}:${target.remotePath}: ${error instanceof Error ? error.message : "unknown"}`,
    );
    return undefined;
  }
}

/**
 * Compares an installed skill's recorded baseline with the revision upstream
 * has now. Anything that cannot be established (not a GitHub skill, no
 * baseline, a failed read) is reported as such and never as "unchanged".
 */
export async function checkSkillRevisionStatus(
  skill: Skill,
  baseline: unknown,
  context: vscode.ExtensionContext,
  resolver?: (target: RevisionTarget) => Promise<SourceRevision>,
): Promise<RevisionStatus | "unknown"> {
  if (getResourceKind(skill) !== "skill") {
    return "unknown";
  }
  const index = await loadSkillIndex(context);
  const { source, rawUrlRef, githubUrlRef, repositoryRef } =
    deriveRepositoryRef(skill, index.sources);
  if (!repositoryRef) {
    return "unknown";
  }
  const token = await getGitHubToken();
  const branch =
    rawUrlRef?.branch ||
    githubUrlRef?.branch ||
    (await getSourceBranch(
      source ||
        createSyntheticSource(
          skill,
          repositoryRef,
          rawUrlRef?.branch || githubUrlRef?.branch,
        ),
      token,
      skill.path,
      true,
    ));
  const current = await tryResolveSourceRevision(
    {
      owner: repositoryRef.owner,
      repo: repositoryRef.repo,
      branch,
      remotePath: skill.path,
    },
    token,
    resolver ?? createRevisionResolver(token),
    true,
  );
  return current ? classifyRevision(baseline, current) : "unknown";
}

/**
 * After an instruction file was removed: drops the extension's AGENTS.md block when
 * it was the last file in the folder the block points at. It never throws, because
 * the file itself is already gone and a failed tidy-up must not look like a failed
 * delete.
 */
export async function releaseCodexInstructionsLinkForRemovedFile(
  removedFileFsPath: string,
): Promise<void> {
  try {
    await reconcileCodexInstructionsLinkAfterRemoval(
      createVsCodeHarnessFileSystem(),
      removedFileFsPath,
    );
  } catch (error) {
    logger.warn(
      "[Resource Ninja] The AGENTS.md instructions link was left in place",
      error instanceof Error ? error.name : "",
    );
  }
}

interface HarnessPreparedContent {
  content: Uint8Array;
  /** The bytes differ from the upstream file, so no upstream baseline applies. */
  transformed: boolean;
  /** The AGENTS.md block was created or changed by this install. */
  linkChanged: boolean;
  link?: HarnessLinkOutcome;
}

/**
 * Settles everything that must be decided before the instruction file is written:
 * the Claude rule conversion, or the Codex AGENTS.md link. A deferred rule throws
 * before anything on disk has changed.
 */
async function prepareHarnessInstructionContent(
  skill: Skill,
  content: Uint8Array,
  scope: HarnessInstallScope,
  workspaceUri: vscode.Uri,
  options: InstallSkillOptions,
): Promise<HarnessPreparedContent> {
  if (isCodexHarnessScope(scope)) {
    const files = getCodexGuidanceFiles(scope, workspaceUri.fsPath);
    const plan = await applyCodexInstructionsLink(
      createVsCodeHarnessFileSystem(),
      files,
    );
    return {
      content,
      transformed: false,
      linkChanged:
        plan.action === "create" ||
        plan.action === "append" ||
        plan.action === "update",
      link: {
        action: plan.action,
        blockedReason: plan.blockedReason,
        agentsPath: files.agentsPath,
        overridePath: files.overridePath,
      },
    };
  }

  const text = Buffer.from(content).toString("utf8");
  const conversion = convertInstructionForClaudeRule(text, {
    alwaysOnWhenDeferred: options.claudeAlwaysOnWhenDeferred === true,
  });
  if (conversion.status === "deferred") {
    throw new HarnessInstructionDeferredError(
      skill.name,
      conversion.reason,
      conversion.detail,
    );
  }
  const changed = conversion.content !== text;
  return {
    content: changed ? Buffer.from(conversion.content, "utf8") : content,
    transformed: changed,
    linkChanged: false,
  };
}

export async function installSkill(
  skill: Skill,
  workspaceUri: vscode.Uri,
  context: vscode.ExtensionContext,
  options: InstallSkillOptions = {},
): Promise<InstallSkillResult> {
  resetGitHubCredentialBlocklist();
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const kind = getResourceKind(skill);
  const claimedPath =
    kind === "skill" || kind === "plugin"
      ? getResourceTargetUri(workspaceUri, config, skill, options)
      : undefined;
  // A skill folder is one tree: an install must not run while an update or
  // another install holds the same folder, a parent or a child of it.
  let release: (() => void) | undefined;
  if (kind === "skill" && claimedPath?.scheme === "file") {
    release = beginSkillPathOperation(claimedPath.fsPath);
    if (!release) {
      throw new Error(messages.skillOperationInProgress(skill.name));
    }
  }
  let recover: (() => Promise<InstallSkillResult>) | undefined;
  try {
    if (kind === "skill" && claimedPath?.scheme === "file" &&
        (await isSkillInstallBlocked(claimedPath.fsPath))) {
      throw new Error(messages.skillRecoveryPending(skill.name));
    }
    const install = () =>
      installSkillUnguarded(skill, workspaceUri, context, options);
    return claimedPath?.scheme === "file"
      ? await runWithSkillFolderLock(claimedPath.fsPath, install)
      : await install();
  } catch (error) {
    // Errors raised before any retry offer keep their transient cause.
    const transient = getTransientGitHubFailure(error);
    if (transient && error instanceof Error) {
      Object.assign(error, { rootCauseKind: transient });
    }
    if (!(error instanceof SkillInstallIncompleteError) || !error.recover) {
      throw error;
    }
    recover = error.recover;
  } finally {
    release?.();
  }
  return recover();
}

async function installSkillUnguarded(
  skill: Skill,
  workspaceUri: vscode.Uri,
  context: vscode.ExtensionContext,
  options: InstallSkillOptions = {},
): Promise<InstallSkillResult> {
  resetGitHubCredentialBlocklist();
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const resourceKind = getResourceKind(skill);
  const skillPath = getResourceTargetUri(workspaceUri, config, skill, options);
  const installRootUri = getResourceInstallRootUri(skillPath);

  if (resourceKind === "reference") {
    if (options.expectedReferenceTarget) {
      const normalize = (uri: vscode.Uri) => {
        const value = path.resolve(uri.fsPath);
        return process.platform === "win32" ? value.toLowerCase() : value;
      };
      if (
        skillPath.scheme !== options.expectedReferenceTarget.scheme ||
        normalize(skillPath) !== normalize(options.expectedReferenceTarget)
      ) {
        throw new Error("Reference destination changed after confirmation");
      }
    }
    await assertReferenceTargetAvailable(skillPath, skill);
    await assertReferenceTargetAvailable(
      getResourceMetadataUri(skillPath, "reference"),
      skill,
    );
  }

  assertRealPathStrictlyInside(
    skillPath,
    installRootUri,
    "resource installation",
  );

  if (resourceKind === "skill") {
    await vscode.workspace.fs.createDirectory(skillPath);
  }

  // インデックスからソース情報を取得
  const index = await loadSkillIndex(context);
  const { source, rawUrlRef, githubUrlRef, repositoryRef } =
    deriveRepositoryRef(skill, index.sources);

  // GitHub Token を取得
  const token = await getGitHubToken();

  // The baseline and the download must refer to the same commit.
  let baselineRevision: SourceRevision | undefined;

  // テンプレートで代替した時点を記録する。後段で frontmatter から再推定しない。
  let usedFallbackTemplate = false;
  // 経路ガードが弾いた entry。SKILL.md が取れていても実体は欠けている。
  const rejectedRemoteEntries: string[] = [];
  let missingRemoteEntries = false;
  const transientCauses: DownloadDirectoryResult["causes"] = [];

  if (!repositoryRef) {
    if (resourceKind === "skill") {
      await createFallbackSkillMd(skillPath, skill);
      usedFallbackTemplate = true;
    } else {
      throw new Error(`Source not found for ${resourceKind}: ${skill.source}`);
    }
  } else {
    const owner = repositoryRef.owner;
    const repo = repositoryRef.repo;
    const sourceForBranch =
      source ||
      createSyntheticSource(
        skill,
        repositoryRef,
        rawUrlRef?.branch || githubUrlRef?.branch,
      );
    const branch =
      rawUrlRef?.branch ||
      githubUrlRef?.branch ||
      (await getSourceBranch(
        sourceForBranch,
        token,
        resourceKind === "plugin"
          ? skill.pluginManifestPath || skill.path
          : skill.path,
        options.suppressRecoveryPrompt === true,
      ));
    const remotePath =
      resourceKind === "plugin"
        ? skill.pluginRoot ||
          getPluginRootFromManifestPath(
            skill.pluginManifestPath || skill.path,
          ) ||
          skill.path
        : skill.path;

    const isHookFolder =
      resourceKind === "hook" && !isHookConfigFilePath(remotePath);
    if (resourceKind !== "plugin") {
      const hookParent = path.posix.dirname(remotePath.replace(/\\/g, "/"));
      const revisionPath = isHookFolder
        ? hookParent === "."
          ? ""
          : hookParent
        : remotePath;
      baselineRevision = await tryResolveSourceRevision(
        { owner, repo, branch, remotePath: revisionPath },
        token,
        undefined,
        options.suppressRecoveryPrompt === true,
      );
      const expectedKind =
        isHookFolder ||
        (resourceKind === "skill" && !remotePath.endsWith(".md"))
          ? "tree"
          : "blob";
      if (baselineRevision && baselineRevision.kind !== expectedKind) {
        logger.warn(
          "[Resource Ninja] Source revision does not match the copied resource unit; no comparison baseline was recorded.",
        );
        baselineRevision = undefined;
      }
    }
    const skillDownloadRef = baselineRevision?.commitSha ?? branch;
    logger.info(`[Resource Ninja] Installing ${resourceKind}: ${skill.name}`);
    logger.info(
      `[Resource Ninja] Owner: ${owner}, Repo: ${repo}, Branch: ${branch}`,
    );
    if (!source) {
      logger.info(
        `[Resource Ninja] Resolved temporary install source from runtime URL metadata`,
      );
    }
    logger.info(`[Resource Ninja] Remote path: ${remotePath}`);

    if (resourceKind === "plugin") {
      const pluginParentUri = getParentDirectoryUri(skillPath);
      const pluginParentExisted = await uriExists(pluginParentUri);
      const pluginPathExisted = await uriExists(skillPath);
      await vscode.workspace.fs.createDirectory(pluginParentUri);
      await vscode.workspace.fs.createDirectory(skillPath);
      let result: DownloadDirectoryResult;
      try {
        result = await downloadDirectory(
          owner,
          repo,
          remotePath,
          skillPath,
          branch,
          token,
          0,
          skillPath,
          false,
          options.suppressRecoveryPrompt === true,
        );
        await writeResourceInstallMetadata(
          skillPath,
          skill,
          undefined,
          options.previousDescriptions,
        );
      } catch (error) {
        if (!pluginPathExisted) {
          await deleteResourceInstallMetadata(skillPath, resourceKind);
        }
        await deleteUriIfCreated(
          skillPath,
          pluginPathExisted,
          true,
          installRootUri,
        );
        await deleteDirectoryIfCreatedAndEmpty(
          pluginParentUri,
          pluginParentExisted,
        );
        throw error;
      }
      if (result.errors.length > 0) {
        if (!options.suppressRecoveryPrompt) {
          vscode.window.showWarningMessage(
            isJapanese()
              ? `プラグイン "${skill.name}" の一部のファイルがダウンロードできませんでした。コピーされた内容を確認してください。`
              : `Some files for plugin "${skill.name}" could not be downloaded. Review the copied contents before activation.`,
          );
        }
        return {
          destinationUri: skillPath,
          errors: result.errors,
          ...transientCauseField(result.causes),
        };
      }
      return { destinationUri: skillPath };
    }

    if (resourceKind !== "skill") {
      const resourceParentUri = getParentDirectoryUri(skillPath);
      const resourceParentExisted = await uriExists(resourceParentUri);
      const resourcePathExisted = await uriExists(skillPath);
      let downloadErrors: string[] = [];
      let downloadCauses: DownloadDirectoryResult["causes"] = [];
      let harnessPrepared: HarnessPreparedContent | undefined;
      await vscode.workspace.fs.createDirectory(resourceParentUri);
      try {
        const isHookConfigFile =
          resourceKind === "hook" && isHookConfigFilePath(remotePath);
        if (resourceKind === "hook" && !isHookConfigFile) {
          const remoteDir = remotePath.split("/").slice(0, -1).join("/");
          const result = await downloadDirectory(
            owner,
            repo,
            remoteDir,
            resourceParentUri,
            skillDownloadRef,
            token,
            0,
            resourceParentUri,
            baselineRevision !== undefined,
            options.suppressRecoveryPrompt === true,
          );
          downloadErrors = result.errors;
          downloadCauses = result.causes;
        } else {
          const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeGitRefForPath(skillDownloadRef)}/${encodeGitHubPathForUrl(remotePath)}`;
          const rawContent = await fetchFileBytes(
            rawUrl,
            token,
            buildGitHubContentsApiUrl(owner, repo, skillDownloadRef, remotePath),
            options.suppressRecoveryPrompt === true,
          );
          assertRealPathStrictlyInside(
            skillPath,
            installRootUri,
            "resource write",
          );
          let content = rawContent;
          if (isHarnessInstallScope(options.targetScope)) {
            harnessPrepared = await prepareHarnessInstructionContent(
              skill,
              rawContent,
              options.targetScope,
              workspaceUri,
              options,
            );
            content = harnessPrepared.content;
          }
          if (resourceKind === "reference") {
            await writeNewReferenceFile(skillPath, content);
          } else {
            await vscode.workspace.fs.writeFile(skillPath, content);
          }
        }
        const verifiedRevision =
          downloadErrors.length === 0
            ? await verifiedInstallRevision(
                isHookFolder ? resourceParentUri : skillPath,
                harnessPrepared?.transformed ? undefined : baselineRevision,
                token,
                ".resource-ninja.json",
                options.suppressRecoveryPrompt === true,
              )
            : undefined;
        try {
          await writeResourceInstallMetadata(
            skillPath,
            skill,
            verifiedRevision,
            options.previousDescriptions,
          );
        } catch (error) {
          if (resourceKind === "reference") {
            logger.warn("[Resource Ninja] Reference metadata could not be saved", error instanceof Error ? error.name : "");
            throw new Error(messages.referenceInstallIncomplete(skill.name, skillPath.fsPath));
          }
          throw error;
        }
        await removeOwnedLegacyPluginResource(skillPath, skill);
      } catch (error) {
        if (!resourcePathExisted && resourceKind !== "reference") {
          await deleteResourceInstallMetadata(skillPath, resourceKind);
        }
        if (resourceKind !== "reference") {
          await deleteUriIfCreated(
            skillPath,
            resourcePathExisted,
            false,
            resourceParentUri,
          );
        }
        if (harnessPrepared?.linkChanged) {
          // The link was added for this install; take it out again when nothing is left to point at.
          try {
            await reconcileCodexInstructionsLinkAfterRemoval(
              createVsCodeHarnessFileSystem(),
              skillPath.fsPath,
            );
          } catch (reconcileError) {
            logger.warn(
              "[Resource Ninja] Could not remove the AGENTS.md link after a failed install",
              reconcileError instanceof Error ? reconcileError.name : "",
            );
          }
        }
        await deleteDirectoryIfCreatedAndEmpty(
          resourceParentUri,
          resourceParentExisted,
        );
        throw error;
      }
      if (downloadErrors.length > 0) {
        logger.warn(`[Resource Ninja] Partial hook download:`, downloadErrors);
        if (!options.suppressRecoveryPrompt) {
          vscode.window.showWarningMessage(
            isJapanese()
              ? `フック "${skill.name}" の一部のファイルがダウンロードできませんでした。内容を確認してください。`
              : `Some files for hook "${skill.name}" could not be downloaded. Review the copied contents.`,
          );
        }
        return {
          destinationUri: skillPath,
          errors: downloadErrors,
          ...transientCauseField(downloadCauses),
        };
      }
      if (resourceKind === "hook" && !isHookConfigFilePath(remotePath)) {
        const hookConfigRootUri = getHookConfigRootUri(
          workspaceUri,
          config,
          skillPath,
          options,
        );
        const hookConfigUpdate = await updateHookConfigForInstall(
          hookConfigRootUri,
          skillPath,
        );
        return { destinationUri: skillPath, hookConfigUpdate };
      }
      if (
        resourceKind === "mcp" &&
        options.mcpInstallMode === "mergeIntoWorkspace"
      ) {
        const mcpConfigUpdate = await updateMcpConfigForInstall(
          workspaceUri,
          skillPath,
          {
            confirmOverwrite: options.confirmMcpServerOverwrite,
          },
        );
        return { destinationUri: skillPath, mcpConfigUpdate };
      }
      return {
        destinationUri: skillPath,
        ...(harnessPrepared?.link ? { harnessLink: harnessPrepared.link } : {}),
      };
    }

    // パスが .md で終わる場合は単独ファイル
    if (remotePath.endsWith(".md")) {
      const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeGitRefForPath(skillDownloadRef)}/${encodeGitHubPathForUrl(remotePath)}`;
      logger.info(`[Resource Ninja] Downloading single file: ${rawUrl}`);
      try {
        const content = await fetchFileBytes(
          rawUrl,
          token,
          buildGitHubContentsApiUrl(owner, repo, skillDownloadRef, remotePath),
          options.suppressRecoveryPrompt === true,
        );
        if (
          baselineRevision &&
          (baselineRevision.kind !== "blob" ||
            !matchesGitBlob(content, baselineRevision.contentSha))
        ) {
          logger.warn(
            "[Resource Ninja] Downloaded skill did not match the selected Git blob; no comparison baseline was recorded.",
          );
          baselineRevision = undefined;
        }
        logger.info(`[Resource Ninja] Downloaded ${content.length} bytes`);

        // SKILL.md として保存（メインファイル）
        const skillMdPath = vscode.Uri.joinPath(skillPath, "SKILL.md");
        await vscode.workspace.fs.writeFile(skillMdPath, content);
        logger.info(`[Resource Ninja] Saved as SKILL.md`);
      } catch (error) {
        throwIfRateLimited(error, options.suppressRecoveryPrompt === true);
        logger.error(`[Resource Ninja] Failed to download ${rawUrl}:`, error);
        const errorMsg = error instanceof Error ? error.message : String(error);

        // 404エラーの場合はインストールをキャンセル（フォールバック作らない）
        if (containsHttpStatus(errorMsg, 404)) {
          await handleSkillNotFound(
            skillPath,
            installRootUri,
            skill,
            sourceForBranch,
            rawUrl,
            token,
            Boolean(options.suppressRecoveryPrompt),
          );
        }

        // その他のエラーはフォールバック版を作成
        if (!options.suppressRecoveryPrompt) {
          vscode.window.showWarningMessage(
            isJapanese()
              ? `スキル "${skill.name}" のダウンロードに失敗しました。フォールバック版を作成します。\nエラー: ${errorMsg}`
              : `Failed to download skill "${skill.name}". Creating fallback version.\nError: ${errorMsg}`,
          );
        }
        await createFallbackSkillMd(skillPath, skill);
        usedFallbackTemplate = true;
        transientCauses.push(getTransientGitHubFailure(error));
      }
    } else {
      // フォルダ全体をダウンロード
      try {
        const result = await downloadDirectory(
          owner,
          repo,
          remotePath,
          skillPath,
          skillDownloadRef,
          token,
          0,
          skillPath,
          baselineRevision !== undefined,
          options.suppressRecoveryPrompt === true,
        );
        rejectedRemoteEntries.push(...result.rejectedEntries);
        missingRemoteEntries = result.errors.length > 0;
        transientCauses.push(...result.causes);

        // SKILL.md がなければ作成
        try {
          await vscode.workspace.fs.stat(
            vscode.Uri.joinPath(skillPath, "SKILL.md"),
          );
        } catch {
          // directory listing は成功したが SKILL.md が取れていない場合、
          // template で上書きする前に raw URL から実体の復旧を試みる。
          const recovered = await recoverPrimarySkillMdFromRaw(
            skillPath,
            owner,
            repo,
            skillDownloadRef,
            remotePath,
            token,
            options.suppressRecoveryPrompt === true,
          );
          if (!recovered) {
            await createFallbackSkillMd(skillPath, skill);
            usedFallbackTemplate = true;
            // With no download error, upstream simply ships no SKILL.md.
            if (!result.errors.length) {
              transientCauses.push(undefined);
            }
          }
        }

        // サブディレクトリで部分的なエラーがあった場合は通知
        if (result.errors.length > 0) {
          logger.warn(
            `[Resource Ninja] Partial errors during download:`,
            result.errors,
          );
          // SKILL.md が正常にダウンロードされていれば警告のみ
          const skillMdPath = vscode.Uri.joinPath(skillPath, "SKILL.md");
          try {
            const stat = await vscode.workspace.fs.stat(skillMdPath);
            if (stat.size > 100) {
              if (!options.suppressRecoveryPrompt) {
                vscode.window.showWarningMessage(
                  isJapanese()
                    ? `スキル "${skill.name}" の一部のファイルがダウンロードできませんでした。SKILL.md は正常にインストールされています。`
                    : `Some files for skill "${skill.name}" could not be downloaded. SKILL.md was installed successfully.`,
                );
              }
            }
          } catch {
            // SKILL.md 自体がない場合はフォールバック（上で処理済み）
          }
        }
      } catch (error) {
        throwIfRateLimited(error, options.suppressRecoveryPrompt === true);
        missingRemoteEntries = true;
        transientCauses.push(getTransientGitHubFailure(error));
        logger.error(`[Resource Ninja] Failed to download directory:`, error);
        const errorMsg = error instanceof Error ? error.message : String(error);

        // 404エラーの場合はインストールをキャンセル（フォールバック作らない）
        if (containsHttpStatus(errorMsg, 404)) {
          const repoTreeUrl = `https://github.com/${owner}/${repo}/tree/${encodeGitRefForPath(branch)}/${encodeGitHubPathForUrl(remotePath)}`;
          await handleSkillNotFound(
            skillPath,
            installRootUri,
            skill,
            sourceForBranch,
            repoTreeUrl,
            token,
            Boolean(options.suppressRecoveryPrompt),
          );
        }

        // Don't overwrite SKILL.md with fallback if it was already downloaded
        const skillMdPath = vscode.Uri.joinPath(skillPath, "SKILL.md");
        let skillMdExists = false;
        try {
          const stat = await vscode.workspace.fs.stat(skillMdPath);
          // Consider valid if > 100 bytes
          skillMdExists = stat.size > 100;
        } catch {
          // File does not exist
        }
        if (!skillMdExists) {
          // listing が失敗（403 等の非 404）で SKILL.md が無い場合、
          // template で上書きする前に raw URL から実体の復旧を試みる。
          const recovered = await recoverPrimarySkillMdFromRaw(
            skillPath,
            owner,
            repo,
            skillDownloadRef,
            remotePath,
            token,
            options.suppressRecoveryPrompt === true,
          );
          if (!recovered) {
            await createFallbackSkillMd(skillPath, skill);
            usedFallbackTemplate = true;
          }
        } else {
          logger.info(
            `[Resource Ninja] SKILL.md already exists, skipping fallback creation`,
          );
          // Notify user that some subdirectory files may be missing
          if (!options.suppressRecoveryPrompt) {
            vscode.window.showWarningMessage(
              isJapanese()
                ? `スキル "${skill.name}" の一部のファイルがダウンロードできませんでした。SKILL.md は正常にインストールされています。`
                : `Some files for skill "${skill.name}" could not be downloaded. SKILL.md was installed successfully.`,
            );
          }
        }
      }
    }
  }

  // メタデータを保存（description などを後で取得できるように）
  // The installed SKILL.md names the description in either UI language; the
  // index is the fallback, and a translation is kept.
  const skillMdPath = vscode.Uri.joinPath(skillPath, "SKILL.md");
  const description =
    (await extractDescriptionFromSkillMd(skillMdPath)) || skill.description;

  // "When to Use" セクションを抽出
  const whenToUse = await extractWhenToUseFromSkillMd(skillMdPath);

  // ここへ到達するのは resourceKind === "skill" だけ。
  // hook / mcp / plugin は上で早期 return しており、その戻り値は失われない。
  const incomplete =
    usedFallbackTemplate ||
    rejectedRemoteEntries.length > 0 ||
    missingRemoteEntries ||
    (await isSkillContentIncomplete(skillMdPath));

  baselineRevision = !incomplete
    ? await verifiedInstallRevision(
        baselineRevision?.kind === "blob" ? skillMdPath : skillPath,
        baselineRevision,
        token,
        ".skill-meta.json",
        options.suppressRecoveryPrompt === true,
      )
    : undefined;

  const metaPath = vscode.Uri.joinPath(skillPath, ".skill-meta.json");
  const existingMeta = await readSkillMetaIfExists(metaPath);
  // A translation from the index or the earlier sidecar outlives a new description.
  const translated = mergeScannedDescription(
    { description: skill.description, description_ja: undefined },
    mergeScannedDescription(
      existingMeta
        ? {
            description: existingMeta.description ?? "",
            description_ja: existingMeta.description_ja,
          }
        : options.previousDescriptions,
      { description, description_ja: skill.description_ja },
      false,
    ),
    false,
  );
  const meta: SkillMeta = mergeSkillMeta(existingMeta, {
    name: skill.name,
    source: normalizeSkillMetaSource({
      source: skill.source,
      remotePath: skill.path,
    }),
    ...translated,
    whenToUse: whenToUse || undefined,
    customWhenToUse: existingMeta?.customWhenToUse,
    categories: skill.categories,
    remotePath: skill.path,
    installedAt: new Date().toISOString(),
    // 正常に入れ直せたら undefined になり、JSON からフラグごと消える。
    incomplete: incomplete ? true : undefined,
    // An incomplete copy must not look current, so it keeps no baseline.
    sourceRevision: incomplete ? undefined : baselineRevision,
  });
  await vscode.workspace.fs.writeFile(
    metaPath,
    Buffer.from(JSON.stringify(meta, null, 2), "utf-8"),
  );

  await synchronizeSkillGitignore(installRootUri, vscode.workspace);

  if (!incomplete) {
    return { destinationUri: skillPath };
  }

  const failure = new SkillInstallIncompleteError(skill.name, skillPath.fsPath);
  failure.rootCauseKind = rejectedRemoteEntries.length
    ? undefined
    : commonTransientCause(transientCauses);
  if (!options.suppressRecoveryPrompt) {
    const approve = await snapshotForRemoval(skillPath.fsPath);
    failure.recover = () =>
      recoverIncompleteInstall(
        { skill, workspaceUri, context, options },
        { skillPath, installRootUri, approve, source },
      );
  }
  throw failure;
}

/** Deletes the incomplete copy only while it holds nothing new since the install. */
async function removeIncompleteCopy(
  skill: Skill,
  skillPath: vscode.Uri,
  allowedRootUri: vscode.Uri,
  approve: () => () => void,
): Promise<boolean> {
  const release = approve();
  let deleted = false;
  try {
    await removeUnderSkillFolderLock(skillPath.fsPath, async () => {
      deleted = await deleteIncompleteSkillDirectory(skillPath, allowedRootUri);
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    void vscode.window.showWarningMessage(`${skill.name}: ${reason}`);
    return false;
  } finally {
    release();
  }
  return deleted;
}

/** SKILL.md が無い、または実体と呼べない小ささなら不完全とみなす。 */
async function isSkillContentIncomplete(
  skillMdPath: vscode.Uri,
): Promise<boolean> {
  try {
    const stat = await vscode.workspace.fs.stat(skillMdPath);
    return stat.size < 50;
  } catch {
    return true;
  }
}

async function deleteIncompleteSkillDirectory(
  skillPath: vscode.Uri,
  allowedRootUri: vscode.Uri,
): Promise<boolean> {
  if (
    !isDeleteTargetAllowed(skillPath, allowedRootUri, "incomplete skill delete")
  ) {
    return false;
  }
  try {
    await vscode.workspace.fs.delete(skillPath, { recursive: true });
    return true;
  } catch (error) {
    logger.error(
      `[Resource Ninja] Failed to delete incomplete skill at ${skillPath.fsPath}:`,
      error,
    );
    return false;
  }
}

/**
 * Offers to reinstall or delete an incomplete copy. Runs after the folder claim and shared
 * lock are released, so an unanswered prompt blocks no one.
 */
async function recoverIncompleteInstall(
  request: {
    skill: Skill;
    workspaceUri: vscode.Uri;
    context: vscode.ExtensionContext;
    options: InstallSkillOptions;
  },
  copy: {
    skillPath: vscode.Uri;
    installRootUri: vscode.Uri;
    approve: () => () => void;
    source?: Source;
  },
): Promise<InstallSkillResult> {
  const { skill, workspaceUri, context, options } = request;
  const choice = await promptIncompleteSkillInstall(copy.skillPath, skill, copy.source);
  // 部分ダウンロードの残骸を持ち越さないよう、Reinstall コマンドと同じく消してから入れ直す。
  // 削除に失敗したら半削除の上へ書かず、不完全のまま失敗を返す。
  if (
    (choice === "reinstall" || choice === "delete") &&
    (await removeIncompleteCopy(skill, copy.skillPath, copy.installRootUri, copy.approve)) &&
    choice === "reinstall"
  ) {
    // 再試行では prompt を抑制するので、失敗しても再帰的にダイアログが出ない。
    return installSkill(skill, workspaceUri, context, {
      ...options,
      suppressRecoveryPrompt: true,
    });
  }
  throw new SkillInstallIncompleteError(skill.name, copy.skillPath.fsPath);
}

/**
 * 不完全なインストールをユーザーへ提示し、選んだ復旧手段を返す。
 */
async function promptIncompleteSkillInstall(
  skillPath: vscode.Uri,
  skill: Skill,
  source?: Source,
): Promise<"reinstall" | "delete" | undefined> {
  logger.warn(
    `[Resource Ninja] Resource "${skill.name}" appears to be a fallback or empty`,
  );

  const reinstall = isJapanese() ? "再インストール" : "Reinstall";
  const updateIndex = isJapanese() ? "インデックス更新" : "Update Index";
  const reportBug = isJapanese() ? "バグ報告" : "Report Bug";
  const remove = isJapanese() ? "削除" : "Delete";

  const choice = await vscode.window.showWarningMessage(
    isJapanese()
      ? `スキル "${skill.name}" のインストールに失敗しました。\nSKILL.md の内容が不完全です。`
      : `Skill "${skill.name}" was not installed correctly.\nSKILL.md content is incomplete.`,
    reinstall,
    updateIndex,
    reportBug,
    remove,
  );

  if (choice === reinstall) {
    return "reinstall";
  }
  if (choice === remove) {
    return "delete";
  }
  if (choice === updateIndex) {
    await vscode.commands.executeCommand("resourceNinja.updateSourceIndex", {
      source: source,
    });
    return undefined;
  }
  if (choice === reportBug) {
    await reportIncompleteSkillInstall(skillPath, skill, source);
  }
  return undefined;
}

async function reportIncompleteSkillInstall(
  skillPath: vscode.Uri,
  skill: Skill,
  source?: Source,
): Promise<void> {
  const skillMdPath = vscode.Uri.joinPath(skillPath, "SKILL.md");
  let text = "";
  try {
    const content = await vscode.workspace.fs.readFile(skillMdPath);
    text = Buffer.from(content).toString("utf-8");
  } catch {
    text = "(SKILL.md not found)";
  }

  const extensionVersion =
    vscode.extensions.getExtension("yamapan.agent-resources-ninja")?.packageJSON
      ?.version || "unknown";
  const repoUrl = source?.url || "unknown";
  const branch = source?.branch || "default";

  const issueTitle = `[Bug] Skill install incomplete: ${skill.name}`;
  const issueBody =
    `**Issue**\n` +
    `Skill "${skill.name}" from source "${skill.source}" was not installed correctly.\n\n` +
    `**Expected**\n` +
    `SKILL.md should contain the full skill content.\n\n` +
    `**Actual**\n` +
    `SKILL.md contains only fallback/template content (${text.length} bytes).\n\n` +
    `**Skill Details**\n` +
    `- Name: ${skill.name}\n` +
    `- Source ID: ${skill.source}\n` +
    `- Path: ${skill.path || "unknown"}\n` +
    `- Repository: ${repoUrl}\n` +
    `- Branch: ${branch}\n\n` +
    `**Environment**\n` +
    `- Extension Version: ${extensionVersion}\n` +
    `- VS Code: ${vscode.version}\n` +
    `- OS: ${process.platform}\n\n` +
    `**SKILL.md Content (first 200 chars)**\n` +
    `\`\`\`\n${text.substring(0, 200)}\n\`\`\``;

  await openBugReportIssue(issueTitle, issueBody);
}

/**
 * Drops the registered locations the deleted resource paths lived under. The
 * keys come from the real setting, so a `custom` install target is cleaned up
 * and an entry unrelated to the deletion is left alone.
 *
 * Lives here rather than in `extension.ts` so every path that removes a plugin
 * folder can call the same implementation.
 */
export async function unregisterPluginLocations(
  deletedFsPaths: string[],
  pluginFolderName: string,
): Promise<void> {
  if (deletedFsPaths.length === 0) {
    return;
  }
  // Same guard as registration: a build without the setting has nothing to
  // clean up, and writing it would only raise an error.
  if (!supportsPluginLocations(vscode.version)) {
    logger.info(
      `[Resource Ninja] ${messages.pluginLocationUnsupportedVersion(vscode.version)}`,
    );
    return;
  }
  try {
    const chatConfig = vscode.workspace.getConfiguration("chat");
    const existing = chatConfig.get<Record<string, boolean>>("pluginLocations");
    const keys = collectPluginLocationKeysForRemoval(
      existing,
      deletedFsPaths,
      pluginFolderName,
      isContainedPath,
    );
    if (keys.length === 0) {
      return;
    }
    await chatConfig.update(
      "pluginLocations",
      removePluginLocations(existing, keys),
      vscode.ConfigurationTarget.Global,
    );
    logger.info(
      `[Resource Ninja] Removed plugin locations: ${keys.join(", ")}`,
    );
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(
      `[Resource Ninja] Failed to remove plugin locations: ${errorMessage}`,
    );
    vscode.window.showErrorMessage(
      messages.pluginLocationRegisterFailed(errorMessage),
    );
  }
}

/**
 * A skill folder is removed only when nothing else holds it and no interrupted update
 * still points at it. Without this, a trash-first reinstall would delete the folder and
 * then have its install refused for the same reasons, leaving the copy only in the trash.
 */
async function assertSkillFolderRemovable(
  skillPath: vscode.Uri,
  name: string,
): Promise<void> {
  if (skillPath.scheme !== "file") {
    return;
  }
  if (isSkillPathBusy(skillPath.fsPath)) {
    throw new Error(messages.skillOperationInProgress(name));
  }
  if (await isSkillInstallBlocked(skillPath.fsPath)) {
    throw new Error(messages.skillRecoveryPending(name));
  }
}

/** The folder `uninstallSkill` deletes for this name. */
export async function resolveSkillUninstallUri(
  skillName: string,
  workspaceUri: vscode.Uri,
): Promise<vscode.Uri> {
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const skillsRootUri = resolveSkillsDirectoryUri(workspaceUri, config);

  // まずそのままの名前で試す（既存の互換性）
  const skillPath = vscode.Uri.joinPath(skillsRootUri, skillName);
  try {
    await vscode.workspace.fs.stat(skillPath);
    return skillPath;
  } catch {
    // 存在しない場合はサニタイズした名前で試す
    return vscode.Uri.joinPath(
      skillsRootUri,
      sanitizeResourceInstallName(skillName),
    );
  }
}

/**
 * スキルをアンインストールする
 */
export async function uninstallSkill(
  skillName: string,
  workspaceUri: vscode.Uri,
  options: UninstallOptions = {},
): Promise<UninstallSkillResult> {
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const skillsRootUri = resolveSkillsDirectoryUri(workspaceUri, config);
  const skillPath = await resolveSkillUninstallUri(skillName, workspaceUri);

  await assertSkillFolderRemovable(skillPath, skillName);
  try {
    if (!isDeleteTargetAllowed(skillPath, skillsRootUri, "skill uninstall")) {
      throw new Error(
        `Refused to delete ${skillPath.fsPath} outside ${skillsRootUri.fsPath}`,
      );
    }
    await removeUnderSkillFolderLock(skillPath.fsPath, () =>
      vscode.workspace.fs.delete(skillPath, {
        recursive: true,
        useTrash: !options.permanently,
      }),
    );
  } catch (error) {
    throw new Error(`Failed to delete skill directory: ${error}`);
  }
  // The skills root is a configurable path, so this recursive delete can take a
  // plugin folder with it. The helper only removes keys the setting actually
  // holds, so a plain skill delete removes nothing.
  await unregisterPluginLocations(
    [skillPath.fsPath],
    path.basename(skillPath.fsPath),
  );
  await synchronizeSkillGitignore(skillsRootUri, vscode.workspace);
  return {};
}

/** What `uninstallSkillByPath` deletes, and the root that bounds it. */
export function resolveUninstallPathTarget(
  relativePath: string,
  workspaceUri: vscode.Uri,
) {
  const normalizedPath = relativePath.replace(/\\/g, "/");
  const kind = detectResourceKindFromPath(normalizedPath) || "skill";
  const isAbsoluteResourcePath = path.isAbsolute(relativePath);
  const isHookConfigFile =
    kind === "hook" && isHookConfigFilePath(normalizedPath);

  let skillPath: vscode.Uri;
  // The root each branch joined against; a `..` segment in relativePath would
  // otherwise let the join escape it.
  let deleteRootUri: vscode.Uri;
  // A plugin is scanned by its manifest, but the installed unit is the whole folder.
  let pluginRootFsPath: string | undefined;
  if (isAbsoluteResourcePath) {
    const absoluteUri = vscode.Uri.file(path.normalize(relativePath));
    pluginRootFsPath =
      kind === "plugin"
        ? getPluginRootFsPathFromManifestPath(absoluteUri.fsPath)
        : undefined;
    skillPath = pluginRootFsPath
      ? vscode.Uri.file(pluginRootFsPath)
      : kind === "skill" || (kind === "hook" && !isHookConfigFile)
        ? getParentDirectoryUri(absoluteUri)
        : absoluteUri;
    // The absolute path can come from `.skill-meta.json`, so it is bounded by
    // the roots this extension installs into, not by the target's own parent.
    const config = vscode.workspace.getConfiguration("resourceNinja");
    const allowedRoots = getUninstallAllowedRootUris(workspaceUri, config);
    deleteRootUri =
      allowedRoots.find((root) =>
        isContainedPath(root.fsPath, skillPath.fsPath),
      ) ?? workspaceUri;
  } else if (kind === "skill") {
    const folderPath = normalizedPath.replace(/\/SKILL\.md$/i, "");
    const config = vscode.workspace.getConfiguration("resourceNinja");
    const skillsRootRelative = String(
      getRelativeSkillsPathForWorkspace(getConfiguredSkillsDirectory(config)),
    )
      .replace(/\\/g, "/")
      .replace(/^\/+|\/+$/g, "");
    const skillsRootUri = resolveSkillsDirectoryUri(workspaceUri, config);
    if (
      folderPath === skillsRootRelative ||
      folderPath.startsWith(`${skillsRootRelative}/`)
    ) {
      skillPath = vscode.Uri.joinPath(
        workspaceUri,
        ...folderPath.split("/").filter(Boolean),
      );
      deleteRootUri = workspaceUri;
    } else {
      skillPath = vscode.Uri.joinPath(
        skillsRootUri,
        ...folderPath.split("/").filter(Boolean),
      );
      deleteRootUri = skillsRootUri;
    }
  } else if (kind === "hook") {
    const hookFile = vscode.Uri.joinPath(
      workspaceUri,
      ...normalizedPath.split("/").filter(Boolean),
    );
    skillPath = isHookConfigFile ? hookFile : getParentDirectoryUri(hookFile);
    deleteRootUri = workspaceUri;
  } else {
    const resourceUri = vscode.Uri.joinPath(
      workspaceUri,
      ...normalizedPath.split("/").filter(Boolean),
    );
    pluginRootFsPath =
      kind === "plugin"
        ? getPluginRootFsPathFromManifestPath(resourceUri.fsPath)
        : undefined;
    skillPath = pluginRootFsPath
      ? vscode.Uri.file(pluginRootFsPath)
      : resourceUri;
    deleteRootUri = workspaceUri;
  }

  return {
    normalizedPath,
    kind,
    isAbsoluteResourcePath,
    isHookConfigFile,
    skillPath,
    deleteRootUri,
    pluginRootFsPath,
  };
}

/**
 * 相対パスからスキルフォルダを削除
 * SKILL.md の相対パスから親フォルダを特定して削除
 */
export async function uninstallSkillByPath(
  relativePath: string,
  workspaceUri: vscode.Uri,
  options: UninstallOptions = {},
): Promise<UninstallSkillResult> {
  const {
    normalizedPath,
    kind,
    isAbsoluteResourcePath,
    isHookConfigFile,
    skillPath,
    deleteRootUri,
    pluginRootFsPath,
  } = resolveUninstallPathTarget(relativePath, workspaceUri);

  if (kind === "skill") {
    await assertSkillFolderRemovable(skillPath, path.basename(skillPath.fsPath));
  }

  let hookConfigUpdate: HookConfigUpdateResult | undefined;
  try {
    if (kind === "hook" && !isHookConfigFile) {
      const hookReadmeUri = isAbsoluteResourcePath
        ? vscode.Uri.file(path.normalize(relativePath))
        : vscode.Uri.joinPath(
            workspaceUri,
            ...normalizedPath.split("/").filter(Boolean),
          );
      hookConfigUpdate = await updateHookConfigForUninstall(
        workspaceUri,
        hookReadmeUri,
      );
    }

    if (
      !isDeleteTargetAllowed(skillPath, deleteRootUri, "resource uninstall")
    ) {
      throw new Error(
        `Refused to delete ${skillPath.fsPath} outside ${deleteRootUri.fsPath}`,
      );
    }
    await removeUnderSkillFolderLock(skillPath.fsPath, () =>
      vscode.workspace.fs.delete(skillPath, {
        recursive: true,
        useTrash: !options.permanently,
      }),
    );
    if (pluginRootFsPath) {
      await unregisterPluginLocations(
        [skillPath.fsPath],
        path.basename(pluginRootFsPath),
      );
    }
    if (kind !== "skill" && !pluginRootFsPath) {
      const resourceUri = isAbsoluteResourcePath
        ? vscode.Uri.file(path.normalize(relativePath))
        : vscode.Uri.joinPath(
            workspaceUri,
            ...normalizedPath.split("/").filter(Boolean),
          );
      await deleteResourceInstallMetadata(resourceUri, kind);
      if (kind === "instruction") {
        await releaseCodexInstructionsLinkForRemovedFile(resourceUri.fsPath);
      }
    }
    if (kind === "skill") {
      await synchronizeSkillGitignore(
        getParentDirectoryUri(skillPath),
        vscode.workspace,
      );
    }
    return { hookConfigUpdate };
  } catch (error) {
    let errorMessage = String(error);
    if (hookConfigUpdate?.changed) {
      const restored = await restoreHookConfigFromBackup(hookConfigUpdate);
      if (restored) {
        errorMessage = `${errorMessage} hooks.json was restored from backup.`;
      }
    }
    throw new Error(`Failed to delete installed resource: ${errorMessage}`);
  }
}

/**
 * インストール済みスキルの一覧を取得
 */
export async function getInstalledSkills(
  workspaceUri: vscode.Uri,
): Promise<string[]> {
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const skillsPath = resolveSkillsDirectoryUri(workspaceUri, config);

  try {
    try {
      await vscode.workspace.fs.stat(skillsPath);
    } catch {
      return [];
    }

    const entries = await vscode.workspace.fs.readDirectory(skillsPath);
    // ディレクトリのみを返す
    return entries
      .filter(([name, type]) => type === vscode.FileType.Directory && !name.startsWith("."))
      .map(([name]) => name);
  } catch {
    // ディレクトリが存在しない場合は空配列
    return [];
  }
}

/**
 * スキルのメタデータ
 */
export interface SkillMeta {
  name: string;
  source: string;
  description: string;
  description_ja?: string;
  whenToUse?: string; // SKILL.md の "When to Use" セクションから抽出
  customWhenToUse?: string; // ユーザーがカスタマイズした説明（最優先）
  registrationDisabled?: boolean; // skill-only sibling extension と共有する登録状態フラグ
  incomplete?: boolean; // SKILL.md がテンプレートのみ、または実体を欠いた状態
  reinstallDisabled?: boolean; // skill-only sibling extension と共有する再インストール抑止フラグ
  reinstallDisabledReason?: string;
  reinstallDisabledAt?: string;
  categories: string[];
  installedAt: string;
  relativePath?: string; // ネストされたスキルのパス（例: "document-skills/docx"）
  remotePath?: string; // skill-only sibling extension と共有する配布元相対パス。cross-extension index matching の契約フィールド
  // 公式仕様に基づくメタデータ
  license?: string; // ライセンス（例: MIT, Apache-2.0）
  author?: string; // 作成者
  version?: string; // バージョン
  skillFilePath?: string; // SKILL.md の実パス
  [key: string]: unknown;
}

export type InstalledSkillScanError =
  | "root-stat"
  | "directory-stat"
  | "directory-read"
  | "skill-stat"
  | "metadata-read"
  | "metadata-invalid"
  | "skill-read"
  | "depth-limit"
  | "scan-failed";

/** Errors are fixed codes, capped at 32; errorCount includes omitted entries. */
export interface InstalledSkillScanResult {
  metas: SkillMeta[];
  complete: boolean;
  errors: InstalledSkillScanError[];
  errorCount: number;
  /** Uncapped count of "depth-limit" diagnostics, so a depth-only scan is recognizable past the cap. */
  depthLimitCount?: number;
}

type ScanDiagnostic = (error: InstalledSkillScanError) => void;

function isScanFileNotFoundError(error: unknown): boolean {
  const code = (error as { code?: unknown } | undefined)?.code;
  if (typeof code === "string" && code !== "ENOENT" && code !== "FileNotFound") {
    return false;
  }
  return isFileNotFoundError(error);
}

export function normalizeSkillMetaSource(
  meta: Pick<Partial<SkillMeta>, "source" | "remotePath">,
): string {
  const source = meta.source?.trim();
  const remotePath = meta.remotePath
    ?.replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");

  if (!remotePath && (!source || source === "unknown")) {
    return "local";
  }

  return (source && RETIRED_SOURCE_ALIASES[source]) || source || "unknown";
}

/** A skill the user created in place: no recorded upstream, so nothing to update. */
export function isLocalInstalledSkillMeta(
  meta: Pick<Partial<SkillMeta>, "source" | "remotePath">,
): boolean {
  return normalizeSkillMetaSource(meta) === "local" && !meta.remotePath?.trim();
}

const SKILL_SCAN_MAX_DEPTH = 3;
/** Directory reads allowed when proving that nothing lies below the depth limit. */
const SKILL_SCAN_PROBE_READ_BUDGET = 200;

/** Reads spent proving that nothing lies below the depth limit, shared by one whole scan. */
interface SkillScanProbeBudget {
  reads: number;
}

/**
 * Whether anything below the depth limit could be a skill. Only a complete, error-free walk that
 * finds no SKILL.md proves there is none: running out of budget or failing to read is "unknown".
 * The boundary folder's own SKILL.md was already found by its parent, so it does not count.
 */
async function mayContainSkillBelow(
  directory: vscode.Uri,
  budget: SkillScanProbeBudget,
): Promise<boolean> {
  const pending: vscode.Uri[] = [directory];
  while (pending.length > 0) {
    const current = pending.pop() as vscode.Uri;
    if (++budget.reads > SKILL_SCAN_PROBE_READ_BUDGET) {
      return true;
    }
    let entries: [string, vscode.FileType][];
    try {
      entries = await vscode.workspace.fs.readDirectory(current);
    } catch {
      return true;
    }
    for (const [name, type] of entries) {
      if (name === "SKILL.md" && current !== directory) {
        return true;
      }
      // Hidden folders are never scanned for skills, so they cannot hide one from the scan.
      if (type === vscode.FileType.Directory && !name.startsWith(".")) {
        pending.push(vscode.Uri.joinPath(current, name));
      }
    }
  }
  return false;
}

/**
 * ディレクトリ内のスキルを再帰的にスキャン
 * SKILL.md を持つフォルダをスキルとして検出
 * サブフォルダに SKILL.md がある場合は個別のスキルとして扱う
 */
async function scanSkillsRecursively(
  basePath: vscode.Uri,
  currentPath: vscode.Uri,
  relativePath: string,
  results: Array<{
    folderName: string;
    relativePath: string;
    metaPath: vscode.Uri;
    skillMdPath: vscode.Uri;
  }>,
  depth: number = 0,
  diagnose?: ScanDiagnostic,
  probeBudget: SkillScanProbeBudget = { reads: 0 },
): Promise<void> {
  // 最大深度を制限（無限ループ防止）
  if (depth > SKILL_SCAN_MAX_DEPTH) {
    // Resource folders inside a skill (scripts, assets) are the usual reason for reaching the
    // limit, so it is only a diagnostic when a skill could really be hidden below it.
    if (diagnose && (await mayContainSkillBelow(currentPath, probeBudget))) {
      diagnose("depth-limit");
    }
    return;
  }

  try {
    try {
      await vscode.workspace.fs.stat(currentPath);
    } catch {
      diagnose?.("directory-stat");
      return;
    }

    const entries = await vscode.workspace.fs.readDirectory(currentPath);
    const dirs = entries.filter(
      ([, type]) => type === vscode.FileType.Directory,
    );

    for (const [folderName] of dirs) {
      // 隠しフォルダはスキップ
      if (folderName.startsWith(".")) continue;

      const subPath = vscode.Uri.joinPath(currentPath, folderName);
      const skillMdPath = vscode.Uri.joinPath(subPath, "SKILL.md");
      const metaPath = vscode.Uri.joinPath(subPath, ".skill-meta.json");
      const subRelativePath = relativePath
        ? `${relativePath}/${folderName}`
        : folderName;

      // SKILL.md が存在するか確認
      let hasSkillMd = false;
      try {
        await vscode.workspace.fs.stat(skillMdPath);
        hasSkillMd = true;
      } catch (error) {
        if (diagnose && !isScanFileNotFoundError(error)) {
          diagnose?.("skill-stat");
        }
        // SKILL.md がない
      }

      if (hasSkillMd) {
        // このフォルダはスキル
        results.push({
          folderName,
          relativePath: subRelativePath,
          metaPath,
          skillMdPath,
        });
      }

      // サブフォルダも再帰的にスキャン
      await scanSkillsRecursively(
        basePath,
        subPath,
        subRelativePath,
        results,
        depth + 1,
        diagnose,
        probeBudget,
      );
    }
  } catch {
    diagnose?.("directory-read");
    // ディレクトリ読み取りエラー
  }
}

/** Puts SKILL.md's description into a sidecar, keeping a translation. */
function applyNewDescription(
  meta: { description?: string; description_ja?: string },
  description: string,
): boolean {
  const merged = mergeScannedDescription(
    {
      description: meta.description ?? "",
      description_ja: meta.description_ja,
    },
    { description },
    false,
  );
  if (
    meta.description === merged.description &&
    meta.description_ja === merged.description_ja
  ) {
    return false;
  }
  Object.assign(meta, merged);
  return true;
}

/**
 * インストール済みスキルのメタデータを再抽出（アップデート時用）
 * SKILL.md から description と whenToUse を再抽出してメタデータファイルを更新
 */
export async function refreshSkillMetadata(
  workspaceUri: vscode.Uri,
): Promise<number> {
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const skillsPath = resolveSkillsDirectoryUri(workspaceUri, config);

  let updatedCount = 0;

  try {
    try {
      await vscode.workspace.fs.stat(skillsPath);
    } catch {
      return 0;
    }

    const entries = await vscode.workspace.fs.readDirectory(skillsPath);
    // Hidden folders are never skills (an update stages in one).
    const dirs = entries.filter(
      ([name, type]) => type === vscode.FileType.Directory && !name.startsWith("."),
    );

    for (const [folderName] of dirs) {
      const metaPath = vscode.Uri.joinPath(
        skillsPath,
        folderName,
        ".skill-meta.json",
      );
      const skillMdPath = vscode.Uri.joinPath(
        skillsPath,
        folderName,
        "SKILL.md",
      );

      const read = await readJsonObject<Record<string, unknown>>(metaPath);
      if (read.status === "unreadable" || read.status === "invalid") {
        // Replacing it would lose where the copy came from and its revision.
        logger.warn(
          `[Resource Ninja] Kept ${folderName}/.skill-meta.json as it is: it is ${read.status}.`,
        );
        continue;
      }

      try {
        if (read.status === "loaded") {
          const meta = read.value as Partial<SkillMeta> & Record<string, unknown>;
          const normalizedSource = normalizeSkillMetaSource(meta);

          // The sidecar can arrive from a third-party repository, so a path found
          // inside it is dropped instead of being written back.
          let updated = stripSkillMetaLocalPaths(meta);

          // SKILL.md から description と whenToUse を再抽出
          const newDescription =
            await extractDescriptionFromSkillMd(skillMdPath);
          const newWhenToUse = await extractWhenToUseFromSkillMd(skillMdPath);

          // description が変更された場合
          if (newDescription && applyNewDescription(meta, newDescription)) {
            updated = true;
          }

          // whenToUse が変更された場合
          // （customWhenToUse がある場合は whenToUse のみ更新、ユーザーのカスタム値は保持）
          if (meta.whenToUse !== newWhenToUse) {
            meta.whenToUse = newWhenToUse || undefined;
            updated = true;
          }

          if (meta.source !== normalizedSource) {
            meta.source = normalizedSource;
            updated = true;
          }

          if (updated) {
            // メタデータを保存
            await vscode.workspace.fs.writeFile(
              metaPath,
              Buffer.from(JSON.stringify(meta, null, 2), "utf-8"),
            );
            updatedCount++;
            logger.info(
              `[Resource Ninja] Refreshed metadata for ${folderName}`,
            );
          }
        } else {
          // メタデータがない場合は新規作成
          const { name, description } =
            await extractNameAndDescriptionFromSkillMd(skillMdPath, folderName);
          const whenToUse = await extractWhenToUseFromSkillMd(skillMdPath);

          const newMeta: SkillMeta = {
            name,
            source: normalizeSkillMetaSource({}),
            description,
            whenToUse: whenToUse || undefined,
            categories: [],
            installedAt: new Date().toISOString(),
          };

          await vscode.workspace.fs.writeFile(
            metaPath,
            Buffer.from(JSON.stringify(newMeta, null, 2), "utf-8"),
          );
          updatedCount++;
          logger.info(
            `[Resource Ninja] Created metadata for ${folderName}: ${whenToUse}`,
          );
        }
      } catch (error) {
        logger.warn(
          `[Resource Ninja] Could not refresh metadata for ${folderName}: ${error instanceof Error ? error.message : "unknown"}`,
        );
      }
    }
  } catch {
    // skills ディレクトリがない場合は何もしない
  }

  return updatedCount;
}

/**
 * 単一スキルのメタデータを SKILL.md から再抽出して更新
 * @param skillMdUri SKILL.md ファイルの URI
 * @returns 更新されたかどうか
 */
export async function refreshSingleSkillMetadata(
  skillMdUri: vscode.Uri,
  strict = false,
): Promise<boolean> {
  // SKILL.md の親ディレクトリ（スキルフォルダ）を取得
  const skillPath = vscode.Uri.joinPath(skillMdUri, "..");
  const metaPath = vscode.Uri.joinPath(skillPath, ".skill-meta.json");

  try {
    // 既存のメタデータを読み込む
    const content = await vscode.workspace.fs.readFile(metaPath);
    const meta = JSON.parse(stripBom(Buffer.from(content).toString("utf-8")));
    if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
      throw new TypeError("Expected a JSON object");
    }

    // The sidecar can arrive from a third-party repository, so a path found
    // inside it is dropped instead of being written back.
    let updated = stripSkillMetaLocalPaths(meta);

    // SKILL.md から description と whenToUse を再抽出
    const newDescription = await extractDescriptionFromSkillMd(skillMdUri, strict);
    const newWhenToUse = await extractWhenToUseFromSkillMd(skillMdUri, undefined, strict);
    const normalizedSource = normalizeSkillMetaSource(meta);

    // description が変更された場合
    if (newDescription && applyNewDescription(meta, newDescription)) {
      updated = true;
    }

    // whenToUse が変更された場合
    if (meta.whenToUse !== newWhenToUse) {
      meta.whenToUse = newWhenToUse || undefined;
      updated = true;
    }

    if (meta.source !== normalizedSource) {
      meta.source = normalizedSource;
      updated = true;
    }

    if (updated) {
      // A folder that is being removed or replaced must not be recreated here.
      await vscode.workspace.fs.stat(skillMdUri);
      await vscode.workspace.fs.writeFile(
        metaPath,
        Buffer.from(JSON.stringify(meta, null, 2), "utf-8"),
      );
      logger.info(
        `[Resource Ninja] Updated metadata from SKILL.md: ${skillMdUri.fsPath}`,
      );
      return true;
    }

    return false;
  } catch (error) {
    if (strict) { throw error; }
    // メタデータがない場合は何もしない（インストールされていないスキル）
    return false;
  }
}

/**
 * インストール済みスキルのメタデータを取得
 * サブフォルダも再帰的にスキャンしてネストされたスキルも検出
 */
export async function getInstalledSkillsWithMeta(
  workspaceUri: vscode.Uri,
): Promise<SkillMeta[]> {
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const skillsPath = resolveSkillsDirectoryUri(workspaceUri, config);

  return getInstalledSkillsWithMetaFromRoot(skillsPath);
}

export async function getInstalledSkillsWithMetaFromRoot(
  skillsPath: vscode.Uri,
): Promise<SkillMeta[]> {
  return scanInstalledSkillsWithMetaFromRoot(skillsPath);
}

export async function getInstalledSkillsWithMetaResult(
  workspaceUri: vscode.Uri,
): Promise<InstalledSkillScanResult> {
  try {
    const config = vscode.workspace.getConfiguration("resourceNinja");
    return await getInstalledSkillsWithMetaResultFromRoot(
      resolveSkillsDirectoryUri(workspaceUri, config),
    );
  } catch {
    return { metas: [], complete: false, errors: ["scan-failed"], errorCount: 1 };
  }
}

export async function getInstalledSkillsWithMetaResultFromRoot(
  skillsPath: vscode.Uri,
): Promise<InstalledSkillScanResult> {
  const errors: InstalledSkillScanError[] = [];
  let errorCount = 0;
  let depthLimitCount = 0;
  const metas = await scanInstalledSkillsWithMetaFromRoot(skillsPath, (error) => {
    errorCount++;
    if (error === "depth-limit") depthLimitCount++;
    if (errors.length < 32) errors.push(error);
  });
  return {
    metas,
    complete: errorCount === 0,
    errors,
    errorCount,
    ...(depthLimitCount ? { depthLimitCount } : {}),
  };
}

async function scanInstalledSkillsWithMetaFromRoot(
  skillsPath: vscode.Uri,
  diagnose?: ScanDiagnostic,
): Promise<SkillMeta[]> {
  try {
    try {
      await vscode.workspace.fs.stat(skillsPath);
    } catch (error) {
      if (diagnose && !isScanFileNotFoundError(error)) diagnose("root-stat");
      return [];
    }

    // 再帰的にスキルをスキャン
    const skillEntries: Array<{
      folderName: string;
      relativePath: string;
      metaPath: vscode.Uri;
      skillMdPath: vscode.Uri;
    }> = [];
    await scanSkillsRecursively(
      skillsPath,
      skillsPath,
      "",
      skillEntries,
      0,
      diagnose,
    );

    const metas: SkillMeta[] = [];
    for (const entry of skillEntries) {
      let metadataRead = false;
      try {
        const content = await vscode.workspace.fs.readFile(entry.metaPath);
        metadataRead = true;
        const meta = JSON.parse(Buffer.from(content).toString("utf-8"));
        // The sidecar can arrive from a third-party repository, so its path
        // fields are replaced by where this scan actually found the resource.
        stripSkillMetaLocalPaths(meta);
        meta.name ||= entry.folderName;
        meta.source = normalizeSkillMetaSource(meta);
        meta.relativePath = entry.relativePath;
        meta.skillFilePath = entry.skillMdPath.fsPath;
        metas.push(meta);
      } catch (error) {
        if (metadataRead) {
          diagnose?.("metadata-invalid");
        } else if (diagnose && !isScanFileNotFoundError(error)) {
          diagnose("metadata-read");
        }
        // メタデータがない場合は SKILL.md から name と description を読み取る
        const { name, description, license, author, version } =
          await extractMetadataFromSkillMd(
            entry.skillMdPath,
            entry.folderName,
            diagnose,
          );
        // When to Use セクションも抽出
        const whenToUse = await extractWhenToUseFromSkillMd(
          entry.skillMdPath,
          diagnose,
        );
        metas.push({
          name,
          source: normalizeSkillMetaSource({}),
          description,
          whenToUse: whenToUse || undefined,
          categories: [],
          installedAt: "",
          relativePath: entry.relativePath,
          license,
          author,
          version,
          skillFilePath: entry.skillMdPath.fsPath,
        });
      }
    }
    return metas;
  } catch {
    diagnose?.("scan-failed");
    return [];
  }
}

/**
 * SKILL.md ファイルから name と description を抽出する
 * frontmatter の name, description フィールドを読み取る
 * frontmatter がない場合は # ヘッダーから name を抽出
 */
async function extractNameAndDescriptionFromSkillMd(
  skillMdUri: vscode.Uri,
  fallbackName: string,
): Promise<{ name: string; description: string }> {
  try {
    const content = await vscode.workspace.fs.readFile(skillMdUri);
    const text = Buffer.from(content).toString("utf-8");
    const normalizedText = normalizeNewlines(text);

    // frontmatter を解析
    const frontmatterMatch = normalizedText.match(/^---\n([\s\S]*?)\n---/);
    if (frontmatterMatch) {
      const frontmatter = frontmatterMatch[1];

      // name フィールドを抽出
      let name = fallbackName;
      const nameMatch = frontmatter.match(/^name:\s*(.+)$/m);
      if (nameMatch) {
        name = nameMatch[1].trim().replace(/^["']|["']$/g, "");
      }

      // description を抽出
      const description = extractDescriptionFromFrontmatter(frontmatter);

      return { name, description };
    }

    // frontmatter がない場合は # ヘッダーから name を抽出
    const headerMatch = normalizedText.match(/^#\s+(.+)$/m);
    if (headerMatch) {
      const name = headerMatch[1].trim();
      // 2行目以降で説明文を探す（空行を除く）
      const lines = normalizedText.split("\n").slice(1);
      let description = "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (
          trimmed &&
          !trimmed.startsWith("#") &&
          !trimmed.startsWith("Source:")
        ) {
          description = trimmed;
          break;
        }
      }
      return { name, description };
    }

    return { name: fallbackName, description: "" };
  } catch {
    return { name: fallbackName, description: "" };
  }
}

/**
 * SKILL.md ファイルからメタデータを抽出する
 * frontmatter の name, description, license, metadata.author, metadata.version を読み取る
 */
async function extractMetadataFromSkillMd(
  skillMdUri: vscode.Uri,
  fallbackName: string,
  diagnose?: ScanDiagnostic,
): Promise<{
  name: string;
  description: string;
  license?: string;
  author?: string;
  version?: string;
}> {
  try {
    const content = await vscode.workspace.fs.readFile(skillMdUri);
    const text = Buffer.from(content).toString("utf-8");
    const normalizedText = normalizeNewlines(text);

    // frontmatter を解析
    const frontmatterMatch = normalizedText.match(/^---\n([\s\S]*?)\n---/);
    if (frontmatterMatch) {
      const frontmatter = frontmatterMatch[1];

      // name フィールドを抽出
      let name = fallbackName;
      const nameMatch = frontmatter.match(/^name:\s*(.+)$/m);
      if (nameMatch) {
        name = nameMatch[1].trim().replace(/^["']|["']$/g, "");
      }

      // description を抽出
      const description = extractDescriptionFromFrontmatter(frontmatter);

      // license を抽出
      let license: string | undefined;
      const licenseMatch = frontmatter.match(/^license:\s*(.+)$/m);
      if (licenseMatch) {
        license = licenseMatch[1].trim().replace(/^["']|["']$/g, "");
      }

      // metadata セクションから author と version を抽出
      let author: string | undefined;
      let version: string | undefined;

      // metadata.author または author を抽出
      const authorMatch = frontmatter.match(/^\s*author:\s*(.+)$/m);
      if (authorMatch) {
        author = authorMatch[1].trim().replace(/^["']|["']$/g, "");
      }

      // metadata.version または version を抽出
      const versionMatch = frontmatter.match(/^\s*version:\s*(.+)$/m);
      if (versionMatch) {
        version = versionMatch[1].trim().replace(/^["']|["']$/g, "");
      }

      return { name, description, license, author, version };
    }

    return { name: fallbackName, description: "" };
  } catch {
    diagnose?.("skill-read");
    return { name: fallbackName, description: "" };
  }
}

/**
 * frontmatter から description を抽出
 */
/**
 * A block scalar (`>-`, `|`) or a value starting on the next line holds the text
 * in the more indented lines below.
 */
function readBlockDescription(frontmatter: string): string | undefined {
  const lines = frontmatter.split("\n");
  const start = lines.findIndex((line) =>
    /^description:(?:[ \t]*[>|][0-9+-]*)?(?:[ \t]+#.*)?[ \t]*$/.test(line),
  );
  if (start < 0) {
    return undefined;
  }
  const body: string[] = [];
  let indent: number | undefined;
  for (const line of lines.slice(start + 1)) {
    if (!line.trim()) {
      body.push("");
      continue;
    }
    const current = line.length - line.trimStart().length;
    indent ??= current;
    if (current === 0 || current < indent) {
      break;
    }
    body.push(line.slice(indent));
  }
  const text = body
    .join(/^description:[ \t]*\|/.test(lines[start]) ? "\n" : " ")
    .trim();
  // A quoted value on the next line keeps no quotes.
  return /^description:(?:[ \t]+#.*)?[ \t]*$/.test(lines[start])
    ? text.replace(/^(["'])([\s\S]*)\1$/, "$2")
    : text;
}

function extractDescriptionFromFrontmatter(frontmatter: string): string {
  const block = readBlockDescription(frontmatter);
  let description = block ?? "";

  // ダブルクォート対応
  const doubleQuoteMatch = frontmatter.match(
    /^description:\s*"([^"]*(?:""[^"]*)*)"/m,
  );
  if (!description && doubleQuoteMatch) {
    description = doubleQuoteMatch[1].replace(/""/g, '"');
  }

  // シングルクォート対応
  const singleQuoteMatch = frontmatter.match(
    /^description:\s*'([^']*(?:''[^']*)*)'/m,
  );
  if (!description && singleQuoteMatch) {
    description = singleQuoteMatch[1].replace(/''/g, "'");
  }

  // クォートなし（1行）。空の引用符は、そのまま空にする
  if (block === undefined && !doubleQuoteMatch && !singleQuoteMatch) {
    const plainMatch = frontmatter.match(/^description:[ \t]*(.+)$/m);
    if (plainMatch) {
      description = plainMatch[1].trim();
    }
  }

  // 長い説明は切り詰める（AGENTS.md 用に短くする）
  const maxLength = 200;
  if (description.length > maxLength) {
    const periodIndex = description.indexOf("。");
    const dotIndex = description.indexOf(". ");
    const cutIndex =
      periodIndex !== -1 && periodIndex < maxLength
        ? periodIndex + 1
        : dotIndex !== -1 && dotIndex < maxLength
          ? dotIndex + 1
          : maxLength;

    description = description.substring(0, cutIndex).trim();
    if (description.length === maxLength) {
      description += "...";
    }
  }

  return description;
}

/**
 * SKILL.md ファイルから description を抽出する
 * frontmatter の description フィールドを読み取り、長い場合は切り詰める
 */
export async function extractDescriptionFromSkillMd(
  skillMdUri: vscode.Uri,
  strict = false,
): Promise<string> {
  try {
    const content = await vscode.workspace.fs.readFile(skillMdUri);
    const text = Buffer.from(content).toString("utf-8");
    const normalizedText = normalizeNewlines(text);

    // frontmatter を解析
    const frontmatterMatch = normalizedText.match(/^---\n([\s\S]*?)\n---/);
    if (!frontmatterMatch) {
      return "";
    }

    return extractDescriptionFromFrontmatter(frontmatterMatch[1]);
  } catch (error) {
    if (strict) { throw error; }
    return "";
  }
}

/**
 * SKILL.md ファイルから "When to Use" セクションを抽出する
 * ## When to Use または ## いつ使うか などのセクションを検出し、内容を返す
 * セクションがない場合は、# タイトルの次の段落を使用
 */
/**
 * SKILL.md ファイルから "When to Use" セクションを抽出する
 * 箇条書き・テーブル・段落形式に対応
 */
async function extractWhenToUseFromSkillMd(
  skillMdUri: vscode.Uri,
  diagnose?: ScanDiagnostic,
  strict = false,
): Promise<string> {
  try {
    const content = await vscode.workspace.fs.readFile(skillMdUri);
    const text = Buffer.from(content).toString("utf-8");
    return parseWhenToUseFromText(text);
  } catch (error) {
    if (strict) { throw error; }
    diagnose?.("skill-read");
    return "";
  }
}

/**
 * テキストから "When to Use" セクションを抽出する（純粋関数・テスト可能）
 * @param text SKILL.md のテキスト内容
 * @returns 抽出された When to Use 文字列（最大200文字）
 */
export function parseWhenToUseFromText(text: string): string {
  const normalizedText = normalizeNewlines(text);
  // "When to Use" セクションを検出（英語・日本語対応）
  // 終了条件: 次の ## セクション、--- 区切り、または EOF
  // m フラグを使わず \n## で行頭をマッチさせる（$ がマルチラインで各行末にマッチするのを防ぐ）
  const sectionMatch = normalizedText.match(
    /\n##\s*(When to Use|When To Use|いつ使うか|使用タイミング|Usage|使い方)\s*\n([\s\S]*?)(?=\n##\s|\n---\n|\n*$)/i,
  );

  let sectionContent = "";

  if (sectionMatch) {
    sectionContent = sectionMatch[2].trim();
  } else {
    // フォールバック: # タイトルの次の段落を抽出
    // frontmatter をスキップ
    let bodyText = normalizedText;
    const frontmatterMatch = normalizedText.match(/^---\n[\s\S]*?\n---\n*/);
    if (frontmatterMatch) {
      bodyText = normalizedText.substring(frontmatterMatch[0].length);
    }

    // # タイトル行を見つけて、その後の最初の段落を取得
    const lines = bodyText.split("\n");
    let foundTitle = false;
    const paragraphLines: string[] = [];

    for (const line of lines) {
      const trimmed = line.trim();

      if (!foundTitle) {
        // # で始まるタイトル行を探す
        if (/^#\s+/.test(trimmed)) {
          foundTitle = true;
        }
        continue;
      }

      // タイトル後の空行をスキップ
      if (!trimmed) {
        if (paragraphLines.length > 0) {
          // 段落が終わった
          break;
        }
        continue;
      }

      // 次のセクション（## など）に到達したら終了
      if (/^#/.test(trimmed)) {
        break;
      }

      // コードブロック、リスト等はスキップ
      if (/^```/.test(trimmed) || /^[-*]\s+\*\*/.test(trimmed)) {
        break;
      }

      paragraphLines.push(trimmed);

      // 最大2行まで
      if (paragraphLines.length >= 2) {
        break;
      }
    }

    sectionContent = paragraphLines.join(" ");
  }

  if (!sectionContent) {
    return "";
  }

  const lines = sectionContent.split("\n");
  const extractedItems: string[] = [];

  // テーブル形式かどうかを検出（| で始まる行があるか）
  const hasTableLines = lines.some((line) => line.trim().startsWith("|"));

  if (hasTableLines) {
    // テーブル形式の場合：各行の全セルを結合（"キー: 値" 形式）
    for (const line of lines) {
      const trimmed = line.trim();

      // テーブル行でない場合はスキップ
      if (!trimmed.startsWith("|")) {
        continue;
      }

      // セパレータ行をスキップ（|---|---| のパターン）
      if (/^\|[\s\-:]+\|/.test(trimmed) && !trimmed.match(/[a-zA-Z0-9]/)) {
        continue;
      }

      // セルを抽出
      const cells = trimmed
        .split("|")
        .map(
          (c) =>
            c
              .trim()
              .replace(/\*\*/g, "") // bold マーカーを除去
              .replace(/`([^`]+)`/g, "$1"), // インラインコードを除去
        )
        .filter((c) => c.length > 0);

      if (cells.length > 0) {
        const firstCell = cells[0];

        // ヘッダーっぽい行はスキップ（Action, Triggers, Pattern 等）
        if (
          /^(action|trigger|pattern|use case|when|scenario|situation)s?$/i.test(
            firstCell,
          )
        ) {
          continue;
        }

        // 全セルを結合（2列以上の場合は "キー: 値" 形式）
        let rowContent = "";
        if (cells.length >= 2) {
          // 最初のセルが短い場合はキーとして使用（例: "Create: New .agent.md, ..."）
          if (firstCell.length <= 20) {
            rowContent = `${firstCell}: ${cells.slice(1).join(", ")}`;
          } else {
            // 全セルをカンマで結合
            rowContent = cells.join(", ");
          }
        } else {
          rowContent = firstCell;
        }

        if (rowContent) {
          extractedItems.push(rowContent);
        }
      }
    }
  } else {
    // リスト形式または段落形式の場合
    for (const line of lines) {
      const trimmed = line.trim();

      // リスト項目を検出（- や * や 数字. で始まる行）
      if (/^[-*•]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
        // マーカーを除去して内容のみ取得
        const itemContent = trimmed
          .replace(/^[-*•]\s+/, "")
          .replace(/^\d+\.\s+/, "")
          .replace(/\*\*([^*]+)\*\*/g, "$1"); // bold を除去
        extractedItems.push(itemContent);
      } else if (
        trimmed &&
        !trimmed.startsWith("#") &&
        extractedItems.length === 0
      ) {
        // 段落テキストの場合（リストがまだない場合）
        extractedItems.push(trimmed);
      }
    }
  }

  if (extractedItems.length === 0) {
    return "";
  }

  // 200文字以内で可能な限り多くの項目を結合
  const maxLength = 200;
  let result = "";
  let itemCount = 0;

  for (const item of extractedItems) {
    const separator = itemCount > 0 ? "; " : "";
    const candidate = result + separator + item;

    if (candidate.length <= maxLength) {
      result = candidate;
      itemCount++;
    } else if (itemCount === 0) {
      // 最初の項目すら入らない場合は切り詰め
      result = item.substring(0, maxLength - 3) + "...";
      break;
    } else {
      // これ以上入らないので終了
      break;
    }
  }

  return result;
}

/**
 * フォールバック SKILL.md を作成
 */
async function createFallbackSkillMd(
  skillPath: vscode.Uri,
  skill: Skill,
): Promise<void> {
  const content = `# ${skill.name}

${skill.description}

Source: ${skill.source}
`;
  const skillMdPath = vscode.Uri.joinPath(skillPath, "SKILL.md");
  await vscode.workspace.fs.writeFile(
    skillMdPath,
    Buffer.from(content, "utf-8"),
  );
}

/**
 * GitHub Contents API の directory listing が 403 などで失敗しても、
 * `<remotePath>/SKILL.md` を raw URL から直接取得して復旧を試みる。
 *
 * - raw.githubusercontent.com は匿名で取得し、404 の場合だけ token 付きで再試行する。
 * - 取得できた SKILL.md が実体（>100 bytes）のときだけ書き込み、true を返す。
 * - 失敗時は false を返し、呼び出し側で template fallback に委ねる。
 */
export async function recoverPrimarySkillMdFromRaw(
  skillPath: vscode.Uri,
  owner: string,
  repo: string,
  branch: string,
  remotePath: string,
  token?: string,
  stopOnRateLimit = false,
): Promise<boolean> {
  const cleanPath = (remotePath || "").replace(/^\/+|\/+$/g, "");
  const rawBase = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeGitRefForPath(branch)}`;
  const rawUrl = cleanPath
    ? `${rawBase}/${encodeGitHubPathForUrl(cleanPath)}/SKILL.md`
    : `${rawBase}/SKILL.md`;
  const contentPath = cleanPath ? `${cleanPath}/SKILL.md` : "SKILL.md";
  try {
    const content = await fetchFileBytes(
      rawUrl,
      token,
      buildGitHubContentsApiUrl(owner, repo, branch, contentPath),
      stopOnRateLimit,
    );
    if (Buffer.from(content).toString("utf-8").trim().length <= 100) {
      return false;
    }
    const skillMdPath = vscode.Uri.joinPath(skillPath, "SKILL.md");
    await vscode.workspace.fs.writeFile(skillMdPath, content);
    logger.info(
      `Recovered SKILL.md from raw URL after directory listing failure: ${rawUrl}`,
    );
    return true;
  } catch (rawError) {
    throwIfRateLimited(rawError, stopOnRateLimit);
    logger.warn(
      `Raw SKILL.md recovery failed (${rawUrl}): ${
        rawError instanceof Error ? rawError.message : String(rawError)
      }`,
    );
    return false;
  }
}

/**
 * バグレポートを GitHub Issue として開く
 */
async function openBugReport(
  skill: Skill,
  source: Source | undefined,
  url: string,
  errorType: string,
  hasToken: boolean,
): Promise<void> {
  const extensionVersion =
    vscode.extensions.getExtension("yamapan.agent-resources-ninja")?.packageJSON
      ?.version || "unknown";

  const repoUrl = source?.url || "unknown";
  const branch = source?.branch || "default";
  const githubAuth = await resolveGitHubToken();

  const issueTitle = `[Bug] Skill not found: ${skill.name}`;
  const issueBody =
    `**Issue**\n` +
    `Skill "${skill.name}" from source "${skill.source}" could not be downloaded.\n\n` +
    `**Error**\n` +
    `${errorType}\n\n` +
    `**Skill Details**\n` +
    `- Name: ${skill.name}\n` +
    `- Source ID: ${skill.source}\n` +
    `- Path: ${skill.path || "unknown"}\n` +
    `- Repository: ${repoUrl}\n` +
    `- Branch: ${branch}\n` +
    `- Failed URL: ${url}\n\n` +
    `**Environment**\n` +
    `- Extension Version: ${extensionVersion}\n` +
    `- VS Code: ${vscode.version}\n` +
    `- OS: ${process.platform}\n` +
    `- GitHub Authentication: ${hasToken ? "configured" : "not configured"}\n\n` +
    `- GitHub Credential Source: ${githubAuth.source}\n\n` +
    `**Possible Cause**\n` +
    buildSkillNotFoundPossibleCause(hasToken);

  await openBugReportIssue(issueTitle, issueBody);
}

/**
 * URL からファイル内容を取得
 */
function buildGitHubContentsApiUrl(
  owner: string,
  repo: string,
  branch: string,
  contentPath: string,
): string {
  return `https://api.github.com/repos/${owner}/${repo}/contents/${encodeGitHubPathForUrl(contentPath)}?ref=${encodeURIComponent(branch)}`;
}

// バイナリ（.pptx / .tar.gz など）や UTF-8 BOM を壊さないよう、文字列を経由せず
// バイト列のまま取得して書き込む。
export async function fetchFileBytes(
  url: string,
  token?: string,
  authenticatedUrl?: string,
  stopOnRateLimit = false,
): Promise<Uint8Array> {
  const response = await fetchGitHubWithOptionalAuthRetry(url, {
    accept: "text/plain",
    token,
    authenticatedUrl,
    stopOnRateLimit,
  });
  if (!response.ok) {
    if (response.status === 403 || response.status === 429) {
      const bodyText = await response
        .clone()
        .text()
        .catch(() => "");
      const failure = createGitHubResponseError(
        response,
        bodyText,
        `HTTP ${response.status}`,
      );
      if (failure.kind === "rate-limit" || failure.rootCauseKind === "rate-limit") {
        throw failure;
      }
    }
    throw Object.assign(
      new Error(
        `HTTP ${response.status}: ${response.statusText} (URL: ${url})`,
      ),
      response.status >= 500 ? { rootCauseKind: "server-error" as const } : {},
    );
  }
  // 空ファイル（例: Python の __init__.py）も正常なので、
  // HTTP 200 が返れば内容が空でもエラーにしない
  return new Uint8Array(await response.arrayBuffer());
}
