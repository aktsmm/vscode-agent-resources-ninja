// サイドバー TreeView プロバイダー
// ワークスペーススキル（統合）とブラウズ用のツリービューを提供

import * as vscode from "vscode";
import {
  SkillIndex,
  Skill,
  loadSkillIndex,
  Source,
  Bundle,
  Category,
  ResourceKind,
  getLocalizedDescription,
  getResourceKind,
  getResourceKindIcon,
  getResourceKindLabel,
  getIndexBundles,
  getIndexResources,
  getIndexSources,
} from "./skillIndex";
import { getInstalledSkillsWithMeta } from "./skillInstaller";
import { scanUserResources, type UserResource } from "./userResourceScanner";
import { LocalSkill, scanLocalSkills } from "./localSkillScanner";
import { isJapanese, messages } from "./i18n";
import { getSkillId } from "./skillPreview";
import {
  formatMcpLifecycleLabel,
  formatMcpLifecycleTooltipLines,
  getMcpConfigLifecycleStatus,
} from "./mcpConfigManager";
import {
  getHookConfigDiagnostics,
  HookConfigDiagnostics,
} from "./hookConfigManager";
import {
  getInstalledResourceKey,
  getPluginIdFromPath,
  getPluginPackageCandidates,
  getPluginPackageId,
  getPluginPackageLabel,
  getResourceIdentityKeys,
  isHookConfigFilePath,
  mapContainedSkillParents,
  PluginPackageInfo,
} from "./resourceKinds";
import {
  getConfiguredSkillsDirectory,
  getRelativeSkillsPathForWorkspace,
  isSameOrChildWorkspacePath,
} from "./customizationPaths";
import {
  getInvocationExplanationText,
  getInvocationIconId,
  normalizeArgumentHint,
  getInvocationLabelText,
  normalizeSkillInvocation,
  type SkillInvocation,
} from "./skillInvocationMode";
import {
  filterSkillsByInvocation,
  getSkillViewOptions,
  hasInvocationData,
  sortSkills,
} from "./skillListOptions";

const RESOURCE_KIND_ORDER: ResourceKind[] = [
  "skill",
  "agent",
  "instruction",
  "prompt",
  "hook",
  "mcp",
  "plugin",
  "cursor-rule",
  "reference",
];

type RemoteResourceViewMode = "repositoryFirst" | "resourceTypeFirst";

interface PluginGroup {
  id: string;
  label: string;
  resources: Skill[];
  packageInfo?: PluginPackageInfo;
}

interface WorkspacePluginGroup {
  id: string;
  resources: WorkspaceSkill[];
}

function formatResourceKindCountSummary(
  resources: Array<{ kind?: ResourceKind }>,
  isJa: boolean,
): string | undefined {
  const counts = new Map<ResourceKind, number>();
  for (const resource of resources) {
    const kind = resource.kind || "skill";
    counts.set(kind, (counts.get(kind) || 0) + 1);
  }
  if (counts.size === 0) {
    return undefined;
  }
  const englishLabel = (kind: ResourceKind, count: number): string => {
    switch (kind) {
      case "skill":
        return count === 1 ? "skill" : "skills";
      case "agent":
        return count === 1 ? "agent" : "agents";
      case "instruction":
        return count === 1 ? "instruction" : "instructions";
      case "prompt":
        return count === 1 ? "prompt" : "prompts";
      case "hook":
        return count === 1 ? "hook" : "hooks";
      case "mcp":
        return "MCP";
      case "plugin":
        return count === 1 ? "plugin" : "plugins";
      case "cursor-rule":
        return count === 1 ? "Cursor rule" : "Cursor rules";
      case "reference":
        return count === 1 ? "reference" : "references";
      default:
        return kind;
    }
  };
  return RESOURCE_KIND_ORDER.filter((kind) => counts.has(kind))
    .map((kind) => {
      const count = counts.get(kind) || 0;
      if (isJa) {
        return `${count}件の${getResourceKindLabel(kind, true)}`;
      }
      return `${count} ${englishLabel(kind, count)}`;
    })
    .join(" + ");
}

const containedCountCache = new WeakMap<object, Map<unknown, number>>();

/** 親スキルごとの内包スキル数。行ごとに全件を走査しないよう、対応表ごとに 1 回だけ数える。 */
function getContainedSkillCounts<T>(
  containedParents: Map<T, T>,
): Map<T, number> {
  let counts = containedCountCache.get(containedParents);
  if (!counts) {
    counts = new Map<unknown, number>();
    for (const parent of containedParents.values()) {
      counts.set(parent, (counts.get(parent) ?? 0) + 1);
    }
    containedCountCache.set(containedParents, counts);
  }
  return counts as Map<T, number>;
}

function getContainedSkillsLabel(count: number): string | undefined {
  if (count === 0) {
    return undefined;
  }
  return isJapanese() ? `内包スキル ${count} 件` : `${count} contained`;
}

function getWorkspacePluginId(resource: WorkspaceSkill): string | undefined {
  return (
    getPluginIdFromPath(resource.remotePath) ||
    getPluginIdFromPath(resource.relativePath) ||
    getPluginIdFromPath(resource.fullPath)
  );
}

function getInvocationLabel(invocation: SkillInvocation | undefined): string {
  return getInvocationLabelText(invocation, isJapanese());
}

function getInvocationExplanation(
  invocation: SkillInvocation | undefined,
  name: string,
): string {
  return getInvocationExplanationText(invocation, name, isJapanese());
}

/** 絞り込みで 0 件になったときの案内。インデックス未更新と本当に該当なしを見分ける。 */
function createFilteredEmptyItem(
  resources: ReadonlyArray<{ kind?: string; invocation?: unknown }>,
  checkIndexData: boolean,
): SkillTreeItem {
  const isJa = isJapanese();
  const lacksData = checkIndexData && !hasInvocationData(resources);
  return new SkillTreeItem(
    lacksData
      ? isJa
        ? "呼び出しモードの情報がインデックスにありません"
        : "The index has no invocation-mode data yet"
      : isJa
        ? "絞り込みに一致するスキルがありません"
        : "No skills match the filter",
    lacksData
      ? isJa
        ? "「インデックス更新」を実行すると取得されます"
        : "Run 'Update Index' to fetch it"
      : isJa
        ? "ビュー上部のアイコンで「すべて表示」に戻せます"
        : "Reset the filter with the icon in the view title",
    vscode.TreeItemCollapsibleState.None,
    "placeholder",
  );
}

/**
 * ワークスペーススキル情報（統合型）
 */
export interface WorkspaceSkill {
  kind?: Skill["kind"];
  name: string;
  description: string;
  description_ja?: string;
  relativePath: string;
  fullPath: string;
  isInstalled: boolean; // configured skills directory 配下か
  isRegistered: boolean; // instruction file に登録済みか
  disableModelInvocation?: boolean; // 手動専用スキル
  invocation?: SkillInvocation; // skill の呼び出しモード（SKILL.md の frontmatter）
  isBuiltIn?: boolean; // VS Code / Copilot Chat built-in resource
  incomplete?: boolean; // 実体を取得できず、生成テンプレートだけが残っている
  reinstallDisabled?: boolean;
  reinstallDisabledReason?: string;
  reinstallDisabledAt?: string;
  metadataStatus?: "unreadable" | "invalid";
  source?: string; // インストール元ソース
  remotePath?: string;
  categories?: string[];
  // 公式仕様に基づくメタデータ
  license?: string; // ライセンス（例: MIT, Apache-2.0）
  author?: string; // 作成者
  version?: string; // バージョン
  lifecycleLabel?: string;
  lifecycleTooltipLines?: string[];
}

