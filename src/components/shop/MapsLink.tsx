// "Open in Google Maps" for one outlet: "Our outlets" (Home, Stores, Contact), the footer's locations and
// the checkout's Pickup. It has a line of its own under the address, as in the website's footer, so it
// never takes the room the address needs.
import { TextLink } from '@/components/ui/TextLink';
import { openExternal } from '@/navigation/links';

const OPEN = 'Open in Google Maps';

/** `outlet`: which one, for a screen reader, where a screen lists more than one. */
export function MapsLink({ url, outlet, onDeep }: { url: string; outlet?: string; onDeep?: boolean }) {
  return <TextLink label={OPEN} accessibilityLabel={outlet ? `${OPEN}: ${outlet}` : OPEN} onDeep={onDeep} onPress={() => openExternal(url)} />;
}
