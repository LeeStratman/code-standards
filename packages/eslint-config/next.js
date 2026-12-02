import pluginNext from '@next/eslint-plugin-next';
import { react } from './react.js';

/**
 * react plus the Next.js rules (recommended and Core Web Vitals).
 *
 * @type {import("eslint").Linter.Config[]}
 */
export const next = [
  ...react,
  {
    plugins: { '@next/next': pluginNext },
    rules: {
      ...pluginNext.configs.recommended.rules,
      ...pluginNext.configs['core-web-vitals'].rules,
    },
  },
];

export default next;
