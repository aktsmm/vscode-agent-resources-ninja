const CHECK_INTERVAL_MS = 14 * 24 * 60 * 60 * 1000;

export type WorkspaceUpdateCheckResult<T> =
  | { status: "not-due" }
  | { status: "cancelled" }
  | { status: "checked"; complete: boolean; value: T };

export interface WorkspaceUpdateScheduleOptions<T> {
  getLastSuccess(): unknown;
  saveLastSuccess(time: number): PromiseLike<void>;
  /**
   * A check that finished but could not cover everything for a lasting reason (for example a skill
   * nested too deep to scan) is not a success, yet repeating it at every startup cannot help.
   */
  getLastStructural?(): unknown;
  saveLastStructural?(time: number | undefined): PromiseLike<void>;
  check(
    includeMissingBaseline?: boolean,
    signal?: AbortSignal,
  ): Promise<{ complete: boolean; value: T; structural?: boolean }>;
  now(): number;
}

function isFreshTimestamp(value: unknown, now: number): boolean {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= now &&
    now - value < CHECK_INTERVAL_MS;
}

export function createWorkspaceUpdateSchedule<T>(
  options: WorkspaceUpdateScheduleOptions<T>,
): {
  run(
    force?: boolean,
    includeMissingBaseline?: boolean,
    signal?: AbortSignal,
  ): Promise<WorkspaceUpdateCheckResult<T>>;
} {
  let pending: Promise<WorkspaceUpdateCheckResult<T>> | undefined;

  return {
    run(force = false, includeMissingBaseline = false, signal) {
      if (signal?.aborted) {
        return Promise.resolve({ status: "cancelled" });
      }
      if (pending) {
        if (force) {
          const queued = pending;
          return new Promise((resolve, reject) => {
            const cancel = () => {
              signal?.removeEventListener("abort", cancel);
              resolve({ status: "cancelled" });
            };
            const resume = () => {
              signal?.removeEventListener("abort", cancel);
              if (!signal?.aborted) {
                this.run(force, includeMissingBaseline, signal).then(resolve, reject);
              }
            };
            signal?.addEventListener("abort", cancel, { once: true });
            if (signal?.aborted) {
              cancel();
            }
            void queued.then(resume, resume);
          });
        }
        return pending;
      }

      const last = options.getLastSuccess();
      const now = options.now();
      if (
        !force &&
        (isFreshTimestamp(last, now) ||
          isFreshTimestamp(options.getLastStructural?.(), now))
      ) {
        return Promise.resolve({ status: "not-due" });
      }

      pending = (async () => {
        const previousStructural = options.getLastStructural?.();
        let result: Awaited<ReturnType<typeof options.check>>;
        try {
          result = await options.check(includeMissingBaseline, signal);
        } catch (error) {
          if (!signal?.aborted) {
            await options.saveLastStructural?.(undefined);
          }
          throw error;
        }
        if (signal?.aborted) {
          return { status: "cancelled" } as const;
        }
        if (result.complete) {
          if (options.saveLastStructural) {
            await options.saveLastStructural(undefined);
          }
          await options.saveLastSuccess(options.now());
        } else if (options.saveLastStructural) {
          await options.saveLastStructural(result.structural ? options.now() : undefined);
        }
        if (signal?.aborted) {
          // The result is never shown, so a back-off recorded for it must not outlive it.
          await options.saveLastStructural?.(
            typeof previousStructural === "number" ? previousStructural : undefined,
          );
          return { status: "cancelled" } as const;
        }
        return {
          status: "checked",
          complete: result.complete,
          value: result.value,
        } as const;
      })().finally(() => {
        pending = undefined;
      });
      return pending;
    },
  };
}
