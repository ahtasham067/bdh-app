// Reanimated, as far as the app uses it (the large view's zoom): values and styles apply at once.
// jest.setup.ts puts it in place of `react-native-reanimated` and of the package's own
// `react-native-reanimated/mock`, which expo-router's renderRouter loads instead (that one can't load
// under Jest here: "[Reanimated] `setCSSEventHandler` is not available in JSReanimated", and
// renderRouter then falls back to an empty module, so a screen with the gallery couldn't render).
import { View } from 'react-native';

export const createAnimatedComponent = (component: unknown) => component;
export const isSharedValue = () => false;
export const useEvent = () => () => {};
export const useHandler = () => ({ context: {}, doDependenciesDiffer: false, useWeb: true });
export const useComposedEventHandler = () => () => {};
export const useSharedValue = (value: unknown) => ({ value });
export const useAnimatedStyle = (style: () => object) => style();
export const withTiming = (value: unknown) => value;
/** The system's Reduce Motion: off unless a test turns it on (`jest.mocked(useReducedMotion).mockReturnValue(true)`). */
export const useReducedMotion = jest.fn(() => false);

const Animated = { View, createAnimatedComponent };
export default Animated;
