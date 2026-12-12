// `standards check`: compare a project with the installed standard.

import { join } from 'node:path';
import { checkInherited } from '../inherited.js';
import { isRegistered, latticeDoc } from '../lattice.js';
import { expectedContent } from '../managed.js';
import { readManifest } from '../manifest.js';
import { readPackageJson, readText, workspacePackages } from '../project.js';
import { MANAGED_FILES, PROFILES, STANDARD_VERSION } from '../standard.js';

/** @import { CheckReport, ItemResult, ManagedItemId, Outcome, StandardsManifest } from '../types.js' */
/** @import { ProjectContext } from '../inherited.js' */

/**
 * @param {string} root
 * @param {StandardsManifest} manifest
 * @returns {Outcome<ProjectContext>}
 */
export function loadContext(root, manifest) {
  const profile = PROFILES[manifest.profile];
  const workspace = profile.profile === 'monorepo' ? workspacePackages(root) : [];
  const names = new Set(workspace.map(p => p.name));
  const unknown = (manifest.lintWrappers ?? []).find(name => !names.has(name));
  if (unknown) return { ok: false, error: { kind: 'unknown-wrapper', package: unknown } };
  const rootPkg = readPackageJson(root) ?? {};
  return { ok: true, value: { root, manifest, profile, rootPkg, workspace } };
}

/**
 * @param {ProjectContext} ctx
 * @param {ManagedItemId} item
 * @returns {ItemResult}
 */
function checkManagedItem({ root, profile }, item) {
  const actual = readText(join(root, MANAGED_FILES[item].path));
  if (actual === null) return { item, status: 'missing' };
  if (actual !== expectedContent(item, profile.profile)) {
    return { item, status: 'differs', detail: `${MANAGED_FILES[item].path} differs from the standard` };
  }
  const doc = latticeDoc(item);
  if (doc && !isRegistered(root, doc)) {
    return { item, status: 'differs', detail: `not registered in .lattice/config.yaml` };
  }
  return { item, status: 'matches' };
}

/**
 * Every item's result, with excepted items reported once as "excepted".
 *
 * @param {ProjectContext} ctx
 * @returns {ItemResult[]}
 */
export function evaluate(ctx) {
  const excepted = new Map(ctx.manifest.exceptions.map(e => [e.item, e.reason]));
  const managed = ctx.profile.managedItems
    .filter(item => !excepted.has(item))
    .map(item => checkManagedItem(ctx, item));
  const inherited = checkInherited(ctx).filter(r => !excepted.has(r.item));
  /** @type {ItemResult[]} */
  const exceptedResults = [...excepted].map(([item, reason]) => ({ item, status: 'excepted', reason }));
  return [...managed, ...inherited, ...exceptedResults];
}

/**
 * @param {string} root
 * @returns {Outcome<CheckReport>}
 */
export function check(root) {
  const manifest = readManifest(root);
  if (!manifest.ok) return manifest;
  const ctx = loadContext(root, manifest.value);
  if (!ctx.ok) return ctx;

  const items = evaluate(ctx.value);
  const needsSync = manifest.value.version !== STANDARD_VERSION;
  const drift = items.some(r => r.status === 'differs' || r.status === 'missing');
  return {
    ok: true,
    value: {
      installedVersion: STANDARD_VERSION,
      manifestVersion: manifest.value.version,
      needsSync,
      items,
      ok: !needsSync && !drift,
    },
  };
}
