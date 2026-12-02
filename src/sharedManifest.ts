import * as os from "os";
import * as path from "path";
import * as vscode from "vscode";
import { ResourceKind, Skill, Source } from "./skillIndex";

export type SourceEntry = Pick<
  Source,
  | "id"
  | "name"
  | "url"
  | "type"
  | "repoId"
  | "scanner"
  | "foreignScanner"
  | "branch"
  | "lastIndexedAt"
  | "lastIndexedBy"
  | "description"
  | "description_ja"
  | "includePaths"
  | "excludePaths"
>;

export type ResourceEntry = Skill;

export interface SharedSourcesManifest {
  schemaVersion: 1;
  sources: SourceEntry[];
  lastUpdated: string;
  updatedBy: string;
}

export interface ScanMeta {
  lastScannedAt: string;
  lastScannedBy: string;
  etag?: string;
  skillCount: number;
}

export interface SharedResourceIndex {
  schemaVersion: 1;
  lastFullScan: string;
  lastScannedBy: string;
  byKind: Record<ResourceKind, ResourceEntry[]>;
  translations: {
    ja: Record<string, string>;
  };
  scanMeta: Record<string, ScanMeta>;
}

export const SHARED_MANIFEST_SCHEMA_VERSION = 1;
export const SHARED_RESOURCE_INDEX_SCHEMA_VERSION = 1;
export const SHARED_AGENT_NINJA_DIR_WINDOWS = "agent-ninja";
export const SHARED_SOURCES_MANIFEST_FILE = "sources.json";
export const SHARED_RESOURCE_INDEX_FILE = "index.json";
export const SHARED_RESOURCE_INDEX_TEMP_FILE = "index.json.tmp";
export const SHARED_SOURCES_MANIFEST_TEMP_FILE = "sources.json.tmp";
export const SHARED_STORE_LOCK_FILE = "index.lock";
export const SHARED_RATE_LIMIT_RESUME_FILE = "rate-limit-resume.json";
/**
 * The shared directory is writable by any tool on the machine, so both files are
 * parsed as untrusted input and an oversized one is rejected before it is read.
 * The bundled catalog ships 24 sources and a few hundred resources, so these caps
 * sit far above any legitimate file. The sources cap matches the skill-only sibling
 * extension (v0.9.45): a reader stricter than the other writer would refuse a file
 * it is not allowed to repair, which stops sharing for good.
 */
export const SHARED_SOURCES_MANIFEST_MAX_BYTES = 2 * 1024 * 1024;
export const SHARED_RESOURCE_INDEX_MAX_BYTES = 32 * 1024 * 1024;
// Base for an exponential backoff, not a fixed wait: the lock can legitimately be
// held for as long as a multi-megabyte write takes.
export const SHARED_STORE_RETRY_DELAY_MS = 100;
export const SHARED_STORE_LOCK_RETRY_COUNT = 5;
export const SHARED_STORE_LOCK_STALE_MS = 60 * 1000;
// Reclaimed even while the owning process is alive, so a reused pid cannot wedge
// the store forever. Matched to the sibling extension so neither side starves.
export const SHARED_STORE_LOCK_HARD_STALE_MS = 10 * 60 * 1000;
export const SHARED_STORE_LOCK_HEARTBEAT_MS = 15 * 1000;
// Staging files left by a process killed between writing and cleaning up. The name
// pattern, the age and the deletion cap are a contract with the sibling extension:
// both sides sweep with the same rule so neither starves nor deletes a live file.
export const SHARED_STORE_STAGING_PATTERN =
  /^index\.lock\.(?:refresh-)?[0-9a-f-]{36}$/;
// Far above the 10 minute hard-stale window, so a live staging file is never touched.
export const SHARED_STORE_STAGING_MIN_AGE_MS = 24 * 60 * 60 * 1000;
export const SHARED_STORE_STAGING_MAX_DELETIONS = 20;
// Local choice, not part of the contract: bounds the work done while the lock is held.
export const SHARED_STORE_STAGING_MAX_INSPECTIONS = 500;
export const SCAN_DEDUP_WINDOW_MS = 5 * 60 * 1000;

export function getAgentNinjaSharedDirectoryPath(): string {
  if (process.platform === "win32") {
    const appData = process.env.APPDATA?.trim();
    if (appData) {
      return path.join(appData, SHARED_AGENT_NINJA_DIR_WINDOWS);
    }
  }
  return path.join(os.homedir(), ".agent-ninja");
}

export function getAgentNinjaSharedDirectoryUri(): vscode.Uri {
  return vscode.Uri.file(getAgentNinjaSharedDirectoryPath());
}

export function getSharedSourcesManifestUri(): vscode.Uri {
  return vscode.Uri.joinPath(
    getAgentNinjaSharedDirectoryUri(),
    SHARED_SOURCES_MANIFEST_FILE,
  );
}

export function getSharedResourceIndexUri(): vscode.Uri {
  return vscode.Uri.joinPath(
    getAgentNinjaSharedDirectoryUri(),
    SHARED_RESOURCE_INDEX_FILE,
  );
}

export function createEmptySharedResourceBuckets(): Record<
  ResourceKind,
  ResourceEntry[]
> {
  return {
    skill: [],
    agent: [],
    instruction: [],
    prompt: [],
    hook: [],
    mcp: [],
    plugin: [],
    "cursor-rule": [],
    reference: [],
  };
}

export function createEmptySharedSourcesManifest(
  updatedBy: string,
): SharedSourcesManifest {
  return {
    schemaVersion: SHARED_MANIFEST_SCHEMA_VERSION,
    sources: [],
    lastUpdated: new Date().toISOString(),
    updatedBy,
  };
}

export function createEmptySharedResourceIndex(
  updatedBy: string,
): SharedResourceIndex {
  return {
    schemaVersion: SHARED_RESOURCE_INDEX_SCHEMA_VERSION,
    lastFullScan: new Date(0).toISOString(),
    lastScannedBy: updatedBy,
    byKind: createEmptySharedResourceBuckets(),
    translations: { ja: {} },
    scanMeta: {},
  };
}

export function createTranslationKey(
  resource: Pick<Skill, "source" | "path">,
): string {
  return `${resource.source}:${resource.path}`;
}
