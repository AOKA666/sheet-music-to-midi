// pdf.js renders the uploaded score in a worker. The worker's own file is not
// part of Next's bundle, so copy the one from the installed pdfjs-dist into
// public/pdfjs/ under the path lib/omr/engine.ts points at, or the reader 404s
// on every real PDF.
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const pkgPath = require.resolve("pdfjs-dist/package.json");
const root = path.dirname(pkgPath);
const { version } = JSON.parse(await readFile(pkgPath, "utf8"));
const from = path.join(root, "legacy", "build", "pdf.worker.min.mjs");
const to = path.join(process.cwd(), "public", "pdfjs", "pdf.worker.min.mjs");
await mkdir(path.dirname(to), { recursive: true });
await copyFile(from, to);
console.log(`copied legacy pdf.worker.min.mjs (pdfjs-dist ${version})`);
