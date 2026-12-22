#!/usr/bin/env node

// Verifies that every resource in the bundled catalog still exists upstream.
//
//   node scripts/check-bundled-paths.js            report missing entries
//   node scripts/check-bundled-paths.js --apply    retarget renames, drop the rest
//
// Uses one recursive tree per source (raw HEAD requests when a tree is
// truncated). `--apply` edits only the affected entry blocks so the file keeps
// its formatting. Set GITHUB_TOKEN to avoid the anonymous rate limit.

const fs = require("fs");
const path = require("path");
const {
  getResourceContentPath,
  extractOwnerRepo,
  buildResourceKey,
} = require("./audit-resource-installability");

const INDEX_PATH = path.join(__dirname, "..", "resources", "skill-index.json");
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

async function request(url, options = {}) {
  const headers = { "User-Agent": "ResourceNinja-BundledPathCheck" };
  if (TOKEN && url.startsWith("https://api.github.com/")) {
    headers.Authorization = `token ${TOKEN}`;
  }
  let response = await fetch(url, { ...options, headers });
  // SAML-protected organizations reject some tokens; public data needs none.
  if (response.status === 403 && headers.Authorization) {
    delete headers.Authorization;
    response = await fetch(url, { ...options, headers });
  }
  return response;
}

async function api(pathname) {
  const response = await request(`https://api.github.com/${pathname}`);
  if (!response.ok) {
    throw new Error(`GET ${pathname} failed: ${response.status}`);
  }
  return response.json();
}

function encodePath(value) {
  return value.split("/").map(encodeURIComponent).join("/");
}

function candidatePaths(resource) {
  const content = getResourceContentPath(resource);
  const kind = resource.kind || "skill";
  return kind === "skill" ? [content] : [content, resource.path];
}

async function loadSourceTree(source) {
  const repository = extractOwnerRepo(source.url);
  if (!repository) {
    return undefined;
  }
  const { owner, repo } = repository;
  const branch =
    source.branch || (await api(`repos/${owner}/${repo}`)).default_branch;
  const tree = await api(
    `repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
  );
  return {
    owner,
    repo,
    branch,
    truncated: tree.truncated === true,
    paths: new Set(tree.tree.map((entry) => entry.path)),
  };
}

async function rawExists(tree, filePath) {
  const response = await request(
    `https://raw.githubusercontent.com/${tree.owner}/${tree.repo}/${encodePath(tree.branch)}/${encodePath(filePath)}`,
    { method: "HEAD" },
  );
  return response.ok;
}

async function findMissingEntries(index) {
  const missing = [];
  let checked = 0;
  for (const source of index.sources) {
    const resources = index.skills.filter(
      (resource) => resource.source === source.id && resource.path,
    );
    if (resources.length === 0) {
      continue;
    }
    const tree = await loadSourceTree(source);
    if (!tree) {
      continue;
    }
    for (const resource of resources) {
      checked += 1;
      const candidates = candidatePaths(resource);
      if (candidates.some((candidate) => tree.paths.has(candidate))) {
        continue;
      }
      if (tree.truncated && (await rawExists(tree, candidates[0]))) {
        continue;
      }
      missing.push({ resource, tree });
    }
  }
  return { checked, missing };
}

/** A moved file only counts when it is still the same kind of resource. */
function fileType(filePath) {
  const match = filePath.match(
    /(\.(?:agent|instructions|prompt)\.md|mcp\.json|\.[A-Za-z0-9]+)$/,
  );
  return match ? match[1] : "";
}

/** The new path when the newest commit touching the old one recorded a rename. */
async function findRename({ resource, tree }) {
  const base = `repos/${tree.owner}/${tree.repo}`;
  const marker = getResourceContentPath(resource);
  const commits = await api(
    `${base}/commits?sha=${encodeURIComponent(tree.branch)}&path=${encodeURIComponent(resource.path)}&per_page=1`,
  );
  if (!commits[0]) {
    return undefined;
  }
  for (let page = 1; page <= 10; page += 1) {
    const commit = await api(`${base}/commits/${commits[0].sha}?page=${page}`);
    const hit = (commit.files || []).find(
      (file) => file.status === "renamed" && file.previous_filename === marker,
    );
    if (hit) {
      if (fileType(hit.filename) !== fileType(marker)) {
        return undefined;
      }
      const fileName = marker.slice(resource.path.length);
      const next = fileName ? hit.filename.slice(0, -fileName.length) : hit.filename;
      const exists =
        tree.paths.has(hit.filename) ||
        (tree.truncated && (await rawExists(tree, hit.filename)));
      return exists ? next : undefined;
    }
    if ((commit.files || []).length < 300) {
      return undefined;
    }
  }
  return undefined;
}

