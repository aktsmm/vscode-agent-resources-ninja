import * as os from "os";
import { lstat, readdir } from "node:fs/promises";
import * as path from "path";
import * as vscode from "vscode";
import { ResourceKind } from "./skillIndex";

export const DEFAULT_SKILLS_DIRECTORY = ".github/skills";
export const DEFAULT_WORKSPACE_AGENTS_DIRECTORY = ".github/agents";
export const DEFAULT_WORKSPACE_INSTRUCTIONS_DIRECTORY = ".github/instructions";
export const DEFAULT_WORKSPACE_PROMPTS_DIRECTORY = ".github/prompts";
export const DEFAULT_WORKSPACE_HOOKS_DIRECTORY = ".github/hooks";
export const DEFAULT_WORKSPACE_MCP_DIRECTORY = ".github/mcp";
export const DEFAULT_WORKSPACE_PLUGINS_DIRECTORY = ".github/plugins";
export const DEFAULT_GLOBAL_HOME_DIRECTORY = "~/.copilot";
export const DEFAULT_GLOBAL_RESOURCE_HOME_PRESET = "copilot";
export const DEFAULT_INSTRUCTION_FILE = "AGENTS.md";
export const DISABLED_INSTRUCTION_FILE = "none";

export type CoexistenceMode = "auto" | "independent";
export type StaleSourceIndexUpdateMode = "always" | "prompt" | "never";
export type InstructionBlockScope = "workspace" | "globalHome";
export type InstructionBlockScopeOverride = "inherit" | "on" | "off";

export type GlobalResourceHomePreset =
  | "copilot"
  | "claude"
  | "agents"
  | "custom";

function normalizeSeparators(value: string): string {
  return value.replace(/\\/g, "/");
}

export function isSameOrChildWorkspacePath(
  candidatePath: string,
  rootPath: string | undefined,
): boolean {
  const normalizedRoot = normalizeSeparators(rootPath || "")
    .replace(/\/+$/g, "")
    .trim();
  if (!normalizedRoot) {
    return false;
  }

  const normalizedCandidate = normalizeSeparators(candidatePath)
    .replace(/\/+$/g, "")
    .trim();
  return (
    normalizedCandidate === normalizedRoot ||
    normalizedCandidate.startsWith(`${normalizedRoot}/`)
  );
}

function getWorkspaceRelativeUri(
  workspaceUri: vscode.Uri,
  relativePath: string,
): vscode.Uri {
  const segments = normalizeSeparators(relativePath).split("/").filter(Boolean);
  return vscode.Uri.joinPath(workspaceUri, ...segments);
}

export function isHomeRelativePath(configuredPath: string): boolean {
  return normalizeSeparators(configuredPath).startsWith("~/");
}

export function isAbsoluteConfiguredPath(configuredPath: string): boolean {
  return path.isAbsolute(configuredPath);
}

export function isWorkspaceRelativeConfiguredPath(
  configuredPath: string,
): boolean {
  return (
    !isHomeRelativePath(configuredPath) &&
    !isAbsoluteConfiguredPath(configuredPath)
  );
}

export function resolveConfiguredUri(
  workspaceUri: vscode.Uri | undefined,
  configuredPath: string | undefined,
  fallbackPath: string,
): vscode.Uri {
  const rawPath = (configuredPath || fallbackPath).trim() || fallbackPath;
  const normalizedPath = normalizeSeparators(rawPath);

  if (isHomeRelativePath(normalizedPath)) {
    const resolvedPath = path.join(os.homedir(), normalizedPath.slice(2));
    return vscode.Uri.file(path.normalize(resolvedPath));
  }

  if (isAbsoluteConfiguredPath(normalizedPath)) {
    return vscode.Uri.file(path.normalize(normalizedPath));
  }

  if (!workspaceUri) {
    return vscode.Uri.file(path.resolve(normalizedPath));
  }

  return getWorkspaceRelativeUri(workspaceUri, normalizedPath);
}

