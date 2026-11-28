export const dashboardPanel =
  'min-w-0 rounded-xl border border-landing-border bg-white';
export const dashboardNumber = new Intl.NumberFormat('pt-BR');

export function DashboardValue({
  value,
  loading,
}: {
  value?: string;
  loading: boolean;
}) {
  if (loading)
    return (
      <span
        aria-hidden="true"
        className="inline-block h-[0.82em] w-[3ch] rounded bg-slate-200 align-baseline motion-safe:animate-pulse"
      />
    );
  if (value === undefined)
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="sr-only">Indisponível</span>
      </>
    );
  return value;
}
