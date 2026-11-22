// Opens the options sheet (the website's quick-add dialog) from any card: one sheet per screen tree,
// provided by OptionsSheetProvider (src/components/product/OptionsSheet.tsx).
import { createContext, useContext } from 'react';

import type { CatalogProduct } from '@/api/catalog';

export interface OptionsRequest {
  product: CatalogProduct;
  /** Grid position (the placeholder's tint). */
  index?: number;
  /** A color already picked on the card. */
  color?: string | null;
  /** Called once the product is in the cart. */
  onAdded?: () => void;
}

export const OptionsContext = createContext<(request: OptionsRequest) => void>(() => {});

export function useOpenOptions(): (request: OptionsRequest) => void {
  return useContext(OptionsContext);
}
