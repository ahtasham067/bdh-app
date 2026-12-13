// Home (/; SCREENS_AND_FLOWS "Home", designs 02, 02b, 44, 47, 51): the search, the banner with its
// 3-cover collage, Shop by brand, Shop by category, the trust row, featured products, Shop our
// products, the WhatsApp band, Visit or call us and the footer's links. Pull to refresh; offline, the
// saved sections with "Saved … ago"; the day-off notice once per day.
import { router } from 'expo-router';
import { useRef, type ComponentRef } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useBrands, useCategories, useFeatured, useProductList, useSettings } from '@/api/queries';
import { HomeHeader } from '@/components/AppHeader';
import { BrandStrip } from '@/components/home/BrandStrip';
import { CategoryTiles } from '@/components/home/CategoryTiles';
import { ClosureDialog } from '@/components/home/ClosureDialog';
import { HeroBanner, showcaseOf } from '@/components/home/HeroBanner';
import { CallCard, FeaturedRail, HomeFooter, HoursCard, OutletsCard, WhatsAppBand } from '@/components/home/HomeSections';
import { ShopProducts } from '@/components/home/ShopProducts';
import { TrustRow } from '@/components/home/TrustRow';
import { UpdatePrompt } from '@/components/home/UpdatePrompt';
import { Screen } from '@/components/Screen';
import { Notice } from '@/components/ui/Notice';
import { SectionHead } from '@/components/ui/SectionHead';
import { SavedBadge } from '@/components/ui/States';
import { storedStoreHours } from '@/lib/store-hours';
import { useOnline } from '@/offline/network';
import { type } from '@/theme/type';
import { colors } from '@/theme/tokens';
import { useWishlist } from '@/wishlist/wishlist';

export default function HomeScreen() {
  const wishlist = useWishlist();
  const online = useOnline();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const productsAt = useRef(0);

  const categories = useCategories();
  const brands = useBrands();
  const featured = useFeatured();
  const firstPage = useProductList({});
  const settings = useSettings();

  const showcase = showcaseOf(featured.data ?? [], firstPage.data?.pages[0]?.products ?? []);
  const savedAt = Math.max(featured.dataUpdatedAt, firstPage.dataUpdatedAt, categories.dataUpdatedAt);
  const nothingLoaded = !featured.data && !firstPage.data && !categories.data;
  const failed = nothingLoaded && featured.isError && firstPage.isError && categories.isError;
  const refreshing = featured.isRefetching || firstPage.isRefetching || categories.isRefetching;

  const refresh = () => {
    void Promise.all([categories.refetch(), brands.refetch(), featured.refetch(), firstPage.refetch(), settings.refetch()]);
  };

  return (
    <Screen
      header={<HomeHeader wishlistCount={wishlist.length} onWishlist={() => router.push('/wishlist')} onSearch={() => router.push('/search')} />}
      testID="screen-home"
    >
      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.navy} colors={[colors.navy]} />}
      >
        {!online && savedAt > 0 ? (
          <View style={styles.saved}>
            <Text style={[type.small, styles.soft]}>Showing what you saw last</Text>
            <SavedBadge updatedAt={savedAt} />
          </View>
        ) : null}
        {failed && online ? <Notice tone="error">Couldn&apos;t load. Pull to refresh.</Notice> : null}
        <HeroBanner showcase={showcase} onShopProducts={() => scroll.current?.scrollTo({ y: productsAt.current, animated: true })} />
        <BrandStrip brands={brands.data} />
        <CategoryTiles categories={categories.data ?? []} loading={categories.isPending} />
        <TrustRow settings={settings.data} />
        <FeaturedRail products={featured.data ?? []} />
        <View
          onLayout={(event) => {
            productsAt.current = event.nativeEvent.layout.y;
          }}
        >
          <ShopProducts categories={categories.data ?? []} />
        </View>
        <WhatsAppBand />
        <View style={styles.visit}>
          <SectionHead title="Visit or call us" />
          <OutletsCard />
          <HoursCard hours={settings.data?.storeHours ? storedStoreHours(settings.data.storeHours) : undefined} showNote />
          <CallCard />
        </View>
        <HomeFooter categories={(categories.data ?? []).map((entry) => entry.name)} />
      </ScrollView>
      <ClosureDialog />
      <UpdatePrompt />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 24, gap: 16 },
  saved: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  soft: { color: colors.inkSoft },
  visit: { gap: 10 },
});
