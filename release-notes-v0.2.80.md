# Agent Resources Ninja v0.2.80

## Highlights

- **Enter keeps your edits.** In every dialog that can overwrite local edits, the keeping choice is now the first (default) button. Before, pressing Enter as such a dialog appeared overwrote the edits.

## Compatibility

- The shared `sources.json` / `index.json` and skill folder lock contracts are unchanged. `resourceNinja.refCatalogFormat` remains supported and unchanged.

## Artifact

- `agent-resources-ninja-0.2.80.vsix`: 663,517 bytes, SHA256 `809BBD77261FE5A5F9587A5E4085B05CCF77E2BA0B88C71E19ADFD316EB18921`
- Checked: 131/131 regression tests including upstream sync, smoke 10 passing (1 pending), isolated install, runtime audit 0, and Enter on each overwrite dialog in an isolated window kept the edits.
