#!/usr/bin/env node

const assert = require("assert");
const fs = require("fs");
const Module = require("module");
const path = require("path");
const ts = require("typescript");

function requireTypeScriptModule(filePath, stubs = {}) {
  const source = fs.readFileSync(filePath, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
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

const INDEX_UPDATER_PATH = path.join(__dirname, "..", "src", "indexUpdater.ts");
const RESOURCE_KINDS_PATH = path.join(
  __dirname,
  "..",
  "src",
  "resourceKinds.ts",
);

// src/resourceKinds.ts has no vscode dependency, so the real module is loaded
// instead of a hand-written stub that would drift from production behavior.
function collectResourceKindsImportNames() {
  const source = fs.readFileSync(INDEX_UPDATER_PATH, "utf8");
  const names = new Set();
  const pattern =
    /(?:import|export)\s*\{([^}]*)\}\s*from\s*"\.\/resourceKinds"/g;
  let match;
  while ((match = pattern.exec(source)) !== null) {
    for (const entry of match[1].split(",")) {
      const tokens = entry.trim().split(/\s+/);
      if (tokens.length === 0 || !tokens[0]) continue;
      if (tokens[0] === "type") continue;
      names.add(tokens[0]);
    }
  }
  return [...names];
}

function createModule() {
  const writes = [];
  const realSourceFreshness = requireTypeScriptModule(
    path.join(__dirname, "..", "src", "sourceFreshness.ts"),
  );
  const resourceKindsModule = requireTypeScriptModule(RESOURCE_KINDS_PATH);
  const githubResponseModule = requireTypeScriptModule(
    path.join(__dirname, "..", "src", "githubResponse.ts"),
  );
  const githubCredentialBlocklistModule = requireTypeScriptModule(
    path.join(__dirname, "..", "src", "githubCredentialBlocklist.ts"),
  );
  const githubFetchModule = requireTypeScriptModule(
    path.join(__dirname, "..", "src", "githubFetch.ts"),
    {
      "./githubResponse": githubResponseModule,
      "./githubCredentialBlocklist": githubCredentialBlocklistModule,
      "./logger": { logger: { info() {}, warn() {}, error() {} } },
      "./githubAuth": {
        resolveGitHubTokenAfterFailure: async () => undefined,
      },
    },
  );
  const sourceUpdateReconcileModule = requireTypeScriptModule(
    path.join(__dirname, "..", "src", "sourceUpdateReconcile.ts"),
  );
  const indexDataNormalizationModule = requireTypeScriptModule(
    path.join(__dirname, "..", "src", "indexDataNormalization.ts"),
  );
  const uriApi = {
    joinPath: (base, ...segments) => ({
      fsPath: path.join(base.fsPath, ...segments),
    }),
  };
  const vscodeStub = {
    Uri: uriApi,
    env: { language: "en" },
    workspace: {
      getConfiguration: () => ({ get: () => undefined }),
      fs: {
        createDirectory: async () => undefined,
        writeFile: async (uri, content) => {
          writes.push({
            path: uri.fsPath,
            content: Buffer.from(content).toString("utf8"),
          });
        },
      },
    },
    window: {
      showInformationMessage: async () => undefined,
      showErrorMessage: async () => undefined,
    },
  };

  const skillIndexStub = {
      findBundledPresetSource: async () => undefined,
      getResourceKind: (resource) => resource.kind || "skill",
      createBundleKey: (bundle) => `${bundle.source}:${bundle.id}`,
      normalizeGitHubRepoUrl: (url) => {
        const trimmed = url
          .trim()
          .replace(/\.git$/i, "")
          .replace(/\/$/, "");
        const match = trimmed.match(
          /^(https:\/\/github\.com\/[^/]+\/[^/]+)(?:\/(?:tree|blob)\/.*)?$/i,
        );
        return match ? match[1] : trimmed;
      },
      saveSkillIndex: async (_context, index) => {
        writes.push({
          path: "skill-index.json",
          content: JSON.stringify(index, null, 2),
        });
      },
  };
  const moduleExports = requireTypeScriptModule(INDEX_UPDATER_PATH, {
    vscode: vscodeStub,
    "./gitHubRefSafety": requireTypeScriptModule(
      path.join(__dirname, "..", "src", "gitHubRefSafety.ts"),
    ),
    "./skillIndex": skillIndexStub,
    "./githubAuth": {
      getGitHubToken: async () => "test-token",
      checkGitHubAuth: async () => ({
        authenticated: true,
        method: "config",
        message: "ok",
      }),
    },
    "./authRecovery": {
      recoverSelectedGhCliAccount: async () => ({
        recovered: false,
        reason: "dismissed",
      }),
    },
    "./resourceKinds": resourceKindsModule,
    "./constants": {
      LICENSE_EXTRACTION: {
        FILE_NAMES: ["LICENSE", "LICENSE.txt"],
        SCAN_LENGTH: 2000,
      },
      INDEX_LIMITS: {
        SHORT_DESCRIPTION: 200,
        PREVIEW_LENGTH: 200,
      },
    },
    "./i18n": {
      messages: {
        authRequired: () => "GitHub authentication required",
        updatingSource: (name) => `Updating ${name}...`,
        sourceIndexResourcesUpdatedProgress: (count) =>
          `Updated ${count} resource(s)`,
      },
    },
    "./retiredSources": requireTypeScriptModule(
      path.join(__dirname, "..", "src", "retiredSources.ts"),
    ),
    "./sharedResourceIndexStore": {
      shouldRunSharedScan: async () => true,
      updateSharedScanMetadata: async () => undefined,
      readSharedResourceIndex: async () => undefined,
      loadSharedStoresIntoSkillIndex: async (_context, index) => index,
      syncSharedStoresFromSkillIndex: async () => undefined,
    },
    "./sourceFreshness": {
      ...realSourceFreshness,
      stampIndexedSources: (sources) => sources,
    },
    "./coexistence": { SELF_EXTENSION_ID: "yamapan.agent-resources-ninja" },
    "./logger": {
      logger: {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
      },
    },
    "./githubFetch": githubFetchModule,
    "./githubResponse": githubResponseModule,
    "./githubCredentialBlocklist": githubCredentialBlocklistModule,
    "./sourceUpdateReconcile": sourceUpdateReconcileModule,
    "./indexDataNormalization": indexDataNormalizationModule,
    "./skillInvocationMode": requireTypeScriptModule(
      path.join(__dirname, "..", "src", "skillInvocationMode.ts"),
      {},
    ),
  });

  return { moduleExports, writes, resourceKindsModule, githubResponseModule, skillIndexStub };
}

function response(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    json: async () => (typeof body === "string" ? JSON.parse(body) : body),
    clone() {
      return response(status, body, headers);
    },
  };
}

