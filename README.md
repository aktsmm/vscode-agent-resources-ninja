# 🥷 Agent Resources Ninja

<p align="center">
  <strong>Search, Install, and Manage Agent Resources for AI Coding Assistants</strong>
</p>

> Agent Resources Ninja is a new resource-oriented VS Code extension for managing skills, agents, prompts, instructions, hooks, and related AI coding resources.

It gives you three practical views for everyday resource management: **Workspace Resources** for project files, **User / Global Resource Home** for machine-wide customizations, and **Remote Resources** for bundled and GitHub sources. Install targets are explicit, MCP config files are staged before any optional merge, and built-in VS Code / Copilot resources stay read-only.

Managed output follows a ref-first model by default: keep **Use Ref Output** on for always-loaded files, send detailed listings to native README indexes such as `.github/skills/README.md`, and use the view toolbar output actions when you want the current scope's generated output directly.

> **License notice**: This extension is distributed under CC BY-NC-SA 4.0. Non-commercial use is allowed; commercial use requires permission. See [LICENSE](LICENSE).

[![Status](https://badgen.net/badge/Status/Stable/green)](https://marketplace.visualstudio.com/items?itemName=yamapan.agent-resources-ninja)
[![VS Marketplace](https://badgen.net/vs-marketplace/v/yamapan.agent-resources-ninja)](https://marketplace.visualstudio.com/items?itemName=yamapan.agent-resources-ninja)
[![Installs](https://badgen.net/vs-marketplace/i/yamapan.agent-resources-ninja)](https://marketplace.visualstudio.com/items?itemName=yamapan.agent-resources-ninja)
[![License](https://badgen.net/badge/License/CC%20BY-NC-SA%204.0/gray)](LICENSE)
[![GitHub](https://badgen.net/badge/GitHub/Source/black)](https://github.com/aktsmm/vscode-agent-resources-ninja)
[![Stars](https://badgen.net/github/stars/aktsmm/vscode-agent-resources-ninja)](https://github.com/aktsmm/vscode-agent-resources-ninja)

<p align="center">
  <b>GitHub Copilot • Claude Code • Cursor • Windsurf • Cline</b>
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#installation">Installation</a> •
  <a href="#usage">Usage</a> •
  <a href="#copilot-chat">Copilot Chat</a> •
  <a href="#settings">Settings</a> •
  <a href="#development">Development</a>
</p>

<p align="center">
  <a href="https://github.com/aktsmm/vscode-agent-resources-ninja/blob/master/README_ja.md">Japanese / 日本語版はこちら</a>
</p>

## 🥷 Features

### 🧭 Resource Management

- Browse **Workspace Resources**, **User / Global Resource Home**, and **Remote Resources** from the Activity Bar
- Manage multiple resource kinds: skills, agents, prompts, instructions, hooks, MCP config resources, plugin manifests, and Cursor rules
- Browse remote resources by source or by Resource Type
- Refresh a remote source from either Remote Resources layout when upstream skills change
- Inspect user/global resources from VS Code User Data and the selected Global Resource Home
- Discover read-only resources packaged inside installed VS Code extensions, including chat agents and prompts that ship with product extensions
- Choose explicit install targets: Workspace, User Profile, Global Resource Home, or Custom

### 📁 Local Resource Management

- Auto-detect skills, agents, prompts, instructions, hooks, MCP config resources, plugin manifests, and Cursor rules in workspace
- Automatically sync detected workspace skills to the generated instruction index (with `resourceNinja.includeLocalResources` setting)
- Manual register / unregister commands for local workspace skills
- Create new skills, agents, prompts, instructions, hooks, and MCP config resources from templates
- Create Resource and Settings actions are available from every resource view; instruction index open/update actions are available from Workspace Resources and User / Global Resource Home.
- Create Resource uses the same configured Workspace, User Profile, and Global Resource Home roots as install/scan paths, so the previewed destination matches the created file.

### 🔍 Resource Search & Discovery

- Search resources by keyword (local & GitHub)
- Filter QuickPick search results by resource kind: skills, agents, instructions, prompts, hooks, MCP config resources, plugins, or Cursor rules
- **Bundles** are curated, selectable sets. Use **Plugin** rows to install a whole plugin package. **Pick from a Plugin** shows indexed plugin contents only, so you can choose child resources without installing the whole plugin package; each child resource also remains visible under its own resource kind with plugin origin shown in the row details. Installed views group plugin-derived resources under **Plugin Origins**.
- Official plugin-distributed sources can expose both the plugin package row and the child resource rows, even when the upstream manifest lives at the repository root or another marketplace-style top-level layout instead of `plugins/<name>/`.
- Remote rows show installed state in text and color for every resource kind, including agents, hooks, MCP config resources, plugins, and Cursor rules.
- MCP config rows distinguish review copies from `.vscode/mcp.json` merges with staged / merged status in row details and tooltips.
- Hook rows show static configuration diagnostics such as configured / not configured status, config source, events, and missing script warnings. Agent Resources Ninja does not run hooks.
- **Multi-keyword Search** - Scored by name, path, description relevance
- **Parallel Fetch** - Fast results with 50 concurrent requests
- **Fallback Search** - Auto-retry with fewer keywords if no results
- Search results with descriptions & category tags
- Star counts & organization badges
- Install / Preview / Favorite directly from search results
- **Search Installed Resources** - The search button on the workspace and User / Global views finds any installed resource by name, description, or source, shows its kind and location, and opens or previews it

### 📦 Install & Manage

- One-click default install applies to every resource kind: skills, agents, instructions, prompts, hooks, MCP config, plugin manifests, and Cursor rules. Click and double-click installs use **Default Install Target**; the context menu **Install Resource** still asks for a target and supports Custom.
- When **User Profile** and **Global Resource Home** resolve to the same destination for a resource kind, default installs identify the actual Global Resource Home target. Mixed-kind set installs disclose this destination in the confirmation before copying files.
- In **Remote Resources**, double-click installs an uninstalled row and opens (or previews) an installed one; reinstall stays on the row's inline button, and local-only rows do not present remote install/reinstall actions.
- Installed reference notes show **Global Home** in Browse. Reinstall asks before replacing local changes and refuses ambiguous or stale destinations; a workspace must be open.
- Reinstall preserves the recorded source metadata (`remotePath`, plugin sidecar fields, and coexistence flags already stored in `.skill-meta.json` when present) so installed rows reconnect to the same upstream resource instead of degrading to a name-only match.
- Installing over an existing copy with local edits, or one that cannot be verified, asks first; keeping it is the default.
- Click and double-click installs of MCP config resources copy the file to the Workspace MCP Directory for review without modifying `.vscode/mcp.json`. To merge compatible servers into `.vscode/mcp.json`, use the context-menu **Install Resource** action and pick the merge option; existing server keys always require overwrite confirmation.
- Uninstalling an MCP config that has been merged into `.vscode/mcp.json` shows an explicit modal to also remove the matching server entries with a backup before deletion.
- Installed MCP config resources continue to show whether they are only staged for review or already represented in `.vscode/mcp.json`.
- Installed hook resources show whether their recommended entries are present in root `hooks.json` and whether referenced scripts are missing; diagnostics are static checks only, not hook execution.
- Plugin manifest resources install as managed copies under `.github/plugins/<plugin>` or Global Resource Home `plugins/<plugin>`. Hooks, executable assets, and MCP config included in a plugin are copied for review and are not run or activated automatically.
- Auto-update the generated instruction block in instruction files (AGENTS.md / copilot-instructions.md / CLAUDE.md) when resources change
- **Table Format** - Skill entries displayed in a generated table with a "When to Use" column
- **Auto-extract "When to Use"** - Extracted from SKILL.md `## When to Use` section
- **Edit Description** - Right-click installed skills to customize the instruction-file description
- Uninstall workspace and user/global resources from the relevant resource view
- **Reinstall All Workspace Skills** - Batch reinstall installed workspace skills from latest source metadata. When indexed entries are missing, Agent Resources Ninja refreshes only the affected source indexes when possible and falls back to a full index update only when the source cannot be determined. Every bulk reinstall (all, selected, workspace group, user / global group) shows cancellable progress immediately, refreshes the index itself without asking, and never waits on a notification. Before anything is removed it checks for local edits (files such as `__pycache__`, `*.pyc` and `.DS_Store` are ignored) and asks whether to overwrite them or leave those resources out; if GitHub cannot be reached or is rate limited it stops with the cause and changes nothing. Only one bulk operation runs at a time. Failed batches offer **Retry** and a Report Bug draft with counts and known failure categories only; review the draft before posting it.
- **Update Resource Groups** - The ↻ on a Skills, Agents, Prompts, Instructions or Cursor Rules group (Workspace and User / Global) checks upstream and updates only the copies that changed. Edited copies, and copies installed without a version record, are asked about first; copies that already match upstream just get their version recorded. Skills are swapped only after the new copy is verified, single files after a backup is saved, and updated edits are kept as backups. Right-click the group for **Update Changed Only** or **Reinstall All**. Hook, MCP and plugin groups reinstall everything after saying so. See [docs/changed-only-updates.md](docs/changed-only-updates.md)
- **Update Changed Skills** - Installs record the upstream revision they were read at. About every two weeks, when the extension activates in a workspace, it checks (read-only) which skills of that **local workspace** changed upstream and notifies you; **Check Workspace Skill Updates** (or "Reinstall All Workspace Skills" → **Update Changed Only**) checks right away. Choose **Update All** to update the changed skills without local edits, or **Details** to see each skill's diff and update one at a time (overwriting saved local edits asks for confirmation). Files up to 100 MiB are supported (large ones have no text diff), and child skills you installed separately inside a skill are carried over unchanged. Closing the notification changes nothing. The new version is verified first and the old one is restored if the update fails. Shared, synchronized, network and linked locations are not updated; other applications' simultaneous saves cannot be fully detected. Reinstall stays as the repair path. See [docs/changed-only-updates.md](docs/changed-only-updates.md)
- **Single Reinstall Keeps Your Copy** - Reinstalling one item never removes the current copy first. A skill (workspace or user / global) is downloaded and verified in a staging folder, shown as a diff, and swapped in after you confirm (a failed swap restores the previous copy or keeps a backup). An agent, prompt, instruction, cursor rule, MCP config or single hook config file is saved, replaced only after the download succeeds, and written back if anything fails (`.vscode/mcp.json` is not changed). Hook folders and plugins are refused with the reason and nothing is changed; **Reinstall All**, group and multiple-selection reinstall remain the trash-first repair, but keep a copy first and put it back when the download fails or is incomplete; separately installed child skills survive. See [docs/changed-only-updates.md](docs/changed-only-updates.md)
- **Interrupted Updates** - If VS Code closed while a skill folder was moved away, the next start puts the previous copy back. Other interrupted updates stay listed in **Agent Resources Ninja: Review Interrupted Updates**: a record with a retained copy opens it; after you have restored what you need and deleted the backup folder, the record can be released. No files of yours are changed by releasing it
- **User / Global Reinstall** - User / Global Resource Home also exposes per-resource reinstall for remote-installed skill (verified before the swap), agent, prompt, instruction, cursor-rule, MCP config and single hook config file rows (in place, with restore) and group reinstall for kind and plugin groups, so plugin-managed resources can be refreshed from either installed view. A workspace folder must be open for the extension to scan and refresh installed resources.
- **Detected Skill Folders** - `.github/skills`, `.agents/skills` and `.claude/skills` that already hold a `SKILL.md` but are not configured are listed in Installed Skills and offered in the install-target picker. They are display and an explicit target only (not in the generated skill list, `.gitignore` management, metadata, updates or reinstall); linked folders are never detected. Turn it off with `resourceNinja.autoDetectWorkspaceSkillRoots`.
- **Skills Inside Skills** - A skill folder that sits inside another skill folder (for example `deploy-model/capacity`) is shown as a child of that parent in the Workspace and User / Global views. A contained skill is not counted as unregistered and is not listed in the generated skill index, because its parent is the unit that is listed; when a filter hides the parent, the child appears at the top level
- **Install Feedback** - NEW badge, status bar notification, auto-select in tree view
- **Open Folder** - Quick access to installed resource folder
- **Index Integrity Check** - Auto-detect missing resources and refresh the affected source index when the upstream repository is known, with full index refresh only as a fallback

### 🔧 Multi-Tool Support

- **Auto-detection** of AI tools in workspace (Cursor, Windsurf, Cline, Claude Code, GitHub Copilot)
- Automatic format selection based on detected tool
- Manual override available in settings
- Supported output formats:
  - Markdown (AGENTS.md, CLAUDE.md, copilot-instructions.md)
  - Cursor Rules (.cursor/rules/)
  - Windsurf Rules (.windsurfrules)
  - Cline Rules (.clinerules)

### 💬 GitHub Copilot Chat Integration

- `@resources` commands for direct chat operations
- `/search`, `/install`, `/list`, `/recommend`
- Project-based resource recommendations

### 🤖 MCP Tools Integration

- Automatically available as tools in **Agent Mode**
- **10 Tools**: `#searchResources`, `#installResource`, `#uninstallResource`, `#listResources`, `#recommendResources`, `#updateResourceIndex`, `#webSearchResources`, `#addResourceSource`, `#removeResourceSource`, `#localizeResource`
- Trust badges (Official / Curated / Community)
- Auto-update resource output for skill installs where applicable

### 🌐 Multi-language & UI

- Japanese / English UI (auto-detect + manual switch)
- Resource preview in Webview
- Favorites feature

## 🎬 Demo

![Demo](https://raw.githubusercontent.com/aktsmm/vscode-agent-resources-ninja/master/docs/screenshots/demo.gif)

## 📥 Installation

### VS Code Marketplace

```
ext install yamapan.agent-resources-ninja
```

Or search for **"Agent Resources Ninja"** in VS Code Extensions (`Ctrl+Shift+X`)

### Manual Installation

1. Download `.vsix` from [Releases](https://github.com/aktsmm/vscode-agent-resources-ninja/releases)
2. In VS Code: `Ctrl+Shift+P` → `Extensions: Install from VSIX...`
3. Select the downloaded `.vsix` file

## 🧩 Companion Extension

- [Agent Skills Ninja](https://marketplace.visualstudio.com/items?itemName=yamapan.agent-skill-ninja) is the skill-focused companion extension when you want a dedicated skill-only workflow alongside the broader resource model.
- GitHub: https://github.com/aktsmm/vscode-agent-skill-ninja
- When both extensions are installed with `coexistenceMode = auto`, Agent Resources Ninja owns the shared `agent-ninja` block and Agent Skills Ninja defers to it.

## 📚 Included Resource Sources

Preset index includes skills, agents, prompts, instructions, hooks, MCP config resources, plugin manifests, and Cursor rules from official, curated, and community sources out of the box.

| Source                                                                                                                        | Type      | Description                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------------------------------- |
| [anthropics/skills](https://github.com/anthropics/skills)                                                                     | Official  | Anthropic official Claude Skills                                                       |
| [openai/skills](https://github.com/openai/skills)                                                                             | Official  | OpenAI official Codex Skills (1.7k+)                                                   |
| [github/awesome-copilot](https://github.com/github/awesome-copilot)                                                           | Official  | GitHub official Copilot resources, including plugin-published skills and agents        |
| [github/copilot-plugins](https://github.com/github/copilot-plugins)                                                           | Official  | GitHub official plugin marketplace plus the plugin resources stored in this repository |
| [cursor/plugins](https://github.com/cursor/plugins)                                                                           | Official  | Cursor official plugin manifests, skills, agents, and rules                            |
| [MicrosoftDocs/Agent-Skills](https://github.com/MicrosoftDocs/Agent-Skills)                                                   | Official  | Microsoft official Azure agent skills                                                  |
| [microsoft/azure-skills](https://github.com/microsoft/azure-skills)                                                           | Official  | Microsoft Azure skills and MCP config resources                                        |
| [awslabs/agent-plugins](https://github.com/awslabs/agent-plugins)                                                             | Official  | AWS Labs agent plugin skills                                                           |
| [elastic/agent-skills](https://github.com/elastic/agent-skills)                                                               | Official  | Elastic official agent skills                                                          |
| [google-gemini/gemini-cli](https://github.com/google-gemini/gemini-cli)                                                       | Official  | Gemini CLI official skills                                                             |
| [google/skills](https://github.com/google/skills)                                                                             | Official  | Google official Agent Skills for Google Cloud and Google products                      |
| [cline/cline](https://github.com/cline/cline)                                                                                 | Official  | Cline repository skills                                                                |
| [ComposioHQ/awesome-claude-skills](https://github.com/ComposioHQ/awesome-claude-skills)                                       | Curated   | Curated Claude Skills list                                                             |
| [Code-and-Sorts/awesome-copilot-agents](https://github.com/Code-and-Sorts/awesome-copilot-agents)                             | Curated   | Copilot agents, instructions, prompts, and skills                                      |
| [obra/superpowers](https://github.com/obra/superpowers)                                                                       | Community | Superpowers plugin manifests and plugin-derived skills                                 |
| [glittercowboy/taches-cc-resources](https://github.com/glittercowboy/taches-cc-resources)                                     | Community | Claude Code resources and skills                                                       |
| [Yeachan-Heo/oh-my-codex](https://github.com/Yeachan-Heo/oh-my-codex)                                                         | Community | Codex workflow plugin metadata, skills, prompts, hooks, and OMX guidance               |
| [muratcankoylan/Agent-Skills-for-Context-Engineering](https://github.com/muratcankoylan/Agent-Skills-for-Context-Engineering) | Community | Context Engineering skills (5k+)                                                       |
| [danielmiessler/LifeOS](https://github.com/danielmiessler/LifeOS)                                                             | Community | LifeOS skills - PAI successor                                                          |
| [EveryInc/compound-engineering-plugin](https://github.com/EveryInc/compound-engineering-plugin)                               | Community | Compound Engineering (3.5k+)                                                           |
| [Wirasm/prp](https://github.com/Wirasm/prp)                                                                                   | Community | PRP (Prompt Recipe Patterns)                                                           |
| [qdhenry/Claude-Command-Suite](https://github.com/qdhenry/Claude-Command-Suite)                                               | Community | Claude commands & skills                                                               |

Azure uses the canonical `microsoft/azure-skills` source for the Azure Skills Plugin distribution and its Azure MCP config. The selectable Azure Skills bundle can install skills together, while the MCP config can be copied for review or explicitly merged into `.vscode/mcp.json`.

Cursor official plugins and Superpowers are indexed both as plugin manifest resources and as individual plugin-contained resources such as skills, agents, rules, hooks, and MCP config when present. Installing a plugin resource creates a managed copy for review; it does not run plugin hooks or merge MCP configuration without a separate explicit action.

When two sources provide the same resource name, search results show the friendly source name and add source/path details for duplicates. Distribution-ready top-level paths are listed ahead of embedded plugin paths when relevance is otherwise tied.

Generic MCP config file names such as `mcp.json` and `.mcp.json` are installed with a source prefix, for example `microsoft-azure-skills-mcp.json`, to avoid overwriting MCP configs from another source. MCP files are copied first, and merging into `.vscode/mcp.json` is an explicit install-time choice with backup and overwrite confirmation.

> Use `Update Index` to refresh the latest resources and metadata from these sources.
> Official product and plugin repositories are path-filtered so bundled presets include distribution-ready resource roots and selected plugin manifests, not samples or test fixtures.
> For `github/awesome-copilot`, resources published from `plugins/` are indexed from distribution-ready top-level resource paths when available, avoiding duplicate raw plugin paths.
>
> For `github/copilot-plugins`, the marketplace manifest and the physical resources stored under `plugins/` are indexed. Marketplace entries hosted in external repositories remain catalog metadata and are not emitted as fake local resources.
> Files nested under a directory-based `SKILL.md` root are treated as internal skill contents, so helper prompts or instructions in a skill's `templates` folder do not appear as separate Remote Resources.

### 🧩 Plugin Formats

Four plugin manifest formats are detected, and the format a plugin uses is recorded with the indexed manifest.

| Format            | Manifest                     | How it is told apart                                                                                                                                                                      |
| ----------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent Plugins 1.0 | `plugin.json`                | `$schema` is exactly `https://agent-plugins.org/schemas/1.0.0/plugin.schema.json` and the manifest passes the checks below                                                                |
| Copilot           | `plugin.json`                | Any other `plugin.json`: no Agent Plugins `$schema`, a different `$schema` such as a future Agent Plugins version, or the canonical `$schema` with a manifest that fails the checks below |
| Claude            | `.claude-plugin/plugin.json` | Marker directory inside the plugin root                                                                                                                                                   |
| Legacy OpenPlugin | `.plugin/plugin.json`        | Marker directory inside the plugin root                                                                                                                                                   |

The `$schema` value is compared as an exact string only. The specification forbids retrieving the schema while a plugin is loaded, so it is never fetched, and a manifest that declares a future Agent Plugins schema version does not match and is recorded as a plain plugin.

The `agent-plugins` label is a conformance claim, so it is only granted when the manifest also satisfies the rules the specification makes fatal. `name` must be 1-64 characters of lowercase letters, digits, hyphens, and periods, starting and ending with a letter or digit, with no `--` or `..`. `version`, `description`, `homepage`, `repository`, and `license` must be strings when present, `keywords` must be an array of strings, and `author` must be an object whose only fields are `name`, `email`, and `url`, each a string. Nothing else is checked: an unknown top-level field and a non-object `extensions` are ignored as the specification requires, the contents of `extensions` members are never inspected, and a manifest is never rejected merely because `version` is not SemVer, `license` is not an SPDX identifier, or a URL or email field is not in a recognized format.

A manifest that declares the schema but breaks one of those rules is recorded as a plain plugin, because a conformant client would reject the whole plugin and it would simply not appear. Its description is prefixed with `[Agent Plugins 1.0.0: <reason>]` so the reason is visible wherever the resource is listed, and the same reason is written to the **Agent Resources Ninja** Output Channel.

Manifests are matched by file name at any depth, so `plugins/<name>/plugin.json` is indexed as its own plugin package rooted at `plugins/<name>`. `.codex-plugin/plugin.json`, `.cursor-plugin/plugin.json`, `gemini-extension.json`, `apm.yml`, and `apm.yaml` are recognized as additional client-specific manifests and keep their own manifest kind.

In Agent Plugins 1.0 the component locations are fixed and a manifest cannot override them: a plugin runtime is required to load skills only from the immediate child directories of `skills/` that contain a `SKILL.md`, with no deeper recursion, and MCP servers are declared in `mcp.json`. This extension is an indexer and installer rather than a plugin runtime, so it also surfaces `SKILL.md` files it finds at deeper levels as their own skills, which is how many published skill repositories are laid out. `.mcp.json` is also accepted, because Copilot and Claude plugins put their MCP configuration there, and a `hooks.json` at the plugin root is treated as a hook resource next to the `hooks/<name>.json` layout.

Only skills and MCP servers are portable in v1. Agents, hooks, slash commands, rules, and LSP entries are explicitly client-specific, so when they are found inside a plugin they are surfaced as client-specific extras: indexed and copied for review, never run or activated automatically.

- Specification: https://agent-plugins.org/specification
- VS Code documentation: https://code.visualstudio.com/docs/agent-customization/agent-plugins

## 🥷 Usage

### Sidebar Operations

1. Click the **spiral shuriken icon** in the Activity Bar
2. **Workspace Resources** - Installed & local resources list

- Groups resources by kind: skills, agents, instructions, prompts, hooks, and MCP config resources
- Installed workspace resources with the same display name used in Remote Resources
- Local workspace skills that can be registered in the generated instruction index
- Built-in VS Code / Copilot resources are centralized in **User / Global Resource Home** to avoid duplicating environment resources in the workspace list
- Create new skills, agents, instructions, prompts, hooks, or MCP config resources from the toolbar
- Choose Workspace, User Profile, Global Resource Home, or a custom folder when creating resources
- Newly installed resources (temporary badge)
- Toolbar: Resource Output / Create / Refresh View / Settings
- Remote-installed resource rows expose per-resource reinstall from the inline action buttons
- Skill-only bulk commands remain available from Command Palette or overflow actions for maintenance workflows
- Open resource folder (right-click menu)

3. **User / Global Resource Home** - Browser for this machine

- VS Code User `prompts` (including `.agent.md`), `instructions`, and legacy `agents`
- Global Resource Home resources under the selected preset (`~/.copilot`, `~/.claude`, or `~/.agents`), including product-native instruction files such as `copilot-instructions.md`, skills under `skills/*/SKILL.md`, agents under `agents/`, Copilot hook config files under `hooks/*.json`, and Copilot CLI `mcp-config.json`
- Read-only installed extension resources scanned from marketplace extension `resources/agents`, `resources/skills`, `resources/prompts`, `resources/instructions`, `resources/hooks`, `resources/mcp`, and manifest-declared `chatAgents` / `chatPromptFiles`

- Built-in VS Code / GitHub Copilot Chat / GitHub Copilot CLI resources are shown by default and can be hidden with the built-in visibility toggle; they stay grouped by source, including Copilot Chat `/create-*` prompt skills bundled under `assets/prompts`
- Built-in resources are read-only definitions scanned from known VS Code, GitHub Copilot Chat, and GitHub Copilot CLI locations; they are shown for discovery, not modification.
- Installed extension resources are also read-only and are shown for discovery, not modification.
- Copilot CLI runtime logs, session state, OAuth cache, and restart state under `~/.copilot` are skipped so user-authored resources remain visible even when the CLI home contains many session files. Backup folders (`backup`, `backups`, `backup-*`, `.bak`, ...) and state folders such as `workspaces` and `plugin-data` directly under the home are skipped too, so backed-up copies never show up as duplicates.
- With `showAlternateGlobalHomes` on, the other known homes (`~/.copilot`, `~/.claude`, `~/.agents`, `~/.codex`) appear as separate read-only groups (their `skills`, `agents`, `instructions`, `prompts`, and `hooks` only; `~/.codex` shows `skills` only); the selected home stays the only install target
- Non-built-in User / Global Resource Home resources in the selected home can be opened, revealed, copied, or deleted from the right-click menu; resources in other homes can be opened, revealed, and copied only
- Built-in and installed extension resources are read-only and can never be selected as install targets
- Workspace `.github` resources stay in **Workspace Resources**

4. **Remote Resources** - Browse web resources by source repository
   - **Favorites** section at top

- Toggle between repository-first and resource-type-first layouts from the toolbar
- Repository-first groups by source, then skills, agents, instructions, prompts, hooks, MCP config resources, plugins, and Cursor rules
- Resource-type-first groups by skills, agents, instructions, prompts, hooks, MCP config resources, plugins, and Cursor rules, then source
- Repository sections are ordered Official → Curated → Community
- Shows installed status with green icons and explicit `Installed` row details across all resource kinds
- Double-click install from list; optional single-click install uses the configured default target

### Icon Legend

| Icon               | Meaning                                                |
| ------------------ | ------------------------------------------------------ |
| check (green)      | Installed resource                                     |
| circle (yellow)    | Local resource (not registered in instruction file)    |
| warning (red)      | Incomplete resource - its content was never downloaded |
| NEW badge          | Recently installed (temporary badge)                   |
| star-full (yellow) | Favorites section                                      |
| verified (blue)    | Official source (Anthropic, OpenAI, GitHub, Microsoft) |
| star (yellow)      | Curated awesome-list                                   |
| repo               | Community repository                                   |

### Incomplete Resources

An install that could not fetch the real skill or all of its files is reported as incomplete rather than successful; a missing `SKILL.md` may leave only a generated template. The resource is marked `Incomplete` wherever it is listed: the workspace tree, the user and global resource tree, the reinstall picker, the `/list` chat reply, and the workspace resource tables the language-model tools return, which are also told not to rely on the contents. In the generated instruction file and ref catalogs the description cell is prefixed with `[incomplete]` for the same reason.

When the install fails you can pick **Reinstall**, **Update Index** (the indexed path may have moved), **Report Bug**, or **Delete**. Skills installed before this state existed are detected from their content during the next scan.

### Command Palette

| Command                                                               | Description                                                                    |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `Agent Resources Ninja: Search Resources`                             | Search and install resources                                                   |
| `Agent Resources Ninja: Search Installed Resources`                   | Search installed resources, then open or preview                               |
| `Agent Resources Ninja: Update Index`                                 | Update index from all sources                                                  |
| `Agent Resources Ninja: Search on GitHub`                             | Search resources on GitHub                                                     |
| `Agent Resources Ninja: Add Source Repository`                        | Add new source repository                                                      |
| `Agent Resources Ninja: Show Workspace Resources`                     | Show workspace resources                                                       |
| `Agent Resources Ninja: Create New Resource`                          | Create a local skill, agent, prompt, instruction, hook, or MCP config resource |
| `Agent Resources Ninja: Install Multiple Resources`                   | Check several remote resources and install them in one go                      |
| `Agent Resources Ninja: Regenerate Resource Output`                   | Regenerate the current scope's managed output manually                         |
| `Agent Resources Ninja: Open Resource Output...`                      | Choose the managed scope to open from Command Palette                          |

View toolbars and empty-state links keep their current-scope behavior: the workspace view opens the workspace output directly, and the User / Global Resource Home view opens the configured global output directly. The Command Palette command stays explicit and shows a scope QuickPick.

### Tree Actions

These act on rows, so they are in the views' menus and row icons, not in the Command Palette.

| Action                                      | Where                                                                   |
| ------------------------------------------- | ----------------------------------------------------------------------- |
| Uninstall Resource (`Ctrl` / `Shift` for several) | Row trash icon or right-click in the installed views              |
| Select and Uninstall                        | `...` menu of the installed views                                       |
| Uninstall All Workspace Skills              | `...` menu of the workspace view (always asks)                          |
| Reinstall Selected Workspace Skills         | `...` menu of the workspace view                                        |
| Open Resource File / Folder, Reinstall      | Row icons in the installed views                                        |
| Register / Unregister Local Skill           | Local skill rows in the workspace view                                  |
| Remove Source Repository                    | Source rows in Remote Resources                                         |

Uninstalled resources go to the Trash. With `resourceNinja.uninstallConfirmation` at `auto`, you are asked only when reinstalling could not restore the resource (local edits, not available from its source, or unverifiable), and the notification offers **Reinstall**.

### Quick Start

```
1. Ctrl+Shift+P → "Agent Resources Ninja: Search Resources"
2. Enter keywords (e.g., "pdf", "azure", "git")
3. Select resource → Choose action (Install / Preview / Favorite / GitHub)
4. Choose install target from the context menu, or double-click to install to the default target
5. Done! Skill installs can auto-update the matching generated instruction index
```

### Install Targets

| Target               | Best for                                            | Resource placement                                                                                                                                         |
| -------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace            | Project-specific resources                          | Configured workspace directories; defaults to `.github/skills`, `.github/agents`, `.github/instructions`, `.github/prompts`, `.github/hooks`               |
| User Profile         | VS Code user customizations and shared skills/hooks | Agents and prompts use VS Code User `prompts` by default; instructions use VS Code User `instructions`; skills/hooks use the selected Global Resource Home |
| Global Resource Home | Shared resources for Copilot CLI, Claude, or agents | Selected preset (`~/.copilot`, `~/.claude`, `~/.agents`) or override, with kind-specific subfolders                                                        |
| Custom               | Manual placement                                    | Chosen folder                                                                                                                                              |

The install picker shows a destination preview for the selected resource kind before writing files. Built-in VS Code / Copilot resources are scan-only and are never used as install targets.

A `plugin` resource is installed as a whole package: Workspace puts it in `.github/plugins/<name>/`, User Profile and Global Resource Home put it in `<Global Resource Home>/plugins/<name>/`, and Custom puts it in `<chosen folder>/<name>/`.

### Reference Notes (on-demand, not auto-loaded)

A reference note is a file that agents read only when a task needs it, so it must not be loaded as an instruction. Repository authors mark these files explicitly; the extension never guesses from prose, a `.instructions.md` suffix, or publication metadata such as `syncToGlobal`.

| Source convention                                                                                                                                          | Result                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| A top-level `*.md` file in `.github/references/`                                                                                                           | Reference note (kind `reference`, shown as **Reference**)        |
| A repository-relative path listed in `.github/references/references.json`, for example `{ "references": [".github/instructions/core/terminal-notes.instructions.md"] }` | Reference note, even when the path or suffix looks like an instruction |

`references.json` rules: a JSON object whose `references` is an array of up to 200 repository-relative POSIX paths ending in `.md` (no `..`, absolute or backslash paths). Entries that are invalid or not files in the scanned tree are ignored with a log warning, and a malformed file opts nothing in. `references.json` itself is not a resource. Files in nested folders of `.github/references/` are not references unless listed. Ordinary `*.instructions.md` files stay instructions.

Reference notes install only to the Global Resource Home, as `<Global Resource Home>/references/<exact file name>` (`~/.copilot/references/` by default). The file name is kept as-is, including a `.instructions.md` suffix, and a `<file>.resource-ninja.json` sidecar records the source. Workspace, User Profile and Custom targets are not offered; a workspace install is refused instead of falling back to an instructions folder. Generated instruction blocks and catalogs never list references. Installation does not overwrite an existing file or sidecar, even one from the same source; use the reinstall action to confirm replacement of an installed reference. If saving the sidecar fails after the note is created, the note remains and an error asks you to review it.

If you installed the same note earlier as an instruction (for example `~/.copilot/instructions/<name>.instructions.md`), the extension does not move or delete that copy. Review it and remove it yourself if it is no longer wanted, otherwise the note keeps loading as an instruction. Local-only notes are never exported.

### Installing an Agent Plugin

VS Code loads a local Agent Plugin only from a folder listed in its `chat.pluginLocations` setting, so copying the files is not enough on its own. After a plugin finishes installing, this extension offers to add that folder for you.

| Step | What happens                                                                                                          |
| ---- | --------------------------------------------------------------------------------------------------------------------- |
| 1    | The plugin package is copied to the install target you picked.                                                        |
| 2    | You are asked whether to add the folder to `chat.pluginLocations`. Installing several plugins at once asks only once. |
| 3    | The entry is written to your **user** settings, because the key is a machine-specific absolute path.                  |
| 4    | Deleting the plugin from this extension removes the entry again.                                                      |

Control it with `resourceNinja.registerPluginLocation`: `prompt` asks each time (default), `always` registers silently, and `never` turns the behavior off.

Two things are outside this extension's control:

- **VS Code 1.116 or newer is required.** Agent Plugins do not exist in earlier builds. Unless you set `never`, the offer is skipped and you are told why.
- **`chat.plugins.enabled` must be `true`.** This extension never changes it. When it is off, the notification you see says so: the prompt, or the confirmation alone when the setting is `always`. If every folder is already registered, nothing is shown at all.

> [!IMPORTANT]
> Registering a folder is what makes VS Code load the plugin. Once the folder is listed and `chat.plugins.enabled` is on, VS Code loads the plugin's skills and starts the MCP servers declared in it, and VS Code treats a plugin's MCP servers as implicitly trusted rather than prompting for each one. Review a plugin's contents before you register it, especially one from a community source.

To review or undo, open `chat.pluginLocations` in your user settings; the confirmation notification has a button that takes you straight there. Removing an entry there stops VS Code loading that plugin without deleting any files.

For GitHub Copilot CLI, choose **Install in Copilot CLI** instead. The extension reads the repository's `marketplace.json`, verifies that the selected plugin has one exact marketplace entry, and delegates the supported sequence to the installed `copilot` executable:

1. `copilot plugin marketplace add OWNER/REPO`, only when that exact marketplace source is not already registered.
2. `copilot plugin install PLUGIN@MARKETPLACE`.

Current CLI help still lists direct repository source forms, but that plugin path is deprecated in favor of marketplace registration and is not used here. The extension never writes `~/.copilot/installed-plugins` or `config.json` itself. A modal confirmation names the marketplace and plugin before either command runs. If this operation adds a marketplace but plugin installation fails, the extension removes only the registration whose name and repository still match; it never force-removes a marketplace or touches a registration it cannot prove it added. Use **Agent Resources Ninja: Uninstall Agent Plugin from Copilot CLI** to delegate plugin removal while keeping the marketplace registered.

Copilot CLI plugins can supply skills, agents, hooks, MCP servers, and LSP servers. Review the repository before confirming because Copilot CLI may load those components in later sessions. A repository without a valid marketplace entry remains available through the VS Code install path but is not guessed into a CLI command. See [Finding and installing plugins for GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/plugins-finding-installing) and the [Copilot CLI plugin reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-plugin-reference).

Plugin discovery includes the Copilot CLI manifest layout `.github/plugin/plugin.json` as well as `plugin.json`, `.plugin/plugin.json`, `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, and `.cursor-plugin/plugin.json`.

The install picker separates native installation from product handoff instead of treating every recognized manifest as equally installable:

| Host                          | Current level     | Behavior                                                                                                                                                                                                                                                           |
| ----------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| VS Code / GitHub Copilot Chat | Native            | Copies the package and offers `chat.pluginLocations` registration                                                                                                                                                                                                  |
| GitHub Copilot CLI            | Native            | Delegates marketplace registration and plugin lifecycle to `copilot`                                                                                                                                                                                               |
| Claude Code                   | Native / Handoff  | With standalone `claude`, manages marketplace, install, update, enable, disable, and uninstall through the official CLI. With only the VS Code extension, opens its `/plugins` UI                                                                                  |
| Codex                         | Native / Handoff  | With Codex CLI, manages marketplace plus plugin add/list/remove through the official CLI. On Windows it can use the official WinGet link or package executable when the shell alias is missing. With only the Codex extension, opens the ChatGPT Plugins Directory |
| Cursor                        | Native local copy | Shown only while running Cursor. Copies Agent Plugin or Cursor Plugin packages to `~/.cursor/plugins/local/<name>`, stores an ownership fingerprint, and deletes only unchanged owned copies                                                                       |

`resourceNinja.defaultPluginHost` controls the recommendation and ordering. `auto` puts a detected compatible native host first, while `ask` adds no recommendation. Only the User setting changes priority; a Workspace value is shown as a suggestion and never preselects an external action. Claude Code and Codex appear only when their extension or CLI is detected and the selected package has resolved source and manifest metadata.

Before the picker opens, each available host is checked independently. The row shows **Installed** with a version when the host reports one, **Enabled** or **Disabled** only when that state is known, **Not installed**, or **State unavailable / State error** without blocking the other hosts. Recommended stays first; otherwise an installed compatible host is placed ahead of a host that has not installed the plugin. A failed state check is never auto-recommended. Claude Code and Codex management commands begin from the host's installed plugin IDs and show only catalog entries whose verified `plugin@marketplace` identity matches, including marketplaces whose entry name differs from the plugin manifest name.

Cursor is a separate editor rather than an AI extension hosted by Microsoft VS Code, so its local install target is not offered in Microsoft VS Code.

The native host contracts were validated on Windows with Claude Code CLI 2.1.229, Claude Code VS Code extension 2.1.231, Codex CLI 0.146.1, the Codex VS Code extension 26.727.40816, and Cursor 3.15.19. Claude and Codex lifecycle tests used isolated configuration homes and harmless skill-only marketplaces. Cursor loaded this extension in an isolated Extension Host (`1 passing`) and its local plugin package path was exercised and cleaned up; Cursor's logs do not expose a plugin discovery event, so local package activation itself remains a UI-level verification.

If WinGet reports Codex CLI as installed but `codex` is unavailable in your shell, the extension identifies whether it is using PATH, the WinGet Links directory, or the official WinGet package executable and shows that provenance in the host picker and confirmation dialogs. **Copy Codex CLI Troubleshooting Command** copies `winget install --id OpenAI.Codex -e --source winget --force`; this is a troubleshooting step and does not guarantee that WinGet will recreate the alias or update PATH.

A few edges worth knowing:

- Re-installing a plugin whose folder is already registered and enabled does not ask again.
- Moving or deleting the folder outside this extension leaves the entry behind. Nothing repairs it automatically, so remove it yourself.
- `chat.pluginLocations` is VS Code only. Plugins installed with GitHub Copilot CLI live elsewhere and are managed through the CLI commands above.

### Search Tips 💡

| Example            | Effect                                 |
| ------------------ | -------------------------------------- |
| `azure`            | Keyword search                         |
| `azure devops`     | Multiple keywords, ranked by relevance |
| `username keyword` | First word searched as username        |
| `user:anthropics`  | Explicit user search                   |
| `repo:owner/repo`  | Repository search                      |

> If no results found, keywords are automatically reduced and retried.

## 💬 Copilot Chat

Use `@resources` in GitHub Copilot Chat for resource operations:

```
@resources /search MCP server      # Search resources
@resources /install github-mcp     # Install a resource
@resources /list                   # List workspace resources
@resources /recommend              # Project-based recommendations
@resources what tools for Python?  # Natural language search
```

### Commands

| Command           | Description                        |
| ----------------- | ---------------------------------- |
| `/search <query>` | Search resources by keyword        |
| `/install <name>` | Install a resource                 |
| `/list`           | List workspace resources           |
| `/recommend`      | Recommendations based on workspace |

> Search results include install buttons for direct installation

## 🤖 MCP Tools (Agent Mode)

In GitHub Copilot's **Agent Mode**, tools are automatically available.

### Tool List

| Tool Reference          | Description                             |
| ----------------------- | --------------------------------------- |
| `#searchResources`      | Search resources by keyword             |
| `#installResource`      | Install a resource                      |
| `#uninstallResource`    | Uninstall a resource                    |
| `#listResources`        | List workspace resources                |
| `#recommendResources`   | Get project-based recommendations       |
| `#updateResourceIndex`  | Update resource index                   |
| `#webSearchResources`   | Web search resources on GitHub          |
| `#addResourceSource`    | Add new resource source                 |
| `#removeResourceSource` | Remove a resource source from the index |
| `#localizeResource`     | Localize resource descriptions          |

Tools identify a resource by its exact name. When the same name exists in more than one source or folder, pass the `source` and `path` shown by `#searchResources` (or the `path` shown by `#listResources` for uninstall) instead of the name alone. An ambiguous or partial name never selects a target: the tool lists the candidates and changes nothing. `#installResource` also leaves an existing destination untouched unless `overwrite: true` is passed after you agreed to replace it.

### Usage Examples

```
💬 "Find Azure-related resources"
  → #searchResources automatically invoked, displays results

💬 "Install the bicep-mcp resource"
  → #installResource installs, auto-updates instruction file

💬 "Search GitHub for MCP servers"
  → #webSearchResources searches GitHub repositories

💬 "What resources would you recommend for this project?"
  → #recommendResources analyzes workspace and recommends
```

### Features

- **Trust Badges**: Shows Official / Curated / Community
- **Recommended Resources**: Suggests best resources from search results
- **Index Update Info**: Shows last update date with warnings if outdated
- **Settings Integration**: Respects `resourceNinja.autoUpdateInstruction` / `resourceNinja.includeLocalResources`
- **Token Efficiency**: Save conversation context by using MCP tools

### Disable MCP Tools

If you don't need MCP tools, you can disable them from GitHub Copilot Chat:

1. Copilot Chat panel → Settings → Tools
2. Toggle off "Agent Resources Ninja" tools

## ⚙️ Settings

Settings are ordered by the workflow users usually follow:

| Group                   | Settings                                                                                                                                                                                                                                                                                                   | Purpose                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Install behavior        | `defaultInstallTarget`, `singleClickInstall`, `registerPluginLocation`                                                                                                                                                                                                                                     | Decide where click installs go                                            |
| Workspace roots         | `resourcesDirectory`, `additionalSkillRoots`, `workspace*Directory`                                                                                                                                                                                                                                        | Project-specific resources tracked with the workspace                     |
| User roots              | `user*Directory`                                                                                                                                                                                                                                                                                           | VS Code User Profile agents, prompts, and instructions                    |
| Global Resource Home    | `globalResourceHomePreset`, `globalHomeDirectory`, `showAlternateGlobalHomes`                                                                                                                                                                                                                              | Shared resources for Copilot CLI, Claude-compatible tools, or open agents |
| Instruction sync        | `autoUpdateInstruction`, `instructionFile`, `customInstructionPath`, `includeLocalResources`, `coexistenceMode`, `kindsExcluded`, `instructionBlock.includeAgents`, `instructionBlock.includeInstructions`, `instructionBlock.includeExplicitOnlySkills`, `instructionBlock.globalHome.includeAgents`, `instructionBlock.globalHome.includeInstructions` | Optional shared instruction block generation and kind policy              |
| Shared caches           | `useSharedSourcesManifest`, `useSharedResourceIndex`, `staleSourceIndexUpdateMode`                                                                                                                                                                                                                         | Cross-extension SSOT and source index freshness behavior                  |
| Display and maintenance | `outputFormat`, `refCatalogFormat`, `showBuiltInResources`, `remoteResourceViewMode`, `language`, `githubToken`                                                                                                                                                                                            | Presentation, discovery, and GitHub API behavior                          |

`globalResourceHomePreset` is the common case. `globalHomeDirectory` is an override: when it is not empty, it wins over the preset. Choose `custom` only when you also provide an override path. With `showAlternateGlobalHomes` on (default), the other known homes (`~/.copilot`, `~/.claude`, `~/.agents`, `~/.codex`) also appear as separate read-only groups showing only their `skills`, `agents`, `instructions`, `prompts`, and `hooks` (`~/.codex` shows `skills` only); installs, the generated instruction block, and updates still use the selected home only.

The preset also decides the global instruction file: `copilot` writes `copilot-instructions.md`, `claude` writes `CLAUDE.md`, and `agents` and `custom` write `AGENTS.md`. As of 2026-08-24, a scan of the shipped VS Code and Copilot CLI bundles found readers for `~/.agents/skills` but none for a global `AGENTS.md`, so under the `agents` and `custom` presets that file is written for you to wire up yourself. Skills, agents, and the other kinds are unaffected.

Use `additionalSkillRoots` when workspace skills are stored outside the primary Workspace Skill Directory, for example `copilot-skills/skills` or `copilot-skills/m-skills`. Entries are root directories, not glob patterns. They affect discovery, generated instruction output, and optional gitignore management; installs still go to `resourcesDirectory`. For coexistence with the skill-only sibling extension, `skillNinja.additionalSkillRoots` is honored as a compatibility fallback.

The output settings work the same way. When you have not set `instructionFile` (with `customInstructionPath`), `outputFormat` / `useRefOutput`, `refCatalogFormat`, or `autoUpdateInstruction` here, values you explicitly set for Agent Skills Ninja are used; its `outputFormat: none` means no output here either. Sibling defaults are never inherited.

| Order | Setting                                                         | Default                | Description                                                                                                                          |
| :---: | --------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
|   0   | `resourceNinja.defaultInstallTarget`                            | `workspace`            | Default target for click/double-click installs                                                                                       |
|   1   | `resourceNinja.singleClickInstall`                              | `false`                | Install resources with single click                                                                                                  |
|   2   | `resourceNinja.resourcesDirectory`                              | `.github/skills`       | Workspace skill directory                                                                                                            |
|   3   | `resourceNinja.resourcesDirectoryPreset`                        | `custom`               | Workspace skill directory preset (`custom` / `github` / `claude` / `agents`)                                                         |
|   4   | `resourceNinja.additionalSkillRoots`                            | `[]`                   | Extra workspace skill discovery roots                                                                                                |
|   5   | `resourceNinja.workspaceAgentsDirectory`                        | `.github/agents`       | Workspace agent directory                                                                                                            |
|   6   | `resourceNinja.workspaceInstructionsDirectory`                  | `.github/instructions` | Workspace instruction directory                                                                                                      |
|   7   | `resourceNinja.workspacePromptsDirectory`                       | `.github/prompts`      | Workspace prompt directory                                                                                                           |
|   8   | `resourceNinja.workspaceHooksDirectory`                         | `.github/hooks`        | Workspace hook directory                                                                                                             |
|   9   | `resourceNinja.workspaceMcpDirectory`                           | `.github/mcp`          | Safe workspace MCP config staging directory before optional `.vscode/mcp.json` merge                                                 |
|  10   | `resourceNinja.userAgentsDirectory`                             | `""`                   | Optional User Profile agent override; empty stores `.agent.md` in VS Code User `prompts`                                             |
|  11   | `resourceNinja.userInstructionsDirectory`                       | `""`                   | Optional User Profile instruction directory override                                                                                 |
|  12   | `resourceNinja.userPromptsDirectory`                            | `""`                   | Optional User Profile prompt directory override                                                                                      |
|  13   | `resourceNinja.globalResourceHomePreset`                        | `copilot`              | Known Global Resource Home preset (`~/.copilot`, `~/.claude`, `~/.agents`)                                                           |
|  14   | `resourceNinja.globalHomeDirectory`                             | `""`                   | Optional custom Global Resource Home override                                                                                        |
|  15   | `resourceNinja.showAlternateGlobalHomes`                        | `true`                 | Also list the other known homes (`~/.copilot`, `~/.claude`, `~/.agents`, `~/.codex`) as read-only groups                                         |
|  16   | `resourceNinja.autoUpdateInstruction`                           | `true`                 | Auto-update the generated instruction block after resource changes                                                                   |
|  17   | `resourceNinja.instructionFile`                                 | `AGENTS.md`            | Generated instruction block sync target _(requires Auto Update)_                                                                     |
|  18   | `resourceNinja.customInstructionPath`                           | `""`                   | Custom generated instruction block path _(only when 'custom' selected)_                                                              |
|  19   | `resourceNinja.includeLocalResources`                           | `false`                | Include workspace-wide fallback `SKILL.md` files in the generated instruction block                                                  |
|  20   | `resourceNinja.autoUpdateResourcesOnUpgrade`                    | `prompt`               | Check for changed remote skills on extension upgrade; replacement requires confirmation                                              |
|  21   | `resourceNinja.coexistenceMode`                                 | `auto`                 | Shared marker ownership mode (`auto` / `independent`)                                                                                |
|  22   | `resourceNinja.kindsExcluded`                                   | `[]`                   | Legacy standalone compatibility exclusions for shared instruction blocks                                                             |
|  23   | `resourceNinja.useSharedSourcesManifest`                        | `false`                | Enable shared `sources.json` SSOT for coexistence with the skill-only sibling extension                                              |
|  24   | `resourceNinja.useSharedResourceIndex`                          | `false`                | Enable shared `index.json` SSOT for coexistence with the skill-only sibling extension                                                |
|  25   | `resourceNinja.staleSourceIndexUpdateMode`                      | `prompt`               | Startup handling for source indexes stale for more than 30 days (`always` / `prompt` / `never`)                                      |
|  26   | `resourceNinja.useRefOutput`                                    | `true`                 | Keep managed output lightweight by linking to per-kind catalogs                                                                      |
|  27   | `resourceNinja.outputFormat`                                    | `full`                 | Inline output format used when Ref output is off (`full` / `compact` / `legacy`)                                                     |
|  28   | `resourceNinja.refCatalogFormat`                                | `full`                 | README index detail format used when Ref output is on (`full` / `compact` / `legacy`)                                                |
|  29   | `resourceNinja.showBuiltInResources`                            | `true`                 | Show built-in resources in User / Global Resource Home                                                                               |
|  30   | `resourceNinja.remoteResourceViewMode`                          | `repositoryFirst`      | Remote Resources layout (repository-first / resource-type-first)                                                                     |
|  31   | `resourceNinja.language`                                        | `auto`                 | UI language (auto / en / ja)                                                                                                         |
|  32   | `resourceNinja.githubToken`                                     | `""`                   | GitHub Token (API rate limits and private source repositories)                                                                       |
|  33   | `resourceNinja.instructionBlock.includeAgents`                  | `false`                | Include `agent` resources in workspace instruction blocks                                                                            |
|  34   | `resourceNinja.instructionBlock.includeInstructions`            | `false`                | Include `instruction` resources in workspace instruction blocks                                                                      |
|  35   | `resourceNinja.instructionBlock.globalHome.includeAgents`       | `inherit`              | Override Global Resource Home agent listing policy (`inherit` / `on` / `off`)                                                        |
|  36   | `resourceNinja.instructionBlock.globalHome.includeInstructions` | `inherit`              | Override Global Resource Home instruction listing policy (`inherit` / `on` / `off`)                                                  |
|  37   | `resourceNinja.registerPluginLocation`                          | `prompt`               | Add an installed plugin folder to the VS Code `chat.pluginLocations` setting (`always` / `prompt` / `never`)                         |
|  38   | `resourceNinja.defaultPluginHost`                               | `auto`                 | Recommend and order compatible plugin hosts (`auto` / `ask` / `vscode-copilot` / `copilot-cli` / `claude-code` / `codex` / `cursor`) |
|  39   | `resourceNinja.autoManageGitignore`                             | `true`                 | Manage the Resources Ninja gitignore block in workspace skill roots                                                                  |
|  40   | `resourceNinja.instructionBlock.includeExplicitOnlySkills`      | `false`                | Include manual-only skills (`disable-model-invocation: true`) in generated instruction blocks                                        |
|  41   | `resourceNinja.legacyUserProfileInstallTarget`                  | `false`                | Offer the old VS Code User Profile (`%APPDATA%\Code\User\instructions`, `User\prompts`) for new installs and new files               |
|  42   | `resourceNinja.autoDetectWorkspaceSkillRoots`                   | `true`                 | List `.github/skills`, `.agents/skills` and `.claude/skills` that already hold a `SKILL.md`, display and install target only         |
|  43   | `resourceNinja.uninstallConfirmation`                           | `auto`                 | When to ask before uninstalling (`auto` / `always` / `never`)                                                                        |

### Install destinations

The install picker names each destination the way the side view does and shows the real path: **Workspace**, **VS Code User Customizations** (the old VS Code User Profile), and the selected Global Resource Home such as `GitHub Copilot CLI (~/.copilot)`. Each line also says what you can do there:

- **Empty · created on first install** - nothing is there yet; the first install creates the folder.
- **Browse only · not offered for new installs** - existing files stay visible and can be reinstalled in place, but the folder is not offered for new installs.
- **Read-only** - other tools' homes and built-in resources; this extension never writes there.

The old VS Code User Profile is hidden from new installs and new files by default, because Copilot's personal instructions now live in `~/.copilot/instructions` (the Global Resource Home). Nothing is moved or deleted: files in the old folders stay in the side view. Turn on `legacyUserProfileInstallTarget` to offer them again. If `defaultInstallTarget` is `userData` while the option is off, an install asks you to choose a destination and never writes somewhere else for you. A reinstall only writes back to the folder the copy was found in; otherwise it stops before removing anything.

### Instructions for Codex and Claude Code

When every selected resource is an instruction, **Install Resource** also offers destinations for other agents, after a preview of the files and the `AGENTS.md` change:

| Agent       | Workspace                                                         | Personal (explicit choice, affects every project)       |
| ----------- | ----------------------------------------------------------------- | ------------------------------------------------------- |
| Claude Code | `.claude/rules/` (discovered automatically; `CLAUDE.md` is untouched) | `~/.claude/rules/`                                  |
| Codex       | `instructions/` next to `AGENTS.md`, plus one managed block in `AGENTS.md` | `instructions/` and `AGENTS.md` in `$CODEX_HOME` (default `~/.codex`) |

- **Codex** has no instructions folder it loads on its own. The managed block (`<!-- resource-ninja-instructions-START -->` ... `END`) is one link to the folder, not a list of files, so the files are not loaded automatically and Copilot's `applyTo` is not applied; Codex decides whether to read them. Text outside the markers is never changed. If `AGENTS.override.md` exists, `AGENTS.md` is left alone and the block to add is shown instead. Reinstalling does not duplicate the block, and removing the last installed instruction removes only this block.
- **Claude Code** reads `paths`, not `applyTo`. A plain glob is converted only when the meaning is the same (a name pattern such as `*.py` matches only the root in VS Code but everywhere in Claude Code, so it becomes `/*.py`). A missing, multi-line or unusual `applyTo` is never turned into an always-loaded rule on its own: nothing is installed, and you can choose to install it as an always-loaded rule.
- A file on disk is not proof that an agent reads it. Confirm in a new session of the target agent.

`autoManageGitignore` ignores external skill folders and only metadata for local skills, preserving user rules and the Skills Ninja block. Disabling it removes only the Resources block. Installs, destination/setting changes, and **Refresh View** synchronize current and previously managed roots; activation alone does not create an ignore file. User/global roots and non-skill resources are excluded. Unsaved ignore files or malformed Ninja markers stop the update without overwriting the original. The warning names the cause and the folder, with **Show Folder** and, when a leftover `.gitignore.agent-ninja.lock` is the cause, **Show Lock File**. The lock is never deleted for you: check that no other VS Code window or Agent Skills Ninja is running first. Resolve the cause, then refresh the view. Changes made while the extension was inactive are reconciled on the next refresh.

`staleSourceIndexUpdateMode` refreshes remote source indexes only. It does not reinstall installed files. A source that fails for a reason a retry can fix (authentication, network, rate limit, unreadable files) keeps its previous timestamp, is retried at the next startup, and is reported each time. A source that fails for a lasting reason (the scan returns no resources, or the same URL now points to a different repository) is reported once per cause with **Open URL**, **Stop Updating**, and **Remove**. It is not reported again at startup (at most 3 causes are shown per startup; the rest follow on the next one); a changed repository is retried every 7 days, an empty source is checked again when its index is 30 days old, and a successful manual update clears the record (the tree shows "auto-update off" on a source you stopped updating until then). A source the catalog retired is removed from your index and is not imported again from the shared stores, but it stays in the shared file for any extension that has not retired it yet.

An explicit **Update Index** force-scans every configured source, oldest first, so a run cut short by a rate limit spends its budget on the sources that are furthest behind. Progress advances after each source finishes, and each result is logged as `OK`, `FAILED`, or `SKIPPED` in the **Agent Resources Ninja** Output Channel. Existing entries are preserved for failed sources; a GitHub rate-limit failure stops the remaining requests, reports them as not attempted, and schedules an automatic resume once the limit resets. The notification and `#updateResourceIndex` tool return one localized summary instead of reporting a partial update as full success. It lists added and removed index entries by name even when the total is unchanged; these entries are not proof of an upstream rename. From that summary, **Configure GitHub Authentication** opens the relevant setting directly without showing a second error dialog.

Six safeguards keep a refresh from quietly damaging the index:

- **Empty scan protection** - A scan that succeeds but finds no resources does not delete the ones you already have. A full refresh keeps them and records it in the Output Channel; a single-source refresh reports the result and offers **Apply Empty Result** so shrinking a source stays a deliberate choice.
- **Repository identity** - A source remembers the GitHub repository id it was indexed from. If the URL later resolves to a different repository, the update is refused so a name that was deleted or renamed away cannot be re-registered by someone else and served as the same source. Re-adding the source offers **Approve Repository Change**. A repository rename keeps the same id, so renames are followed automatically and the stored URL is updated.
- **Startup budget** - The startup refresh handles at most 5 stale sources per launch and rotates where it starts, so a large workspace does not spend its GitHub quota at once and a repeatedly failing source cannot block the ones behind it. Deferred sources are listed in the Output Channel and picked up on a later launch.
- **Rate-limit backoff** - A `429`, `502`, `503`, or `504` is retried with a bounded backoff that honors `Retry-After` and the rate-limit reset, and gives up rather than waiting more than 20 seconds. Each wait, each switch to the next credential source, and each abandoned retry is written to the Output Channel with the host and path only, never a token or a query string.
- **Automatic resume** - When a rate limit stops a refresh, the source that hit the limit and the ones never attempted are recorded and retried automatically once the window resets. The deadline comes from `Retry-After`, then `x-ratelimit-reset`, then a one-minute minimum, and nothing retries before it. Progress appears in the status bar, the result is reported either way, and each source is retried automatically only once instead of chaining retries. While a resume is armed, its sources are left out of the stale-source check. Automatic failure notices repeat at most once a day per cause; actions you start always report.
- **When organization SSO causes the rate limit** - If GitHub rejects your credential for SSO and the anonymous limit (60/hour) then runs out, only that organization's sources wait; other sources are still updated. The notice says the repository was not judged deleted and offers **Authorize SSO**, **Retry now** and **Show details**. It names a retry time only when an automatic resume is armed. For gh CLI, OAuth and app logins, **Authorize SSO** opens the organization's sign-in page (GitHub's authorization link works only for classic personal access tokens): sign in, run `gh auth refresh -h github.com` (**Copy command**), then **Retry now**. Each failed source also writes one `[FAILED]` line to the Output Channel with its status, kind, cause, authentication and rate-limit fields, never a token or authorization link.
- **git fallback for public repositories** - When the API cannot be used (SSO rejection or rate limit), index updates, adding sources, installs, reinstalls and update checks read public repositories with your installed `git` (a shallow clone without file contents; files still come from `raw.githubusercontent.com`). It runs without your credentials, headers or URL rewrites and keeps only proxy and CA settings. Private repositories, a missing `git` or a failed clone behave as before. Because git cannot name a repository ID, the public repository page is read every time: if it cannot be read, shows another name, or shows an ID other than the one recorded for the source, git is not used. Rename detection from commit history still needs the API.
- **Honest freshness** - A source counts as fresh only when this machine actually scanned it. The bundled catalog's publish date is not treated as a scan time, so a source you have never indexed is reported as stale instead of hiding behind the catalog date. Each timestamp also records which extension wrote it: a timestamp written by the sibling extension is not counted as this extension's own scan, and the shared scan cache is consulted instead, so with `useSharedResourceIndex` enabled a recent scan by the sibling is not immediately repeated. An explicit **Update Index** always rescans.

Sources left over from the 5-per-startup limit, and rate-limited automatic updates, continue without notifications (a failed automatic resume is reported) and stop when `staleSourceIndexUpdateMode` is `never`. Bulk installs, reinstalls, update checks and source updates also stop before GitHub's remaining quota reaches zero and show when it resets.

An index update takes each description from the repository; the stored one is kept only when upstream has none. Japanese descriptions (`description_ja`) are kept, and an installed skill's metadata takes the description from its `SKILL.md`. Entries you scanned after the bundled catalog was published are not replaced by the older bundled copy. If the local index or a resource's `.skill-meta.json` cannot be read or is not valid JSON, it is left as it is; updates report it until the file is fixed or deleted.

### Upstream Renames and Removals

A missing installed resource is reported once, not in every folder or startup. When updating the index cannot help, the message says whether it was renamed, removed, or its source is no longer registered, and offers the replacement or commit link instead of **Update**. Renames are found in this order:

1. `skill-redirects.json` at the root of the source repository, or redirects shipped in the bundled catalog. Each entry applies only to installs older than its date.

   ```json
   { "version": 1, "redirects": [{ "from": "skills/old-name", "to": "skills/new-name", "date": "2026-01-31" }] }
   ```

2. Git rename history of the last commit that touched the path.
3. Otherwise it is reported as removed.

Nothing is switched automatically. If an installed path now holds a different skill (renamed away and the name reused), **Update All** holds it and single updates and reinstalls ask before replacing it.

> Settings are displayed in the order above

### How Instruction File Sync Works

When `autoUpdateInstruction` is enabled:

1. **Workspace/User Profile/Global Resource Home skill install/uninstall** → Instruction file is automatically updated
2. **Workspace instruction targets** index workspace skills; **Global Resource Home targets** such as `~/.copilot/copilot-instructions.md` index Global Resource Home skills
3. **Configured workspace resource directories** → Scanned first for Workspace Resources
4. **Workspace-wide fallback `SKILL.md` detected** → Added to the generated instruction block only when `resourceNinja.includeLocalResources` is true
5. **Register/Unregister command** → Manual control for local workspace skills

Installed files stay in their native paths. The generated instruction block is an index, not a copy of the resources.

Output-related setting changes such as `useRefOutput`, `outputFormat`, and `refCatalogFormat` regenerate the managed output immediately even when `autoUpdateInstruction` is off. That setting only disables resource-change sync.

By default, shared instruction blocks stay intentionally small: `skill` is always listed, `agent` and `instruction` are opt-in, and `prompt`, `hook`, `mcp`, `plugin`, and `cursor-rule` stay in their native resource views. Global Resource Home targets can inherit the workspace policy or override it without duplicating the same choice twice.

Skills whose `SKILL.md` sets `disable-model-invocation: true` are manual-only, so they are left out of the generated block unless `resourceNinja.instructionBlock.includeExplicitOnlySkills` is on; a listed skill invites the model to use it on its own. The flag is read from `SKILL.md` on every update, so editing it takes effect on save without any metadata step, in `resourcesDirectory` and every `additionalSkillRoots` entry. Manual-only skills stay in the tree as "Manual-only" and are never shown as unregistered. This policy applies only while Resource NINJA owns the shared block; when Agent Skills Ninja owns it, that extension's own policy decides. `user-invocable: false` skills are model-only and stay listed.

To find those skills in the views, use the Filter and Sort icon in the title of Installed, User-Global, or Remote Resources. It filters skills by invocation mode (Manual only, Model only, Auto) and sorts by name, invocation mode, or (Remote) stars; other resource kinds are never filtered. For Remote Resources the mode comes from the index, so run Update Index once if the tree says the index has no invocation-mode data.

Filter and sort choices are saved in the current VS Code profile, separately for Installed/User-Global and Remote Resources. Existing workspace choices are imported when the profile has no saved choice. They are not registered for Settings Sync.

**Workspace skill folder preset.** `resourcesDirectoryPreset` picks the standard folder for the tool you use: `.github/skills` (GitHub Copilot / VS Code), `.claude/skills` (Claude Code), or `.agents/skills` (Codex / shared). The default, `custom`, keeps using `resourcesDirectory`, so existing setups do not change. Switching does not move installed skills and the previous folder stops being listed; add it to `additionalSkillRoots` to keep seeing it. When Agent Skills Ninja is installed too and these settings are left at their defaults, its `skillsDirectoryPreset` choice is followed so both extensions manage the same folder. The reverse is not true yet: Agent Skills Ninja does not read `resourcesDirectoryPreset`, so choose the same preset in both extensions.

**Installing several resources at once.** Remote Resources supports multi-select: select rows and use **Install Selected Resources** from the context menu, use the cloud-download icon in the view title to check resources from the whole (filtered) list, or use the icon on a source row to check resources from that source. All three confirm once and share the same checks. Resources that would be written to the same location (for example `Code Review` and `code-review` become one folder) are reported before anything is installed, and you can install only the first of each.

### Coexistence with Agent Skills Ninja

When the companion extension [Agent Skills Ninja](https://marketplace.visualstudio.com/items?itemName=yamapan.agent-skill-ninja) is also installed, both extensions cooperate on one shared managed block. In `coexistenceMode = auto`, Resource NINJA is the active owner while both are present.

If you uninstall the skill-only sibling extension after running both extensions together, run `Resource NINJA: Recompute Coexistence Ownership` to refresh the current owner state.

Legacy `resourceNinja.kindsExcluded` still works as a compatibility layer in standalone mode, but it no longer defines the default policy. Use the `instructionBlock.*` settings for the primary behavior. Legacy exclusions never remove `skill`, and they are ignored while the skill-only sibling extension is active.

Optional shared metadata is available through `resourceNinja.useSharedSourcesManifest` and `resourceNinja.useSharedResourceIndex` when you want both extensions to reuse the same remote source list and cache. Both are off by default, and both files live in a directory any tool on the machine can write to, so they are read as untrusted input and never as the whole truth:

- **Nothing is overwritten that could not be read.** A shared file that fails to parse, exceeds its size limit, or carries an unexpected schema is reported and left exactly as it is, and syncing for that file stops rather than rebuilding it from this extension's own view, because that would discard everything only the sibling extension knows about. The two files are handled independently, so one being unreadable does not stop the other. A file that is genuinely absent is still created from the current data, since there is nothing to lose.
- **A write merges, it does not replace.** In `sources.json`, entries and fields written by the other extension survive untouched, this extension only overwrites the fields it owns, and it deletes only sources you removed here. A source another writer removed is not written back, including through a bundled preset. For bundled presets, each extension keeps its own include/exclude paths and scanner. `index.json` is a rebuildable scan cache, so entries for sources this extension carries are rewritten from its current view, but resources and scan records belonging to sources it does not own are kept rather than deleted.
- **A source entry that fails validation is ignored, not deleted.** In `sources.json`, source ids, repository owners and names, branches, and include/exclude paths are checked before use; anything that fails is skipped at runtime and still written back unchanged.
- **Your own sources are not deleted by silence.** Because sharing is off by default, sources added beforehand are absent from the shared file. A missing source counts as removed only if this extension had previously seen it in the file.
- **A paused sync says so.** If a shared file cannot be read, syncing for it stops and a notification appears once per file with **Show Coexistence Status** and **Show Details**, and again if the reason changes. Local resources keep working while it is paused. Repair or remove the file to resume; run `Resource NINJA: Show Coexistence Status` to see the current state and the reason.

Generated instruction files contain a managed section. In `coexistenceMode = auto` this uses `agent-ninja-START` / `agent-ninja-END`. In `independent` mode it uses the legacy `resource-ninja-START` / `resource-ninja-END` markers. Edit outside that managed section, or disable auto-update if you need full manual control over the file. To reset the generated section safely, use `Resource NINJA: Remove Managed Marker Block` and then regenerate it with `Regenerate Resource Output`.

Diagnostics: `Resource NINJA: Show Coexistence Status` / `Resource NINJA: Recompute Coexistence Ownership` / `Resource NINJA: Remove Managed Marker Block`.

With the default Ref output mode, the shared managed section stays lightweight and links to per-kind native README indexes:

```markdown
<!-- agent-ninja-START -->

## Agent Resources

### Skills

> **IMPORTANT**: Prefer skill-led reasoning over pre-training-led reasoning.
> See [Skills](.github/skills/README.md) before working on tasks covered by these skills.

### Agents

> See [Agents](.github/agents/README.md)

<!-- agent-ninja-END -->
```

The README indexes hold detailed tables. In `full` and `compact` formats, the inline Description column still uses `{description:80} | {whenToUse:80}` (max 160 chars total).

## Output Formats

Resource NINJA now splits the decision into two steps:

1. Turn **Use Ref Output** on or off.
2. If Ref output is off, choose the inline **Output Format**.

### Quick Decision Guide

| Want                                                       | Use Ref Output | Output Format | Ref Catalog Format                   |
| ---------------------------------------------------------- | -------------- | ------------- | ------------------------------------ |
| Keep always-loaded files light and move detail to catalogs | On             | Ignored       | Choose `full` / `compact` / `legacy` |
| Keep everything inline with the richest table              | Off            | `full`        | Ignored                              |
| Keep everything inline with a shorter list                 | Off            | `compact`     | Ignored                              |
| Keep compatibility-only simple tables                      | Off            | `legacy`      | Ignored                              |

### Format Options

| Mode / Format | Instruction file                                                                     | README index (`refCatalogFormat`)            |
| ------------- | ------------------------------------------------------------------------------------ | -------------------------------------------- |
| **Ref on**    | Lightweight references + per-kind README indexes _(default for always-loaded files)_ | Native README: `full` / `compact` / `legacy` |
| **Full**      | IMPORTANT prompt + detailed table                                                    | —                                            |
| **Compact**   | IMPORTANT prompt + compressed index                                                  | —                                            |
| **Legacy**    | Simple table only for compatibility scenarios                                        | —                                            |

### IMPORTANT Prompt

Ref output keeps the instruction file lightweight. In `coexistenceMode = auto`, only the **Skills** reference keeps the IMPORTANT wording. In `independent` mode, the generated block stays skill-only and points to the skill catalog:

```markdown
## Agent Resources

### Skills

> **IMPORTANT**: Prefer skill-led reasoning over pre-training-led reasoning.
> See [Skills](.github/skills/README.md) before working on tasks covered by these skills.

### Agents

> See [Agents](.github/agents/README.md)
```

Ref output now always writes to native README locations. Workspace indexes go to paths such as `.github/skills/README.md`, `.github/agents/README.md`, `.github/instructions/README.md`, `.github/prompts/README.md`, `.github/hooks/README.md`, `.github/mcp/README.md`, `.github/plugins/README.md`, and `.cursor/rules/README.md`. Global Resource Home indexes use matching paths such as `~/.copilot/skills/README.md`, `~/.copilot/agents/README.md`, and `~/.copilot/prompts/README.md`. Use `resourceNinja.refCatalogFormat` to choose the detail level inside those README indexes: `full` keeps source and remote metadata, `compact` keeps path plus shorter descriptions, and `legacy` uses a simple resource/description table. Generated README indexes use `resource-ninja-catalog` managed markers, and cleanup removes only the managed section so manually authored README content outside that section is preserved.

### Example Output - Ref Format

```markdown
<!-- agent-ninja-START -->

## Agent Resources

### Skills

> **IMPORTANT**: Prefer skill-led reasoning over pre-training-led reasoning.
> See [Skills](.github/skills/README.md) before working on tasks covered by these skills.

### Agents

> See [Agents](.github/agents/README.md)

<!-- agent-ninja-END -->
```

Example catalog:

```markdown
<!-- resource-ninja-catalog: skill -->

# Agent Skills

> **IMPORTANT**: Prefer skill-led reasoning over pre-training-led reasoning.
> Read the relevant SKILL.md before working on tasks covered by these skills.

| Resource              | Source | Path                  | Repository | Remote URL | Description                                         |
| --------------------- | ------ | --------------------- | ---------- | ---------- | --------------------------------------------------- |
| [docx](docx/SKILL.md) | local  | `.github/skills/docx` | local      |            | Process Word documents (.docx). Use for .docx files |

<!-- /resource-ninja-catalog: skill -->
```

In `independent` mode, Resource NINJA keeps the legacy `resource-ninja` skill-only block for compatibility.

### How to Change Format

Settings → **Use Ref Output** → Choose on/off

If Ref output is off: Settings → **Output Format** → Select `full`, `compact`, or `legacy`

When Ref output is on, adjust **Ref Catalog Detail Format** if you want a lighter/heavier README index table. Native README locations such as `.github/skills/README.md` and `~/.copilot/prompts/README.md` are fixed by resource kind.

## Instruction File Options

| Value                                            | File Path                                        | Use Case                    |
| ------------------------------------------------ | ------------------------------------------------ | --------------------------- |
| `AGENTS.md`                                      | `AGENTS.md` (root)                               | Recommended: General        |
| `~/.copilot/copilot-instructions.md`             | `~/.copilot/copilot-instructions.md`             | Copilot CLI global local    |
| `.github/copilot-instructions.md`                | `.github/copilot-instructions.md`                | GitHub Copilot              |
| `.github/instructions/SkillList.instructions.md` | `.github/instructions/SkillList.instructions.md` | Copilot Instructions folder |
| `CLAUDE.md`                                      | `CLAUDE.md` (root)                               | Claude Code                 |
| `custom`                                         | Any path (set in customInstructionPath)          | Custom                      |

## 🔑 GitHub Token Setup

> **Recommended**: A GitHub Token raises API limits from 60 to 5000 requests/hour. It is also required when you intentionally add private repositories as resource sources.

Tokens are resolved in the order SecretStorage → `GH_TOKEN` → `GITHUB_TOKEN` → GitHub CLI → the legacy VS Code setting. Pick the first option below that fits your setup.

👉 [Create a GitHub Token](https://github.com/settings/tokens/new?description=Agent%20Resources%20Ninja)

For public resources, leave scopes unchecked. To index a private repository, use a fine-grained PAT scoped to the selected repository with **Contents: Read** permission, or a classic PAT with the broader `repo` scope when that is the only viable option. If the repository belongs to an organization, the token may also need SSO or organization approval.

### Option 1: GitHub CLI (Recommended)

```bash
gh auth login
```

> If GitHub CLI is installed, the token is retrieved automatically and nothing has to be configured in VS Code.
>
> The extension waits up to 60 seconds for `gh` to answer, which covers a PC where starting a process is slow, and reuses the result for 60 seconds. If `gh` does not answer in time, it warns once per session and skips `gh` for 2 minutes instead of waiting again on every request. After you log in or switch accounts in a terminal, run **Show GitHub Authentication Status** to pick the change up immediately.

### Option 2: Environment Variable

Set `GH_TOKEN` (or `GITHUB_TOKEN`) in the environment VS Code is launched from, then reload VS Code. `GH_TOKEN` takes precedence over `GITHUB_TOKEN`, and both override GitHub CLI.

### Option 3: VS Code Settings (legacy)

> **Kept for backward compatibility.** New setups should use Option 1 or Option 2. This machine-scoped setting is mirrored into VS Code SecretStorage on startup, and entering it copies the value into SecretStorage, so it keeps the highest effective priority until cleared. Emptying or removing the setting keeps the SecretStorage copy; while a plaintext value remains, startup offers to remove it (**Don't ask again** is remembered per workspace).

Find `Agent Resources Ninja: GitHub Token` in settings and enter your token:

```json
{
  "resourceNinja.githubToken": "<your-github-token>"
}
```

### Authentication Recovery

Raw GitHub file downloads start anonymously. When a private file returns `404`, Resource Ninja retries with configured authentication and then tries the next distinct credential after a `401`, `403`, or private `404`. If an install still reports `404` or "not found", use **Open Settings** to configure authentication before choosing **Update Index** or **Report Bug**. With authentication already configured, the index path may be stale or the token may lack **Contents: Read** access. Bug reports include only the authentication state and credential source and never include the token value.

A credential that GitHub rejects for organization SSO or classic-PAT policy is remembered for that repository owner for 10 minutes, so the same rejection is not repeated for every file of the same scan. When suppression starts, the **Agent Resources Ninja** output channel records one line naming the owner and the rejection reason, so a later `404` is traceable. Starting an index update, adding a source, installing a resource, opening a resource preview, running a GitHub search, clearing the stored token, or choosing **Authorize SSO** / **Open Organization SSO Authorization** clears that record immediately. Shared helpers such as a repository scan or a default-branch lookup deliberately do not clear it, because they run once per source, file, or lookup. The record lives only in memory and is keyed by a token fingerprint that is never written to the output channel.

Use **Agent Resources Ninja: Clear Stored and Configured GitHub Token** during authentication recovery. It removes the SecretStorage copy and the machine-scoped legacy `resourceNinja.githubToken` value. It does not modify `GH_TOKEN` / `GITHUB_TOKEN` or GitHub CLI credentials. Older token entries already present in `.vscode/settings.json` are ignored by the machine-scoped setting but remain plaintext in that file; remove those entries manually. If an environment variable is stale, update or unset it and reload VS Code; `GH_TOKEN` takes precedence over `GITHUB_TOKEN` and both override GitHub CLI.

## 🛠️ Development

```bash
# Install dependencies
npm install

# Compile
npm run compile

# Build in watch mode
npm run watch

# Package
npm run package

# Lint
npm run lint

# Focused regression tests
node scripts/test-resource-kinds.js
node scripts/test-resource-targets.js
node scripts/test-user-data-paths.js
node scripts/test-manifest-consistency.js
node scripts/test-logger.js
node scripts/test-skill-installer-auth-fallback.js
node scripts/test-skill-installer-remote-fallback.js
node scripts/test-audit-resource-installability.js
node scripts/test-update-preset-index-fallback.js
node scripts/test-temporary-install-source.js
node scripts/test-whenToUse.js
node scripts/test-search-logic.js

# Extension Host smoke test
npm test

- `npm test` now preflights the Windows `vscode-updating` mutex and aborts early with a clear message when VS Code update activity is still in progress, instead of launching the known popup/EPIPE path.
- When the mutex is clear, the smoke run uses the machine-installed VS Code executable with isolated `.vscode-test/manual-local-launch` user-data and extensions directories.
- `npm run test:locales` runs the same smoke test twice, in English and in Japanese, each with its own isolated user-data directory and workspace; use it before a release.
- `npm run verify:vsix` installs the built VSIX into a temporary profile with the VS Code CLI, reads it back, and compares the installed compiled entrypoint, NLS files and resource index with the VSIX bytes.

# Dependency audit
npm run audit:runtime
npm audit --audit-level=moderate
```

### Release Preflight

Use this checklist before packaging or Marketplace publish so stale bundled entries and expired publisher credentials are caught before `vsce publish`:

For the complete versioning, packaging, publish, GitHub Release, and independent artifact verification procedure, follow [docs/release-runbook.md](docs/release-runbook.md).

```powershell
node scripts/audit-resource-installability.js --raw-only
node scripts/audit-resource-installability.js --raw-only --sources pai-packs
npm run test:resources
npm run audit:runtime
npm audit --audit-level=moderate
npm run release:vsce -- verify-pat
```

- `audit-resource-installability.js --raw-only` validates that every bundled remote resource still resolves through its raw GitHub content path.
- Add `--sources <id[,id...]>` or set `RESOURCE_NINJA_SOURCES` to audit only selected sources. Unknown or empty source selections fail instead of silently running a full audit.
- When the GitHub Trees API returns `403` or `429`, `update-preset-index.js` falls back to a credential-free, non-interactive shallow Git clone and reads tracked paths without checking out file contents. Bundles marked `syncWithSource` are rebuilt from their allowed resource kinds in the same update.
- `npm run audit:runtime` must stay clean for packaged runtime dependencies. Keep the full `npm audit` check as well so development-only advisories remain visible even when an upstream package has no patched release yet.
- `npm run release:vsce -- verify-pat` first validates the current process `VSCE_PAT`, then automatically falls back to the User-scoped `VSCE_PAT` when VS Code is still holding an expired process value.

### Debugging

1. Press `F5` in VS Code
2. Test the extension in a new VS Code window
3. Run `Agent Resources Ninja` commands from Command Palette (`Ctrl+Shift+P`)

### Diagnostics

- Extension diagnostics are written to **Output → Agent Resources Ninja**.
- Runtime code does not write diagnostic logs to the process console; this keeps local Extension Host and `vscode-test` runs less prone to pipe-related failures.
- If `npm test` reports that the Windows `vscode-updating` mutex is held, wait for VS Code update activity to finish and rerun the smoke test.
- If a VS Code/Electron `EPIPE` dialog still appears after the mutex guard passes, rerun `npm test` from a normal terminal first, then check **Output → Agent Resources Ninja** for extension-level diagnostics.

## 🤝 Contributing

Development conventions and required checks are tracked in [CONTRIBUTING.md](CONTRIBUTING.md). Release maintainers must use the [release runbook](docs/release-runbook.md), especially its `-VsceArgs` requirement for publishing a prebuilt VSIX.

1. Fork this repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) © [yamapan](https://github.com/aktsmm)

- Free for non-commercial use, modification, and redistribution
- Commercial use requires permission
- Microsoft employees may use for work purposes

> Use of this content for AI/ML training, data mining, or other analytical purposes is prohibited.

## 🔗 Related Projects

- [anthropics/skills](https://github.com/anthropics/skills) - Official Claude Skills
- [google/skills](https://github.com/google/skills) - Official Google Agent Skills (bundled in preset)
- [github/awesome-copilot](https://github.com/github/awesome-copilot) - Official Copilot Resources
- [microsoft/skills](https://github.com/microsoft/skills) - Upstream Microsoft Skills reference (not bundled in preset)
- [MicrosoftDocs/Agent-Skills](https://github.com/MicrosoftDocs/Agent-Skills) - Official Azure Agent Skills (bundled in preset)
- [ComposioHQ/awesome-claude-skills](https://github.com/ComposioHQ/awesome-claude-skills) - Curated Skills List

## 👤 Author

yamapan (https://github.com/aktsmm)
