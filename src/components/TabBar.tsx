// The bottom tab bar (DESIGN_HANDOFF difference 2; kit.css .tabbar, app.js tabBar): Home,
// Categories, Search, Cart and Account on white; the active tab navy on a butter pad.
import type { BottomTabBarProps } from 'expo-router/tabs';
import { House, LayoutGrid } from 'lucide-react-native';
import type { ComponentType } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CartIcon, SearchIcon, UserIcon } from '@/components/ink/icons';
import { font } from '@/theme/fonts';
import { colors, minTarget } from '@/theme/tokens';

type GlyphProps = { size: number; color: string };

const lucide = (Glyph: typeof House) =>
  function LucideGlyph({ size, color }: GlyphProps) {
    return <Glyph size={size} color={color} strokeWidth={2} />;
  };

/** Each tab's route (as in app/(tabs)), label and glyph, in the design's order. */
export const TABS: { route: string; label: string; Glyph: ComponentType<GlyphProps> }[] = [
  { route: 'index', label: 'Home', Glyph: lucide(House) },
  { route: 'categories', label: 'Categories', Glyph: lucide(LayoutGrid) },
  { route: 'search', label: 'Search', Glyph: SearchIcon },
  { route: 'cart', label: 'Cart', Glyph: CartIcon },
  { route: 'account', label: 'Account', Glyph: UserIcon },
];

export function TabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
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
            accessibilityLabel={tab.label}
            testID={`tab-${tab.label.toLowerCase()}`}
          >
            <View style={[styles.pad, focused && styles.padOn]}>
              <tab.Glyph size={22} color={color} />
            </View>
            <Text style={[styles.label, focused ? styles.labelOn : null]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 6,
    paddingHorizontal: 4,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: Math.max(52, minTarget) },
  pad: { width: 56, height: 30, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  padOn: { backgroundColor: colors.butter },
  label: { ...font(700), fontSize: 11, lineHeight: 14, color: colors.inkMuted },
  labelOn: { ...font(900), color: colors.navy },
});
