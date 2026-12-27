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
  const calls = { reset: 0, retry: 0 };
  const vscodeStub = {
    env: {
      language,
      openExternal: async (uri) => opened.push(uri),
    },
    workspace: { getConfiguration: () => ({ get: (_key, fallback) => fallback }) },
    window: {
      showWarningMessage: async (message, ...buttons) => {
        shown.push({ message, buttons });
        return choose ? choose(buttons) : undefined;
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
    logger: { show: () => undefined, warn: () => undefined },
    formatSourceUpdateFailureReason: (error) => error.message,
  };
  return { shown, opened, calls, stubs };
}

const SSO_URL = "https://github.com/enterprises/ent/sso?authorization_request=X";

function ssoError(url = SSO_URL) {
  return new githubResponse.GitHubResponseError(
    "rate-limit",
    403,
    "rate",
    undefined,
    {
      rootCauseKind: "sso-required",
      rootCauseOwner: "microsoftdocs",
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

test("the SSO notice uses the shared wording and buttons", async () => {
  for (const [language, retryAt, expected, buttons] of [
    [
      "ja",
      "2026-12-27T01:30:00.000Z",
      "MicrosoftDocs Agent Skills を更新できませんでした。リポジトリが削除されたとは判定していません。MicrosoftDocs の SSO が未許可のため認証なしで取得し、上限（60回/時）に達しました。10:30 以降に再試行します。",
      ["SSO を認可", "今すぐ再試行", "詳細を表示"],
    ],
    [
      "en",
      undefined,
      "Couldn't update MicrosoftDocs Agent Skills. This does not mean the repository is gone. MicrosoftDocs rejected your credential (SSO not authorized), and the anonymous limit (60/hour) is used up. Update manually.",
      ["Authorize SSO", "Retry now", "Show details"],
    ],
  ]) {
    const context = harness(language);
    const show = extensionFunction("showSsoRateLimitNotice", context.stubs);
    await show(ssoError(), SOURCE, retryAt, () => undefined);
    assert.strictEqual(context.shown[0].message, expected);
    assert.deepStrictEqual(context.shown[0].buttons, buttons);
  }
});

test("Authorize opens the pending SSO page and Retry runs the retry", async () => {
  const authorize = harness("en", (buttons) => buttons[0]);
  await extensionFunction("showSsoRateLimitNotice", authorize.stubs)(
    ssoError(),
    SOURCE,
    undefined,
    () => undefined,
  );
  assert.deepStrictEqual(authorize.opened, [SSO_URL]);
  assert.strictEqual(authorize.calls.reset, 1, "the rejected credential is retried");

  const retry = harness("en", (buttons) => buttons.find((b) => b === "Retry now"));
  let retried = 0;
  await extensionFunction("showSsoRateLimitNotice", retry.stubs)(
    ssoError(),
    SOURCE,
    undefined,
    () => (retried += 1),
  );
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
  assert.deepStrictEqual(noUrl.shown[0].buttons, ["Retry now", "Show details"]);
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

test("a failed resume is reported, once a day per cause", async () => {
  const context = harness("en");
  let stored;
  const report = extensionFunction("reportResumeFailure", {
    ...context.stubs,
    isGitHubSsoRateLimit: githubResponse.isGitHubSsoRateLimit,
    isGitHubResponseError: githubResponse.isGitHubResponseError,
    getGitHubFailureCauseKey: githubResponse.getGitHubFailureCauseKey,
    takeAutomaticNotice: async (cause) => {
      const result = failures.takeDailyNotice(stored, cause, "2026-12-27");
      stored = result.state;
      return result.show;
    },
    showSsoRateLimitNotice: async (_error, source, retryAt) => {
      context.shown.push({ sso: source.id, retryAt });
    },
    retrySourcesNow: async () => undefined,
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

test("a retry is promised only when one is armed", async () => {
  let timer;
  const schedule = async (attempts) => {
    timer = undefined;
    const code = extensionSource.getFullText();
    const start = code.indexOf("const scheduleRateLimitResume = async (");
    const end = code.indexOf("async function tryResumeRateLimitedUpdate");
    const body = ts.transpileModule(code.slice(start, end), {
      compilerOptions: { target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const run = new Function(
      "planRateLimitResume",
      "saveRateLimitResumeRecord",
      "armRateLimitResumeTimer",
      "logger",
      "getTimer",
      `${body.replace("rateLimitResumeTimer ?", "getTimer() ?")}\nreturn scheduleRateLimitResume;`,
    )(
      batch.planRateLimitResume,
      async () => undefined,
      async () => {
        timer = attempts === 0 ? 1 : undefined;
      },
      { warn: () => undefined },
      () => timer,
    );
    return run(
      [{ entry: { id: "md" }, error: ssoError() }],
      [],
      attempts,
    );
  };
  assert.deepStrictEqual((await schedule(0)).sourceIds, ["md"]);
  assert.strictEqual(await schedule(1), undefined);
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
