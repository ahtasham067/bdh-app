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
  setUser: jest.fn(),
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

// The map (react-native-maps): plain views, so a test can find the map, the pin and the area.
jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');
  function MockMapView(props: Record<string, unknown>, ref: unknown) {
    React.useImperativeHandle(ref, () => ({ animateToRegion: jest.fn(), animateCamera: jest.fn(), getCamera: jest.fn(async () => ({ zoom: 13 })) }));
    return React.createElement(View, { testID: props.testID ?? 'map', accessibilityLabel: props.accessibilityLabel }, props.children);
  }
  const MapView = React.forwardRef(MockMapView);
  const Marker = (props: Record<string, unknown>) => React.createElement(View, { testID: 'map-pin', accessibilityLabel: props.title });
  const Circle = () => React.createElement(View, { testID: 'map-area' });
  return { __esModule: true, default: MapView, Marker, Circle, PROVIDER_GOOGLE: 'google' };
});

// The device's location: granted, at the shop's pin, unless a test says otherwise.
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3, High: 4 },
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true, canAskAgain: true })),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: 30.6682, longitude: 73.1114, accuracy: 20 } })),
}));

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
