# Agent Resources Ninja v0.2.79

## Highlights

- **The group ↻ updates only what changed.** Skills, Agents, Prompts, Instructions and Cursor Rules groups, in Workspace Resources and User / Global, check upstream and update changed copies only. Edited copies and copies without a version record are asked about first. **Update Changed Only** and **Reinstall All** are on the right-click menu. Hook, MCP and plugin groups still reinstall everything and say so.
- **Safer replacement.** User / Global skills are swapped only after the new copy is verified; single files are written after a backup is saved.
- **Shared skill folder lock** with Agent Skills Ninja, so the two extensions never rewrite the same skill folder at once.
- **Better side by side.** The extensions no longer list or touch each other's update staging folders, refusals name the other extension and its backup, and batch results say when items were kept because they changed meanwhile.

## Compatibility

- The shared `sources.json` / `index.json` contract is unchanged. `resourceNinja.refCatalogFormat` remains supported and unchanged.
- The new skill folder lock adds `skill-locks` and `skill-recovery` under the shared `agent-ninja` folder. Full protection needs both extensions on a version with the lock.

## Artifact

- `agent-resources-ninja-0.2.79.vsix`: 662,972 bytes, SHA256 `803EFB82C3C572A3ED460D71C391B9AE1F7FC8F6DB3D607B36FF1601740C9D3E`
- Checked: 130/130 regression tests including upstream sync, smoke 10 passing (1 pending), isolated install, runtime audit 0, and a combined run with Agent Skills Ninja 0.9.74.
