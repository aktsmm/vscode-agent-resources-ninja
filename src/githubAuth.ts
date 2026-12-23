import * as vscode from "vscode";
import { messages } from "./i18n";
import { resetGitHubCredentialBlocklist } from "./githubCredentialBlocklist";
import { logger } from "./logger";
import {
  createGitHubResponseError,
  GitHubFailureKind,
  GitHubResponseError,
} from "./githubResponse";

export type GitHubTokenSource = "secret" | "config" | "env" | "gh-cli" | "none";

/** `resolveGitHubToken` が走査する実ソース数（none を除く） */
const GITHUB_TOKEN_SOURCE_COUNT = 4;

export interface ResolveGitHubTokenOptions {
  excludeSources?: readonly GitHubTokenSource[];
  /** gh の応答を待つ上限。未指定なら取得が終わるまで待つ */
  ghCliMaxWaitMs?: number;
}

/** SecretStorage に保存する GitHub トークンのキー */
const GITHUB_TOKEN_SECRET_KEY = "resourceNinja.githubToken";
export const GITHUB_AUTH_TIMEOUT_MS = 5000;

/** activate 時に注入される SecretStorage 参照 */
let secretStorage: vscode.SecretStorage | undefined;
// 平文は workspace / folder の settings.json にも残るので、抑止は workspace 単位にする
let promptState: vscode.Memento | undefined;
let pendingSecretStorageMutation: Promise<void> = Promise.resolve();

export const LEGACY_PLAINTEXT_PROMPT_DISMISSED_KEY =
  "resourceNinja.legacyPlaintextTokenPromptDismissed";

/** SecretStorage を初期化する（activate から呼ぶ） */
export function initializeGitHubAuth(context: vscode.ExtensionContext): void {
  secretStorage = context.secrets;
  promptState = context.workspaceState;
  pendingSecretStorageMutation = Promise.resolve();
}

