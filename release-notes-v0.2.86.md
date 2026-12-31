# Agent Resources Ninja v0.2.86

## Highlights

- **Review Interrupted Updates.** Recovery records left by an interrupted skill update can be reviewed: open the retained copy, or release a record whose copy is gone. Only the record is removed.
- **Single reinstall of User / Global skills**, verified before the current copy is replaced.
- **Retry** is offered again when a reinstall failed only because of a network or server error.
- **No success message when nothing was written**, and failed group updates offer **Report Bug**.

## Behaviour changes

- Line endings and a BOM are ignored only in known text formats with valid UTF-8 (same list as Agent Skills Ninja). Other files now count as edited when they differ.
- `resourceNinja.refCatalogFormat` and the shared `sources.json` / `index.json` / skill folder lock contracts are unchanged.
