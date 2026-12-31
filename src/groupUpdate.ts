// "Update changed only" for one resource group: read-only check, confirmation, then apply.
// The UI and the per-item work are injected, so this stays testable without `vscode`.

import type { ChangeClassification, ChangeState } from "./changedUpdates";
import { classifyReinstallFailure, type ReinstallFailureKind } from "./reinstallRecovery";

export interface GroupUpdateItem {
  name: string;
  classify(): Promise<ChangeClassification>;
  /** Replaces one copy with the revision that was checked. */
  apply(
    classification: ChangeClassification,
    overwrite: boolean,
    isCancelled: () => boolean,
  ): Promise<ApplyOutcome>;
  /** Records the version of a copy that already equals upstream. */
  record?(classification: ChangeClassification): Promise<void>;
}

export type ApplyOutcome =
  /** Updated; `backup` is where an overwritten copy was kept. */
  | { status: "updated"; backup?: string }
  /** Not touched because it changed meanwhile or cannot be updated here. */
  | { status: "skipped"; reason: string }
  | { status: "failed"; reason: string; error?: unknown };

/** What a failed group update reports: counts and fixed failure kinds only. */
export interface GroupUpdateFailureReport {
  updated: number;
  latest: number;
  skipped: number;
  failureKinds: ReinstallFailureKind[];
}

export interface GroupUpdateUi {
  progress<T>(
    title: string,
    task: (
      report: (message: string) => void,
      isCancelled: () => boolean,
    ) => Promise<T>,
  ): Promise<T>;
  /** A modal question; false when dismissed. `keep` is listed first so Enter keeps the files. */
  confirm(message: string, detail: string, button: string, keep?: string): Promise<boolean>;
  /** Fire and forget: nothing waits for an answer. `report` offers a bug report. */
  notify(
    level: "info" | "warning",
    message: string,
    report?: GroupUpdateFailureReport,
  ): void;
}

export interface GroupUpdateSummary {
  cancelled: boolean;
  updated: string[];
  latest: string[];
  keptEdited: string[];
  notCompared: string[];
  /** Local, built-in, read-only or disabled items: counted only. */
  notTargeted: string[];
  skipped: Array<{ name: string; reason: string }>;
  failed: Array<{ name: string; reason: string }>;
  backups: string[];
}

const ABORTING_FAILURES = new Set<ReinstallFailureKind>([
  "rate-limit",
  "transport",
  "auth-required",
  "sso-required",
  "classic-pat-forbidden",
]);

function listNames(names: readonly string[], ja: boolean): string {
  const shown = names.slice(0, 10).join(", ");
  return names.length > 10
    ? `${shown}${ja ? ` ほか ${names.length - 10} 件` : ` and ${names.length - 10} more`}`
    : shown;
}

function causeText(kind: ReinstallFailureKind, ja: boolean): string {
  switch (kind) {
    case "rate-limit":
      return ja ? "GitHub のレート制限" : "GitHub rate limit";
    case "transport":
      return ja ? "GitHub に接続できません" : "GitHub could not be reached";
    default:
      return ja ? "GitHub の認証が必要です" : "GitHub authentication is required";
  }
}

