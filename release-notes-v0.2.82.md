# Agent Resources Ninja v0.2.82

## Highlights

- **Source updates use far fewer GitHub API calls.** Updating a source asked GitHub for license files that did not exist, up to three per resource. Large sources could use up the hourly limit and report "rate limit", especially when the update continued without a login that GitHub had rejected (for example organization SSO). Only license files that exist in the repository are read now.
- The resulting index is the same as before.
- The bundled catalog drops `ce-compound-refresh`, `ce-promote` and `ce-test-xcode`, which Compound Engineering removed upstream on 2026-12-25.

## Compatibility

- The shared `sources.json` / `index.json` and skill folder lock contracts are unchanged. `resourceNinja.refCatalogFormat` remains supported and unchanged.

## Artifact

- `agent-resources-ninja-0.2.82.vsix`: 664,681 bytes, SHA256 `DA4DE30FA964F741B104756E7A986320F3A044E0F00B9A8419509F5BAC133262`
- Checked: 131/131 regression tests including upstream sync, smoke 10 passing (1 pending), isolated install, runtime audit 0. Old and new scans of the same input give identical output. In an isolated window with an SSO-rejected login, updating MicrosoftDocs Agent Skills (202 resources) made 3 `api.github.com` requests.
