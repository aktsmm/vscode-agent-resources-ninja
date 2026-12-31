/**
 * Reads a public repository's tree with plain git when the GitHub API is unusable
 * (organization SSO rejected the credential, or rate limited). File content still
 * comes from raw.githubusercontent.com.
 *
 * The git process is hermetic: an empty home folder and no user or system config,
 * so there are no credential helpers, extra headers, netrc or `insteadOf` URL
 * rewrites. Only proxy and CA settings are carried over. Redirects are not
 * followed, so a renamed repository never silently turns into another one.
 */

import { spawn, type ChildProcess } from "child_process";
import { existsSync } from "fs";
import * as fs from "fs/promises";
import * as os from "os";
import * as path from "path";
import type { PublicRepoReader, PublicTreeSnapshot } from "./githubResponse";

export const GIT_COMMAND_TIMEOUT_MS = 30_000;
/** Git for Windows understands this; it cannot open Node's `\\.\nul`. */
const NO_FILE = "/dev/null";
const KILL_GRACE_MS = 5_000;
const MAX_PAGE_BYTES = 3 * 1024 * 1024;
const SNAPSHOT_TTL_MS = 60_000;
const MAX_CACHED_SNAPSHOTS = 50;
/** GitHub truncates a recursive tree here; the same limit is reported the same way. */
const MAX_TREE_ENTRIES = 100_000;
const MAX_OUTPUT_BYTES = 32 * 1024 * 1024;

const OWNER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
const REPO_PATTERN = /^(?!\.{1,2}$)[A-Za-z0-9_.][A-Za-z0-9_.-]{0,99}$/;
const SHA_PATTERN = /^[0-9a-f]{40}$/i;
/** Keys of `http.*` settings that only route or verify the connection. */
const CARRIED_HTTP_KEY =
  /^http\.(?:.*\.)?(proxy|proxyauthmethod|proxysslcainfo|sslbackend|sslcainfo|sslcapath|schannelcheckrevoke|schannelusesslcainfo)$/i;
const KEPT_GIT_ENV = new Set(["GIT_EXEC_PATH", "GIT_SSL_CAINFO", "GIT_SSL_CAPATH"]);

