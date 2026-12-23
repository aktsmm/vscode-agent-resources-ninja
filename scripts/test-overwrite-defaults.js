// The first button of a modal dialog is what Enter presses. Every dialog that can overwrite
// local edits must list the keeping choice first.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const FILES = ["extension.ts", "workspaceSkillUpdateAdapter.ts"];

// [file, enclosing function or property, buttons in order]
const OVERWRITE_DIALOGS = [
  ["extension.ts", "confirmEditedReinstall", "skip, overwrite"],
  ["extension.ts", "confirmReassignedReinstall", "keep, confirm"],
  ["extension.ts", "reinstallBrowseGlobalHomeReference", "keep, confirm"],
  ["extension.ts", "reinstallSingleFileInPlace", "keep, confirm"],
  ["extension.ts", "confirmMcpServerOverwrite", "skip, overwrite"],
  ["extension.ts", "confirmEditedInstall", "keep, overwrite"],
  ["extension.ts", "confirm", "...(keep ? [keep, button] : [button])"],
  ["workspaceSkillUpdateAdapter.ts", "confirmReassigned", "keep, confirm"],
  [
    "workspaceSkillUpdateAdapter.ts",
    "confirmSingle",
    "...(edited || candidate.firstSync ? [keep, confirm] : [confirm])",
  ],
];

// Says it asks again before overwriting edits; that next dialog is pinned above.
const ASKS_AGAIN = /asks first before overwriting/;

function modalCalls(file) {
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8"),
    ts.ScriptTarget.ES2020,
    true,
  );
  const calls = [];
  const nameOf = (node) => {
    for (let parent = node.parent; parent; parent = parent.parent) {
      if (ts.isFunctionDeclaration(parent) && parent.name) return parent.name.text;
      if (
        (ts.isPropertyAssignment(parent) || ts.isVariableDeclaration(parent)) &&
        parent.initializer &&
        (ts.isArrowFunction(parent.initializer) || ts.isFunctionExpression(parent.initializer))
      ) {
        return parent.name.getText(source);
      }
    }
    return "";
  };
  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      /show(Warning|Information|Error)Message$/.test(node.expression.getText(source)) &&
      node.arguments[1] &&
      ts.isObjectLiteralExpression(node.arguments[1]) &&
      /modal:\s*true/.test(node.arguments[1].getText(source))
    ) {
      calls.push({
        file,
        owner: nameOf(node),
        text: node.getText(source),
        buttons: node.arguments
          .slice(2)
          .map((argument) => argument.getText(source))
          .join(", "),
      });
    }
    node.forEachChild(visit);
  };
  visit(source);
  return calls;
}

const calls = FILES.flatMap(modalCalls);

for (const [file, owner, buttons] of OVERWRITE_DIALOGS) {
  const found = calls.filter((call) => call.file === file && call.owner === owner);
  assert.ok(
    found.some((call) => call.buttons === buttons),
    `${file} ${owner}: expected buttons "${buttons}", found ${JSON.stringify(found.map((call) => call.buttons))}`,
  );
}

for (const call of calls) {
  if (!/上書き|overwrit/i.test(call.text) || ASKS_AGAIN.test(call.text)) continue;
  assert.match(
    call.buttons,
    /^(keep|skip)|^\.\.\.\(.*\?\s*\[keep,/,
    `${call.file} ${call.owner}: an overwrite dialog must list the keeping choice first`,
  );
}

console.log("PASS overwrite dialogs keep local edits by default");
