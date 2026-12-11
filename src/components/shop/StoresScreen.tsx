// Stores and hours (/stores; design 35; SCREENS_AND_FLOWS "Stores and hours"): the website's Visit us
// block and footer's locations on one screen: the three outlets as stored (lib/store-contact.ts), each
// with Open in Google Maps, the opening hours from GET /api/settings (saved 3 days), then Call and
// WhatsApp. Street addresses and exact pins aren't stored on the website yet, so they aren't shown.
import { ScrollView, StyleSheet, Text } from 'react-native';

import { useSettings } from '@/api/queries';
import { ScreenHeader } from '@/components/AppHeader';
import { CallCard, HoursCard, OutletsCard } from '@/components/home/HomeSections';
import { Screen } from '@/components/Screen';
import { storedStoreHours } from '@/lib/store-hours';
import { colors } from '@/theme/tokens';
import { type } from '@/theme/type';

export function StoresScreen() {
  const settings = useSettings().data;
  const hours = settings?.storeHours ? storedStoreHours(settings.storeHours) : undefined;
  return (
    <Screen header={<ScreenHeader title="Stores and hours" back />} testID="screen-stores">
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[type.body, styles.soft]}>Visit or call us. Three outlets in Sahiwal.</Text>
        <OutletsCard />
        <HoursCard hours={hours} showNote />
        <CallCard />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 32, gap: 12 },
  soft: { color: colors.inkSoft },
});
