// How an order reads (the website's lib/client/orders.ts at bdh faebcba, its pure part: that file also
// imports the browser's session for the admin's status change, so it can't be vendored as it is; keep
// these in step with it), and the status pills (the website's components/ink/pill.tsx and the app's
// design 22): Pending amber, Approved violet, On the way blue, Delivered green; cancelled is an unpaid
// online order whose time ran out, "Payment expired" (SCREENS_AND_FLOWS "My orders").
import type { PillTone } from '@/components/ui/Tag';

/** A stored status as the website knows it (older rows say `on_the_way`). */
export function normalizeOrderStatus(status: string | null | undefined): string {
  const value = (status || 'pending').toLowerCase();
  return value === 'on_the_way' ? 'on-the-way' : value;
}

const PAYMENT_METHODS: Record<string, string> = {
  cod: 'Cash on delivery',
  payfast_card: 'Card / bank account (PayFast)',
  payfast_easypaisa: 'Easypaisa (PayFast)',
  payfast_jazzcash: 'JazzCash (PayFast)',
};

export function paymentMethodLabel(method: string | null | undefined): string {
  if (!method) return 'Not specified';
  const key = method.toLowerCase();
  return (Object.hasOwn(PAYMENT_METHODS, key) ? PAYMENT_METHODS[key] : null) ?? method.charAt(0).toUpperCase() + method.slice(1);
}

const ORDER_TIME = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Asia/Karachi',
});

const ORDER_DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' });

/** "5 Jan 2026, 3:00 pm", in the shop's time zone (orders are stored in UTC). */
export function formatOrderTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : ORDER_TIME.format(date);
}

/** "5 Jan 2026", in the shop's time zone. */
export function formatOrderDay(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : ORDER_DAY.format(date);
}

/** The status pill: its words and colour; an unknown status shows as it is, with no colour of its own. */
export function statusPill(status: string | null | undefined): { label: string; tone: PillTone } {
  switch (normalizeOrderStatus(status)) {
    case 'pending':
      return { label: 'Pending', tone: 'amber' };
    case 'approved':
      return { label: 'Approved', tone: 'violet' };
    case 'on-the-way':
      return { label: 'On the way', tone: 'blue' };
    case 'delivered':
      return { label: 'Delivered', tone: 'green' };
    case 'cancelled':
      return { label: 'Payment expired', tone: 'rose' };
    default:
      return { label: String(status), tone: 'neutral' };
  }
}

/** "Leopards Courier · CN 123 · In transit": a booked parcel, as the website's order list says it. */
export function parcelLine(shipment: { courier?: string | null; trackingNumber?: string | null; status?: string | null }): string {
  return [shipment.courier, shipment.trackingNumber ? `CN ${shipment.trackingNumber}` : null, shipment.status].filter(Boolean).join(' · ');
}
