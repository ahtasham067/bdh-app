// The checkout's queries. None of them is saved on the phone (src/offline/cachePolicy.ts saves only the
// catalog families): quotes, places, orders, addresses and the profile live in memory only.
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fetchAddresses, fetchCustomerOrder, fetchGuestOrder, fetchMe, fetchQuote, quoteRequest, searchPlaces, type QuoteOptions } from '@/api/checkout';
import { SEARCH_DELAY_MS, useDebounced } from '@/api/queries';
import type { CartLine } from '@/cart/cart';
import { useOnline } from '@/offline/network';

/** How long the cart rests before it is priced again (the website's use-cart-quote.ts). */
export const QUOTE_DELAY_MS = 250;

export const checkoutKeys = {
  quote: (request: string) => ['quote', request] as const,
  me: () => ['me'] as const,
  addresses: () => ['addresses'] as const,
  places: (q: string, session: string) => ['places', q, session] as const,
  order: (id: string, guest: boolean) => ['order', id, guest] as const,
};

/**
 * The cart priced by the server, again 250 ms after the cart, the pin or the delivery option last
 * changed; an older answer is dropped (its request aborted) and the last one stays shown meanwhile.
 * Offline nothing is asked: the cart shows the prices it was saved with.
 */
export function useCartQuote(lines: CartLine[], options: QuoteOptions = {}) {
  const online = useOnline();
  const request = JSON.stringify(quoteRequest(lines, options));
  const settled = useDebounced(request, QUOTE_DELAY_MS);
  return useQuery({
    queryKey: checkoutKeys.quote(settled),
    queryFn: ({ signal }) => fetchQuote(lines, options, { signal }),
    enabled: online && lines.length > 0 && settled === request,
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 60 * 1000,
  });
}

/** The logged-in customer, to fill in the form. */
export function useMe(enabled: boolean) {
  return useQuery({ queryKey: checkoutKeys.me(), queryFn: ({ signal }) => fetchMe({ signal }), enabled, staleTime: 60 * 1000 });
}

/** The customer's saved addresses (newest first). */
export function useAddresses(enabled: boolean) {
  return useQuery({ queryKey: checkoutKeys.addresses(), queryFn: ({ signal }) => fetchAddresses({ signal }), enabled, staleTime: 0 });
}

/** Place suggestions 300 ms after typing rests, from 2 characters, within one search session. */
export function usePlaceSuggestions(term: string, session: string) {
  const online = useOnline();
  const q = useDebounced(term.trim(), SEARCH_DELAY_MS);
  return useQuery({
    queryKey: checkoutKeys.places(q, session),
    queryFn: ({ signal }) => searchPlaces(q, session, { signal }),
    enabled: online && q.length >= 2 && q.length <= 100,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

/** An order for its confirmation: a guest's with the link's token, a customer's with the session. */
export function useOrder(id: string, guestToken: string | null | undefined, ready: boolean) {
  return useQuery({
    queryKey: checkoutKeys.order(id, Boolean(guestToken)),
    queryFn: ({ signal }) => (guestToken ? fetchGuestOrder(id, guestToken, { signal }) : fetchCustomerOrder(id, { signal })),
    enabled: ready && Boolean(id),
    staleTime: 60 * 1000,
  });
}
