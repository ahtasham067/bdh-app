// "Update available" (design 54): a newer version is in the store. Update opens the store; Not now hides
// it until the next version. Shown on Home, after the day-off notice (one dialog at a time).
import { StyleSheet, Text } from 'react-native';

import { useClosurePending } from '@/components/home/ClosureDialog';
import { LogoMark } from '@/components/Logo';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { openExternal } from '@/navigation/links';
import { markUpdateDismissed, useUpdateDismissed } from '@/storage/prefs';
import { colors } from '@/theme/tokens';
import { type } from '@/theme/type';
import { useUpdateState } from '@/update/appConfig';

export function UpdatePrompt() {
  const { newer, storeUrl } = useUpdateState();
  const dismissed = useUpdateDismissed();
  const closurePending = useClosurePending();
  const visible = Boolean(newer && storeUrl && dismissed !== newer && !closurePending);
  const notNow = () => {
    if (newer) markUpdateDismissed(newer);
  };
  return (
    <Dialog visible={visible} onRequestClose={notNow} testID="update-dialog">
      <LogoMark size={56} />
      <Text style={[type.section, styles.center]} accessibilityRole="header">
        Update available
      </Text>
      <Text style={[type.body, styles.soft, styles.center]}>A newer version of BDH is in the store.</Text>
      <Button
        label="Update"
        size="lg"
        block
        onPress={() => {
          notNow();
          if (storeUrl) openExternal(storeUrl);
        }}
      />
      <Button label="Not now" tone="outline" size="lg" block onPress={notNow} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  soft: { color: colors.inkSoft },
});
