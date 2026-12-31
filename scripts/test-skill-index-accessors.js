#!/usr/bin/env node

const assert = require("assert");
const fs = require("fs");
const Module = require("module");
const os = require("os");
const path = require("path");
const ts = require("typescript");

const repoRoot = path.resolve(__dirname, "..");

function requireTypeScriptModule(filePath, stubs = {}) {
  const source = fs.readFileSync(filePath, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: filePath,
  });

  const loadedModule = new Module(filePath, module);
  loadedModule.filename = filePath;
  loadedModule.paths = Module._nodeModulePaths(path.dirname(filePath));

  const originalLoad = Module._load;
  Module._load = function patchedLoad(request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(stubs, request)) {
      return stubs[request];
    }
    if (request === "./githubResponse") {
      return requireTypeScriptModule(path.join(path.dirname(filePath), "githubResponse.ts"));
    }
    return originalLoad(request, parent, isMain);
  };

  try {
    loadedModule._compile(transpiled.outputText, filePath);
  } finally {
    Module._load = originalLoad;
  }

  return loadedModule.exports;
}

async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

function makeUri(fsPath) {
  return {
    fsPath,
    toString() {
      return fsPath;
    },
  };
}

function makeVscodeStub() {
  return {
    workspace: {
      fs: {
        readFile: async (uri) => fs.promises.readFile(uri.fsPath),
        writeFile: async (uri, content) =>
          fs.promises.writeFile(uri.fsPath, content),
        createDirectory: async (uri) =>
          fs.promises.mkdir(uri.fsPath, { recursive: true }),
      },
    },
    Uri: {
      joinPath: (base, ...segments) =>
        makeUri(path.join(base.fsPath, ...segments)),
    },
  };
}

const skillIndex = requireTypeScriptModule(
  path.join(repoRoot, "src", "skillIndex.ts"),
  {
    vscode: {
      workspace: {
        fs: {},
      },
      Uri: {
        joinPath: (...parts) => ({ parts }),
      },
    },
    "./gitHubRefSafety": requireTypeScriptModule(
      path.join(repoRoot, "src", "gitHubRefSafety.ts"),
    ),
    "./githubFetch": {
      createGitHubHeaders: () => ({}),
      fetchGitHubWithOptionalAuthRetry: async () => ({ ok: false }),
    },
    "./logger": {
      logger: {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
      },
    },
    "./retiredSources": requireTypeScriptModule(
      path.join(__dirname, "..", "src", "retiredSources.ts"),
    ),
    "./sharedResourceIndexStore": {
      loadSharedStoresIntoSkillIndex: async (_context, index) => index,
      syncSharedStoresFromSkillIndex: async () => undefined,
    },
  },
);