/** Splits the `skills` array into the original text blocks, one per entry. */
function splitSkillBlocks(text) {
  const lines = text.split("\n");
  const start = lines.indexOf('  "skills": [');
  if (start < 0) {
    throw new Error('The "skills" array was not found');
  }
  const blocks = [];
  let cursor = start + 1;
  while (lines[cursor] === "    {") {
    let end = cursor + 1;
    while (lines[end] !== "    }" && lines[end] !== "    },") {
      end += 1;
      if (end >= lines.length) {
        throw new Error("Unterminated resource entry");
      }
    }
    blocks.push([...lines.slice(cursor, end), "    }"]);
    cursor = end + 1;
  }
  return {
    head: lines.slice(0, start + 1),
    blocks,
    tail: lines.slice(cursor),
  };
}

/**
 * Applies `changes` (resource key -> new path, or null to remove) to the file
 * text without reformatting untouched entries.
 */
function applyPathChanges(text, changes) {
  const { head, blocks, tail } = splitSkillBlocks(text);
  const kept = [];
  for (const block of blocks) {
    const resource = JSON.parse(block.join("\n"));
    const key = buildResourceKey(resource);
    if (!changes.has(key)) {
      kept.push(block);
      continue;
    }
    const nextPath = changes.get(key);
    if (nextPath === null) {
      continue;
    }
    kept.push(
      block.map((line) =>
        line.startsWith('      "path": ')
          ? line.replace(JSON.stringify(resource.path), JSON.stringify(nextPath))
          : line,
      ),
    );
  }
  const body = kept.flatMap((block, position) => [
    ...block.slice(0, -1),
    position === kept.length - 1 ? "    }" : "    },",
  ]);
  return [...head, ...body, ...tail].join("\n");
}

/** Drops bundle entries whose resource is no longer listed for that source. */
function pruneBundleNames(text) {
  const index = JSON.parse(text);
  const lost = new Map();
  for (const bundle of index.bundles || []) {
    const names = new Set(
      index.skills
        .filter((resource) => resource.source === bundle.source)
        .map((resource) => resource.name),
    );
    const missing = bundle.skills.filter((name) => !names.has(name));
    if (missing.length > 0) {
      lost.set(bundle.id, new Set(missing));
    }
  }
  if (lost.size === 0) {
    return text;
  }
  const output = [];
  let removed;
  for (const line of text.split("\n")) {
    const id = line.match(/^      "id": "([^"]+)",?$/);
    if (id) {
      removed = lost.get(id[1]);
    }
    if (line === '  "skills": [') {
      removed = undefined;
    }
    const item = line.match(/^        ("(?:[^"\\]|\\.)*"),?$/);
    if (removed && item && removed.has(JSON.parse(item[1]))) {
      continue;
    }
    if (/^      \],?$/.test(line)) {
      const previous = output.length - 1;
      output[previous] = output[previous].replace(/,$/, "");
    }
    output.push(line);
  }
  const next = output.join("\n");
  JSON.parse(next);
  return next;
}

async function main() {
  const apply = process.argv.includes("--apply");
  const text = fs.readFileSync(INDEX_PATH, "utf8");
  const index = JSON.parse(text);
  const { checked, missing } = await findMissingEntries(index);
  console.log(`checked=${checked} missing=${missing.length}`);

  const changes = new Map();
  const existingKeys = new Set(index.skills.map(buildResourceKey));
  for (const entry of missing) {
    const renamed = await findRename(entry);
    const nextKey =
      renamed && buildResourceKey({ ...entry.resource, path: renamed });
    const retarget = renamed && !existingKeys.has(nextKey);
    changes.set(buildResourceKey(entry.resource), retarget ? renamed : null);
    console.log(
      `${retarget ? "RENAMED" : "MISSING"} ${entry.resource.source} ${entry.resource.kind || "skill"} ${entry.resource.path}${renamed ? ` -> ${renamed}${retarget ? "" : " (already listed)"}` : ""}`,
    );
  }

  const removedNames = missing
    .filter(({ resource }) => changes.get(buildResourceKey(resource)) === null)
    .map(({ resource }) => `${resource.source}:${resource.name}`);
  const remaining = new Set(
    index.skills
      .filter((resource) => changes.get(buildResourceKey(resource)) !== null)
      .map((resource) => `${resource.source}:${resource.name}`),
  );
  for (const bundle of index.bundles || []) {
    const lost = bundle.skills.filter(
      (name) =>
        removedNames.includes(`${bundle.source}:${name}`) &&
        !remaining.has(`${bundle.source}:${name}`),
    );
    if (lost.length > 0) {
      console.log(`BUNDLE ${bundle.id} references removed: ${lost.join(", ")}`);
    }
  }

  if (apply) {
    const next = pruneBundleNames(
      changes.size > 0 ? applyPathChanges(text, changes) : text,
    );
    if (next !== text) {
      fs.writeFileSync(INDEX_PATH, next, "utf8");
    }
    console.log(`APPLY updated ${changes.size} entries`);
    return;
  }
  process.exitCode = missing.length > 0 ? 1 : 0;
}

module.exports = {
  applyPathChanges,
  findMissingEntries,
  pruneBundleNames,
  splitSkillBlocks,
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  });
}
