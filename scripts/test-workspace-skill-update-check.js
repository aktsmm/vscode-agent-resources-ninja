#!/usr/bin/env node
/* global require, __dirname, process, console */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

const repo = path.resolve(__dirname, "..");
const originalLoad = Module._load;
Module._load = function (name, parent, isMain) {
  if (name === "vscode") {
    return { Uri: { file: (fsPath) => ({ fsPath, scheme: "file" }) } };
  }
  if (name === "./githubFetch") {
    return { fetchGitHubWithOptionalAuthRetry: async () => { throw new Error("network"); } };
  }
  return originalLoad.call(this, name, parent, isMain);
};
require.extensions[".ts"] = (module_, filename) => {
  module_._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: filename,
  }).outputText, filename);
};
const { findChangedWorkspaceSkills, isDocumentInsideDirectory, describeWorkspaceUpdateCheck } = require(path.join(repo, "src", "workspaceSkillUpdateCheck.ts"));
const { RevisionPathMissingError } = require(path.join(repo, "src", "resourceRevision.ts"));
const { GitHubResponseError } = require(path.join(repo, "src", "githubResponse.ts"));
Module._load = originalLoad;

const sha = (character) => character.repeat(40);
const revision = (name, content) => ({
  owner: "octo", repo: "demo", ref: "main", remotePath: `skills/${name}`,
  commitSha: sha("a"), contentSha: sha(content), kind: "tree",
});
const skill = (name, content, extra = {}) => ({
  name, source: "octo/demo", remotePath: `skills/${name}`,
  sourceRevision: revision(name, content),
  skillFilePath: path.join("C:", "ws", ".github", "skills", name, "SKILL.md"),
  ...extra,
});
const workspace = { fsPath: path.join("C:", "ws"), scheme: "file" };
const current = { same: "1", changed: "2", gone: "3", broken: "4", limited: "5", foreign: "6" };

function dependencies(metas, overrides = {}) {
  const requests = [];
  return {
    requests,
    deps: {
      scan: async () => ({ metas, complete: true, errors: [], errorCount: 0 }),
      resolve: async (target) => {
        requests.push(target.remotePath);
        const name = target.remotePath.split("/")[1];
        if (name === "gone") { throw new RevisionPathMissingError(); }
        if (name === "broken") { throw new Error("secret detail"); }
        if (name === "limited") { throw new GitHubResponseError("rate-limit", 429, "limit"); }
        return {
          ...revision(name, current[name]),
          ref: name === "foreign" ? "other" : "main",
          commitSha: sha("b"),
        };
      },
      isRateLimit: (error) => error instanceof GitHubResponseError,
      isCancelled: () => false,
      log: () => undefined,
      ...overrides,
    },
  };
}

