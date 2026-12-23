// Replaces one installed file and its metadata sidecar without ever leaving the user with
// neither copy. Kept free of `vscode` imports so plain-Node regression scripts can load the real code.

import { randomUUID } from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";

export const SINGLE_FILE_MAX_BYTES = 5 * 1024 * 1024;

export interface SingleFileSnapshot {
  readonly target: string;
  readonly metadata: string;
  readonly targetBytes: Uint8Array;
  /** Undefined when the sidecar did not exist. */
  readonly metadataBytes: Uint8Array | undefined;
}

export type SingleFileCaptureResult =
  | { status: "captured"; snapshot: SingleFileSnapshot }
  | { status: "refused"; reason: "not-a-file" | "linked" | "too-large" | "unreadable" };

export type SingleFileReplaceResult =
  | { status: "updated" }
  | { status: "changed" }
  | { status: "restored" }
  | { status: "restore-failed"; backup: string };

function same(a: Uint8Array, b: Uint8Array): boolean {
  return a.byteLength === b.byteLength && Buffer.compare(a, b) === 0;
}

async function readOptional(location: string, maxBytes: number): Promise<
  { status: "ok"; bytes: Uint8Array | undefined } | { status: "refused"; reason: "not-a-file" | "linked" | "too-large" | "unreadable" }
> {
  let info;
  try {
    info = await fs.lstat(location);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT"
      ? { status: "ok", bytes: undefined }
      : { status: "refused", reason: "unreadable" };
  }
  if (info.isSymbolicLink()) {
    return { status: "refused", reason: "linked" };
  }
  if (!info.isFile()) {
    return { status: "refused", reason: "not-a-file" };
  }
  if (info.size > maxBytes) {
    return { status: "refused", reason: "too-large" };
  }
  try {
    const bytes = await fs.readFile(location);
    return bytes.byteLength === info.size
      ? { status: "ok", bytes }
      : { status: "refused", reason: "unreadable" };
  } catch {
    return { status: "refused", reason: "unreadable" };
  }
}

/** Reads the installed file and its sidecar into memory. A missing file is refused: there is nothing to keep. */
export async function captureSingleFile(
  target: string,
  metadata: string,
  maxBytes: number = SINGLE_FILE_MAX_BYTES,
): Promise<SingleFileCaptureResult> {
  const file = await readOptional(target, maxBytes);
  if (file.status === "refused") {
    return file;
  }
  if (!file.bytes) {
    return { status: "refused", reason: "not-a-file" };
  }
  const sidecar = await readOptional(metadata, maxBytes);
  if (sidecar.status === "refused") {
    return sidecar;
  }
  return {
    status: "captured",
    snapshot: {
      target,
      metadata,
      targetBytes: file.bytes,
      metadataBytes: sidecar.bytes,
    },
  };
}

async function restore(snapshot: SingleFileSnapshot): Promise<boolean> {
  try {
    await fs.writeFile(snapshot.target, snapshot.targetBytes);
    if (snapshot.metadataBytes) {
      await fs.writeFile(snapshot.metadata, snapshot.metadataBytes);
    } else {
      await fs.rm(snapshot.metadata, { force: true });
    }
    const target = await fs.readFile(snapshot.target);
    if (!same(target, snapshot.targetBytes)) {
      return false;
    }
    if (snapshot.metadataBytes) {
      return same(await fs.readFile(snapshot.metadata), snapshot.metadataBytes);
    }
    return !(await fs.lstat(snapshot.metadata).then(() => true, () => false));
  } catch {
    return false;
  }
}

export type SingleFileUpdateResult =
  | { status: "updated"; backup?: string }
  | { status: "changed" }
  | { status: "blocked" }
  | { status: "linked" }
  | { status: "restored" }
  | { status: "restore-failed"; backup: string };

async function holdsAny(
  location: string,
  contents: readonly Uint8Array[],
): Promise<boolean> {
  const current = await readOptional(location, SINGLE_FILE_MAX_BYTES);
  return (
    current.status === "ok" &&
    (current.bytes === undefined || contents.some((bytes) => same(bytes, current.bytes!)))
  );
}

async function isUnchanged(snapshot: SingleFileSnapshot): Promise<boolean> {
  const current = await readOptional(snapshot.target, SINGLE_FILE_MAX_BYTES);
  if (current.status !== "ok" || !current.bytes || !same(current.bytes, snapshot.targetBytes)) {
    return false;
  }
  const metadata = await readOptional(snapshot.metadata, SINGLE_FILE_MAX_BYTES);
  return (
    metadata.status === "ok" &&
    (metadata.bytes === undefined) === (snapshot.metadataBytes === undefined) &&
    (!metadata.bytes || same(metadata.bytes, snapshot.metadataBytes!))
  );
}

/**
 * True when a folder between `root` and `directory` is a symlink or junction. The root
 * itself is the location the user configured, so it may be one.
 */
async function hasLinkedFolder(root: string, directory: string): Promise<boolean> {
  const relative = path.relative(root, directory);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return true;
  }
  let current = root;
  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    if ((await fs.lstat(current)).isSymbolicLink()) {
      return true;
    }
  }
  return false;
}