/** 1 つのワークスペースフォルダーにあるリソース。ビューと、全フォルダーを対象にする検索で使う。 */
export async function scanWorkspaceResources(
  workspaceUri: vscode.Uri,
): Promise<{ resources: WorkspaceSkill[]; installedCount: number }> {
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const skillsDir = getRelativeSkillsPathForWorkspace(
    getConfiguredSkillsDirectory(config),
  );

  // 1. 全 SKILL.md をスキャン（.github/skills 含む）
  const allLocalSkills = await scanLocalSkills(workspaceUri, true, true, false, {
    includeAutoDetectedSkillRoots: true,
  });

  // 2. インストール済みスキル（メタデータ付き）
  const installedMeta = await getInstalledSkillsWithMeta(workspaceUri);

  // 3. 統合
  const skillMap = new Map<string, WorkspaceSkill>();

  // まず全てのスキャン結果を追加
  for (const local of allLocalSkills) {
    const isInstalled =
      local.kind && local.kind !== "skill"
        ? true
        : skillsDir
          ? isSameOrChildWorkspacePath(local.relativePath, skillsDir)
          : false;
    const resourceKey = getInstalledResourceKey(local);
    skillMap.set(resourceKey, {
      kind: local.kind,
      name: local.name,
      description: local.description || "",
      description_ja: local.description_ja,
      relativePath: local.relativePath,
      fullPath: local.fullPath, // スキャン結果の実際のパスを使用
      isInstalled,
      isRegistered: local.isRegistered,
      disableModelInvocation: local.disableModelInvocation,
      invocation: local.invocation,
      isBuiltIn: local.isBuiltIn,
      source: local.source || (isInstalled ? undefined : "local"),
      remotePath: local.remotePath,
      categories: local.categories,
      incomplete: local.incomplete,
      reinstallDisabled: local.reinstallDisabled,
      reinstallDisabledReason: local.reinstallDisabledReason,
      reinstallDisabledAt: local.reinstallDisabledAt,
      metadataStatus: local.metadataStatus,
    });
  }

  // インストール済みスキルのメタデータで補完
  for (const meta of installedMeta) {
    const metaKey = getInstalledResourceKey({
      kind: "skill",
      name: meta.name,
      relativePath: meta.relativePath,
    });
    const existing = skillMap.get(metaKey);
    if (existing) {
      existing.kind = "skill";
      // メタデータがあれば補完
      existing.description = meta.description || existing.description;
      existing.description_ja = meta.description_ja;
      existing.source = meta.source || existing.source;
      existing.remotePath = meta.remotePath || existing.remotePath;
      existing.categories = meta.categories?.length
        ? meta.categories
        : existing.categories;
      existing.isInstalled = true;
      existing.isRegistered = true; // インストール済みは常に登録済み扱い
      // メタデータ情報を追加
      existing.license = meta.license;
      existing.author = meta.author;
      existing.version = meta.version;
      existing.incomplete = meta.incomplete || existing.incomplete;
      existing.reinstallDisabled = meta.reinstallDisabled;
      existing.reinstallDisabledReason = meta.reinstallDisabledReason;
      existing.reinstallDisabledAt = meta.reinstallDisabledAt;
      existing.fullPath = meta.skillFilePath || existing.fullPath;
    } else if (meta.skillFilePath) {
      skillMap.set(metaKey, {
        kind: "skill",
        name: meta.name,
        description: meta.description || "",
        description_ja: meta.description_ja,
        relativePath: meta.relativePath || meta.name,
        fullPath: meta.skillFilePath,
        isInstalled: true,
        isRegistered: true,
        source: meta.source || "unknown",
        remotePath: meta.remotePath,
        categories: meta.categories,
        license: meta.license,
        author: meta.author,
        version: meta.version,
        incomplete: meta.incomplete,
        reinstallDisabled: meta.reinstallDisabled,
        reinstallDisabledReason: meta.reinstallDisabledReason,
        reinstallDisabledAt: meta.reinstallDisabledAt,
      });
    }
  }

  // ソート: インストール済み → ローカル登録済み → ローカル未登録
  const resources = Array.from(skillMap.values()).sort((a, b) => {
    const orderA = a.isInstalled ? 0 : a.isRegistered ? 1 : 2;
    const orderB = b.isInstalled ? 0 : b.isRegistered ? 1 : 2;
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name);
  });
  return { resources, installedCount: installedMeta.length };
}

function formatHookEventCounts(
  eventCounts: Record<string, number>,
): string | undefined {
  const entries = Object.entries(eventCounts);
  if (entries.length === 0) {
    return undefined;
  }
  return entries
    .map(([eventName, count]) => `${eventName}(${count})`)
    .join(", ");
}

function formatHookDiagnosticsLabel(
  diagnostics: HookConfigDiagnostics,
  isJa: boolean,
): string {
  switch (diagnostics.status) {
    case "configured":
      return isJa ? "設定済み" : "Configured";
    case "needsReview":
      return isJa ? "確認が必要" : "Needs review";
    case "notConfigured":
    default:
      return isJa ? "未設定" : "Not configured";
  }
}

function formatHookDiagnosticsTooltipLines(
  diagnostics: HookConfigDiagnostics,
  isJa: boolean,
): string[] {
  const sourceLabel = isJa ? "設定ソース" : "Config source";
  const rootLabel = isJa ? "Root hooks.json" : "Root hooks.json";
  const eventsLabel = isJa ? "イベント" : "Events";
  const missingLabel = isJa ? "未登録イベント" : "Missing events";
  const warningsLabel = isJa ? "警告" : "Warnings";
  const reasonLabel = isJa ? "理由" : "Reason";
  const lines = [
    `${sourceLabel}: ${diagnostics.source}`,
    `${rootLabel}: ${diagnostics.configUri.fsPath}`,
  ];
  const events = formatHookEventCounts(diagnostics.eventCounts);
  if (events) {
    lines.push(`${eventsLabel}: ${events}`);
  }
  const missing = formatHookEventCounts(diagnostics.missingByEvent);
  if (missing) {
    lines.push(`${missingLabel}: ${missing}`);
  }
  if (diagnostics.reason) {
    lines.push(`${reasonLabel}: ${diagnostics.reason}`);
  }
  if (diagnostics.warnings.length > 0) {
    lines.push(`${warningsLabel}: ${diagnostics.warnings.join("; ")}`);
  }
  return lines;
}

/**
 * ワークスペーススキル統合ビュー
 * - インストール済みスキル (configured skills directory 配下)
 * - ローカルスキル (それ以外の SKILL.md)
 * を統合表示
 */
