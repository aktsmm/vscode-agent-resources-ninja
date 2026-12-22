/**
 * Applies upstream rename/removal knowledge to installed resources, using the
 * install metadata (`sourceRevision`, `installedAt`) and the index.
 */
import { parseSourceRevision } from "./resourceRevision";
import type { SkillIndex, Source } from "./skillIndex";
import {
  findDeclaredMove,
  followRedirects,
  parseBundledRedirects,
  resolveUpstreamStatus,
  type UpstreamLocation,
  type UpstreamLookupOptions,
  type UpstreamStatus,
} from "./upstreamMoves";

export interface InstalledUpstreamMeta {
  name: string;
  source?: string;
  remotePath?: string;
  installedAt?: unknown;
  sourceRevision?: unknown;
}

export interface InstalledUpstreamOptions extends UpstreamLookupOptions {
  resolveBranch(source: Source, remotePath: string): Promise<string>;
}

function normalizeRemotePath(value: string | undefined): string {
  return (value ?? "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
}

function parseGitHubRepository(
  url: string,
): { owner: string; repo: string } | undefined {
  const match = url.match(
    /^https:\/\/github\.com\/([^/]+)\/([^/#?]+?)(?:\.git)?(?:[/#?]|$)/i,
  );
  return match ? { owner: match[1], repo: match[2] } : undefined;
}

function installedAtText(meta: InstalledUpstreamMeta): string | undefined {
  return typeof meta.installedAt === "string" ? meta.installedAt : undefined;
}

function isRegisteredSource(index: SkillIndex, sourceId: string): boolean {
  return index.sources.some((source) => source.id === sourceId);
}

export async function locateInstalledResource(
  index: SkillIndex,
  meta: InstalledUpstreamMeta,
  options: InstalledUpstreamOptions,
): Promise<UpstreamLocation | undefined> {
  const path = normalizeRemotePath(meta.remotePath);
  if (!path) {
    return undefined;
  }
  const base = {
    path,
    sourceId: meta.source,
    installedAt: installedAtText(meta),
  };
  const baseline = parseSourceRevision(meta.sourceRevision);
  if (baseline) {
    return {
      ...base,
      owner: baseline.owner,
      repo: baseline.repo,
      ref: baseline.ref,
    };
  }
  const source = index.sources.find((entry) => entry.id === meta.source);
  const repository = source && parseGitHubRepository(source.url);
  if (!source || !repository) {
    return undefined;
  }
  try {
    const ref = source.branch || (await options.resolveBranch(source, path));
    return { ...base, ...repository, ref };
  } catch {
    return undefined;
  }
}

/** `unregistered`: the source is gone from the index, so updating cannot help. */
export async function getInstalledUpstreamStatus(
  index: SkillIndex,
  meta: InstalledUpstreamMeta,
  options: InstalledUpstreamOptions,
): Promise<UpstreamStatus | "unregistered"> {
  const unregistered =
    !!meta.source &&
    meta.source !== "unknown" &&
    meta.source !== "local" &&
    !isRegisteredSource(index, meta.source);
  const location = await locateInstalledResource(index, meta, options);
  const status: UpstreamStatus = location
    ? await resolveUpstreamStatus(
        location,
        parseBundledRedirects(index.redirects),
        options,
      )
    : { kind: "unknown" };
  if (
    unregistered &&
    status.kind !== "renamed" &&
    status.kind !== "removed"
  ) {
    return "unregistered";
  }
  return status;
}

/**
 * The reason an update or reinstall must not proceed without asking: the
 * installed path was renamed away or now holds another resource. Returns the
 * new name or path to show.
 */
export async function findReassignment(
  index: SkillIndex,
  meta: InstalledUpstreamMeta,
  currentName: string | undefined,
  options: InstalledUpstreamOptions,
): Promise<string | undefined> {
  const location = await locateInstalledResource(index, meta, options);
  const bundled = parseBundledRedirects(index.redirects);
  const moved = location
    ? await findDeclaredMove(location, bundled, options)
    : followRedirects(
        bundled.filter((entry) => entry.source === meta.source),
        normalizeRemotePath(meta.remotePath),
        installedAtText(meta),
      );
  if (moved) {
    return moved;
  }
  return currentName &&
    currentName.trim().toLowerCase() !== meta.name.trim().toLowerCase()
    ? currentName
    : undefined;
}
