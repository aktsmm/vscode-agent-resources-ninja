#!/usr/bin/env node
/* global require, __dirname, Buffer, process, console */
// Removing a bundled preset and adding its URL again must restore that preset, not create
// a second `owner-repo` source without its settings. Real modules, temporary folders.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const fsp = fs.promises;
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const srcDir = path.join(__dirname, "..", "src");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "rn-preset-"));
// The shared store lives under these, so the user's real one is never touched.
process.env.APPDATA = path.join(temp, "appdata");
process.env.HOME = process.env.USERPROFILE = path.join(temp, "home");

const uri = (fsPath) => ({
  fsPath,
  path: fsPath.replace(/\\/g, "/"),
  scheme: "file",
  toString: () => `file://${fsPath.replace(/\\/g, "/")}`,
});
const vscode = {
  Uri: { file: uri, joinPath: (base, ...parts) => uri(path.join(base.fsPath, ...parts)) },
  FileType: { File: 1, Directory: 2, SymbolicLink: 64 },
  CancellationError: class extends Error {},
  env: { language: "en" },
  workspace: {
    workspaceFolders: [],
    getConfiguration: () => ({ get: (_key, fallback) => fallback, inspect: () => undefined }),
    fs: {
      readFile: (target) => fsp.readFile(target.fsPath),
      writeFile: (target, content) => fsp.writeFile(target.fsPath, content),
      createDirectory: (target) => fsp.mkdir(target.fsPath, { recursive: true }),
      stat: async (target) => {
        const info = await fsp.stat(target.fsPath);
        return { type: info.isDirectory() ? 2 : 1, size: info.size, mtime: info.mtimeMs };
      },
      rename: (from, to) => fsp.rename(from.fsPath, to.fsPath),
      delete: (target) => fsp.rm(target.fsPath, { recursive: true }),
      readDirectory: async (target) =>
        (await fsp.readdir(target.fsPath, { withFileTypes: true })).map((entry) => [
          entry.name,
          entry.isDirectory() ? 2 : 1,
        ]),
    },
  },
  window: {
    createOutputChannel: () => ({ appendLine() {}, show() {}, dispose() {}, info() {}, warn() {}, error() {} }),
    showInformationMessage: async () => undefined,
    showWarningMessage: async () => undefined,
    showErrorMessage: async () => undefined,
  },
};
const originalLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === "vscode") {
    return vscode;
  }
  if (request === "./githubAuth") {
    return {
      getGitHubToken: async () => "test-token",
      checkGitHubAuth: async () => ({ authenticated: true }),
      resolveGitHubTokenAfterFailure: async () => undefined,
    };
  }
  return originalLoad.call(this, request, ...rest);
};
require.extensions[".ts"] = (loaded, filename) => {
  loaded._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      fileName: filename,
    }).outputText,
    filename,
  );
};

const { loadSkillIndex, saveSkillIndex } = require(path.join(srcDir, "skillIndex.ts"));
const { addSource, removeSource } = require(path.join(srcDir, "indexUpdater.ts"));

const files = {
  "skills/a/SKILL.md": "---\nname: a\ndescription: a\n---\n# a\n",
  // Outside the preset's includePaths.
  "other/b/SKILL.md": "---\nname: b\ndescription: b\n---\n# b\n",
};
const reply = (status, body) => ({
  ok: status === 200,
  status,
  headers: new Headers(),
  text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  json: async () => body,
  clone: () => reply(status, body),
});
global.fetch = async (url) => {
  const raw = /^https:\/\/raw\.githubusercontent\.com\/octo\/licensed\/main\/(.+)$/i.exec(url);
  if (raw) {
    return files[raw[1]] ? reply(200, files[raw[1]]) : reply(404, "Not Found");
  }
  if (/^https:\/\/api\.github\.com\/repos\/octo\/licensed$/i.test(url)) {
    return reply(200, { default_branch: "main" });
  }
  if (/\/git\/trees\/main\?recursive=1$/.test(url)) {
    return reply(200, { tree: Object.keys(files).map((file) => ({ path: file, type: "blob" })) });
  }
  return reply(404, "Not Found");
};

const preset = {
  id: "acme-preset",
  name: "Acme Preset",
  url: "https://github.com/octo/licensed",
  type: "official",
  includePaths: ["skills/"],
  description: "Curated preset",
};

async function setup(label) {
  const root = path.join(temp, label);
  process.env.APPDATA = path.join(root, "appdata");
  process.env.HOME = process.env.USERPROFILE = path.join(root, "home");
  await fsp.mkdir(path.join(root, "extension", "resources"), { recursive: true });
  await fsp.writeFile(
    path.join(root, "extension", "resources", "skill-index.json"),
    JSON.stringify({ version: "1", lastUpdated: "2026-01-01", sources: [preset], skills: [], categories: [] }),
  );
  const state = new Map();
  return {
    extensionUri: uri(path.join(root, "extension")),
    globalStorageUri: uri(path.join(root, "storage")),
    subscriptions: [],
    globalState: {
      get: (key, fallback) => (state.has(key) ? state.get(key) : fallback),
      update: async (key, value) => void state.set(key, value),
    },
  };
}

const forRepo = (index) =>
  index.sources.filter((source) => source.url.toLowerCase() === preset.url.toLowerCase());
const skillsOf = (index, id) =>
  index.skills.filter((skill) => skill.source === id).map((skill) => skill.name).sort();

async function main() {
  // Adding the URL of a preset that is still listed updates it instead of duplicating it.
  {
    const context = await setup("listed");
    const added = await addSource(context, await loadSkillIndex(context), "https://github.com/Octo/Licensed");
    assert.deepEqual(forRepo(added.index).map((source) => source.id), ["acme-preset"]);
    assert.deepEqual(skillsOf(added.index, "acme-preset"), ["a"]);
    const reloaded = await loadSkillIndex(context);
    assert.deepEqual(forRepo(reloaded).map((source) => source.id), ["acme-preset"]);
  }

  // A removed preset stays removed, and adding its URL restores it with its settings.
  {
    const context = await setup("removed");
    const removed = await removeSource(context, await loadSkillIndex(context), "acme-preset");
    assert.deepEqual(forRepo(removed.index), []);
    assert.deepEqual(forRepo(await loadSkillIndex(context)), [], "the bundled catalog must not revive it");

    const added = await addSource(context, await loadSkillIndex(context), preset.url);
    for (const index of [added.index, await loadSkillIndex(context)]) {
      const [source, ...others] = forRepo(index);
      assert.deepEqual(others, []);
      assert.equal(source.id, "acme-preset");
      assert.equal(source.type, "official");
      assert.equal(source.name, "Acme Preset");
      assert.deepEqual(source.includePaths, ["skills/"]);
      assert.deepEqual(skillsOf(index, "acme-preset"), ["a"]);
    }
  }

  // The preset id now belongs to another repository (a followed rename): leave it alone.
  {
    const context = await setup("taken");
    const index = await loadSkillIndex(context);
    const other = { ...preset, repoId: 42, url: "https://github.com/octo/elsewhere" };
    await saveSkillIndex(context, { ...index, sources: [other] });
    const added = await addSource(context, await loadSkillIndex(context), preset.url);
    assert.equal(added.index.sources.find((source) => source.id === "acme-preset").url, other.url);
    assert.deepEqual(forRepo(added.index).map((source) => source.id), ["octo-licensed"]);
  }

  console.log("RESULT=PASS");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => fsp.rm(temp, { recursive: true, force: true }));
