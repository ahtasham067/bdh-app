// The options sheet (SCREENS_AND_FLOWS "Options sheet", design 11; the website's options-dialog.tsx):
// a card's quick-add, when the product needs a choice, opens the product's cover, name and price and
// then the product screen's picker. It opens on the listed product and refreshes it (stock changes)
// from the API; a listed product without its sizes waits for them ("Loading options...").
import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { fetchProductById, type CatalogProduct } from '@/api/catalog';
import { userMessage } from '@/api/errors';
import { OptionsContext, type OptionsRequest } from '@/components/product/optionsContext';
import { priceLabel } from '@/components/product/ProductPrice';
import { ProductImage } from '@/components/product/ProductImage';
import { AddRow, PickerChoices } from '@/components/product/PurchasePicker';
import { usePurchase } from '@/components/product/usePurchase';
import { Button } from '@/components/ui/Button';
import { Notice, noticeText } from '@/components/ui/Notice';
import { Sheet, type SheetHandle } from '@/components/ui/Sheet';
import { choiceLabel, type ProductJson } from '@/lib/client/purchase';
import { useTextScale } from '@/theme/textScale';
import { type } from '@/theme/type';
import { colors } from '@/theme/tokens';

const LOAD_OPTIONS = { action: 'load the options of this product' };

/** Whether a listed product already carries everything the picker needs (its sizes, when it has some). */
const complete = (product: ProductJson) => !product.hasSizes || Array.isArray(product.sizes);

function Picker({ product, color, onAdded }: { product: ProductJson; color?: string | null; onAdded: () => void }) {
  const purchase = usePurchase(product, { initialColor: color, onAdded });
  return (
    <>
      <PickerChoices purchase={purchase} layout="sheet" />
      <View style={styles.addRow}>
        <AddRow purchase={purchase} size="lg" />
      </View>
    </>
  );
}

function OptionsContent({ request, onAdded }: { request: OptionsRequest; onAdded: () => void }) {
  const { product, index = 0, color } = request;
  const listedComplete = complete(product);
  // Listed data is enough to choose from; the error matters only when there is nothing to show.
  const fresh = useQuery({
    queryKey: ['options', product.id],
    queryFn: ({ signal }) => fetchProductById(product.id, { signal }),
    staleTime: 0,
    gcTime: 60 * 1000,
    retry: false,
  });
  const { nameLines } = useTextScale();
  const loaded: CatalogProduct | null = fresh.data ?? (listedComplete ? product : null);
  return (
    <View style={styles.content}>
      <View style={styles.head}>
        <ProductImage name={product.name} category={product.category} image={product.image} index={index} points={64} iconSize={34} style={styles.cover} />
        <View style={styles.grow}>
          <Text style={type.name} numberOfLines={nameLines}>
            {product.name}
          </Text>
          <Text style={type.price}>{priceLabel(loaded ?? product)}</Text>
        </View>
      </View>
      {fresh.isError && !loaded ? (
        <Notice tone="error" announce={userMessage(fresh.error, LOAD_OPTIONS)}>
          {/* In a Text: React Native refuses a bare string beside the button. */}
          <Text style={noticeText}>{userMessage(fresh.error, LOAD_OPTIONS)}</Text>
          <Button label="Try again" tone="text" onPress={() => void fresh.refetch()} />
        </Notice>
      ) : !loaded ? (
        <Text style={[type.body, styles.loading]}>Loading options...</Text>
      ) : (
        <Picker key={`${loaded.id}-${fresh.dataUpdatedAt}`} product={loaded} color={color} onAdded={onAdded} />
      )}
    </View>
  );
}

/** Gives every card under it the options sheet (one sheet for the whole app). */
export function OptionsSheetProvider({ children }: { children: ReactNode }) {
  const sheet = useRef<SheetHandle>(null);
  const [request, setRequest] = useState<(OptionsRequest & { opened: number }) | null>(null);
  const open = useCallback((next: OptionsRequest) => {
    setRequest({ ...next, opened: Date.now() });
    // The sheet presents once the request is in place.
    requestAnimationFrame(() => sheet.current?.open());
  }, []);
  const value = useMemo(() => open, [open]);
  const title = request
    ? choiceLabel(request.product, { colorChosen: Boolean(request.color && request.product.colors?.some((entry) => entry.name === request.color)) })
    : '';
  return (
    <OptionsContext.Provider value={value}>
      {children}
      <Sheet ref={sheet} title={title} onClose={() => setRequest(null)} testID="options-sheet">
        {request ? (
          <OptionsContent
            key={`${request.product.id}-${request.opened}`}
            request={request}
            onAdded={() => {
              sheet.current?.close();
              request.onAdded?.();
            }}
          />
        ) : null}
      </Sheet>
    </OptionsContext.Provider>
  );
}

const styles = StyleSheet.create({
  content: { gap: 18 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cover: { width: 64, height: 64, borderRadius: 16 },
  grow: { flex: 1, gap: 2 },
  loading: { textAlign: 'center', paddingVertical: 24, color: colors.inkMuted },
  addRow: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 14 },
});
