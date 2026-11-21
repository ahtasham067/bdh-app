// Two entries in the development build's menu (shake the phone, or `m` in the Metro terminal), for
// checking a build without adding anything to the app's screens:
// - "Check API connection": GET /api/health against EXPO_PUBLIC_API_BASE_URL;
// - "Check saved data": whether the query cache is on MMKV or fell back to memory (and why);
// - "Send Sentry test error": proves that crash alerts reach the owner's inbox (M1 acceptance).
// Development builds only; release builds have no developer menu.
import { Alert } from 'react-native';

import { api, call } from '@/api/client';
import { userMessage } from '@/api/errors';
import { env } from '@/config/env';
import { cacheStorageStatus } from '@/offline/queryClient';
import { sendTestError, sentryEnabled } from '@/observability/sentry';

async function checkApi(): Promise<void> {
  const where = env.apiBaseUrl ?? '(EXPO_PUBLIC_API_BASE_URL not set)';
  try {
    const health = await call(api.GET('/api/health'));
    Alert.alert('API connection', `${where}\n\nAnswer: ${health.status ?? 'ok'}`);
  } catch (error) {
    Alert.alert('API connection', `${where}\n\n${userMessage(error, { action: 'reach the shop' })}`);
  }
}

function checkSavedData(): void {
  const status = cacheStorageStatus;
  const text = status.kind === 'mmkv' ? 'MMKV is working: the cache can be kept between launches.' : `Memory only (MMKV failed).\n\n${status.reason}`;
  console.log(`Saved data check: ${text}`);
  Alert.alert('Saved data', text);
}

function sentryTest(): void {
  if (!sentryEnabled()) {
    Alert.alert('Sentry', 'Sentry is off in this build: EXPO_PUBLIC_SENTRY_DSN is not set.');
    return;
  }
  const id = sendTestError();
  Alert.alert('Sentry', `Test error sent${id ? ` (${id.slice(0, 8)})` : ''}. Its alert email should arrive within a few minutes.`);
}

export async function registerDevTools(): Promise<void> {
  if (!__DEV__) return;
  try {
    const { registerDevMenuItems } = await import('expo-dev-client');
    await registerDevMenuItems([
      { name: 'Check API connection', callback: () => void checkApi(), shouldCollapse: true },
      { name: 'Check saved data', callback: checkSavedData, shouldCollapse: true },
      { name: 'Send Sentry test error', callback: sentryTest, shouldCollapse: true },
    ]);
  } catch {
    // Not a development build (no developer menu): nothing to add.
  }
}
