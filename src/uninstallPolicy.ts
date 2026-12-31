// アンインストールの確認を出すかどうかを決める。
// 設定値・状態・文言は姉妹拡張 Agent Skills Ninja と同じにする。

import * as path from "path";
import * as vscode from "vscode";
import {
  matchesGitBlob,
  type RevisionFile,
  type SourceRevision,
} from "./resourceRevision";
import { isOwnMetadataSidecarFileName } from "./resourceKinds";
import {
  gitBlobSha,
  gitTreeSha,
  isGeneratedLocalPath,
  normalizeTextBytes,
  type GitTreeNode,
} from "./localContent";

export type UninstallConfirmationMode = "auto" | "always" | "never";

/**
 * reinstallable: 配布元から同じ内容を入れ直せる / edited: 編集されている /
 * unavailable: 配布元に無い / unverified: 確認できない
 */
export type UninstallSafety =
  | "reinstallable"
  | "edited"
  | "unavailable"
  | "unverified";

export type LocalEditState = "clean" | "edited" | "unverified";

const MAX_COMPARED_FILES = 2000;
const MAX_LISTED_NAMES = 10;

export function getUninstallConfirmationMode(
  value: unknown,
): UninstallConfirmationMode {
  return value === "always" || value === "never" ? value : "auto";
}

export function needsUninstallConfirmation(
  mode: UninstallConfirmationMode,
  safeties: readonly UninstallSafety[],
  trashAvailable: boolean,
): boolean {
  if (!trashAvailable || mode === "always") {
    return true;
  }
  return mode === "auto" && safeties.some((safety) => safety !== "reinstallable");
}

/** 入れ直せない理由。入れ直せる場合は空。 */
function getLossReason(
  name: string,
  safety: UninstallSafety,
  isJa: boolean,
): string {
  switch (safety) {
    case "edited":
      return isJa
        ? `「${name}」は編集されています。入れ直しても編集内容は戻りません。`
        : `"${name}" has local edits. Reinstalling will not restore them.`;
    case "unavailable":
      return isJa
        ? `「${name}」は配布元にないため、入れ直せません。`
        : `"${name}" is not available from its source and cannot be reinstalled.`;
    case "unverified":
      return isJa
        ? `「${name}」を入れ直せるか確認できませんでした。`
        : `Could not confirm that "${name}" can be reinstalled.`;
    default:
      return "";
  }
}

export function getUninstallConfirmationMessage(
  name: string,
  safety: UninstallSafety,
  isJa: boolean,
): string {
  const reason = getLossReason(name, safety, isJa);
  if (!reason) {
    return isJa
      ? `「${name}」をごみ箱へ移動しますか？`
      : `Move "${name}" to Trash?`;
  }
  return isJa
    ? `${reason}ごみ箱へ移動しますか？`
    : `${reason} Move it to Trash?`;
}

export interface UninstallPrompt {
  message: string;
  detail?: string;
  confirmLabel: string;
  /** 入れ直せるものだけを移動するボタン。複数選択で両方が混ざるときだけ出す。 */
  reinstallableOnlyLabel?: string;
}

/**
 * 確認ダイアログの文言。1 件は理由を示し、複数件は 1 回の確認で入れ直せないものの
 * 名前を示す。ごみ箱が使えないときは完全削除になることを伝える。
 */
export function getUninstallPrompt(
  items: ReadonlyArray<{
    name: string;
    safety: UninstallSafety;
    nested?: readonly string[];
  }>,
  trashAvailable: boolean,
  isJa: boolean,
): UninstallPrompt {
  const single = items.length === 1;
  const lost = items.filter((item) => item.safety !== "reinstallable");
  const listed = lost
    .slice(0, MAX_LISTED_NAMES)
    .map((item) => item.name)
    .join(", ");
  const rest = lost.length - MAX_LISTED_NAMES;
  const more = rest > 0 ? (isJa ? ` ほか ${rest} 件` : ` and ${rest} more`) : "";
  const nested = items
    .flatMap((item) =>
      (item.nested ?? []).map((child) => `${item.name}/${child}`),
    )
    .join(", ");
  const detail = [
    ...(!single && lost.length > 0
      ? [
          isJa
            ? `入れ直せないか、元に戻らない可能性があるもの: ${listed}${more}`
            : `These cannot be restored by reinstalling, or may not be: ${listed}${more}`,
        ]
      : []),
    ...(nested
      ? [
          isJa
            ? `一緒にアンインストールされる内側のスキル: ${nested}`
            : `Nested skills that are uninstalled too: ${nested}`,
        ]
      : []),
    ...(trashAvailable
      ? []
      : [
          // 完全削除の確認は本文で理由が消えるので、1 件のときは詳細に残す
          ...(single && lost.length > 0
            ? [getLossReason(lost[0].name, lost[0].safety, isJa)]
            : []),
          isJa
            ? "この環境ではごみ箱を使えないため、元に戻せません。"
            : "The Trash is not available here, so this cannot be undone.",
        ]),
  ].join("\n");

  const message = !trashAvailable
    ? single
      ? isJa
        ? `「${items[0].name}」を完全に削除しますか？`
        : `Delete "${items[0].name}" permanently?`
      : isJa
        ? `${items.length} 件を完全に削除しますか？`
        : `Delete ${items.length} items permanently?`
    : single
      ? getUninstallConfirmationMessage(items[0].name, items[0].safety, isJa)
      : isJa
        ? `${items.length} 件をごみ箱へ移動しますか？`
        : `Move ${items.length} items to Trash?`;

  return {
    message,
    ...(detail ? { detail } : {}),
    confirmLabel: !trashAvailable
      ? isJa
        ? "完全に削除"
        : "Delete Permanently"
      : !single && lost.length > 0
        ? isJa
          ? "すべて移動"
          : "Move All"
        : isJa
          ? "ごみ箱へ移動"
          : "Move to Trash",
    ...(!single && lost.length > 0 && lost.length < items.length
      ? {
          reinstallableOnlyLabel: !trashAvailable
            ? isJa
              ? "入れ直せるものだけ削除"
              : "Delete Only Reinstallable"
            : isJa
              ? "入れ直せるものだけ移動"
              : "Move Only Reinstallable",
        }
      : {}),
  };
}

