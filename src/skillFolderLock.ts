// Cross-extension lock and recovery markers for installed skill folders (skill folder lock
// contract v1, owned by Agent Skills Ninja `src/skillFolderLock.ts`). Both extensions write the
// same user skill roots, so key derivation, file layout and payloads must stay identical.

import { AsyncLocalStorage } from "async_hooks";
import { createHash, randomUUID } from "crypto";
import * as fs from "fs/promises";
import * as path from "path";
import { messages } from "./i18n";
import { isContainedPath } from "./pathSafety";
import { getAgentNinjaSharedDirectoryPath } from "./sharedManifest";
import {
  readActiveLock,
  SHARED_STORE_LOCK_UNAVAILABLE_MESSAGE,
  type SharedStoreLease,
  withLockFile,
} from "./sharedStoreLock";

export const SKILL_LOCKS_DIRECTORY = "skill-locks";
export const SKILL_RECOVERY_DIRECTORY = "skill-recovery";
export const SKILL_LOCK_EXTENSION_ID = "yamapan.agent-resources-ninja";
const MAX_BYTES = 16 * 1024;
const MAX_ENTRIES = 4096;

export class SkillFolderBusyError extends Error {
  constructor() {
    super(messages.skillWriteBusy());
    this.name = "SkillFolderBusyError";
  }
}

export class SkillRecoveryPendingError extends Error {
  constructor(
    readonly extensionId: string,
    readonly backupPath: string,
  ) {
    super(messages.sharedRecoveryPending(extensionId, backupPath));
    this.name = "SkillRecoveryPendingError";
  }
}

interface SkillRecoveryMarker {
  version: 1;
  id: string;
  extensionId: string;
  pid: number;
  startedAt: string;
  targetPath: string;
  backupPath: string;
}

function comparable(filePath: string): string {
  return process.platform === "win32" ? filePath.toLowerCase() : filePath;
}

/** Real path of the deepest existing ancestor plus the remaining segments. */
async function canonicalPath(filePath: string): Promise<string> {
  let current = path.resolve(filePath);
  const suffix: string[] = [];
  for (;;) {
    try {
      return path.resolve(await fs.realpath(current), ...suffix);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      const parent = path.dirname(current);
      if ((code !== "ENOENT" && code !== "ENOTDIR") || parent === current) {
        throw error;
      }
      suffix.unshift(path.basename(current));
      current = parent;
    }
  }
}

export async function skillFolderKey(
  target: string,
): Promise<{ key: string; canonical: string }> {
  const canonical = comparable(await canonicalPath(target));
  return {
    canonical,
    key: createHash("sha256").update(canonical, "utf8").digest("hex"),
  };
}

function overlaps(left: string, right: string): boolean {
  return (
    isContainedPath(comparable(left), comparable(right)) ||
    isContainedPath(comparable(right), comparable(left))
  );
}

function sharedPath(...segments: string[]): string {
  return path.join(getAgentNinjaSharedDirectoryPath(), ...segments);
}

