#!/usr/bin/env node
// standards init --profile <next-app|vite-app|monorepo> [--json]
// standards sync  [--json]
// standards check [--json]
//
// Exit 0 ok; 1 drift or sync needed (check), manual steps remain (sync);
// 2 manifest or usage error.

import { parseArgs } from 'node:util';
import { check } from '../src/commands/check.js';
import { init } from '../src/commands/init.js';
import { sync } from '../src/commands/sync.js';

/** @import { CheckReport, InitResult, ItemResult, Outcome, StandardsError, SyncResult } from '../src/types.js' */

const USAGE = 'Usage: standards <init --profile <next-app|vite-app|monorepo> | sync | check> [--json]';

const MARKS = { matches: '✓', differs: '✗', missing: '✗', excepted: '–' };

/** @param {StandardsError} error */
function describeError(error) {
  switch (error.kind) {
    case 'manifest-missing':
      return 'No standards.json here. Run `standards init --profile <profile>` first.';
    case 'manifest-invalid':
      return `standards.json is invalid: ${error.message}`;
    case 'exception-without-reason':
      return `Exception for "${error.item}" needs a reason.`;
    case 'unknown-item':
      return `Exception names an unknown item: "${error.item}".`;
    case 'unknown-wrapper':
      return `lintWrappers names "${error.package}", which is not a workspace package.`;
    case 'already-initialized':
      return 'standards.json already exists. Use `standards sync` to update.';
    case 'unknown-profile':
      return `Unknown profile "${error.profile}". Use next-app, vite-app or monorepo.`;
  }
}

/** @param {ItemResult} r */
function formatItem(r) {
  const where = r.location ? ` (${r.location})` : '';
  const note = r.reason ? `excepted: ${r.reason}` : (r.detail ?? (r.status === 'missing' ? 'missing' : ''));
  return `${MARKS[r.status]} ${r.item}${where}${note ? ` — ${note}` : ''}`;
}

/** @param {CheckReport} report */
function printCheck(report) {
  const lines = report.items.map(formatItem);
  if (report.needsSync) {
    lines.unshift(`Standard v${report.installedVersion} is installed; project synced at v${report.manifestVersion}. Run \`standards sync\`.`);
  }
  lines.push(report.ok ? 'Matches the standard.' : 'Drift found.');
  return { text: lines.join('\n'), exitCode: report.ok ? 0 : 1 };
}

/** @param {SyncResult} result */
function printSync(result) {
  const lines = [
    ...result.written.map(path => `wrote ${path}`),
    ...result.manualSteps.map(s => `manual: ${s.item}${s.location ? ` (${s.location})` : ''} — ${s.instruction}`),
    `Synced to v${result.version}.`,
  ];
  return { text: lines.join('\n'), exitCode: result.manualSteps.length > 0 ? 1 : 0 };
}

/** @param {InitResult} result */
function printInit(result) {
  const lines = [
    ...result.written.map(path => `wrote ${path}`),
    ...(result.devDependenciesAdded.length
      ? [`added dev dependencies: ${result.devDependenciesAdded.join(', ')}`, 'Run pnpm install, then standards check.']
      : []),
  ];
  return { text: lines.join('\n'), exitCode: 0 };
}

/**
 * @template T
 * @param {Outcome<T>} outcome
 * @param {(value: T) => { text: string, exitCode: number }} print
 * @param {boolean} json
 */
function report(outcome, print, json) {
  if (!outcome.ok) {
    console.error(json ? JSON.stringify(outcome.error) : describeError(outcome.error));
    return 2;
  }
  const { text, exitCode } = print(outcome.value);
  console.log(json ? JSON.stringify(outcome.value, null, 2) : text);
  return exitCode;
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { profile: { type: 'string' }, json: { type: 'boolean', default: false } },
  });
  const root = process.cwd();
  const json = values.json ?? false;
  switch (positionals[0]) {
    case 'check':
      return report(check(root), printCheck, json);
    case 'sync':
      return report(sync(root), printSync, json);
    case 'init':
      if (!values.profile) break;
      return report(init(root, values.profile), printInit, json);
  }
  console.error(USAGE);
  return 2;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