export class WorkspaceSkillsProvider implements vscode.TreeDataProvider<SkillTreeItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<
    SkillTreeItem | undefined | null | void
  >();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;
  private workspaceSkills: WorkspaceSkill[] = [];
  private hasLoaded = false;

  constructor(
    private workspaceUri: vscode.Uri | undefined,
    private recentlyInstalled?: Set<string>,
  ) {}

  refresh(): void {
    this.workspaceSkills = [];
    this.hasLoaded = false;
    void vscode.commands.executeCommand(
      "setContext",
      "resourceNinja.hasInstalledSkills",
      false,
    );
    this._onDidChangeTreeData.fire();
  }

  /** 再スキャンせず、絞り込み・並べ替えの変更だけをツリーへ反映する。 */
  refreshView(): void {
    this._onDidChangeTreeData.fire();
  }

  /** ビューの絞り込みに関係なく、ビューが扱う全リソース。未読み込みなら読み込む。 */
  async getCurrentResources(): Promise<WorkspaceSkill[]> {
    if (this.workspaceUri && !this.hasLoaded) {
      await this.loadWorkspaceSkills();
      this.hasLoaded = true;
    }
    return this.workspaceSkills;
  }

  /** ビューの絞り込み・並べ替えを適用した一覧。元の `workspaceSkills` は変更しない。 */
  private getVisibleSkills(): WorkspaceSkill[] {
    const { filter, sort } = getSkillViewOptions("local");
    return sortSkills(
      filterSkillsByInvocation(this.workspaceSkills, filter),
      sort,
    );
  }

  getTreeItem(element: SkillTreeItem): vscode.TreeItem {
    return element;
  }

  // reveal() を使うために必要
  getParent(element: SkillTreeItem): SkillTreeItem | undefined {
    return element.parent;
  }

  async getChildren(element?: SkillTreeItem): Promise<SkillTreeItem[]> {
    if (!this.workspaceUri) {
      return [];
    }
    const workspaceRootFsPath = this.workspaceUri.fsPath;

    if (!this.hasLoaded) {
      await this.loadWorkspaceSkills();
      this.hasLoaded = true;
    }

    if (!element) {
      if (this.workspaceSkills.length === 0) {
        return [
          new SkillTreeItem(
            messages.noResourcesFound(),
            messages.installResourcesHint(messages.searchCommandTitle()),
            vscode.TreeItemCollapsibleState.None,
            "placeholder",
          ),
        ];
      }

      const items: SkillTreeItem[] = [];
      const visibleSkills = this.getVisibleSkills();
      const skillsHiddenByFilter =
        getSkillViewOptions("local").filter !== "all" &&
        this.workspaceSkills.some((skill) => (skill.kind || "skill") === "skill") &&
        !visibleSkills.some((skill) => (skill.kind || "skill") === "skill");
      if (skillsHiddenByFilter) {
        items.push(createFilteredEmptyItem(this.workspaceSkills, false));
      }
      this.addWorkspacePluginSection(items);
      items.push(
        ...this.getPresentWorkspaceResourceKinds().map((kind) => {
          const count = this.getWorkspaceResourceCountForKind(kind);
          const item = new SkillTreeItem(
            getResourceKindLabel(kind, isJapanese()),
            `${count} resources`,
            vscode.TreeItemCollapsibleState.Expanded,
            "workspaceResourceType",
            undefined,
            undefined,
            undefined,
            undefined,
            kind,
            undefined,
            undefined,
            workspaceRootFsPath,
          );
          item.iconPath = new vscode.ThemeIcon(getResourceKindIcon(kind));
          return item;
        }),
      );

      return items;
    }

    if (element.contextValue === "workspacePluginSection") {
      return this.getWorkspacePluginGroups().map((plugin) => {
        const item = new SkillTreeItem(
          plugin.id,
          `${plugin.resources.length} resources`,
          vscode.TreeItemCollapsibleState.Collapsed,
          "workspacePlugin",
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          plugin.id,
        );
        item.iconPath = new vscode.ThemeIcon(
          "extensions",
          new vscode.ThemeColor("charts.purple"),
        );
        return item;
      });
    }

    if (element.contextValue === "workspacePlugin" && element.pluginId) {
      return this.createArrangedWorkspaceItems(
        this.getWorkspacePluginResources(element.pluginId),
        element,
      );
    }

    if (
      element.contextValue === "workspaceResourceType" &&
      element.resourceKind
    ) {
      return this.createArrangedWorkspaceItems(
        this.getVisibleSkills().filter(
          (skill) =>
            !skill.isBuiltIn &&
            (skill.kind || "skill") === element.resourceKind,
        ),
        element,
      );
    }

    const itemSkill = element.skill as Partial<LocalSkill> | undefined;
    if (itemSkill?.kind === "skill" && itemSkill.fullPath) {
      const parentPath = itemSkill.fullPath;
      const parents = this.getContainedSkillParents();
      return [...parents]
        .filter(([, parent]) => parent.fullPath === parentPath)
        .map(([child]) =>
          this.createWorkspaceResourceItem(child, element, parents),
        );
    }

    return [];
  }

  /** 別スキルのフォルダー内にあるスキルと、その親スキル。表示中の一覧から求めるので、絞り込みで親が消えた子は最上位に出る。 */
  private getContainedSkillParents(): Map<WorkspaceSkill, WorkspaceSkill> {
    return mapContainedSkillParents(
      this.getVisibleSkills().filter(
        (skill) => !skill.isBuiltIn && (skill.kind || "skill") === "skill",
      ),
      (skill) => skill.fullPath,
    );
  }

  private createArrangedWorkspaceItems(
    skills: WorkspaceSkill[],
    parent: SkillTreeItem,
  ): SkillTreeItem[] {
    const parents = this.getContainedSkillParents();
    return skills
      .filter((skill) => !parents.has(skill))
      .map((skill) =>
        this.createWorkspaceResourceItem(skill, parent, parents),
      );
  }

  private getPresentWorkspaceResourceKinds(): ResourceKind[] {
    const present = new Set(
      this.getVisibleSkills()
        .filter((skill) => !skill.isBuiltIn)
        .map((skill) => skill.kind || "skill"),
    );
    return RESOURCE_KIND_ORDER.filter((kind) => present.has(kind));
  }

  private getWorkspaceResourceCountForKind(kind: ResourceKind): number {
    return this.getVisibleSkills().filter(
      (skill) => !skill.isBuiltIn && (skill.kind || "skill") === kind,
    ).length;
  }

  private getWorkspacePluginGroups(): WorkspacePluginGroup[] {
    const groups = new Map<string, WorkspaceSkill[]>();
    for (const resource of this.getVisibleSkills()) {
      if (resource.isBuiltIn) {
        continue;
      }
      const pluginId = getWorkspacePluginId(resource);
      if (!pluginId) {
        continue;
      }
      const resources = groups.get(pluginId) || [];
      resources.push(resource);
      groups.set(pluginId, resources);
    }
    return [...groups.entries()]
      .map(([id, resources]) => ({ id, resources }))
      .sort((a, b) => a.id.localeCompare(b.id));
  }

  private getWorkspacePluginResources(pluginId: string): WorkspaceSkill[] {
    return this.getVisibleSkills().filter(
      (resource) => getWorkspacePluginId(resource) === pluginId,
    );
  }

  private addWorkspacePluginSection(items: SkillTreeItem[]): void {
    const pluginGroups = this.getWorkspacePluginGroups();
    if (pluginGroups.length === 0) {
      return;
    }
    const resourceCount = pluginGroups.reduce(
      (total, plugin) => total + plugin.resources.length,
      0,
    );
    const item = new SkillTreeItem(
      isJapanese() ? "プラグイン由来" : "Plugin Origins",
      `${pluginGroups.length} groups · ${resourceCount} resources`,
      vscode.TreeItemCollapsibleState.Collapsed,
      "workspacePluginSection",
    );
    item.iconPath = new vscode.ThemeIcon(
      "extensions",
      new vscode.ThemeColor("charts.purple"),
    );
    items.push(item);
  }

  private createWorkspaceResourceItem(
    skill: WorkspaceSkill,
    parent?: SkillTreeItem,
    containedParents: Map<WorkspaceSkill, WorkspaceSkill> = new Map(),
  ): SkillTreeItem {
    const containedCount =
      getContainedSkillCounts(containedParents).get(skill) ?? 0;
    const hasContainedSkills = containedCount > 0;
    let statusIcon: string;
    let iconId: string;
    let iconColor: vscode.ThemeColor;

    const isRecent =
      getResourceIdentityKeys(skill).some((key) =>
        this.recentlyInstalled?.has(key),
      ) ?? false;
    const newBadge = isRecent ? "🆕 " : "";

    if (skill.isBuiltIn) {
      statusIcon = "";
      iconId = getResourceKindIcon(skill.kind || "skill");
      iconColor = new vscode.ThemeColor("charts.orange");
    } else if (skill.isInstalled || skill.isRegistered) {
      statusIcon = "✓";
      iconId = getResourceKindIcon(skill.kind || "skill");
      iconColor = new vscode.ThemeColor("charts.green");
    } else {
      statusIcon = "○";
      iconId = getResourceKindIcon(skill.kind || "skill");
      iconColor = new vscode.ThemeColor("charts.yellow");
    }

    const kind = skill.kind || "skill";
    const recentLabel = isRecent
      ? isJapanese()
        ? "最近インストール"
        : "Recently installed"
      : undefined;
    const sourceLabel =
      skill.source && skill.source !== "unknown" ? skill.source : undefined;
    const workspacePluginId = getWorkspacePluginId(skill);
    const workspacePluginLabel = workspacePluginId
      ? `${isJapanese() ? "プラグイン" : "Plugin"}: ${workspacePluginId}`
      : undefined;
    const isRemoteInstalled =
      !skill.metadataStatus &&
      !skill.reinstallDisabled &&
      !!sourceLabel &&
      !!skill.remotePath;
    const contextValue = skill.isBuiltIn
      ? "builtInResource"
      : skill.isInstalled
        ? isRemoteInstalled
          ? kind === "skill"
            ? "installedRemoteSkill"
            : "installedRemoteResource"
          : kind === "skill"
            ? "installedSkill"
            : "installedResource"
        : kind === "skill"
          ? "localSkill"
          : "localResource";
    const labelPrefix = statusIcon ? `${newBadge}${statusIcon} ` : newBadge;
    const incompleteLabel = isJapanese() ? "不完全" : "Incomplete";
    const metadataLabel = skill.metadataStatus
      ? isJapanese()
        ? `メタデータ${skill.metadataStatus === "invalid" ? "不正" : "読取不能"}`
        : `Metadata ${skill.metadataStatus}`
      : undefined;
    const reinstallDisabledLabel = skill.reinstallDisabled
      ? isJapanese()
        ? `再インストール無効${skill.reinstallDisabledReason ? ` (${skill.reinstallDisabledReason})` : ""}`
        : `Reinstall disabled${skill.reinstallDisabledReason ? ` (${skill.reinstallDisabledReason})` : ""}`
      : undefined;
    const baseDescription = skill.isBuiltIn
      ? `built-in · ${sourceLabel || "Built-in"}`
      : skill.isInstalled
        ? [
            recentLabel,
            sourceLabel ? `installed from ${sourceLabel}` : "installed",
            metadataLabel,
            reinstallDisabledLabel,
            skill.lifecycleLabel,
            workspacePluginLabel,
          ]
            .filter((part): part is string => !!part)
            .join(" · ")
        : [skill.lifecycleLabel, skill.relativePath]
            .filter((part): part is string => !!part)
            .join(" · ");
    const itemDescription = skill.incomplete
      ? [baseDescription, incompleteLabel].filter(Boolean).join(" · ")
      : baseDescription;
    const invocation =
      kind === "skill" ? normalizeSkillInvocation(skill.invocation) : "auto";
    const invocationBadge =
      invocation === "auto" ? undefined : getInvocationLabel(invocation);
    const item = new SkillTreeItem(
      `${labelPrefix}${skill.name}`,
      [invocationBadge, getContainedSkillsLabel(containedCount), itemDescription]
        .filter((part): part is string => !!part)
        .join(" · "),
      hasContainedSkills
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None,
      contextValue,
      {
        name: skill.name,
        kind,
        description: isJapanese()
          ? skill.description_ja || skill.description
          : skill.description,
        source: sourceLabel || "local",
        path: skill.relativePath,
        remotePath: skill.remotePath,
        categories: skill.categories || [],
        isLocal: !skill.isInstalled,
        fullPath: skill.fullPath,
        relativePath: skill.relativePath,
        isRegistered: skill.isRegistered,
        isBuiltIn: skill.isBuiltIn,
        invocation: skill.invocation,
        metadataStatus: skill.metadataStatus,
        reinstallDisabled: skill.reinstallDisabled,
        reinstallDisabledReason: skill.reinstallDisabledReason,
        reinstallDisabledAt: skill.reinstallDisabledAt,
      } as Skill & Partial<LocalSkill>,
      undefined,
      undefined,
      undefined,
      undefined,
      parent,
    );

    item.iconPath =
      skill.incomplete || skill.metadataStatus
        ? new vscode.ThemeIcon(
            "warning",
            new vscode.ThemeColor("errorForeground"),
          )
        : new vscode.ThemeIcon(
            getInvocationIconId(invocation, iconId),
            iconColor,
          );
    item.resourceUri = vscode.Uri.file(skill.fullPath);

    const statusText = skill.isBuiltIn
      ? isJapanese()
        ? "組み込み"
        : "Built-in"
      : skill.isInstalled
        ? isJapanese()
          ? "インストール済み"
          : "Installed"
        : skill.isRegistered
          ? skill.disableModelInvocation
            ? isJapanese()
              ? "ローカル（手動専用）"
              : "Local (Manual-only)"
            : isJapanese()
              ? "ローカル（登録済み）"
              : "Local (Registered)"
          : isJapanese()
            ? "ローカル（未登録）"
            : "Local (Not registered)";
    const accessibleStatusText = isRecent
      ? `${recentLabel} / ${statusText}`
      : statusText;
    const noDesc = isJapanese() ? "説明なし" : "No description";
    const pathLabel = isJapanese() ? "パス" : "Path";
    const statusLabel = isJapanese() ? "状態" : "Status";
    const descText = isJapanese()
      ? skill.description_ja || skill.description || noDesc
      : skill.description || noDesc;

    let metaInfo = "";
    if (skill.author) {
      metaInfo += `\n${isJapanese() ? "作成者" : "Author"}: ${skill.author}`;
    }
    if (skill.license) {
      metaInfo += `\n${isJapanese() ? "ライセンス" : "License"}: ${skill.license}`;
    }
    if (skill.version) {
      metaInfo += `\nVersion: ${skill.version}`;
    }

    const pluginInfo = workspacePluginLabel ? `\n${workspacePluginLabel}` : "";
    const lifecycleInfo = skill.lifecycleTooltipLines?.length
      ? `\n${skill.lifecycleTooltipLines.join("\n")}`
      : "";
    const incompleteInfo = skill.incomplete
      ? isJapanese()
        ? `\n⚠ 不完全: SKILL.md の実体を取得できていません。再インストールしてください。`
        : `\n⚠ Incomplete: SKILL.md content was not downloaded. Reinstall this resource.`
      : "";
    const metadataInfo = skill.metadataStatus
      ? isJapanese()
        ? `\n⚠ インストールメタデータを${skill.metadataStatus === "invalid" ? "解析" : "読み取り"}できないため、リモート操作を無効にしました。`
        : `\n⚠ Install metadata is ${skill.metadataStatus}; remote actions are disabled.`
      : "";
    const reinstallDisabledInfo = skill.reinstallDisabled
      ? isJapanese()
        ? `\n再インストール確認: 無効${skill.reinstallDisabledReason ? ` (${skill.reinstallDisabledReason})` : ""}`
        : `\nReinstall Check: disabled${skill.reinstallDisabledReason ? ` (${skill.reinstallDisabledReason})` : ""}`
      : "";
    const invocationInfo =
      invocation === "auto"
        ? ""
        : `\n${isJapanese() ? "呼び出し" : "Invocation"}: ${getInvocationLabel(invocation)} - ${getInvocationExplanation(invocation, skill.name)}`;
    item.tooltip = `${skill.name}\n${descText}${invocationInfo}${pluginInfo}${lifecycleInfo}${incompleteInfo}${metadataInfo}${reinstallDisabledInfo}\n${pathLabel}: ${skill.relativePath}\n${statusLabel}: ${accessibleStatusText}${metaInfo}`;
    item.command = {
      command: "vscode.open",
      title: isJapanese() ? "リソースを開く" : "Open Resource",
      arguments: [vscode.Uri.file(skill.fullPath)],
    };

    return item;
  }

  /**
   * ワークスペース内の全スキルを読み込み
   */
  private async loadWorkspaceSkills(): Promise<void> {
    if (!this.workspaceUri) {
      return;
    }

    const { resources, installedCount } = await scanWorkspaceResources(
      this.workspaceUri,
    );
    await vscode.commands.executeCommand(
      "setContext",
      "resourceNinja.hasInstalledSkills",
      installedCount > 0,
    );
    this.workspaceSkills = resources;

    await this.enrichWorkspaceResourceStatuses();
  }

  private async enrichWorkspaceResourceStatuses(): Promise<void> {
    if (!this.workspaceUri) {
      return;
    }
    for (const resource of this.workspaceSkills) {
      const kind = resource.kind || "skill";
      if (kind === "mcp") {
        const status = await getMcpConfigLifecycleStatus(
          this.workspaceUri,
          vscode.Uri.file(resource.fullPath),
        );
        resource.lifecycleLabel = `${getResourceKindLabel(kind, isJapanese())}: ${formatMcpLifecycleLabel(status, isJapanese())}`;
        resource.lifecycleTooltipLines = formatMcpLifecycleTooltipLines(
          status,
          isJapanese(),
        );
      }
      if (kind === "hook") {
        if (
          isHookConfigFilePath(resource.relativePath) ||
          isHookConfigFilePath(resource.fullPath)
        ) {
          resource.lifecycleLabel = `${getResourceKindLabel(kind, isJapanese())}: ${isJapanese() ? "設定ファイル" : "Config file"}`;
          resource.lifecycleTooltipLines = [
            isJapanese()
              ? "Copilot hook JSON config として検出"
              : "Detected as a Copilot hook JSON config",
          ];
          continue;
        }
        const diagnostics = await getHookConfigDiagnostics(
          this.workspaceUri,
          vscode.Uri.file(resource.fullPath),
        );
        const events = formatHookEventCounts(diagnostics.eventCounts);
        resource.lifecycleLabel = [
          `${getResourceKindLabel(kind, isJapanese())}: ${formatHookDiagnosticsLabel(diagnostics, isJapanese())}`,
          events,
        ]
          .filter((part): part is string => !!part)
          .join(" · ");
        resource.lifecycleTooltipLines = formatHookDiagnosticsTooltipLines(
          diagnostics,
          isJapanese(),
        );
      }
    }
  }

  /**
   * ワークスペーススキル一覧を取得
   */
  getWorkspaceSkills(): WorkspaceSkill[] {
    return this.workspaceSkills;
  }
}

