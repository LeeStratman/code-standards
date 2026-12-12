import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { check } from '../src/commands/check.js';
import { init } from '../src/commands/init.js';
import { sync } from '../src/commands/sync.js';
import { STANDARD_VERSION } from '../src/standard.js';

const BIN = fileURLToPath(new URL('../bin/standards.js', import.meta.url));
const OURS = ['@leestratman/eslint-config', '@leestratman/prettier-config', '@leestratman/tsconfig'];

/** @type {string[]} */
const roots = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/**
 * A temporary project made of `files` (path → content; objects become JSON).
 *
 * @param {Record<string, string | object>} files
 */
function project(files) {
  const root = mkdtempSync(join(tmpdir(), 'standards-'));
  roots.push(root);
  for (const [path, content] of Object.entries(files)) write(root, path, content);
  return root;
}

/**
 * @param {string} root
 * @param {string} path
 * @param {string | object} content
 */
function write(root, path, content) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`);
}

/**
 * Pretend `pnpm install` put our packages in `dir`'s node_modules.
 *
 * @param {string} root
 */
function install(root, dir = '.', version = STANDARD_VERSION) {
  for (const name of OURS) write(root, join(dir, 'node_modules', name, 'package.json'), { name, version });
}

/** @param {string} root */
function readManifestFile(root) {
  return JSON.parse(readFileSync(join(root, 'standards.json'), 'utf8'));
}

/** @param {string} root */
function initialised(root, profile = 'next-app') {
  const outcome = init(root, profile);
  assert.ok(outcome.ok);
  install(root);
  return outcome.value;
}

/** @param {ReturnType<typeof check>} outcome */
function report(outcome) {
  assert.ok(outcome.ok, JSON.stringify(!outcome.ok && outcome.error));
  return outcome.value;
}

/**
 * @param {ReturnType<typeof report>} value
 * @param {string} item
 */
function statusOf(value, item) {
  return value.items.filter(r => r.item === item).map(r => r.status);
}

describe('init', () => {
  it('puts a new Next.js app on the standard so check passes', () => {
    const root = project({ 'package.json': { name: 'app' } });

    const result = initialised(root);

    assert.ok(result.written.includes('.editorconfig'));
    assert.ok(result.written.includes('.github/workflows/ci.yml'));
    assert.ok(result.devDependenciesAdded.includes('@leestratman/eslint-config'));
    const value = report(check(root));
    assert.equal(value.ok, true, JSON.stringify(value.items.filter(r => r.status !== 'matches')));
  });

  it('refuses a project that already has a manifest', () => {
    const root = project({ 'package.json': { name: 'app' }, 'standards.json': {} });

    const outcome = init(root, 'next-app');

    assert.deepEqual(!outcome.ok && outcome.error, { kind: 'already-initialized' });
  });

  it('rejects an unknown profile', () => {
    const root = project({ 'package.json': { name: 'app' } });

    const outcome = init(root, 'rails');

    assert.deepEqual(!outcome.ok && outcome.error, { kind: 'unknown-profile', profile: 'rails' });
  });

  it('keeps existing Lattice config entries when registering shared docs', () => {
    const root = project({
      'package.json': { name: 'app' },
      '.lattice/config.yaml': 'version: 1\npaths:\n  knowledge_base: .lattice/standards/knowledge-base.md\n',
    });

    initialised(root);

    const config = readFileSync(join(root, '.lattice/config.yaml'), 'utf8');
    assert.match(config, /knowledge_base: \.lattice\/standards\/knowledge-base\.md/);
    assert.match(config, /language_idioms: \.lattice\/standards\/language-idioms\.md/);
  });
});

describe('check', () => {
  it('reports a missing manifest', () => {
    const root = project({ 'package.json': { name: 'app' } });

    const outcome = check(root);

    assert.deepEqual(!outcome.ok && outcome.error, { kind: 'manifest-missing' });
  });

  it('reports a managed file that was edited', () => {
    const root = project({ 'package.json': { name: 'app' } });
    initialised(root);
    write(root, '.editorconfig', 'root = true\n');

    const value = report(check(root));

    assert.deepEqual(statusOf(value, 'editorconfig'), ['differs']);
    assert.equal(value.ok, false);
  });

  it('reports a project using oxlint instead of the shared ESLint config', () => {
    const root = project({
      'package.json': { name: 'app', devDependencies: { oxlint: '^1.0.0' } },
      '.oxlintrc.json': {},
      'standards.json': { version: STANDARD_VERSION, profile: 'next-app', exceptions: [] },
    });

    const lint = report(check(root)).items.find(r => r.item === 'lint');

    assert.equal(lint?.status, 'missing');
    assert.match(lint?.detail ?? '', /uses oxlint/);
  });

  it('reports needsSync when the installed standard is newer than the manifest', () => {
    const root = project({ 'package.json': { name: 'app' } });
    initialised(root);
    write(root, 'standards.json', { ...readManifestFile(root), version: '0.0.1' });

    const value = report(check(root));

    assert.equal(value.needsSync, true);
    assert.equal(value.ok, false);
  });

  it('reports an excepted item with its reason and does not count it as drift', () => {
    const root = project({ 'package.json': { name: 'app' } });
    initialised(root);
    const reason = 'Pinned to Node 26 for the iterator helpers';
    write(root, 'standards.json', { ...readManifestFile(root), exceptions: [{ item: 'nvmrc', reason }] });
    write(root, '.nvmrc', '26\n');

    const value = report(check(root));

    assert.deepEqual(value.items.find(r => r.item === 'nvmrc'), { item: 'nvmrc', status: 'excepted', reason });
    assert.equal(value.ok, true);
  });

  it('rejects an exception without a reason', () => {
    const root = project({
      'package.json': { name: 'app' },
      'standards.json': { version: STANDARD_VERSION, profile: 'next-app', exceptions: [{ item: 'nvmrc', reason: ' ' }] },
    });

    const outcome = check(root);

    assert.deepEqual(!outcome.ok && outcome.error, { kind: 'exception-without-reason', item: 'nvmrc' });
  });

  it('rejects an exception for an unknown item', () => {
    const root = project({
      'package.json': { name: 'app' },
      'standards.json': { version: STANDARD_VERSION, profile: 'next-app', exceptions: [{ item: 'prettierrc', reason: 'x' }] },
    });

    const outcome = check(root);

    assert.deepEqual(!outcome.ok && outcome.error, { kind: 'unknown-item', item: 'prettierrc' });
  });

  it('reports a stale shared CI tag', () => {
    const root = project({ 'package.json': { name: 'app' } });
    initialised(root);
    write(root, '.github/workflows/ci.yml', 'jobs:\n  check:\n    uses: LeeStratman/code-standards/.github/workflows/check.yml@v1\n');

    const ci = report(check(root)).items.find(r => r.item === 'ci');

    assert.equal(ci?.status, 'differs');
    assert.match(ci?.detail ?? '', /@v1/);
  });
});

describe('check in a monorepo', () => {
  /** A Turborepo-shaped project whose app lints through an internal wrapper. */
  function monorepo(lintWrappers = ['@acme/eslint-config']) {
    const root = project({
      'package.json': { name: 'acme', prettier: '@leestratman/prettier-config', devDependencies: { '@leestratman/prettier-config': '^0' } },
      'pnpm-workspace.yaml': "packages:\n  - 'apps/*'\n  - 'packages/*'\n",
      'packages/eslint-config/package.json': { name: '@acme/eslint-config', dependencies: { '@leestratman/eslint-config': '^0' } },
      'packages/typescript-config/package.json': { name: '@acme/typescript-config', dependencies: { '@leestratman/tsconfig': '^0' } },
      'apps/web/package.json': { name: 'web', scripts: { lint: 'eslint .' } },
      'apps/web/eslint.config.mjs': "import { next } from '@acme/eslint-config/next';\nexport default next;\n",
      'apps/web/tsconfig.json': '{ "extends": "@acme/typescript-config/next.json" }\n',
      'standards.json': { version: STANDARD_VERSION, profile: 'monorepo', lintWrappers, exceptions: [] },
    });
    install(root);
    return root;
  }

  it('accepts packages that lint and type-check through internal wrappers', () => {
    const root = monorepo();

    const value = report(check(root));

    assert.deepEqual(statusOf(value, 'lint'), ['matches']);
    assert.deepEqual(statusOf(value, 'tsconfig'), ['matches']);
  });

  it('reports the package whose lint config bypasses the standard', () => {
    const root = monorepo();
    write(root, 'apps/web/eslint.config.mjs', "export default [];\n");

    const lint = report(check(root)).items.filter(r => r.item === 'lint');

    assert.deepEqual(lint.map(r => [r.status, r.location]), [['differs', 'apps/web']]);
  });

  it('rejects a wrapper that is not a workspace package', () => {
    const root = monorepo(['@acme/missing']);

    const outcome = check(root);

    assert.deepEqual(!outcome.ok && outcome.error, { kind: 'unknown-wrapper', package: '@acme/missing' });
  });
});

describe('sync', () => {
  it('restores edited managed files and lists inherited items as manual steps', () => {
    const root = project({
      'package.json': { name: 'app', devDependencies: { oxlint: '^1.0.0' } },
      'standards.json': { version: STANDARD_VERSION, profile: 'next-app', exceptions: [] },
      '.editorconfig': 'root = true\n',
    });

    const outcome = sync(root);

    assert.ok(outcome.ok);
    assert.ok(outcome.value.written.includes('.editorconfig'));
    assert.deepEqual(statusOf(report(check(root)), 'editorconfig'), ['matches']);
    assert.ok(outcome.value.manualSteps.some(s => s.item === 'lint'));
  });

  it('leaves excepted managed files alone', () => {
    const root = project({
      'package.json': { name: 'app' },
      'standards.json': { version: STANDARD_VERSION, profile: 'next-app', exceptions: [{ item: 'nvmrc', reason: 'Node 26' }] },
      '.nvmrc': '26\n',
    });

    sync(root);

    assert.equal(readFileSync(join(root, '.nvmrc'), 'utf8'), '26\n');
  });

  it('moves the manifest to the installed standard version', () => {
    const root = project({ 'package.json': { name: 'app' } });
    initialised(root);
    write(root, 'standards.json', { ...readManifestFile(root), version: '0.0.1' });

    sync(root);

    assert.equal(readManifestFile(root).version, STANDARD_VERSION);
    assert.equal(report(check(root)).needsSync, false);
  });
});

describe('command line', () => {
  /** @param {string} root @param {string[]} args */
  const run = (root, args) => spawnSync(process.execPath, [BIN, ...args], { cwd: root, encoding: 'utf8' });

  it('exits 2 without a manifest', () => {
    const root = project({ 'package.json': { name: 'app' } });

    assert.equal(run(root, ['check']).status, 2);
  });

  it('exits 1 on drift and 0 once synced', () => {
    const root = project({ 'package.json': { name: 'app' } });
    initialised(root);
    write(root, '.editorconfig', 'root = true\n');

    assert.equal(run(root, ['check']).status, 1);
    assert.equal(run(root, ['sync']).status, 0);
    assert.equal(run(root, ['check']).status, 0);
  });

  it('prints the report as JSON with --json', () => {
    const root = project({ 'package.json': { name: 'app' } });
    initialised(root);

    const output = JSON.parse(run(root, ['check', '--json']).stdout);

    assert.equal(output.ok, true);
  });

  it('exits 2 with usage for an unknown command', () => {
    const root = project({});

    assert.equal(run(root, ['lint']).status, 2);
  });
});
