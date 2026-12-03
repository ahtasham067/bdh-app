// The logged-in customer's orders (API_CONTRACT "Orders"): GET /api/orders, newest first, 10 a page.
// Guest orders are not listed (as on the website). One order's details: fetchCustomerOrder.
import { orderOf, type OrderDetails } from '@/api/checkout';
import { authApi, call } from '@/api/client';
import { UnexpectedResponseError } from '@/api/errors';

export const ORDERS_PER_PAGE = 10;

export interface OrdersPage {
  orders: OrderDetails[];
  page: number;
  totalPages: number;
}

export async function fetchOrders(page: number, { signal }: { signal?: AbortSignal } = {}): Promise<OrdersPage> {
  const data = (await call(authApi.GET('/api/orders', { params: { query: { page, perPage: ORDERS_PER_PAGE } }, signal }))) as {
    orders?: unknown;
    pagination?: { currentPage?: number; totalPages?: number };
  };
  if (!data || !Array.isArray(data.orders)) throw new UnexpectedResponseError('/api/orders', 'no orders list');
  return {
    orders: data.orders.map((order) => orderOf(order as Record<string, unknown>)),
    page: data.pagination?.currentPage ?? page,
    totalPages: data.pagination?.totalPages ?? page,
  };
}
