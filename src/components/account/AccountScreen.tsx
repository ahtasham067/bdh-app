// The Account tab (designs 28-account and 28b-account-logged-out; SCREENS_AND_FLOWS "Account"): the
// website header's Account menu and its footer's links. Logged in: the customer's name and contact
// details, then Account (My orders, Wishlist, Change password, Notifications, Log out), Shop, Help and
// Delete account. Logged out: "Log in to see your orders" with Log in and Create account, then Wishlist
// and Notifications (this phone's guest-order updates), Shop and Help. Notifications shows only while the
// server sends order updates (`flags.push`, its last answer kept on the phone: usePushOffered).
// When /api/me can't be loaded, the profile card is a message with Try again (offline: the offline line).
import { router } from 'expo-router';
import Bell from 'lucide-react-native/icons/bell';
import BookOpen from 'lucide-react-native/icons/book-open';
import Heart from 'lucide-react-native/icons/heart';
import Lock from 'lucide-react-native/icons/lock';
import LogOut from 'lucide-react-native/icons/log-out';
import Package from 'lucide-react-native/icons/package';
import Phone from 'lucide-react-native/icons/phone';
import Star from 'lucide-react-native/icons/star';
import Store from 'lucide-react-native/icons/store';
import UserRoundX from 'lucide-react-native/icons/user-round-x';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { logout } from '@/auth/account';
import { useSessionStatus } from '@/auth/useSession';
import { userMessage } from '@/api/errors';
import { useMe } from '@/checkout/hooks';
import { HelpMenu } from '@/components/account/HelpMenu';
import { ICON, MenuLabel, MenuList, MenuRow } from '@/components/account/Menu';
import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { LoadError, OFFLINE_NOTHING, Ring } from '@/components/ui/States';
import { STORE_CONTACT } from '@/lib/store-contact';
import { openExternal } from '@/navigation/links';
import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { useTextScale } from '@/theme/textScale';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';
import { usePushOffered } from '@/update/appConfig';
import { useWishlist } from '@/wishlist/wishlist';

export function AccountScreen() {
  const signedIn = useSessionStatus() === 'signedIn';
  const pushOffered = usePushOffered() === true;
  const wishlistCount = useWishlist().length;
  const [leaving, setLeaving] = useState(false);

  const signOut = async () => {
    setLeaving(true);
    try {
      await logout();
    } finally {
      setLeaving(false);
    }
  };

  const wishlist = <MenuRow icon={<Heart {...ICON} />} label="Wishlist" right={wishlistCount} onPress={() => router.push('/wishlist')} />;
  const notifications = pushOffered ? <MenuRow icon={<Bell {...ICON} />} label="Notifications" onPress={() => router.push('/notifications')} /> : null;

  return (
    <Screen header={<ScreenHeader title="Account" />} testID="screen-account">
      <ScrollView contentContainerStyle={styles.content}>
        {signedIn ? (
          <>
            <Profile />
            <MenuLabel>Account</MenuLabel>
            <MenuList>
              <MenuRow icon={<Package {...ICON} />} label="My orders" onPress={() => router.push('/orders')} />
              {wishlist}
              <MenuRow icon={<Lock {...ICON} />} label="Change password" onPress={() => router.push('/change-password')} />
              {notifications}
              <MenuRow
                icon={<LogOut {...ICON} />}
                label={leaving ? 'Logging out...' : 'Log out'}
                right="none"
                onPress={() => (leaving ? undefined : void signOut())}
              />
            </MenuList>
          </>
        ) : (
          <>
            <View style={[styles.card, styles.loggedOut]}>
              <Text style={styles.cardTitle} accessibilityRole="header">
                Log in to see your orders
              </Text>
              <Button label="Log in" tone="navy" size="lg" block onPress={() => router.push('/login')} />
              <Button label="Create account" tone="outline" size="lg" block onPress={() => router.push('/register')} />
            </View>
            <MenuList>
              {wishlist}
              {notifications}
            </MenuList>
          </>
        )}
        <MenuLabel>Shop</MenuLabel>
        <MenuList>
          <MenuRow icon={<Store {...ICON} />} label="Stores and hours" onPress={() => router.push('/stores')} />
          <MenuRow icon={<Phone {...ICON} />} label="Contact us" onPress={() => router.push('/contact')} />
          <MenuRow icon={<Star {...ICON} />} label="Rate us on Google" right="external" onPress={() => openExternal(STORE_CONTACT.reviewUrl)} />
          <MenuRow icon={<BookOpen {...ICON} />} label="About BDH" onPress={() => router.push('/about')} />
        </MenuList>
        <MenuLabel>Help</MenuLabel>
        <HelpMenu />
        {signedIn ? (
          <MenuList>
            <MenuRow icon={<UserRoundX {...ICON} />} label="Delete account" onPress={() => router.push('/account/delete')} />
          </MenuList>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

// A 401 that reaches the screen while the session is still on: the token refresh couldn't reach the
// server (src/api/client.ts keeps the session then), so not "Please log in".
const LOAD_DETAILS = {
  action: 'load your details',
  byStatus: { 401: "We couldn't reach the shop to load your details. Please try again in a moment." },
};

/** The customer's initial, name, and "email · phone" (GET /api/me). */
function Profile() {
  const me = useMe(true);
  const { scale, columns } = useTextScale();
  const online = useOnline();
  if (!me.data) {
    const retry = () => void me.refetch();
    if (!online && !me.isFetching) return <LoadError message={OFFLINE_NOTHING} onRetry={retry} />;
    if (me.isError) return <LoadError message={userMessage(me.error, LOAD_DETAILS)} onRetry={retry} />;
    return (
      <View style={[styles.card, styles.profile]} testID="profile-loading">
        <Skeleton width={52} height={52} radius={999} />
        <View style={styles.grow}>
          <Skeleton width="60%" height={18} />
          <Skeleton width="80%" height={14} />
        </View>
      </View>
    );
  }
  const { name, email, phone_number: phone } = me.data;
  const initial = (name?.trim().charAt(0) || email?.trim().charAt(0) || '?').toUpperCase();
  const contact = [email, phone].filter(Boolean).join(' · ');
  return (
    <View style={[styles.card, styles.profile]} testID="profile">
      {/* In large text on a narrow phone the initial gives its room to the name, as the menu's rings do. */}
      {columns === 1 ? null : (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Ring size={Math.max(52, 30 * scale)} background={colors.butter}>
            <Text style={styles.initialText}>{initial}</Text>
          </Ring>
        </View>
      )}
      <View style={styles.grow}>
        {name ? <Text style={styles.cardTitle}>{name}</Text> : null}
        {contact ? <Text style={[type.small, styles.muted]}>{contact}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 32, gap: 12 },
  card: { padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  loggedOut: { gap: 12 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1, gap: 4 },
  initialText: { ...font(900), fontSize: 20, color: colors.navy },
  cardTitle: { ...type.cardTitle, ...font(900) },
  muted: { color: colors.inkMuted },
});