async function main() {
  await test("read-only index loading never writes and rejects corrupt local data", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "resource-index-readonly-"));
    const extensionRoot = path.join(root, "extension");
    const globalRoot = path.join(root, "global");
    fs.mkdirSync(path.join(extensionRoot, "resources"), { recursive: true });
    const bundled = { version: "1", lastUpdated: "2026-01-01", sources: [], skills: [], categories: [] };
    fs.writeFileSync(path.join(extensionRoot, "resources", "skill-index.json"), JSON.stringify(bundled));
    const vscode = makeVscodeStub();
    vscode.workspace.fs.writeFile = async () => { throw new Error("unexpected write"); };
    vscode.workspace.fs.createDirectory = async () => { throw new Error("unexpected mkdir"); };
    const moduleWithFs = requireTypeScriptModule(path.join(repoRoot, "src", "skillIndex.ts"), {
      vscode,
      "./gitHubRefSafety": requireTypeScriptModule(path.join(repoRoot, "src", "gitHubRefSafety.ts")),
      "./githubFetch": { createGitHubHeaders: () => ({}), fetchGitHubWithOptionalAuthRetry: async () => ({ ok: false }) },
      "./logger": { logger: { info: () => {}, warn: () => {}, error: () => {} } },
      "./retiredSources": requireTypeScriptModule(path.join(repoRoot, "src", "retiredSources.ts")),
      "./sharedResourceIndexStore": {
        loadSharedStoresIntoSkillIndex: async (_context, index, options) => {
          assert.strictEqual(options.readOnly, true);
          return index;
        },
        syncSharedStoresFromSkillIndex: async () => { throw new Error("unexpected shared write"); },
      },
    });
    const context = { extensionUri: makeUri(extensionRoot), globalStorageUri: makeUri(globalRoot) };
    try {
      const loaded = await moduleWithFs.loadSkillIndex(context, { readOnly: true });
      assert.deepStrictEqual(loaded.skills, []);
      assert.strictEqual(fs.existsSync(globalRoot), false);
      fs.mkdirSync(globalRoot);
      fs.writeFileSync(path.join(globalRoot, "skill-index.json"), "{");
      await assert.rejects(moduleWithFs.loadSkillIndex(context, { readOnly: true }), SyntaxError);
      assert.strictEqual(fs.readFileSync(path.join(globalRoot, "skill-index.json"), "utf8"), "{");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await test("safe index accessors return empty arrays for missing index", () => {
    assert.deepStrictEqual(skillIndex.getIndexResources(undefined), []);
    assert.deepStrictEqual(skillIndex.getIndexSources(undefined), []);
    assert.deepStrictEqual(skillIndex.getIndexCategories(undefined), []);
    assert.deepStrictEqual(skillIndex.getIndexBundles(undefined), []);
  });

  await test("safe index accessors return empty arrays for malformed fields", () => {
    const malformed = {
      skills: "not-array",
      sources: null,
      categories: { 0: { id: "bad" } },
      bundles: 42,
    };

    assert.deepStrictEqual(skillIndex.getIndexResources(malformed), []);
    assert.deepStrictEqual(skillIndex.getIndexSources(malformed), []);
    assert.deepStrictEqual(skillIndex.getIndexCategories(malformed), []);
    assert.deepStrictEqual(skillIndex.getIndexBundles(malformed), []);
  });

  await test("safe index accessors preserve valid arrays", () => {
    const resource = {
      name: "sample-resource",
      source: "sample-source",
      path: "resources/sample-resource",
      categories: ["sample"],
      description: "Sample resource",
    };
    const source = {
      id: "sample-source",
      name: "Sample Source",
      url: "https://github.com/example/sample-source",
      type: "community",
      description: "Sample source",
    };
    const category = {
      id: "sample",
      name: "Sample",
      description: "Sample category",
    };
    const bundle = {
      id: "sample-bundle",
      name: "Sample Bundle",
      source: "sample-source",
      description: "Sample bundle",
      skills: ["sample-resource"],
    };

    const index = {
      skills: [resource],
      sources: [source],
      categories: [category],
      bundles: [bundle],
    };

    assert.deepStrictEqual(skillIndex.getIndexResources(index), [resource]);
    assert.deepStrictEqual(skillIndex.getIndexSources(index), [source]);
    assert.deepStrictEqual(skillIndex.getIndexCategories(index), [category]);
    assert.deepStrictEqual(skillIndex.getIndexBundles(index), [bundle]);
  });

  await test("loadSkillIndex recovers from malformed local index and logs diagnostics", async () => {
    const tempRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "resource-index-load-"),
    );
    const extensionRoot = path.join(tempRoot, "extension");
    const globalStorageRoot = path.join(tempRoot, "global-storage");
    fs.mkdirSync(path.join(extensionRoot, "resources"), { recursive: true });
    fs.mkdirSync(globalStorageRoot, { recursive: true });

    const bundledIndex = {
      version: "1.2.0",
      lastUpdated: "2026-06-30",
      sources: [
        {
          id: "bundled-source",
          name: "Bundled Source",
          url: "https://github.com/example/bundled-source",
          type: "official",
          description: "Bundled source",
        },
      ],
      skills: [
        {
          name: "bundled-resource",
          source: "bundled-source",
          path: "skills/bundled-resource",
          categories: ["sample"],
          description: "Bundled resource",
        },
      ],
      categories: [
        {
          id: "sample",
          name: "Sample",
          description: "Sample category",
        },
      ],
      bundles: [],
    };
    const malformedLocalIndex = {
      version: "9.9.9",
      lastUpdated: "2026-06-29",
      sources: "not-array",
      skills: "not-array",
      categories: "not-array",
      bundles: "not-array",
    };

    fs.writeFileSync(
      path.join(extensionRoot, "resources", "skill-index.json"),
      `${JSON.stringify(bundledIndex, null, 2)}\n`,
      "utf8",
    );
    fs.writeFileSync(
      path.join(globalStorageRoot, "skill-index.json"),
      `${JSON.stringify(malformedLocalIndex, null, 2)}\n`,
      "utf8",
    );

    const warnings = [];
    const moduleWithFs = requireTypeScriptModule(
      path.join(repoRoot, "src", "skillIndex.ts"),
      {
        vscode: makeVscodeStub(),
        "./gitHubRefSafety": requireTypeScriptModule(
          path.join(repoRoot, "src", "gitHubRefSafety.ts"),
        ),
        "./githubFetch": {
          createGitHubHeaders: () => ({}),
          fetchGitHubWithOptionalAuthRetry: async () => ({ ok: false }),
        },
        "./logger": {
          logger: {
            info: () => undefined,
            warn: (message) => warnings.push(String(message)),
            error: () => undefined,
          },
        },
        "./retiredSources": requireTypeScriptModule(
          path.join(__dirname, "..", "src", "retiredSources.ts"),
        ),
        "./sharedResourceIndexStore": {
          loadSharedStoresIntoSkillIndex: async (_context, index) => index,
          syncSharedStoresFromSkillIndex: async () => undefined,
        },
      },
    );

    try {
      const loaded = await moduleWithFs.loadSkillIndex({
        extensionUri: makeUri(extensionRoot),
        globalStorageUri: makeUri(globalStorageRoot),
      });

      assert.deepStrictEqual(
        moduleWithFs.getIndexResources(loaded).map((resource) => resource.name),
        ["bundled-resource"],
      );
      assert.deepStrictEqual(
        moduleWithFs.getIndexSources(loaded).map((source) => source.id),
        ["bundled-source"],
      );
      assert.ok(
        warnings.some((message) =>
          message.includes('field "skills" is not an array'),
        ),
        "expected malformed skills diagnostic",
      );
      assert.ok(
        warnings.some((message) =>
          message.includes('field "sources" is not an array'),
        ),
        "expected malformed sources diagnostic",
      );
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  await test("loadSkillIndex keeps the local scan timestamp across a merge and persist", async () => {
    const tempRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "resource-index-scanned-"),
    );
    const extensionRoot = path.join(tempRoot, "extension");
    const globalStorageRoot = path.join(tempRoot, "global-storage");
    fs.mkdirSync(path.join(extensionRoot, "resources"), { recursive: true });
    fs.mkdirSync(globalStorageRoot, { recursive: true });

    const bundledIndex = {
      version: "1.3.0",
      lastUpdated: "2026-06-30",
      sources: [
        {
          id: "bundled-source",
          name: "Bundled Source",
          url: "https://github.com/example/bundled-source",
          type: "official",
          description: "Bundled source",
        },
      ],
      skills: [],
      categories: [],
      bundles: [],
    };
    const localIndex = {
      version: "1.2.0",
      lastUpdated: "2026-06-01",
      lastScannedAt: "2026-08-17T04:05:06.000Z",
      sources: bundledIndex.sources,
      skills: [],
      categories: [],
      bundles: [],
    };

    fs.writeFileSync(
      path.join(extensionRoot, "resources", "skill-index.json"),
      `${JSON.stringify(bundledIndex, null, 2)}\n`,
      "utf8",
    );
    const localIndexPath = path.join(globalStorageRoot, "skill-index.json");
    fs.writeFileSync(
      localIndexPath,
      `${JSON.stringify(localIndex, null, 2)}\n`,
      "utf8",
    );

    const moduleWithFs = requireTypeScriptModule(
      path.join(repoRoot, "src", "skillIndex.ts"),
      {
        vscode: makeVscodeStub(),
        "./gitHubRefSafety": requireTypeScriptModule(
          path.join(repoRoot, "src", "gitHubRefSafety.ts"),
        ),
        "./githubFetch": {
          createGitHubHeaders: () => ({}),
          fetchGitHubWithOptionalAuthRetry: async () => ({ ok: false }),
        },
        "./logger": {
          logger: {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
          },
        },
        "./retiredSources": requireTypeScriptModule(
          path.join(__dirname, "..", "src", "retiredSources.ts"),
        ),
        "./sharedResourceIndexStore": {
          loadSharedStoresIntoSkillIndex: async (_context, index) => index,
          syncSharedStoresFromSkillIndex: async () => undefined,
        },
      },
    );

    try {
      const loaded = await moduleWithFs.loadSkillIndex({
        extensionUri: makeUri(extensionRoot),
        globalStorageUri: makeUri(globalStorageRoot),
      });

      assert.strictEqual(loaded.lastScannedAt, "2026-08-17T04:05:06.000Z");
      assert.strictEqual(
        loaded.lastUpdated,
        "2026-06-30",
        "lastUpdated must follow the bundled catalog",
      );

      const persisted = JSON.parse(fs.readFileSync(localIndexPath, "utf8"));
      assert.strictEqual(
        persisted.lastScannedAt,
        "2026-08-17T04:05:06.000Z",
        "the persisted index must not drop the local scan timestamp",
      );
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  await test("a newer local scan survives reloads and a second window writes nothing", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "resource-index-newer-"));
    const extensionRoot = path.join(root, "extension");
    const globalRoot = path.join(root, "global");
    fs.mkdirSync(path.join(extensionRoot, "resources"), { recursive: true });
    fs.mkdirSync(globalRoot, { recursive: true });
    const source = { id: "s", name: "S", url: "https://github.com/o/r", type: "official", description: "" };
    const entry = { name: "a", source: "s", path: "skills/a", categories: ["c"], description: "old" };
    fs.writeFileSync(
      path.join(extensionRoot, "resources", "skill-index.json"),
      JSON.stringify({ version: "1", lastUpdated: "2026-03-10", sources: [source], skills: [entry], categories: [] }),
    );
    const localPath = path.join(globalRoot, "skill-index.json");
    fs.writeFileSync(
      localPath,
      JSON.stringify({
        version: "1",
        lastUpdated: "2026-03-10",
        sources: [source],
        skills: [{ ...entry, description: "new", scannedAt: "2026-03-20T00:00:00.000Z" }],
        categories: [],
      }),
    );
    const load = () =>
      requireTypeScriptModule(path.join(repoRoot, "src", "skillIndex.ts"), {
        vscode: makeVscodeStub(),
        "./gitHubRefSafety": requireTypeScriptModule(path.join(repoRoot, "src", "gitHubRefSafety.ts")),
        "./githubFetch": {},
        "./logger": { logger: { info() {}, warn() {}, error() {} } },
        "./retiredSources": requireTypeScriptModule(path.join(repoRoot, "src", "retiredSources.ts")),
        "./sharedResourceIndexStore": {
          loadSharedStoresIntoSkillIndex: async (_context, index) => index,
          syncSharedStoresFromSkillIndex: async () => undefined,
        },
      }).loadSkillIndex({
        extensionUri: makeUri(extensionRoot),
        globalStorageUri: makeUri(globalRoot),
      });
    try {
      const first = await load();
      assert.strictEqual(first.skills[0].description, "new");
      const written = fs.statSync(localPath).mtimeMs;
      const bytes = fs.readFileSync(localPath, "utf8");
      const second = await load();
      assert.strictEqual(second.skills[0].description, "new");
      assert.strictEqual(second.skills[0].scannedAt, "2026-03-20T00:00:00.000Z");
      assert.strictEqual(fs.statSync(localPath).mtimeMs, written);
      assert.strictEqual(fs.readFileSync(localPath, "utf8"), bytes);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await test("a load write-back gives way to another window's write", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "resource-index-race-"));
    const extensionRoot = path.join(root, "extension");
    const globalRoot = path.join(root, "global");
    fs.mkdirSync(path.join(extensionRoot, "resources"), { recursive: true });
    fs.mkdirSync(globalRoot, { recursive: true });
    const source = { id: "s", name: "S", url: "https://github.com/o/r", type: "official", description: "" };
    const entry = { name: "a", source: "s", path: "skills/a", categories: [], description: "A" };
    fs.writeFileSync(
      path.join(extensionRoot, "resources", "skill-index.json"),
      JSON.stringify({ version: "1", lastUpdated: "2026-03-10", sources: [source], skills: [entry], categories: [] }),
    );
    const localPath = path.join(globalRoot, "skill-index.json");
    const stored = (description) =>
      JSON.stringify({
        version: "1",
        lastUpdated: "2026-03-10",
        sources: [source],
        skills: [{ ...entry, description }],
        categories: [],
      });
    fs.writeFileSync(localPath, stored("old"));
    const asFileUri = (fsPath) => ({ ...makeUri(fsPath), scheme: "file" });
    const vscode = makeVscodeStub();
    vscode.Uri.joinPath = (base, ...segments) =>
      asFileUri(path.join(base.fsPath, ...segments));
    let concurrent;
    try {
      const api = requireTypeScriptModule(path.join(repoRoot, "src", "skillIndex.ts"), {
        vscode,
        "./gitHubRefSafety": requireTypeScriptModule(path.join(repoRoot, "src", "gitHubRefSafety.ts")),
        "./githubFetch": {},
        "./logger": { logger: { info() {}, warn() {}, error() {} } },
        "./retiredSources": requireTypeScriptModule(path.join(repoRoot, "src", "retiredSources.ts")),
        "./sharedResourceIndexStore": {
          loadSharedStoresIntoSkillIndex: async (_context, index) => {
            if (concurrent) {
              fs.writeFileSync(localPath, concurrent);
            }
            // A shared-store change is what makes a load write back.
            return {
              ...index,
              skills: index.skills.map((skill) => ({ ...skill, description: "shared" })),
            };
          },
          syncSharedStoresFromSkillIndex: async () => undefined,
        },
      });
      const context = {
        extensionUri: asFileUri(extensionRoot),
        globalStorageUri: asFileUri(globalRoot),
      };
      concurrent = stored("saved by another window");
      await api.loadSkillIndex(context);
      assert.strictEqual(fs.readFileSync(localPath, "utf8"), concurrent);

      // A lock left by a crashed window is taken over.
      concurrent = undefined;
      fs.writeFileSync(localPath, stored("old"));
      const lockPath = path.join(globalRoot, "skill-index.lock");
      fs.writeFileSync(lockPath, "1");
      const past = new Date(Date.now() - 120_000);
      fs.utimesSync(lockPath, past, past);
      await api.loadSkillIndex(context);
      assert.strictEqual(JSON.parse(fs.readFileSync(localPath, "utf8")).skills[0].description, "shared");
      assert.ok(!fs.existsSync(lockPath));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await test("a corrupt or partly invalid local index is never overwritten", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "resource-index-protect-"));
    const extensionRoot = path.join(root, "extension");
    const globalRoot = path.join(root, "global");
    fs.mkdirSync(path.join(extensionRoot, "resources"), { recursive: true });
    fs.mkdirSync(globalRoot, { recursive: true });
    const source = { id: "s", name: "S", url: "https://github.com/o/r", type: "official", description: "" };
    const entry = { name: "a", source: "s", path: "skills/a", categories: [], description: "A" };
    const bundled = { version: "1", lastUpdated: "2026-03-10", sources: [source], skills: [entry], categories: [] };
    fs.writeFileSync(path.join(extensionRoot, "resources", "skill-index.json"), JSON.stringify(bundled));
    const localPath = path.join(globalRoot, "skill-index.json");
    const context = { extensionUri: makeUri(extensionRoot), globalStorageUri: makeUri(globalRoot) };
    let sharedOptions;
    let synced = 0;
    let denyRead = false;
    const vscode = makeVscodeStub();
    const readFile = vscode.workspace.fs.readFile;
    vscode.workspace.fs.readFile = async (uri) => {
      if (denyRead && uri.fsPath === localPath) {
        throw Object.assign(new Error("EACCES"), { code: "EACCES" });
      }
      return readFile(uri);
    };
    const moduleWithFs = requireTypeScriptModule(path.join(repoRoot, "src", "skillIndex.ts"), {
      vscode,
      "./gitHubRefSafety": requireTypeScriptModule(path.join(repoRoot, "src", "gitHubRefSafety.ts")),
      "./githubFetch": {},
      "./logger": { logger: { info() {}, warn() {}, error() {} } },
      "./retiredSources": requireTypeScriptModule(path.join(repoRoot, "src", "retiredSources.ts")),
      "./sharedResourceIndexStore": {
        loadSharedStoresIntoSkillIndex: async (_context, index, options) => {
          sharedOptions = options;
          return index;
        },
        syncSharedStoresFromSkillIndex: async () => {
          synced++;
        },
      },
    });
    const invalid = [
      "{",
      "[]",
      JSON.stringify({ ...bundled, skills: "x" }),
      JSON.stringify({ ...bundled, skills: [entry, { name: 1 }] }),
      JSON.stringify({ ...bundled, sources: [{ id: "s", url: 5 }] }),
    ];
    try {
      for (const content of [...invalid, "unreadable"]) {
        fs.writeFileSync(localPath, content);
        denyRead = content === "unreadable";
        const loaded = await moduleWithFs.loadSkillIndex(context);
        assert.deepStrictEqual(loaded.skills.map((skill) => skill.name), ["a"], content);
        assert.strictEqual(sharedOptions?.protectLocal, true, content);
        await assert.rejects(
          moduleWithFs.saveSkillIndex(context, loaded),
          (error) => error.name === "LocalSkillIndexProtectedError",
          content,
        );
        denyRead = false;
        assert.strictEqual(fs.readFileSync(localPath, "utf8"), content);
      }
      assert.strictEqual(synced, 0, "nothing is published from a protected index");

      // A byte order mark is not damage.
      fs.writeFileSync(localPath, `\uFEFF${JSON.stringify(bundled)}`);
      const loaded = await moduleWithFs.loadSkillIndex(context);
      assert.strictEqual(sharedOptions?.protectLocal, false);
      await moduleWithFs.saveSkillIndex(context, loaded);
      assert.strictEqual(JSON.parse(fs.readFileSync(localPath, "utf8")).skills.length, 1);
      assert.strictEqual(synced, 1);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await test("saveSkillIndex keeps foreign scanner markers runtime-only", async () => {
    const tempRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "resource-index-runtime-marker-"),
    );
    const globalStorageRoot = path.join(tempRoot, "global-storage");
    let sharedSyncIndex;
    const moduleWithFs = requireTypeScriptModule(
      path.join(repoRoot, "src", "skillIndex.ts"),
      {
        vscode: makeVscodeStub(),
        "./gitHubRefSafety": requireTypeScriptModule(
          path.join(repoRoot, "src", "gitHubRefSafety.ts"),
        ),
        "./githubFetch": {
          createGitHubHeaders: () => ({}),
          fetchGitHubWithOptionalAuthRetry: async () => ({ ok: false }),
        },
        "./logger": {
          logger: {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
          },
        },
        "./retiredSources": requireTypeScriptModule(
          path.join(__dirname, "..", "src", "retiredSources.ts"),
        ),
        "./sharedResourceIndexStore": {
          loadSharedStoresIntoSkillIndex: async (_context, index) => index,
          syncSharedStoresFromSkillIndex: async (_context, index) => {
            sharedSyncIndex = index;
          },
        },
      },
    );

    try {
      await moduleWithFs.saveSkillIndex(
        { globalStorageUri: makeUri(globalStorageRoot) },
        {
          version: "1.0.0",
          lastUpdated: "2026-08-18",
          sources: [
            {
              id: "foreign-source",
              name: "Foreign Source",
              url: "https://github.com/octo/foreign-source",
              type: "community",
              foreignScanner: "registry-json",
              description: "Foreign source",
            },
          ],
          skills: [],
          categories: [],
          bundles: [],
        },
      );

      const persisted = JSON.parse(
        fs.readFileSync(
          path.join(globalStorageRoot, "skill-index.json"),
          "utf8",
        ),
      );
      assert.strictEqual(persisted.sources[0].foreignScanner, undefined);
      assert.strictEqual(
        sharedSyncIndex.sources[0].foreignScanner,
        "registry-json",
      );
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  await test("loadSkillIndex reads shared state before any shared write", async () => {
    const tempRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "resource-index-load-order-"),
    );
    const extensionRoot = path.join(tempRoot, "extension");
    const globalStorageRoot = path.join(tempRoot, "global-storage");
    fs.mkdirSync(path.join(extensionRoot, "resources"), { recursive: true });
    fs.mkdirSync(globalStorageRoot, { recursive: true });
    const source = {
      id: "shared-source",
      name: "Shared Source",
      url: "https://github.com/octo/shared-source",
      type: "community",
      scanner: "auto",
      description: "Shared source",
    };
    fs.writeFileSync(
      path.join(extensionRoot, "resources", "skill-index.json"),
      JSON.stringify({
        version: "2.0.0",
        lastUpdated: "2026-08-18",
        sources: [source],
        skills: [],
        categories: [],
        bundles: [],
      }),
      "utf8",
    );
    fs.writeFileSync(
      path.join(globalStorageRoot, "skill-index.json"),
      JSON.stringify({
        version: "1.0.0",
        lastUpdated: "2026-08-17",
        sources: [source],
        skills: [],
        categories: [],
        bundles: [],
      }),
      "utf8",
    );
    const events = [];
    const moduleWithFs = requireTypeScriptModule(
      path.join(repoRoot, "src", "skillIndex.ts"),
      {
        vscode: makeVscodeStub(),
        "./gitHubRefSafety": requireTypeScriptModule(
          path.join(repoRoot, "src", "gitHubRefSafety.ts"),
        ),
        "./githubFetch": {
          createGitHubHeaders: () => ({}),
          fetchGitHubWithOptionalAuthRetry: async () => ({ ok: false }),
        },
        "./logger": {
          logger: {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
          },
        },
        "./retiredSources": requireTypeScriptModule(
          path.join(__dirname, "..", "src", "retiredSources.ts"),
        ),
        "./sharedResourceIndexStore": {
          loadSharedStoresIntoSkillIndex: async (_context, index) => {
            events.push("read-shared");
            return {
              ...index,
              sources: index.sources.map((entry) => ({
                ...entry,
                scanner: undefined,
                foreignScanner: "registry-json",
              })),
            };
          },
          syncSharedStoresFromSkillIndex: async () => {
            events.push("write-shared");
          },
        },
      },
    );

    try {
      const loaded = await moduleWithFs.loadSkillIndex({
        extensionUri: makeUri(extensionRoot),
        globalStorageUri: makeUri(globalStorageRoot),
      });
      assert.deepStrictEqual(events, ["read-shared"]);
      assert.strictEqual(loaded.sources[0].foreignScanner, "registry-json");
      const persisted = JSON.parse(
        fs.readFileSync(
          path.join(globalStorageRoot, "skill-index.json"),
          "utf8",
        ),
      );
      assert.strictEqual(persisted.sources[0].foreignScanner, undefined);
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  await test("loadSkillIndex publishes a newly bundled source after shared read", async () => {
    const tempRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "resource-index-new-bundled-"),
    );
    const extensionRoot = path.join(tempRoot, "extension");
    const globalStorageRoot = path.join(tempRoot, "global-storage");
    fs.mkdirSync(path.join(extensionRoot, "resources"), { recursive: true });
    fs.mkdirSync(globalStorageRoot, { recursive: true });
    const existingSource = {
      id: "existing-source",
      name: "Existing Source",
      url: "https://github.com/octo/existing-source",
      type: "official",
      description: "Existing source",
    };
    const newSource = {
      id: "new-source",
      name: "New Source",
      url: "https://github.com/octo/new-source",
      type: "official",
      description: "New source",
    };
    const existingSkill = {
      name: "existing-skill",
      source: "existing-source",
      path: "skills/existing-skill",
      categories: [],
      description: "Existing skill",
    };
    const newSkill = {
      name: "new-skill",
      source: "new-source",
      path: "skills/new-skill",
      categories: [],
      description: "New skill",
    };
    fs.writeFileSync(
      path.join(extensionRoot, "resources", "skill-index.json"),
      JSON.stringify({
        version: "2.0.0",
        lastUpdated: "2026-08-18",
        sources: [existingSource, newSource],
        skills: [existingSkill, newSkill],
        categories: [],
        bundles: [],
      }),
      "utf8",
    );
    fs.writeFileSync(
      path.join(globalStorageRoot, "skill-index.json"),
      JSON.stringify({
        version: "1.0.0",
        lastUpdated: "2026-08-17",
        sources: [existingSource],
        skills: [existingSkill],
        categories: [],
        bundles: [],
      }),
      "utf8",
    );
    const events = [];
    let syncedIndex;
    const moduleWithFs = requireTypeScriptModule(
      path.join(repoRoot, "src", "skillIndex.ts"),
      {
        vscode: makeVscodeStub(),
        "./gitHubRefSafety": requireTypeScriptModule(
          path.join(repoRoot, "src", "gitHubRefSafety.ts"),
        ),
        "./githubFetch": {
          createGitHubHeaders: () => ({}),
          fetchGitHubWithOptionalAuthRetry: async () => ({ ok: false }),
        },
        "./logger": {
          logger: {
            info: () => undefined,
            warn: () => undefined,
            error: () => undefined,
          },
        },
        "./retiredSources": requireTypeScriptModule(
          path.join(__dirname, "..", "src", "retiredSources.ts"),
        ),
        "./sharedResourceIndexStore": {
          loadSharedStoresIntoSkillIndex: async (_context, index) => {
            events.push("read-shared");
            return {
              ...index,
              sources: index.sources.filter(
                (source) => source.id === "existing-source",
              ),
              skills: index.skills.filter(
                (skill) => skill.source === "existing-source",
              ),
            };
          },
          syncSharedStoresFromSkillIndex: async (_context, index) => {
            events.push("write-shared");
            syncedIndex = index;
          },
        },
      },
    );

    try {
      const loaded = await moduleWithFs.loadSkillIndex({
        extensionUri: makeUri(extensionRoot),
        globalStorageUri: makeUri(globalStorageRoot),
      });
      assert.deepStrictEqual(events, ["read-shared", "write-shared"]);
      assert.deepStrictEqual(
        loaded.sources.map((source) => source.id),
        ["existing-source", "new-source"],
      );
      assert.deepStrictEqual(
        syncedIndex.sources.map((source) => source.id),
        ["existing-source", "new-source"],
      );
      assert.deepStrictEqual(
        loaded.skills.map((skill) => skill.name),
        ["existing-skill", "new-skill"],
      );
      assert.deepStrictEqual(
        syncedIndex.skills.map((skill) => skill.name),
        ["existing-skill", "new-skill"],
      );
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  console.log("RESULT=PASS");
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