export async function runGroupUpdate(
  items: readonly GroupUpdateItem[],
  ui: GroupUpdateUi,
  label: string,
  ja: boolean,
): Promise<GroupUpdateSummary> {
  const summary: GroupUpdateSummary = {
    cancelled: false,
    updated: [],
    latest: [],
    keptEdited: [],
    notCompared: [],
    notTargeted: [],
    skipped: [],
    failed: [],
    backups: [],
  };
  let abort: ReinstallFailureKind | undefined;
  const failureKinds: ReinstallFailureKind[] = [];
  const checked = await ui.progress(
    ja ? `${label} の変更を確認中...` : `Checking changes in ${label}...`,
    async (report, isCancelled) => {
      const results: Array<{ item: GroupUpdateItem; result: ChangeClassification }> = [];
      for (const [index, item] of items.entries()) {
        if (isCancelled()) {
          summary.cancelled = true;
          break;
        }
        report(`${item.name} (${index + 1}/${items.length})`);
        const result = await item.classify().catch(
          (error): ChangeClassification => ({ state: "failed", error }),
        );
        const kind = result.error ? classifyReinstallFailure(result.error) : undefined;
        if (kind && ABORTING_FAILURES.has(kind)) {
          abort = kind;
          break;
        }
        results.push({ item, result });
      }
      return results;
    },
  );
  if (abort) {
    ui.notify(
      "warning",
      ja
        ? `確認できないため中止しました（${causeText(abort, ja)}）。何も変更していません。`
        : `Stopped because changes could not be checked (${causeText(abort, ja)}). Nothing was changed.`,
    );
    summary.cancelled = true;
    return summary;
  }
  if (summary.cancelled) {
    return summary;
  }

  const of = (state: ChangeState) => checked.filter(({ result }) => result.state === state);
  for (const state of ["latest", "record-only"] as const) {
    for (const { item, result } of of(state)) {
      summary.latest.push(item.name);
      if (state === "record-only") {
        await item.record?.(result).catch(() => undefined);
      }
    }
  }
  summary.notTargeted.push(
    ...[...of("local"), ...of("excluded")].map(({ item }) => item.name),
  );
  for (const [state, reason] of [
    ["removed", ja ? "配布元にない" : "no longer upstream"],
    ["broken-record", ja ? "版の記録が壊れている" : "unreadable version record"],
    [
      "converted",
      ja
        ? "変換して保存するため一括更新の対象外です（入れ直すにはアンインストールしてからインストール）"
        : "converted at install, so not updated here (uninstall, then install it again)",
    ],
  ] as const) {
    summary.skipped.push(...of(state).map(({ item }) => ({ name: item.name, reason })));
  }
  summary.skipped.push(
    ...of("reassigned").map(({ item, result }) => ({
      name: item.name,
      reason: ja
        ? `配布元で ${result.reassignedTo} に変わっています`
        : `now ${result.reassignedTo} upstream`,
    })),
  );
  summary.failed.push(
    ...of("failed").map(({ item }) => ({
      name: item.name,
      reason: ja ? "確認に失敗" : "check failed",
    })),
  );

  const changed = of("changed");
  const edited = of("edited");
  const uncomparable = of("uncomparable");
  const plan: Array<{ item: GroupUpdateItem; result: ChangeClassification; overwrite: boolean }> = [];
  if (changed.length) {
    const confirmed = await ui.confirm(
      ja
        ? `${label}: 変わった ${changed.length} 件を更新しますか？`
        : `${label}: update ${changed.length} changed item(s)?`,
      listNames(changed.map(({ item }) => item.name), ja),
      ja ? "更新" : "Update",
    );
    if (!confirmed) {
      summary.cancelled = true;
      return summary;
    }
    plan.push(...changed.map((entry) => ({ ...entry, overwrite: false })));
  }
  if (edited.length) {
    const confirmed = await ui.confirm(
      ja
        ? `${edited.length} 件は編集されています。配布元の内容で上書きしますか？`
        : `${edited.length} item(s) have local edits. Overwrite them with the upstream version?`,
      `${listNames(edited.map(({ item }) => item.name), ja)}\n\n${
        ja ? "上書き前の内容は控えに残します。" : "The current content is kept as a backup."
      }`,
      ja ? "上書きして更新" : "Overwrite and Update",
      ja ? "編集したものは残す" : "Keep Edited Items",
    );
    if (confirmed) {
      plan.push(...edited.map((entry) => ({ ...entry, overwrite: true })));
    } else {
      summary.keptEdited.push(...edited.map(({ item }) => item.name));
    }
  }
  if (uncomparable.length) {
    const confirmed = await ui.confirm(
      ja
        ? `${uncomparable.length} 件は版の記録がなく比較できません。入れ直しますか？`
        : `${uncomparable.length} item(s) have no version record to compare. Reinstall them?`,
      `${listNames(uncomparable.map(({ item }) => item.name), ja)}\n\n${
        ja ? "今の内容は控えに残します。" : "The current content is kept as a backup."
      }`,
      ja ? "入れ直す" : "Reinstall",
      ja ? "そのまま残す" : "Keep Them",
    );
    if (confirmed) {
      plan.push(...uncomparable.map((entry) => ({ ...entry, overwrite: true })));
    } else {
      summary.notCompared.push(...uncomparable.map(({ item }) => item.name));
    }
  }

  if (plan.length) {
    await ui.progress(
      ja ? `${label} を更新中...` : `Updating ${label}...`,
      async (report, isCancelled) => {
        for (const [index, { item, result, overwrite }] of plan.entries()) {
          if (isCancelled() || abort) {
            summary.skipped.push(
              ...plan.slice(index).map((entry) => ({
                name: entry.item.name,
                reason: abort ? causeText(abort, ja) : ja ? "中止" : "cancelled",
              })),
            );
            break;
          }
          report(`${item.name} (${index + 1}/${plan.length})`);
          const outcome = await item.apply(result, overwrite, isCancelled).catch(
            (error): ApplyOutcome => ({
              status: "failed",
              reason: error instanceof Error ? error.message : String(error),
              error,
            }),
          );
          if (outcome.status === "updated") {
            summary.updated.push(item.name);
            if (outcome.backup) {
              summary.backups.push(outcome.backup);
            }
          } else if (outcome.status === "skipped") {
            summary.skipped.push({ name: item.name, reason: outcome.reason });
          } else {
            summary.failed.push({ name: item.name, reason: outcome.reason });
            const kind = outcome.error ? classifyReinstallFailure(outcome.error) : undefined;
            failureKinds.push(kind ?? "other");
            if (kind && ABORTING_FAILURES.has(kind)) {
              abort = kind;
            }
          }
        }
      },
    );
  }

  ui.notify(
    summary.failed.length ? "warning" : "info",
    describeGroupUpdate(summary, label, ja),
    summary.failed.length
      ? {
          updated: summary.updated.length,
          latest: summary.latest.length,
          skipped: summary.skipped.length,
          failureKinds,
        }
      : undefined,
  );
  return summary;
}

