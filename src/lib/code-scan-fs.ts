import fs from "node:fs";
import path from "node:path";
import {
  CODE_FILE,
  isScannablePath,
  LIB_VENDOR_MARKERS,
  looksMinified,
  MAX_FILE_BYTES,
  scanText,
  SKIP_DIRS,
  type FileHit,
} from "@/lib/code-scan";

function isVendoredLib(dir: string): boolean {
  try {
    const entries = fs.readdirSync(dir);
    return entries.some((e) => LIB_VENDOR_MARKERS.includes(e)) || entries.length === 0;
  } catch {
    return true;
  }
}

/** Walk a local checkout and scan every source and config file. */
export function scanDirectory(root: string): { files: number; hits: FileHit[] } {
  const hits: FileHit[] = [];
  let files = 0;
  const walk = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const abs = path.join(dir, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name) && !(e.name === "lib" && !isVendoredLib(abs))) continue;
        walk(abs);
        continue;
      }
      const rel = path.relative(root, abs).split(path.sep).join("/");
      if (!isScannablePath(rel)) continue;
      let size: number;
      try {
        size = fs.statSync(abs).size;
      } catch {
        continue;
      }
      if (size > MAX_FILE_BYTES) continue;
      const text = fs.readFileSync(abs, "utf8");
      if (CODE_FILE.test(rel) && looksMinified(text)) continue;
      files++;
      for (const h of scanText(rel, text)) hits.push({ file: rel, ...h });
    }
  };
  walk(root);
  return { files, hits };
}
