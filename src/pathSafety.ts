// Path containment helpers for content that arrives from third-party repositories.
// Kept free of `vscode` imports so plain-Node regression scripts can load the real code.

import { lstatSync, realpathSync } from "fs";
import * as path from "path";

const WINDOWS_RESERVED_DEVICE_NAMES = new Set([
  "con",
  "prn",
  "aux",
  "nul",
  "conin$",
  "conout$",
  ...Array.from({ length: 9 }, (_unused, index) => `com${index + 1}`),
  ...Array.from({ length: 9 }, (_unused, index) => `lpt${index + 1}`),
]);

// Win32 resolves `COM¹` to the `COM1` device, so the superscript forms are the
// same reserved names written differently.
const SUPERSCRIPT_DIGITS: Readonly<Record<string, string>> = {
  "\u00b9": "1",
  "\u00b2": "2",
  "\u00b3": "3",
};

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/; // eslint-disable-line no-control-regex

/**
 * True only when `segment` is one ordinary file or directory name that is safe to
 * append to a local path on any supported platform.
 */
export function isSafePathSegment(segment: string): boolean {
  if (typeof segment !== "string" || segment.trim().length === 0) {
    return false;
  }
  if (segment === "." || segment === "..") {
    return false;
  }
  if (
    segment.includes("/") ||
    segment.includes("\\") ||
    segment.includes(":")
  ) {
    return false;
  }
  if (CONTROL_CHARACTERS.test(segment)) {
    return false;
  }

  // Windows silently strips a trailing dot or space, so the written name would
  // differ from the name that was checked.
  const lastCharacter = segment[segment.length - 1];
  if (lastCharacter === "." || lastCharacter === " ") {
    return false;
  }

  const stem = segment
    .split(".")[0]
    .toLowerCase()
    .replace(
      /[\u00b9\u00b2\u00b3]/g,
      (character) => SUPERSCRIPT_DIGITS[character],
    );
  return !WINDOWS_RESERVED_DEVICE_NAMES.has(stem);
}

/**
 * Whether two filesystem paths on `platform` may differ only by case and still
 * be the same path. Exported so both branches can be tested on one host.
 */
export function shouldFoldPathCase(platform: string): boolean {
  return platform === "win32";
}

/**
 * True only when `candidateFsPath` resolves to `rootFsPath` itself or to something
 * underneath it.
 */
export function isContainedPath(
  rootFsPath: string,
  candidateFsPath: string,
): boolean {
  return isContainedPathOnPlatform(
    rootFsPath,
    candidateFsPath,
    process.platform,
  );
}

/**
 * Containment is not enough for a recursive delete: `isContainedPath` accepts a
 * candidate equal to the root, which would wipe the whole allowed root instead
 * of one resource inside it.
 */
export function isDeletableWithin(
  rootFsPath: string,
  candidateFsPath: string,
): boolean {
  return isDeletableWithinOnPlatform(
    rootFsPath,
    candidateFsPath,
    process.platform,
  );
}

function getProjectedRealPath(candidateFsPath: string): string | undefined {
  let existingAncestor = path.resolve(candidateFsPath);
  const missingSegments: string[] = [];

  while (true) {
    try {
      lstatSync(existingAncestor);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        return undefined;
      }
      const parent = path.dirname(existingAncestor);
      if (parent === existingAncestor) {
        return undefined;
      }
      missingSegments.unshift(path.basename(existingAncestor));
      existingAncestor = parent;
      continue;
    }

    try {
      return path.join(realpathSync(existingAncestor), ...missingSegments);
    } catch {
      // lstat sees broken links, while realpath refuses their unresolved target.
      return undefined;
    }
  }
}

/** Links and 8.3 short names resolved on the existing part of the path. */
function toNativeRealPath(fsPath: string): string {
  let current = path.resolve(fsPath);
  const rest: string[] = [];
  for (;;) {
    try {
      return path.join(realpathSync.native(current), ...rest);
    } catch {
      const parent = path.dirname(current);
      if (parent === current) {
        return path.resolve(fsPath);
      }
      rest.unshift(path.basename(current));
      current = parent;
    }
  }
}

