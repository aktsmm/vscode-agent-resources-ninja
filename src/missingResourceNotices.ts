/**
 * The missing-resource warning is shown once per installed item, across every
 * workspace and startup. Keys are stored in globalState.
 */
import type { UpstreamStatus } from "./upstreamMoves";

export const NOTICED_MISSING_RESOURCES_KEY =
  "resourceNinja.noticedMissingResources";
const MAX_NOTICED_KEYS = 5000;
/** Bounds the upstream requests one startup spends on explaining missing items. */
export const MAX_MISSING_CHECKS_PER_STARTUP = 20;

export interface InstalledResourceRef {
  name: string;
  source?: string;
  remotePath?: string;
}

export function getMissingResourceKey(item: InstalledResourceRef): string {
  const remotePath = (item.remotePath ?? "")
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");
  return `${item.source ?? ""}|${remotePath}|${item.name}`;
}

function readKeys(stored: unknown): string[] {
  return Array.isArray(stored)
    ? stored.filter((key): key is string => typeof key === "string")
    : [];
}

export function selectUnnoticedMissing<T extends InstalledResourceRef>(
  items: readonly T[],
  stored: unknown,
): T[] {
  const noticed = new Set(readKeys(stored));
  const picked: T[] = [];
  for (const item of items) {
    const key = getMissingResourceKey(item);
    if (!noticed.has(key)) {
      noticed.add(key);
      picked.push(item);
    }
  }
  return picked;
}

export function addNoticedMissing(
  stored: unknown,
  items: readonly InstalledResourceRef[],
): string[] {
  const keys = new Set(readKeys(stored));
  items.forEach((item) => keys.add(getMissingResourceKey(item)));
  return [...keys].slice(-MAX_NOTICED_KEYS);
}

/** An index update cannot bring these back, so no Update action is offered. */
export function isUnresolvableStatus(status: UpstreamStatus): boolean {
  return status.kind === "renamed" || status.kind === "removed";
}

/**
 * Names and paths from third-party repositories go into notifications, which
 * render `[label](command:...)` links, so link and control syntax is removed.
 */
export function toNoticeText(value: string): string {
  return Array.from(value.slice(0, 200), (character) => {
    const code = character.charCodeAt(0);
    if (character === "[" || character === "]") {
      return "";
    }
    return code < 32 || code === 127 ? " " : character;
  }).join("");
}

export function describeUnresolvedResource(
  name: string,
  status: UpstreamStatus | "unregistered",
  ja: boolean,
): string {
  const label = toNoticeText(name);
  if (status === "unregistered") {
    return ja ? `${label}（ソース未登録）` : `${label} (source not registered)`;
  }
  if (status.kind === "renamed") {
    const to = toNoticeText(status.to);
    return ja
      ? `${label}（${to} に改名${status.pathReused ? "、元の場所は別の内容" : ""}）`
      : `${label} (renamed to ${to}${status.pathReused ? "; the old path now holds something else" : ""})`;
  }
  if (status.kind === "removed") {
    return ja ? `${label}（上流で削除）` : `${label} (removed upstream)`;
  }
  return label;
}
