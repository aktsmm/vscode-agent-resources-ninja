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

/** Line endings and a BOM removed. Binary content is returned unchanged. */
export function normalizeTextBytes(bytes: Uint8Array): Uint8Array {
  if (bytes.indexOf(0) >= 0) {
    return bytes;
  }
  return Buffer.from(
    Buffer.from(bytes)
      .toString("utf8")
      .replace(/^\uFEFF/, "")
      .replace(/\r\n/g, "\n"),
    "utf8",
  );
}