function runSecretStorageMutation<T>(mutation: () => Promise<T>): Promise<T> {
  const result = pendingSecretStorageMutation.then(mutation, mutation);
  pendingSecretStorageMutation = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function getConfiguredGitHubToken(): string | undefined {
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const token = config.get<string>("githubToken")?.trim();
  return token && token.length > 0 ? token : undefined;
}

function hasConfiguredGitHubToken(): boolean {
  const inspected = vscode.workspace
    .getConfiguration("resourceNinja")
    .inspect<string>("githubToken");
  return Boolean(
    inspected &&
    [
      inspected.globalValue,
      inspected.workspaceValue,
      inspected.workspaceFolderValue,
    ].some((value) => typeof value === "string" && value.trim().length > 0),
  );
}

/** 平文の `githubToken` が残っている場所を、folder 設定も含めて列挙する。 */
function inspectLegacyConfiguredTokens(): Array<{
  token: string;
  target: vscode.ConfigurationTarget;
  folderUri?: vscode.Uri;
}> {
  const found: Array<{
    token: string;
    target: vscode.ConfigurationTarget;
    folderUri?: vscode.Uri;
  }> = [];
  const add = (
    value: unknown,
    target: vscode.ConfigurationTarget,
    folderUri?: vscode.Uri,
  ) => {
    if (typeof value === "string") {
      found.push({ token: value.trim(), target, folderUri });
    }
  };
  for (const folder of vscode.workspace.workspaceFolders || []) {
    add(
      vscode.workspace
        .getConfiguration("resourceNinja", folder.uri)
        .inspect<string>("githubToken")?.workspaceFolderValue,
      vscode.ConfigurationTarget.WorkspaceFolder,
      folder.uri,
    );
  }
  const inspected = vscode.workspace
    .getConfiguration("resourceNinja")
    .inspect<string>("githubToken");
  add(inspected?.globalValue, vscode.ConfigurationTarget.Global);
  add(inspected?.workspaceValue, vscode.ConfigurationTarget.Workspace);
  if (!found.some((entry) => entry.folderUri)) {
    add(
      inspected?.workspaceFolderValue,
      vscode.ConfigurationTarget.WorkspaceFolder,
    );
  }
  return found;
}

/** 設定に残る平文コピーを消す（空文字の値も含む）。 */
export async function deleteConfiguredGitHubTokens(): Promise<boolean> {
  let deleted = false;
  let failure: unknown;
  for (const { target, folderUri } of inspectLegacyConfiguredTokens()) {
    try {
      await (
        folderUri
          ? vscode.workspace.getConfiguration("resourceNinja", folderUri)
          : vscode.workspace.getConfiguration("resourceNinja")
      ).update("githubToken", undefined, target);
      deleted = true;
    } catch (error) {
      // 1 か所を消せなくても、残りの平文は消す
      failure ??= error;
    }
  }
  if (failure) {
    throw failure;
  }
  return deleted;
}

/** 「今後表示しない」を解除する（reset all 用） */
export async function resetLegacyPlaintextPrompt(): Promise<void> {
  await promptState?.update(LEGACY_PLAINTEXT_PROMPT_DISMISSED_KEY, undefined);
}

/**
 * settings.json に平文のトークンが残っていれば、削除を提案する。
 * SecretStorage のトークンは消さない。
 */
export async function offerToRemoveLegacyPlaintextGitHubToken(): Promise<void> {
  await migrateConfiguredGitHubTokenToSecretStorage();
  const remaining = () =>
    inspectLegacyConfiguredTokens().filter((entry) => entry.token);
  if (
    remaining().length === 0 ||
    promptState?.get<boolean>(LEGACY_PLAINTEXT_PROMPT_DISMISSED_KEY)
  ) {
    return;
  }
  // 移行されるのは 1 値だけなので、別の値の平文が残っていれば控えるよう促す
  const stored = await secretStorage?.get(GITHUB_TOKEN_SECRET_KEY);
  const removeLabel = messages.githubTokenRemoveLegacyPlaintext();
  const dontAskLabel = messages.actionDontAskAgain();
  const choice = await vscode.window.showWarningMessage(
    remaining().some((entry) => entry.token !== stored)
      ? messages.githubTokenLegacyPlaintextOnly()
      : messages.githubTokenLegacyPlaintextFound(),
    removeLabel,
    dontAskLabel,
    messages.actionCancel(),
  );
  if (choice === dontAskLabel) {
    await promptState?.update(LEGACY_PLAINTEXT_PROMPT_DISMISSED_KEY, true);
    return;
  }
  if (choice !== removeLabel) {
    return;
  }
  try {
    await deleteConfiguredGitHubTokens();
  } catch (error) {
    logger.warn(
      "[Resource Ninja] Failed to remove the plaintext GitHub token:",
      error,
    );
  }
  await vscode.window.showInformationMessage(
    remaining().length === 0
      ? messages.githubTokenLegacyPlaintextRemoved()
      : messages.githubTokenLegacyPlaintextRemoveFailed(),
  );
}

/** SecretStorage に保存されたトークンを取得 */
async function getSecretToken(): Promise<string | undefined> {
  if (!secretStorage) {
    return undefined;
  }
  const token = (await secretStorage.get(GITHUB_TOKEN_SECRET_KEY))?.trim();
  return token && token.length > 0 ? token : undefined;
}

/**
 * 旧来の設定（resourceNinja.githubToken）に残るトークンを SecretStorage へ移行する。
 * 移行が発生した場合のみ true を返す（冪等）。
 */
export async function migrateConfiguredGitHubTokenToSecretStorage(): Promise<boolean> {
  return runSecretStorageMutation(async () => {
    if (!secretStorage) {
      return false;
    }
    const configToken = getConfiguredGitHubToken();
    if (!configToken) {
      return false;
    }
    const stored = (await secretStorage.get(GITHUB_TOKEN_SECRET_KEY))?.trim();
    if (stored === configToken) {
      return false;
    }
    await secretStorage.store(GITHUB_TOKEN_SECRET_KEY, configToken);
    return true;
  });
}

/**
 * 設定の githubToken が変更されたときに SecretStorage へ反映する。
 * 設定から消しても SecretStorage は残す。消すのは Clear コマンドだけ。
 */
export async function syncConfiguredGitHubToken(): Promise<void> {
  return runSecretStorageMutation(async () => {
    if (!secretStorage) {
      return;
    }
    const configToken = getConfiguredGitHubToken();
    if (configToken) {
      await secretStorage.store(GITHUB_TOKEN_SECRET_KEY, configToken);
    }
  });
}

/** SecretStorage に保存されたトークンを削除する（reset all 用） */
export async function deleteStoredGitHubToken(): Promise<boolean> {
  return runSecretStorageMutation(async () => {
    if (!secretStorage) {
      return false;
    }
    const storedToken = await secretStorage.get(GITHUB_TOKEN_SECRET_KEY);
    if (storedToken === undefined) {
      return false;
    }
    await secretStorage.delete(GITHUB_TOKEN_SECRET_KEY);
    return true;
  });
}

export async function clearStoredGitHubTokenWithFeedback(): Promise<void> {
  resetGitHubCredentialBlocklist();
  try {
    const configuredDeleted = await deleteConfiguredGitHubTokens();
    const storedDeleted = await deleteStoredGitHubToken();
    await vscode.window.showInformationMessage(
      configuredDeleted || storedDeleted
        ? messages.githubTokenCleared()
        : messages.githubTokenNotStored(),
    );
  } catch {
    await vscode.window.showErrorMessage(messages.githubTokenClearFailed());
  }
}

export async function hasClearableGitHubToken(): Promise<boolean> {
  return Boolean((await getSecretToken()) || hasConfiguredGitHubToken());
}

const GH_CLI_SHADOWING_TOKEN_ENV_KEYS = new Set(["GH_TOKEN", "GITHUB_TOKEN"]);

export interface GhCliAuthAccount {
  login: string;
  active: boolean;
  state: string;
}

export interface GhCliAuthStatus {
  activeLogin?: string;
  accounts: readonly GhCliAuthAccount[];
}

/** gh の保存済み github.com 資格情報を参照するための子プロセス環境を作る。 */
export function createGhCliChildEnv(
  sourceEnv: NodeJS.ProcessEnv,
): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(sourceEnv).filter(
      ([key]) => !GH_CLI_SHADOWING_TOKEN_ENV_KEYS.has(key.toUpperCase()),
    ),
  );
}

