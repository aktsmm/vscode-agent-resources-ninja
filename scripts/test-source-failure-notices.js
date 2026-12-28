#!/usr/bin/env node

// Failure notices of source updates: the shared SSO wording and its buttons, once-a-day
// automatic repeats, and which sources an armed resume keeps out of the stale check.

const assert = require("assert");
const fs = require("fs");
const Module = require("module");
const path = require("path");
const ts = require("typescript");

const repoRoot = path.resolve(__dirname, "..");
const srcDir = path.join(repoRoot, "src");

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
  Module._load = function patched(request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(stubs, request)) {
      return stubs[request];
    }
    return originalLoad(request, parent, isMain);
  };
  try {
    loaded._compile(transpiled.outputText, filePath);
  } finally {
    Module._load = originalLoad;
  }
  return loaded.exports;
}

const githubResponse = requireTypeScriptModule(
  path.join(srcDir, "githubResponse.ts"),
);
const failures = requireTypeScriptModule(
  path.join(srcDir, "sourceIndexFailures.ts"),
  {
    "./sourceUpdateReconcile": { SourceScanError: class SourceScanError {} },
  },
);
const batch = requireTypeScriptModule(
  path.join(srcDir, "sourceIndexUpdateBatch.ts"),
  { "./githubResponse": githubResponse },
);

const extensionSource = ts.createSourceFile(
  "extension.ts",
  fs.readFileSync(path.join(srcDir, "extension.ts"), "utf8"),
  ts.ScriptTarget.ES2020,
  true,
);

function extensionFunction(name, stubs) {
  let body;
  const visit = (node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) {
      body = node.getText(extensionSource);
    }
    node.forEachChild(visit);
  };
  visit(extensionSource);
  assert.ok(body, `${name} must exist`);
  const code = ts.transpileModule(body, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return new Function(...Object.keys(stubs), `${code}\nreturn ${name};`)(
    ...Object.values(stubs),
  );
}

function harness(language, choose) {
  const shown = [];
  const opened = [];
  const copied = [];
  const calls = { reset: 0, retry: 0, tokenReset: 0 };
  let clicks = 0;
  const vscodeStub = {
    env: {
      language,
      openExternal: async (uri) => opened.push(uri),
      clipboard: { writeText: async (text) => copied.push(text) },
    },
    workspace: { getConfiguration: () => ({ get: (_key, fallback) => fallback }) },
    window: {
      showWarningMessage: async (message, ...buttons) => {
        shown.push({ message, buttons });
        // choose(buttons, clickNumber); the notice reappears after a click.
        clicks += 1;
        return choose ? choose(buttons, clicks) : undefined;
      },
      showErrorMessage: async (message) => {
        shown.push({ error: message });
      },
    },
    Uri: { parse: (value) => value },
  };
  const i18n = requireTypeScriptModule(path.join(srcDir, "i18n.ts"), {
    vscode: vscodeStub,
  });
  const stubs = {
    vscode: vscodeStub,
    messages: i18n.messages,
    isJapanese: i18n.isJapanese,
    formatSourceIndexResetAt: () => "10:30",
    resetGitHubCredentialBlocklist: () => {
      calls.reset += 1;
    },
    resetGhCliTokenState: () => {
      calls.tokenReset += 1;
    },
    GH_SSO_REFRESH_COMMAND: githubResponse.GH_SSO_REFRESH_COMMAND,
    logger: { show: () => undefined, warn: () => undefined },
    formatSourceUpdateFailureReason: (error) => error.message,
  };
  return { shown, opened, copied, calls, stubs };
}

const SSO_URL = "https://github.com/enterprises/ent/sso?authorization_request=X";
const SESSION_URL = "https://github.com/enterprises/ent/sso";

