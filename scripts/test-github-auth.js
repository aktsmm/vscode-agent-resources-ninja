#!/usr/bin/env node

// Regression tests for src/githubAuth.ts:
// - SecretStorage-first token resolution (secret -> env -> gh-cli -> legacy config -> none)
// - legacy config token migration into SecretStorage
// - bounded `gh auth token` execFile options (timeout + windowsHide)
// - stored token deletion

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

// --- Shared mutable test state ---------------------------------------------

const SECRET_KEY = "resourceNinja.githubToken";

const secretMap = new Map();
let secretDeleteError;
const secretStorage = {
  get: async (key) => secretMap.get(key),
  store: async (key, value) => {
    secretMap.set(key, value);
  },
  delete: async (key) => {
    if (secretDeleteError) {
      throw secretDeleteError;
    }
    secretMap.delete(key);
  },
};

let configState = {};
let configUpdates = [];
let execHandler = null;
const execCalls = [];
let informationMessages = [];
let errorMessages = [];
let warningMessages = [];
let warningChoice;
const promptStateMap = new Map();
const workspaceState = {
  get: (key) => promptStateMap.get(key),
  update: async (key, value) => {
    promptStateMap.set(key, value);
  },
};

// `gh auth token` is invoked via `await import("child_process")`, which resolves
// after the Module._load stub is restored. Monkeypatch the real singleton's
// execFile so the test never shells out to a real gh CLI.
const realChildProcess = require("child_process");
const originalExecFile = realChildProcess.execFile;
realChildProcess.execFile = (file, args, options, callback) => {
  const command = [file, ...args].join(" ");
  execCalls.push({ file, args, command, options });
  const cb = typeof options === "function" ? options : callback;
  if (typeof execHandler === "function") {
    execHandler(command, options, cb);
  } else {
    cb(new Error("no gh"), "", "");
  }
};

const vscodeStub = {
  ConfigurationTarget: {
    Global: 1,
    Workspace: 2,
    WorkspaceFolder: 3,
  },
  window: {
    showInformationMessage: async (message) => {
      informationMessages.push(message);
    },
    showErrorMessage: async (message) => {
      errorMessages.push(message);
    },
    showWarningMessage: async (message) => {
      warningMessages.push(message);
      return warningChoice;
    },
  },
  workspace: {
    getConfiguration: (section) => {
      assert.strictEqual(
        section,
        "resourceNinja",
        "getConfiguration must use the resourceNinja section",
      );
      return {
        get: (key) =>
          configState[`${key}WorkspaceFolder`] ??
          configState[`${key}Workspace`] ??
          configState[key],
        inspect: (key) => ({
          globalValue: configState[key],
          workspaceValue: configState[`${key}Workspace`],
          workspaceFolderValue: configState[`${key}WorkspaceFolder`],
        }),
        update: async (key, value, target) => {
          configUpdates.push({ key, value, target });
          const suffix =
            target === vscodeStub.ConfigurationTarget.Workspace
              ? "Workspace"
              : target === vscodeStub.ConfigurationTarget.WorkspaceFolder
                ? "WorkspaceFolder"
                : "";
          configState[`${key}${suffix}`] = value;
        },
      };
    },
  },
};

const i18nStub = {
  messages: {
    authRequired: () => "auth required",
    githubTokenCleared: () => "token cleared",
    githubTokenNotStored: () => "token not stored",
    githubTokenClearFailed: () => "token clear failed",
    ghCliTimedOut: () => "gh timed out",
    githubTokenRemoveLegacyPlaintext: () => "remove",
    actionDontAskAgain: () => "never",
    actionCancel: () => "cancel",
    githubTokenLegacyPlaintextFound: () => "plaintext copy",
    githubTokenLegacyPlaintextOnly: () => "plaintext only",
    githubTokenLegacyPlaintextRemoved: () => "plaintext removed",
    githubTokenLegacyPlaintextRemoveFailed: () => "plaintext kept",
  },
};

const loggerWarnings = [];
const loggerStub = {
  logger: { warn: (message) => loggerWarnings.push(message) },
};

const githubResponse = requireTypeScriptModule(
  path.join(__dirname, "..", "src", "githubResponse.ts"),
);

const githubCredentialBlocklist = requireTypeScriptModule(
  path.join(__dirname, "..", "src", "githubCredentialBlocklist.ts"),
);

// Each instance owns its gh CLI cache, back-off and warning state.
function loadGithubAuth() {
  const instance = requireTypeScriptModule(
    path.join(__dirname, "..", "src", "githubAuth.ts"),
    {
      vscode: vscodeStub,
      "./i18n": i18nStub,
      "./logger": loggerStub,
      "./githubResponse": githubResponse,
      "./githubCredentialBlocklist": githubCredentialBlocklist,
    },
  );
  instance.initializeGitHubAuth({ secrets: secretStorage, workspaceState });
  return instance;
}

const githubAuth = loadGithubAuth();

// --- Test helpers -----------------------------------------------------------

