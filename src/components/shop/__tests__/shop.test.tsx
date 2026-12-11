import { act, screen, userEvent } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';

import { __resetSessionForTests } from '@/auth/session';
import { AccountScreen } from '@/components/account/AccountScreen';
import { AboutScreen } from '@/components/shop/AboutScreen';
import { ContactScreen } from '@/components/shop/ContactScreen';
import { StoresScreen } from '@/components/shop/StoresScreen';
import { DEFAULT_STORE_HOURS, hoursRows } from '@/lib/store-hours';
import { STORE_CONTACT, STORE_OUTLETS } from '@/lib/store-contact';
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
  const fill = async () => {
    await userEvent.type(screen.getByLabelText('Name, required'), 'Ali Raza');
    await userEvent.type(screen.getByLabelText('Email, required'), 'ali@example.com');
    await userEvent.type(screen.getByLabelText('Subject, required'), 'Bulk order for school');
    await userEvent.type(screen.getByLabelText('Message, required'), 'Do you deliver 50 notebooks?');
  };

  test('every field is needed; sent, the server’s words and the form clears', async () => {
    serveApi({ 'POST /api/contact': { message: 'Your message has been sent successfully!' } });
    await renderWithProviders(<ContactScreen />);
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
    await fill();
    await userEvent.press(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Your message has been sent successfully!')).toBeOnTheScreen();
    expect(servedRequests()[0].body).toEqual({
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
    expect(screen.getAllByText('Open in Google Maps')).toHaveLength(STORE_OUTLETS.length);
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
  await userEvent.press(screen.getByRole('link', { name: 'Return policy' }));
  expect(openSitePage).toHaveBeenCalledWith('/return-policy');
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