/**
 * gh を起動するプロセスは、負荷の高い PC では数十秒かかることがある。
 * HTTP の確認（GITHUB_AUTH_TIMEOUT_MS）とは別の待ち時間にする。
 */
const GH_CLI_TIMEOUT_MS = 60_000;
/** gh の認証が端末側で切り替わっても、この時間内に追従する */
const GH_CLI_TOKEN_TTL_MS = 60 * 1000;
/** gh が timeout した直後に、同じ待ちを呼び出しごとに繰り返さない */
const GH_CLI_TIMEOUT_BACKOFF_MS = 2 * 60 * 1000;
/** 取得直後の token が 401 になっても、gh を起動し直さない（同じ値が返るだけ） */
const GH_CLI_REVALIDATE_MIN_AGE_MS = 10 * 1000;
/** gh が未ログインや失敗で答えたとき、連続する呼び出しごとに起動し直さない */
const GH_CLI_NEGATIVE_TTL_MS = 15 * 1000;

type GhCliResult =
  | { ok: true; stdout: string }
  | { ok: false; timedOut: boolean };

let ghCliTokenCache:
  | { token: string; fetchedAt: number; expiresAt: number }
  | undefined;
let ghCliTokenInFlight: Promise<string | null> | undefined;
let ghCliTimeoutUntil = 0;
let ghCliNegativeUntil = 0;
let ghCliTimeoutNotified = false;
/** reset をまたいで走っていた取得が、古い状態を新しい状態へ持ち込まないための世代 */
let ghCliStateEpoch = 0;

/**
 * gh のログイン状態が変わった直後や、ユーザーが認証を確認し直すときに、
 * キャッシュ・取得中の結果・timeout 後の待機を捨てる。通知済みの記録は残す
 * （警告は 1 セッションに 1 回）。
 */
export function resetGhCliTokenState(): void {
  ghCliStateEpoch += 1;
  ghCliTokenCache = undefined;
  ghCliTokenInFlight = undefined;
  ghCliTimeoutUntil = 0;
  ghCliNegativeUntil = 0;
}

function isExecTimeout(error: unknown): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    (error as { killed?: unknown }).killed === true
  );
}

function notifyGhCliTimeoutOnce(): void {
  if (ghCliTimeoutNotified) {
    return;
  }
  ghCliTimeoutNotified = true;
  logger.warn(
    "[Resource Ninja] The gh CLI did not respond in time; GitHub requests continue without its credential until it answers.",
  );
  try {
    void Promise.resolve(
      vscode.window.showWarningMessage(messages.ghCliTimedOut()),
    ).catch(() => undefined);
  } catch {
    // 通知できなくても認証の流れは止めない。
  }
}

