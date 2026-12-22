#!/usr/bin/env node

// Release gate: every resource shipped in the bundled catalog must still exist
// upstream. Fix failures with `node scripts/check-bundled-paths.js --apply`.

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { findMissingEntries } = require("./check-bundled-paths");

async function main() {
  const index = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "..", "resources", "skill-index.json"),
      "utf8",
    ),
  );
  const { checked, missing } = await findMissingEntries(index);
  assert.ok(checked > 0, "no resources were checked");
  assert.deepStrictEqual(
    missing.map(
      ({ resource }) => `${resource.source}:${resource.path}`,
    ),
    [],
    "bundled resources that no longer exist upstream",
  );
  console.log(`PASS all ${checked} bundled resource paths exist upstream`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
