#!/usr/bin/env node

// The git stand-in for an unusable GitHub API: run against a real local
// repository (no network) with the real git, and against a fake git process.

const assert = require("assert");
const childProcess = require("child_process");
const { EventEmitter } = require("events");
const fs = require("fs");
const Module = require("module");
const os = require("os");
const path = require("path");
const ts = require("typescript");

function requireTypeScriptModule(filePath, stubs = {}) {
  const transpiled = ts.transpileModule(fs.readFileSync(filePath, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
    fileName: filePath,
  });
  const loaded = new Module(filePath, module);
  loaded.filename = filePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(filePath));
  const originalLoad = Module._load;
  Module._load = (request, parent, isMain) =>
    Object.prototype.hasOwnProperty.call(stubs, request)
      ? stubs[request]
      : originalLoad(request, parent, isMain);
  try {
    loaded._compile(transpiled.outputText, filePath);
  } finally {
    Module._load = originalLoad;
  }
  return loaded.exports;
}

const src = path.join(__dirname, "..", "src");
const githubResponse = requireTypeScriptModule(path.join(src, "githubResponse.ts"));
const git = requireTypeScriptModule(path.join(src, "gitSnapshot.ts"));
const revision = requireTypeScriptModule(path.join(src, "resourceRevision.ts"), {
  "./githubResponse": githubResponse,
  "./githubFetch": { fetchGitHubWithOptionalAuthRetry: async () => undefined },
  "./gitHubRefSafety": requireTypeScriptModule(path.join(src, "gitHubRefSafety.ts")),
});

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "rn-git-test-"));
const sha = (char) => char.repeat(40);

function makeFixture() {
  const dir = path.join(temp, "fixture");
  fs.mkdirSync(path.join(dir, "skills", "demo"), { recursive: true });
  const run = (...args) =>
    childProcess
      .execFileSync("git", ["-C", dir, ...args], {
        env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
        stdio: ["pipe", "pipe", "ignore"],
      })
      .toString()
      .trim();
  childProcess.execFileSync("git", ["init", "--quiet", "-b", "trunk", dir]);
  run("config", "user.email", "test@example.invalid");
  run("config", "user.name", "test");
  run("config", "core.autocrlf", "false");
  run("config", "commit.gpgsign", "false");
  fs.writeFileSync(path.join(dir, "skills", "demo", "SKILL.md"), "---\nname: demo\n---\n");
  fs.writeFileSync(path.join(dir, "LICENSE"), "MIT\n");
  run("add", "-A");
  const linkBlob = childProcess
    .execFileSync("git", ["-C", dir, "hash-object", "-w", "--stdin"], {
      input: "skills/demo",
    })
    .toString()
    .trim();
  run("update-index", "--add", "--cacheinfo", `120000,${linkBlob},link`);
  run("update-index", "--add", "--cacheinfo", `160000,${sha("a")},vendor`);
  run("commit", "--quiet", "-m", "first");
  const first = run("rev-parse", "HEAD");
  fs.writeFileSync(path.join(dir, "skills", "demo", "extra.md"), "more\n");
  run("add", "skills/demo/extra.md");
  run("commit", "--quiet", "-m", "second");
  return { dir, run, first };
}

/** The real git, pointed at the fixture instead of github.com. */
function localSpawn(fixture, calls) {
  return (command, args, options) => {
    calls.push({ args, env: options.env });
    return childProcess.spawn(
      command,
      args.map((arg) =>
        arg === "https://github.com/acme/tools.git"
          ? fixture.dir
          : arg === "protocol.https.allow=always"
            ? "protocol.file.allow=always"
            : arg,
      ),
      options,
    );
  };
}

/** The public repository page, as far as the identity check reads it. */
function pageFetch(options = {}) {
  return async (url) => {
    const state = typeof options === "function" ? options() : options;
    const { id = 7, nwo = url.replace("https://github.com/", ""), status = 200 } = state;
    return new Response(
      `<meta name="octolytics-dimension-repository_id" content="${id}" />` +
        `<meta name="octolytics-dimension-repository_nwo" content="${nwo}" />`,
      { status },
    );
  };
}

