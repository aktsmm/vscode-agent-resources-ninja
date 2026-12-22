/**
 * Tracks upstream renames and removals of installed resources.
 *
 * Priority: declared redirects (a repository's `skill-redirects.json` or the
 * bundled catalog), then git rename history, then "removed". Nothing here ever
 * switches an install; callers only propose or hold.
 */
import { fetchGitHubWithOptionalAuthRetry } from "./githubFetch";
import {
  encodeGitHubPathForUrl,
  encodeGitRefForPath,
  isSafeGitHubOwner,
  isSafeGitHubRepo,
  isSafeGitRef,
} from "./gitHubRefSafety";

export interface SkillRedirect {
  from: string;
  to: string;
  /** `YYYY-MM-DD`. Applies only to installs older than this date. */
  date: string;
  /** Source id; only used by entries in the bundled catalog. */
  source?: string;
}

export const SKILL_REDIRECTS_FILE = "skill-redirects.json";
const MAX_REDIRECT_FILE_BYTES = 256 * 1024;
const MAX_REDIRECT_ENTRIES = 1000;
const MAX_PATH_LENGTH = 512;
const MAX_HISTORY_PAGES = 3;

/** Redirect paths come from third parties, so only plain repository paths pass. */
export function normalizeRedirectPath(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > MAX_PATH_LENGTH) {
    return undefined;
  }
  const trimmed = value.replace(/\/+$/, "").replace(/\/SKILL\.md$/i, "");
  const hasControlCharacter = Array.from(trimmed).some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });
  if (
    !trimmed ||
    hasControlCharacter ||
    trimmed.includes("\\") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("~") ||
    /^[A-Za-z]:/.test(trimmed) ||
    trimmed
      .split("/")
      .some((segment) => !segment || segment === "." || segment === "..")
  ) {
    return undefined;
  }
  return trimmed;
}

function parseEntry(value: unknown): SkillRedirect | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const from = normalizeRedirectPath(raw.from);
  const to = normalizeRedirectPath(raw.to);
  if (
    !from ||
    !to ||
    from === to ||
    typeof raw.date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(raw.date) ||
    Number.isNaN(Date.parse(raw.date))
  ) {
    return undefined;
  }
  const source =
    typeof raw.source === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(raw.source)
      ? raw.source
      : undefined;
  return { from, to, date: raw.date, ...(source ? { source } : {}) };
}

function parseEntries(value: unknown): SkillRedirect[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .slice(0, MAX_REDIRECT_ENTRIES)
    .map(parseEntry)
    .filter((entry): entry is SkillRedirect => !!entry);
}

/** The repository's own `skill-redirects.json` (`{"version":1,"redirects":[...]}`). */
export function parseSkillRedirectsFile(value: unknown): SkillRedirect[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return [];
  }
  const raw = value as { version?: unknown; redirects?: unknown };
  return raw.version === 1 ? parseEntries(raw.redirects) : [];
}

/** The bundled catalog's `redirects`, where every entry names its source. */
export function parseBundledRedirects(value: unknown): SkillRedirect[] {
  return parseEntries(value).filter((entry) => !!entry.source);
}

function installedBefore(installedAt: unknown, date: string): boolean {
  const installedMs =
    typeof installedAt === "string" ? Date.parse(installedAt) : NaN;
  // An install with no recorded date predates the metadata, so it is older.
  return (
    Number.isNaN(installedMs) || installedMs < Date.parse(`${date}T00:00:00Z`)
  );
}

/**
 * Follows declared renames that happened after the install. Each further step
 * must be dated later than the previous one, so a same-day name swap
 * (a -> b while c -> a) is not chained into the wrong target.
 */
export function followRedirects(
  redirects: readonly SkillRedirect[],
  from: string,
  installedAt?: string,
): string | undefined {
  const start = normalizeRedirectPath(from);
  if (!start) {
    return undefined;
  }
  let current = start;
  let afterDate: string | undefined;
  for (let step = 0; step < 10; step += 1) {
    const next = redirects
      .filter(
        (entry) =>
          entry.from === current &&
          (afterDate === undefined
            ? installedBefore(installedAt, entry.date)
            : entry.date > afterDate),
      )
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    if (!next) {
      break;
    }
    current = next.to;
    afterDate = next.date;
  }
  return current === start ? undefined : current;
}

export interface UpstreamLocation {
  owner: string;
  repo: string;
  ref: string;
  path: string;
  sourceId?: string;
  installedAt?: string;
}

export type UpstreamStatus =
  | { kind: "available" }
  | {
      kind: "renamed";
      to: string;
      via: "declaration" | "history";
      /** The old path exists again, so it now holds something else. */
      pathReused: boolean;
      commitUrl?: string;
    }
  | { kind: "removed"; commitUrl?: string }
  | { kind: "unknown" };

export interface UpstreamLookupOptions {
  token?: string;
  request?: typeof fetchGitHubWithOptionalAuthRetry;
  /** Shares redirect files across one batch of lookups. */
  redirectCache?: Map<string, Promise<SkillRedirect[]>>;
}

