import type { ResourceKind } from "./skillIndex";

export type IndexRefreshRecoveryDecision = "skipped" | "refresh" | "declined";

export type ReinstallFailureKind =
  | "rate-limit"
  | "server-error"
  | "transport"
  | "sso-required"
  | "classic-pat-forbidden"
  | "auth-required"
  | "not-found"
  | "incomplete"
  | "cancelled"
  | "other";

/** A copy of what `remove` deletes, so a failed install can put it back. */
export interface HeldCopy {
  location: string;
  restore(): Promise<void>;
  discard(): Promise<void>;
}

export interface ReinstallTask<T> {
  name: string;
  /** Fixed enum only; the bug report counts it and never carries the name. */
  resourceKind?: ResourceKind;
  preserve?: () => Promise<HeldCopy>;
  /** Holds the resource for the whole remove-and-install, e.g. the skill folder lock. */
  exclusive?: <R>(run: () => Promise<R>) => Promise<R>;
  remove: () => Promise<void>;
  install: () => Promise<T>;
}

export interface ReinstallTaskResult<T> {
  success: boolean;
  attempts: number;
  /** True while the installed copy is gone; false again once it was put back. */
  removed: boolean;
  restored?: boolean;
  /** Where the held copy stays when putting it back failed. */
  heldAt?: string;
  restoreError?: unknown;
  stage: "not-started" | "remove" | "install" | "complete";
  failureKind?: ReinstallFailureKind;
  error?: unknown;
  value?: T;
}

export interface ReinstallBatchRecord<T> {
  task: ReinstallTask<T>;
  result: ReinstallTaskResult<T>;
}

export function createUnstartedReinstallRecord<T>(
  name: string,
  failureKind: ReinstallFailureKind,
  resourceKind?: ResourceKind,
): ReinstallBatchRecord<T> {
  const task: ReinstallTask<T> = {
    name,
    resourceKind,
    remove: async () => undefined,
    install: async () => {
      throw new ReinstallAttemptError(failureKind, "Not started");
    },
  };
  return {
    task,
    result: {
      success: false,
      attempts: 0,
      removed: false,
      stage: "not-started",
      failureKind,
    },
  };
}

export class ReinstallAttemptError extends Error {
  constructor(
    public readonly kind: ReinstallFailureKind,
    message: string,
  ) {
    super(message);
    this.name = "ReinstallAttemptError";
  }
}

const REINSTALL_RETRYABLE_FAILURE_KINDS = new Set<ReinstallFailureKind>([
  "server-error",
  "transport",
]);

export function classifyReinstallFailure(error: unknown): ReinstallFailureKind {
  if (error instanceof ReinstallAttemptError) {
    return error.kind;
  }
  const candidate = error as
    | { kind?: unknown; rootCauseKind?: unknown }
    | undefined;
  if (candidate?.kind === "rate-limit") {
    return "rate-limit";
  }
  const kind = candidate?.rootCauseKind ?? candidate?.kind;
  return typeof kind === "string" &&
    [
      "rate-limit",
      "server-error",
      "transport",
      "sso-required",
      "classic-pat-forbidden",
      "auth-required",
      "not-found",
    ].includes(kind)
    ? (kind as ReinstallFailureKind)
    : "other";
}

export function isReinstallRetryable(kind?: ReinstallFailureKind): boolean {
  return !!kind && REINSTALL_RETRYABLE_FAILURE_KINDS.has(kind);
}

export async function runReinstallTask<T>(
  task: ReinstallTask<T>,
  options: ReinstallRunOptions = {},
): Promise<ReinstallTaskResult<T>> {
  if (!task.exclusive) {
    return runClaimedReinstallTask(task, options);
  }
  try {
    return await task.exclusive(() => runClaimedReinstallTask(task, options));
  } catch (error) {
    // Only acquiring can throw; the task itself reports its own failures.
    return {
      success: false,
      attempts: options.initialAttempts ?? 0,
      removed: options.alreadyRemoved === true,
      stage: "not-started",
      failureKind: "other",
      error,
    };
  }
}

interface ReinstallRunOptions {
  skipRemoval?: boolean;
  alreadyRemoved?: boolean;
  initialAttempts?: number;
  automaticRetries?: number;
}

