// Home's lower sections (design homeBody(); components/home/*): the featured rail, the WhatsApp band,
// "Visit or call us" (outlets, opening hours, call or WhatsApp) and the website footer's links.
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { CatalogProduct } from '@/api/catalog';
import { PhoneIcon, PinIcon, StarIcon, WhatsAppIcon } from '@/components/ink/icons';
import { ProductCard } from '@/components/product/ProductCard';
import { HoursRows } from '@/components/shop/HoursRows';
import { MapsLink } from '@/components/shop/MapsLink';
import { Button } from '@/components/ui/Button';
import { ButtonRow } from '@/components/ui/ButtonRow';
import { SectionHead } from '@/components/ui/SectionHead';
import { Ring } from '@/components/ui/States';
import { targetSlop } from '@/components/ui/target';
import { TextLink } from '@/components/ui/TextLink';
import { BRAND } from '@/lib/brand';
import { categoryPath } from '@/lib/categories';
import { hoursNote, type StoreHours } from '@/lib/store-hours';
import { outletAddress, STORE_CONTACT, STORE_OUTLETS } from '@/lib/store-contact';
import { HELP_PAGES, openExternal, openSitePage, SITE_PAGES } from '@/navigation/links';
import { font } from '@/theme/fonts';
import { type } from '@/theme/type';
import { colors, radius, shadowCard, space } from '@/theme/tokens';

/** The featured products (components/home/featured-rail.tsx): a sideways row of up to 8 cards. */
export function FeaturedRail({ products }: { products: CatalogProduct[] }) {
  if (products.length === 0) return null;
  return (
    <View style={styles.section} testID="featured-rail">
      <SectionHead title="Featured products" more="View all" onMore={() => router.push('/products')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail} style={styles.railScroll}>
        {products.slice(0, 8).map((product, index) => (
          <ProductCard key={product.id} product={product} index={index} layout="rail" />
        ))}
      </ScrollView>
    </View>
  );
}

/** "Short on time? Send us your list and we'll pack it." (components/home/whatsapp-band.tsx). */
export function WhatsAppBand() {
  return (
    <View style={[styles.card, styles.pink]} testID="whatsapp-band">
      <View style={styles.bandHead}>
        <Ring size={52} background={colors.navy}>
          <WhatsAppIcon size={28} color={colors.surface} />
        </Ring>
        <Text style={[type.cardTitle, styles.black, styles.grow]}>Short on time? Send us your list and we&apos;ll pack it.</Text>
      </View>
      <Text style={[type.body, styles.soft]}>
        Type it out or send a photo of the list on WhatsApp. We&apos;ll reply with the total and deliver it to your door.
      </Text>
      <Button label="Chat on WhatsApp" block onPress={() => openExternal(STORE_CONTACT.whatsappUrl)} icon={<WhatsAppIcon size={19} />} />
      <Text style={styles.bandPhone}>{STORE_CONTACT.phoneDisplay}</Text>
    </View>
  );
}

