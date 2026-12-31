// スキルインデックスの管理
// プリインストールされたインデックスと更新可能なローカルインデックスを管理

import * as vscode from "vscode";
import * as fs from "fs/promises";
import * as path from "path";
import { fetchGitHubWithOptionalAuthRetry } from "./githubFetch";
import { encodeGitHubPathForUrl, encodeGitRefForPath } from "./gitHubRefSafety";
import { logger } from "./logger";
import {
  applyRetiredSources,
  getRetiredSourceIds,
  readStoredIdSet,
  REMOVED_SOURCE_IDS_KEY,
} from "./retiredSources";
import {
  loadSharedStoresIntoSkillIndex,
  syncSharedStoresFromSkillIndex,
} from "./sharedResourceIndexStore";
import {
  createGitHubResponseError,
  getPublicRepoFallback,
} from "./githubResponse";
import type {
  SkillExecutionContext,
  SkillInvocation,
} from "./skillInvocationMode";

export type ResourceKind =
  | "skill"
  | "agent"
  | "instruction"
  | "prompt"
  | "hook"
  | "mcp"
  | "plugin"
  | "cursor-rule"
  | "reference";

export function getResourceKind(resource: Pick<Skill, "kind">): ResourceKind {
  return resource.kind || "skill";
}

export function getResourceKindLabel(
  kind: ResourceKind,
  isJa: boolean,
): string {
  switch (kind) {
    case "agent":
      return isJa ? "エージェント" : "Agent";
    case "instruction":
      return isJa ? "インストラクション" : "Instruction";
    case "prompt":
      return isJa ? "プロンプト" : "Prompt";
    case "hook":
      return isJa ? "フック" : "Hook";
    case "mcp":
      return "MCP";
    case "plugin":
      return isJa ? "プラグイン" : "Plugin";
    case "cursor-rule":
      return isJa ? "Cursor ルール" : "Cursor Rule";
    case "reference":
      return isJa ? "参照メモ" : "Reference";
    case "skill":
    default:
      return isJa ? "スキル" : "Skill";
  }
}

export function getResourceKindIcon(kind: ResourceKind): string {
  switch (kind) {
    case "agent":
      return "hubot";
    case "instruction":
      return "note";
    case "prompt":
      return "comment-discussion";
    case "hook":
      return "plug";
    case "mcp":
      return "server-process";
    case "plugin":
      return "extensions";
    case "cursor-rule":
      return "settings";
    case "reference":
      return "book";
    case "skill":
    default:
      return "package";
  }
}

// スキル情報の型定義
export interface Skill {
  kind?: ResourceKind;
  name: string;
  source: string;
  path: string;
  remotePath?: string;
  categories: string[];
  description: string; // 英語説明（デフォルト）
  description_ja?: string; // 日本語説明（オプション）
  url?: string; // GitHub URL (for preview/favorites)
  rawUrl?: string; // Raw content URL
  stars?: number; // GitHub stars count
  owner?: string; // Repository owner (user or org)
  isOrg?: boolean; // Whether owner is an organization
  // Bundle/Framework 対応
  standalone?: boolean; // false = 単体では動作しない（デフォルト true）
  requires?: string[]; // 依存スキル名のリスト
  bundle?: string; // 所属 Bundle ID
  // 公式仕様に基づくメタデータ
  license?: string; // ライセンス（例: MIT, Apache-2.0）
  author?: string; // 作成者
  version?: string; // バージョン
  /**
   * SKILL.md の frontmatter から取った呼び出しモード（skill のみ）。未設定はインデックス未更新（不明）で、
   * 取得済みの通常スキルは "auto" が入る。
   */
  invocation?: SkillInvocation;
  /** frontmatter の `argument-hint`。`/name` 実行時にチャット入力欄へ出るヒント */
  argumentHint?: string;
  /** frontmatter の `context: fork`（サブエージェントで実行する実験的機能） */
  context?: SkillExecutionContext;
  /** Added to the index by a successful read; newer than the bundled snapshot. */
  scannedAt?: string;
  pluginRoot?: string; // Plugin 全体のリモートルート（manifest 由来 resource 用）
  pluginManifestPath?: string; // Plugin manifest のリモートパス
  pluginManifestKind?: string; // claude-plugin / cursor-plugin / gemini-extension など
}

/**
 * 言語に応じたスキルの説明を取得
 */
export function getLocalizedDescription(skill: Skill, isJa: boolean): string {
  if (isJa && skill.description_ja) {
    return skill.description_ja;
  }
  return skill.description;
}

/**
 * カテゴリーIDの配列を言語に応じた表示名に変換
 * @param categoryIds カテゴリーIDの配列
 * @param categories カテゴリーマスター
 * @param isJa 日本語表示するかどうか
 */
export function getLocalizedCategoryNames(
  categoryIds: string[],
  categories: Category[],
  isJa: boolean,
): string[] {
  return categoryIds.map((id) => {
    const category = categories.find((c) => c.id === id);
    if (!category) {
      return id; // マスターにない場合はIDをそのまま返す
    }
    if (isJa && category.name_ja) {
      return category.name_ja;
    }
    return category.name;
  });
}

// リポジトリ構造ごとのスキャン方式（未指定は auto）
export type SourceScanner = "auto" | "claude-commands" | "top-level-dirs";

// ソース情報の型定義
export interface Source {
  id: string;
  name: string;
  url: string;
  type: string;
  repoId?: number; // GitHub の数値 repository id（初回スキャンで TOFU 記録）
  scanner?: SourceScanner; // リポジトリ名に依存しないスキャン方式の宣言
  foreignScanner?: string; // 共有 writer が宣言した未実装 scanner（走査抑止用）
  branch?: string; // 明示的なデフォルトブランチ（省略時は runtime で解決）
  lastIndexedAt?: string; // ソース単位の最終 index 更新日時
  lastIndexedBy?: string; // lastIndexedAt を書いた拡張の id（同居時の鮮度の帰属）
  /** 失敗も打ち切りも無い scan の日時。ローカル専用で共有ストアへは書かない */
  completeScanAt?: string;
  includePaths?: string[]; // Only index resources under these path prefixes
  excludePaths?: string[]; // Exclude resources under these path prefixes
  description: string;
  description_ja?: string; // 日本語説明（オプション）
}

// カテゴリ情報の型定義
export interface Category {
  id: string;
  name: string;
  name_ja?: string;
  description: string;
  description_ja?: string;
}

// Bundle情報の型定義
export interface Bundle {
  id: string;
  name: string;
  source: string; // ソースID
  description: string;
  description_ja?: string;
  skills: string[]; // 含まれるスキル名のリスト
  installOrder?: string[]; // インストール順序（依存解決済み）
  coreSkill?: string; // コアスキル（最初にインストール必須）
  pluginId?: string; // Plugin-scoped install set の識別子
  mode?: string; // skill-only / plugin-managed-copy などの安全境界ラベル
  safetyBoundary?: string; // Hooks/executables/MCP などの扱い説明
  syncWithSource?: boolean; // Source 更新時に全 non-plugin resources へ同期
  syncResourceKinds?: string[]; // 同期対象の resource kind allowlist
}

// インデックス全体の型定義
export interface SkillIndex {
  version: string;
  /** 同梱カタログの発行日。merge で同梱側の値へ上書きされる */
  lastUpdated: string;
  /** この端末で source を最後に scan した ISO 時刻 */
  lastScannedAt?: string;
  /** 同梱カタログが退役させた preset source。ローカル index と共有ストアからも外す */
  retiredSources?: RetiredSource[];
  /** 同梱カタログが宣言する上流の改名（`source` 付き）。`upstreamMoves.ts` が検証する */
  redirects?: unknown[];
  sources: Source[];
  skills: Skill[];
  categories: Category[];
  bundles?: Bundle[]; // Bundle一覧
}

export interface RetiredSource {
  id: string;
}

