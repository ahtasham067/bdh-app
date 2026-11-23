// "Delivery location" (designs 13, 15, 17; the website's location-picker.tsx), only when delivery is priced
// by distance: what the pin is for, the place search (when the shop has it), the map with the delivery
// area (Expand map opens it full screen, "Exit full map" closes it), "Use my current location" (the
// permission is asked at that moment only; refused, the pin and the search still work), the hint, and
// what the server makes of the pin: "Delivery ₨61.50 (4.1 km)", or the shop to confirm the charge.
// Without a map (no Maps key in this build, or it didn't load) the search and the phone's location
// still set the pin; with neither, the order goes without one and the shop confirms the charge.
import * as Location from 'expo-location';
import { ExternalLink, LocateFixed } from 'lucide-react-native';
import { useCallback, useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { LatLng } from '@/api/checkout';
import { DeliveryMap } from '@/components/checkout/DeliveryMap';
import { PlaceSearch } from '@/components/checkout/PlaceSearch';
import { ScreenHeader } from '@/components/AppHeader';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { formatKm, ROUGH_ACCURACY_M } from '@/lib/client/delivery-location';
import { formatCurrency } from '@/lib/currency';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';

export const MAP_HINT = 'Drag the pin, or tap the map where it should be. Use + and − to zoom.';
export const LOCATION_INTRO =
  'Delivery is priced by distance from our shop inside the shaded area; outside it the shop tells you the charge. Put the pin on the spot where the order should arrive.';

/** Why the phone's location wasn't used, as the app says it (the website's LOCATION_MESSAGES, for a phone). */
export function locateFailure(reason: 'denied' | 'unavailable' | 'timeout', map: boolean): string {
  const fallback = map ? 'drag the pin or tap the map to set it' : 'search your city or area instead';
  if (reason === 'denied') return `Location permission is off. You can ${fallback}, or allow location for BDH in your phone’s settings.`;
  if (reason === 'timeout') return `Finding your location took too long. Try again, or ${fallback}.`;
  return `We couldn't find your location. You can ${fallback}.`;
}

/** What a position's accuracy (metres) means for the pin (the website's accuracyNote, for a phone). */
export function locationNote(meters: number, map: boolean): string {
  if (!Number.isFinite(meters) || meters <= 100) return `Location found (accurate to about ${Math.max(1, Math.round(meters || 0))} m).`;
  if (meters <= ROUGH_ACCURACY_M) return `Your location is approximate (about ${Math.round(meters)} m).${map ? ' Please drag the pin to your door.' : ''}`;
  return `Your phone gave only a rough location (about ${formatKm(meters / 1000)} km), so we didn't use it.${map ? ' Please place the pin on your door on the map.' : ' Please search your city or area instead.'}`;
}

const LOCATE_TIMEOUT_MS = 15_000;

/** The phone's position, once, after asking for the permission now (never before this tap). */
async function locate(map: boolean): Promise<{ location: LatLng | null; note: string }> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return { location: null, note: locateFailure('denied', map) };
  try {
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), LOCATE_TIMEOUT_MS)),
    ]);
    const meters = position.coords.accuracy ?? NaN;
    const note = locationNote(meters, map);
    if (Number.isFinite(meters) && meters > ROUGH_ACCURACY_M) return { location: null, note };
    const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
    return { location: { lat: round6(position.coords.latitude), lng: round6(position.coords.longitude) }, note };
  } catch (error) {
    return { location: null, note: locateFailure(error instanceof Error && error.message === 'timeout' ? 'timeout' : 'unavailable', map) };
  }
}

export interface LocationCardProps {
  shop: LatLng | null;
  radiusKm: number | null;
  placesEnabled: boolean;
  location: LatLng | null;
  onPin: (location: LatLng, place?: string | null) => void;
  /** The map is drawn (this build has a Maps key and it loaded). */
  showMap: boolean;
  onMapFailed: () => void;
  /** What the server makes of the pin (the result line). */
  result: ReactNode;
  /** "Please set your delivery location on the map…" after Place order. */
  error?: string | null;
}

