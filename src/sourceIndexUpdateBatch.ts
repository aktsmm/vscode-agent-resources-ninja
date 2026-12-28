import {
  getSourceOwner,
  getSsoDeferredOwner,
  GITHUB_RATE_LIMIT_FALLBACK_WAIT_MS,
  isGitHubResponseError,
} from "./githubResponse";

export interface SourceIndexUpdateFailure<TEntry> {
  entry: TEntry;
  error: unknown;
}

export interface SourceIndexUpdateBatchResult<TEntry, TValue> {
  value: TValue;
  succeeded: TEntry[];
  failures: SourceIndexUpdateFailure<TEntry>[];
  skipped: TEntry[];
}

export async function runSourceIndexUpdateBatch<TEntry, TValue>(
  entries: TEntry[],
  initialValue: TValue,
  update: (value: TValue, entry: TEntry) => Promise<TValue>,
  /**
   * A rate-limit error here stops before the next request spends the quota.
   * After an owner was deferred, the anonymous reading no longer applies.
   */
  stopBefore?: (ignoreAnonymousQuota: boolean) => unknown,
): Promise<SourceIndexUpdateBatchResult<TEntry, TValue>> {
  let value = initialValue;
  const succeeded: TEntry[] = [];
  const failures: SourceIndexUpdateFailure<TEntry>[] = [];
  const skipped: TEntry[] = [];
  const deferredOwners = new Set<string>();

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (deferredOwners.has(getSourceOwner(entry) ?? "")) {
      skipped.push(entry);
      continue;
    }
    try {
      const stop = stopBefore?.(deferredOwners.size > 0);
      if (stop) {
        throw stop;
      }
      value = await update(value, entry);
      succeeded.push(entry);
    } catch (error) {
      failures.push({ entry, error });
      // A failure can still have changed the index (a lasting empty scan stamps its
      // source as indexed). Dropping that would let the next source overwrite it.
      const carried = (error as { indexAfterFailure?: TValue } | null)
        ?.indexAfterFailure;
      if (carried !== undefined) {
        value = carried;
      }
      if (isGitHubResponseError(error) && error.kind === "rate-limit") {
        const owner = getSsoDeferredOwner(error);
        if (owner) {
          deferredOwners.add(owner);
          continue;
        }
        skipped.push(...entries.slice(index + 1));
        break;
      }
    }
  }

  return { value, succeeded, failures, skipped };
}

/** Extra wait on top of the deadline, so a clock skew cannot retry a moment early. */
export const RATE_LIMIT_RESUME_MARGIN_MS = 5_000;
/** Spread simultaneous resumes so several sources do not stampede the reset. */
export const RATE_LIMIT_RESUME_JITTER_MS = 30_000;

/** Structurally the persisted resume record, minus the fields a claim adds. */
export interface RateLimitResumePlan {
  version: 1;
  sourceIds: string[];
  /** The earliest of the per-source times. */
  retryNotBefore: string;
  retry: Record<string, { notBefore: string }>;
  createdAt: string;
  attempts: number;
}

/**
 * The source that raised the rate limit lands in `failures`, never in `skipped`,
 * so resuming from the skipped list alone would silently abandon it. A skipped
 * source waits for the limit that skipped it: its owner's SSO deferral, or the
 * limit that stopped the run.
 */
