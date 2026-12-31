#!/usr/bin/env node

const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

const root = "C:\\workspace\\skills";
const join = (...parts) => path.win32.join(...parts);
const uri = (fsPath) => ({ fsPath });
const missing = () => Object.assign(new Error("not found"), { code: "ENOENT" });
function reconcile() {
  const file = path.join(__dirname, "..", "src", "sourceUpdateReconcile.ts");
  const loaded = new Module(file, module);
  loaded.filename = file;
  loaded._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText,
    file,
  );
  return loaded.exports;
}
const denied = () =>
  Object.assign(new Error("secret-token and private path"), { code: "EACCES" });

function fixture() {
  const dirs = new Map([
    [root, [["one", 2], ["two", 2]]],
    [join(root, "one"), []],
    [join(root, "two"), []],
  ]);
  const files = new Map([
    [join(root, "one", "SKILL.md"), "---\nname: one\n---\n"],
    [join(root, "one", ".skill-meta.json"), '{"name":"one","source":"upstream"}'],
    [join(root, "two", "SKILL.md"), "---\nname: two\n---\n"],
  ]);
  const failures = new Map();
  const calls = new Map();
  const fail = (operation, target) => {
    const key = `${operation}:${target}`;
    calls.set(key, (calls.get(key) || 0) + 1);
    const error = failures.get(key);
    if (error) throw error();
  };
  const vscode = {
    Uri: { joinPath: (base, ...parts) => uri(join(base.fsPath, ...parts)) },
    FileType: { Directory: 2 },
    workspace: {
      getConfiguration: () => ({}),
      fs: {
        stat: async ({ fsPath }) => {
          fail("stat", fsPath);
          if (!dirs.has(fsPath) && !files.has(fsPath)) throw missing();
          return {};
        },
        readDirectory: async ({ fsPath }) => {
          fail("directory", fsPath);
          if (!dirs.has(fsPath)) throw missing();
          return dirs.get(fsPath);
        },
        readFile: async ({ fsPath }) => {
          fail("read", fsPath);
          if (!files.has(fsPath)) throw missing();
          return Buffer.from(files.get(fsPath));
        },
        writeFile: async ({ fsPath }, content) => {
          fail("write", fsPath);
          files.set(fsPath, Buffer.from(content).toString("utf8"));
        },
      },
    },
  };
  const installerPath = path.join(__dirname, "..", "src", "skillInstaller.ts");
  const source = fs.readFileSync(installerPath, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: installerPath,
  }).outputText;
  const loaded = new Module(installerPath, module);
  loaded.filename = installerPath;
  loaded.paths = Module._nodeModulePaths(path.dirname(installerPath));
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === "vscode") return vscode;
    if (request === "./skillIndex") return { RETIRED_SOURCE_ALIASES: {} };
    if (request === "./logger") return { logger: { info() {}, warn() {}, error() {} } };
    if (request === "./sourceUpdateReconcile") return reconcile();
    if (request === "./customizationPaths") {
      return { resolveSkillsDirectoryUri: () => uri(root) };
    }
    if (request.startsWith("./")) return {};
    return originalLoad(request, parent, isMain);
  };
  try {
    loaded._compile(output, installerPath);
  } finally {
    Module._load = originalLoad;
  }
  return { api: loaded.exports, dirs, files, failures, calls };
}

