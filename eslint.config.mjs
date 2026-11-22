// ESLint (flat config): Expo's recommended rules (React, React Native, TypeScript, import), with
// Prettier owning formatting. The rule overrides follow the website repo (bdh eslint.config.mjs).
import expoConfig from 'eslint-config-expo/flat.js';
import prettierConfig from 'eslint-config-prettier/flat';

const config = [
  ...expoConfig,
  prettierConfig,
  {
    ignores: [
      'node_modules/**',
      '.expo/**',
      'dist/**',
      'android/**',
      'ios/**',
      'docs/spec/**',
      'src/shared/**',
      'src/api/schema.d.ts',
      'expo-env.d.ts',
      'coverage/**',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      // As on the website: typing a remaining `any` is follow-up work, not a CI failure.
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
  {
    // jest.mock factories run before imports, so they load modules with require (as on the website).
    files: ['jest.setup.ts', '**/__tests__/**'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
];

export default config;
