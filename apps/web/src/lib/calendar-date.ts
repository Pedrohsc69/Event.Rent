export function isCalendarDate(value: string) {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function formatCalendarDate(value: string | undefined) {
  if (!value || !isCalendarDate(value)) return undefined;
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

const workspaceDate = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});
const workspaceTime = new Intl.DateTimeFormat('pt-BR', {
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

export function formatWorkspaceDateTime(
  value?: string,
): { date: string; time?: string } | undefined {
  if (!value) return undefined;
  const calendarDate = formatCalendarDate(value);
  if (calendarDate) return { date: calendarDate };
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(
      value,
    ) ||
    !isCalendarDate(value.slice(0, 10))
  )
    return undefined;
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return undefined;
  return {
    date: workspaceDate.format(instant),
    time: workspaceTime.format(instant),
  };
}
