# Agent Resources Ninja v0.2.78

## Highlights

- **Bulk reinstall starts at once.** It shows cancellable progress immediately, updates the index itself and never stops behind a notification that hides after a few seconds. Only one bulk operation runs at a time, and Retry is a button on the result.
- **Edits are asked about before they are overwritten.** Bulk reinstall lists edited or unverifiable resources with "Overwrite and Reinstall" or "Reinstall Without Them". If GitHub cannot be reached or is rate limited, it stops with the cause and changes nothing. `__pycache__`, `*.pyc` and `.DS_Store` are not treated as edits.
- **Restoring a copy after a failed reinstall** no longer loses the race against background metadata updates; a copy that still cannot be put back is reported at the next startup.
- **Icons and row buttons.** Output regeneration is the pencil, update check the circular arrow, and row buttons are back where they were before 0.2.77.

## Artifact

- VSIX: `agent-resources-ninja-0.2.78.vsix`
- Size: 651,524 bytes
- SHA256: `BD500F95C1FBFA490FA177AF78DD12574F782AE1C1695562D9CC6B181F39DDE9`
- Built from `c01f6c2`; a rebuild of the same commit has identical entry contents.

## Verification

- `npm run test:upstream`: 127/127, including the network checks. `npm test`: 10 passing, 1 pending. `npm run audit:runtime`: 0 vulnerabilities.
- The full `npm audit` could not reach its endpoint through the registry proxy; dependency entries are unchanged from 0.2.77.
- Live in an isolated VS Code: Workspace and User / Global group reinstall with an edited skill kept, Reinstall Selected, clean and edited uninstall, offline abort, Cancel, and refusal of a second bulk operation.

## Compatibility

- The shared `sources.json` / `index.json` contract is unchanged. `resourceNinja.refCatalogFormat` remains supported and unchanged.
