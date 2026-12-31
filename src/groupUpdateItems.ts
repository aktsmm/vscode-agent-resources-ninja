// Installed resources as "update changed only" items: classification against upstream, and
// applying the checked revision (staged folder swap for skills, verified single-file write).

import * as path from "path";
import * as vscode from "vscode";
import { classifyForUpdate, type ChangeClassification } from "./changedUpdates";
import type { ApplyOutcome, GroupUpdateItem } from "./groupUpdate";
import { encodeGitHubPathForUrl, encodeGitRefForPath } from "./gitHubRefSafety";
import { isJapanese } from "./i18n";
import {
  findReassignment,
  locateInstalledResource,
  type InstalledUpstreamMeta,
  type InstalledUpstreamOptions,
} from "./installedUpstream";
import { isOpenDocumentWithin } from "./pathSafety";
import { getResourceMetadataPath } from "./resourceKinds";
import {
  matchesGitBlob,
  parseSourceRevision,
  type RevisionFile,
  type RevisionTarget,
  type SourceRevision,
} from "./resourceRevision";
import { captureSingleFile, updateSingleFile } from "./singleFileReplace";
import { fetchFileBytes, stripSkillMetaLocalPaths } from "./skillInstaller";
import { getResourceKind, type ResourceKind, type Skill, type SkillIndex } from "./skillIndex";
import { detectLocalEdits } from "./uninstallPolicy";
import {
  applyWorkspaceSkillUpdate,
  discardWorkspaceSkillUpdate,
  prepareWorkspaceSkillUpdate,
  type DirtyDocumentGuard,
} from "./workspaceSkillUpdate";

/** Kinds whose installed copy can be compared with upstream. */
export const COMPARABLE_UPDATE_KINDS: ReadonlySet<ResourceKind> = new Set([
  "skill",
  "agent",
  "prompt",
  "instruction",
  "cursor-rule",
]);

export interface GroupUpdateTarget {
  name: string;
  kind: ResourceKind;
  fullPath: string | undefined;
  /** The scope root the item belongs to. */
  rootFsPath: string;
  /** Built-in and read-only copies are counted, never written. */
  readOnly?: boolean;
  /** The folder of a skill, or the file itself. */
  targetUri?: vscode.Uri;
  isDirectory?: boolean;
}

export interface GroupUpdateContext {
  index: SkillIndex;
  indexResources: readonly Skill[];
  findSkill(meta: Record<string, unknown>): Skill | undefined;
  resolve(target: RevisionTarget): Promise<SourceRevision>;
  listFiles(revision: SourceRevision): Promise<RevisionFile[]>;
  upstream: InstalledUpstreamOptions;
  token: string | undefined;
  /** Kept single-file copies: `pending` until verified, `kept` after an overwrite. */
  backups: { pending: string; kept: string };
  getSkillsRoots(): Promise<readonly vscode.Uri[]>;
  guard: DirtyDocumentGuard;
  workspaceFolders: readonly vscode.Uri[];
}

type Meta = Record<string, unknown> & {
  name?: string;
  source?: string;
  remotePath?: string;
  installedAt?: string;
  sourceRevision?: unknown;
  customWhenToUse?: string;
  reinstallDisabled?: boolean;
  incomplete?: boolean;
};

async function readMeta(fullPath: string, kind: ResourceKind): Promise<Meta | undefined> {
  try {
    const bytes = await vscode.workspace.fs.readFile(
      vscode.Uri.file(getResourceMetadataPath(fullPath, kind)),
    );
    const value: unknown = JSON.parse(Buffer.from(bytes).toString("utf8").replace(/^\uFEFF/, ""));
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Meta)
      : undefined;
  } catch {
    return undefined;
  }
}

function hasUnsaved(uri: vscode.Uri): boolean {
  return vscode.workspace.textDocuments.some(
    (document) =>
      document.isDirty &&
      document.uri.scheme === "file" &&
      isOpenDocumentWithin(uri.fsPath, document.uri.fsPath),
  );
}

function blockedReasonText(reason: string): string {
  const ja = isJapanese();
  const known: Record<string, [string, string]> = {
    "known-synchronized-location": ["同期フォルダ内のスキルは入れ替えません", "skills in synchronized folders are not swapped"],
    "network-location": ["ネットワーク上の場所は対象外です", "network locations are not updated"],
    "different-volume": ["別のドライブは対象外です", "other drives are not updated"],
    "linked-or-invalid-directory": ["リンク経由の場所は対象外です", "linked folders are not updated"],
    "linked-or-special-entry": ["リンクを含むため対象外です", "it contains links"],
    "pending-recovery": ["中断した更新が残っています（コマンド「中断した更新を確認」）", "an interrupted update is pending (see Review Interrupted Updates)"],
    "update-in-progress": ["別の操作が書き換え中です", "another operation is changing it"],
    "dirty-or-unknown-document": ["未保存の編集があります", "it has unsaved edits"],
    "remote-extension-host": ["リモート環境は対象外です", "remote environments are not supported"],
  };
  const text = known[reason];
  return text ? text[ja ? 0 : 1] : ja ? `更新できません（${reason}）` : `not updatable (${reason})`;
}

