// Contracts for @leestratman/standards (design Level 4). Types only.

export type Profile = 'next-app' | 'vite-app' | 'monorepo';

/** Lattice docs shared by every project. Grows as more docs are made generic. */
export type SharedLatticeDoc = 'language-idioms';

/** Items copied from the bundled managed files and overwritten by sync. */
export type ManagedItemId =
  | 'editorconfig'
  | 'nvmrc'
  | 'husky/pre-commit'
  | 'husky/commit-msg'
  | 'lint-staged'
  | `lattice/${SharedLatticeDoc}`;

/** Items inherited from the config packages or the shared CI workflow. */
export type InheritedItemId = 'lint' | 'formatter' | 'tsconfig' | 'ci';

export type ItemId = ManagedItemId | InheritedItemId;

/** standards.json at the repo root. */
export interface StandardsManifest {
  /** Standard version the project was last synced to (semver). */
  version: string;
  profile: Profile;
  /** Monorepo only: workspace packages that wrap @leestratman/eslint-config. */
  lintWrappers?: string[];
  exceptions: StandardsException[];
}

export interface StandardsException {
  item: ItemId;
  /** Must be non-empty. */
  reason: string;
}

export interface ProfileDefinition {
  profile: Profile;
  /** null for monorepo: each wrapper picks its own preset. */
  lintPreset: 'base' | 'react' | 'next' | null;
  tsconfig: 'base.json' | 'next.json' | 'vite.json';
  managedItems: ManagedItemId[];
}

export interface ManagedFile {
  item: ManagedItemId;
  /** Repo-relative destination, e.g. ".husky/pre-commit". */
  path: string;
  /** Lattice docs, hooks, configs carry the managed header; .nvmrc cannot. */
  hasManagedHeader: boolean;
}

/**
 * Text of the managed header. It is written in the file's own comment syntax:
 * `# …` for shell and .editorconfig, `// …` for JS, `<!-- … -->` for Markdown
 * (placed after any YAML frontmatter).
 */
export type ManagedHeader =
  `Managed by @leestratman/standards v${string}. Change it in code-standards, not here.`;

export type ItemStatus = 'matches' | 'differs' | 'missing' | 'excepted';

export interface ItemResult {
  item: ItemId;
  status: ItemStatus;
  /** Monorepo: workspace package path the result applies to. */
  location?: string;
  detail?: string;
  /** Present when status is "excepted". */
  reason?: string;
}

export interface CheckReport {
  /** Version of this CLI, which is the standard version installed. */
  installedVersion: string;
  /** standards.json "version". */
  manifestVersion: string;
  needsSync: boolean;
  items: ItemResult[];
  ok: boolean;
}

export interface ManualStep {
  item: ItemId;
  location?: string;
  instruction: string;
}

export interface SyncResult {
  written: string[];
  manualSteps: ManualStep[];
  version: string;
}

export interface InitResult {
  written: string[];
  devDependenciesAdded: string[];
}

export type StandardsError =
  | { kind: 'manifest-missing' }
  | { kind: 'manifest-invalid'; message: string }
  | { kind: 'exception-without-reason'; item: ItemId }
  | { kind: 'unknown-item'; item: string }
  | { kind: 'unknown-wrapper'; package: string }
  | { kind: 'already-initialized' }
  | { kind: 'unknown-profile'; profile: string };

export type Outcome<T> = { ok: true; value: T } | { ok: false; error: StandardsError };