function ssoError(url = SESSION_URL, ssoCredential = "session", owner = "microsoftdocs") {
  return new githubResponse.GitHubResponseError(
    "rate-limit",
    403,
    "rate",
    undefined,
    {
      rootCauseKind: "sso-required",
      rootCauseOwner: owner,
      ssoCredential,
      authenticated: false,
      ssoAuthorizationUrl: url,
    },
  );
}

const SOURCE = {
  id: "md",
  name: "MicrosoftDocs Agent Skills",
  url: "https://github.com/MicrosoftDocs/Agent-Skills",
};

const tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}

test("the SSO notice uses the shared wording, steps and buttons", async () => {
  for (const [language, retryAt, expected, buttons] of [
    [
      "ja",
      "2026-12-27T01:30:00.000Z",
      "MicrosoftDocs Agent Skills を更新できませんでした。リポジトリが削除されたとは判定していません。MicrosoftDocs の SSO が未許可のため認証なしで取得し、上限（60回/時）に達しました。10:30 以降に再試行します。ブラウザーで SSO にサインインし、ターミナルで gh auth refresh -h github.com を実行してから「今すぐ再試行」を押してください。",
      ["SSO を認可", "コマンドをコピー", "今すぐ再試行", "詳細を表示"],
    ],
    [
      "en",
      undefined,
      "Couldn't update MicrosoftDocs Agent Skills. This does not mean the repository is gone. MicrosoftDocs rejected your credential (SSO not authorized), and the anonymous limit (60/hour) is used up. Update manually. Sign in on the SSO page, run gh auth refresh -h github.com in a terminal, then choose Retry now.",
      ["Authorize SSO", "Copy command", "Retry now", "Show details"],
    ],
  ]) {
    const context = harness(language);
    const show = extensionFunction("showSsoRateLimitNotice", context.stubs);
    await show(ssoError(), SOURCE, retryAt, () => undefined);
    assert.strictEqual(context.shown[0].message, expected);
    assert.deepStrictEqual(context.shown[0].buttons, buttons);
  }
});

test("a classic PAT keeps its authorization link and gets no gh steps", async () => {
  const context = harness("en");
  await extensionFunction("showSsoRateLimitNotice", context.stubs)(
    ssoError(SSO_URL, "classic-pat"),
    SOURCE,
    undefined,
    () => undefined,
  );
  assert.ok(!context.shown[0].message.includes("gh auth refresh"));
  assert.deepStrictEqual(context.shown[0].buttons, [
    "Authorize SSO",
    "Retry now",
    "Show details",
  ]);
});

test("Authorize and Copy keep the notice until Retry", async () => {
  const flow = harness("en", (buttons, click) =>
    ["Authorize SSO", "Copy command", "Retry now"][click - 1],
  );
  let retried = 0;
  await extensionFunction("showSsoRateLimitNotice", flow.stubs)(
    ssoError(),
    SOURCE,
    undefined,
    () => (retried += 1),
  );
  assert.strictEqual(flow.shown.length, 3, "shown again after each step");
  assert.deepStrictEqual(flow.opened, [SESSION_URL], "no authorization_request");
  assert.deepStrictEqual(flow.copied, ["gh auth refresh -h github.com"]);
  assert.strictEqual(flow.calls.reset, 1, "the rejected credential is retried");
  assert.strictEqual(flow.calls.tokenReset, 1, "a refreshed gh token is read again");
  assert.strictEqual(retried, 1);

  const failing = harness("en", (buttons) => buttons.find((b) => b === "Retry now"));
  await extensionFunction("showSsoRateLimitNotice", failing.stubs)(
    ssoError(),
    SOURCE,
    undefined,
    async () => {
      throw new Error("save failed");
    },
  );
  assert.deepStrictEqual(failing.shown[1], { error: "Update failed: save failed" });

  const noUrl = harness("en");
  await extensionFunction("showSsoRateLimitNotice", noUrl.stubs)(
    ssoError(null),
    SOURCE,
    undefined,
    () => undefined,
  );
  assert.deepStrictEqual(noUrl.shown[0].buttons, [
    "Copy command",
    "Retry now",
    "Show details",
  ]);
});

