// The settings every test runs with (before any module reads process.env).
process.env.EXPO_PUBLIC_APP_ENV = 'development';
process.env.EXPO_PUBLIC_API_BASE_URL = 'http://127.0.0.1:3100';
// The website on another host than the API (the API on `api.<domain>`), so every test shows which one a
// link or a call uses.
process.env.EXPO_PUBLIC_SITE_URL = 'https://www.example.com';
process.env.EXPO_PUBLIC_SENTRY_DSN = '';
// RNTL's own cleanup after each test is turned off: jest.setup.ts audits the rendered screen's
// accessibility first, then cleans up.
process.env.RNTL_SKIP_AUTO_CLEANUP = 'true';
