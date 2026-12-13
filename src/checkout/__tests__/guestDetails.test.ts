import * as SecureStore from 'expo-secure-store';

import { forgetGuestDetails, GUEST_DETAILS_KEY, readGuestDetails, saveGuestDetails } from '@/checkout/guestDetails';

const secure = jest.requireMock('expo-secure-store') as { __reset: () => void; setItemAsync: jest.Mock; getItemAsync: jest.Mock };
const sara = { name: 'Sara Ahmed', phone: '0300 1234567', email: '', address: 'House 5, Street 2, Farid Town', city: 'Sahiwal' };

beforeEach(() => secure.__reset());

test('kept, read back and forgotten, under the website’s key', async () => {
  expect(await readGuestDetails()).toBeNull();
  await saveGuestDetails(sara);
  expect(JSON.parse((await SecureStore.getItemAsync(GUEST_DETAILS_KEY)) ?? '')).toEqual(sara);
  expect(await readGuestDetails()).toEqual(sara);
  await forgetGuestDetails();
  expect(await readGuestDetails()).toBeNull();
});

test('a field that isn’t text reads as empty; unreadable JSON as nothing', async () => {
  await SecureStore.setItemAsync(GUEST_DETAILS_KEY, '{"name": 5, "phone": "0300"}');
  expect(await readGuestDetails()).toEqual({ name: '', phone: '0300', email: '', address: '', city: '' });
  await SecureStore.setItemAsync(GUEST_DETAILS_KEY, '{not json');
  expect(await readGuestDetails()).toBeNull();
});

test('the phone refusing the value: not remembered, no error', async () => {
  secure.setItemAsync.mockRejectedValueOnce(new Error('value too large'));
  await expect(saveGuestDetails(sara)).resolves.toBeUndefined();
  expect(await readGuestDetails()).toBeNull();
  secure.getItemAsync.mockRejectedValueOnce(new Error('keychain locked'));
  expect(await readGuestDetails()).toBeNull();
});