/**
 * フォルダを消すと一緒に消える、独立したメタを持つ内側のスキルと管理ルート。
 * フォルダ自体が管理ルートの場合は "." を含める。
 */
export async function listNestedInstalls(
  target: vscode.Uri,
  managedRootFsPaths: readonly string[],
  includeMetadata: boolean,
): Promise<string[]> {
  const found = new Set<string>();
  for (const root of managedRootFsPaths) {
    const relative = path.relative(target.fsPath, root);
    if (
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    ) {
      found.add(relative.replace(/\\/g, "/") || ".");
    }
  }
  let seen = 0;
  const visit = async (directory: vscode.Uri, prefix: string) => {
    let entries: [string, vscode.FileType][];
    try {
      entries = await vscode.workspace.fs.readDirectory(directory);
    } catch {
      return;
    }
    for (const [name, type] of entries) {
      if (++seen > MAX_COMPARED_FILES) {
        return;
      }
      // リンクの先は消えないのでたどらない
      if (type === vscode.FileType.Directory) {
        await visit(
          vscode.Uri.joinPath(directory, name),
          prefix ? `${prefix}/${name}` : name,
        );
      } else if (prefix && name === ".skill-meta.json") {
        found.add(prefix);
      }
    }
  };
  if (includeMetadata) {
    await visit(target, "");
  }
  return [...found];
}

/**
 * Every file and its content, so a removal can tell the folder changed since approval.
 * `skipNestedInstalls` leaves out installs inside the folder that survive the replacement.
 * A missing folder is "", one that cannot be read is undefined.
 */
export async function folderContentStamp(
  folder: vscode.Uri,
  skipNestedInstalls = false,
): Promise<string | undefined> {
  const entries: string[] = [];
  const visit = async (directory: vscode.Uri, prefix: string) => {
    const children = await vscode.workspace.fs.readDirectory(directory);
    if (skipNestedInstalls && prefix && children.some(([name]) => name === ".skill-meta.json")) {
      return;
    }
    for (const [name, type] of children) {
      const relativePath = prefix ? `${prefix}/${name}` : name;
      if (isGeneratedLocalPath(relativePath)) {
        continue;
      }
      if (entries.length > MAX_COMPARED_FILES) {
        return;
      }
      const uri = vscode.Uri.joinPath(directory, name);
      if (type === vscode.FileType.Directory) {
        await visit(uri, relativePath);
      } else if (type === vscode.FileType.File) {
        entries.push(`${relativePath}\0${gitBlobSha(await vscode.workspace.fs.readFile(uri))}`);
      } else {
        // Links are recorded, never followed.
        entries.push(`${relativePath}\0link`);
      }
    }
  };
  try {
    await visit(folder, "");
  } catch {
    const gone = await Promise.resolve(vscode.workspace.fs.stat(folder)).then(
      () => false,
      (error: { code?: string }) =>
        error?.code === "FileNotFound" || error?.code === "ENOENT",
    );
    return gone ? "" : undefined;
  }
  return entries.sort().join("\n");
}

/** True when `current` has nothing new or changed; files already gone cost nothing. */
export function holdsOnlyApproved(
  current: string | undefined,
  approved: string | undefined,
): boolean {
  if (current === undefined) {
    return false;
  }
  if (!current) {
    return true;
  }
  const entries = new Set(approved?.split("\n"));
  return current.split("\n").every((entry) => entries.has(entry));
}

/** 既知のテキスト形式では、改行コードと BOM だけの違いは編集とみなさない。 */
function matchesContent(bytes: Uint8Array, sha: string, filePath: string): boolean {
  return (
    matchesGitBlob(bytes, sha) ||
    matchesGitBlob(normalizeTextBytes(bytes, filePath), sha)
  );
}

