#!/usr/bin/env node

// Uninstall confirmation rules (shared with the skill-only sibling extension)
// and the local-edit check against the recorded source revision.

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const Module = require("node:module");
const os = require("node:os");
const path = require("node:path");
const ts = require("typescript");

function requireTypeScriptModule(filePath, stubs = {}) {
  const source = fs.readFileSync(filePath, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
    fileName: filePath,
  }).outputText;
  const loaded = new Module(filePath, module);
  loaded.filename = filePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(filePath));
  const originalLoad = Module._load;
  Module._load = function patched(request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(stubs, request)) {
      return stubs[request];
    }
    return originalLoad(request, parent, isMain);
  };
  try {
    loaded._compile(output, filePath);
  } finally {
    Module._load = originalLoad;
  }
  return loaded.exports;
}

const blobSha = (text) => {
  const bytes = Buffer.from(text, "utf8");
  return crypto
    .createHash("sha1")
    .update(`blob ${bytes.length}\0`)
    .update(bytes)
    .digest("hex");
};

const vscode = {
  Uri: {
    file: (fsPath) => ({ fsPath }),
    joinPath: (base, ...names) => ({ fsPath: path.join(base.fsPath, ...names) }),
  },
  FileType: { File: 1, Directory: 2 },
  workspace: {
    fs: {
      readFile: (uri) => fs.promises.readFile(uri.fsPath),
      writeFile: (uri, bytes) => fs.promises.writeFile(uri.fsPath, bytes),
      stat: async (uri) => ({
        type: (await fs.promises.stat(uri.fsPath)).isDirectory() ? 2 : 1,
      }),
      createDirectory: (uri) =>
        fs.promises.mkdir(uri.fsPath, { recursive: true }),
      copy: async (from, to, options = {}) => {
        // Like VS Code, overwriting replaces the destination instead of merging.
        if (options.overwrite) {
          await fs.promises.rm(to.fsPath, { recursive: true, force: true });
        }
        await fs.promises.cp(from.fsPath, to.fsPath, {
          recursive: true,
          errorOnExist: true,
          force: false,
        });
      },
      delete: (uri) =>
        fs.promises.rm(uri.fsPath, { recursive: true, force: true }),
      readDirectory: async (uri) =>
        (await fs.promises.readdir(uri.fsPath, { withFileTypes: true })).map(
          (entry) => [entry.name, entry.isDirectory() ? 2 : 1],
        ),
    },
  },
};

const src = path.join(__dirname, "..", "src");
const localContent = requireTypeScriptModule(path.join(src, "localContent.ts"));
const policy = requireTypeScriptModule(path.join(src, "uninstallPolicy.ts"), {
  vscode,
  "./localContent": localContent,
  "./resourceRevision": {
    matchesGitBlob: (bytes, sha) =>
      crypto
        .createHash("sha1")
        .update(`blob ${bytes.byteLength}\0`)
        .update(bytes)
        .digest("hex") === sha,
  },
  "./resourceKinds": {
    isOwnMetadataSidecarFileName: (name) => name === ".skill-meta.json",
  },
});