test("an automatic cause is shown once a day", () => {
  const first = failures.takeDailyNotice(undefined, "rate-limit::", "2026-12-27");
  assert.strictEqual(first.show, true);
  const again = failures.takeDailyNotice(first.state, "rate-limit::", "2026-12-27");
  assert.strictEqual(again.show, false);
  assert.strictEqual(
    failures.takeDailyNotice(again.state, "other", "2026-12-27").show,
    true,
    "another cause still shows",
  );
  const nextDay = failures.takeDailyNotice(again.state, "rate-limit::", "2026-12-28");
  assert.strictEqual(nextDay.show, true);
  assert.deepStrictEqual(Object.keys(nextDay.state), ["rate-limit::"]);
});

/** The real per-owner notice function, with the single-owner notice recorded. */
function ownerNotices(context, retried) {
  return extensionFunction("showSsoRateLimitNotices", {
    getSsoDeferredOwner: githubResponse.getSsoDeferredOwner,
    getSourceOwner: githubResponse.getSourceOwner,
    getRateLimitResumeEntry: (record, id) => record.retry[id],
    showSsoRateLimitNotice: async (_error, source, retryAt, retryNow) => {
      context.shown.push({ sso: source.id, retryAt });
      if (retried) await retryNow();
    },
    retrySourcesNow: async (ids) => context.shown.push({ retry: ids }),
  });
}

test("each SSO-deferred owner gets one notice with its own retry", async () => {
  const context = harness("en");
  const other = {
    id: "az",
    name: "Azure",
    url: "https://github.com/microsoft/azure-skills",
  };
  const second = { id: "md2", url: "https://github.com/MicrosoftDocs/x" };
  const plain = { entry: { id: "p" }, error: new Error("boom") };
  const rest = await ownerNotices(context, true)(
    {
      failures: [
        { entry: SOURCE, error: ssoError() },
        { entry: other, error: ssoError(SESSION_URL, "session", "microsoft") },
        plain,
      ],
      skipped: [second],
    },
    {
      sourceIds: ["md", "az", "md2"],
      retry: { md: { notBefore: "T1" }, az: { notBefore: "T2" } },
    },
  );
  assert.deepStrictEqual(context.shown, [
    { sso: "md", retryAt: "T1" },
    { retry: ["md", "md2"] },
    { sso: "az", retryAt: "T2" },
    { retry: ["az"] },
  ]);
  assert.deepStrictEqual(rest.failures, [plain]);
  assert.deepStrictEqual(rest.skipped, []);
});

test("a failed resume is reported, once a day per cause", async () => {
  const context = harness("en");
  let stored;
  const report = extensionFunction("reportResumeFailure", {
    ...context.stubs,
    isGitHubResponseError: githubResponse.isGitHubResponseError,
    getGitHubFailureCauseKey: githubResponse.getGitHubFailureCauseKey,
    takeAutomaticNotice: async (cause) => {
      const result = failures.takeDailyNotice(stored, cause, "2026-12-27");
      stored = result.state;
      return result.show;
    },
    showSsoRateLimitNotices: async (result, record, allow) =>
      ownerNotices(context)(result, record, allow),
    getSourceUpdateDisplayName: (source) => source.name,
    formatSourceUpdateFailureReason: (error) => error.message,
    formatRateLimitResumeOutcome: () => "again",
  });

  await report([{ entry: SOURCE, error: ssoError() }], []);
  await report([{ entry: SOURCE, error: ssoError() }], []);
  await report([{ entry: SOURCE, error: new Error("boom") }], []);
  const again = new githubResponse.GitHubResponseError("rate-limit", 403, "x");
  await report([{ entry: SOURCE, error: again }], []);
  assert.deepStrictEqual(context.shown, [
    { sso: "md", retryAt: undefined },
    {
      message:
        "Resuming after the rate limit failed for 1 source(s): MicrosoftDocs Agent Skills. Reason: boom",
      buttons: ["Show Details"],
    },
    { message: "again", buttons: ["Show Details"] },
  ]);
});

