import {
  Check,
  LockKeyhole,
  Monitor,
  Sparkles,
  Speaker,
  Truck,
} from 'lucide-react';

const inventory = [
  {
    title: 'Iluminação Cênica',
    rented: 48,
    total: 50,
    icon: Sparkles,
    iconColor: 'text-amber-600',
    barColor: 'bg-[#f59e0b]',
  },
  {
    title: 'Áudio & Line Array',
    rented: 32,
    total: 36,
    icon: Speaker,
    iconColor: 'text-landing-blue',
    barColor: 'bg-landing-blue',
  },
  {
    title: 'Painéis de LED / Vídeo',
    rented: 18,
    total: 20,
    icon: Monitor,
    iconColor: 'text-indigo-600',
    barColor: 'bg-indigo-600',
  },
];

const schedule = [
  {
    title: 'Festival Sunset Beats',
    equipment: 'Kit Rider Som + Iluminação Moving Head',
    status: 'Em trânsito',
    icon: Truck,
    iconColor: 'bg-landing-tint text-landing-blue',
    statusColor: 'bg-blue-100 text-landing-link',
  },
  {
    title: 'Convenção Corporativa Tech Summit',
    equipment: 'Painel P3.9 LED Outdoor + Microfones Shure',
    status: 'Em andamento',
    icon: Check,
    iconColor: 'bg-emerald-50 text-emerald-700',
    statusColor: 'bg-emerald-100 text-emerald-800',
  },
];

export function DashboardPreview() {
  return (
    <figure
      aria-label="Prévia ilustrativa do painel operacional"
      className="@container min-w-0 rounded-2xl bg-landing-copy p-2 shadow-[0_20px_35px_-14px_rgba(0,0,0,0.35),0_0_0_1px_#e2e8f0] sm:p-3"
    >
      <div className="overflow-hidden rounded-xl">
        <div className="flex items-center gap-3 bg-[#1c2030] px-3 py-2 text-slate-400">
          <div aria-hidden="true" className="flex shrink-0 gap-1.5">
            <span className="size-3 rounded-full bg-[#f43f5e]" />
            <span className="size-3 rounded-full bg-[#f59e0b]" />
            <span className="size-3 rounded-full bg-[#10b981]" />
          </div>
          <p className="flex flex-1 items-center justify-center gap-2 font-mono text-[clamp(0.5625rem,2.2cqi,0.75rem)] leading-[17px]">
            <LockKeyhole aria-hidden="true" className="size-3 shrink-0" />
            app.eventrent.com.br/dashboard
          </p>
        </div>
        <div className="bg-landing-surface p-3 @min-[470px]:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-landing-border pb-3.5">
            <div>
              <h2 className="text-xs leading-4 font-bold tracking-[0.035em] text-slate-800">
                PAINEL OPERACIONAL DO DIA
              </h2>
              <p className="text-[11px] leading-4 text-landing-muted">
                3 grandes eventos simultâneos em andamento
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-100 px-2.5 py-1 text-xs leading-4 font-semibold text-emerald-800">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-emerald-500"
              />
              Em andamento
            </span>
          </div>
          <ul className="mt-4 grid gap-3 @min-[430px]:grid-cols-3">
            {inventory.map(
              ({ title, rented, total, icon: Icon, iconColor, barColor }) => (
                <li
                  key={title}
                  className="rounded-lg border border-landing-border bg-white p-3 pb-3.5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] leading-4 font-medium text-landing-muted">
                    {title}
                    <Icon
                      aria-hidden="true"
                      className={`size-3.5 shrink-0 ${iconColor}`}
                    />
                  </div>
                  <p className="mt-1 text-[11px] leading-6 text-landing-muted">
                    <strong className="text-base font-bold text-landing-copy">
                      {rented}
                    </strong>
                    {' / '}
                    {total} locados
                  </p>
                  <div
                    aria-hidden="true"
                    className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"
                  >
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${(rented / total) * 100}%` }}
                    />
                  </div>
                </li>
              ),
            )}
          </ul>
          <div className="mt-4 overflow-hidden rounded-lg border border-landing-border bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-landing-border bg-[#f5f7fa] px-3 py-2">
              <h3 className="text-[11px] leading-[17px] font-semibold text-slate-700">
                Cronograma de Saídas e Retornos
              </h3>
              <span className="text-[10px] leading-4 font-medium text-landing-link">
                Ver grade completa
              </span>
            </div>
            <ul className="divide-y divide-slate-100">
              {schedule.map(
                ({
                  title,
                  equipment,
                  status,
                  icon: Icon,
                  iconColor,
                  statusColor,
                }) => (
                  <li
                    key={title}
                    className="grid grid-cols-[auto_1fr] items-center gap-x-2.5 gap-y-1.5 p-2.5 @min-[430px]:grid-cols-[auto_1fr_auto]"
                  >
                    <span
                      aria-hidden="true"
                      className={`grid size-[22px] place-items-center rounded ${iconColor}`}
                    >
                      <Icon className="size-3.5" />
                    </span>
                    <div>
                      <p className="text-xs leading-4 font-semibold text-slate-800">
                        {title}
                      </p>
                      <p className="text-[10px] leading-4 text-landing-muted">
                        {equipment}
                      </p>
                    </div>
                    <span
                      className={`col-start-2 w-fit rounded-sm px-2 py-0.5 text-[10px] leading-4 font-semibold @min-[430px]:col-auto ${statusColor}`}
                    >
                      {status}
                    </span>
                  </li>
                ),
              )}
            </ul>
          </div>
        </div>
      </div>
    </figure>
  );
}
