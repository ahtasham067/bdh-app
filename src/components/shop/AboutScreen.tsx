// About BDH (/about; design 36; SCREENS_AND_FLOWS "About BDH"): only words the website already shows: the
// logo, the shop's name and tagline, the home hero's paragraph, the trust row, the outlets, the hours and
// the Help links (the website's pages, in the in-app browser).
import CircleHelp from 'lucide-react-native/icons/circle-question-mark';
import Info from 'lucide-react-native/icons/info';
import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useSettings } from '@/api/queries';
import { ICON, MenuList, MenuRow } from '@/components/account/Menu';
import { ScreenHeader } from '@/components/AppHeader';
import { HERO_TEXT } from '@/components/home/HeroBanner';
import { HoursCard, OutletsCard } from '@/components/home/HomeSections';
import { TrustRow } from '@/components/home/TrustRow';
import { Screen } from '@/components/Screen';
import { BRAND } from '@/lib/brand';
import { storedStoreHours } from '@/lib/store-hours';
import { openSitePage, SITE_PAGES } from '@/navigation/links';
import { font } from '@/theme/fonts';
import { colors, radius, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';

export function AboutScreen() {
  const settings = useSettings().data;
  const hours = settings?.storeHours ? storedStoreHours(settings.storeHours) : undefined;
  return (
    <Screen header={<ScreenHeader title="About BDH" back />} testID="screen-about">
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <View style={styles.tile} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {/* The logo's letters keep their size at any text size (a drawing, hidden from screen readers). */}
            <Text style={styles.tileText} allowFontScaling={false}>
              {BRAND.mark}
            </Text>
          </View>
          <Text style={type.title} accessibilityRole="header">
            {BRAND.name}
          </Text>
          <Text style={styles.tagline}>{BRAND.tagline}</Text>
          <Text style={[type.body, styles.soft]}>{HERO_TEXT}</Text>
        </View>
        <TrustRow settings={settings} />
        <OutletsCard />
        <HoursCard hours={hours} />
        <MenuList>
          <MenuRow icon={<CircleHelp {...ICON} />} label="How to order" right="external" onPress={() => void openSitePage(SITE_PAGES.howToOrder)} />
          <MenuRow icon={<Info {...ICON} />} label="FAQ" right="external" onPress={() => void openSitePage(SITE_PAGES.faq)} />
          <MenuRow icon={<RotateCcw {...ICON} />} label="Return policy" right="external" onPress={() => void openSitePage(SITE_PAGES.returnPolicy)} />
          <MenuRow icon={<ShieldCheck {...ICON} />} label="Privacy policy" right="external" onPress={() => void openSitePage(SITE_PAGES.privacyPolicy)} />
        </MenuList>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 32, gap: 12 },
  card: { gap: 10, alignItems: 'flex-start', padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  tile: {
    height: 52,
    minWidth: 52,
    paddingHorizontal: 8,
    borderRadius: radius.logoTile,
    backgroundColor: colors.butter,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileText: { ...font(900), fontSize: 20, letterSpacing: 0.4, color: colors.navy },
  tagline: { ...font(700), fontSize: 15, lineHeight: 20, color: colors.onHeaderMuted },
  soft: { color: colors.inkSoft },
});