function resetState() {
  secretMap.clear();
  configState = {};
  configUpdates = [];
  execHandler = null;
  execCalls.length = 0;
  informationMessages = [];
  errorMessages = [];
  warningMessages = [];
  warningChoice = undefined;
  promptStateMap.clear();
  loggerWarnings.length = 0;
  secretDeleteError = undefined;
  githubAuth.resetGhCliTokenState();
  delete process.env.GITHUB_TOKEN;
  delete process.env.GH_TOKEN;
}

const tests = [
  {
    name: "gh CLI child environment removes only shadowing token variables",
    run: async () => {
      const sourceEnv = {
        Path: "C:\\tools",
        APPDATA: "C:\\users\\test\\appdata",
        Gh_ToKeN: "stale-gh-token",
        github_token: "stale-github-token",
      };

      const childEnv = githubAuth.createGhCliChildEnv(sourceEnv);
      const normalizedEntries = Object.entries(childEnv).map(([key, value]) => [
        key.toUpperCase(),
        value,
      ]);

      assert.deepStrictEqual(sourceEnv, {
        Path: "C:\\tools",
        APPDATA: "C:\\users\\test\\appdata",
        Gh_ToKeN: "stale-gh-token",
        github_token: "stale-github-token",
      });
      assert.strictEqual(
        normalizedEntries.some(([key]) => key === "GH_TOKEN"),
        false,
      );
      assert.strictEqual(
        normalizedEntries.some(([key]) => key === "GITHUB_TOKEN"),
        false,
      );
      assert.ok(
        normalizedEntries.some(
          ([key, value]) => key === "PATH" && value === "C:\\tools",
        ),
      );
      assert.ok(
        normalizedEntries.some(
          ([key, value]) =>
            key === "APPDATA" && value === "C:\\users\\test\\appdata",
        ),
      );
    },
  },
  {
    name: "SecretStorage token wins over env and legacy config",
    run: async () => {
      secretMap.set(SECRET_KEY, "secret-tok");
      process.env.GITHUB_TOKEN = "env-tok";
      configState.githubToken = "cfg-tok";

      const result = await githubAuth.resolveGitHubToken();
      assert.strictEqual(result.source, "secret");
      assert.strictEqual(result.token, "secret-tok");
    },
  },
  {
    name: "Environment token wins over legacy config when no secret",
    run: async () => {
      process.env.GH_TOKEN = "env-tok";
      configState.githubToken = "cfg-tok";

      const result = await githubAuth.resolveGitHubToken();
      assert.strictEqual(result.source, "env");
      assert.strictEqual(result.token, "env-tok");
    },
  },
  {
    name: "Stale SecretStorage source can be excluded",
    run: async () => {
      secretMap.set(SECRET_KEY, "secret-tok");
      execHandler = (_command, _options, callback) => {
        callback(null, "gh-tok\n", "");
      };

      const result = await githubAuth.resolveGitHubToken({
        excludeSources: ["secret"],
      });
      assert.deepStrictEqual(result, { token: "gh-tok", source: "gh-cli" });
    },
  },
  {
    name: "Stale SecretStorage failure falls back to environment token",
    run: async () => {
      secretMap.set(SECRET_KEY, "secret-tok");
      process.env.GITHUB_TOKEN = "env-tok";

      const result =
        await githubAuth.resolveGitHubTokenAfterFailure("secret-tok");
      assert.deepStrictEqual(result, { token: "env-tok", source: "env" });
    },
  },
  {
    name: "Stale SecretStorage failure falls back to gh CLI token",
    run: async () => {
      secretMap.set(SECRET_KEY, "secret-tok");
      execHandler = (_command, _options, callback) => {
        callback(null, "gh-tok\n", "");
      };

      const result =
        await githubAuth.resolveGitHubTokenAfterFailure("secret-tok");
      assert.deepStrictEqual(result, { token: "gh-tok", source: "gh-cli" });
    },
  },
  {
    name: "Credential changes during a failed request are retried",
    run: async () => {
      secretMap.set(SECRET_KEY, "rotated-tok");

      const result =
        await githubAuth.resolveGitHubTokenAfterFailure("request-tok");
      assert.deepStrictEqual(result, {
        token: "rotated-tok",
        source: "secret",
      });
    },
  },
  {
    name: "Duplicate tokens from different sources are skipped",
    run: async () => {
      secretMap.set(SECRET_KEY, "same-tok");
      process.env.GITHUB_TOKEN = "same-tok";
      execHandler = (_command, _options, callback) => {
        callback(null, "gh-tok\n", "");
      };

      const result =
        await githubAuth.resolveGitHubTokenAfterFailure("same-tok");
      assert.deepStrictEqual(result, { token: "gh-tok", source: "gh-cli" });
      assert.strictEqual(execCalls.length, 1);
    },
  },
  {
    name: "Stale env token falls back to stored gh CLI credentials",
    run: async () => {
      process.env.GH_TOKEN = "stale-env-tok";
      process.env.GITHUB_TOKEN = "lower-priority-env-tok";
      execHandler = (_command, options, callback) => {
        const childKeys = Object.keys(options.env).map((key) =>
          key.toUpperCase(),
        );
        assert.strictEqual(childKeys.includes("GITHUB_TOKEN"), false);
        assert.strictEqual(childKeys.includes("GH_TOKEN"), false);
        assert.ok(
          Object.keys(options.env).some((key) => key.toUpperCase() === "PATH"),
          "Unrelated child environment variables should be preserved",
        );
        callback(null, "stored-gh-tok\n", "");
      };

      const result =
        await githubAuth.resolveGitHubTokenAfterFailure("stale-env-tok");
      assert.deepStrictEqual(result, {
        token: "stored-gh-tok",
        source: "gh-cli",
      });
      assert.strictEqual(execCalls.length, 1);
      assert.strictEqual(process.env.GH_TOKEN, "stale-env-tok");
      assert.strictEqual(process.env.GITHUB_TOKEN, "lower-priority-env-tok");
    },
  },
  {
    name: "Already tried tokens are excluded from the fallback walk",
    run: async () => {
      process.env.GITHUB_TOKEN = "env-tok";
      execHandler = (_command, _options, callback) => {
        callback(null, "gh-tok\n", "");
      };
      configState.githubToken = "cfg-tok";

      const result = await githubAuth.resolveGitHubTokenAfterFailure(
        "env-tok",
        ["gh-tok"],
      );
      assert.deepStrictEqual(result, { token: "cfg-tok", source: "config" });
    },
  },
  {
    name: "Exhausting every source returns undefined instead of looping",
    run: async () => {
      secretMap.set(SECRET_KEY, "same-tok");
      process.env.GITHUB_TOKEN = "same-tok";
      execHandler = (_command, _options, callback) => {
        callback(null, "same-tok\n", "");
      };
      configState.githubToken = "same-tok";

      const result =
        await githubAuth.resolveGitHubTokenAfterFailure("same-tok");
      assert.strictEqual(result, undefined);
    },
  },
  {
    name: "Legacy config token is migrated into SecretStorage (idempotent)",
    run: async () => {
      configState.githubToken = "cfg-tok";

      const firstMigrate =
        await githubAuth.migrateConfiguredGitHubTokenToSecretStorage();
      assert.strictEqual(firstMigrate, true, "first migration should copy");
      assert.strictEqual(secretMap.get(SECRET_KEY), "cfg-tok");

      const secondMigrate =
        await githubAuth.migrateConfiguredGitHubTokenToSecretStorage();
      assert.strictEqual(
        secondMigrate,
        false,
        "second migration should be a no-op",
      );

      const result = await githubAuth.resolveGitHubToken();
      assert.strictEqual(result.source, "secret");
      assert.strictEqual(result.token, "cfg-tok");
    },
  },
  {
    name: "gh CLI token uses bounded exec options",
    run: async () => {
      execHandler = (_command, _options, callback) => {
        callback(null, "gh-tok\n", "");
      };

      const result = await githubAuth.resolveGitHubToken();
      assert.strictEqual(result.source, "gh-cli");
      assert.strictEqual(result.token, "gh-tok");
      assert.strictEqual(execCalls.length, 1, "exec should be called once");
      assert.strictEqual(
        execCalls[0].command,
        "gh auth token --hostname github.com",
      );
      assert.deepStrictEqual(execCalls[0].file, "gh");
      assert.deepStrictEqual(execCalls[0].args, [
        "auth",
        "token",
        "--hostname",
        "github.com",
      ]);
      assert.strictEqual(execCalls[0].options.timeout, 60000);
      assert.strictEqual(execCalls[0].options.windowsHide, true);
      assert.strictEqual(
        Object.keys(execCalls[0].options.env).some((key) =>
          ["GH_TOKEN", "GITHUB_TOKEN"].includes(key.toUpperCase()),
        ),
        false,
      );
    },
  },
  {
    name: "gh CLI availability uses a bounded sanitized probe",
    run: async () => {
      process.env.GH_TOKEN = "must-not-reach-child";
      execHandler = (command, options, callback) => {
        assert.strictEqual(command, "gh --version");
        assert.strictEqual(options.timeout, 60000);
        assert.strictEqual(options.windowsHide, true);
        assert.strictEqual(
          Object.keys(options.env).some(
            (key) => key.toUpperCase() === "GH_TOKEN",
          ),
          false,
        );
        callback(null, "gh version 2", "");
      };

      assert.strictEqual(await githubAuth.isGhCliAvailable(), true);
      assert.strictEqual(execCalls.length, 1);
    },
  },
  {
    name: "gh CLI status parses only displayable github.com accounts",
    run: async () => {
      execHandler = (command, _options, callback) => {
        assert.strictEqual(
          command,
          "gh auth status --hostname github.com --json hosts",
        );
        callback(
          null,
          JSON.stringify({
            hosts: {
              "github.com": [
                {
                  state: "error",
                  active: true,
                  login: "expired-account",
                  token: "must-not-be-exposed",
                },
                { state: "success", active: false, login: "usable-account" },
                { state: "success", active: false, login: "   " },
              ],
            },
          }),
          "",
        );
      };

      const status = await githubAuth.getGhCliAuthStatus();
      assert.deepStrictEqual(status, {
        activeLogin: "expired-account",
        accounts: [
          { state: "error", active: true, login: "expired-account" },
          { state: "success", active: false, login: "usable-account" },
        ],
      });
      assert.deepStrictEqual(execCalls[0].args, [
        "auth",
        "status",
        "--hostname",
        "github.com",
        "--json",
        "hosts",
      ]);
      assert.strictEqual(execCalls[0].args.includes("--show-token"), false);
    },
  },
  {
    name: "malformed gh CLI status is unavailable rather than actionable",
    run: async () => {
      assert.strictEqual(
        githubAuth.parseGhCliAuthStatus("not json"),
        undefined,
      );
      assert.strictEqual(
        githubAuth.parseGhCliAuthStatus(JSON.stringify({ hosts: {} })),
        undefined,
      );
    },
  },
  {
    name: "post-switch verification requires the selected active gh CLI account",
    run: async () => {
      execHandler = (command, _options, callback) => {
        if (command.includes("auth status")) {
          callback(
            null,
            JSON.stringify({
              hosts: {
                "github.com": [
                  {
                    state: "success",
                    active: true,
                    login: "selected-account",
                  },
                ],
              },
            }),
            "",
          );
          return;
        }
        callback(null, "active-gh-token\n", "");
      };
      const originalFetch = global.fetch;
      global.fetch = async (_url, options) => {
        assert.strictEqual(
          options.headers.Authorization,
          "token active-gh-token",
        );
        return { ok: true };
      };

      try {
        assert.strictEqual(
          await githubAuth.verifyActiveGhCliAccount("selected-account"),
          true,
        );
        assert.strictEqual(
          await githubAuth.verifyActiveGhCliAccount("other-account"),
          false,
        );
      } finally {
        global.fetch = originalFetch;
      }
    },
  },
  {
    name: "gh CLI account recovery commands use exact sanitized argument arrays",
    run: async () => {
      process.env.GH_TOKEN = "must-not-reach-gh";
      process.env.GITHUB_TOKEN = "must-not-reach-gh-either";
      execHandler = (command, _options, callback) => {
        if (command.includes("auth status")) {
          callback(null, JSON.stringify({ hosts: { "github.com": [] } }), "");
          return;
        }
        callback(null, "account-token\n", "");
      };

      await githubAuth.getGhCliAuthStatus();
      await githubAuth.getGhCliTokenForUser("alternate-account");
      assert.strictEqual(
        await githubAuth.switchGhCliAccount("alternate-account"),
        true,
      );

      assert.deepStrictEqual(
        execCalls.map((call) => call.args),
        [
          ["auth", "status", "--hostname", "github.com", "--json", "hosts"],
          [
            "auth",
            "token",
            "--hostname",
            "github.com",
            "--user",
            "alternate-account",
          ],
          [
            "auth",
            "switch",
            "--hostname",
            "github.com",
            "--user",
            "alternate-account",
          ],
        ],
      );
      for (const call of execCalls) {
        assert.strictEqual(call.options.timeout, 60000);
        assert.strictEqual(call.options.windowsHide, true);
        assert.strictEqual(
          Object.keys(call.options.env).some((key) =>
            ["GH_TOKEN", "GITHUB_TOKEN"].includes(key.toUpperCase()),
          ),
          false,
        );
      }
    },
  },
  {
    name: "auth recovery policy matches the active credential source",
    run: async () => {
      assert.deepStrictEqual(
        githubAuth.getGitHubAuthRecoveryPolicy({
          source: "env",
          hasClearableToken: true,
          ghCliAvailable: true,
          failureKind: "auth-required",
        }),
        {
          showSettings: false,
          showGhLogin: false,
          showGhInstall: false,
          showClearToken: false,
          showGitHubTokenPage: false,
          showOpenSsoSession: false,
        },
      );
      assert.deepStrictEqual(
        githubAuth.getGitHubAuthRecoveryPolicy({
          source: "secret",
          hasClearableToken: true,
          ghCliAvailable: false,
          failureKind: "sso-required",
        }),
        {
          showSettings: true,
          showGhLogin: false,
          showGhInstall: true,
          showClearToken: true,
          showGitHubTokenPage: true,
          showOpenSsoSession: false,
        },
      );
      assert.deepStrictEqual(
        githubAuth.getGitHubAuthRecoveryPolicy({
          source: "secret",
          hasClearableToken: true,
          ghCliAvailable: false,
          failureKind: "sso-required",
          hasSsoAuthorizationUrl: true,
        }).showOpenSsoSession,
        true,
      );
      assert.deepStrictEqual(
        githubAuth.getGitHubAuthRecoveryPolicy({
          source: "secret",
          hasClearableToken: true,
          ghCliAvailable: false,
          failureKind: "auth-required",
          hasSsoAuthorizationUrl: true,
        }).showOpenSsoSession,
        false,
      );
    },
  },
  {
    name: "Token validation is bounded and retries stale secret with gh CLI",
    run: async () => {
      secretMap.set(SECRET_KEY, "secret-tok");
      execHandler = (_command, _options, callback) => {
        callback(null, "gh-tok\n", "");
      };
      const requests = [];
      const originalFetch = global.fetch;
      global.fetch = async (url, options = {}) => {
        requests.push({ url, options });
        const authenticated = options.headers.Authorization === "token gh-tok";
        return { ok: authenticated, status: authenticated ? 200 : 401 };
      };

      try {
        const result = await githubAuth.checkGitHubAuth();
        assert.deepStrictEqual(result, {
          authenticated: true,
          method: "gh-cli",
          message: "GitHub token authenticated",
        });
        assert.strictEqual(githubAuth.GITHUB_AUTH_TIMEOUT_MS, 5000);
        assert.strictEqual(requests.length, 2);
        assert.ok(
          requests.every(
            ({ options }) => options.signal instanceof AbortSignal,
          ),
        );
      } finally {
        global.fetch = originalFetch;
      }
    },
  },
  {
    name: "Token validation preserves rate-limit reason and active source",
    run: async () => {
      secretMap.set(SECRET_KEY, "secret-tok");
      const originalFetch = global.fetch;
      global.fetch = async () =>
        new Response(JSON.stringify({ message: "API rate limit exceeded" }), {
          status: 403,
          headers: {
            "content-type": "application/json",
            "x-ratelimit-remaining": "0",
            "x-ratelimit-reset": "1785344400",
          },
        });

      try {
        const result = await githubAuth.checkGitHubAuth();
        assert.strictEqual(result.authenticated, false);
        assert.strictEqual(result.method, "secret");
        assert.strictEqual(result.error.kind, "rate-limit");
        assert.strictEqual(
          result.error.resetAt,
          new Date(1785344400 * 1000).toISOString(),
        );
        assert.strictEqual(
          execCalls.length,
          0,
          "Rate limit must not rotate credentials",
        );
      } finally {
        global.fetch = originalFetch;
      }
    },
  },
  {
    name: "gh CLI errors fall back to legacy config",
    run: async () => {
      configState.githubToken = "cfg-tok";
      execHandler = (_command, _options, callback) => {
        callback(new Error("gh failed"), "", "command not found");
      };

      const result = await githubAuth.resolveGitHubToken();
      assert.strictEqual(result.source, "config");
      assert.strictEqual(result.token, "cfg-tok");
    },
  },
  {
    name: "Empty gh CLI output resolves to none",
    run: async () => {
      execHandler = (_command, _options, callback) => {
        callback(null, "   \n", "");
      };

      const result = await githubAuth.resolveGitHubToken();
      assert.strictEqual(result.source, "none");
      assert.strictEqual(result.token, undefined);
    },
  },
  {
    name: "Stored token can be deleted",
    run: async () => {
      secretMap.set(SECRET_KEY, "secret-tok");
      await githubAuth.deleteStoredGitHubToken();
      assert.strictEqual(secretMap.has(SECRET_KEY), false);

      const result = await githubAuth.resolveGitHubToken();
      assert.strictEqual(result.source, "none");
    },
  },
  {
    name: "Clear-token feedback removes stored and configured tokens only",
    run: async () => {
      secretMap.set(SECRET_KEY, "secret-tok");
      process.env.GITHUB_TOKEN = "env-tok";
      configState.githubToken = "config-tok";

      await githubAuth.clearStoredGitHubTokenWithFeedback();

      assert.strictEqual(secretMap.has(SECRET_KEY), false);
      assert.deepStrictEqual(informationMessages, ["token cleared"]);
      assert.strictEqual(process.env.GITHUB_TOKEN, "env-tok");
      assert.strictEqual(configState.githubToken, undefined);
      assert.deepStrictEqual(configUpdates, [
        {
          key: "githubToken",
          value: undefined,
          target: vscodeStub.ConfigurationTarget.Global,
        },
      ]);
    },
  },
  {
    name: "Clear-token recovery removes legacy workspace scopes",
    run: async () => {
      configState.githubTokenWorkspace = "workspace-tok";
      configState.githubTokenWorkspaceFolder = "folder-tok";

      await githubAuth.clearStoredGitHubTokenWithFeedback();

      assert.strictEqual(configState.githubTokenWorkspace, undefined);
      assert.strictEqual(configState.githubTokenWorkspaceFolder, undefined);
      assert.deepStrictEqual(
        configUpdates.map(({ target }) => target),
        [
          vscodeStub.ConfigurationTarget.Workspace,
          vscodeStub.ConfigurationTarget.WorkspaceFolder,
        ],
      );
      assert.deepStrictEqual(informationMessages, ["token cleared"]);
    },
  },
  {
    name: "Clear-token feedback reports no stored token",
    run: async () => {
      await githubAuth.clearStoredGitHubTokenWithFeedback();
      assert.deepStrictEqual(informationMessages, ["token not stored"]);
      assert.deepStrictEqual(errorMessages, []);
    },
  },
  {
    name: "Clear-token feedback reports deletion failure",
    run: async () => {
      secretMap.set(SECRET_KEY, "secret-tok");
      secretDeleteError = new Error("SecretStorage unavailable");

      await githubAuth.clearStoredGitHubTokenWithFeedback();

      assert.deepStrictEqual(informationMessages, []);
      assert.deepStrictEqual(errorMessages, ["token clear failed"]);
      assert.strictEqual(secretMap.get(SECRET_KEY), "secret-tok");
    },
  },
  {
    name: "Config change syncs new token into SecretStorage",
    run: async () => {
      secretMap.set(SECRET_KEY, "old-tok");
      configState.githubToken = "new-tok";

      await githubAuth.syncConfiguredGitHubToken();
      assert.strictEqual(secretMap.get(SECRET_KEY), "new-tok");
    },
  },
  {
    name: "Clearing config token keeps the SecretStorage token",
    run: async () => {
      secretMap.set(SECRET_KEY, "old-tok");
      configState.githubToken = "";

      await githubAuth.syncConfiguredGitHubToken();
      assert.strictEqual(secretMap.get(SECRET_KEY), "old-tok");

      const result = await githubAuth.resolveGitHubToken();
      assert.strictEqual(result.source, "secret");
    },
  },
  {
    name: "Removing the leftover plaintext copy keeps the stored token",
    run: async () => {
      configState.githubToken = "legacy-tok";
      warningChoice = "remove";

      await githubAuth.offerToRemoveLegacyPlaintextGitHubToken();

      assert.deepStrictEqual(warningMessages, ["plaintext copy"]);
      assert.strictEqual(configState.githubToken, undefined);
      assert.strictEqual(secretMap.get(SECRET_KEY), "legacy-tok");
      assert.deepStrictEqual(informationMessages, ["plaintext removed"]);
    },
  },
  {
    name: "Dismissing the plaintext offer keeps the setting and stops asking",
    run: async () => {
      configState.githubToken = "legacy-tok";
      warningChoice = "never";

      await githubAuth.offerToRemoveLegacyPlaintextGitHubToken();
      await githubAuth.offerToRemoveLegacyPlaintextGitHubToken();

      assert.strictEqual(warningMessages.length, 1);
      assert.strictEqual(configState.githubToken, "legacy-tok");
    },
  },
  {
    name: "Migration, sync, and clear mutations stay ordered",
    run: async () => {
      configState.githubToken = "legacy-tok";
      const originalStore = secretStorage.store;
      let releaseStore;
      let markStoreStarted;
      const storeStarted = new Promise((resolve) => {
        markStoreStarted = resolve;
      });
      const storeGate = new Promise((resolve) => {
        releaseStore = resolve;
      });
      secretStorage.store = async (key, value) => {
        markStoreStarted();
        await storeGate;
        secretMap.set(key, value);
      };

      try {
        const migration =
          githubAuth.migrateConfiguredGitHubTokenToSecretStorage();
        await storeStarted;
        configState.githubToken = "synced-tok";
        const sync = githubAuth.syncConfiguredGitHubToken();
        const clear = githubAuth.clearStoredGitHubTokenWithFeedback();
        releaseStore();

        assert.strictEqual(await migration, true);
        await sync;
        await clear;
        assert.strictEqual(secretMap.has(SECRET_KEY), false);
        assert.deepStrictEqual(informationMessages, ["token cleared"]);
      } finally {
        secretStorage.store = originalStore;
      }
    },
  },
  {
    name: "gh CLI active-user token is cached, shared by concurrent callers, and expires",
    run: async () => {
      const auth = loadGithubAuth();
      let now = 1_000_000;
      const originalNow = Date.now;
      Date.now = () => now;
      let calls = 0;
      execHandler = (_command, _options, callback) => {
        calls += 1;
        setImmediate(() => callback(null, `tok-${calls}\n`, ""));
      };

      try {
        const [first, second] = await Promise.all([
          auth.getGhCliToken(),
          auth.getGhCliToken(),
        ]);
        assert.deepStrictEqual([first, second], ["tok-1", "tok-1"]);
        assert.strictEqual(calls, 1, "concurrent lookups share one process");

        now += 59_000;
        assert.strictEqual(await auth.getGhCliToken(), "tok-1");
        assert.strictEqual(calls, 1, "a value inside the TTL is reused");

        now += 2_000;
        assert.strictEqual(await auth.getGhCliToken(), "tok-2");
        assert.strictEqual(calls, 2, "an expired value is read again");
      } finally {
        Date.now = originalNow;
      }
    },
  },
  {
    name: "gh CLI lookup for a named account is never cached or served from the cache",
    run: async () => {
      const auth = loadGithubAuth();
      let calls = 0;
      execHandler = (command, _options, callback) => {
        calls += 1;
        callback(
          null,
          command.includes("--user other") ? "other-tok\n" : "active-tok\n",
          "",
        );
      };

      assert.strictEqual(await auth.getGhCliToken(), "active-tok");
      assert.strictEqual(await auth.getGhCliTokenForUser("other"), "other-tok");
      assert.strictEqual(await auth.getGhCliTokenForUser("other"), "other-tok");
      assert.strictEqual(calls, 3, "the named lookups bypass the cache");
      assert.strictEqual(await auth.getGhCliToken(), "active-tok");
      assert.strictEqual(calls, 3, "the active-user cache is not overwritten");
    },
  },
  {
    name: "a gh CLI timeout backs off, warns once per session, and is not mistaken for a missing gh",
    run: async () => {
      const auth = loadGithubAuth();
      let now = 5_000_000;
      const originalNow = Date.now;
      Date.now = () => now;
      let calls = 0;
      execHandler = (_command, _options, callback) => {
        calls += 1;
        callback(
          Object.assign(new Error("timed out"), {
            killed: true,
            signal: "SIGTERM",
          }),
          "",
          "",
        );
      };

      try {
        assert.strictEqual(await auth.getGhCliToken(), null);
        assert.strictEqual(calls, 1);
        assert.strictEqual(await auth.getGhCliToken(), null);
        assert.strictEqual(await auth.getGhCliTokenForUser("other"), null);
        assert.strictEqual(
          await auth.isGhCliAvailable(),
          true,
          "a slow gh is installed, so no install guidance",
        );
        assert.strictEqual(calls, 1, "no process is started during the back-off");
        assert.deepStrictEqual(warningMessages, ["gh timed out"]);
        assert.strictEqual(loggerWarnings.length, 1);

        now += 2 * 60 * 1000 + 1;
        assert.strictEqual(await auth.getGhCliToken(), null);
        assert.strictEqual(calls, 2, "the back-off ends after two minutes");
        assert.strictEqual(warningMessages.length, 1, "one warning per session");

        auth.resetGhCliTokenState();
        assert.strictEqual(await auth.getGhCliToken(), null);
        assert.strictEqual(calls, 3, "an explicit re-check skips the back-off");
        assert.strictEqual(warningMessages.length, 1, "a reset does not re-warn");
      } finally {
        Date.now = originalNow;
      }
    },
  },
  {
    name: "an ordinary gh failure is remembered briefly, neither backs off nor warns, and a missing warning API is harmless",
    run: async () => {
      const auth = loadGithubAuth();
      let now = 7_000_000;
      const originalNow = Date.now;
      Date.now = () => now;
      let calls = 0;
      execHandler = (_command, _options, callback) => {
        calls += 1;
        callback(new Error("not logged in"), "", "");
      };

      try {
        assert.strictEqual(await auth.getGhCliToken(), null);
        assert.strictEqual(await auth.getGhCliToken(), null);
        assert.strictEqual(calls, 1, "a logged-out gh is not started per call");

        now += 16_000;
        assert.strictEqual(await auth.getGhCliToken(), null);
        assert.strictEqual(calls, 2, "the answer is read again after a moment");

        // Logging in from a terminal is picked up by an explicit re-check at once.
        execHandler = (_command, _options, callback) => callback(null, "tok\n", "");
        assert.strictEqual(await auth.getGhCliToken(), null);
        auth.resetGhCliTokenState();
        assert.strictEqual(await auth.getGhCliToken(), "tok");
      } finally {
        Date.now = originalNow;
      }

      assert.strictEqual(await auth.isGhCliAvailable(), true);
      assert.deepStrictEqual(warningMessages, []);

      const originalWarning = vscodeStub.window.showWarningMessage;
      vscodeStub.window.showWarningMessage = undefined;
      auth.resetGhCliTokenState();
      try {
        execHandler = (_command, _options, callback) =>
          callback(Object.assign(new Error("timed out"), { killed: true }), "", "");
        assert.strictEqual(await auth.getGhCliToken(), null);
        assert.strictEqual(loggerWarnings.length, 1, "the timeout was reached");
      } finally {
        vscodeStub.window.showWarningMessage = originalWarning;
      }
    },
  },
  {
    name: "only a 401 rejection of a settled gh token forces a new lookup",
    run: async () => {
      const auth = loadGithubAuth();
      let now = 9_000_000;
      const originalNow = Date.now;
      Date.now = () => now;
      let calls = 0;
      execHandler = (_command, _options, callback) => {
        calls += 1;
        callback(null, calls === 1 ? "old-tok\n" : "new-tok\n", "");
      };

      try {
        assert.strictEqual(await auth.getGhCliToken(), "old-tok");

        now += 30_000;
        assert.strictEqual(
          await auth.resolveGitHubTokenAfterFailure("old-tok"),
          undefined,
          "a 403/404 keeps the cache, so the same token is simply exhausted",
        );
        assert.strictEqual(calls, 1);

        const recovered = await auth.resolveGitHubTokenAfterFailure(
          "old-tok",
          undefined,
          { rejected: true },
        );
        assert.deepStrictEqual(recovered, { token: "new-tok", source: "gh-cli" });
        assert.strictEqual(calls, 2, "a 401 re-reads gh and finds the switched account");

        // The value just read is too fresh to be re-read for the same rejection.
        now += 1_000;
        await auth.resolveGitHubTokenAfterFailure("new-tok", undefined, {
          rejected: true,
        });
        assert.strictEqual(calls, 2);
      } finally {
        Date.now = originalNow;
      }
    },
  },
  {
    name: "a successful account switch drops the cache, a failed one keeps it",
    run: async () => {
      const auth = loadGithubAuth();
      let calls = 0;
      let switchFails = true;
      execHandler = (command, _options, callback) => {
        if (command.includes("auth switch")) {
          callback(switchFails ? new Error("no such account") : null, "", "");
          return;
        }
        calls += 1;
        callback(null, calls === 1 ? "first\n" : "second\n", "");
      };

      assert.strictEqual(await auth.getGhCliToken(), "first");
      assert.strictEqual(await auth.switchGhCliAccount("x"), false);
      assert.strictEqual(await auth.getGhCliToken(), "first");
      assert.strictEqual(calls, 1);

      switchFails = false;
      assert.strictEqual(await auth.switchGhCliAccount("x"), true);
      assert.strictEqual(await auth.getGhCliToken(), "second");
      assert.strictEqual(calls, 2);
    },
  },
  {
    name: "a lookup that started before a reset never hands its token to a caller",
    run: async () => {
      const auth = loadGithubAuth();
      const pending = [];
      execHandler = (_command, _options, callback) => {
        pending.push(callback);
      };

      const waiting = auth.getGhCliToken();
      await new Promise((resolve) => setImmediate(resolve));
      assert.strictEqual(pending.length, 1);

      auth.resetGhCliTokenState();
      pending[0](null, "previous-account\n", "");
      await new Promise((resolve) => setImmediate(resolve));
      assert.strictEqual(pending.length, 2, "the caller retries after the reset");
      pending[1](null, "current-account\n", "");

      assert.strictEqual(await waiting, "current-account");
      execHandler = () => assert.fail("the current value must be cached");
      assert.strictEqual(await auth.getGhCliToken(), "current-account");
    },
  },
  {
    name: "a stale lookup's timeout does not start a back-off after a reset",
    run: async () => {
      const auth = loadGithubAuth();
      const pending = [];
      execHandler = (_command, _options, callback) => {
        pending.push(callback);
      };

      const waiting = auth.getGhCliToken();
      await new Promise((resolve) => setImmediate(resolve));
      auth.resetGhCliTokenState();
      pending[0](Object.assign(new Error("timed out"), { killed: true }), "", "");
      await new Promise((resolve) => setImmediate(resolve));
      pending[1](null, "fresh\n", "");

      assert.strictEqual(await waiting, "fresh");
      assert.deepStrictEqual(warningMessages, []);
    },
  },
  {
    name: "the mid-request credential fallback waits for gh only as long as the HTTP timeout, and the lookup finishes in the background",
    run: async () => {
      const auth = loadGithubAuth();
      const pending = [];
      execHandler = (_command, _options, callback) => {
        pending.push(callback);
      };
      const delays = [];
      const realSetTimeout = global.setTimeout;
      global.setTimeout = (callback, ms, ...rest) => {
        delays.push(ms);
        return realSetTimeout(callback, 0, ...rest);
      };

      try {
        assert.strictEqual(
          await auth.resolveGitHubTokenAfterFailure("failed-tok"),
          undefined,
        );
      } finally {
        global.setTimeout = realSetTimeout;
      }
      assert.ok(delays.includes(5000), "the wait is bounded by the 5 s HTTP limit");
      assert.strictEqual(pending.length, 1);

      pending[0](null, "late-tok\n", "");
      await new Promise((resolve) => setImmediate(resolve));
      execHandler = () => assert.fail("the finished lookup must be reused");
      assert.strictEqual(await auth.getGhCliToken(), "late-tok");
    },
  },
  {
    name: "the explicit authentication status command re-reads gh instead of the cache",
    run: async () => {
      const source = fs.readFileSync(
        path.join(__dirname, "..", "src", "extension.ts"),
        "utf8",
      );
      assert.match(
        source,
        /"resourceNinja\.showGitHubAuthStatus",\s*async \(\) => \{[^}]*?resetGhCliTokenState\(\);\s*const auth = await checkGitHubAuth\(\);/,
      );
    },
  },
];

async function main() {
  let passed = 0;
  for (const test of tests) {
    resetState();
    try {
      await test.run();
      passed += 1;
      console.log(`  PASS: ${test.name}`);
    } catch (error) {
      console.error(`  FAIL: ${test.name}`);
      console.error(`    ${error.message}`);
      process.exitCode = 1;
    }
  }

  console.log(`\n${passed}/${tests.length} github-auth tests passed`);
  if (passed === tests.length) {
    console.log("RESULT=PASS");
  } else {
    console.log("RESULT=FAIL");
    process.exitCode = 1;
  }

  // Restore the monkeypatched execFile so the harness leaves no global side effects.
  realChildProcess.execFile = originalExecFile;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
