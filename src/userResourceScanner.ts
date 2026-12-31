import * as vscode from "vscode";
import { ResourceKind } from "./skillIndex";
import {
  DEFAULT_GLOBAL_HOME_DIRECTORY,
  getConfiguredGlobalHomeDirectory,
  getConfiguredGlobalResourceHomePreset,
  getConfiguredLegacyUserProfileInstallTarget,
  getConfiguredUserAgentsDirectory,
  getConfiguredUserInstructionsDirectory,
  getConfiguredUserPromptsDirectory,
  resolveConfiguredUri,
} from "./customizationPaths";
import {
  USER_PROFILE_DESTINATION_LABEL,
  classifyInstallDestination,
  isLegacyUserProfileLocation,
  type InstallDestinationState,
} from "./installDestinations";
import { getHarnessInstructionDirectory } from "./harnessInstructions";
import {
  dedupePluginManifestsByRoot,
  detectResourceKindFromPath,
  getBuiltInResourceSourceLabel,
  getBuiltInResourceDedupeKey,
  getDefaultResourceCategories,
  getFallbackResourceName,
  getResourceMetadataPath,
  isBuiltInResourcePath,
  isGlobalHomeReferencePath,
  isIncompleteSkillContent,
  isPluginManifestPath,
  isPluginMarkerDirectoryName,
  isSkillTransactionPath,
  mapContainedSkillParents,
  selectPreferredPluginManifest,
  shouldReplaceBuiltInResourcePath,
} from "./resourceKinds";
import { isJapanese } from "./i18n";
import { logger } from "./logger";
import { getVsCodeUserDataPath } from "./userDataPaths";
import {
  JsonObjectReadResult,
  readJsonObject,
  stripSkillMetaLocalPaths,
} from "./skillInstaller";
import {
  readSkillInvocationFromText,
  type SkillInvocation,
} from "./skillInvocationMode";

export type UserResourceScope = "userData" | "globalHome" | "extension";

export interface UserResourceRoot {
  scope: UserResourceScope;
  label: string;
  tool: string;
  uri: vscode.Uri;
  relativeBase?: string;
  builtInOnly?: boolean;
  readOnly?: boolean;
  exactFile?: boolean;
  /** A known global home that is not the selected one; shown read-only. */
  alternateHome?: boolean;
  /** Only these top-level directories of the root are walked. */
  topLevelDirectoryAllowlist?: ReadonlySet<string>;
  /** Whether new installs may target this root; shown in the side view. */
  installAvailability?: InstallDestinationState;
}

export interface ScanUserResourcesOptions {
  /** Also list the other known global homes (~/.copilot, ~/.claude, ~/.agents, ~/.codex) read-only. */
  includeAlternateGlobalHomes?: boolean;
}

export interface UserResource {
  kind: ResourceKind;
  name: string;
  description: string;
  source?: string;
  categories: string[];
  relativePath: string;
  remotePath?: string;
  invocation?: SkillInvocation; // skill の呼び出しモード（SKILL.md の frontmatter）
  pluginRoot?: string;
  pluginManifestPath?: string;
  pluginManifestKind?: string;
  fullPath: string;
  scope: UserResourceScope;
  scopeLabel: string;
  tool: string;
  rootLabel: string;
  rootFsPath: string;
  isBuiltIn?: boolean;
  isReadOnly?: boolean;
  isAlternateGlobalHome?: boolean;
  /** Whether new installs may target the folder this resource was found in. */
  installAvailability?: InstallDestinationState;
  /** A skill folder inside another skill folder; it belongs to that parent skill. */
  isContainedSkill?: boolean;
  incomplete?: boolean;
  reinstallDisabled?: boolean;
  reinstallDisabledReason?: string;
  reinstallDisabledAt?: string;
  metadataStatus?: "unreadable" | "invalid";
  lifecycleLabel?: string;
  lifecycleTooltipLines?: string[];
  installedAt?: string;
  sourceRevision?: unknown;
}

interface ResourceInstallMeta extends Record<string, unknown> {
  name?: string;
  source?: string;
  description?: string;
  description_ja?: string;
  categories?: string[];
  remotePath?: string;
  incomplete?: boolean;
  reinstallDisabled?: boolean;
  reinstallDisabledReason?: string;
  reinstallDisabledAt?: string;
  pluginRoot?: string;
  pluginManifestPath?: string;
  pluginManifestKind?: string;
  installedAt?: unknown;
  sourceRevision?: unknown;
}

interface CollectResourceFilesOptions {
  prioritizeResourceDirectories?: boolean;
  skipRuntimeDirectories?: boolean;
  topLevelDirectoryAllowlist?: ReadonlySet<string>;
}

interface ExtensionPackageJson {
  displayName?: string;
  name?: string;
  contributes?: {
    chatAgents?: Array<{ path?: unknown }>;
    chatPromptFiles?: Array<{ path?: unknown }>;
  };
}

