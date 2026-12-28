# Agent Resources Ninja v0.2.84

## Highlights

- **Public repositories are read with git when the API cannot be used.** When organization SSO rejects your login or the API is rate limited, index updates, installs, reinstalls and update checks read public repositories with your installed `git`, without your credentials or git settings (only proxy and CA settings). Private repositories and missing git behave as before. The repository ID shown on the public page must match the recorded one.
- **Authorize SSO no longer opens a 404 page** for gh CLI, OAuth and app logins. It opens the organization's sign-in page and shows the `gh auth refresh -h github.com` step.
- **One organization's SSO limit no longer skips other sources.**

## Compatibility

- The shared `sources.json` / `index.json` and skill folder lock contracts are unchanged. The rate-limit resume record gains optional per-source retry times that older versions ignore. `resourceNinja.refCatalogFormat` remains supported and unchanged.