async function testPrivateSourceUsesContentsFallback() {
  const { moduleExports, writes } = createModule();
  const fetchCalls = [];
  global.fetch = async (url, options = {}) => {
    fetchCalls.push({ url, headers: options.headers || {} });

    if (url === "https://api.github.com/repos/octo/private-resources") {
      assert.strictEqual(options.headers.Authorization, "token test-token");
      return response(200, { default_branch: "main" });
    }

    if (
      url ===
      "https://api.github.com/repos/octo/private-resources/git/trees/main?recursive=1"
    ) {
      assert.strictEqual(options.headers.Authorization, "token test-token");
      return response(200, {
        tree: [
          { path: "skills/private-skill/SKILL.md", type: "blob" },
          { path: "bundle.json", type: "blob" },
        ],
      });
    }

    if (
      url ===
      "https://raw.githubusercontent.com/octo/private-resources/main/skills/private-skill/SKILL.md"
    ) {
      assert.ok(!options.headers?.Authorization);
      return response(404, "Not Found");
    }

    if (
      url ===
      "https://api.github.com/repos/octo/private-resources/contents/skills/private-skill/SKILL.md?ref=main"
    ) {
      assert.strictEqual(options.headers.Authorization, "token test-token");
      assert.strictEqual(
        options.headers.Accept,
        "application/vnd.github.raw+json",
      );
      return response(
        200,
        "---\nname: private-skill\ndescription: Private skill\nlicense: MIT\n---\n# Private\n",
      );
    }

    if (
      url ===
      "https://raw.githubusercontent.com/octo/private-resources/main/bundle.json"
    ) {
      assert.ok(!options.headers?.Authorization);
      return response(404, "Not Found");
    }

    if (
      url ===
      "https://api.github.com/repos/octo/private-resources/contents/bundle.json?ref=main"
    ) {
      assert.strictEqual(options.headers.Authorization, "token test-token");
      return response(200, {
        id: "private-bundle",
        name: "Private Bundle",
        skills: ["private-skill"],
        description: "Private bundle",
      });
    }

    throw new Error(`Unexpected fetch ${url}`);
  };

  const result = await moduleExports.addSource(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    {
      version: "1.0.0",
      lastUpdated: "2026-06-20",
      sources: [],
      skills: [],
      categories: [],
      bundles: [],
    },
    "https://github.com/octo/private-resources",
  );

  assert.strictEqual(result.addedSkills, 1);
  assert.strictEqual(result.index.sources[0].id, "octo-private-resources");
  assert.strictEqual(result.index.skills[0].name, "private-skill");
  assert.strictEqual(result.index.bundles[0].id, "private-bundle");
  assert.ok(writes.length > 0, "Updated index should be persisted");
  assert.ok(
    fetchCalls.some((call) =>
      call.url.includes("/contents/skills/private-skill/SKILL.md"),
    ),
    "Private fallback should use the Contents API",
  );
}

async function testPublicRawDoesNotAttachToken() {
  const { moduleExports } = createModule();
  const rawCalls = [];
  global.fetch = async (url, options = {}) => {
    if (url === "https://api.github.com/repos/octo/public-resources") {
      return response(200, { default_branch: "main" });
    }

    if (
      url ===
      "https://api.github.com/repos/octo/public-resources/git/trees/main?recursive=1"
    ) {
      return response(200, {
        tree: [{ path: "skills/public-skill/SKILL.md", type: "blob" }],
      });
    }

    if (
      url ===
      "https://raw.githubusercontent.com/octo/public-resources/main/skills/public-skill/SKILL.md"
    ) {
      rawCalls.push(options.headers || {});
      return response(
        200,
        "---\nname: public-skill\ndescription: Public skill\nlicense: MIT\n---\n# Public\n",
      );
    }

    throw new Error(`Unexpected fetch ${url}`);
  };

  const result = await moduleExports.addSource(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    {
      version: "1.0.0",
      lastUpdated: "2026-06-20",
      sources: [],
      skills: [],
      categories: [],
      bundles: [],
    },
    "https://github.com/octo/public-resources",
  );

  assert.strictEqual(result.addedSkills, 1);
  assert.strictEqual(rawCalls.length, 1);
  assert.ok(!rawCalls[0].Authorization, "Public raw fetch should omit token");
}

async function testFullUpdateStopsAfterRateLimit() {
  const { moduleExports } = createModule();
  const fetchCalls = [];
  const progressEvents = [];
  global.fetch = async (url) => {
    fetchCalls.push(url);
    assert.deepStrictEqual(
      progressEvents.map((event) => event.increment),
      [undefined],
      "Progress must not advance before the source request completes",
    );
    if (
      url ===
      "https://api.github.com/repos/octo/rate-limited/git/trees/main?recursive=1"
    ) {
      return response(403, "API rate limit exceeded", {
        "x-ratelimit-remaining": "0",
        "x-ratelimit-reset": "1785344400",
      });
    }
    throw new Error(`Unexpected fetch ${url}`);
  };

  const currentIndex = {
    version: "1.0.0",
    lastUpdated: "2026-06-20",
    lastScannedAt: "2026-06-20T00:00:00.000Z",
    sources: [
      {
        id: "rate-limited",
        name: "Rate Limited",
        url: "https://github.com/octo/rate-limited",
        type: "official",
        branch: "main",
        description: "Rate limited source",
      },
      {
        id: "not-attempted",
        name: "Not Attempted",
        url: "https://github.com/octo/not-attempted",
        type: "official",
        branch: "main",
        description: "Skipped source",
      },
    ],
    skills: [
      {
        name: "existing-first",
        source: "rate-limited",
        path: "skills/existing-first",
        categories: [],
        description: "Existing first",
      },
      {
        name: "existing-second",
        source: "not-attempted",
        path: "skills/existing-second",
        categories: [],
        description: "Existing second",
      },
    ],
    categories: [],
    bundles: [],
  };

  const result = await moduleExports.updateIndexFromSourcesWithResult(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    currentIndex,
    {
      report(event) {
        progressEvents.push(event);
      },
    },
    { forceScan: true },
  );

  assert.deepStrictEqual(fetchCalls, [
    "https://api.github.com/repos/octo/rate-limited",
    "https://api.github.com/repos/octo/rate-limited/git/trees/main?recursive=1",
  ]);
  assert.strictEqual(result.succeeded.length, 0);
  assert.deepStrictEqual(
    result.failures.map((failure) => failure.entry.id),
    ["rate-limited"],
  );
  assert.deepStrictEqual(
    result.skipped.map((source) => source.id),
    ["not-attempted"],
  );
  assert.deepStrictEqual(
    result.index.skills.map((skill) => skill.name).sort(),
    ["existing-first", "existing-second"],
  );
  assert.strictEqual(
    result.index.lastScannedAt,
    "2026-06-20T00:00:00.000Z",
    "a run that scanned nothing must not advance the index scan timestamp",
  );
  assert.deepStrictEqual(progressEvents, [
    { message: "Updating Rate Limited..." },
    { increment: 50 },
  ]);
}