const RESOURCE_DIRECTORY_NAMES = new Set([
  ".claude-plugin",
  ".codex",
  ".codex-plugin",
  ".cursor-plugin",
  ".gemini",
  ".github",
  ".plugin",
  ".vscode",
  "agents",
  "hooks",
  "instructions",
  "mcp",
  "plugins",
  "prompts",
  "references",
  "rules",
  "skills",
]);

// Directories that GitHub Copilot CLI / App / cloud agent create under the
// global home (`~/.copilot`) for runtime state or working copies rather than
// curated resources. They must never be surfaced as user resources.
// `repos` in particular holds git worktrees checked out by the Copilot cloud
// agent (e.g. `repos/copilot-worktrees/<repo>/<branch>/.github/skills/**`),
// which otherwise leak into the tree as global-home skills.
const GLOBAL_HOME_RUNTIME_DIRECTORY_NAMES = new Set([
  "browser-output",
  "chats",
  "crash-context",
  "heartbeat",
  "ide",
  "logs",
  "m-audit-logs",
  "mcp-oauth-config",
  "media-cache",
  "repos",
  "restart",
  "run",
  "session-state",
  "session-store",
]);

// Directly under the global home, these hold copies or state rather than
// curated resources. Matching only the first level keeps a user's own
// `skills/<name>/backup` folder walkable.
const GLOBAL_HOME_TOP_LEVEL_STATE_DIRECTORY_NAMES = new Set([
  "attachments",
  "browser-profiles",
  "canvas-catalog-probe",
  "plugin-data",
  "sidebar-sessions-state",
  "workflow-state",
  "workspaces",
]);
const GLOBAL_HOME_BACKUP_DIRECTORY_PATTERN =
  /^\.?(backups?|bak|archives?|trash|tmp|temp)([-_.].*)?$/i;
const GLOBAL_HOME_BROWSER_PROFILE_DIRECTORY_PATTERN = /(^|[-_.])profiles?$/i;

// Skills, agents and the like are the only places another tool's home is
// expected to keep resources; its plugin caches and project data are not ours.
const ALTERNATE_GLOBAL_HOME_DIRECTORY_ALLOWLIST: ReadonlySet<string> = new Set(
  ["agents", "hooks", "instructions", "prompts", "skills"],
);

// Codex only reads skills from its home; sessions, config and caches live next to them.
const CODEX_HOME_DIRECTORY_ALLOWLIST: ReadonlySet<string> = new Set(["skills"]);

const KNOWN_GLOBAL_HOMES: ReadonlyArray<{
  directory: string;
  toolLabel: string;
  directoryAllowlist?: ReadonlySet<string>;
}> = [
  { directory: "~/.copilot", toolLabel: "GitHub Copilot CLI" },
  { directory: "~/.claude", toolLabel: "Claude-compatible" },
  { directory: "~/.agents", toolLabel: "Open agent resources" },
  {
    directory: "~/.codex",
    toolLabel: "Codex",
    directoryAllowlist: CODEX_HOME_DIRECTORY_ALLOWLIST,
  },
];

const EXTENSION_RESOURCE_DIRECTORIES = [
  "agents",
  "hooks",
  "instructions",
  "mcp",
  "prompts",
  "skills",
];

function getInstalledExtensionToolLabel(
  extension: vscode.Extension<unknown>,
): string {
  const packageJson = extension.packageJSON as ExtensionPackageJson;
  return packageJson.displayName || packageJson.name || extension.id;
}

function getExtensionManifestResourcePaths(
  extension: vscode.Extension<unknown>,
): string[] {
  const packageJson = extension.packageJSON as ExtensionPackageJson;
  const contributes = packageJson.contributes;
  const candidates = [
    ...(contributes?.chatAgents || []),
    ...(contributes?.chatPromptFiles || []),
  ];
  return candidates
    .map((candidate) => candidate.path)
    .filter((candidate): candidate is string => typeof candidate === "string")
    .map((candidate) => normalizeSeparators(candidate).replace(/^\/+/, ""));
}

function isInstalledExtensionPath(extensionPath: string): boolean {
  const lowerPath = normalizeSeparators(extensionPath).toLowerCase();
  return /(^|\/)\.vscode(-insiders)?\/extensions\//.test(lowerPath);
}

function getUserResourceScopeOrder(scope: UserResourceScope): number {
  switch (scope) {
    case "userData":
      return 0;
    case "globalHome":
      return 1;
    case "extension":
      return 2;
    default:
      return 9;
  }
}

export function getGlobalHomeRootLabel(
  config: vscode.WorkspaceConfiguration,
): string {
  return `${getGlobalHomeToolLabel(config)} (${getConfiguredGlobalHomeDirectory(config)})`;
}

/**
 * Personal Claude Code rules and Codex instructions that this extension installs
 * on explicit request. They are listed only when the folder exists.
 */
