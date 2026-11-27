import { CalendarDays, ChevronDown } from 'lucide-react';
import { useRef } from 'react';
import { Button } from './button';
import { isCalendarDate } from '@/lib/calendar-date';

type DateRange = { startDate: string; endDate: string };

export function RecordPeriodFilter({
  period,
  description,
  onApply,
}: {
  period?: DateRange;
  description?: string;
  onApply: (period?: DateRange) => void;
}) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const start = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLInputElement>(null);
  const control =
    'flex h-10 items-center gap-2 rounded-lg bg-landing-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-landing-blue';
  const label = (
    <>
      <CalendarDays aria-hidden="true" size={16} />
      {period ? 'Período selecionado' : 'Período'}
      <ChevronDown aria-hidden="true" size={14} />
    </>
  );
  if (!description)
    return (
      <button type="button" disabled className={control}>
        {label}
      </button>
    );

  function close() {
    if (disclosure.current) disclosure.current.open = false;
    summary.current?.focus();
  }

  return (
    <details
      ref={disclosure}
      className="relative max-sm:open:basis-full"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && disclosure.current?.open) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <summary ref={summary} className={`${control} cursor-pointer list-none`}>
        {label}
      </summary>
      <form
        className="z-20 mt-2 grid w-56 max-w-full gap-3 rounded-lg border border-landing-border bg-white p-3 text-sm shadow-lg sm:absolute sm:top-full sm:right-0 sm:max-w-none"
        onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const startDate = String(fields.get('startDate') ?? '');
          const endDate = String(fields.get('endDate') ?? '');
          if (
            !isCalendarDate(startDate) ||
            !isCalendarDate(endDate) ||
            endDate < startDate
          ) {
            end.current?.setCustomValidity(
              'Informe datas válidas e um término igual ou posterior ao início.',
            );
            end.current?.reportValidity();
            return;
          }
          close();
          onApply({ startDate, endDate });
        }}
        onInput={() => end.current?.setCustomValidity('')}
      >
        <p>{description}</p>
        <label className="grid gap-1">
          Data inicial
          <input
            ref={start}
            type="date"
            name="startDate"
            required
            defaultValue={period?.startDate}
            className="min-w-0 rounded-md border border-landing-border p-2 focus-visible:outline-2 focus-visible:outline-landing-blue"
          />
        </label>
        <label className="grid gap-1">
          Data final
          <input
            ref={end}
            type="date"
            name="endDate"
            required
            defaultValue={period?.endDate}
            className="min-w-0 rounded-md border border-landing-border p-2 focus-visible:outline-2 focus-visible:outline-landing-blue"
          />
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            className="border border-landing-border bg-white text-landing-copy hover:bg-slate-50"
            onClick={() => {
              if (start.current) start.current.value = '';
              if (end.current) {
                end.current.value = '';
                end.current.setCustomValidity('');
              }
              close();
              onApply();
            }}
          >
            Limpar
          </Button>
          <Button
            type="submit"
            className="bg-landing-blue text-white hover:bg-landing-link"
          >
            Aplicar
          </Button>
        </div>
      </form>
    </details>
  );
}
