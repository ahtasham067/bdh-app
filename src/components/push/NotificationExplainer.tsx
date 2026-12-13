// The notification explainer (design 56; SCREENS_AND_FLOWS "Order confirmation", "Permission moments"):
// on the confirmation of the first order placed on this phone, a sheet "Order updates" asks before
// the system does. Shown only while:
// - an order was placed and the explainer was never answered (src/push/settings.ts);
// - the server sends pushes (GET /api/app/config flags.push: ask only while it is true);
// - the system has never asked (Android 7 to 12 need no permission; a "no" is never asked again).
// Turn on shows the system prompt (designs 57 and 58), then registers this phone. Turn on, Not now and
// ✕ all answer it: it doesn't come back (Account → Notifications still can).
import Bell from 'lucide-react-native/icons/bell';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Sheet, type SheetHandle } from '@/components/ui/Sheet';
import { Ring } from '@/components/ui/States';
import { askPermission, permissionState, type PermissionState } from '@/push/permission';
import { syncPush } from '@/push/register';
import { markExplainerDone, setPushEnabled, useExplainerState } from '@/push/settings';
import { colors } from '@/theme/tokens';
import { type } from '@/theme/type';
import { useAppConfig } from '@/update/appConfig';

export const EXPLAINER_TEXT = 'Get updates when your order is confirmed, shipped and delivered';

export function NotificationExplainer() {
  const due = useExplainerState() === 'due';
  const pushOn = useAppConfig()?.flags?.push === true;
  const [permission, setPermission] = useState<PermissionState | null>(null);
  useEffect(() => {
    if (!due) return;
    let live = true;
    void permissionState().then((state) => {
      if (live) setPermission(state);
    });
    return () => {
      live = false;
    };
  }, [due]);
  if (!due || !pushOn || permission !== 'undetermined') return null;
  return <ExplainerSheet />;
}

function ExplainerSheet() {
  const sheet = useRef<SheetHandle>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => sheet.current?.open());
    return () => cancelAnimationFrame(frame);
  }, []);

  const turnOn = async () => {
    setPushEnabled(true);
    markExplainerDone();
    sheet.current?.close();
    if ((await askPermission()) === 'granted') await syncPush('switch');
  };

  return (
    <Sheet ref={sheet} title="Order updates" onClose={markExplainerDone} testID="push-explainer">
      <View style={styles.body}>
        <Ring size={56}>
          <Bell size={26} color={colors.navy} strokeWidth={2} />
        </Ring>
        <Text style={styles.heading} accessibilityRole="header">
          {EXPLAINER_TEXT}
        </Text>
        <Button label="Turn on" size="xl" block onPress={() => void turnOn()} />
        <Button
          label="Not now"
          tone="outline"
          size="xl"
          block
          onPress={() => {
            markExplainerDone();
            sheet.current?.close();
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingBottom: 8 },
  heading: { ...type.section, color: colors.navy },
});