/** Writes beside the target and renames over it, so a reader never sees a partial file. */
async function writeAtomically(
  target: string,
  bytes: Uint8Array,
  unchanged: () => Promise<boolean>,
  blocked: () => boolean,
): Promise<"written" | "changed" | "blocked"> {
  const temporary = `${target}.rn-update-${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, bytes, { flag: "wx" });
    if (!(await unchanged())) {
      return "changed";
    }
    // Synchronous, so nothing runs between this check and the rename.
    if (blocked()) {
      return "blocked";
    }
    await fs.rename(temporary, target);
    return "written";
  } finally {
    await fs.rm(temporary, { force: true }).catch(() => undefined);
  }
}

/**
 * Replaces one file with bytes already verified against upstream. A copy stays under
 * `backupRoot` (listed in `hold.json`, so an interrupted run is reported) until the result
 * is verified; with `keepRoot` it is then moved there for the user. A failure restores only
 * a target that still holds the original or what was written here; anything else is left
 * alone and the copy is kept.
 */
export async function updateSingleFile(
  snapshot: SingleFileSnapshot,
  update: { bytes: Uint8Array; metadataBytes: Uint8Array },
  options: {
    root: string;
    backupRoot: string;
    keepRoot?: string;
    /** Cancel or unsaved edits; checked synchronously right before the write. */
    blocked?: () => boolean;
  },
): Promise<SingleFileUpdateResult> {
  if (await hasLinkedFolder(options.root, path.dirname(snapshot.target))) {
    return { status: "linked" };
  }
  if (!(await isUnchanged(snapshot))) {
    return { status: "changed" };
  }
  const backup = path.join(options.backupRoot, randomUUID());
  await fs.mkdir(backup, { recursive: true });
  await fs.writeFile(path.join(backup, path.basename(snapshot.target)), snapshot.targetBytes, { flag: "wx" });
  if (snapshot.metadataBytes) {
    await fs.writeFile(path.join(backup, "previous-metadata.json"), snapshot.metadataBytes, { flag: "wx" });
  }
  await fs.writeFile(
    path.join(backup, "hold.json"),
    JSON.stringify({ createdAt: Date.now(), targets: [snapshot.target] }),
    { flag: "wx" },
  );
  const discard = async (): Promise<void> => {
    try {
      await fs.rm(backup, { recursive: true, force: true });
    } catch {
      await fs.writeFile(path.join(backup, "done"), "").catch(() => undefined);
    }
  };
  try {
    const written = await writeAtomically(
      snapshot.target,
      update.bytes,
      () => isUnchanged(snapshot),
      options.blocked ?? (() => false),
    );
    if (written !== "written") {
      await discard();
      return { status: written };
    }
    await fs.writeFile(snapshot.metadata, update.metadataBytes);
    if (
      !same(await fs.readFile(snapshot.target), update.bytes) ||
      !same(await fs.readFile(snapshot.metadata), update.metadataBytes)
    ) {
      throw new Error("verification-failed");
    }
  } catch {
    const ours =
      (await holdsAny(snapshot.target, [snapshot.targetBytes, update.bytes])) &&
      (await holdsAny(snapshot.metadata, [
        ...(snapshot.metadataBytes ? [snapshot.metadataBytes] : []),
        update.metadataBytes,
      ]));
    if (ours && (await restore(snapshot))) {
      await discard();
      return { status: "restored" };
    }
    return { status: "restore-failed", backup };
  }
  if (options.keepRoot) {
    const kept = path.join(options.keepRoot, path.basename(backup));
    try {
      await fs.rm(path.join(backup, "hold.json"));
      await fs.mkdir(options.keepRoot, { recursive: true });
      await fs.rename(backup, kept);
      return { status: "updated", backup: kept };
    } catch {
      return { status: "updated", backup };
    }
  }
  await discard();
  return { status: "updated" };
}

/**
 * Runs `replace` (which downloads, verifies and overwrites the file) only after both copies are
 * saved under `backupRoot`, and puts the saved copies back when it fails or reports an
 * incomplete result. The backup is removed once the outcome is verified; if the original
 * cannot be restored the backup stays and its location is returned.
 */
export async function replaceSingleFile(
  snapshot: SingleFileSnapshot,
  backupRoot: string,
  replace: () => Promise<boolean>,
): Promise<SingleFileReplaceResult> {
  const current = await readOptional(snapshot.target, SINGLE_FILE_MAX_BYTES);
  if (current.status !== "ok" || !current.bytes || !same(current.bytes, snapshot.targetBytes)) {
    return { status: "changed" };
  }
  const currentMetadata = await readOptional(snapshot.metadata, SINGLE_FILE_MAX_BYTES);
  if (
    currentMetadata.status !== "ok" ||
    (currentMetadata.bytes === undefined) !== (snapshot.metadataBytes === undefined) ||
    (currentMetadata.bytes && snapshot.metadataBytes && !same(currentMetadata.bytes, snapshot.metadataBytes))
  ) {
    return { status: "changed" };
  }

  const backup = path.join(backupRoot, randomUUID());
  await fs.mkdir(backup, { recursive: true });
  await fs.writeFile(path.join(backup, "resource"), snapshot.targetBytes, { flag: "wx" });
  if (snapshot.metadataBytes) {
    await fs.writeFile(path.join(backup, "metadata"), snapshot.metadataBytes, { flag: "wx" });
  }

  let clean = false;
  try {
    clean = await replace();
  } catch {
    clean = false;
  }
  if (clean) {
    await fs.rm(backup, { recursive: true, force: true }).catch(() => undefined);
    return { status: "updated" };
  }
  if (await restore(snapshot)) {
    await fs.rm(backup, { recursive: true, force: true }).catch(() => undefined);
    return { status: "restored" };
  }
  return { status: "restore-failed", backup };
}
