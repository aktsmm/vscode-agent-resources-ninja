// インデックス更新とGitHub検索機能
// GitHub API を使用してスキルを検索・更新

import * as vscode from "vscode";
import * as path from "path";
import {
  SkillIndex,
  Skill,
  Source,
  Bundle,
  ResourceKind,
  createBundleKey,
  findBundledPresetSource,
  getResourceKind,
  normalizeGitHubRepoUrl,
  saveSkillIndex,
  loadSkillIndex,
  LocalSkillIndexProtectedError,
} from "./skillIndex";
import {
  AGENT_PLUGINS_MANIFEST_KIND,
  getAgentPluginsConformanceIssue,
  getAgentPluginsMcpSchemaIssue,
  isAgentPluginsManifest,
  markAgentPluginsIssueDescription,
  detectResourceKindFromPath,
  detectPluginChildResourceKind,
  getDefaultResourceCategories,
  getFallbackResourceName,
  getPluginIdFromPath,
  getPluginManifestInfoByRoot,
  getPluginManifestKindFromPath,
  getOwningPluginManifestInfo,
  getMcpConfigMetadata,
  qualifyPluginOwnedResourceName,
  getPluginRootFromManifestPath,
  getResourceInstallPath,
  getSkillRootDirectoriesFromPaths,
  isNestedResourcePathUnderSkillRoot,
  isHookConfigFilePath,
  isReferenceManifestPath,
  parseReferenceManifest,
} from "./resourceKinds";
export {
  AGENT_PLUGINS_MANIFEST_SCHEMA,
  AGENT_PLUGINS_MANIFEST_KIND,
  declaresAgentPluginsSchema,
  getAgentPluginsNameIssue,
  getAgentPluginsManifestIssue,
  getAgentPluginsConformanceIssue,
  markAgentPluginsIssueDescription,
  isAgentPluginsManifest,
} from "./resourceKinds";
import { isJapanese, messages } from "./i18n";
import {
  normalizeRegistryIndexRow,
  normalizeSearchIndexRow,
} from "./indexDataNormalization";
import {
  getGitHubAuthRecoveryPolicy,
  getGitHubToken,
  getGhCliAuthStatus,
  getGhCliTokenForUser,
  hasClearableGitHubToken,
  isGhCliAvailable,
  isGitHubTokenValid,
  resolveGitHubToken,
  switchGhCliAccount,
  GitHubTokenSource,
  verifyActiveGhCliAccount,
} from "./githubAuth";
export { checkGitHubAuth } from "./githubAuth";
import {
  GitHubAuthRecoveryOutcome,
  recoverSelectedGhCliAccount,
} from "./authRecovery";
import { LICENSE_EXTRACTION, INDEX_LIMITS } from "./constants";
import { encodeGitHubPathForUrl, encodeGitRefForPath } from "./gitHubRefSafety";
import { logger } from "./logger";
import { SELF_EXTENSION_ID } from "./coexistence";
import { resetGitHubCredentialBlocklist } from "./githubCredentialBlocklist";
import {
  fetchGitHubWithOptionalAuthRetry,
  fetchGitHubWithTimeout,
  getLowGitHubQuota,
  GITHUB_REQUEST_TIMEOUT_MS,
} from "./githubFetch";
import {
  createGitHubResponseError,
  formatGitHubFailureLogLine,
  getGitHubEffectiveFailureKind,
  GH_SSO_REFRESH_COMMAND,
  getPublicRepoFallback,
  getSourceOwner,
  getSsoDeferredOwner,
  GitHubResponseError,
  isGitHubResponseError,
  type PublicTreeSnapshot,
} from "./githubResponse";
import {
  readSharedResourceIndex,
  shouldRunSharedScan,
  updateSharedScanMetadata,
} from "./sharedResourceIndexStore";
import { sortSourcesByFreshness, stampIndexedSources } from "./sourceFreshness";
import {
  createEmptySourceScanError,
  assertSourceRepositoryIdentity,
  mergeScannedSource,
  mergeScannedResources,
  reconcileSourceScanResult,
  resourceScanKey,
} from "./sourceUpdateReconcile";
import {
  DISABLE_MODEL_INVOCATION_KEY,
  USER_INVOCABLE_KEY,
  normalizeArgumentHint,
  parseSkillExecutionContext,
  resolveSkillInvocationFromValues,
  type SkillExecutionContext,
  type SkillInvocation,
} from "./skillInvocationMode";

const FETCH_CONCURRENCY = 8;

/** The error a bulk update raises instead of spending the last of the API quota. */
export function getQuotaStopError(
  ignoreAnonymous: boolean = false,
): GitHubResponseError | undefined {
  const low = getLowGitHubQuota(Date.now(), ignoreAnonymous);
  return low
    ? new GitHubResponseError(
        "rate-limit",
        403,
        "GitHub API quota is nearly exhausted; stopped before using the rest.",
        low.resetAt,
      )
    : undefined;
}

function assertMutableIndexShape(
  currentIndex: SkillIndex,
  operation: string,
): void {
  for (const fieldName of ["sources", "skills", "categories"] as const) {
    if (!Array.isArray(currentIndex[fieldName])) {
      throw new Error(
        `[Resource Ninja] Cannot ${operation}: resource index field "${fieldName}" must be an array.`,
      );
    }
  }
  if (
    currentIndex.bundles !== undefined &&
    !Array.isArray(currentIndex.bundles)
  ) {
    throw new Error(
      `[Resource Ninja] Cannot ${operation}: resource index field "bundles" must be an array when present.`,
    );
  }
}

function normalizeResourceDescription(
  description: string,
  kind: ResourceKind,
  name: string,
): string {
  const trimmed = description.trim();
  if (trimmed && trimmed !== "{" && trimmed !== "}") {
    return trimmed;
  }
  if (kind === "mcp") {
    return `MCP configuration for ${name}`;
  }
  if (kind === "plugin") {
    return `Plugin manifest for ${name}`;
  }
  if (kind === "cursor-rule") {
    return `Cursor rule for ${name}`;
  }
  return "";
}

function stringifyManifestValue(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value.trim() || undefined;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (value && typeof value === "object") {
    const namedValue = value as {
      name?: unknown;
      url?: unknown;
      email?: unknown;
    };
    const parts = [namedValue.name, namedValue.url, namedValue.email]
      .map((part) => (typeof part === "string" ? part.trim() : ""))
      .filter(Boolean);
    return parts.length
      ? parts.join(" <") + (parts.length > 1 ? ">" : "")
      : undefined;
  }
  return undefined;
}

function parseSimpleYamlObject(content: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of content.replace(/\r\n/g, "\n").split("\n")) {
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.+)$/);
    if (!match) {
      continue;
    }
    values[match[1]] = unquoteYamlValue(stripYamlInlineComment(match[2]));
  }
  return values;
}

function parsePluginManifestMetadata(
  content: string,
  filePath: string,
): {
  name: string;
  description: string;
  categories: string[];
  license?: string;
  author?: string;
  version?: string;
  pluginRoot?: string;
  pluginManifestPath?: string;
  pluginManifestKind?: string;
  placeholderDescription?: boolean;
} | null {
  const manifestKind = getPluginManifestKindFromPath(filePath);
  const pluginRoot = getPluginRootFromManifestPath(filePath) || ".";
  let manifest: Record<string, unknown> = {};

  try {
    manifest = JSON.parse(content) as Record<string, unknown>;
  } catch {
    manifest = parseSimpleYamlObject(content);
  }

  const agentPluginsIssue = getAgentPluginsConformanceIssue(filePath, manifest);
  if (agentPluginsIssue) {
    logger.warn(
      `${filePath} declares the Agent Plugins 1.0.0 schema but ${agentPluginsIssue}; indexing it as a plain plugin manifest because a conformant client would reject it`,
    );
  }
  const resolvedManifestKind = isAgentPluginsManifest(filePath, manifest)
    ? AGENT_PLUGINS_MANIFEST_KIND
    : manifestKind;

  const interfaceMetadata =
    manifest.interface && typeof manifest.interface === "object"
      ? (manifest.interface as Record<string, unknown>)
      : {};
  const name =
    stringifyManifestValue(manifest.name) ||
    stringifyManifestValue(interfaceMetadata.displayName) ||
    getFallbackResourceName(filePath, "plugin");
  const manifestDescription =
    stringifyManifestValue(manifest.description) ||
    stringifyManifestValue(interfaceMetadata.shortDescription) ||
    stringifyManifestValue(interfaceMetadata.longDescription);
  const description = markAgentPluginsIssueDescription(
    manifestDescription ||
      (resolvedManifestKind === AGENT_PLUGINS_MANIFEST_KIND
        ? `Agent Plugins 1.0.0 manifest for ${name}`
        : `Plugin manifest for ${name}`),
    agentPluginsIssue,
  );

  return {
    name,
    description,
    placeholderDescription: !manifestDescription,
    categories: ["plugins"],
    license: stringifyManifestValue(manifest.license),
    author: stringifyManifestValue(manifest.author),
    version: stringifyManifestValue(manifest.version),
    pluginRoot,
    pluginManifestPath: filePath.replace(/\\/g, "/"),
    pluginManifestKind: resolvedManifestKind,
  };
}

function buildRawContentUrl(
  owner: string,
  repo: string,
  branch: string,
  filePath: string,
): string {
  return `https://raw.githubusercontent.com/${owner}/${repo}/${encodeGitRefForPath(branch)}/${encodeGitHubPathForUrl(filePath)}`;
}

function normalizeGitHubContentPath(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/^\/+/, "");
}

function joinGitHubContentPath(...parts: string[]): string {
  return parts.map(normalizeGitHubContentPath).filter(Boolean).join("/");
}

