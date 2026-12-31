// Skill folder lock and recovery contract v1 (section 7 vectors), plus interop with the
// Agent Skills Ninja module when its checkout sits next to this one.
const assert = require("assert");
const { execFileSync, spawn } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const Module = require("module");
const os = require("os");
const path = require("path");
const ts = require("typescript");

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

const srcDir = path.join(__dirname, "..", "src");
const skillRepo = path.join(__dirname, "..", "..", "Ag-Ext-Agent-Skill-NINJA");

function loadModules(sharedRoot) {
  const sharedManifest = {
    ...requireTypeScriptModule(path.join(srcDir, "sharedManifest.ts"), { vscode: {} }),
    getAgentNinjaSharedDirectoryPath: () => sharedRoot,
  };
  const pathSafety = requireTypeScriptModule(path.join(srcDir, "pathSafety.ts"));
  const lock = requireTypeScriptModule(path.join(srcDir, "sharedStoreLock.ts"), {
    "./sharedManifest": sharedManifest,
    "./logger": { logger: { warn: () => {}, info: () => {}, error: () => {} } },
  });
  const skillFolderLock = requireTypeScriptModule(path.join(srcDir, "skillFolderLock.ts"), {
    "./i18n": {
      messages: {
        skillWriteBusy: () => "busy",
        sharedRecoveryPending: (extension, backup) => `pending ${extension} ${backup}`,
      },
    },
    "./pathSafety": pathSafety,
    "./sharedManifest": sharedManifest,
    "./sharedStoreLock": lock,
  });
  return { lock, skillFolderLock };
}

async function expectRejects(promise, name) {
  await assert.rejects(promise, (error) => error.name === name);
}