async function testParityWithRealRepository(fixture) {
  const calls = [];
  const workspace = path.join(temp, "parity");
  fs.mkdirSync(workspace);
  const reader = git.createGitSnapshotReader({
    spawn: localSpawn(fixture, calls),
    fetch: pageFetch(),
    tempDirectory: workspace,
  });
  const snapshot = await reader.readTree({ owner: "acme", repo: "tools" });
  assert.strictEqual(snapshot.repoId, 7);
  assert.strictEqual(snapshot.branch, "trunk", "the default branch comes from HEAD");
  assert.strictEqual(snapshot.commitSha, fixture.run("rev-parse", "HEAD"));
  assert.strictEqual(snapshot.rootSha, fixture.run("rev-parse", "HEAD^{tree}"));
  assert.strictEqual(snapshot.truncated, false);
  const byPath = new Map(snapshot.entries.map((entry) => [entry.path, entry]));
  assert.deepStrictEqual([...byPath.keys()].sort(), [
    "LICENSE",
    "link",
    "skills",
    "skills/demo",
    "skills/demo/SKILL.md",
    "skills/demo/extra.md",
    "vendor",
  ]);
  for (const [entryPath, entry] of byPath) {
    if (entryPath !== "vendor") {
      assert.strictEqual(entry.sha, fixture.run("rev-parse", `HEAD:${entryPath}`), entryPath);
    }
  }
  assert.deepStrictEqual(
    ["skills", "LICENSE", "link", "vendor"].map((name) => [
      byPath.get(name).type,
      byPath.get(name).mode,
    ]),
    [
      ["tree", "040000"],
      ["blob", "100644"],
      ["blob", "120000"],
      ["commit", "160000"],
    ],
    "entries are shaped like the Git Trees API",
  );
  assert.strictEqual(await reader.readDefaultBranch("acme", "tools"), "trunk");
  assert.deepStrictEqual(fs.readdirSync(workspace), [], "temporary folders are removed");

  const spawned = calls.length;
  await reader.readTree({ owner: "acme", repo: "tools" });
  assert.strictEqual(calls.length, spawned, "a snapshot is reused for a short while");
}

function testNoCredentialsOrRewrites() {
  const home = path.join(temp, "hostile-home");
  fs.mkdirSync(home);
  fs.writeFileSync(
    path.join(home, ".gitconfig"),
    [
      '[url "git@github.com:"]',
      "\tinsteadOf = https://github.com/",
      "[http]",
      "\textraHeader = Authorization: Bearer SECRET",
      "[credential]",
      "\thelper = store",
      "",
    ].join("\n"),
  );
  const empty = path.join(temp, "empty-home");
  fs.mkdirSync(empty);
  const env = git.buildGitEnvironment(
    {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      GIT_CONFIG_PARAMETERS: "'http.extraheader=Authorization: SECRET'",
      GIT_ASKPASS: "askpass",
      SSH_ASKPASS: "askpass",
      GIT_DIR: home,
    },
    empty,
  );
  assert.strictEqual(env.HOME, empty);
  assert.strictEqual(env.GIT_ASKPASS, undefined);
  assert.strictEqual(env.SSH_ASKPASS, undefined);
  assert.strictEqual(env.GIT_DIR, undefined);
  assert.strictEqual(env.GIT_CONFIG_PARAMETERS, undefined);
  const read = (...args) =>
    childProcess.spawnSync("git", [...git.gitSafetyArguments(), ...args], {
      env,
      cwd: empty,
      encoding: "utf8",
    }).stdout.trim();
  assert.strictEqual(
    read("ls-remote", "--get-url", "https://github.com/o/r.git"),
    "https://github.com/o/r.git",
  );
  assert.strictEqual(read("config", "--get-all", "http.extraheader"), "");
  assert.strictEqual(read("config", "--get", "credential.helper"), "");
}

