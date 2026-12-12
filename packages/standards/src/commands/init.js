// `standards init`: put a project on the standard. Writes the manifest, adds
// the packages and tooling, writes config files that only point at the shared
// packages (when the project has none), then syncs the managed files and CI.

import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLINT_FILES, PRETTIER_FILES } from '../inherited.js';
import { isProfile, writeManifest } from '../manifest.js';
import { findFile, readPackageJson } from '../project.js';
import {
  CLI_PACKAGE,
  ESLINT_CONFIG,
  MANIFEST_FILE,
  PRETTIER_CONFIG,
  PROFILES,
  STANDARD_VERSION,
  TOOLING,
  TSCONFIG,
} from '../standard.js';
import { loadContext } from './check.js';
import { syncProject } from './sync.js';

/** @import { InitResult, Outcome, ProfileDefinition, StandardsManifest } from '../types.js' */
/** @import { PackageJson } from '../project.js' */

const TSCONFIG_INCLUDE = {
  'next.json': ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
  'vite.json': ['src'],
  'base.json': ['src'],
};

/**
 * Adds packages and scripts the standard relies on, never replacing entries.
 *
 * @param {string} root
 * @param {PackageJson} pkg
 * @param {ProfileDefinition} profile
 * @returns {string[]} Dev dependencies added.
 */
function addDependencies(root, pkg, profile) {
  const ours = `^${STANDARD_VERSION}`;
  // A monorepo adds the lint and TypeScript configs to its workspace
  // packages, not the root.
  const single = profile.profile !== 'monorepo';
  /** @type {Record<string, string>} */
  const wanted = {
    [CLI_PACKAGE]: ours,
    ...(single && { [ESLINT_CONFIG]: ours, [TSCONFIG]: ours }),
    [PRETTIER_CONFIG]: ours,
    ...TOOLING,
  };
  const dev = (pkg.devDependencies ??= {});
  const added = Object.entries(wanted).filter(([name]) => !pkg.dependencies?.[name] && !dev[name]);
  for (const [name, range] of added) dev[name] = range;

  const scripts = (pkg.scripts ??= {});
  scripts.prepare ??= 'husky';
  if (profile.lintPreset) scripts.lint ??= 'eslint .';
  if (pkg.prettier === undefined && !findFile(root, PRETTIER_FILES)) pkg.prettier = PRETTIER_CONFIG;
  return added.map(([name]) => name);
}

/**
 * Config files that only point at the shared packages, for a single app that
 * has none. A monorepo's per-package configs are left to the project.
 *
 * @param {string} root
 * @param {ProfileDefinition} profile
 * @returns {string[]} Paths written.
 */
function writeConfigStubs(root, profile) {
  if (!profile.lintPreset) return [];
  const written = [];
  if (!findFile(root, ESLINT_FILES)) {
    const preset = profile.lintPreset;
    writeFileSync(
      join(root, 'eslint.config.js'),
      `import { ${preset} } from '${ESLINT_CONFIG}/${preset}';\n\nexport default [...${preset}];\n`
    );
    written.push('eslint.config.js');
  }
  if (!existsSync(join(root, 'tsconfig.json'))) {
    const tsconfig = {
      extends: `${TSCONFIG}/${profile.tsconfig}`,
      include: TSCONFIG_INCLUDE[profile.tsconfig],
      exclude: ['node_modules'],
    };
    writeFileSync(join(root, 'tsconfig.json'), `${JSON.stringify(tsconfig, null, 2)}\n`);
    written.push('tsconfig.json');
  }
  return written;
}

/**
 * @param {string} root
 * @param {string} profileName
 * @returns {Outcome<InitResult>}
 */
export function init(root, profileName) {
  if (existsSync(join(root, MANIFEST_FILE))) {
    return { ok: false, error: { kind: 'already-initialized' } };
  }
  if (!isProfile(profileName)) {
    return { ok: false, error: { kind: 'unknown-profile', profile: profileName } };
  }
  const pkg = readPackageJson(root);
  if (!pkg) throw new Error(`No package.json in ${root}; create the project first.`);

  const profile = PROFILES[profileName];
  /** @type {StandardsManifest} */
  const manifest = {
    version: STANDARD_VERSION,
    profile: profileName,
    ...(profileName === 'monorepo' && { lintWrappers: [] }),
    exceptions: [],
  };
  writeManifest(root, manifest);
  const devDependenciesAdded = addDependencies(root, pkg, profile);
  writeFileSync(join(root, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
  const stubs = writeConfigStubs(root, profile);

  const ctx = loadContext(root, manifest);
  if (!ctx.ok) return ctx;
  const synced = syncProject(ctx.value);
  return {
    ok: true,
    value: {
      written: [MANIFEST_FILE, 'package.json', ...stubs, ...synced.written],
      devDependenciesAdded,
    },
  };
}
