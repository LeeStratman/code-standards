// Checks for items a project inherits rather than copies: lint, formatter,
// tsconfig (from the config packages) and ci (from the shared workflow).
//
// They confirm a project inherits from the standard at the standard version.
// Rules a project overrides after inheriting are not tracked (design decision).

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  CI_TAG,
  CI_WORKFLOW,
  ESLINT_CONFIG,
  PRETTIER_CONFIG,
  STANDARD_VERSION,
  TSCONFIG,
} from './standard.js';
import { dependsOn, findFile, installedVersion, readText } from './project.js';

/** @import { InheritedItemId, ItemResult, StandardsManifest, ProfileDefinition } from './types.js' */
/** @import { PackageJson, WorkspacePackage } from './project.js' */

/**
 * @typedef {object} ProjectContext
 * @property {string} root
 * @property {StandardsManifest} manifest
 * @property {ProfileDefinition} profile
 * @property {PackageJson} rootPkg
 * @property {WorkspacePackage[]} workspace  Empty unless the profile is monorepo.
 */

export const ESLINT_FILES = ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts', 'eslint.config.mts'];
export const PRETTIER_FILES = ['.prettierrc', '.prettierrc.json', '.prettierrc.yaml', '.prettierrc.yml', '.prettierrc.js', '.prettierrc.mjs', 'prettier.config.js', 'prettier.config.mjs'];

/**
 * @param {InheritedItemId} item
 * @param {string[]} issues
 * @param {{ missing?: boolean, location?: string }} [options]
 * @returns {ItemResult}
 */
function result(item, issues, { missing = false, location } = {}) {
  if (issues.length === 0) return { item, status: 'matches', ...(location && { location }) };
  return {
    item,
    status: missing ? 'missing' : 'differs',
    ...(location && { location }),
    detail: issues.join('; '),
  };
}

/**
 * Issues with `name` as a dependency of the package in `dir`.
 *
 * @param {string} dir
 * @param {PackageJson | null} pkg
 * @param {string} name
 * @param {string} root
 * @returns {string[]}
 */
function dependencyIssues(dir, pkg, name, root) {
  if (!dependsOn(pkg, name)) return [`${name} is not a dependency`];
  const version = installedVersion(dir, name, root);
  if (version === null) return [`${name} is not installed (run pnpm install)`];
  if (version !== STANDARD_VERSION) return [`${name} installed ${version}; standard is ${STANDARD_VERSION}`];
  return [];
}

/**
 * Issues with a config file that must mention one of `sources`.
 *
 * @param {{ name: string, text: string } | null} config
 * @param {string} kind
 * @param {string[]} sources
 * @returns {string[]}
 */
function configIssues(config, kind, sources) {
  if (!config) return [`no ${kind} config`];
  if (sources.some(source => config.text.includes(source))) return [];
  return [`${config.name} does not use ${sources.join(' or ')}`];
}

/** @param {ProjectContext} ctx */
function oxlintIssues({ root, rootPkg }) {
  const usesOxlint = dependsOn(rootPkg, 'oxlint') || existsSync(join(root, '.oxlintrc.json'));
  return usesOxlint ? ['uses oxlint; the standard is ESLint'] : [];
}

/**
 * @param {ProjectContext} ctx
 * @returns {ItemResult[]}
 */
function checkLintSingle(ctx) {
  const { root, rootPkg } = ctx;
  const config = findFile(root, ESLINT_FILES);
  const hasDependency = dependsOn(rootPkg, ESLINT_CONFIG);
  const issues = [
    ...dependencyIssues(root, rootPkg, ESLINT_CONFIG, root),
    ...configIssues(config, 'ESLint', [ESLINT_CONFIG]),
    ...oxlintIssues(ctx),
  ];
  return [result('lint', issues, { missing: !config && !hasDependency })];
}

/**
 * @param {ProjectContext} ctx
 * @returns {ItemResult[]}
 */
function checkLintMonorepo(ctx) {
  const { root, manifest, workspace } = ctx;
  const wrapperNames = manifest.lintWrappers ?? [];
  const wrappers = workspace.filter(p => wrapperNames.includes(p.name));
  const sources = [ESLINT_CONFIG, ...wrapperNames];

  const wrapperResults = wrappers.map(w =>
    result('lint', dependencyIssues(w.dir, w.pkg, ESLINT_CONFIG, root), { location: w.location })
  );
  const packageResults = workspace
    .filter(p => p.pkg.scripts?.lint && !wrapperNames.includes(p.name))
    .map(p =>
      result('lint', configIssues(findFile(p.dir, ESLINT_FILES), 'ESLint', sources), {
        location: p.location,
      })
    );
  const results = [...wrapperResults, ...packageResults];
  if (results.length === 0) {
    return [result('lint', [`no workspace package lints with ${ESLINT_CONFIG}`], { missing: true })];
  }
  const failures = results.filter(r => r.status !== 'matches');
  return failures.length > 0 ? failures : [result('lint', [])];
}