/**
 * For unsaved-edit guards: true when an open document is the target or lies inside
 * it, also when either was opened through a junction, symlink or short path.
 */
export function isOpenDocumentWithin(
  targetFsPath: string,
  documentFsPath: string,
): boolean {
  return (
    isContainedPath(targetFsPath, documentFsPath) ||
    isContainedPath(
      toNativeRealPath(targetFsPath),
      toNativeRealPath(documentFsPath),
    )
  );
}

/**
 * Resolves the nearest existing ancestor of both paths and requires the
 * candidate's projected real path to stay strictly below the projected root.
 */
export function isRealPathStrictlyInside(
  rootFsPath: string,
  candidateFsPath: string,
): boolean {
  if (!rootFsPath || !candidateFsPath) {
    return false;
  }
  const projectedRoot = getProjectedRealPath(rootFsPath);
  const projectedCandidate = getProjectedRealPath(candidateFsPath);
  return !!(
    projectedRoot &&
    projectedCandidate &&
    isDeletableWithin(projectedRoot, projectedCandidate)
  );
}

/** What a destructive swap inside the lock needs from the cross-extension contract. */
export interface SkillFolderSwap {
  /** Re-reads the lock; throws once it was reclaimed. Call before the final move. */
  assertStillOwned(): Promise<void>;
  /** Records where the old copy goes, before it moves. */
  markSwap(backupPath: string): Promise<void>;
  /** Removes our record for that backup; throws when it cannot, so our own record is kept. */
  clearSwap(backupPath: string): Promise<void>;
}

/** What the user approved for removal, checked again right before the delete. */
export interface ApprovedRemoval {
  /** Re-reads the folder; throws when it no longer matches. */
  verify(): Promise<void>;
  /** Synchronous last check (cancel, unsaved editors); throws to keep the folder. */
  finalCheck(): void;
}

const approvedRemovals = new Map<string, ApprovedRemoval>();

