# Agent Resources Ninja v0.2.77

## Highlights

- **Safer uninstall.** A resource that reinstalling would restore exactly goes to the Trash without asking, with a **Reinstall** button. Edited, local, removed or unverifiable resources are confirmed with the reason, nested skills are named, and both installed views support multi-selection. New setting: `resourceNinja.uninstallConfirmation`.
- **Bulk reinstall keeps your copy when the download fails.** Reinstall All, group and multiple-selection reinstall keep a copy before removing and put it back when the new one fails or is incomplete ([#10](https://github.com/aktsmm/vscode-agent-resources-ninja/issues/10)).
- **Missing resources are reported once**, not in every folder, and upstream renames and removals are explained with a proposed replacement.
- **Search installed resources**, clearer search results, errors with **Retry**, and cancellable long operations.
- **Agent Skills Ninja alignment.** Output settings follow values you explicitly set there, shared sources are no longer lost, and removing the plaintext GitHub token keeps the stored one.

See the CHANGELOG for the full list.

## Compatibility

- The shared `sources.json` / `index.json` contract is unchanged. `resourceNinja.refCatalogFormat` remains supported and unchanged.
- Bundled Resource Index v1.34.0 (2,655 resources across 22 sources); 135 entries that no longer exist upstream were removed.

## Verification

- TypeScript compilation and lint passed. The resource regression suite (122 scripts) and the Extension Host smoke test (10 passing, 1 pending) passed, also from a clean clone with an aliased temp folder.
- The upstream catalog check passed. Runtime `npm audit` reported 0 vulnerabilities; dependencies are unchanged since v0.2.76.
- In an isolated VS Code (redirected profile and shared store), uninstall confirmations, multi-selection, Reinstall-toast protection, shared sources, renamed-upstream and hook warnings, the once-only missing notice, installed search, and bulk reinstall restore after a failed download were exercised through the UI.
- Not exercised in a live window: the plaintext token removal prompt, settings inheritance from Agent Skills Ninja, and the unsaved-edit detection through links (covered by tests).

## Artifact

- VSIX: `artifacts/vsix/agent-resources-ninja-0.2.77.vsix`
- Size: 647,997 bytes
- SHA256: `8A64073E50134EDAC72C138188035924FFAA5A2099C89BAEFA4F8A857201C2BE`