export function planRateLimitResume<TEntry extends { id: string }>(
  failures: readonly SourceIndexUpdateFailure<TEntry>[],
  skipped: readonly TEntry[],
  options?: { previousAttempts?: number; nowMs?: number },
): RateLimitResumePlan | undefined {
  const rateLimited = failures.filter(
    (failure) =>
      isGitHubResponseError(failure.error) &&
      failure.error.kind === "rate-limit",
  );
  if (rateLimited.length === 0) {
    return undefined;
  }

  const nowMs = options?.nowMs ?? Date.now();
  const deadlineOf = (error: unknown): string =>
    (isGitHubResponseError(error)
      ? (error.retryNotBefore ?? error.resetAt)
      : undefined) ??
    new Date(nowMs + GITHUB_RATE_LIMIT_FALLBACK_WAIT_MS).toISOString();
  const stopping =
    rateLimited.find((failure) => !getSsoDeferredOwner(failure.error)) ??
    rateLimited[0];

  const sourceIds: string[] = [];
  const retry: Record<string, { notBefore: string }> = {};
  const add = (id: string, error: unknown) => {
    if (!sourceIds.includes(id)) {
      sourceIds.push(id);
      retry[id] = { notBefore: deadlineOf(error) };
    }
  };
  for (const failure of rateLimited) {
    add(failure.entry.id, failure.error);
  }
  for (const entry of skipped) {
    const owner = getSourceOwner(entry);
    const cause = owner
      ? rateLimited.find(
          (failure) => getSsoDeferredOwner(failure.error) === owner,
        )
      : undefined;
    add(entry.id, (cause ?? stopping).error);
  }

  return {
    version: 1,
    sourceIds,
    retryNotBefore: sourceIds
      .map((id) => retry[id].notBefore)
      .sort((left, right) => Date.parse(left) - Date.parse(right))[0],
    retry,
    createdAt: new Date(nowMs).toISOString(),
    attempts: options?.previousAttempts ?? 0,
  };
}

export function getRateLimitResumeDelayMs(
  retryNotBefore: string,
  nowMs: number = Date.now(),
  random: number = Math.random(),
): number {
  const deadlineMs = Date.parse(retryNotBefore);
  const waitMs = Number.isFinite(deadlineMs) ? deadlineMs - nowMs : 0;
  return (
    Math.max(0, waitMs) +
    RATE_LIMIT_RESUME_MARGIN_MS +
    Math.round(random * RATE_LIMIT_RESUME_JITTER_MS)
  );
}

export type RateLimitResumeArming =
  | {
      action: "skip";
      reason: "disposed" | "no-record" | "attempts-exhausted";
    }
  | { action: "arm"; delayMs: number; waitingOnForeignClaim: boolean };

export interface RateLimitResumeArmingInput {
  retryNotBefore: string;
  attempts: number;
  claimedBy?: string;
  claimedAt?: string;
}

/**
 * The arming decision is kept free of timers and file access so every branch —
 * including the one that waits out another window's claim — can be asserted.
 */
export function planRateLimitResumeArming(
  record: RateLimitResumeArmingInput | undefined,
  options: {
    sessionId: string;
    claimStaleMs: number;
    nowMs?: number;
    random?: number;
    disposed?: boolean;
  },
): RateLimitResumeArming {
  if (options.disposed) {
    return { action: "skip", reason: "disposed" };
  }
  if (!record) {
    return { action: "skip", reason: "no-record" };
  }
  // One automatic resume per record: a second rate limit keeps its new deadline
  // for a manual retry instead of chaining timers indefinitely.
  if (record.attempts > 0) {
    return { action: "skip", reason: "attempts-exhausted" };
  }

  const nowMs = options.nowMs ?? Date.now();
  const claimedAtMs = record.claimedAt ? Date.parse(record.claimedAt) : NaN;
  const waitingOnForeignClaim =
    record.claimedBy !== undefined &&
    record.claimedBy !== options.sessionId &&
    Number.isFinite(claimedAtMs) &&
    nowMs - claimedAtMs < options.claimStaleMs;

  // Waking at the foreign claim's expiry is what makes a host that died holding
  // the claim recoverable without polling for it.
  const delayMs = waitingOnForeignClaim
    ? Math.max(0, claimedAtMs + options.claimStaleMs - nowMs) +
      RATE_LIMIT_RESUME_MARGIN_MS
    : getRateLimitResumeDelayMs(record.retryNotBefore, nowMs, options.random);

  return { action: "arm", delayMs, waitingOnForeignClaim };
}

/**
 * Sources a resume will actually retry. An exhausted or missing record retries
 * nothing, so its sources must stay visible to the stale check.
 */
export function getSourceIdsAwaitingResume(
  record: (RateLimitResumeArmingInput & { sourceIds: string[] }) | undefined,
  options: { sessionId: string; claimStaleMs: number; nowMs?: number },
): ReadonlySet<string> {
  return new Set(
    record && planRateLimitResumeArming(record, options).action === "arm"
      ? record.sourceIds
      : [],
  );
}