function getPersonalHarnessInstructionRoots(
  workspaceUri: vscode.Uri | undefined,
  activeHomeUri: vscode.Uri,
): UserResourceRoot[] {
  const workspaceFsPath = workspaceUri?.fsPath ?? "";
  const claudeRules = getHarnessInstructionDirectory(
    "claudeUserRules",
    workspaceFsPath,
  );
  const codexInstructions = getHarnessInstructionDirectory(
    "codexUserInstructions",
    workspaceFsPath,
  );
  return [
    {
      scope: "globalHome" as const,
      label: "Claude Code rules (~/.claude/rules)",
      tool: "Claude Code",
      uri: vscode.Uri.file(claudeRules),
      installAvailability: "installable" as const,
    },
    {
      scope: "globalHome" as const,
      label: process.env.CODEX_HOME?.trim()
        ? "Codex instructions ($CODEX_HOME/instructions)"
        : "Codex instructions (~/.codex/instructions)",
      tool: "Codex",
      uri: vscode.Uri.file(codexInstructions),
      installAvailability: "installable" as const,
    },
  ].filter(
    (root) =>
      getRootIdentity(root.uri.fsPath) !== getRootIdentity(activeHomeUri.fsPath),
  );
}

function getGlobalHomeToolLabel(config: vscode.WorkspaceConfiguration): string {
  if (config.get<string>("globalHomeDirectory")?.trim()) {
    return "Custom resource home";
  }
  switch (getConfiguredGlobalResourceHomePreset(config)) {
    case "claude":
      return "Claude-compatible";
    case "agents":
      return "Open agent resources";
    case "custom":
      return "Custom resource home";
    case "copilot":
    default:
      return "GitHub Copilot CLI";
  }
}

function getRootIdentity(fsPath: string): string {
  return normalizeSeparators(fsPath).replace(/\/+$/, "").toLowerCase();
}

function getAlternateGlobalHomeRoots(
  workspaceUri: vscode.Uri | undefined,
  activeRoot: vscode.Uri,
): UserResourceRoot[] {
  const activeIdentity = getRootIdentity(activeRoot.fsPath);
  return KNOWN_GLOBAL_HOMES.flatMap((home) => {
    const uri = resolveConfiguredUri(workspaceUri, home.directory, home.directory);
    if (getRootIdentity(uri.fsPath) === activeIdentity) {
      return [];
    }
    return [
      {
        scope: "globalHome" as const,
        label: `${home.toolLabel} (${home.directory})`,
        tool: home.toolLabel,
        uri,
        readOnly: true,
        alternateHome: true,
        installAvailability: "read-only" as const,
        topLevelDirectoryAllowlist:
          home.directoryAllowlist ?? ALTERNATE_GLOBAL_HOME_DIRECTORY_ALLOWLIST,
      },
    ];
  });
}

function getInstalledExtensionsScopeLabel(): string {
  return isJapanese() ? "インストール済み拡張機能" : "Installed Extensions";
}

function normalizeSeparators(value: string): string {
  return value.replace(/\\/g, "/");
}

function getRelativeFsPath(baseFsPath: string, targetFsPath: string): string {
  const base = normalizeSeparators(baseFsPath).replace(/\/+$/, "");
  const target = normalizeSeparators(targetFsPath);
  const baseCompare = base.toLowerCase();
  const targetCompare = target.toLowerCase();

  if (targetCompare === baseCompare) {
    return "";
  }

  const basePrefix = `${baseCompare}/`;
  if (targetCompare.startsWith(basePrefix)) {
    return target.slice(base.length + 1);
  }

  return target;
}

function getFileName(fsPath: string): string {
  const normalized = normalizeSeparators(fsPath).replace(/\/+$/g, "");
  const lastSlash = normalized.lastIndexOf("/");
  return lastSlash >= 0 ? normalized.slice(lastSlash + 1) : normalized;
}

