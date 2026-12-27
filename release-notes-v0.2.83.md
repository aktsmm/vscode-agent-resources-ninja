# Agent Resources Ninja v0.2.83

## Highlights

- **A rate limit caused by SSO now says so.** When GitHub rejects your login for organization SSO and the anonymous 60/hour limit runs out, the notice says the repository was not judged deleted and offers **Authorize SSO**, **Retry now** and **Show details**.
- **The SSO authorization link now appears for enterprise organizations** such as MicrosoftDocs and microsoft. It was previously ignored.
- Failed automatic resumes are reported, automatic notices repeat at most once a day per cause, and each failed source logs one line without secrets.

## Compatibility

- The shared `sources.json` / `index.json`, rate-limit resume record and skill folder lock contracts are unchanged. `resourceNinja.refCatalogFormat` remains supported and unchanged.

## Artifact

- `agent-resources-ninja-0.2.83.vsix`: 667,645 bytes, SHA256 `8099D2E5C0BE9FF508CD39F93D53B0F5FE96826BD9CAA2953EA4F02DAD1C9977`
- Checked: 132/132 regression tests including upstream sync, smoke 10 passing (1 pending), isolated install, runtime audit 0. In an isolated window with an SSO-rejected login and a simulated anonymous limit, the stale update, **Retry now**, the automatic resume and a single-source update showed the new notice, and no log contained a token or authorization link. Completing SSO authorization was not tested.
