import Link from 'next/link';
import { formatWorkspaceDateTime } from '@/lib/calendar-date';
import { operationRef, type Regularization } from '@/services/operations-types';

const regularizationLabel = {
  REPARO: 'Reparo',
  RECUPERACAO: 'Recuperação',
  TRANSFERENCIA_AVARIA: 'Transferência para avaria',
  BAIXA_DEFINITIVA: 'Baixa definitiva',
} as const;
export function moment(value?: string | null) {
  if (!value) return '—';
  const date = formatWorkspaceDateTime(value);
  return date ? [date.date, date.time].filter(Boolean).join(' ') : '—';
}
export function HistoryLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className="font-medium text-landing-link underline">
      {children}
    </Link>
  );
}
export function RegularizationHistory({
  records,
}: {
  records: Regularization[];
}) {
  if (!records.length) return null;
  return (
    <section aria-label="Regularizações">
      <h3 className="font-semibold">Regularizações</h3>
      <ul className="mt-2 divide-y divide-landing-border rounded-lg border border-landing-border">
        {records.map((item) => (
          <li key={item.id} className="p-3">
            <p>
              {regularizationLabel[item.type]} · {item.quantity} un. ·{' '}
              {moment(item.effectiveAt)}
            </p>
            <p className="wrap-anywhere">
              {item.reason} · {item.registeredBy}
            </p>
            {item.destinationId && (
              <HistoryLink
                href={'/ocorrencias-cobrancas?ocorrencia=' + item.destinationId}
              >
                Ocorrência {operationRef(item.destinationId)}
              </HistoryLink>
            )}
            {item.movementId && (
              <p>Movimentação de estoque {operationRef(item.movementId)}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
