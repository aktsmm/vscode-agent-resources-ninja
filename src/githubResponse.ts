export type GitHubFailureKind =
  | "rate-limit"
  | "server-error"
  | "transport"
  | "sso-required"
  | "classic-pat-forbidden"
  | "auth-required"
  | "not-found"
  | "other";

export interface GitHubRateLimitHeaders {
  remaining?: string;
  limit?: string;
  reset?: string;
}

export interface GitHubResponseErrorDetails {
  /** The failure that started the credential walk, when the surfaced one hides it. */
  rootCauseKind?: GitHubFailureKind;
  /** Owner whose SSO or token policy refused the credential. */
  rootCauseOwner?: string;
  ssoCredential?: GitHubSsoCredential;
  authenticated?: boolean;
  rateLimit?: GitHubRateLimitHeaders;
  ssoAuthorizationUrl?: string;
  /** Earliest instant a retry is allowed, per GitHub's documented rate-limit ladder. */
  retryNotBefore?: string;
}

export class GitHubResponseError extends Error {
  public readonly rootCauseKind?: GitHubFailureKind;
  public readonly retryNotBefore?: string;
  /** Owner whose SSO or token policy refused the credential. */
  public readonly rootCauseOwner?: string;
  public readonly ssoCredential?: GitHubSsoCredential;
  /** Whether the failing request carried a credential; undefined when unknown. */
  public readonly authenticated?: boolean;
  public readonly rateLimit?: GitHubRateLimitHeaders;
  declare readonly ssoAuthorizationUrl?: string;

  constructor(
    public readonly kind: GitHubFailureKind,
    public readonly status: number,
    message: string,
    public readonly resetAt?: string,
    details?: GitHubResponseErrorDetails,
  ) {
    super(message);
    this.name = "GitHubResponseError";
    this.rootCauseKind = details?.rootCauseKind;
    this.rootCauseOwner = details?.rootCauseOwner;
    this.ssoCredential = details?.ssoCredential;
    this.authenticated = details?.authenticated;
    this.rateLimit = details?.rateLimit;
    this.retryNotBefore = details?.retryNotBefore;
    // Non-enumerable so serializing this error cannot leak the pending SSO authorization.
    Object.defineProperty(this, "ssoAuthorizationUrl", {
      value: details?.ssoAuthorizationUrl,
      enumerable: false,
      configurable: true,
    });
  }
}

export function isGitHubResponseError(
  error: unknown,
): error is GitHubResponseError {
  return error instanceof GitHubResponseError;
}

const GITHUB_AUTH_MESSAGE_MARKERS = [
  "rate limit",
  "authentication",
  "github api の制限に達しました",
  "github トークンで認証",
];

export function isGitHubAuthFailureMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return GITHUB_AUTH_MESSAGE_MARKERS.some((marker) =>
    normalized.includes(marker),
  );
}

export function containsHttpStatus(
  message: string,
  ...statuses: readonly number[]
): boolean {
  return statuses.some((status) =>
    new RegExp(`(?:^|[\\s(:])${status}(?=$|[\\s):.,])`).test(message),
  );
}

/**
 * Presentation and recovery-policy code should explain the root cause; control
 * flow must keep reading `kind`, which still carries the surfaced failure.
 */
export function getGitHubEffectiveFailureKind(
  error: GitHubResponseError,
): GitHubFailureKind {
  return error.rootCauseKind ?? error.kind;
}

/** Lower means closer to the root cause of a credential walk. */
const GITHUB_FAILURE_ROOT_CAUSE_RANK: Record<GitHubFailureKind, number> = {
  "sso-required": 0,
  "classic-pat-forbidden": 1,
  "auth-required": 2,
  "not-found": 3,
  "rate-limit": 4,
  "server-error": 5,
  transport: 6,
  other: 7,
};

export function rankGitHubFailureKind(kind: GitHubFailureKind): number {
  return GITHUB_FAILURE_ROOT_CAUSE_RANK[kind];
}

/** `session`: authorized by signing in with SSO, not by the header's one-off link. */
export type GitHubSsoCredential = "classic-pat" | "session";

/** The command that re-grants a gh CLI login while the SSO session is active. */
export const GH_SSO_REFRESH_COMMAND = "gh auth refresh -h github.com";

/** Only a classic PAT can be authorized through the `authorization_request` link. */
export function getGitHubSsoCredential(token: string): GitHubSsoCredential {
  return /^(ghp_|[0-9a-f]{40}$)/.test(token) ? "classic-pat" : "session";
}

/**
 * For app and OAuth tokens (`gh`, `gho_`, `ghu_`) the authorization link 404s, so
 * keep only the SSO sign-in page and drop the request parameter.
 */
