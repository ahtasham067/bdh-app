// The delivery map (design mapBox() and 15-location; the website's location-map.tsx): Google's map with
// the delivery area (a circle around the shop) and the pin; drag the pin or tap the map to move it, and
// + / − to zoom. If the map hasn't drawn within 10 s it counts as unable to load.
import { Minus, Plus } from 'lucide-react-native';
import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Circle, Marker, PROVIDER_GOOGLE, type LatLng as MapPoint } from 'react-native-maps';

import type { LatLng } from '@/api/checkout';
import { IconButton } from '@/components/ui/IconButton';
import { STORE_PIN } from '@/lib/store-contact';
import { alpha, colors } from '@/theme/tokens';

export const MAP_LOAD_MS = 10_000;

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
const toPin = (point: MapPoint): LatLng => ({ lat: round6(point.latitude), lng: round6(point.longitude) });

export function DeliveryMap({
  shop,
  radiusKm,
  location,
  onPin,
  onFail,
  style,
  children,
}: {
  shop: LatLng | null;
  radiusKm: number | null;
  location: LatLng | null;
  onPin: (location: LatLng) => void;
  onFail: () => void;
  style?: StyleProp<ViewStyle>;
  /** Over the map's corner (Expand map). */
  children?: ReactNode;
}) {
  const map = useRef<MapView>(null);
  const ready = useRef(false);
  const center = location ?? shop ?? STORE_PIN;
  const span = Math.max(0.02, ((radiusKm ?? 5) * 2.4) / 111);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!ready.current) onFail();
    }, MAP_LOAD_MS);
    return () => clearTimeout(timer);
  }, [onFail]);

  const zoom = async (step: number) => {
    const camera = await map.current?.getCamera();
    if (camera?.zoom !== undefined) map.current?.animateCamera({ zoom: camera.zoom + step }, { duration: 200 });
  };

  return (
    <View style={[styles.box, style]}>
      <MapView
        ref={map}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: center.lat, longitude: center.lng, latitudeDelta: span, longitudeDelta: span }}
        onMapReady={() => {
          ready.current = true;
        }}
        onPress={(event) => onPin(toPin(event.nativeEvent.coordinate))}
        toolbarEnabled={false}
        accessibilityLabel="Map: your delivery location"
        testID="delivery-map"
      >
        {shop && radiusKm ? (
          <Circle
            center={{ latitude: shop.lat, longitude: shop.lng }}
            radius={radiusKm * 1000}
            strokeColor={colors.navy}
            strokeWidth={2}
            fillColor={alpha(colors.navy, 0.1)}
          />
        ) : null}
        {location ? (
          <Marker
            coordinate={{ latitude: location.lat, longitude: location.lng }}
            draggable
            onDragEnd={(event) => onPin(toPin(event.nativeEvent.coordinate))}
            pinColor={colors.sale}
            title="Delivery pin"
          />
        ) : null}
      </MapView>
      <View style={styles.zoom}>
        <IconButton label="Zoom in" onPress={() => void zoom(1)}>
          <Plus size={20} color={colors.navy} strokeWidth={2} />
        </IconButton>
        <IconButton label="Zoom out" onPress={() => void zoom(-1)}>
          <Minus size={20} color={colors.navy} strokeWidth={2} />
        </IconButton>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: 220, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.tintGreen },
  zoom: { position: 'absolute', right: 10, bottom: 10, gap: 8 },
});
