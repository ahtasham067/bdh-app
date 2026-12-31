// A section's title with an optional "View all →" (screen.css .sec-head).
import { ArrowRightIcon } from '@/components/ink/icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { lineStyles } from '@/components/ui/line';
import { font } from '@/theme/fonts';
import { type } from '@/theme/type';
import { colors } from '@/theme/tokens';

export function SectionHead({ title, more, onMore, moreLabel }: { title: string; more?: string; onMore?: () => void; moreLabel?: string }) {
  return (
    <View style={[lineStyles.row, styles.head]}>
      <Text style={type.section} accessibilityRole="header">
        {title}
      </Text>
      {more && onMore ? (
        <Pressable onPress={onMore} accessibilityRole="link" accessibilityLabel={moreLabel ?? `${more}: ${title}`} hitSlop={8} style={styles.more}>
          <Text style={styles.moreText}>{more}</Text>
          <ArrowRightIcon size={16} color={colors.cobalt} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { minHeight: 44 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  moreText: { ...font(800), fontSize: 15, color: colors.cobalt },
});
