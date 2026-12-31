// The product screen's pictures (SCREENS_AND_FLOWS "Gallery"; the website's ProductGallery below
// 1024 px, lib/product-images.ts; designs 10, 10c–10h, 10e): one square well, swiped a picture at a
// time and stopping at the ends, the "2 / 5" counter from 2 pictures, a magnifier on each picture
// (none on one that failed or isn't saved offline), and a tap opens the large view. The cover loads
// first and the next one once it has; the others as they are swiped near. A picture that fails shows
// its placeholder and isn't asked for again while the screen shows, even when the product's pictures
// change order; nor is the large view's copy.
import { Image } from 'expo-image';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import ZoomIn from 'lucide-react-native/icons/zoom-in';
import { useCallback, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useChangeAnnouncement } from '@/a11y/useAnnouncement';
import { CloseIcon } from '@/components/ink/icons';
import { sizedPicture } from '@/components/product/pictureSize';
import { ProductImage } from '@/components/product/ProductImage';
import { IconButton } from '@/components/ui/IconButton';
import { galleryUrls } from '@/lib/product-images';
import { connectionIsExpensive } from '@/offline/network';
import { font } from '@/theme/fonts';
import { useTextScale } from '@/theme/textScale';
import { alpha, colors } from '@/theme/tokens';

interface GalleryProps {
  name: string;
  category?: string | null;
  image?: string | null;
  images?: readonly { id: number; url: string; isCover: boolean }[] | null;
}

/** "{name}, image 2 of 5"; just the name for one picture. */
export function pictureLabel(name: string, index: number, count: number): string {
  return count > 1 ? `${name}, image ${index + 1} of ${count}` : name;
}

/** How far a tap magnifies the large view. */
const TAP_ZOOM = 2.5;
const MAX_ZOOM = 4;
/** A sideways swipe this long moves the large view to the next or previous picture. */
const SWIPE = 60;

/** Saves the next picture at the gallery's size, unless the connection costs data (then it loads on swipe). */
export function prefetchNextPicture(next: string | undefined, width: number): void {
  if (!next || width <= 0 || connectionIsExpensive()) return;
  void Image.prefetch(sizedPicture(next, width), 'memory-disk').catch(() => {});
}

export function Gallery({ name, category, image, images }: GalleryProps) {
  const urls = galleryUrls({ image, images });
  const count = urls.length;
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(0);
  // Pictures that failed, by their address. The pager's copy failing gives its slot and the large view
  // the placeholder, with no zoom hint. The large view's own bigger copy failing gives the large view
  // the placeholder only: the pager's smaller copy may still be there (offline, it can be saved while
  // the large one isn't).
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const [largeFailed, setLargeFailed] = useState<ReadonlySet<string>>(new Set());
  const [large, setLarge] = useState<number | null>(null);
  const reduceMotion = useReducedMotion();
  // The counter is said on iOS as the pictures move (SCREENS_AND_FLOWS "Image 2 / 5"); on Android its
  // live region says it. Its first value isn't a change.
  useChangeAnnouncement(count > 1 ? `Image ${active + 1} / ${count}` : null);

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width === 0) return;
    const index = Math.max(0, Math.min(count - 1, Math.round(event.nativeEvent.contentOffset.x / width)));
    if (index !== active) setActive(index);
  };
  // The next picture loads once this one has, unless it has failed already.
  const loaded = useCallback(
    (index: number) => {
      const next = urls[index + 1];
      if (next && failed.has(next)) return;
      prefetchNextPicture(next, width);
    },
    [failed, urls, width],
  );

  if (count === 0) {
    return (
      <View style={styles.card}>
        <ProductImage
          name={name}
          category={category}
          image={image}
          points={width || 320}
          iconSize={140}
          priority
          label={name}
          style={styles.well}
          testID="gallery-none"
        />
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.well} onLayout={onLayout} accessibilityLabel={`Pictures of ${name}`} testID="product-gallery">
        {width > 0 ? (
          <FlatList
            data={urls}
            keyExtractor={(url) => url}
            horizontal
            pagingEnabled
            bounces={false}
            showsHorizontalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={16}
            initialNumToRender={1}
            windowSize={3}
            maxToRenderPerBatch={1}
            getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
            renderItem={({ item, index }) => (
              <Pressable
                onPress={() => setLarge(index)}
                accessibilityRole="imagebutton"
                accessibilityLabel={pictureLabel(name, index, count)}
                accessibilityHint="Opens the picture large"
                style={{ width, height: width }}
                testID={`gallery-picture-${index}`}
              >
                <ProductImage
                  name={name}
                  category={category}
                  // A picture that failed isn't asked for again when its cell is drawn anew (the pager
                  // keeps only the cells near the one in view).
                  image={failed.has(item) ? null : item}
                  points={width}
                  iconSize={140}
                  priority={index === 0}
                  style={StyleSheet.absoluteFill}
                  onLoad={() => loaded(index)}
                  onFailed={() => setFailed((current) => new Set(current).add(item))}
                />
              </Pressable>
            )}
            // With Reduce Motion the pictures change without the sliding animation.
            decelerationRate={reduceMotion ? 'fast' : 'normal'}
            testID="gallery-pager"
          />
        ) : null}
        {failed.has(urls[active]) ? null : (
          <View style={styles.zoomHint} pointerEvents="none" testID="gallery-zoom-hint">
            <ZoomIn size={18} color={colors.inkSoft} strokeWidth={2} />
          </View>
        )}
        {count > 1 ? (
          <View style={styles.counter} pointerEvents="none" accessible accessibilityLabel={`Image ${active + 1} / ${count}`} accessibilityLiveRegion="polite">
            <Text style={styles.counterText} testID="gallery-counter">
              {active + 1} / {count}
            </Text>
          </View>
        ) : null}
      </View>
      <LargeView
        name={name}
        category={category}
        urls={urls}
        index={large}
        failed={(url) => failed.has(url) || largeFailed.has(url)}
        onFailed={(url) => setLargeFailed((current) => new Set(current).add(url))}
        onIndex={setLarge}
      />
    </View>
  );
}

