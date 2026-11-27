import { isCalendarDate } from './calendar-date';

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  fractionalSecondDigits: 3,
});

function localParts(instant: Date) {
  const parts = Object.fromEntries(
    formatter.formatToParts(instant).map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}:${parts.second}.${parts.fractionalSecond}`,
  };
}

export function eventFormDateTime(value: string) {
  const parts = localParts(new Date(value));
  return {
    ...parts,
    time: parts.time.replace(/:00\.000$/, '').replace(/\.000$/, ''),
  };
}

export function eventDateTimeInput(value: string) {
  const { date, time } = eventFormDateTime(value);
  return `${date}T${time}`;
}

export function eventLocalInstant(date: string, time: string) {
  const clock =
    /^((?:[01]\d|2[0-3]):[0-5]\d)(?::([0-5]\d)(?:\.(\d{1,3}))?)?$/.exec(time);
  if (!clock || !isCalendarDate(date)) return undefined;
  const exactTime = `${clock[1]}:${clock[2] ?? '00'}.${(clock[3] ?? '').padEnd(3, '0')}`;
  const localAsUtc = Date.parse(`${date}T${exactTime}Z`);
  const day = 86400000;
  // Both offsets are considered when the local clock changes near this date.
  const matches = new Set<number>();
  for (const sample of [
    localAsUtc - 2 * day,
    localAsUtc,
    localAsUtc + 2 * day,
  ]) {
    const parts = localParts(new Date(sample));
    const offset = Date.parse(`${parts.date}T${parts.time}Z`) - sample;
    if (!Number.isFinite(offset)) continue;
    const candidate = localAsUtc - offset;
    const actual = localParts(new Date(candidate));
    if (actual.date === date && actual.time === exactTime)
      matches.add(candidate);
  }
  if (matches.size !== 1) return undefined;
  const [instant] = matches;
  return new Date(instant).toISOString();
}
