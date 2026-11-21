// ESLint (flat config): Expo's recommended rules (React, React Native, TypeScript, import), with
// Prettier owning formatting. The rule overrides follow the website repo (bdh eslint.config.mjs).
import expoConfig from 'eslint-config-expo/flat.js';
import prettierConfig from 'eslint-config-prettier/flat';

const config = [
  ...expoConfig,
  prettierConfig,
  {
    ignores: ['node_modules/**', '.expo/**', 'dist/**', 'android/**', 'ios/**', 'docs/spec/**', 'src/api/schema.d.ts', 'expo-env.d.ts', 'coverage/**'],
  },
  {
    rules: {
      // As on the website: typing a remaining `any` is follow-up work, not a CI failure.
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
];

export default config;
