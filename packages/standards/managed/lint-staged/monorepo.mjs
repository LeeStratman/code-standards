import path from 'path';
import { existsSync } from 'fs';

const ROOT = process.cwd();
const ESLINT_CONFIGS = ['eslint.config.mjs', 'eslint.config.js'];

/**
 * Walk from `file` toward the repo root and return the first ancestor
 * directory that has its own ESLint config. Falls back to ROOT.
 */
function findPackageDir(file) {
  let dir = path.dirname(file);
  while (dir.startsWith(ROOT) && dir !== ROOT) {
    if (ESLINT_CONFIGS.some(name => existsSync(path.join(dir, name)))) {
      return dir;
    }
    dir = path.dirname(dir);
  }
  return ROOT;
}

function groupByPackage(files) {
  const map = new Map();
  for (const file of files) {
    const pkg = findPackageDir(file);
    if (!map.has(pkg)) map.set(pkg, []);
    map.get(pkg).push(file);
  }
  return map;
}

export default {
  // Run ESLint from each package's own directory so that package's config is
  // used. Prettier runs from the root: it doesn't rely on CWD for config.
  '**/*.{ts,tsx,js,jsx,mjs,cjs}': files => {
    const eslintCommands = [...groupByPackage(files).entries()].map(
      ([pkgDir, pkgFiles]) => {
        const quoted = pkgFiles.map(f => `"${f}"`).join(' ');
        return `sh -c 'cd "${pkgDir}" && eslint --fix ${quoted}'`;
      }
    );
    const quoted = files.map(f => `"${f}"`).join(' ');
    return [...eslintCommands, `prettier --write ${quoted}`];
  },

  '**/*.{json,md,mdx,css,scss,yaml,yml}': ['prettier --write'],
};
