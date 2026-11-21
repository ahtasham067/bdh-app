// A centred dialog over a 50% scrim (screen.css .dialog): the day-off notice.
import type { ReactNode } from 'react';
import { Modal, StyleSheet, View } from 'react-native';

import { alpha, colors } from '@/theme/tokens';

export function Dialog({ visible, onRequestClose, children, testID }: { visible: boolean; onRequestClose: () => void; children: ReactNode; testID?: string }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <View style={styles.dialog} accessibilityViewIsModal testID={testID}>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: alpha(colors.scrim, 0.5), alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: 28, padding: 24, gap: 12, alignItems: 'center' },
});
