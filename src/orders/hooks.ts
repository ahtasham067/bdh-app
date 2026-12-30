// My orders and one order's details, saved on the phone while logged in (cachePolicy: `orders`, the
// last 20; `my-order`, 20 newest) and forgotten on logout (src/auth/accountData.ts).
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';

import { fetchCustomerOrder, type OrderDetails } from '@/api/checkout';
import { fetchOrders, type OrdersPage } from '@/api/orders';
import { FAMILIES } from '@/offline/cachePolicy';

export const orderKeys = {
  list: () => ['orders'] as const,
  one: (id: string) => ['my-order', id] as const,
};

/** An order changed (a push, its payment): asked again wherever it is shown. */
export function refreshOrders(client: QueryClient, id: string): void {
  void client.invalidateQueries({ queryKey: orderKeys.one(id) });
  void client.invalidateQueries({ queryKey: ['order', id] });
  void client.invalidateQueries({ queryKey: orderKeys.list() });
}

export function useMyOrders(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: orderKeys.list(),
    queryFn: ({ pageParam, signal }) => fetchOrders(pageParam, { signal }),
    initialPageParam: 1,
    getNextPageParam: (last: OrdersPage) => (last.page < last.totalPages ? last.page + 1 : undefined),
    enabled,
    staleTime: FAMILIES.orders.staleTime,
  });
}

/** One order; while it loads, the copy from My orders shows (it has everything but the pickup outlet). */
export function useMyOrder(id: string, enabled: boolean) {
  const client = useQueryClient();
  return useQuery<OrderDetails>({
    queryKey: orderKeys.one(id),
    queryFn: ({ signal }) => fetchCustomerOrder(id, { signal }),
    enabled: enabled && Boolean(id),
    staleTime: FAMILIES['my-order'].staleTime,
    placeholderData: () =>
      client
        .getQueryData<InfiniteData<OrdersPage>>(orderKeys.list())
        ?.pages.flatMap((page) => page.orders)
        .find((order: OrderDetails) => order.id === id),
  });
}
