import * as path from "node:path";
import * as vscode from "vscode";
import {
  classifyRevision,
  parseSourceRevision,
  RevisionPathMissingError,
  type RevisionTarget,
  type SourceRevision,
} from "./resourceRevision";
import type { InstalledSkillScanResult } from "./skillInstaller";
import type { WorkspaceUpdateTarget } from "./workspaceSkillUpdateUi";

/**
 * True when a document lives at or below the skill folder. Only a real parent
 * segment counts as leaving it, so a file named `..notes` inside it stays inside.
 */
export function isDocumentInsideDirectory(
  directoryFsPath: string,
  documentFsPath: string,
): boolean {
  const normalize = (value: string): string =>
    process.platform === "win32" ? value.toLowerCase() : value;
  const relative = path.relative(
    normalize(path.resolve(directoryFsPath)),
    normalize(path.resolve(documentFsPath)),
  );
  return (
    relative === "" ||
    (relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative))
  );
}

export interface WorkspaceUpdateCheckDependencies {
  scan(workspace: vscode.Uri): Promise<InstalledSkillScanResult>;
  resolve(target: RevisionTarget): Promise<SourceRevision>;
  resolveMissingBaseline?(
    meta: InstalledSkillScanResult["metas"][number],
  ): Promise<SourceRevision | undefined>;
  /** The new name or path when upstream renamed or replaced the installed skill. */
  findReassignment?(
    meta: InstalledSkillScanResult["metas"][number],
  ): Promise<string | undefined>;
  /** Rejection only: true when a later update can never be applied at this location. */
  isBlockedLocation?(workspaceFsPath: string, targetFsPath: string): boolean;
  isRateLimit(error: unknown): boolean;
  /** True when the check should stop instead of spending the last of the quota. */
  isQuotaLow?(): boolean;
  isCancelled(): boolean;
  log(message: string, error?: unknown): void;
}

export interface WorkspaceUpdateCheckSummary {
  targets: WorkspaceUpdateTarget[];
  /** Remote skills that could not be compared: no baseline, upstream path gone, or a failed request. */
  unverified: number;
  /** Skills with no upstream by design. They are never a problem to report. */
  localOnly: number;
  /** Changed upstream, but the location can never be updated by the extension (synchronized folder). */
  blockedByLocation: WorkspaceUpdateTarget[];
  /** Upstream path gone: removed or renamed, so no update can be offered. */
  missingUpstream?: InstalledSkillScanResult["metas"];
  scanLimited: boolean;
  upToDate: number;
  /** False when a scan or request failed, so the 14-day clock must not advance. */
  complete: boolean;
  rateLimited: boolean;
}

const MAX_LISTED_NAMES = 3;

function listNames(targets: readonly WorkspaceUpdateTarget[], ja: boolean): string {
  const names = targets.slice(0, MAX_LISTED_NAMES).map((target) => target.label);
  const rest = targets.length - names.length;
  return rest > 0
    ? `${names.join(", ")}${ja ? ` ほか ${rest} 件` : ` and ${rest} more`}`
    : names.join(", ");
}

export interface WorkspaceUpdateCheckNotices {
  /** Counts in a form that keeps each kind apart. */
  detail: string;
  blocked?: string;
  scanLimited?: string;
  /** Set when something that can be retried or fixed was not checked. */
  unverifiedWarning?: string;
}

/** Wording for each lasting state, so the startup and manual paths cannot drift apart. */
export function describeWorkspaceUpdateCheck(
  summary: WorkspaceUpdateCheckSummary,
  ja: boolean,
): WorkspaceUpdateCheckNotices {
  const parts = ja
    ? [`変更なし ${summary.upToDate} 件`, `確認できない ${summary.unverified} 件`, `自作 ${summary.localOnly} 件`]
    : [`${summary.upToDate} unchanged`, `${summary.unverified} not checkable`, `${summary.localOnly} local-only`];
  if (summary.blockedByLocation.length) {
    parts.push(ja
      ? `同期フォルダのため更新不可 ${summary.blockedByLocation.length} 件`
      : `${summary.blockedByLocation.length} in a synchronized folder`);
  }
  const notices: WorkspaceUpdateCheckNotices = {
    detail: parts.join(ja ? "、" : ", "),
  };
  if (summary.blockedByLocation.length) {
    const names = listNames(summary.blockedByLocation, ja);
    notices.blocked = ja
      ? `配布元に変更がある skill があります: ${names}。同期フォルダ（OneDrive など）にあるため、拡張機能からは更新できません。同期の外へコピーして更新するか、手動で入れ直してください。`
      : `Upstream changed for: ${names}. They are in a synchronized folder (such as OneDrive), so the extension cannot update them. Copy them outside the synced folder to update, or reinstall manually.`;
  }
  if (summary.scanLimited) {
    notices.scanLimited = ja
      ? "フォルダの階層が深いため、一部の skill を検出できていない可能性があります。該当する skill を浅い階層へ移すと確認できます。"
      : "Some skills may not have been found because their folders are nested too deep. Move them to a shallower folder to include them in the check.";
  }
  if (summary.unverified > 0 || !summary.complete || summary.rateLimited) {
    notices.unverifiedWarning = ja
      ? `一部の skill は確認できませんでした（確認不能 ${summary.unverified} 件）。確認済み候補のみを表示します。後で手動で再確認してください。`
      : `Some skills could not be checked (${summary.unverified} not checkable). Only checked candidates are shown; retry manually later.`;
  }
  return notices;
}

