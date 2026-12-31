# Agent Resources Ninja v0.2.86

Includes the changes prepared as 0.2.85, which was not published separately.

## Highlights

- **Removed resources stay removed.** After a source is read completely, entries only the bundled catalog still lists no longer come back.
- **Descriptions follow upstream**, newer scans are not undone, and a resource that could not be fetched stays in the index.
- **Unreadable and edited files are kept.** A damaged `.skill-meta.json` or local index is left as it is, and an edited plugin file under its earlier name is no longer moved to the Recycle Bin.
- **Interrupted updates.** When VS Code closed while a skill folder was moved away, the next start restores it; other records can be reviewed with **Review Interrupted Updates**.
- **Single reinstall** of User / Global skills, MCP configs and single hook config files.
- **Retry** after network or server errors, no success message when nothing was written, and **Report Bug** for failed group updates.
- The git fallback uses your `git.path` setting; `ce-commit` / `ce-worktree` (retired upstream) left the bundled catalog.

## Behaviour changes

- An English description edited with the chat tool is replaced by the upstream one at the next update.
- Line endings and a BOM are ignored only in known text formats with valid UTF-8 (same list as Agent Skills Ninja). Other files now count as edited when they differ.
- Hook folders and plugins still use **Reinstall All** instead of a single reinstall.

## Compatibility

- The shared `sources.json` / `index.json` and skill folder lock contracts are unchanged; index entries gain optional `scannedAt` and local sources `completeScanAt`, which older versions ignore. `resourceNinja.refCatalogFormat` is unchanged.