export async function fetchGitHubTextContent(
  owner: string,
  repo: string,
  branch: string,
  filePath: string,
  token?: string,
  timeoutMs: number = GITHUB_REQUEST_TIMEOUT_MS,
): Promise<string | undefined> {
  const rawUrl = buildRawContentUrl(owner, repo, branch, filePath);
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${encodeGitHubPathForUrl(filePath)}?ref=${encodeURIComponent(branch)}`;
  const response = await fetchGitHubWithOptionalAuthRetry(rawUrl, {
    accept: "text/plain",
    token,
    authenticatedUrl: apiUrl,
    request: (url, init) => fetchGitHubWithTimeout(url, init, timeoutMs),
  });
  if (response.ok) {
    return await response.text();
  }

  if (response.status === 404) {
    return undefined;
  }

  const bodyText = await response
    .clone()
    .text()
    .catch(() => "");
  if (
    response.status === 401 ||
    response.status === 403 ||
    response.status === 429 ||
    bodyText.toLowerCase().includes("rate limit")
  ) {
    throw createGitHubResponseError(
      response,
      bodyText,
      `GitHub content request failed for ${owner}/${repo}/${filePath}`,
    );
  }

  return undefined;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R | undefined>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results: Array<R | undefined> = new Array(items.length);
  let index = 0;

  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (index < items.length) {
        const currentIndex = index;
        const current = items[currentIndex];
        index += 1;
        results[currentIndex] = await worker(current);
      }
    },
  );

  await Promise.all(runners);
  return results.filter((r): r is R => r !== undefined);
}

function createResourceDisplayKey(resource: Skill): string {
  if (getResourceKind(resource) === "plugin") {
    return [
      resource.source,
      "plugin",
      resource.pluginRoot || resource.path,
      resource.name.trim().toLowerCase(),
    ].join(":");
  }
  const pluginId = getPluginIdFromPath(resource.path);
  const description = String(resource.description || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
  if (!description) {
    return `${getResourceKind(resource)}:${resource.path.toLowerCase()}`;
  }

  return [
    pluginId ? `plugin:${pluginId}` : "resource",
    getResourceKind(resource),
    resource.name.trim().toLowerCase(),
    description,
  ].join(":");
}

function shouldPreferResource(candidate: Skill, existing: Skill): boolean {
  if (
    getResourceKind(candidate) === "plugin" &&
    getResourceKind(existing) === "plugin"
  ) {
    const candidateWeight =
      candidate.pluginManifestKind === "marketplace" ? 1 : 0;
    const existingWeight =
      existing.pluginManifestKind === "marketplace" ? 1 : 0;
    if (candidateWeight !== existingWeight) {
      return candidateWeight < existingWeight;
    }
  }
  const candidateIsPluginPath = candidate.path.startsWith("plugins/");
  const existingIsPluginPath = existing.path.startsWith("plugins/");

  if (candidateIsPluginPath !== existingIsPluginPath) {
    return !candidateIsPluginPath;
  }

  return candidate.path.length < existing.path.length;
}

/**
 * LICENSE.txt を取得してライセンス名を抽出
 */
async function fetchAndExtractLicense(
  owner: string,
  repo: string,
  skillDir: string,
  branch: string,
  token: string | undefined,
  repositoryBlobPaths: ReadonlySet<string>,
): Promise<string | null> {
  // 試すファイル名のリスト
  const licenseFiles = LICENSE_EXTRACTION.FILE_NAMES;

  for (const filename of licenseFiles) {
    const filePath = joinGitHubContentPath(skillDir, filename);
    // A truncated tree is rejected earlier, so an unlisted file is a certain 404.
    // Asking anyway costs GitHub API calls through the authenticated retry.
    if (!repositoryBlobPaths.has(filePath)) {
      continue;
    }

    try {
      const content = await fetchGitHubTextContent(
        owner,
        repo,
        branch,
        filePath,
        token,
      );
      if (content) {
        const license = extractLicenseFromContent(content);
        if (license) {
          return license;
        }
      }
    } catch (error) {
      if (isGitHubResponseError(error)) {
        throw error;
      }
      // 取得失敗は無視
    }
  }
  return null;
}

/**
 * LICENSE ファイルの内容からライセンス名を抽出
 */
function extractLicenseFromContent(content: string): string | null {
  const firstLines = content
    .substring(0, LICENSE_EXTRACTION.SCAN_LENGTH)
    .toLowerCase();

  // パターンマッチング（優先度順）
  const patterns: [RegExp, string][] = [
    // MIT
    [/mit license/i, "MIT"],
    [/permission is hereby granted, free of charge/i, "MIT"],
    // Apache 2.0
    [/apache license,?\s*version 2\.0/i, "Apache-2.0"],
    [/apache-2\.0/i, "Apache-2.0"],
    // GPL
    [/gnu general public license.*version 3/i, "GPL-3.0"],
    [/gpl-3\.0/i, "GPL-3.0"],
    [/gnu general public license.*version 2/i, "GPL-2.0"],
    // LGPL
    [/gnu lesser general public license/i, "LGPL"],
    // BSD
    [/bsd 3-clause/i, "BSD-3-Clause"],
    [/bsd 2-clause/i, "BSD-2-Clause"],
    [/redistribution and use in source and binary forms/i, "BSD"],
    // Creative Commons
    [/cc by-nc-sa 4\.0/i, "CC BY-NC-SA 4.0"],
    [
      /creative commons attribution-noncommercial-sharealike 4\.0/i,
      "CC BY-NC-SA 4.0",
    ],
    [/cc by-nc 4\.0/i, "CC BY-NC 4.0"],
    [/creative commons attribution-noncommercial 4\.0/i, "CC BY-NC 4.0"],
    [/cc by-sa 4\.0/i, "CC BY-SA 4.0"],
    [/cc by 4\.0/i, "CC BY 4.0"],
    [/cc0/i, "CC0"],
    // ISC
    [/isc license/i, "ISC"],
    // Mozilla
    [/mozilla public license/i, "MPL-2.0"],
    // Unlicense
    [/unlicense/i, "Unlicense"],
    // Anthropic Proprietary
    [/© \d+ anthropic/i, "Anthropic Proprietary"],
    [/anthropic.*all rights reserved/i, "Anthropic Proprietary"],
    // Proprietary
    [/proprietary/i, "Proprietary"],
    [/all rights reserved/i, "Proprietary"],
  ];

  for (const [pattern, licenseName] of patterns) {
    if (pattern.test(firstLines)) {
      return licenseName;
    }
  }

  // 1行目にライセンス名が書いてある場合（例: "# MIT License"）
  const firstLine = content.split("\n")[0].replace(/^#\s*/, "").trim();
  if (firstLine.length < 50 && firstLine.length > 2) {
    return firstLine;
  }

  return null;
}

/**
 * GitHub API リクエストを実行（認証付き）
 */
async function githubFetch(
  url: string,
  token?: string,
  signal?: AbortSignal,
): Promise<Response> {
  const effectiveToken = token || (await getGitHubToken());
  return fetchGitHubWithOptionalAuthRetry(url, {
    accept: "application/vnd.github.v3+json",
    token: effectiveToken,
    signal,
  });
}

function createPrivateRepositoryAccessError(
  owner: string,
  repo: string,
  response: Response,
): GitHubResponseError {
  const observed = createGitHubResponseError(response, "", "");
  return new GitHubResponseError(
    "auth-required",
    404,
    messages.privateRepositoryAccessFailed(owner, repo),
    undefined,
    {
      authenticated: observed.authenticated,
      rateLimit: observed.rateLimit,
    },
  );
}

interface GitHubRepositoryMetadata {
  id?: number;
  owner: string;
  repo: string;
  defaultBranch?: string;
}

/**
 * Resolves the canonical owner/repo plus the numeric repository id in one call so
 * renames are followed and repository takeovers can be detected.
 */
async function fetchGitHubRepositoryMetadata(
  owner: string,
  repoName: string,
  token?: string,
): Promise<GitHubRepositoryMetadata | undefined> {
  try {
    const response = await githubFetch(
      `https://api.github.com/repos/${owner}/${repoName}`,
      token,
    );
    if (!response.ok) {
      const bodyText = await response
        .clone()
        .text()
        .catch(() => "");
      // The scan continues without the metadata, so only this line records why.
      logger.warn(
        `${formatGitHubFailureLogLine(
          `${owner}/${repoName}`,
          createGitHubResponseError(response, bodyText, ""),
        )} step=repository-metadata`,
      );
      return undefined;
    }

    const repoInfo = (await response.json()) as {
      id?: number;
      full_name?: string;
      default_branch?: string;
    };
    const [canonicalOwner, canonicalRepo] = (
      repoInfo.full_name || `${owner}/${repoName}`
    ).split("/");

    return {
      id: typeof repoInfo.id === "number" ? repoInfo.id : undefined,
      owner: canonicalOwner || owner,
      repo: canonicalRepo || repoName,
      defaultBranch: repoInfo.default_branch,
    };
  } catch (error) {
    logger.warn(
      `[Resource Ninja] Failed to resolve repository metadata for ${owner}/${repoName}:`,
      error,
    );
    return undefined;
  }
}

/**
 * The tree read with git when the API cannot be used, or undefined when the
 * failure is of another kind or the repository cannot be cloned anonymously.
 */
async function readPublicTree(
  failure: unknown,
  owner: string,
  repo: string,
  ref: string | undefined,
): Promise<PublicTreeSnapshot | undefined> {
  const snapshot = await getPublicRepoFallback(failure)?.readTree({
    owner,
    repo,
    ref,
  });
  if (!snapshot) {
    return undefined;
  }
  throwIfTreeResponseTruncated(snapshot, owner, repo, snapshot.branch);
  logger.info(
    `[Source Index] The GitHub API could not be used for ${owner}/${repo}; read it with git instead (repository ID ${snapshot.repoId} from its public page).`,
  );
  return snapshot;
}

function throwIfTreeResponseTruncated(
  data: { truncated?: boolean },
  owner: string,
  repo: string,
  branch: string,
): void {
  if (data.truncated) {
    throw new Error(
      `GitHub tree response was truncated for ${owner}/${repo} (${branch}). Narrow this source with includePaths/excludePaths or split it into smaller sources before indexing.`,
    );
  }
}

function unquoteYamlValue(value: string): string {
  return value.trim().replace(/^["']|["']$/g, "");
}

function stripYamlInlineComment(value: string): string {
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let bracketDepth = 0;

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];

    if (char === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
      continue;
    }

    if (char === "'" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
      continue;
    }

    if (inSingleQuote || inDoubleQuote) {
      continue;
    }

    if (char === "[") {
      bracketDepth += 1;
      continue;
    }

    if (char === "]") {
      bracketDepth = Math.max(0, bracketDepth - 1);
      continue;
    }

    if (char === "#" && bracketDepth === 0) {
      const previousChar = index > 0 ? value[index - 1] : "";
      if (index === 0 || /\s/.test(previousChar)) {
        return value.slice(0, index).trimEnd();
      }
    }
  }

  return value.trimEnd();
}

function parseInlineYamlArray(value: string): string[] {
  const match = stripYamlInlineComment(value).match(/^\[(.*)\]$/);
  if (!match) {
    return [];
  }

  return match[1]
    .split(",")
    .map((item) => unquoteYamlValue(item))
    .filter(Boolean);
}

function getBlockScalarStyle(value: string): ">" | "|" | null {
  const match = value.match(
    /^([>|])(?:([1-9])([+-])?|([+-])([1-9])?)?(?:\s+#.*)?$/,
  );
  if (!match) {
    return null;
  }

  return match[1] as ">" | "|";
}

function parseTopLevelFrontmatter(frontmatter: string): Map<string, string> {
  const values = new Map<string, string>();
  const lines = frontmatter.split("\n");

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const keyMatch = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!keyMatch) {
      continue;
    }

    const [, key, rawValue] = keyMatch;
    const trimmedValue = rawValue.trim();

    const blockScalarStyle = getBlockScalarStyle(trimmedValue);
    if (blockScalarStyle) {
      const blockLines: string[] = [];
      let blockIndent: number | null = null;

      while (index + 1 < lines.length) {
        const nextLine = lines[index + 1];
        if (!nextLine.trim()) {
          blockLines.push("");
          index += 1;
          continue;
        }

        const indentMatch = nextLine.match(/^(\s+)/);
        if (!indentMatch) {
          break;
        }

        const indentLength = indentMatch[1].length;
        if (blockIndent === null) {
          blockIndent = indentLength;
        }
        if (indentLength < blockIndent) {
          break;
        }

        blockLines.push(nextLine.slice(blockIndent));
        index += 1;
      }

      values.set(
        key,
        (blockScalarStyle === ">"
          ? blockLines.join(" ")
          : blockLines.join("\n")
        ).trim(),
      );
      continue;
    }

    values.set(key, unquoteYamlValue(stripYamlInlineComment(trimmedValue)));
  }

  return values;
}

type ScanResult = {
  skills: Skill[];
  source: Source;
  bundles?: Bundle[];
  /** Resource files the scan tried to read; separates an empty source from failed reads. */
  resourceCandidateCount?: number;
  /** `resourceScanKey`s whose description was generated, not read from the repository. */
  placeholders?: Set<string>;
  /** `resourceScanKey`s of files that could not be read. */
  failed?: Set<string>;
  /** No resource file was read, so the entries get no `scannedAt`. */
  unstamped?: boolean;
  /** A file that decides which entries exist could not be read. */
  incomplete?: boolean;
};

/**
 * Records a scan that saw everything, so catalog-only entries are not re-added.
 * A partial listing clears the record; a few unreadable files keep the last one.
 */
function markCompleteScan(
  source: Source,
  result: ScanResult,
  scannedAt: string,
): Source {
  if (result.incomplete) {
    const partial = { ...source };
    delete partial.completeScanAt;
    return partial;
  }
  return result.failed?.size
    ? source
    : { ...source, completeScanAt: scannedAt };
}

/** A scan's resources under `sourceId`, merged with what the index stored. */
function resolveScannedResources(
  previous: readonly Skill[],
  result: ScanResult,
  sourceId: string,
) {
  return mergeScannedResources({
    previous: previous.filter((skill) => skill.source === sourceId),
    scanned: result.skills.map((skill) => ({ ...skill, source: sourceId })),
    placeholders: result.placeholders,
    failed: result.failed,
  });
}

/** Marks resources as read now, so the older bundled snapshot does not replace them. */
function stampScanned(
  skills: readonly Skill[],
  result: ScanResult,
  scannedAt: string,
): Skill[] {
  return result.unstamped
    ? [...skills]
    : skills.map((skill) => ({ ...skill, scannedAt }));
}

/**
 * リポジトリ内のSKILL.mdファイルを検索
 */
export async function scanRepositoryForSkills(
  repoUrl: string,
  token?: string,
  preferredBranch?: string, // skill-index.json で指定されたブランチ
  sourceOptions?: Pick<
    Source,
    "id" | "name" | "repoId" | "scanner" | "includePaths" | "excludePaths"
  >,
  scanOptions?: {
    allowRepositoryChange?: boolean;
    quotaStop?: GitHubResponseError;
  },
): Promise<ScanResult | null> {
  const normalizedRepoUrl = normalizeGitHubRepoUrl(repoUrl);
  // URLからowner/repoを抽出
  const match = normalizedRepoUrl.match(/github\.com\/([^/]+)\/([^/]+)/);
  if (!match) {
    throw new Error("Invalid GitHub repository URL");
  }

  const [, requestedOwner, requestedRepo] = match;
  const requestedRepoName = requestedRepo.replace(/\.git$/, "");

  // The git reader only returns the repository whose public page shows the
  // recorded id; checked here too, so another repository never replaces it.
  const readIdentifiedTree = async (
    failure: unknown,
    owner: string,
    repo: string,
    ref: string | undefined,
  ): Promise<PublicTreeSnapshot | undefined> => {
    const snapshot = await readPublicTree(failure, owner, repo, ref);
    if (
      snapshot &&
      sourceOptions?.repoId !== undefined &&
      !scanOptions?.allowRepositoryChange &&
      snapshot.repoId !== sourceOptions.repoId
    ) {
      logger.info(
        `[Source Index] Kept the current index of ${owner}/${repo}: its repository ID changed.`,
      );
      return undefined;
    }
    return snapshot;
  };

  // With the quota nearly spent, only the git fallback may read the repository.
  const quotaStop = scanOptions?.quotaStop;
  const quotaSnapshot = quotaStop
    ? await readIdentifiedTree(
        quotaStop,
        requestedOwner,
        requestedRepoName,
        preferredBranch,
      )
    : undefined;
  if (quotaStop && !quotaSnapshot) {
    throw quotaStop;
  }

  const metadata = quotaSnapshot
    ? undefined
    : await fetchGitHubRepositoryMetadata(
        requestedOwner,
        requestedRepoName,
        token,
      );

  assertSourceRepositoryIdentity({
    sourceId: sourceOptions?.id,
    sourceName: sourceOptions?.name,
    expectedRepoId: sourceOptions?.repoId,
    actualRepoId: metadata?.id,
    allowRepositoryChange: scanOptions?.allowRepositoryChange,
  });

  if (sourceOptions?.repoId !== undefined && metadata?.id === undefined) {
    logger.warn(
      `[Resource Ninja] Repository identity check skipped for ${sourceOptions.id || requestedOwner}: GitHub did not return a repository id.`,
    );
  }

  // rename/transfer 後も追従できるよう canonical な owner/repo を使う
  const owner = metadata?.owner || requestedOwner;
  const repoName = metadata?.repo || requestedRepoName;
  const canonicalRepoUrl = metadata
    ? `https://github.com/${owner}/${repoName}`
    : normalizedRepoUrl;

  // ブランチを決定: 指定されたブランチ → デフォルトブランチ → フォールバック
  const branch =
    quotaSnapshot?.branch ||
    preferredBranch ||
    metadata?.defaultBranch ||
    "main";

  // A registry that could not be read says nothing about the repository itself, so
  // the tree scan that follows must not report its zero as a confirmed empty source.
  let registryFallback = false;
  let gitRepoId: number | undefined;
  const applyRepositoryIdentity = (result: ScanResult | null) => {
    if (!result) {
      return result;
    }
    result.source = {
      ...result.source,
      url: canonicalRepoUrl,
      repoId: metadata?.id ?? gitRepoId ?? sourceOptions?.repoId,
    };
    if (registryFallback) {
      result.resourceCandidateCount = result.resourceCandidateCount || 1;
    }
    return result;
  };

  // claude-skill-registry 特別処理: registry.json から読み込む
  const isSkillRegistry = repoName.toLowerCase().includes("skill-registry");
  if (isSkillRegistry) {
    const registryResult = await scanSkillRegistryJson(
      owner,
      repoName,
      branch,
      token,
    );
    if (registryResult) {
      return applyRepositoryIdentity(registryResult);
    }
    // registry.json がない場合は通常処理にフォールバック
    registryFallback = true;
  }

  const scanSnapshot = async (snapshot: PublicTreeSnapshot) => {
    gitRepoId = snapshot.repoId;
    return applyRepositoryIdentity(
      await processTreeResponse(
        { tree: snapshot.entries },
        owner,
        repoName,
        canonicalRepoUrl,
        snapshot.branch,
        token,
        sourceOptions,
      ),
    );
  };
  if (quotaSnapshot) {
    return scanSnapshot(quotaSnapshot);
  }

  // リポジトリのツリーを取得
  const treeUrl = `https://api.github.com/repos/${owner}/${repoName}/git/trees/${branch}?recursive=1`;
  const response = await githubFetch(treeUrl, token);

  if (!response.ok) {
    const bodyText = await response
      .clone()
      .text()
      .catch(() => "");
    const failure = createGitHubResponseError(
      response,
      bodyText,
      `GitHub tree request failed for ${owner}/${repoName}`,
    );
    const snapshot = await readIdentifiedTree(
      failure,
      owner,
      repoName,
      preferredBranch ?? metadata?.defaultBranch,
    );
    if (snapshot) {
      return scanSnapshot(snapshot);
    }
    if (response.status === 404 && !preferredBranch) {
      // 指定ブランチがない場合のみ別のブランチを試す
      const fallbackBranch = branch === "main" ? "master" : "main";
      const fallbackUrl = `https://api.github.com/repos/${owner}/${repoName}/git/trees/${fallbackBranch}?recursive=1`;
      const fallbackResponse = await githubFetch(fallbackUrl, token);
      if (fallbackResponse.ok) {
        const fallbackData = (await fallbackResponse.json()) as {
          truncated?: boolean;
          tree: Array<{ path: string; type: string }>;
        };
        throwIfTreeResponseTruncated(
          fallbackData,
          owner,
          repoName,
          fallbackBranch,
        );
        return applyRepositoryIdentity(
          await processTreeResponse(
            fallbackData,
            owner,
            repoName,
            canonicalRepoUrl,
            fallbackBranch,
            token,
            sourceOptions,
          ),
        );
      }
      // Missing repository, missing branch, or no access: GitHub answers the same 404.
      throw createPrivateRepositoryAccessError(owner, repoName, fallbackResponse);
    }
    if (response.status === 401 || response.status === 404) {
      throw createPrivateRepositoryAccessError(owner, repoName, response);
    }
    throw failure;
  }

  const responseData = (await response.json()) as {
    truncated?: boolean;
    tree: Array<{ path: string; type: string }>;
  };
  throwIfTreeResponseTruncated(responseData, owner, repoName, branch);
  return applyRepositoryIdentity(
    await processTreeResponse(
      responseData,
      owner,
      repoName,
      canonicalRepoUrl,
      branch,
      token,
      sourceOptions,
    ),
  );
}

