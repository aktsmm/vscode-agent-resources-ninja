import type { Bundle, Skill, SkillIndex, Source } from "./skillIndex";

/**
 * Why a scan failed, as a type so the classification survives translation of the
 * message. `empty-scan-unverified` means candidate files were found but none could
 * be read, which a retry can fix; the other two do not change by themselves.
 */
export type SourceScanErrorKind =
  | "empty-scan"
  | "empty-scan-unverified"
  | "identity-changed";

export class SourceScanError extends Error {
  constructor(
    public readonly kind: SourceScanErrorKind,
    public readonly sourceId: string,
    message: string,
  ) {
    super(message);
    this.name = "SourceScanError";
  }
}

export function isSourceScanError(error: unknown): error is SourceScanError {
  return error instanceof SourceScanError;
}

/**
 * A scan that succeeds but returns nothing is indistinguishable from a repository
 * that was renamed, emptied, or restructured, so the existing index is kept unless
 * the caller explicitly opts into shrinking it.
 */
export class EmptySourceScanError extends SourceScanError {
  /** The index after the scan stamped its source as indexed, when it did. */
  indexAfterFailure?: SkillIndex;

  constructor(
    sourceId: string,
    message: string,
    kind: "empty-scan" | "empty-scan-unverified" = "empty-scan",
  ) {
    super(kind, sourceId, message);
    this.name = "EmptySourceScanError";
  }
}

export function isEmptySourceScanError(
  error: unknown,
): error is EmptySourceScanError {
  return error instanceof EmptySourceScanError;
}

/**
 * `candidateCount` is how many resource files the scan read. Zero resources out of
 * a non-zero count means the reads failed, not that the source is empty, so only a
 * scan with no candidates at all is reported as a lasting empty result.
 * `undefined` (a scanner that does not count) is treated as lasting.
 */
export function createEmptySourceScanError(
  sourceId: string,
  sourceName?: string,
  candidateCount?: number,
): EmptySourceScanError {
  return new EmptySourceScanError(
    sourceId,
    `Scanning ${sourceName || sourceId} returned no resources while ${sourceId} still has indexed resources. The existing index was kept.`,
    candidateCount ? "empty-scan-unverified" : "empty-scan",
  );
}

/**
 * Resources are matched by kind and path inside one source; the name only picks
 * between entries that share a path.
 */
export function resourceScanKey(resource: Pick<Skill, "kind" | "path">): string {
  const resourcePath = resource.path
    .replace(/\\/g, "/")
    .replace(/(^|\/)skill\.md$/i, "")
    .replace(/^\/+|\/+$/g, "");
  return `${resource.kind || "skill"}\0${resourcePath}`;
}

/** Added by the scanner in front of a description; it is not the author's text. */
const SCAN_ANNOTATION = /^\[Agent Plugins 1\.0\.0: (?:[^[\]]|\[[^\]]*\])*\]\s*/;
/** Kana (half-width too); kanji alone cannot be told apart from Chinese. */
const JAPANESE_KANA = /[\u3040-\u30ff\uff66-\uff9f]/;

/**
 * The upstream description replaces the stored one unless it is missing or only
 * scanner-made. A Japanese description stored by an earlier version moves to
 * `description_ja`, so a newer English one does not erase it.
 */
export function mergeScannedDescription(
  previous: Pick<Skill, "description" | "description_ja"> | undefined,
  next: Pick<Skill, "description" | "description_ja">,
  isPlaceholder: boolean,
): { description: string; description_ja?: string } {
  const annotation = SCAN_ANNOTATION.exec(next.description)?.[0] ?? "";
  const stored = (previous?.description ?? "").replace(SCAN_ANNOTATION, "");
  const description =
    (isPlaceholder || !next.description.trim()) && stored
      ? `${annotation}${stored}`
      : next.description;
  const translated =
    next.description_ja ||
    previous?.description_ja ||
    (JAPANESE_KANA.test(stored) && !JAPANESE_KANA.test(description)
      ? stored
      : undefined);
  return translated
    ? { description, description_ja: translated }
    : { description };
}

/**
 * Applies one successful scan to a source's stored resources. A resource whose
 * file could not be read stays exactly as it was (`retained`).
 */