async function runGhCli(
  args: readonly string[],
  options: { honorBackoff?: boolean } = {},
): Promise<GhCliResult> {
  if ((options.honorBackoff ?? true) && Date.now() < ghCliTimeoutUntil) {
    return { ok: false, timedOut: true };
  }
  const epoch = ghCliStateEpoch;
  try {
    const { execFile } = await import("child_process");
    const stdout = await new Promise<string>((resolve, reject) => {
      execFile(
        "gh",
        [...args],
        {
          timeout: GH_CLI_TIMEOUT_MS,
          windowsHide: true,
          env: createGhCliChildEnv(process.env),
        },
        (error: Error | null, output: string) => {
          if (error) {
            reject(error);
          } else {
            resolve(output.trim());
          }
        },
      );
    });
    return { ok: true, stdout };
  } catch (error) {
    const timedOut = isExecTimeout(error);
    if (timedOut && epoch === ghCliStateEpoch) {
      ghCliTimeoutUntil = Date.now() + GH_CLI_TIMEOUT_BACKOFF_MS;
      notifyGhCliTimeoutOnce();
    }
    return { ok: false, timedOut };
  }
}

async function executeGhCli(
  args: readonly string[],
  options: { honorBackoff?: boolean } = {},
): Promise<string | undefined> {
  const result = await runGhCli(args, options);
  return result.ok ? result.stdout : undefined;
}

function parseGhCliAuthStatusEntry(
  value: unknown,
): GhCliAuthAccount | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }
  const entry = value as Record<string, unknown>;
  const login = typeof entry.login === "string" ? entry.login.trim() : "";
  if (!login) {
    return undefined;
  }
  return {
    login,
    active: entry.active === true,
    state: typeof entry.state === "string" ? entry.state : "unknown",
  };
}

export function parseGhCliAuthStatus(
  output: string,
): GhCliAuthStatus | undefined {
  try {
    const parsed = JSON.parse(output) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return undefined;
    }
    const hosts = (parsed as Record<string, unknown>).hosts;
    if (!hosts || typeof hosts !== "object") {
      return undefined;
    }
    const githubComAccounts = (hosts as Record<string, unknown>)["github.com"];
    if (!Array.isArray(githubComAccounts)) {
      return undefined;
    }
    const accounts = githubComAccounts
      .map(parseGhCliAuthStatusEntry)
      .filter((account): account is GhCliAuthAccount => Boolean(account));
    return {
      activeLogin: accounts.find((account) => account.active)?.login,
      accounts,
    };
  } catch {
    return undefined;
  }
}

export async function getGhCliAuthStatus(): Promise<
  GhCliAuthStatus | undefined
> {
  const output = await executeGhCli([
    "auth",
    "status",
    "--hostname",
    "github.com",
    "--json",
    "hosts",
  ]);
  return output === undefined ? undefined : parseGhCliAuthStatus(output);
}

/** gh CLI から指定ユーザー、または active user のトークンを取得する。 */
export async function getGhCliTokenForUser(
  user?: string,
): Promise<string | null> {
  if (!user?.trim()) {
    return getGhCliToken();
  }

  // 別アカウントの候補確認は都度 gh に問い合わせる。active user のキャッシュとは混ぜない。
  const token = await executeGhCli([
    "auth",
    "token",
    "--hostname",
    "github.com",
    "--user",
    user.trim(),
  ]);
  return token && token.length > 0 ? token : null;
}