function normalizePathPrefix(prefix: string): string {
  return prefix
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "")
    .toLowerCase();
}

function pathMatchesPrefix(filePath: string, prefix: string): boolean {
  return filePath === prefix || filePath.startsWith(`${prefix}/`);
}

function isResourcePathAllowed(
  filePath: string,
  sourceOptions?: Pick<Source, "includePaths" | "excludePaths">,
): boolean {
  const normalizedPath = normalizePathPrefix(filePath);
  const includePaths = (sourceOptions?.includePaths || []).map(
    normalizePathPrefix,
  );
  const excludePaths = (sourceOptions?.excludePaths || []).map(
    normalizePathPrefix,
  );

  if (
    includePaths.length > 0 &&
    !includePaths.some((prefix) => pathMatchesPrefix(normalizedPath, prefix))
  ) {
    return false;
  }

  return !excludePaths.some((prefix) =>
    pathMatchesPrefix(normalizedPath, prefix),
  );
}

function getRelativePathFromPluginRoot(
  filePath: string,
  pluginRoot: string,
): string | undefined {
  const normalizedPath = filePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (pluginRoot === ".") {
    return normalizedPath;
  }
  const normalizedRoot = pluginRoot.replace(/\\/g, "/").replace(/\/+$/, "");
  return normalizedPath.startsWith(`${normalizedRoot}/`)
    ? normalizedPath.slice(normalizedRoot.length + 1)
    : undefined;
}

function detectResourceKindWithPluginRoots(
  filePath: string,
  pluginRoots: string[],
  explicitReferencePaths?: ReadonlySet<string>,
): ResourceKind | undefined {
  const kind = detectResourceKindFromPath(filePath, { explicitReferencePaths });
  if (kind) {
    return kind;
  }

  for (const pluginRoot of pluginRoots) {
    const relativePath = getRelativePathFromPluginRoot(filePath, pluginRoot);
    if (!relativePath) {
      continue;
    }
    const childKind = detectPluginChildResourceKind(relativePath);
    if (childKind) {
      return childKind;
    }
  }

  return undefined;
}

/**
 * Reads `.github/references/references.json` when the tree holds one and returns the
 * repository paths it opts in. A listed path only counts if it is a file in the
 * scanned tree, so the manifest can neither invent resources nor reach outside the
 * source's include/exclude paths.
 */
async function readExplicitReferencePaths(
  tree: Array<{ path: string; type: string }>,
  allowedBlobFiles: Array<{ path: string; type: string }>,
  owner: string,
  repoName: string,
  branch: string,
  token?: string,
  onUnreadable?: () => void,
): Promise<Set<string>> {
  const manifest = tree.find(
    (item) => item.type === "blob" && isReferenceManifestPath(item.path),
  );
  if (!manifest) {
    return new Set();
  }
  const content = await fetchGitHubTextContent(
    owner,
    repoName,
    branch,
    manifest.path,
    token,
  );
  if (content === undefined) {
    logger.warn(
      `[Resource Ninja] ${owner}/${repoName}: ${manifest.path} could not be read; no explicit references were applied.`,
    );
    onUnreadable?.();
    return new Set();
  }
  const parsed = parseReferenceManifest(content);
  if (parsed.error) {
    logger.warn(
      `[Resource Ninja] ${owner}/${repoName}: ${manifest.path} ignored (${parsed.error}).`,
    );
    return new Set();
  }
  if (parsed.rejected.length > 0) {
    logger.warn(
      `[Resource Ninja] ${owner}/${repoName}: ${manifest.path} has ${parsed.rejected.length} invalid entr${parsed.rejected.length === 1 ? "y" : "ies"} that were ignored.`,
    );
  }
  const blobPaths = new Set(allowedBlobFiles.map((item) => item.path));
  const explicitPaths = new Set<string>();
  for (const listedPath of parsed.paths) {
    if (blobPaths.has(listedPath)) {
      explicitPaths.add(listedPath);
    } else {
      logger.warn(
        `[Resource Ninja] ${owner}/${repoName}: ${manifest.path} lists ${listedPath}, which is not a scanned file; ignored.`,
      );
    }
  }
  return explicitPaths;
}

/**
 * ツリーレスポンスを処理してスキルを抽出
 */
async function processTreeResponse(
  data: { tree: Array<{ path: string; type: string }> },
  owner: string,
  repoName: string,
  repoUrl: string,
  branch: string,
  token?: string,
  sourceOptions?: Pick<Source, "scanner" | "includePaths" | "excludePaths">,
): Promise<ScanResult> {
  const allowedBlobFiles = data.tree.filter(
    (item) =>
      item.type === "blob" && isResourcePathAllowed(item.path, sourceOptions),
  );
  const skillRootDirectories = getSkillRootDirectoriesFromPaths(
    allowedBlobFiles.map((item) => item.path),
  );
  const pluginManifestInfoByRoot = getPluginManifestInfoByRoot(
    allowedBlobFiles.map((item) => item.path),
  );
  const pluginRoots = Array.from(pluginManifestInfoByRoot.keys()).sort(
    (a, b) => b.length - a.length,
  );
  let incomplete = false;
  const markIncomplete = () => {
    incomplete = true;
  };
  const explicitReferencePaths = await readExplicitReferencePaths(
    data.tree,
    allowedBlobFiles,
    owner,
    repoName,
    branch,
    token,
    markIncomplete,
  );
  const resourceFiles = allowedBlobFiles.filter((item) => {
    const kind = detectResourceKindWithPluginRoots(
      item.path,
      pluginRoots,
      explicitReferencePaths,
    );
    return (
      !!kind &&
      !isNestedResourcePathUnderSkillRoot(item.path, kind, skillRootDirectories)
    );
  });
  const agentPluginRootResults = await mapWithConcurrency(
    resourceFiles.filter((file) => {
      const normalized = file.path.replace(/\\/g, "/").toLowerCase();
      return normalized.endsWith("plugin.json");
    }),
    FETCH_CONCURRENCY,
    async (file): Promise<string | undefined> => {
      const content = await fetchGitHubTextContent(
        owner,
        repoName,
        branch,
        file.path,
        token,
      );
      if (!content) {
        return undefined;
      }
      try {
        const manifest = JSON.parse(content) as Record<string, unknown>;
        return isAgentPluginsManifest(file.path, manifest)
          ? getPluginRootFromManifestPath(file.path)
          : undefined;
      } catch {
        return undefined;
      }
    },
  );
  const agentPluginRoots = new Set(
    agentPluginRootResults.filter((root): root is string => !!root),
  );
  const canUseLegacyFallbackScanner =
    resourceFiles.length === 0 &&
    !sourceOptions?.includePaths?.length &&
    !sourceOptions?.excludePaths?.length;
  const declaredScanner = sourceOptions?.scanner;

  // .claude/commands/**/*.md をスキャンするリポジトリ。
  // リポジトリ名一致は scanner 未宣言の旧インデックス向け fallback。
  const useClaudeCommandsScanner =
    declaredScanner === "claude-commands" ||
    (declaredScanner === undefined &&
      repoName.toLowerCase().includes("prps-agentic") &&
      canUseLegacyFallbackScanner);
  if (useClaudeCommandsScanner) {
    const marks = {
      placeholders: new Set<string>(),
      failed: new Set<string>(),
    };
    const claudeCommandSkills = await scanClaudeCommands(
      data,
      owner,
      repoName,
      branch,
      token,
      marks,
    );
    const source: Source = {
      id: `${owner}-${repoName}`,
      name: repoName,
      url: normalizeGitHubRepoUrl(repoUrl),
      type: "user-added",
      branch, // ブランチを保存
      description: `User added repository: ${owner}/${repoName}`,
    };
    return {
      skills: claudeCommandSkills,
      source,
      ...marks,
      resourceCandidateCount: data.tree.filter(
        (item) =>
          item.type === "blob" &&
          item.path.startsWith(".claude/commands/") &&
          item.path.endsWith(".md"),
      ).length,
    };
  }

  // トップレベルディレクトリをスキル扱いするリポジトリ。
  const useTopLevelDirectoryScanner =
    declaredScanner === "top-level-dirs" ||
    (declaredScanner === undefined &&
      repoName.toLowerCase().includes("awesome-claude-skills") &&
      canUseLegacyFallbackScanner);
  if (useTopLevelDirectoryScanner) {
    const composioSkills = scanComposioSkills(data, owner, repoName);
    const source: Source = {
      id: `${owner}-${repoName}`,
      name: repoName,
      url: normalizeGitHubRepoUrl(repoUrl),
      type: "user-added",
      branch, // ブランチを保存
      description: `User added repository: ${owner}/${repoName}`,
    };
    return {
      skills: composioSkills,
      source,
      placeholders: new Set(composioSkills.map(resourceScanKey)),
      unstamped: true,
    };
  }

  // The unfiltered tree: a license outside includePaths/excludePaths still counts.
  const repositoryBlobPaths = new Set(
    data.tree.filter((item) => item.type === "blob").map((item) => item.path),
  );
  const placeholders = new Set<string>();
  const failed = new Set<string>();
  const markFailed = (filePath: string, kind: ResourceKind) =>
    failed.add(
      resourceScanKey({ kind, path: getResourceInstallPath(filePath, kind) }),
    );

  const skills = await mapWithConcurrency(
    resourceFiles,
    FETCH_CONCURRENCY,
    async (file): Promise<Skill | undefined> => {
      try {
        const kind = detectResourceKindWithPluginRoots(
          file.path,
          pluginRoots,
          explicitReferencePaths,
        );
        if (!kind) {
          return undefined;
        }

        const content = await fetchGitHubTextContent(
          owner,
          repoName,
          branch,
          file.path,
          token,
        );
        if (!content) {
          markFailed(file.path, kind);
          return undefined;
        }
        const skillInfo = parseSkillFrontmatter(content, file.path, kind);
        if (!skillInfo) {
          return undefined;
        }

        const skill: Skill = {
          kind,
          name: qualifyPluginOwnedResourceName(
            kind,
            skillInfo.name,
            kind === "plugin"
              ? undefined
              : getOwningPluginManifestInfo(
                  file.path,
                  pluginManifestInfoByRoot,
                ),
          ),
          source: `${owner}-${repoName}`,
          path: getResourceInstallPath(file.path, kind),
          categories:
            skillInfo.categories.length > 0
              ? skillInfo.categories
              : getDefaultResourceCategories(kind),
          description: normalizeResourceDescription(
            skillInfo.description || "",
            kind,
            skillInfo.name,
          ),
        };
        if (kind === "mcp") {
          const mcpSchemaIssue = getAgentPluginsMcpSchemaIssue(
            file.path,
            content,
            agentPluginRoots,
          );
          if (mcpSchemaIssue) {
            skill.description = `[Agent Plugins 1.0.0: ${mcpSchemaIssue}] ${skill.description}`;
            logger.warn(`${file.path}: ${mcpSchemaIssue}`);
          }
        }
        if (kind === "hook" && isHookConfigFilePath(file.path)) {
          const pluginInfo = getOwningPluginManifestInfo(
            file.path,
            pluginManifestInfoByRoot,
          );
          const ownerLabel =
            pluginInfo?.pluginRoot && pluginInfo.pluginRoot !== "."
              ? path.posix.basename(pluginInfo.pluginRoot)
              : `${owner}/${repoName}`;
          skill.description = `Hook configuration for ${ownerLabel}`;
          placeholders.add(resourceScanKey(skill));
        }
        const authored = (skillInfo.description || "").trim();
        if (
          skillInfo.placeholderDescription ||
          !authored ||
          authored === "{" ||
          authored === "}"
        ) {
          placeholders.add(resourceScanKey(skill));
        }
        if (kind === "skill" && skillInfo.standalone !== undefined) {
          skill.standalone = skillInfo.standalone;
        }
        if (kind === "skill" && skillInfo.requires?.length) {
          skill.requires = skillInfo.requires;
        }
        if (kind === "skill" && skillInfo.bundle) {
          skill.bundle = skillInfo.bundle;
        }
        let license = skillInfo.license;
        if (
          !license ||
          license.toLowerCase().includes("license.txt") ||
          license.toLowerCase().includes("complete terms")
        ) {
          const resourceDir =
            kind === "skill"
              ? file.path.replace("/SKILL.md", "")
              : file.path.split("/").slice(0, -1).join("/");
          const extractedLicense = await fetchAndExtractLicense(
            owner,
            repoName,
            resourceDir,
            branch,
            token,
            repositoryBlobPaths,
          );
          if (extractedLicense) {
            license = extractedLicense;
          }
        }
        if (license) {
          skill.license = license;
        }
        if (skillInfo.author) {
          skill.author = skillInfo.author;
        }
        if (skillInfo.version) {
          skill.version = skillInfo.version;
        }
        if (kind === "skill") {
          skill.invocation = skillInfo.invocation ?? "auto";
          if (skillInfo.argumentHint) {
            skill.argumentHint = skillInfo.argumentHint;
          }
          if (skillInfo.context) {
            skill.context = skillInfo.context;
          }
        }
        if (kind === "plugin") {
          skill.pluginRoot = skillInfo.pluginRoot;
          skill.pluginManifestPath = skillInfo.pluginManifestPath;
          skill.pluginManifestKind = skillInfo.pluginManifestKind;
        } else {
          const pluginInfo = getOwningPluginManifestInfo(
            file.path,
            pluginManifestInfoByRoot,
          );
          if (pluginInfo) {
            skill.pluginRoot = pluginInfo.pluginRoot;
            skill.pluginManifestPath = pluginInfo.pluginManifestPath;
            skill.pluginManifestKind = pluginInfo.pluginManifestKind;
          }
        }
        return skill;
      } catch (error) {
        if (isGitHubResponseError(error)) {
          throw error;
        }
        logger.warn(`Failed to fetch resource: ${file.path}`);
        const kind = detectResourceKindWithPluginRoots(
          file.path,
          pluginRoots,
          explicitReferencePaths,
        );
        if (kind) {
          markFailed(file.path, kind);
        }
        return undefined;
      }
    },
  );

  // bundle.json を検出してBundle定義を取得
  const bundles = await scanBundleJson(
    data,
    owner,
    repoName,
    branch,
    token,
    markIncomplete,
  );

  // UI上も同一に見える同名・同説明リソースは、配布向けの短いパスを優先して重複除去する。
  // 説明が空のものは従来通り種別+パスで区別する。
  const skillMap = new Map<string, Skill>();
  for (const skill of skills) {
    const key = createResourceDisplayKey(skill);
    const existing = skillMap.get(key);
    if (!existing || shouldPreferResource(skill, existing)) {
      skillMap.set(key, skill);
    }
  }
  const deduplicatedSkills = Array.from(skillMap.values());

  const source: Source = {
    id: `${owner}-${repoName}`,
    name: repoName,
    url: normalizeGitHubRepoUrl(repoUrl),
    type: "user-added",
    branch, // ブランチを保存
    description: `User added repository: ${owner}/${repoName}`,
  };

  return {
    skills: deduplicatedSkills,
    source,
    bundles,
    resourceCandidateCount: resourceFiles.length,
    placeholders,
    failed,
    incomplete,
  };
}