export function toSsoSessionUrl(url: string | undefined): string | undefined {
  return url?.split("?")[0];
}

export interface GitHubRootCause {
  kind: GitHubFailureKind;
  owner?: string;
  ssoCredential?: GitHubSsoCredential;
  ssoAuthorizationUrl?: string;
}

const gitHubRequestAuth = new WeakMap<object, boolean>();

export function annotateGitHubRequestAuth(
  response: object,
  authenticated: boolean,
): void {
  try {
    gitHubRequestAuth.set(response, authenticated);
  } catch {
    // Diagnostics must never break a request.
  }
}

// A WeakMap keeps frozen test doubles assignable and leaves the response shape untouched.
const gitHubRootCauses = new WeakMap<object, GitHubRootCause>();

export function annotateGitHubRootCause(
  response: object,
  rootCause: GitHubRootCause,
): void {
  try {
    gitHubRootCauses.set(response, rootCause);
  } catch {
    // Diagnostics must never break a request.
  }
}

/** `Response.clone()` produces a new object, so read this from the original response. */
export function getGitHubRootCause(
  response: object,
): GitHubRootCause | undefined {
  try {
    return gitHubRootCauses.get(response);
  } catch {
    return undefined;
  }
}

export function classifyGitHubFailure(
  response: Pick<Response, "status" | "headers">,
  bodyText: string,
): GitHubFailureKind {
  const lowerBody = bodyText.toLowerCase();
  const ssoHeader = response.headers.get("x-github-sso")?.toLowerCase() || "";

  if (
    ssoHeader.includes("required") ||
    lowerBody.includes("saml enforcement") ||
    lowerBody.includes("must grant your oauth token access")
  ) {
    return "sso-required";
  }

  if (
    lowerBody.includes("forbids access via a personal access tokens (classic)")
  ) {
    return "classic-pat-forbidden";
  }

  if (
    response.status === 429 ||
    response.headers.get("x-ratelimit-remaining") === "0" ||
    lowerBody.includes("rate limit")
  ) {
    return "rate-limit";
  }

  if (response.status === 404) {
    return "not-found";
  }

  if (response.status === 401 || response.status === 403) {
    return "auth-required";
  }

  if (response.status >= 500 && response.status <= 599) {
    return "server-error";
  }

  return "other";
}

const TRANSPORT_ERROR_CODES = new Set([
  "EAI_AGAIN",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETDOWN",
  "ENETUNREACH",
  "ETIMEDOUT",
]);

export async function classifyGitHubResponse(
  response: Response,
): Promise<GitHubFailureKind> {
  let bodyText = "";
  try {
    bodyText = await response.clone().text();
  } catch {
    bodyText = "";
  }
  return classifyGitHubFailure(response, bodyText);
}

const SSO_AUTHORIZATION_PATH_PATTERN = /^\/(?:orgs|enterprises)\/[^/]+\/sso$/;

/** A URL from a response header must not carry whitespace or control characters. */
function hasUnsafeUrlCharacters(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Reads the organization SSO authorization URL from `X-GitHub-SSO`. The
 * `authorization_request` value is kept because it binds the pending
 * authorization to the rejected credential, so it must never be logged.
 */
export function extractSsoAuthorizationUrl(
  headers: Pick<Headers, "get">,
): string | undefined {
  const header = headers.get("x-github-sso");
  if (!header) {
    return undefined;
  }

  const candidate = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.toLowerCase().startsWith("url="))
    ?.slice("url=".length)
    .trim();
  if (!candidate || hasUnsafeUrlCharacters(candidate)) {
    return undefined;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return undefined;
  }

  if (
    parsed.origin !== "https://github.com" ||
    parsed.username ||
    parsed.password ||
    !SSO_AUTHORIZATION_PATH_PATTERN.test(parsed.pathname)
  ) {
    return undefined;
  }

  // Rebuilding drops the fragment and every parameter except the one we need.
  const sanitized = new URL(`https://github.com${parsed.pathname}`);
  const authorizationRequest = parsed.searchParams.get("authorization_request");
  if (authorizationRequest) {
    sanitized.searchParams.set("authorization_request", authorizationRequest);
  }
  return sanitized.toString();
}

export type TransientGitHubFailure = "transport" | "server-error";

/** The cause when the same request may succeed if it is tried again. */
export function getTransientGitHubFailure(
  error: unknown,
): TransientGitHubFailure | undefined {
  const failure = error as { kind?: unknown; rootCauseKind?: unknown } | undefined;
  const kind = failure?.rootCauseKind ?? failure?.kind;
  if (kind === "transport" || kind === "server-error") {
    return kind;
  }
  return classifyGitHubTransportFailure(error) === "transport"
    ? "transport"
    : undefined;
}

