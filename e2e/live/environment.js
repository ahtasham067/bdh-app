// The live runs' test environment: jest-expo's own, plus Node's fetch API kept aside before Expo's
// runtime replaces fetch, Request, Response and Headers with stand-ins (lazy getters; the stand-in fetch
// never sends anything). e2e/live/setup.ts puts them back, so the app's own code reaches the test stack.
// jest-expo's own environment, wherever its preset says it is.
const NativeEnvironment = require(require('jest-expo/jest-preset').testEnvironment);

class LiveEnvironment extends NativeEnvironment {
  constructor(config, context) {
    super(config, context);
    this.global.__nodeFetch = { fetch, Request, Response, Headers };
  }
}

module.exports = LiveEnvironment;