async function main() {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "rn-skill-lock-")));
  const shared = path.join(root, "shared");
  const skills = path.join(root, "skills");
  for (const name of ["a", "ab"]) {
    fs.mkdirSync(path.join(skills, name), { recursive: true });
  }
  const { skillFolderLock } = loadModules(shared);
  const {
    withSkillFolderLock,
    skillFolderKey,
    writeSharedRecoveryMarker,
    removeSharedRecoveryMarker,
    SKILL_LOCKS_DIRECTORY,
    SKILL_RECOVERY_DIRECTORY,
  } = skillFolderLock;
  const locks = path.join(shared, SKILL_LOCKS_DIRECTORY);
  const a = path.join(skills, "a");

  try {
    // Key derivation
    const { key, canonical } = await skillFolderKey(a);
    const expected = process.platform === "win32" ? a.toLowerCase() : a;
    assert.strictEqual(canonical, expected);
    assert.strictEqual(key, crypto.createHash("sha256").update(expected, "utf8").digest("hex"));

    // A lock on a/ makes a/sub and skills/ busy, not ab; payload carries targetPath.
    await withSkillFolderLock(a, async () => {
      const payload = JSON.parse(fs.readFileSync(path.join(locks, `${key}.lock`), "utf8"));
      assert.strictEqual(payload.targetPath, canonical);
      assert.strictEqual(payload.extensionId, "yamapan.agent-resources-ninja");
      // Re-entrant within one operation: an install inside a held reinstall.
      await withSkillFolderLock(path.join(a, "sub"), async () => {});
    });
    assert.deepStrictEqual(fs.readdirSync(locks).filter((name) => name.endsWith(".lock")), []);

    const foreign = {
      pid: process.pid,
      acquiredAt: new Date().toISOString(),
      extensionId: "yamapan.agent-skill-ninja",
      generation: "foreign",
      targetPath: canonical,
      extra: true,
    };
    fs.writeFileSync(path.join(locks, `${key}.lock`), JSON.stringify(foreign));
    await expectRejects(withSkillFolderLock(path.join(a, "sub"), async () => {}), "SkillFolderBusyError");
    await expectRejects(withSkillFolderLock(skills, async () => {}), "SkillFolderBusyError");
    await withSkillFolderLock(path.join(skills, "ab"), async () => {});
    assert.ok(fs.existsSync(path.join(locks, `${key}.lock`)), "a foreign live lock stays");

    // A stale lock of a dead process is reclaimed.
    fs.writeFileSync(
      path.join(locks, `${key}.lock`),
      JSON.stringify({ ...foreign, pid: 999999, acquiredAt: new Date(Date.now() - 70_000).toISOString() }),
    );
    await withSkillFolderLock(a, async () => {});

    // Markers from either side block; dead-and-nothing-retained markers heal.
    const markers = path.join(shared, SKILL_RECOVERY_DIRECTORY);
    const backup = path.join(root, "backup");
    fs.mkdirSync(backup);
    await writeSharedRecoveryMarker(a, backup);
    await expectRejects(withSkillFolderLock(skills, async () => {}), "SkillRecoveryPendingError");
    await removeSharedRecoveryMarker(a, path.join(root, "other-backup"));
    await expectRejects(withSkillFolderLock(a, async () => {}), "SkillRecoveryPendingError");
    await removeSharedRecoveryMarker(a, backup);
    await withSkillFolderLock(a, async () => {});
    fs.mkdirSync(markers, { recursive: true });
    fs.writeFileSync(path.join(markers, `${key}.json`), "{broken");
    await assert.rejects(removeSharedRecoveryMarker(a, backup), /Unreadable/);
    fs.rmSync(path.join(markers, `${key}.json`));
    const sibling = {
      version: 1, id: "x", extensionId: "yamapan.agent-skill-ninja", pid: 999999,
      startedAt: new Date().toISOString(), targetPath: canonical, backupPath: backup,
    };
    fs.writeFileSync(path.join(markers, `${key}.json`), JSON.stringify(sibling));
    await assert.rejects(withSkillFolderLock(a, async () => {}), /yamapan\.agent-skill-ninja/);
    await removeSharedRecoveryMarker(a, backup);
    assert.ok(fs.existsSync(path.join(markers, `${key}.json`)), "only our own marker is removed");
    fs.rmSync(backup, { recursive: true });
    await withSkillFolderLock(a, async () => {});
    assert.ok(!fs.existsSync(path.join(markers, `${key}.json`)), "nothing left to recover heals");

    // Releasing a record whose copy is gone clears our own marker, even while this process
    // lives; a sibling's marker or a retained copy still blocks.
    await writeSharedRecoveryMarker(a, backup);
    fs.mkdirSync(backup);
    await expectRejects(
      withSkillFolderLock(a, async () => {}, backup),
      "SkillRecoveryPendingError",
    );
    fs.rmSync(backup, { recursive: true });
    await expectRejects(withSkillFolderLock(a, async () => {}), "SkillRecoveryPendingError");
    await withSkillFolderLock(a, async () => {}, backup);
    assert.ok(!fs.existsSync(path.join(markers, `${key}.json`)));
    fs.writeFileSync(path.join(markers, `${key}.json`), JSON.stringify({ ...sibling, pid: process.pid }));
    await assert.rejects(withSkillFolderLock(a, async () => {}, backup), /yamapan\.agent-skill-ninja/);
    fs.rmSync(path.join(markers, `${key}.json`));

    // Restoring our own interrupted swap passes only our marker for that copy, once
    // its writer is gone.
    fs.mkdirSync(backup);
    const own = { ...sibling, extensionId: "yamapan.agent-resources-ninja" };
    const restore = () => withSkillFolderLock(a, async () => {}, undefined, backup);
    fs.writeFileSync(path.join(markers, `${key}.json`), JSON.stringify(own));
    await expectRejects(withSkillFolderLock(a, async () => {}), "SkillRecoveryPendingError");
    await restore();
    assert.ok(fs.existsSync(path.join(markers, `${key}.json`)), "the caller removes it after restoring");
    for (const blocked of [
      { ...own, pid: process.pid },
      { ...own, backupPath: `${backup}-other` },
      sibling,
    ]) {
      fs.mkdirSync(blocked.backupPath, { recursive: true });
      fs.writeFileSync(path.join(markers, `${key}.json`), JSON.stringify(blocked));
      await expectRejects(restore(), "SkillRecoveryPendingError");
    }
    fs.rmSync(path.join(markers, `${key}.json`));
    fs.rmSync(backup, { recursive: true });

    // Another process holding the lock makes us busy.
    const holder = spawn(process.execPath, [__filename, "hold", shared, a], { stdio: ["ignore", "pipe", "inherit"] });
    await new Promise((resolve, reject) => {
      holder.stdout.once("data", resolve);
      holder.once("exit", () => reject(new Error("holder exited early")));
    });
    await expectRejects(withSkillFolderLock(a, async () => {}), "SkillFolderBusyError");
    await new Promise((resolve) => holder.once("exit", resolve));
    await withSkillFolderLock(a, async () => {});

    await checkApprovedRemoval(a);
    checkSiblingInterop(shared, a, key);
    console.log("RESULT=PASS");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/** A delete runs only when the lease holds, the content is as approved and nothing is unsaved. */
async function checkApprovedRemoval(target) {
  const pathSafety = requireTypeScriptModule(path.join(srcDir, "pathSafety.ts"));
  let removed = 0;
  const remove = async () => { removed++; };
  for (const approval of [
    { verify: async () => { throw new Error("changed"); }, finalCheck: () => {} },
    { verify: async () => {}, finalCheck: () => { throw new Error("unsaved"); } },
  ]) {
    const release = pathSafety.approveRemoval(target, approval);
    await assert.rejects(pathSafety.removeUnderSkillFolderLock(target, remove));
    release();
  }
  await pathSafety.removeUnderSkillFolderLock(target, remove);
  assert.strictEqual(removed, 1);
}

/** The sibling's compiled lock module must see ours, and we must see its lock and marker. */
function checkSiblingInterop(shared, target, key) {
  const siblingModule = path.join(skillRepo, "src", "skillFolderLock.ts");
  if (!fs.existsSync(siblingModule)) {
    console.log("SKIP sibling interop: the Agent Skills Ninja checkout is not next to this repository");
    return;
  }
  const output = execFileSync(
    process.execPath,
    [__filename, "interop", shared, target, key],
    { encoding: "utf8" },
  );
  assert.match(output, /interop ok/);
}

async function interop(shared, target, key) {
  const src = path.join(skillRepo, "src");
  const sharedManifest = {
    ...requireTypeScriptModule(path.join(src, "shared-manifest.ts"), { vscode: {} }),
    getAgentNinjaSharedDirectoryPath: () => shared,
  };
  const siblingPathSafety = requireTypeScriptModule(path.join(src, "pathSafety.ts"));
  const siblingLock = requireTypeScriptModule(path.join(src, "shared-store-lock.ts"), {
    "./shared-manifest": sharedManifest,
    "./logger": { logger: { warn: () => {}, info: () => {}, error: () => {} } },
  });
  const sibling = requireTypeScriptModule(path.join(src, "skillFolderLock.ts"), {
    "./i18n": {
      messages: {
        skillWriteBusy: () => "busy",
        skillRecoveryPending: (extension, backup) => `pending ${extension} ${backup}`,
      },
    },
    "./pathSafety": siblingPathSafety,
    "./shared-manifest": sharedManifest,
    "./shared-store-lock": siblingLock,
    "./skillUpdateRecovery": requireTypeScriptModule(path.join(src, "skillUpdateRecovery.ts"), {
      "./pathSafety": siblingPathSafety,
      vscode: {},
    }),
  });
  const ours = loadModules(shared).skillFolderLock;

  assert.strictEqual((await sibling.skillFolderKey(target)).key, key);
  await ours.withSkillFolderLock(target, async () => {
    await assert.rejects(
      sibling.withSkillFolderLock(path.join(target, "sub"), async () => {}),
      (error) => error.name === "SkillFolderBusyError",
    );
  });
  await sibling.withSkillFolderLock(target, async () => {
    await assert.rejects(
      ours.withSkillFolderLock(target, async () => {}),
      (error) => error.name === "SkillFolderBusyError",
    );
  });
  const backup = path.join(shared, "sibling-backup");
  fs.mkdirSync(backup, { recursive: true });
  await sibling.writeSharedRecoveryMarker(target, backup);
  await assert.rejects(
    ours.withSkillFolderLock(target, async () => {}),
    /yamapan\.agent-skill-ninja/,
  );
  await sibling.removeSharedRecoveryMarker(target);
  await ours.writeSharedRecoveryMarker(target, backup);
  await assert.rejects(
    sibling.withSkillFolderLock(target, async () => {}),
    /yamapan\.agent-resources-ninja/,
  );
  await ours.removeSharedRecoveryMarker(target, backup);
  console.log("interop ok");
}

async function hold(shared, target) {
  const { skillFolderLock } = loadModules(shared);
  await skillFolderLock.withSkillFolderLock(target, async () => {
    process.stdout.write("held\n");
    await new Promise((resolve) => setTimeout(resolve, 5000));
  });
}

const [mode, ...rest] = process.argv.slice(2);
(mode === "hold" ? hold(...rest) : mode === "interop" ? interop(...rest) : main()).catch((error) => {
  console.error(error);
  process.exit(1);
});