export function classifyGitHubTransportFailure(
  error: unknown,
  signal?: AbortSignal,
): GitHubFailureKind {
  if (signal?.aborted || !(error instanceof Error)) {
    return "other";
  }
  if (error.name === "AbortError") {
    return "other";
  }
  const code = (error as NodeJS.ErrnoException).code;
  return error instanceof TypeError || (code && TRANSPORT_ERROR_CODES.has(code))
    ? "transport"
    : "other";
}

function getRateLimitResetAt(
  response: Pick<Response, "headers">,
): string | undefined {
  const resetSeconds = Number(response.headers.get("x-ratelimit-reset"));
  if (!Number.isFinite(resetSeconds) || resetSeconds <= 0) {
    return undefined;
  }

  return new Date(resetSeconds * 1000).toISOString();
}

/** GitHub's documented minimum wait when no header says when to come back. */
export const GITHUB_RATE_LIMIT_FALLBACK_WAIT_MS = 60_000;

/**
 * Follows GitHub's documented order: `retry-after`, then `x-ratelimit-reset`
 * once the window is exhausted, then a conservative minimum wait. Secondary
 * limits often send only `retry-after`, so reading the reset header alone
 * leaves those retries with no deadline at all.
 */
export function getGitHubRetryNotBefore(
  response: Pick<Response, "headers">,
  nowMs: number = Date.now(),
): string {
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) {
      return new Date(nowMs + Math.max(0, seconds * 1000)).toISOString();
    }
    const dateMs = Date.parse(retryAfter);
    if (Number.isFinite(dateMs)) {
      return new Date(Math.max(nowMs, dateMs)).toISOString();
    }
  }

  if (response.headers.get("x-ratelimit-remaining") === "0") {
    const resetAt = getRateLimitResetAt(response);
    if (resetAt) {
      return resetAt;
    }
  }

  return new Date(nowMs + GITHUB_RATE_LIMIT_FALLBACK_WAIT_MS).toISOString();
}

export function createGitHubResponseError(
  response: Pick<Response, "status" | "headers">,
  bodyText: string,
  context: string,
): GitHubResponseError {
  const kind = classifyGitHubFailure(response, bodyText);
  const resetAt =
    kind === "rate-limit" ? getRateLimitResetAt(response) : undefined;
  const detail =
    kind === "rate-limit"
      ? `GitHub API rate limit exceeded${resetAt ? ` until ${resetAt}` : ""}`
      : kind === "server-error"
        ? `GitHub server error (${response.status})`
        : kind === "sso-required"
          ? "GitHub organization SSO authorization is required"
          : kind === "classic-pat-forbidden"
            ? "GitHub organization policy rejected the classic PAT"
            : kind === "auth-required"
              ? "GitHub authentication or repository permission is required"
              : kind === "not-found"
                ? "GitHub resource was not found"
                : `GitHub API request failed (${response.status})`;

  const rootCause = getGitHubRootCause(response);
  const header = (name: string): string | undefined => {
    const value = response.headers.get(name);
    return value && /^\d{1,12}$/.test(value) ? value : undefined;
  };
  return new GitHubResponseError(
    kind,
    response.status,
    `${context}: ${detail}`,
    resetAt,
    {
      rootCauseKind: rootCause?.kind,
      rootCauseOwner: rootCause?.owner,
      ssoCredential: rootCause?.ssoCredential,
      authenticated: gitHubRequestAuth.get(response),
      rateLimit: {
        remaining: header("x-ratelimit-remaining"),
        limit: header("x-ratelimit-limit"),
        reset: header("x-ratelimit-reset"),
      },
      retryNotBefore:
        kind === "rate-limit" ? getGitHubRetryNotBefore(response) : undefined,
      // Without a recorded credential, keep only the sign-in page.
      ssoAuthorizationUrl:
        rootCause?.ssoAuthorizationUrl ??
        toSsoSessionUrl(extractSsoAuthorizationUrl(response.headers)),
    },
  );
}

/** The case where SSO pushed a request onto the small anonymous quota. */
export function isGitHubSsoRateLimit(
  error: unknown,
): error is GitHubResponseError {
  return (
    isGitHubResponseError(error) &&
    error.kind === "rate-limit" &&
    error.rootCauseKind === "sso-required" &&
    error.authenticated === false
  );
}

export interface PublicTreeSnapshot {
  commitSha: string;
  rootSha: string;
  /** The ref that was read; the default branch when none was asked for. */
  branch: string;
  entries: Array<{
    path: string;
    sha: string;
    type: "tree" | "blob" | "commit";
    mode: string;
  }>;
  /** More entries than GitHub would list, so nothing is reported as complete. */
  truncated: boolean;
  /** The id the public page showed while the tree was read. */
  repoId: number;
}

