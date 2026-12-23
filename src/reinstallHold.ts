// 一括再インストールで消す前にコピーを控え、新しい版を取れなければ戻す。
// 取得が欠けた・失敗した状態で、インストール済みのコピーを失わないようにする。

import * as vscode from "vscode";
import type { HeldCopy } from "./reinstallRecovery";
import { listNestedInstalls } from "./uninstallPolicy";

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

/**
 * `targets` (folders or files) をまとめて控える。最初のフォルダに独立してインストールした
 * 子スキルは、入れ直した版に無ければ控えから戻す。
 */
export async function holdInstalledCopy(
  targets: readonly vscode.Uri[],
  holdDirectory: vscode.Uri,
): Promise<HeldCopy> {
  const held: Array<{ target: vscode.Uri; copy?: vscode.Uri }> = [];
  const nested: string[] = [];
  const dropHold = async () => {
    await vscode.workspace.fs.delete(holdDirectory, {
      recursive: true,
      useTrash: false,
    });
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
  } catch (error) {
    await dropHold().catch(() => undefined);
    throw error;
  }

  return {
    location: holdDirectory.fsPath,
    async restore() {
      for (const { target, copy } of held) {
        if (await exists(target)) {
          await vscode.workspace.fs.delete(target, {
            recursive: true,
            useTrash: false,
          });
        }
        if (copy) {
          await vscode.workspace.fs.copy(copy, target, { overwrite: false });
        }
      }
      await dropHold().catch(() => undefined);
    },
    async discard() {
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
      await dropHold().catch(() => undefined);
    },
  };
}