/** A git that answers from a script, so failures can be staged. */
function fakeSpawn(respond, calls) {
  return (command, args, options) => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = { resume: () => undefined };
    child.kill = () => {
      calls.push({ killed: true });
      setImmediate(() => child.emit("close", null));
    };
    calls.push({ command, args, env: options.env });
    const reply = respond(args);
    if (reply !== "hang") {
      setImmediate(() => {
        if (reply.error) {
          child.emit("error", reply.error);
          return;
        }
        if (reply.stdout) {
          child.stdout.emit("data", Buffer.from(reply.stdout));
        }
        child.emit("close", reply.code ?? 0);
      });
    }
    return child;
  };
}

async function testConnectionSettingsAndFailures() {
  const workspace = path.join(temp, "failures");
  fs.mkdirSync(workspace);
  const make = (respond, calls, extra = {}) =>
    git.createGitSnapshotReader({
      spawn: fakeSpawn(respond, calls),
      fetch: pageFetch(),
      tempDirectory: workspace,
      env: { PATH: process.env.PATH },
      ...extra,
    });
  const target = { owner: "acme", repo: "tools", ref: "main" };

  // Only proxy and CA settings are carried over from the user's configuration.
  let calls = [];
  const logs = [];
  await make(
    (args) =>
      args[0] === "config"
        ? {
            stdout:
              "http.proxy\nhttp://u:pw@proxy:8080\0http.extraheader\nAuthorization: SECRET\0http.https://github.com/.sslcainfo\nC:/ca.pem\0http.cookiefile\nC:/c\0",
          }
        : args.includes("fetch")
          ? { code: 128 }
          : {},
    calls,
    { log: (message) => logs.push(message) },
  ).readTree(target);
  const fetch = calls.find((call) => call.args?.includes("fetch"));
  assert.strictEqual(fetch.env.GIT_CONFIG_COUNT, "2");
  assert.deepStrictEqual(
    [fetch.env.GIT_CONFIG_KEY_0, fetch.env.GIT_CONFIG_KEY_1],
    ["http.proxy", "http.https://github.com/.sslcainfo"],
  );
  assert.ok(!fetch.args.join(" ").includes("pw@"), "no secret on the command line");
  assert.ok(fetch.args.includes("credential.helper="));
  assert.ok(fetch.args.includes("http.followRedirects=false"));
  assert.ok(!logs.join("\n").includes("pw@") && logs.join("\n").includes("exit-128"));

  // A path synced from another machine must not disable the fallback.
  assert.strictEqual(
    git.chooseGitPath(["C:\\missing\\git.exe", process.execPath]),
    process.execPath,
  );
  assert.strictEqual(git.chooseGitPath(path.join(temp, "missing-git")), undefined);
  assert.strictEqual(git.chooseGitPath("git-on-path"), "git-on-path");
  assert.strictEqual(git.chooseGitPath(null), undefined);

  // The configured git is used for every command, read when it is needed.
  let configured = "first-git";
  calls = [];
  const configuredReader = make(() => ({ code: 128 }), calls, {
    gitPath: () => configured,
  });
  await configuredReader.readTree(target);
  configured = "";
  await configuredReader.readTree({ ...target, ref: "other" });
  assert.deepStrictEqual(
    [...new Set(calls.map((call) => call.command))],
    ["first-git", "git"],
  );

  // Git missing, a private repository and a listing that is not understood.
  for (const respond of [
    () => ({ error: Object.assign(new Error("x"), { code: "ENOENT" }) }),
    (args) => (args.includes("fetch") ? { code: 128 } : {}),
    (args) =>
      args.includes("rev-parse")
        ? { stdout: `${sha("1")}\n${sha("2")}\n` }
        : args.includes("ls-tree")
          ? { stdout: "garbage\0" }
          : {},
  ]) {
    assert.strictEqual(await make(respond, []).readTree(target), undefined);
  }
  assert.strictEqual(
    await git
      .createGitSnapshotReader({
        gitPath: "resource-ninja-no-such-git",
        fetch: pageFetch(),
        tempDirectory: workspace,
      })
      .readTree(target),
    undefined,
  );

  // Names that could be read as options or other URLs never reach git.
  calls = [];
  const reader = make(() => ({}), calls);
  for (const bad of [
    { owner: "-x", repo: "tools", ref: "main" },
    { owner: "acme", repo: "..", ref: "main" },
    { owner: "acme/other", repo: "tools", ref: "main" },
    { owner: "acme", repo: "tools", ref: "--upload-pack=x" },
    { owner: "acme", repo: "tools", ref: "a..b" },
    { owner: "acme", repo: "tools", ref: "a:b" },
    { owner: "acme", repo: "tools", ref: "a b" },
  ]) {
    assert.strictEqual(await reader.readTree(bad), undefined);
  }
  assert.strictEqual(calls.length, 0);

  // The public page names the repository each time; without it, git is not used.
  const listing = (args) =>
    args.includes("rev-parse") ? { stdout: `${sha("1")}\n${sha("2")}\n` } : {};
  for (const identity of [
    { fetch: pageFetch({ status: 404 }) },
    { fetch: pageFetch({ nwo: "acme/renamed" }) },
    { fetch: pageFetch({ id: "x" }) },
    { expectedRepoId: () => 8 },
  ]) {
    calls = [];
    assert.strictEqual(
      await make(listing, calls, identity).readTree(target),
      undefined,
    );
    assert.strictEqual(calls.length, 0, "git does not run for an unknown repository");
  }
  let shown = 7;
  let swap = false;
  calls = [];
  const identified = make(listing, calls, {
    expectedRepoId: () => 7,
    fetch: pageFetch(() => ({ id: swap ? shown++ : shown })),
  });
  swap = true;
  assert.strictEqual(await identified.readTree(target), undefined, "swapped mid-fetch");
  swap = false;
  shown = 7;
  assert.strictEqual((await identified.readTree(target)).repoId, 7);
  shown = 8;
  assert.strictEqual(
    await identified.readTree(target),
    undefined,
    "a cached tree is not used once the page shows another id",
  );

  // Cancel and timeout stop the process and leave nothing behind.
  calls = [];
  const controller = new AbortController();
  const pending = make((args) => (args.includes("fetch") ? "hang" : {}), calls).readTree(
    target,
    controller.signal,
  );
  setTimeout(() => controller.abort(), 100);
  assert.strictEqual(await pending, undefined);
  calls = [];
  assert.strictEqual(
    await make((args) => (args.includes("fetch") ? "hang" : {}), calls, {
      timeoutMs: 30,
    }).readTree(target),
    undefined,
  );
  assert.ok(calls.some((call) => call.killed));
  for (let attempt = 0; attempt < 50 && fs.readdirSync(workspace).length; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.deepStrictEqual(fs.readdirSync(workspace), []);
}

/** A real git stuck on a server that never answers must still stop. */
async function testStalledServerIsStopped() {
  const sockets = [];
  const server = require("net").createServer((socket) => {
    sockets.push(socket);
    socket.on("error", () => undefined);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const proxy = `http://127.0.0.1:${server.address().port}`;
  const workspace = path.join(temp, "stalled");
  fs.mkdirSync(workspace);
  const env = { ...process.env, HTTPS_PROXY: proxy, https_proxy: proxy };
  delete env.NO_PROXY;
  delete env.no_proxy;
  const reader = git.createGitSnapshotReader({
    env,
    fetch: pageFetch(),
    timeoutMs: 3000,
    tempDirectory: workspace,
  });
  try {
    const started = Date.now();
    assert.strictEqual(
      await reader.readTree({ owner: "acme", repo: "tools", ref: "main" }),
      undefined,
    );
    assert.ok(sockets.length > 0, "git reached the stalled server");
    assert.ok(Date.now() - started < 12_000, "the timeout ends the call");
    for (let attempt = 0; attempt < 100 && fs.readdirSync(workspace).length; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.deepStrictEqual(fs.readdirSync(workspace), []);
    for (let attempt = 0; attempt < 100 && sockets.some((s) => !s.destroyed); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.ok(
      sockets.every((socket) => socket.destroyed),
      "no git process is left holding the connection",
    );
  } finally {
    sockets.forEach((socket) => socket.destroy());
    server.close();
  }
}

function testFallbackOnlyWhenTheApiCannotBeUsed() {
  const reader = {};
  const error = (kind, rootCause) =>
    Object.assign(new githubResponse.GitHubResponseError(kind, 403, "x"), {
      rootCauseKind: rootCause,
    });
  assert.strictEqual(githubResponse.getPublicRepoFallback(error("rate-limit")), undefined);
  githubResponse.registerPublicRepoReader(reader);
  for (const kind of ["rate-limit", "sso-required"]) {
    assert.strictEqual(githubResponse.getPublicRepoFallback(error(kind)), reader, kind);
  }
  for (const kind of [
    "classic-pat-forbidden",
    "not-found",
    "auth",
    "server",
    "network",
  ]) {
    assert.strictEqual(githubResponse.getPublicRepoFallback(error(kind)), undefined, kind);
  }
  assert.strictEqual(githubResponse.getPublicRepoFallback(new Error("rate limit")), undefined);
  githubResponse.registerPublicRepoReader(undefined);
}

async function testRevisionsWithoutTheApi() {
  const snapshot = {
    commitSha: sha("1"),
    rootSha: sha("2"),
    branch: "main",
    truncated: false,
    entries: [
      { path: "skills", sha: sha("3"), type: "tree", mode: "040000" },
      { path: "skills/demo", sha: sha("4"), type: "tree", mode: "040000" },
      { path: "skills/demo/SKILL.md", sha: sha("5"), type: "blob", mode: "100644" },
    ],
  };
  let limited = 0;
  const request = async () => {
    limited++;
    return new Response(JSON.stringify({ message: "API rate limit exceeded" }), {
      status: 403,
      headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1" },
    });
  };
  const target = { owner: "acme", repo: "tools", branch: "main", remotePath: "skills/demo" };
  const resolve = () => revision.createRevisionResolver(undefined, undefined, request);

  githubResponse.registerPublicRepoReader(undefined);
  await assert.rejects(resolve()(target), (error) => error.kind === "rate-limit");

  githubResponse.registerPublicRepoReader({
    readTree: async () => snapshot,
    readDefaultBranch: async () => "main",
  });
  const resolver = resolve();
  const current = await resolver(target);
  assert.strictEqual(current.commitSha, sha("1"));
  assert.strictEqual(current.contentSha, sha("4"));
  assert.deepStrictEqual(await resolver.listFiles(current), [
    { path: "SKILL.md", sha: sha("5"), mode: "100644" },
  ]);
  githubResponse.registerPublicRepoReader({
    readTree: async () => ({ ...snapshot, truncated: true, entries: [] }),
  });
  await assert.rejects(resolve()(target), (error) => error.kind === "rate-limit");
  githubResponse.registerPublicRepoReader(undefined);
  assert.ok(limited > 0, "the API is always tried first");
}

(async () => {
  try {
    const fixture = makeFixture();
    await testParityWithRealRepository(fixture);
    console.log("PASS git reads the same tree the API would list, and cleans up");
    testNoCredentialsOrRewrites();
    console.log("PASS no credential, header or URL rewrite reaches git");
    await testConnectionSettingsAndFailures();
    console.log("PASS git missing, private, bad names, cancel and timeout give nothing");
    await testStalledServerIsStopped();
    console.log("PASS a stalled real git is stopped with its helpers");
    testFallbackOnlyWhenTheApiCannotBeUsed();
    console.log("PASS only rate limit and SSO failures fall back");
    await testRevisionsWithoutTheApi();
    console.log("PASS revisions resolve with git");
    console.log("RESULT=PASS");
  } finally {
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5 });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
