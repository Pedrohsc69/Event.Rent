import { formatCalendarDate } from '@/lib/calendar-date';

export function CalendarDateRange({
  period,
}: {
  period: { startDate: string; endDate: string };
}) {
  const start = formatCalendarDate(period.startDate);
  const end = formatCalendarDate(period.endDate);
  if (!start || !end) return <span>Indisponível</span>;
  return (
    <>
      <time dateTime={period.startDate}>{start}</time>
      {' – '}
      <time dateTime={period.endDate}>{end}</time>
    </>
  );
}
