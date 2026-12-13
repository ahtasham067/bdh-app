// The shim behind the vendored lib/faq.ts (src/shared/site.ts, not vendored): the website's address the
// answers name comes from EXPO_PUBLIC_SITE_URL (or the API's address), as lib/site.ts gives it there.

function loadWith(siteUrl: string | null) {
  let loaded: { siteUrl: () => string; faqEntries: typeof import('@/lib/faq').faqEntries } | undefined;
  jest.isolateModules(() => {
    jest.doMock('@/config/env', () => ({ env: { ...jest.requireActual('@/config/env').env, siteUrl } }));
    loaded = { siteUrl: require('@/lib/site').siteUrl, faqEntries: require('@/lib/faq').faqEntries };
  });
  return loaded!;
}

test('the configured site', () => {
  const { siteUrl, faqEntries } = loadWith('https://www.bdh.example');
  expect(siteUrl()).toBe('https://www.bdh.example');
  const buyOnline = faqEntries().find((entry) => entry.id === 'buy-online');
  expect(buyOnline?.answer).toMatch(/^Right here at bdh\.example,/);
});

test('no address configured: the website’s own fallback, never a crash', () => {
  const { siteUrl, faqEntries } = loadWith(null);
  expect(siteUrl()).toBe('http://localhost:3000');
  expect(() => faqEntries()).not.toThrow();
});
