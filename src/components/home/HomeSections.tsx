// Home's lower sections (design homeBody(); components/home/*): the featured rail, the WhatsApp band,
// "Visit or call us" (outlets, opening hours, call or WhatsApp) and the website footer's links.
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { CatalogProduct } from '@/api/catalog';
import { PhoneIcon, PinIcon, StarIcon, WhatsAppIcon } from '@/components/ink/icons';
import { ProductCard } from '@/components/product/ProductCard';
import { Button } from '@/components/ui/Button';
import { SectionHead } from '@/components/ui/SectionHead';
import { Ring } from '@/components/ui/States';
import { targetSlop } from '@/components/ui/target';
import { BRAND } from '@/lib/brand';
import { categoryPath } from '@/lib/categories';
import { hoursNote, hoursRows, type StoreHours } from '@/lib/store-hours';
import { outletAddress, STORE_CONTACT, STORE_OUTLETS } from '@/lib/store-contact';
import { HELP_PAGES, openExternal, openSitePage, SITE_PAGES } from '@/navigation/links';
import { font } from '@/theme/fonts';
import { type } from '@/theme/type';
import { colors, shadowCard } from '@/theme/tokens';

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
      {STORE_OUTLETS.map((outlet) => (
        <View key={outlet.name} style={styles.outlet}>
          <View style={styles.outletName}>
            <Ring>
              <PinIcon size={20} />
            </Ring>
            <View>
              <Text style={type.label}>{outlet.name}</Text>
              <Text style={[type.small, styles.muted]}>{outlet.area}, Sahiwal</Text>
            </View>
          </View>
          <Text
            style={styles.link}
            accessibilityRole="link"
            accessibilityLabel={`Open in Google Maps: ${outlet.area}`}
            onPress={() => openExternal(outlet.mapsUrl)}
            suppressHighlighting
          >
            Open in Google Maps
          </Text>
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
      {hoursRows(hours).map((row) => (
        <View key={row.label} style={styles.hourRow}>
          <Text style={[type.body, styles.soft]}>{row.label}</Text>
          <Text style={[type.label, styles.hourValue]}>{row.value}</Text>
        </View>
      ))}
      {note ? <Text style={[type.small, styles.muted]}>{note}</Text> : null}
    </View>
  );
}

/** "Call, WhatsApp or email"; `buttons={false}` where the screen already has Call and WhatsApp (Contact us). */
export function CallCard({ buttons = true }: { buttons?: boolean }) {
  return (
    <View style={styles.card} testID="call-card">
      <Text style={[type.cardTitle, styles.black]}>Call, WhatsApp or email</Text>
      <Text style={[type.body, styles.soft]}>{STORE_CONTACT.phoneDisplay}</Text>
      <Text style={styles.email} accessibilityRole="link" onPress={() => openExternal(STORE_CONTACT.emailHref)}>
        {STORE_CONTACT.email}
      </Text>
      {buttons ? (
        <View style={styles.callButtons}>
          <Button
            label="Call"
            tone="outline"
            size="sm"
            style={styles.grow}
            block
            onPress={() => openExternal(STORE_CONTACT.phoneHref)}
            icon={<PhoneIcon size={18} />}
          />
          <Button
            label="Chat on WhatsApp"
            size="sm"
            style={styles.grow}
            block
            onPress={() => openExternal(STORE_CONTACT.whatsappUrl)}
            icon={<WhatsAppIcon size={18} />}
          />
        </View>
      ) : null}
    </View>
  );
}

function FooterLink({ label, onPress, icon }: { label: string; onPress: () => void; icon?: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} style={styles.footerLink} hitSlop={targetSlop(32)}>
      {icon}
      <Text style={styles.footerText}>{label}</Text>
    </Pressable>
  );
}

const FOOTER_BLURB = 'Toys, school, office and art supplies and everyday essentials from your neighbourhood store in Sahiwal. Order online or on WhatsApp.';
const FOOTER_CHIPS = ['Cash on delivery', 'Home delivery', 'WhatsApp orders'];