export function createGroupUpdateItem(
  input: GroupUpdateTarget,
  loadContext: () => Promise<GroupUpdateContext>,
): GroupUpdateItem {
  const { name, kind, fullPath, targetUri, isDirectory } = input;
  let meta: Meta | undefined;

  const classify = async (): Promise<ChangeClassification> => {
    if (input.readOnly) {
      return { state: "excluded" };
    }
    if (!fullPath || !targetUri) {
      return { state: "local" };
    }
    meta = await readMeta(fullPath, kind);
    const source = meta?.source?.trim();
    if (!meta || !source || source === "local" || source === "unknown") {
      return { state: "local" };
    }
    const context = await loadContext();
    const indexed =
      kind === "skill"
        ? context.findSkill(meta)
        : context.indexResources.find(
            (resource) =>
              getResourceKind(resource) === kind &&
              resource.source === source &&
              resource.path === meta?.remotePath,
          );
    const upstreamMeta: InstalledUpstreamMeta = {
      name: meta.name || name,
      source,
      remotePath: meta.remotePath,
      installedAt: meta.installedAt,
      sourceRevision: meta.sourceRevision,
    };
    // A recorded copy can be checked without its index entry (a stale index), but not from a
    // source that is no longer registered.
    const location = context.index.sources.some((entry) => entry.id === source)
      ? await locateInstalledResource(context.index, upstreamMeta, context.upstream)
      : undefined;
    return classifyForUpdate({
      meta,
      // Claude rules are converted at install (applyTo to paths), so upstream bytes differ.
      converted: kind === "instruction" && /[\\/]\.claude[\\/]rules[\\/]/i.test(fullPath),
      target: location && {
        owner: location.owner,
        repo: location.repo,
        branch: location.ref,
        remotePath: location.path,
      },
      unsaved: hasUnsaved(targetUri),
      findReassignment: () =>
        findReassignment(
          context.index,
          upstreamMeta,
          indexed && getResourceKind(indexed) === "skill" ? indexed.name : undefined,
          context.upstream,
        ),
      resolveCurrent: (target) => context.resolve(target),
      detectEdits: (revision) =>
        detectLocalEdits({
          target: targetUri,
          isDirectory: !!isDirectory,
          revision,
          listFiles: context.listFiles,
          countDeletions: true,
        }),
    });
  };

  const applyFolder = async (
    classification: ChangeClassification,
    overwrite: boolean,
    isCancelled: () => boolean,
  ): Promise<ApplyOutcome> => {
    const context = await loadContext();
    const folder = targetUri!;
    const workspace = context.workspaceFolders.find((candidate) => {
      const relative = path.relative(candidate.fsPath, folder.fsPath);
      return !!relative && !relative.startsWith("..") && !path.isAbsolute(relative);
    });
    const prepared = await prepareWorkspaceSkillUpdate({
      workspace: workspace ?? vscode.Uri.file(path.dirname(folder.fsPath)),
      scope: workspace ? undefined : "user",
      target: folder,
      getSkillsRoots: context.getSkillsRoots,
      token: context.token,
      forceReplace: overwrite,
      initialRevision: classification.baseline ? undefined : classification.current,
      sourceId: meta?.source,
    });
    if (prepared.status === "unchanged") {
      return { status: "skipped", reason: isJapanese() ? "最新でした" : "already up to date" };
    }
    if (prepared.status !== "ready") {
      return prepared.failureKind === "rate-limit"
        ? {
            status: "failed",
            reason: isJapanese() ? "GitHub のレート制限" : "GitHub rate limit",
            error: { kind: "rate-limit" },
          }
        : { status: "skipped", reason: blockedReasonText(prepared.reason) };
    }
    const candidate = prepared.candidate;
    if (candidate.localChanges.length > 0 && !overwrite) {
      await discardWorkspaceSkillUpdate(candidate);
      return { status: "skipped", reason: isJapanese() ? "編集があります" : "it has local edits" };
    }
    const result = await applyWorkspaceSkillUpdate(
      candidate,
      {
        candidateId: candidate.id,
        mode: overwrite ? "single" : "bulk",
        overwriteLocalChanges: overwrite,
        // The dialog promised a backup, also for a copy without a version record.
        keepBackup: overwrite,
        isCancelled,
      },
      context.guard,
    );
    if (result.status === "updated") {
      return { status: "updated", backup: result.backup?.fsPath };
    }
    if (result.status === "blocked") {
      await discardWorkspaceSkillUpdate(candidate);
      return { status: "skipped", reason: result.notice ?? blockedReasonText(result.reason) };
    }
    return {
      status: "failed",
      reason: result.backup
        ? `${result.reason} (${result.backup.fsPath})`
        : result.reason,
    };
  };

  const applyFile = async (
    classification: ChangeClassification,
    overwrite: boolean,
    isCancelled: () => boolean,
  ): Promise<ApplyOutcome> => {
    const context = await loadContext();
    const current = classification.current;
    const file = targetUri!;
    if (!current || current.kind !== "blob") {
      return { status: "skipped", reason: isJapanese() ? "単一ファイルではありません" : "not a single file" };
    }
    if (hasUnsaved(file)) {
      return { status: "skipped", reason: blockedReasonText("dirty-or-unknown-document") };
    }
    const raw = `https://raw.githubusercontent.com/${current.owner}/${current.repo}/${encodeGitRefForPath(current.commitSha)}/${encodeGitHubPathForUrl(current.remotePath)}`;
    const api = `https://api.github.com/repos/${current.owner}/${current.repo}/contents/${encodeGitHubPathForUrl(current.remotePath)}?ref=${encodeURIComponent(current.commitSha)}`;
    const bytes = await fetchFileBytes(raw, context.token, api, true);
    if (!matchesGitBlob(bytes, current.contentSha)) {
      return { status: "failed", reason: isJapanese() ? "取得した内容が一致しません" : "the download did not verify" };
    }
    const metadataPath = getResourceMetadataPath(file.fsPath, kind);
    const captured = await captureSingleFile(file.fsPath, metadataPath);
    if (captured.status !== "captured") {
      return { status: "skipped", reason: blockedReasonText(captured.reason === "linked" ? "linked-or-invalid-directory" : captured.reason) };
    }
    // Re-checked against the baseline: the copy may have changed since it was listed.
    if (!overwrite && (!classification.baseline || (await detectLocalEdits({
      target: file,
      isDirectory: false,
      revision: classification.baseline,
      listFiles: context.listFiles,
    })) !== "clean") && !meta?.incomplete) {
      return { status: "skipped", reason: isJapanese() ? "編集があります" : "it has local edits" };
    }
    const nextMeta = {
      ...meta,
      sourceRevision: current,
      installedAt: new Date().toISOString(),
      incomplete: undefined,
    };
    stripSkillMetaLocalPaths(nextMeta);
    const result = await updateSingleFile(
      captured.snapshot,
      { bytes, metadataBytes: Buffer.from(JSON.stringify(nextMeta, null, 2), "utf8") },
      {
        root: input.rootFsPath,
        backupRoot: context.backups.pending,
        keepRoot: overwrite ? context.backups.kept : undefined,
        blocked: () => isCancelled() || hasUnsaved(file),
      },
    );
    switch (result.status) {
      case "updated":
        return { status: "updated", backup: result.backup };
      case "linked":
        return { status: "skipped", reason: blockedReasonText("linked-or-invalid-directory") };
      case "changed":
        return { status: "skipped", reason: isJapanese() ? "確認後に変わりました" : "it changed after the check" };
      case "blocked":
        return {
          status: "skipped",
          reason: isCancelled()
            ? isJapanese() ? "中止" : "cancelled"
            : blockedReasonText("dirty-or-unknown-document"),
        };
      case "restored":
        return { status: "failed", reason: isJapanese() ? "元に戻しました" : "the original was restored" };
      default:
        return {
          status: "failed",
          reason: isJapanese() ? `控えを残しました: ${result.backup}` : `the copy is kept in ${result.backup}`,
        };
    }
  };

  return {
    name,
    classify,
    apply: (classification, overwrite, isCancelled) =>
      isDirectory
        ? applyFolder(classification, overwrite, isCancelled)
        : applyFile(classification, overwrite, isCancelled),
    record: async (classification) => {
      if (!meta || !classification.current || !fullPath) {
        return;
      }
      const nextMeta = { ...meta, sourceRevision: parseSourceRevision(classification.current) };
      stripSkillMetaLocalPaths(nextMeta);
      await vscode.workspace.fs.writeFile(
        vscode.Uri.file(getResourceMetadataPath(fullPath, kind)),
        Buffer.from(JSON.stringify(nextMeta, null, 2), "utf8"),
      );
    },
  };
}
