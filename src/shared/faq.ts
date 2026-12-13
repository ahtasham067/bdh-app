// Vendored from bdh lib/faq.ts at 0edb15e: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { BRAND } from '@/lib/brand';
import { formatCurrency } from '@/lib/currency';
import { PICKUP_OUTLET } from '@/lib/delivery-type';
import { ORDER_TUTORIAL_PATH } from '@/lib/order-tutorial';
import { REFUND_DAYS, RETURN_POLICY_PATH, RETURN_WINDOW_DAYS } from '@/lib/return-policy';
import { siteUrl } from '@/lib/site';
import { STORE_CONTACT } from '@/lib/store-contact';
import { DEFAULT_STORE_HOURS, hoursNote, hoursRows, type StoreHours } from '@/lib/store-hours';

// The /faq page: questions people ask about buying stationery in Sahiwal, each answered directly in
// its first line or two (what search engines and AI assistants quote), then any detail. Only facts
// the site really has: the store's contact details and hours (lib/store-contact.ts), the return policy
// the owner confirmed, and the free-delivery amount and minimum order the admin sets (read per
// request, so the answers change with the settings). The page's FAQPage JSON-LD uses the same text.

export const FAQ_PATH = '/faq';

export interface FaqEntry {
  id: string;
  question: string;
  /** The direct answer: one or two sentences. */
  answer: string;
  /** Detail after the answer, shown and marked up with it. */
  more?: string;
  link?: { href: string; label: string; external?: boolean };
}

/** What the admin sets that the answers quote (GET /settings); null when they couldn't be loaded. */
export interface FaqSettings {
  /** Items subtotal from which delivery is free (0: never). */
  freeDeliveryThreshold: number;
  minimumOrderAmount: number;
  /** The opening hours the admin set (Store → Store hours); the defaults when not given. */
  storeHours?: StoreHours;
  /** Online payment at checkout (PayFast: card or bank account, Easypaisa, JazzCash) is set up. */
  onlinePayments?: boolean;
}

/** How customers can pay: cash on delivery, and online too while the shop has PayFast set up. */
export function payment(settings: FaqSettings | null | undefined): Pick<FaqEntry, 'answer' | 'more'> {
  if (settings?.onlinePayments) {
    return {
      answer: 'Yes. Pay cash on delivery, or pay online at checkout with a bank card or bank account, Easypaisa or JazzCash.',
      more: 'Online payments go through PayFast’s secure page: your card and wallet details are never entered on our site.',
    };
  }
  return {
    answer: 'Yes. Online orders are cash on delivery: you pay when your order arrives.',
    more: 'For WhatsApp and phone orders, and in the shop, you can also pay with Easypaisa or JazzCash.',
  };
}

/** "How fast": delivery within 7 days (the shop's promise, whichever courier service carries it); pickup. */
export function deliverySpeed(): Pick<FaqEntry, 'answer' | 'more'> {
  return {
    answer: 'Delivery arrives within 7 days.',
    more: `Or pick up your order from ${PICKUP_OUTLET.name} in ${PICKUP_OUTLET.area}, Sahiwal, free: we call you when it is ready.`,
  };
}

export interface FaqFacts {
  settings?: FaqSettings | null;
  /** The live category names. */
  categories?: string[] | null;
}

const positive = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** "example.com": the site's address as people type it. */
const siteName = () => new URL(siteUrl()).host.replace(/^www\./, '');

const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

/** "Three outlets in Sahiwal: Outlet 1 in Urdu Bazar, …": the outlets (lib/store-contact.ts) in a sentence. */
function outletsSentence(): string {
  const outlets = STORE_CONTACT.outlets.map((outlet) => `${outlet.name} in ${outlet.area}`);
  const list = outlets.length > 1 ? `${outlets.slice(0, -1).join(', ')} and ${outlets[outlets.length - 1]}` : outlets.join('');
  return `${COUNT_WORDS[outlets.length] ?? outlets.length} outlet${outlets.length === 1 ? '' : 's'} in Sahiwal: ${list}`;
}

export function deliveryCharge(settings: FaqSettings | null | undefined): Pick<FaqEntry, 'answer' | 'more'> {
  const free = positive(settings?.freeDeliveryThreshold) ? `Orders of ${formatCurrency(settings!.freeDeliveryThreshold)} or more are delivered free. ` : '';
  return {
    answer: 'It depends on your city and your order’s weight: the checkout shows the delivery charge before you place your order.',
    more: `${free}Pickup from our shop is free.`,
  };
}

export function deliveryArea(): Pick<FaqEntry, 'answer' | 'more'> {
  return {
    answer: 'Anywhere in Pakistan, by courier, cash on delivery.',
    more: `Choose your city and enter your address at checkout; the delivery charge shows before you order. In Sahiwal you can also pick up from ${PICKUP_OUTLET.name}, ${PICKUP_OUTLET.area}.`,
  };
}

