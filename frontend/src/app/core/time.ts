/** The clinic runs on Egypt time. The backend stores and sends UTC; the UI shows Africa/Cairo. */
export const CLINIC_TZ = 'Africa/Cairo';

const PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: CLINIC_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function parts(ms: number) {
  const o: Record<string, number> = {};
  for (const p of PARTS.formatToParts(new Date(ms))) if (p.type !== 'literal') o[p.type] = Number(p.value);
  return o;
}

/** Cairo's offset from UTC at the given instant, in milliseconds (handles Egypt's DST). */
export function cairoOffsetMs(ms: number): number {
  const p = parts(ms);
  return Date.UTC(p['year'], p['month'] - 1, p['day'], p['hour'], p['minute'], p['second']) - Math.floor(ms / 1000) * 1000;
}

/** 'YYYY-MM-DD' + 'HH:mm' wall-clock time in Cairo -> UTC ISO string. */
export function cairoLocalToUtc(date: string, time: string): string {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess - cairoOffsetMs(guess);
  t = guess - cairoOffsetMs(t); // second pass settles DST boundaries
  return new Date(t).toISOString();
}

/** UTC ISO -> 'YYYY-MM-DD' in Cairo. */
export function cairoDateKey(iso: string | Date): string {
  const p = parts(new Date(iso).getTime());
  return `${p['year']}-${String(p['month']).padStart(2, '0')}-${String(p['day']).padStart(2, '0')}`;
}

/** UTC ISO -> 'HH:mm' in Cairo. */
export function cairoTimeKey(iso: string | Date): string {
  const p = parts(new Date(iso).getTime());
  return `${String(p['hour']).padStart(2, '0')}:${String(p['minute']).padStart(2, '0')}`;
}

export const cairoToday = () => cairoDateKey(new Date());

/** First valid instant of a Cairo day; the spring DST transition skips midnight. */
export function cairoDayStartUtc(date: string): string {
  for (let hour = 0; hour <= 3; hour++) {
    const wall = `${String(hour).padStart(2, '0')}:00`;
    const utc = cairoLocalToUtc(date, wall);
    if (cairoDateKey(utc) === date && cairoTimeKey(utc) === wall) return utc;
  }
  throw new Error('Choose a valid Cairo calendar date.');
}

/** datetime-local inputs are Cairo wall time, independently of the browser time zone. */
export function cairoDateTimeInputToUtc(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error('Choose a date and time.');
  const date = value.slice(0, 10), time = value.slice(11);
  const utc = cairoLocalToUtc(date, time);
  const matches = (instant: string) => cairoDateKey(instant) === date && cairoTimeKey(instant) === time;
  if (!matches(utc)) throw new Error('This Cairo time does not exist because the clocks change. Choose another time.');
  if ([-60, 60].some(minutes => matches(new Date(Date.parse(utc) + minutes * 60_000).toISOString())))
    throw new Error('This Cairo time occurs twice because the clocks change. Choose another time.');
  return utc;
}

export function addDays(dateKey: string, n: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 0 = Sunday ... 6 = Saturday, for a 'YYYY-MM-DD' key. */
export function weekday(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** First day (Sunday) of the week that contains `dateKey`. */
export const weekStart = (dateKey: string) => addDays(dateKey, -weekday(dateKey));

/** The `count` calendar months ending with the month of `dateKey`, as 'YYYY-MM', oldest first. */
export function monthsUpTo(dateKey: string, count: number): string[] {
  const [y, m] = dateKey.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(y, m - count + i, 1)).toISOString().slice(0, 7));
}

export type CairoFormat = 'date' | 'time' | 'datetime' | 'long';

const FORMATS: Record<CairoFormat, Intl.DateTimeFormatOptions> = {
  date: { year: 'numeric', month: 'short', day: 'numeric' },
  time: { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
  datetime: { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
  long: { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
};

export function formatCairo(value: string | Date | null | undefined, format: CairoFormat = 'datetime'): string {
  if (!value) return '';
  // a bare calendar date (date of birth, history day) has no time zone: never shift it
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return format === 'date' ? formatDateKey(value, { year: 'numeric', month: 'short', day: 'numeric' }) : formatDateKey(value);
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', { timeZone: CLINIC_TZ, ...FORMATS[format] }).format(d);
}

/** 'YYYY-MM-DD' (no time) -> readable date, independent of the browser's time zone. */
export function formatDateKey(key: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts }).format(new Date(Date.UTC(y, m - 1, d)));
}
