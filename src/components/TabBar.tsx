// The bottom tab bar (DESIGN_HANDOFF difference 2; kit.css .tabbar, app.js tabBar): Home,
// Categories, Search, Cart and Account on white; the active tab navy on a butter pad, the same for all five.
import type { BottomTabBarProps } from 'expo-router/tabs';
import House from 'lucide-react-native/icons/house';
import LayoutGrid from 'lucide-react-native/icons/layout-grid';
import { useEffect, type ComponentType } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useCartCount } from '@/cart/cart';
import { BADGE_SIZE, CountBadge } from '@/components/AppHeader';
import { CartIcon, SearchIcon, UserIcon } from '@/components/ink/icons';
import { font } from '@/theme/fonts';
import { fitScale } from '@/theme/textScale';
import { colors, maxContentWidth, minTarget, radius } from '@/theme/tokens';

type GlyphProps = { size: number; color: string };

const lucide = (Glyph: typeof House) =>
  function LucideGlyph({ size, color }: GlyphProps) {
    return <Glyph size={size} color={color} strokeWidth={2} />;
  };

/** Each tab's route (as in app/(tabs)), label and glyph, in the design's order. Cart shows its count. */
export const TABS: { route: string; label: string; Glyph: ComponentType<GlyphProps> }[] = [
  { route: '(home)', label: 'Home', Glyph: lucide(House) },
  { route: '(categories)', label: 'Categories', Glyph: lucide(LayoutGrid) },
  { route: '(search)', label: 'Search', Glyph: SearchIcon },
  { route: '(cart)', label: 'Cart', Glyph: CartIcon },
  { route: '(account)', label: 'Account', Glyph: UserIcon },
];

/** The widest label ("Categories", at its boldest) with a little air, at 100% text. */
const WIDEST_LABEL = 60;
const BAR_PADDING = 4;

/**
 * How far the labels grow with the phone's text size: up to 140%, as the platforms' own tab bars do, or
 * less where the widest would no longer fit its fifth of the bar. One limit for all five, so they match.
 */
export function labelScale(screenWidth: number): number {
  const tab = (Math.min(screenWidth, maxContentWidth) - 2 * BAR_PADDING) / TABS.length;
  return fitScale(tab, WIDEST_LABEL, 1.4);
}

/**
 * The butter pad behind the open tab's icon. Every tab has one, whole from the start and only faded and
 * stretched in (at once when the phone reduces motion). A pad that got its colour when its tab opened
 * was square on Android: a view with nothing to show isn't created there, and when it is, it gets only
 * the properties that changed, so not its round corners.
 */
function Pad({ on, testID }: { on: boolean; testID: string }) {
  const shown = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    shown.value = withTiming(on ? 1 : 0, { duration: 180 });
  }, [on, shown]);
  const look = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ scaleX: 0.6 + 0.4 * shown.value }] }));
  return <Animated.View style={[styles.pad, look]} pointerEvents="none" testID={testID} />;
}

export function TabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const cartCount = useCartCount();
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 4) }]} accessibilityRole="tablist">
      {state.routes.map((route, index) => {
        const tab = TABS.find((item) => item.route === route.name);
        if (!tab) return null;
        const focused = index === state.index;
        const onPress = () => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        };
        const color = focused ? colors.navy : colors.inkMuted;
        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
            style={styles.tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={tab.route === '(cart)' && cartCount > 0 ? `${tab.label}, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : tab.label}
            testID={`tab-${tab.label.toLowerCase()}`}
          >
            <View style={styles.icon}>
              <Pad on={focused} testID={`tab-${tab.label.toLowerCase()}-pad`} />
              <tab.Glyph size={22} color={color} />
              {tab.route === '(cart)' ? <CountBadge count={cartCount} style={styles.badge} testID="tab-cart-badge" /> : null}
            </View>
            <Text style={[styles.label, focused ? styles.labelOn : null]} numberOfLines={1} maxFontSizeMultiplier={labelScale(width)}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const RING = 2;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 6,
    paddingHorizontal: BAR_PADDING,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: Math.max(52, minTarget) },
  icon: { width: 56, height: 30, alignItems: 'center', justifyContent: 'center' },
  pad: { ...StyleSheet.absoluteFill, borderRadius: radius.control, backgroundColor: colors.butter },
  label: { ...font(700), fontSize: 11, lineHeight: 14, color: colors.inkMuted },
  labelOn: { ...font(900), color: colors.navy },
  // kit.css .tab .badge-count (top -2, from the middle + 8), 2 further right so that it clears the cart, in
  // a white ring that tells it from the butter pad.
  badge: {
    position: 'absolute',
    top: -2 - RING,
    left: '50%',
    marginLeft: 10 - RING,
    minWidth: BADGE_SIZE + 2 * RING,
    height: BADGE_SIZE + 2 * RING,
    paddingHorizontal: 2,
    borderWidth: RING,
    borderColor: colors.surface,
  },
});