/** Refreshing metadata must never turn a sidecar it cannot use into a new "local" one. */
async function testRefreshKeepsUnusableSidecars() {
  const f = fixture();
  const skill = (name) => {
    f.dirs.set(join(root, name), []);
    f.files.set(
      join(root, name, "SKILL.md"),
      `---\nname: ${name}\ndescription: Fresh\n---\n`,
    );
    return join(root, name, ".skill-meta.json");
  };
  const broken = skill("broken");
  const array = skill("array");
  const locked = skill("locked");
  const bom = skill("bom");
  const fresh = skill("fresh");
  const readOnly = skill("readonly");
  const upstream = JSON.stringify({
    name: "x",
    source: "upstream",
    description: "古い説明",
    sourceRevision: { commitSha: "c" },
  });
  f.files.set(broken, "{ not json");
  f.files.set(array, "[1]");
  f.files.set(locked, upstream);
  f.files.set(bom, `\uFEFF${upstream}`);
  f.files.set(readOnly, upstream);
  f.failures.set(`read:${locked}`, denied);
  f.failures.set(`write:${readOnly}`, denied);
  f.dirs.set(
    root,
    ["broken", "array", "locked", "bom", "fresh", "readonly"].map((name) => [name, 2]),
  );

  await f.api.refreshSkillMetadata(uri("C:\\workspace"));
  assert.equal(f.files.get(broken), "{ not json");
  assert.equal(f.files.get(array), "[1]");
  assert.equal(f.files.get(locked), upstream);
  assert.equal(f.files.get(readOnly), upstream);
  const updated = JSON.parse(f.files.get(bom));
  assert.equal(updated.source, "upstream");
  assert.equal(updated.description, "Fresh");
  assert.equal(updated.description_ja, "古い説明");
  assert.deepEqual(updated.sourceRevision, { commitSha: "c" });
  assert.equal(JSON.parse(f.files.get(fresh)).source, "local");

  f.files.set(bom, `\uFEFF${upstream}`);
  const single = await f.api.refreshSingleSkillMetadata(
    uri(join(root, "bom", "SKILL.md")),
  );
  assert.equal(single, true);
  assert.equal(JSON.parse(f.files.get(bom)).description_ja, "古い説明");

  for (const [block, expected] of [
    [">-\n  Folded text\n  continues\n", "Folded text continues"],
    ["| # note\n  First line\n\n  Second\n", "First line\n\nSecond"],
    // An empty quoted value is no description, so the stored one stays.
    ['""\n', "First line\n\nSecond"],
    ['\n  "Starts on the next line"\n', "Starts on the next line"],
  ]) {
    f.files.set(
      join(root, "bom", "SKILL.md"),
      `---\nname: bom\ndescription: ${block}other: x\n---\n`,
    );
    await f.api.refreshSingleSkillMetadata(uri(join(root, "bom", "SKILL.md")));
    assert.equal(JSON.parse(f.files.get(bom)).description, expected);
  }
}

