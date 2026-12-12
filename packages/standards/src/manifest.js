// Reading, validating and writing standards.json.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_ITEMS, MANIFEST_FILE, PROFILES } from './standard.js';

/** @import { ItemId, Outcome, Profile, StandardsManifest } from './types.js' */

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param {string} value
 * @returns {value is Profile}
 */
export function isProfile(value) {
  return Object.hasOwn(PROFILES, value);
}

/**
 * @param {unknown} exceptions
 * @returns {import('./types.js').StandardsError | null}
 */
function validateExceptions(exceptions) {
  if (!Array.isArray(exceptions)) {
    return { kind: 'manifest-invalid', message: '"exceptions" must be an array' };
  }
  for (const entry of exceptions) {
    if (!isObject(entry) || typeof entry.item !== 'string') {
      return { kind: 'manifest-invalid', message: 'each exception needs an "item"' };
    }
    if (!ALL_ITEMS.has(entry.item)) return { kind: 'unknown-item', item: entry.item };
    if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
      return { kind: 'exception-without-reason', item: /** @type {ItemId} */ (entry.item) };
    }
  }
  return null;
}

/**
 * @param {unknown} data
 * @returns {Outcome<StandardsManifest>}
 */
export function validateManifest(data) {
  if (!isObject(data)) {
    return { ok: false, error: { kind: 'manifest-invalid', message: 'not a JSON object' } };
  }
  if (typeof data.version !== 'string' || !/^\d+\.\d+\.\d+/.test(data.version)) {
    return { ok: false, error: { kind: 'manifest-invalid', message: '"version" must be semver' } };
  }
  if (typeof data.profile !== 'string' || !isProfile(data.profile)) {
    return { ok: false, error: { kind: 'unknown-profile', profile: String(data.profile) } };
  }
  const wrappers = data.lintWrappers ?? [];
  if (!Array.isArray(wrappers) || wrappers.some(w => typeof w !== 'string')) {
    return { ok: false, error: { kind: 'manifest-invalid', message: '"lintWrappers" must be strings' } };
  }
  const exceptionError = validateExceptions(data.exceptions);
  if (exceptionError) return { ok: false, error: exceptionError };
  return { ok: true, value: /** @type {StandardsManifest} */ (/** @type {unknown} */ (data)) };
}

/**
 * @param {string} root
 * @returns {Outcome<StandardsManifest>}
 */
export function readManifest(root) {
  const path = join(root, MANIFEST_FILE);
  if (!existsSync(path)) return { ok: false, error: { kind: 'manifest-missing' } };
  try {
    return validateManifest(JSON.parse(readFileSync(path, 'utf8')));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: { kind: 'manifest-invalid', message } };
  }
}

/**
 * @param {string} root
 * @param {StandardsManifest} manifest
 */
export function writeManifest(root, manifest) {
  writeFileSync(join(root, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`);
}