/**
 * bundle.json を検出してBundle定義を取得
 * リポジトリルートまたは特定のパスにあるbundle.jsonを読み込む
 */
async function scanBundleJson(
  data: { tree: Array<{ path: string; type: string }> },
  owner: string,
  repoName: string,
  branch: string,
  token?: string,
  onUnreadable?: () => void,
): Promise<Bundle[]> {
  // bundle.json ファイルを探す（ルートまたはどこでも）
  const bundleFiles = data.tree.filter(
    (item) =>
      item.type === "blob" &&
      (item.path === "bundle.json" || item.path.endsWith("/bundle.json")),
  );

  const bundles: Bundle[] = [];
  const sourceId = `${owner}-${repoName}`;

  for (const file of bundleFiles) {
    try {
      const content = await fetchGitHubTextContent(
        owner,
        repoName,
        branch,
        file.path,
        token,
      );
      if (content === undefined) {
        onUnreadable?.();
      }
      if (content) {
        const bundleData = JSON.parse(content);

        // 単一のBundle定義の場合
        if (bundleData.id && bundleData.name && bundleData.skills) {
          bundles.push({
            id: bundleData.id,
            name: bundleData.name,
            source: sourceId,
            description: bundleData.description || "",
            description_ja: bundleData.description_ja,
            skills: bundleData.skills,
            installOrder: bundleData.installOrder,
            coreSkill: bundleData.coreSkill,
          });
        }

        // 複数のBundle定義（bundles配列）の場合
        if (Array.isArray(bundleData.bundles)) {
          for (const b of bundleData.bundles) {
            if (b.id && b.name && b.skills) {
              bundles.push({
                id: b.id,
                name: b.name,
                source: sourceId,
                description: b.description || "",
                description_ja: b.description_ja,
                skills: b.skills,
                installOrder: b.installOrder,
                coreSkill: b.coreSkill,
              });
            }
          }
        }
      }
    } catch (error) {
      if (isGitHubResponseError(error)) {
        throw error;
      }
      // Broken JSON is what the repository publishes; anything else is a failed read.
      if (!(error instanceof SyntaxError)) {
        onUnreadable?.();
      }
      logger.warn(`Failed to parse bundle.json: ${file.path}`, error);
    }
  }

  return bundles;
}

/**
 * PRPs-agentic-eng リポジトリ専用: .claude/commands/ 内の .md ファイルをスキャン
 * このリポジトリは SKILL.md ではなく Claude Code コマンド形式を使用
 */