export function LocationCard({ shop, radiusKm, placesEnabled, location, onPin, showMap, onMapFailed, result, error }: LocationCardProps) {
  const [full, setFull] = useState(false);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const failed = useCallback(() => {
    setFull(false);
    onMapFailed();
  }, [onMapFailed]);

  const findMe = async () => {
    setLocating(true);
    const found = await locate(showMap);
    setLocating(false);
    setNote(found.note);
    if (found.location) onPin(found.location, null);
  };

  const locateButton = (block: boolean) => (
    <Button
      label="Use my current location"
      tone="control"
      size={block ? 'lg' : 'sm'}
      block={block}
      busy={locating}
      icon={<LocateFixed size={18} color={colors.navy} strokeWidth={2} />}
      onPress={() => void findMe()}
      style={block ? undefined : styles.start}
    />
  );

  return (
    <View style={styles.card} testID="location-card">
      <Text style={type.cardTitle} accessibilityRole="header">
        Delivery location
      </Text>
      <Text style={[type.small, styles.soft]}>{LOCATION_INTRO}</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {placesEnabled ? <PlaceSearch onPlace={(point, place) => onPin(point, place)} /> : null}
      {showMap && !full ? (
        <DeliveryMap shop={shop} radiusKm={radiusKm} location={location} onPin={(point) => onPin(point, null)} onFail={failed}>
          <View style={styles.expand}>
            <IconButton label="Expand map" onPress={() => setFull(true)}>
              <ExternalLink size={18} color={colors.navy} strokeWidth={2} />
            </IconButton>
          </View>
        </DeliveryMap>
      ) : null}
      {locateButton(false)}
      {note ? (
        <Text style={[type.small, styles.soft]} accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
      {showMap ? <Text style={[type.small, styles.muted]}>{MAP_HINT}</Text> : null}
      {result}
      {showMap ? (
        <Modal visible={full} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setFull(false)}>
          <SafeAreaView style={styles.fullScreen} edges={['bottom']}>
            <ScreenHeader
              title="Delivery location"
              back
              onBack={() => setFull(false)}
              right={<Button label="Exit full map" tone="outline" size="sm" onPress={() => setFull(false)} />}
            />
            <ScrollView style={styles.grow} contentContainerStyle={styles.fullBody} keyboardShouldPersistTaps="handled">
              {placesEnabled ? (
                <View style={styles.fullSearch}>
                  <PlaceSearch onPlace={(point, place) => onPin(point, place)} autoFocus />
                </View>
              ) : null}
              <DeliveryMap shop={shop} radiusKm={radiusKm} location={location} onPin={(point) => onPin(point, null)} onFail={failed} style={styles.fullMap} />
            </ScrollView>
            <View style={styles.sticky}>
              {locateButton(true)}
              <Text style={[type.small, styles.muted]}>{MAP_HINT}</Text>
            </View>
          </SafeAreaView>
        </Modal>
      ) : null}
    </View>
  );
}

/** The line under the card: the priced delivery, the shop to confirm it, or what is missing. */
export function LocationResult({
  charge,
  distanceKm,
  toConfirm,
  problem,
}: {
  charge: number | null;
  distanceKm: number | null;
  toConfirm: boolean;
  problem: string | null;
}) {
  if (toConfirm) {
    return (
      <Text style={styles.confirm} accessibilityRole="text" accessibilityLiveRegion="polite">
        Delivery charges will be discussed. The shopkeeper will tell you.
      </Text>
    );
  }
  if (problem) return <Text style={[type.small, styles.problem]}>{problem}</Text>;
  if (charge === null) return null;
  return (
    <Text style={type.label} accessibilityLiveRegion="polite">
      {charge === 0 ? 'Free delivery' : `Delivery ${formatCurrency(charge)}`}
      {distanceKm !== null ? <Text style={[type.small, styles.muted]}> ({formatKm(distanceKm)} km)</Text> : null}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  start: { alignSelf: 'flex-start' },
  expand: { position: 'absolute', right: 10, top: 10 },
  fullScreen: { flex: 1, backgroundColor: colors.sky },
  grow: { flex: 1 },
  fullBody: { gap: 10, paddingTop: 12 },
  fullSearch: { paddingHorizontal: 16 },
  fullMap: { height: 420, borderRadius: 0 },
  sticky: { gap: 8, padding: 16, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line },
  confirm: { ...type.label, backgroundColor: colors.tintAmber, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 },
  problem: { color: colors.sale },
});
