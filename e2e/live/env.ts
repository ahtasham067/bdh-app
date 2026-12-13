// The live runs' settings, after jest.env.ts and before the app reads them (src/config/env.ts):
// another stack's address when LIVE_API_BASE_URL is set, and the stand-in push token the stack's
// Expo mock accepts (development builds only: jest.env.ts says development).
if (process.env.LIVE_API_BASE_URL) process.env.EXPO_PUBLIC_API_BASE_URL = process.env.LIVE_API_BASE_URL;
process.env.EXPO_PUBLIC_PUSH_TEST_TOKEN = 'ExponentPushToken[bdh-live-phone]';
