#!/usr/bin/env node

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const repoRoot = path.resolve(__dirname, "..");
const packageJson = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"),
);
const nls = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "package.nls.json"), "utf8"),
);
const nlsJa = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "package.nls.ja.json"), "utf8"),
);
const extensionSource = fs.readFileSync(
  path.join(repoRoot, "src", "extension.ts"),
  "utf8",
);
const treeProviderSource = fs.readFileSync(
  path.join(repoRoot, "src", "treeProvider.ts"),
  "utf8",
);
const userResourcesProviderSource = fs.readFileSync(
  path.join(repoRoot, "src", "userResourcesProvider.ts"),
  "utf8",
);
const readme = fs.readFileSync(path.join(repoRoot, "README.md"), "utf8");
const readmeJa = fs.readFileSync(path.join(repoRoot, "README_ja.md"), "utf8");

function test(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

function titleMenuCommandsFor(viewId) {
  return (packageJson.contributes?.menus?.["view/title"] || [])
    .filter((item) => item.when === `view == ${viewId}`)
    .map((item) => item.command);
}

function itemMenuHas(command, when) {
  return (packageJson.contributes?.menus?.["view/item/context"] || []).some(
    (item) => item.command === command && item.when === when,
  );
}

test("all resource views expose settings", () => {
  for (const viewId of [
    "resourceNinja.installedView",
    "resourceNinja.userResourcesView",
    "resourceNinja.browseView",
  ]) {
    assert.ok(
      titleMenuCommandsFor(viewId).includes("resourceNinja.openSettings"),
    );
  }
});

test("all resource views expose create resource", () => {
  for (const viewId of [
    "resourceNinja.installedView",
    "resourceNinja.userResourcesView",
    "resourceNinja.browseView",
  ]) {
    assert.ok(
      titleMenuCommandsFor(viewId).includes("resourceNinja.createResource"),
    );
  }
});

test("instruction index actions are scoped to workspace and global views", () => {
  assert.ok(
    titleMenuCommandsFor("resourceNinja.installedView").includes(
      "resourceNinja.openInstructionFile",
    ),
  );
  assert.ok(
    titleMenuCommandsFor("resourceNinja.userResourcesView").includes(
      "resourceNinja.openGlobalInstructionFile",
    ),
  );
  assert.ok(
    !titleMenuCommandsFor("resourceNinja.userResourcesView").includes(
      "resourceNinja.openInstructionFile",
    ),
  );
  for (const command of [
    "resourceNinja.openInstructionFile",
    "resourceNinja.openGlobalInstructionFile",
    "resourceNinja.updateInstruction",
    "resourceNinja.updateGlobalInstruction",
  ]) {
    assert.ok(
      !titleMenuCommandsFor("resourceNinja.browseView").includes(command),
    );
  }
  assert.ok(
    titleMenuCommandsFor("resourceNinja.installedView").includes(
      "resourceNinja.updateInstruction",
    ),
  );
  assert.ok(
    titleMenuCommandsFor("resourceNinja.userResourcesView").includes(
      "resourceNinja.updateGlobalInstruction",
    ),
  );
  assert.ok(
    !titleMenuCommandsFor("resourceNinja.userResourcesView").includes(
      "resourceNinja.updateInstruction",
    ),
  );
});

test("workspace bulk skill commands are labeled as workspace scoped", () => {
  assert.strictEqual(
    nls["command.reinstallAll"],
    "Reinstall All Workspace Skills",
  );
  assert.strictEqual(
    nls["command.uninstallAll"],
    "Uninstall All Workspace Skills",
  );
  assert.strictEqual(
    nlsJa["command.reinstallAll"],
    "ワークスペーススキルをすべて再インストール",
  );
  assert.strictEqual(
    nlsJa["command.uninstallAll"],
    "ワークスペーススキルをすべてアンインストール",
  );
});

test("workspace reinstall is a per-resource inline action", () => {
  const titleCommands = titleMenuCommandsFor("resourceNinja.installedView");
  assert.ok(!titleCommands.includes("resourceNinja.reinstallAll"));
  assert.ok(
    itemMenuHas(
      "resourceNinja.reinstall",
      "view == resourceNinja.installedView && (viewItem == installedRemoteSkill || viewItem == installedRemoteResource)",
    ),
  );
  assert.strictEqual(nls["command.reinstall"], "Reinstall Resource");
  assert.strictEqual(nlsJa["command.reinstall"], "リソースを再インストール");
});

test("workspace resource kind groups expose bulk reinstall action", () => {
  assert.ok(
    itemMenuHas(
      "resourceNinja.reinstallResourceGroup",
      "view == resourceNinja.installedView && viewItem == workspaceResourceType",
    ),
  );
  assert.strictEqual(
    nls["command.reinstallResourceGroup"],
    "Update Resource Group",
  );
  assert.strictEqual(
    nlsJa["command.reinstallResourceGroup"],
    "リソースグループを更新",
  );
  // The row ↻ updates what changed; reinstalling everything is a right-click action.
  for (const command of [
    "resourceNinja.updateChangedResourceGroup",
    "resourceNinja.reinstallAllResourceGroup",
  ]) {
    assert.ok(
      itemMenuHas(
        command,
        "view == resourceNinja.installedView && viewItem == workspaceResourceType",
      ),
    );
    assert.ok(
      itemMenuHas(
        command,
        "view == resourceNinja.userResourcesView && (viewItem == kind || viewItem == plugin)",
      ),
    );
  }
  assert.strictEqual(nlsJa["command.updateChangedResourceGroup"], "変わった分だけ更新");
  assert.strictEqual(nlsJa["command.reinstallAllResourceGroup"], "すべて再インストール");
  assert.match(extensionSource, /resourceNinja\.reinstallResourceGroup/);
  assert.match(extensionSource, /workspaceResourceType/);
});

test("user global resources expose reinstall actions", () => {
  assert.ok(
    itemMenuHas(
      "resourceNinja.reinstallUserResource",
      "view == resourceNinja.userResourcesView && viewItem == userRemoteResource",
    ),
  );
  assert.ok(
    itemMenuHas(
      "resourceNinja.reinstallUserResourceGroup",
      "view == resourceNinja.userResourcesView && (viewItem == kind || viewItem == plugin)",
    ),
  );
  assert.strictEqual(
    nls["command.reinstallUserResource"],
    "Reinstall User / Global Resource",
  );
  assert.strictEqual(
    nlsJa["command.reinstallUserResource"],
    "ユーザー / グローバル リソースを再インストール",
  );
  assert.match(userResourcesProviderSource, /userRemoteResource/);
  assert.match(extensionSource, /resourceNinja\.reinstallUserResource/);
  assert.match(extensionSource, /resourceNinja\.reinstallUserResourceGroup/);
});

test("bundle-facing language is bundle language", () => {
  assert.strictEqual(nls["command.installBundle"], "Install Bundle");
  assert.strictEqual(nlsJa["command.installBundle"], "バンドルをインストール");
  assert.match(treeProviderSource, /"Bundles"/);
  assert.match(treeProviderSource, /"バンドル"/);
  assert.match(treeProviderSource, /formatResourceKindCountSummary/);
  assert.match(extensionSource, /Select Bundle Resources/);
  assert.doesNotMatch(extensionSource, /Bundle インストール対象/);
});

test("plugin resources install is a separate visible action", () => {
  assert.strictEqual(
    nls["command.installPluginResources"],
    "Pick & Install from Plugin",
  );
  assert.strictEqual(
    nlsJa["command.installPluginResources"],
    "プラグイン中身を選んでインストール",
  );
  assert.ok(
    itemMenuHas(
      "resourceNinja.installPluginResources",
      "view == resourceNinja.browseView && viewItem == plugin",
    ),
  );
  assert.match(extensionSource, /resourceNinja\.installPluginResources/);
  assert.match(extensionSource, /everything is preselected/);
  assert.match(extensionSource, /すべて選択済み、不要なら解除/);
});

test("plugin grouped resources install uses virtual install sets", () => {
  assert.match(treeProviderSource, /const virtualBundle/);
  assert.match(
    treeProviderSource,
    /plugin\.resources\.map\(\(resource\) => resource\.path\)/,
  );
  assert.match(treeProviderSource, /getPluginPackageCandidates/);
  assert.match(treeProviderSource, /getPluginPackageId/);
  assert.match(
    extensionSource,
    /s\.path === skillName && s\.source === bundle\.source/,
  );
});

test("plugin grouping labels distinguish remote contents from installed origins", () => {
  assert.match(treeProviderSource, /Pick from a Plugin/);
  assert.match(treeProviderSource, /プラグイン中身を選択/);
  assert.match(treeProviderSource, /Indexed contents only/);
  assert.match(treeProviderSource, /インデックス済み中身のみ/);
  assert.match(treeProviderSource, /"Plugin"\}: \$\{pluginLabel\}/);
  assert.match(treeProviderSource, /Remote path/);
  assert.match(treeProviderSource, /Plugin resource kind row/);
  assert.match(userResourcesProviderSource, /"Plugin"\}: \$\{pluginId\}/);
  assert.match(userResourcesProviderSource, /Plugin Origins/);
  assert.match(userResourcesProviderSource, /プラグイン由来/);
});

