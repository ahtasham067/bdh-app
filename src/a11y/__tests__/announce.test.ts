// The announcer: one announcement per press or render, each message once, held under the splash.
import { AccessibilityInfo } from 'react-native';

import { announce, joinSpoken, markScreenReady, __resetAnnouncementsForTests } from '@/a11y/announce';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';

const said = watchAnnouncements();

describe('joinSpoken', () => {
  test('each message once, in order, each but the last closed with a full stop', () => {
    expect(joinSpoken(['Quantity 3 pieces', 'Only 3 are available.', 'Quantity 3 pieces', 'Bulk orders start at 10'])).toBe(
      'Quantity 3 pieces. Only 3 are available. Bulk orders start at 10',
    );
  });

  test('closing punctuation is kept as it is, also before a closing quote', () => {
    expect(joinSpoken(['Couldn’t load. Pull to refresh!', 'Removed “Pen.”', 'Wait…', 'Saved'])).toBe(
      'Couldn’t load. Pull to refresh! Removed “Pen.” Wait… Saved',
    );
  });

  test('the same words with or without a stop, or in another case, are said once, as first given', () => {
    expect(joinSpoken(['Email has already been taken.', 'Email has already been taken'])).toBe('Email has already been taken.');
    expect(joinSpoken(['Enter a price', 'enter a price.', 'Enter a price!'])).toBe('Enter a price');
  });

  test('a message that is a whole sentence of another is left out; a part of a sentence is not', () => {
    expect(
      joinSpoken([
        'Email has already been taken. Password is too short (minimum is 8 characters).',
        'Email has already been taken',
        'Password is too short (minimum is 8 characters)',
      ]),
    ).toBe('Email has already been taken. Password is too short (minimum is 8 characters).');
    expect(joinSpoken(['Quantity 30 pieces', 'Quantity 3'])).toBe('Quantity 30 pieces. Quantity 3');
    expect(joinSpoken(['Only 3 left', 'Only 3 left. Bulk orders start at 10.'])).toBe('Only 3 left. Bulk orders start at 10.');
  });

  test('blank messages are dropped; one message is said as it is', () => {
    expect(joinSpoken(['  ', 'You are offline, showing saved items', ''])).toBe('You are offline, showing saved items');
    expect(joinSpoken([])).toBe('');
  });
});

describe('announce', () => {
  test('the messages of one render make one announcement, queued behind current speech on iOS', async () => {
    announce('Enter your name');
    announce('Enter your email');
    announce('Enter your name');
    expect(said()).toEqual([]);
    await settleAnnouncements();
    expect(said()).toEqual(['Enter your name. Enter your email']);
    const spy = jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions);
    expect(spy).toHaveBeenCalledWith('Enter your name. Enter your email', { queue: true });
  });

  test('a press’s message joins the render it causes, given before the state change (one microtask later)', async () => {
    announce('Pencil removed from your cart');
    void Promise.resolve().then(() => announce('One item needs your attention before checkout.'));
    await settleAnnouncements();
    expect(said()).toEqual(['Pencil removed from your cart. One item needs your attention before checkout.']);
  });

  test('messages of two renders, a while apart, make two announcements', async () => {
    announce('Quantity 2');
    await settleAnnouncements();
    announce('Quantity 3');
    await settleAnnouncements();
    expect(said()).toEqual(['Quantity 2', 'Quantity 3']);
  });

  test('a message gone by the time the batch is said is left out', async () => {
    let showing = true;
    announce('Link copied');
    announce('Only 2 left.', () => showing);
    showing = false;
    await settleAnnouncements();
    expect(said()).toEqual(['Link copied']);
  });

  test('a blank message says nothing', async () => {
    announce('   ');
    await settleAnnouncements();
    expect(said()).toEqual([]);
  });
});

describe('the native splash', () => {
  beforeEach(() => __resetAnnouncementsForTests({ splashGone: false }));

  test('nothing is said under it; when it goes, what still shows is said in one announcement', async () => {
    let gone = false;
    announce('You are offline, showing saved items');
    announce('Couldn’t load products.', () => !gone);
    announce('Couldn’t load categories.');
    gone = true;
    await settleAnnouncements();
    expect(said()).toEqual([]);
    markScreenReady();
    markScreenReady();
    await settleAnnouncements();
    expect(said()).toEqual(['You are offline, showing saved items. Couldn’t load categories.']);
  });

  test('after it, messages go through the batch again', async () => {
    markScreenReady();
    announce('Quantity 2');
    await settleAnnouncements();
    expect(said()).toEqual(['Quantity 2']);
  });
});

test('the test reset: a batch already on its way is not said', async () => {
  announce('From the last test');
  __resetAnnouncementsForTests();
  announce('This test’s');
  await settleAnnouncements();
  expect(said()).toEqual(['This test’s']);
});