async function runClaimedReinstallTask<T>(
  task: ReinstallTask<T>,
  options: ReinstallRunOptions,
): Promise<ReinstallTaskResult<T>> {
  let removed = options.alreadyRemoved === true;
  let attempts = options.initialAttempts ?? 0;
  let held: HeldCopy | undefined;
  if (!options.skipRemoval) {
    try {
      // Without a held copy nothing is removed.
      held = await task.preserve?.();
      await task.remove();
      removed = true;
    } catch (error) {
      await held?.discard().catch(() => undefined);
      return {
        success: false,
        attempts,
        removed,
        stage: "remove",
        failureKind: classifyReinstallFailure(error),
        error,
      };
    }
  }

  const maximumAttempts = attempts + 1 + (options.automaticRetries ?? 1);
  while (attempts < maximumAttempts) {
    attempts++;
    try {
      const value = await task.install();
      // The new copy is complete; a leftover hold only costs disk space.
      await held?.discard().catch(() => undefined);
      return {
        success: true,
        attempts,
        removed,
        stage: "complete",
        value,
      };
    } catch (error) {
      const failureKind = classifyReinstallFailure(error);
      if (!isReinstallRetryable(failureKind) || attempts >= maximumAttempts) {
        const failed: ReinstallTaskResult<T> = {
          success: false,
          attempts,
          removed,
          stage: "install",
          failureKind,
          error,
        };
        if (held) {
          try {
            await held.restore();
            failed.removed = false;
            failed.restored = true;
          } catch (restoreError) {
            failed.heldAt = held.location;
            failed.restoreError = restoreError;
          }
        }
        return failed;
      }
    }
  }

  throw new Error("Unreachable reinstall attempt state");
}

export async function runReinstallBatch<T>(
  tasks: readonly ReinstallTask<T>[],
  options: {
    isCancellationRequested?: () => boolean;
    onProgress?: (task: ReinstallTask<T>, index: number) => void;
  } = {},
): Promise<ReinstallBatchRecord<T>[]> {
  const records: ReinstallBatchRecord<T>[] = [];
  for (let index = 0; index < tasks.length; index++) {
    const task = tasks[index];
    if (options.isCancellationRequested?.()) {
      records.push(
        ...tasks.slice(index).map((unstartedTask) => ({
          task: unstartedTask,
          result: {
            success: false,
            attempts: 0,
            removed: false,
            stage: "not-started" as const,
            failureKind: "cancelled" as const,
          },
        })),
      );
      break;
    }
    options.onProgress?.(task, index);
    const result = await runReinstallTask(task);
    records.push({ task, result });
    if (result.failureKind === "rate-limit") {
      records.push(
        ...tasks.slice(index + 1).map((unstartedTask) => ({
          task: unstartedTask,
          result: {
            success: false,
            attempts: 0,
            removed: false,
            stage: "not-started" as const,
            failureKind: "rate-limit" as const,
          },
        })),
      );
      break;
    }
  }
  return records;
}

export async function retryReinstallBatch<T>(
  records: readonly ReinstallBatchRecord<T>[],
): Promise<ReinstallBatchRecord<T>[]> {
  if (records.some((record) => record.result.failureKind === "rate-limit")) {
    return [...records];
  }
  const retried: ReinstallBatchRecord<T>[] = [];
  let rateLimited = false;
  for (const record of records) {
    if (
      rateLimited ||
      record.result.stage !== "install" ||
      !isReinstallRetryable(record.result.failureKind)
    ) {
      retried.push(record);
      continue;
    }
    const result = await runReinstallTask(record.task, {
      // A restored copy is held and removed again, so a second failure keeps it too.
      skipRemoval: !record.result.restored,
      alreadyRemoved: record.result.removed,
      initialAttempts: record.result.attempts,
      automaticRetries: 0,
    });
    retried.push({ task: record.task, result });
    rateLimited = result.failureKind === "rate-limit";
  }
  return retried;
}

export interface IndexRefreshRecoveryOptions {
  /** Set by callers that await this decision inside a batch or an automatic flow. */
  suppressRecoveryPrompt: boolean;
  message: string;
  refreshLabel: string;
  declineLabel: string;
  showPrompt: (
    message: string,
    ...items: string[]
  ) => PromiseLike<string | undefined>;
}

/**
 * A non-modal notification only settles once it is answered, so awaiting one on
 * behalf of a batch or background caller can hold that caller forever.
 */
export async function decideIndexRefreshRecovery(
  options: IndexRefreshRecoveryOptions,
): Promise<IndexRefreshRecoveryDecision> {
  if (options.suppressRecoveryPrompt) {
    return "skipped";
  }
  const choice = await options.showPrompt(
    options.message,
    options.refreshLabel,
    options.declineLabel,
  );
  return choice === options.refreshLabel ? "refresh" : "declined";
}