// 後方互換性のためのエイリアス
export const InstalledSkillsProvider = WorkspaceSkillsProvider;
export const LocalSkillsProvider = WorkspaceSkillsProvider;

/**
 * ブラウズ用ツリービュー（ソース別）
 */
export class BrowseSkillsProvider implements vscode.TreeDataProvider<SkillTreeItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<
    SkillTreeItem | undefined | null | void
  >();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;
  // 読み込んだインデックスそのもの。ビューの絞り込みは `skillIndex` の getter が適用する。
  private rawSkillIndex: SkillIndex | undefined;
  private filteredIndexCache:
    | { source: SkillIndex; filter: string; index: SkillIndex }
    | undefined;
  private installedRemoteResourceKeys: Set<string> = new Set();
  private reinstallDisabledResourceReasons = new Map<
    string,
    string | undefined
  >();
  private installedResourcesLoaded = false;
  private globalHomeReferences: UserResource[] = [];

  private mutedSourceIds: ReadonlySet<string> = new Set();

  constructor(
    private context: vscode.ExtensionContext,
    private recentlyInstalled?: Set<string>,
  ) {}

  /** Sources the user stopped auto-updating, so the tree can say why they never refresh. */
  setMutedSourceIds(ids: ReadonlySet<string>): void {
    const changed =
      ids.size !== this.mutedSourceIds.size ||
      [...ids].some((id) => !this.mutedSourceIds.has(id));
    this.mutedSourceIds = ids;
    if (changed) {
      this._onDidChangeTreeData.fire();
    }
  }

  /**
   * 絞り込み後のインデックス。sources / bundles / categories はそのまま、skills だけを絞る。
   * 件数・お気に入り・Bundle・Plugin のどの経路も同じ一覧を見るようにするため、ここで 1 回だけ適用する。
   */
  private get skillIndex(): SkillIndex | undefined {
    const raw = this.rawSkillIndex;
    if (!raw) {
      return undefined;
    }
    const { filter } = getSkillViewOptions("browse");
    if (filter === "all") {
      return raw;
    }
    if (
      this.filteredIndexCache?.source !== raw ||
      this.filteredIndexCache.filter !== filter
    ) {
      this.filteredIndexCache = {
        source: raw,
        filter,
        index: {
          ...raw,
          skills: filterSkillsByInvocation(getIndexResources(raw), filter),
        },
      };
    }
    return this.filteredIndexCache.index;
  }

  private set skillIndex(index: SkillIndex | undefined) {
    this.rawSkillIndex = index;
    this.filteredIndexCache = undefined;
  }

  refresh(): void {
    this.skillIndex = undefined;
    this.installedRemoteResourceKeys.clear();
    this.reinstallDisabledResourceReasons.clear();
    this.installedResourcesLoaded = false;
    this.globalHomeReferences = [];
    this._onDidChangeTreeData.fire();
  }

  /** 再読み込みせず、絞り込み・並べ替えの変更だけをツリーへ反映する。 */
  refreshView(): void {
    this._onDidChangeTreeData.fire();
  }

  /**
   * インデックスを直接設定してリフレッシュ
   */
  setIndex(index: SkillIndex): void {
    this.skillIndex = index;
    this.installedRemoteResourceKeys.clear();
    this.reinstallDisabledResourceReasons.clear();
    this.installedResourcesLoaded = false;
    this.globalHomeReferences = [];
    this._onDidChangeTreeData.fire();
  }

  /**
   * スキルがインストール済みかどうかを確認
   */
  isSkillInstalled(skill: Skill | string): boolean {
    if (typeof skill === "string") {
      return false;
    }

    if (getResourceKind(skill) === "reference") {
      return this.getGlobalHomeReferenceMatches(skill).length > 0;
    }
    return getResourceIdentityKeys(skill).some((key) =>
      this.installedRemoteResourceKeys.has(key),
    );
  }

  private getGlobalHomeReferenceMatches(skill: Skill): UserResource[] {
    if (getResourceKind(skill) !== "reference" || !skill.source || !skill.path) {
      return [];
    }
    const remotePath = skill.path.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    return this.globalHomeReferences.filter(
      (resource) =>
        resource.source === skill.source &&
        resource.remotePath?.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "") === remotePath,
    );
  }

  getGlobalHomeReference(skill: Skill): UserResource | undefined {
    const matches = this.getGlobalHomeReferenceMatches(skill);
    return matches.length === 1 ? matches[0] : undefined;
  }

  private getReinstallDisabledReason(skill: Skill): string | null | undefined {
    if (getResourceKind(skill) === "reference") {
      const matches = this.getGlobalHomeReferenceMatches(skill);
      if (matches.length > 1) {
        return isJapanese() ? "対象が複数あります" : "Multiple matching targets";
      }
      return matches[0]?.reinstallDisabled
        ? matches[0].reinstallDisabledReason ?? null
        : undefined;
    }
    for (const key of getResourceIdentityKeys(skill)) {
      if (this.reinstallDisabledResourceReasons.has(key)) {
        return this.reinstallDisabledResourceReasons.get(key) ?? null;
      }
    }
    return undefined;
  }

  getTreeItem(element: SkillTreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: SkillTreeItem): Promise<SkillTreeItem[]> {
    // インデックスを読み込む
    if (!this.skillIndex) {
      this.skillIndex = await loadSkillIndex(this.context);
    }

    // インストール済みスキルを取得（メタデータの name を使用）
    if (!this.installedResourcesLoaded) {
      const wsFolder = vscode.workspace.workspaceFolders?.[0];
      if (wsFolder) {
        const installedMeta = await getInstalledSkillsWithMeta(wsFolder.uri);
        installedMeta.forEach((meta) => {
          if (!meta.source || meta.source === "local" || !meta.remotePath) {
            return;
          }
          for (const key of getResourceIdentityKeys({
            kind: "skill",
            name: meta.name,
            source: meta.source,
            remotePath: meta.remotePath,
          })) {
            this.installedRemoteResourceKeys.add(key);
            if (meta.reinstallDisabled) {
              this.reinstallDisabledResourceReasons.set(
                key,
                meta.reinstallDisabledReason,
              );
            }
          }
        });

        const installedResources = await scanLocalSkills(
          wsFolder.uri,
          true,
          true,
        );
        installedResources.forEach((resource) => {
          if (
            resource.source &&
            resource.source !== "local" &&
            resource.remotePath
          ) {
            for (const key of getResourceIdentityKeys(resource)) {
              this.installedRemoteResourceKeys.add(key);
              if (resource.reinstallDisabled) {
                this.reinstallDisabledResourceReasons.set(
                  key,
                  resource.reinstallDisabledReason,
                );
              }
            }
          }
        });
      }
      const userResources = await scanUserResources(wsFolder?.uri, false);
      this.globalHomeReferences = userResources.filter(
        (resource) =>
          resource.kind === "reference" &&
          resource.scope === "globalHome" &&
          !resource.isReadOnly &&
          !resource.isAlternateGlobalHome &&
          !!resource.source &&
          !!resource.remotePath,
      );
      this.installedResourcesLoaded = true;
    }

    if (!element) {
      const items: SkillTreeItem[] = [];

      // 絞り込みで skill が 0 件になったとき、空に見える理由を先頭で案内する
      const rawResources = getIndexResources(this.rawSkillIndex);
      const filterActive = getSkillViewOptions("browse").filter !== "all";
      if (
        filterActive &&
        rawResources.some((resource) => getResourceKind(resource) === "skill") &&
        !getIndexResources(this.skillIndex).some(
          (resource) => getResourceKind(resource) === "skill",
        )
      ) {
        items.push(createFilteredEmptyItem(rawResources, true));
      }

      // お気に入りセクション
      const favorites = this.context.globalState.get<string[]>("favorites", []);
      if (favorites.length > 0) {
        // 実際にインデックスに存在するお気に入りスキルの数をカウント
        const resources = getIndexResources(this.skillIndex);
        const favoriteSkillCount = resources.filter((skill) =>
          favorites.includes(getSkillId(skill)),
        ).length;

        if (favoriteSkillCount > 0) {
          const favItem = new SkillTreeItem(
            isJapanese() ? "お気に入り" : "Favorites",
            `${favoriteSkillCount} resources`,
            vscode.TreeItemCollapsibleState.Collapsed,
            "favorites",
          );
          favItem.iconPath = new vscode.ThemeIcon(
            "star-full",
            new vscode.ThemeColor("charts.yellow"),
          );
          items.push(favItem);
        }
      }

      if (this.getRemoteResourceViewMode() === "resourceTypeFirst") {
        const resources = getIndexResources(this.skillIndex);
        for (const kind of this.getPresentResourceKinds(resources)) {
          const count = this.getResourceCountForKind(resources, kind);
          const item = new SkillTreeItem(
            getResourceKindLabel(kind, isJapanese()),
            `${count} resources`,
            vscode.TreeItemCollapsibleState.Collapsed,
            "remoteResourceType",
            undefined,
            undefined,
            undefined,
            undefined,
            kind,
          );
          item.iconPath = new vscode.ThemeIcon(getResourceKindIcon(kind));
          items.push(item);
        }

        this.addPluginSection(items);
        this.addBundleSection(items);

        return items;
      }

      this.addPluginSection(items);
      this.addBundleSection(items);

      for (const source of this.getOrderedSources()) {
        // 絞り込み中は、該当が無いソースを並べない（空のソースと見分けがつかなくなる）
        if (filterActive && this.getSkillCountForSource(source.id) === 0) {
          continue;
        }
        items.push(this.createSourceItem(source));
      }

      return items;
    }

    if (element.contextValue === "remoteResourceType" && element.resourceKind) {
      return this.getOrderedSources()
        .filter(
          (source) =>
            this.getResourceCountForSourceAndKind(
              source.id,
              element.resourceKind!,
            ) > 0,
        )
        .map((source) => this.createSourceItem(source, element.resourceKind));
    }

    if (
      element.contextValue === "remoteKindSource" &&
      element.source &&
      element.resourceKind
    ) {
      return this.createResourceItems(
        this.getResourcesForSource(element.source.id).filter(
          (resource) => getResourceKind(resource) === element.resourceKind,
        ),
      );
    }

    if (element.contextValue === "source" && element.source) {
      const sourceResources = this.getResourcesForSource(element.source.id);
      return this.getPresentResourceKinds(sourceResources).map((kind) => {
        const count = this.getResourceCountForKind(sourceResources, kind);
        const item = new SkillTreeItem(
          getResourceKindLabel(kind, isJapanese()),
          `${count} resources`,
          vscode.TreeItemCollapsibleState.Collapsed,
          "sourceResourceType",
          undefined,
          element.source,
          undefined,
          undefined,
          kind,
        );
        item.iconPath = new vscode.ThemeIcon(getResourceKindIcon(kind));
        return item;
      });
    }

    if (
      element.contextValue === "sourceResourceType" &&
      element.source &&
      element.resourceKind
    ) {
      const resources = this.getResourcesForSource(element.source.id).filter(
        (resource) => getResourceKind(resource) === element.resourceKind,
      );
      return this.createResourceItems(resources);
    }

    // Bundleセクション配下: Bundle一覧
    if (element.contextValue === "bundleSection") {
      const isJa = isJapanese();
      return this.getOrderedBundles().map((bundle) => {
        const source = this.getSourceForBundle(bundle);
        const sourceTypeLabel = this.getBundleSourceTypeLabel(source);
        const resourceSummary = formatResourceKindCountSummary(
          this.getResourcesForBundle(bundle),
          isJa,
        );
        const description = [
          sourceTypeLabel,
          resourceSummary,
          isJa ? "おすすめまとめ install" : "Curated install shortcut",
          isJa && bundle.description_ja
            ? bundle.description_ja
            : bundle.description,
        ]
          .filter((part): part is string => !!part)
          .join(" · ");
        const item = new SkillTreeItem(
          bundle.name,
          description,
          vscode.TreeItemCollapsibleState.Collapsed,
          "bundle",
          undefined,
          undefined,
          bundle,
        );
        item.iconPath = this.getBundleIcon(source);
        return item;
      });
    }

    // Bundle配下: そのBundleのスキル一覧
    if (element.contextValue === "bundle" && element.bundle) {
      const isJa = isJapanese();
      // bundle.skills 配列にあるスキル名でマッチング
      const bundleSkillNames = element.bundle.skills || [];
      const resources = getIndexResources(this.skillIndex);
      let bundleSkills = resources.filter(
        (skill) =>
          bundleSkillNames.includes(skill.name) ||
          bundleSkillNames.includes(skill.path) ||
          bundleSkillNames.some(
            (bName: string) =>
              skill.name.toLowerCase() === bName.toLowerCase() ||
              skill.path.toLowerCase().includes(bName.toLowerCase()),
          ),
      );

      // マッチするスキルがない場合、同じソースのスキルを表示
      if (bundleSkills.length === 0 && element.bundle.source) {
        bundleSkills = resources.filter(
          (skill) => skill.source === element.bundle!.source,
        );
      }

      // それでもない場合はメッセージを表示
      if (bundleSkills.length === 0) {
        return [
          new SkillTreeItem(
            isJa ? "リソースが見つかりません" : "No resources found",
            isJa
              ? "このバンドルのリソースはインデックスに登録されていません"
              : "Resources for this bundle are not indexed",
            vscode.TreeItemCollapsibleState.None,
            "placeholder",
          ),
        ];
      }

      return this.createResourceItems(
        bundleSkills,
        element.bundle.coreSkill,
        false,
      );
    }

    if (element.contextValue === "pluginSection") {
      const isJa = isJapanese();
      return this.getPluginGroups().map((plugin) => {
        const source = this.getSourceForPlugin(plugin);
        const sourceLabel = this.getBundleSourceTypeLabel(source);
        const resourceSummary = formatResourceKindCountSummary(
          plugin.resources,
          isJa,
        );
        const description = [
          sourceLabel,
          resourceSummary,
          isJa ? "インデックス済み中身のみ" : "Indexed contents only",
        ]
          .filter((part): part is string => !!part)
          .join(" · ");
        const installOrder = plugin.resources.map((resource) => resource.path);
        const virtualBundle: Bundle = {
          id: `plugin:${plugin.id}`,
          name: isJapanese()
            ? `${plugin.label} の中身を選択`
            : `Pick from ${plugin.label}`,
          source: source?.id || plugin.resources[0]?.source || "",
          description:
            "Pick indexed contents from this plugin. Install the full plugin package from the Plugin resource kind row. Executable plugin setup is not enabled automatically.",
          description_ja:
            "このプラグインのインデックス済み中身を選んでインストールします。プラグイン本体は「プラグイン」種別の行からインストールし、実行系 plugin セットアップも自動有効化しません。",
          skills: installOrder,
          installOrder,
        };
        const item = new SkillTreeItem(
          plugin.label,
          description,
          vscode.TreeItemCollapsibleState.Collapsed,
          "plugin",
          undefined,
          undefined,
          virtualBundle,
          undefined,
          undefined,
          undefined,
          plugin.id,
        );
        item.iconPath = this.getPluginIcon(source);
        return item;
      });
    }

    if (element.contextValue === "plugin" && element.pluginId) {
      return this.createResourceItems(
        this.getResourcesForPlugin(element.pluginId),
      );
    }

    // Favorites 配下
    if (element.contextValue === "favorites") {
      const favorites = this.context.globalState.get<string[]>("favorites", []);
      const favoriteSkills = getIndexResources(this.skillIndex).filter(
        (skill) => favorites.includes(getSkillId(skill)),
      );

      return this.createResourceItems(favoriteSkills);
    }

    return [];
  }

  private getResourcesForSource(sourceId: string): Skill[] {
    return getIndexResources(this.skillIndex).filter(
      (resource) => resource.source === sourceId,
    );
  }

  private getRemoteResourceViewMode(): RemoteResourceViewMode {
    return vscode.workspace
      .getConfiguration("resourceNinja")
      .get<RemoteResourceViewMode>("remoteResourceViewMode", "repositoryFirst");
  }

  private getOrderedSources(): Source[] {
    const sources = getIndexSources(this.skillIndex);
    const officialSources = sources.filter(
      (source) => source.type === "official",
    );
    const awesomeSources = sources.filter(
      (source) => source.type === "awesome-list",
    );
    const communitySources = sources.filter(
      (source) =>
        source.type === "community" ||
        source.type === "user-added" ||
        !source.type,
    );
    return [...officialSources, ...awesomeSources, ...communitySources];
  }

  private getSourceForBundle(bundle: Bundle): Source | undefined {
    return getIndexSources(this.skillIndex).find(
      (source) => source.id === bundle.source,
    );
  }

  private getPluginGroups(): PluginGroup[] {
    const resources = getIndexResources(this.skillIndex);
    const packages = getPluginPackageCandidates(resources);
    const groups = new Map<string, PluginGroup>();

    for (const resource of resources) {
      const pluginPackageId = getPluginPackageId(resource, packages);
      if (!pluginPackageId) {
        continue;
      }
      const pluginPackage = packages.find((pkg) => pkg.id === pluginPackageId);
      const group = groups.get(pluginPackageId) || {
        id: pluginPackageId,
        label:
          getPluginPackageLabel(pluginPackageId, packages) || pluginPackageId,
        resources: [],
        packageInfo: pluginPackage,
      };
      group.resources.push(resource);
      groups.set(pluginPackageId, group);
    }

    return [...groups.values()].sort((a, b) => {
      const sourceWeightDiff =
        this.getPluginSortWeight(a) - this.getPluginSortWeight(b);
      if (sourceWeightDiff !== 0) {
        return sourceWeightDiff;
      }
      return a.label.localeCompare(b.label);
    });
  }

  private getResourcesForPlugin(pluginPackageId: string): Skill[] {
    const resources = getIndexResources(this.skillIndex);
    const packages = getPluginPackageCandidates(resources);
    return resources.filter(
      (resource) => getPluginPackageId(resource, packages) === pluginPackageId,
    );
  }

  private getSourceForPlugin(plugin: PluginGroup): Source | undefined {
    const sourceId = plugin.packageInfo?.source || plugin.resources[0]?.source;
    return sourceId
      ? getIndexSources(this.skillIndex).find(
          (source) => source.id === sourceId,
        )
      : undefined;
  }

  private getResourcesForBundle(bundle: Bundle): Skill[] {
    const identifiers = bundle.installOrder || bundle.skills;
    const resources = getIndexResources(this.skillIndex);
    return identifiers
      .map(
        (identifier) =>
          resources.find(
            (skill) =>
              skill.name === identifier && skill.source === bundle.source,
          ) ||
          resources.find(
            (skill) =>
              skill.path === identifier && skill.source === bundle.source,
          ),
      )
      .filter((skill): skill is Skill => !!skill);
  }

  private getPluginSortWeight(plugin: PluginGroup): number {
    const source = this.getSourceForPlugin(plugin);
    if (source?.type === "official") {
      return 0;
    }
    if (source?.type === "awesome-list") {
      return 1;
    }
    return 2;
  }

  private getBundleSortWeight(bundle: Bundle): number {
    const source = this.getSourceForBundle(bundle);
    if (source?.type === "official") {
      return 0;
    }
    if (source?.type === "awesome-list") {
      return 1;
    }
    return 2;
  }

  private getOrderedBundles(): Bundle[] {
    return [...getIndexBundles(this.skillIndex)].sort((a, b) => {
      const weightDiff =
        this.getBundleSortWeight(a) - this.getBundleSortWeight(b);
      if (weightDiff !== 0) {
        return weightDiff;
      }
      return a.name.localeCompare(b.name);
    });
  }

  private getBundleSourceTypeLabel(source: Source | undefined): string {
    if (!source) {
      return "";
    }
    const isJa = isJapanese();
    switch (source.type) {
      case "official":
        return isJa ? "公式" : "Official";
      case "awesome-list":
        return isJa ? "キュレーション" : "Curated";
      case "user-added":
        return isJa ? "ユーザー追加" : "User";
      case "community":
        return isJa ? "コミュニティ" : "Community";
      default:
        return source.type || "";
    }
  }

  private getBundleIcon(source: Source | undefined): vscode.ThemeIcon {
    if (source?.type === "official") {
      return new vscode.ThemeIcon(
        "verified",
        new vscode.ThemeColor("charts.blue"),
      );
    }
    if (source?.type === "awesome-list") {
      return new vscode.ThemeIcon(
        "star",
        new vscode.ThemeColor("charts.yellow"),
      );
    }
    return new vscode.ThemeIcon(
      "package",
      new vscode.ThemeColor("charts.purple"),
    );
  }

  private getPluginIcon(source: Source | undefined): vscode.ThemeIcon {
    if (source?.type === "official") {
      return new vscode.ThemeIcon(
        "extensions",
        new vscode.ThemeColor("charts.blue"),
      );
    }
    if (source?.type === "awesome-list") {
      return new vscode.ThemeIcon(
        "extensions",
        new vscode.ThemeColor("charts.yellow"),
      );
    }
    return new vscode.ThemeIcon(
      "extensions",
      new vscode.ThemeColor("charts.purple"),
    );
  }

  private createSourceItem(
    source: Source,
    resourceKind?: ResourceKind,
  ): SkillTreeItem {
    const count = resourceKind
      ? this.getResourceCountForSourceAndKind(source.id, resourceKind)
      : this.getSkillCountForSource(source.id);
    const autoUpdateOff = this.mutedSourceIds.has(source.id);
    const item = new SkillTreeItem(
      source.name,
      autoUpdateOff
        ? `${count} resources · ${messages.sourceAutoUpdateOffLabel()}`
        : `${count} resources`,
      vscode.TreeItemCollapsibleState.Collapsed,
      resourceKind ? "remoteKindSource" : "source",
      undefined,
      source,
      undefined,
      undefined,
      resourceKind,
    );
    if (source.type === "official") {
      item.iconPath = new vscode.ThemeIcon(
        "verified",
        new vscode.ThemeColor("charts.blue"),
      );
    } else if (source.type === "awesome-list") {
      item.iconPath = new vscode.ThemeIcon(
        "star",
        new vscode.ThemeColor("charts.yellow"),
      );
    } else if (source.type === "user-added") {
      item.iconPath = new vscode.ThemeIcon(
        "repo-forked",
        new vscode.ThemeColor("charts.green"),
      );
    } else {
      item.iconPath = new vscode.ThemeIcon("repo");
    }

    const hasBundles = getIndexBundles(this.skillIndex).some(
      (bundle) => bundle.source === source.id,
    );
    if (!resourceKind && count === 0 && !hasBundles) {
      item.iconPath = new vscode.ThemeIcon(
        "warning",
        new vscode.ThemeColor("charts.orange"),
      );
      item.tooltip = `${item.tooltip}\n\n${this.getEmptySourceHint(source)}`;
    }

    if (autoUpdateOff) {
      item.tooltip = `${item.tooltip}\n\n${messages.sourceAutoUpdateOffHint()}`;
    }

    return item;
  }

  private getEmptySourceHint(source: Source): string {
    const isJa = isJapanese();
    const indexedAt = source.lastIndexedAt?.split("T")[0];
    if (isJa) {
      const when = indexedAt
        ? `最終インデックス: ${indexedAt}`
        : "この端末ではまだインデックスされていません";
      return `インデックス済みリソースがありません（${when}）。「インデックス更新」で再スキャンできます。`;
    }
    const when = indexedAt
      ? `last indexed ${indexedAt}`
      : "never indexed on this machine";
    return `No indexed resources (${when}). Run Update Index to rescan.`;
  }

  private addBundleSection(items: SkillTreeItem[]): void {
    const bundles = getIndexBundles(this.skillIndex);
    if (bundles.length === 0) {
      return;
    }

    const bundleItem = new SkillTreeItem(
      isJapanese() ? "おすすめまとめインストール" : "Curated Install Sets",
      `${bundles.length} sets`,
      vscode.TreeItemCollapsibleState.Collapsed,
      "bundleSection",
    );
    bundleItem.iconPath = new vscode.ThemeIcon(
      "package",
      new vscode.ThemeColor("charts.purple"),
    );
    items.push(bundleItem);
  }

  private addPluginSection(items: SkillTreeItem[]): void {
    const pluginGroups = this.getPluginGroups();
    if (pluginGroups.length === 0) {
      return;
    }

    const resourceCount = pluginGroups.reduce(
      (total, plugin) => total + plugin.resources.length,
      0,
    );
    const item = new SkillTreeItem(
      isJapanese() ? "プラグイン中身を選択" : "Pick from a Plugin",
      `${pluginGroups.length} groups · ${resourceCount} resources`,
      vscode.TreeItemCollapsibleState.Collapsed,
      "pluginSection",
    );
    item.iconPath = new vscode.ThemeIcon(
      "extensions",
      new vscode.ThemeColor("charts.purple"),
    );
    items.push(item);
  }

  private getSkillCountForSource(sourceId: string): number {
    return getIndexResources(this.skillIndex).filter(
      (resource) => resource.source === sourceId,
    ).length;
  }

  private getPresentResourceKinds(resources: Skill[]): ResourceKind[] {
    const present = new Set(
      resources.map((resource) => getResourceKind(resource)),
    );
    return RESOURCE_KIND_ORDER.filter((kind) => present.has(kind));
  }

  private getResourceCountForKind(
    resources: Skill[],
    kind: ResourceKind,
  ): number {
    return resources.filter((resource) => getResourceKind(resource) === kind)
      .length;
  }

  private getResourceCountForSourceAndKind(
    sourceId: string,
    kind: ResourceKind,
  ): number {
    return this.getResourcesForSource(sourceId).filter(
      (resource) => getResourceKind(resource) === kind,
    ).length;
  }

  private createResourceItems(
    resources: Skill[],
    coreSkill?: string,
    sortable = true,
  ): SkillTreeItem[] {
    const isJa = isJapanese();
    const pluginPackages = getPluginPackageCandidates(
      this.skillIndex?.skills || resources,
    );
    // Bundle はインストール順に意味があるので並べ替えない
    const ordered = sortable
      ? sortSkills(resources, getSkillViewOptions("browse").sort)
      : resources;
    return ordered.map((skill) => {
      const isInstalled = this.isSkillInstalled(skill);
      const reinstallDisabledReason = this.getReinstallDisabledReason(skill);
      const reinstallDisabled = reinstallDisabledReason !== undefined;
      const isRecent = getResourceIdentityKeys(skill).some((key) =>
        this.recentlyInstalled?.has(key),
      );
      const isCore = skill.name === coreSkill;
      const prefix = isCore ? "⭐ " : skill.standalone === false ? "🔗 " : "";
      const kind = getResourceKind(skill);
      const globalHomeReference = this.getGlobalHomeReference(skill);
      const kindLabel = getResourceKindLabel(kind, isJa);
      const pluginPackageId = getPluginPackageId(skill, pluginPackages);
      const pluginLabel =
        kind === "plugin"
          ? undefined
          : getPluginPackageLabel(pluginPackageId, pluginPackages);
      const browseContextValue = isInstalled
        ? reinstallDisabled
          ? kind === "skill"
            ? "installedSkill"
            : "installedResource"
          : kind === "skill"
            ? "installedRemoteSkill"
            : "installedRemoteResource"
        : "skill";
      const invocation =
        kind === "skill" ? normalizeSkillInvocation(skill.invocation) : "auto";
      const descriptionParts = [
        invocation === "auto" ? undefined : getInvocationLabel(invocation),
        isRecent
          ? isJa
            ? "最近インストール"
            : "Recently installed"
          : undefined,
        isInstalled
          ? globalHomeReference
            ? isJa ? "インストール済み (Global Home)" : "Installed (Global Home)"
            : isJa ? "インストール済み" : "Installed"
          : undefined,
        reinstallDisabled
          ? isJa
            ? `再インストール無効${reinstallDisabledReason ? ` (${reinstallDisabledReason})` : ""}`
            : `Reinstall disabled${reinstallDisabledReason ? ` (${reinstallDisabledReason})` : ""}`
          : undefined,
        pluginLabel
          ? `${isJa ? "プラグイン" : "Plugin"}: ${pluginLabel}`
          : undefined,
        kindLabel,
        getLocalizedDescription(skill, isJa),
      ].filter((part): part is string => !!part);
      const item = new SkillTreeItem(
        isInstalled
          ? `${isRecent ? "🆕 " : ""}✓ ${prefix}${skill.name}`
          : `${isRecent ? "🆕 " : ""}${prefix}${skill.name}`,
        descriptionParts.join(" · "),
        vscode.TreeItemCollapsibleState.None,
        browseContextValue,
        reinstallDisabled
          ? ({ ...skill, reinstallDisabled, reinstallDisabledReason } as Skill &
              Partial<LocalSkill>)
          : skill,
        undefined,
        undefined,
        this.skillIndex?.categories,
      );
      if (globalHomeReference) {
        item.globalHomeReferenceTarget = {
          rootFsPath: globalHomeReference.rootFsPath,
          fullPath: globalHomeReference.fullPath,
        };
      }

      if (isInstalled) {
        item.iconPath = new vscode.ThemeIcon(
          reinstallDisabled
            ? "warning"
            : getInvocationIconId(invocation, getResourceKindIcon(kind)),
          new vscode.ThemeColor(
            reinstallDisabled ? "charts.yellow" : "charts.green",
          ),
        );
        item.command = {
          command: reinstallDisabled
            ? "resourceNinja.preview"
            : "resourceNinja.onSkillClick",
          title: reinstallDisabled
            ? isJa
              ? "リソースをプレビュー"
              : "Preview Resource"
            : isJa
              ? "リソースを再インストール"
              : "Reinstall Resource",
          arguments: [skill, item.globalHomeReferenceTarget],
        };
        item.tooltip = `${item.tooltip}\n${isJa ? "状態" : "Status"}: ${
          isRecent
            ? isJa
              ? "最近インストール / インストール済み"
              : "Recently installed / Installed"
            : isJa
              ? "インストール済み"
              : "Installed"
        }${
          reinstallDisabled
            ? `\n${isJa ? "再インストール確認" : "Reinstall Check"}: ${isJa ? "無効" : "disabled"}${reinstallDisabledReason ? ` (${reinstallDisabledReason})` : ""}`
            : ""
        }`;
      } else {
        item.iconPath = new vscode.ThemeIcon(
          getInvocationIconId(invocation, getResourceKindIcon(kind)),
        );
        const singleClickInstall = vscode.workspace
          .getConfiguration("resourceNinja")
          .get<boolean>("singleClickInstall", false);
        item.command = {
          command: singleClickInstall
            ? "resourceNinja.installDefault"
            : "resourceNinja.onSkillClick",
          title: isJa ? "リソースをインストール" : "Install Resource",
          arguments: [skill],
        };
      }

      if (skill.requires?.length) {
        const requiresLabel = isJa ? "依存" : "Requires";
        item.tooltip = `${item.tooltip}\n\n${requiresLabel}: ${skill.requires.join(", ")}`;
      }

      if (pluginLabel) {
        const pluginLabelName = isJa ? "プラグイン" : "Plugin";
        const pathLabel = isJa ? "リモートパス" : "Remote path";
        item.tooltip = `${item.tooltip}\n${pluginLabelName}: ${pluginLabel}\n${pathLabel}: ${skill.path}`;
      }

      return item;
    });
  }
}

