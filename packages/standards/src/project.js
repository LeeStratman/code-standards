// Read-only views of a project on disk.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { parse } from 'yaml';

/**
 * @typedef {object} PackageJson
 * @property {string} [name]
 * @property {string | object} [prettier]
 * @property {Record<string, string>} [scripts]
 * @property {Record<string, string>} [dependencies]
 * @property {Record<string, string>} [devDependencies]
 */

/**
 * @typedef {object} WorkspacePackage
 * @property {string} name
 * @property {string} dir       Absolute path.
 * @property {string} location  Path relative to the repo root.
 * @property {PackageJson} pkg
 */

/**
 * @param {string} path
 * @returns {string | null}
 */
export function readText(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
}

/**
 * @param {string} dir
 * @returns {PackageJson | null}
 */
export function readPackageJson(dir) {
  const text = readText(join(dir, 'package.json'));
  return text === null ? null : JSON.parse(text);
}

/**
 * @param {PackageJson | null} pkg
 * @param {string} name
 */
export function dependsOn(pkg, name) {
  return Boolean(pkg?.dependencies?.[name] ?? pkg?.devDependencies?.[name]);
}

/**
 * Version of `name` that Node would resolve from `dir`, walking up to `root`.
 *
 * @param {string} dir
 * @param {string} name
 * @param {string} root
 * @returns {string | null}
 */
export function installedVersion(dir, name, root) {
  let current = dir;
  for (;;) {
    const pkg = readPackageJson(join(current, 'node_modules', name));
    if (pkg) return /** @type {{ version?: string }} */ (pkg).version ?? null;
    if (current === root || dirname(current) === current) return null;
    current = dirname(current);
  }
}

/**
 * First of `names` that exists in `dir`, with its text.
 *
 * @param {string} dir
 * @param {string[]} names
 * @returns {{ name: string, text: string } | null}
 */
export function findFile(dir, names) {
  for (const name of names) {
    const text = readText(join(dir, name));
    if (text !== null) return { name, text };
  }
  return null;
}

/**
 * Directories matching a pnpm workspace pattern. Supports literal segments and
 * `*` (one directory level), which is what the projects use.
 *
 * @param {string} root
 * @param {string} pattern
 * @returns {string[]}
 */
function expandPattern(root, pattern) {
  let dirs = [root];
  for (const segment of pattern.replace(/\/$/, '').split('/')) {
    dirs = dirs.flatMap(dir => {
      if (segment !== '*') return [join(dir, segment)];
      if (!existsSync(dir)) return [];
      return readdirSync(dir)
        .filter(entry => !entry.startsWith('.'))
        .map(entry => join(dir, entry));
    });
  }
  return dirs.filter(dir => existsSync(dir) && statSync(dir).isDirectory());
}

/**
 * Packages listed by pnpm-workspace.yaml.
 *
 * @param {string} root
 * @returns {WorkspacePackage[]}
 */
export function workspacePackages(root) {
  const text = readText(join(root, 'pnpm-workspace.yaml'));
  const patterns = /** @type {string[]} */ (parse(text ?? '')?.packages ?? []);
  return patterns
    .filter(pattern => !pattern.startsWith('!'))
    .flatMap(pattern => expandPattern(root, pattern))
    .flatMap(dir => {
      const pkg = readPackageJson(dir);
      if (!pkg?.name) return [];
      return [{ name: pkg.name, dir, location: relative(root, dir), pkg }];
    });
}
