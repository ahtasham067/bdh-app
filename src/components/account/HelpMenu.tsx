// The website's help pages as menu rows (the website footer's "Help" column, in its order and with its
// labels), each opened in the in-app browser: the Account screen's Help list and About.
import CircleHelp from 'lucide-react-native/icons/circle-question-mark';
import FileText from 'lucide-react-native/icons/file-text';
import Info from 'lucide-react-native/icons/info';
import PackageSearch from 'lucide-react-native/icons/package-search';
import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Truck from 'lucide-react-native/icons/truck';
import type { ComponentType } from 'react';

import { ICON, MenuList, MenuRow } from '@/components/account/Menu';
import { HELP_PAGES, openSitePage, SITE_PAGES, type HelpPage } from '@/navigation/links';

const ICONS: Record<HelpPage, ComponentType<typeof ICON>> = {
  howToOrder: CircleHelp,
  track: PackageSearch,
  faq: Info,
  shippingPolicy: Truck,
  returnPolicy: RotateCcw,
  privacyPolicy: ShieldCheck,
  terms: FileText,
};

export function HelpMenu() {
  return (
    <MenuList>
      {HELP_PAGES.map(({ page, label }) => {
        const Icon = ICONS[page];
        return <MenuRow key={page} icon={<Icon {...ICON} />} label={label} right="external" onPress={() => void openSitePage(SITE_PAGES[page])} />;
      })}
    </MenuList>
  );
}