/**
 * The website footer (components/ink/footer.tsx), ending the Home scroll (DESIGN_HANDOFF difference 7;
 * design footerBlock()): its blurb and promises, Shop (with up to three live categories), Help, Contact
 * and the outlets' addresses. The website's "built by" credit stays on the website.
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
        <View style={styles.grow}>
          <Text style={styles.caps}>Shop</Text>
          <FooterLink label="All products" onPress={() => router.push('/products')} />
          <FooterLink label="All categories" onPress={() => router.push('/categories')} />
          <FooterLink label="Brands" onPress={() => router.push('/brands')} />
          {categories.slice(0, 3).map((name) => (
            <FooterLink key={name} label={name} onPress={() => router.push(categoryPath(name) as `/categories/${string}`)} />
          ))}
        </View>
        <View style={styles.grow}>
          <Text style={styles.caps}>Help</Text>
          {HELP_PAGES.map(({ page, label }) => (
            <FooterLink key={page} label={label} onPress={() => openSitePage(SITE_PAGES[page])} />
          ))}
          <FooterLink label="Contact" onPress={() => router.push('/contact')} />
        </View>
      </View>
      <View style={styles.footerGroup}>
        <Text style={styles.caps}>Contact</Text>
        <FooterLink
          label={STORE_CONTACT.phoneDisplay}
          icon={<PhoneIcon size={18} color={colors.onDeep} />}
          onPress={() => openExternal(STORE_CONTACT.phoneHref)}
        />
        <FooterLink label="Chat on WhatsApp" icon={<WhatsAppIcon size={18} color={colors.onDeep} />} onPress={() => openExternal(STORE_CONTACT.whatsappUrl)} />
        <FooterLink label={STORE_CONTACT.email} onPress={() => openExternal(STORE_CONTACT.emailHref)} />
        <FooterLink label="Get directions" icon={<PinIcon size={18} color={colors.onDeep} />} onPress={() => openExternal(STORE_CONTACT.directionsUrl)} />
        <FooterLink label="Rate us on Google" icon={<StarIcon size={18} color={colors.onDeep} />} onPress={() => openExternal(STORE_CONTACT.reviewUrl)} />
      </View>
      <View style={[styles.footerGroup, styles.locations]}>
        <Text style={styles.caps}>Our locations</Text>
        {STORE_OUTLETS.map((outlet) => (
          <View key={outlet.name} style={styles.location}>
            <View style={styles.grow}>
              <Text style={[type.label, styles.onDeep]}>{outlet.area}</Text>
              <Text style={[type.small, styles.onDeepMuted]}>{outletAddress(outlet)}</Text>
            </View>
            <Text
              style={[type.small, styles.onDeep, styles.underline]}
              accessibilityRole="link"
              accessibilityLabel={`Open in Google Maps: ${outlet.area}`}
              onPress={() => openExternal(outlet.mapsUrl)}
              suppressHighlighting
            >
              Open in Google Maps
            </Text>
          </View>
        ))}
        <Text style={[type.small, styles.onDeepMuted, styles.country]}>
          © {new Date().getFullYear()} {BRAND.name}
        </Text>
        <Text style={[type.small, styles.onDeepMuted]}>Sahiwal, Pakistan</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  email: { ...font(800), fontSize: 15, color: colors.cobalt, textDecorationLine: 'underline' },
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
  outlet: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: 52,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  outletName: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  link: { ...font(800), fontSize: 13, color: colors.cobalt, textDecorationLine: 'underline', paddingVertical: 12 },
  hourRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  hourValue: { textAlign: 'right', maxWidth: 190 },
  callButtons: { flexDirection: 'row', gap: 10 },
  footer: { backgroundColor: colors.blue, borderRadius: 28, paddingVertical: 22, paddingHorizontal: 18 },
  footerCols: { flexDirection: 'row', gap: 28, alignItems: 'flex-start', marginTop: 14 },
  footerChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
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
  footerGroup: { marginTop: 14 },
  locations: { gap: 6 },
  caps: { ...type.caps, color: colors.onDeepMuted, marginBottom: 6 },
  footerLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingVertical: 5 },
  footerText: { ...type.body, color: colors.onDeep },
  location: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: 10 },
  onDeep: { color: colors.onDeep },
  onDeepMuted: { color: colors.onDeepMuted },
  underline: { textDecorationLine: 'underline', paddingVertical: 12 },
  country: { marginTop: 8 },
});
