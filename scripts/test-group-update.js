// "Update changed only": classification, the group run, and the single-file replace.
const assert = require("assert");
const fs = require("fs");
const Module = require("module");
const os = require("os");
const path = require("path");
const ts = require("typescript");

const srcDir = path.join(__dirname, "..", "src");

function requireTypeScriptModule(filePath, stubs = {}) {
  const transpiled = ts.transpileModule(fs.readFileSync(filePath, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: filePath,
  });
  const loaded = new Module(filePath, module);
  loaded.filename = filePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(filePath));
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    return Object.prototype.hasOwnProperty.call(stubs, request)
      ? stubs[request]
      : originalLoad(request, parent, isMain);
  };
  try {
    loaded._compile(transpiled.outputText, filePath);
  } finally {
    Module._load = originalLoad;
  }
  return loaded.exports;
}

const source = (name, stubs) => requireTypeScriptModule(path.join(srcDir, name), stubs);
const revisions = source("resourceRevision.ts", {
  "./githubFetch": { fetchGitHubWithOptionalAuthRetry: async () => { throw new Error("offline"); } },
  "./githubResponse": source("githubResponse.ts", { vscode: {} }),
});
const { classifyForUpdate } = source("changedUpdates.ts", { "./resourceRevision": revisions });
const recovery = source("reinstallRecovery.ts");
const { runGroupUpdate } = source("groupUpdate.ts", { "./reinstallRecovery": recovery });

const revision = (contentSha, commit = "a") => ({
  owner: "o", repo: "r", ref: "main", remotePath: "skills/x",
  commitSha: commit.repeat(40), contentSha: contentSha.repeat(40), kind: "tree",
});

async function testClassification() {
  const base = {
    meta: { source: "s", sourceRevision: revision("1") },
    target: { owner: "o", repo: "r", branch: "main", remotePath: "skills/x" },
    unsaved: false,
    resolveCurrent: async () => revision("2", "b"),
    detectEdits: async () => "clean",
  };
  const state = async (overrides) => (await classifyForUpdate({ ...base, ...overrides })).state;
  assert.strictEqual(await state({}), "changed");
  assert.strictEqual(await state({ resolveCurrent: async () => revision("1", "b") }), "latest");
  assert.strictEqual(await state({ detectEdits: async () => "edited" }), "edited");
  assert.strictEqual(await state({ unsaved: true }), "edited");
  assert.strictEqual(await state({ detectEdits: async () => "unverified" }), "failed");
  assert.strictEqual(await state({ meta: { source: "local" } }), "local");
  assert.strictEqual(await state({ meta: { source: "s", reinstallDisabled: true } }), "excluded");
  assert.strictEqual(await state({ target: undefined }), "removed");
  assert.strictEqual(await state({ findReassignment: async () => "other" }), "reassigned");
  assert.strictEqual(
    await state({ resolveCurrent: async () => { throw new revisions.RevisionPathMissingError(); } }),
    "removed",
  );
  assert.strictEqual(await state({ meta: { source: "s" } }), "record-only");
  assert.strictEqual(await state({ converted: true }), "converted");
  assert.strictEqual(
    await state({ meta: { source: "s" }, detectEdits: async () => "edited" }),
    "uncomparable",
  );
  assert.strictEqual(
    await state({ meta: { source: "s", sourceRevision: { nonsense: true } } }),
    "broken-record",
  );
}

function item(name, state, apply = async () => ({ status: "updated" })) {
  const applied = [];
  return {
    applied,
    name,
    classify: async () => ({ state, ...(state === "failed" ? { error: new Error("x") } : {}) }),
    apply: async (classification, overwrite) => {
      applied.push(overwrite);
      return apply();
    },
  };
}

function fakeUi(answers = [], cancelAfter = Infinity) {
  const log = [];
  let checks = 0;
  return {
    log,
    progress: async (title, task) => {
      log.push(["progress", title]);
      return task(() => {}, () => checks++ >= cancelAfter);
    },
    confirm: async (message) => {
      log.push(["confirm", message]);
      return answers.shift() ?? true;
    },
    // A notification nobody answers must not matter.
    notify: (level, message, report) => log.push(["notify", level, message, report]),
  };
}

