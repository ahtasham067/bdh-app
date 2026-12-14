// Account → Notifications (design 31; SCREENS_AND_FLOWS "Account" and "Permission moments"): the switch
// for this phone's order updates (a customer's orders, and the guest orders placed on it).
// - On: asks for the permission when the system still can (the customer's own tap), then registers.
// - Off: this phone stops getting them (DELETE on the server; offline, as soon as it is back).
// - The phone's settings block them: "Notifications are off in your phone's settings." with Open
//   settings; never asked again automatically. Looked at again when the app comes back from Settings.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { askPermission, permissionState, type PermissionState } from '@/push/permission';
import { syncPush, unsubscribePush } from '@/push/register';
import { setPushEnabled, usePushEnabled } from '@/push/settings';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';
import { usePushOffered } from '@/update/appConfig';

export const ORDER_UPDATES_TEXT = 'Placed, confirmed, shipped (with the tracking number), delivered, and the delivery charge once the shop sets it.';

/** The permission now, and again each time the app comes back to the foreground. */
function usePermission(): [PermissionState | null, (state: PermissionState) => void] {
  const [state, setState] = useState<PermissionState | null>(null);
  useEffect(() => {
    let live = true;
    const read = () =>
      void permissionState().then((value) => {
        if (live) setState(value);
      });
    read();
    const watch = AppState.addEventListener('change', (next) => {
      if (next === 'active') read();
    });
    return () => {
      live = false;
      watch.remove();
    };
  }, []);
  return [state, setState];
}

export function NotificationsScreen() {
  // No notification settings while the server sends no order updates (FEATURES: "no permission prompt,
  // no notification settings"): a link here goes back to Account, and the switch never asks. While the
  // first answer ever is awaited, only the header shows (with Back).
  const offered = usePushOffered();
  useEffect(() => {
    if (offered === false) router.dismissTo('/account');
  }, [offered]);
  const enabled = usePushEnabled();
  const [permission, setPermission] = usePermission();
  const [busy, setBusy] = useState(false);
  const on = enabled && permission === 'granted';
  const blocked = permission === 'denied' || permission === 'blocked';

  // Back from the phone's settings with the permission given: register (the switch was turned on).
  useEffect(() => {
    if (enabled && permission === 'granted') void syncPush('switch');
  }, [enabled, permission]);

  const toggle = async (next: boolean) => {
    setBusy(true);
    try {
      if (!next) {
        setPushEnabled(false);
        await unsubscribePush();
        return;
      }
      setPushEnabled(true);
      if (permission !== 'granted' && permission !== 'blocked') setPermission(await askPermission());
    } finally {
      setBusy(false);
    }
  };

  if (offered !== true) return <Screen header={<ScreenHeader title="Notifications" back />} testID="screen-notifications" />;
  return (
    <Screen header={<ScreenHeader title="Notifications" back />} testID="screen-notifications">
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <View style={styles.grow}>
            <Text style={styles.title}>Order updates</Text>
            <Text style={[type.small, styles.muted]}>{ORDER_UPDATES_TEXT}</Text>
          </View>
          <Switch
            value={on}
            onValueChange={(next) => void toggle(next)}
            disabled={busy || permission === null}
            accessibilityLabel="Order updates"
            trackColor={{ false: colors.lineStrong, true: colors.navy }}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.lineStrong}
            testID="push-switch"
          />
        </View>
        <Notice tone="info">Only order updates. No offers or marketing.</Notice>
        {blocked ? (
          <>
            <Notice tone="warning">Notifications are off in your phone’s settings.</Notice>
            <Button label="Open settings" tone="outline" size="lg" block onPress={() => void Linking.openSettings()} />
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 32, gap: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  grow: { flex: 1, gap: 4 },
  title: { ...type.cardTitle, ...font(900) },
  muted: { color: colors.inkMuted },
});
