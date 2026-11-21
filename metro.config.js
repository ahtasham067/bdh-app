// Metro with Sentry's serializer (debug IDs for source maps uploaded by the EAS build).
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
