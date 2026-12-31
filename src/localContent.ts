// インストール済みのコピーを、配布元の記録と比べるための純粋な関数。

import { createHash } from "node:crypto";

/** Files that tools create next to a resource. They are never local edits. */
export function isGeneratedLocalPath(relativePath: string): boolean {
  const parts = relativePath.split("/").filter(Boolean);
  const name = (parts[parts.length - 1] || "").toLowerCase();
  return (
    parts.indexOf("__pycache__") >= 0 ||
    name.slice(-4) === ".pyc" ||
    name === ".ds_store" ||
    name === "thumbs.db"
  );
}

export interface GitTreeNode {
  name: string;
  sha: string;
  directory: boolean;
}

export function gitBlobSha(bytes: Uint8Array): string {
  return createHash("sha1")
    .update(`blob ${bytes.byteLength}\0`)
    .update(bytes)
    .digest("hex");
}

/**
 * The Git tree id of a folder, assuming ordinary file modes. An installed folder
 * with this id matches its recorded revision without asking upstream.
 */
export function gitTreeSha(nodes: readonly GitTreeNode[]): string {
  const sortKey = (node: GitTreeNode) =>
    Buffer.from(node.directory ? `${node.name}/` : node.name, "utf8");
  const body = Buffer.concat(
    [...nodes]
      .sort((a, b) => Buffer.compare(sortKey(a), sortKey(b)))
      .map((node) =>
        Buffer.concat([
          Buffer.from(
            `${node.directory ? "40000" : "100644"} ${node.name}\0`,
            "utf8",
          ),
          Buffer.from(node.sha, "hex"),
        ]),
      ),
  );
  return createHash("sha1")
    .update(`tree ${body.length}\0`)
    .update(body)
    .digest("hex");
}

/** Agent Skills Ninja's list plus Cursor rules: only these may differ in line endings. */
const TEXT_EXTENSIONS = new Set(
  "md mdc markdown mdx txt rst adoc csv tsv json jsonc jsonl yaml yml toml xml html htm css scss less js jsx ts tsx mjs cjs py pyi ps1 psm1 psd1 sh bash zsh fish bat cmd go rs java kt kts cs c h cpp hpp cc sql ini cfg conf properties svg tex r rb php swift".split(
    " ",
  ),
);
const TEXT_FILE_NAMES = new Set([
  "dockerfile",
  "makefile",
  "license",
  "notice",
  ".gitignore",
  ".gitattributes",
  ".editorconfig",
  ".dockerignore",
]);

function isKnownTextPath(filePath: string): boolean {
  const name = filePath.split(/[\\/]/).pop()!.toLowerCase();
  return (
    TEXT_FILE_NAMES.has(name) ||
    (name.includes(".") && TEXT_EXTENSIONS.has(name.split(".").pop()!))
  );
}

/**
 * Line endings and a BOM removed from a known text format. Anything else,
 * including invalid UTF-8 and binary content, is returned unchanged.
 */
export function normalizeTextBytes(
  bytes: Uint8Array,
  filePath: string,
): Uint8Array {
  const binary = bytes.some(
    (byte) =>
      (byte < 32 && byte !== 9 && byte !== 10 && byte !== 13) || byte === 127,
  );
  if (binary || !isKnownTextPath(filePath)) {
    return bytes;
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return bytes;
  }
  return Buffer.from(
    text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n"),
    "utf8",
  );
}
