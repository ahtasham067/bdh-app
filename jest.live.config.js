// Live end-to-end runs of the app's API layer against the website's test stack (npm run e2e:api;
// docs/plans/live-api-e2e.md). The unit tests' configuration and mocks, with a real network. Every
// file starts from the stack's seed data, so files run in any order (one at a time).
const base = require('./package.json').jest;

module.exports = {
  ...base,
  testEnvironment: '<rootDir>/e2e/live/environment.js',
  setupFiles: [...base.setupFiles, '<rootDir>/e2e/live/env.ts', '<rootDir>/e2e/live/setup.ts'],
  globalTeardown: '<rootDir>/e2e/live/teardown.js',
  setupFilesAfterEnv: [...base.setupFilesAfterEnv, '<rootDir>/e2e/live/afterEnv.ts'],
  testMatch: ['<rootDir>/e2e/live/**/*.live.test.ts'],
  testPathIgnorePatterns: ['/node_modules/'],
  // One file at a time, however Jest is started: each file resets the stack the others use.
  maxWorkers: 1,
  globalSetup: '<rootDir>/e2e/live/globalSetup.js',
  testTimeout: 60_000,
};