export function getConfiguredInstructionFilePath(
  config: vscode.WorkspaceConfiguration,
): string {
  let instructionFile = readUserSetConfigString(config, "instructionFile");
  let customPath = config.get<string>("customInstructionPath");
  if (!instructionFile) {
    const hasOwnFormat = ["outputFormat", "useRefOutput"].some(
      (key) => readUserSetConfigValue(config, key) !== undefined,
    );
    // Agent Skills Ninja の "none" は「書き出さない」
    if (!hasOwnFormat && readSiblingSetValue("outputFormat") === "none") {
      return "none";
    }
    const sibling = readSiblingSetValue<string>("instructionFile")?.trim();
    if (sibling) {
      instructionFile = sibling;
      customPath =
        readUserSetConfigString(config, "customInstructionPath") ??
        readSiblingSetValue<string>("customInstructionPath");
    }
  }
  instructionFile ||=
    config.get<string>("instructionFile") || DEFAULT_INSTRUCTION_FILE;

  if (instructionFile === "custom") {
    return customPath || DEFAULT_INSTRUCTION_FILE;
  }

  return instructionFile;
}

/** 自分の設定が未指定なら、姉妹拡張で明示された値を使う。 */
export function getInheritedSetting<T>(
  config: vscode.WorkspaceConfiguration,
  key: string,
): T | undefined {
  return (
    readUserSetConfigValue<T>(config, key) ??
    readSiblingSetValue<T>(key) ??
    config.get<T>(key)
  );
}

export function getConfiguredAutoUpdateInstruction(
  config: vscode.WorkspaceConfiguration,
): boolean {
  return getInheritedSetting<boolean>(config, "autoUpdateInstruction") ?? true;
}

/**
 * 姉妹拡張で利用者が明示した値。`get` はあちらの既定値も返すので `inspect` で読む。
 */
export function readSiblingSetValue<T>(key: string): T | undefined {
  return readUserSetConfigValue<T>(getSiblingSkillNinjaConfig(), key);
}

// `config.get` answers with the manifest default, so it cannot tell an unset
// setting from one the user set to the default. Alias resolution needs that
// distinction. The folder branch only carries a value for a setting declared
// with `scope: "resource"`; every other scope stops at workspace:
// https://code.visualstudio.com/api/references/contribution-points#contributes.configuration
function readUserSetConfigValue<T>(
  config: vscode.WorkspaceConfiguration,
  key: string,
): T | undefined {
  const inspected = config?.inspect?.<T>(key);
  if (!inspected) {
    return undefined;
  }
  if (inspected.workspaceFolderValue !== undefined) {
    return inspected.workspaceFolderValue;
  }
  if (inspected.workspaceValue !== undefined) {
    return inspected.workspaceValue;
  }
  return inspected.globalValue;
}

