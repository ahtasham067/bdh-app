import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';

import { __resetSessionForTests } from '@/auth/session';
import { AccountScreen } from '@/components/account/AccountScreen';
import { AboutScreen } from '@/components/shop/AboutScreen';
import { ContactScreen, faqSettingsOf } from '@/components/shop/ContactScreen';
import { StoresScreen } from '@/components/shop/StoresScreen';
import { OFFLINE_NOTHING } from '@/components/ui/States';
import { CONTACT_FAQ_IDS, faqEntries, faqText } from '@/lib/faq';
import { DEFAULT_STORE_HOURS, hoursNote, hoursRows } from '@/lib/store-hours';
import { outletAddress, STORE_CONTACT, STORE_OUTLETS } from '@/lib/store-contact';
import { HELP_PAGES, SITE_PAGES } from '@/navigation/links';
import { OFFLINE_MESSAGE } from '@/offline/reachability';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';
import { renderWithProviders, reply, serveApi, servedRequests } from '@/test/render';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
jest.mock('@/navigation/links', () => ({ ...jest.requireActual('@/navigation/links'), openSitePage: jest.fn(async () => {}), openExternal: jest.fn() }));
const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
const { openSitePage, openExternal } = jest.requireMock('@/navigation/links') as { openSitePage: jest.Mock; openExternal: jest.Mock };

beforeEach(() => {
  router.push.mockReset();
  openSitePage.mockClear();
  openExternal.mockClear();
});

afterEach(async () => {
  await act(async () => onlineManager.setOnline(true));
});

describe('Contact us', () => {
  const said = watchAnnouncements();
  const fill = async () => {
    await userEvent.type(screen.getByLabelText('Name, required'), 'Ali Raza');
    await userEvent.type(screen.getByLabelText('Email, required'), 'ali@example.com');
    await userEvent.type(screen.getByLabelText('Subject, required'), 'Bulk order for school');
    await userEvent.type(screen.getByLabelText('Message, required'), 'Do you deliver 50 notebooks?');
  };

  test('offline: Send message waits and the form says why', async () => {
    serveApi({});
    await renderWithProviders(<ContactScreen />);
    await fill();
    expect(screen.queryByText(OFFLINE_NOTHING)).toBeNull();
    await act(async () => onlineManager.setOnline(false));
    expect(screen.getByText(OFFLINE_NOTHING)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
    await settleAnnouncements();
    expect(said()).toEqual([`${OFFLINE_MESSAGE}. ${OFFLINE_NOTHING}`]);
    await act(async () => onlineManager.setOnline(true));
    expect(screen.queryByText(OFFLINE_NOTHING)).toBeNull();
  });

  test('every field is needed; sent, the server’s words and the form clears', async () => {
    serveApi({ 'POST /api/contact': { message: 'Your message has been sent successfully!' } });
    await renderWithProviders(<ContactScreen />);
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
    await fill();
    await userEvent.press(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Your message has been sent successfully!')).toBeOnTheScreen();
    await settleAnnouncements();
    expect(said()).toEqual(['Your message has been sent successfully!']);
    expect(servedRequests().find((request) => request.method === 'POST' && request.url.pathname === '/api/contact')?.body).toEqual({
      name: 'Ali Raza',
      email: 'ali@example.com',
      subject: 'Bulk order for school',
      message: 'Do you deliver 50 notebooks?',
    });
    expect(screen.getByLabelText('Name, required').props.value).toBe('');
    expect(screen.getByLabelText('Message, required').props.maxLength).toBe(5000);
  });

  test('the email service failing points to the phone; offline, Send waits but Call and WhatsApp work', async () => {
    serveApi({ 'POST /api/contact': reply(500, { message: 'Failed to send message' }) });
    await renderWithProviders(<ContactScreen />);
    await fill();
    await userEvent.press(screen.getByRole('button', { name: 'Send message' }));
    expect(
      await screen.findByText(`Your message couldn't be sent right now. Please try again later, or call or WhatsApp us on ${STORE_CONTACT.phoneDisplay}.`),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Name, required').props.value).toBe('Ali Raza');

    await act(async () => onlineManager.setOnline(false));
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
    await userEvent.press(screen.getByRole('button', { name: 'Call' }));
    expect(openExternal).toHaveBeenCalledWith(STORE_CONTACT.phoneHref);
    await userEvent.press(screen.getByRole('button', { name: 'WhatsApp' }));
    expect(openExternal).toHaveBeenCalledWith(STORE_CONTACT.whatsappUrl);
    // Each outlet's link, and the addresses' one.
    expect(screen.getAllByText('Open in Google Maps')).toHaveLength(STORE_OUTLETS.length + 1);
  });

  // The server's settings as it sends them: onlinePayments is an object, which the answers never read as it is.
  const SETTINGS = {
    freeDeliveryThreshold: 4000,
    minimumOrderAmount: 0,
    storeHours: DEFAULT_STORE_HOURS,
    onlinePayments: { enabled: false, provider: 'payfast', mode: 'sandbox', methods: [], timeoutMinutes: 30 },
  };

  test('how to pay follows the switches: online payment named only while checkout offers it', async () => {
    const onlinePayments = { ...SETTINGS.onlinePayments, enabled: true, methods: ['payfast_card'] };
    serveApi({ '/api/settings': { ...SETTINGS, onlinePayments }, '/api/app/config': { flags: { onlinePayments: true } } });
    await renderWithProviders(<ContactScreen />);
    expect(await screen.findByText(/pay online at checkout/)).toBeOnTheScreen();
  });

  test('the website’s contact page: the lead, the hours with their note, the email, the addresses, its four questions', async () => {
    serveApi({ '/api/settings': SETTINGS });
    await renderWithProviders(<ContactScreen />);
    expect(screen.getByText(/Reach out to our store for inquiries, orders, or any questions about our products\./)).toBeOnTheScreen();
    expect(await screen.findByText(hoursNote(DEFAULT_STORE_HOURS))).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: STORE_CONTACT.email })).toBeOnTheScreen();
    for (const outlet of STORE_OUTLETS) expect(screen.getByText(outletAddress(outlet))).toBeOnTheScreen();

    const expected = faqEntries({ settings: faqSettingsOf(SETTINGS) }).filter((entry) => CONTACT_FAQ_IDS.includes(entry.id));
    // The website's selection (app/contact/page.tsx): the four, in the FAQ page's order.
    expect(expected.map((entry) => entry.id).sort()).toEqual([...CONTACT_FAQ_IDS].sort());
    for (const entry of expected) {
      expect(screen.getByText(entry.question)).toBeOnTheScreen();
      expect(screen.getByText(faqText(entry))).toBeOnTheScreen();
    }
    expect(screen.getAllByTestId(/^faq-/).map((card) => card.props.testID)).toEqual(expected.map((entry) => `faq-${entry.id}`));
    // Online payment off: cash on delivery.
    expect(screen.getByText(/Online orders are cash on delivery/)).toBeOnTheScreen();
    expect(screen.queryByText(/pay online at checkout/)).toBeNull();
    // The site's name from EXPO_PUBLIC_SITE_URL (https://www.example.com in the tests).
    expect(screen.getByText(/Right here at example\.com,/)).toBeOnTheScreen();
    // Call and WhatsApp once (the screen's own buttons); the card adds the phone and email only.
    expect(screen.getAllByRole('button', { name: 'Call' })).toHaveLength(1);

    await userEvent.press(screen.getByRole('link', { name: 'See all questions about ordering' }));
    expect(openSitePage).toHaveBeenCalledWith(SITE_PAGES.faq);
    await userEvent.press(screen.getByRole('link', { name: STORE_CONTACT.email }));
    expect(openExternal).toHaveBeenCalledWith(STORE_CONTACT.emailHref);
  });

  test('the answers quote amounts only when both came; never online payments', () => {
    expect(faqSettingsOf(undefined)).toBeNull();
    expect(faqSettingsOf({ freeDeliveryThreshold: 4000 })).toBeNull();
    expect(faqSettingsOf({ ...SETTINGS } as never)).toEqual({ freeDeliveryThreshold: 4000, minimumOrderAmount: 0, storeHours: DEFAULT_STORE_HOURS });
  });

  test('settings not loaded: the screen still shows the general answers', async () => {
    serveApi({ '/api/settings': reply(500, {}) });
    await renderWithProviders(<ContactScreen />);
    await waitFor(() => expect(servedRequests().some((request) => request.url.pathname === '/api/settings')).toBe(true));
    await act(async () => {});
    const general = faqEntries({ settings: null }).filter((entry) => CONTACT_FAQ_IDS.includes(entry.id));
    for (const entry of general) expect(await screen.findByText(faqText(entry))).toBeOnTheScreen();
  });
});

