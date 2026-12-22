// スキル検索機能
// キーワードやカテゴリでスキルを検索

import * as vscode from "vscode";
import {
  SkillIndex,
  Skill,
  Source,
  ResourceKind,
  getLocalizedDescription,
  getIndexResources,
  getIndexSources,
  getResourceKind,
  getResourceKindIcon,
  getResourceKindLabel,
} from "./skillIndex";
import { isJapanese } from "./i18n";
import {
  getInvocationIconId,
  getInvocationLabelText,
  normalizeSkillInvocation,
} from "./skillInvocationMode";
import type { WorkspaceSkill } from "./treeProvider";
import type { UserResource } from "./userResourceScanner";

// QuickPick用のアイテム型
export interface SkillQuickPickItem extends vscode.QuickPickItem {
  skill: Skill;
}

/**
 * A cached or shared index is untrusted input, so an array of the right shape can
 * still hold holes. Dropping them here keeps every lookup below free of null checks.
 */
function isRecord<T>(value: T): value is T & object {
  return !!value && typeof value === "object";
}

/**
 * ソースタイプの優先度を取得
 */
function getSourceTypePriority(sourceId: string, sources: Source[]): number {
  const source = sources.find((s) => s.id === sourceId);
  if (!source) return 99;
  const priority: Record<string, number> = {
    official: 0,
    "awesome-list": 1,
    community: 2,
  };
  return priority[source.type] ?? 99;
}

function getSourceDisplayName(sourceId: string, sources: Source[]): string {
  return sources.find((source) => source.id === sourceId)?.name || sourceId;
}

function formatSourceDisplayName(sourceId: string, sources: Source[]): string {
  const displayName = getSourceDisplayName(sourceId, sources);
  const maxLength = 44;
  if (displayName.length <= maxLength) {
    return displayName;
  }
  return `${displayName.slice(0, maxLength - 3)}...`;
}

function isPluginPath(resourcePath: string): boolean {
  return /^plugins?\//.test(resourcePath.replace(/\\/g, "/"));
}

function compareSearchTieBreakers(
  first: Skill,
  second: Skill,
  sources: Source[],
): number {
  const priorityA = getSourceTypePriority(first.source, sources);
  const priorityB = getSourceTypePriority(second.source, sources);
  if (priorityA !== priorityB) return priorityA - priorityB;

  const nameCompare = first.name.localeCompare(second.name);
  if (nameCompare !== 0) return nameCompare;

  const firstIsPluginPath = isPluginPath(first.path);
  const secondIsPluginPath = isPluginPath(second.path);
  if (firstIsPluginPath !== secondIsPluginPath) {
    return firstIsPluginPath ? 1 : -1;
  }

  if (first.path.length !== second.path.length) {
    return first.path.length - second.path.length;
  }

  return first.source.localeCompare(second.source);
}

