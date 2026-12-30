// The root: providers (Sentry, gestures, safe areas, the persisted query cache, the session, the
// online state), the splash while the fonts and the saved session load, then the tabs. Order updates
// (push) register at launch and follow logins (src/push/register.ts); a tapped one opens its order once
// the navigator is there (PushObserver), and in the foreground they show as banners. A payment that was
// under way when the app was closed opens again (PaymentObserver). The app is
// light only, phones only: on a tablet the content is centred and at most 600 dp wide.
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { markScreenReady } from '@/a11y/announce';
import { forgetAccountData, watchSession } from '@/auth/accountData';
import { loadSession, sessionStatus } from '@/auth/session';
import { useSessionStatus } from '@/auth/useSession';
import { BrandSplash } from '@/components/BrandSplash';
import { OptionsSheetProvider } from '@/components/product/OptionsSheet';
import { startNetworkWatch } from '@/offline/network';
import { configurePictureCache } from '@/offline/pictureCache';
import { createQueryClient, persistOptions } from '@/offline/queryClient';
import { watchConnectionNotices } from '@/offline/reachability';
import { registerDevTools } from '@/observability/devTools';
import { initSentry, wrapRoot } from '@/observability/sentry';
import { PaymentObserver } from '@/payments/PaymentObserver';
import { PushObserver, showPushesInForeground } from '@/push/PushObserver';
import { startPush } from '@/push/register';
import { useAppFonts } from '@/theme/fonts';
import { colors, maxContentWidth } from '@/theme/tokens';

void SplashScreen.preventAutoHideAsync();
initSentry();
startNetworkWatch();
watchConnectionNotices();
configurePictureCache();
void registerDevTools();
showPushesInForeground();

const queryClient = createQueryClient();
// Logging out forgets the customer's data; a session at launch is checked with GET /api/me.
watchSession(queryClient);
// Saved orders restored after the session was found gone are dropped too.
const forgetIfSignedOut = () => {
  if (sessionStatus() === 'signedOut') forgetAccountData(queryClient);
};

function RootLayout() {
  const fontsReady = useAppFonts();
  const session = useSessionStatus();

  useEffect(() => {
    void loadSession();
    void startPush();
  }, []);

  // Once the native splash has gone, what was to be announced meanwhile and still shows is said.
  const hideNativeSplash = useCallback(() => {
    void SplashScreen.hideAsync().then(markScreenReady, markScreenReady);
  }, []);

  // The native splash (the same tile) stays up until Nunito can be drawn.
  if (!fontsReady) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions} onSuccess={forgetIfSignedOut}>
          <StatusBar style="dark" />
          <BottomSheetModalProvider>
            <View style={styles.frame} onLayout={hideNativeSplash}>
              {session === 'loading' ? (
                <BrandSplash />
              ) : (
                <OptionsSheetProvider>
                  <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sky } }}>
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="products/[slug]" />
                    <Stack.Screen name="checkout" />
                    <Stack.Screen name="payment/[orderId]" />
                    <Stack.Screen name="+not-found" />
                  </Stack>
                  <PaymentObserver />
                  <PushObserver />
                </OptionsSheetProvider>
              )}
            </View>
          </BottomSheetModalProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default wrapRoot(RootLayout);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sky },
  frame: { flex: 1, width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
});
