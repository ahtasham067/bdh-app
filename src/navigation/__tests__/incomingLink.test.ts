// The website's guest order link (`/order-confirmation/<id>#t=<token>`) opening the app: the token is kept in
// the secure store and never goes on to the router (src/navigation/incomingLink.ts).
import { getGuestToken, listGuestOrders, saveGuestToken } from '@/auth/session';
import { guestLinkVersion, LINK_SAVE_WAIT_MS, redirectSystemPath, subscribeToGuestLinks } from '@/navigation/incomingLink';

const secure = jest.requireMock('expo-secure-store') as { __reset: () => void; getItemAsync: jest.Mock; setItemAsync: jest.Mock };
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE'; // 43 characters, as the website's randomBytes(32) base64url
const OTHER = 'ZyXwVuTsRqPoNmLkJiHgFeDcBa9876543210-_ZyXwV';

beforeEach(() => {
  secure.__reset();
  jest.clearAllMocks();
});

const open = (path: string, initial = true) => redirectSystemPath({ path, initial });

describe('an order link with its token', () => {
  test.each([
    ['https://www.example.com/order-confirmation/131#t=' + TOKEN, 'https://www.example.com/order-confirmation/131'],
    ['bdh://order-confirmation/131#t=' + TOKEN, 'bdh://order-confirmation/131'],
    ['/order-confirmation/131#t=' + TOKEN, '/order-confirmation/131'],
    ['https://www.example.com/order-confirmation/131/?utm=x#t=' + TOKEN, 'https://www.example.com/order-confirmation/131/?utm=x'],
  ])('%s: the token is kept, the URL goes on without it', async (path, expected) => {
    expect(TOKEN).toHaveLength(43);
    await expect(open(path)).resolves.toBe(expected);
    expect(await getGuestToken('131')).toBe(TOKEN);
    // A link's order isn't one this phone's pushes follow.
    expect(await listGuestOrders()).toEqual([]);
  });

  test('a later link (the app already open) is handled the same way', async () => {
    await expect(open('bdh://order-confirmation/131#t=' + TOKEN, false)).resolves.toBe('bdh://order-confirmation/131');
    expect(await getGuestToken('131')).toBe(TOKEN);
  });

  test('a token already on the phone is never replaced', async () => {
    await saveGuestToken('131', OTHER);
    await expect(open('bdh://order-confirmation/131#t=' + TOKEN)).resolves.toBe('bdh://order-confirmation/131');
    expect(await getGuestToken('131')).toBe(OTHER);
    // The phone's own checkout order stays followed.
    expect(await listGuestOrders()).toEqual([{ orderId: '131', guestToken: OTHER }]);
  });

  test('listeners hear of it once it is handled', async () => {
    const heard = jest.fn();
    const stop = subscribeToGuestLinks(heard);
    const before = guestLinkVersion();
    await open('bdh://order-confirmation/131#t=' + TOKEN);
    stop();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(guestLinkVersion()).toBe(before + 1);
  });
});

describe('an order link whose token is not kept: the fragment is still dropped', () => {
  test.each([
    ['no t', 'bdh://order-confirmation/131#x=1', 'bdh://order-confirmation/131'],
    ['an empty fragment', 'bdh://order-confirmation/131#', 'bdh://order-confirmation/131'],
    ['a short token', 'bdh://order-confirmation/131#t=abc', 'bdh://order-confirmation/131'],
    ['a token with other characters', `bdh://order-confirmation/131#t=${TOKEN.slice(0, 42)}!`, 'bdh://order-confirmation/131'],
    ['an id that is not an order id', `https://www.example.com/order-confirmation/abc#t=${TOKEN}`, 'https://www.example.com/order-confirmation/abc'],
    ['a malformed fragment', 'bdh://order-confirmation/131#t=%E0%A4%A', 'bdh://order-confirmation/131'],
  ])('%s', async (_, path, expected) => {
    await expect(open(path)).resolves.toBe(expected);
    expect(secure.setItemAsync).not.toHaveBeenCalled();
  });
});

test.each([
  'https://www.example.com/products/gel-pen',
  'https://www.example.com/faq#delivery',
  'bdh://cart',
  'https://www.example.com/orders#t=' + TOKEN,
  'https://www.example.com/order-confirmation#t=' + TOKEN,
])('any other URL goes on unchanged: %s', async (path) => {
  await expect(open(path)).resolves.toBe(path);
  expect(secure.setItemAsync).not.toHaveBeenCalled();
});

test('a secure store that fails: the URL still goes on without the token', async () => {
  secure.getItemAsync.mockRejectedValueOnce(new Error('keystore'));
  await expect(open('bdh://order-confirmation/131#t=' + TOKEN)).resolves.toBe('bdh://order-confirmation/131');
});

test('a slow secure store never holds up the screen: the listener hears when it lands', async () => {
  jest.useFakeTimers();
  try {
    let finish: (value: string | null) => void = () => {};
    secure.getItemAsync.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const heard = jest.fn();
    const stop = subscribeToGuestLinks(heard);
    const result = open('bdh://order-confirmation/131#t=' + TOKEN);
    await jest.advanceTimersByTimeAsync(LINK_SAVE_WAIT_MS);
    await expect(result).resolves.toBe('bdh://order-confirmation/131');
    expect(heard).not.toHaveBeenCalled();
    finish(null);
    await jest.advanceTimersByTimeAsync(0);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(await getGuestToken('131')).toBe(TOKEN);
    stop();
  } finally {
    jest.useRealTimers();
  }
});

test('the route file hands every link to it', () => {
  expect(require('../../../app/+native-intent').redirectSystemPath).toBe(redirectSystemPath);
});
