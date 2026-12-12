// Registering shared Lattice docs in .lattice/config.yaml. Lattice maps each
// standard to one file, so shared docs are copied in and their paths set here;
// every other entry in the config is left alone.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseDocument } from 'yaml';
import { LATTICE_CONFIG, LATTICE_PATH_KEYS, MANAGED_FILES } from './standard.js';
import { readText } from './project.js';

/** @import { ManagedItemId, SharedLatticeDoc } from './types.js' */

/**
 * @param {ManagedItemId} item
 * @returns {SharedLatticeDoc | null}
 */
export function latticeDoc(item) {
  return item.startsWith('lattice/') ? /** @type {SharedLatticeDoc} */ (item.slice('lattice/'.length)) : null;
}

/**
 * Whether .lattice/config.yaml points Lattice at the shared copy of `doc`.
 *
 * @param {string} root
 * @param {SharedLatticeDoc} doc
 */
export function isRegistered(root, doc) {
  const text = readText(join(root, LATTICE_CONFIG));
  if (text === null) return false;
  const path = parseDocument(text).getIn(['paths', LATTICE_PATH_KEYS[doc]]);
  return path === MANAGED_FILES[`lattice/${doc}`].path;
}

/**
 * Set the config path for each doc, creating the config if it doesn't exist.
 * Returns true when the file changed.
 *
 * @param {string} root
 * @param {SharedLatticeDoc[]} docs
 */
export function register(root, docs) {
  const file = join(root, LATTICE_CONFIG);
  const before = readText(file);
  const document = parseDocument(before ?? 'version: 1\nlanguage: typescript\n');
  for (const doc of docs) {
    document.setIn(['paths', LATTICE_PATH_KEYS[doc]], MANAGED_FILES[`lattice/${doc}`].path);
  }
  const after = String(document);
  if (after === before) return false;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, after);
  return true;
}
