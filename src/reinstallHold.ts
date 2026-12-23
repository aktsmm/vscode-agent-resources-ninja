// 一括再インストールで消す前にコピーを控え、新しい版を取れなければ戻す。
// 取得が欠けた・失敗した状態で、インストール済みのコピーを失わないようにする。

import * as vscode from "vscode";
import type { HeldCopy } from "./reinstallRecovery";
import { listNestedInstalls } from "./uninstallPolicy";

const RESTORE_ATTEMPTS = 6;
const MANIFEST = "hold.json";
/** 使い終わった控えを消せなかったときに置く印。これがあるものだけ後で消す。 */
const DONE_MARKER = "done";
/** 別ウィンドウで作業中の控えを触らないための猶予。 */
const UNRESTORED_MIN_AGE_MS = 10 * 60 * 1000;

const replacing: string[] = [];

function normalizePath(fsPath: string): string {
  return `${fsPath.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase()}/`;
}

/**
 * True while a reinstall is removing, installing or restoring this path, so
 * background writers (metadata refresh) leave it alone.
 */
export function isBeingReplaced(fsPath: string): boolean {
  const candidate = normalizePath(fsPath);
  return replacing.some((target) => candidate.indexOf(target) === 0);
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

/** Steps of the shared skill folder contract around restoring or retiring a copy. */
export interface HoldHooks {
  /** Throws when the folder may not be written now. */
  beforeRestore?(target: vscode.Uri): Promise<void>;
  /** Clears the recovery marker; a failure keeps the copy. */
  beforeRetire?(): Promise<void>;
}

/** 別の書き込みや一時的なロックと重なっても戻せるように、少し待ってやり直す。 */
async function putBack(
  target: vscode.Uri,
  copy: vscode.Uri | undefined,
  beforeRestore?: HoldHooks["beforeRestore"],
): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      // Without the copy, deleting the target would lose both.
      if (copy && !(await exists(copy))) {
        throw new Error("The held copy is missing");
      }
      await beforeRestore?.(target);
      if (await exists(target)) {
        await vscode.workspace.fs.delete(target, {
          recursive: true,
          useTrash: false,
        });
      }
      if (copy) {
        await vscode.workspace.fs.copy(copy, target, { overwrite: true });
      }
      return;
    } catch (error) {
      if (attempt >= RESTORE_ATTEMPTS) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
    }
  }
}

/**
 * `targets` (folders or files) をまとめて控える。最初のフォルダに独立してインストールした
 * 子スキルは、入れ直した版に無ければ控えから戻す。
 */
export async function holdInstalledCopy(
  targets: readonly vscode.Uri[],
  holdDirectory: vscode.Uri,
  hooks: HoldHooks = {},
): Promise<HeldCopy> {
  const held: Array<{ target: vscode.Uri; copy?: vscode.Uri }> = [];
  const nested: string[] = [];
  const marks = targets.map((target) => normalizePath(target.fsPath));
  const release = () => {
    for (const mark of marks) {
      const index = replacing.indexOf(mark);
      if (index >= 0) {
        replacing.splice(index, 1);
      }
    }
    marks.length = 0;
  };
  const dropHold = async () => {
    await vscode.workspace.fs.delete(holdDirectory, {
      recursive: true,
      useTrash: false,
    });
  };
  const finish = async () => {
    try {
      await dropHold();
    } catch {
      await Promise.resolve(
        vscode.workspace.fs.writeFile(
          vscode.Uri.joinPath(holdDirectory, DONE_MARKER),
          new Uint8Array(),
        ),
      ).catch(() => undefined);
    }
  };
  try {
    await vscode.workspace.fs.createDirectory(holdDirectory);
    for (const [index, target] of targets.entries()) {
      if (!(await exists(target))) {
        held.push({ target });
        continue;
      }
      const copy = vscode.Uri.joinPath(holdDirectory, String(index));
      await vscode.workspace.fs.copy(target, copy, { overwrite: false });
      held.push({ target, copy });
      if (index === 0) {
        nested.push(...(await listNestedInstalls(copy, [], true)));
      }
    }
    await vscode.workspace.fs.writeFile(
      vscode.Uri.joinPath(holdDirectory, MANIFEST),
      Buffer.from(
        JSON.stringify({
          createdAt: Date.now(),
          targets: held
            .filter((entry) => entry.copy)
            .map((entry) => entry.target.fsPath),
        }),
        "utf8",
      ),
    );
  } catch (error) {
    await dropHold().catch(() => undefined);
    throw error;
  }
  replacing.push(...marks);

  return {
    location: holdDirectory.fsPath,
    async restore() {
      try {
        for (const { target, copy } of held) {
          await putBack(target, copy, hooks.beforeRestore);
        }
        // Restored first, then the marker, then the record.
        await hooks.beforeRetire?.();
        await finish();
      } finally {
        release();
      }
    },
    async discard() {
      try {
        const [first] = held;
        if (first?.copy) {
          for (const relative of nested) {
            const segments = relative.split("/");
            const destination = vscode.Uri.joinPath(first.target, ...segments);
            if (!(await exists(destination))) {
              await vscode.workspace.fs.copy(
                vscode.Uri.joinPath(first.copy, ...segments),
                destination,
                { overwrite: false },
              );
            }
          }
        }
        await hooks.beforeRetire?.();
        await finish();
      } finally {
        release();
      }
    },
  };
}

/**
 * 元に戻せないまま残ったかもしれない控えを返す（戻し失敗や、途中で VS Code が閉じた場合）。
 * 対象の有無からは成否が分からないので、完了の印がある控え以外は消さない。
 */
export async function findUnrestoredHolds(
  holdsRoot: vscode.Uri,
  now: number = Date.now(),
): Promise<Array<{ location: string; targets: string[] }>> {
  let entries: [string, vscode.FileType][];
  try {
    entries = await vscode.workspace.fs.readDirectory(holdsRoot);
  } catch {
    return [];
  }
  const unrestored: Array<{ location: string; targets: string[] }> = [];
  for (const [name, type] of entries) {
    if (type !== vscode.FileType.Directory) {
      continue;
    }
    const directory = vscode.Uri.joinPath(holdsRoot, name);
    if (await exists(vscode.Uri.joinPath(directory, DONE_MARKER))) {
      await Promise.resolve(
        vscode.workspace.fs.delete(directory, {
          recursive: true,
          useTrash: false,
        }),
      ).catch(() => undefined);
      continue;
    }
    let createdAt: number;
    let targets: string[] = [];
    try {
      const manifest = JSON.parse(
        Buffer.from(
          await vscode.workspace.fs.readFile(
            vscode.Uri.joinPath(directory, MANIFEST),
          ),
        ).toString("utf8"),
      ) as { createdAt?: number; targets?: unknown };
      createdAt = Number(manifest.createdAt);
      if (Array.isArray(manifest.targets)) {
        targets = manifest.targets.map(String);
      }
    } catch {
      // 0.2.77 の控えには一覧がない。
      try {
        createdAt = (await vscode.workspace.fs.stat(directory)).mtime;
      } catch {
        continue;
      }
    }
    if (now - createdAt >= UNRESTORED_MIN_AGE_MS) {
      unrestored.push({ location: directory.fsPath, targets });
    }
  }
  return unrestored;
}
