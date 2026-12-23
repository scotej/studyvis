// "Tue, May 12, 2026" from a YYYY-MM-DD key. The key is already the person's
// local day, so it is read and written in UTC and never shifts.
export function formatDay(key: string, locale?: string): string {
  const [year, month, day] = key.split('-').map(Number)
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}