async function testFullUpdateScansOldestSourceFirst() {
  const { moduleExports } = createModule();
  const fetchCalls = [];
  global.fetch = async (url) => {
    fetchCalls.push(url);
    return response(403, "API rate limit exceeded", {
      "x-ratelimit-remaining": "0",
      "x-ratelimit-reset": "1785344400",
    });
  };

  const makeSource = (id, lastIndexedAt) => ({
    id,
    name: id,
    url: `https://github.com/octo/${id}`,
    type: "official",
    branch: "main",
    description: id,
    ...(lastIndexedAt ? { lastIndexedAt } : {}),
  });

  const currentIndex = {
    version: "1.0.0",
    lastUpdated: "2026-06-20",
    sources: [
      makeSource("fresh", "2026-06-20T00:00:00.000Z"),
      makeSource("stale", "2026-01-01T00:00:00.000Z"),
      makeSource("never"),
    ],
    skills: [],
    categories: [],
    bundles: [],
  };

  const result = await moduleExports.updateIndexFromSourcesWithResult(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    currentIndex,
    undefined,
    { forceScan: true },
  );

  assert.ok(
    fetchCalls[0].startsWith("https://api.github.com/repos/octo/never"),
    `the never-indexed source must be attempted first, got ${fetchCalls[0]}`,
  );
  assert.deepStrictEqual(
    result.failures.map((failure) => failure.entry.id),
    ["never"],
  );
  assert.deepStrictEqual(
    result.skipped.map((source) => source.id),
    ["stale", "fresh"],
    "skipped must follow the scan order, oldest first, not the stored order",
  );
}

async function testSingleSourceProgressAdvancesAfterScan() {
  const { moduleExports } = createModule();
  const progressEvents = [];
  global.fetch = async (url) => {
    assert.deepStrictEqual(
      progressEvents.map((event) => event.increment),
      [undefined],
      "Single-source progress must not advance before its request completes",
    );
    if (
      url ===
      "https://api.github.com/repos/octo/progress-source/git/trees/main?recursive=1"
    ) {
      return response(200, {
        tree: [{ path: "skills/demo/SKILL.md", type: "blob" }],
      });
    }
    if (
      url ===
      "https://raw.githubusercontent.com/octo/progress-source/main/skills/demo/SKILL.md"
    ) {
      return response(
        200,
        "---\nname: demo\ndescription: Demo\nlicense: MIT\n---\n# Demo\n",
      );
    }
    throw new Error(`Unexpected fetch ${url}`);
  };

  await moduleExports.updateIndexFromSingleSource(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    {
      version: "1.0.0",
      lastUpdated: "2026-06-20",
      sources: [
        {
          id: "progress-source",
          name: "Progress Source",
          url: "https://github.com/octo/progress-source",
          type: "official",
          branch: "main",
          description: "Progress source",
        },
      ],
      skills: [],
      categories: [],
      bundles: [],
    },
    "progress-source",
    {
      report(event) {
        progressEvents.push(event);
      },
    },
    { forceScan: true },
  );

  assert.deepStrictEqual(progressEvents, [
    { message: "Updating Progress Source..." },
    { message: "Updated 1 resource(s)", increment: 100 },
  ]);
}

async function testForeignScannerIsNotExecutedOrStamped() {
  const { moduleExports } = createModule();
  let fetchCount = 0;
  global.fetch = async () => {
    fetchCount += 1;
    throw new Error("foreign scanners must not reach GitHub");
  };

  const currentIndex = {
    version: "1.0.0",
    lastUpdated: "2026-06-20",
    lastScannedAt: "2026-06-20T00:00:00.000Z",
    sources: [
      {
        id: "foreign-source",
        name: "Foreign Source",
        url: "https://github.com/octo/foreign-source",
        type: "community",
        foreignScanner: "registry-json",
        lastIndexedAt: "2026-06-19T00:00:00.000Z",
        lastIndexedBy: "sibling.extension",
        description: "Owned by another scanner",
      },
    ],
    skills: [
      {
        name: "existing",
        source: "foreign-source",
        path: "registry/existing",
        categories: [],
        description: "Existing resource",
      },
    ],
    categories: [],
    bundles: [],
  };

  const bulk = await moduleExports.updateIndexFromSourcesWithResult(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    currentIndex,
    undefined,
    { forceScan: true },
  );
  assert.strictEqual(fetchCount, 0);
  assert.strictEqual(bulk.index.lastScannedAt, currentIndex.lastScannedAt);
  assert.deepStrictEqual(bulk.index.sources, currentIndex.sources);
  assert.deepStrictEqual(bulk.index.skills, currentIndex.skills);
  assert.deepStrictEqual(
    bulk.unchanged.map((source) => source.id),
    ["foreign-source"],
    "a source that was not scanned is named to the user",
  );

  const single = await moduleExports.updateIndexFromSingleSource(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    currentIndex,
    "foreign-source",
    undefined,
    { forceScan: true },
  );
  assert.strictEqual(single, currentIndex);
  assert.strictEqual(fetchCount, 0);

  const legacySingle = await moduleExports.updateSingleSource(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    currentIndex,
    "foreign-source",
  );
  assert.strictEqual(legacySingle.index, currentIndex);
  assert.strictEqual(legacySingle.addedSkills, 0);
  assert.strictEqual(legacySingle.removedSkills, 0);
  assert.strictEqual(fetchCount, 0);

  const duplicateAdd = await moduleExports.addSource(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    currentIndex,
    "https://github.com/octo/foreign-source",
  );
  assert.strictEqual(duplicateAdd.index, currentIndex);
  assert.strictEqual(duplicateAdd.addedSkills, 0);
  assert.strictEqual(fetchCount, 0);
}

