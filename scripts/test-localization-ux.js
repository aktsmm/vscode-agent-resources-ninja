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
const i18nSource = fs.readFileSync(
  path.join(repoRoot, "src", "i18n.ts"),
  "utf8",
);
const extensionSource = fs.readFileSync(
  path.join(repoRoot, "src", "extension.ts"),
  "utf8",
);
const indexUpdaterSource = fs.readFileSync(
  path.join(repoRoot, "src", "indexUpdater.ts"),
  "utf8",
);
const skillInstallerSource = fs.readFileSync(
  path.join(repoRoot, "src", "skillInstaller.ts"),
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

function extractObjectKeys(source, objectName) {
  return Array.from(
    extractObjectBody(source, objectName).matchAll(/^\s{2}([A-Za-z0-9_]+):/gm),
    (entry) => entry[1],
  ).sort();
}

function extractObjectBody(source, objectName) {
  const objectStart = source.indexOf(`const ${objectName}`);
  assert.notStrictEqual(objectStart, -1, `Missing object ${objectName}`);
  const bodyStart = source.indexOf("{", objectStart) + 1;
  const asConstEnd = source.indexOf("\n} as const;", bodyStart);
  const plainEnd = source.indexOf("\n};", bodyStart);
  const bodyEndCandidates = [asConstEnd, plainEnd].filter(
    (index) => index !== -1,
  );
  assert.ok(
    bodyEndCandidates.length > 0,
    `Missing end for object ${objectName}`,
  );
  const bodyEnd = Math.min(...bodyEndCandidates);
  return source.slice(bodyStart, bodyEnd);
}

function extractObjectEntry(source, objectName, key) {
  const body = extractObjectBody(source, objectName);
  const matches = Array.from(body.matchAll(/^\s{2}([A-Za-z0-9_]+):/gm));
  const current = matches.find((match) => match[1] === key);
  assert.ok(current, `Missing ${objectName}.${key}`);
  const currentIndex = current.index;
  const next = matches.find((match) => match.index > currentIndex);
  const endIndex = next ? next.index : body.length;
  return body.slice(currentIndex, endIndex);
}

function placeholderCount(value) {
  return (value.match(/\{\d+\}/g) || []).sort().join(",");
}

function packagePlaceholderKeys() {
  return Array.from(
    JSON.stringify(packageJson).matchAll(/%([^%]+)%/g),
    (match) => match[1],
  ).sort();
}

function maskUrlEscapes(value) {
  return value.replace(/%[0-9A-Fa-f]{2}/g, "");
}

const packageTextValues = Object.values(nls).concat(Object.values(nlsJa));
const i18nText = i18nSource;

const chatParticipant = packageJson.contributes?.chatParticipants?.[0];

test("chat participant manifest presentation is localized without translating its invocation token", () => {
  assert.ok(chatParticipant, "Missing chat participant contribution");
  assert.strictEqual(chatParticipant.name, "resources");

  const fields = [
    ["fullName", chatParticipant.fullName, "chatParticipant.fullName"],
    ["description", chatParticipant.description, "chatParticipant.description"],
    [
      "search command description",
      chatParticipant.commands?.[0]?.description,
      "chatParticipant.command.search.description",
    ],
    [
      "install command description",
      chatParticipant.commands?.[1]?.description,
      "chatParticipant.command.install.description",
    ],
    [
      "list command description",
      chatParticipant.commands?.[2]?.description,
      "chatParticipant.command.list.description",
    ],
    [
      "recommend command description",
      chatParticipant.commands?.[3]?.description,
      "chatParticipant.command.recommend.description",
    ],
  ];

  for (const [field, value, key] of fields) {
    assert.strictEqual(value, `%${key}%`, `Localize ${field} through ${key}`);
    assert.ok(
      Object.hasOwn(nls, key),
      `Missing English package NLS key: ${key}`,
    );
    assert.ok(
      Object.hasOwn(nlsJa, key),
      `Missing Japanese package NLS key: ${key}`,
    );
    assert.notStrictEqual(
      nls[key],
      nlsJa[key],
      `Japanese package NLS value must differ for ${key}`,
    );
  }
});

test("package NLS English and Japanese keys match exactly", () => {
  assert.deepStrictEqual(Object.keys(nls).sort(), Object.keys(nlsJa).sort());
});

test("package JSON localization placeholders resolve in both locales", () => {
  for (const key of packagePlaceholderKeys()) {
    assert.ok(
      Object.hasOwn(nls, key),
      `Missing English package NLS key: ${key}`,
    );
    assert.ok(
      Object.hasOwn(nlsJa, key),
      `Missing Japanese package NLS key: ${key}`,
    );
  }
});

test("package NLS keys are all referenced by package.json (no dead keys)", () => {
  const referenced = new Set(packagePlaceholderKeys());
  const deadKeys = Object.keys(nls).filter((key) => !referenced.has(key));
  assert.deepStrictEqual(
    deadKeys,
    [],
    `Unused package.nls.json keys (not referenced as %key% in package.json): ${deadKeys.join(", ")}`,
  );
});

test("package NLS values do not contain unresolved localization placeholders", () => {
  for (const [key, value] of Object.entries(nls)) {
    assert.doesNotMatch(
      maskUrlEscapes(value),
      /%[A-Za-z0-9_.-]+%/,
      `Unresolved placeholder in package.nls.json ${key}`,
    );
  }
  for (const [key, value] of Object.entries(nlsJa)) {
    assert.doesNotMatch(
      maskUrlEscapes(value),
      /%[A-Za-z0-9_.-]+%/,
      `Unresolved placeholder in package.nls.ja.json ${key}`,
    );
  }
});

test("runtime i18n English and Japanese keys match exactly", () => {
  assert.deepStrictEqual(
    extractObjectKeys(i18nSource, "enMessages"),
    extractObjectKeys(i18nSource, "jaMessages"),
  );
});

test("runtime i18n placeholders match between English and Japanese", () => {
  for (const key of extractObjectKeys(i18nSource, "enMessages")) {
    const enEntry = extractObjectEntry(i18nSource, "enMessages", key);
    const jaEntry = extractObjectEntry(i18nSource, "jaMessages", key);
    assert.strictEqual(
      placeholderCount(enEntry),
      placeholderCount(jaEntry),
      `Placeholder mismatch for ${key}`,
    );
  }
});

test("runtime language changes refresh every resource view", () => {
  const languageBlockMatch = extensionSource.match(
    /if \(e\.affectsConfiguration\("resourceNinja\.language"\)\) \{[\s\S]*?\n    \}/,
  );
  assert.ok(languageBlockMatch, "Missing resourceNinja.language watcher");
  const languageBlock = languageBlockMatch[0];
  assert.match(languageBlock, /workspaceProvider\.refresh\(\)/);
  assert.match(languageBlock, /userResourcesProvider\.refresh\(\)/);
  assert.match(languageBlock, /browseProvider\.refresh\(\)/);
});

test("command palette labels signal follow-up and destructive actions", () => {
  assert.match(nls["command.resetSettings"], /\.\.\.$/);
  assert.match(nlsJa["command.resetSettings"], /\.\.\.$/);
  const resetCommand = packageJson.contributes.commands.find(
    (command) => command.command === "resourceNinja.resetSettings",
  );
  assert.strictEqual(resetCommand.icon, "$(warning)");
  const hiddenFromPalette = new Set(
    (packageJson.contributes?.menus?.commandPalette || [])
      .filter((item) => item.when === "false")
      .map((item) => item.command),
  );
  for (const commandId of [
    "resourceNinja.uninstall",
    "resourceNinja.uninstallAll",
    "resourceNinja.uninstallMultiple",
    "resourceNinja.removeSource",
  ]) {
    assert.ok(
      hiddenFromPalette.has(commandId),
      `${commandId} should not be a top-level palette action`,
    );
  }
});

test("GitHub token setting uses password presentation", () => {
  assert.strictEqual(
    packageJson.contributes.configuration.properties[
      "resourceNinja.githubToken"
    ].editPresentation,
    "password",
  );
});

test("clear GitHub token recovery is localized and registered", () => {
  const clearCommand = packageJson.contributes.commands.find(
    (command) => command.command === "resourceNinja.clearGitHubToken",
  );
  assert.strictEqual(clearCommand.title, "%command.clearGitHubToken%");
  assert.strictEqual(
    nls["command.clearGitHubToken"],
    "Clear Stored and Configured GitHub Token",
  );
  assert.strictEqual(
    nlsJa["command.clearGitHubToken"],
    "保存・設定済み GitHub トークンをクリア",
  );
  assert.match(
    extensionSource,
    /registerCommand\(\s*"resourceNinja\.clearGitHubToken",\s*clearStoredGitHubTokenWithFeedback,\s*\)/,
  );
  assert.match(
    extensionSource,
    /context\.subscriptions\.push\([\s\S]*?\bclearGitHubTokenCmd\b[\s\S]*?\);/,
  );
});

test("GitHub authentication status command is localized and registered", () => {
  const statusCommand = packageJson.contributes.commands.find(
    (command) => command.command === "resourceNinja.showGitHubAuthStatus",
  );
  assert.strictEqual(statusCommand.title, "%command.showGitHubAuthStatus%");
  assert.strictEqual(
    nls["command.showGitHubAuthStatus"],
    "Show GitHub Authentication Status",
  );
  assert.strictEqual(
    nlsJa["command.showGitHubAuthStatus"],
    "GitHub 認証状態を表示",
  );
  assert.match(extensionSource, /checkGitHubAuth\(\)/);
  assert.match(extensionSource, /githubAuthStatusAuthenticated/);
  assert.match(extensionSource, /showAuthHelp\(auth\.error\)/);
  assert.match(extensionSource, /offerToRemoveLegacyPlaintextGitHubToken\(\)/);
  assert.match(extensionSource, /deleteConfiguredGitHubTokens\(\)/);
});

test("clear-token recovery is conditional and README guidance stays in parity", () => {
  for (const source of [indexUpdaterSource, skillInstallerSource]) {
    assert.match(source, /hasClearableGitHubToken\(\)/);
    assert.match(source, /resourceNinja\.clearGitHubToken/);
  }
  for (const expected of [
    "Clear Stored and Configured GitHub Token",
    "Older token entries already present in `.vscode/settings.json`",
    "does not modify `GH_TOKEN` / `GITHUB_TOKEN`",
    "`GH_TOKEN` takes precedence over `GITHUB_TOKEN`",
  ]) {
    assert.ok(
      readme.includes(expected),
      `README.md should include: ${expected}`,
    );
  }
  for (const expected of [
    "保存・設定済み GitHub トークンをクリア",
    "旧`.vscode/settings.json`",
    "`GH_TOKEN` / `GITHUB_TOKEN`",
    "`GH_TOKEN`は`GITHUB_TOKEN`より優先",
  ]) {
    assert.ok(
      readmeJa.includes(expected),
      `README_ja.md should include: ${expected}`,
    );
  }
});

test("diagnostics report credential source without token values", () => {
  assert.match(
    extensionSource,
    /GitHub Credential Source: \$\{githubAuth\.source\}/,
  );
  assert.match(
    skillInstallerSource,
    /GitHub Credential Source: \$\{githubAuth\.source\}/,
  );
  assert.doesNotMatch(extensionSource, /GitHub Credential Token:/);
  assert.doesNotMatch(skillInstallerSource, /GitHub Credential Token:/);
});

test("GitHub token guidance follows least privilege", () => {
  const tokenGuidanceText = [
    nls["config.githubToken.markdownDescription"],
    nlsJa["config.githubToken.markdownDescription"],
    readme,
    readmeJa,
  ].join("\n");
  assert.doesNotMatch(tokenGuidanceText, /scopes=/);
  assert.doesNotMatch(tokenGuidanceText, /public_repo/);
  assert.doesNotMatch(tokenGuidanceText, /repo,read:org/);
  assert.doesNotMatch(tokenGuidanceText, /read:org/);
  assert.doesNotMatch(tokenGuidanceText, /Required scopes/i);
  assert.match(
    nls["config.githubToken.markdownDescription"],
    /no repository scopes are required/,
  );
  assert.match(
    nlsJa["config.githubToken.markdownDescription"],
    /リポジトリ scope は不要/,
  );
  assert.match(readme, /leave scopes unchecked/);
  assert.match(readmeJa, /scope は未選択/);
});

test("GitHub authentication help explains source-aware recovery", () => {
  assert.match(i18nSource, /GH_TOKEN/);
  assert.match(i18nSource, /GITHUB_TOKEN/);
  assert.match(i18nSource, /gh CLI/);
  assert.match(indexUpdaterSource, /resolveGitHubToken\(\)/);
  assert.match(indexUpdaterSource, /source === "env"/);
  assert.match(indexUpdaterSource, /githubSsoRequiredReason/);
  assert.match(indexUpdaterSource, /githubClassicPatForbiddenReason/);
  assert.match(indexUpdaterSource, /actionOpenGitHubTokenPage/);
  assert.match(indexUpdaterSource, /https:\/\/github\.com\/settings\/tokens/);
  assert.match(indexUpdaterSource, /isGhCliAvailable\(\)/);
  assert.match(indexUpdaterSource, /actionInstallGhCli/);
  assert.match(indexUpdaterSource, /https:\/\/cli\.github\.com\//);
});

test("preview terminology is resource-oriented in both locales", () => {
  assert.match(
    extractObjectEntry(i18nSource, "enMessages", "previewTitle"),
    /Resource Preview/,
  );
  assert.match(
    extractObjectEntry(i18nSource, "jaMessages", "previewTitle"),
    /リソース プレビュー/,
  );
  assert.doesNotMatch(
    extractObjectEntry(i18nSource, "enMessages", "previewTitle"),
    /Skill Preview/,
  );
});

test("Global Resource Home terminology is user-facing", () => {
  assert.match(
    extractObjectEntry(
      i18nSource,
      "enMessages",
      "installTargetCopilotHomeLabel",
    ),
    /Global Resource Home/,
  );
  assert.match(
    extractObjectEntry(
      i18nSource,
      "jaMessages",
      "installTargetCopilotHomeLabel",
    ),
    /Global Resource Home|共有リソースルート|グローバル リソース/,
  );
  for (const value of packageTextValues) {
    assert.doesNotMatch(value, /Copilot Home/);
  }
});

test("settings descriptions explain MCP config safety", () => {
  assert.match(
    nls["config.workspaceMcpDirectory.markdownDescription"],
    /Staging and review directory/,
  );
  assert.match(
    nls["config.workspaceMcpDirectory.markdownDescription"],
    /explicitly merge compatible servers into `\.vscode\/mcp\.json`/,
  );
  assert.match(
    nlsJa["config.workspaceMcpDirectory.markdownDescription"],
    /staging \/ review 用ディレクトリ/,
  );
  assert.match(
    nlsJa["config.workspaceMcpDirectory.markdownDescription"],
    /`\.vscode\/mcp\.json` へ明示的にマージ/,
  );
  assert.match(
    nls["config.defaultInstallTarget.markdownDescription"],
    /keep them for review or explicitly merge compatible servers/,
  );
  assert.match(
    nlsJa["config.defaultInstallTarget.markdownDescription"],
    /レビュー用に保持するか、互換 server を `\.vscode\/mcp\.json` へ明示的にマージ/,
  );
});

test("settings descriptions distinguish skill index from native resource paths", () => {
  assert.match(
    nls["config.instructionFile.markdownDescription"],
    /generated instruction block/,
  );
  assert.match(
    nls["config.instructionFile.markdownDescription"],
    /index, not a copy/,
  );
  assert.match(
    nlsJa["config.instructionFile.markdownDescription"],
    /生成した instruction block/,
  );
  assert.match(
    nlsJa["config.instructionFile.markdownDescription"],
    /index として機能/,
  );
  assert.match(
    nls["config.globalResourceHomePreset.markdownDescription"],
    /hooks\/\*\.json/,
  );
  assert.match(
    nls["config.globalHomeDirectory.markdownDescription"],
    /mcp-config\.json/,
  );
  assert.match(
    nls["config.showBuiltInResources.markdownDescription"],
    /Your own files under the selected Global Resource Home are always shown/,
  );
  assert.match(
    nlsJa["config.globalResourceHomePreset.markdownDescription"],
    /hooks\/\*\.json/,
  );
  assert.match(
    nlsJa["config.globalHomeDirectory.markdownDescription"],
    /mcp-config\.json/,
  );
  assert.match(
    nlsJa["config.showBuiltInResources.markdownDescription"],
    /ユーザー自身のファイルは常に表示/,
  );
});

test("settings output format copy stays professional", () => {
  const outputFormatText = [
    nls["config.useRefOutput.markdownDescription"],
    nls["config.outputFormat.markdownDescription"],
    nls["config.outputFormat.full"],
    nls["config.outputFormat.compact"],
    nls["config.outputFormat.legacy"],
    nls["config.refCatalogFormat.markdownDescription"],
    nlsJa["config.useRefOutput.markdownDescription"],
    nlsJa["config.outputFormat.markdownDescription"],
    nlsJa["config.outputFormat.full"],
    nlsJa["config.outputFormat.compact"],
    nlsJa["config.outputFormat.legacy"],
    nlsJa["config.refCatalogFormat.markdownDescription"],
  ].join("\n");
  assert.doesNotMatch(outputFormatText, /[🌟✅📦🕰️]/u);
  assert.doesNotMatch(outputFormatText, /\bOLD\b/);
  assert.match(outputFormatText, /compatibility mode|互換モード/);
  assert.match(
    outputFormatText,
    /generated instruction block|生成される instruction block|kind ごとの catalog 参照/,
  );
  assert.doesNotMatch(
    nlsJa["config.autoUpdateInstruction.markdownDescription"],
    /managed output/,
  );
  assert.match(
    nlsJa["config.autoUpdateInstruction.markdownDescription"],
    /生成リソース出力/,
  );
});

test("instruction file enum descriptions match exact targets", () => {
  const instructionFileSetting =
    packageJson.contributes.configuration.properties[
      "resourceNinja.instructionFile"
    ];
  const enumEntries = instructionFileSetting.enum.map((value, index) => ({
    value,
    key: instructionFileSetting.enumDescriptions[index].replace(/%/g, ""),
  }));
  for (const { value, key } of enumEntries) {
    if (value === "none" || value === "custom") {
      continue;
    }
    assert.match(
      nls[key],
      new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
    assert.match(
      nlsJa[key],
      new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
  }
  assert.match(nls["config.instructionFile.agents"], /Copilot CLI/);
  assert.match(nlsJa["config.instructionFile.agents"], /Copilot CLI/);
});

test("open output labels and welcome copy use output terminology", () => {
  const outputCopy = [
    nls["command.openResourceOutput"],
    nls["command.openInstructionFile"],
    nls["command.openGlobalInstructionFile"],
    nls["command.updateInstruction"],
    nls["command.updateGlobalInstruction"],
    nls["viewsWelcome.workspace"],
    nls["viewsWelcome.userResources"],
    nlsJa["command.openResourceOutput"],
    nlsJa["command.openInstructionFile"],
    nlsJa["command.openGlobalInstructionFile"],
    nlsJa["command.updateInstruction"],
    nlsJa["command.updateGlobalInstruction"],
    nlsJa["viewsWelcome.workspace"],
    nlsJa["viewsWelcome.userResources"],
  ].join("\n");
  assert.match(outputCopy, /Open Resource Output\.\.\./);
  assert.match(outputCopy, /Open Resource Output/);
  assert.match(outputCopy, /Open Global Resource Output/);
  assert.match(outputCopy, /Regenerate Resource Output/);
  assert.match(outputCopy, /Regenerate Global Resource Output/);
  assert.match(outputCopy, /リソース出力を開く\.\.\./);
  assert.match(outputCopy, /リソース出力を開く/);
  assert.match(outputCopy, /グローバル リソース出力を開く/);
  assert.match(outputCopy, /リソース出力を再生成/);
  assert.match(outputCopy, /グローバル リソース出力を再生成/);
  assert.doesNotMatch(outputCopy, /Open Instruction File/);
  assert.doesNotMatch(outputCopy, /Open Global Instruction File/);
  assert.doesNotMatch(outputCopy, /インストラクションファイルを開く/);
  assert.doesNotMatch(outputCopy, /Global のインストラクションファイルを開く/);
});

test("runtime search command labels stay aligned with package localization", () => {
  assert.match(
    extractObjectEntry(i18nSource, "enMessages", "searchCommandTitle"),
    new RegExp(
      `"${nls["command.search"].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`,
    ),
  );
  assert.match(
    extractObjectEntry(i18nSource, "jaMessages", "searchCommandTitle"),
    new RegExp(
      `"${nlsJa["command.search"].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`,
    ),
  );
  assert.match(
    extractObjectEntry(i18nSource, "enMessages", "commandPaletteSearchTitle"),
    new RegExp(
      `"Agent Resources Ninja: ${nls["command.search"].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`,
    ),
  );
  assert.match(
    extractObjectEntry(i18nSource, "jaMessages", "commandPaletteSearchTitle"),
    new RegExp(
      `"Agent Resources Ninja: ${nlsJa["command.search"].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`,
    ),
  );
});

test("docs and package metadata avoid legacy Skill Ninja branding", () => {
  const combinedText = [
    JSON.stringify(packageJson),
    JSON.stringify(nls),
    JSON.stringify(nlsJa),
    i18nText,
    readme,
    readmeJa,
  ].join("\n");
  assert.doesNotMatch(combinedText, /Skill Ninja/i);
});

test("release-facing version info matches package version", () => {
  const version = packageJson.version;
  assert.match(
    nls["config.versionInfo.markdownDescription"],
    new RegExp(`Extension \\| \\*\\*${version.replace(/\./g, "\\.")}\\*\\*`),
  );
  assert.match(
    nlsJa["config.versionInfo.markdownDescription"],
    new RegExp(`Extension \\| \\*\\*${version.replace(/\./g, "\\.")}\\*\\*`),
  );
});

console.log("RESULT=PASS");