export function describeGroupUpdate(
  summary: GroupUpdateSummary,
  label: string,
  ja: boolean,
): string {
  const parts = [
    ja ? `更新 ${summary.updated.length}` : `${summary.updated.length} updated`,
    ja ? `最新 ${summary.latest.length}` : `${summary.latest.length} up to date`,
  ];
  const add = (count: number, jaText: string, enText: string) => {
    if (count) {
      parts.push(ja ? `${jaText} ${count}` : `${count} ${enText}`);
    }
  };
  add(summary.keptEdited.length, "編集ありで保持", "kept with edits");
  add(summary.notCompared.length, "比較できず保持", "not compared");
  add(summary.skipped.length, "未更新", "not updated");
  add(summary.failed.length, "失敗", "failed");
  add(summary.notTargeted.length, "対象外", "local or read-only");
  const details = [...summary.failed, ...summary.skipped]
    .slice(0, 3)
    .map(({ name, reason }) => `${name}: ${reason}`)
    .join(" / ");
  const backups = summary.backups.length
    ? ja
      ? ` 上書き前の控え: ${summary.backups[0]}${summary.backups.length > 1 ? ` ほか ${summary.backups.length - 1} 件` : ""}`
      : ` Backup: ${summary.backups[0]}${summary.backups.length > 1 ? ` and ${summary.backups.length - 1} more` : ""}`
    : "";
  return `${label}: ${parts.join(ja ? "、" : ", ")}${details ? `。${details}` : ""}${backups}`;
}