async function scanClaudeCommands(
  data: { tree: Array<{ path: string; type: string }> },
  owner: string,
  repoName: string,
  branch: string,
  token: string | undefined,
  marks: { placeholders: Set<string>; failed: Set<string> },
): Promise<Skill[]> {
  logger.info(
    `[Resource Ninja] scanClaudeCommands: ${owner}/${repoName} branch=${branch}`,
  );
  logger.info(`[Resource Ninja] Total tree items: ${data.tree.length}`);

  // .claude/commands/ 配下の .md ファイルを取得
  const commandFiles = data.tree.filter(
    (item) =>
      item.type === "blob" &&
      item.path.startsWith(".claude/commands/") &&
      item.path.endsWith(".md"),
  );

  logger.info(`[Resource Ninja] Found ${commandFiles.length} command files`);

  const skills = await mapWithConcurrency(
    commandFiles,
    FETCH_CONCURRENCY,
    async (file): Promise<Skill | undefined> => {
      try {
        // コマンドの内容を取得
        const content = await fetchGitHubTextContent(
          owner,
          repoName,
          branch,
          file.path,
          token,
        );
        if (!content) {
          marks.failed.add(resourceScanKey({ path: file.path }));
          return undefined;
        }

        // パスからスキル名を抽出: .claude/commands/category/command-name.md -> category/command-name
        const pathWithoutPrefix = file.path.replace(".claude/commands/", "");
        const skillName = pathWithoutPrefix.replace(".md", "");

        // ファイルの最初の行から説明を抽出（# Title 形式）
        const lines = content.split("\n");
        let description = "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith("# ")) {
            description = trimmed
              .replace(/^#+\s*/, "")
              .substring(0, INDEX_LIMITS.SHORT_DESCRIPTION);
            break;
          }
          // frontmatter 内の description も確認
          if (trimmed.startsWith("description:")) {
            description = trimmed
              .replace(/^description:\s*["']?/, "")
              .replace(/["']$/, "")
              .substring(0, INDEX_LIMITS.SHORT_DESCRIPTION);
            break;
          }
        }

        // カテゴリはパスのディレクトリ名から推測
        const pathParts = skillName.split("/");
        const category = pathParts.length > 1 ? pathParts[0] : "command";

        if (!description) {
          marks.placeholders.add(resourceScanKey({ path: file.path }));
        }
        return {
          name: skillName,
          source: `${owner}-${repoName}`,
          path: file.path,
          categories: [category, "claude-code", "prp"],
          description: description || `Claude Code command: ${skillName}`,
        };
      } catch (error) {
        if (isGitHubResponseError(error)) {
          throw error;
        }
        logger.warn(`Failed to fetch command: ${file.path}`);
        marks.failed.add(resourceScanKey({ path: file.path }));
        return undefined;
      }
    },
  );

  return skills;
}

/**
 * ComposioHQ/awesome-claude-skills リポジトリ専用: トップレベルディレクトリをスキルとして扱う
 * このリポジトリは SKILL.md を持たないディレクトリベースの構造
 */
function scanComposioSkills(
  data: { tree: Array<{ path: string; type: string }> },
  owner: string,
  repoName: string,
): Skill[] {
  // 除外するディレクトリ（設定ファイルや非スキル）
  const excludeDirs = new Set([
    ".claude-plugin",
    ".github",
    ".git",
    "scripts",
    "templates",
    "resources",
  ]);

  // トップレベルのディレクトリを取得（スキルディレクトリ）
  const topLevelDirs = data.tree.filter(
    (item) =>
      item.type === "tree" &&
      !item.path.includes("/") &&
      !item.path.startsWith(".") &&
      !excludeDirs.has(item.path),
  );

  const skills: Skill[] = topLevelDirs.map((dir) => ({
    name: dir.path,
    source: `${owner}-${repoName}`,
    path: dir.path,
    categories: ["community"],
    description: `${dir.path} skill`,
  }));

  return skills;
}

/**
 * claude-skill-registry 専用: registry.json から直接スキルを読み込む
 * このリポジトリは 43,000+ のスキルを registry.json に集約している
 */
async function scanSkillRegistryJson(
  owner: string,
  repoName: string,
  branch: string,
  token?: string,
): Promise<{ skills: Skill[]; source: Source } | null> {
  logger.info(
    `[Resource Ninja] scanSkillRegistryJson: ${owner}/${repoName} branch=${branch}`,
  );

  // registry.json または search-index.json を取得
  // search-index.json は軽量（~1MB）なのでこちらを優先
  try {
    const searchIndexContent = await fetchGitHubTextContent(
      owner,
      repoName,
      branch,
      "docs/search-index.json",
      token,
      30000,
    );
    if (!searchIndexContent) {
      logger.info(
        `[Resource Ninja] search-index.json not found, trying registry.json`,
      );
      // registry.json にフォールバック（大きいので注意）
      const registryContent = await fetchGitHubTextContent(
        owner,
        repoName,
        branch,
        "registry.json",
        token,
        60000,
      );
      if (!registryContent) {
        return null;
      }
      const registryData = JSON.parse(registryContent) as {
        skills?: RegistrySkill[];
        total?: number;
      };
      return parseRegistryJson(registryData, owner, repoName, branch);
    }

    const searchIndex = JSON.parse(searchIndexContent) as {
      v?: string;
      t?: number;
      s?: SearchIndexSkill[];
    };
    return parseSearchIndex(searchIndex, owner, repoName, branch);
  } catch (error) {
    if (isGitHubResponseError(error)) {
      throw error;
    }
    logger.error(`[Resource Ninja] Failed to fetch skill registry:`, error);
    return null;
  }
}

/**
 * search-index.json を解析してスキルに変換
 */
interface SearchIndexSkill {
  n?: unknown; // name
  d?: unknown; // description
  c?: unknown; // category code
  g?: unknown; // tags
  r?: unknown; // stars
  i?: unknown; // install path
}

export function parseSearchIndex(
  data: { v?: string; t?: number; s?: SearchIndexSkill[] },
  owner: string,
  repoName: string,
  branch: string,
): { skills: Skill[]; source: Source; incomplete: boolean } {
  const sourceId = `${owner}-${repoName}`;
  const skills: Skill[] = [];

  // カテゴリコードをフルネームにマッピング
  const categoryMap: Record<string, string> = {
    dev: "development",
    dat: "data",
    des: "design",
    tst: "testing",
    ops: "devops",
    doc: "documents",
    pro: "productivity",
    prd: "product",
    sec: "security",
    mkt: "marketing",
  };

  if (data.s && Array.isArray(data.s)) {
    // 上限を設定（全部入れると重すぎる）
    const MAX_SKILLS = 5000;
    const skillsToProcess = data.s.slice(0, MAX_SKILLS);

    for (const item of skillsToProcess) {
      const normalized = normalizeSearchIndexRow(item, categoryMap);
      if (!normalized) {
        continue;
      }

      skills.push({
        name: normalized.name,
        source: sourceId,
        path: normalized.path,
        categories: normalized.categories,
        description: normalized.description,
        stars: normalized.stars,
      });
    }

    logger.info(
      `[Resource Ninja] Loaded ${skills.length} skills from search-index.json (total: ${data.t || data.s.length})`,
    );
  }

  const source: Source = {
    id: sourceId,
    name: `${repoName} (Registry)`,
    url: `https://github.com/${owner}/${repoName}`,
    type: "user-added",
    branch, // ブランチを保存
    description: `Claude Skills Registry - ${data.t || skills.length} skills indexed`,
  };

  const rows = data.s?.length ?? 0;
  const incomplete = !data.s || (data.t ?? 0) > rows || rows > 5000;
  return { skills, source, incomplete };
}

/**
 * registry.json を解析してスキルに変換（フォールバック用）
 */
interface RegistrySkill {
  name?: unknown;
  description?: unknown;
  category?: unknown;
  tags?: unknown;
  stars?: unknown;
  repo?: unknown;
  path?: unknown;
  install_path?: unknown;
}

export function parseRegistryJson(
  data: { skills?: RegistrySkill[]; total?: number },
  owner: string,
  repoName: string,
  branch: string,
): { skills: Skill[]; source: Source; incomplete: boolean } {
  const sourceId = `${owner}-${repoName}`;
  const skills: Skill[] = [];

  if (data.skills && Array.isArray(data.skills)) {
    // 上限を設定
    const MAX_SKILLS = 5000;
    const skillsToProcess = data.skills.slice(0, MAX_SKILLS);

    for (const item of skillsToProcess) {
      const normalized = normalizeRegistryIndexRow(item);
      if (!normalized) {
        continue;
      }

      skills.push({
        name: normalized.name,
        source: sourceId,
        path: normalized.path,
        categories: normalized.categories,
        description: normalized.description,
        stars: normalized.stars,
      });
    }

    logger.info(
      `[Resource Ninja] Loaded ${skills.length} skills from registry.json (total: ${data.total || data.skills.length})`,
    );
  }

  const source: Source = {
    id: sourceId,
    name: `${repoName} (Registry)`,
    url: `https://github.com/${owner}/${repoName}`,
    type: "user-added",
    branch, // ブランチを保存
    description: `Claude Skills Registry - ${data.total || skills.length} skills indexed`,
  };

  const rows = data.skills?.length ?? 0;
  const incomplete = !data.skills || (data.total ?? 0) > rows || rows > 5000;
  return { skills, source, incomplete };
}

/**
 * SKILL.md の frontmatter を解析
 */
function parseSkillFrontmatter(
  content: string,
  filePath: string,
  kind: ResourceKind = "skill",
): {
  name: string;
  description: string;
  description_ja?: string;
  categories: string[];
  standalone?: boolean;
  requires?: string[];
  bundle?: string;
  license?: string;
  author?: string;
  version?: string;
  invocation?: SkillInvocation;
  argumentHint?: string;
  context?: SkillExecutionContext;
  pluginRoot?: string;
  pluginManifestPath?: string;
  pluginManifestKind?: string;
  placeholderDescription?: boolean;
} | null {
  const normalizedContent = content.replace(/\r\n/g, "\n");
  if (kind === "plugin") {
    return parsePluginManifestMetadata(normalizedContent, filePath);
  }
  if (kind === "mcp") {
    const metadata = getMcpConfigMetadata(
      normalizedContent,
      getFallbackResourceName(filePath, kind),
    );
    return {
      ...metadata,
      categories: getDefaultResourceCategories(kind),
      // Built from the server names, never written by the author.
      placeholderDescription: true,
    };
  }
  // frontmatter を抽出
  const frontmatterMatch = normalizedContent.match(/^---\n([\s\S]*?)\n---/);

  if (frontmatterMatch) {
    const frontmatter = parseTopLevelFrontmatter(frontmatterMatch[1]);
    const metadataMatch = frontmatterMatch[1].match(
      /metadata:[\s\S]*?author:\s*["']?([^"'\n]+)["']?/m,
    );

    let name = frontmatter.get("name")?.trim();
    if (!name) {
      name = getFallbackResourceName(filePath, kind);
    }

    const categories = parseInlineYamlArray(
      frontmatter.get("categories") || "[]",
    );
    const requires = parseInlineYamlArray(frontmatter.get("requires") || "[]");

    // description が空の場合は When to Use セクションからフォールバック
    let description = frontmatter.get("description")?.trim() || "";
    if (!description) {
      description = extractWhenToUseFromContent(normalizedContent);
    }

    return {
      name,
      description,
      categories,
      standalone:
        frontmatter.get("standalone") === "true"
          ? true
          : frontmatter.get("standalone") === "false"
            ? false
            : undefined,
      requires: requires.length > 0 ? requires : undefined,
      bundle: frontmatter.get("bundle")?.trim(),
      license: frontmatter.get("license")?.trim(),
      author: frontmatter.get("author")?.trim() || metadataMatch?.[1]?.trim(),
      version: frontmatter.get("version")?.trim(),
      invocation: resolveSkillInvocationFromValues({
        disableModelInvocation: frontmatter.get(DISABLE_MODEL_INVOCATION_KEY),
        userInvocable: frontmatter.get(USER_INVOCABLE_KEY),
      }),
      argumentHint: normalizeArgumentHint(frontmatter.get("argument-hint")),
      context: parseSkillExecutionContext(frontmatter.get("context")),
    };
  }

  // frontmatter がない場合はディレクトリ名を使用
  // description は When to Use セクションからフォールバック
  const dirName = getFallbackResourceName(filePath, kind);
  const description = extractWhenToUseFromContent(normalizedContent);
  return {
    name: dirName,
    description,
    categories: getDefaultResourceCategories(kind),
    invocation: "auto",
  };
}

/**
 * SKILL.md の内容から When to Use セクションを抽出（description フォールバック用）
 */
function extractWhenToUseFromContent(content: string): string {
  // When to Use セクションを検出
  const sectionMatch = content.match(
    /\n##\s*(When to Use|When To Use|いつ使うか|使用タイミング|Usage|使い方)\s*\n([\s\S]*?)(?=\n##\s|\n---\n|\n*$)/i,
  );

  if (!sectionMatch) {
    // # タイトルの次の段落をフォールバック
    const titleMatch = content.match(/^#\s+[^\n]+\n\n([^\n#]+)/m);
    if (titleMatch) {
      return titleMatch[1].trim().substring(0, INDEX_LIMITS.SHORT_DESCRIPTION);
    }
    return "";
  }

  const sectionContent = sectionMatch[2].trim();
  const lines = sectionContent.split("\n").filter((line) => line.trim());

  // 最初の意味のある行を取得
  for (const line of lines) {
    const trimmed = line.trim();
    // ヘッダー行やセパレータ行をスキップ
    if (trimmed.startsWith("|") && trimmed.includes("---")) continue;
    if (trimmed.match(/^\|[\s-|]+\|$/)) continue;

    // 箇条書きの場合
    if (trimmed.startsWith("-") || trimmed.startsWith("*")) {
      return trimmed
        .replace(/^[-*]\s*/, "")
        .substring(0, INDEX_LIMITS.SHORT_DESCRIPTION);
    }
    // テーブル行の場合
    if (trimmed.startsWith("|")) {
      const cells = trimmed.split("|").filter((c) => c.trim());
      if (cells.length > 0) {
        return cells.join("; ").substring(0, INDEX_LIMITS.SHORT_DESCRIPTION);
      }
    }
    // 通常のテキスト
    if (trimmed.length > 5) {
      return trimmed.substring(0, INDEX_LIMITS.SHORT_DESCRIPTION);
    }
  }

  return "";
}

/**
 * 単一ソースのインデックスを更新
 * 指定されたソースのスキルのみを再取得し、他のソースのスキルは保持
 */
export async function updateSingleSource(
  context: vscode.ExtensionContext,
  currentIndex: SkillIndex,
  sourceId: string,
  progress?: vscode.Progress<{ message?: string; increment?: number }>,
  options?: { allowEmptyResult?: boolean },
): Promise<{ index: SkillIndex; addedSkills: number; removedSkills: number }> {
  assertMutableIndexShape(currentIndex, `update source ${sourceId}`);
  resetGitHubCredentialBlocklist();
  const token = await getGitHubToken();

  const source = currentIndex.sources.find((s) => s.id === sourceId);
  if (!source) {
    throw new Error(`Source not found: ${sourceId}`);
  }

  // 対象ソース以外のスキルを保持
  const otherSkills = currentIndex.skills.filter((s) => s.source !== sourceId);
  const oldSkillCount = currentIndex.skills.filter(
    (s) => s.source === sourceId,
  ).length;

  progress?.report({ message: `Updating ${source.name}...` });

  if (hasForeignScanner(source)) {
    logger.info(
      `[Resource Ninja] Skipping ${source.id}: scanner "${source.foreignScanner}" is implemented by another shared-store writer.`,
    );
    progress?.report({ increment: 100 });
    return { index: currentIndex, addedSkills: 0, removedSkills: 0 };
  }

  try {
    const result = await scanRepositoryForSkills(
      source.url,
      token,
      source.branch,
      source,
    );

    if (!result) {
      throw new Error(`Failed to scan repository: ${source.url}`);
    }

    const merged = resolveScannedResources(
      currentIndex.skills,
      result,
      sourceId,
    );
    const reconciled = reconcileSourceScanResult({
      existingSkills: currentIndex.skills.filter((s) => s.source === sourceId),
      scannedSkills: merged.skills,
      existingBundles: (currentIndex.bundles || []).filter(
        (b) => b.source === sourceId,
      ),
      scannedBundles: (result.bundles || []).map((b) => ({
        ...b,
        source: sourceId,
      })),
      allowEmptyResult: options?.allowEmptyResult,
    });

    if (reconciled.keptExisting) {
      throw createEmptySourceScanError(
        sourceId,
        source.name,
        result.resourceCandidateCount,
      );
    }

    const indexedAt = new Date().toISOString();
    const updatedSkills = [
      ...stampScanned(reconciled.skills, result, indexedAt),
      ...merged.retained,
    ];
    const newIndex: SkillIndex = {
      ...currentIndex,
      sources: stampIndexedSources(
        currentIndex.sources,
        [sourceId],
        indexedAt,
        SELF_EXTENSION_ID,
      ).map((s) =>
        s.id === sourceId
          ? markCompleteScan(
              mergeScannedSource(s, result.source),
              result,
              indexedAt,
            )
          : s,
      ),
      skills: [...otherSkills, ...updatedSkills],
      lastScannedAt: indexedAt,
    };

    // バンドル更新も処理
    if (reconciled.bundles.length > 0) {
      const otherBundles = (currentIndex.bundles || []).filter(
        (b) => b.source !== sourceId,
      );
      newIndex.bundles = [...otherBundles, ...reconciled.bundles];
    }

    const savedIndex = applyScannedSources(
      await readLatestIndex(context, currentIndex),
      newIndex,
      [sourceId],
    );
    await saveSkillIndex(context, savedIndex);
    await updateSharedScanMetadata(context, savedIndex, [sourceId], indexedAt);

    return {
      index: savedIndex,
      addedSkills: updatedSkills.length - oldSkillCount,
      removedSkills:
        oldSkillCount > updatedSkills.length
          ? oldSkillCount - updatedSkills.length
          : 0,
    };
  } catch (error) {
    logger.error(`Failed to update source ${sourceId}:`, error);
    throw error;
  }
}

/**
 * 既存ソースからインデックスを更新
 * 既存のローカライズされた説明は保持し、新規スキルのみGitHubから説明を取得
 */
export interface SourceIndexUpdateAllResult {
  index: SkillIndex;
  succeeded: Source[];
  failures: Array<{ entry: Source; error: unknown }>;
  skipped: Source[];
  /** Left unchanged without a failure: an empty result or an unsupported scanner. */
  unchanged?: Source[];
  /** The user cancelled before every source was scanned. */
  cancelled?: boolean;
}

export function hasForeignScanner(
  source: Pick<Source, "foreignScanner">,
): boolean {
  return (
    typeof source.foreignScanner === "string" &&
    source.foreignScanner.length > 0
  );
}

/**
 * A scan takes long enough for another window or the sibling extension to save
 * changes, so results are applied onto the latest stored index, not onto the
 * caller's copy.
 */
async function readLatestIndex(
  context: vscode.ExtensionContext,
  fallback: SkillIndex,
): Promise<SkillIndex> {
  try {
    return (await loadSkillIndex(context, { readOnly: true })) ?? fallback;
  } catch (error) {
    // Writing the older copy over an index we could not read would lose it.
    const indexPath = (error as { localIndexPath?: string }).localIndexPath;
    if (indexPath) {
      throw new LocalSkillIndexProtectedError(indexPath);
    }
    logger.warn(
      "[Resource Ninja] Could not re-read the latest index before saving; using the in-memory copy.",
      error,
    );
    return fallback;
  }
}

/** Replaces the scanned sources in `latest`; a source removed meanwhile stays removed. */
function applyScannedSources(
  latest: SkillIndex,
  scanned: SkillIndex,
  sourceIds: readonly string[],
): SkillIndex {
  const latestIds = new Set(latest.sources.map((source) => source.id));
  const ids = new Set(sourceIds.filter((id) => latestIds.has(id)));
  if (ids.size === 0) {
    return latest;
  }
  const scannedSources = new Map(scanned.sources.map((s) => [s.id, s]));
  const bundles = [
    ...(latest.bundles || []).filter((b) => !ids.has(b.source)),
    ...(scanned.bundles || []).filter((b) => ids.has(b.source)),
  ];
  return {
    ...latest,
    lastScannedAt: scanned.lastScannedAt ?? latest.lastScannedAt,
    sources: latest.sources.map((source) =>
      ids.has(source.id) ? (scannedSources.get(source.id) ?? source) : source,
    ),
    skills: [
      ...latest.skills.filter((s) => !ids.has(s.source)),
      ...scanned.skills.filter((s) => ids.has(s.source)),
    ],
    bundles: bundles.length > 0 ? bundles : latest.bundles,
  };
}

export async function updateIndexFromSources(
  context: vscode.ExtensionContext,
  currentIndex: SkillIndex,
  progress?: vscode.Progress<{ message?: string; increment?: number }>,
): Promise<SkillIndex> {
  const result = await updateIndexFromSourcesWithResult(
    context,
    currentIndex,
    progress,
  );
  return result.index;
}

export async function updateIndexFromSourcesWithResult(
  context: vscode.ExtensionContext,
  currentIndex: SkillIndex,
  progress?: vscode.Progress<{ message?: string; increment?: number }>,
  options?: {
    forceScan?: boolean;
    allowEmptyResult?: boolean;
    /** Restrict the run to these sources, used when resuming after a rate limit. */
    sourceIds?: readonly string[];
    /** Checked before each source; the remaining ones are kept as they were. */
    isCancelled?: () => boolean;
  },
): Promise<SourceIndexUpdateAllResult> {
  assertMutableIndexShape(currentIndex, "update all sources");
  resetGitHubCredentialBlocklist();
  const token = await getGitHubToken();

  // A run stamps everything it read with its start time.
  const indexedAt = new Date().toISOString();
  const freshSkills = new Set<Skill>();
  const updatedSkills: Skill[] = [];
  const updatedBundles: Bundle[] = [];
  const scannedSourcesById = new Map<string, Source>();
  const appliedResults = new Map<string, ScanResult>();
  const scannedSourceIds: string[] = [];
  const succeeded: Source[] = [];
  const failures: Array<{ entry: Source; error: unknown }> = [];
  const skipped: Source[] = [];
  const unchanged: Source[] = [];

  const sharedIndex = await readSharedResourceIndex();
  const scanOrder = options?.sourceIds
    ? sortSourcesByFreshness(
        currentIndex.sources.filter((source) =>
          options.sourceIds?.includes(source.id),
        ),
        sharedIndex?.scanMeta,
        { selfExtensionId: SELF_EXTENSION_ID },
      )
    : sortSourcesByFreshness(currentIndex.sources, sharedIndex?.scanMeta, {
        selfExtensionId: SELF_EXTENSION_ID,
      });
  const totalSources = scanOrder.length;

  const preserveExistingSource = (source: Source): void => {
    updatedSkills.push(
      ...currentIndex.skills.filter((skill) => skill.source === source.id),
    );
    updatedBundles.push(
      ...(currentIndex.bundles || []).filter(
        (bundle) => bundle.source === source.id,
      ),
    );
  };

  // A subset run must not drop the sources it never looked at.
  for (const source of currentIndex.sources) {
    if (!scanOrder.some((entry) => entry.id === source.id)) {
      preserveExistingSource(source);
    }
  }

  let cancelled = false;
  const deferredOwners = new Set<string>();
  for (let sourceIndex = 0; sourceIndex < scanOrder.length; sourceIndex += 1) {
    const source = scanOrder[sourceIndex];
    if (options?.isCancelled?.()) {
      cancelled = true;
      for (const skippedSource of scanOrder.slice(sourceIndex)) {
        skipped.push(skippedSource);
        preserveExistingSource(skippedSource);
      }
      break;
    }
    // SSO pushed this owner onto the anonymous quota; other owners can go on.
    if (deferredOwners.has(getSourceOwner(source) ?? "")) {
      skipped.push(source);
      preserveExistingSource(source);
      progress?.report({
        increment: totalSources > 0 ? 100 / totalSources : 100,
      });
      continue;
    }
    try {
      progress?.report({
        message: messages.updatingSource(source.name),
      });

      if (hasForeignScanner(source)) {
        logger.info(
          `[Resource Ninja] Skipping ${source.id}: scanner "${source.foreignScanner}" is implemented by another shared-store writer.`,
        );
        preserveExistingSource(source);
        unchanged.push(source);
        continue;
      }

      if (
        !options?.forceScan &&
        !(await shouldRunSharedScan(context, source.id))
      ) {
        logger.info(
          `[Resource Ninja] Skipping shared scan for ${source.id} because a recent shared scan is available.`,
        );
        preserveExistingSource(source);
        continue;
      }

      // ソースに設定されたブランチを使用
      const result = await scanRepositoryForSkills(
        source.url,
        token,
        source.branch,
        source,
        { quotaStop: getQuotaStopError(deferredOwners.size > 0) },
      );
      if (!result) {
        throw new Error(`Failed to scan repository: ${source.url}`);
      }

      // source ID は既存の source.id を使用（GitHub から生成された ID ではなく）
      const merged = resolveScannedResources(
        currentIndex.skills,
        result,
        source.id,
      );

      const reconciled = reconcileSourceScanResult({
        existingSkills: currentIndex.skills.filter(
          (skill) => skill.source === source.id,
        ),
        scannedSkills: merged.skills,
        existingBundles: (currentIndex.bundles || []).filter(
          (bundle) => bundle.source === source.id,
        ),
        scannedBundles: (result.bundles || []).map((bundle) => ({
          ...bundle,
          source: source.id,
        })),
        allowEmptyResult: options?.allowEmptyResult,
      });

      // A bulk refresh keeps the existing index instead of failing the whole run.
      // The scan itself succeeded, so the source is still stamped as indexed and
      // will not be retried as stale on every startup. Candidates that could not
      // be read are the exception: that is a failed read, so it is reported as one.
      if (reconciled.keptExisting) {
        if (result.resourceCandidateCount) {
          throw createEmptySourceScanError(
            source.id,
            source.name,
            result.resourceCandidateCount,
          );
        }
        logger.warn(
          `[Resource Ninja] Kept the existing index for ${source.id}: the scan succeeded but returned no resources.`,
        );
        preserveExistingSource(source);
        unchanged.push(source);
        scannedSourcesById.set(source.id, result.source);
        scannedSourceIds.push(source.id);
        succeeded.push(source);
        continue;
      }

      if (!result.unstamped) {
        for (const skill of reconciled.skills) {
          freshSkills.add(skill);
        }
      }
      updatedSkills.push(...reconciled.skills, ...merged.retained);
      updatedBundles.push(...reconciled.bundles);
      scannedSourcesById.set(source.id, result.source);
      appliedResults.set(source.id, result);
      scannedSourceIds.push(source.id);
      succeeded.push(source);
    } catch (error) {
      logger.warn(
        formatGitHubFailureLogLine(source.id, error),
        ...(isGitHubResponseError(error) ? [] : [error]),
      );
      failures.push({ entry: source, error });
      preserveExistingSource(source);
      if (isGitHubResponseError(error) && error.kind === "rate-limit") {
        const owner = getSsoDeferredOwner(error);
        if (owner) {
          deferredOwners.add(owner);
          continue;
        }
        for (const skippedSource of scanOrder.slice(sourceIndex + 1)) {
          skipped.push(skippedSource);
          preserveExistingSource(skippedSource);
        }
        break;
      }
    } finally {
      progress?.report({
        increment: totalSources > 0 ? 100 / totalSources : 100,
      });
    }
  }

  // 既存のBundles（バンドル版から来たもの）を保持しつつ、新規を追加
  const updatedBundleKeys = new Set(updatedBundles.map(createBundleKey));
  const preservedBundles = (currentIndex.bundles || []).filter(
    (b) => !updatedBundleKeys.has(createBundleKey(b)),
  );

  const updatedIndex: SkillIndex = {
    ...currentIndex,
    // A run where every source failed or was skipped scanned nothing, so it must
    // not claim the index is fresh.
    lastScannedAt:
      scannedSourceIds.length > 0 ? indexedAt : currentIndex.lastScannedAt,
    sources: stampIndexedSources(
      currentIndex.sources,
      scannedSourceIds,
      indexedAt,
      SELF_EXTENSION_ID,
    ).map((source) => {
      const scanned = scannedSourcesById.get(source.id);
      if (!scanned) {
        return source;
      }
      const next = mergeScannedSource(source, scanned);
      const applied = appliedResults.get(source.id);
      return applied ? markCompleteScan(next, applied, indexedAt) : next;
    }),
    skills: updatedSkills.map((skill) =>
      freshSkills.has(skill) ? { ...skill, scannedAt: indexedAt } : skill,
    ),
    bundles: [...preservedBundles, ...updatedBundles],
  };

  // 保存
  const savedIndex = applyScannedSources(
    await readLatestIndex(context, currentIndex),
    updatedIndex,
    scannedSourceIds,
  );
  await saveSkillIndex(context, savedIndex);
  await updateSharedScanMetadata(
    context,
    savedIndex,
    scannedSourceIds,
    indexedAt,
  );

  return {
    index: savedIndex,
    succeeded,
    failures,
    skipped,
    unchanged,
    cancelled,
  };
}

/**
 * 単一ソースからインデックスを更新
 */
export async function updateIndexFromSingleSource(
  context: vscode.ExtensionContext,
  currentIndex: SkillIndex,
  sourceId: string,
  progress?: vscode.Progress<{ message?: string; increment?: number }>,
  options?: {
    forceScan?: boolean;
    allowEmptyResult?: boolean;
    /** Checked before saving, so a cancelled update changes nothing. */
    isCancelled?: () => boolean;
    /** The quota is nearly spent; only the git fallback may read the repository. */
    quotaStop?: GitHubResponseError;
  },
): Promise<SkillIndex> {
  assertMutableIndexShape(currentIndex, `update source ${sourceId}`);
  resetGitHubCredentialBlocklist();
  const token = await getGitHubToken();

  const source = currentIndex.sources.find((s) => s.id === sourceId);
  if (!source) {
    throw new Error(`Source not found: ${sourceId}`);
  }

  progress?.report({
    message: messages.updatingSource(source.name),
  });

  if (hasForeignScanner(source)) {
    logger.info(
      `[Resource Ninja] Skipping ${source.id}: scanner "${source.foreignScanner}" is implemented by another shared-store writer.`,
    );
    progress?.report({ increment: 100 });
    return currentIndex;
  }

  if (!options?.forceScan && !(await shouldRunSharedScan(context, sourceId))) {
    logger.info(
      `[Resource Ninja] Skipping shared scan for ${sourceId} because a recent shared scan is available.`,
    );
    progress?.report({ increment: 100 });
    return currentIndex;
  }

  const result = await scanRepositoryForSkills(
    source.url,
    token,
    source.branch,
    source,
    { quotaStop: options?.quotaStop },
  );

  if (!result) {
    throw new Error(`Failed to scan repository: ${source.url}`);
  }

  // 既存スキルから該当ソース以外のものを保持
  const otherSkills = currentIndex.skills.filter((s) => s.source !== sourceId);
  const otherBundles = (currentIndex.bundles || []).filter(
    (b) => b.source !== sourceId,
  );

  const merged = resolveScannedResources(currentIndex.skills, result, sourceId);
  const reconciled = reconcileSourceScanResult({
    existingSkills: currentIndex.skills.filter((s) => s.source === sourceId),
    scannedSkills: merged.skills,
    existingBundles: (currentIndex.bundles || []).filter(
      (b) => b.source === sourceId,
    ),
    scannedBundles: (result.bundles || []).map((b) => ({
      ...b,
      source: sourceId,
    })),
    allowEmptyResult: options?.allowEmptyResult,
  });

  if (reconciled.keptExisting) {
    const emptyError = createEmptySourceScanError(
      sourceId,
      source.name,
      result.resourceCandidateCount,
    );
    // A lasting empty result will not change on a retry, so freshness is refreshed
    // to stop it from being retried as stale on every startup. Unreadable candidates
    // are a failure to read, not an empty source, and stay stale until they succeed.
    if (emptyError.kind === "empty-scan") {
      const guardedAt = new Date().toISOString();
      const guardedIndex: SkillIndex = {
        ...currentIndex,
        sources: stampIndexedSources(
          currentIndex.sources,
          [sourceId],
          guardedAt,
          SELF_EXTENSION_ID,
        ).map((s) =>
          s.id === sourceId ? mergeScannedSource(s, result.source) : s,
        ),
      };
      const savedIndex = applyScannedSources(
        await readLatestIndex(context, currentIndex),
        guardedIndex,
        [sourceId],
      );
      await saveSkillIndex(context, savedIndex);
      await updateSharedScanMetadata(
        context,
        savedIndex,
        [sourceId],
        guardedAt,
      );
      emptyError.indexAfterFailure = savedIndex;
    }
    throw emptyError;
  }

  const indexedAt = new Date().toISOString();
  const newSkills = [
    ...stampScanned(reconciled.skills, result, indexedAt),
    ...merged.retained,
  ];
  const newBundles = reconciled.bundles;

  progress?.report({
    message: messages.sourceIndexResourcesUpdatedProgress(newSkills.length),
    increment: 100,
  });

  const updatedIndex: SkillIndex = {
    ...currentIndex,
    lastScannedAt: indexedAt,
    sources: stampIndexedSources(
      currentIndex.sources,
      [sourceId],
      indexedAt,
      SELF_EXTENSION_ID,
    ).map((s) =>
      s.id === sourceId
        ? markCompleteScan(
            mergeScannedSource(s, result.source),
            result,
            indexedAt,
          )
        : s,
    ),
    skills: [...otherSkills, ...newSkills],
    bundles: [...otherBundles, ...newBundles],
  };

  // 保存
  if (options?.isCancelled?.()) {
    throw new vscode.CancellationError();
  }
  const savedIndex = applyScannedSources(
    await readLatestIndex(context, currentIndex),
    updatedIndex,
    [sourceId],
  );
  await saveSkillIndex(context, savedIndex);
  await updateSharedScanMetadata(context, savedIndex, [sourceId], indexedAt);

  return savedIndex;
}

/**
 * ソースを追加
 */
export async function addSource(
  context: vscode.ExtensionContext,
  currentIndex: SkillIndex,
  repoUrl: string,
  options?: {
    allowRepositoryChange?: boolean;
    /** Checked before saving, so a cancelled add changes nothing. */
    isCancelled?: () => boolean;
  },
): Promise<{ index: SkillIndex; addedSkills: number; unsupported?: boolean }> {
  assertMutableIndexShape(currentIndex, "add source");
  resetGitHubCredentialBlocklist();
  // repoUrlが文字列かどうか検証
  if (!repoUrl || typeof repoUrl !== "string") {
    throw new Error("repoUrl must be a valid string");
  }

  // 既に登録済みの URL なら、その source の repo identity を引き継いで検証する
  // GitHub の owner/repo は大文字小文字を区別しない
  const normalizedRepoUrl = normalizeGitHubRepoUrl(repoUrl).toLowerCase();
  let knownSource = currentIndex.sources.find(
    (s) => normalizeGitHubRepoUrl(s.url).toLowerCase() === normalizedRepoUrl,
  );
  // 削除した preset は、id が空いていれば同梱の id と走査設定を引き継ぐ
  if (!knownSource) {
    const preset = await findBundledPresetSource(context, repoUrl);
    if (preset && !currentIndex.sources.some((s) => s.id === preset.id)) {
      knownSource = preset;
    }
  }
  if (knownSource && hasForeignScanner(knownSource)) {
    return { index: currentIndex, addedSkills: 0, unsupported: true };
  }

  const token = await getGitHubToken();

  let result = await scanRepositoryForSkills(
    repoUrl,
    token,
    knownSource?.branch,
    knownSource,
    { allowRepositoryChange: options?.allowRepositoryChange },
  ).catch((error) => {
    logger.warn(
      formatGitHubFailureLogLine(
        knownSource?.id ?? repoUrl.replace(/^https?:\/\/github\.com\//i, ""),
        error,
      ),
    );
    throw error;
  });
  if (!result) {
    throw new Error("No resources found in repository");
  }

  if (options?.isCancelled?.()) {
    throw new vscode.CancellationError();
  }

  // preset の id は owner-repo と違うことがあるので、別 source を作らず登録済みの id を使う
  if (knownSource && knownSource.id !== result.source.id) {
    const id = knownSource.id;
    result = {
      ...result,
      source: { ...result.source, id },
      skills: result.skills.map((skill) => ({ ...skill, source: id })),
      bundles: result.bundles?.map((bundle) => ({ ...bundle, source: id })),
    };
  }

  // 既存のソースをチェック
  const latestIndex = await readLatestIndex(context, currentIndex);
  const existingSourceIndex = latestIndex.sources.findIndex(
    (s) => s.id === result.source.id,
  );
  if (
    existingSourceIndex >= 0 &&
    hasForeignScanner(latestIndex.sources[existingSourceIndex])
  ) {
    return { index: latestIndex, addedSkills: 0, unsupported: true };
  }

  const indexedAt = new Date().toISOString();
  // A restored preset is not listed yet, but keeps its curated fields.
  const registered =
    latestIndex.sources[existingSourceIndex] ??
    (knownSource?.id === result.source.id ? knownSource : undefined);
  // New sources are not in the existing array yet, so stamp the scanned source
  // before inserting it instead of using stampIndexedSources().
  const indexedSource = {
    ...markCompleteScan(
      registered
        ? mergeScannedSource(registered, result.source)
        : result.source,
      result,
      indexedAt,
    ),
    lastIndexedAt: indexedAt,
    lastIndexedBy: SELF_EXTENSION_ID,
  };
  const updatedSources = [...latestIndex.sources];
  if (existingSourceIndex >= 0) {
    updatedSources[existingSourceIndex] = indexedSource;
  } else {
    updatedSources.push(indexedSource);
  }

  // 既存のスキルを除外して新しいスキルを追加
  const existingSkills = latestIndex.skills.filter(
    (s) => s.source !== result.source.id,
  );
  const merged = resolveScannedResources(
    latestIndex.skills,
    result,
    result.source.id,
  );
  const updatedSkills = [
    ...existingSkills,
    ...stampScanned(merged.skills, result, indexedAt),
    ...merged.retained,
  ];

  // Bundlesもマージ
  const existingBundles = (latestIndex.bundles || []).filter(
    (b) => b.source !== result.source.id,
  );
  const updatedBundles = [...existingBundles, ...(result.bundles || [])];

  const updatedIndex: SkillIndex = {
    ...latestIndex,
    lastScannedAt: indexedAt,
    sources: updatedSources,
    skills: updatedSkills,
    bundles: updatedBundles.length > 0 ? updatedBundles : latestIndex.bundles,
  };

  // 保存
  await saveSkillIndex(context, updatedIndex, {
    addedSourceIds: [result.source.id],
  });
  await updateSharedScanMetadata(
    context,
    updatedIndex,
    [result.source.id],
    indexedAt,
  );

  return { index: updatedIndex, addedSkills: result.skills.length };
}

/**
 * ソースを削除
 */
export async function removeSource(
  context: vscode.ExtensionContext,
  currentIndex: SkillIndex,
  sourceId: string,
): Promise<{ index: SkillIndex; removedSkills: number }> {
  assertMutableIndexShape(currentIndex, `remove source ${sourceId}`);
  const latestIndex = await readLatestIndex(context, currentIndex);
  // ソースを検索
  const sourceToRemove =
    latestIndex.sources.find((s) => s.id === sourceId) ??
    currentIndex.sources.find((s) => s.id === sourceId);
  if (!sourceToRemove) {
    throw new Error(`Source not found: ${sourceId}`);
  }

  // そのソースに属するスキル数をカウント
  const skillsToRemove = latestIndex.skills.filter(
    (s) => s.source === sourceId,
  );
  const removedSkills = skillsToRemove.length;

  // ソースとスキルを除外
  const updatedSources = latestIndex.sources.filter((s) => s.id !== sourceId);
  const updatedSkills = latestIndex.skills.filter(
    (s) => s.source !== sourceId,
  );

  // Bundlesも除外
  const updatedBundles = (latestIndex.bundles || []).filter(
    (b) => b.source !== sourceId,
  );

  const updatedIndex: SkillIndex = {
    ...latestIndex,
    sources: updatedSources,
    skills: updatedSkills,
    bundles: updatedBundles.length > 0 ? updatedBundles : undefined,
  };

  // 保存
  await saveSkillIndex(context, updatedIndex, {
    removedSourceIds: [sourceId],
  });

  return { index: updatedIndex, removedSkills };
}

/**
 * GitHub でスキルを検索
 * 複数の検索戦略を組み合わせて精度を向上
 */
export async function searchGitHub(
  query: string,
  token?: string,
  signal?: AbortSignal,
): Promise<
  Array<{
    kind: ResourceKind;
    name: string;
    repo: string;
    repoUrl: string;
    path: string;
    description: string;
    stars?: number;
    isOrg?: boolean;
    defaultBranch?: string;
  }>
> {
  resetGitHubCredentialBlocklist();
  // クエリをキーワードに分割（3文字以上のみ、ノイズ削減）
  const rawKeywords = query
    .toLowerCase()
    .split(/\s+/)
    .filter((k) => k.length > 0);
  const keywords = rawKeywords.filter(
    (k) => k.length >= 3 || /^[a-z0-9]+$/i.test(k),
  );

  // user: または repo: プレフィックスを抽出
  const userMatch = query.match(/\buser:([^\s]+)/i);
  const repoMatch = query.match(/\brepo:([^\s]+)/i);
  let userPrefix = userMatch ? `user:${userMatch[1]}` : "";
  const repoPrefix = repoMatch ? `repo:${repoMatch[1]}` : "";

  // プレフィックスを除いたキーワード
  let keywordsWithoutPrefix = keywords.filter(
    (k) => !k.startsWith("user:") && !k.startsWith("repo:"),
  );

  // 単一キーワードがユーザー名っぽいかどうかを判定する関数
  const looksLikeUsername = (keyword: string): boolean => {
    return (
      /^[a-z][a-z0-9-]*$/i.test(keyword) &&
      keyword.length >= 3 &&
      keyword.length <= 39 &&
      !keyword.includes("--")
    );
  };

  const buildResourceQueries = (baseQuery: string): string[] => [
    `filename:SKILL.md ${baseQuery}`,
    `extension:md path:agents ${baseQuery}`,
    `extension:md path:instructions ${baseQuery}`,
    `extension:md path:prompts ${baseQuery}`,
    `filename:README.md path:hooks ${baseQuery}`,
    `extension:json path:hooks ${baseQuery}`,
    `filename:mcp.json ${baseQuery}`,
    `filename:mcp-config.json ${baseQuery}`,
    `extension:json path:mcp ${baseQuery}`,
    `filename:plugin.json ${baseQuery}`,
    `filename:marketplace.json ${baseQuery}`,
    `filename:gemini-extension.json ${baseQuery}`,
    `filename:apm.yml ${baseQuery}`,
    `extension:mdc path:rules ${baseQuery}`,
  ];

  // 検索クエリを生成する関数
  const buildSearchQueries = (kws: string[]): string[] => {
    const queries: string[] = [];

    // user: または repo: が明示的に指定されている場合
    if (userPrefix || repoPrefix) {
      const prefix = userPrefix || repoPrefix;
      if (keywordsWithoutPrefix.length > 0) {
        const orQuery = keywordsWithoutPrefix.join(" OR ");
        queries.push(...buildResourceQueries(`${prefix} ${orQuery}`));
        queries.push(...buildResourceQueries(`${prefix} ${orQuery} in:path`));
      }
      queries.push(...buildResourceQueries(prefix));
    } else if (query.includes("/")) {
      queries.push(...buildResourceQueries(`repo:${query}`));
    } else if (kws.length > 1) {
      const orQuery = kws.join(" OR ");
      queries.push(...buildResourceQueries(orQuery));
      queries.push(...buildResourceQueries(`${orQuery} in:path`));
    } else if (kws.length === 1) {
      queries.push(...buildResourceQueries(kws[0]));
      queries.push(...buildResourceQueries(`${kws[0]} in:path`));
    }
    return [...new Set(queries)];
  };

  // 検索実行関数（フォールバック対応）
  const executeSearch = async (
    searchQueries: string[],
  ): Promise<GitHubSearchItem[]> => {
    const items: GitHubSearchItem[] = [];
    const seen = new Set<string>();

    for (const searchQuery of searchQueries) {
      signal?.throwIfAborted();
      try {
        const searchUrl = `https://api.github.com/search/code?q=${encodeURIComponent(
          searchQuery,
        )}&per_page=100`;
        const response = await githubFetch(searchUrl, token, signal);

        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            const bodyText = await response
              .clone()
              .text()
              .catch(() => "");
            throw createGitHubResponseError(
              response,
              bodyText,
              "GitHub code search failed",
            );
          }
          continue;
        }

        const data = (await response.json()) as {
          items: GitHubSearchItem[];
          total_count: number;
        };
        for (const item of data.items || []) {
          const key = `${item.repository.full_name}:${item.path}`;
          if (!seen.has(key)) {
            seen.add(key);
            items.push(item);
          }
        }
      } catch (error) {
        signal?.throwIfAborted();
        if (searchQueries.indexOf(searchQuery) === 0) {
          throw error;
        }
      }
    }
    return items;
  };

  interface GitHubSearchItem {
    path: string;
    repository: {
      full_name: string;
      html_url: string;
    };
  }

  // Phase 1: 検索実行
  let searchItems: GitHubSearchItem[] = [];

  // 最初のキーワードがユーザー名っぽい & 明示的プレフィックスなし → 通常検索と user: 検索を並列実行
  const firstKeyword = keywordsWithoutPrefix[0];
  const shouldParallelSearch =
    !userPrefix &&
    !repoPrefix &&
    !query.includes("/") &&
    keywordsWithoutPrefix.length >= 1 &&
    looksLikeUsername(firstKeyword);

  if (shouldParallelSearch) {
    // 通常検索クエリ
    const normalQueries = buildSearchQueries(keywords);

    // user: 検索クエリ（最初のキーワードをユーザー名として扱う）
    const remainingKeywords = keywordsWithoutPrefix.slice(1);
    let userQueries: string[];
    if (remainingKeywords.length > 0) {
      const orQuery = remainingKeywords.join(" OR ");
      userQueries = [
        ...buildResourceQueries(`user:${firstKeyword} ${orQuery}`),
        ...buildResourceQueries(`user:${firstKeyword} ${orQuery} in:path`),
        ...buildResourceQueries(`user:${firstKeyword}`),
      ];
    } else {
      userQueries = buildResourceQueries(`user:${firstKeyword}`);
    }

    // 並列実行してマージ
    const [normalResults, userResults] = await Promise.all([
      executeSearch(normalQueries),
      executeSearch(userQueries),
    ]);

    // 重複排除してマージ
    const seen = new Set<string>();
    for (const item of [...normalResults, ...userResults]) {
      const key = `${item.repository.full_name}:${item.path}`;
      if (!seen.has(key)) {
        seen.add(key);
        searchItems.push(item);
      }
    }
  } else {
    let searchQueries = buildSearchQueries(keywords);
    searchItems = await executeSearch(searchQueries);

    // フォールバック: 0件なら1単語ずつ減らして再検索
    let fallbackKeywords = [...keywords];
    while (searchItems.length === 0 && fallbackKeywords.length > 1) {
      fallbackKeywords.pop();
      searchQueries = buildSearchQueries(fallbackKeywords);
      searchItems = await executeSearch(searchQueries);
    }
  }

  // リポジトリ情報のキャッシュ（同じリポジトリからの複数スキルで重複APIコールを防ぐ）
  const repoInfoCache = new Map<
    string,
    { stars: number; isOrg: boolean; defaultBranch: string }
  >();

  // Phase 2: 検索結果の基本情報を収集（既に取得済みのsearchItemsを使用）
  interface BasicResult {
    kind: ResourceKind;
    name: string;
    repo: string;
    repoUrl: string;
    path: string;
    itemPath: string;
    stars?: number;
    isOrg?: boolean;
    defaultBranch: string;
  }

  const validItems = searchItems.filter(
    (item) => !!detectResourceKindFromPath(item.path),
  );

  // 重複排除してユニークなリポジトリリストを作成
  const uniqueRepos = [
    ...new Set(validItems.map((item) => item.repository.full_name)),
  ];

  // リポジトリ情報を並列取得（最大10並列）
  const REPO_BATCH_SIZE = 10;
  for (let i = 0; i < uniqueRepos.length; i += REPO_BATCH_SIZE) {
    signal?.throwIfAborted();
    const batch = uniqueRepos.slice(i, i + REPO_BATCH_SIZE);
    await Promise.all(
      batch.map(async (repoName) => {
        if (repoInfoCache.has(repoName)) return;
        try {
          const repoApiUrl = `https://api.github.com/repos/${repoName}`;
          const repoResponse = await githubFetch(repoApiUrl, token, signal);
          if (repoResponse.ok) {
            const repoData = (await repoResponse.json()) as {
              stargazers_count: number;
              owner: { type: string };
              default_branch: string;
            };
            repoInfoCache.set(repoName, {
              stars: repoData.stargazers_count,
              isOrg: repoData.owner.type === "Organization",
              defaultBranch: repoData.default_branch || "main",
            });
          }
        } catch {
          // 失敗しても続行
        }
      }),
    );
  }

  // BasicResultsを構築
  const basicResults: BasicResult[] = [];
  const seenKeys = new Set<string>();

  for (const item of validItems) {
    const key = `${item.repository.full_name}:${item.path}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const kind = detectResourceKindFromPath(item.path) || "skill";
    const skillName = getFallbackResourceName(item.path, kind);

    const repoInfo = repoInfoCache.get(item.repository.full_name);

    basicResults.push({
      kind,
      name: skillName,
      repo: item.repository.full_name,
      repoUrl: item.repository.html_url,
      path: getResourceInstallPath(item.path, kind),
      itemPath: item.path,
      stars: repoInfo?.stars,
      isOrg: repoInfo?.isOrg,
      defaultBranch: repoInfo?.defaultBranch || "main",
    });
  }

  // Phase 3: スコアリング（SKILL.md取得前に仮ランキング）
  let rankedResults = basicResults;
  if (keywords.length > 1) {
    rankedResults = basicResults
      .map((result) => {
        const searchText =
          `${result.name} ${result.path} ${result.repo}`.toLowerCase();
        let score = 0;
        for (const keyword of keywords) {
          if (searchText.includes(keyword)) {
            score++;
            if (result.name.toLowerCase().includes(keyword)) {
              score += 2;
            }
          }
        }
        if (result.stars && result.stars > 100) {
          score += 1;
        }
        return { ...result, score };
      })
      .sort((a, b) => {
        const aScore = (a as { score?: number }).score || 0;
        const bScore = (b as { score?: number }).score || 0;
        if (bScore !== aScore) return bScore - aScore;
        return (b.stars || 0) - (a.stars || 0);
      });
  }

  // Phase 4: 上位50件のみSKILL.md取得して再スコアリング（並列処理で高速化）
  const MAX_FETCH = 50;
  const topResults = rankedResults.slice(0, MAX_FETCH);

  const fetchSkillContent = async (
    result: BasicResult & { score?: number },
  ): Promise<{
    kind: ResourceKind;
    name: string;
    repo: string;
    repoUrl: string;
    path: string;
    description: string;
    stars?: number;
    isOrg?: boolean;
    defaultBranch?: string;
    score?: number;
  }> => {
    let skillDescription = `From ${result.repo}`;
    let skillNameFromMeta = result.name;

    try {
      const branch = result.defaultBranch ?? "main";
      const rawUrl = `https://raw.githubusercontent.com/${result.repo}/${encodeGitRefForPath(branch)}/${encodeGitHubPathForUrl(result.itemPath)}`;
      const authenticatedUrl = `https://api.github.com/repos/${result.repo}/contents/${encodeGitHubPathForUrl(result.itemPath)}?ref=${encodeURIComponent(branch)}`;
      const contentResponse = await fetchGitHubWithOptionalAuthRetry(rawUrl, {
        accept: "text/plain",
        token,
        authenticatedUrl,
      });
      if (contentResponse.ok) {
        const content = await contentResponse.text();
        const frontmatterMatch = content.match(/^---\s*\n([\s\S]*?)\n---/);
        if (frontmatterMatch) {
          const frontmatter = frontmatterMatch[1];
          const descMatch = frontmatter.match(
            /^description:\s*(?:\|\s*\n([\s\S]*?)(?=\n\w|\n---)|(.+))/m,
          );
          if (descMatch) {
            const desc = (descMatch[1] || descMatch[2] || "").trim();
            if (desc) {
              const firstLine = desc.split("\n")[0].trim();
              skillDescription =
                firstLine.length > INDEX_LIMITS.PREVIEW_LENGTH
                  ? firstLine.substring(0, INDEX_LIMITS.PREVIEW_LENGTH) + "..."
                  : firstLine;
            }
          }
          const nameMatch = frontmatter.match(/^name:\s*(.+)/m);
          if (nameMatch) {
            skillNameFromMeta = nameMatch[1].trim();
          }
        }
      }
    } catch {
      // 失敗してもデフォルト description を使用
    }

    // Description を含めて再スコアリング（複数キーワードの場合）
    let finalScore = result.score || 0;
    if (keywords.length > 1) {
      const descLower = skillDescription.toLowerCase();
      for (const keyword of keywords) {
        if (descLower.includes(keyword)) {
          finalScore += 1; // description にキーワードがあれば +1
        }
      }
    }

    return {
      kind: result.kind,
      name: skillNameFromMeta,
      repo: result.repo,
      repoUrl: result.repoUrl,
      path: result.path,
      description: skillDescription,
      stars: result.stars,
      isOrg: result.isOrg,
      defaultBranch: result.defaultBranch,
      score: finalScore,
    };
  };

  // 並列実行（最大10同時）
  const BATCH_SIZE = 10;
  const fetchedResults: Array<{
    kind: ResourceKind;
    name: string;
    repo: string;
    repoUrl: string;
    path: string;
    description: string;
    stars?: number;
    isOrg?: boolean;
    defaultBranch?: string;
    score?: number;
  }> = [];

  for (let i = 0; i < topResults.length; i += BATCH_SIZE) {
    signal?.throwIfAborted();
    const batch = topResults.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(batch.map(fetchSkillContent));
    fetchedResults.push(...batchResults);
  }

  // 最終スコアでソート（複数キーワードの場合）
  if (keywords.length > 1) {
    fetchedResults.sort((a, b) => {
      const aScore = a.score || 0;
      const bScore = b.score || 0;
      if (bScore !== aScore) return bScore - aScore;
      return (b.stars || 0) - (a.stars || 0);
    });
  }

  return fetchedResults;
}

/**
 * 認証エラー時のヘルプメッセージを表示
 */
export async function openGitHubAuthSettings(): Promise<void> {
  await vscode.commands.executeCommand(
    "workbench.action.openSettings",
    "resourceNinja.githubToken",
  );
}

export function getGitHubAuthSourceLabel(source: GitHubTokenSource): string {
  switch (source) {
    case "secret":
      return messages.githubAuthSourceSecret();
    case "env":
      return messages.githubAuthSourceEnv();
    case "gh-cli":
      return messages.githubAuthSourceGhCli();
    case "config":
      return messages.githubAuthSourceConfig();
    default:
      return messages.githubAuthSourceNone();
  }
}

function getGitHubAuthGuidance(source: GitHubTokenSource): string {
  switch (source) {
    case "secret":
      return messages.githubAuthGuidanceSecret();
    case "env":
      return messages.githubAuthGuidanceEnv();
    case "gh-cli":
      return messages.githubAuthGuidanceGhCli();
    case "config":
      return messages.githubAuthGuidanceConfig();
    default:
      return messages.githubAuthGuidanceNone();
  }
}

export function getGitHubAuthFailureReason(error?: unknown): string {
  if (!isGitHubResponseError(error)) {
    return messages.authRequired();
  }
  switch (getGitHubEffectiveFailureKind(error)) {
    case "rate-limit":
      return error.resetAt
        ? `${messages.githubRateLimitReason()} (${messages.githubRateLimitResetAt(
            new Date(error.resetAt).toLocaleString(isJapanese() ? "ja" : "en"),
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

export async function showAuthHelp(
  error?: unknown,
): Promise<GitHubAuthRecoveryOutcome> {
  const { source } = await resolveGitHubToken();
  const openSettingsLabel = messages.openSettings();
  const authWithGhCliLabel = messages.authWithGhCli();
  const installGhCliLabel = messages.actionInstallGhCli();
  const clearStoredTokenLabel = messages.actionClearStoredGitHubToken();
  const openGitHubTokenPageLabel = messages.actionOpenGitHubTokenPage();
  const openSsoSessionLabel = messages.actionOpenSsoSession();
  const switchGhCliAccountLabel = messages.actionSwitchGhCliAccount();
  const switchGhCliAccountConfirmLabel =
    messages.actionSwitchGhCliAccountConfirm();
  const cancelLabel = messages.actionCancel();
  const hasClearableToken = await hasClearableGitHubToken();
  const ghCliAvailable = source === "env" ? false : await isGhCliAvailable();
  const ghCliStatus =
    source === "gh-cli" ? await getGhCliAuthStatus() : undefined;
  const ghCliCandidates = (ghCliStatus?.accounts ?? []).filter(
    (account) => !account.active && account.state === "success",
  );
  const ssoAuthorizationUrl = isGitHubResponseError(error)
    ? error.ssoAuthorizationUrl
    : undefined;
  // gh and app tokens are granted SSO by signing in and refreshing the login.
  const needsGhRefresh =
    Boolean(ssoAuthorizationUrl) &&
    isGitHubResponseError(error) &&
    error.ssoCredential !== "classic-pat";
  const copyCommandLabel = messages.actionCopyCommand();
  const policy = getGitHubAuthRecoveryPolicy({
    source,
    hasClearableToken,
    ghCliAvailable,
    failureKind: isGitHubResponseError(error)
      ? getGitHubEffectiveFailureKind(error)
      : undefined,
    hasSsoAuthorizationUrl: Boolean(ssoAuthorizationUrl),
  });

  const message = [
    messages.githubAuthHelp(
      getGitHubAuthFailureReason(error),
      getGitHubAuthSourceLabel(source),
      getGitHubAuthGuidance(source),
    ),
    ghCliStatus?.activeLogin
      ? messages.githubAuthActiveGhCliAccount(ghCliStatus.activeLogin)
      : undefined,
    needsGhRefresh
      ? messages.ssoDialogSteps(GH_SSO_REFRESH_COMMAND)
      : undefined,
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");

  const showDialog = () =>
    vscode.window.showErrorMessage(
      message,
      ...(policy.showOpenSsoSession ? [openSsoSessionLabel] : []),
      ...(needsGhRefresh ? [copyCommandLabel] : []),
      ...(policy.showSettings ? [openSettingsLabel] : []),
      ...(policy.showGhLogin ? [authWithGhCliLabel] : []),
      ...(policy.showGhInstall ? [installGhCliLabel] : []),
      ...(policy.showClearToken ? [clearStoredTokenLabel] : []),
      ...(policy.showGitHubTokenPage ? [openGitHubTokenPageLabel] : []),
      ...(ghCliCandidates.length > 0 ? [switchGhCliAccountLabel] : []),
      cancelLabel,
    );
  let action = await showDialog();
  let ssoStepStarted = false;
  // Signing in and copying the command are two steps, and a click closes the dialog.
  while (
    needsGhRefresh &&
    (action === copyCommandLabel || action === openSsoSessionLabel)
  ) {
    ssoStepStarted = true;
    if (action === copyCommandLabel) {
      await vscode.env.clipboard.writeText(GH_SSO_REFRESH_COMMAND);
    } else if (ssoAuthorizationUrl) {
      resetGitHubCredentialBlocklist();
      await vscode.env.openExternal(vscode.Uri.parse(ssoAuthorizationUrl));
    }
    action = await showDialog();
  }

  if (action === switchGhCliAccountLabel) {
    const selected = await vscode.window.showQuickPick(
      ghCliCandidates.map((account) => ({ label: account.login })),
      { placeHolder: messages.githubAuthSelectGhCliAccount() },
    );
    if (!selected) {
      return { recovered: false, reason: "dismissed" };
    }

    const outcome = await recoverSelectedGhCliAccount(selected.label, {
      getCandidateToken: getGhCliTokenForUser,
      validateToken: isGitHubTokenValid,
      confirmSwitch: async (account) =>
        (await vscode.window.showWarningMessage(
          messages.githubAuthSwitchConfirm(account),
          { modal: true },
          switchGhCliAccountConfirmLabel,
        )) === switchGhCliAccountConfirmLabel,
      switchAccount: switchGhCliAccount,
      verifyActiveAccount: verifyActiveGhCliAccount,
    });
    if (outcome.recovered) {
      logger.info(
        `[Resource Ninja] Switched the active gh CLI account to ${outcome.account}.`,
      );
    } else if (outcome.reason !== "dismissed") {
      logger.warn(
        `[Resource Ninja] gh CLI account recovery for ${selected.label} did not complete: ${outcome.reason}`,
      );
      await vscode.window.showErrorMessage(messages.githubAuthRecoveryFailed());
    }
    return outcome;
  }

  if (action === openSsoSessionLabel && ssoAuthorizationUrl) {
    // The credential may be authorized right after this, so stop suppressing it.
    resetGitHubCredentialBlocklist();
    await vscode.env.openExternal(vscode.Uri.parse(ssoAuthorizationUrl));
  } else if (action === openSettingsLabel) {
    await openGitHubAuthSettings();
  } else if (action === authWithGhCliLabel) {
    const terminal = vscode.window.createTerminal("GitHub Auth");
    terminal.show();
    terminal.sendText("gh auth login");
  } else if (action === installGhCliLabel) {
    await vscode.env.openExternal(vscode.Uri.parse("https://cli.github.com/"));
  } else if (action === clearStoredTokenLabel) {
    await vscode.commands.executeCommand("resourceNinja.clearGitHubToken");
  } else if (action === openGitHubTokenPageLabel) {
    await vscode.env.openExternal(
      vscode.Uri.parse("https://github.com/settings/tokens"),
    );
  }
  return {
    recovered: false,
    reason:
      action === openSettingsLabel ||
      action === authWithGhCliLabel ||
      action === installGhCliLabel ||
      action === clearStoredTokenLabel ||
      action === openGitHubTokenPageLabel ||
      action === openSsoSessionLabel ||
      ssoStepStarted
        ? "manual-action-started"
        : "dismissed",
  };
}