async function waitUpTo<T>(
  promise: Promise<T>,
  maxWaitMs: number | undefined,
  fallback: T,
): Promise<T> {
  if (maxWaitMs === undefined) {
    return promise;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const bound = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), maxWaitMs);
  });
  try {
    return await Promise.race([promise, bound]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

async function fetchGhCliToken(epoch: number): Promise<string | null> {
  const result = await runGhCli(["auth", "token", "--hostname", "github.com"]);
  if (!result.ok || result.stdout.length === 0) {
    // timeout は別の back-off が受け持つ。ここは「答えが無かった」場合だけ。
    if (epoch === ghCliStateEpoch && !(!result.ok && result.timedOut)) {
      ghCliNegativeUntil = Date.now() + GH_CLI_NEGATIVE_TTL_MS;
    }
    return null;
  }
  if (epoch === ghCliStateEpoch) {
    const now = Date.now();
    ghCliTokenCache = {
      token: result.stdout,
      fetchedAt: now,
      expiresAt: now + GH_CLI_TOKEN_TTL_MS,
    };
  }
  return result.stdout;
}

async function lookupGhCliToken(): Promise<string | null> {
  // reset をまたいだ取得結果は呼び出し元へ返さず、新しい状態でやり直す。
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const now = Date.now();
    if (ghCliTokenCache && ghCliTokenCache.expiresAt > now) {
      return ghCliTokenCache.token;
    }
    if (now < ghCliTimeoutUntil || now < ghCliNegativeUntil) {
      return null;
    }

    const epoch = ghCliStateEpoch;
    if (!ghCliTokenInFlight) {
      const lookup: Promise<string | null> = fetchGhCliToken(epoch).finally(
        () => {
          if (ghCliTokenInFlight === lookup) {
            ghCliTokenInFlight = undefined;
          }
        },
      );
      ghCliTokenInFlight = lookup;
    }
    const token = await ghCliTokenInFlight;
    if (epoch === ghCliStateEpoch) {
      return token;
    }
  }
  return null;
}

/**
 * gh CLI から active user のトークンを取得する。成功値は短時間だけ使い回し、
 * 並行呼び出しは 1 回の取得にまとめる。`maxWaitMs` は待つ側だけを区切り、
 * 取得自体は続けて後続の呼び出しに使える。
 */
export async function getGhCliToken(
  maxWaitMs?: number,
): Promise<string | null> {
  return waitUpTo(lookupGhCliToken(), maxWaitMs, null);
}

/** 401 で拒否された gh のトークンだけを捨てる。取得直後の値は同じ結果になるので残す。 */
function invalidateRejectedGhCliToken(failedToken: string): void {
  if (
    ghCliTokenCache?.token === failedToken &&
    Date.now() - ghCliTokenCache.fetchedAt >= GH_CLI_REVALIDATE_MIN_AGE_MS
  ) {
    ghCliTokenCache = undefined;
  }
}

export async function isGhCliAvailable(): Promise<boolean> {
  const result = await runGhCli(["--version"]);
  // timeout は gh が見つかったうえで遅いだけなので、未導入として案内しない。
  return result.ok || result.timedOut;
}

export async function isGitHubTokenValid(token: string): Promise<boolean> {
  try {
    return (await validateGitHubToken(token)).ok;
  } catch {
    return false;
  }
}

export async function switchGhCliAccount(account: string): Promise<boolean> {
  // 利用者が選んだ操作なので、直前の timeout による待機では止めない。
  const switched =
    (await executeGhCli(
      ["auth", "switch", "--hostname", "github.com", "--user", account],
      { honorBackoff: false },
    )) !== undefined;
  if (switched) {
    resetGhCliTokenState();
  }
  return switched;
}

export async function verifyActiveGhCliAccount(
  account: string,
): Promise<boolean> {
  const status = await getGhCliAuthStatus();
  if (status?.activeLogin !== account) {
    return false;
  }
  const token = await getGhCliToken();
  if (!token) {
    return false;
  }
  return isGitHubTokenValid(token);
}

export function getGitHubAuthRecoveryPolicy(input: {
  source: GitHubTokenSource;
  hasClearableToken: boolean;
  ghCliAvailable: boolean;
  failureKind?: GitHubFailureKind;
  hasSsoAuthorizationUrl?: boolean;
}): {
  showSettings: boolean;
  showGhLogin: boolean;
  showGhInstall: boolean;
  showClearToken: boolean;
  showGitHubTokenPage: boolean;
  showOpenSsoSession: boolean;
} {
  const canUseGhCli = input.source !== "env";
  return {
    showSettings: input.source !== "env",
    showGhLogin: canUseGhCli && input.ghCliAvailable,
    showGhInstall: canUseGhCli && !input.ghCliAvailable,
    showClearToken:
      input.hasClearableToken &&
      (input.source === "secret" || input.source === "config"),
    showGitHubTokenPage:
      input.failureKind === "sso-required" ||
      input.failureKind === "classic-pat-forbidden",
    showOpenSsoSession:
      input.failureKind === "sso-required" &&
      Boolean(input.hasSsoAuthorizationUrl),
  };
}

function getEnvToken(): string | undefined {
  const token = (process.env.GH_TOKEN || process.env.GITHUB_TOKEN)?.trim();
  return token && token.length > 0 ? token : undefined;
}

/**
 * SecretStorage / 環境変数 / gh CLI / 旧設定 の順でトークンを解決する。
 * 旧設定（githubToken）は後方互換のための最終フォールバック。
 */
export async function resolveGitHubToken(
  options: ResolveGitHubTokenOptions = {},
): Promise<{
  token: string | undefined;
  source: GitHubTokenSource;
}> {
  const excludedSources = new Set(options.excludeSources);
  const secretToken = await getSecretToken();
  if (secretToken && !excludedSources.has("secret")) {
    return { token: secretToken, source: "secret" };
  }

  const envToken = getEnvToken();
  if (envToken && !excludedSources.has("env")) {
    return { token: envToken, source: "env" };
  }

  if (!excludedSources.has("gh-cli")) {
    const ghCliToken = await getGhCliToken(options.ghCliMaxWaitMs);
    if (ghCliToken) {
      return { token: ghCliToken, source: "gh-cli" };
    }
  }

  const configToken = getConfiguredGitHubToken();
  if (configToken && !excludedSources.has("config")) {
    return { token: configToken, source: "config" };
  }

  return { token: undefined, source: "none" };
}

export interface ResolveGitHubTokenAfterFailureOptions {
  /** 失敗が 401（資格情報の拒否）だったとき true。gh のキャッシュ済み値を捨てて取り直す */
  rejected?: boolean;
}

/**
 * 失敗したトークンの出所に関係なく、未試行のトークンを全ソースから探す。
 * `alreadyTried` を渡すと、同じ値へ往復するのを防げる。
 * リクエストの途中で呼ばれるため、gh の応答は GITHUB_AUTH_TIMEOUT_MS までしか待たない
 * （取得は裏で続き、後続の呼び出しが使える）。
 */
export async function resolveGitHubTokenAfterFailure(
  failedToken: string,
  alreadyTried?: Iterable<string>,
  options: ResolveGitHubTokenAfterFailureOptions = {},
): Promise<{ token: string; source: GitHubTokenSource } | undefined> {
  const triedTokens = new Set<string>(alreadyTried ?? []);
  triedTokens.add(failedToken);
  if (options.rejected) {
    invalidateRejectedGhCliToken(failedToken);
  }

  const excludeSources: GitHubTokenSource[] = [];
  // ソース数は有限なので、除外を積み上げれば必ず "none" で停止する。
  while (excludeSources.length < GITHUB_TOKEN_SOURCE_COUNT) {
    const candidate = await resolveGitHubToken({
      excludeSources,
      ghCliMaxWaitMs: GITHUB_AUTH_TIMEOUT_MS,
    });
    if (!candidate.token || candidate.source === "none") {
      return undefined;
    }
    if (!triedTokens.has(candidate.token)) {
      return { token: candidate.token, source: candidate.source };
    }
    excludeSources.push(candidate.source);
  }

  return undefined;
}

/** トークンのみ取得したい場合のヘルパー */
export async function getGitHubToken(): Promise<string | undefined> {
  const { token } = await resolveGitHubToken();
  return token;
}

/** GitHub 認証状態を確認 */
export async function checkGitHubAuth(): Promise<{
  authenticated: boolean;
  method: GitHubTokenSource;
  message: string;
  error?: GitHubResponseError;
}> {
  const { token, source } = await resolveGitHubToken();

  if (token) {
    try {
      const response = await validateGitHubToken(token);
      if (response.ok) {
        return {
          authenticated: true,
          method: source,
          message: "GitHub token authenticated",
        };
      }

      if (response.status !== 401) {
        const error = await createGitHubAuthValidationError(response);
        return {
          authenticated: false,
          method: source,
          message: error.message,
          error,
        };
      }

      const fallback = await resolveGitHubTokenAfterFailure(token, undefined, {
        rejected: true,
      });
      if (fallback) {
        const fallbackResponse = await validateGitHubToken(fallback.token);
        if (fallbackResponse.ok) {
          return {
            authenticated: true,
            method: fallback.source,
            message: "GitHub token authenticated",
          };
        }
        if (fallbackResponse.status !== 401) {
          const error = await createGitHubAuthValidationError(fallbackResponse);
          return {
            authenticated: false,
            method: fallback.source,
            message: error.message,
            error,
          };
        }
      }
    } catch {
      // 無効トークンは下で none を返す
    }
  }

  return {
    authenticated: false,
    method: "none",
    message: messages.authRequired(),
  };
}

async function validateGitHubToken(token: string): Promise<Response> {
  return fetch("https://api.github.com/user", {
    headers: { Authorization: `token ${token}` },
    signal: AbortSignal.timeout(GITHUB_AUTH_TIMEOUT_MS),
  });
}

async function createGitHubAuthValidationError(
  response: Response,
): Promise<GitHubResponseError> {
  const bodyText = await response
    .clone()
    .text()
    .catch(() => "");
  return createGitHubResponseError(
    response,
    bodyText,
    "GitHub authentication check failed",
  );
}
