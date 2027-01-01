# Agent Resources Ninja v0.2.87

## Highlights

- **Re-adding a preset source restores it.** Adding the URL of a bundled preset now keeps its ID and settings instead of creating a second source. If an earlier version already created such a copy, remove it and add the URL again.

## Compatibility

- The shared `sources.json` / `index.json` and skill folder lock contracts are unchanged. `resourceNinja.refCatalogFormat` is unchanged.

## Artifact

- `agent-resources-ninja-0.2.87.vsix`: 684,647 bytes, SHA256 `9F7E2126779723061AD204396C1B01C01ABFD9B5AB67FFEA61F6B0EB67967125`
- Checked: 134/134 regression tests including upstream sync, smoke 10 passing (1 pending), isolated install, and in an isolated window with Agent Skills Ninja 0.9.79: removing and re-adding a preset, Skill's index update seeing the same source, and a concurrent Reinstall All that kept an edited skill. The local `npm audit` is blocked by the registry policy; dependencies are unchanged since 0.2.84, whose runtime audit found nothing.
