#!/usr/bin/env node

// Upstream rename/removal resolution, the once-only missing notice and the
// API quota stop. No network: GitHub responses are stubbed.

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
    return originalLoad(request, parent, isMain);
  };
  try {
    loadedModule._compile(transpiled.outputText, filePath);
  } finally {
    Module._load = originalLoad;
  }
  return loadedModule.exports;
}

const src = path.join(__dirname, "..", "src");
const gitHubRefSafety = requireTypeScriptModule(
  path.join(src, "gitHubRefSafety.ts"),
);
const noNetwork = async () => {
  throw new Error("unexpected network request");
};
const moves = requireTypeScriptModule(path.join(src, "upstreamMoves.ts"), {
  "./githubFetch": { fetchGitHubWithOptionalAuthRetry: noNetwork },
  "./gitHubRefSafety": gitHubRefSafety,
});
const installed = requireTypeScriptModule(
  path.join(src, "installedUpstream.ts"),
  {
    "./upstreamMoves": moves,
    "./resourceRevision": { parseSourceRevision: () => undefined },
  },
);
const notices = requireTypeScriptModule(
  path.join(src, "missingResourceNotices.ts"),
);
const githubFetch = requireTypeScriptModule(
  path.join(src, "githubFetch.ts"),
  {
    "./githubAuth": { resolveGitHubTokenAfterFailure: async () => undefined },
    "./githubCredentialBlocklist": {},
    "./githubResponse": requireTypeScriptModule(
      path.join(src, "githubResponse.ts"),
    ),
    "./logger": { logger: { info() {}, warn() {}, error() {} } },
  },
);

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const bundled = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "..", "resources", "skill-index.json"),
    "utf8",
  ),
);
const redirects = moves.parseBundledRedirects(bundled.redirects);
const agentSkills = redirects.filter(
  (entry) => entry.source === "aktsmm-Agent-Skills",
);

function respond(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    json: async () => body,
  };
}

/** Routes the stubbed requests by substring; unmatched URLs are 404. */
function router(routes) {
  return async (url) => {
    const hit = routes.find(([needle]) => url.includes(needle));
    return hit ? respond(200, hit[1]) : respond(404, {});
  };
}

const location = {
  owner: "o",
  repo: "r",
  ref: "main",
  path: "skills/old",
  sourceId: "src",
  installedAt: "2026-01-01T00:00:00Z",
};

test("redirect paths that leave the repository are rejected", () => {
  for (const value of [
    "../x",
    "a/../b",
    "/abs",
    "C:/x",
    "a\\b",
    "a//b",
    "a\u0000b",
    "",
    42,
  ]) {
    assert.strictEqual(moves.normalizeRedirectPath(value), undefined, String(value));
  }
  assert.strictEqual(moves.normalizeRedirectPath("a/b/SKILL.md"), "a/b");
});

test("a redirect file needs version 1 and drops malformed entries", () => {
  const entry = { from: "a", to: "b", date: "2026-01-01" };
  assert.deepStrictEqual(
    moves.parseSkillRedirectsFile({ version: 2, redirects: [entry] }),
    [],
  );
  assert.deepStrictEqual(
    moves.parseSkillRedirectsFile({
      version: 1,
      redirects: [entry, { from: "a", to: "../b", date: "2026-01-01" }, { from: "a", to: "c" }],
    }),
    [entry],
  );
});

test("the bundled swap moves each install once, never chained", () => {
  const before = "2026-12-01T00:00:00Z";
  assert.strictEqual(
    moves.followRedirects(agentSkills, "project-workspace", before),
    "poc-workspace",
  );
  assert.strictEqual(
    moves.followRedirects(agentSkills, "customer-workspace", before),
    "project-workspace",
  );
  assert.strictEqual(
    moves.followRedirects(agentSkills, "project-workspace", "2026-12-20T00:00:00Z"),
    undefined,
    "an install made after the rename already has the new skill",
  );
});