test('Stores and hours: the outlets, the hours from the settings, Call and WhatsApp', async () => {
  serveApi({ '/api/settings': { storeHours: DEFAULT_STORE_HOURS } });
  await renderWithProviders(<StoresScreen />);
  expect(screen.getByText('Visit or call us. Three outlets in Sahiwal.')).toBeOnTheScreen();
  expect(screen.getByText(STORE_OUTLETS[0].name)).toBeOnTheScreen();
  const [first] = hoursRows(DEFAULT_STORE_HOURS);
  expect(await screen.findByText(first.label)).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Chat on WhatsApp' }));
  expect(openExternal).toHaveBeenCalledWith(STORE_CONTACT.whatsappUrl);
});

test('About BDH: the website’s own words and the Help pages', async () => {
  serveApi({ '/api/settings': {} });
  await renderWithProviders(<AboutScreen />);
  expect(screen.getByRole('header', { name: 'Bharawan Di Hatti' })).toBeOnTheScreen();
  expect(screen.getByText('Kids, Toys & Stationery')).toBeOnTheScreen();
  expect(screen.getByText(/Everything on your school and office list/)).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('link', { name: 'Return & refund policy' }));
  expect(openSitePage).toHaveBeenCalledWith('/return-policy');
});

test('the Help pages: the website footer’s seven, in its order, each opening its page', async () => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  __resetSessionForTests();
  serveApi({});
  await renderWithProviders(<AccountScreen />);
  const labels = ['How to order', 'Track your order', 'FAQ', 'Shipping policy', 'Return & refund policy', 'Privacy policy', 'Terms & conditions'];
  expect(HELP_PAGES.map((entry) => entry.label)).toEqual(labels);
  for (const label of labels) await userEvent.press(screen.getByRole('link', { name: label }));
  expect(openSitePage.mock.calls.map(([path]) => path)).toEqual([
    '/how-to-order',
    '/track',
    '/faq',
    '/shipping-policy',
    '/return-policy',
    '/privacy-policy',
    '/terms',
  ]);
});

test('the Account tab opens the shop’s screens', async () => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  __resetSessionForTests();
  serveApi({});
  await renderWithProviders(<AccountScreen />);
  await userEvent.press(screen.getByRole('button', { name: 'Stores and hours' }));
  await userEvent.press(screen.getByRole('button', { name: 'Contact us' }));
  await userEvent.press(screen.getByRole('button', { name: 'About BDH' }));
  expect(router.push.mock.calls.map(([path]) => path)).toEqual(['/stores', '/contact', '/about']);
  await userEvent.press(screen.getByRole('link', { name: 'Rate us on Google' }));
  expect(openExternal).toHaveBeenCalledWith(STORE_CONTACT.reviewUrl);
});
