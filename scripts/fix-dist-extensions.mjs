#!/usr/bin/env node
// Appends `.js` to extensionless relative import/export specifiers in the
// compiled dist/**/*.js output.
//
// Source files deliberately import without extensions (`from './app'`), which
// `tsc` copies into dist byte-for-byte — it doesn't rewrite specifiers like a
// bundler would. Plain Node's ESM resolver (unlike `tsx`, used in dev) requires
// an explicit extension for relative imports, so an unpatched dist crashes
// with ERR_MODULE_NOT_FOUND under `node dist/index.js`. This patches dist only;
// src/ is never touched.
//
// Usage: node scripts/fix-dist-extensions.mjs (run via `pnpm build`, after tsc)

import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST = path.resolve(__dirname, '..', 'dist');

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith('.js')) out.push(full);
  }
  return out;
}

// Matches `from '...'`/`from "..."` or `import('...')` where the specifier is
// relative (./ or ../) and has no extension already.
const RELATIVE_IMPORT = /((?:from|import)\s*\(?\s*)(['"])(\.\.?\/[^'"]+?)(\2)/g;

let changedCount = 0;
for (const file of walk(DIST)) {
  const text = readFileSync(file, 'utf8');
  const next = text.replace(RELATIVE_IMPORT, (match, prefix, quote, specifier) => {
    if (/\.[a-zA-Z0-9]+$/.test(specifier)) return match; // already has an extension
    changedCount++;
    return `${prefix}${quote}${specifier}.js${quote}`;
  });
  if (next !== text) writeFileSync(file, next);
}

console.log(`fix-dist-extensions: patched ${changedCount} import specifier(s) in dist/.`);
