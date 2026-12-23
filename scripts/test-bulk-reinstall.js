#!/usr/bin/env node

// 一括再インストールの進め方（src/bulkReinstall.ts）を実体で確かめる。

const assert = require("assert");
const fs = require("fs");
const Module = require("module");
const path = require("path");
const ts = require("typescript");

function requireTypeScriptModule(filePath) {
  const transpiled = ts.transpileModule(fs.readFileSync(filePath, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
    fileName: filePath,
  });
  const loadedModule = new Module(filePath, module);
  loadedModule.filename = filePath;
  loadedModule.paths = Module._nodeModulePaths(path.dirname(filePath));
  loadedModule._compile(transpiled.outputText, filePath);
  return loadedModule.exports;
}

const { createBulkGate, isUnverifiableNow, planBulkReinstall, runBulkItems } =
  requireTypeScriptModule(
    path.join(__dirname, "..", "src", "bulkReinstall.ts"),
  );

// A realistic installation: 54 skills.
const skills = Array.from({ length: 54 }, (_, index) => `skill-${index + 1}`);

function planSteps(overrides = {}) {
  const calls = { reassigned: 0, edited: [] };
  return {
    calls,
    steps: {
      isCancelled: () => false,
      refreshMissing: async () => {},
      findReassigned: async () => undefined,
      confirmReassigned: async () => {
        calls.reassigned++;
        return false;
      },
      checkEdits: async () => ({ state: "clean" }),
      confirmEdited: async (entries) => {
        calls.edited.push(entries.map((entry) => `${entry.item}:${entry.state}`));
        return "skip";
      },
      ...overrides,
    },
  };
}

function runSteps(overrides = {}) {
  return {
    isCancelled: () => false,
    isQuotaLow: () => false,
    report: () => {},
    runOne: async (item) => ({ item, ok: true }),
    unstarted: (item, kind) => ({ item, kind }),
    isRateLimited: () => false,
    ...overrides,
  };
}

async function main() {
  // Only one bulk operation runs; the second is refused, not queued.
  let busy = 0;
  const gate = createBulkGate(() => busy++);
  let finish;
  const first = gate(() => new Promise((resolve) => (finish = resolve)));
  assert.equal(await gate(async () => "second"), undefined);
  assert.equal(busy, 1);
  finish("first");
  assert.equal(await first, "first");
  assert.equal(await gate(async () => "after"), "after");
  await assert.rejects(gate(async () => Promise.reject(new Error("boom"))));
  assert.equal(await gate(async () => "released after a failure"), "released after a failure");

  // Edited and unverified items are asked about once, before anything changes.
  const mixed = planSteps({
    findReassigned: async (item) => (item === "skill-2" ? "skill-2b" : undefined),
    checkEdits: async (item) => ({
      state:
        item === "skill-3" ? "edited" : item === "skill-4" ? "unverified" : "clean",
    }),
  });
  const plan = await planBulkReinstall(skills, mixed.steps);
  assert.equal(plan.status, "ready");
  assert.deepEqual(plan.held, ["skill-2"]);
  assert.deepEqual(plan.skipped, ["skill-3", "skill-4"]);
  assert.equal(plan.targets.length, 51);
  assert.deepEqual(mixed.calls.edited, [["skill-3:edited", "skill-4:unverified"]]);

  const overwrite = await planBulkReinstall(
    skills,
    planSteps({
      checkEdits: async () => ({ state: "edited" }),
      confirmEdited: async () => "overwrite",
    }).steps,
  );
  assert.equal(overwrite.targets.length, 54);
  const declined = await planBulkReinstall(
    skills,
    planSteps({
      checkEdits: async () => ({ state: "edited" }),
      confirmEdited: async () => undefined,
    }).steps,
  );
  assert.equal(declined.status, "cancelled");

  // Offline or rate limited: stop with the cause instead of asking to overwrite.
  let checked = 0;
  const offline = planSteps({
    checkEdits: async () => {
      checked++;
      return checked < 3
        ? { state: "clean" }
        : { state: "unverified", error: new Error("fetch failed") };
    },
  });
  const aborted = await planBulkReinstall(skills, offline.steps);
  assert.equal(aborted.status, "unverifiable");
  assert.equal(aborted.item, "skill-3");
  assert.equal(checked, 3, "stops at the first failure");
  assert.deepEqual(offline.calls.edited, [], "never asks to overwrite");
  assert.equal(isUnverifiableNow({ kind: "rate-limit", status: 403 }), true);
  // A commit or path that is gone for good is only "not verified".
  assert.equal(isUnverifiableNow({ status: 404 }), false);
  assert.equal(isUnverifiableNow({ name: "RevisionPathMissingError" }), false);

  let cancelled = false;
  const stopped = await planBulkReinstall(
    skills,
    planSteps({
      isCancelled: () => cancelled,
      checkEdits: async () => {
        cancelled = true;
        return { state: "clean" };
      },
    }).steps,
  );
  assert.equal(stopped.status, "cancelled");

  // Cancel and rate limit leave the rest unstarted and counted.
  let processed = 0;
  const afterCancel = await runBulkItems(
    skills,
    runSteps({
      isCancelled: () => processed >= 2,
      runOne: async (item) => {
        processed++;
        return { item };
      },
    }),
  );
  assert.equal(afterCancel.completed, 2);
  assert.equal(afterCancel.cancelled, true);
  assert.equal(afterCancel.records.length, 54);
  assert.equal(afterCancel.records[53].kind, "cancelled");

  const limited = await runBulkItems(
    skills,
    runSteps({ isRateLimited: (record) => record.item === "skill-1" }),
  );
  assert.equal(limited.completed, 1);
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.records.length, 54);

  const localOnly = await runBulkItems(
    skills,
    runSteps({ runOne: async (item) => (item === "skill-1" ? undefined : { item }) }),
  );
  assert.equal(localOnly.completed, 54);
  assert.equal(localOnly.records.length, 53);

  console.log("bulk reinstall tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
