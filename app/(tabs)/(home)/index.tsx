// Home (/; SCREENS_AND_FLOWS "Home", designs 02, 02b, 44, 47, 51): the search, the banner with its
// 3-cover collage, Shop by brand, Shop by category, the trust row, featured products, Shop our
// products, the WhatsApp band, Visit or call us and the footer's links. Pull to refresh; offline, the
// saved sections with "Saved … ago"; the day-off notice once per day.
import { router } from 'expo-router';
import { useRef, type ComponentRef } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { userMessage } from '@/api/errors';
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
import { lineStyles } from '@/components/ui/line';
import { storedStoreHours } from '@/lib/store-hours';
import { useOnline } from '@/offline/network';
import { type } from '@/theme/type';
import { colors } from '@/theme/tokens';
import { useWishlist } from '@/wishlist/wishlist';

const LOAD_CATEGORIES = { action: 'load the categories' };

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
  // Then Home's one notice speaks for every section, which adds no error of its own.
  const allFailed = failed && online;
  // "Shop by category" with none to show (CategoryTiles takes them in this order): on its way (also once
  // offline, while an answer already asked for is still coming), not saved for offline use, or the
  // website's error. Asking again clears the error (TanStack sets a query with no data back to pending).
  const categoriesLoading = !categories.data && (categories.isFetching || (categories.isPending && online));
  const categoriesNotSaved = !categories.data && !online;
  const categoriesFailure =
    !categories.data && online && categories.isError && !allFailed
      ? { message: userMessage(categories.error, LOAD_CATEGORIES), onRetry: () => void categories.refetch() }
      : undefined;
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
        testID="home-scroll"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.navy} colors={[colors.navy]} />}
      >
        {!online && savedAt > 0 ? (
          <View style={lineStyles.row}>
            <Text style={[type.small, styles.soft]}>Showing what you saw last</Text>
            <SavedBadge updatedAt={savedAt} />
          </View>
        ) : null}
        {allFailed ? <Notice tone="error">Couldn&apos;t load. Pull to refresh.</Notice> : null}
        <HeroBanner showcase={showcase} onShopProducts={() => scroll.current?.scrollTo({ y: productsAt.current, animated: true })} />
        <BrandStrip brands={brands.data} />
        <CategoryTiles
          categories={categories.data ?? []}
          loading={categoriesLoading}
          notSaved={categoriesNotSaved}
          failure={categoriesFailure}
          quiet={allFailed}
        />
        <TrustRow settings={settings.data} />
        <FeaturedRail products={featured.data ?? []} />
        <View
          onLayout={(event) => {
            productsAt.current = event.nativeEvent.layout.y;
          }}
        >
          <ShopProducts categories={categories.data ?? []} quiet={allFailed} />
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
  // The footer ends the page: nothing under it, and it stays at the bottom of a short page.
  content: { flexGrow: 1, padding: 16, paddingTop: 12, paddingBottom: 0, gap: 16 },
  soft: { color: colors.inkSoft },
  visit: { gap: 10 },
});
