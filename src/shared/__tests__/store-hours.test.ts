// Vendored from bdh lib/__tests__/store-hours.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import {
  dayLabel,
  DEFAULT_STORE_HOURS,
  hoursNote,
  hoursRows,
  openingHoursSpecification,
  parseStoreHours,
  rangeLabel,
  storedStoreHours,
  type StoreHours,
} from '../store-hours';

const week = (ranges: (day: number) => { open: string; close: string }[]): StoreHours => [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, ranges: ranges(day) }));

describe('store hours', () => {
  test('the default: Saturday to Thursday, then Friday with its break', () => {
    expect(hoursRows(DEFAULT_STORE_HOURS)).toEqual([
      { label: 'Saturday to Thursday', value: '8:00 AM – 9:00 PM' },
      { label: 'Friday', value: '8:00 – 11:00 AM and 3:00 – 9:00 PM' },
    ]);
    expect(hoursNote(DEFAULT_STORE_HOURS)).toBe('Closed on Friday from 11:00 AM to 3:00 PM.');
    expect(openingHoursSpecification(DEFAULT_STORE_HOURS)).toEqual([
      { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'], opens: '08:00', closes: '21:00' },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Friday', opens: '08:00', closes: '11:00' },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Friday', opens: '15:00', closes: '21:00' },
    ]);
  });

  test('every day the same, a closed day, two days', () => {
    expect(hoursRows(week(() => [{ open: '09:00', close: '22:30' }]))).toEqual([{ label: 'Every day', value: '9:00 AM – 10:30 PM' }]);
    const sundayOff = week((day) => (day === 0 ? [] : [{ open: '10:00', close: '20:00' }]));
    expect(hoursRows(sundayOff)).toEqual([
      { label: 'Monday to Saturday', value: '10:00 AM – 8:00 PM' },
      { label: 'Sunday', value: 'Closed' },
    ]);
    expect(hoursNote(sundayOff)).toBe('');
    expect(openingHoursSpecification(sundayOff)).toHaveLength(1);
    const weekend = week((day) => (day === 0 || day === 6 ? [] : [{ open: '10:00', close: '20:00' }]));
    expect(hoursRows(weekend)[1]).toEqual({ label: 'Saturday and Sunday', value: 'Closed' });
  });

  test('labels: same half of the day, noon and midnight', () => {
    expect(rangeLabel({ open: '08:00', close: '11:00' })).toBe('8:00 – 11:00 AM');
    expect(rangeLabel({ open: '12:00', close: '23:59' })).toBe('12:00 – 11:59 PM');
    expect(rangeLabel({ open: '00:30', close: '12:00' })).toBe('12:30 AM – 12:00 PM');
    expect(dayLabel([])).toBe('Closed');
  });

  test('the admin’s hours are checked, every problem listed', () => {
    expect(parseStoreHours(DEFAULT_STORE_HOURS)).toEqual({ hours: DEFAULT_STORE_HOURS, errors: [] });
    expect(parseStoreHours([]).errors).toEqual(['Send the hours of all seven days.']);
    const bad = week((day) =>
      day === 1
        ? [{ open: '10:00', close: '09:00' }]
        : day === 2
          ? [{ open: '08:00', close: '12:00' }, { open: '11:00', close: '18:00' }]
          : day === 3
            ? [{ open: '8am', close: '' }]
            : day === 4
              ? [{ open: '08:00', close: '09:00' }, { open: '10:00', close: '11:00' }, { open: '12:00', close: '13:00' }]
              : [],
    );
    expect(parseStoreHours(bad).errors).toEqual([
      'Monday: the closing time must be after the opening time.',
      'Tuesday: the second opening must start after the first one closes.',
      'Wednesday: enter the opening and closing time.',
      'Thursday: at most 2 opening times (one break).',
    ]);
  });

  test('stored hours that can’t be read give the defaults', () => {
    expect(storedStoreHours(null)).toEqual(DEFAULT_STORE_HOURS);
    expect(storedStoreHours([{ day: 0 }])).toEqual(DEFAULT_STORE_HOURS);
    const closedSunday = week((day) => (day === 0 ? [] : [{ open: '10:00', close: '20:00' }]));
    expect(storedStoreHours(closedSunday)).toEqual(closedSunday);
  });
});