function removalKey(fsPath: string): string {
  const resolved = path.resolve(fsPath);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

/** Applies to deletes of exactly this folder until released. */
export function approveRemoval(fsPath: string, approval: ApprovedRemoval): () => void {
  const key = removalKey(fsPath);
  approvedRemovals.set(key, approval);
  return () => {
    if (approvedRemovals.get(key) === approval) {
      approvedRemovals.delete(key);
    }
  };
}

type RemovalSnapshot = (fsPath: string) => Promise<() => () => void>;
let removalSnapshot: RemovalSnapshot | undefined;

/** Installs how a folder is captured for a removal the user is asked about later. */
export function setRemovalSnapshot(snapshot: RemovalSnapshot | undefined): void {
  removalSnapshot = snapshot;
}

/** Captures a folder now; calling the result approves removing it as captured, until released. */
export async function snapshotForRemoval(fsPath: string): Promise<() => () => void> {
  return removalSnapshot ? removalSnapshot(fsPath) : () => () => undefined;
}

type SkillFolderLocker = <T>(
  fsPath: string,
  task: (swap: SkillFolderSwap) => Promise<T>,
) => Promise<T>;
let skillFolderLocker: SkillFolderLocker | undefined;

const UNSHARED_SWAP: SkillFolderSwap = {
  assertStillOwned: async () => undefined,
  markSwap: async () => undefined,
  clearSwap: async () => undefined,
};

/** Installs the cross-extension skill folder lock; injected so writers stay testable. */
export function setSkillFolderLocker(locker: SkillFolderLocker | undefined): void {
  skillFolderLocker = locker;
}

/** Runs a write to an installed skill folder under the shared lock, when one is set. */
export function runWithSkillFolderLock<T>(
  fsPath: string,
  task: (swap: SkillFolderSwap) => Promise<T>,
): Promise<T> {
  return skillFolderLocker ? skillFolderLocker(fsPath, task) : task(UNSHARED_SWAP);
}

/**
 * Deletes under the lock: lease, then the approved content, then the synchronous checks,
 * with nothing awaited between them and the delete.
 */
export function removeUnderSkillFolderLock(
  fsPath: string,
  remove: () => PromiseLike<void>,
): Promise<void> {
  return runWithSkillFolderLock(fsPath, async (swap) => {
    const approval = approvedRemovals.get(removalKey(fsPath));
    await swap.assertStillOwned();
    await approval?.verify();
    approval?.finalCheck();
    await remove();
  });
}

const activeSkillPathOperations: { path: string }[] = [];

type SkillInstallGuard = (fsPath: string) => Promise<boolean>;
let skillInstallGuard: SkillInstallGuard | undefined;

/**
 * Lets the extension veto an install into a folder it cannot safely write, for
 * example one with an unresolved update recovery record. The guard answers true to
 * block. Kept here so the installer needs no import from the updater.
 */
export function setSkillInstallGuard(guard: SkillInstallGuard | undefined): void {
  skillInstallGuard = guard;
}

/** A guard that throws is treated as "not blocked": an unknown state must not stop every install. */
export async function isSkillInstallBlocked(fsPath: string): Promise<boolean> {
  if (!skillInstallGuard) {
    return false;
  }
  try {
    return (await skillInstallGuard(fsPath)) === true;
  } catch {
    return false;
  }
}

/**
 * True while a skill install or update in this extension host holds `fsPath`, a
 * folder above it or a folder below it. A parent and a child are one tree on disk.
 */
export function isSkillPathBusy(fsPath: string): boolean {
  if (typeof fsPath !== "string" || fsPath.length === 0) {
    return false;
  }
  return activeSkillPathOperations.some(
    (entry) =>
      isContainedPath(entry.path, fsPath) ||
      isContainedPath(fsPath, entry.path),
  );
}

/**
 * Claims `fsPath` for one operation. Returns undefined when any claimed path
 * overlaps it; otherwise a release function that is safe to call more than once.
 */
export function beginSkillPathOperation(
  fsPath: string,
): (() => void) | undefined {
  if (typeof fsPath !== "string" || fsPath.length === 0 || isSkillPathBusy(fsPath)) {
    return undefined;
  }
  const entry = { path: path.resolve(fsPath) };
  activeSkillPathOperations.push(entry);
  return () => {
    const index = activeSkillPathOperations.indexOf(entry);
    if (index >= 0) {
      activeSkillPathOperations.splice(index, 1);
    }
  };
}

export function isDeletableWithinOnPlatform(
  rootFsPath: string,
  candidateFsPath: string,
  platform: string,
): boolean {
  if (!isContainedPathOnPlatform(rootFsPath, candidateFsPath, platform)) {
    return false;
  }
  const fold = shouldFoldPathCase(platform);
  const root = path.resolve(rootFsPath);
  const candidate = path.resolve(candidateFsPath);
  return fold
    ? root.toLowerCase() !== candidate.toLowerCase()
    : root !== candidate;
}

/**
 * `isContainedPath` with the platform supplied, so the case-sensitive branch is
 * reachable from a test without reassigning `process.platform`.
 */
export function isContainedPathOnPlatform(
  rootFsPath: string,
  candidateFsPath: string,
  platform: string,
): boolean {
  if (
    typeof rootFsPath !== "string" ||
    typeof candidateFsPath !== "string" ||
    rootFsPath.length === 0 ||
    candidateFsPath.length === 0
  ) {
    return false;
  }

  const foldCase = shouldFoldPathCase(platform);
  const normalizeCase = (value: string): string =>
    foldCase ? value.toLowerCase() : value;

  const root = normalizeCase(path.resolve(rootFsPath));
  const candidate = normalizeCase(path.resolve(candidateFsPath));

  if (candidate === root) {
    return true;
  }

  // The separator keeps `C:\a\bcd` from counting as inside `C:\a\b`.
  const rootWithSeparator = root.endsWith(path.sep)
    ? root
    : `${root}${path.sep}`;
  return candidate.startsWith(rootWithSeparator);
}
