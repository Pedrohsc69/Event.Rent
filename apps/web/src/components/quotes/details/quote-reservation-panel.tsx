'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import {
  verifyQuoteAvailability,
  submitQuoteConversion,
} from '@/app/(workspace)/orcamentos/actions';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { formatQuoteMoney } from '@/lib/quote-money';
import type { QuoteRow } from '@/services/quote-types';
import type { AvailabilityReport } from '@/services/reservation-types';
import { QuoteDateRange } from '../quotes-table';

const codes: Record<string, string> = {
  'quote-already-reserved': 'Este orçamento já possui uma reserva.',
  'quote-not-approved': 'A conversão exige um orçamento aprovado.',
  'quote-rental-period-started': 'O período da locação já começou.',
  'quote-event-period-mismatch': 'O período aprovado já não abrange o evento.',
  'reservation-inactive-entity':
    'Existe um cadastro inativo necessário à locação.',
  'reservation-invalid-snapshot':
    'Os dados comerciais do orçamento precisam ser conferidos.',
  'reservation-insufficient-availability':
    'Estoque operacional insuficiente para o período.',
  'reservation-concurrent-change':
    'Os dados mudaram durante a operação. Verifique novamente.',
};
const reservationPath = (id: string) =>
  '/reservas?reserva=' + encodeURIComponent(id);

export function QuoteReservationPanel({ quote }: { quote: QuoteRow }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const working = useRef(false);
  const [mode, setMode] = useState<'availability' | 'convert'>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [report, setReport] = useState<AvailabilityReport>();
  const [linked, setLinked] = useState<string>();
  const [uncertain, setUncertain] = useState(false);
  const reservation = linked ?? quote.reservationId;

  async function verify() {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setMessage('');
    setReport(undefined);
    try {
      const result = await verifyQuoteAvailability(quote.id);
      if (result.status === 'ready') {
        setReport(result);
        setUncertain(false);
        if (result.reservationId) setLinked(result.reservationId);
      } else
        setMessage(
          'Não foi possível consultar a disponibilidade. Tente novamente.',
        );
    } catch {
      setMessage(
        'Não foi possível consultar a disponibilidade. Tente novamente.',
      );
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  async function confirm() {
    if (working.current || uncertain || reservation) return;
    working.current = true;
    setBusy(true);
    setMessage('');
    setReport(undefined);
    try {
      const result = await submitQuoteConversion(quote.id);
      if (result.status === 'success') {
        setLinked(result.id);
        setMessage('Reserva confirmada.');
        router.refresh();
      } else if (result.status === 'conflict') {
        setReport(result.report);
        if (result.reservationId) {
          setLinked(result.reservationId);
          router.refresh();
        }
        setMessage(codes[result.code] ?? 'A conversão foi bloqueada.');
      } else {
        setUncertain(true);
        setMessage(
          'O resultado da conversão está incerto. Consulte o vínculo antes de tentar novamente.',
        );
      }
    } catch {
      setUncertain(true);
      setMessage(
        'O resultado da conversão está incerto. Consulte o vínculo antes de tentar novamente.',
      );
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  const button = 'bg-landing-blue text-white hover:bg-landing-link';
  return (
    <div className="flex flex-wrap items-start gap-2">
      <Button
        type="button"
        className="border border-slate-300 bg-white text-landing-copy hover:bg-slate-100"
        onClick={() => {
          setMode('availability');
          void verify();
        }}
      >
        Verificar disponibilidade
      </Button>
      {reservation ? (
        <Button asChild className={button}>
          <Link href={reservationPath(reservation)}>
            Abrir reserva {reservation.slice(0, 8).toUpperCase()}
          </Link>
        </Button>
      ) : (
        quote.actions.convert && (
          <Button
            type="button"
            className={button}
            onClick={() => {
              setMode('convert');
              setMessage('');
              setReport(undefined);
            }}
          >
            Converter em reserva
          </Button>
        )
      )}
      {mode && (
        <ModalDialog
          dialogRef={dialog}
          busy={busy}
          title={
            mode === 'availability'
              ? 'Disponibilidade no período'
              : 'Converter em reserva'
          }
          onClose={() => setMode(undefined)}
        >
          <dl className="space-y-1 text-sm">
            <div>
              <dt className="font-semibold">Cliente e evento</dt>
              <dd>
                {quote.clientName} · {quote.eventName}
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Locação em São Paulo</dt>
              <dd>
                <QuoteDateRange {...quote.period} />
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Valor do orçamento</dt>
              <dd>{formatQuoteMoney(quote.totalCents)}</dd>
            </div>
          </dl>
          {mode === 'convert' && !reservation && (
            <p className="mt-3 text-sm">
              Ao confirmar, os equipamentos ficarão comprometidos para o período
              da locação.
            </p>
          )}
          {busy && (
            <p role="status" className="mt-3 text-sm">
              Consultando o serviço…
            </p>
          )}
          {message && (
            <p role={reservation ? 'status' : 'alert'} className="mt-3 text-sm">
              {message}
            </p>
          )}
          {report && (
            <>
              <p className="mt-3 text-sm font-semibold">
                {report.available
                  ? 'Demanda atendida no período consultado.'
                  : 'Demanda superior à disponibilidade no período.'}
              </p>
              <div className="my-3 overflow-x-auto">
                <table className="w-full min-w-95 text-left text-xs">
                  <thead>
                    <tr>
                      <th>Equipamento</th>
                      <th>Saldo físico</th>
                      <th>Pico</th>
                      <th>Disponível</th>
                      <th>Solicitado</th>
                      <th>Faltam</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.equipment.map((item) => (
                      <tr key={item.equipmentId} className="border-t">
                        <th className="py-2 pr-2">{item.equipmentName}</th>
                        <td>{item.physicalStock}</td>
                        <td>{item.peakCommitted}</td>
                        <td>{item.availableQuantity}</td>
                        <td>{item.requestedQuantity}</td>
                        <td>{item.shortageQuantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {report.kitOptions.map((kit) => (
                <p className="text-xs" key={kit.itemId}>
                  {kit.name} · Capacidade isolada de {kit.isolatedCapacity}{' '}
                  kits.
                </p>
              ))}
              {report.blockers.map((blocker, index) => (
                <p key={index} className="mt-2 text-sm text-red-700">
                  {codes[blocker.code]} {blocker.entityName}
                </p>
              ))}
            </>
          )}
          {mode === 'availability' && (
            <p className="mt-3 text-xs">
              A disponibilidade pode mudar até a confirmação da reserva.
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            {reservation ? (
              <Button asChild className={button}>
                <Link href={reservationPath(reservation)}>
                  Abrir detalhes da reserva
                </Link>
              </Button>
            ) : (
              <>
                {(mode === 'availability' || uncertain || report) && (
                  <Button
                    type="button"
                    disabled={busy}
                    className="border border-slate-300 bg-white text-landing-copy hover:bg-slate-100"
                    onClick={() => void verify()}
                  >
                    Consultar novamente
                  </Button>
                )}
                {mode === 'convert' && (
                  <Button
                    type="button"
                    className={button}
                    disabled={busy || uncertain}
                    onClick={() => void confirm()}
                  >
                    Confirmar conversão
                  </Button>
                )}
              </>
            )}
          </div>
        </ModalDialog>
      )}
    </div>
  );
}