async function main() {
  const f = fixture();
  const scan = () => f.api.getInstalledSkillsWithMetaResultFromRoot(uri(root));
  const legacy = () => f.api.getInstalledSkillsWithMetaFromRoot(uri(root));
  const baseline = await scan();
  assert.equal(baseline.complete, true);
  assert.deepEqual(baseline.errors, []);
  assert.equal(baseline.errorCount, 0);
  assert.equal(baseline.metas.length, 2);
  assert.deepEqual(await legacy(), baseline.metas);
  assert.deepEqual(await f.api.getInstalledSkillsWithMetaResult(uri("C:\\workspace")), baseline);
  assert.deepEqual(await f.api.getInstalledSkillsWithMeta(uri("C:\\workspace")), baseline.metas);

  f.failures.set(`stat:${root}`, missing);
  assert.deepEqual(await scan(), { metas: [], complete: true, errors: [], errorCount: 0 });
  f.failures.set(`stat:${root}`, denied);
  assert.deepEqual(await scan(), { metas: [], complete: false, errors: ["root-stat"], errorCount: 1 });
  assert.deepEqual(await legacy(), []);
  f.failures.set(`stat:${root}`, () =>
    Object.assign(new Error("ENOENT in unrelated detail"), { code: "EACCES" }),
  );
  assert.deepEqual((await scan()).errors, ["root-stat"]);
  f.failures.clear();

  for (const [operation, target, expected] of [
    ["directory", root, "directory-read"],
    ["stat", join(root, "one"), "directory-stat"],
    ["directory", join(root, "one"), "directory-read"],
    ["stat", join(root, "one", "SKILL.md"), "skill-stat"],
    ["read", join(root, "one", ".skill-meta.json"), "metadata-read"],
    ["read", join(root, "two", "SKILL.md"), "skill-read"],
  ]) {
    f.failures.set(`${operation}:${target}`, denied);
    const result = await scan();
    assert.equal(result.complete, false, expected);
    assert.ok(result.errors.includes(expected), expected);
    assert.deepEqual(result.metas, await legacy(), expected);
    assert.ok(!JSON.stringify(result.errors).includes("secret"));
    f.failures.clear();
  }

  const meta = join(root, "one", ".skill-meta.json");
  f.files.set(meta, "{broken");
  const invalid = await scan();
  assert.equal(invalid.complete, false);
  assert.deepEqual(invalid.errors, ["metadata-invalid"]);
  assert.deepEqual(invalid.metas, await legacy());
  f.files.set(meta, '{"name":"one","source":"upstream"}');

  let directory = root;
  for (const name of ["one", "nested", "deeper", "limit"]) {
    f.dirs.set(directory, [[name, 2]]);
    directory = join(directory, name);
    if (!f.dirs.has(directory)) f.dirs.set(directory, []);
  }
  // Nothing below the limit: resource folders do not make the scan incomplete.
  const empty = await scan();
  assert.equal(empty.complete, true);
  assert.deepEqual(empty.errors, []);
  assert.equal(empty.depthLimitCount, undefined);

  f.dirs.set(directory, [["assets", 2], [".hidden", 2], ["notes.md", 1]]);
  f.dirs.set(join(directory, "assets"), [["logo.png", 1]]);
  f.dirs.set(join(directory, ".hidden"), [["SKILL.md", 1]]);
  const resourcesOnly = await scan();
  assert.equal(resourcesOnly.complete, true, "a folder of plain files proves no skill is hidden");

  f.dirs.set(join(directory, "assets"), [["deep", 2]]);
  f.dirs.set(join(directory, "assets", "deep"), [["SKILL.md", 1]]);
  const limited = await scan();
  assert.equal(limited.complete, false);
  assert.deepEqual(limited.errors, ["depth-limit"]);
  assert.equal(limited.depthLimitCount, 1);
  assert.deepEqual(limited.metas, await legacy());

  // Running out of the probe budget or failing to read is not proof, so it is still reported.
  const wide = Array.from({ length: 250 }, (_, i) => [`d${i}`, 2]);
  f.dirs.set(join(directory, "assets"), wide);
  for (const [name] of wide) f.dirs.set(join(directory, "assets", name), []);
  assert.deepEqual((await scan()).errors, ["depth-limit"], "an exhausted budget is unknown");
  // The boundary folder's own SKILL.md was found by its parent; it is not a hidden skill.
  f.dirs.set(join(directory, "assets"), []);
  f.dirs.set(directory, [["SKILL.md", 1]]);
  assert.equal((await scan()).complete, true, "the boundary skill itself is not hidden");
  f.dirs.set(directory, [["assets", 2]]);
  f.dirs.set(join(directory, "assets"), []);
  f.failures.set(`directory:${join(directory, "assets")}`, denied);
  assert.deepEqual((await scan()).errors, ["depth-limit"], "an unreadable folder is unknown");
  f.failures.clear();
  f.dirs.set(directory, []);

  // The budget is shared by the whole scan: three folders that each fit it on their own do not.
  f.dirs.set(root, ["a", "b", "c"].map((name) => [name, 2]));
  for (const name of ["a", "b", "c"]) {
    let chain = join(root, name);
    for (const next of ["x", "y", "z"]) {
      f.dirs.set(chain, [[next, 2]]);
      chain = join(chain, next);
    }
    const children = Array.from({ length: 80 }, (_, i) => [`d${i}`, 2]);
    f.dirs.set(chain, children);
    for (const [child] of children) f.dirs.set(join(chain, child), []);
  }
  const sharedBudget = await scan();
  assert.equal(sharedBudget.complete, false);
  assert.ok(sharedBudget.errors.every((error) => error === "depth-limit"));
  f.dirs.set(root, [["one", 2], ["two", 2]]);

  const entries = Array.from({ length: 40 }, (_, i) => [`child${i}`, 2]);
  f.dirs.set(root, entries);
  for (const [name] of entries) {
    f.failures.set(`stat:${join(root, name, "SKILL.md")}`, denied);
    f.failures.set(`stat:${join(root, name)}`, denied);
  }
  const bounded = await scan();
  assert.equal(bounded.complete, false);
  assert.equal(bounded.errorCount, 80);
  assert.equal(bounded.errors.length, 32);
  assert.equal(bounded.depthLimitCount, undefined);
  assert.deepEqual(bounded.metas, await legacy());

  // Wrong-typed sidecar values must not reach search or sorting.
  f.failures.clear();
  f.dirs.set(root, [["one", 2]]);
  f.files.set(
    meta,
    '{"name":42,"source":7,"description":9,"description_ja":{},"categories":["a",1]}',
  );
  const [typed] = (await scan()).metas;
  assert.equal(typed.name, "one");
  assert.equal(typed.source, "local");
  assert.equal(typed.description, undefined);
  assert.equal(typed.description_ja, undefined);
  assert.deepEqual(typed.categories, ["a"]);
  await testRefreshKeepsUnusableSidecars();
  console.log("installed skill scan diagnostics: PASS");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