/** The large view (the website's zoom dialog): title, Close, the picture, Previous / "2 / 5" / Next (wrapping). */
function LargeView({
  name,
  category,
  urls,
  index,
  failed,
  onFailed,
  onIndex,
}: {
  name: string;
  category?: string | null;
  urls: string[];
  index: number | null;
  /** Whether a picture shows its placeholder here (its pager copy or its large copy failed). */
  failed: (url: string) => boolean;
  onFailed: (url: string) => void;
  onIndex: (index: number | null) => void;
}) {
  const { nameLines } = useTextScale();
  const insets = useSafeAreaInsets();
  const count = urls.length;
  // Its counter is said on iOS as Previous, Next or a swipe changes it; Android has its live region.
  useChangeAnnouncement(index !== null && count > 1 ? `Image ${index + 1} / ${count}` : null);
  if (index === null) return null;
  const previous = () => onIndex((index - 1 + count) % count);
  const next = () => onIndex((index + 1) % count);
  const title = pictureLabel(name, index, count);
  return (
    <Modal visible animationType="fade" onRequestClose={() => onIndex(null)} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={[styles.overlay, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.dialog} testID="gallery-large">
          <View style={styles.titleRow}>
            <Text style={styles.title} accessibilityRole="header" numberOfLines={nameLines}>
              {title}
            </Text>
            <IconButton label="Close" onPress={() => onIndex(null)} background="transparent">
              <CloseIcon size={22} color={colors.navy} />
            </IconButton>
          </View>
          {/* A new picture opens unzoomed. */}
          <ZoomFrame
            key={urls[index]}
            name={name}
            category={category}
            url={urls[index]}
            label={title}
            failed={failed(urls[index])}
            onFailed={() => onFailed(urls[index])}
            onSwipe={count > 1 ? (direction) => (direction === 'next' ? next() : previous()) : undefined}
          />
          {count > 1 ? (
            <View style={styles.navRow}>
              <IconButton label="Previous image" onPress={previous} style={styles.round}>
                <ChevronLeft size={20} color={colors.navy} strokeWidth={2} />
              </IconButton>
              <Text style={styles.navCount} accessibilityLabel={`Image ${index + 1} / ${count}`} accessibilityLiveRegion="polite">
                {index + 1} / {count}
              </Text>
              <IconButton label="Next image" onPress={next} style={styles.round}>
                <ChevronRight size={20} color={colors.navy} strokeWidth={2} />
              </IconButton>
            </View>
          ) : null}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** One picture large: a tap zooms in around that spot (drag to look around), another zooms out; pinch zooms too. */
function ZoomFrame({
  name,
  category,
  url,
  label,
  failed,
  onFailed,
  onSwipe,
}: {
  name: string;
  category?: string | null;
  url: string;
  label: string;
  failed: boolean;
  /** The large copy couldn't be had (a deleted file, or not saved offline). */
  onFailed: () => void;
  onSwipe?: (direction: 'next' | 'previous') => void;
}) {
  const { width: screenWidth } = useWindowDimensions();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  const clampTo = (value: number, zoom: number, size: number) => {
    const limit = (size * (zoom - 1)) / 2;
    return Math.max(-limit, Math.min(limit, value));
  };
  const reset = () => {
    scale.value = withTiming(1);
    x.value = withTiming(0);
    y.value = withTiming(0);
    savedScale.value = 1;
    savedX.value = 0;
    savedY.value = 0;
  };

  const pinch = usePinchGesture({
    runOnJS: true,
    onUpdate: (event) => {
      scale.value = Math.max(1, Math.min(MAX_ZOOM, savedScale.value * event.scale));
    },
    onDeactivate: () => {
      if (scale.value <= 1.01) reset();
      else {
        savedScale.value = scale.value;
        x.value = clampTo(x.value, scale.value, box.width);
        y.value = clampTo(y.value, scale.value, box.height);
        savedX.value = x.value;
        savedY.value = y.value;
      }
    },
  });
  const pan = usePanGesture({
    runOnJS: true,
    onUpdate: (event) => {
      if (savedScale.value <= 1) return;
      x.value = clampTo(savedX.value + event.translationX, scale.value, box.width);
      y.value = clampTo(savedY.value + event.translationY, scale.value, box.height);
    },
    onDeactivate: (event) => {
      if (savedScale.value > 1) {
        savedX.value = x.value;
        savedY.value = y.value;
      } else if (onSwipe && Math.abs(event.translationX) > SWIPE && Math.abs(event.translationX) > Math.abs(event.translationY)) {
        onSwipe(event.translationX < 0 ? 'next' : 'previous');
      }
    },
  });
  const tap = useTapGesture({
    runOnJS: true,
    onActivate: (event) => {
      if (savedScale.value > 1) {
        reset();
        return;
      }
      // Keep the tapped spot under the finger.
      const nextX = clampTo((box.width / 2 - event.x) * (TAP_ZOOM - 1), TAP_ZOOM, box.width);
      const nextY = clampTo((box.height / 2 - event.y) * (TAP_ZOOM - 1), TAP_ZOOM, box.height);
      scale.value = withTiming(TAP_ZOOM);
      x.value = withTiming(nextX);
      y.value = withTiming(nextY);
      savedScale.value = TAP_ZOOM;
      savedX.value = nextX;
      savedY.value = nextY;
    },
  });
  const gestures = useSimultaneousGestures(pinch, pan, tap);
  const zoomed = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  const side = Math.min(box.width, box.height) || screenWidth;

  return (
    <View style={styles.frame} onLayout={(event) => setBox({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}>
      <GestureDetector gesture={gestures}>
        <Animated.View
          style={[styles.fill, zoomed]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={label}
          accessibilityHint="Tap to zoom in or out. Pinch to zoom further."
        >
          {failed ? (
            <ProductImage name={name} category={category} image={null} points={side} iconSize={140} style={styles.fill} />
          ) : (
            <Image
              source={{ uri: sizedPicture(url, 1280 / 2) }}
              style={styles.fill}
              contentFit="contain"
              cachePolicy="memory-disk"
              recyclingKey={url}
              onError={onFailed}
              accessible={false}
            />
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  // The pictures on a white well inside a soft pink card, like the product cards.
  card: { borderRadius: 28, backgroundColor: colors.pinkSoft, padding: 10 },
  well: { width: '100%', aspectRatio: 1, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.surface },
  zoomHint: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: alpha(colors.surface, 0.9),
  },
  counter: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 12,
    backgroundColor: alpha(colors.navy, 0.75),
  },
  counterText: { ...font(700), fontSize: 14, color: colors.surface, fontVariant: ['tabular-nums'] },
  overlay: { flex: 1, paddingHorizontal: 16, backgroundColor: alpha(colors.scrim, 0.5) },
  dialog: { flex: 1, gap: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { ...font(900), fontSize: 16, color: colors.navy, flexShrink: 1 },
  frame: { flex: 1, minHeight: 0, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface },
  fill: { width: '100%', height: '100%' },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { borderWidth: 1.5, borderColor: colors.lineStrong, backgroundColor: colors.surface },
  navCount: { ...font(700), fontSize: 15, color: colors.navy, fontVariant: ['tabular-nums'] },
});