function getDuplicateNameCounts(resources: Skill[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const resource of resources) {
    const key = `${getResourceKind(resource)}:${resource.name.toLowerCase()}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

function hasDuplicateName(
  skill: Skill,
  duplicateNameCounts: Map<string, number>,
): boolean {
  const key = `${getResourceKind(skill)}:${skill.name.toLowerCase()}`;
  return (duplicateNameCounts.get(key) || 0) > 1;
}

/**
 * スキルの検索スコアを計算
 * 高いスコア = より関連性が高い
 */
function calculateSearchScore(skill: Skill, keywords: string[]): number {
  let score = 0;
  const nameLower = skill.name.toLowerCase();
  const descLower = skill.description.toLowerCase();
  const descJaLower = skill.description_ja?.toLowerCase() || "";
  const categoriesLower = skill.categories.map((c) => c.toLowerCase());
  const sourceLower = skill.source.toLowerCase();

  for (const keyword of keywords) {
    // 名前の完全一致（最高スコア）
    if (nameLower === keyword) {
      score += 100;
    }
    // 名前の先頭一致
    else if (nameLower.startsWith(keyword)) {
      score += 50;
    }
    // 名前の部分一致
    else if (nameLower.includes(keyword)) {
      score += 30;
    }
    // カテゴリの一致
    if (categoriesLower.some((cat) => cat.includes(keyword))) {
      score += 20;
    }
    // 説明文の一致（英語・日本語）
    if (descLower.includes(keyword) || descJaLower.includes(keyword)) {
      score += 10;
    }
    // ソースの一致
    if (sourceLower.includes(keyword)) {
      score += 5;
    }
  }

  return score;
}

export const MAX_SEARCH_RESULTS = 100;

/**
 * スキルを検索してQuickPickアイテムに変換
 */
export function searchSkills(
  index: SkillIndex | undefined,
  query: string,
  kindFilter?: ResourceKind,
): SkillQuickPickItem[] {
  return searchSkillsWithTotal(index, query, kindFilter).items;
}

/** 表示は上位 100 件まで。`total` は打ち切る前の一致件数。 */
export function searchSkillsWithTotal(
  index: SkillIndex | undefined,
  query: string,
  kindFilter?: ResourceKind,
): { items: SkillQuickPickItem[]; total: number } {
  // インデックスが未ロードまたは不正な場合は例外を投げず空結果を返す
  const indexResources = getIndexResources(index).filter(isRecord);
  const indexSources = getIndexSources(index).filter(isRecord);
  if (!index || indexResources.length === 0) {
    return { items: [], total: 0 };
  }
  const lowerQuery = query.toLowerCase().trim();
  const resources = kindFilter
    ? indexResources.filter((skill) => getResourceKind(skill) === kindFilter)
    : indexResources;
  const toResult = (matched: Skill[]) => {
    const visibleResources = matched.slice(0, MAX_SEARCH_RESULTS);
    const duplicateNameCounts = getDuplicateNameCounts(visibleResources);
    return {
      items: visibleResources.map((skill) =>
        skillToQuickPickItem(skill, indexSources, duplicateNameCounts),
      ),
      total: matched.length,
    };
  };

  // クエリが空の場合はソースタイプ順でソートして返す
  if (!lowerQuery) {
    return toResult(
      [...resources].sort((a, b) =>
        compareSearchTieBreakers(a, b, indexSources),
      ),
    );
  }

  // スペース区切りで複数キーワード対応（AND検索）
  const keywords = lowerQuery.split(/\s+/).filter((k) => k.length > 0);

  // スコア付きでフィルタリング
  const scoredSkills = resources
    .map((skill) => ({
      skill,
      score: calculateSearchScore(skill, keywords),
    }))
    .filter(({ score }) => score > 0);

  // ソート: 一致度の高い順 → ソースタイプ → 名前順
  scoredSkills.sort((a, b) => {
    // まずスコアで比較（高い順）
    if (b.score !== a.score) return b.score - a.score;

    return compareSearchTieBreakers(a.skill, b.skill, indexSources);
  });

  return toResult(scoredSkills.map(({ skill }) => skill));
}

/**
 * スキルをQuickPickアイテムに変換
 */
function skillToQuickPickItem(
  skill: Skill,
  sources: Source[],
  duplicateNameCounts: Map<string, number>,
): SkillQuickPickItem {
  const isJa = isJapanese();
  const categoryTags =
    skill.categories.length > 0
      ? skill.categories.map((c) => `#${c}`).join(" ")
      : "";
  const desc = getLocalizedDescription(skill, isJa);
  const kind = getResourceKind(skill);
  const kindLabel = getResourceKindLabel(kind, isJa);
  const icon = getInvocationIconId(
    kind === "skill" ? skill.invocation : undefined,
    getResourceKindIcon(kind),
  );
  const invocation =
    kind === "skill" ? normalizeSkillInvocation(skill.invocation) : "auto";
  const invocationBadge =
    invocation === "auto"
      ? ""
      : ` · ${getInvocationLabelText(invocation, isJa)}`;
  const sourceName = formatSourceDisplayName(skill.source, sources);
  const isDuplicate = hasDuplicateName(skill, duplicateNameCounts);

  return {
    label: `$(${icon}) ${skill.name}`,
    description: `$(repo) ${sourceName} · ${kindLabel}${invocationBadge}`,
    detail: `${desc || (isJa ? "説明なし" : "No description")}${
      categoryTags ? `  ${categoryTags}` : ""
    }${isDuplicate ? `\n${isJa ? "Source" : "Source"}: ${skill.source} · Path: ${skill.path}` : ""}`,
    skill: skill,
  };
}

export interface InstalledSearchEntry {
  resource: Skill;
  fullPath: string;
  location: string;
}

export interface InstalledQuickPickItem extends vscode.QuickPickItem {
  entry: InstalledSearchEntry;
}

/** 両方のインストール済みビューの内容を 1 つの検索対象にまとめる。同じファイルはワークスペース側を残す。 */
export function toInstalledSearchEntries(
  workspaceResources: readonly WorkspaceSkill[],
  userResources: readonly UserResource[],
): InstalledSearchEntry[] {
  const isJa = isJapanese();
  const entries = new Map<string, InstalledSearchEntry>();
  const add = (
    resource: Omit<Skill, "source" | "categories" | "path"> & {
      source?: string;
      categories?: string[];
      relativePath: string;
      fullPath: string;
    },
    location: string,
  ): void => {
    let key = resource.fullPath.replace(/\\/g, "/");
    if (process.platform === "win32") key = key.toLowerCase();
    if (entries.has(key)) return;
    entries.set(key, {
      resource: {
        kind: resource.kind,
        name: resource.name,
        description: resource.description || "",
        description_ja: resource.description_ja,
        invocation: resource.invocation,
        source:
          resource.source && resource.source !== "unknown"
            ? resource.source
            : "local",
        categories: resource.categories || [],
        path: resource.relativePath,
      },
      fullPath: resource.fullPath,
      location,
    });
  };

  for (const resource of workspaceResources) {
    add(resource, isJa ? "ワークスペース" : "Workspace");
  }
  for (const resource of userResources) {
    const location = resource.isBuiltIn
      ? `${isJa ? "組み込み" : "Built-in"} · ${resource.tool}`
      : resource.scope === "extension"
        ? `${isJa ? "拡張同梱" : "Extension"} · ${resource.tool}`
        : resource.scopeLabel;
    add(resource, location);
  }
  return [...entries.values()];
}

/** リモート検索と同じスコアで、インストール済みリソースを検索する。件数は打ち切らない。 */
export function searchInstalledResources(
  entries: readonly InstalledSearchEntry[],
  query: string,
): InstalledQuickPickItem[] {
  const keywords = query.toLowerCase().split(/\s+/).filter(Boolean);
  const isJa = isJapanese();
  return entries
    .map((entry) => ({
      entry,
      score: calculateSearchScore(entry.resource, keywords),
    }))
    .filter(({ score }) => keywords.length === 0 || score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        compareSearchTieBreakers(a.entry.resource, b.entry.resource, []),
    )
    .map(({ entry }) => {
      const { resource } = entry;
      const kind = getResourceKind(resource);
      const invocation =
        kind === "skill"
          ? normalizeSkillInvocation(resource.invocation)
          : "auto";
      return {
        label: `$(${getInvocationIconId(invocation, getResourceKindIcon(kind))}) ${resource.name}`,
        description: [
          getResourceKindLabel(kind, isJa),
          entry.location,
          resource.source === "local" ? undefined : resource.source,
          invocation === "auto"
            ? undefined
            : getInvocationLabelText(invocation, isJa),
        ]
          .filter(Boolean)
          .join(" · "),
        detail: `${resource.path} — ${
          getLocalizedDescription(resource, isJa) ||
          (isJa ? "説明なし" : "No description")
        }`,
        // 絞り込みは上のスコアで行うので、QuickPick 側のラベル一致で隠させない
        alwaysShow: true,
        entry,
      };
    });
}

/**
 * カテゴリでスキルをグループ化
 */
export function groupByCategory(index: SkillIndex): Map<string, Skill[]> {
  const groups = new Map<string, Skill[]>();

  for (const skill of getIndexResources(index)) {
    for (const category of skill.categories) {
      if (!groups.has(category)) {
        groups.set(category, []);
      }
      groups.get(category)!.push(skill);
    }
  }

  return groups;
}

/**
 * ソースでスキルをグループ化
 */
export function groupBySource(index: SkillIndex): Map<string, Skill[]> {
  const groups = new Map<string, Skill[]>();

  for (const skill of getIndexResources(index)) {
    if (!groups.has(skill.source)) {
      groups.set(skill.source, []);
    }
    groups.get(skill.source)!.push(skill);
  }

  return groups;
}
