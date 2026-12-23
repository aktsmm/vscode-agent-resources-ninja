// Row (inline) buttons keep the command, position, visibility and icon they had in v0.2.76.
// Group actions change behaviour inside the existing ↻; no second sync button is added.
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const manifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"),
);
const VIEW = "view == resourceNinja.";
const installed = "(viewItem == installedSkill || viewItem == installedRemoteSkill || viewItem == installedResource || viewItem == installedRemoteResource)";
const localOrInstalled = "(viewItem == installedSkill || viewItem == installedRemoteSkill || viewItem == installedResource || viewItem == installedRemoteResource || viewItem == localSkill || viewItem == localResource || viewItem == builtInResource)";
const browseRow = "(viewItem == skill || viewItem == installedRemoteSkill || viewItem == installedRemoteResource)";
const sourceRow = "(viewItem == source || viewItem == remoteKindSource)";
const userRow = "(viewItem == userResource || viewItem == userRemoteResource || viewItem == builtInUserResource || viewItem == readOnlyUserResource)";

const BASELINE = [
  ["install", "inline@1", `${VIEW}browseView && viewItem == skill`, "$(add)"],
  ["installSourceResources", "inline@3", `${VIEW}browseView && ${sourceRow}`, "$(cloud-download)"],
  ["reinstall", "inline@1", `${VIEW}browseView && (viewItem == installedRemoteSkill || viewItem == installedRemoteResource)`, "$(sync)"],
  ["preview", "inline@2", `${VIEW}browseView && ${browseRow}`, "$(eye)"],
  ["toggleFavorite", "inline@3", `${VIEW}browseView && ${browseRow}`, "$(star)"],
  ["openOnGitHub", "inline@4", `${VIEW}browseView && (viewItem == skill || viewItem == installedRemoteSkill || viewItem == installedRemoteResource || viewItem == source || viewItem == remoteKindSource)`, "$(github)"],
  ["uninstall", "inline@2", `${VIEW}installedView && ${installed}`, "$(trash)"],
  ["reinstall", "inline@1", `${VIEW}installedView && (viewItem == installedRemoteSkill || viewItem == installedRemoteResource)`, "$(sync)"],
  ["reinstallResourceGroup", "inline@1", `${VIEW}installedView && viewItem == workspaceResourceType`, "$(sync)"],
  ["openResourceFolder", "inline", `${VIEW}installedView && ${localOrInstalled}`, "$(folder-opened)"],
  ["openResourceFile", "inline", `${VIEW}installedView && ${localOrInstalled}`, "$(go-to-file)"],
  ["removeSource", "inline", `${VIEW}browseView && ${sourceRow}`, "$(trash)"],
  ["registerLocalResource", "inline", `${VIEW}installedView && viewItem == localSkill`, "$(add)"],
  ["installBundle", "inline", `${VIEW}browseView && viewItem == bundle`, "$(cloud-download)"],
  ["installPluginResources", "inline", `${VIEW}browseView && viewItem == plugin`, "$(cloud-download)"],
  ["deletePluginResources", "inline", `(${VIEW}installedView && viewItem == workspacePlugin) || (${VIEW}userResourcesView && viewItem == plugin)`, "$(trash)"],
  ["openUserResource", "inline@1", `${VIEW}userResourcesView && ${userRow}`, "$(go-to-file)"],
  ["reinstallUserResource", "inline@2", `${VIEW}userResourcesView && viewItem == userRemoteResource`, "$(sync)"],
  ["revealUserResource", "inline@3", `${VIEW}userResourcesView && ${userRow}`, "$(folder-opened)"],
  ["reinstallUserResourceGroup", "inline@4", `${VIEW}userResourcesView && (viewItem == kind || viewItem == plugin)`, "$(sync)"],
  ["deleteUserResource", "inline@5", `${VIEW}userResourcesView && (viewItem == userResource || viewItem == userRemoteResource)`, "$(trash)"],
].map(([command, group, when, icon]) => ({ command: `resourceNinja.${command}`, group, when, icon }));

const icons = new Map(
  manifest.contributes.commands.map((entry) => [entry.command, entry.icon]),
);
const current = manifest.contributes.menus["view/item/context"]
  .filter((entry) => /^inline/.test(entry.group || ""))
  .map(({ command, group, when }) => ({ command, group, when, icon: icons.get(command) }));

assert.deepStrictEqual(current, BASELINE);
console.log("RESULT=PASS");