/** A branch, tag or commit id that cannot be read as an option or a refspec. */
export function isSafeGitRef(ref: string): boolean {
  return (
    ref.length > 0 &&
    ref.length <= 255 &&
    [...ref].every((char) => char.charCodeAt(0) > 32 && char !== "\u007f") &&
    !/^[-/.]|\/$|\.lock$|\.\.|@\{|[~^:?*[\\]/.test(ref)
  );
}

function repositoryUrl(owner: string, repo: string): string | undefined {
  return OWNER_PATTERN.test(owner) && REPO_PATTERN.test(repo)
    ? `https://github.com/${owner}/${repo}.git`
    : undefined;
}

export function buildGitEnvironment(
  base: NodeJS.ProcessEnv,
  home: string,
  carried: ReadonlyArray<readonly [string, string]> = [],
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(base)) {
    const upper = key.toUpperCase();
    if (!upper.startsWith("GIT_") || KEPT_GIT_ENV.has(upper)) {
      env[key] = value;
    }
    if (upper === "SSH_ASKPASS") {
      delete env[key];
    }
  }
  Object.assign(env, {
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: home,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: NO_FILE,
    GIT_TERMINAL_PROMPT: "0",
    GCM_INTERACTIVE: "never",
  });
  // Passed through the environment, so a proxy password is not on the command line.
  env.GIT_CONFIG_COUNT = String(carried.length);
  carried.forEach(([key, value], index) => {
    env[`GIT_CONFIG_KEY_${index}`] = key;
    env[`GIT_CONFIG_VALUE_${index}`] = value;
  });
  return env;
}

export function gitSafetyArguments(): string[] {
  return [
    "credential.helper=",
    "protocol.allow=never",
    "protocol.https.allow=always",
    "http.followRedirects=false",
    `core.hooksPath=${NO_FILE}`,
    "core.askPass=",
  ].flatMap((setting) => ["-c", setting]);
}

class GitUnavailableError extends Error {
  constructor(public readonly code: string) {
    super(`git failed: ${code}`);
  }
}

export interface GitReaderOptions {
  /** Read at each use, so a changed `git.path` applies without a restart. */
  gitPath?: string | (() => string | undefined);
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
  now?: () => number;
  log?: (message: string) => void;
  /** Where temporary repositories are created. */
  tempDirectory?: string;
  /** Replaced by tests. */
  spawn?: typeof spawn;
  /** Reads the public repository page; replaced by tests. */
  fetch?: typeof fetch;
  /** The repository id recorded for this name, which the page must still show. */
  expectedRepoId?: (
    owner: string,
    repo: string,
  ) => Promise<number | undefined> | number | undefined;
}

/**
 * git starts helpers (git-remote-https, and on Windows the real git behind
 * cmd\git.exe) that a plain kill would leave running.
 */
function killProcessTree(child: ChildProcess): void {
  if (!child.pid) {
    child.kill();
    return;
  }
  if (process.platform === "win32") {
    spawn(
      path.join(process.env.SystemRoot || "C:\\Windows", "System32", "taskkill.exe"),
      ["/PID", String(child.pid), "/T", "/F"],
      { windowsHide: true, stdio: "ignore" },
    ).on("error", () => child.kill());
    return;
  }
  try {
    process.kill(-child.pid, "SIGKILL");
  } catch {
    child.kill();
  }
}

/**
 * stderr is drained and dropped: it can name a proxy URL with its password.
 */
function runGit(
  gitPath: string,
  args: string[],
  options: {
    cwd: string;
    env: NodeJS.ProcessEnv;
    timeoutMs: number;
    signal: AbortSignal;
    spawn: typeof spawn;
  },
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (options.signal.aborted) {
      reject(new GitUnavailableError("cancelled"));
      return;
    }
    const child = options.spawn(gitPath, args, {
      cwd: options.cwd,
      env: options.env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      // Its own process group, so its helpers can be stopped with it.
      detached: process.platform !== "win32",
    });
    const chunks: Buffer[] = [];
    let size = 0;
    let failure: string | undefined;
    let grace: NodeJS.Timeout | undefined;
    const finish = () => {
      clearTimeout(timer);
      clearTimeout(grace);
      options.signal.removeEventListener("abort", onAbort);
    };
    const stop = (code: string) => {
      if (failure) {
        return;
      }
      failure = code;
      killProcessTree(child);
      // 'close' waits for every process holding the pipes; do not depend on it.
      grace = setTimeout(() => {
        child.stdout?.destroy?.();
        child.stderr?.destroy?.();
        finish();
        reject(new GitUnavailableError(code));
      }, KILL_GRACE_MS);
    };
    const timer = setTimeout(() => stop("timeout"), options.timeoutMs);
    const onAbort = () => stop("cancelled");
    options.signal.addEventListener("abort", onAbort, { once: true });
    child.stdout?.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_OUTPUT_BYTES) {
        stop("too-large");
        return;
      }
      chunks.push(chunk);
    });
    child.stderr?.resume();
    child.on("error", (error: NodeJS.ErrnoException) => {
      finish();
      reject(
        new GitUnavailableError(
          error.code === "ENOENT" ? "git-not-installed" : "spawn-failed",
        ),
      );
    });
    child.on("close", (code) => {
      finish();
      if (failure) {
        reject(new GitUnavailableError(failure));
      } else if (code !== 0) {
        reject(new GitUnavailableError(`exit-${code}`));
      } else {
        resolve(Buffer.concat(chunks).toString("utf8"));
      }
    });
  });
}

export function parseLsTree(
  output: string,
): PublicTreeSnapshot["entries"] | undefined {
  const entries: PublicTreeSnapshot["entries"] = [];
  for (const record of output.split("\0")) {
    if (!record) {
      continue;
    }
    const match = /^(\d{6}) (blob|tree|commit) ([0-9a-f]{40})\t([\s\S]+)$/.exec(
      record,
    );
    if (!match) {
      return undefined;
    }
    entries.push({
      mode: match[1],
      type: match[2] as "blob" | "tree" | "commit",
      sha: match[3],
      path: match[4],
    });
  }
  return entries;
}

/**
 * The first usable `git.path` entry, like VS Code. A missing absolute path (for
 * example one synced from another machine) is skipped so `git` on PATH is used.
 */
export function chooseGitPath(configured: unknown): string | undefined {
  return [configured].flat().find(
    (value): value is string =>
      typeof value === "string" &&
      !!value &&
      (!path.isAbsolute(value) || existsSync(value)),
  );
}

