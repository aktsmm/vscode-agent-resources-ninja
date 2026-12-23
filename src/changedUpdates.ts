// Read-only classification behind "update changed only". Kept free of `vscode` so the
// decisions can be tested with plain Node.

import {
  classifyRevision,
  parseSourceRevision,
  RevisionPathMissingError,
  type RevisionTarget,
  type SourceRevision,
} from "./resourceRevision";
import type { LocalEditState } from "./uninstallPolicy";

export type ChangeState =
  /** Upstream moved and the installed copy is untouched. */
  | "changed"
  | "latest"
  /** Upstream matches a copy that has no version record yet; only the record is missing. */
  | "record-only"
  /** Upstream moved, but the copy was edited: never overwritten without asking. */
  | "edited"
  /** No version record, so changes cannot be told apart. */
  | "uncomparable"
  /** Converted at install; replacing it here would write it unconverted. */
  | "converted"
  /** A version record that cannot be read; left alone. */
  | "broken-record"
  /** No longer in the index or upstream. */
  | "removed"
  /** The installed path was renamed away or now holds something else. */
  | "reassigned"
  /** Not installed from a remote source. */
  | "local"
  /** Reinstall is turned off for this item. */
  | "excluded"
  | "failed";

export interface ChangeInput {
  /** The installed metadata; undefined when there is none. */
  meta:
    | {
        source?: string;
        reinstallDisabled?: boolean;
        sourceRevision?: unknown;
        customWhenToUse?: string;
        incomplete?: boolean;
      }
    | undefined;
  /** Where the index says the current copy comes from; undefined when it is gone. */
  target: RevisionTarget | undefined;
  /** True for conversions that cannot be compared byte for byte. */
  converted?: boolean;
  /** An unsaved editor inside the copy counts as an edit. */
  unsaved: boolean;
  findReassignment?: () => Promise<string | undefined>;
  resolveCurrent: (target: RevisionTarget) => Promise<SourceRevision>;
  detectEdits: (revision: SourceRevision) => Promise<LocalEditState>;
}

export interface ChangeClassification {
  state: ChangeState;
  current?: SourceRevision;
  baseline?: SourceRevision;
  reassignedTo?: string;
  error?: unknown;
}

export async function classifyForUpdate(
  input: ChangeInput,
): Promise<ChangeClassification> {
  const { meta, target } = input;
  if (!meta?.source || meta.source === "local" || meta.source === "unknown") {
    return { state: "local" };
  }
  if (meta.reinstallDisabled) {
    return { state: "excluded" };
  }
  if (!target) {
    return { state: "removed" };
  }
  if (input.converted) {
    return { state: "converted" };
  }
  const hasRecord = meta.sourceRevision !== undefined && meta.sourceRevision !== null;
  const baseline = parseSourceRevision(meta.sourceRevision);
  if (hasRecord && !baseline) {
    return { state: "broken-record" };
  }
  let current: SourceRevision;
  try {
    const reassignedTo = await input.findReassignment?.();
    if (reassignedTo) {
      return { state: "reassigned", reassignedTo };
    }
    current = await input.resolveCurrent(target);
  } catch (error) {
    return error instanceof RevisionPathMissingError
      ? { state: "removed" }
      : { state: "failed", error };
  }
  const edited = input.unsaved || !!meta.customWhenToUse;
  try {
    if (!baseline) {
      // Without a record the copy can only be proven equal to upstream.
      const same = !edited && (await input.detectEdits(current)) === "clean";
      return { state: same ? "record-only" : "uncomparable", current };
    }
    const status = classifyRevision(baseline, current);
    if (status === "unchanged" && !meta.incomplete) {
      return { state: "latest", current, baseline };
    }
    if (status !== "unchanged" && status !== "changed") {
      return { state: "removed", current, baseline };
    }
    if (edited) {
      return { state: "edited", current, baseline };
    }
    // A broken copy is what an update repairs.
    if (meta.incomplete) {
      return { state: "changed", current, baseline };
    }
    const local = await input.detectEdits(baseline);
    return {
      state:
        local === "clean" ? "changed" : local === "edited" ? "edited" : "failed",
      current,
      baseline,
    };
  } catch (error) {
    return { state: "failed", current, baseline, error };
  }
}

export function countByState(
  results: readonly { state: ChangeState }[],
): Map<ChangeState, number> {
  const counts = new Map<ChangeState, number>();
  for (const { state } of results) {
    counts.set(state, (counts.get(state) || 0) + 1);
  }
  return counts;
}
