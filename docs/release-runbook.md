# Release Runbook

This is the tracked release source of truth for Agent Resources Ninja. Local `.github` instructions may add operator context, but they must not contradict this runbook.

## 1. Confirm the Target Version

Before changing files, confirm that `vX.Y.Z` is not already published:

```powershell
npx --yes @vscode/vsce show yamapan.agent-resources-ninja --json
git ls-remote --tags origin vX.Y.Z
gh release view vX.Y.Z --json "tagName,name,url,isDraft,isPrerelease"
```

If the version already exists in the Marketplace or remote tags, increment the version. Do not move an existing release tag.

## 2. Validate Marketplace Credentials

Check the credential before changing any release metadata, so an expired PAT does not leave a bumped version behind. Skip this when publishing with Trusted Publishing (section 7):

```powershell
npm run release:vsce -- verify-pat
```

The wrapper checks the Process-scoped PAT first and then the User-scoped PAT. Never print, commit, or paste `VSCE_PAT` into logs or documentation, and never run `vsce publish --help` with it set: the help output shows the environment value as the `--pat` default. A publishing PAT needs a future expiration and `Marketplace > Manage` scope.

## 3. Run Quality Gates

```powershell
npm run compile
npm run test:resources
npm run test:upstream
npm test
npm run test:locales
npm run audit:runtime
npm audit --audit-level=moderate
```

All gates must pass before packaging. Network-backed upstream checks are release-only requirements and must not be replaced by the offline suite. `npm run test:locales` runs the Extension Host smoke test twice, in English and Japanese, each in its own isolated user-data directory and workspace.

## 4. Synchronize Release Metadata

Update these files together:

- `package.json`: extension version
- `package-lock.json`: package version
- `package.nls.json`: extension version and release date
- `package.nls.ja.json`: extension version and release date
- `CHANGELOG.md`: move `Unreleased` entries into `X.Y.Z`
- `release-notes-vX.Y.Z.md`: release summary, verification, final VSIX size, and SHA256

When the bundled catalog changes, also synchronize the resource-index version and resource/source counts from `resources/skill-index.json` into both NLS files.

Any change to a packaged input after packaging invalidates the existing VSIX. Rebuild after changing `CHANGELOG.md`, package/NLS metadata, README, LICENSE, runtime bundle inputs, `.vscodeignore`, or `resources/`. Record the final size and SHA256 in the release notes only after that final build.

## 5. Build and Inspect the VSIX

```powershell
npm run package
npx --yes @vscode/vsce package --out .\artifacts\vsix\agent-resources-ninja-X.Y.Z.vsix
node scripts/test-release-hygiene.js
npm run verify:vsix
Get-Item -LiteralPath .\artifacts\vsix\agent-resources-ninja-X.Y.Z.vsix | Select-Object Name,Length,LastWriteTime
Get-FileHash -Algorithm SHA256 -LiteralPath .\artifacts\vsix\agent-resources-ninja-X.Y.Z.vsix
```

`npm run verify:vsix` installs the built VSIX into a temporary extensions directory and user-data directory with the VS Code CLI, reads the installation back with `--list-extensions --show-versions`, and compares the installed compiled entrypoint, both NLS files and the resource index with the VSIX bytes. It never touches the real profile. The release hygiene test also rejects a runtime entrypoint that still points at a sourcemap (a development bundle).

Treat the file's existence, size, timestamp, and hash as the build result. Confirm the package excludes source maps, tests, `.github`, `.vscode`, and local artifacts while retaining `dist/extension.js`.
The release hygiene test checks a published-version VSIX against its immutable Git tag (ignoring text line-ending differences), so later Unreleased edits do not invalidate the preserved artifact. Before the next version is tagged, it still compares the newly built VSIX against current worktree bytes, including binary assets.

## 6. Commit and Tag

Review the exact staged files before committing. Then commit and push `master` according to the repository Git policy.