export function createGitSnapshotReader(
  options: GitReaderOptions = {},
): PublicRepoReader {
  const timeoutMs = options.timeoutMs ?? GIT_COMMAND_TIMEOUT_MS;
  const now = options.now ?? Date.now;
  const log = options.log ?? (() => undefined);
  const spawnGit = options.spawn ?? spawn;
  const cache = new Map<
    string,
    {
      at: number;
      promise: Promise<unknown>;
      controller: AbortController;
      waiting: number;
      settled: boolean;
    }
  >();

  async function withRepository<T>(
    owner: string,
    repo: string,
    signal: AbortSignal,
    work: (
      git: (...args: string[]) => Promise<string>,
      url: string,
    ) => Promise<T>,
  ): Promise<T> {
    const url = repositoryUrl(owner, repo);
    if (!url) {
      throw new GitUnavailableError("invalid-repository");
    }
    const gitPath =
      (typeof options.gitPath === "function"
        ? options.gitPath()
        : options.gitPath) || "git";
    const root = await fs.mkdtemp(
      path.join(options.tempDirectory ?? os.tmpdir(), "resource-ninja-git-"),
    );
    try {
      const home = path.join(root, "home");
      await fs.mkdir(home);
      const userEnv = options.env ?? process.env;
      // Read with the user's own config, then only the connection keys survive.
      const carried = await runGit(
        gitPath,
        ["config", "--null", "--get-regexp", "^http\\."],
        { cwd: home, env: userEnv, timeoutMs, signal, spawn: spawnGit },
      ).then(
        (output) =>
          output
            .split("\0")
            .filter(Boolean)
            .map((record) => {
              const separator = record.indexOf("\n");
              return [
                record.slice(0, separator),
                record.slice(separator + 1),
              ] as const;
            })
            .filter(([key]) => CARRIED_HTTP_KEY.test(key)),
        (error: unknown) => {
          // Exit 1 means there is nothing set.
          if (error instanceof GitUnavailableError && error.code === "exit-1") {
            return [];
          }
          throw error;
        },
      );
      const env = buildGitEnvironment(userEnv, home, carried);
      const repository = path.join(root, "repository.git");
      const git = (...args: string[]) =>
        runGit(gitPath, [...gitSafetyArguments(), ...args], {
          cwd: home,
          env,
          timeoutMs,
          signal,
          spawn: spawnGit,
        });
      await git("init", "--quiet", "--bare", repository);
      await git("-C", repository, "remote", "add", "origin", url);
      return await work(
        (...args: string[]) => git("-C", repository, ...args),
        url,
      );
    } finally {
      await fs
        .rm(root, { recursive: true, force: true, maxRetries: 5 })
        .catch(() => log("git fallback: a temporary folder could not be removed"));
    }
  }

  const fetchArguments = [
    "fetch",
    "--quiet",
    "--depth",
    "1",
    "--filter=blob:none",
    "--no-tags",
    "origin",
  ];

  /** Shared by concurrent callers; git is stopped once all of them cancelled. */
  function cached<T>(
    key: string,
    signal: AbortSignal | undefined,
    run: (signal: AbortSignal) => Promise<T>,
  ): Promise<T | undefined> {
    if (signal?.aborted) {
      return Promise.resolve(undefined);
    }
    let entry = cache.get(key);
    if (!entry || (entry.settled && now() - entry.at > SNAPSHOT_TTL_MS)) {
      if (cache.size >= MAX_CACHED_SNAPSHOTS) {
        cache.clear();
      }
      const controller = new AbortController();
      const created = {
        at: now(),
        controller,
        waiting: 0,
        settled: false,
        promise: Promise.resolve() as Promise<unknown>,
      };
      created.promise = run(controller.signal)
        .catch((error: unknown) => {
          const code =
            error instanceof GitUnavailableError ? error.code : "failed";
          log(`git fallback unavailable for ${key.split("@")[0]}: ${code}`);
          if (code === "cancelled") {
            cache.delete(key);
          }
          return undefined;
        })
        .finally(() => {
          created.settled = true;
          created.at = now();
        });
      cache.set(key, created);
      entry = created;
    }
    const current = entry;
    current.waiting += 1;
    return new Promise<T | undefined>((resolve) => {
      let done = false;
      const finish = (value: T | undefined) => {
        if (done) {
          return;
        }
        done = true;
        signal?.removeEventListener("abort", onAbort);
        current.waiting -= 1;
        resolve(value);
      };
      const onAbort = () => {
        finish(undefined);
        if (current.waiting === 0 && !current.settled) {
          cache.delete(key);
          current.controller.abort();
        }
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      void current.promise.then((value) => finish(value as T | undefined));
    });
  }

  /** The id the public page shows for this exact name. */
  async function readRepositoryId(
    owner: string,
    repo: string,
    signal: AbortSignal | undefined,
  ): Promise<number> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, timeoutMs);
    try {
      const response = await (options.fetch ?? fetch)(
        `https://github.com/${owner}/${repo}`,
        {
          headers: { "User-Agent": "Agent-Resources-Ninja", Accept: "text/html" },
          credentials: "omit",
          signal: controller.signal,
        },
      );
      const host = response.url ? new URL(response.url).host : "github.com";
      if (
        !response.ok ||
        host !== "github.com" ||
        Number(response.headers.get("content-length") ?? 0) > MAX_PAGE_BYTES
      ) {
        throw new GitUnavailableError("identity-unavailable");
      }
      const page = (await response.text()).slice(0, MAX_PAGE_BYTES);
      const meta = (name: string) =>
        new RegExp(
          `<meta name="octolytics-dimension-repository_${name}" content="([^"]+)"`,
        ).exec(page)?.[1];
      const id = Number(meta("id"));
      // A renamed repository redirects; its new name is not the one asked for.
      if (
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        meta("nwo")?.toLowerCase() !== `${owner}/${repo}`.toLowerCase()
      ) {
        throw new GitUnavailableError("identity-unavailable");
      }
      return id;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }

  /**
   * Git cannot name a repository id, so the public page does, every time. It is
   * not used when the page cannot be read or shows another id than recorded.
   */
  async function identify(
    owner: string,
    repo: string,
    signal: AbortSignal | undefined,
  ): Promise<number | undefined> {
    if (!repositoryUrl(owner, repo) || signal?.aborted) {
      return undefined;
    }
    try {
      const id = await readRepositoryId(owner, repo, signal);
      const expected = await options.expectedRepoId?.(owner, repo);
      if (expected !== undefined && expected !== id) {
        log(`git fallback: ${owner}/${repo} is now another repository; not used`);
        return undefined;
      }
      return id;
    } catch {
      log(`git fallback unavailable for ${owner}/${repo}: identity-unavailable`);
      return undefined;
    }
  }

  return {
    async readTree({ owner, repo, ref }, signal) {
      if (ref !== undefined && !isSafeGitRef(ref)) {
        return undefined;
      }
      const id = await identify(owner, repo, signal);
      if (id === undefined) {
        return undefined;
      }
      const key = `${owner}/${repo}@${ref ?? "HEAD"}`;
      const snapshot = await cached(key, signal, (abort) =>
        withRepository(owner, repo, abort, async (git, url) => {
          let branch = ref;
          if (!branch) {
            const head = await git("ls-remote", "--symref", url, "HEAD");
            branch = /^ref: refs\/heads\/(\S+)\tHEAD$/m.exec(head)?.[1];
            if (!branch || !isSafeGitRef(branch)) {
              throw new GitUnavailableError("no-default-branch");
            }
          }
          await git(...fetchArguments, branch);
          const [commitSha, rootSha] = (
            await git("rev-parse", "FETCH_HEAD^{commit}", "FETCH_HEAD^{tree}")
          )
            .trim()
            .split(/\s+/);
          if (!SHA_PATTERN.test(commitSha) || !SHA_PATTERN.test(rootSha)) {
            throw new GitUnavailableError("unexpected-output");
          }
          const entries = parseLsTree(
            await git("ls-tree", "-r", "-t", "-z", "--full-tree", commitSha),
          );
          if (!entries) {
            throw new GitUnavailableError("unexpected-output");
          }
          const truncated = entries.length > MAX_TREE_ENTRIES;
          return {
            commitSha,
            rootSha,
            branch,
            // Read again: a swap during the fetch changes the id.
            repoId: await readRepositoryId(owner, repo, abort),
            entries: truncated ? [] : entries,
            truncated,
          };
        }),
      );
      if (snapshot && snapshot.repoId !== id) {
        cache.delete(key);
        return undefined;
      }
      return snapshot;
    },

    async readDefaultBranch(owner, repo, signal) {
      if ((await identify(owner, repo, signal)) === undefined) {
        return undefined;
      }
      return cached(`${owner}/${repo}@symref`, signal, (abort) =>
        withRepository(owner, repo, abort, async (git, url) => {
          const head = await git("ls-remote", "--symref", url, "HEAD");
          const branch = /^ref: refs\/heads\/(\S+)\tHEAD$/m.exec(head)?.[1];
          return branch && isSafeGitRef(branch) ? branch : undefined;
        }),
      );
    },
  };
}
