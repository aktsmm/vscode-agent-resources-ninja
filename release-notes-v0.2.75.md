# Agent Resources Ninja v0.2.75

## Highlights

- **Quieter startup skill update check.** Your own skills (no upstream) are no longer counted as "not checkable", so the warning appears only for remote skills that really could not be compared. A changed skill inside a OneDrive, Dropbox or Google Drive folder, which the extension can never update, is no longer offered in the Update All prompt (it used to end as "skipped 1"). It is shown once per check interval as a read-only notice, and in the manual check result with the reason. The manual check always runs and shows each kind of count separately.
- **Resource folders inside a skill no longer trip the scan depth limit.** Reaching the 3-level limit was reported as "some skills may not have been found" even when the deep folder was only a skill's own `scripts` or `assets`. The scan now reads below the limit within a small shared budget; if it holds no `SKILL.md`, the scan counts as complete. A skill really nested too deep, an unreadable folder, or a tree beyond the budget is still reported, and a depth-limit-only result backs off for the same 14-day interval instead of repeating at every startup. A network or scan failure still retries at the next startup.
- **A spent rate-limit resume record is finally removed.** After the automatic resume following a GitHub rate limit had been tried once, the record stayed in the shared folder forever, because the cleanup named the current window as owner although nobody had claimed the record. Every startup logged "Automatic rate-limit resume is exhausted". The cleanup now uses the owner exactly as read from the record. The deferred sources are still refreshed by Update Index.

## Compatibility

- The shared store contract (lock payload, stale windows, reclaim file name) is unchanged. `resourceNinja.refCatalogFormat` remains supported and unchanged.
- Bundled Resource Index remains v1.33.0 (2,774 resources across 23 sources).
- A changed skill that the extension cannot update (synchronized folder) must be updated by copying it outside the synced folder or reinstalling manually.

## Verification

- TypeScript compilation and lint passed. The resource regression suite (120 scripts) and the Extension Host smoke test passed (10 passing).
- Independent read-only reviews (three plan rounds and three implementation rounds) found defects that were fixed before this release: a cancelled check leaving a back-off behind, failures going silent when a blocked skill left the candidate list, a capped diagnostic list hiding a depth-only scan, a skill that once had a baseline being counted as local-only, the boundary folder's own `SKILL.md` reported as hidden, and the probe budget resetting per folder.
- The new notices and the removal of the stale record were not observed in a live VS Code window; they are covered by unit, source and stub tests.

## Artifact

- VSIX: `artifacts/vsix/agent-resources-ninja-0.2.75.vsix`
- Size: 638,253 bytes
- SHA256: `3FB99B464CB45508067DCC7BFA3AEA9EF6162390DB27F4334F85321C1F5E3702`