async function testGroupRun() {
  // Progress is shown before anything is read.
  let classified = false;
  const ui = fakeUi();
  const probe = item("p", "latest");
  probe.classify = async () => {
    classified = ui.log.some(([kind]) => kind === "progress");
    return { state: "latest" };
  };
  await runGroupUpdate([probe], ui, "G", false);
  assert.ok(classified, "progress precedes the first read");

  // Only changed items are applied; edited ones only when the user agrees.
  const changed = item("c", "changed");
  const edited = item("e", "edited");
  const unknown = item("u", "uncomparable");
  const latest = item("l", "latest");
  let summary = await runGroupUpdate([changed, edited, unknown, latest], fakeUi([true, false, false]), "G", false);
  assert.deepStrictEqual(summary.updated, ["c"]);
  assert.deepStrictEqual(summary.keptEdited, ["e"]);
  assert.deepStrictEqual(summary.notCompared, ["u"]);
  assert.deepStrictEqual(summary.latest, ["l"]);
  assert.deepStrictEqual([...changed.applied, ...edited.applied, ...unknown.applied, ...latest.applied], [false]);

  // Both questions that would overwrite files offer a keep button, listed first by the UI.
  const keeps = [];
  const keepUi = fakeUi();
  keepUi.confirm = async (message, detail, button, keep) => {
    keeps.push([button, keep]);
    return button === "Update";
  };
  await runGroupUpdate([item("c", "changed"), item("e", "edited"), item("u", "uncomparable")], keepUi, "G", false);
  assert.deepStrictEqual(keeps, [
    ["Update", undefined],
    ["Overwrite and Update", "Keep Edited Items"],
    ["Reinstall", "Keep Them"],
  ]);

  summary = await runGroupUpdate([item("e", "edited")], fakeUi([true]), "G", false);
  assert.deepStrictEqual(summary.updated, ["e"]);

  // Declining the first question changes nothing.
  const declined = item("c", "changed");
  summary = await runGroupUpdate([declined, item("e", "edited")], fakeUi([false]), "G", false);
  assert.ok(summary.cancelled);
  assert.deepStrictEqual(declined.applied, []);

  // Rate limit during the check: no question, nothing written.
  const limited = item("r", "changed");
  limited.classify = async () => ({ state: "failed", error: { kind: "rate-limit" } });
  const first = item("c", "changed");
  const limitedUi = fakeUi();
  summary = await runGroupUpdate([first, limited], limitedUi, "G", false);
  assert.ok(summary.cancelled);
  assert.deepStrictEqual(first.applied, []);
  assert.ok(!limitedUi.log.some(([kind]) => kind === "confirm"));
  assert.match(limitedUi.log.at(-1)[2], /rate limit/i);

  // Cancel during the check.
  const later = item("b", "changed");
  summary = await runGroupUpdate([item("a", "changed"), later], fakeUi([], 1), "G", false);
  assert.ok(summary.cancelled);
  assert.deepStrictEqual(later.applied, []);

  // A partial failure does not stop the others; a rate limit while applying does.
  const boom = item("boom", "changed", async () => { throw new Error("disk"); });
  const after = item("after", "changed");
  summary = await runGroupUpdate([boom, after], fakeUi(), "G", false);
  assert.deepStrictEqual(summary.updated, ["after"]);
  assert.deepStrictEqual(summary.failed.map(({ name }) => name), ["boom"]);

  // A failure offers a bug report built from fixed values only.
  const failingUi = fakeUi();
  await runGroupUpdate(
    [item("boom", "changed", async () => { throw new Error("C:\\secret"); })],
    failingUi,
    "G",
    false,
  );
  assert.deepStrictEqual(failingUi.log.at(-1)[3], { updated: 0, latest: 0, skipped: 0, failureKinds: ["other"] });
  const quietUi = fakeUi();
  await runGroupUpdate([item("ok", "changed")], quietUi, "G", false);
  assert.strictEqual(quietUi.log.at(-1)[3], undefined);

  const quota = item("q", "changed", async () => ({ status: "failed", reason: "quota", error: { kind: "rate-limit" } }));
  const unreached = item("n", "changed");
  summary = await runGroupUpdate([quota, unreached], fakeUi(), "G", false);
  assert.deepStrictEqual(unreached.applied, []);
  assert.deepStrictEqual(summary.skipped.map(({ name }) => name), ["n"]);
}

