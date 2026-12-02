// Vendored from bdh lib/__tests__/delivery-cities.test.ts at faebcba: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { cityNameKey, deliveryCityList, listedCity, sameCityName, type CourierCityRow } from '../delivery-cities';

// The rows are this test's own stub of a courier's list (ids and names are test values only).
const rows: CourierCityRow[] = [
  { id: '12', name: 'Lahore', allowAsDestination: true },
  { id: '3', name: 'SAHIWAL', allowAsDestination: null },
  { id: '7', name: 'Okara' },
  { id: '40', name: 'Origin Only', allowAsDestination: false },
  { id: '9', name: 'D.G. Khan', allowAsDestination: true },
  { id: '15', name: 'lahore', allowAsDestination: true },
  { id: '2', name: '   ', allowAsDestination: true },
];

describe('the shop city list from the courier list', () => {
  test('takes the cities that take deliveries, once per name, alphabetical, with the courier spelling', () => {
    expect(deliveryCityList(rows)).toEqual([
      { name: 'D.G. Khan', id: '9' },
      { name: 'Lahore', id: null },
      { name: 'Okara', id: '7' },
      { name: 'SAHIWAL', id: '3' },
    ]);
  });

  test('a name listed under two ids keeps no id (a booking then needs staff); the lower id spells it', () => {
    const lahore = deliveryCityList(rows).find((city) => cityNameKey(city.name) === 'lahore');
    expect(lahore).toEqual({ name: 'Lahore', id: null });
  });

  test('an empty courier list gives an empty city list', () => {
    expect(deliveryCityList([])).toEqual([]);
  });

  test('finds a typed city on the list, case, dots and spaces aside', () => {
    const list = deliveryCityList(rows);
    expect(listedCity('sahiwal', list)).toEqual({ name: 'SAHIWAL', id: '3' });
    expect(listedCity(' dg khan ', list)).toEqual({ name: 'D.G. Khan', id: '9' });
    expect(listedCity('Origin Only', list)).toBeNull();
    expect(listedCity('Kasur', list)).toBeNull();
    expect(listedCity('', list)).toBeNull();
    expect(listedCity(42, list)).toBeNull();
    expect(listedCity('Sahiwal', [])).toBeNull();
  });

  test('the same place by name, for the local zone', () => {
    expect(sameCityName('SAHIWAL', 'Sahiwal')).toBe(true);
    expect(sameCityName('D.G. Khan', 'dg-khan')).toBe(true);
    expect(sameCityName('Sahiwal', 'Okara')).toBe(false);
    expect(sameCityName('', '')).toBe(false);
    expect(sameCityName(null, 'Sahiwal')).toBe(false);
    expect(sameCityName('...', '---')).toBe(false);
  });
});