test("declared, git history and removed are reported in that order", async () => {
  const declared = await moves.resolveUpstreamStatus(location, [], {
    request: router([
      ["skill-redirects.json", { version: 1, redirects: [{ from: "skills/old", to: "skills/new", date: "2026-02-01" }] }],
      ["/contents/skills/old", []],
    ]),
  });
  assert.deepStrictEqual(declared, {
    kind: "renamed",
    to: "skills/new",
    via: "declaration",
    pathReused: true,
  });

  const sha = "a".repeat(40);
  const history = await moves.resolveUpstreamStatus(location, [], {
    request: router([
      ["/commits?sha=", [{ sha }]],
      [`/commits/${sha}`, { files: [{ status: "renamed", previous_filename: "skills/old/SKILL.md", filename: "skills/moved/SKILL.md" }] }],
    ]),
  });
  assert.strictEqual(history.kind, "renamed");
  assert.strictEqual(history.to, "skills/moved");
  assert.strictEqual(history.via, "history");

  const removed = await moves.resolveUpstreamStatus(location, [], {
    request: router([
      ["/commits?sha=", [{ sha }]],
      [`/commits/${sha}`, { files: [] }],
    ]),
  });
  assert.deepStrictEqual(removed, {
    kind: "removed",
    commitUrl: `https://github.com/o/r/commit/${sha}`,
  });

  const offline = await moves.resolveUpstreamStatus(location, [], {
    request: noNetwork,
  });
  assert.deepStrictEqual(offline, { kind: "unknown" });
});

test("an unregistered source is reported and a changed name holds the install", async () => {
  const options = { resolveBranch: async () => "main", request: noNetwork };
  const index = { sources: [], redirects: [] };
  const meta = { name: "demo", source: "gone", remotePath: "skills/demo" };
  assert.strictEqual(
    await installed.getInstalledUpstreamStatus(index, meta, options),
    "unregistered",
  );
  assert.strictEqual(
    await installed.findReassignment(index, meta, "other-skill", options),
    "other-skill",
  );
  assert.strictEqual(
    await installed.findReassignment(index, meta, "Demo", options),
    undefined,
  );
});

test("a missing item is warned about once across startups", () => {
  const item = { name: "demo", source: "s", remotePath: "skills/demo/" };
  const first = notices.selectUnnoticedMissing([item, item], undefined);
  assert.strictEqual(first.length, 1);
  const stored = notices.addNoticedMissing(undefined, first);
  assert.deepStrictEqual(
    notices.selectUnnoticedMissing(
      [{ ...item, remotePath: "skills\\demo" }],
      stored,
    ),
    [],
  );
});

test("bulk work stops only while the observed quota is nearly spent", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  const reset = Math.floor(now / 1000) + 600;
  const response = (remaining) => ({
    headers: new Headers({
      "x-ratelimit-remaining": String(remaining),
      "x-ratelimit-limit": "5000",
      "x-ratelimit-reset": String(reset),
    }),
  });
  githubFetch.resetGitHubQuota();
  githubFetch.recordGitHubQuota("https://api.github.com/repos/o/r", response(51), now);
  assert.strictEqual(githubFetch.getLowGitHubQuota(now), undefined);
  githubFetch.recordGitHubQuota("https://api.github.com/repos/o/r", response(50), now);
  assert.deepStrictEqual(githubFetch.getLowGitHubQuota(now), {
    resetAt: new Date(reset * 1000).toISOString(),
  });
  assert.strictEqual(
    githubFetch.getLowGitHubQuota(now + 6 * 60 * 1000),
    undefined,
    "an old reading expires so the next request can refresh it",
  );
  githubFetch.resetGitHubQuota();
  githubFetch.recordGitHubQuota("https://api.github.com/search/code", response(0), now);
  assert.strictEqual(githubFetch.getLowGitHubQuota(now), undefined);
  githubFetch.recordGitHubQuota("https://api.github.com/repos/o/r", response(4000), now, true);
  githubFetch.recordGitHubQuota("https://api.github.com/repos/o/r", response(1), now, false);
  assert.strictEqual(
    githubFetch.getLowGitHubQuota(now),
    undefined,
    "an anonymous fallback must not override the signed-in reading",
  );
  githubFetch.resetGitHubQuota();
  githubFetch.recordGitHubQuota("https://api.github.com/repos/o/r", response(0), now, false);
  assert.ok(githubFetch.getLowGitHubQuota(now));
  assert.strictEqual(
    githubFetch.getLowGitHubQuota(now, true),
    undefined,
    "after an SSO deferral the anonymous reading does not stop signed-in sources",
  );
});

test("upstream names cannot put links into notifications", () => {
  const text = notices.describeUnresolvedResource(
    "demo",
    { kind: "renamed", to: "[open](command:x)", via: "declaration", pathReused: false },
    false,
  );
  assert.doesNotMatch(text, /\]\(command:/);
});

(async () => {
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`PASS ${name}`);
    } catch (error) {
      console.error(`FAIL ${name}`);
      throw error;
    }
  }
  console.log("Upstream move tests passed");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
