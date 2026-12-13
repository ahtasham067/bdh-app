// The website's pages and shared links use the website's address (EXPO_PUBLIC_SITE_URL, which
// jest.env.ts sets apart from the API's), and a path the app has no screen for opens there too.
import { render, waitFor } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';

import { env } from '@/config/env';

import NotFound from '../../../app/+not-found';
import { openSitePage, SITE_PAGES, siteUrl } from '../links';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(async () => ({ type: 'opened' })) }));
let mockPathname = '/blog/new-term';
jest.mock('expo-router', () => ({ usePathname: () => mockPathname, router: { replace: jest.fn() } }));
const { router } = jest.requireMock('expo-router') as { router: { replace: jest.Mock } };
const openBrowser = WebBrowser.openBrowserAsync as jest.Mock;

const replaced: { restore(): void }[] = [];
const setEnv = (values: Partial<typeof env>) => {
  for (const [key, value] of Object.entries(values)) replaced.push(jest.replaceProperty(env, key as keyof typeof env, value as never));
};

beforeEach(() => {
  openBrowser.mockClear();
  router.replace.mockClear();
});
afterEach(() => {
  for (const entry of replaced.splice(0)) entry.restore();
});

test('pages are on the website’s address, not the API’s', () => {
  expect(env.apiBaseUrl).toBe('http://127.0.0.1:3100');
  expect(siteUrl('/faq')).toBe('https://www.example.com/faq');
  expect(siteUrl('/products/cafe-creme-pencil')).toBe('https://www.example.com/products/cafe-creme-pencil');
});

test('without a website address, pages use the API’s (the website is the API)', () => {
  const saved = process.env.EXPO_PUBLIC_SITE_URL;
  delete process.env.EXPO_PUBLIC_SITE_URL;
  try {
    jest.isolateModules(() => {
      const links = require('../links') as typeof import('../links');
      expect(links.siteUrl('/faq')).toBe('http://127.0.0.1:3100/faq');
    });
  } finally {
    process.env.EXPO_PUBLIC_SITE_URL = saved;
  }
});

test('with no address at all, no link', () => {
  setEnv({ siteUrl: null, apiBaseUrl: null });
  expect(siteUrl('/faq')).toBeNull();
});

test('a help page opens in the in-app browser on the website’s address', async () => {
  await openSitePage(SITE_PAGES.returnPolicy);
  expect(openBrowser).toHaveBeenCalledWith('https://www.example.com/return-policy');
  setEnv({ siteUrl: null });
  openBrowser.mockClear();
  await openSitePage(SITE_PAGES.faq);
  expect(openBrowser).not.toHaveBeenCalled();
});

test('a path with no screen opens on the website, then the app goes Home', async () => {
  mockPathname = '/blog/new-term';
  await render(<NotFound />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
  expect(openBrowser).toHaveBeenCalledWith('https://www.example.com/blog/new-term');
});

test('with no address at all, the app goes Home without opening anything', async () => {
  setEnv({ siteUrl: null });
  await render(<NotFound />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
  expect(openBrowser).not.toHaveBeenCalled();
});
