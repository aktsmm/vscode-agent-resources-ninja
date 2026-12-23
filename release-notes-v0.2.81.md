# Agent Resources Ninja v0.2.81

## Highlights

- **Install asks before replacing edited copies.** Installing from Browse (single, multi-select, plugin or curated set) over an existing copy with local edits, or one that cannot be verified, now asks first. **Keep Edited Items** is the default and installs only the rest. Plugins record no upstream version, so installing over an installed plugin always asks.

## Compatibility

- The shared `sources.json` / `index.json` and skill folder lock contracts are unchanged. `resourceNinja.refCatalogFormat` remains supported and unchanged.

## Artifact

- `agent-resources-ninja-0.2.81.vsix`: 664,424 bytes, SHA256 `290D81EAC12D483F8551B67CDE902FFE0FB70D4CC9983F9EFEB60A9A40F865A6`
- Checked: 131/131 regression tests including upstream sync, smoke 10 passing (1 pending), isolated install, runtime audit 0, and in an isolated window Enter on the new dialog kept the edit while an unchanged older copy was replaced without a question.
