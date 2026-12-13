// The day-off notice (components/ink/closure-notice.tsx; design 51-day-off): on a day the shop takes
// no orders, once per day, "The shop is closed today." with the admin's message; OK hides it for the
// rest of that day (remembered on the phone). Browsing stays open: "You can still browse the shop." Not on
// the cart or checkout, which say it in their own notice (the website's ORDER_PAGES): Home stays mounted
// under the other tabs and under Checkout, so the dialog shows only while Home is the screen in view.
import { useIsFocused } from 'expo-router';
import Clock from 'lucide-react-native/icons/clock';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { useOrdering } from '@/api/queries';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Ring } from '@/components/ui/States';
import { closedMessage } from '@/lib/delivery-slots';
import { markClosureSeen, useClosureSeen } from '@/storage/prefs';
import { type } from '@/theme/type';
import { colors } from '@/theme/tokens';

/** Whether today's day-off notice is still to be seen (other dialogs wait for it). */
export function useClosurePending(): boolean {
  const { data: status } = useOrdering();
  const seen = useClosureSeen();
  return Boolean(status && !status.open && seen !== status.today);
}

export function ClosureDialog() {
  const { data: status } = useOrdering();
  const pending = useClosurePending();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const focused = useIsFocused();
  const visible = Boolean(focused && status && pending && dismissed !== status.today);
  const dismiss = () => {
    if (!status) return;
    markClosureSeen(status.today);
    setDismissed(status.today);
  };
  return (
    <Dialog visible={visible} onRequestClose={dismiss} testID="closure-dialog">
      <Ring size={56} background={colors.tintAmber}>
        <Clock size={28} color={colors.tintAmberInk} strokeWidth={2} />
      </Ring>
      <Text style={[type.section, styles.center]} accessibilityRole="header">
        The shop is closed today.
      </Text>
      {status ? <Text style={[type.body, styles.soft, styles.center]}>{`${closedMessage(status)} You can still browse the shop.`}</Text> : null}
      <Button label="OK" size="lg" block onPress={dismiss} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  soft: { color: colors.inkSoft },
});
