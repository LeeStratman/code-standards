import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import { importX } from 'eslint-plugin-import-x';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Rules every TypeScript project is held to.
 *
 * Every rule here is an error. Existing violations are absorbed with ESLint's
 * bulk suppressions (`eslint --suppress-all`), so new code complies and the
 * suppressed count only goes down. See README.md.
 *
 * @type {import("eslint").Linter.Config[]}
 */
export const base = [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: { 'import-x': importX },
    settings: {
      // Without these, import-x only follows .js files and misses TS cycles.
      'import-x/extensions': importX.flatConfigs.typescript.settings['import-x/extensions'],
      'import-x/parsers': importX.flatConfigs.typescript.settings['import-x/parsers'],
      'import-x/resolver-next': [createTypeScriptImportResolver()],
    },
    rules: {
      // Circular imports make load order matter and hide layering mistakes.
      'import-x/no-cycle': ['error', { ignoreExternal: true }],

      // A swallowed error is a bug nobody hears about. Log it or rethrow.
      'no-empty': ['error', { allowEmptyCatch: false }],

      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          args: 'all',
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'all',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-expect-error': 'allow-with-description',
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-check': false,
          minimumDescriptionLength: 10,
        },
      ],

      // Size budgets: a function past these is doing more than one thing.
      complexity: ['error', 15],
      'max-lines-per-function': [
        'error',
        { max: 80, skipBlankLines: true, skipComments: true },
      ],
      'max-lines': [
        'error',
        { max: 600, skipBlankLines: true, skipComments: true },
      ],
    },
  },
  // Plain JS files (configs, server entry points) run in Node.
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: { globals: { ...globals.node } },
  },
  // Tests, stories and generated files are long by nature.
  {
    files: [
      '**/*.{test,spec}.{ts,tsx}',
      '**/{test,tests,__tests__}/**/*.{ts,tsx}',
      '**/*.stories.{ts,tsx}',
      '**/*.generated.ts',
    ],
    rules: {
      complexity: 'off',
      'max-lines-per-function': 'off',
      'max-lines': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  // Formatting belongs to Prettier; turn off any rule that would fight it.
  eslintConfigPrettier,
];

export default base;
