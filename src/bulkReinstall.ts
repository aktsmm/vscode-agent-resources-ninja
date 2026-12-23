// 一括再インストールの進め方。呼び出し側が進捗を出した中で実行し、
// 確認はモーダルだけにする。回答されない通知を待たない。

export type BulkEditState = "clean" | "edited" | "unverified";

/** One bulk operation at a time; a second request is refused, not queued. */
export function createBulkGate(onBusy: () => void) {
  let running = false;
  return async function runExclusive<T>(
    work: () => Promise<T>,
  ): Promise<T | undefined> {
    if (running) {
      onBusy();
      return undefined;
    }
    running = true;
    try {
      return await work();
    } finally {
      running = false;
    }
  };
}

/**
 * True when upstream could not be read for a reason that a later attempt may
 * fix (network, rate limit, server or auth error). A missing path or commit is
 * permanent, so it stays an ordinary "cannot verify".
 */
export function isUnverifiableNow(error: unknown): boolean {
  const candidate = error as { name?: unknown; status?: unknown } | undefined;
  return !(
    candidate?.name === "RevisionPathMissingError" ||
    candidate?.status === 404 ||
    candidate?.status === 422
  );
}

export interface BulkPlanSteps<T> {
  isCancelled(): boolean;
  /** Refreshes whatever an index update can bring back. */
  refreshMissing(items: readonly T[]): Promise<void>;
  findReassigned(item: T): Promise<string | undefined>;
  /** Modal. */
  confirmReassigned(
    entries: Array<{ item: T; reassignedTo: string }>,
  ): Promise<boolean>;
  checkEdits(
    item: T,
    index: number,
    total: number,
  ): Promise<{ state: BulkEditState; error?: unknown }>;
  /** Modal. `undefined` cancels the whole run. */
  confirmEdited(
    entries: Array<{ item: T; state: BulkEditState }>,
  ): Promise<"overwrite" | "skip" | undefined>;
}

export type BulkPlan<T> =
  | { status: "ready"; targets: T[]; held: T[]; skipped: T[] }
  | { status: "cancelled" }
  | { status: "unverifiable"; item: T; error: unknown };

/** Everything that happens before the first copy is touched. */
export async function planBulkReinstall<T>(
  items: readonly T[],
  steps: BulkPlanSteps<T>,
): Promise<BulkPlan<T>> {
  await steps.refreshMissing(items);
  if (steps.isCancelled()) {
    return { status: "cancelled" };
  }

  const reassigned: Array<{ item: T; reassignedTo: string }> = [];
  for (const item of items) {
    const reassignedTo = await steps.findReassigned(item);
    if (steps.isCancelled()) {
      return { status: "cancelled" };
    }
    if (reassignedTo) {
      reassigned.push({ item, reassignedTo });
    }
  }
  const held =
    reassigned.length > 0 && !(await steps.confirmReassigned(reassigned))
      ? reassigned.map((entry) => entry.item)
      : [];
  let targets = items.filter((item) => held.indexOf(item) < 0);

  const flagged: Array<{ item: T; state: BulkEditState }> = [];
  for (let index = 0; index < targets.length; index++) {
    const checked = await steps.checkEdits(targets[index], index, targets.length);
    if (steps.isCancelled()) {
      return { status: "cancelled" };
    }
    if (checked.error !== undefined && isUnverifiableNow(checked.error)) {
      return {
        status: "unverifiable",
        item: targets[index],
        error: checked.error,
      };
    }
    if (checked.state !== "clean") {
      flagged.push({ item: targets[index], state: checked.state });
    }
  }
  let skipped: T[] = [];
  if (flagged.length > 0) {
    const choice = await steps.confirmEdited(flagged);
    if (!choice) {
      return { status: "cancelled" };
    }
    if (choice === "skip") {
      skipped = flagged.map((entry) => entry.item);
      targets = targets.filter((item) => skipped.indexOf(item) < 0);
    }
  }
  return { status: "ready", targets, held, skipped };
}

export interface BulkRunSteps<T, R> {
  isCancelled(): boolean;
  isQuotaLow(): boolean;
  report(item: T, index: number, total: number): void;
  /** `undefined` leaves the item out of the results (nothing to reinstall). */
  runOne(item: T): Promise<R | undefined>;
  unstarted(item: T, kind: "rate-limit" | "cancelled"): R | undefined;
  isRateLimited(record: R): boolean;
}

export interface BulkRunResult<R> {
  records: R[];
  completed: number;
  cancelled: boolean;
  rateLimited: boolean;
}

export async function runBulkItems<T, R>(
  targets: readonly T[],
  steps: BulkRunSteps<T, R>,
): Promise<BulkRunResult<R>> {
  const records: R[] = [];
  let completed = 0;
  let cancelled = false;
  let rateLimited = false;
  for (const item of targets) {
    if (steps.isCancelled()) {
      cancelled = true;
      break;
    }
    if (steps.isQuotaLow()) {
      rateLimited = true;
      break;
    }
    steps.report(item, completed, targets.length);
    const record = await steps.runOne(item);
    completed++;
    if (record !== undefined) {
      records.push(record);
      if (steps.isRateLimited(record)) {
        rateLimited = true;
        break;
      }
    }
  }
  if (cancelled || rateLimited) {
    for (const item of targets.slice(completed)) {
      const record = steps.unstarted(
        item,
        rateLimited ? "rate-limit" : "cancelled",
      );
      if (record !== undefined) {
        records.push(record);
      }
    }
  }
  return { records, completed, cancelled, rateLimited };
}