/**
 * ツリーアイテム
 */
export class SkillTreeItem extends vscode.TreeItem {
  globalHomeReferenceTarget?: Pick<UserResource, "rootFsPath" | "fullPath">;

  constructor(
    public readonly label: string,
    public readonly description: string,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly contextValue: string,
    public readonly skill?: Skill,
    public readonly source?: Source,
    public readonly bundle?: Bundle,
    public readonly categories?: Category[],
    public readonly resourceKind?: ResourceKind,
    public readonly parent?: SkillTreeItem,
    public readonly pluginId?: string,
    public readonly rootFsPath?: string,
  ) {
    super(label, collapsibleState);
    this.description = description;
    this.contextValue = contextValue;

    // アイコン設定
    if (contextValue === "source") {
      this.iconPath = new vscode.ThemeIcon("repo");
    } else if (contextValue === "skill") {
      this.iconPath = new vscode.ThemeIcon("package");
    } else if (contextValue === "installedSkill") {
      this.iconPath = new vscode.ThemeIcon("check");
    } else if (contextValue === "bundle") {
      this.iconPath = new vscode.ThemeIcon("package");
    } else if (contextValue === "plugin" || contextValue === "pluginSection") {
      this.iconPath = new vscode.ThemeIcon("extensions");
    }

    // ツールチップ
    if (skill) {
      const isJa = isJapanese();
      const localizedDesc = getLocalizedDescription(skill, isJa);

      // メタデータ情報を構築
      let metaInfo = "";
      if (skill.author) {
        metaInfo += `\n${isJa ? "作成者" : "Author"}: ${skill.author}`;
      }
      if (skill.license) {
        metaInfo += `\n${isJa ? "ライセンス" : "License"}: ${skill.license}`;
      }
      if (skill.version) {
        metaInfo += `\nVersion: ${skill.version}`;
      }
      const invocation = normalizeSkillInvocation(skill.invocation);
      if (skill.kind === undefined || skill.kind === "skill") {
        if (invocation !== "auto") {
          metaInfo += `\n${getInvocationLabel(invocation)}: ${getInvocationExplanation(invocation, skill.name)}`;
        }
        const argumentHint = normalizeArgumentHint(skill.argumentHint);
        if (argumentHint) {
          metaInfo += `\n${isJa ? "引数ヒント" : "Argument hint"}: ${argumentHint}`;
        }
        if (skill.context === "fork") {
          metaInfo += `\n${isJa ? "サブエージェントで実行 (context: fork)" : "Runs in a subagent (context: fork)"}`;
        }
      }

      this.tooltip = `${skill.name}\n${localizedDesc}${metaInfo}`;
    } else if (source) {
      const isJa = isJapanese();
      const localizedDesc =
        isJa && source.description_ja
          ? source.description_ja
          : source.description;
      this.tooltip = `${source.name}\n${localizedDesc}\n${source.url}`;
    } else if (bundle) {
      const isJa = isJapanese();
      const skillsLabel = isJa ? "スキル" : "Skills";
      const extraNote =
        contextValue === "plugin"
          ? isJa
            ? "\nこのプラグインのインデックス済み中身だけを選んでインストールします。プラグイン本体は「プラグイン」種別の行から入れます。"
            : "\nPick indexed contents only from this plugin. Install the full plugin package from the Plugin resource kind row."
          : contextValue === "bundle"
            ? isJa
              ? "\nこれは curated なおすすめまとめ install ショートカットです。"
              : "\nThis is a curated install shortcut."
            : "";
      this.tooltip = `${bundle.name}\n${
        isJa && bundle.description_ja
          ? bundle.description_ja
          : bundle.description
      }${extraNote}\n${skillsLabel}: ${bundle.skills.join(", ")}`;
    }
  }
}