async function testSingleFile() {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "rn-single-")));
  try {
    const target = path.join(root, "agents", "a.agent.md");
    const metadata = `${target}.resource-ninja.json`;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const options = {
      root,
      backupRoot: path.join(root, "pending"),
      keepRoot: path.join(root, "kept"),
    };
    const update = { bytes: Buffer.from("new"), metadataBytes: Buffer.from("{}") };
    const reset = () => {
      fs.writeFileSync(target, "old");
      fs.writeFileSync(metadata, "meta");
    };
    const plain = source("singleFileReplace.ts");
    const capture = async (module) => (await module.captureSingleFile(target, metadata)).snapshot;

    reset();
    let result = await plain.updateSingleFile(await capture(plain), update, { ...options, keepRoot: undefined });
    assert.strictEqual(result.status, "updated");
    assert.strictEqual(fs.readFileSync(target, "utf8"), "new");
    assert.deepStrictEqual(fs.readdirSync(options.backupRoot), [], "no copy left without keepRoot");

    reset();
    result = await plain.updateSingleFile(await capture(plain), update, options);
    assert.strictEqual(fs.readFileSync(path.join(result.backup, "a.agent.md"), "utf8"), "old");
    assert.ok(!fs.existsSync(path.join(result.backup, "hold.json")), "a kept copy is not reported as unfinished");

    // A sibling write after the capture is never overwritten.
    reset();
    const stale = await capture(plain);
    fs.writeFileSync(target, "sibling");
    assert.strictEqual((await plain.updateSingleFile(stale, update, options)).status, "changed");
    assert.strictEqual(fs.readFileSync(target, "utf8"), "sibling");

    // Unsaved edits or a cancel seen at the last moment keep the file.
    reset();
    result = await plain.updateSingleFile(await capture(plain), update, { ...options, blocked: () => true });
    assert.strictEqual(result.status, "blocked");
    assert.strictEqual(fs.readFileSync(target, "utf8"), "old");

    // A failure restores only what we wrote; a third party's content stays.
    const faulty = (interfere) => {
      const real = require("fs/promises");
      return source("singleFileReplace.ts", {
        "node:fs/promises": {
          ...real,
          writeFile: async (file, data, opts) => {
            if (file === metadata && String(data) === "{}") {
              interfere();
              throw new Error("disk full");
            }
            return real.writeFile(file, data, opts);
          },
        },
      });
    };
    reset();
    let module = faulty(() => {});
    result = await module.updateSingleFile(await capture(module), update, options);
    assert.strictEqual(result.status, "restored");
    assert.strictEqual(fs.readFileSync(target, "utf8"), "old");

    reset();
    module = faulty(() => fs.writeFileSync(target, "sibling"));
    result = await module.updateSingleFile(await capture(module), update, options);
    assert.strictEqual(result.status, "restore-failed");
    assert.strictEqual(fs.readFileSync(target, "utf8"), "sibling");
    assert.strictEqual(fs.readFileSync(path.join(result.backup, "a.agent.md"), "utf8"), "old");
    assert.ok(fs.existsSync(path.join(result.backup, "hold.json")));

    // Linked folders are refused.
    const elsewhere = path.join(root, "elsewhere");
    fs.mkdirSync(elsewhere);
    const linked = path.join(root, "linked");
    fs.symlinkSync(elsewhere, linked, process.platform === "win32" ? "junction" : "dir");
    const linkedTarget = path.join(linked, "b.md");
    fs.writeFileSync(linkedTarget, "old");
    const snapshot = (await plain.captureSingleFile(linkedTarget, `${linkedTarget}.json`)).snapshot;
    assert.strictEqual((await plain.updateSingleFile(snapshot, update, options)).status, "linked");
    assert.strictEqual(fs.readFileSync(linkedTarget, "utf8"), "old");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

// The adapter checks a recorded copy even when the (stale) index no longer lists the skill.
async function testAdapterWithoutIndexEntry() {
  const upstreamMoves = source("upstreamMoves.ts", {
    "./githubFetch": { fetchGitHubWithOptionalAuthRetry: async () => { throw new Error("offline"); } },
    "./gitHubRefSafety": source("gitHubRefSafety.ts"),
  });
  const installedUpstream = source("installedUpstream.ts", {
    "./resourceRevision": revisions,
    "./upstreamMoves": upstreamMoves,
  });
  const meta = { name: "x", source: "s", remotePath: "skills/x", sourceRevision: revision("1") };
  const { createGroupUpdateItem } = source("groupUpdateItems.ts", {
    vscode: {
      Uri: { file: (fsPath) => ({ fsPath, scheme: "file" }) },
      workspace: {
        textDocuments: [],
        fs: { readFile: async () => Buffer.from(JSON.stringify(meta)) },
      },
    },
    "./changedUpdates": { classifyForUpdate },
    "./i18n": { isJapanese: () => false },
    "./installedUpstream": {
      ...installedUpstream,
      findReassignment: async () => undefined,
    },
    "./pathSafety": source("pathSafety.ts"),
    "./resourceKinds": { getResourceMetadataPath: (fullPath) => `${fullPath}.meta` },
    "./resourceRevision": revisions,
    "./singleFileReplace": {},
    "./skillInstaller": {},
    "./skillIndex": { getResourceKind: (resource) => resource.kind || "skill" },
    "./uninstallPolicy": { detectLocalEdits: async () => "clean" },
    "./workspaceSkillUpdate": {},
    "./gitHubRefSafety": source("gitHubRefSafety.ts"),
  });
  const context = (sources) => async () => ({
    index: { sources, redirects: [] },
    indexResources: [],
    findSkill: () => undefined,
    resolve: async () => revision("2", "b"),
    upstream: {},
    listFiles: async () => [],
  });
  const target = { name: "x", kind: "skill", fullPath: "/w/skills/x/SKILL.md", rootFsPath: "/w", targetUri: { fsPath: "/w/skills/x" }, isDirectory: true };
  const classify = (sources) => createGroupUpdateItem(target, context(sources)).classify();
  assert.strictEqual((await classify([{ id: "s" }])).state, "changed");
  assert.strictEqual((await classify([])).state, "removed", "an unregistered source is not updated from");
}

(async () => {
  await testClassification();
  await testAdapterWithoutIndexEntry();
  await testGroupRun();
  await testSingleFile();
  console.log("RESULT=PASS");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
