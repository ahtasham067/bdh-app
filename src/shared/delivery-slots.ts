// Vendored from bdh lib/delivery-slots.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// Delivery time slots and days off, as the admin sets them (Store → Delivery times, Store → Days off;
// store_settings), and the rules both the browser and the server apply to them. Everything runs on the
// shop's clock (Asia/Karachi): the server works out the options and checks the order, so a customer's
// device time never decides what can be ordered.
//
// A slot offered to a customer is a date and a time, stored on the order as "2026-10-22 11:00-12:00",
// which reads the same whatever the slots become later. Orders placed before keep their older values
// ("today-11:00-AM", "tomorrow-3:00-PM", or "11:00-AM" for a manual order), read with the two slots the
// shop had then.

export const STORE_TIME_ZONE = 'Asia/Karachi';
/** How many days ahead delivery may be booked (and the options are looked for). */
export const BOOKING_DAYS = 14;
export const MAX_SLOTS = 12;
export const MAX_LEAD_MINUTES = 1440;
export const MAX_CLOSURE_TEXT = 200;
const MAX_CLOSURE_DATES = 366;

export interface SlotConfig {
  /** "HH:MM", 24-hour, in the shop's time. */
  start: string;
  end: string;
  enabled: boolean;
}

export interface ClosureDate {
  /** "YYYY-MM-DD", the shop's date. */
  date: string;
  reason: string | null;
}

export interface DeliverySchedule {
  slots: SlotConfig[];
  /** How long before a slot starts customers must order. */
  leadMinutes: number;
  /** Weekdays the shop is closed every week: 0 = Sunday … 6 = Saturday. */
  closedWeekdays: number[];
  closureDates: ClosureDate[];
  weeklyClosureMessage: string | null;
}

/** The slots the shop had before they could be set (and the store_settings defaults). */
export const DEFAULT_SCHEDULE: DeliverySchedule = {
  slots: [
    { start: '11:00', end: '12:00', enabled: true },
    { start: '15:00', end: '16:00', enabled: true },
  ],
  leadMinutes: 60,
  closedWeekdays: [],
  closureDates: [],
  weeklyClosureMessage: null,
};

/** A delivery time a customer can choose: `id` is the value the order stores. */
export interface DeliverySlot {
  id: string;
  date: string;
  label: string;
  sub: string;
  /** "Today", "Tomorrow" or "Wed 22 Oct". */
  dateLabel: string;
  disabled: boolean;
}

/** Whether customers can order now, and the delivery times they can choose (GET /ordering). */
export interface OrderingStatus {
  open: boolean;
  /** Why the shop doesn't take orders today; null while it does. */
  message: string | null;
  today: string;
  todayLabel: string;
  /** The next day the shop takes orders again, when it is closed today. */
  nextOpenDate: string | null;
  nextOpenLabel: string | null;
  leadMinutes: number;
  options: DeliverySlot[];
}

export const DEFAULT_CLOSED_MESSAGE =
  'We are not accepting orders today because the store is closed. Please visit us on our next available business day.';

export const SLOT_MESSAGES = {
  unavailable: 'That delivery time is no longer available. Please choose another one.',
  closedDay: (day: string) => `The shop is closed on ${day}, so there is no delivery that day. Please choose another delivery day.`,
} as const;

// --- The shop's clock --------------------------------------------------------------------------------

/** The shop's date ("YYYY-MM-DD"), its weekday (0 = Sunday) and the minutes since its midnight. */
export interface StoreMoment {
  date: string;
  weekday: number;
  minutes: number;
}

const clockFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: STORE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * `now` on the shop's clock. `timeOfDay` ("HH:MM") replaces the time but keeps the date: the test
 * stack's STORE_CLOCK_TIME, so its slots don't depend on when the tests run.
 */