export function OutletsCard() {
  return (
    <View style={[styles.card, styles.tight]}>
      <Text style={[type.cardTitle, styles.black]}>Our outlets</Text>
      {STORE_OUTLETS.map((outlet, index) => (
        <View key={outlet.name} style={[styles.outlet, index > 0 && styles.divided]}>
          <Ring>
            <PinIcon size={20} />
          </Ring>
          <View style={styles.grow}>
            <Text style={type.label}>{outlet.name}</Text>
            <Text style={[type.small, styles.muted]}>{outlet.area}, Sahiwal</Text>
            <MapsLink url={outlet.mapsUrl} outlet={outlet.area} />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * The contact page's "Find us on the map" without the map (app/contact/client.tsx): each outlet's full
 * address, and one link to the shop's listings on Google Maps.
 */
export function FindUsCard() {
  return (
    <View style={styles.card} testID="find-us">
      <Text style={[type.cardTitle, styles.black]} accessibilityRole="header">
        Find us
      </Text>
      {STORE_OUTLETS.map((outlet) => (
        <Text key={outlet.name} style={[type.body, styles.soft]}>
          {outletAddress(outlet)}
        </Text>
      ))}
      <Button label="Open in Google Maps" tone="outline" size="sm" onPress={() => openExternal(STORE_CONTACT.mapsUrl)} icon={<PinIcon size={18} />} />
    </View>
  );
}

export function HoursCard({ hours, title = 'Store hours', showNote = false }: { hours: StoreHours | undefined; title?: string; showNote?: boolean }) {
  if (!hours) return null;
  const note = showNote ? hoursNote(hours) : '';
  return (
    <View style={[styles.card, styles.butter]}>
      <Text style={[type.cardTitle, styles.black]}>{title}</Text>
      <HoursRows hours={hours} dayStyle={[type.body, styles.soft]} timeStyle={type.label} />
      {note ? <Text style={[type.small, styles.muted]}>{note}</Text> : null}
    </View>
  );
}

/** With a zero-width space before its @: in large text the address breaks there, not in the middle of a word. */
const EMAIL = STORE_CONTACT.email.replace('@', '\u200B@');

/** "Call, WhatsApp or email"; `buttons={false}` where the screen already has Call and WhatsApp (Contact us). */
export function CallCard({ buttons = true }: { buttons?: boolean }) {
  return (
    <View style={styles.card} testID="call-card">
      <Text style={[type.cardTitle, styles.black]}>Call, WhatsApp or email</Text>
      <Text style={[type.body, styles.soft]}>{STORE_CONTACT.phoneDisplay}</Text>
      <TextLink label={EMAIL} accessibilityLabel={STORE_CONTACT.email} onPress={() => openExternal(STORE_CONTACT.emailHref)} />
      {buttons ? (
        <ButtonRow>
          <Button label="Call" tone="outline" size="sm" block onPress={() => openExternal(STORE_CONTACT.phoneHref)} icon={<PhoneIcon size={18} />} />
          <Button label="Chat on WhatsApp" size="sm" block onPress={() => openExternal(STORE_CONTACT.whatsappUrl)} icon={<WhatsAppIcon size={18} />} />
        </ButtonRow>
      ) : null}
    </View>
  );
}

interface FooterLinkProps {
  label: string;
  onPress: () => void;
  icon?: React.ReactNode;
  accessibilityLabel?: string;
}

function FooterLink({ label, onPress, icon, accessibilityLabel = label }: FooterLinkProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={accessibilityLabel} style={styles.footerLink} hitSlop={targetSlop(FOOTER_ROW)}>
      {icon}
      <Text style={styles.footerText}>{label}</Text>
    </Pressable>
  );
}

/** The website's footer rows on a touch screen (min-h-11). */
const FOOTER_ROW = 44;
const FOOTER_BLURB = 'Toys, school, office and art supplies and everyday essentials from your neighbourhood store in Sahiwal. Order online or on WhatsApp.';
const FOOTER_CHIPS = ['Cash on delivery', 'Home delivery', 'WhatsApp orders'];

/**
 * The website footer (components/ink/footer.tsx), ending the Home scroll (DESIGN_HANDOFF difference 7;
 * design footerBlock()): its blurb and promises, Shop (with up to three live categories), Help, Contact
 * and the outlets' addresses. As on the website it is the end of the page, not a card on it: edge to
 * edge, only its top corners rounded, down to the tab bar. The "built by" credit stays on the website.
 */
export function HomeFooter({ categories = [] }: { categories?: string[] }) {
  return (
    <View style={styles.footer} testID="home-footer">
      <Text style={[type.body, styles.onDeep]}>{FOOTER_BLURB}</Text>
      <View style={styles.footerChips}>
        {FOOTER_CHIPS.map((chip) => (
          <Text key={chip} style={styles.footerChip}>
            {chip}
          </Text>
        ))}
      </View>
      <View style={styles.footerCols}>
        <View style={styles.footerCol}>
          <Text style={styles.caps}>Shop</Text>
          <FooterLink label="All products" onPress={() => router.push('/products')} />
          <FooterLink label="All categories" onPress={() => router.push('/categories')} />
          <FooterLink label="Brands" onPress={() => router.push('/brands')} />
          {categories.slice(0, 3).map((name) => (
            <FooterLink key={name} label={name} onPress={() => router.push(categoryPath(name) as `/categories/${string}`)} />
          ))}
        </View>
        <View style={styles.footerCol}>
          <Text style={styles.caps}>Help</Text>
          {HELP_PAGES.map(({ page, label }) => (
            <FooterLink key={page} label={label} onPress={() => openSitePage(SITE_PAGES[page])} />
          ))}
          <FooterLink label="Contact" onPress={() => router.push('/contact')} />
        </View>
      </View>
      <View>
        <Text style={styles.caps}>Contact</Text>
        <FooterLink
          label={STORE_CONTACT.phoneDisplay}
          icon={<PhoneIcon size={18} color={colors.onDeep} />}
          onPress={() => openExternal(STORE_CONTACT.phoneHref)}
        />
        <FooterLink label="Chat on WhatsApp" icon={<WhatsAppIcon size={18} color={colors.onDeep} />} onPress={() => openExternal(STORE_CONTACT.whatsappUrl)} />
        <FooterLink label={EMAIL} accessibilityLabel={STORE_CONTACT.email} onPress={() => openExternal(STORE_CONTACT.emailHref)} />
        <FooterLink label="Get directions" icon={<PinIcon size={18} color={colors.onDeep} />} onPress={() => openExternal(STORE_CONTACT.directionsUrl)} />
        <FooterLink label="Rate us on Google" icon={<StarIcon size={18} color={colors.onDeep} />} onPress={() => openExternal(STORE_CONTACT.reviewUrl)} />
      </View>
      <View style={styles.footerRule} />
      <View style={styles.locations}>
        <Text style={styles.caps}>Our locations</Text>
        {STORE_OUTLETS.map((outlet) => (
          <View key={outlet.name} style={styles.location}>
            <PinIcon size={18} color={colors.onDeep} />
            <View style={styles.grow}>
              <Text style={[type.label, styles.onDeep]}>{outlet.area}</Text>
              <Text style={[type.small, styles.onDeepMuted]}>{outletAddress(outlet)}</Text>
              <MapsLink url={outlet.mapsUrl} outlet={outlet.area} onDeep />
            </View>
          </View>
        ))}
      </View>
      <View style={styles.footerRule} />
      <View>
        <Text style={[type.small, styles.onDeepMuted]}>
          © {new Date().getFullYear()} {BRAND.name}
        </Text>
        <Text style={[type.small, styles.onDeepMuted]}>Sahiwal, Pakistan</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  railScroll: { marginHorizontal: -16 },
  rail: { gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  card: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 10, ...shadowCard },
  tight: { gap: 4 },
  pink: { backgroundColor: colors.pinkSoft, gap: 12 },
  butter: { backgroundColor: colors.butterSoft },
  bandHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  black: { ...font(900) },
  grow: { flex: 1 },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  outlet: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingTop: space.md },
  divided: { borderTopWidth: 1, borderTopColor: colors.line },
  footer: {
    gap: space.lg,
    // Past the page's own side padding, to both edges; at the bottom even when the page is short.
    marginHorizontal: -space.lg,
    marginTop: 'auto',
    paddingHorizontal: space.lg,
    paddingTop: space.xl + space.md,
    paddingBottom: space.xl,
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
    backgroundColor: colors.blue,
  },
  // Side by side while both fit, else one under the other.
  footerCols: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl, rowGap: space.lg },
  footerCol: { flexGrow: 1, flexShrink: 1 },
  footerRule: { height: 1, backgroundColor: colors.onDeepMuted, opacity: 0.2 },
  footerChips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  footerChip: {
    ...font(800),
    fontSize: 13,
    lineHeight: 18,
    color: colors.onDeep,
    borderWidth: 1,
    borderColor: colors.onDeepMuted,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  bandPhone: { ...font(800), fontSize: 14, textAlign: 'center', color: colors.inkSoft },
  locations: { gap: space.sm },
  caps: { ...type.caps, color: colors.onDeepMuted, marginBottom: 6 },
  footerLink: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: FOOTER_ROW },
  footerText: { ...type.body, color: colors.onDeep, flexShrink: 1 },
  location: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  onDeep: { color: colors.onDeep },
  onDeepMuted: { color: colors.onDeepMuted },
});