async function main() {
  {
    const metas = [
      skill("same", "1"),
      skill("changed", "9"),
      skill("gone", "3"),
      skill("local", "1", { source: "local" }),
      skill("legacy", "1", { sourceRevision: undefined }),
      skill("disabled", "1", { reinstallDisabled: true }),
      skill("mismatch", "1", { remotePath: "skills/elsewhere" }),
      skill("foreign", "6"),
    ];
    const { deps, requests } = dependencies(metas);
    const summary = await findChangedWorkspaceSkills([workspace], deps);
    assert.deepEqual(summary.targets.map((item) => item.label), ["changed"]);
    assert.equal(path.basename(summary.targets[0].target.fsPath), "changed");
    assert.equal(summary.upToDate, 1);
    assert.equal(summary.complete, true);
    assert.equal(summary.rateLimited, false);
    assert.deepEqual(requests.sort(), ["skills/changed", "skills/foreign", "skills/gone", "skills/same"]);
  }
  {
    let legacyCalls = 0;
    const { deps } = dependencies([
      skill("legacy", "1", { sourceRevision: undefined }),
    ], {
      resolveMissingBaseline: async (meta) => {
        legacyCalls++;
        return revision("legacy", meta.name === "legacy" ? "2" : "3");
      },
    });
    const passive = await findChangedWorkspaceSkills([workspace], deps);
    assert.equal(passive.targets.length, 0);
    assert.equal(passive.unverified, 1);
    assert.equal(legacyCalls, 0);

    const manual = await findChangedWorkspaceSkills([workspace], deps, true);
    assert.equal(manual.targets.length, 1);
    assert.equal(manual.targets[0].sourceId, "octo/demo");
    assert.equal(manual.targets[0].initialRevision.contentSha, sha("2"));
    assert.equal(legacyCalls, 1);
  }
  {
    const { deps } = dependencies([skill("broken", "1"), skill("changed", "9")]);
    const summary = await findChangedWorkspaceSkills([workspace], deps);
    assert.equal(summary.complete, false);
    assert.deepEqual(summary.targets.map((item) => item.label), ["changed"]);
  }
  {
    const { deps, requests } = dependencies([
      skill("limited", "1"), skill("changed", "9"),
    ]);
    const summary = await findChangedWorkspaceSkills([workspace], deps);
    assert.equal(summary.rateLimited, true);
    assert.equal(summary.complete, false);
    assert.deepEqual(requests, ["skills/limited"]);
    assert.deepEqual(summary.targets, []);
  }
  {
    // Multi-folder workspaces: each skill keeps its own folder, and a failure in one
    // folder does not drop the other folder's results.
    const second = { fsPath: path.join("D:", "other"), scheme: "file" };
    const metasByRoot = new Map([
      [workspace.fsPath, [skill("changed", "9")]],
      [second.fsPath, [skill("changed", "9", {
        skillFilePath: path.join("D:", "other", ".github", "skills", "changed", "SKILL.md"),
      }), skill("broken", "1", {
        skillFilePath: path.join("D:", "other", ".github", "skills", "broken", "SKILL.md"),
      })]],
    ]);
    const { deps } = dependencies([], {
      scan: async (folder) => ({
        metas: metasByRoot.get(folder.fsPath), complete: true, errors: [], errorCount: 0,
      }),
    });
    const summary = await findChangedWorkspaceSkills([workspace, second], deps);
    assert.deepEqual(
      summary.targets.map((item) => [item.workspace.fsPath, path.dirname(item.target.fsPath)]),
      [
        [workspace.fsPath, path.join("C:", "ws", ".github", "skills")],
        [second.fsPath, path.join("D:", "other", ".github", "skills")],
      ],
    );
    assert.equal(summary.complete, false);
  }
  {
    const { deps } = dependencies([skill("same", "1")], {
      scan: async () => ({ metas: [skill("same", "1")], complete: false, errors: ["scan-failed"], errorCount: 1 }),
    });
    assert.equal((await findChangedWorkspaceSkills([workspace], deps)).complete, false);
  }
  {
    let cancelled = false;
    const { deps, requests } = dependencies([skill("same", "1"), skill("changed", "9")], {
      isCancelled: () => cancelled,
      resolve: async (target) => {
        cancelled = true;
        return { ...revision("same", "1"), commitSha: sha("b"), remotePath: target.remotePath };
      },
    });
    const summary = await findChangedWorkspaceSkills([workspace], deps);
    assert.equal(summary.complete, false);
    assert.equal(requests.length, 0);
  }
  {
    // Local-only skills are not "unverified"; real unverified ones stay counted separately.
    const { deps } = dependencies([
      skill("same", "1"),
      skill("local", "1", { source: "local", remotePath: undefined, sourceRevision: undefined }),
      skill("nometa", "1", { source: "local", remotePath: undefined, sourceRevision: undefined }),
      skill("conflict", "1", { source: "local" }),
      skill("disabled", "1", { reinstallDisabled: true }),
      skill("legacy", "1", { sourceRevision: undefined }),
      skill("gone", "3"),
    ]);
    const summary = await findChangedWorkspaceSkills([workspace], deps);
    assert.equal(summary.localOnly, 2);
    assert.equal(summary.unverified, 4);
    assert.equal(summary.upToDate, 1);
    assert.equal(summary.complete, true);
  }
  {
    // A depth-limit-only scan is structural: it neither lowers `complete` nor hides the fact.
    const only = { metas: [skill("same", "1")], complete: false, errors: ["depth-limit", "depth-limit"], errorCount: 2 };
    const limited = await findChangedWorkspaceSkills([workspace], dependencies([], { scan: async () => only }).deps);
    assert.equal(limited.scanLimited, true);
    assert.equal(limited.complete, true);
    for (const scan of [
      { ...only, errors: ["depth-limit", "skill-read"] },
      { ...only, errors: ["depth-limit"], errorCount: 40 },
      { ...only, errors: ["scan-failed"], errorCount: 1 },
    ]) {
      const mixed = await findChangedWorkspaceSkills([workspace], dependencies([], { scan: async () => scan }).deps);
      assert.equal(mixed.scanLimited, false);
      assert.equal(mixed.complete, false);
    }
    const ja = describeWorkspaceUpdateCheck(limited, true);
    assert.ok(ja.scanLimited);
    assert.equal(ja.unverifiedWarning, undefined);
  }
  {
    // A depth-only scan stays recognizable when the listed codes are capped.
    const capped = { metas: [skill("same", "1")], complete: false, errors: Array(32).fill("depth-limit"), errorCount: 40, depthLimitCount: 40 };
    const many = await findChangedWorkspaceSkills([workspace], dependencies([], { scan: async () => capped }).deps);
    assert.equal(many.scanLimited, true);
    assert.equal(many.complete, true);
    const hidden = await findChangedWorkspaceSkills([workspace], dependencies([], {
      scan: async () => ({ ...capped, depthLimitCount: 39 }),
    }).deps);
    assert.equal(hidden.scanLimited, false);
    assert.equal(hidden.complete, false);
    // A skill that once recorded a baseline is not local-only, even with its source/path gone.
    const lost = await findChangedWorkspaceSkills([workspace], dependencies([
      skill("lost", "1", { source: "local", remotePath: undefined }),
    ]).deps);
    assert.equal(lost.localOnly, 0);
    assert.equal(lost.unverified, 1);
  }
  {
    // A changed skill in a synchronized folder is reported apart and never offered for update.
    const blockedPath = path.join("C:", "ws", ".github", "skills", "synced");
    const { deps } = dependencies([skill("changed", "9"), skill("synced", "9"), skill("same", "1")], {
      isBlockedLocation: (_workspace, target) => target === path.resolve(blockedPath),
    });
    const summary = await findChangedWorkspaceSkills([workspace], {
      ...deps,
      resolve: async (target) => {
        const name = target.remotePath.split("/")[1];
        return { ...revision(name, name === "same" ? "1" : "2"), commitSha: sha("b") };
      },
    });
    assert.deepEqual(summary.targets.map((item) => item.label), ["changed"]);
    assert.deepEqual(summary.blockedByLocation.map((item) => item.label), ["synced"]);
    assert.equal(summary.upToDate, 1);
    const notices = describeWorkspaceUpdateCheck(summary, true);
    assert.match(notices.blocked, /synced/);
    assert.match(notices.detail, /同期フォルダ/);
    assert.equal(notices.unverifiedWarning, undefined);
    assert.match(describeWorkspaceUpdateCheck(summary, false).blocked, /synchronized folder/);
    const many = { ...summary, blockedByLocation: ["a", "b", "c", "d", "e"].map((label) => ({ label })) };
    assert.match(describeWorkspaceUpdateCheck(many, true).blocked, /a, b, c ほか 2 件/);
  }
  {
    const { deps } = dependencies([skill("broken", "1")]);
    const failed = describeWorkspaceUpdateCheck(await findChangedWorkspaceSkills([workspace], deps), true);
    assert.ok(failed.unverifiedWarning);
  }
  {
    const dir = path.join("C:", "ws", ".github", "skills", "sample");
    assert.equal(isDocumentInsideDirectory(dir, path.join(dir, "SKILL.md")), true);
    assert.equal(isDocumentInsideDirectory(dir, path.join(dir, "..notes.md")), true);
    assert.equal(isDocumentInsideDirectory(dir, path.join(dir, "sub", "a.md")), true);
    assert.equal(isDocumentInsideDirectory(dir, dir), true);
    assert.equal(isDocumentInsideDirectory(dir, path.join(dir, "..", "other", "SKILL.md")), false);
    assert.equal(isDocumentInsideDirectory(dir, `${dir}-2${path.sep}SKILL.md`), false);
    assert.equal(isDocumentInsideDirectory(dir, path.join(dir, "..")), false);
  }
  {
    // An editor buffer opened through a junction is still the same file.
    const { isOpenDocumentWithin } = require(path.join(repo, "src", "pathSafety.ts"));
    const root = fs.mkdtempSync(path.join(require("os").tmpdir(), "rn-dirty-"));
    try {
      const real = path.join(root, "real");
      fs.mkdirSync(real);
      fs.writeFileSync(path.join(real, "SKILL.md"), "a");
      const alias = path.join(root, "alias");
      fs.symlinkSync(real, alias, "junction");
      assert.equal(isOpenDocumentWithin(real, path.join(alias, "SKILL.md")), true);
      assert.equal(isOpenDocumentWithin(path.join(alias, "SKILL.md"), path.join(real, "SKILL.md")), true);
      assert.equal(isOpenDocumentWithin(real, path.join(root, "other.md")), false);
    } finally {
      fs.rmSync(path.join(root, "alias"), { force: true, recursive: false });
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
  console.log("PASS workspace skill update check");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