function getKnownRoots(
  workspaceUri?: vscode.Uri,
  includeBuiltInResources: boolean = false,
  includeAlternateGlobalHomes: boolean = false,
): UserResourceRoot[] {
  const roots: UserResourceRoot[] = [];
  const config = vscode.workspace.getConfiguration("resourceNinja");
  const userDataUri = vscode.Uri.file(
    getVsCodeUserDataPath({ appName: vscode.env.appName }),
  );
  const legacyInstallTargetEnabled =
    getConfiguredLegacyUserProfileInstallTarget(config);
  // Old VS Code User Profile folders stay visible, but they are only offered for
  // new installs when the compatibility setting asks for it.
  const userProfileRoot = (uri: vscode.Uri): UserResourceRoot => ({
    scope: "userData",
    label: USER_PROFILE_DESTINATION_LABEL,
    tool: "VS Code",
    uri,
    installAvailability: classifyInstallDestination({
      legacyUserProfile: isLegacyUserProfileLocation(
        uri.fsPath,
        userDataUri.fsPath,
      ),
      legacyInstallTargetEnabled,
    }),
  });
  roots.push(
    userProfileRoot(
      resolveConfiguredUri(
        workspaceUri,
        getConfiguredUserAgentsDirectory(config),
        vscode.Uri.joinPath(userDataUri, "agents").fsPath,
      ),
    ),
    userProfileRoot(
      resolveConfiguredUri(
        workspaceUri,
        getConfiguredUserInstructionsDirectory(config),
        vscode.Uri.joinPath(userDataUri, "instructions").fsPath,
      ),
    ),
    userProfileRoot(
      resolveConfiguredUri(
        workspaceUri,
        getConfiguredUserPromptsDirectory(config),
        vscode.Uri.joinPath(userDataUri, "prompts").fsPath,
      ),
    ),
  );

  const globalHomeRoot: UserResourceRoot = {
    scope: "globalHome",
    label: getGlobalHomeRootLabel(config),
    tool: getGlobalHomeToolLabel(config),
    uri: resolveConfiguredUri(
      workspaceUri,
      getConfiguredGlobalHomeDirectory(config),
      DEFAULT_GLOBAL_HOME_DIRECTORY,
    ),
    installAvailability: "installable",
  };
  roots.push(globalHomeRoot);
  if (includeAlternateGlobalHomes) {
    roots.push(...getAlternateGlobalHomeRoots(workspaceUri, globalHomeRoot.uri));
  }
  roots.push(...getPersonalHarnessInstructionRoots(workspaceUri, globalHomeRoot.uri));

  if (includeBuiltInResources) {
    roots.push(
      {
        scope: "userData",
        label: "Built-in Resources",
        tool: "GitHub Copilot Chat",
        uri: vscode.Uri.joinPath(
          userDataUri,
          "globalStorage",
          "github.copilot-chat",
        ),
        builtInOnly: true,
      },
      {
        scope: "userData",
        label: "Built-in Resources",
        tool: "GitHub Copilot Chat",
        uri: vscode.Uri.joinPath(
          vscode.Uri.file(vscode.env.appRoot),
          "extensions",
          "copilot",
          "assets",
          "prompts",
        ),
        builtInOnly: true,
      },
      {
        scope: "userData",
        label: "Built-in Resources",
        tool: "VS Code",
        uri: vscode.Uri.joinPath(
          vscode.Uri.file(vscode.env.appRoot),
          "out",
          "vs",
          "sessions",
        ),
        builtInOnly: true,
      },
      {
        scope: "userData",
        label: "Built-in Resources",
        tool: "VS Code",
        uri: vscode.Uri.joinPath(
          vscode.Uri.file(vscode.env.appRoot),
          "node_modules",
          "@github",
          "copilot",
          "builtin-skills",
        ),
        builtInOnly: true,
      },
    );

    for (const extension of vscode.extensions.all) {
      const extensionId = extension.id.toLowerCase();
      const extensionPath = normalizeSeparators(extension.extensionPath);
      const isVsCodeBundledExtension =
        /(^|\/)resources\/app\/extensions\/[^/]+$/.test(
          extensionPath.toLowerCase(),
        );
      if (
        extensionId === "github.copilot-chat" ||
        /(^|\/)github\.copilot-chat-[^/]+$/.test(extensionPath.toLowerCase())
      ) {
        roots.push({
          scope: "userData",
          label: "Built-in Resources",
          tool: "GitHub Copilot Chat",
          uri: vscode.Uri.joinPath(extension.extensionUri, "assets", "prompts"),
          builtInOnly: true,
        });
      }

      if (isVsCodeBundledExtension) {
        roots.push({
          scope: "userData",
          label: "Built-in Resources",
          tool: "VS Code",
          uri: vscode.Uri.joinPath(extension.extensionUri, "skills"),
          builtInOnly: true,
        });
      }
    }
  }

  for (const extension of vscode.extensions.all) {
    const extensionId = extension.id.toLowerCase();
    const extensionPath = normalizeSeparators(extension.extensionPath);
    const isVsCodeBundledExtension =
      /(^|\/)resources\/app\/extensions\/[^/]+$/.test(
        extensionPath.toLowerCase(),
      );
    if (
      !isVsCodeBundledExtension &&
      extensionId !== "github.copilot-chat" &&
      !/(^|\/)github\.copilot-chat-[^/]+$/.test(extensionPath.toLowerCase()) &&
      isInstalledExtensionPath(extensionPath)
    ) {
      const tool = getInstalledExtensionToolLabel(extension);
      for (const directory of EXTENSION_RESOURCE_DIRECTORIES) {
        roots.push({
          scope: "extension",
          label: getInstalledExtensionsScopeLabel(),
          tool,
          uri: vscode.Uri.joinPath(
            extension.extensionUri,
            "resources",
            directory,
          ),
          relativeBase: directory,
          readOnly: true,
        });
      }
      for (const manifestPath of getExtensionManifestResourcePaths(extension)) {
        roots.push({
          scope: "extension",
          label: getInstalledExtensionsScopeLabel(),
          tool,
          uri: vscode.Uri.joinPath(extension.extensionUri, manifestPath),
          relativeBase: manifestPath,
          readOnly: true,
          exactFile: true,
        });
      }
    }
  }

  return roots;
}

