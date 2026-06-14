/* @bacons/apple-targets@4.0.7 (the latest) is broken on Expo SDK 54 two ways:
     1. It require()s `@expo/prebuild-config` as a bare specifier, expecting it hoisted to the
        top-level node_modules — but SDK 54's npm tree nests it under @expo/cli, so @bacons can't
        resolve it.
     2. It require()s `.../plugins/icons/AssetContents`, a module SDK 54 removed.
   This postinstall step fixes both: symlink the real (nested) @expo/prebuild-config to top-level so
   @bacons resolves it, and write the missing AssetContents.js (the original Contents.json writer)
   into it. Remove once @bacons/apple-targets ships an SDK-54 build. */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const modules = path.join(root, 'node_modules');

const SHIM = `"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeContentsJsonAsync = writeContentsJsonAsync;
const fs = require("fs");
const path = require("path");
async function writeContentsJsonAsync(directory, c = {}) {
  const out = { images: c.images || [], info: { version: 1, author: "expo" } };
  if (c.appearances) out.appearances = c.appearances;
  await fs.promises.mkdir(directory, { recursive: true });
  await fs.promises.writeFile(path.join(directory, "Contents.json"), JSON.stringify(out, null, 2));
}
`;

function findRealPrebuildConfig() {
  const nested = path.join(modules, 'expo', 'node_modules', '@expo', 'cli', 'node_modules', '@expo', 'prebuild-config');
  if (fs.existsSync(nested)) return nested;
  const top = path.join(modules, '@expo', 'prebuild-config');
  if (fs.existsSync(top) && !isLink(top)) return top;
  return null;
}
function isLink(p) {
  try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; }
}

try {
  const real = findRealPrebuildConfig();
  if (!real) process.exit(0); // package not installed — nothing to do

  // 1) write the missing AssetContents.js into the real package
  const iconsDir = path.join(real, 'build', 'plugins', 'icons');
  const assetFile = path.join(iconsDir, 'AssetContents.js');
  if (!fs.existsSync(assetFile)) {
    fs.mkdirSync(iconsDir, { recursive: true });
    fs.writeFileSync(assetFile, SHIM);
    console.log('[fix-apple-targets-shim] wrote AssetContents.js');
  }

  // 2) make @expo/prebuild-config resolvable from the top level (where @bacons looks)
  const top = path.join(modules, '@expo', 'prebuild-config');
  if (!fs.existsSync(top)) {
    fs.mkdirSync(path.dirname(top), { recursive: true });
    fs.symlinkSync(real, top, 'dir');
    console.log('[fix-apple-targets-shim] linked @expo/prebuild-config to top level');
  }
} catch (e) {
  console.warn('[fix-apple-targets-shim] skipped:', e.message);
}
