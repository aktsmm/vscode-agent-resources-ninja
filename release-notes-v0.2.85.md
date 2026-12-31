# Agent Resources Ninja v0.2.85

## Highlights

- **Descriptions follow upstream.** Updating a source now takes the author's current description; Japanese descriptions are preserved. An English description edited with the chat tool is replaced at the next update.
- **Newer scans are not undone** by the bundled catalog or the shared index, and a resource that could not be fetched stays in the index.
- **Unreadable files are not overwritten.** A damaged `.skill-meta.json` or local index is left as it is.
- **Translations survive reinstall**, and `ce-commit` / `ce-worktree` (retired upstream) are removed from the bundled catalog.

## Compatibility

- The shared `sources.json` / `index.json` and skill folder lock contracts are unchanged; index entries gain an optional `scannedAt` field that older versions ignore. `resourceNinja.refCatalogFormat` remains supported and unchanged.
