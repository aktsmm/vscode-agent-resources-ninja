# Agent Resources Ninja v0.2.84

## Highlights

- **Public repositories are read with git when the API cannot be used.** When organization SSO rejects your login or the API is rate limited, index updates, installs, reinstalls and update checks read public repositories with your installed `git`, without your credentials or git settings (only proxy and CA settings). Private repositories and missing git behave as before. The repository ID shown on the public page must match the recorded one.
- **Authorize SSO no longer opens a 404 page** for gh CLI, OAuth and app logins. It opens the organization's sign-in page and shows the `gh auth refresh -h github.com` step.
- **One organization's SSO limit no longer skips other sources.**

## Compatibility

- The shared `sources.json` / `index.json` and skill folder lock contracts are unchanged. The rate-limit resume record gains optional per-source retry times that older versions ignore. `resourceNinja.refCatalogFormat` remains supported and unchanged.

## Artifact

- `agent-resources-ninja-0.2.84.vsix`: 674,403 bytes, SHA256 `5FDAE394444CBAB7D50E533E5976C63637597A9C384E9FE45588B82D52D7023A`
- Checked: 133/133 regression tests including upstream sync, smoke 10 passing (1 pending), isolated install, runtime audit 0. In an isolated window with the API blocked or rate limited, adding a source, updating a source, installing a skill and updating a source whose login was rejected for SSO worked through git. The SSO rejection and limits were simulated; completing SSO authorization, real proxies and macOS / Linux were not tested.