export function mergeScannedResources(input: {
  previous: readonly Skill[];
  scanned: readonly Skill[];
  /** `resourceScanKey`s whose description the scanner made up. */
  placeholders?: ReadonlySet<string>;
  /** `resourceScanKey`s listed in the repository but not read. */
  failed?: ReadonlySet<string>;
}): { skills: Skill[]; retained: Skill[] } {
  const stored = new Map<string, Skill[]>();
  for (const resource of input.previous) {
    const key = resourceScanKey(resource);
    stored.set(key, [...(stored.get(key) ?? []), resource]);
  }
  const scannedKeys = new Set<string>();
  const skills = input.scanned.map((resource) => {
    const key = resourceScanKey(resource);
    scannedKeys.add(key);
    const candidates = stored.get(key) ?? [];
    return {
      ...resource,
      ...mergeScannedDescription(
        candidates.find((candidate) => candidate.name === resource.name) ??
          (candidates.length === 1 ? candidates[0] : undefined),
        resource,
        input.placeholders?.has(key) ?? false,
      ),
    };
  });
  const retained = input.previous.filter((resource) => {
    const key = resourceScanKey(resource);
    return !scannedKeys.has(key) && !!input.failed?.has(key);
  });
  // An unread entry is not replaced by a same-named one found at another path.
  // An entry already stored at its own path is a different resource and stays.
  for (const resource of retained) {
    const duplicate = skills.findIndex(
      (candidate) =>
        !stored.has(resourceScanKey(candidate)) &&
        (candidate.kind || "skill") === (resource.kind || "skill") &&
        candidate.name.toLowerCase() === resource.name.toLowerCase(),
    );
    if (duplicate >= 0) {
      skills.splice(duplicate, 1);
    }
  }
  return { skills, retained };
}

export interface SourceScanReconcileInput {
  existingSkills: readonly Skill[];
  scannedSkills: readonly Skill[];
  existingBundles?: readonly Bundle[];
  scannedBundles?: readonly Bundle[];
  allowEmptyResult?: boolean;
}

export interface SourceScanReconcileResult {
  keptExisting: boolean;
  skills: Skill[];
  bundles: Bundle[];
}

export function reconcileSourceScanResult(
  input: SourceScanReconcileInput,
): SourceScanReconcileResult {
  const existingSkills = [...input.existingSkills];
  const existingBundles = [...(input.existingBundles || [])];
  const scannedSkills = [...input.scannedSkills];
  const scannedBundles = [...(input.scannedBundles || [])];

  if (
    !input.allowEmptyResult &&
    scannedSkills.length === 0 &&
    existingSkills.length > 0
  ) {
    return {
      keptExisting: true,
      skills: existingSkills,
      bundles: existingBundles,
    };
  }

  return {
    keptExisting: false,
    skills: scannedSkills,
    bundles: scannedBundles,
  };
}

/**
 * A source that suddenly points at a different GitHub repository id is treated as
 * a takeover (repo-jacking) rather than an update, because the name can be
 * re-registered by anyone after the original repository is deleted or renamed away.
 */
export class SourceRepositoryChangedError extends SourceScanError {
  constructor(
    sourceId: string,
    public readonly expectedRepoId: number,
    public readonly actualRepoId: number,
    message: string,
  ) {
    super("identity-changed", sourceId, message);
    this.name = "SourceRepositoryChangedError";
  }
}

export function isSourceRepositoryChangedError(
  error: unknown,
): error is SourceRepositoryChangedError {
  return error instanceof SourceRepositoryChangedError;
}

export interface SourceRepositoryIdentityInput {
  sourceId?: string;
  sourceName?: string;
  expectedRepoId?: number;
  actualRepoId?: number;
  allowRepositoryChange?: boolean;
}

/**
 * Trust-on-first-use: the first successful scan records the repository id and every
 * later scan must match it. An unavailable id (rate limit, private repo, older
 * index entry) leaves the check disabled rather than blocking the scan.
 */
export function assertSourceRepositoryIdentity(
  input: SourceRepositoryIdentityInput,
): void {
  if (
    input.allowRepositoryChange ||
    input.expectedRepoId === undefined ||
    input.actualRepoId === undefined ||
    input.expectedRepoId === input.actualRepoId
  ) {
    return;
  }

  const sourceId = input.sourceId || "unknown source";
  throw new SourceRepositoryChangedError(
    sourceId,
    input.expectedRepoId,
    input.actualRepoId,
    `${input.sourceName || sourceId} now resolves to a different GitHub repository (recorded id ${input.expectedRepoId}, current id ${input.actualRepoId}). The update was refused because the repository may have been renamed away and re-registered by someone else.`,
  );
}

/**
 * Keeps curated fields (name, description, includePaths, ...) and only takes the
 * facts a scan is authoritative for.
 */
export function mergeScannedSource(existing: Source, scanned: Source): Source {
  return {
    ...existing,
    url: scanned.url || existing.url,
    repoId: scanned.repoId ?? existing.repoId,
  };
}
