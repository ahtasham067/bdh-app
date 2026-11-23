// Whether this build can draw Google's map (app.config.ts `extra.maps`: the build was made with a Maps
// SDK key). The Android SDK stops the app when its key is missing, so without one the checkout never
// draws the map: the order goes on with place search, the phone's location or no pin (the shop then
// confirms the delivery charge, SCREENS_AND_FLOWS "Checkout").
import Constants from 'expo-constants';
import { Platform } from 'react-native';

export function mapsAvailable(): boolean {
  const maps = (Constants.expoConfig?.extra as { maps?: { android?: boolean; ios?: boolean } } | undefined)?.maps;
  return Boolean(Platform.OS === 'ios' ? maps?.ios : maps?.android);
}