test("installed plugin grouping falls back beyond remotePath", () => {
  assert.match(
    treeProviderSource,
    /getPluginIdFromPath\(resource\.relativePath\)/,
  );
  assert.match(treeProviderSource, /getPluginIdFromPath\(resource\.fullPath\)/);
  assert.match(
    userResourcesProviderSource,
    /getPluginIdFromPath\(resource\.relativePath\)/,
  );
  assert.match(
    userResourcesProviderSource,
    /getPluginIdFromPath\(resource\.fullPath\)/,
  );
  assert.match(extensionSource, /getInstalledPluginId/);
});

test("resource rows expose installed mcp and hook lifecycle states", () => {
  assert.match(treeProviderSource, /Recently installed/);
  assert.match(treeProviderSource, /Installed/);
  assert.match(treeProviderSource, /formatMcpLifecycleLabel/);
  assert.match(treeProviderSource, /formatHookDiagnosticsLabel/);
  assert.match(treeProviderSource, /isHookConfigFilePath/);
  assert.match(treeProviderSource, /Detected as a Copilot hook JSON config/);
  assert.match(userResourcesProviderSource, /formatMcpLifecycleLabel/);
  assert.match(userResourcesProviderSource, /formatHookDiagnosticsLabel/);
  assert.match(userResourcesProviderSource, /isHookConfigResource/);
  assert.match(
    userResourcesProviderSource,
    /Detected as a Copilot hook JSON config/,
  );
  assert.match(extensionSource, /Copied MCP config for review/);
  assert.match(extensionSource, /Hook config:/);
});

