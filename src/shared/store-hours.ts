// Vendored from bdh lib/store-hours.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// The shop's opening hours, which the admin sets (Store → Store hours; store_settings.store_hours):
// one timetable for all the outlets. Each weekday is closed or open for one or two time ranges (two
// when the shop closes for a break, as on Friday), "HH:MM" in the shop's time. Shared by the browser
// (the admin page, the visit cards) and the server (the API, the FAQ, llms.txt, the structured data).

export interface TimeRange {
  open: string;
  close: string;
}

/** One weekday: 0 = Sunday … 6 = Saturday, closed when `ranges` is empty. */
export interface DayHours {
  day: number;
  ranges: TimeRange[];
}

/** Seven days, Sunday first. */
export type StoreHours = DayHours[];

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export const MAX_RANGES_PER_DAY = 2;

/** The hours before the admin sets any: 8 AM to 9 PM, and on Friday closed from 11 AM to 3 PM. */
export const DEFAULT_STORE_HOURS: StoreHours = WEEKDAYS.map((_, day) => ({
  day,
  ranges:
    day === 5
      ? [
          { open: '08:00', close: '11:00' },
          { open: '15:00', close: '21:00' },
        ]
      : [{ open: '08:00', close: '21:00' }],
}));

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const rangeOf = (value: unknown): TimeRange | null => {
  if (!value || typeof value !== 'object') return null;
  const { open, close } = value as Record<string, unknown>;
  return typeof open === 'string' && typeof close === 'string' ? { open, close } : null;
};

/**
 * Checks hours sent by the admin: seven days, each with at most two ranges, a valid start before its
 * end, the second after the first. Every problem is listed, in the admin's words.
 */
export function parseStoreHours(value: unknown): { hours: StoreHours; errors: string[] } {
  const errors: string[] = [];
  if (!Array.isArray(value) || value.length !== 7) return { hours: DEFAULT_STORE_HOURS, errors: ['Send the hours of all seven days.'] };
  const hours: StoreHours = [];
  for (let day = 0; day < 7; day += 1) {
    const entry = value.find((item) => item && typeof item === 'object' && (item as Record<string, unknown>).day === day) as Record<string, unknown> | undefined;
    const name = WEEKDAYS[day];
    if (!entry || !Array.isArray(entry.ranges)) {
      errors.push(`${name}: its hours are missing.`);
      hours.push({ day, ranges: [] });
      continue;
    }
    const ranges = entry.ranges.map(rangeOf);
    if (ranges.length > MAX_RANGES_PER_DAY) errors.push(`${name}: at most ${MAX_RANGES_PER_DAY} opening times (one break).`);
    const valid: TimeRange[] = [];
    ranges.slice(0, MAX_RANGES_PER_DAY).forEach((range, index) => {
      if (!range || !TIME.test(range.open) || !TIME.test(range.close)) {
        errors.push(`${name}: enter the opening and closing time${ranges.length > 1 ? ` of opening ${index + 1}` : ''}.`);
      } else if (range.close <= range.open) {
        errors.push(`${name}: the closing time must be after the opening time.`);
      } else valid.push(range);
    });
    if (valid.length === 2 && valid[1].open <= valid[0].close) errors.push(`${name}: the second opening must start after the first one closes.`);
    hours.push({ day, ranges: valid });
  }
  return { hours, errors };
}

/** Stored hours, as read back: anything unreadable gives the defaults. */
export function storedStoreHours(value: unknown): StoreHours {
  const { hours, errors } = parseStoreHours(value);
  return errors.length > 0 ? DEFAULT_STORE_HOURS : hours;
}

/** "8:00 AM", or "8:00" when `meridiem` is false. */
function clock(time: string, meridiem = true): string {
  const [hour, minute] = time.split(':').map(Number);
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}:${String(minute).padStart(2, '0')}${meridiem ? ` ${hour < 12 ? 'AM' : 'PM'}` : ''}`;
}

/** "8:00 AM – 9:00 PM", or "8:00 – 11:00 AM" when both ends are in the same half of the day. */
export function rangeLabel({ open, close }: TimeRange): string {
  const sameHalf = Number(open.slice(0, 2)) < 12 === Number(close.slice(0, 2)) < 12;
  return `${clock(open, !sameHalf)} – ${clock(close)}`;
}

/** A day's hours in words: "8:00 – 11:00 AM and 3:00 – 9:00 PM", or "Closed". */
export function dayLabel(ranges: TimeRange[]): string {
  return ranges.length === 0 ? 'Closed' : ranges.map(rangeLabel).join(' and ');
}

const signature = (ranges: TimeRange[]) => ranges.map((range) => `${range.open}-${range.close}`).join(',');

/**
 * The days grouped into runs of the same hours, in the week's order, the longest run first: for the
 * default hours, Saturday to Thursday, then Friday.
 */
function runs(hours: StoreHours): { days: number[]; ranges: TimeRange[] }[] {
  const byDay = WEEKDAYS.map((_, day) => hours.find((entry) => entry.day === day)?.ranges ?? []);
  const keys = byDay.map(signature);
  if (keys.every((key) => key === keys[0])) return [{ days: [0, 1, 2, 3, 4, 5, 6], ranges: byDay[0] }];
  // Where a run starts: a day whose hours differ from the day before it (the week wraps around).
  const starts = keys.map((key, day) => (key !== keys[(day + 6) % 7] ? day : -1)).filter((day) => day >= 0);
  const groups = starts.map((start) => {
    const days = [start];
    for (let day = (start + 1) % 7; keys[day] === keys[start] && day !== start; day = (day + 1) % 7) days.push(day);
    return { days, ranges: byDay[start] };
  });
  const longest = groups.reduce((best, group, index) => (group.days.length > groups[best].days.length ? index : best), 0);
  return [...groups.slice(longest), ...groups.slice(0, longest)];
}

/** "Saturday to Thursday", "Friday", "Every day". */
function daysLabel(days: number[]): string {
  if (days.length === 7) return 'Every day';
  if (days.length === 1) return WEEKDAYS[days[0]];
  if (days.length === 2) return `${WEEKDAYS[days[0]]} and ${WEEKDAYS[days[1]]}`;
  return `${WEEKDAYS[days[0]]} to ${WEEKDAYS[days[days.length - 1]]}`;
}

/** The hours as rows to show: [{ label: 'Saturday to Thursday', value: '8:00 AM – 9:00 PM' }, …]. */
export function hoursRows(hours: StoreHours): { label: string; value: string }[] {
  return runs(hours).map((group) => ({ label: daysLabel(group.days), value: dayLabel(group.ranges) }));
}

/** A line under the rows for each break: "Closed on Friday from 11:00 AM to 3:00 PM."; empty when none. */
export function hoursNote(hours: StoreHours): string {
  return runs(hours)
    .filter((group) => group.ranges.length === 2)
    .map((group) => `Closed on ${daysLabel(group.days)} from ${clock(group.ranges[0].close)} to ${clock(group.ranges[1].open)}.`)
    .join(' ');
}

/** The hours for schema.org: one OpeningHoursSpecification per run and range. */
export function openingHoursSpecification(hours: StoreHours) {
  return runs(hours).flatMap((group) =>
    group.ranges.map((range) => ({
      '@type': 'OpeningHoursSpecification' as const,
      dayOfWeek: group.days.length === 1 ? WEEKDAYS[group.days[0]] : group.days.map((day) => WEEKDAYS[day]),
      opens: range.open,
      closes: range.close,
    })),
  );
}