test("the once-a-day key keeps unrelated causes apart", () => {
  const key = githubResponse.getGitHubFailureCauseKey;
  const notFound = new githubResponse.GitHubResponseError("auth-required", 404, "x");
  assert.notStrictEqual(key(notFound, "a"), key(notFound, "b"));
  const limited = new githubResponse.GitHubResponseError("rate-limit", 403, "x");
  assert.strictEqual(key(limited, "a"), key(limited, "b"), "one anonymous limit");
  assert.strictEqual(key(ssoError(), "a"), key(ssoError(), "b"), "one owner refusal");
  assert.notStrictEqual(key(new Error("x"), "a"), key(new Error("x"), "b"));
});

test("only an armed resume keeps its sources out of the stale check", () => {
  const record = {
    sourceIds: ["md"],
    retryNotBefore: "2026-12-27T02:00:00.000Z",
    attempts: 0,
  };
  const options = {
    sessionId: "s",
    claimStaleMs: 60000,
    nowMs: Date.parse("2026-12-27T01:00:00.000Z"),
  };
  assert.deepStrictEqual(
    [...batch.getSourceIdsAwaitingResume(record, options)],
    ["md"],
  );
  assert.strictEqual(
    batch.getSourceIdsAwaitingResume({ ...record, attempts: 1 }, options).size,
    0,
  );
  assert.strictEqual(
    batch.getSourceIdsAwaitingResume(undefined, options).size,
    0,
  );
});

test("a run records what it finished and promises only an armed retry", async () => {
  const code = extensionSource.getFullText();
  const start = code.indexOf("const recordSourceUpdateOutcome = async (");
  const end = code.indexOf("async function tryResumeRateLimitedUpdate");
  const body = ts.transpileModule(code.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const updates = [];
  let armed = true;
  const record = new Function(
    "planRateLimitResume",
    "getSsoDeferredOwner",
    "getSourceOwner",
    "updateRateLimitResumeRecord",
    "armRateLimitResumeTimer",
    "logger",
    "getTimer",
    `${body.replace("rateLimitResumeTimer ?", "getTimer() ?")}\nreturn recordSourceUpdateOutcome;`,
  )(
    batch.planRateLimitResume,
    githubResponse.getSsoDeferredOwner,
    githubResponse.getSourceOwner,
    async (run) => {
      updates.push(run);
      return { sourceIds: ["md"] };
    },
    async () => undefined,
    { warn: () => undefined },
    () => (armed ? 1 : undefined),
  );
  const result = {
    succeeded: [{ id: "ok" }],
    failures: [
      { entry: { id: "md" }, error: ssoError() },
      { entry: { id: "broken" }, error: new Error("boom") },
    ],
    skipped: [],
  };
  assert.ok(await record(result));
  assert.deepStrictEqual(updates[0].done, ["ok", "broken"]);
  assert.deepStrictEqual(Object.keys(updates[0].deferred.retry), ["md"]);
  armed = false;
  assert.strictEqual(await record(result, "stale"), undefined);
  assert.strictEqual(updates[1].origin, "stale");
  armed = true;
  await record({ ...result, cancelled: true, skipped: [{ id: "later" }] });
  assert.deepStrictEqual(
    Object.keys(updates[2].deferred.retry),
    ["md"],
    "a cancelled run keeps the deferral of a rate-limited source",
  );
  assert.deepStrictEqual(updates[2].done, ["ok", "broken"]);
});

async function main() {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`PASS ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}`);
      console.error(error instanceof Error ? error.stack : String(error));
    }
  }
  if (failed > 0) {
    process.exitCode = 1;
    return;
  }
  console.log("RESULT=PASS");
}

main();
