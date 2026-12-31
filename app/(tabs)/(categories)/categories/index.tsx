// Categories (/categories; SCREENS_AND_FLOWS "Categories", design 06): a tile per live category with
// its kind's drawing and name, each opening its list; then Browse all products. No product pictures.
import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { categoryKey } from '@/api/catalog';
import { userMessage } from '@/api/errors';
import { useCategories } from '@/api/queries';
import { ScreenHeader } from '@/components/AppHeader';
import { Directory } from '@/components/catalog/Directory';
import { ChevronRightIcon, ClipboardIcon } from '@/components/ink/icons';
import { kindFor } from '@/components/product/kinds';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { LoadError, OfflineNothing } from '@/components/ui/States';
import { categoryPath } from '@/lib/categories';
import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { useTextScale } from '@/theme/textScale';
import { type } from '@/theme/type';
import { colors } from '@/theme/tokens';

export default function CategoriesScreen() {
  const online = useOnline();
  const { columns, nameLines } = useTextScale();
  const categories = useCategories();
  const list = categories.data ?? [];
  return (
    <Screen header={<ScreenHeader title="Categories" />} testID="screen-categories">
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={categories.isRefetching} onRefresh={() => void categories.refetch()} tintColor={colors.navy} colors={[colors.navy]} />
        }
      >
        {/* The website's lead (app/categories/client.tsx); the header keeps the screen's name. */}
        <Text style={[type.body, styles.soft]}>Pick a category to see its products.</Text>
        {categories.isPending && online ? (
          <View style={styles.tiles} testID="categories-loading">
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} height={72} radius={24} />
            ))}
          </View>
        ) : !categories.data && !online ? (
          <OfflineNothing onRetry={() => categories.refetch()} />
        ) : categories.isError && !categories.data ? (
          <LoadError message={userMessage(categories.error, { action: 'load the categories' })} onRetry={() => categories.refetch()} />
        ) : (
          <Directory
            noun="category"
            items={list.map((category, place) => ({ key: categoryKey(category), name: category.name, place }))}
            emptyText="No categories yet."
            emptyIcon={<ClipboardIcon size={34} />}
            renderItems={(items) => (
              <View style={styles.tiles}>
                {items.map((item) => {
                  // Its place in the whole list, as on the website, so filtering doesn't change a drawing.
                  const kind = kindFor(item.name, item.place);
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => router.push(categoryPath(item.name) as `/categories/${string}`)}
                      accessibilityRole="link"
                      accessibilityLabel={item.name}
                      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
                    >
                      <View style={styles.name}>
                        {/* In large text on a narrow phone the drawing gives its room to the name. */}
                        {columns === 1 ? null : (
                          <View style={[styles.thumb, { backgroundColor: kind.tint }]} testID={`category-kind-${item.name}`}>
                            <kind.icon size={24} color={kind.ink} strokeWidth={1.4} />
                          </View>
                        )}
                        <Text style={styles.label} numberOfLines={nameLines}>
                          {item.name}
                        </Text>
                      </View>
                      <ChevronRightIcon size={20} color={colors.inkMuted} />
                    </Pressable>
                  );
                })}
              </View>
            )}
          />
        )}
        {list.length > 0 ? <Button label="Browse all products" tone="outline" block onPress={() => router.push('/products')} /> : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 24, gap: 12 },
  soft: { color: colors.inkSoft },
  tiles: { gap: 12 },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 72,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pressed: { backgroundColor: colors.skySoft },
  name: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
  thumb: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  label: { ...font(800), fontSize: 16, color: colors.navy, flexShrink: 1 },
});