/**
 * 退役した preset source id と、その配信を引き継いだ source id の対応。
 * installed metadata の正規化と cached index の統合で共有する。
 */
export const RETIRED_SOURCE_ALIASES: Readonly<Record<string, string>> = {
  "microsoft-copilot-for-azure-plugin": "microsoft-azure-skills",
};

function getArrayField<T>(
  index: Partial<SkillIndex> | undefined,
  fieldName: keyof Pick<
    SkillIndex,
    "sources" | "skills" | "categories" | "bundles"
  >,
): T[] {
  const value = index?.[fieldName];
  return Array.isArray(value) ? (value as T[]) : [];
}

function getNormalizedArrayField<T>(
  index: Partial<SkillIndex>,
  fieldName: keyof Pick<
    SkillIndex,
    "sources" | "skills" | "categories" | "bundles"
  >,
): T[] {
  const value = index[fieldName];
  if (value !== undefined && !Array.isArray(value)) {
    logger.warn(
      `[Resource Ninja] Skill index field "${fieldName}" is not an array (${typeof value}); using an empty array fallback.`,
    );
  }
  return getArrayField<T>(index, fieldName);
}

export function getIndexResources(
  index: Partial<SkillIndex> | undefined,
): Skill[] {
  return getArrayField<Skill>(index, "skills");
}

export function getIndexSources(
  index: Partial<SkillIndex> | undefined,
): Source[] {
  return getArrayField<Source>(index, "sources");
}

export function getIndexCategories(
  index: Partial<SkillIndex> | undefined,
): Category[] {
  return getArrayField<Category>(index, "categories");
}

export function getIndexBundles(
  index: Partial<SkillIndex> | undefined,
): Bundle[] {
  return getArrayField<Bundle>(index, "bundles");
}

function createSkillKey(
  skill: Pick<Skill, "source" | "name" | "kind">,
): string {
  return `${skill.source}:${getResourceKind(skill)}:${skill.name}`;
}

export function createBundleKey(bundle: Pick<Bundle, "source" | "id">): string {
  return `${bundle.source}:${bundle.id}`;
}

const INDEX_RESOURCE_KINDS: readonly string[] = [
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
const INDEX_DESCRIPTION_MAX_LENGTH = 4_000;
const INDEX_CATEGORY_MAX_LENGTH = 64;
const INDEX_CATEGORY_MAX_COUNT = 50;
const INDEX_REQUIRES_MAX_COUNT = 100;
const INDEX_TEXT_FIELDS = [
  "remotePath",
  "url",
  "rawUrl",
  "owner",
  "bundle",
  "license",
  "author",
  "version",
  "pluginRoot",
  "pluginManifestPath",
  "pluginManifestKind",
] as const;

function nonEmptyIndexString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * The local cache, the bundled catalog and the shared index are all files another
 * writer can change, and the commands read these fields without checking them. One
 * mistyped field would stop a search for every resource, so each entry is reduced to
 * the field types `Skill` declares. An entry that cannot be identified is dropped,
 * because guessing a kind or a source would install it from the wrong place. The
 * result is a fixed point: running it again changes nothing, so a read and a later
 * write agree.
 */
export function sanitizeIndexResource(value: unknown): Skill | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  if (
    !nonEmptyIndexString(raw.name) ||
    !nonEmptyIndexString(raw.source) ||
    // A collection entry is indexed with an empty path, so only the type is checked.
    typeof raw.path !== "string"
  ) {
    return undefined;
  }
  if (
    raw.kind !== undefined &&
    !(typeof raw.kind === "string" && INDEX_RESOURCE_KINDS.includes(raw.kind))
  ) {
    return undefined;
  }

  const entry: Record<string, unknown> = { ...raw };
  entry.description =
    typeof raw.description === "string"
      ? raw.description.slice(0, INDEX_DESCRIPTION_MAX_LENGTH)
      : "";
  if (typeof raw.description_ja === "string") {
    entry.description_ja = raw.description_ja.slice(
      0,
      INDEX_DESCRIPTION_MAX_LENGTH,
    );
  } else {
    delete entry.description_ja;
  }
  entry.categories = Array.isArray(raw.categories)
    ? raw.categories
        .filter((category): category is string => typeof category === "string")
        .slice(0, INDEX_CATEGORY_MAX_COUNT)
        .map((category) => category.slice(0, INDEX_CATEGORY_MAX_LENGTH))
    : [];
  for (const field of INDEX_TEXT_FIELDS) {
    if (raw[field] !== undefined && typeof raw[field] !== "string") {
      delete entry[field];
    }
  }
  if (
    raw.stars !== undefined &&
    !(
      typeof raw.stars === "number" &&
      Number.isFinite(raw.stars) &&
      raw.stars >= 0
    )
  ) {
    delete entry.stars;
  }
  for (const field of ["isOrg", "standalone"] as const) {
    if (raw[field] !== undefined && typeof raw[field] !== "boolean") {
      delete entry[field];
    }
  }
  if (raw.requires !== undefined) {
    if (Array.isArray(raw.requires)) {
      entry.requires = raw.requires
        .filter((item): item is string => typeof item === "string")
        .slice(0, INDEX_REQUIRES_MAX_COUNT);
    } else {
      delete entry.requires;
    }
  }
  if (
    raw.invocation !== undefined &&
    raw.invocation !== "auto" &&
    raw.invocation !== "explicitOnly" &&
    raw.invocation !== "modelOnly"
  ) {
    delete entry.invocation;
  }
  if (raw.context !== undefined && raw.context !== "fork") {
    delete entry.context;
  }
  if (raw.argumentHint !== undefined && typeof raw.argumentHint !== "string") {
    delete entry.argumentHint;
  }
  if (
    raw.scannedAt !== undefined &&
    !(typeof raw.scannedAt === "string" && !Number.isNaN(Date.parse(raw.scannedAt)))
  ) {
    delete entry.scannedAt;
  }
  return entry as unknown as Skill;
}

export function sanitizeIndexResources(values: unknown[]): Skill[] {
  const resources: Skill[] = [];
  let dropped = 0;
  for (const value of values) {
    const resource = sanitizeIndexResource(value);
    if (resource) {
      resources.push(resource);
    } else {
      dropped += 1;
    }
  }
  if (dropped > 0) {
    logger.warn(
      `[Resource Ninja] Ignored ${dropped} malformed resource entr${dropped === 1 ? "y" : "ies"} in the index.`,
    );
  }
  return resources;
}

function normalizeSkillIndex(
  index: Partial<SkillIndex>,
  preserveRuntimeMarkers = false,
): SkillIndex {
  return {
    version: index.version || "1.0.0",
    lastUpdated: index.lastUpdated || new Date().toISOString().split("T")[0],
    lastScannedAt: index.lastScannedAt,
    retiredSources: Array.isArray(index.retiredSources)
      ? index.retiredSources
      : undefined,
    redirects: Array.isArray(index.redirects) ? index.redirects : undefined,
    sources: getNormalizedArrayField<Source>(index, "sources").map((source) => {
      const normalized = {
        ...source,
        url: normalizeGitHubRepoUrl(source.url),
      };
      if (!preserveRuntimeMarkers) {
        delete normalized.foreignScanner;
      }
      return normalized;
    }),
    skills: sanitizeIndexResources(
      getNormalizedArrayField<unknown>(index, "skills"),
    ),
    categories: getNormalizedArrayField<Category>(index, "categories"),
    bundles: getNormalizedArrayField<Bundle>(index, "bundles"),
  };
}

/** A local index that could not be read or understood, so it is left on disk. */
export class LocalSkillIndexProtectedError extends Error {
  constructor(indexPath: string) {
    super(describeProtectedIndex(indexPath));
    this.name = "LocalSkillIndexProtectedError";
  }
}

let describeProtectedIndex = (indexPath: string): string =>
  `The local index ${indexPath} is unreadable or invalid, so it was not overwritten. Fix or delete it, then try again.`;

