# Agent Resources Ninja v0.2.76

## Highlights

- **A slow gh CLI no longer silently leaves GitHub calls unauthenticated.** On a PC where starting a process takes tens of seconds, the 5-second limit on `gh auth token` always expired, so GitHub was called without a credential (60 requests per hour) and updates failed with a rate-limit error. The gh lookup now waits up to 60 seconds, shares one lookup between concurrent callers, and reuses the result for 60 seconds. After a timeout it backs off for 2 minutes instead of waiting again on every call, shows one warning per session, and no longer reports a slow gh as "not installed". A gh that is not logged in is remembered for 15 seconds, so a refresh over many sources does not start it once per request. A token GitHub rejects with 401 is read again, a successful account switch resets the cache, and **Show GitHub Authentication Status** always re-reads gh. A request that is already running still waits for gh no longer than 5 seconds; the lookup finishes in the background.
- **Leftover shared-folder lock staging files are cleaned up.** Processes killed while taking the shared index lock left `index.lock.<id>` and `index.lock.refresh-<id>` files in the shared `agent-ninja` folder. After the lock is acquired, once per process, files with exactly those names that are more than 24 hours old are deleted (at most 20 per run, errors ignored). `index.lock` itself, `.reclaim-` files, folders and any other name are never touched. The rule is identical to the one in Agent Skills Ninja, and the task no longer starts if the lock was lost during the cleanup.

## Compatibility

- The shared store contract (lock payload, stale windows, reclaim file name) is unchanged; the staging sweep rule is added to it and matches the sibling extension (commit 58058c8 of vscode-agent-skill-ninja). `resourceNinja.refCatalogFormat` remains supported and unchanged.
- Bundled Resource Index remains v1.33.0 (2,774 resources across 23 sources).

## Verification

- TypeScript compilation and lint passed. The resource regression suite (120 scripts) and the upstream catalog check (123 scripts) passed. Runtime `npm audit` reported 0 vulnerabilities; the full audit is blocked on the build machine by a registry policy.
- The Extension Host smoke test was not run: a VS Code updater held the `vscode-updating` mutex for the whole session, and the launcher refuses to start in that state. The changed entry point (`Show GitHub Authentication Status` now resets the gh state first) is covered by a source check and unit tests.
- An independent read-only review of the diff found no defects. The earlier plan review (rubber-duck) found five issues that were fixed before implementation: invalidating the cache on 403/404, the 60-second gh wait versus the operation budget, incomplete reset fencing, an unwired re-check command, and a sweep that could start a task after losing its lease.
- The timeout warning and the sweep were not observed in a live VS Code window.

## Artifact

- VSIX: `artifacts/vsix/agent-resources-ninja-0.2.76.vsix`
- Size: 640,857 bytes
- SHA256: `A2102E2AD1C5F3C866F0CA972BBF7430B16C2EE54E0241B7C6F3CD0607CA3F0F`
