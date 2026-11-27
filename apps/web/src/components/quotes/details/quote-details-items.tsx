import { ScrollText } from 'lucide-react';
import { RecordBadge, RecordTable } from '@/components/ui/record-table';
import { formatQuoteMoney } from '@/lib/quote-money';
import type { QuoteDetails, QuoteDetailItem } from '@/services/quote-types';
import { QuoteActionButton } from './quote-actions';

const number = new Intl.NumberFormat('pt-BR');

function ItemType({ kind }: { kind: QuoteDetailItem['kind'] }) {
  return kind === 'kit' ? (
    <RecordBadge
      label="Kit Estruturado"
      className="bg-blue-100 text-blue-800"
    />
  ) : (
    <RecordBadge
      label="Equipamento Individual"
      className="bg-slate-200 text-slate-700"
    />
  );
}

export function QuoteDetailsItems({
  details,
  loading,
  financialMismatch,
}: {
  details?: QuoteDetails;
  loading: boolean;
  financialMismatch?: boolean;
}) {
  const items = details?.items ?? [];
  const billing = details?.billing;
  const count =
    details &&
    `${number.format(items.length)} ${items.length === 1 ? 'item' : 'itens'}`;

  return (
    <section
      aria-labelledby="quote-items-title"
      className="min-w-0 overflow-hidden rounded-xl bg-white shadow-xs ring-1 ring-black/3"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-5 sm:px-5">
        <h2
          id="quote-items-title"
          className="text-base font-semibold uppercase"
        >
          Itens do orçamento
        </h2>
        {count && (
          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px]/4 font-semibold">
            {count}
          </span>
        )}
      </div>
      <RecordTable
        label="Tabela de itens do orçamento"
        className="min-w-[40rem]"
        empty={!items.length}
        loading={loading}
        message={
          details
            ? 'Nenhum item registrado neste orçamento.'
            : 'Itens indisponíveis para consulta.'
        }
      >
        <thead className="bg-slate-100 text-xs font-semibold">
          <tr>
            <th scope="col" className="w-[36%] px-4 py-3 sm:pl-6">
              Item e composição comercial
            </th>
            <th scope="col" className="px-4 py-3">
              Tipo
            </th>
            <th scope="col" className="px-4 py-3 text-center">
              Qtd.
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              {billing?.unitPriceLabel || 'Valor Unitário'}
            </th>
            {billing?.unitsLabel && (
              <th scope="col" className="px-4 py-3 text-center">
                {billing.unitsLabel}
              </th>
            )}
            <th scope="col" className="px-4 py-3 text-right sm:pr-6">
              Subtotal
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {items.map((item) => (
            <tr key={item.id} className="even:bg-slate-50">
              <th
                scope="row"
                className="px-4 py-5 text-sm/5 font-semibold wrap-anywhere sm:pl-6"
              >
                {item.name}
                {item.technicalDescription && (
                  <span className="block text-xs/4 font-normal whitespace-pre-line">
                    {item.technicalDescription}
                  </span>
                )}
                {!!item.components.length && (
                  <ul
                    aria-label="Componentes por kit"
                    className="mt-1 text-xs font-normal"
                  >
                    {item.components.map((part) => (
                      <li key={part.equipmentId}>
                        {part.quantity} × {part.name}
                      </li>
                    ))}
                  </ul>
                )}
                {details?.quote.actions.refresh && (
                  <QuoteActionButton
                    quote={details.quote}
                    action="refresh"
                    item={item}
                  />
                )}
              </th>
              <td className="px-4 py-5">
                <ItemType kind={item.kind} />
              </td>
              <td className="px-4 py-5 text-center whitespace-nowrap">
                {item.quantity === undefined
                  ? '—'
                  : number.format(item.quantity)}
              </td>
              <td className="px-4 py-5 text-right whitespace-nowrap">
                {formatQuoteMoney(item.unitPriceCents)}
              </td>
              {billing?.unitsLabel && (
                <td className="px-4 py-5 text-center">
                  {item.billingUnits === undefined
                    ? '—'
                    : number.format(item.billingUnits)}
                </td>
              )}
              <td className="px-4 py-5 text-right text-base font-semibold whitespace-nowrap sm:pr-6">
                {formatQuoteMoney(item.subtotalCents)}
              </td>
            </tr>
          ))}
        </tbody>
      </RecordTable>
      <div className="flex min-h-[118px] flex-wrap items-center gap-x-8 gap-y-4 border-t border-slate-200 bg-slate-100 px-4 py-5 sm:px-6">
        {details?.proposalTerms && (
          <p className="flex min-w-0 flex-1 basis-56 items-center gap-3 text-xs/4">
            <ScrollText aria-hidden="true" size={17} className="shrink-0" />
            <span className="whitespace-pre-line wrap-anywhere">
              {details.proposalTerms}
            </span>
          </p>
        )}
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-x-5 gap-y-2">
          <h3 className="text-sm font-semibold tracking-[0.04em] uppercase sm:max-w-40 sm:text-base">
            Valor total da proposta
          </h3>
          {loading ? (
            <span
              aria-hidden="true"
              className="h-8 w-20 rounded bg-slate-200 motion-safe:animate-pulse"
            />
          ) : (
            <p className="text-2xl font-bold tracking-tight text-landing-blue wrap-anywhere sm:text-[32px]">
              {formatQuoteMoney(details?.quote.totalCents)}
            </p>
          )}
        </div>
        {financialMismatch && (
          <p
            role="status"
            className="basis-full rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"
          >
            Foi identificada uma divergência nos valores. Os valores registrados
            no orçamento estão exibidos para conferência.
          </p>
        )}
      </div>
    </section>
  );
}
