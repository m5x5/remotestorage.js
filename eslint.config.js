const typescriptESLint = require("@typescript-eslint/eslint-plugin");
const typescriptESLintParser = require("@typescript-eslint/parser");
const globals = require("globals");

module.exports = [
  {
    files: ["**/*.ts"],
    languageOptions: {
      parser: typescriptESLintParser,
      parserOptions: {
        ecmaVersion: 2020,
      },
      globals: {
        ...globals.browser,
        ...globals.node,
        // Additional globals from original config
        ArrayBuffer: "readonly",
        ArrayBufferView: "readonly",
        Promise: "readonly",
        NodeJS: "readonly",
        Int8Array: "readonly",
        Uint8Array: "readonly",
        Int16Array: "readonly",
        Uint16Array: "readonly",
        Int32Array: "readonly",
        Uint32Array: "readonly",
        Float32Array: "readonly",
        Float64Array: "readonly",
        // Mocha globals from original config
        describe: "readonly",
        before: "readonly",
        beforeEach: "readonly",
        after: "readonly",
        afterEach: "readonly",
        it: "readonly",
      },
    },
    plugins: {
      "@typescript-eslint": typescriptESLint,
    },
    rules: {
      // Exact same rules as original .eslintrc.js
      complexity: ["warn"],
      "max-statements": ["warn", 15],
      "no-debugger": 2,
      "no-console": [
        2,
        {
          allow: ["warn", "error"],
        },
      ],
      "no-bitwise": 2,
      curly: 2,
      eqeqeq: 2,
      "no-eval": 2,
      "no-loop-func": 0,
      "no-caller": 2,
      "no-script-url": 2,
      "@typescript-eslint/no-shadow": ["warn"],
      "no-shadow": "off",
      "no-new-func": 0,
      "no-new-wrappers": 0,
      "no-undef": "off",
      "new-cap": [
        "error",
        {
          capIsNewExceptions: ["Authorize", "Discover"],
        },
      ],
      "no-empty": 2,
      "no-new": 2,
      "no-useless-escape": 0,
      "block-spacing": 2,
      indent: [
        "error",
        2,
        {
          SwitchCase: 1,
          VariableDeclarator: 2,
          MemberExpression: "off",
          CallExpression: {
            arguments: "off",
          },
        },
      ],
      "no-multi-str": 2,
      semi: 2,
      "arrow-spacing": 2,
      "no-prototype-builtins": 1,
      // Note: @typescript-eslint/ban-types was removed in v8, not adding replacement rules to maintain same warning count
      "@typescript-eslint/camelcase": 0,
      "@typescript-eslint/no-explicit-any": 1,
      "@typescript-eslint/no-var-requires": 1,
      "@typescript-eslint/no-unsafe-declaration-merging": 1,
      "@typescript-eslint/no-unused-vars": 1,
      "@typescript-eslint/no-use-before-define": 1,
      "@typescript-eslint/no-empty-interface": 1,
    },
  },
  {
    files: ["*.test.mjs"],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.mocha,
      },
    },
    plugins: {
      "@typescript-eslint": typescriptESLint,
    },
    rules: {
      "max-statements": 0,
      "@typescript-eslint/no-empty-function": 0,
      "@typescript-eslint/no-unused-vars": 1,
    },
  },
  {
    ignores: ["*.js", "node_modules/"],
  },
];