function isSafeLocation(location: UpstreamLocation): boolean {
  return (
    isSafeGitHubOwner(location.owner) &&
    isSafeGitHubRepo(location.repo) &&
    isSafeGitRef(location.ref) &&
    !!normalizeRedirectPath(location.path)
  );
}

async function send(
  url: string,
  accept: string,
  options: UpstreamLookupOptions,
): Promise<Response> {
  const request = options.request ?? fetchGitHubWithOptionalAuthRetry;
  return request(url, { accept, token: options.token });
}

async function readJson(
  url: string,
  options: UpstreamLookupOptions,
): Promise<unknown> {
  const response = await send(url, "application/vnd.github.v3+json", options);
  if (!response.ok) {
    throw new Error(`GitHub request failed: ${response.status}`);
  }
  return response.json();
}

async function fetchRepositoryRedirects(
  location: UpstreamLocation,
  options: UpstreamLookupOptions,
): Promise<SkillRedirect[]> {
  const url = `https://raw.githubusercontent.com/${location.owner}/${location.repo}/${encodeGitRefForPath(location.ref)}/${encodeGitHubPathForUrl(SKILL_REDIRECTS_FILE)}`;
  try {
    const response = await send(url, "application/json", options);
    if (!response.ok) {
      return [];
    }
    const text = await response.text();
    if (text.length > MAX_REDIRECT_FILE_BYTES) {
      return [];
    }
    return parseSkillRedirectsFile(JSON.parse(text));
  } catch {
    return [];
  }
}

/** Repository redirects first, then the bundled entries of this source. */
export async function findDeclaredMove(
  location: UpstreamLocation,
  bundledRedirects: readonly SkillRedirect[],
  options: UpstreamLookupOptions = {},
): Promise<string | undefined> {
  const bundled = bundledRedirects.filter(
    (entry) => !!location.sourceId && entry.source === location.sourceId,
  );
  let declared: SkillRedirect[] = [];
  if (isSafeLocation(location)) {
    const key = `${location.owner}/${location.repo}@${location.ref}`;
    let pending = options.redirectCache?.get(key);
    if (!pending) {
      pending = fetchRepositoryRedirects(location, options);
      options.redirectCache?.set(key, pending);
    }
    declared = await pending;
  }
  return followRedirects(
    [...declared, ...bundled],
    location.path,
    location.installedAt,
  );
}

async function findHistory(
  location: UpstreamLocation,
  path: string,
  options: UpstreamLookupOptions,
): Promise<{ to?: string; commitUrl?: string }> {
  const base = `https://api.github.com/repos/${location.owner}/${location.repo}`;
  const commits = await readJson(
    `${base}/commits?sha=${encodeURIComponent(location.ref)}&path=${encodeURIComponent(path)}&per_page=1`,
    options,
  );
  const sha = Array.isArray(commits)
    ? (commits[0] as { sha?: unknown } | undefined)?.sha
    : undefined;
  if (typeof sha !== "string" || !/^[0-9a-f]{40}$/i.test(sha)) {
    return {};
  }
  const commitUrl = `https://github.com/${location.owner}/${location.repo}/commit/${sha}`;
  const marker = /\.(md|json|mdc|toml)$/i.test(path) ? path : `${path}/SKILL.md`;
  for (let page = 1; page <= MAX_HISTORY_PAGES; page += 1) {
    const commit = (await readJson(
      `${base}/commits/${sha}?page=${page}`,
      options,
    )) as { files?: Array<Record<string, unknown>> };
    const files = Array.isArray(commit?.files) ? commit.files : [];
    const hit = files.find(
      (file) => file.status === "renamed" && file.previous_filename === marker,
    );
    if (hit) {
      return { to: normalizeRedirectPath(hit.filename), commitUrl };
    }
    if (files.length < 300) {
      break;
    }
  }
  return { commitUrl };
}

export async function resolveUpstreamStatus(
  location: UpstreamLocation,
  bundledRedirects: readonly SkillRedirect[],
  options: UpstreamLookupOptions = {},
): Promise<UpstreamStatus> {
  const path = normalizeRedirectPath(location.path);
  if (!path || !isSafeLocation(location)) {
    return { kind: "unknown" };
  }
  try {
    const declared = await findDeclaredMove(
      location,
      bundledRedirects,
      options,
    );
    const response = await send(
      `https://api.github.com/repos/${location.owner}/${location.repo}/contents/${encodeGitHubPathForUrl(path)}?ref=${encodeURIComponent(location.ref)}`,
      "application/vnd.github.v3+json",
      options,
    );
    if (!response.ok && response.status !== 404) {
      return { kind: "unknown" };
    }
    const exists = response.ok;
    if (declared) {
      return {
        kind: "renamed",
        to: declared,
        via: "declaration",
        pathReused: exists,
      };
    }
    if (exists) {
      return { kind: "available" };
    }
    const history = await findHistory(location, path, options);
    return history.to
      ? {
          kind: "renamed",
          to: history.to,
          via: "history",
          pathReused: false,
          commitUrl: history.commitUrl,
        }
      : { kind: "removed", commitUrl: history.commitUrl };
  } catch {
    return { kind: "unknown" };
  }
}