async function pathExists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

function hasFileType(
  type: vscode.FileType,
  expectedType: vscode.FileType,
): boolean {
  return (type & expectedType) !== 0;
}

function isTopLevelGlobalHomeStateDirectory(lowerName: string): boolean {
  return (
    GLOBAL_HOME_TOP_LEVEL_STATE_DIRECTORY_NAMES.has(lowerName) ||
    GLOBAL_HOME_BACKUP_DIRECTORY_PATTERN.test(lowerName) ||
    GLOBAL_HOME_BROWSER_PROFILE_DIRECTORY_PATTERN.test(lowerName)
  );
}

function shouldSkipScanDirectory(
  name: string,
  includeBuiltInResources: boolean,
  options: CollectResourceFilesOptions,
  isTopLevelDirectory: boolean,
): boolean {
  const lowerName = name.toLowerCase();
  return (
    lowerName === "node_modules" ||
    lowerName === ".git" ||
    // Staging and backup folders of an update, not installed resources.
    isSkillTransactionPath(`/${lowerName}`) ||
    (!includeBuiltInResources && lowerName === "pkg") ||
    (!!options.skipRuntimeDirectories &&
      (GLOBAL_HOME_RUNTIME_DIRECTORY_NAMES.has(lowerName) ||
        (isTopLevelDirectory && isTopLevelGlobalHomeStateDirectory(lowerName)))) ||
    (isTopLevelDirectory &&
      !!options.topLevelDirectoryAllowlist &&
      !options.topLevelDirectoryAllowlist.has(lowerName))
  );
}

function getScanPriority(
  name: string,
  type: vscode.FileType,
  options: CollectResourceFilesOptions,
): number {
  if (hasFileType(type, vscode.FileType.File)) {
    return 0;
  }
  if (
    options.prioritizeResourceDirectories &&
    RESOURCE_DIRECTORY_NAMES.has(name.toLowerCase())
  ) {
    return 1;
  }
  return 2;
}

/**
 * `<scanRoot>/plugins/<name>/` is where a plugin package is installed, and it mirrors
 * the depth-1 glob the workspace scanner uses, so both scopes collapse exactly the
 * same directories. The depth is part of the rule: a `plugins` directory further down
 * — say `<scanRoot>/skills/x/plugins/y/` — belongs to somebody else and must keep its
 * recursive walk. The segment is matched case-insensitively because a case-insensitive
 * filesystem happily serves the same install directory as `Plugins`.
 */
function isPluginPackageDirectory(
  directory: vscode.Uri,
  scanRoot: vscode.Uri,
): boolean {
  const rootSegments = scanRoot.path.split("/").filter(Boolean);
  const segments = directory.path.split("/").filter(Boolean);
  return (
    segments.length === rootSegments.length + 2 &&
    segments[rootSegments.length].toLowerCase() === "plugins"
  );
}

/**
 * A plugin is installed as a whole package, so its manifest is the only file that
 * represents it. When `directory` is a plugin root this returns that manifest and the
 * caller must stop descending: the package's own skills, agents, hooks and MCP config
 * belong to the plugin, and VS Code already loads them from `chat.pluginLocations`.
 *
 * A package can ship several accepted manifests, so the one that represents it is
 * chosen by the shared precedence rather than by directory iteration order, which is
 * what keeps this scope on the same manifest as the workspace scope.
 */
