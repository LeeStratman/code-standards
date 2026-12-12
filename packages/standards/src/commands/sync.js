// `standards sync`: overwrite managed files, register shared Lattice docs,
// add the CI workflow when there is none, and list what must be done by hand.
// Hand-written configs are never rewritten.

import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { manualInstruction } from '../inherited.js';
import { latticeDoc, register } from '../lattice.js';
import { expectedContent } from '../managed.js';
import { readManifest, writeManifest } from '../manifest.js';
import { CI_TAG, CI_WORKFLOW, MANAGED_FILES, MANIFEST_FILE, LATTICE_CONFIG, STANDARD_VERSION } from '../standard.js';
import { evaluate, loadContext } from './check.js';

/** @import { ItemResult, ManagedItemId, ManualStep, Outcome, SharedLatticeDoc, SyncResult } from '../types.js' */
/** @import { ProjectContext } from '../inherited.js' */

const CI_FILE = '.github/workflows/ci.yml';

const CI_TEMPLATE = `name: ci

on:
  push:
    branches: [main]
  pull_request: {}

jobs:
  check:
    uses: ${CI_WORKFLOW}@${CI_TAG}
`;

/**
 * @param {string} root
 * @param {string} path
 * @param {string} content
 */
function write(root, path, content) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  if (path.startsWith('.husky/')) chmodSync(file, 0o755);
}

/**
 * @param {ProjectContext} ctx
 * @param {ItemResult[]} items
 * @returns {string[]} Paths written.
 */
function writeManaged(ctx, items) {
  const stale = items.filter(r => r.status === 'differs' || r.status === 'missing');
  const managed = stale
    .map(r => r.item)
    .filter(item => Object.hasOwn(MANAGED_FILES, item));
  const written = managed.map(item => {
    const { path } = MANAGED_FILES[/** @type {ManagedItemId} */ (item)];
    write(ctx.root, path, expectedContent(/** @type {ManagedItemId} */ (item), ctx.profile.profile));
    return path;
  });
  const docs = managed
    .map(item => latticeDoc(/** @type {ManagedItemId} */ (item)))
    .filter(doc => doc !== null);
  if (docs.length > 0 && register(ctx.root, /** @type {SharedLatticeDoc[]} */ (docs))) {
    written.push(LATTICE_CONFIG);
  }
  return written;
}

/**
 * Writes the CI file when no workflow uses the shared one and ci.yml is free.
 *
 * @param {ProjectContext} ctx
 * @param {ItemResult[]} items
 * @returns {string[]}
 */
function writeCi(ctx, items) {
  const ci = items.find(r => r.item === 'ci');
  if (ci?.status !== 'missing' || existsSync(join(ctx.root, CI_FILE))) return [];
  write(ctx.root, CI_FILE, CI_TEMPLATE);
  return [CI_FILE];
}

/**
 * @param {ProjectContext} ctx
 * @param {ItemResult[]} items
 * @param {string[]} written
 * @returns {ManualStep[]}
 */
function manualSteps(ctx, items, written) {
  return items
    .filter(r => r.status === 'differs' || r.status === 'missing')
    .filter(r => !Object.hasOwn(MANAGED_FILES, r.item))
    .filter(r => !(r.item === 'ci' && written.includes(CI_FILE)))
    .map(r => ({
      item: r.item,
      ...(r.location && { location: r.location }),
      instruction: `${manualInstruction(r, ctx.profile)}${r.detail ? ` (${r.detail})` : ''}`,
    }));
}

/**
 * Bring a loaded project into line. Shared by sync and init.
 *
 * @param {ProjectContext} ctx
 * @returns {SyncResult}
 */
export function syncProject(ctx) {
  const items = evaluate(ctx);
  const written = [...writeManaged(ctx, items), ...writeCi(ctx, items)];
  if (ctx.manifest.version !== STANDARD_VERSION) {
    writeManifest(ctx.root, { ...ctx.manifest, version: STANDARD_VERSION });
    written.push(MANIFEST_FILE);
  }
  return { written, manualSteps: manualSteps(ctx, items, written), version: STANDARD_VERSION };
}

/**
 * @param {string} root
 * @returns {Outcome<SyncResult>}
 */
export function sync(root) {
  const manifest = readManifest(root);
  if (!manifest.ok) return manifest;
  const ctx = loadContext(root, manifest.value);
  if (!ctx.ok) return ctx;
  return { ok: true, value: syncProject(ctx.value) };
}
