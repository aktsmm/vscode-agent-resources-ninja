// Decides how one explicitly requested reinstall may replace an installed copy.
// Kept free of `vscode` imports so plain-Node regression scripts can load the real code.

import type { ResourceKind } from "./skillIndex";
import { isHookConfigFilePath } from "./resourceKinds";

export type SingleReinstallDecision =
  | { mode: "staged" }
  | { mode: "in-place-file" }
  | { mode: "blocked"; reason: "kind" };

/** Kinds that are one plain file plus a metadata sidecar and nothing else. */
const IN_PLACE_FILE_KINDS: ReadonlySet<ResourceKind> = new Set<ResourceKind>([
  "agent",
  "prompt",
  "instruction",
  "cursor-rule",
  // Reinstalled into its own file; `.vscode/mcp.json` is only changed by an explicit merge.
  "mcp",
]);

/**
 * A single reinstall never moves the current copy aside before the new one is
 * downloaded and verified.
 *
 * - A skill folder (workspace or User / Global) has the staged replacement
 *   (`workspaceSkillUpdate.ts`); locations it cannot guarantee are refused there.
 * - A single-file kind (agent, prompt, instruction, cursor rule, MCP config, hook
 *   config file) keeps the current file and its sidecar saved, installs over them after
 *   the download succeeds, and restores them on failure (`singleFileReplace.ts`), in any
 *   scope.
 * - Everything else is refused before anything is removed, because the delete-first
 *   sequence would leave the user with no copy if the download or install failed
 *   afterwards: a hook folder also rewrites a shared `hooks.json`, and a plugin is a
 *   managed folder with registrations.
 *
 * Reinstall All, group and multiple-selection reinstall are separate, explicit
 * repair actions that move the copy to the Trash first and restore a held copy
 * when the install fails (`reinstallHold.ts`); they do not use this policy.
 */
export function decideSingleReinstall(
  kind: ResourceKind,
  /** The repository path the install reads; decides whether a hook is one file. */
  remotePath?: string,
): SingleReinstallDecision {
  if (
    IN_PLACE_FILE_KINDS.has(kind) ||
    (kind === "hook" && !!remotePath && isHookConfigFilePath(remotePath))
  ) {
    return { mode: "in-place-file" };
  }
  if (kind !== "skill") {
    return { mode: "blocked", reason: "kind" };
  }
  return { mode: "staged" };
}

/**
 * Batch callers pass the suppress flags or `beforeRemove`; a menu click passes
 * none of them. Only the latter is a single, explicit reinstall.
 */
export function isExplicitSingleReinstall(options: {
  suppressSuccessMessage?: boolean;
  suppressRecoveryPrompt?: boolean;
  beforeRemove?: unknown;
}): boolean {
  return (
    options.suppressSuccessMessage !== true &&
    options.suppressRecoveryPrompt !== true &&
    options.beforeRemove === undefined
  );
}
