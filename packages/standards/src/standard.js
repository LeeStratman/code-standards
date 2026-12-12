// What the standard is, as data: profiles, managed files, packages, CI ref.

import { readFileSync } from 'node:fs';

/** @import { ManagedFile, ManagedItemId, Profile, ProfileDefinition, SharedLatticeDoc } from './types.js' */

const ownPackage = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
);

/** The standard version: every @leestratman package is released at it. */
export const STANDARD_VERSION = /** @type {string} */ (ownPackage.version);

export const CLI_PACKAGE = '@leestratman/standards';
export const ESLINT_CONFIG = '@leestratman/eslint-config';
export const PRETTIER_CONFIG = '@leestratman/prettier-config';
export const TSCONFIG = '@leestratman/tsconfig';

export const CI_WORKFLOW = 'LeeStratman/code-standards/.github/workflows/check.yml';
export const CI_TAG = 'v2';

export const MANIFEST_FILE = 'standards.json';
export const LATTICE_CONFIG = '.lattice/config.yaml';

/** @type {SharedLatticeDoc[]} */
export const SHARED_LATTICE_DOCS = ['language-idioms'];

/** Key in .lattice/config.yaml `paths` for each shared doc. */
export const LATTICE_PATH_KEYS = /** @type {Record<SharedLatticeDoc, string>} */ ({
  'language-idioms': 'language_idioms',
});

/** Tools the managed files and inherited configs rely on; added by init when absent. */
export const TOOLING = {
  eslint: '^9.39.0',
  prettier: '^3.8.0',
  typescript: '^5.9.0',
  husky: '^9.1.0',
  'lint-staged': '^16.0.0',
};

/** @type {ManagedItemId[]} */
const COMMON_ITEMS = [
  'editorconfig',
  'nvmrc',
  'husky/pre-commit',
  'husky/commit-msg',
  'lint-staged',
  ...SHARED_LATTICE_DOCS.map(doc => /** @type {ManagedItemId} */ (`lattice/${doc}`)),
];

/** @type {Record<Profile, ProfileDefinition>} */
export const PROFILES = {
  'next-app': {
    profile: 'next-app',
    lintPreset: 'next',
    tsconfig: 'next.json',
    managedItems: COMMON_ITEMS,
  },
  'vite-app': {
    profile: 'vite-app',
    lintPreset: 'react',
    tsconfig: 'vite.json',
    managedItems: COMMON_ITEMS,
  },
  monorepo: {
    profile: 'monorepo',
    lintPreset: null,
    tsconfig: 'base.json',
    managedItems: COMMON_ITEMS,
  },
};

/** @type {Record<ManagedItemId, ManagedFile>} */
export const MANAGED_FILES = {
  editorconfig: { item: 'editorconfig', path: '.editorconfig', hasManagedHeader: true },
  nvmrc: { item: 'nvmrc', path: '.nvmrc', hasManagedHeader: false },
  'husky/pre-commit': { item: 'husky/pre-commit', path: '.husky/pre-commit', hasManagedHeader: true },
  'husky/commit-msg': { item: 'husky/commit-msg', path: '.husky/commit-msg', hasManagedHeader: true },
  'lint-staged': { item: 'lint-staged', path: 'lint-staged.config.mjs', hasManagedHeader: true },
  'lattice/language-idioms': {
    item: 'lattice/language-idioms',
    path: '.lattice/standards/language-idioms.md',
    hasManagedHeader: true,
  },
};

export const INHERITED_ITEMS = /** @type {const} */ (['lint', 'formatter', 'tsconfig', 'ci']);

/** Every valid item id, for validating manifest exceptions. */
export const ALL_ITEMS = new Set([...Object.keys(MANAGED_FILES), ...INHERITED_ITEMS]);