Wait for the CI workflow to succeed on the pushed commit before tagging, publishing, or creating the GitHub Release. Local gates do not replace it: CI runs on a clean Windows checkout.

```powershell
$sha = git rev-parse HEAD
gh run list --workflow ci.yml --commit $sha --json databaseId,status,conclusion
gh run watch <databaseId> --exit-status
```

An empty list means the run has not started yet, not that it passed. If CI fails, fix it in a new commit, push, and wait again; rebuild the VSIX if the fix touches a packaged input.

Then push a new annotated `vX.Y.Z` tag on the commit that passed. Never force-push or replace an existing release tag.

## 7. Publish the Built VSIX

Publish with Trusted Publishing once the Marketplace policy exists; it needs no PAT, and global Azure DevOps PATs stop working on 2027-01-27. Until then use the PAT wrapper below.

### Trusted Publishing (OIDC)

One-time setup by the publisher owner in [publisher management](https://marketplace.visualstudio.com/manage/publishers/yamapan): **Trusted Publishing** → **Create**, with policy name `agent-resources-ninja release`, repository owner `aktsmm`, repository `vscode-agent-resources-ninja`, workflow `publish.yml`, and an empty environment. Renaming the workflow breaks the policy.

Create the GitHub Release with the verified VSIX (section 8) first, then publish that exact asset:

```powershell
gh workflow run publish.yml --ref master -f tag=vX.Y.Z
gh run list --workflow publish.yml --limit 1 --json databaseId,status,conclusion
gh run watch <databaseId> --exit-status
```

The workflow checks that every bundled catalog path still exists upstream and that the VSIX version matches the tag, and fails without publishing otherwise. After the first successful OIDC publish, the PAT can be revoked.

### PAT wrapper

For a prebuilt VSIX, invoke the PowerShell wrapper directly and pass all vsce arguments through the array parameter:

```powershell
& .\scripts\Invoke-VsceWithPat.ps1 -VsceArgs @(
  'publish',
  '-i',
  '.\artifacts\vsix\agent-resources-ninja-X.Y.Z.vsix',
  '--skip-duplicate'
)
```

Do not use `npm run release:vsce -- publish -i <path>` or `--packagePath <path>`. PowerShell parameter binding can consume the short option and make vsce interpret the path as a version.

## 8. Create and Verify the GitHub Release

Create the GitHub Release from the exact annotated tag, use `release-notes-vX.Y.Z.md` as the body, and attach the same VSIX. Verify Marketplace, GitHub Release, Git tag, and asset bytes independently. Download the Marketplace package and GitHub asset, then compare both size and SHA256 with the local VSIX.

Marketplace listing metadata is eventually consistent. If it still shows the previous version after a successful publish, download the exact version from `https://marketplace.visualstudio.com/_apis/public/gallery/publishers/<publisher>/vsextensions/<extension>/<version>/vspackage` and compare its size and SHA256. A matching version-specific package is authoritative; do not republish only because the listing is stale.

A release is complete only when version, commit, tag, push, Marketplace publish, GitHub Release, and independent artifact verification are each done or explicitly recorded as blocked.

## 日本語要点

- 生成済み VSIX の publish は Trusted Publishing（`publish.yml`、PAT 不要）を使います。ポリシー作成前は `-VsceArgs` 配列形式の PAT ラッパーを使います。
- `npm run release:vsce -- publish -i <path>` は使いません。
- release 前は offline test に加えて `npm run test:upstream` が必須です。
- tag・publish・GitHub Release は、push した commit の CI 成功を確認してから行います。
- 英日それぞれの隔離 Extension Host smoke は `npm run test:locales`、生成済み VSIX の隔離インストールと読み戻しは `npm run verify:vsix` で確認します。
- Marketplace と GitHub Release の成果物は、ローカル VSIX とサイズ・SHA256 を照合します。
- PAT、秘密情報、個人環境の絶対パスを成果物やログへ残しません。