/** Lets the extension show the refusal in the UI language. */
export function setProtectedIndexMessage(
  describe: (indexPath: string) => string,
): void {
  describeProtectedIndex = describe;
}

type LocalIndexState =
  | { status: "missing" }
  | { status: "loaded"; index: SkillIndex; content: Uint8Array }
  /** `index` holds what could still be read; `error` why nothing could. */
  | { status: "protected"; index?: SkillIndex; error?: unknown };

/** True when rewriting `value` would keep everything it holds. */
function isCompleteStoredIndex(value: Record<string, unknown>): boolean {
  const lists = ["sources", "skills", "categories", "bundles"];
  if (lists.some((key) => value[key] !== undefined && !Array.isArray(value[key]))) {
    return false;
  }
  return (
    ((value.sources as unknown[]) ?? []).every((source) => {
      const entry = source as Partial<Source> | null;
      return typeof entry?.id === "string" && typeof entry.url === "string";
    }) &&
    ((value.skills as unknown[]) ?? []).every(
      (resource) => !!sanitizeIndexResource(resource),
    )
  );
}

async function readLocalIndexState(
  indexPath: vscode.Uri,
): Promise<LocalIndexState> {
  let content: Uint8Array | undefined;
  for (let attempt = 1; content === undefined; attempt += 1) {
    try {
      content = await vscode.workspace.fs.readFile(indexPath);
    } catch (error) {
      const code = (error as { code?: unknown } | undefined)?.code;
      if (code === "FileNotFound" || code === "ENOENT") {
        return { status: "missing" };
      }
      // Another window replacing the file can fail a read for a moment.
      if (attempt >= 3) {
        return { status: "protected", error };
      }
      await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
    }
  }
  try {
    const value: unknown = JSON.parse(
      Buffer.from(content).toString("utf-8").replace(/^\uFEFF/, ""),
    );
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { status: "protected", error: new TypeError("Expected a JSON object") };
    }
    const complete = isCompleteStoredIndex(value as Record<string, unknown>);
    const stored = value as Partial<SkillIndex>;
    const index = normalizeSkillIndex(
      complete || !Array.isArray(stored.sources)
        ? stored
        : {
            ...stored,
            sources: stored.sources.filter((source) => typeof source?.url === "string"),
          },
    );
    return complete
      ? { status: "loaded", index, content }
      : { status: "protected", index };
  } catch (error) {
    return { status: "protected", error };
  }
}

/** Writes are queued so the checks below stay true until the rename. */
let localIndexWrites: Promise<unknown> = Promise.resolve();

const LOCAL_INDEX_LOCK_STALE_MS = 60_000;
const LOCAL_INDEX_LOCK_WAIT_MS = 30_000;
const LOCAL_INDEX_LOCK_TIMEOUT_MESSAGE =
  "Another window is still saving the resource index.";

/**
 * Serializes writes with other windows sharing global storage, so a write-back
 * can compare the file with what it loaded and then replace it.
 */
