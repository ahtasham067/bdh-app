// The website's pink header, running under the status bar (screen.css .app-head, app.js homeHeader
// and innerHeader): rounded bottom corners, the card shadow. Home shows the logo lockup, the wishlist
// heart with its count and the search; other screens their title, with Back below a tab's root.
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeartIcon } from '@/components/ink/icons';
import { LogoLockup } from '@/components/Logo';
import { IconButton } from '@/components/ui/IconButton';
import { SearchButton } from '@/components/ui/SearchField';
import { font } from '@/theme/fonts';
import { useTextScale } from '@/theme/textScale';
import { HEADING_SCALE, type } from '@/theme/type';
import { colors, shadowCard } from '@/theme/tokens';

function HeaderFrame({ children, testID }: { children: ReactNode; testID?: string }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.frame, { paddingTop: top + 2 }]} testID={testID}>
      {children}
    </View>
  );
}

export const BADGE_SIZE = 21;

/** The count on a header button or a tab (kit.css .badge-count): butter, navy figures. */
export function CountBadge({ count, style, testID }: { count: number; style?: StyleProp<ViewStyle>; testID?: string }) {
  if (count <= 0) return null;
  const many = count > 99;
  return (
    <View style={[styles.badge, style]} pointerEvents="none" testID={testID}>
      {/* A badge on an icon keeps its size; the tab's label reads the count ("Cart, 2 items"). */}
      <Text style={[styles.badgeText, many && styles.badgeMany]} allowFontScaling={false}>
        {many ? '99+' : count}
      </Text>
    </View>
  );
}

/** Home: the logo lockup, the wishlist heart (as the website header shows it) and the search. */
export function HomeHeader({ wishlistCount, onWishlist, onSearch }: { wishlistCount: number; onWishlist: () => void; onSearch: () => void }) {
  return (
    <HeaderFrame testID="header-home">
      <View style={styles.inner}>
        <View style={styles.lockupRow}>
          <LogoLockup />
          <View>
            <IconButton label={wishlistCount > 0 ? `Wishlist, ${wishlistCount} saved` : 'Wishlist'} onPress={onWishlist} testID="header-wishlist">
              <HeartIcon size={22} />
            </IconButton>
            <CountBadge count={wishlistCount} style={styles.headBadge} />
          </View>
        </View>
        <SearchButton onPress={onSearch} />
      </View>
    </HeaderFrame>
  );
}

export interface ScreenHeaderProps {
  title: string;
  /** A second line under the title. */
  sub?: string;
  /** Back to the previous screen (every screen below a tab's root). */
  back?: boolean;
  /** What Back does instead (a full-screen view over a screen: it closes). */
  onBack?: () => void;
  /** A button on the right. */
  right?: ReactNode;
  /** Content under the title row (a list's search field). */
  below?: ReactNode;
}

/** A screen's title (app.js innerHeader): Back when not a tab's root, the title, optional extras. */
export function ScreenHeader({ title, sub, back = false, onBack, right, below }: ScreenHeaderProps) {
  const { nameLines } = useTextScale();
  return (
    <HeaderFrame testID="header-title">
      <View style={styles.titleRow}>
        {back ? (
          <IconButton label="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} testID="header-back">
            <ArrowLeft size={22} color={colors.navy} strokeWidth={2} />
          </IconButton>
        ) : null}
        <View style={styles.titles}>
          {title ? (
            <Text style={type.screenTitle} accessibilityRole="header" numberOfLines={nameLines} maxFontSizeMultiplier={HEADING_SCALE}>
              {title}
            </Text>
          ) : null}
          {sub ? <Text style={styles.sub}>{sub}</Text> : null}
        </View>
        {right}
      </View>
      {below ? <View style={styles.below}>{below}</View> : null}
    </HeaderFrame>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: colors.pink,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    zIndex: 5,
    ...shadowCard,
  },
  inner: { paddingHorizontal: 16, paddingBottom: 14, gap: 12 },
  lockupRow: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'space-between' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 16, paddingBottom: 14, paddingTop: 2 },
  titles: { flex: 1 },
  sub: { ...font(700), fontSize: 13, lineHeight: 16, color: colors.onHeaderMuted },
  below: { paddingHorizontal: 16, paddingBottom: 14, gap: 10 },
  badge: {
    minWidth: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: 999,
    backgroundColor: colors.butter,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  badgeText: { ...font(800), fontSize: 12, color: colors.navy },
  // Three characters in about the room of two.
  badgeMany: { fontSize: 10 },
  headBadge: { position: 'absolute', top: -4, right: -4 },
});