/**
 * Compares every installed remote skill's recorded baseline with upstream.
 * Only a changed object under the same repository, ref and path is a candidate;
 * the check never writes anything.
 */
export async function findChangedWorkspaceSkills(
  workspaces: readonly vscode.Uri[],
  deps: WorkspaceUpdateCheckDependencies,
  includeMissingBaseline = false,
): Promise<WorkspaceUpdateCheckSummary> {
  const summary: WorkspaceUpdateCheckSummary = {
    targets: [],
    unverified: 0,
    localOnly: 0,
    blockedByLocation: [],
    scanLimited: false,
    upToDate: 0,
    complete: true,
    rateLimited: false,
  };
  const seen = new Set<string>();

  for (const workspace of workspaces) {
    if (summary.rateLimited || deps.isCancelled()) {
      summary.complete = false;
      break;
    }
    const scan = await deps.scan(workspace);
    if (deps.isCancelled()) {
      summary.complete = false;
      break;
    }
    if (!scan.complete) {
      // Only the depth limit is lasting; any other failure may pass on a later run. The listed codes
      // are capped, so the uncapped depth-limit count is what proves nothing else was omitted.
      const depthLimitOnly =
        scan.errorCount > 0 &&
        scan.errors.every((error) => error === "depth-limit") &&
        (scan.errors.length === scan.errorCount ||
          scan.depthLimitCount === scan.errorCount);
      if (depthLimitOnly) {
        summary.scanLimited = true;
      } else {
        summary.complete = false;
        deps.log("[Workspace update] Installed skill scan was incomplete");
      }
    }

    for (const meta of scan.metas) {
      if (summary.rateLimited || deps.isCancelled()) {
        summary.complete = false;
        break;
      }
      if (deps.isQuotaLow?.()) {
        summary.rateLimited = true;
        summary.complete = false;
        break;
      }
      const baseline = parseSourceRevision(meta.sourceRevision);
      const hasNoRecordedBaseline =
        meta.sourceRevision === undefined || meta.sourceRevision === null;
      const skillFile = typeof meta.skillFilePath === "string" ? meta.skillFilePath : "";
      const remotePath = typeof meta.remotePath === "string"
        ? meta.remotePath.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "")
        : undefined;
      // The scan has already normalized the source, so this is the local-only case of it.
      // A recorded baseline means it once had an upstream, so that stays "unverified".
      if (meta.source === "local" && !remotePath && hasNoRecordedBaseline) {
        summary.localOnly++;
        continue;
      }
      if (
        !skillFile ||
        meta.reinstallDisabled === true ||
        meta.incomplete === true ||
        !meta.source ||
        meta.source === "local" ||
        meta.source === "unknown" ||
        !remotePath ||
        (baseline && remotePath !== baseline.remotePath)
      ) {
        summary.unverified++;
        continue;
      }
      if (
        !baseline &&
        (!includeMissingBaseline ||
          !hasNoRecordedBaseline ||
          !deps.resolveMissingBaseline)
      ) {
        summary.unverified++;
        continue;
      }

      const target = path.dirname(skillFile);
      const key = process.platform === "win32" ? target.toLowerCase() : target;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);

      try {
        const current = baseline
          ? await deps.resolve({
              owner: baseline.owner,
              repo: baseline.repo,
              branch: baseline.ref,
              remotePath: baseline.remotePath,
            })
          : await deps.resolveMissingBaseline?.(meta);
        if (deps.isCancelled()) {
          summary.complete = false;
          break;
        }
        if (!current) {
          summary.unverified++;
          continue;
        }
        const status = baseline ? classifyRevision(baseline, current) : "changed";
        if (status === "changed") {
          const reassignedTo = await deps.findReassignment?.(meta);
          const candidate: WorkspaceUpdateTarget = {
            workspace,
            target: vscode.Uri.file(target),
            label: typeof meta.name === "string" && meta.name ? meta.name : path.basename(target),
            ...(reassignedTo ? { reassignedTo } : {}),
            ...(baseline
              ? {}
              : { initialRevision: current, sourceId: meta.source }),
          };
          if (deps.isBlockedLocation?.(path.resolve(workspace.fsPath), path.resolve(target))) {
            summary.blockedByLocation.push(candidate);
          } else {
            summary.targets.push(candidate);
          }
        } else if (status === "unchanged") {
          summary.upToDate++;
        } else {
          summary.unverified++;
        }
      } catch (error) {
        if (deps.isCancelled()) {
          summary.complete = false;
          break;
        }
        if (error instanceof RevisionPathMissingError) {
          summary.unverified++;
          (summary.missingUpstream ??= []).push(meta);
        } else if (deps.isRateLimit(error)) {
          summary.rateLimited = true;
          summary.complete = false;
        } else {
          summary.complete = false;
          summary.unverified++;
          deps.log("[Workspace update] Revision check failed", error);
        }
      }
    }
  }
  return summary;
}
