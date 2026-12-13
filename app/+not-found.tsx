// A path the app has no screen for opens on the website in the in-app browser, then the app
// returns to Home (SCREENS_AND_FLOWS "Deep links": "Any other path").
import * as WebBrowser from 'expo-web-browser';
import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';

import { BrandSplash } from '@/components/BrandSplash';
import { siteUrl } from '@/navigation/links';

export default function NotFound() {
  const pathname = usePathname();

  useEffect(() => {
    let active = true;
    (async () => {
      const url = pathname.startsWith('/') ? siteUrl(pathname) : null;
      if (url) {
        try {
          await WebBrowser.openBrowserAsync(url);
        } catch {
          // No browser could open: Home is still the right place.
        }
      }
      if (active) router.replace('/');
    })();
    return () => {
      active = false;
    };
  }, [pathname]);

  return <BrandSplash />;
}
