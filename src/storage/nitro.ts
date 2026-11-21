// Whether Nitro's native module (react-native-mmkv runs on it) is ready in this JS runtime.
// react-native-mmkv looks Nitro up while it is being imported; when that fails, the module is broken
// for the rest of the runtime. Asking first, with the non-throwing `TurboModuleRegistry.get`, lets the
// app keep using memory and try again later instead.
import { TurboModuleRegistry } from 'react-native';

export function nitroReady(): boolean {
  if ((globalThis as { NitroModulesProxy?: unknown }).NitroModulesProxy != null) return true;
  try {
    return TurboModuleRegistry.get('NitroModules') != null;
  } catch {
    return false;
  }
}
