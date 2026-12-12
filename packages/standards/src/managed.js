// The managed files bundled in this package, rendered for a profile.

import { readFileSync } from 'node:fs';
import { MANAGED_FILES, STANDARD_VERSION } from './standard.js';

/** @import { ManagedHeader, ManagedItemId, Profile } from './types.js' */

/**
 * Bundled template for an item. lint-staged differs between a single app
 * and a monorepo; everything else is the same for every profile.
 *
 * @param {ManagedItemId} item
 * @param {Profile} profile
 * @returns {string}
 */
function templateName(item, profile) {
  if (item === 'lint-staged') {
    return profile === 'monorepo' ? 'lint-staged/monorepo.mjs' : 'lint-staged/single.mjs';
  }
  if (item.startsWith('lattice/')) return `${item}.md`;
  return item;
}

/** @returns {ManagedHeader} */
export function managedHeader(version = STANDARD_VERSION) {
  return `Managed by @leestratman/standards v${version}. Change it in code-standards, not here.`;
}

/**
 * @param {string} path
 * @param {string} body
 * @param {string} header
 */
function withHeader(path, body, header) {
  if (path.endsWith('.md')) {
    const frontmatter = body.match(/^---\n[\s\S]*?\n---\n/);
    const head = frontmatter ? frontmatter[0] : '';
    return `${head}<!-- ${header} -->\n${body.slice(head.length)}`;
  }
  const comment = /\.(m?js|cjs)$/.test(path) ? '//' : '#';
  return `${comment} ${header}\n${body}`;
}

/**
 * Exact content a managed file must have at the installed standard version.
 *
 * @param {ManagedItemId} item
 * @param {Profile} profile
 * @returns {string}
 */
export function expectedContent(item, profile) {
  const file = MANAGED_FILES[item];
  const url = new URL(`../managed/${templateName(item, profile)}`, import.meta.url);
  const body = readFileSync(url, 'utf8');
  return file.hasManagedHeader ? withHeader(file.path, body, managedHeader()) : body;
}
