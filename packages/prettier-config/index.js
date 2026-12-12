/**
 * Formatting every project shares. Taken from FootyStack's .prettierrc.json,
 * which stratman-dev-start already matched in spirit.
 *
 * Use it from package.json:  "prettier": "@leestratman/prettier-config"
 *
 * @type {import("prettier").Config}
 */
const config = {
  semi: true,
  trailingComma: 'es5',
  singleQuote: true,
  printWidth: 80,
  tabWidth: 2,
  useTabs: false,
  bracketSpacing: true,
  bracketSameLine: false,
  arrowParens: 'avoid',
  endOfLine: 'lf',
  quoteProps: 'as-needed',
  jsxSingleQuote: true,
  proseWrap: 'preserve',
};

export default config;