/** Reads public repositories without the API. Undefined means it could not. */
export interface PublicRepoReader {
  readTree(
    target: { owner: string; repo: string; ref?: string },
    signal?: AbortSignal,
  ): Promise<PublicTreeSnapshot | undefined>;
  readDefaultBranch(
    owner: string,
    repo: string,
    signal?: AbortSignal,
  ): Promise<string | undefined>;
}

let publicRepoReader: PublicRepoReader | undefined;

export function registerPublicRepoReader(
  reader: PublicRepoReader | undefined,
): void {
  publicRepoReader = reader;
}

/** The fallback for a rate limit or SSO rejection, if any. */
export function getPublicRepoFallback(
  error: unknown,
): PublicRepoReader | undefined {
  if (!isGitHubResponseError(error)) {
    return undefined;
  }
  const unusable = (kind: GitHubFailureKind | undefined) =>
    kind === "rate-limit" || kind === "sso-required";
  return unusable(error.kind) || unusable(error.rootCauseKind)
    ? publicRepoReader
    : undefined;
}

/** The GitHub owner of a source, as SSO refusals are recorded. */
export function getSourceOwner(source: unknown): string | undefined {
  const url = (source as { url?: unknown } | undefined)?.url;
  return typeof url === "string"
    ? url.match(/github\.com\/([^/]+)/i)?.[1]?.toLowerCase()
    : undefined;
}

/**
 * The owner whose remaining sources to defer, when a rate limit came from SSO
 * pushing that owner onto the anonymous quota. Other rate limits stop the run.
 */
export function getSsoDeferredOwner(error: unknown): string | undefined {
  return isGitHubSsoRateLimit(error) ? error.rootCauseOwner : undefined;
}

/**
 * One diagnostic line per failed source. Only fixed fields go in: never a
 * message, a URL, a token, or the SSO authorization request.
 */
export function formatGitHubFailureLogLine(
  source: string,
  error: unknown,
): string {
  const prefix = `[Source Index] [FAILED] source=${source}`;
  if (!isGitHubResponseError(error)) {
    return `${prefix} status=- kind=other auth=-`;
  }
  const auth =
    error.authenticated === undefined
      ? "unknown"
      : error.authenticated
        ? "authenticated"
        : "anonymous";
  const rate = error.rateLimit;
  return [
    prefix,
    `status=${error.status}`,
    `kind=${error.kind}`,
    ...(error.rootCauseKind ? [`cause=${error.rootCauseKind}`] : []),
    `auth=${auth}`,
    `remaining=${rate?.remaining ?? "-"}`,
    `limit=${rate?.limit ?? "-"}`,
    `reset=${rate?.reset ? new Date(Number(rate.reset) * 1000).toISOString() : (error.resetAt ?? "-")}`,
  ].join(" ");
}

/**
 * Groups repeats of one problem, so an automatic notice runs once a day per cause.
 * Account-wide causes group across sources; anything else stays per source.
 */
export function getGitHubFailureCauseKey(
  error: unknown,
  source: string,
): string {
  if (!isGitHubResponseError(error)) {
    const kind = (error as { kind?: unknown } | null)?.kind;
    const name = error instanceof Error ? error.name : "";
    return `other:${source}:${typeof kind === "string" ? kind : name}`;
  }
  const accountWide =
    error.kind === "rate-limit" ||
    error.kind === "server-error" ||
    error.kind === "transport";
  return [
    error.kind,
    error.rootCauseKind ?? "",
    error.rootCauseOwner ?? (accountWide ? "" : source),
  ].join(":");
}

export async function retryGitHubRequestAnonymously(
  response: Response,
  hasToken: boolean,
  requestWithoutToken: () => Promise<Response>,
): Promise<Response> {
  if (!hasToken || response.ok) {
    return response;
  }

  const bodyText = await response
    .clone()
    .text()
    .catch(() => "");
  const failureKind = classifyGitHubFailure(response, bodyText);
  if (
    failureKind !== "sso-required" &&
    failureKind !== "classic-pat-forbidden" &&
    failureKind !== "auth-required"
  ) {
    return response;
  }

  try {
    const retryResponse = await requestWithoutToken();
    if (retryResponse.ok) {
      return retryResponse;
    }

    // Unauthenticated api.github.com allows only 60 req/h, so an exhausted
    // anonymous quota must not be reported as the authenticated auth failure.
    const retryBodyText = await retryResponse
      .clone()
      .text()
      .catch(() => "");
    if (classifyGitHubFailure(retryResponse, retryBodyText) === "rate-limit") {
      return retryResponse;
    }

    return response;
  } catch {
    return response;
  }
}