export function minimumOrder(settings: FaqSettings | null | undefined): Pick<FaqEntry, 'answer' | 'more'> {
  if (!settings) return { answer: 'The cart and checkout tell you if your order is below the minimum amount.' };
  if (!positive(settings.minimumOrderAmount)) return { answer: 'No. You can order any amount online.' };
  return {
    answer: `Yes: online orders need at least ${formatCurrency(settings.minimumOrderAmount)} of products, before delivery.`,
    more: 'The cart shows how much more to add.',
  };
}

function categoryList(categories: string[] | null | undefined): string | undefined {
  const names = (categories ?? []).map((name) => name.trim()).filter(Boolean);
  return names.length > 0 ? `Our categories: ${names.join(', ')}.` : undefined;
}

/** The FAQ: 15 questions, answers first. */
export function faqEntries({ settings, categories }: FaqFacts = {}): FaqEntry[] {
  const hours = settings?.storeHours ?? DEFAULT_STORE_HOURS;
  const note = hoursNote(hours);
  const categoriesLine = categoryList(categories);

  return [
    {
      id: 'buy-online',
      question: 'Where can I buy stationery online in Sahiwal?',
      answer: `Right here at ${siteName()}, the online shop of ${BRAND.name} in Sahiwal.`,
      more: 'Add products to your cart and check out, or order on WhatsApp, by phone or in the shop.',
      link: { href: ORDER_TUTORIAL_PATH, label: 'Watch how to order' },
    },
    {
      id: 'location',
      question: `Where is ${BRAND.name} in Sahiwal?`,
      answer: `${outletsSentence()}.`,
      more: `Call or WhatsApp ${STORE_CONTACT.phoneDisplay} if you need directions.`,
      link: { href: STORE_CONTACT.directionsUrl, label: 'Get directions on Google Maps', external: true },
    },
    {
      id: 'timings',
      question: 'What are your shop timings? Are you open on Friday?',
      answer: `${hoursRows(hours)
        .map((row) => `${row.label}, ${row.value}`)
        .join('. ')}.`,
      ...(note && { more: note }),
    },
    {
      id: 'delivery-speed',
      question: 'How fast do you deliver stationery to homes in Sahiwal?',
      ...deliverySpeed(),
    },
    {
      id: 'delivery-area',
      question: 'Where do you deliver? Do you deliver outside Sahiwal?',
      ...deliveryArea(),
    },
    {
      id: 'delivery-charge',
      question: 'How much is the delivery charge in Sahiwal?',
      ...deliveryCharge(settings),
    },
    {
      id: 'minimum-order',
      question: 'Is there a minimum order amount?',
      ...minimumOrder(settings),
    },
    {
      id: 'payment',
      question: 'Can I pay cash on delivery?',
      ...payment(settings),
    },
    {
      id: 'whatsapp',
      question: 'Can I order stationery on WhatsApp?',
      answer: `Yes. Send your list, or a photo of your school’s list, to ${STORE_CONTACT.phoneDisplay} on WhatsApp and we reply with the total.`,
      more: 'We deliver it to your door and you pay cash on delivery.',
      link: { href: STORE_CONTACT.whatsappUrl, label: 'Chat on WhatsApp', external: true },
    },
    {
      id: 'account',
      question: 'Do I need an account to order online?',
      answer: 'No. Check out as a guest with your name, phone number and address.',
      more: 'With a free account, your orders are listed under Your Orders.',
    },
    {
      id: 'delivery-time',
      question: 'Can I choose a delivery time?',
      answer: 'Not online: delivery arrives within 7 days. For a pickup, we call you when your order is ready to collect.',
      more: 'On the shop’s days off, the website shows a notice and takes no orders.',
    },
    {
      id: 'products',
      question: 'What toys, stationery and school supplies do you sell?',
      answer: 'Toys, school, office and art supplies and everyday essentials: pens, pencils, notebooks, paper, files and more.',
      ...(categoriesLine && { more: categoriesLine }),
      link: { href: '/products', label: 'Browse all products' },
    },
    {
      id: 'prices',
      question: 'Can I see prices and stock before I order?',
      answer: 'Yes. Every product page shows the current price in rupees (PKR) and whether it is in stock.',
      more: 'Your cart and checkout check prices and stock again, so the total is always up to date.',
    },
    {
      id: 'returns',
      question: 'Can I return or exchange an item?',
      answer: `Yes, within ${RETURN_WINDOW_DAYS} days: the item must be unused, in its original packaging, with your order number or receipt.`,
      more: `Opened or used consumables, such as ink, glue and refills, can’t be returned. Choose an exchange or a refund: we refund the way you paid, within ${REFUND_DAYS} working days.`,
      link: { href: RETURN_POLICY_PATH, label: 'Read the return and refund policy' },
    },
    {
      id: 'out-of-stock',
      question: 'What if a product is out of stock?',
      answer: 'Message or call us to check when it will be back, or to pre-order it.',
      more: 'We’ll let you know as soon as it is back in stock.',
    },
  ];
}

/** An entry's whole text (the answer, then its detail): what the page shows and the JSON-LD says. */
export const faqText = (entry: FaqEntry) => (entry.more ? `${entry.answer} ${entry.more}` : entry.answer);

/** The questions the contact page shows, with a link to the rest. */
export const CONTACT_FAQ_IDS = ['buy-online', 'payment', 'delivery-speed', 'out-of-stock'];
