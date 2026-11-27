#!/usr/bin/env node
/**
 * Bundle size checker — asserts gzipped dist/ total is under 50 KB.
 * Requirements: 7.7, 7.8
 */

import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { gzipSync } from "zlib";
import { fileURLToPath } from "url";
import { dirname } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = join(__dirname, "..", "dist");
const LIMIT_BYTES = 50 * 1024; // 50 KB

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
const rows = [];

for (const file of files) {
  const raw = readFileSync(file);
  const compressed = gzipSync(raw, { level: 9 });
  totalGzipped += compressed.length;
  const relPath = file.replace(DIST_DIR, "dist");
  rows.push({ file: relPath, gzip: compressed.length });
}

// Print per-file breakdown
console.log("\nBundle size breakdown (gzipped):");
for (const { file, gzip } of rows) {
  console.log(`  ${(gzip / 1024).toFixed(2)} KB  ${file}`);
}

const totalKB = (totalGzipped / 1024).toFixed(2);
console.log(`\nTotal gzipped: ${totalKB} KB`);
console.log(`Budget:        ${(LIMIT_BYTES / 1024).toFixed(2)} KB`);

if (totalGzipped > LIMIT_BYTES) {
  console.error(
    `\n✗ Bundle exceeds 50 KB budget by ${((totalGzipped - LIMIT_BYTES) / 1024).toFixed(2)} KB`
  );
  process.exit(1);
}

console.log("\n✓ Bundle is within the 50 KB budget.");
process.exit(0);
