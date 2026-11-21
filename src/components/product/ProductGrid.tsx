// Products as cards two across (design .grid2, gap 10) or as rows (list view), for lists that aren't
// virtualised (Home's "Shop our products", which grows by "Show more").
import { StyleSheet, View } from 'react-native';

import type { CatalogProduct } from '@/api/catalog';
import { ProductCard } from '@/components/product/ProductCard';
import type { ProductView } from '@/lib/product-view';

export function ProductGrid({ products, view = 'grid' }: { products: CatalogProduct[]; view?: ProductView }) {
  if (view === 'list') {
    return (
      <View style={styles.list}>
        {products.map((product, index) => (
          <ProductCard key={product.id} product={product} index={index} layout="list" />
        ))}
      </View>
    );
  }
  const rows: CatalogProduct[][] = [];
  for (let i = 0; i < products.length; i += 2) rows.push(products.slice(i, i + 2));
  return (
    <View style={styles.list}>
      {rows.map((row, r) => (
        <View key={row[0].id} style={styles.row}>
          {row.map((product, c) => (
            <ProductCard key={product.id} product={product} index={r * 2 + c} />
          ))}
          {row.length === 1 ? <View style={styles.spacer} /> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  spacer: { flex: 1 },
});