export function storeMoment(now: Date, timeOfDay?: string | null): StoreMoment {
  const parts = Object.fromEntries(clockFormat.formatToParts(now).map((part) => [part.type, part.value]));
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const fixed = timeOfDay && TIME.test(timeOfDay) ? minutesOf(timeOfDay) : null;
  return { date, weekday: weekdayOf(date), minutes: fixed ?? Number(parts.hour) * 60 + Number(parts.minute) };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function dateUtc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

export function isDate(value: unknown): value is string {
  return typeof value === 'string' && DATE.test(value) && dateUtc(value).toISOString().slice(0, 10) === value;
}

export function addDays(date: string, days: number): string {
  const next = dateUtc(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((dateUtc(to).getTime() - dateUtc(from).getTime()) / 86_400_000);
}

export function weekdayOf(date: string): number {
  return dateUtc(date).getUTCDay();
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const dayFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

/** "Wed 22 Oct". */
export function shortDate(date: string): string {
  return dayFormat.format(dateUtc(date)).replace(',', '');
}

/** "Today", "Tomorrow" or "Wed 22 Oct", from the shop's today. */
export function dateLabel(date: string, today: string): string {
  const days = daysBetween(today, date);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return shortDate(date);
}

// --- Slots ---------------------------------------------------------------------------------------------

function clock12(time: string): { text: string; meridiem: 'AM' | 'PM' } {
  const [hours, minutes] = time.split(':').map(Number);
  return { text: `${hours % 12 === 0 ? 12 : hours % 12}:${String(minutes).padStart(2, '0')}`, meridiem: hours < 12 ? 'AM' : 'PM' };
}

/** "11:00 AM - 12:00 PM", "3:00 - 4:00 PM" (one AM/PM when both share it), as the slots always read. */
export function slotLabel(start: string, end: string): string {
  const [from, to] = [clock12(start), clock12(end)];
  return `${from.text}${from.meridiem === to.meridiem ? '' : ` ${from.meridiem}`} - ${to.text} ${to.meridiem}`;
}

/** "Morning Delivery", "Afternoon Delivery" or "Evening Delivery", from the start time. */
export function slotSub(start: string): string {
  const hour = Number(start.slice(0, 2));
  return hour < 12 ? 'Morning Delivery' : hour < 17 ? 'Afternoon Delivery' : 'Evening Delivery';
}

/** The id the older slot values used for a start time: "11:00-AM", "3:00-PM". */
export function legacySlotId(start: string): string {
  const { text, meridiem } = clock12(start);
  return `${text}-${meridiem}`;
}

/** The value an order stores for a slot on a date. */
export function slotValue(date: string, slot: Pick<SlotConfig, 'start' | 'end'>): string {
  return `${date} ${slot.start}-${slot.end}`;
}

const enabledSlots = (schedule: DeliverySchedule) =>
  schedule.slots.filter((slot) => slot.enabled).sort((a, b) => minutesOf(a.start) - minutesOf(b.start));

/** Whether a slot `days` after today can still be ordered: up to `leadMinutes` before it starts. */
function orderable(slot: SlotConfig, days: number, moment: StoreMoment, leadMinutes: number): boolean {
  return moment.minutes < days * 1440 + minutesOf(slot.start) - leadMinutes;
}

// --- Days off ------------------------------------------------------------------------------------------

/** Whether the shop is closed on a date, and what it says about it (the date's reason, else the weekly message). */
export function closureOn(date: string, schedule: DeliverySchedule): { closed: boolean; reason: string | null } {
  const dated = schedule.closureDates.find((closure) => closure.date === date);
  if (dated) return { closed: true, reason: dated.reason || null };
  if (schedule.closedWeekdays.includes(weekdayOf(date))) return { closed: true, reason: schedule.weeklyClosureMessage || null };
  return { closed: false, reason: null };
}

/** The first day from `date` on (or after it) the shop is open; null when none is within a year. */
export function nextOpenDate(date: string, schedule: DeliverySchedule, includeDate = false): string | null {
  for (let days = includeDate ? 0 : 1; days <= 366; days += 1) {
    const candidate = addDays(date, days);
    if (!closureOn(candidate, schedule).closed) return candidate;
  }
  return null;
}

// --- What customers are offered -------------------------------------------------------------------

/**
 * The delivery times offered: the remaining slots of the first open day that has any, and, when some of
 * that day's slots have passed already, the next open day's slots as well (as the shop always did:
 * today's two slots in the morning, today's last one and tomorrow's after 10:00, tomorrow's after 14:00).
 * Closed days are skipped; at most BOOKING_DAYS ahead.
 */
export function deliveryOptions(schedule: DeliverySchedule, moment: StoreMoment): DeliverySlot[] {
  const enabled = enabledSlots(schedule);
  if (enabled.length === 0) return [];
  const options: DeliverySlot[] = [];
  let days = 0;
  for (let offset = 0; offset < BOOKING_DAYS && days < 2; offset += 1) {
    const date = addDays(moment.date, offset);
    if (closureOn(date, schedule).closed) continue;
    const open = enabled.filter((slot) => orderable(slot, offset, moment, schedule.leadMinutes));
    if (open.length === 0) continue;
    for (const slot of open) {
      options.push({ id: slotValue(date, slot), date, label: slotLabel(slot.start, slot.end), sub: slotSub(slot.start), dateLabel: dateLabel(date, moment.date), disabled: false });
    }
    days += 1;
    // A whole day of slots is enough.
    if (days === 1 && open.length === enabled.length) break;
  }
  return options;
}

export function orderingStatus(schedule: DeliverySchedule, moment: StoreMoment): OrderingStatus {
  const today = closureOn(moment.date, schedule);
  const next = today.closed ? nextOpenDate(moment.date, schedule) : null;
  return {
    open: !today.closed,
    message: today.closed ? today.reason || DEFAULT_CLOSED_MESSAGE : null,
    today: moment.date,
    todayLabel: shortDate(moment.date),
    nextOpenDate: next,
    nextOpenLabel: next ? dateLabel(next, moment.date) : null,
    leadMinutes: schedule.leadMinutes,
    options: deliveryOptions(schedule, moment),
  };
}

/** The message a customer gets when the shop is closed today, with the day it opens again. */
export function closedMessage(status: Pick<OrderingStatus, 'message' | 'nextOpenLabel'>): string {
  const message = status.message ?? DEFAULT_CLOSED_MESSAGE;
  return status.nextOpenLabel ? `${message} Orders open again ${status.nextOpenLabel === 'Tomorrow' ? 'tomorrow' : `on ${status.nextOpenLabel}`}.` : message;
}

const LEGACY_VALUE = /^(today|tomorrow)-(\d{1,2}:\d{2}-(?:AM|PM))$/;
const VALUE = /^(\d{4}-\d{2}-\d{2}) ([01]\d:[0-5]\d|2[0-3]:[0-5]\d)-([01]\d:[0-5]\d|2[0-3]:[0-5]\d)$/;

/**
 * Why a customer's chosen delivery time can't be taken now; null when it can. It must be one of the
 * enabled slots, on an open day, no more than BOOKING_DAYS ahead, ordered before its cutoff. A value from
 * a page loaded before the slots could be set ("today-11:00-AM") is the slot starting at that time.
 */
export function slotProblem(value: string, schedule: DeliverySchedule, moment: StoreMoment): string | null {
  let date: string;
  let slot: SlotConfig | undefined;
  const legacy = LEGACY_VALUE.exec(value);
  const current = VALUE.exec(value);
  if (legacy) {
    date = legacy[1] === 'today' ? moment.date : addDays(moment.date, 1);
    slot = enabledSlots(schedule).find((candidate) => legacySlotId(candidate.start) === legacy[2]);
  } else if (current && isDate(current[1])) {
    date = current[1];
    slot = enabledSlots(schedule).find((candidate) => candidate.start === current[2] && candidate.end === current[3]);
  } else {
    return SLOT_MESSAGES.unavailable;
  }
  const days = daysBetween(moment.date, date);
  if (!slot || days < 0 || days >= BOOKING_DAYS) return SLOT_MESSAGES.unavailable;
  if (closureOn(date, schedule).closed) return SLOT_MESSAGES.closedDay(shortDate(date));
  return orderable(slot, days, moment, schedule.leadMinutes) ? null : SLOT_MESSAGES.unavailable;
}

// --- Reading orders ----------------------------------------------------------------------------------

/** The two slots the shop had before they could be set, for orders placed then. */
const LEGACY_SLOTS: Record<string, string> = { '11:00-AM': '11:00 AM - 12:00 PM', '3:00-PM': '3:00 - 4:00 PM' };

/**
 * A stored slot as words, for order pages: "2026-10-22 11:00-12:00" → "Wed 22 Oct, 11:00 AM - 12:00 PM".
 * Older values: "today-11:00-AM" → "Same day, 11:00 AM - 12:00 PM", "tomorrow-3:00-PM" → "Next day,
 * 3:00 - 4:00 PM" (relative to the day the order was placed), and a manual order's "11:00-AM" alone.
 */
export function formatDeliverySlot(slotId: string | null | undefined): string {
  if (!slotId) return 'Not specified';
  const current = VALUE.exec(slotId);
  if (current && isDate(current[1])) return `${shortDate(current[1])}, ${slotLabel(current[2], current[3])}`;
  const [, day, id] = /^(?:(today|tomorrow)-)?(.+)$/.exec(slotId) ?? [];
  const label = LEGACY_SLOTS[id];
  if (!label) return slotId;
  if (day === 'today') return `Same day, ${label}`;
  if (day === 'tomorrow') return `Next day, ${label}`;
  return label;
}

// --- Checking what the admin saves -------------------------------------------------------------------

const asText = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** The admin's slots: valid times, each ending after it starts, none overlapping, at least one enabled. */
export function parseSlots(value: unknown): { slots: SlotConfig[]; errors: string[] } {
  if (!Array.isArray(value)) return { slots: [], errors: ['The delivery times could not be read. Please reload the page and try again.'] };
  if (value.length === 0) return { slots: [], errors: ['Add at least one delivery time.'] };
  const errors: string[] = [];
  const slots: SlotConfig[] = [];
  if (value.length > MAX_SLOTS) errors.push(`There can be at most ${MAX_SLOTS} delivery times.`);
  value.forEach((entry, index) => {
    const row = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const [start, end] = [asText(row.start), asText(row.end)];
    const label = `Time ${index + 1}`;
    if (!TIME.test(start) || !TIME.test(end)) {
      errors.push(`${label}: enter a start and an end time.`);
      return;
    }
    if (minutesOf(end) <= minutesOf(start)) {
      errors.push(`${label}: the end time must be after the start time.`);
      return;
    }
    slots.push({ start, end, enabled: row.enabled !== false });
  });
  const sorted = [...slots].sort((a, b) => minutesOf(a.start) - minutesOf(b.start));
  for (let index = 1; index < sorted.length; index += 1) {
    const [before, after] = [sorted[index - 1], sorted[index]];
    if (minutesOf(after.start) < minutesOf(before.end)) {
      errors.push(`${slotLabel(before.start, before.end)} and ${slotLabel(after.start, after.end)} overlap. Delivery times can't overlap.`);
    }
  }
  if (errors.length === 0 && !slots.some((slot) => slot.enabled)) errors.push('Keep at least one delivery time switched on, or customers can\'t order.');
  return { slots: sorted, errors };
}

export function parseLeadMinutes(value: unknown): { minutes: number; error: string | null } {
  const minutes = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  return Number.isInteger(minutes) && minutes >= 0 && minutes <= MAX_LEAD_MINUTES
    ? { minutes, error: null }
    : { minutes: 0, error: `The order cutoff must be a whole number of minutes from 0 to ${MAX_LEAD_MINUTES}.` };
}

export function parseClosedWeekdays(value: unknown): { weekdays: number[]; error: string | null } {
  if (!Array.isArray(value) || !value.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)) {
    return { weekdays: [], error: 'The weekly days off could not be read. Please reload the page and try again.' };
  }
  const weekdays = [...new Set(value as number[])].sort((a, b) => a - b);
  if (weekdays.length === 7) return { weekdays, error: 'Leave at least one day of the week open.' };
  return { weekdays, error: null };
}

/** A closure message: optional text up to MAX_CLOSURE_TEXT characters (null when empty). */
export function parseClosureText(value: unknown, label: string): { text: string | null; error: string | null } {
  if (value === null || value === undefined) return { text: null, error: null };
  if (typeof value !== 'string') return { text: null, error: `${label} must be text.` };
  const text = value.replace(/\s+/g, ' ').trim();
  if (Array.from(text).length > MAX_CLOSURE_TEXT) return { text: null, error: `${label} can be at most ${MAX_CLOSURE_TEXT} characters.` };
  return { text: text || null, error: null };
}

/** The closed dates: valid, each once, with an optional reason; dates already past are dropped. */
export function parseClosureDates(value: unknown, today: string): { dates: ClosureDate[]; errors: string[] } {
  if (!Array.isArray(value)) return { dates: [], errors: ['The days off could not be read. Please reload the page and try again.'] };
  const errors: string[] = [];
  const dates: ClosureDate[] = [];
  for (const entry of value) {
    const row = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    if (!isDate(row.date)) {
      errors.push(`“${String(row.date ?? '')}” is not a date.`);
      continue;
    }
    const { text, error } = parseClosureText(row.reason, `The reason for ${shortDate(row.date)}`);
    if (error) errors.push(error);
    if (dates.some((closure) => closure.date === row.date)) errors.push(`${shortDate(row.date)} is listed twice.`);
    else if (row.date >= today) dates.push({ date: row.date, reason: text });
  }
  if (dates.length > MAX_CLOSURE_DATES) errors.push(`There can be at most ${MAX_CLOSURE_DATES} days off.`);
  return { dates: dates.sort((a, b) => a.date.localeCompare(b.date)), errors };
}