async function findPluginManifestInDirectory(
  directory: vscode.Uri,
  entries: [string, vscode.FileType][],
): Promise<vscode.Uri | undefined> {
  const candidates: { manifestPath: string; uri: vscode.Uri }[] = [];

  for (const [name, type] of entries) {
    if (
      hasFileType(type, vscode.FileType.File) &&
      isPluginManifestPath(name.toLowerCase())
    ) {
      candidates.push({
        manifestPath: name,
        uri: vscode.Uri.joinPath(directory, name),
      });
    }
  }

  for (const [name, type] of entries) {
    if (
      !hasFileType(type, vscode.FileType.Directory) ||
      !isPluginMarkerDirectoryName(name)
    ) {
      continue;
    }
    const markerUri = vscode.Uri.joinPath(directory, name);
    let markerEntries: [string, vscode.FileType][];
    try {
      markerEntries = await vscode.workspace.fs.readDirectory(markerUri);
    } catch {
      continue;
    }
    for (const [markerFileName, markerType] of markerEntries) {
      const manifestPath = `${name}/${markerFileName}`;
      if (
        hasFileType(markerType, vscode.FileType.File) &&
        isPluginManifestPath(manifestPath.toLowerCase())
      ) {
        candidates.push({
          manifestPath,
          uri: vscode.Uri.joinPath(markerUri, markerFileName),
        });
      }
    }
  }

  const githubEntry = entries.find(
    ([name, type]) =>
      name.toLowerCase() === ".github" &&
      hasFileType(type, vscode.FileType.Directory),
  );
  if (githubEntry) {
    const githubUri = vscode.Uri.joinPath(directory, githubEntry[0]);
    try {
      const githubEntries = await vscode.workspace.fs.readDirectory(githubUri);
      const pluginEntry = githubEntries.find(
        ([name, type]) =>
          name.toLowerCase() === "plugin" &&
          hasFileType(type, vscode.FileType.Directory),
      );
      if (pluginEntry) {
        const pluginMarkerUri = vscode.Uri.joinPath(githubUri, pluginEntry[0]);
        const pluginEntries =
          await vscode.workspace.fs.readDirectory(pluginMarkerUri);
        for (const [fileName, fileType] of pluginEntries) {
          const manifestPath = `.github/plugin/${fileName}`;
          if (
            hasFileType(fileType, vscode.FileType.File) &&
            isPluginManifestPath(manifestPath.toLowerCase())
          ) {
            candidates.push({
              manifestPath,
              uri: vscode.Uri.joinPath(pluginMarkerUri, fileName),
            });
          }
        }
      }
    } catch {
      // A disappearing or unreadable marker directory is not a plugin candidate.
    }
  }

  return selectPreferredPluginManifest(
    candidates,
    (candidate) => candidate.manifestPath,
  )?.uri;
}

export async function collectMarkdownFiles(
  root: vscode.Uri,
  includeBuiltInResources: boolean,
  options: CollectResourceFilesOptions = {},
): Promise<vscode.Uri[]> {
  const files: vscode.Uri[] = [];
  const maxFiles = 2000;
  const rootStat = await vscode.workspace.fs.stat(root);
  if (hasFileType(rootStat.type, vscode.FileType.File)) {
    const name = root.path.split("/").pop()?.toLowerCase() || "";
    return name.endsWith(".md") ||
      name.endsWith(".json") ||
      name.endsWith(".mdc") ||
      name.endsWith(".yml") ||
      name.endsWith(".yaml")
      ? [root]
      : [];
  }

  async function walk(current: vscode.Uri, isScanRoot: boolean): Promise<void> {
    if (files.length >= maxFiles) {
      return;
    }

    let entries: [string, vscode.FileType][];
    try {
      entries = await vscode.workspace.fs.readDirectory(current);
    } catch {
      return;
    }

    // Only a package this extension installed is collapsed to its manifest, and
    // those always sit one level under the scan root's own `plugins` directory. A
    // stray `plugin.json` elsewhere, or a `plugins` directory nested deeper in the
    // tree, is somebody else's and must not hide the resources beside it.
    if (!isScanRoot && isPluginPackageDirectory(current, root)) {
      const pluginManifestUri = await findPluginManifestInDirectory(
        current,
        entries,
      );
      if (pluginManifestUri) {
        files.push(pluginManifestUri);
        return;
      }
    }

    const sortedEntries = entries
      .slice()
      .sort(([nameA, typeA], [nameB, typeB]) => {
        const priorityA = getScanPriority(nameA, typeA, options);
        const priorityB = getScanPriority(nameB, typeB, options);
        if (priorityA !== priorityB) {
          return priorityA - priorityB;
        }
        return nameA.localeCompare(nameB);
      });

    for (const [name, type] of sortedEntries) {
      const isDirectory = hasFileType(type, vscode.FileType.Directory);
      if (
        shouldSkipScanDirectory(
          name,
          includeBuiltInResources,
          options,
          isScanRoot && isDirectory,
        )
      ) {
        continue;
      }

      const child = vscode.Uri.joinPath(current, name);
      if (isDirectory) {
        await walk(child, false);
      } else if (
        hasFileType(type, vscode.FileType.File) &&
        (name.toLowerCase().endsWith(".md") ||
          name.toLowerCase().endsWith(".json") ||
          name.toLowerCase().endsWith(".mdc") ||
          name.toLowerCase().endsWith(".yml") ||
          name.toLowerCase().endsWith(".yaml"))
      ) {
        files.push(child);
        if (files.length >= maxFiles) {
          return;
        }
      }
    }
  }

  await walk(root, true);
  // A package that ships several manifests (e.g. installed-plugins/<market>/<name>)
  // is still one plugin.
  return dedupePluginManifestsByRoot(files, (file) => file.fsPath);
}