async function testRemoveSourceRemovesOnlyIndexedEntries() {
  const { moduleExports, writes } = createModule();
  const currentIndex = {
    version: "1.0.0",
    lastUpdated: "2026-06-20",
    sources: [
      {
        id: "octo-private-resources",
        name: "private-resources",
        url: "https://github.com/octo/private-resources",
        type: "user-added",
        description: "Private",
      },
      {
        id: "octo-public-resources",
        name: "public-resources",
        url: "https://github.com/octo/public-resources",
        type: "user-added",
        description: "Public",
      },
    ],
    skills: [
      {
        name: "private-skill",
        source: "octo-private-resources",
        path: "skills/private-skill",
        categories: [],
        description: "Private skill",
      },
      {
        name: "public-skill",
        source: "octo-public-resources",
        path: "skills/public-skill",
        categories: [],
        description: "Public skill",
      },
    ],
    categories: [],
    bundles: [
      {
        id: "private-bundle",
        name: "Private Bundle",
        source: "octo-private-resources",
        description: "Private bundle",
        skills: ["private-skill"],
      },
    ],
  };

  const result = await moduleExports.removeSource(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    currentIndex,
    "octo-private-resources",
  );

  assert.strictEqual(result.removedSkills, 1);
  assert.deepStrictEqual(
    result.index.sources.map((source) => source.id),
    ["octo-public-resources"],
  );
  assert.deepStrictEqual(
    result.index.skills.map((skill) => skill.name),
    ["public-skill"],
  );
  assert.deepStrictEqual(result.index.bundles, undefined);

  assert.strictEqual(writes.length, 1, "removeSource should persist the index");
  const savedIndex = JSON.parse(writes[0].content);
  assert.deepStrictEqual(
    savedIndex.sources.map((source) => source.id),
    ["octo-public-resources"],
  );
  assert.deepStrictEqual(
    savedIndex.skills.map((skill) => skill.name),
    ["public-skill"],
  );
}

