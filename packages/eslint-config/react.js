import pluginReact from 'eslint-plugin-react';
import pluginReactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import { base } from './base.js';

/**
 * base plus React. Only the two classic hook rules are on: eslint-plugin-react-hooks
 * 7's React Compiler rules are worth trying per project, not forcing on all.
 *
 * @type {import("eslint").Linter.Config[]}
 */
export const react = [
  ...base,
  {
    ...pluginReact.configs.flat.recommended,
    languageOptions: {
      ...pluginReact.configs.flat.recommended.languageOptions,
      globals: { ...globals.browser },
    },
  },
  pluginReact.configs.flat['jsx-runtime'],
  {
    plugins: { 'react-hooks': pluginReactHooks },
    settings: { react: { version: 'detect' } },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      // TypeScript checks props; PropTypes is redundant.
      'react/prop-types': 'off',
      // Raw HTML needs a disable comment saying why it's safe.
      'react/no-danger': 'error',
    },
  },
];

export default react;