async function withLocalIndexLock<T>(
  indexPath: vscode.Uri,
  task: () => Promise<T>,
): Promise<T> {
  if (indexPath.scheme !== "file") {
    return task();
  }
  const lockPath = `${indexPath.fsPath.replace(/\.json$/, "")}.lock`;
  await fs.mkdir(path.dirname(lockPath), { recursive: true });
  const deadline = Date.now() + LOCAL_INDEX_LOCK_WAIT_MS;
  for (;;) {
    try {
      await fs.writeFile(lockPath, String(process.pid), { flag: "wx" });
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
        throw error;
      }
      // A window that crashed while writing leaves its lock behind.
      const stats = await fs.stat(lockPath).catch(() => undefined);
      if (stats && Date.now() - stats.mtimeMs > LOCAL_INDEX_LOCK_STALE_MS) {
        await fs.rm(lockPath, { force: true });
        continue;
      }
      if (Date.now() > deadline) {
        throw new Error(LOCAL_INDEX_LOCK_TIMEOUT_MESSAGE);
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  try {
    return await task();
  } finally {
    await fs.rm(lockPath, { force: true });
  }
}

/**
 * Writes the local index. With `expected` (the bytes it was computed from, or
 * null for no file), the write is skipped when another window changed the file.
 * Returns false when skipped.
 */
async function persistLocalSkillIndex(
  context: vscode.ExtensionContext,
  index: SkillIndex,
  expected?: Uint8Array | null,
): Promise<boolean> {
  const localIndexPath = vscode.Uri.joinPath(
    context.globalStorageUri,
    "skill-index.json",
  );
  const write = localIndexWrites.then(() =>
    withLocalIndexLock(localIndexPath, async () => {
      // Checked again right before writing: an unusable file is never replaced.
      const current = await readLocalIndexState(localIndexPath);
      if (current.status === "protected") {
        throw new LocalSkillIndexProtectedError(localIndexPath.fsPath);
      }
      if (
        expected !== undefined &&
        (expected === null
          ? current.status !== "missing"
          : current.status !== "loaded" ||
            !Buffer.from(current.content).equals(expected))
      ) {
        return false;
      }
      await vscode.workspace.fs.createDirectory(context.globalStorageUri);
      await writeIndexFileAtomically(
        localIndexPath,
        Buffer.from(JSON.stringify(normalizeSkillIndex(index), null, 2), "utf-8"),
      );
      return true;
    }),
  );
  localIndexWrites = write.catch(() => undefined);
  return write;
}

/**
 * Other windows read this file at any time, so it is replaced with one rename and
 * never seen half written.
 */
async function writeIndexFileAtomically(
  target: vscode.Uri,
  content: Uint8Array,
): Promise<void> {
  if (target.scheme !== "file") {
    await vscode.workspace.fs.writeFile(target, content);
    return;
  }
  const tempPath = `${target.fsPath}.${process.pid}.${Math.random()
    .toString(36)
    .slice(2, 8)}.tmp`;
  try {
    await fs.writeFile(tempPath, content);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        await fs.rename(tempPath, target.fsPath);
        return;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        // Windows refuses a rename while another process has the file open.
        if (code !== "EPERM" && code !== "EACCES" && code !== "EBUSY") {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
      }
    }
    await vscode.workspace.fs.writeFile(target, content);
  } finally {
    await fs.rm(tempPath, { force: true });
  }
}

/**
 * スキルインデックスを読み込む
 * 1. globalStorageUri にローカルインデックスがあればそれを使用
 * 2. なければバンドルされたインデックスをコピーして使用
 * 3. バンドル版のバージョンが新しければソースをマージ
 */
// The bundled index ships inside the extension directory. Every command path
// calls loadSkillIndex, and parsing this file each time is the largest repeated
// cost in that path. The entry holds the in-flight parse so a burst of callers
// during activation shares one read.
interface BundledIndexCacheEntry {
  key: string;
  loaded: Promise<{ index: SkillIndex | null; stamp: string }>;
}

let bundledIndexCache: BundledIndexCacheEntry | undefined;

/** Preset ids of the last bundled catalog read, for shared-store writes. */
let bundledSourceIds: string[] = [];

/** Test seam: clears the parse the extension keeps for its own bundled index. */
export function resetBundledSkillIndexCache(): void {
  bundledIndexCache = undefined;
  bundledSourceIds = [];
}

/**
 * Each extension curates its bundled presets itself. Applying ours after the
 * shared merge keeps a sibling's include paths or scanner from changing what we
 * index.
 */
function applyBundledCuration(
  index: SkillIndex,
  bundledIndex: SkillIndex | null,
): SkillIndex {
  if (!bundledIndex) {
    return index;
  }
  const presets = new Map(
    getIndexSources(bundledIndex).map((source) => [source.id, source]),
  );
  let changed = false;
  const sources = index.sources.map((source) => {
    const preset = presets.get(source.id);
    if (
      !preset ||
      (areStringArraysEqual(source.includePaths, preset.includePaths) &&
        areStringArraysEqual(source.excludePaths, preset.excludePaths) &&
        (source.scanner === preset.scanner || !!source.foreignScanner))
    ) {
      return source;
    }
    changed = true;
    const next: Source = {
      ...source,
      includePaths: preset.includePaths,
      excludePaths: preset.excludePaths,
    };
    if (!source.foreignScanner) {
      next.scanner = preset.scanner;
    }
    return next;
  });
  return changed ? { ...index, sources } : index;
}

async function readBundledIndexStamp(
  bundledIndexPath: vscode.Uri,
): Promise<string> {
  try {
    const stat = await vscode.workspace.fs.stat(bundledIndexPath);
    return `${stat.mtime}:${stat.size}`;
  } catch {
    return "";
  }
}

async function readBundledSkillIndex(
  bundledIndexPath: vscode.Uri,
): Promise<{ index: SkillIndex | null; stamp: string }> {
  const stamp = await readBundledIndexStamp(bundledIndexPath);
  try {
    const bundledContent = await vscode.workspace.fs.readFile(bundledIndexPath);
    return {
      index: normalizeSkillIndex(
        JSON.parse(
          Buffer.from(bundledContent).toString("utf-8"),
        ) as Partial<SkillIndex>,
      ),
      stamp,
    };
  } catch (error) {
    logger.warn(
      `[Resource Ninja] Failed to load bundled skill index from ${String(bundledIndexPath)}; continuing without bundled fallback.`,
      error,
    );
    return { index: null, stamp };
  }
}

async function loadBundledSkillIndex(
  bundledIndexPath: vscode.Uri,
): Promise<SkillIndex | null> {
  const key = String(bundledIndexPath);
  const entry = bundledIndexCache;
  if (entry?.key === key) {
    const cached = await entry.loaded;
    if (
      cached.index &&
      cached.stamp === (await readBundledIndexStamp(bundledIndexPath))
    ) {
      return structuredClone(cached.index);
    }
  }

  const loaded = readBundledSkillIndex(bundledIndexPath);
  const pendingEntry: BundledIndexCacheEntry = { key, loaded };
  bundledIndexCache = pendingEntry;
  const result = await loaded;
  // A read that failed must not become this session's answer.
  if (!result.index && bundledIndexCache === pendingEntry) {
    bundledIndexCache = undefined;
  }
  return result.index ? structuredClone(result.index) : null;
}

/**
 * The bundled preset for a repository URL, so re-adding a removed preset restores its
 * id and scan settings. GitHub owner and repository names ignore case.
 */
export async function findBundledPresetSource(
  context: vscode.ExtensionContext,
  repoUrl: string,
): Promise<Source | undefined> {
  const bundled = await loadBundledSkillIndex(
    vscode.Uri.joinPath(context.extensionUri, "resources", "skill-index.json"),
  );
  if (!bundled) {
    return undefined;
  }
  const retired = getRetiredSourceIds(bundled.retiredSources);
  const wanted = normalizeGitHubRepoUrl(repoUrl).toLowerCase();
  return bundled.sources.find(
    (source) =>
      !retired.has(source.id) &&
      normalizeGitHubRepoUrl(source.url).toLowerCase() === wanted,
  );
}

export async function loadSkillIndex(
  context: vscode.ExtensionContext,
  options?: { readOnly?: boolean },
): Promise<SkillIndex> {
  const localIndexPath = vscode.Uri.joinPath(
    context.globalStorageUri,
    "skill-index.json",
  );

  // バンドルされたインデックスを読み込む
  const bundledIndexPath = vscode.Uri.joinPath(
    context.extensionUri,
    "resources",
    "skill-index.json",
  );

  let bundledIndex: SkillIndex | null = null;
  bundledIndex = await loadBundledSkillIndex(bundledIndexPath);
  if (bundledIndex) {
    bundledSourceIds = getIndexSources(bundledIndex).map((source) => source.id);
  }

  let effectiveIndex: SkillIndex;
  let newlyBundledSources: Source[] = [];

  const local = await readLocalIndexState(localIndexPath);
  // A local index that cannot be read completely is left on disk, and nothing
  // computed without it is written anywhere.
  const protectLocal = local.status === "protected";
  if (local.status === "protected") {
    if (options?.readOnly && !local.index) {
      throw Object.assign(
        local.error instanceof Error ? local.error : new Error(String(local.error)),
        { localIndexPath: localIndexPath.fsPath },
      );
    }
    logger.warn(
      `[Resource Ninja] ${describeProtectedIndex(localIndexPath.fsPath)}`,
      ...(local.error ? [local.error] : []),
    );
  }
  const localIndex = local.status === "missing" ? undefined : local.index;

  if (localIndex) {
    // バンドル版がある場合は常にマージ（description_ja の補完のため）
    if (bundledIndex) {
      const mergedIndex = mergeSkillIndexes(localIndex, bundledIndex);
      const localSourceIds = new Set(
        localIndex.sources.map((source) => source.id),
      );
      newlyBundledSources = mergedIndex.sources.filter(
        (source) => !localSourceIds.has(source.id),
      );
      effectiveIndex = mergedIndex;
    } else {
      effectiveIndex = localIndex;
    }
  } else {
    // ローカルにない場合はバンドルされたインデックスを使用
    if (bundledIndex) {
      // ローカルにコピー
      if (!options?.readOnly && !protectLocal) {
        await persistLocalSkillIndex(context, bundledIndex);
      }
      effectiveIndex = bundledIndex;
      newlyBundledSources = [];
    } else {
      if (options?.readOnly) {
        throw new Error("skill-index-unavailable");
      }
      logger.warn(
        "[Resource Ninja] No skill index found; using empty index fallback. Run Resource Ninja: Update Index to rebuild it.",
      );
      effectiveIndex = {
        version: "1.0.0",
        lastUpdated: new Date().toISOString().split("T")[0],
        sources: [],
        skills: [],
        categories: [],
      };
    }
  }

  // A preset the user (or the sibling extension) removed must not come back from
  // the bundled catalog.
  const removedBeforeLoad = readStoredIdSet(
    context.globalState?.get(REMOVED_SOURCE_IDS_KEY),
  );
  const revivedSources = newlyBundledSources.filter((source) =>
    removedBeforeLoad.has(source.id),
  );
  if (revivedSources.length > 0) {
    effectiveIndex = applyRetiredSources(effectiveIndex, revivedSources);
  }

  const loadedSharedIndex = await loadSharedStoresIntoSkillIndex(
    context,
    effectiveIndex,
    { ...options, protectLocal },
  );
  // Entries copied in from a sibling's shared index never passed the local read.
  const sanitizedSharedIndex =
    loadedSharedIndex === effectiveIndex
      ? loadedSharedIndex
      : {
          ...loadedSharedIndex,
          skills: sanitizeIndexResources(getIndexResources(loadedSharedIndex)),
        };
  const removedIds = readStoredIdSet(
    context.globalState?.get(REMOVED_SOURCE_IDS_KEY),
  );
  const sharedSourceIds = new Set(
    sanitizedSharedIndex.sources.map((source) => source.id),
  );
  const orphanedSkillCount = sanitizedSharedIndex.skills.filter(
    (skill) => removedIds.has(skill.source) && !sharedSourceIds.has(skill.source),
  ).length;
  const sharedMergedIndex = applyBundledCuration(
    orphanedSkillCount === 0
      ? sanitizedSharedIndex
      : {
          ...sanitizedSharedIndex,
          skills: sanitizedSharedIndex.skills.filter(
            (skill) =>
              !removedIds.has(skill.source) || sharedSourceIds.has(skill.source),
          ),
        },
    bundledIndex,
  );
  const sourcesToPublish = newlyBundledSources.filter(
    (source) => !sharedSourceIds.has(source.id) && !removedIds.has(source.id),
  );
  const sourceIdsToPublish = new Set(
    sourcesToPublish.map((source) => source.id),
  );
  const sharedResourceKeys = new Set(
    sharedMergedIndex.skills.map(createSkillKey),
  );
  const resourcesToPublish = effectiveIndex.skills.filter(
    (skill) =>
      sourceIdsToPublish.has(skill.source) &&
      !sharedResourceKeys.has(createSkillKey(skill)),
  );
  const finalIndex =
    sourcesToPublish.length > 0
      ? {
          ...sharedMergedIndex,
          sources: [...sharedMergedIndex.sources, ...sourcesToPublish],
          skills: [...sharedMergedIndex.skills, ...resourcesToPublish],
        }
      : sharedMergedIndex;

  if (options?.readOnly || protectLocal) {
    return finalIndex;
  }
  // Written back only if no other window changed the file since it was read.
  const expected = local.status === "loaded" ? local.content : null;
  try {
    if (sourcesToPublish.length > 0) {
      // Shared state has now been read and merged, so publishing cannot overwrite
      // a sibling's newer fields with stale local cache data.
      await saveSkillIndex(context, finalIndex, { expected });
    } else if (shouldPersistMergedIndex(effectiveIndex, finalIndex)) {
      await persistLocalSkillIndex(context, finalIndex, expected);
    }
  } catch (error) {
    // Another window holding the lock only delays the write-back.
    if (
      !(error instanceof LocalSkillIndexProtectedError) &&
      (error as Error).message !== LOCAL_INDEX_LOCK_TIMEOUT_MESSAGE
    ) {
      throw error;
    }
    logger.warn(`[Resource Ninja] ${(error as Error).message}`);
  }

  return finalIndex;
}

/** Fields a scan reads from the repository; translations and curation stay with the other side. */
const SCAN_FIELDS = [
  "path",
  "remotePath",
  "url",
  "rawUrl",
  "license",
  "author",
  "version",
  "invocation",
  "argumentHint",
  "context",
  "pluginRoot",
  "pluginManifestPath",
  "pluginManifestKind",
  "requires",
  "standalone",
  "bundle",
  "scannedAt",
] as const;

/** Fields every scan decides, so one missing from a newer scan was removed upstream. */
const SCAN_OWNED_FIELDS: ReadonlySet<string> = new Set([
  "version",
  "invocation",
  "argumentHint",
  "context",
]);

/** `base` with what this machine read from the repository after `base` was written. */
export function preferScanFields(base: Skill, scanned: Skill): Skill {
  const merged: Record<string, unknown> = {
    ...base,
    // A description published for another path does not describe this one.
    description:
      scanned.description ||
      (base.path === scanned.path ? base.description : ""),
  };
  for (const field of SCAN_FIELDS) {
    if (scanned[field] !== undefined) {
      merged[field] = scanned[field];
    } else if (SCAN_OWNED_FIELDS.has(field)) {
      delete merged[field];
    }
  }
  return merged as unknown as Skill;
}

/** When the bundled entry was read upstream: its source's scan, else the catalog date. */
function getBundledSnapshotTime(
  bundledSource: Source | undefined,
  bundledIndex: SkillIndex,
): number {
  return Date.parse(bundledSource?.lastIndexedAt || bundledIndex.lastUpdated);
}

/**
 * 2つのスキルインデックスをマージ
 * バンドル版の新しいソースをローカル版に追加
 * 既存スキルの多言語説明も更新
 */
export function mergeSkillIndexes(
  localIndex: SkillIndex,
  bundledIndex: SkillIndex,
): SkillIndex {
  const bundledCategories = getIndexCategories(bundledIndex);
  const localCategories = getIndexCategories(localIndex);
  const bundledSourcesById = new Map(
    getIndexSources(bundledIndex).map((source) => [source.id, source]),
  );
  const bundledCategoriesById = new Map(
    bundledCategories.map((category) => [category.id, category]),
  );
  const bundledBundlesByKey = new Map(
    getIndexBundles(bundledIndex).map((bundle) => [
      createBundleKey(bundle),
      bundle,
    ]),
  );
  const bundledSkillsByKey = new Map(
    getIndexResources(bundledIndex).map((skill) => [
      createSkillKey(skill),
      skill,
    ]),
  );

  // 退役した preset source のうち、後継 source が同梱カタログに存在するものだけを
  // 統合対象にする。ユーザー追加 source は id が衝突しても対象にしない。
  const consolidatableSourceIds = new Set(
    getIndexSources(localIndex)
      .filter((source) => {
        const canonicalId = RETIRED_SOURCE_ALIASES[source.id];
        return (
          canonicalId !== undefined &&
          source.type !== "user-added" &&
          !bundledSourcesById.has(source.id) &&
          bundledSourcesById.has(canonicalId)
        );
      })
      .map((source) => source.id),
  );

  // 後継側に同じリソースが揃っているものだけ落とす。旧 source にしか無い配信物は、
  // 後継 repository に同じ path がある保証が無いので残す。
  const canonicalResourceKeys = new Set(
    [...getIndexResources(localIndex), ...getIndexResources(bundledIndex)].map(
      (resource) => createSkillKey(resource),
    ),
  );
  const retainedLocalSkills = getIndexResources(localIndex).filter((skill) => {
    if (!consolidatableSourceIds.has(skill.source)) {
      return true;
    }
    return !canonicalResourceKeys.has(
      createSkillKey({
        ...skill,
        source: RETIRED_SOURCE_ALIASES[skill.source],
      }),
    );
  });

  const retainedSkillSourceIds = new Set(
    retainedLocalSkills.map((resource) => resource.source),
  );
  const retainedLocalBundles = getIndexBundles(localIndex).filter(
    (bundle) =>
      !consolidatableSourceIds.has(bundle.source) ||
      retainedSkillSourceIds.has(bundle.source),
  );

  // ローカルのソース ID セット
  const localSourceIds = new Set(getIndexSources(localIndex).map((s) => s.id));
  const localBundleSourceIds = new Set(
    retainedLocalBundles.map((bundle) => bundle.source),
  );
  const localCategoryIds = new Set(localCategories.map((c) => c.id));
  const localBundleKeys = new Set(
    retainedLocalBundles.map((bundle) => createBundleKey(bundle)),
  );

  // A complete scan newer than the bundled snapshot saw all of the source, so an
  // entry only the catalog lists was removed upstream.
  const scannedPastCatalog = new Set(
    getIndexSources(localIndex)
      .filter(
        (source) =>
          Date.parse(source.completeScanAt ?? "") >
          getBundledSnapshotTime(
            bundledSourcesById.get(source.id),
            bundledIndex,
          ),
      )
      .map((source) => source.id),
  );

  // バンドル版の新しいソースを追加
  const newSources = getIndexSources(bundledIndex).filter(
    (s) => !localSourceIds.has(s.id),
  );
  const newCategories = bundledCategories.filter(
    (category) => !localCategoryIds.has(category.id),
  );
  // Bundles are curated in the catalog, so one stays while any member survives.
  const hasMember = (bundle: Bundle) =>
    retainedLocalSkills.some(
      (skill) =>
        skill.source === bundle.source && bundle.skills?.includes(skill.name),
    );
  const newBundles = getIndexBundles(bundledIndex).filter(
    (bundle) =>
      !localBundleKeys.has(createBundleKey(bundle)) &&
      (!scannedPastCatalog.has(bundle.source) || hasMember(bundle)),
  );

  // 既存ソースをバンドル版で補完・更新
  // 退役した preset source は bundled index から消えても cached index に残り続け、
  // 中身ゼロのエントリとして表示され続けるため、痕跡が無いものだけ取り除く。
  const updatedSources = getIndexSources(localIndex)
    .filter((localSource) => {
      if (
        bundledSourcesById.has(localSource.id) ||
        localSource.type === "user-added"
      ) {
        return true;
      }
      return (
        retainedSkillSourceIds.has(localSource.id) ||
        localBundleSourceIds.has(localSource.id)
      );
    })
    .map((localSource) => {
      const bundledSource = bundledSourcesById.get(localSource.id);
      if (bundledSource) {
        return {
          ...localSource,
          ...bundledSource,
          description_ja:
            bundledSource.description_ja || localSource.description_ja,
          // Repository facts are resolved by a scan; a bundled preset ships
          // curation only and must not overwrite what the runtime verified.
          // Once an identity is recorded the runtime owns the URL so a followed
          // rename is not reverted; repointing a preset uses a new source id.
          repoId: localSource.repoId ?? bundledSource.repoId,
          lastIndexedAt:
            localSource.lastIndexedAt ?? bundledSource.lastIndexedAt,
          // The writer stays with the time it stamped.
          lastIndexedBy:
            localSource.lastIndexedAt !== undefined
              ? localSource.lastIndexedBy
              : bundledSource.lastIndexedBy,
          url:
            localSource.repoId === undefined
              ? bundledSource.url
              : localSource.url,
        };
      }
      return localSource;
    });

  // 既存カテゴリをバンドル版で補完・更新
  const updatedCategories = localCategories.map((localCategory) => {
    const bundledCategory = bundledCategoriesById.get(localCategory.id);
    if (bundledCategory) {
      return {
        ...localCategory,
        ...bundledCategory,
        name_ja: bundledCategory.name_ja || localCategory.name_ja,
        description_ja:
          bundledCategory.description_ja || localCategory.description_ja,
      };
    }
    return localCategory;
  });

  // バンドル版の新しいスキルを追加
  // 既存ソースでも新スキルが追加されるため、source+name で欠分を補完する
  const localSkillKeys = new Set(
    retainedLocalSkills.map((skill) => createSkillKey(skill)),
  );
  const newSkills = getIndexResources(bundledIndex).filter(
    (skill) =>
      !localSkillKeys.has(createSkillKey(skill)) &&
      !scannedPastCatalog.has(skill.source),
  );

  // 既存スキルをバンドル版で補完・更新
  const updatedSkills = retainedLocalSkills.map((localSkill) => {
    const bundledSkill = bundledSkillsByKey.get(createSkillKey(localSkill));
    if (bundledSkill) {
      const merged = {
        ...localSkill,
        ...bundledSkill,
        description_ja:
          bundledSkill.description_ja || localSkill.description_ja,
        requires:
          bundledSkill.requires && bundledSkill.requires.length > 0
            ? bundledSkill.requires
            : localSkill.requires,
        categories:
          bundledSkill.categories.length > 0
            ? bundledSkill.categories
            : localSkill.categories,
        standalone: bundledSkill.standalone ?? localSkill.standalone,
        bundle: bundledSkill.bundle || localSkill.bundle,
        license: bundledSkill.license || localSkill.license,
        author: bundledSkill.author || localSkill.author,
        version: bundledSkill.version || localSkill.version,
        invocation: bundledSkill.invocation ?? localSkill.invocation,
        argumentHint: bundledSkill.argumentHint ?? localSkill.argumentHint,
        context: bundledSkill.context ?? localSkill.context,
        pluginRoot: bundledSkill.pluginRoot || localSkill.pluginRoot,
        pluginManifestPath:
          bundledSkill.pluginManifestPath || localSkill.pluginManifestPath,
        pluginManifestKind:
          bundledSkill.pluginManifestKind || localSkill.pluginManifestKind,
      };
      // A scan newer than the bundled snapshot is closer to upstream than it.
      if (
        Date.parse(localSkill.scannedAt ?? "") >
        getBundledSnapshotTime(
          bundledSourcesById.get(localSkill.source),
          bundledIndex,
        )
      ) {
        return preferScanFields(merged, localSkill);
      }
      // The catalog won, so the stamp no longer describes these fields.
      delete merged.scannedAt;
      return merged;
    }
    return localSkill;
  });

  // 既存バンドルをバンドル版で補完・更新
  const updatedBundles = retainedLocalBundles.map((localBundle) => {
    const bundledBundle = bundledBundlesByKey.get(createBundleKey(localBundle));
    if (bundledBundle) {
      return {
        ...localBundle,
        ...bundledBundle,
        description_ja:
          bundledBundle.description_ja || localBundle.description_ja,
      };
    }
    return localBundle;
  });

  const mergedBundles = [...updatedBundles, ...newBundles];
  // Consolidation can legitimately empty the list, so an empty result is only
  // "nothing to say" when no local bundle was dropped.
  const droppedLocalBundles =
    retainedLocalBundles.length < getIndexBundles(localIndex).length;

  return applyRetiredSources(
    {
      ...localIndex,
      version: bundledIndex.version,
      lastUpdated: bundledIndex.lastUpdated,
      retiredSources: bundledIndex.retiredSources,
      redirects: bundledIndex.redirects,
      sources: [...updatedSources, ...newSources],
      categories: [...updatedCategories, ...newCategories],
      skills: [...updatedSkills, ...newSkills],
      bundles:
        mergedBundles.length > 0 || droppedLocalBundles
          ? mergedBundles
          : localIndex.bundles,
    },
    bundledIndex.retiredSources,
  );
}

function areStringArraysEqual(left?: string[], right?: string[]): boolean {
  const leftValues = left || [];
  const rightValues = right || [];

  if (leftValues.length !== rightValues.length) {
    return false;
  }

  return leftValues.every((value, index) => value === rightValues[index]);
}

function shouldPersistMergedIndex(
  localIndex: SkillIndex,
  mergedIndex: SkillIndex,
): boolean {
  if (
    localIndex.version !== mergedIndex.version ||
    localIndex.lastUpdated !== mergedIndex.lastUpdated
  ) {
    return true;
  }

  if (localIndex.sources.length !== mergedIndex.sources.length) {
    return true;
  }

  for (let index = 0; index < localIndex.sources.length; index += 1) {
    const localSource = localIndex.sources[index];
    const mergedSource = mergedIndex.sources[index];
    if (
      localSource.id !== mergedSource.id ||
      localSource.name !== mergedSource.name ||
      localSource.url !== mergedSource.url ||
      localSource.type !== mergedSource.type ||
      localSource.repoId !== mergedSource.repoId ||
      localSource.scanner !== mergedSource.scanner ||
      localSource.branch !== mergedSource.branch ||
      localSource.lastIndexedAt !== mergedSource.lastIndexedAt ||
      localSource.lastIndexedBy !== mergedSource.lastIndexedBy ||
      localSource.completeScanAt !== mergedSource.completeScanAt ||
      localSource.description !== mergedSource.description ||
      localSource.description_ja !== mergedSource.description_ja ||
      !areStringArraysEqual(
        localSource.includePaths,
        mergedSource.includePaths,
      ) ||
      !areStringArraysEqual(localSource.excludePaths, mergedSource.excludePaths)
    ) {
      return true;
    }
  }

  const localCategories = getIndexCategories(localIndex);
  const mergedCategories = getIndexCategories(mergedIndex);
  if (localCategories.length !== mergedCategories.length) {
    return true;
  }

  for (let index = 0; index < localCategories.length; index += 1) {
    const localCategory = localCategories[index];
    const mergedCategory = mergedCategories[index];
    if (
      localCategory.id !== mergedCategory.id ||
      localCategory.name !== mergedCategory.name ||
      localCategory.name_ja !== mergedCategory.name_ja ||
      localCategory.description !== mergedCategory.description ||
      localCategory.description_ja !== mergedCategory.description_ja
    ) {
      return true;
    }
  }

  const localBundles = localIndex.bundles || [];
  const mergedBundles = mergedIndex.bundles || [];
  if (localBundles.length !== mergedBundles.length) {
    return true;
  }

  for (let index = 0; index < localBundles.length; index += 1) {
    const localBundle = localBundles[index];
    const mergedBundle = mergedBundles[index];
    if (
      localBundle.id !== mergedBundle.id ||
      localBundle.name !== mergedBundle.name ||
      localBundle.source !== mergedBundle.source ||
      localBundle.description !== mergedBundle.description ||
      localBundle.description_ja !== mergedBundle.description_ja ||
      localBundle.coreSkill !== mergedBundle.coreSkill ||
      localBundle.pluginId !== mergedBundle.pluginId ||
      localBundle.mode !== mergedBundle.mode ||
      localBundle.safetyBoundary !== mergedBundle.safetyBoundary ||
      localBundle.syncWithSource !== mergedBundle.syncWithSource ||
      !areStringArraysEqual(
        localBundle.syncResourceKinds,
        mergedBundle.syncResourceKinds,
      ) ||
      !areStringArraysEqual(localBundle.skills, mergedBundle.skills) ||
      !areStringArraysEqual(localBundle.installOrder, mergedBundle.installOrder)
    ) {
      return true;
    }
  }

  if (localIndex.skills.length !== mergedIndex.skills.length) {
    return true;
  }

  for (let index = 0; index < localIndex.skills.length; index += 1) {
    const localSkill = localIndex.skills[index];
    const mergedSkill = mergedIndex.skills[index];
    if (
      localSkill.name !== mergedSkill.name ||
      getResourceKind(localSkill) !== getResourceKind(mergedSkill) ||
      localSkill.source !== mergedSkill.source ||
      localSkill.path !== mergedSkill.path ||
      localSkill.description !== mergedSkill.description ||
      localSkill.description_ja !== mergedSkill.description_ja ||
      localSkill.url !== mergedSkill.url ||
      localSkill.rawUrl !== mergedSkill.rawUrl ||
      localSkill.stars !== mergedSkill.stars ||
      localSkill.owner !== mergedSkill.owner ||
      localSkill.isOrg !== mergedSkill.isOrg ||
      localSkill.standalone !== mergedSkill.standalone ||
      localSkill.bundle !== mergedSkill.bundle ||
      localSkill.license !== mergedSkill.license ||
      localSkill.author !== mergedSkill.author ||
      localSkill.version !== mergedSkill.version ||
      localSkill.invocation !== mergedSkill.invocation ||
      localSkill.argumentHint !== mergedSkill.argumentHint ||
      localSkill.context !== mergedSkill.context ||
      localSkill.pluginRoot !== mergedSkill.pluginRoot ||
      localSkill.pluginManifestPath !== mergedSkill.pluginManifestPath ||
      localSkill.pluginManifestKind !== mergedSkill.pluginManifestKind ||
      !areStringArraysEqual(localSkill.categories, mergedSkill.categories) ||
      !areStringArraysEqual(localSkill.requires, mergedSkill.requires)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * スキルインデックスを保存する
 */
export async function saveSkillIndex(
  context: vscode.ExtensionContext,
  index: SkillIndex,
  changes?: {
    removedSourceIds?: readonly string[];
    addedSourceIds?: readonly string[];
    /** Set by a load write-back; nothing is written if the file changed. */
    expected?: Uint8Array | null;
  },
): Promise<void> {
  const runtimeIndex = normalizeSkillIndex(index, true);
  const { expected, ...sourceChanges } = changes ?? {};
  if (!(await persistLocalSkillIndex(context, index, expected))) {
    return;
  }
  await syncSharedStoresFromSkillIndex(context, runtimeIndex, {
    ...sourceChanges,
    presetSourceIds: bundledSourceIds,
  });
}

export const DEFAULT_BRANCH_NEGATIVE_CACHE_TTL_MS = 30_000;

interface BranchCacheEntry {
  branch: string;
  expiresAt?: number;
}

// 確認済みブランチは保持し、推測フォールバックだけ短時間で失効させる。
const branchCache = new Map<string, BranchCacheEntry>();

function getCachedBranch(repoUrl: string, now: number): string | undefined {
  const cached = branchCache.get(repoUrl);
  if (!cached) {
    return undefined;
  }
  if (cached.expiresAt !== undefined && cached.expiresAt <= now) {
    branchCache.delete(repoUrl);
    return undefined;
  }
  return cached.branch;
}

function throwOnBranchRateLimit(error: unknown, enabled: boolean): void {
  if (
    enabled &&
    error &&
    typeof error === "object" &&
    "kind" in error &&
    error.kind === "rate-limit"
  ) {
    throw error;
  }
}

/** URL が存在するか HEAD リクエストで確認 */
async function checkUrlExists(
  url: string,
  token?: string,
  authenticatedUrl?: string,
  stopOnRateLimit = false,
  signal?: AbortSignal,
): Promise<boolean> {
  try {
    const response = await fetchGitHubWithOptionalAuthRetry(url, {
      accept: "*/*",
      token,
      method: "HEAD",
      authenticatedUrl,
      stopOnRateLimit,
      signal,
    });
    return response.ok;
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    throwOnBranchRateLimit(error, stopOnRateLimit);
    return false;
  }
}

export function normalizeGitHubRepoUrl(url: string): string {
  const trimmed = url
    .trim()
    .replace(/\.git$/i, "")
    .replace(/\/$/, "");
  const match = trimmed.match(
    /^(https:\/\/github\.com\/[^/]+\/[^/]+)(?:\/(?:tree|blob)\/.*)?$/i,
  );
  return match ? match[1] : trimmed;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function rewriteStoredGitHubUrl(
  skill: Pick<Skill, "url">,
  sourceUrl: string,
  branch: string,
): string | undefined {
  if (!skill.url) {
    return undefined;
  }

  const repoUrl = normalizeGitHubRepoUrl(sourceUrl);
  const pattern = new RegExp(
    `^${escapeRegExp(repoUrl)}/(blob|tree)/[^/]+(?<suffix>/.*)?$`,
  );
  const match = skill.url.match(pattern);
  if (!match) {
    return undefined;
  }

  const suffix = match.groups?.suffix || "";
  return `${repoUrl}/${match[1]}/${encodeGitRefForPath(branch)}${suffix}`;
}

function getRawUrlFromSkillUrl(
  skill: Pick<Skill, "url" | "rawUrl">,
): string | undefined {
  if (skill.rawUrl) {
    return skill.rawUrl;
  }
  if (!skill.url) {
    return undefined;
  }

  const match = skill.url.match(
    /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/,
  );
  if (!match) {
    return undefined;
  }

  const [, owner, repo, branch, path] = match;
  return `https://raw.githubusercontent.com/${owner}/${repo}/${encodeGitRefForPath(branch)}/${path}`;
}

/**
 * GitHub リポジトリのデフォルトブランチを取得する
 * 1. キャッシュがあればそれを返す
 * 2. skill-index.json に設定があればそれを使用
 * 3. main/master を HEAD リクエストで確認
 * 4. どちらもダメなら GitHub API で取得
 */
export async function getDefaultBranch(
  repoUrl: string,
  token?: string,
  testPath?: string, // 存在確認用のパス（例: "skills/xxx/SKILL.md"）
  now: () => number = Date.now,
  stopOnRateLimit = false,
  signal?: AbortSignal,
): Promise<string> {
  signal?.throwIfAborted();
  // キャッシュチェック
  const cachedBranch = getCachedBranch(repoUrl, now());
  if (cachedBranch) {
    return cachedBranch;
  }

  const match = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/);
  if (!match) {
    return "main"; // フォールバック
  }

  const [, owner, repo] = match;

  const readWithGit = async (failure: unknown): Promise<string | undefined> => {
    const branch = await getPublicRepoFallback(failure)?.readDefaultBranch(
      owner,
      repo,
      signal,
    );
    signal?.throwIfAborted();
    if (branch) {
      branchCache.set(repoUrl, { branch });
    }
    return branch;
  };
  let probed: string | undefined;
  const probeBranch = async (
    rawUrl: string,
    authenticatedUrl: string,
  ): Promise<boolean> => {
    try {
      return await checkUrlExists(rawUrl, token, authenticatedUrl, stopOnRateLimit, signal);
    } catch (error) {
      probed = signal?.aborted ? undefined : await readWithGit(error);
      if (!probed) {
        throw error;
      }
      return false;
    }
  };

  // HEAD リクエストで main/master を確認
  const branches = ["main", "master"];
  for (const branch of branches) {
    // testPath があればそれを使用、なければ README を確認
    const testFile = testPath || "README.md";
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${encodeGitHubPathForUrl(testFile)}`;
    const authenticatedUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${encodeGitHubPathForUrl(testFile)}?ref=${encodeURIComponent(branch)}`;

    if (await probeBranch(rawUrl, authenticatedUrl)) {
      signal?.throwIfAborted();
      branchCache.set(repoUrl, { branch });
      return branch;
    }
    if (probed) {
      return probed;
    }
  }

  // HEAD リクエストで判定できない場合は GitHub API で取得
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}`;
  let failure: unknown;
  try {
    const response = await fetchGitHubWithOptionalAuthRetry(apiUrl, {
      accept: "application/vnd.github.v3+json",
      token,
      stopOnRateLimit,
      signal,
    });
    if (response.ok) {
      const data = (await response.json()) as { default_branch?: string };
      const branch = data.default_branch?.trim();
      if (branch) {
        branchCache.set(repoUrl, { branch });
        return branch;
      }
    } else if (response.status === 403 || response.status === 429) {
      failure = createGitHubResponseError(
        response,
        await response.clone().text().catch(() => ""),
        "Default branch",
      );
    }
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    failure = error;
  }
  const gitBranch = await readWithGit(failure);
  if (gitBranch) {
    return gitBranch;
  }
  // API エラー時はフォールバック
  throwOnBranchRateLimit(failure, stopOnRateLimit);

  // フォールバック
  signal?.throwIfAborted();
  branchCache.set(repoUrl, {
    branch: "main",
    expiresAt: now() + DEFAULT_BRANCH_NEGATIVE_CACHE_TTL_MS,
  });
  return "main";
}

/**
 * ソースのブランチを取得（キャッシュ or HEAD確認 or API）
 */
export async function getSourceBranch(
  source: Source,
  token?: string,
  skillPath?: string, // 存在確認用のスキルパス
  stopOnRateLimit = false,
  signal?: AbortSignal,
): Promise<string> {
  signal?.throwIfAborted();
  // skill-index.json に明示的に設定されていればそれを使用
  if (source.branch) {
    return source.branch;
  }
  // HEAD リクエストまたは API で動的取得
  // 実ファイルならそのまま使用し、directory 型の skill だけ /SKILL.md を追加
  let testPath: string | undefined;
  if (skillPath) {
    testPath = getResourceContentPath({ path: skillPath });
  }
  return await getDefaultBranch(
    source.url,
    token,
    testPath,
    Date.now,
    stopOnRateLimit,
    signal,
  );
}

export function isResourceFilePath(resourcePath: string): boolean {
  const fileName = resourcePath.replace(/\\/g, "/").split("/").pop() || "";
  return /\.(?:agent\.md|instructions\.md|prompt\.md|md|mdx|mdc|json|ya?ml|toml|txt)$/i.test(
    fileName,
  );
}

export function getResourceContentPath(
  resource: Pick<Skill, "path" | "kind" | "pluginManifestPath">,
  defaultFileName: string = "SKILL.md",
): string {
  if (getResourceKind(resource) === "plugin" && resource.pluginManifestPath) {
    return resource.pluginManifestPath;
  }
  if (isResourceFilePath(resource.path)) {
    return resource.path;
  }
  return `${resource.path.replace(/\/+$/, "")}/${defaultFileName}`;
}

export function buildGitHubResourceUrl(
  repoUrl: string,
  branch: string,
  resource: Pick<Skill, "path" | "kind" | "pluginRoot">,
): string {
  const baseUrl = normalizeGitHubRepoUrl(repoUrl);
  const ref = encodeGitRefForPath(branch);
  if (getResourceKind(resource) === "plugin") {
    const pluginPath = resource.pluginRoot || resource.path;
    return pluginPath === "."
      ? `${baseUrl}/tree/${ref}`
      : `${baseUrl}/tree/${ref}/${encodeGitHubPathForUrl(pluginPath)}`;
  }
  const route = isResourceFilePath(resource.path) ? "blob" : "tree";
  return `${baseUrl}/${route}/${ref}/${encodeGitHubPathForUrl(resource.path)}`;
}

export function buildGitHubRawUrl(
  repoUrl: string,
  branch: string,
  resource: Pick<Skill, "path" | "kind" | "pluginManifestPath">,
  fileName: string = "SKILL.md",
): string | undefined {
  const match = normalizeGitHubRepoUrl(repoUrl).match(
    /github\.com\/([^/]+)\/([^/]+)/,
  );
  if (!match) {
    return undefined;
  }

  const [, owner, repo] = match;
  const contentPath = getResourceContentPath(resource, fileName);
  return `https://raw.githubusercontent.com/${owner}/${repo}/${encodeGitRefForPath(branch)}/${encodeGitHubPathForUrl(contentPath)}`;
}

/**
 * ソース情報からスキルの GitHub URL を取得する（非同期版）
 */
export async function getSkillGitHubUrlAsync(
  skill: Skill,
  sources: Source[],
  token?: string,
): Promise<string | undefined> {
  const source = sources.find((s) => s.id === skill.source);
  if (!source) {
    return skill.url;
  }

  const branch = await getSourceBranch(source, token, skill.path);
  const storedUrl = rewriteStoredGitHubUrl(skill, source.url, branch);
  if (storedUrl) {
    return storedUrl;
  }
  return buildGitHubResourceUrl(source.url, branch, skill);
}

/**
 * ソース情報からスキルの GitHub URL を取得する（同期版 - フォールバック用）
 */
export function getSkillGitHubUrl(
  skill: Skill,
  sources: Source[],
): string | undefined {
  const source = sources.find((s) => s.id === skill.source);
  if (!source) {
    return skill.url;
  }

  const cachedBranch = getCachedBranch(source.url, Date.now());
  const branch = cachedBranch || source.branch;
  if (branch) {
    const storedUrl = rewriteStoredGitHubUrl(skill, source.url, branch);
    if (storedUrl) {
      return storedUrl;
    }
    return buildGitHubResourceUrl(source.url, branch, skill);
  }

  return skill.url || buildGitHubResourceUrl(source.url, "main", skill);
}

/**
 * スキルの raw ファイル URL を取得する（非同期版）
 */
export async function getSkillRawUrlAsync(
  skill: Skill,
  sources: Source[],
  fileName: string = "SKILL.md",
  token?: string,
): Promise<string | undefined> {
  const source = sources.find((s) => s.id === skill.source);
  if (!source) {
    return getRawUrlFromSkillUrl(skill);
  }

  const branch = await getSourceBranch(source, token, skill.path);
  return (
    buildGitHubRawUrl(source.url, branch, skill, fileName) ||
    getRawUrlFromSkillUrl(skill)
  );
}

/**
 * スキルの raw ファイル URL を取得する（同期版 - フォールバック用）
 */
export function getSkillRawUrl(
  skill: Skill,
  sources: Source[],
  fileName: string = "SKILL.md",
): string | undefined {
  const source = sources.find((s) => s.id === skill.source);
  if (!source) {
    return getRawUrlFromSkillUrl(skill);
  }

  const cachedBranch = getCachedBranch(source.url, Date.now());
  const branch = cachedBranch || source.branch;
  if (branch) {
    return (
      buildGitHubRawUrl(source.url, branch, skill, fileName) ||
      getRawUrlFromSkillUrl(skill)
    );
  }

  return (
    getRawUrlFromSkillUrl(skill) ||
    buildGitHubRawUrl(source.url, "main", skill, fileName)
  );
}
