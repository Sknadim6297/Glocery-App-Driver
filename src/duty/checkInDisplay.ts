const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Formats a local device date as "Thursday | 05 Nov, 2026".
 */
export function formatCheckInDateLabel(date: Date): string {
  const weekday = WEEKDAYS[date.getDay()] ?? '—';
  const day = String(date.getDate()).padStart(2, '0');
  const month = MONTHS[date.getMonth()] ?? '—';
  const year = date.getFullYear();
  return `${weekday} | ${day} ${month}, ${year}`;
}
