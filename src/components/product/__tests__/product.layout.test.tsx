// Product cards, the product page, its options sheet and its large pictures on small, normal and large
// phones and at every text size (src/test/layout.ts).
import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { Pressable, ScrollView, Text } from 'react-native';

import { OptionsSheetProvider } from '@/components/product/OptionsSheet';
import { useOpenOptions } from '@/components/product/optionsContext';
import { ProductCard } from '@/components/product/ProductCard';
import { ProductGrid } from '@/components/product/ProductGrid';
import { appStore } from '@/storage/kv';
import { bulkBox, geometryBox, LONG, LONG_NAMES, markerSet, notebook, pencil, pictures, sketchPad } from '@/test/fixtures';
import { layoutOf, PHONES, problemsOnPhones, setPhone, type Box } from '@/test/layout';
import { renderWithProviders, serveApi } from '@/test/render';
import { space } from '@/theme/tokens';

import ProductScreen from '../../../../app/products/[slug]';

let mockSlug = '';
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ slug: mockSlug }),
  router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));

/** Every state a card has: on sale with a long name, plain, swatches, a size to choose, sold out, no price cut. */
const products = [
  { ...geometryBox, name: LONG.product, id: 70, price: '12500.0', sellingPrice: '18750.0' },
  notebook,
  pencil,
  markerSet,
  sketchPad,
  geometryBox,
];

beforeEach(() => {
  appStore.remove('cart');
  appStore.remove('wishlist');
});

test.each(['grid', 'list'] as const)(
  'the cards as a %s, before and after Add to cart: nothing cut or overlapping, on any phone',
  async (view) => {
    await render(
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg }}>
        <ProductGrid products={products} view={view} />
      </ScrollView>,
    );
    expect(await problemsOnPhones(LONG_NAMES)).toEqual({});
    await userEvent.press(screen.getByRole('button', { name: 'Add Red Notebook to cart' }));
    await userEvent.press(screen.getByRole('button', { name: `Add ${LONG.product} to cart` }));
    expect(screen.getAllByText('1 in cart')).toHaveLength(2);
    expect(await problemsOnPhones(LONG_NAMES)).toEqual({});
  },
  40_000,
);

test('the cards in the sideways row', async () => {
  await render(
    <ScrollView>
      <ScrollView horizontal>
        {products.map((product, index) => (
          <ProductCard key={product.id} product={product} index={index} layout="rail" />
        ))}
      </ScrollView>
    </ScrollView>,
  );
  await userEvent.press(screen.getByRole('button', { name: 'Add Red Notebook to cart' }));
  expect(await problemsOnPhones(LONG_NAMES)).toEqual({});
}, 30_000);

const openPage = async (slug: string, product: { id: number }) => {
  mockSlug = slug;
  serveApi({
    [`/api/products/by-slug/${slug}`]: {
      ...product,
      brand: { id: 4, name: 'Faber-Castell Creative Studio', slug: 'faber' },
      description: `- Smooth graphite\n- ${LONG.address}`,
    },
    [`/api/products/${product.id}/related`]: { data: [notebook, geometryBox] },
    '/api/settings': { freeDeliveryThreshold: 4000 },
  });
  await renderWithProviders(<ProductScreen />);
  await screen.findByTestId('related-products');
};

test.each([
  ['colors to choose', 'pencil', { ...pencil, name: LONG.product, images: pictures(5) }],
  [
    'sizes to choose',
    'marker-set',
    { ...markerSet, sizes: [{ id: 3, sizeName: 'Extra large (A3)', price: '12000.0', stock: 5, status: 'active' }, ...markerSet.sizes!] },
  ],
  ['single or bulk', 'eraser-box', bulkBox],
  ['sold out', 'sketch-pad', sketchPad],
])(
  'the product page, %s',
  async (_, slug, product) => {
    await openPage(slug, product);
    expect(await problemsOnPhones(LONG_NAMES)).toEqual({});
  },
  40_000,
);

test('Add to cart: beside the quantity while its widest words fit there on one line, else under it, and it never moves when they change', async () => {
  await openPage('pencil', pencil);
  const places = async (label: string) => {
    expect(screen.getByTestId('add-to-cart')).toHaveTextContent(label);
    expect(await problemsOnPhones()).toEqual({});
    const found: string[] = [];
    for (const phone of PHONES) {
      await setPhone(phone);
      const boxes = await layoutOf(phone);
      const add = boxes.find((box) => box.testID === 'add-to-cart')!;
      expect(boxes.find((box) => box.kind === 'text' && inside(box, add))!.lines).toEqual([label]);
      // To the page's edge, whichever side of the line it starts on.
      expect(Math.abs(add.x + add.width - (phone.width - space.lg))).toBeLessThanOrEqual(1);
      found.push(add.x > space.lg + 1 ? 'beside' : 'under');
    }
    return found;
  };
  const expected = ['under', 'under', 'under', 'beside', 'under', 'under', 'beside', 'beside', 'under'];
  expect(await places('Choose color')).toEqual(expected);
  await userEvent.press(screen.getByRole('button', { name: 'Blue' }));
  expect(await places('Add to cart')).toEqual(expected);
  await userEvent.press(screen.getByTestId('add-to-cart'));
  expect(await places('Added to cart')).toEqual(expected);
}, 60_000);

function inside(box: Box, ancestor: Box): boolean {
  for (let parent = box.parent; parent; parent = parent.parent) if (parent === ancestor) return true;
  return false;
}

test('the large pictures', async () => {
  await openPage('pencil', { ...pencil, images: pictures(5) } as typeof pencil);
  await act(async () => fireEvent(screen.getByTestId('product-gallery'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 320 } } }));
  await userEvent.press(screen.getByRole('imagebutton', { name: `${pencil.name}, image 1 of 5` }));
  expect(await problemsOnPhones()).toEqual({});
}, 30_000);

function Opener({ product }: { product: typeof markerSet }) {
  const open = useOpenOptions();
  return (
    <Pressable accessibilityRole="button" onPress={() => open({ product, index: 0, color: null })} style={{ height: 48 }}>
      <Text>Open</Text>
    </Pressable>
  );
}

test('the options sheet', async () => {
  const product = { ...markerSet, name: LONG.product };
  serveApi({ '/api/products/by-slug/marker-set': product, '/api/products/5': product });
  await renderWithProviders(
    <OptionsSheetProvider>
      <Opener product={product} />
    </OptionsSheetProvider>,
  );
  await userEvent.press(screen.getByRole('button', { name: 'Open' }));
  await screen.findByRole('button', { name: /^Large/ });
  expect(await problemsOnPhones(LONG_NAMES)).toEqual({});
}, 30_000);
