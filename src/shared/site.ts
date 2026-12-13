// Not vendored: the website's lib/site.ts reads Next's environment (NEXT_PUBLIC_SITE_URL). The app's
// website address is EXPO_PUBLIC_SITE_URL (src/config/env.ts; the API's address when unset). The
// vendored faq.ts names the site from it ("Right here at example.com…").
import { env } from '@/config/env';

/** The website's address, without a trailing slash; the website's own local fallback when there is none. */
export function siteUrl(): string {
  return env.siteUrl ?? 'http://localhost:3000';
}
