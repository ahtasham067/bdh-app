// Jest set-up for every test: in-memory stand-ins for the native modules the app uses.
// react-native-mmkv mocks itself under Jest (createMockMMKV).

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
    __reset: () => store.clear(),
  };
});

jest.mock('@react-native-community/netinfo', () => require('@react-native-community/netinfo/jest/netinfo-mock.js'));

// react-native-mmkv loads its native (Nitro) module on import: an in-memory store instead.
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    const store = new Map<string, string | number | boolean>();
    return {
      set: (key: string, value: string | number | boolean) => store.set(key, value),
      getString: (key: string) => {
        const value = store.get(key);
        return typeof value === 'string' ? value : undefined;
      },
      remove: (key: string) => store.delete(key),
      contains: (key: string) => store.has(key),
      getAllKeys: () => [...store.keys()],
      clearAll: () => store.clear(),
    };
  },
}));

// The real Sentry SDK keeps timers alive between tests; the app's code only needs these calls.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  wrap: (component: unknown) => component,
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(() => 'event-id'),
  captureMessage: jest.fn(() => 'event-id'),
  setUser: jest.fn(),
  setTags: jest.fn(),
}));

// Nitro is "ready" under Jest, so the stores use the MMKV stand-in above (src/storage/kv.ts).
jest.mock('@/storage/nitro', () => ({ nitroReady: () => true }));

// findBy… and waitFor wait up to 5 s: a busy machine can take longer than the default 1 s to render.
require('@testing-library/react-native').configure({ asyncUtilTimeout: 5000 });

// The bottom sheet draws its content in place (no animation) and FlashList measures a 400 × 900 screen.
jest.mock('@gorhom/bottom-sheet', () => require('@gorhom/bottom-sheet/mock'));
require('@shopify/flash-list/jestSetup');

// Gesture Handler's test setup (its gestures do nothing under Jest).
require('react-native-gesture-handler/jestSetup');

// Reanimated, as far as the app uses it (the large view's zoom): values and styles apply at once.
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const createAnimatedComponent = (component: unknown) => component;
  return {
    __esModule: true,
    default: { View, createAnimatedComponent },
    createAnimatedComponent,
    isSharedValue: () => false,
    useEvent: () => () => {},
    useHandler: () => ({ context: {}, doDependenciesDiffer: false, useWeb: true }),
    useComposedEventHandler: () => () => {},
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
    useReducedMotion: () => false,
  };
});

// expo's uuid.v4 calls the platform's generator (globalThis.expo.uuidv4): Node's under Jest.
{
  const holder = globalThis as unknown as { expo?: { uuidv4?: () => string } };
  holder.expo = holder.expo ?? {};
  holder.expo.uuidv4 = () => require('node:crypto').randomUUID();
}

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

// expo-notifications: the permission, the push token, the tap that launched the app and the listeners,
// in memory (src/test/push.ts types them for the tests).
jest.mock('expo-notifications', () => {
  const fresh = () => ({
    permission: { status: 'undetermined', granted: false, canAskAgain: true, expires: 'never' } as Record<string, unknown>,
    answer: { status: 'denied', granted: false, canAskAgain: true, expires: 'never' } as Record<string, unknown>,
    token: 'ExponentPushToken[test-phone-0001]',
    tokenError: null as Error | null,
    last: null as unknown,
  });
  type MockListener = (mockValue: unknown) => void;
  const state = fresh();
  const listeners = { token: new Set<MockListener>(), response: new Set<MockListener>(), received: new Set<MockListener>() };
  const subscribe = (set: Set<MockListener>) =>
    jest.fn((listener: MockListener) => {
      set.add(listener);
      return { remove: () => set.delete(listener) };
    });
  return {
    AndroidImportance: { UNKNOWN: 0, UNSPECIFIED: 1, NONE: 2, MIN: 3, LOW: 4, DEFAULT: 5, HIGH: 6, MAX: 7 },
    IosAuthorizationStatus: { NOT_DETERMINED: 0, DENIED: 1, AUTHORIZED: 2, PROVISIONAL: 3, EPHEMERAL: 4 },
    DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
    setNotificationChannelAsync: jest.fn(async () => null),
    getPermissionsAsync: jest.fn(async () => state.permission),
    requestPermissionsAsync: jest.fn(async () => {
      state.permission = state.answer;
      return state.permission;
    }),
    getExpoPushTokenAsync: jest.fn(async () => {
      if (state.tokenError) throw state.tokenError;
      return { type: 'expo', data: state.token };
    }),
    addPushTokenListener: subscribe(listeners.token),
    addNotificationResponseReceivedListener: subscribe(listeners.response),
    addNotificationReceivedListener: subscribe(listeners.received),
    getLastNotificationResponse: jest.fn(() => state.last),
    clearLastNotificationResponse: jest.fn(() => {
      state.last = null;
    }),
    setNotificationHandler: jest.fn(),
    scheduleNotificationAsync: jest.fn(async () => 'local-notification'),
    __state: state,
    __reset: () => {
      Object.assign(state, fresh());
      for (const set of Object.values(listeners)) set.clear();
      jest.clearAllMocks();
    },
    __emitToken: (data: string) => listeners.token.forEach((listener) => listener({ type: 'android', data })),
    __emitResponse: (response: unknown) => listeners.response.forEach((listener) => listener(response)),
    __emitReceived: (notification: unknown) => listeners.received.forEach((listener) => listener(notification)),
  };
});

// Accessibility (NON_FUNCTIONAL "Accessibility", TEST_PLAN "Accessibility"): after every test that
// rendered a screen, each control a screen reader reaches must have a name, a role and a 48 × 48 touch
// target (src/test/a11y.ts). Then the rendered tree is cleaned up (RNTL's auto cleanup is off,
// jest.env.ts, so the audit sees the screen as the test left it).
afterEach(async () => {
  const { cleanup } = jest.requireActual<typeof import('@testing-library/react-native')>('@testing-library/react-native');
  const { renderedA11yProblems } = jest.requireActual<typeof import('@/test/a11y')>('@/test/a11y');
  const problems = renderedA11yProblems();
  await cleanup();
  expect(problems).toEqual([]);
});
