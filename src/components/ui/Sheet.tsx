// Bottom sheets (DESIGN_HANDOFF "Bottom sheets"; kit .sheet): Filters, Search in and the options
// sheet. @gorhom/bottom-sheet, radius 28, a grabber, the title with Close, a 50% scrim, at most 88%
// of the screen; Android back and a tap on the scrim close it.
import { BottomSheetBackdrop, BottomSheetModal, BottomSheetScrollView, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { forwardRef, useCallback, useImperativeHandle, useRef, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CloseIcon } from '@/components/ink/icons';
import { IconButton } from '@/components/ui/IconButton';
import { type } from '@/theme/type';
import { colors, maxContentWidth } from '@/theme/tokens';

export interface SheetHandle {
  open: () => void;
  close: () => void;
}

interface SheetProps {
  title: string;
  children: ReactNode;
  /** A bar under the content that stays put (e.g. Done, Add to cart). */
  footer?: ReactNode;
  onClose?: () => void;
  testID?: string;
}

function Backdrop(props: BottomSheetBackdropProps) {
  return <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.5} style={[props.style, { backgroundColor: colors.scrim }]} />;
}

function Grabber() {
  return (
    <View style={styles.grabArea}>
      <View style={styles.grab} />
    </View>
  );
}

export const Sheet = forwardRef<SheetHandle, SheetProps>(function Sheet({ title, children, footer, onClose, testID }, ref) {
  const modal = useRef<BottomSheetModal>(null);
  const { height, width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  useImperativeHandle(ref, () => ({ open: () => modal.current?.present(), close: () => modal.current?.dismiss() }), []);
  const close = useCallback(() => modal.current?.dismiss(), []);
  return (
    <BottomSheetModal
      ref={modal}
      enableDynamicSizing
      maxDynamicContentSize={height * 0.88}
      enablePanDownToClose
      backdropComponent={Backdrop}
      handleComponent={Grabber}
      backgroundStyle={styles.background}
      style={width > maxContentWidth ? { marginHorizontal: (width - maxContentWidth) / 2 } : undefined}
      onDismiss={onClose}
      accessible={false}
    >
      <BottomSheetScrollView contentContainerStyle={[styles.content, { paddingBottom: footer ? 16 : Math.max(bottom, 16) + 18 }]} testID={testID}>
        <View style={styles.titleRow}>
          <Text style={[type.cardTitle, styles.title]} accessibilityRole="header">
            {title}
          </Text>
          <IconButton label="Close" onPress={close}>
            <CloseIcon size={22} />
          </IconButton>
        </View>
        {children}
      </BottomSheetScrollView>
      {footer ? <View style={[styles.footer, { paddingBottom: Math.max(bottom, 12) }]}>{footer}</View> : null}
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  background: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  grabArea: { alignItems: 'center', paddingTop: 10 },
  grab: { width: 40, height: 5, borderRadius: 999, backgroundColor: colors.inkMuted, opacity: 0.5 },
  content: { paddingHorizontal: 16, paddingTop: 4, gap: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontFamily: type.section.fontFamily, flex: 1 },
  footer: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface, gap: 8 },
});