async function testMutationBoundariesRejectMalformedIndexShape() {
  const { moduleExports } = createModule();

  await assert.rejects(
    () =>
      moduleExports.removeSource(
        { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
        {
          version: "1.0.0",
          lastUpdated: "2026-06-20",
          sources: "not-array",
          skills: [],
          categories: [],
        },
        "sample-source",
      ),
    /Cannot remove source sample-source: resource index field "sources" must be an array/,
  );

  await assert.rejects(
    () =>
      moduleExports.addSource(
        { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
        {
          version: "1.0.0",
          lastUpdated: "2026-06-20",
          sources: [],
          skills: "not-array",
          categories: [],
        },
        "https://github.com/octo/private-resources",
      ),
    /Cannot add source: resource index field "skills" must be an array/,
  );
}

async function testSaveSkillIndexSyncsSharedStores() {
  const writes = [];
  let syncedIndex;
  const vscodeStub = {
    Uri: {
      joinPath: (base, ...segments) => ({
        fsPath: path.join(base.fsPath, ...segments),
      }),
    },
    workspace: {
      fs: {
        createDirectory: async () => undefined,
        readFile: async () => {
          throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
        },
        writeFile: async (uri, content) => {
          writes.push({
            path: uri.fsPath,
            content: Buffer.from(content).toString("utf8"),
          });
        },
      },
    },
  };

  const moduleExports = requireTypeScriptModule(
    path.join(__dirname, "..", "src", "skillIndex.ts"),
    {
      vscode: vscodeStub,
      "./gitHubRefSafety": requireTypeScriptModule(
        path.join(__dirname, "..", "src", "gitHubRefSafety.ts"),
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
          syncedIndex = index;
        },
      },
    },
  );

  const index = {
    version: "1.0.0",
    lastUpdated: "2026-06-21",
    sources: [
      {
        id: "octo-public-resources",
        name: "public-resources",
        url: "https://github.com/octo/public-resources",
        type: "user-added",
        description: "Public",
      },
    ],
    skills: [],
    categories: [],
    bundles: [],
  };

  await moduleExports.saveSkillIndex(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    index,
  );

  assert.strictEqual(
    writes.length,
    1,
    "saveSkillIndex should write local index",
  );
  assert.ok(syncedIndex, "saveSkillIndex should sync shared stores");
  assert.deepStrictEqual(
    syncedIndex.sources.map((source) => source.id),
    ["octo-public-resources"],
  );
}

async function testTruncatedTreeFailsExplicitly() {
  const { moduleExports } = createModule();
  global.fetch = async (url) => {
    if (url === "https://api.github.com/repos/octo/huge-resources") {
      return response(200, { default_branch: "main" });
    }

    if (
      url ===
      "https://api.github.com/repos/octo/huge-resources/git/trees/main?recursive=1"
    ) {
      return response(200, {
        truncated: true,
        tree: [{ path: "skills/partial-skill/SKILL.md", type: "blob" }],
      });
    }

    throw new Error(`Unexpected fetch ${url}`);
  };

  await assert.rejects(
    () =>
      moduleExports.addSource(
        { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
        {
          version: "1.0.0",
          lastUpdated: "2026-06-20",
          sources: [],
          skills: [],
          categories: [],
          bundles: [],
        },
        "https://github.com/octo/huge-resources",
      ),
    /GitHub tree response was truncated/,
  );
}

async function testRootResourceLicensePathIsNormalized() {
  const { moduleExports } = createModule();
  const fetchCalls = [];
  global.fetch = async (url, options = {}) => {
    fetchCalls.push(url);

    if (url === "https://api.github.com/repos/octo/root-plugin") {
      return response(200, { default_branch: "main" });
    }

    if (
      url ===
      "https://api.github.com/repos/octo/root-plugin/git/trees/main?recursive=1"
    ) {
      return response(200, {
        tree: [
          { path: "plugin.json", type: "blob" },
          { path: "LICENSE", type: "blob" },
        ],
      });
    }

    if (
      url ===
      "https://raw.githubusercontent.com/octo/root-plugin/main/plugin.json"
    ) {
      return response(
        200,
        JSON.stringify({ name: "Root Plugin", description: "Root plugin" }),
      );
    }

    if (
      url === "https://raw.githubusercontent.com/octo/root-plugin/main/LICENSE"
    ) {
      return response(200, "MIT License\n");
    }

    throw new Error(`Unexpected fetch ${url}`);
  };

  const result = await moduleExports.addSource(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    {
      version: "1.0.0",
      lastUpdated: "2026-06-20",
      sources: [],
      skills: [],
      categories: [],
      bundles: [],
    },
    "https://github.com/octo/root-plugin",
  );

  assert.strictEqual(result.addedSkills, 1);
  assert.strictEqual(result.index.skills[0].license, "MIT");
  assert.ok(
    !fetchCalls.some((url) => url.includes("/main//LICENSE")),
    "Root license fetch should not contain a double slash",
  );
}

/** Serves one repository the way GitHub does; `privateRepo` hides it from raw. */
function fakeRepository(files, { privateRepo = false } = {}) {
  const calls = { api: [], raw: [] };
  const repoUrl = "https://api.github.com/repos/octo/licensed";
  const rawPrefix = "https://raw.githubusercontent.com/octo/licensed/main/";
  const contentsPrefix = `${repoUrl}/contents/`;
  global.fetch = async (url) => {
    const lookup = (filePath) =>
      Object.prototype.hasOwnProperty.call(files, filePath)
        ? response(200, files[filePath])
        : response(404, "Not Found");
    if (url.startsWith(rawPrefix)) {
      const filePath = decodeURIComponent(url.slice(rawPrefix.length));
      calls.raw.push(filePath);
      return privateRepo ? response(404, "Not Found") : lookup(filePath);
    }
    calls.api.push(url);
    if (url === repoUrl) {
      return response(200, { default_branch: "main" });
    }
    if (url === `${repoUrl}/git/trees/main?recursive=1`) {
      return response(200, {
        tree: Object.keys(files).map((filePath) => ({
          path: filePath,
          type: "blob",
        })),
      });
    }
    if (url.startsWith(contentsPrefix)) {
      return lookup(
        decodeURIComponent(url.slice(contentsPrefix.length).split("?")[0]),
      );
    }
    throw new Error(`Unexpected fetch ${url}`);
  };
  return calls;
}

function skillFile(name, extra = "") {
  return `---\nname: ${name}\ndescription: ${name} description\n${extra}---\n# ${name}\n`;
}

const isLicenseRequest = (value) => /LICENSE/.test(value);

async function testAbsentLicenseFilesCostNoRequests() {
  const { moduleExports } = createModule();
  const files = {};
  for (let index = 0; index < 201; index += 1) {
    files[`skills/s${index}/SKILL.md`] = skillFile(`s${index}`);
  }
  const calls = fakeRepository(files);

  const result = await moduleExports.scanRepositoryForSkills(
    "https://github.com/octo/licensed",
    "test-token",
  );

  assert.strictEqual(result.skills.length, 201);
  assert.ok(result.skills.every((skill) => skill.license === undefined));
  assert.strictEqual(calls.raw.filter(isLicenseRequest).length, 0);
  assert.strictEqual(calls.api.filter(isLicenseRequest).length, 0);
  assert.strictEqual(calls.api.length, 2, "repository metadata and tree only");
  assert.strictEqual(calls.raw.length, 201, "one read per SKILL.md");
}

async function testListedLicenseIsReadFromPrivateRepository() {
  const { moduleExports } = createModule();
  const calls = fakeRepository(
    {
      "skills/a/SKILL.md": skillFile("a"),
      "skills/a/LICENSE.txt": "MIT License\n",
      "skills/b/SKILL.md": skillFile("b", "license: see LICENSE.txt\n"),
    },
    { privateRepo: true },
  );

  const result = await moduleExports.scanRepositoryForSkills(
    "https://github.com/octo/licensed",
    "test-token",
  );

  assert.deepStrictEqual(
    result.skills.map((skill) => [skill.name, skill.license]),
    [
      ["a", "MIT"],
      ["b", "see LICENSE.txt"],
    ],
  );
  assert.deepStrictEqual(
    calls.api.filter(isLicenseRequest),
    [
      "https://api.github.com/repos/octo/licensed/contents/skills/a/LICENSE.txt?ref=main",
    ],
    "only the listed license file is read",
  );
}

async function testLicenseHiddenByPathFiltersIsStillFound() {
  for (const filters of [
    { excludePaths: ["skills/a/LICENSE"] },
    { includePaths: ["skills/a/SKILL.md"] },
  ]) {
    const { moduleExports } = createModule();
    fakeRepository({
      "skills/a/SKILL.md": skillFile("a"),
      "skills/a/LICENSE": "Apache License\nVersion 2.0\n",
    });

    const result = await moduleExports.scanRepositoryForSkills(
      "https://github.com/octo/licensed",
      "test-token",
      undefined,
      { id: "octo-licensed", ...filters },
    );

    assert.strictEqual(
      result.skills[0].license,
      "Apache-2.0",
      JSON.stringify(filters),
    );
  }
}

async function testGitStandsInForAnUnusableApi() {
  const { moduleExports, githubResponseModule } = createModule();
  const reads = [];
  githubResponseModule.registerPublicRepoReader({
    readTree: async (target) => {
      reads.push(target);
      return {
        commitSha: "1".repeat(40),
        rootSha: "2".repeat(40),
        branch: target.ref || "trunk",
        truncated: false,
        entries: [
          { path: "skills/a/SKILL.md", sha: "3".repeat(40), type: "blob", mode: "100644" },
          { path: "LICENSE", sha: "4".repeat(40), type: "blob", mode: "100644" },
        ],
      };
    },
  });
  const calls = [];
  global.fetch = async (url) => {
    calls.push(url);
    if (url.startsWith("https://api.github.com/")) {
      return response(403, "API rate limit exceeded", {
        "x-ratelimit-remaining": "0",
        "x-ratelimit-limit": "60",
        "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 600),
      });
    }
    if (url.endsWith("/skills/a/SKILL.md")) {
      return response(200, skillFile("a"));
    }
    if (url.endsWith("/trunk/LICENSE") || url.endsWith("/main/LICENSE")) {
      return response(200, "MIT License\n");
    }
    return response(404, "Not Found");
  };

  const result = await moduleExports.scanRepositoryForSkills(
    "https://github.com/octo/public",
    "test-token",
    "main",
  );
  assert.deepStrictEqual(result.skills.map((skill) => skill.name), ["a"]);
  assert.strictEqual(reads.at(-1).ref, "main");
  assert.ok(!calls.some((url) => url.includes("/contents/")));

  // With the quota already spent, only git reads the repository.
  calls.length = 0;
  const quotaStop = new githubResponseModule.GitHubResponseError("rate-limit", 403, "spent");
  const stopped = await moduleExports.scanRepositoryForSkills(
    "https://github.com/octo/public",
    "test-token",
    "main",
    undefined,
    { quotaStop },
  );
  assert.strictEqual(stopped.skills.length, 1);
  assert.ok(!calls.some((url) => url.startsWith("https://api.github.com/")));

  // A source with a recorded ID keeps its index when the repository changed.
  const indexed = { id: "octo-public", repoId: 7 };
  const scan = () =>
    moduleExports.scanRepositoryForSkills(
      "https://github.com/octo/public",
      "test-token",
      "main",
      indexed,
      { quotaStop },
    );
  let repoId = 8;
  githubResponseModule.registerPublicRepoReader({
    readTree: async () => ({
      commitSha: "1".repeat(40),
      rootSha: "2".repeat(40),
      branch: "main",
      repoId,
      truncated: false,
      entries: [{ path: "skills/a/SKILL.md", sha: "3".repeat(40), type: "blob", mode: "100644" }],
    }),
  });
  await assert.rejects(scan(), (error) => error === quotaStop);
  repoId = 7;
  assert.strictEqual((await scan()).source.repoId, 7);

  // Without git the failure is the API's own.
  githubResponseModule.registerPublicRepoReader(undefined);
  await assert.rejects(
    moduleExports.scanRepositoryForSkills(
      "https://github.com/octo/public",
      "test-token",
      "main",
      undefined,
      { quotaStop },
    ),
    (error) => error === quotaStop,
  );
}

async function testScansReplaceStaleDescriptions() {
  const files = {
    "skills/a/SKILL.md": skillFile("a").replace("a description", "Beta"),
    "skills/ja/SKILL.md": skillFile("ja"),
    "skills/kept/SKILL.md": skillFile("kept"),
    "skills/blank/SKILL.md": "---\nname: blank\n---\n# blank\n",
    "skills/unread/SKILL.md": skillFile("unread"),
    "mcp/tools.json": JSON.stringify({ mcpServers: { a: { command: "x" } } }),
  };
  const previous = () => [
    { name: "a", source: "octo-licensed", path: "skills/a", categories: [], description: "Alpha" },
    {
      name: "ja",
      source: "octo-licensed",
      path: "skills/ja",
      categories: [],
      description: "古い説明です",
    },
    {
      name: "kept",
      source: "octo-licensed",
      path: "skills/kept",
      categories: [],
      description: "old",
      description_ja: "翻訳した説明",
    },
    { name: "blank", source: "octo-licensed", path: "skills/blank", categories: [], description: "Curated" },
    {
      name: "unread",
      source: "octo-licensed",
      path: "skills/unread",
      categories: [],
      description: "Untouched",
      scannedAt: "2026-01-01T00:00:00.000Z",
    },
    // Same name as the MCP server, another kind: must not leak into it.
    { name: "a", source: "octo-licensed", path: "mcp/tools.json", kind: "mcp", categories: [], description: "Hand written MCP notes" },
  ];
  const index = () => ({
    version: "1",
    lastUpdated: "2026-01-01",
    sources: [
      { id: "octo-licensed", name: "licensed", url: "https://github.com/octo/licensed", type: "user-added", branch: "main" },
    ],
    skills: previous(),
    categories: [],
    bundles: [],
  });
  const runs = {
    single: async (api, context) =>
      api.updateIndexFromSingleSource(context, index(), "octo-licensed", undefined, { forceScan: true }),
    all: async (api, context) =>
      (await api.updateIndexFromSourcesWithResult(context, index(), undefined, { forceScan: true })).index,
    tree: async (api, context) =>
      (await api.updateSingleSource(context, index(), "octo-licensed")).index,
    add: async (api, context) =>
      (await api.addSource(context, index(), "https://github.com/octo/licensed")).index,
  };
  for (const [label, run] of Object.entries(runs)) {
    const { moduleExports } = createModule();
    fakeRepository(files);
    const serve = global.fetch;
    global.fetch = async (url, options) =>
      url.includes("skills/unread/SKILL.md")
        ? response(404, "Not Found")
        : serve(url, options);

    const started = Date.now();
    const updated = await run(moduleExports, { globalStorageUri: { fsPath: "D:/tmp/storage" } });
    const byPath = new Map(updated.skills.map((skill) => [skill.path, skill]));

    assert.strictEqual(byPath.get("skills/a").description, "Beta", label);
    assert.strictEqual(byPath.get("skills/ja").description, "ja description", label);
    assert.strictEqual(byPath.get("skills/ja").description_ja, "古い説明です", label);
    assert.strictEqual(byPath.get("skills/kept").description_ja, "翻訳した説明", label);
    assert.strictEqual(byPath.get("skills/blank").description, "Curated", label);
    assert.strictEqual(byPath.get("mcp/tools.json")?.description, "Hand written MCP notes", label);
    assert.ok(Date.parse(byPath.get("skills/a").scannedAt) >= started, label);
    const unread = byPath.get("skills/unread");
    assert.strictEqual(unread?.description, "Untouched", `${label}: a failed read keeps the entry`);
    assert.strictEqual(unread.scannedAt, "2026-01-01T00:00:00.000Z", label);
    assert.ok(updated.skills.every((skill) => !("placeholderDescription" in skill)), label);
  }
}

async function testOnlyCompleteScansAreStamped() {
  const files = {
    "skills/a/SKILL.md": skillFile("a"),
    "bundle.json": JSON.stringify({ id: "b", name: "b", skills: ["a"] }),
  };
  const previous = "2026-01-01T00:00:00.000Z";
  const index = () => ({
    version: "1",
    lastUpdated: "2026-01-01",
    sources: [
      {
        id: "octo-licensed",
        name: "licensed",
        url: "https://github.com/octo/licensed",
        type: "user-added",
        branch: "main",
        completeScanAt: previous,
      },
    ],
    skills: [],
    categories: [],
    bundles: [],
  });
  const runs = {
    single: async (api, context) =>
      api.updateIndexFromSingleSource(context, index(), "octo-licensed", undefined, { forceScan: true }),
    all: async (api, context) =>
      (await api.updateIndexFromSourcesWithResult(context, index(), undefined, { forceScan: true })).index,
    tree: async (api, context) =>
      (await api.updateSingleSource(context, index(), "octo-licensed")).index,
    add: async (api, context) =>
      (await api.addSource(context, index(), "https://github.com/octo/licensed")).index,
  };
  for (const [label, run] of Object.entries(runs)) {
    for (const unreadable of [undefined, "bundle.json", "skills/a/SKILL.md"]) {
      // A source whose only resource cannot be read fails the scan outright.
      const tree = { ...files, "skills/b/SKILL.md": skillFile("b") };
      const { moduleExports } = createModule();
      fakeRepository(tree);
      const serve = global.fetch;
      global.fetch = async (url, options) =>
        unreadable && url.includes(unreadable)
          ? response(404, "Not Found")
          : serve(url, options);

      const started = Date.now();
      const updated = await run(moduleExports, { globalStorageUri: { fsPath: "D:/tmp/storage" } });
      const stamp = updated.sources.find((source) => source.id === "octo-licensed").completeScanAt;
      if (unreadable === "bundle.json") {
        // A partial listing drops the stamp, so catalog entries can come back.
        assert.strictEqual(stamp, undefined, `${label} ${unreadable}`);
      } else if (unreadable) {
        assert.strictEqual(stamp, previous, `${label} ${unreadable}`);
      } else {
        assert.ok(Date.parse(stamp) >= started, label);
      }
    }
  }

  // A registry listing that reports more rows than it returned is partial.
  const { moduleExports } = createModule();
  const row = { n: "a", i: "skills/a" };
  assert.ok(!moduleExports.parseSearchIndex({ t: 1, s: [row] }, "o", "r", "main").incomplete);
  assert.ok(moduleExports.parseSearchIndex({ t: 2, s: [row] }, "o", "r", "main").incomplete);
  assert.ok(moduleExports.parseSearchIndex({}, "o", "r", "main").incomplete);
  const listed = { name: "a", path: "skills/a" };
  assert.ok(!moduleExports.parseRegistryJson({ total: 1, skills: [listed] }, "o", "r", "main").incomplete);
  assert.ok(
    moduleExports.parseRegistryJson(
      { skills: Array.from({ length: 5001 }, () => listed) },
      "o",
      "r",
      "main",
    ).incomplete,
  );
}

async function testUnreadableIndexIsNotOverwrittenByAnOlderCopy() {
  const { moduleExports, writes, skillIndexStub } = createModule();
  fakeRepository({ "skills/a/SKILL.md": skillFile("a") });
  skillIndexStub.loadSkillIndex = async () => {
    throw Object.assign(new SyntaxError("Unexpected end"), {
      localIndexPath: "D:/tmp/storage/skill-index.json",
    });
  };
  skillIndexStub.LocalSkillIndexProtectedError = class extends Error {
    constructor(indexPath) {
      super(indexPath);
      this.name = "LocalSkillIndexProtectedError";
    }
  };
  await assert.rejects(
    moduleExports.updateIndexFromSingleSource(
      { globalStorageUri: { fsPath: "D:/tmp/storage" } },
      {
        version: "1",
        lastUpdated: "2026-01-01",
        sources: [
          { id: "octo-licensed", name: "l", url: "https://github.com/octo/licensed", type: "user-added", branch: "main" },
        ],
        skills: [],
        categories: [],
      },
      "octo-licensed",
      undefined,
      { forceScan: true },
    ),
    (error) => error.name === "LocalSkillIndexProtectedError",
  );
  assert.strictEqual(writes.length, 0);
}

async function testSsoLimitDefersOnlyThatOwner() {
  const { moduleExports } = createModule();
  const calls = [];
  const ssoHeaders = {
    "x-github-sso":
      "required; url=https://github.com/enterprises/ms/sso?authorization_request=X",
    "x-ratelimit-remaining": "4000",
    "x-ratelimit-limit": "5000",
  };
  global.fetch = async (url, options = {}) => {
    const auth = Boolean(options.headers?.Authorization);
    calls.push(`${auth ? "auth" : "anon"} ${url}`);
    if (url.startsWith("https://api.github.com/repos/Sso-Org/")) {
      return auth
        ? response(403, "Resource protected by organization SAML enforcement.", ssoHeaders)
        : response(403, "API rate limit exceeded", {
            "x-ratelimit-remaining": "0",
            "x-ratelimit-limit": "60",
            "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 600),
          });
    }
    if (url === "https://api.github.com/repos/octo/other") {
      return response(200, { default_branch: "main" });
    }
    if (url === "https://api.github.com/repos/octo/other/git/trees/main?recursive=1") {
      return response(200, { tree: [{ path: "skills/x/SKILL.md", type: "blob" }] });
    }
    if (url === "https://raw.githubusercontent.com/octo/other/main/skills/x/SKILL.md") {
      return response(200, "---\nname: x\ndescription: X\n---\n# X\n");
    }
    throw new Error(`Unexpected fetch ${url}`);
  };
  const source = (id, url) => ({ id, name: id, url, type: "official", branch: "main" });
  const result = await moduleExports.updateIndexFromSourcesWithResult(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    {
      version: "1.0.0",
      lastUpdated: "2026-06-20",
      sources: [
        source("first", "https://github.com/Sso-Org/first"),
        source("other", "https://github.com/octo/other"),
        source("second", "https://github.com/Sso-Org/second"),
      ],
      skills: [],
      categories: [],
      bundles: [],
    },
    undefined,
    { forceScan: true },
  );
  assert.deepStrictEqual(result.succeeded.map((s) => s.id), ["other"]);
  assert.deepStrictEqual(result.failures.map((f) => f.entry.id), ["first"]);
  assert.deepStrictEqual(result.skipped.map((s) => s.id), ["second"]);
  assert.strictEqual(result.failures[0].error.rootCauseOwner, "sso-org");
  assert.ok(
    calls.every((call) => !call.includes("Sso-Org/second")),
    "the deferred owner's other source is not requested",
  );
}

async function testSuppliedResourceKindsCoversIndexUpdaterImports() {
  const { resourceKindsModule } = createModule();
  const importedNames = collectResourceKindsImportNames();
  assert.ok(
    importedNames.length > 0,
    "src/indexUpdater.ts should import named bindings from ./resourceKinds",
  );
  const missing = importedNames.filter(
    (name) => resourceKindsModule[name] === undefined,
  );
  assert.deepStrictEqual(
    missing,
    [],
    `./resourceKinds supplied to src/indexUpdater.ts is missing: ${missing.join(", ")}`,
  );
}

async function testExternalRegistryParsersBuildNormalizedSkills() {
  const { moduleExports } = createModule();
  const searchResult = moduleExports.parseSearchIndex(
    {
      s: [
        {
          n: " Demo ",
          i: " skills/demo ",
          d: " Description ",
          c: "dev",
          g: ["one", 7, "two"],
          r: "<img src=https://example.test/x>",
        },
        { n: "Missing path" },
        "bad row",
      ],
    },
    "owner",
    "search-repo",
    "main",
  );
  assert.deepStrictEqual(
    { ...searchResult.skills[0] },
    {
      name: "Demo",
      source: "owner-search-repo",
      path: "skills/demo",
      categories: ["development", "one", "two"],
      description: "Description",
      stars: undefined,
    },
  );
  assert.strictEqual(searchResult.skills.length, 1);

  const registryResult = moduleExports.parseRegistryJson(
    {
      skills: [
        {
          name: " Registry Demo ",
          install_path: " registry/demo ",
          description: 42,
          category: "tools",
          tags: ["one", "one", "two"],
          stars: 9.8,
        },
        { name: [], path: "invalid" },
      ],
    },
    "owner",
    "registry-repo",
    "main",
  );
  assert.deepStrictEqual(
    { ...registryResult.skills[0] },
    {
      name: "Registry Demo",
      source: "owner-registry-repo",
      path: "registry/demo",
      categories: ["tools", "one", "two"],
      description: "",
      stars: 9,
    },
  );
  assert.strictEqual(registryResult.skills.length, 1);
}

async function testScannedSkillsCarryInvocationMetadata() {
  const { moduleExports } = createModule();
  const files = {
    "skills/manual/SKILL.md":
      "---\nname: manual\ndescription: Manual one\ndisable-model-invocation: true\nargument-hint: <topic>\ncontext: fork\n---\n# Manual\n",
    "skills/wordy/SKILL.md": `---\nname: wordy\ndescription: Wordy one\nargument-hint: ${"w".repeat(5000)}\n---\n# Wordy\n`,
    "skills/model/SKILL.md":
      "---\nname: model\ndescription: Model one\nuser-invocable: false\n---\n# Model\n",
    "skills/plain/SKILL.md":
      "---\nname: plain\ndescription: Plain one\n---\n# Plain\n",
    "skills/bare/SKILL.md": "# Bare skill\n\nNo frontmatter here.\n",
    ".github/agents/helper.agent.md":
      "---\nname: helper\ndescription: Helper agent\ndisable-model-invocation: true\n---\n# Helper\n",
  };
  global.fetch = async (url) => {
    if (url === "https://api.github.com/repos/octo/invocation-source") {
      return response(200, { default_branch: "main" });
    }
    if (
      url ===
      "https://api.github.com/repos/octo/invocation-source/git/trees/main?recursive=1"
    ) {
      return response(200, {
        tree: Object.keys(files).map((filePath) => ({
          path: filePath,
          type: "blob",
        })),
      });
    }
    const rawPrefix =
      "https://raw.githubusercontent.com/octo/invocation-source/main/";
    if (url.startsWith(rawPrefix)) {
      const body = files[url.slice(rawPrefix.length)];
      return body === undefined ? response(404, "") : response(200, body);
    }
    throw new Error(`Unexpected fetch ${url}`);
  };

  const result = await moduleExports.addSource(
    { globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") } },
    {
      version: "1.0.0",
      lastUpdated: "2026-06-20",
      sources: [],
      skills: [],
      categories: [],
      bundles: [],
    },
    "https://github.com/octo/invocation-source",
  );

  const byName = new Map(
    result.index.skills.map((skill) => [skill.name, skill]),
  );
  assert.strictEqual(byName.get("manual").invocation, "explicitOnly");
  assert.strictEqual(byName.get("manual").argumentHint, "<topic>");
  assert.strictEqual(byName.get("manual").context, "fork");
  assert.strictEqual(
    byName.get("wordy").argumentHint.length,
    200,
    "a remote SKILL.md cannot store an unbounded argument hint in the index",
  );
  assert.strictEqual(byName.get("model").invocation, "modelOnly");
  assert.strictEqual(
    byName.get("plain").invocation,
    "auto",
    "a plain skill stores auto so it is not mistaken for an unfetched entry",
  );
  assert.strictEqual(byName.get("plain").argumentHint, undefined);
  assert.strictEqual(byName.get("plain").context, undefined);
  assert.strictEqual(
    byName.get("bare").invocation,
    "auto",
    "a skill without frontmatter is a plain skill",
  );
  const agent = byName.get("helper");
  assert.ok(agent, "the agent file should be indexed");
  assert.strictEqual(
    agent.invocation,
    undefined,
    "only skills carry an invocation mode",
  );
}

async function runEmptyScanUpdate(treePaths, bulk = false) {
  const { moduleExports, writes } = createModule();
  global.fetch = async (url) => {
    if (url === "https://api.github.com/repos/octo/emptied") {
      return response(200, { default_branch: "main" });
    }
    if (
      url ===
      "https://api.github.com/repos/octo/emptied/git/trees/main?recursive=1"
    ) {
      return response(200, {
        tree: treePaths.map((item) => ({ path: item, type: "blob" })),
      });
    }
    return response(404, "Not Found");
  };
  const index = {
    version: "1.0.0",
    lastUpdated: "2026-06-20",
    sources: [
      {
        id: "emptied",
        name: "Emptied",
        url: "https://github.com/octo/emptied",
        type: "official",
        branch: "main",
        description: "Emptied",
      },
    ],
    skills: [
      {
        kind: "skill",
        name: "old",
        source: "emptied",
        path: "skills/old",
        categories: [],
        description: "Old",
      },
    ],
    categories: [],
    bundles: [],
  };
  const context = {
    globalStorageUri: { fsPath: path.join("D:", "tmp", "storage") },
  };

  if (bulk) {
    const result = await moduleExports.updateIndexFromSourcesWithResult(
      context,
      index,
      undefined,
      { forceScan: true },
    );
    return { result, writes };
  }
  try {
    await moduleExports.updateIndexFromSingleSource(
      context,
      index,
      "emptied",
      undefined,
      { forceScan: true },
    );
  } catch (error) {
    return { error, writes };
  }
  assert.fail("the empty scan should have been refused");
}

async function testLastingEmptyScanIsStampedAndPersistent() {
  const { error, writes } = await runEmptyScanUpdate(["README.md"]);

  assert.strictEqual(error.kind, "empty-scan");
  assert.strictEqual(
    writes.filter((write) => write.path === "skill-index.json").length,
    1,
    "a lasting empty result refreshes freshness so it is not retried as stale",
  );
  assert.ok(
    error.indexAfterFailure,
    "the stamped index travels with the error so a batch cannot overwrite it",
  );
}

async function testUnreadableCandidatesAreTransientAndNotStamped() {
  const { error, writes } = await runEmptyScanUpdate(["skills/demo/SKILL.md"]);

  assert.strictEqual(error.kind, "empty-scan-unverified");
  assert.strictEqual(
    writes.filter((write) => write.path === "skill-index.json").length,
    0,
    "unreadable candidates must stay stale until a scan can read them",
  );
}

async function testBulkRefreshReportsUnreadableCandidatesAsFailure() {
  const lasting = await runEmptyScanUpdate(["README.md"], true);
  assert.strictEqual(lasting.result.failures.length, 0);
  assert.strictEqual(lasting.result.succeeded.length, 1);

  const unreadable = await runEmptyScanUpdate(["skills/demo/SKILL.md"], true);
  assert.strictEqual(unreadable.result.failures.length, 1);
  assert.strictEqual(
    unreadable.result.failures[0].error.kind,
    "empty-scan-unverified",
  );
  assert.strictEqual(
    unreadable.result.index.skills.length,
    1,
    "the existing resources are kept",
  );
}

async function main() {
  await testPrivateSourceUsesContentsFallback();
  await testPublicRawDoesNotAttachToken();
  await testFullUpdateStopsAfterRateLimit();
  await testFullUpdateScansOldestSourceFirst();
  await testSingleSourceProgressAdvancesAfterScan();
  await testLastingEmptyScanIsStampedAndPersistent();
  await testUnreadableCandidatesAreTransientAndNotStamped();
  await testBulkRefreshReportsUnreadableCandidatesAsFailure();
  await testForeignScannerIsNotExecutedOrStamped();
  await testRemoveSourceRemovesOnlyIndexedEntries();
  await testMutationBoundariesRejectMalformedIndexShape();
  await testSaveSkillIndexSyncsSharedStores();
  await testTruncatedTreeFailsExplicitly();
  await testRootResourceLicensePathIsNormalized();
  await testAbsentLicenseFilesCostNoRequests();
  await testListedLicenseIsReadFromPrivateRepository();
  await testLicenseHiddenByPathFiltersIsStillFound();
  await testSsoLimitDefersOnlyThatOwner();
  await testGitStandsInForAnUnusableApi();
  await testScansReplaceStaleDescriptions();
  await testOnlyCompleteScansAreStamped();
  await testUnreadableIndexIsNotOverwrittenByAnOlderCopy();
  await testScannedSkillsCarryInvocationMetadata();
  await testSuppliedResourceKindsCoversIndexUpdaterImports();
  await testExternalRegistryParsersBuildNormalizedSkills();
  console.log("PASS index updater private source auth");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