test("every surface that lists an installed resource shows the incomplete state", () => {
  const mcpToolsSource = fs.readFileSync(
    path.join(repoRoot, "src", "mcpTools.ts"),
    "utf8",
  );
  const chatParticipantSource = fs.readFileSync(
    path.join(repoRoot, "src", "chatParticipant.ts"),
    "utf8",
  );

  // Bind each assertion to the expression that reads the flag, so a decorative
  // mention of "incomplete" elsewhere in the file cannot satisfy the guard.
  assert.match(
    treeProviderSource,
    /skill\.incomplete \|\| skill\.metadataStatus\s*\n?\s*\?\s*new vscode\.ThemeIcon\(\s*\n?\s*"warning"/,
    "treeProvider must pick the warning icon from skill.incomplete",
  );
  assert.match(
    treeProviderSource,
    /skill\.incomplete\s*\n?\s*\?\s*\[baseDescription, incompleteLabel\]/,
    "treeProvider must append the incomplete label to the row description",
  );
  assert.match(
    treeProviderSource,
    /skill\.incomplete[\s\S]{0,200}?(Incomplete|不完全):/,
    "treeProvider must explain the incomplete state in the tooltip",
  );

  assert.match(
    userResourcesProviderSource,
    /resource\.incomplete \|\| resource\.metadataStatus\s*\n?\s*\?\s*new vscode\.ThemeIcon\(\s*\n?\s*"warning"/,
    "userResourcesProvider must pick the warning icon from resource.incomplete",
  );
  assert.match(
    userResourcesProviderSource,
    /const incompleteLabel = resource\.incomplete/,
    "userResourcesProvider must derive the row label from resource.incomplete",
  );
  // The read-only branch is a separate description path and dropped the label once.
  assert.match(
    userResourcesProviderSource,
    /isReadOnly\s*\n?\s*\?\s*\[[\s\S]{0,200}?incompleteLabel,/,
    "the read-only description branch must keep the incomplete label",
  );
  assert.match(
    userResourcesProviderSource,
    /resource\.incomplete[\s\S]{0,200}?(Incomplete|不完全):/,
    "userResourcesProvider must explain the incomplete state in the tooltip",
  );

  // The language-model surfaces are where a silently broken resource does the most damage.
  for (const [label, source] of [
    ["mcpTools.ts", mcpToolsSource],
    ["chatParticipant.ts", chatParticipantSource],
  ]) {
    assert.match(
      source,
      /resource\.incomplete\s*\n?\s*\?\s*`\$\{INCOMPLETE_ROW_MARKER\} `/,
      `${label} must mark an incomplete row from resource.incomplete`,
    );
  }
  assert.match(
    mcpToolsSource,
    /do not rely on its contents/,
    "the resource list tool must tell the model not to trust an incomplete resource",
  );

  assert.match(
    extensionSource,
    /meta\.incomplete\s*\n?\s*\?\s*`\$\(warning\) \$\{meta\.name\}`/,
    "the reinstall picker must flag an incomplete resource",
  );
});

test("docs explain the incomplete resource state and its recovery", () => {
  assert.match(readme, /### Incomplete Resources/);
  assert.match(readme, /warning \(red\)\s*\|\s*Incomplete resource/);
  assert.match(readme, /\*\*Reinstall\*\*, \*\*Update Index\*\*/);
  assert.match(readmeJa, /### 不完全なリソース/);
  assert.match(readmeJa, /warning \(赤\)\s*\|\s*不完全なリソース/);
  assert.match(readmeJa, /\*\*再インストール\*\*、\*\*インデックス更新\*\*/);
});

// Chat output is model context too, so third-party text must not shape it.
test("chat output escapes third-party resource text", () => {
  const chatParticipantSource = fs.readFileSync(
    path.join(repoRoot, "src", "chatParticipant.ts"),
    "utf8",
  );

  // Analyse whole `stream.markdown(...)` calls, not lines, so splitting an
  // interpolation and its escape across two lines cannot hide a regression.
  const calls = [];
  const marker = "stream.markdown(";
  let cursor = chatParticipantSource.indexOf(marker);
  while (cursor !== -1) {
    let depth = 0;
    let index = cursor + marker.length - 1;
    for (; index < chatParticipantSource.length; index += 1) {
      const character = chatParticipantSource[index];
      if (character === "(") depth += 1;
      if (character === ")") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    calls.push(chatParticipantSource.slice(cursor, index + 1));
    assert.strictEqual(
      depth,
      0,
      "found an unbalanced stream.markdown call; the guard cannot analyse it",
    );
    cursor = chatParticipantSource.indexOf(marker, index + 1);
  }
  assert.ok(calls.length > 5, "expected to find the chat markdown calls");

  // Everything here originates in a third-party repository or an error path.
  const untrustedValues = [
    "resource.name",
    "resource.source",
    "resource.url",
    "resource.stars",
    "category",
    "getLocalizedDescription(",
    "error.message",
  ];

  const unescaped = [];
  for (const call of calls) {
    for (const value of untrustedValues) {
      if (!call.includes(value)) {
        continue;
      }
      const interpolations = call.match(/\$\{[\s\S]*?\}/g) || [];
      const offending = interpolations.filter((fragment) => {
        if (!fragment.includes(value)) {
          return false;
        }
        // Numeric coercion only proves anything for a value that is a number.
        if (fragment.includes("Number(")) {
          return value !== "resource.stars";
        }
        return !/escapeMarkdownCell\(|escapeMarkdownLinkDestination\(/.test(
          fragment,
        );
      });
      if (offending.length > 0) {
        unescaped.push(`${value}: ${offending[0].replace(/\s+/g, " ")}`);
      }
    }
  }

  assert.deepStrictEqual(
    unescaped,
    [],
    "wrap third-party chat values in escapeMarkdownCell or escapeMarkdownLinkDestination",
  );
});

test("recently installed tree badges have textual status alternatives", () => {
  assert.match(treeProviderSource, /const recentLabel = isRecent/);
  assert.match(
    treeProviderSource,
    /recentLabel,[\s\S]*sourceLabel \? `installed from \$\{sourceLabel\}` : "installed"/,
  );
  assert.match(treeProviderSource, /const accessibleStatusText = isRecent/);
  assert.match(userResourcesProviderSource, /const recentLabel = isRecent/);
  assert.match(
    userResourcesProviderSource,
    /recentLabel,[\s\S]*pluginLabel,[\s\S]*resource\.lifecycleLabel/,
  );
  assert.match(userResourcesProviderSource, /Status[\s\S]*Recently installed/);
});

test("remote resource rows support click installs for every resource kind", () => {
  assert.match(treeProviderSource, /getResourceKind\(skill\)/);
  assert.match(treeProviderSource, /command: singleClickInstall/);
  assert.match(treeProviderSource, /resourceNinja\.installDefault/);
  assert.match(treeProviderSource, /resourceNinja\.onSkillClick/);
  for (const kind of [
    "skill",
    "agent",
    "instruction",
    "prompt",
    "hook",
    "mcp",
    "plugin",
    "cursor-rule",
  ]) {
    assert.match(treeProviderSource, new RegExp(`"${kind}"`));
  }
});

test("browse view shows reinstall inline on already installed remote rows", () => {
  assert.match(
    treeProviderSource,
    /const browseContextValue = isInstalled[\s\S]*"installedRemoteSkill"[\s\S]*"installedRemoteResource"[\s\S]*: "skill"/,
  );
  assert.match(
    treeProviderSource,
    /if \(isInstalled\) \{[\s\S]*item\.command = \{[\s\S]*resourceNinja\.onSkillClick[\s\S]*\} else \{[\s\S]*item\.command = \{/,
  );
  assert.ok(
    itemMenuHas(
      "resourceNinja.install",
      "view == resourceNinja.browseView && viewItem == skill",
    ),
  );
  assert.ok(
    itemMenuHas(
      "resourceNinja.reinstall",
      "view == resourceNinja.browseView && (viewItem == installedRemoteSkill || viewItem == installedRemoteResource)",
    ),
  );
});

test("browse installed remote rows keep preview and metadata actions", () => {
  assert.ok(
    itemMenuHas(
      "resourceNinja.preview",
      "view == resourceNinja.browseView && (viewItem == skill || viewItem == installedRemoteSkill || viewItem == installedRemoteResource)",
    ),
  );
  assert.ok(
    itemMenuHas(
      "resourceNinja.toggleFavorite",
      "view == resourceNinja.browseView && (viewItem == skill || viewItem == installedRemoteSkill || viewItem == installedRemoteResource)",
    ),
  );
  assert.ok(
    itemMenuHas(
      "resourceNinja.openOnGitHub",
      "view == resourceNinja.browseView && (viewItem == skill || viewItem == installedRemoteSkill || viewItem == installedRemoteResource || viewItem == source || viewItem == remoteKindSource)",
    ),
  );
  assert.ok(
    itemMenuHas(
      "resourceNinja.copyUrl",
      "view == resourceNinja.browseView && (viewItem == skill || viewItem == installedRemoteSkill || viewItem == installedRemoteResource || viewItem == source || viewItem == remoteKindSource)",
    ),
  );
});

test("browse installed detection skips local-only installs", () => {
  assert.match(
    treeProviderSource,
    /if \(!meta\.source \|\| meta\.source === "local" \|\| !meta\.remotePath\) \{[\s\S]*return;/,
  );
  assert.match(
    treeProviderSource,
    /resource\.source &&[\s\S]*resource\.source !== "local" &&[\s\S]*resource\.remotePath/,
  );
});

test("default click installs mcp configs as copy-only without activation picker", () => {
  assert.match(
    extensionSource,
    /resourceKind === "mcp"[\s\S]*mode === "default"[\s\S]*mcpInstallMode: "copyOnly"/,
  );
  assert.match(
    extensionSource,
    /mode === "default"[\s\S]*: await pickMcpInstallMode\(1\)/,
  );
});

test("instruction file creation dialog is localized", () => {
  assert.match(
    extensionSource,
    /const createLabel = isJa \? "作成" : "Create"/,
  );
  assert.match(
    extensionSource,
    /const cancelLabel = isJa \? "キャンセル" : "Cancel"/,
  );
  assert.match(
    extensionSource,
    /output was not found\.[\s\S]*Create the sync target file\?/,
  );
});

test("user global skill delete refreshes instruction index", () => {
  assert.match(
    extensionSource,
    /resource\.kind === "skill"[\s\S]*autoUpdateInstruction[\s\S]*updateInstructionFile\(wsFolder\.uri, context\)/,
  );
});

test("plugin cleanup refreshes instruction index when skills were deleted", () => {
  assert.match(extensionSource, /let deletedSkills = 0/);
  assert.match(extensionSource, /deletedSkills\+\+/);
  assert.match(
    extensionSource,
    /deletedSkills > 0[\s\S]*updateInstructionFile\(wsFolder\.uri, context\)/,
  );
});

test("hook plugin cleanup removes folders but keeps JSON configs file-scoped", () => {
  assert.match(extensionSource, /const isDirectoryBackedHook/);
  assert.match(extensionSource, /!isFileBackedHookResourcePath\(fullPath\)/);
  assert.match(
    extensionSource,
    /kind === "skill" \|\| isDirectoryBackedHook[\s\S]*path\.dirname\(fullPath\)[\s\S]*: fullPath/,
  );
  assert.match(
    extensionSource,
    /isDirectoryTarget\s*=[\s\S]{0,80}isDirectoryBackedHook/,
  );
  assert.match(extensionSource, /recursive: isDirectoryTarget/);
});

test("install set success reports skipped resources", () => {
  assert.match(
    extensionSource,
    /const skippedSummary = missingResources\.length/,
  );
  assert.match(extensionSource, /skipped/);
  assert.match(extensionSource, /スキップ/);
});

test("docs explain bundles and plugin grouping", () => {
  assert.match(readme, /\*\*Bundles\*\*/);
  assert.match(readme, /Pick from a Plugin/);
  assert.match(readme, /Plugin Origins/);
  assert.match(readmeJa, /\*\*バンドル\*\*/);
  assert.match(readmeJa, /プラグイン中身を選択/);
  assert.match(readmeJa, /プラグイン由来/);
});

test("create resource workspace roots use configured resource directories", () => {
  assert.match(
    extensionSource,
    /getConfiguredWorkspaceAgentsDirectory\(config\)/,
  );
  assert.match(
    extensionSource,
    /getConfiguredWorkspaceInstructionsDirectory\(config\)/,
  );
  assert.match(
    extensionSource,
    /getConfiguredWorkspacePromptsDirectory\(config\)/,
  );
  assert.match(
    extensionSource,
    /getConfiguredWorkspaceHooksDirectory\(config\)/,
  );
  assert.match(extensionSource, /getConfiguredWorkspaceMcpDirectory\(config\)/);
});

test("create resource workspace roots use exported defaults", () => {
  for (const defaultName of [
    "DEFAULT_WORKSPACE_AGENTS_DIRECTORY",
    "DEFAULT_WORKSPACE_INSTRUCTIONS_DIRECTORY",
    "DEFAULT_WORKSPACE_PROMPTS_DIRECTORY",
    "DEFAULT_WORKSPACE_HOOKS_DIRECTORY",
    "DEFAULT_WORKSPACE_MCP_DIRECTORY",
  ]) {
    assert.match(extensionSource, new RegExp(defaultName));
  }
});

test("create resource global home uses configured global home", () => {
  assert.match(extensionSource, /getConfiguredGlobalHomeDirectory\(config\)/);
  assert.match(extensionSource, /DEFAULT_GLOBAL_HOME_DIRECTORY/);
  assert.doesNotMatch(extensionSource, /getCopilotHomePath/);
});

test("create resource user agents default to VS Code prompts folder", () => {
  assert.match(
    extensionSource,
    /getConfiguredUserAgentsDirectory\(config\) \|\|/,
  );
  assert.match(extensionSource, /getConfiguredUserPromptsDirectory\(config\)/);
  assert.match(
    extensionSource,
    /path\.join\(userDataRoot\.fsPath, "prompts"\)/,
  );
});

test("create resource user instructions default to VS Code instructions folder", () => {
  assert.match(
    extensionSource,
    /getConfiguredUserInstructionsDirectory\(config\)/,
  );
  assert.match(
    extensionSource,
    /path\.join\(userDataRoot\.fsPath, "instructions"\)/,
  );
});

test("create resource user prompts default to VS Code prompts folder", () => {
  assert.match(
    extensionSource,
    /getConfiguredUserPromptsDirectory\(config\)[\s\S]*path\.join\(userDataRoot\.fsPath, "prompts"\)/,
  );
});

test("create resource user skill hook and mcp route through global home root", () => {
  assert.match(
    extensionSource,
    /kind === "skill" \|\| kind === "hook" \|\| kind === "mcp"/,
  );
  assert.match(extensionSource, /globalHomeRoot/);
  assert.match(
    extensionSource,
    /kind === "skill" \? "skills" : kind === "hook" \? "hooks" : "mcp"/,
  );
});

test("create resource target preview uses same root helper for actual creation", () => {
  assert.match(extensionSource, /function getCreateResourceUri/);
  assert.match(extensionSource, /const root = getResourceRootUri/);
  assert.match(
    extensionSource,
    /getCreateResourceUri\([\s\S]*targetPick\.scope/,
  );
});

test("create resource custom folder still bypasses configured roots", () => {
  assert.match(extensionSource, /scope === "custom" && customRoot/);
  assert.match(extensionSource, /return customRoot/);
  assert.match(extensionSource, /showOpenDialog/);
});

test("create resource path UX no longer hardcodes copilot home", () => {
  assert.doesNotMatch(
    extensionSource,
    /vscode\.Uri\.file\(getCopilotHomePath\(\)\)/,
  );
  assert.match(extensionSource, /resolveConfiguredUri/);
});

test("user-facing terminology prefers global resource home", () => {
  assert.strictEqual(nls["view.userResources"], "User / Global Resource Home");
  assert.strictEqual(
    nlsJa["view.userResources"],
    "ユーザー / グローバル リソース",
  );
  assert.strictEqual(
    nls["config.defaultInstallTarget.globalHome"],
    "Global Resource Home - install into the selected shared resource root",
  );
  assert.strictEqual(
    nlsJa["config.defaultInstallTarget.globalHome"],
    "Global Resource Home - 選択中の共有リソースルートにインストール",
  );
  assert.match(
    extensionSource,
    /label: isJa \? "グローバル リソース" : "Global Resource Home"/,
  );
  assert.match(nls["viewsWelcome.userResources"], /Global Resource Home/);
  assert.match(readme, /Global Resource Home/);
  assert.match(readmeJa, /グローバル リソース|Global Resource Home/);
});

test("user global welcome copy and docs match the multi-home tree", () => {
  assert.doesNotMatch(
    nls["viewsWelcome.userResources"],
    /~\/\.copilot/,
    "the welcome text must not claim a single shared root",
  );
  assert.match(nls["viewsWelcome.userResources"], /install target/);
  assert.match(nlsJa["viewsWelcome.userResources"], /インストール先/);
  assert.match(readme, /showAlternateGlobalHomes[\s\S]{0,200}read-only/);
  assert.match(readmeJa, /showAlternateGlobalHomes[\s\S]{0,200}読み取り専用/);
  assert.match(readme, /Backup folders[\s\S]{0,250}skipped/);
  assert.match(readmeJa, /backup フォルダー[\s\S]{0,250}除外/);
});

test("every known global home is named in the docs and the setting text", () => {
  const scannerSource = fs.readFileSync(
    path.join(repoRoot, "src", "userResourceScanner.ts"),
    "utf8",
  );
  const block = scannerSource.match(
    /const KNOWN_GLOBAL_HOMES[\s\S]*?\n\];/,
  );
  assert.ok(block, "KNOWN_GLOBAL_HOMES must stay a literal list");
  const homes = [...block[0].matchAll(/directory: "(~\/[^"]+)"/g)].map(
    (match) => match[1],
  );
  assert.deepStrictEqual(homes, [
    "~/.copilot",
    "~/.claude",
    "~/.agents",
    "~/.codex",
  ]);
  const surfaces = {
    README: readme,
    README_ja: readmeJa,
    nls: nls["config.showAlternateGlobalHomes.markdownDescription"],
    nlsJa: nlsJa["config.showAlternateGlobalHomes.markdownDescription"],
  };
  // The list sentence must carry every home in order; a stray later mention is not enough.
  const homeList = new RegExp(
    homes
      .map((home) => `\`${home.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&")}\``)
      .join("[^`]{0,8}"),
  );
  for (const [name, text] of Object.entries(surfaces)) {
    assert.match(text, homeList, `${name} must list ${homes.join(", ")}`);
  }
  // Codex keeps sessions and caches beside its skills, so only skills may be walked.
  assert.match(
    scannerSource,
    /CODEX_HOME_DIRECTORY_ALLOWLIST: ReadonlySet<string> = new Set\(\["skills"\]\)/,
  );
});

test("user global resource empty state gives next action", () => {
  // Returning no rows lets the welcome view show its action buttons.
  assert.match(userResourcesProviderSource, /welcome view/);
  for (const bundle of [nls, nlsJa]) {
    assert.match(
      bundle["viewsWelcome.userResources"],
      /command:resourceNinja\.search\)/,
    );
    assert.match(
      bundle["viewsWelcome.noFolder"],
      /command:vscode\.openFolder\)/,
    );
  }
});

test("workspace empty state offers next actions through the welcome view", () => {
  assert.match(treeProviderSource, /welcome view/);
  assert.match(nls["viewsWelcome.workspace"], /command:resourceNinja\.search\)/);
  assert.doesNotMatch(
    treeProviderSource,
    /Use 'Search Resources' to install resources/,
  );
});

test("global resource home tree description is not repetitive", () => {
  assert.match(userResourcesProviderSource, /function formatScopeDescription/);
  assert.match(userResourcesProviderSource, /resource\.scope === "globalHome"/);
  assert.match(userResourcesProviderSource, /install target/);
  assert.doesNotMatch(
    userResourcesProviderSource,
    /formatRootPathForDisplay/,
    "the group label already names the tool and root, so the description must not repeat the path",
  );
  const scannerSource = fs.readFileSync(
    path.join(repoRoot, "src", "userResourceScanner.ts"),
    "utf8",
  );
  assert.match(scannerSource, /GitHub Copilot CLI/);
  assert.match(
    scannerSource,
    /return `\$\{getGlobalHomeToolLabel\(config\)\} \(\$\{getConfiguredGlobalHomeDirectory\(config\)\}\)`/,
    "the selected home group is named by tool and root, not a generic label",
  );
  assert.match(
    scannerSource,
    /label: getGlobalHomeRootLabel\(config\)/,
    "the side view and the install picker take the same name from one function",
  );
  assert.match(scannerSource, /label: `\$\{home\.toolLabel\} \(\$\{home\.directory\}\)`/);
});

test("an empty remote source is flagged only when it truly holds nothing", () => {
  assert.match(
    treeProviderSource,
    /const hasBundles = getIndexBundles\(this\.skillIndex\)\.some\(/,
    "the empty-source check must look past resources, since a bundle-only source is not broken",
  );
  assert.match(
    treeProviderSource,
    /if \(!resourceKind && count === 0 && !hasBundles\)/,
    "only the repository-level row with no resources and no bundles gets the warning",
  );
  assert.match(treeProviderSource, /getEmptySourceHint\(source\)/);
  assert.match(
    treeProviderSource,
    /source\.lastIndexedAt\?\.split\("T"\)\[0\]/,
    "the hint must state when the source was last indexed",
  );
});

test("the empty source hint stays neutral about the cause in both locales", () => {
  const hint = treeProviderSource.slice(
    treeProviderSource.indexOf("private getEmptySourceHint("),
  );
  assert.match(hint, /この端末ではまだインデックスされていません/);
  assert.match(hint, /never indexed on this machine/);
  assert.match(hint, /インデックス更新/);
  assert.match(hint, /Run Update Index to rescan/);
  for (const blamed of ["失敗", "エラー", "failed", "error"]) {
    assert.ok(
      !hint.slice(0, hint.indexOf("\n  }")).includes(blamed),
      `the hint must not blame a cause it cannot know: ${blamed}`,
    );
  }
});

test("the automatic rate-limit resume is visible while it runs", () => {
  assert.match(
    extensionSource,
    /location: vscode\.ProgressLocation\.Window,\s*\n\s*title: formatRateLimitResumeProgress\(sourceIds\.length\)/,
    "an unrequested background run must report progress without stealing focus",
  );
  assert.doesNotMatch(
    extensionSource,
    /title: formatRateLimitResumeProgress[\s\S]{0,120}ProgressLocation\.Notification/,
    "the resume must not open a modal-style notification progress",
  );
});

test("both terminal outcomes of a promised retry reach the user", () => {
  assert.match(
    extensionSource,
    /showInformationMessage\(\s*\n?\s*formatRateLimitResumeOutcome\(\s*\n?\s*"recovered"/,
    "a successful resume must close the loop it promised",
  );
  assert.match(
    extensionSource,
    /await reportResumeFailure\(result\.failures, result\.skipped\);[\s\S]*?formatRateLimitResumeOutcome\("rate-limited-again", 0\)|formatRateLimitResumeOutcome\("rate-limited-again", 0\)[\s\S]*?await reportResumeFailure\(result\.failures, result\.skipped\);/,
    "a resume that fails again must say so instead of only logging",
  );
  assert.match(
    extensionSource,
    /if \(result\.succeeded\.length > 0 && manual\) \{/,
    "a resume that recovered nothing must not claim a recovery",
  );
  assert.match(
    extensionSource,
    /=== "never"[\s\S]{0,300}getRateLimitResumeEntry\(record, id\)\.origin !== "manual"/,
    "a deferred stale update never resumes once stale updates are off",
  );
});

test("resume and busy notices are localized in both languages", () => {
  for (const [name, ja, en] of [
    [
      "formatRateLimitResumeProgress",
      /レート制限後の再開中/,
      /Resuming after the rate limit/,
    ],
    [
      "formatRateLimitResumeOutcome",
      /再開もレート制限に達しました/,
      /hit the rate limit again/,
    ],
    [
      "formatSourceUpdateBusyNotice",
      /別のソース更新が実行中/,
      /Another source update is already running/,
    ],
  ]) {
    const start = extensionSource.indexOf(`function ${name}(`);
    assert.ok(start > 0, `${name} should exist`);
    const body = extensionSource.slice(start, start + 900);
    assert.match(body, ja, `${name} needs Japanese copy`);
    assert.match(body, en, `${name} needs English copy`);
  }
});

test("a user-invoked update that cannot start says so", () => {
  assert.match(
    extensionSource,
    /if \(!updateResult\) \{[\s\S]{0,200}showInformationMessage\(\s*\n?\s*formatSourceUpdateBusyNotice\(\),/,
    "the manual update command must not fail silently when the guard rejects it",
  );
});

console.log("RESULT=PASS");
