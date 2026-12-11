// Small preferences kept on the device, under the website's names.
import { useCallback, useSyncExternalStore } from 'react';

import { parseProductView, PRODUCT_VIEW_COOKIE, type ProductView } from '@/lib/product-view';
import { appStore } from '@/storage/kv';

/** Card or list view on product lists (the website's `product_view` cookie). */
const PRODUCT_VIEW_KEY = PRODUCT_VIEW_COOKIE;
/** The day the day-off notice was dismissed (the website's `closureNoticeSeen`, components/ink/closure-notice.tsx). */
const CLOSURE_SEEN_KEY = 'closureNoticeSeen';
/** The newest version whose "Update available" was dismissed (the app's own; the website has none). */
const UPDATE_DISMISSED_KEY = 'appUpdateDismissed';

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const announce = () => {
  for (const listener of listeners) listener();
};
appStore.subscribe(announce);

export function readProductView(): ProductView {
  return parseProductView(appStore.getString(PRODUCT_VIEW_KEY));
}

export function saveProductView(view: ProductView): void {
  appStore.set(PRODUCT_VIEW_KEY, view);
  announce();
}

/** The remembered card or list view, and its setter. */
export function useProductView(): [ProductView, (view: ProductView) => void] {
  const view = useSyncExternalStore(subscribe, readProductView, readProductView);
  return [view, useCallback((next: ProductView) => saveProductView(next), [])];
}

export function closureSeenOn(date: string): boolean {
  return appStore.getString(CLOSURE_SEEN_KEY) === date;
}

export function markClosureSeen(date: string): void {
  appStore.set(CLOSURE_SEEN_KEY, date);
  announce();
}

/** The day the day-off notice was last dismissed ('' when never), re-read when it changes. */
export function useClosureSeen(): string {
  const read = () => appStore.getString(CLOSURE_SEEN_KEY) ?? '';
  return useSyncExternalStore(subscribe, read, read);
}

/** Not now on "Update available": it isn't shown again for this version. */
export function markUpdateDismissed(version: string): void {
  appStore.set(UPDATE_DISMISSED_KEY, version);
  announce();
}

/** The version whose update prompt was dismissed ('' when none). */
export function useUpdateDismissed(): string {
  const read = () => appStore.getString(UPDATE_DISMISSED_KEY) ?? '';
  return useSyncExternalStore(subscribe, read, read);
}
