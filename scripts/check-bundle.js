#!/usr/bin/env node
/**
 * Bundle size checker.
 *  • Core app code (HTML, CSS, JS every visitor downloads) must stay under
 *    50 KB gzipped. Images and font files are listed but not counted as code.
 *    Requirements: 7.7, 7.8
 *  • The optional 3D scene (three3d-*.js + scene3d-*.js) is only fetched on
 *    devices that pass the check in src/scene-gate.js, so it has its own
 *    budget and does not count against the core 50 KB.
 *  • The screenshot reader (ocr-*.js chunk + everything in dist/ocr/) is only
 *    downloaded when someone uploads a screenshot, so it is reported but not
 *    counted against the core 50 KB.
 */

import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { gzipSync } from "zlib";
import { fileURLToPath } from "url";
import { dirname } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = join(__dirname, "..", "dist");
const LIMIT_BYTES = 50 * 1024; // 50 KB — core app
const LIMIT_3D_BYTES = 200 * 1024; // 200 KB — optional 3D scene
const isImage = (path) => /\.(webp|png|jpe?g|gif|svg|avif)$/i.test(path);
const isFont = (path) => /\.woff2?$/i.test(path);
const isLazy3D = (path) => /[\\/](three3d|scene3d)-[^\\/]*\.js$/.test(path);
const isLazyOCR = (path) => /[\\/]ocr[\\/]/.test(path) || /[\\/]ocr-[^\\/]*\.js$/.test(path);

/**
 * Recursively collect all file paths under a directory.
 * @param {string} dir
 * @returns {string[]}
 */
function collectFiles(dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}

const files = collectFiles(DIST_DIR);

let totalGzipped = 0;
let total3D = 0;
let totalImages = 0;
let totalOCR = 0;
const rows = [];

for (const file of files) {
  const raw = readFileSync(file);
  const compressed = gzipSync(raw, { level: 9 });
  const lazy = isLazy3D(file);
  const image = isImage(file) || isFont(file);
  const ocr = isLazyOCR(file);
  if (ocr) totalOCR += compressed.length;
  else if (lazy) total3D += compressed.length;
  else if (image) totalImages += raw.length;
  else totalGzipped += compressed.length;
  const relPath = file.replace(DIST_DIR, "dist");
  const note = ocr ? "  (screenshot reader, loaded only when used)" : lazy ? "  (3D, loaded only on capable devices)" : image ? "  (image or font, not counted as code)" : "";
  rows.push({ file: relPath + note, gzip: compressed.length });
}

// Print per-file breakdown
console.log("\nBundle size breakdown (gzipped):");
for (const { file, gzip } of rows) {
  console.log(`  ${(gzip / 1024).toFixed(2)} KB  ${file}`);
}

const totalKB = (totalGzipped / 1024).toFixed(2);
console.log(`\nCore gzipped:  ${totalKB} KB`);
console.log(`Core budget:   ${(LIMIT_BYTES / 1024).toFixed(2)} KB`);
console.log(`Images:        ${(totalImages / 1024).toFixed(2)} KB (already compressed WebP and fonts, reported only)`);
console.log(`Reader:        ${(totalOCR / 1024).toFixed(2)} KB (screenshot reader, loaded only when used)`);
console.log(`3D gzipped:    ${(total3D / 1024).toFixed(2)} KB (budget ${(LIMIT_3D_BYTES / 1024).toFixed(2)} KB)`);

if (total3D > LIMIT_3D_BYTES) {
  console.error(`\n✗ 3D scene exceeds its ${(LIMIT_3D_BYTES / 1024).toFixed(0)} KB budget`);
  process.exit(1);
}

if (totalGzipped > LIMIT_BYTES) {
  console.error(
    `\n✗ Bundle exceeds 50 KB budget by ${((totalGzipped - LIMIT_BYTES) / 1024).toFixed(2)} KB`
  );
  process.exit(1);
}

console.log("\n✓ Bundle is within the 50 KB budget.");
process.exit(0);