function readUserSetConfigString(
  config: vscode.WorkspaceConfiguration,
  key: string,
): string | undefined {
  const value = readUserSetConfigValue<string>(config, key);
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * ワークスペースのスキルフォルダのプリセット。値と対応表は姉妹拡張 Agent Skills Ninja の
 * `skillNinja.skillsDirectoryPreset` と同じにし、同居時に同じフォルダを指すようにする。
 * `custom` は「`resourcesDirectory` の値を使う」（既定）で、既存ユーザーの挙動を変えない。
 */
export type WorkspaceSkillsDirectoryPreset =
  | "custom"
  | "github"
  | "claude"
  | "agents";

export const WORKSPACE_SKILLS_DIRECTORY_PRESET_PATHS: Readonly<
  Record<Exclude<WorkspaceSkillsDirectoryPreset, "custom">, string>
> = {
  github: ".github/skills",
  claude: ".claude/skills",
  agents: ".agents/skills",
};

/** 知らない値（手書きの誤りや将来の値）は、プリセットなし（= custom）として扱う。 */
export function resolveWorkspaceSkillsDirectoryPreset(
  value: unknown,
): string | undefined {
  return typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(
      WORKSPACE_SKILLS_DIRECTORY_PRESET_PATHS,
      value,
    )
    ? WORKSPACE_SKILLS_DIRECTORY_PRESET_PATHS[
        value as keyof typeof WORKSPACE_SKILLS_DIRECTORY_PRESET_PATHS
      ]
    : undefined;
}

/**
 * 姉妹拡張の設定を読む。`skillsDirectory` と `skillsDirectoryPreset` は resource スコープなので、
 * フォルダ指定なしで読むとフォルダごとの値が届かない。このリポジトリが他でも前提にしている
 * 先頭のワークスペースフォルダを resource として渡す。
 */
function getSiblingSkillNinjaConfig(): vscode.WorkspaceConfiguration {
  return vscode.workspace.getConfiguration(
    "skillNinja",
    vscode.workspace.workspaceFolders?.[0]?.uri,
  );
}

/**
 * 解決順: 本拡張のプリセット（custom 以外）> `resourcesDirectory` > 旧 `skillsDirectory` >
 * 姉妹拡張のプリセット（custom 以外）> 姉妹拡張の `skillsDirectory` > 既定。
 * プリセットは利用者が明示して選ぶものなので、同じ拡張の他の値より優先する。
 */
export function getConfiguredSkillsDirectory(
  config: vscode.WorkspaceConfiguration,
): string {
  const presetPath = resolveWorkspaceSkillsDirectoryPreset(
    config.get<unknown>("resourcesDirectoryPreset"),
  );
  if (presetPath) {
    return presetPath;
  }

  const configuredResourcesDirectory = readUserSetConfigString(
    config,
    "resourcesDirectory",
  );
  if (configuredResourcesDirectory) {
    return configuredResourcesDirectory;
  }

  const configuredLegacySkillsDirectory = readUserSetConfigString(
    config,
    "skillsDirectory",
  );
  if (configuredLegacySkillsDirectory) {
    return configuredLegacySkillsDirectory;
  }

  const siblingConfig = getSiblingSkillNinjaConfig();
  const siblingPresetPath = resolveWorkspaceSkillsDirectoryPreset(
    siblingConfig.get<unknown>("skillsDirectoryPreset"),
  );
  if (siblingPresetPath) {
    return siblingPresetPath;
  }

  const siblingSkillsDirectory = siblingConfig
    .get<string>("skillsDirectory")
    ?.trim();
  if (siblingSkillsDirectory) {
    return siblingSkillsDirectory;
  }

  return DEFAULT_SKILLS_DIRECTORY;
}

export function getConfiguredAdditionalSkillRoots(
  config: vscode.WorkspaceConfiguration,
): string[] {
  const configuredRoots = config.get<string[]>("additionalSkillRoots") || [];
  // 姉妹拡張の additionalSkillRoots は resource スコープ。フォルダ指定なしでは、フォルダごとの値が届かない
  const siblingConfiguredRoots =
    getSiblingSkillNinjaConfig().get<string[]>("additionalSkillRoots") || [];
  const seenRoots = new Set<string>();
  const roots: string[] = [];

  for (const root of [...configuredRoots, ...siblingConfiguredRoots]) {
    if (typeof root !== "string") {
      continue;
    }
    const trimmed = root.trim();
    if (!trimmed) {
      continue;
    }
    const normalized = normalizeSeparators(trimmed);
    if (seenRoots.has(normalized)) {
      continue;
    }
    seenRoots.add(normalized);
    roots.push(trimmed);
  }

  return roots;
}

export function getConfiguredCoexistenceMode(
  config: vscode.WorkspaceConfiguration,
): CoexistenceMode {
  return config.get<CoexistenceMode>("coexistenceMode") || "auto";
}

export function getConfiguredKindsExcluded(
  config: vscode.WorkspaceConfiguration,
): ResourceKind[] {
  const configuredKinds = config.get<string[]>("kindsExcluded") || [];
  return configuredKinds.filter(
    (kind): kind is ResourceKind =>
      kind === "skill" ||
      kind === "agent" ||
      kind === "instruction" ||
      kind === "prompt" ||
      kind === "hook" ||
      kind === "mcp" ||
      kind === "plugin" ||
      kind === "cursor-rule",
  );
}

export function getConfiguredIncludeExplicitOnlySkills(
  config: vscode.WorkspaceConfiguration,
): boolean {
  return config.get<boolean>("instructionBlock.includeExplicitOnlySkills") ?? false;
}

function getConfiguredInstructionBlockIncludeAgents(
  config: vscode.WorkspaceConfiguration,
): boolean {
  return config.get<boolean>("instructionBlock.includeAgents") ?? false;
}

function getConfiguredInstructionBlockIncludeInstructions(
  config: vscode.WorkspaceConfiguration,
): boolean {
  return config.get<boolean>("instructionBlock.includeInstructions") ?? false;
}

function getConfiguredInstructionBlockOverride(
  config: vscode.WorkspaceConfiguration,
  key:
    | "instructionBlock.globalHome.includeAgents"
    | "instructionBlock.globalHome.includeInstructions",
): InstructionBlockScopeOverride {
  const value = config.get<InstructionBlockScopeOverride>(key) ?? "inherit";
  return value === "on" || value === "off" || value === "inherit"
    ? value
    : "inherit";
}

function resolveInstructionBlockToggle(
  baseValue: boolean,
  overrideValue: InstructionBlockScopeOverride,
): boolean {
  switch (overrideValue) {
    case "on":
      return true;
    case "off":
      return false;
    case "inherit":
    default:
      return baseValue;
  }
}

export function getInstructionBlockKinds(
  config: vscode.WorkspaceConfiguration,
  scope: InstructionBlockScope,
  options?: { ignoreLegacyKindsExcluded?: boolean },
): ResourceKind[] {
  const includeAgentsBase = getConfiguredInstructionBlockIncludeAgents(config);
  const includeInstructionsBase =
    getConfiguredInstructionBlockIncludeInstructions(config);

  const includeAgents =
    scope === "globalHome"
      ? resolveInstructionBlockToggle(
          includeAgentsBase,
          getConfiguredInstructionBlockOverride(
            config,
            "instructionBlock.globalHome.includeAgents",
          ),
        )
      : includeAgentsBase;
  const includeInstructions =
    scope === "globalHome"
      ? resolveInstructionBlockToggle(
          includeInstructionsBase,
          getConfiguredInstructionBlockOverride(
            config,
            "instructionBlock.globalHome.includeInstructions",
          ),
        )
      : includeInstructionsBase;

  const kinds: ResourceKind[] = ["skill"];
  if (includeAgents) {
    kinds.push("agent");
  }
  if (includeInstructions) {
    kinds.push("instruction");
  }

  if (options?.ignoreLegacyKindsExcluded) {
    return kinds;
  }

  const legacyExcludedKinds = new Set(getConfiguredKindsExcluded(config));
  return kinds.filter(
    (kind) => kind === "skill" || !legacyExcludedKinds.has(kind),
  );
}

export function getConfiguredUseSharedSourcesManifest(
  config: vscode.WorkspaceConfiguration,
): boolean {
  return config.get<boolean>("useSharedSourcesManifest") ?? false;
}

export function getConfiguredUseSharedResourceIndex(
  config: vscode.WorkspaceConfiguration,
): boolean {
  return config.get<boolean>("useSharedResourceIndex") ?? false;
}

export function getConfiguredStaleSourceIndexUpdateMode(
  config: vscode.WorkspaceConfiguration,
): StaleSourceIndexUpdateMode {
  const value = config.get<StaleSourceIndexUpdateMode>(
    "staleSourceIndexUpdateMode",
  );
  return value === "always" || value === "never" || value === "prompt"
    ? value
    : "prompt";
}

export function getConfiguredWorkspaceAgentsDirectory(
  config: vscode.WorkspaceConfiguration,
): string {
  return (
    config.get<string>("workspaceAgentsDirectory") ||
    DEFAULT_WORKSPACE_AGENTS_DIRECTORY
  );
}

export function getConfiguredWorkspaceInstructionsDirectory(
  config: vscode.WorkspaceConfiguration,
): string {
  return (
    config.get<string>("workspaceInstructionsDirectory") ||
    DEFAULT_WORKSPACE_INSTRUCTIONS_DIRECTORY
  );
}

export function getConfiguredWorkspacePromptsDirectory(
  config: vscode.WorkspaceConfiguration,
): string {
  return (
    config.get<string>("workspacePromptsDirectory") ||
    DEFAULT_WORKSPACE_PROMPTS_DIRECTORY
  );
}

export function getConfiguredWorkspaceHooksDirectory(
  config: vscode.WorkspaceConfiguration,
): string {
  return (
    config.get<string>("workspaceHooksDirectory") ||
    DEFAULT_WORKSPACE_HOOKS_DIRECTORY
  );
}

export function getConfiguredWorkspaceMcpDirectory(
  config: vscode.WorkspaceConfiguration,
): string {
  return (
    config.get<string>("workspaceMcpDirectory") ||
    DEFAULT_WORKSPACE_MCP_DIRECTORY
  );
}

export function getConfiguredUserAgentsDirectory(
  config: vscode.WorkspaceConfiguration,
): string | undefined {
  return config.get<string>("userAgentsDirectory") || undefined;
}

export function getConfiguredUserInstructionsDirectory(
  config: vscode.WorkspaceConfiguration,
): string | undefined {
  return config.get<string>("userInstructionsDirectory") || undefined;
}

export function getConfiguredUserPromptsDirectory(
  config: vscode.WorkspaceConfiguration,
): string | undefined {
  return config.get<string>("userPromptsDirectory") || undefined;
}

/** The old VS Code User Profile is offered for new installs only when this is on. */
export function getConfiguredLegacyUserProfileInstallTarget(
  config: vscode.WorkspaceConfiguration,
): boolean {
  return config.get<boolean>("legacyUserProfileInstallTarget", false) === true;
}

/** Standard workspace skill folders that are listed when they hold a skill and are not configured. */
export const STANDARD_WORKSPACE_SKILL_ROOTS: readonly string[] = [
  ".github/skills",
  ".agents/skills",
  ".claude/skills",
];

const AUTO_DETECT_MAX_DEPTH = 3;
const AUTO_DETECT_MAX_ENTRIES = 2000;

export function getConfiguredAutoDetectWorkspaceSkillRoots(
  config: vscode.WorkspaceConfiguration,
): boolean {
  return config.get<boolean>("autoDetectWorkspaceSkillRoots", true) !== false;
}

function foldPathCase(value: string): string {
  return process.platform === "win32" ? value.toLowerCase() : value;
}

/** Every segment from the workspace down must be a real directory, never a link. */
async function isRealDirectoryChain(
  workspaceFsPath: string,
  segments: readonly string[],
): Promise<boolean> {
  let current = workspaceFsPath;
  for (const segment of segments) {
    current = path.join(current, segment);
    try {
      const info = await lstat(current);
      if (info.isSymbolicLink() || !info.isDirectory()) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

/** True when a real, non-linked `SKILL.md` exists below `root`, within a few levels. */
async function containsSkillFile(root: string): Promise<boolean> {
  let visited = 0;
  const visit = async (directory: string, depth: number): Promise<boolean> => {
    let children;
    try {
      children = await readdir(directory, { withFileTypes: true });
    } catch {
      return false;
    }
    for (const child of children) {
      if (++visited > AUTO_DETECT_MAX_ENTRIES) {
        return false;
      }
      if (child.isSymbolicLink()) {
        continue;
      }
      if (child.isFile() && child.name === "SKILL.md" && depth > 0) {
        return true;
      }
      if (
        child.isDirectory() &&
        depth < AUTO_DETECT_MAX_DEPTH &&
        (await visit(path.join(directory, child.name), depth + 1))
      ) {
        return true;
      }
    }
    return false;
  };
  return visit(root, 0);
}

/**
 * Absolute paths of the standard skill folders that exist under the workspace,
 * hold at least one skill, and are not already one of the configured roots.
 * A folder reached through a symbolic link is never reported.
 */
export async function findAutoDetectedSkillRoots(
  workspaceFsPath: string,
  configuredRootFsPaths: readonly string[],
): Promise<string[]> {
  if (!workspaceFsPath || !path.isAbsolute(workspaceFsPath)) {
    return [];
  }
  const configured = new Set(
    configuredRootFsPaths.map((root) => foldPathCase(path.resolve(root))),
  );
  const found: string[] = [];
  for (const relative of STANDARD_WORKSPACE_SKILL_ROOTS) {
    const segments = relative.split("/");
    const absolute = path.join(workspaceFsPath, ...segments);
    if (configured.has(foldPathCase(path.resolve(absolute)))) {
      continue;
    }
    if (
      (await isRealDirectoryChain(workspaceFsPath, segments)) &&
      (await containsSkillFile(absolute))
    ) {
      found.push(absolute);
    }
  }
  return found;
}

export function getDefaultGlobalHomeDirectoryForPreset(
  preset: string | undefined,
): string {
  switch (preset) {
    case "claude":
      return "~/.claude";
    case "agents":
      return "~/.agents";
    case "custom":
    case "copilot":
    default:
      return DEFAULT_GLOBAL_HOME_DIRECTORY;
  }
}

export function getConfiguredGlobalResourceHomePreset(
  config: vscode.WorkspaceConfiguration,
): GlobalResourceHomePreset {
  const preset =
    config.get<GlobalResourceHomePreset>("globalResourceHomePreset") ||
    DEFAULT_GLOBAL_RESOURCE_HOME_PRESET;
  if (
    preset === "copilot" ||
    preset === "claude" ||
    preset === "agents" ||
    preset === "custom"
  ) {
    return preset;
  }
  return DEFAULT_GLOBAL_RESOURCE_HOME_PRESET;
}

export function getConfiguredGlobalHomeDirectory(
  config: vscode.WorkspaceConfiguration,
): string {
  const configuredPath = config.get<string>("globalHomeDirectory")?.trim();
  if (configuredPath) {
    return configuredPath;
  }
  return getDefaultGlobalHomeDirectoryForPreset(
    getConfiguredGlobalResourceHomePreset(config),
  );
}

export function getConfiguredAutoUpdateResourcesOnUpgrade(
  config: vscode.WorkspaceConfiguration,
): string {
  return (
    readUserSetConfigString(config, "autoUpdateResourcesOnUpgrade") ??
    readUserSetConfigString(config, "autoUpdateSkillsOnUpgrade") ??
    config.get<string>("autoUpdateResourcesOnUpgrade")?.trim() ??
    "prompt"
  );
}

export function getConfiguredIncludeLocalResources(
  config: vscode.WorkspaceConfiguration,
): boolean {
  return (
    readUserSetConfigValue<boolean>(config, "includeLocalResources") ??
    readUserSetConfigValue<boolean>(config, "includeLocalSkills") ??
    config.get<boolean>("includeLocalResources") ??
    false
  );
}

export function resolveSkillsDirectoryUri(
  workspaceUri: vscode.Uri,
  config: vscode.WorkspaceConfiguration,
): vscode.Uri {
  return resolveConfiguredUri(
    workspaceUri,
    getConfiguredSkillsDirectory(config),
    DEFAULT_SKILLS_DIRECTORY,
  );
}

export function resolveInstructionFileUri(
  workspaceUri: vscode.Uri,
  config: vscode.WorkspaceConfiguration,
): vscode.Uri | undefined {
  const instructionPath = getConfiguredInstructionFilePath(config);
  if (instructionPath === DISABLED_INSTRUCTION_FILE) {
    return undefined;
  }

  return resolveConfiguredUri(
    workspaceUri,
    instructionPath,
    DEFAULT_INSTRUCTION_FILE,
  );
}

export function getGlobalInstructionFileNameForPreset(
  preset: GlobalResourceHomePreset,
): string {
  switch (preset) {
    case "copilot":
      return "copilot-instructions.md";
    case "claude":
      return "CLAUDE.md";
    case "agents":
    case "custom":
    default:
      return DEFAULT_INSTRUCTION_FILE;
  }
}

export function resolveGlobalInstructionFileUri(
  workspaceUri: vscode.Uri,
  config: vscode.WorkspaceConfiguration,
): vscode.Uri | undefined {
  const instructionPath = getConfiguredInstructionFilePath(config);
  if (instructionPath === DISABLED_INSTRUCTION_FILE) {
    return undefined;
  }

  if (
    isHomeRelativePath(instructionPath) ||
    isAbsoluteConfiguredPath(instructionPath)
  ) {
    return resolveConfiguredUri(
      workspaceUri,
      instructionPath,
      DEFAULT_INSTRUCTION_FILE,
    );
  }

  const globalHomeUri = resolveConfiguredUri(
    workspaceUri,
    getConfiguredGlobalHomeDirectory(config),
    DEFAULT_GLOBAL_HOME_DIRECTORY,
  );
  return vscode.Uri.joinPath(
    globalHomeUri,
    getGlobalInstructionFileNameForPreset(
      getConfiguredGlobalResourceHomePreset(config),
    ),
  );
}

export function getRelativeSkillsPathForWorkspace(
  resourcesDirectory: string,
): string | undefined {
  if (!isWorkspaceRelativeConfiguredPath(resourcesDirectory)) {
    return undefined;
  }

  return normalizeSeparators(resourcesDirectory).replace(/^\.\//, "");
}
