/**
 * Central location for NeuroPanther Chat config files.
 *
 * Config lives in ~/.config/glowingcat/<name> (owner-only permissions).
 * Legacy files at ~/.<name> are moved there once, on first use.
 */

const fs = require("fs");
const path = require("path");
const os = require("os");

const IS_WIN = process.platform === "win32";

function configRoot() {
  return path.join(os.homedir(), ".config", "glowingcat");
}

function chmodBestEffort(p, mode) {
  if (IS_WIN) return;
  try { fs.chmodSync(p, mode); } catch { /* best-effort */ }
}

/** Create a directory (and parents) with owner-only permissions. */
function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodBestEffort(dir, 0o700);
}

/** Write a file with owner-only permissions (0600). */
function writeFileSecure(file, data, encoding) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, data, encoding ? { encoding, mode: 0o600 } : { mode: 0o600 });
  chmodBestEffort(file, 0o600);
}

function chmodFilesIn(dir) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.isFile()) chmodBestEffort(path.join(dir, e.name), 0o600);
  }
}

function copyDirRecursive(src, dest) {
  ensureDir(dest);
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dest, e.name);
    if (e.isDirectory()) copyDirRecursive(s, d);
    else if (e.isFile()) fs.copyFileSync(s, d);
  }
}

function moveLegacy(legacy, target) {
  ensureDir(path.dirname(target));
  try {
    fs.renameSync(legacy, target);
    return;
  } catch {
    // fall through to copy
  }
  if (fs.statSync(legacy).isDirectory()) {
    copyDirRecursive(legacy, target);
    fs.rmSync(legacy, { recursive: true, force: true });
  } else {
    fs.copyFileSync(legacy, target);
    fs.unlinkSync(legacy);
  }
}

/**
 * Resolve ~/.config/glowingcat/<name>, migrating ~/.<name> if the new path
 * does not exist yet. Pass isDir for directories. Never throws.
 */
function resolve(name, isDir) {
  const target = path.join(configRoot(), name);
  try {
    ensureDir(configRoot());
    const legacy = path.join(os.homedir(), "." + name);
    if (!fs.existsSync(target) && fs.existsSync(legacy)) {
      moveLegacy(legacy, target);
    }
    if (isDir) {
      if (fs.existsSync(target)) {
        chmodBestEffort(target, 0o700);
        chmodFilesIn(target);
      }
    } else {
      chmodBestEffort(target, 0o600);
    }
  } catch {
    // best-effort — fall back to the new path anyway
  }
  return target;
}

const filePath = (name) => resolve(name, false);
const dirPath = (name) => resolve(name, true);

module.exports = { configRoot, filePath, dirPath, ensureDir, writeFileSecure };
