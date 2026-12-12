# code-standards

One versioned standard for TypeScript, React and Next.js projects: the rules
every project is held to, how they reach each project, and a check that tells
you when a project has drifted.

| Piece | What it owns |
|---|---|
| **`@leestratman/eslint-config`** | Lint rules (`base`, `react`, `next` presets) |
| **`@leestratman/prettier-config`** | Formatting |
| **`@leestratman/tsconfig`** | Strict compiler settings (`base.json`, `next.json`, `vite.json`) |
| **`@leestratman/standards`** | The `standards` CLI, carrying the files that can't be inherited: `.editorconfig`, `.nvmrc`, husky hooks, lint-staged config and shared Lattice docs |
| **`.github/workflows/check.yml`** | Reusable CI: drift check, lint, type check, tests, a gitleaks scan of the full history and `pnpm audit` of production dependencies |

Every `@leestratman/*` package is released at one version. That number is the
**standard version**, and each project records the one it is on in
`standards.json`.

## Put a project on the standard

```sh
pnpm dlx @leestratman/standards init --profile next-app   # or vite-app, monorepo
pnpm install
pnpm exec standards check
```

`init` writes `standards.json`, adds the packages and tooling, writes config
files that only point at the shared packages (when the project has none),
copies the managed files and adds a CI workflow that calls `check.yml`.

The project needs a `packageManager` field in `package.json` (for pnpm); CI
reads the Node version from the managed `.nvmrc`.

### Bringing an existing project into line

```sh
pnpm add -D @leestratman/standards
pnpm exec standards init --profile <profile>   # or write standards.json by hand
pnpm exec standards check                      # what differs, item by item
pnpm exec standards sync                       # fix what can be fixed
```

`sync` overwrites managed files that differ, registers shared Lattice docs in
`.lattice/config.yaml` and moves `standards.json` to the installed version. It
never rewrites a hand-written lint, Prettier or TypeScript config: those come
back as manual steps. Review the diff before committing; git is the undo.

**Add exceptions before the first sync** for any managed file the project
deliberately owns, such as a project-specific Lattice doc, or sync will
overwrite it.

Every lint rule is an error. To adopt without fixing everything at once,
record the existing violations with ESLint's bulk suppressions:

```sh
pnpm exec eslint . --suppress-all      # writes eslint-suppressions.json; commit it
pnpm exec eslint . --prune-suppressions # after fixing some, shrink the file
```

New violations fail; suppressed ones don't. The suppressions file should only
get smaller.

## standards.json

```json
{
  "version": "0.2.0",
  "profile": "monorepo",
  "lintWrappers": ["@footystack/eslint-config"],
  "exceptions": [
    { "item": "nvmrc", "reason": "Needs Node 26 for the iterator helpers" }
  ]
}
```

- **profile**: `next-app`, `vite-app` or `monorepo`.
- **lintWrappers** (monorepo only): internal packages that build on
  `@leestratman/eslint-config` and add the project's own rules. Workspace
  packages may lint through them. A package's tsconfig may likewise extend
  any workspace package that depends on `@leestratman/tsconfig`.
- **exceptions**: items the project departs from on purpose. Every exception
  needs a reason; check reports it as excepted rather than as drift. Items:
  `editorconfig`, `nvmrc`, `husky/pre-commit`, `husky/commit-msg`,
  `lint-staged`, `lattice/language-idioms`, `lint`, `formatter`, `tsconfig`,
  `ci`.

Check confirms a project inherits from the shared configs at the standard
version. Rules a project overrides after inheriting are not tracked: they show
in code review, not in the drift report.

## Commands

```
standards init --profile <next-app|vite-app|monorepo> [--json]
standards sync  [--json]
standards check [--json]
```

| Exit | Meaning |
|---|---|
| 0 | Matches the standard |
| 1 | Drift found or sync needed (`check`); manual steps remain (`sync`) |
| 2 | Missing or invalid `standards.json`, or a usage error |

## CI

```yaml
# .github/workflows/ci.yml
on: { push: { branches: [main] }, pull_request: {} }
jobs:
  check:
    uses: LeeStratman/code-standards/.github/workflows/check.yml@v2
```

`@v2` runs `pnpm exec standards check` before lint, using the CLI version the
project has installed. A project not yet on a manifest stays on `@v1` or
passes `standards-check-command: ''`.

## Rolling out a change

1. Change the standard here and add a changeset (`pnpm changeset`).
2. Release: `pnpm version-packages`, then `pnpm release`. All packages move to
   the same new version.
3. Renovate opens one PR per project bumping the `@leestratman/*` packages.
   Group them in the project's `renovate.json`:
   `{ "groupName": "code-standards", "matchPackageNames": ["@leestratman/*"] }`.
4. In that PR CI fails with "sync needed". Run `pnpm exec standards sync` (and
   `eslint . --suppress-all` after a lint major), commit, and CI passes.

## What's enforced, and why

| Rule | Why |
|---|---|
| `import-x/no-cycle` | Circular imports make load order matter and hide layering mistakes |
| `no-empty` (catch blocks included) | A swallowed error is a bug nobody hears about |
| `@typescript-eslint/no-explicit-any` | `any` switches the type checker off |
| `complexity` 15, `max-lines-per-function` 80, `max-lines` 600 | Size budgets; tests, stories and `*.generated.ts` are exempt |
| `react-hooks/rules-of-hooks`, `exhaustive-deps` | Hook misuse is a runtime bug, not style |
| `react/no-danger` | Raw HTML needs a disable comment that says why it's safe |
| `strict`, `noUncheckedIndexedAccess` (tsconfig) | Index access can return `undefined`; the type should say so |

## Versioning

Semver, one version for every package. A new lint rule, or a rule made
stricter, is a major version: projects upgrade when ready and absorb new
violations with `--suppress-all`. A change to `check.yml` that can fail a
passing project moves it to a new major tag.