/**
 * フォルダの Git tree id が記録と一致すれば、配布元を読まずに未編集と分かる。
 * 一致しないだけでは編集とは限らないので、その場合は一覧を取って比べる。
 */
async function matchesLocalTree(
  target: vscode.Uri,
  expectedSha: string,
): Promise<boolean> {
  let seen = 0;
  const visit = async (
    directory: vscode.Uri,
    prefix: string,
    normalize: boolean,
  ): Promise<string | null> => {
    const nodes: GitTreeNode[] = [];
    for (const [name, type] of await vscode.workspace.fs.readDirectory(
      directory,
    )) {
      const relativePath = prefix ? `${prefix}/${name}` : name;
      const uri = vscode.Uri.joinPath(directory, name);
      if (
        isGeneratedLocalPath(relativePath) ||
        (!prefix && isOwnMetadataSidecarFileName(name))
      ) {
        continue;
      }
      if (++seen > MAX_COMPARED_FILES * 2) {
        throw new Error("too-many-files");
      }
      if (type === vscode.FileType.Directory) {
        const child = await visit(uri, relativePath, normalize);
        // Git stores no empty folders.
        if (child !== null) {
          nodes.push({ name, sha: child, directory: true });
        }
      } else if (type === vscode.FileType.File) {
        const bytes = await vscode.workspace.fs.readFile(uri);
        nodes.push({
          name,
          sha: gitBlobSha(
            normalize ? normalizeTextBytes(bytes, relativePath) : bytes,
          ),
          directory: false,
        });
      } else {
        throw new Error("unsupported-entry");
      }
    }
    return nodes.length > 0 || !prefix ? gitTreeSha(nodes) : null;
  };
  try {
    return (
      (await visit(target, "", false)) === expectedSha ||
      (await visit(target, "", true)) === expectedSha
    );
  } catch {
    return false;
  }
}

/**
 * インストール時に記録した revision とローカルを比べる。消しただけのファイルは
 * 入れ直せば戻るので編集とみなさず、追加・変更されたファイルだけを編集とする。
 */
export async function detectLocalEdits(input: {
  target: vscode.Uri;
  isDirectory: boolean;
  revision: SourceRevision | undefined;
  listFiles: (revision: SourceRevision) => Promise<RevisionFile[]>;
  /** Told why upstream could not be listed, so a caller can tell "offline" apart. */
  onListError?: (error: unknown) => void;
  /** An update replaces the folder, so a file the user removed counts as an edit too. */
  countDeletions?: boolean;
}): Promise<LocalEditState> {
  const { target, isDirectory, revision } = input;
  if (!revision) {
    return "unverified";
  }
  try {
    if (!isDirectory) {
      if (revision.kind !== "blob") {
        return "unverified";
      }
      const bytes = await vscode.workspace.fs.readFile(target);
      return matchesContent(bytes, revision.contentSha, target.fsPath)
        ? "clean"
        : "edited";
    }
    const expected = new Map<string, string>();
    if (revision.kind === "blob") {
      expected.set("SKILL.md", revision.contentSha);
    } else {
      if (await matchesLocalTree(target, revision.contentSha)) {
        return "clean";
      }
      let files: RevisionFile[];
      try {
        files = await input.listFiles({
          ...revision,
          ref: revision.commitSha,
        });
      } catch (error) {
        input.onListError?.(error);
        return "unverified";
      }
      for (const file of files) {
        expected.set(file.path, file.sha);
      }
    }
    let seen = 0;
    const visit = async (
      directory: vscode.Uri,
      prefix: string,
    ): Promise<LocalEditState> => {
      for (const [name, type] of await vscode.workspace.fs.readDirectory(
        directory,
      )) {
        const relativePath = prefix ? `${prefix}/${name}` : name;
        const uri = vscode.Uri.joinPath(directory, name);
        if (
          isGeneratedLocalPath(relativePath) ||
          (type !== vscode.FileType.Directory &&
            !prefix &&
            isOwnMetadataSidecarFileName(name))
        ) {
          continue;
        }
        if (type === vscode.FileType.Directory) {
          const state = await visit(uri, relativePath);
          if (state !== "clean") {
            return state;
          }
          continue;
        }
        if (++seen > MAX_COMPARED_FILES) {
          return "unverified";
        }
        const sha = expected.get(relativePath);
        if (
          type !== vscode.FileType.File ||
          !sha ||
          !matchesContent(
            await vscode.workspace.fs.readFile(uri),
            sha,
            relativePath,
          )
        ) {
          return "edited";
        }
        found.add(relativePath);
      }
      return "clean";
    };
    const found = new Set<string>();
    const state = await visit(target, "");
    if (state === "clean" && input.countDeletions) {
      for (const name of expected.keys()) {
        if (
          !found.has(name) &&
          !isGeneratedLocalPath(name) &&
          !isOwnMetadataSidecarFileName(name)
        ) {
          return "edited";
        }
      }
    }
    return state;
  } catch {
    return "unverified";
  }
}