/**
 * @param {ProjectContext} ctx
 * @returns {ItemResult[]}
 */
function checkFormatter({ root, rootPkg }) {
  const inline = typeof rootPkg.prettier === 'string'
    ? { name: 'package.json "prettier"', text: rootPkg.prettier }
    : null;
  const config = inline ?? findFile(root, PRETTIER_FILES);
  const issues = [
    ...dependencyIssues(root, rootPkg, PRETTIER_CONFIG, root),
    ...configIssues(config, 'Prettier', [PRETTIER_CONFIG]),
  ];
  return [result('formatter', issues, { missing: !config && !dependsOn(rootPkg, PRETTIER_CONFIG) })];
}

/**
 * @param {ProjectContext} ctx
 * @returns {ItemResult[]}
 */
function checkTsconfigSingle({ root, rootPkg, profile }) {
  const expected = `${TSCONFIG}/${profile.tsconfig}`;
  const config = findFile(root, ['tsconfig.json']);
  const issues = [
    ...dependencyIssues(root, rootPkg, TSCONFIG, root),
    ...configIssues(config, 'TypeScript', [expected]),
  ];
  return [result('tsconfig', issues, { missing: !config })];
}

/**
 * In a monorepo a package's tsconfig may extend @leestratman/tsconfig directly
 * or through a workspace package that depends on it (e.g. an internal
 * typescript-config package).
 *
 * @param {ProjectContext} ctx
 * @returns {ItemResult[]}
 */
function checkTsconfigMonorepo({ root, workspace }) {
  const providers = workspace.filter(p => dependsOn(p.pkg, TSCONFIG));
  const sources = [TSCONFIG, ...providers.map(p => p.name)];
  const providerResults = providers.map(p =>
    result('tsconfig', dependencyIssues(p.dir, p.pkg, TSCONFIG, root), { location: p.location })
  );
  const packageResults = workspace
    .filter(p => !providers.includes(p) && existsSync(join(p.dir, 'tsconfig.json')))
    .map(p =>
      result('tsconfig', configIssues(findFile(p.dir, ['tsconfig.json']), 'TypeScript', sources), {
        location: p.location,
      })
    );
  const failures = [...providerResults, ...packageResults].filter(r => r.status !== 'matches');
  return failures.length > 0 ? failures : [result('tsconfig', [])];
}

/**
 * @param {ProjectContext} ctx
 * @returns {ItemResult[]}
 */
function checkCi({ root }) {
  const dir = join(root, '.github', 'workflows');
  const files = existsSync(dir) ? readdirSync(dir).filter(f => /\.ya?ml$/.test(f)) : [];
  const refs = files
    .map(f => readText(join(dir, f)) ?? '')
    .flatMap(text => [...text.matchAll(new RegExp(`${CI_WORKFLOW}@([\\w.-]+)`, 'g'))])
    .map(match => match[1]);
  if (refs.length === 0) {
    return [result('ci', [`no workflow uses ${CI_WORKFLOW}`], { missing: true })];
  }
  const stale = refs.filter(ref => ref !== CI_TAG);
  return [result('ci', stale.map(ref => `uses @${ref}; standard is @${CI_TAG}`))];
}

/**
 * @param {ProjectContext} ctx
 * @returns {ItemResult[]}
 */
export function checkInherited(ctx) {
  const monorepo = ctx.profile.profile === 'monorepo';
  return [
    ...(monorepo ? checkLintMonorepo(ctx) : checkLintSingle(ctx)),
    ...checkFormatter(ctx),
    ...(monorepo ? checkTsconfigMonorepo(ctx) : checkTsconfigSingle(ctx)),
    ...checkCi(ctx),
  ];
}

/**
 * What to do by hand for an inherited item that doesn't match.
 *
 * @param {ItemResult} itemResult
 * @param {ProfileDefinition} profile
 * @returns {string}
 */
export function manualInstruction({ item }, profile) {
  const version = `^${STANDARD_VERSION}`;
  switch (item) {
    case 'lint':
      return profile.lintPreset
        ? `Add ${ESLINT_CONFIG}@${version} and an eslint.config.js that spreads its "${profile.lintPreset}" preset; remove any other linter.`
        : `Make each package's ESLint config build on ${ESLINT_CONFIG}@${version}, directly or through a wrapper listed in standards.json "lintWrappers".`;
    case 'formatter':
      return `Add ${PRETTIER_CONFIG}@${version}, set "prettier": "${PRETTIER_CONFIG}" in package.json and delete other Prettier config files.`;
    case 'tsconfig':
      return `Add ${TSCONFIG}@${version} and extend "${TSCONFIG}/${profile.tsconfig}" from tsconfig.json.`;
    default:
      return `Call ${CI_WORKFLOW}@${CI_TAG} from the project's CI workflow.`;
  }
}