async function listEntries(directory: string, suffix: string): Promise<string[]> {
  try {
    const names = await fs.readdir(directory);
    return names.filter((name) => name.endsWith(suffix)).slice(0, MAX_ENTRIES);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

async function readMarker(
  filePath: string,
): Promise<SkillRecoveryMarker | undefined | "unreadable"> {
  try {
    const stat = await fs.lstat(filePath);
    if (!stat.isFile() || stat.size > MAX_BYTES) {
      return "unreadable";
    }
    const value = JSON.parse(
      await fs.readFile(filePath, "utf8"),
    ) as Partial<SkillRecoveryMarker>;
    return value?.version === 1 &&
      typeof value.extensionId === "string" &&
      typeof value.targetPath === "string" &&
      typeof value.backupPath === "string" &&
      typeof value.pid === "number"
      ? (value as SkillRecoveryMarker)
      : "unreadable";
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT"
      ? undefined
      : "unreadable";
  }
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

/**
 * Refuses a target an interrupted swap still covers. A marker whose process is gone and whose
 * backup no longer exists has nothing left to recover and is removed. `releasingBackup` is a
 * recovery record the user is releasing: our own marker for it goes too once that backup is gone.
 */
export async function assertNoSharedRecovery(
  target: string,
  releasingBackup?: string,
  restoringBackup?: string,
): Promise<void> {
  const { key, canonical } = await skillFolderKey(target);
  const directory = sharedPath(SKILL_RECOVERY_DIRECTORY);
  for (const name of await listEntries(directory, ".json")) {
    const filePath = path.join(directory, name);
    const marker = await readMarker(filePath);
    if (marker === undefined) {
      continue;
    }
    if (marker === "unreadable") {
      if (name === `${key}.json`) {
        throw new SkillRecoveryPendingError("unknown", filePath);
      }
      continue;
    }
    if (!overlaps(marker.targetPath, canonical)) {
      continue;
    }
    const retained = await fs.lstat(marker.backupPath).then(
      () => true,
      (error: NodeJS.ErrnoException) => error.code !== "ENOENT",
    );
    const released =
      marker.extensionId === SKILL_LOCK_EXTENSION_ID &&
      marker.backupPath === releasingBackup;
    if (!retained && (released || !isProcessAlive(marker.pid))) {
      await fs.rm(filePath, { force: true });
      continue;
    }
    // Restoring our own interrupted swap; the caller removes the marker afterwards.
    if (
      marker.extensionId === SKILL_LOCK_EXTENSION_ID &&
      marker.backupPath === restoringBackup &&
      !isProcessAlive(marker.pid)
    ) {
      continue;
    }
    throw new SkillRecoveryPendingError(marker.extensionId, marker.backupPath);
  }
}

/** Written before the old copy moves; removed once the swap or rollback is verified. */
export async function writeSharedRecoveryMarker(
  target: string,
  backupPath: string,
): Promise<void> {
  const { key, canonical } = await skillFolderKey(target);
  const directory = sharedPath(SKILL_RECOVERY_DIRECTORY);
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const marker: SkillRecoveryMarker = {
    version: 1,
    id: randomUUID(),
    extensionId: SKILL_LOCK_EXTENSION_ID,
    pid: process.pid,
    startedAt: new Date().toISOString(),
    targetPath: canonical,
    backupPath,
  };
  const temporary = path.join(directory, `${key}.${marker.id}.tmp`);
  await fs.writeFile(temporary, JSON.stringify(marker), { mode: 0o600 });
  await fs.rename(temporary, path.join(directory, `${key}.json`));
}

/**
 * Removes our marker for this backup. Another transaction's marker is left alone; one that
 * cannot be read or removed throws, so the caller keeps its own record.
 */
export async function removeSharedRecoveryMarker(
  target: string,
  backupPath: string,
): Promise<void> {
  const { key } = await skillFolderKey(target);
  const filePath = sharedPath(SKILL_RECOVERY_DIRECTORY, `${key}.json`);
  const marker = await readMarker(filePath);
  if (marker === "unreadable") {
    throw new Error(`Unreadable recovery marker: ${filePath}`);
  }
  if (
    marker &&
    marker.extensionId === SKILL_LOCK_EXTENSION_ID &&
    marker.backupPath === backupPath
  ) {
    await fs.rm(filePath, { force: true });
  }
}

interface HeldLock {
  canonical: string;
  lease: SharedStoreLease;
  active: boolean;
}

// Operations nest (a reinstall holds the folder and then installs into it).
const heldLocks = new AsyncLocalStorage<readonly HeldLock[]>();

/**
 * Runs `task` while no one else writes `target`, a folder above it or below it.
 * Throws SkillFolderBusyError after the retry budget, or SkillRecoveryPendingError.
 */
export async function withSkillFolderLock<T>(
  target: string,
  task: (lease: SharedStoreLease) => Promise<T>,
  releasingBackup?: string,
  restoringBackup?: string,
): Promise<T> {
  const { key, canonical } = await skillFolderKey(target);
  const outer = heldLocks.getStore() ?? [];
  const covering = outer.find(
    (held) => held.active && isContainedPath(held.canonical, canonical),
  );
  if (covering) {
    return task(covering.lease);
  }
  const directory = sharedPath(SKILL_LOCKS_DIRECTORY);
  const lockName = `${key}.lock`;
  try {
    return await withLockFile(
      {
        lockPath: path.join(directory, lockName),
        maxBytes: MAX_BYTES,
        targetPath: canonical,
        accept: async () => {
          for (const name of await listEntries(directory, ".lock")) {
            if (name === lockName) {
              continue;
            }
            const other = await readActiveLock(
              path.join(directory, name),
              MAX_BYTES,
            );
            if (other?.targetPath && overlaps(other.targetPath, canonical)) {
              return false;
            }
          }
          return true;
        },
      },
      SKILL_LOCK_EXTENSION_ID,
      async (lease) => {
        await assertNoSharedRecovery(target, releasingBackup, restoringBackup);
        const held: HeldLock = { canonical, lease, active: true };
        try {
          return await heldLocks.run([...outer, held], () => task(lease));
        } finally {
          held.active = false;
        }
      },
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === SHARED_STORE_LOCK_UNAVAILABLE_MESSAGE
    ) {
      throw new SkillFolderBusyError();
    }
    throw error;
  }
}
