# Agent Resources Ninja v0.2.78

## Highlights

- **Bulk reinstall starts at once.** It shows cancellable progress immediately, updates the index itself and never stops behind a notification that hides after a few seconds. Only one bulk operation runs at a time, and Retry is a button on the result.
- **Edits are asked about before they are overwritten.** Bulk reinstall lists edited or unverifiable resources with "Overwrite and Reinstall" or "Reinstall Without Them". If GitHub cannot be reached or is rate limited, it stops with the cause and changes nothing. `__pycache__`, `*.pyc` and `.DS_Store` are not treated as edits.
- **Restoring a copy after a failed reinstall** no longer loses the race against background metadata updates; a copy that still cannot be put back is reported at the next startup.
- **Icons and row buttons.** Output regeneration is the pencil, update check the circular arrow, and row buttons are back where they were before 0.2.77.

## Compatibility

- The shared `sources.json` / `index.json` contract is unchanged. `resourceNinja.refCatalogFormat` remains supported and unchanged.