async function main() {
  const {
    needsUninstallConfirmation: needs,
    getUninstallPrompt,
    detectLocalEdits,
    getUninstallConfirmationMode,
    listNestedInstalls,
  } = policy;

  assert.equal(getUninstallConfirmationMode("bogus"), "auto");
  assert.equal(needs("auto", ["reinstallable", "reinstallable"], true), false);
  for (const safety of ["edited", "unavailable", "unverified"]) {
    assert.equal(needs("auto", ["reinstallable", safety], true), true, safety);
    assert.equal(needs("never", [safety], true), false, safety);
  }
  assert.equal(needs("always", ["reinstallable"], true), true);
  assert.equal(needs("never", ["reinstallable"], false), true, "no trash asks");

  const item = (name, safety) => ({ name, safety });
  assert.equal(
    getUninstallPrompt([item("a", "edited")], true, true).message,
    "「a」は編集されています。入れ直しても編集内容は戻りません。ごみ箱へ移動しますか？",
  );
  assert.equal(
    getUninstallPrompt([item("a", "unavailable")], true, false).message,
    '"a" is not available from its source and cannot be reinstalled. Move it to Trash?',
  );
  const mixed = getUninstallPrompt(
    [item("keep", "reinstallable"), item("mine", "unavailable")],
    true,
    true,
  );
  assert.equal(mixed.confirmLabel, "すべて移動");
  assert.equal(mixed.reinstallableOnlyLabel, "入れ直せるものだけ移動");
  assert.match(mixed.detail, /mine/);
  assert.doesNotMatch(mixed.detail, /keep/);
  const allLost = getUninstallPrompt(
    [item("x", "edited"), item("y", "unverified")],
    true,
    false,
  );
  assert.equal(allLost.reinstallableOnlyLabel, undefined);
  const forever = getUninstallPrompt([item("a", "reinstallable")], false, true);
  assert.equal(forever.message, "「a」を完全に削除しますか？");
  assert.equal(forever.confirmLabel, "完全に削除");
  assert.match(forever.detail, /ごみ箱を使えない/);
  const editedForever = getUninstallPrompt([item("a", "edited")], false, true);
  assert.match(editedForever.detail, /編集されています/);
  assert.equal(
    getUninstallPrompt(
      [item("a", "reinstallable"), item("b", "edited")],
      false,
      false,
    ).reinstallableOnlyLabel,
    "Delete Only Reinstallable",
  );

  const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), "rn-uninstall-"));
  try {
    const skill = path.join(root, "skill");
    await fs.promises.mkdir(path.join(skill, "scripts"), { recursive: true });
    await fs.promises.writeFile(path.join(skill, "SKILL.md"), "# a\r\nb\r\n");
    await fs.promises.writeFile(path.join(skill, "scripts", "run.ps1"), "go\n");
    await fs.promises.writeFile(path.join(skill, ".skill-meta.json"), "{}");
    const revision = {
      kind: "tree",
      commitSha: "c".repeat(40),
      ref: "main",
    };
    let requestedRef;
    const listFiles = async (target) => {
      requestedRef = target.ref;
      return [
        { path: "SKILL.md", sha: blobSha("# a\nb\n") },
        { path: "scripts/run.ps1", sha: blobSha("go\n") },
        { path: "deleted-locally.md", sha: blobSha("x") },
      ];
    };
    const check = (overrides = {}) =>
      detectLocalEdits({
        target: vscode.Uri.file(skill),
        isDirectory: true,
        revision,
        listFiles,
        ...overrides,
      });
    // CRLF, the sidecar and files removed locally are not edits.
    assert.equal(await check(), "clean");
    assert.equal(requestedRef, revision.commitSha, "listing is pinned");
    assert.equal(
      await check({
        listFiles: async () => {
          throw new Error("offline");
        },
      }),
      "unverified",
    );
    assert.equal(await check({ revision: undefined }), "unverified");
    await fs.promises.writeFile(path.join(skill, "notes.md"), "mine");
    assert.equal(await check(), "edited", "an added file is an edit");
    await fs.promises.rm(path.join(skill, "notes.md"));
    await fs.promises.writeFile(path.join(skill, "SKILL.md"), "# changed\n");
    assert.equal(await check(), "edited");

    // An untouched folder matches its Git tree id without any listing, and files
    // that tools generate are not edits.
    const clean = path.join(root, "clean");
    await fs.promises.mkdir(path.join(clean, "scripts"), { recursive: true });
    await fs.promises.writeFile(path.join(clean, "SKILL.md"), "# c\n");
    await fs.promises.writeFile(path.join(clean, "scripts", "a.py"), "print(1)\n");
    await fs.promises.writeFile(path.join(clean, "scripts-b.md"), "b\n");
    const git = (...args) =>
      execFileSync("git", args, { cwd: clean, encoding: "utf8" }).trim();
    git("init", "-q");
    git("-c", "core.autocrlf=false", "add", "-A");
    const treeSha = git("write-tree");
    await fs.promises.rm(path.join(clean, ".git"), { recursive: true, force: true });
    await fs.promises.writeFile(path.join(clean, ".skill-meta.json"), "{}");
    await fs.promises.mkdir(path.join(clean, "scripts", "__pycache__"));
    await fs.promises.writeFile(path.join(clean, "scripts", "__pycache__", "a.cpython-312.pyc"), "x");
    await fs.promises.writeFile(path.join(clean, ".DS_Store"), "x");
    const offlineCheck = () =>
      detectLocalEdits({
        target: vscode.Uri.file(clean),
        isDirectory: true,
        revision: { ...revision, contentSha: treeSha },
        listFiles: async () => assert.fail("no listing needed"),
      });
    assert.equal(await offlineCheck(), "clean");
    // Line endings alone are not an edit either.
    await fs.promises.writeFile(path.join(clean, "SKILL.md"), "# c\r\n");
    assert.equal(await offlineCheck(), "clean");
    // A real edit needs the listing; a failure is reported, not guessed.
    await fs.promises.writeFile(path.join(clean, "SKILL.md"), "# mine\n");
    let listError;
    assert.equal(
      await detectLocalEdits({
        target: vscode.Uri.file(clean),
        isDirectory: true,
        revision: { ...revision, contentSha: treeSha },
        listFiles: async () => {
          throw new Error("offline");
        },
        onListError: (error) => (listError = error.message),
      }),
      "unverified",
    );
    assert.equal(listError, "offline");

    // A single file is verified offline against its recorded blob.
    const agent = path.join(root, "a.agent.md");
    await fs.promises.writeFile(agent, "body\n");
    const single = (contentSha) =>
      detectLocalEdits({
        target: vscode.Uri.file(agent),
        isDirectory: false,
        revision: { kind: "blob", contentSha },
        listFiles: async () => assert.fail("no listing needed"),
      });
    assert.equal(await single(blobSha("body\n")), "clean");
    assert.equal(await single(blobSha("other")), "edited");

    // Line endings and a BOM are ignored only in known, valid UTF-8 text.
    const sameAsUpstream = async (name, local, upstream) => {
      const file = path.join(root, name);
      await fs.promises.writeFile(file, local);
      return detectLocalEdits({
        target: vscode.Uri.file(file),
        isDirectory: false,
        revision: { kind: "blob", contentSha: blobSha(upstream) },
        listFiles: async () => assert.fail("no listing needed"),
      });
    };
    assert.equal(await sameAsUpstream("x.md", "a\r\nb\r\n", "a\nb\n"), "clean");
    assert.equal(await sameAsUpstream("x.md", "a\r\nb\n", "a\nb\n"), "clean", "mixed endings");
    assert.equal(await sameAsUpstream("x.md", "\uFEFFa\n", "a\n"), "clean");
    assert.equal(await sameAsUpstream("LICENSE", "a\r\n", "a\n"), "clean");
    assert.equal(await sameAsUpstream("rule.mdc", "a\r\nb\r\n", "a\nb\n"), "clean", "Cursor rules");
    assert.equal(await sameAsUpstream("x.dat", "a\r\nb\r\n", "a\nb\n"), "edited");
    assert.equal(await sameAsUpstream("x.dat", "\uFEFFa\n", "a\n"), "edited");
    assert.equal(
      await sameAsUpstream("bad.md", Buffer.from([0xff, 0x0d, 0x0a]), Buffer.from([0xff, 0x0a])),
      "edited",
      "invalid UTF-8 is compared byte for byte",
    );
    // The folder comparison (offline tree id) follows the same rule.
    const binaryFolder = path.join(root, "tree-dat");
    await fs.promises.mkdir(binaryFolder);
    await fs.promises.writeFile(path.join(binaryFolder, "SKILL.md"), "# c\n");
    await fs.promises.writeFile(path.join(binaryFolder, "data.bin"), "1\n2\n");
    const gitIn = (...args) =>
      execFileSync("git", args, { cwd: binaryFolder, encoding: "utf8" }).trim();
    gitIn("init", "-q");
    gitIn("-c", "core.autocrlf=false", "add", "-A");
    const binaryTree = gitIn("write-tree");
    await fs.promises.rm(path.join(binaryFolder, ".git"), { recursive: true, force: true });
    await fs.promises.writeFile(path.join(binaryFolder, "data.bin"), "1\r\n2\r\n");
    assert.equal(
      await detectLocalEdits({
        target: vscode.Uri.file(binaryFolder),
        isDirectory: true,
        revision: { ...revision, contentSha: binaryTree },
        listFiles: async () => [
          { path: "SKILL.md", sha: blobSha("# c\n") },
          { path: "data.bin", sha: blobSha("1\n2\n") },
        ],
      }),
      "edited",
    );

    // An update replaces the folder, so a removed file counts as an edit there.
    const trimmed = path.join(root, "trimmed");
    await fs.promises.mkdir(trimmed);
    await fs.promises.writeFile(path.join(trimmed, "SKILL.md"), "# c\n");
    const listed = (countDeletions) =>
      detectLocalEdits({
        target: vscode.Uri.file(trimmed),
        isDirectory: true,
        revision: { ...revision, contentSha: "0".repeat(40) },
        listFiles: async () => [
          { path: "SKILL.md", sha: blobSha("# c\n") },
          { path: "extra.md", sha: blobSha("x") },
        ],
        countDeletions,
      });
    assert.equal(await listed(false), "clean");
    assert.equal(await listed(true), "edited");

    // Deleting a folder also deletes installs and managed roots inside it.
    const outer = path.join(root, "outer");
    await fs.promises.mkdir(path.join(outer, "inner"), { recursive: true });
    await fs.promises.mkdir(path.join(outer, "plain"), { recursive: true });
    await fs.promises.writeFile(path.join(outer, ".skill-meta.json"), "{}");
    await fs.promises.writeFile(path.join(outer, "inner", ".skill-meta.json"), "{}");
    const target = vscode.Uri.file(outer);
    assert.deepEqual(await listNestedInstalls(target, [root], true), ["inner"]);
    assert.deepEqual(
      await listNestedInstalls(target, [outer, path.join(outer, "plain")], false),
      [".", "plain"],
      "a folder that is itself a managed root is reported",
    );

    // An approval refuses new or changed files, not missing ones; bulk ignores nested installs.
    const approved = await policy.folderContentStamp(target);
    const approvedBulk = await policy.folderContentStamp(target, true);
    await fs.promises.writeFile(path.join(outer, "inner", ".skill-meta.json"), '{"v":2}');
    assert.equal(policy.holdsOnlyApproved(await policy.folderContentStamp(target), approved), false);
    assert.equal(policy.holdsOnlyApproved(await policy.folderContentStamp(target, true), approvedBulk), true);
    await fs.promises.writeFile(path.join(outer, "inner", ".skill-meta.json"), "{}");
    await fs.promises.rm(path.join(outer, "plain"), { recursive: true });
    assert.equal(policy.holdsOnlyApproved(await policy.folderContentStamp(target), approved), true);
    await fs.promises.mkdir(path.join(outer, "plain"));
    await fs.promises.writeFile(path.join(outer, "new.txt"), "x");
    assert.equal(policy.holdsOnlyApproved(await policy.folderContentStamp(target), approved), false);
    await fs.promises.rm(path.join(outer, "new.txt"));
    // Unreadable is never approved; only a missing folder is empty.
    assert.equal(await policy.folderContentStamp(vscode.Uri.file(path.join(outer, "gone"))), "");
    const { readDirectory } = vscode.workspace.fs;
    vscode.workspace.fs.readDirectory = async () => {
      throw Object.assign(new Error("busy"), { code: "EBUSY" });
    };
    const unreadable = await policy.folderContentStamp(target);
    vscode.workspace.fs.readDirectory = readDirectory;
    assert.equal(policy.holdsOnlyApproved(unreadable, approved), false);

    // A bulk reinstall keeps the old copy until the new one is complete.
    const { holdInstalledCopy } = requireTypeScriptModule(
      path.join(src, "reinstallHold.ts"),
      { vscode, "./uninstallPolicy": policy },
    );
    const hold = () =>
      holdInstalledCopy([target], vscode.Uri.file(path.join(root, "hold")));
    const failed = await hold();
    await fs.promises.rm(outer, { recursive: true });
    await fs.promises.mkdir(outer);
    await fs.promises.writeFile(path.join(outer, "partial"), "x");
    await failed.restore();
    assert.deepStrictEqual((await fs.promises.readdir(outer)).sort(), [
      ".skill-meta.json",
      "inner",
      "plain",
    ]);
    const succeeded = await hold();
    await fs.promises.rm(outer, { recursive: true });
    await fs.promises.mkdir(outer);
    await succeeded.discard();
    assert.deepStrictEqual(
      await fs.promises.readdir(outer),
      ["inner"],
      "a nested independent skill survives a successful replace",
    );
    assert.equal(fs.existsSync(path.join(root, "hold")), false);

    // The shared marker is cleared before the copy is retired; a failure keeps the copy,
    // and a copy that vanished never leads to deleting the target.
    const hookLog = [];
    const marked = await holdInstalledCopy([target], vscode.Uri.file(path.join(root, "marked-hold")), {
      beforeRestore: async () => hookLog.push("restore"),
      beforeRetire: async () => { throw new Error("marker stuck"); },
    });
    await assert.rejects(marked.restore(), /marker stuck/);
    assert.ok(fs.existsSync(path.join(root, "marked-hold")), "the copy stays with its marker");
    assert.deepStrictEqual(hookLog, ["restore"]);
    const gone = await holdInstalledCopy([target], vscode.Uri.file(path.join(root, "gone-hold")));
    await fs.promises.rm(path.join(root, "gone-hold", "0"), { recursive: true });
    const before = (await fs.promises.readdir(outer)).sort();
    await assert.rejects(gone.restore(), /held copy is missing/);
    assert.deepStrictEqual((await fs.promises.readdir(outer)).sort(), before);
    await fs.promises.rm(path.join(root, "marked-hold"), { recursive: true });
    await fs.promises.rm(path.join(root, "gone-hold"), { recursive: true });

    // Restoring survives a locked folder and a writer that recreates it.
    const { findUnrestoredHolds, isBeingReplaced } = requireTypeScriptModule(
      path.join(src, "reinstallHold.ts"),
      { vscode, "./uninstallPolicy": policy },
    );
    const contended = await hold();
    await fs.promises.writeFile(path.join(outer, ".skill-meta.json"), "{}");
    const holdModule = requireTypeScriptModule(
      path.join(src, "reinstallHold.ts"),
      { vscode, "./uninstallPolicy": policy },
    );
    const copyKept = await holdModule.holdInstalledCopy(
      [target],
      vscode.Uri.file(path.join(root, "hold-2")),
    );
    assert.equal(holdModule.isBeingReplaced(path.join(outer, "SKILL.md")), true);
    assert.equal(holdModule.isBeingReplaced(`${outer}-other`), false);
    const realDelete = vscode.workspace.fs.delete;
    const realCopy = vscode.workspace.fs.copy;
    let locked = 1;
    let recreated = 1;
    vscode.workspace.fs.delete = async (uri, options) => {
      if (uri.fsPath === outer && locked-- > 0) {
        throw Object.assign(new Error("EBUSY"), { code: "EBUSY" });
      }
      return realDelete(uri, options);
    };
    vscode.workspace.fs.copy = async (from, to, options) => {
      if (to.fsPath === outer && recreated-- > 0) {
        await fs.promises.mkdir(outer, { recursive: true });
        await fs.promises.writeFile(path.join(outer, ".skill-meta.json"), "late write");
      }
      return realCopy(from, to, options);
    };
    await fs.promises.rm(path.join(outer, "inner"), { recursive: true });
    try {
      await copyKept.restore();
    } finally {
      vscode.workspace.fs.delete = realDelete;
      vscode.workspace.fs.copy = realCopy;
    }
    assert.equal(holdModule.isBeingReplaced(outer), false);
    assert.equal(
      await fs.promises.readFile(path.join(outer, ".skill-meta.json"), "utf8"),
      "{}",
    );
    assert.equal(fs.existsSync(path.join(root, "hold-2")), false);
    await contended.discard();

    // Copies that were never put back are reported; finished ones are removed.
    const holds = path.join(root, "holds");
    const abandoned = path.join(root, "abandoned");
    await fs.promises.mkdir(abandoned);
    await fs.promises.writeFile(path.join(abandoned, "SKILL.md"), "# x\n");
    const intact = path.join(root, "intact");
    await fs.promises.mkdir(intact);
    await fs.promises.writeFile(path.join(intact, "SKILL.md"), "# y\n");
    const lost = await holdModule.holdInstalledCopy(
      [vscode.Uri.file(abandoned)],
      vscode.Uri.file(path.join(holds, "lost")),
    );
    await holdModule.holdInstalledCopy(
      [vscode.Uri.file(intact)],
      vscode.Uri.file(path.join(holds, "done")),
    );
    await fs.promises.rm(abandoned, { recursive: true });
    assert.deepEqual(await findUnrestoredHolds(vscode.Uri.file(holds)), [], "recent holds are left alone");
    const later = Date.now() + 60 * 60 * 1000;
    // A hold that was never confirmed is reported, never deleted, even when the
    // target looks present.
    const reported = await findUnrestoredHolds(vscode.Uri.file(holds), later);
    assert.deepEqual(
      reported.sort((a, b) => a.location.localeCompare(b.location)),
      [
        { location: path.join(holds, "done"), targets: [intact] },
        { location: lost.location, targets: [abandoned] },
      ],
    );
    assert.deepEqual((await fs.promises.readdir(holds)).sort(), ["done", "lost"]);
    // A finished hold that could not be deleted carries a marker and goes now.
    await fs.promises.writeFile(path.join(holds, "done", "done"), "");
    assert.equal((await findUnrestoredHolds(vscode.Uri.file(holds), later)).length, 1);
    assert.deepEqual(await fs.promises.readdir(holds), ["lost"]);
    assert.equal(isBeingReplaced(abandoned), false);
  } finally {
    await fs.promises.rm(root, { recursive: true, force: true });
  }
  assert.match(
    getUninstallPrompt(
      [{ name: "a", safety: "unverified", nested: ["inner"] }],
      true,
      true,
    ).detail,
    /一緒にアンインストールされる内側のスキル: a\/inner/,
  );

  // Both installed views offer multi-select and the bulk uninstall menu.
  const manifest = JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"),
  );
  const titles = manifest.contributes.menus["view/title"];
  assert.ok(
    titles.some(
      (entry) =>
        entry.command === "resourceNinja.uninstallMultipleUserResources" &&
        entry.when === "view == resourceNinja.userResourcesView",
    ),
  );
  assert.deepEqual(
    manifest.contributes.configuration.properties[
      "resourceNinja.uninstallConfirmation"
    ].enum,
    ["auto", "always", "never"],
  );
  const extension = fs.readFileSync(path.join(src, "extension.ts"), "utf8");
  assert.match(extension, /entry\.candidate\s*\.remove\(!trashAvailable\)/);
  // A custom "When to Use" lives only in the sidecar, so reinstalling would lose it.
  assert.match(extension, /unsaved \|\| meta\.customWhenToUse\s*\?\s*"edited"/);
  // The toast must not reinstall over a copy that appeared after the uninstall,
  // while Retry still overwrites what its own failed attempt left behind.
  assert.match(extension, /present !== leftovers\.get\(plan\)/);
  assert.match(extension, /leftovers\.set\(plan, left\)/);
  assert.match(extension, /failedNames\.includes\(plan\.candidate\.name\)\),\s*leftovers,/);
  console.log("PASS uninstall confirmation and local edit detection");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