function parseFrontmatterValue(frontmatter: string, key: string): string {
  const match = frontmatter.match(new RegExp(`^${key}:\\s*([^\\n]+)`, "m"));
  return match?.[1]?.trim().replace(/^["']|["']$/g, "") || "";
}

async function readResourceInstallMetadata(
  fileUri: vscode.Uri,
  kind: ResourceKind,
): Promise<JsonObjectReadResult<ResourceInstallMeta>> {
  const metadataUri = vscode.Uri.file(
    getResourceMetadataPath(fileUri.fsPath, kind),
  );
  const result = await readJsonObject<ResourceInstallMeta>(metadataUri);
  if (result.status === "loaded") {
    // The sidecar can arrive from a third-party repository, so a path found
    // inside it never becomes a location this extension acts on.
    stripSkillMetaLocalPaths(result.value);
  } else if (result.status !== "missing") {
    logger.warn(
      `[Resource Ninja] Resource metadata is ${result.status}: ${metadataUri.fsPath}`,
    );
  }
  return result;
}

async function readResourceText(fileUri: vscode.Uri): Promise<string> {
  // An open document may hold unsaved edits; otherwise read the file without
  // opening a document for every scanned resource.
  const open = vscode.workspace.textDocuments?.find(
    (document) => document.uri.toString() === fileUri.toString(),
  );
  if (open) {
    return open.getText();
  }
  return new TextDecoder().decode(
    await vscode.workspace.fs.readFile(fileUri),
  );
}

async function parseResourceFile(
  fileUri: vscode.Uri,
  root: UserResourceRoot,
): Promise<UserResource | undefined> {
  const relativePath = normalizeSeparators(
    getRelativeFsPath(root.uri.fsPath, fileUri.fsPath),
  );
  const detectionPath = root.relativeBase
    ? `${root.relativeBase}/${relativePath}`
    : relativePath;
  // `references/` in the selected global home is where reference notes are installed,
  // so the directory decides the kind and the suffix of the file name never does.
  const kind =
    root.scope === "globalHome" &&
    !root.builtInOnly &&
    !root.alternateHome &&
    !root.relativeBase &&
    isGlobalHomeReferencePath(relativePath)
      ? "reference"
      : detectResourceKindFromPath(detectionPath);
  if (!kind) {
    return undefined;
  }
  const installMetaResult = await readResourceInstallMetadata(fileUri, kind);
  const installMeta =
    installMetaResult.status === "loaded" ? installMetaResult.value : undefined;

  let name = "";
  let description = "";
  let bodyText = "";
  try {
    const text = (await readResourceText(fileUri))
      .replace(/^\uFEFF/, "")
      .replace(/\r\n/g, "\n");
    bodyText = text;
    const frontmatterMatch = text.match(/^---\n([\s\S]*?)\n---/);
    if (frontmatterMatch) {
      name = parseFrontmatterValue(frontmatterMatch[1], "name");
      description = parseFrontmatterValue(frontmatterMatch[1], "description");
    }
    if (!name) {
      name = text.match(/^#\s+(.+)$/m)?.[1]?.trim() || "";
    }
  } catch {
    // Keep fallback metadata if the file cannot be read.
  }

  const normalizedDetectionPath = normalizeSeparators(detectionPath);
  const isBuiltIn =
    isBuiltInResourcePath(normalizedDetectionPath) ||
    isBuiltInResourcePath(fileUri.fsPath);
  const isReadOnly = !!root.readOnly || isBuiltIn;
  if (root.builtInOnly && !isBuiltIn) {
    return undefined;
  }
  if (!name) {
    name = getFallbackResourceName(normalizedDetectionPath, kind);
  }
  name = installMeta?.name || name;
  description = installMeta?.description || description;

  return {
    kind,
    name,
    description,
    source: installMeta?.source,
    categories: installMeta?.categories?.length
      ? installMeta.categories
      : getDefaultResourceCategories(kind),
    relativePath: normalizedDetectionPath,
    remotePath: installMeta?.remotePath,
    installedAt:
      typeof installMeta?.installedAt === "string"
        ? installMeta.installedAt
        : undefined,
    sourceRevision: installMeta?.sourceRevision,
    invocation:
      kind === "skill" && bodyText
        ? readSkillInvocationFromText(bodyText)
        : undefined,
    pluginRoot: installMeta?.pluginRoot,
    pluginManifestPath: installMeta?.pluginManifestPath,
    pluginManifestKind: installMeta?.pluginManifestKind,
    reinstallDisabled: installMeta?.reinstallDisabled,
    reinstallDisabledReason: installMeta?.reinstallDisabledReason,
    reinstallDisabledAt: installMeta?.reinstallDisabledAt,
    fullPath: fileUri.fsPath,
    scope: root.scope,
    scopeLabel: root.label,
    tool: isBuiltIn ? getBuiltInResourceSourceLabel(fileUri.fsPath) : root.tool,
    rootLabel: root.label,
    rootFsPath: root.uri.fsPath,
    isBuiltIn,
    isReadOnly,
    isAlternateGlobalHome: root.alternateHome ? true : undefined,
    installAvailability: isReadOnly ? "read-only" : root.installAvailability,
    metadataStatus:
      installMetaResult.status === "unreadable" ||
      installMetaResult.status === "invalid"
        ? installMetaResult.status
        : undefined,
    incomplete:
      kind === "skill" &&
      !isBuiltIn &&
      (installMeta?.incomplete === true || isIncompleteSkillContent(bodyText))
        ? true
        : undefined,
  };
}

/** Every user-level root the scanner reads, so writers can keep their staging outside them. */
export function getUserResourceRootUris(
  workspaceUri?: vscode.Uri,
): vscode.Uri[] {
  return getKnownRoots(workspaceUri, false, true).map((root) => root.uri);
}

const PARSE_CONCURRENCY = 16;

/** A contained skill is carried along with its parent, so it is never updated on its own. */
export function withoutContainedSkills<T extends { isContainedSkill?: boolean }>(
  resources: readonly T[],
): T[] {
  return resources.filter((resource) => !resource.isContainedSkill);
}

export async function scanUserResources(
  workspaceUri?: vscode.Uri,
  includeBuiltInResources: boolean = false,
  options: ScanUserResourcesOptions = {},
): Promise<UserResource[]> {
  const roots = getKnownRoots(
    workspaceUri,
    includeBuiltInResources,
    options.includeAlternateGlobalHomes === true,
  );
  const resources = new Map<string, UserResource>();
  const seenPaths = new Set<string>();

  for (const root of roots) {
    if (!(await pathExists(root.uri))) {
      continue;
    }

    const files = await collectMarkdownFiles(
      root.uri,
      includeBuiltInResources,
      {
        prioritizeResourceDirectories:
          root.scope === "globalHome" && !root.builtInOnly && !root.exactFile,
        skipRuntimeDirectories:
          root.scope === "globalHome" && !root.builtInOnly && !root.exactFile,
        topLevelDirectoryAllowlist: root.topLevelDirectoryAllowlist,
      },
    );
    const unseen = files.filter((file) => {
      const key = file.fsPath.toLowerCase();
      if (seenPaths.has(key)) {
        return false;
      }
      seenPaths.add(key);
      return true;
    });
    const parsed: (UserResource | undefined)[] = [];
    for (let start = 0; start < unseen.length; start += PARSE_CONCURRENCY) {
      parsed.push(
        ...(await Promise.all(
          unseen
            .slice(start, start + PARSE_CONCURRENCY)
            .map((file) => parseResourceFile(file, root)),
        )),
      );
    }
    for (const resource of parsed) {
      if (resource) {
        if (resource.isBuiltIn && !includeBuiltInResources) {
          continue;
        }
        // The same relative path in two different homes is two resources.
        const rootKeyPart = root.alternateHome
          ? `${getRootIdentity(root.uri.fsPath)}:`
          : "";
        const resourceKey = resource.isBuiltIn
          ? getBuiltInResourceDedupeKey(resource)
          : `${resource.scope}:${rootKeyPart}${resource.kind}:${resource.relativePath.toLowerCase()}`;
        const existing = resources.get(resourceKey);
        if (
          existing?.isBuiltIn &&
          !shouldReplaceBuiltInResourcePath(
            existing.fullPath,
            resource.fullPath,
          )
        ) {
          continue;
        }
        resources.set(resourceKey, resource);
      }
    }
  }

  const scanned = Array.from(resources.values());
  const contained = mapContainedSkillParents(
    scanned.filter((resource) => resource.kind === "skill"),
    (resource) => resource.fullPath,
  );
  for (const child of contained.keys()) {
    child.isContainedSkill = true;
  }

  return scanned.sort((a, b) => {
    const scopeOrderCompare =
      getUserResourceScopeOrder(a.scope) - getUserResourceScopeOrder(b.scope);
    if (scopeOrderCompare !== 0) return scopeOrderCompare;
    const alternateCompare =
      Number(!!a.isAlternateGlobalHome) - Number(!!b.isAlternateGlobalHome);
    if (alternateCompare !== 0) return alternateCompare;
    if (a.scope === "extension" || b.scope === "extension") {
      const toolCompare = a.tool.localeCompare(b.tool);
      if (toolCompare !== 0) return toolCompare;
    }
    const scopeCompare = a.scopeLabel.localeCompare(b.scopeLabel);
    if (scopeCompare !== 0) return scopeCompare;
    const kindCompare = a.kind.localeCompare(b.kind);
    if (kindCompare !== 0) return kindCompare;
    const fileCompare = getFileName(a.fullPath).localeCompare(
      getFileName(b.fullPath),
    );
    if (fileCompare !== 0) return fileCompare;
    return a.name.localeCompare(b.name);
  });
}
