# code-standards

Shared ESLint config and reusable CI for TypeScript, React and Next.js projects:
the rules every project is held to, in one place.

- **`@leestratman/eslint-config`**: shared ESLint flat config (`base`, `react`, `next`).
- **`.github/workflows/check.yml`**: reusable CI that runs lint, type check,
  tests, a gitleaks scan of the full history, and `pnpm audit` of production
  dependencies.

## Use it in a project

```sh
pnpm add -D @leestratman/eslint-config eslint typescript
```

```js
// eslint.config.js
import { react } from '@leestratman/eslint-config/react' // or /base, /next

export default [...react, { ignores: ['dist/**'] }]
```

```yaml
# .github/workflows/ci.yml
on: { push: { branches: [main] }, pull_request: {} }
jobs:
  check:
    uses: LeeStratman/code-standards/.github/workflows/check.yml@v1
```

The project needs a `.nvmrc` (CI reads the Node version from it) and a
`packageManager` field in `package.json` (for pnpm).

## Adopting it in existing code

Every rule is an error. To adopt without fixing everything at once, record
the existing violations with ESLint's bulk suppressions:

```sh
pnpm exec eslint . --suppress-all      # writes eslint-suppressions.json; commit it
pnpm exec eslint . --prune-suppressions # after fixing some, shrink the file
```

New violations fail; suppressed ones don't. The suppressions file should
only get smaller.

## What's enforced, and why

| Rule | Why |
|---|---|
| `import-x/no-cycle` | Circular imports make load order matter and hide layering mistakes |
| `no-empty` (catch blocks included) | A swallowed error is a bug nobody hears about |
| `@typescript-eslint/no-explicit-any` | `any` switches the type checker off |
| `complexity` 15, `max-lines-per-function` 80, `max-lines` 600 | Size budgets; tests, stories and `*.generated.ts` are exempt |
| `react-hooks/rules-of-hooks`, `exhaustive-deps` | Hook misuse is a runtime bug, not style |
| `react/no-danger` | Raw HTML needs a disable comment that says why it's safe |

## Versioning

Semver. A new rule, or a rule made stricter, is a major version: projects
upgrade when ready and absorb new violations with `--suppress-all`.
