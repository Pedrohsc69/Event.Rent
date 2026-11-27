'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { submitQuote } from '@/app/(workspace)/orcamentos/actions';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/modal-dialog';
import type {
  QuoteDetailItem,
  QuoteRow,
  QuoteTransition,
} from '@/services/quote-types';
import { quoteDetailsPath, quoteFailureMessage } from '../quote-display';

const controls = {
  send: {
    title: 'Registrar envio',
    description:
      'Confirme que a proposta foi enviada ao cliente por um canal externo.',
  },
  revise: {
    title: 'Revisar proposta',
    description:
      'A situação voltará para Rascunho, a revisão será incrementada e será preciso registrar um novo envio.',
  },
  approve: {
    title: 'Registrar aprovação',
    description:
      'A proposta ficará protegida contra edição. A aprovação registra a decisão do cliente.',
  },
  reject: {
    title: 'Registrar recusa',
    description:
      'A proposta recusada será preservada. Você poderá usá-la para preparar um novo orçamento.',
  },
  cancel: {
    title: 'Cancelar orçamento',
    description:
      'Os itens, os valores e a revisão serão preservados no histórico.',
  },
  refresh: {
    title: 'Atualizar a partir do catálogo',
    description:
      'O nome e, para kits, a composição deste item serão atualizados. A diária negociada será preservada por padrão.',
  },
} as const;
type Action = QuoteTransition | 'refresh';

export function QuoteActionButton({
  quote,
  action,
  item,
}: {
  quote: QuoteRow;
  action: Action;
  item?: QuoteDetailItem;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [restorePrice, setRestorePrice] = useState(false);
  const [message, setMessage] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const saving = useRef(false);
  const router = useRouter();
  const { title, description } = controls[action];

  async function confirm() {
    if (saving.current || (action === 'refresh' && !item)) return;
    saving.current = true;
    setBusy(true);
    setMessage('');
    try {
      const target = { id: quote.id, version: quote.version };
      const result = await submitQuote(
        action === 'refresh'
          ? { operation: 'refresh', ...target, itemId: item!.id, restorePrice }
          : { operation: action, ...target },
      );
      if (result.status === 'success') {
        dialog.current?.close();
        router.refresh();
      } else {
        setMessage(
          result.status === 'invalid'
            ? (result.message ?? 'Revise os dados do orçamento.')
            : quoteFailureMessage[result.status],
        );
      }
    } catch {
      setMessage('Não foi possível concluir a operação.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        onClick={() => {
          setRestorePrice(false);
          setMessage('');
          setOpen(true);
        }}
        className={
          action === 'refresh'
            ? 'mt-2 h-auto bg-slate-100 px-2 py-1 text-xs text-landing-link'
            : action === 'cancel'
              ? 'h-10 border border-red-700 bg-white px-4 text-red-700 hover:bg-red-50'
              : 'h-10 bg-landing-blue px-4 text-white hover:bg-landing-link'
        }
      >
        {title}
      </Button>
      {open && (
        <ModalDialog
          dialogRef={dialog}
          title={title}
          busy={busy}
          onClose={() => setOpen(false)}
        >
          <p className="text-sm">{description}</p>
          {action === 'refresh' && item && (
            <>
              <p className="mt-2 text-sm font-semibold">{item.name}</p>
              {quote.status === 'sent' && (
                <p className="mt-2 text-sm">{controls.revise.description}</p>
              )}
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={restorePrice}
                  disabled={busy}
                  onChange={(event) =>
                    setRestorePrice(event.currentTarget.checked)
                  }
                />
                Restaurar também a diária atual do catálogo
              </label>
            </>
          )}
          {message && (
            <p role="alert" className="mt-3 text-sm text-red-700">
              {message}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button
              type="button"
              disabled={busy}
              onClick={() => dialog.current?.close()}
              className="border border-slate-300 bg-white text-landing-copy"
            >
              Voltar
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={() => void confirm()}
              className="bg-landing-blue text-white"
            >
              {busy ? 'Confirmando…' : 'Confirmar'}
            </Button>
          </div>
        </ModalDialog>
      )}
    </>
  );
}

const actions: QuoteTransition[] = [
  'revise',
  'cancel',
  'reject',
  'approve',
  'send',
];

export function QuoteActions({ quote }: { quote: QuoteRow }) {
  const style =
    'h-10 border border-slate-400 bg-white px-4 text-landing-copy hover:bg-slate-100';
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 pt-4 sm:pt-6">
      {quote.actions.edit && (
        <Button asChild className={style}>
          <Link href={quoteDetailsPath(quote.id) + '/editar'}>
            Editar orçamento
          </Link>
        </Button>
      )}
      {quote.actions.duplicate && (
        <Button asChild className={style}>
          <Link
            href={`/orcamentos/novo?origem=${encodeURIComponent(quote.id)}`}
          >
            Criar novo orçamento a partir deste
          </Link>
        </Button>
      )}
      {actions
        .filter((action) => quote.actions[action])
        .map((action) => (
          <QuoteActionButton key={action} quote={quote} action={action} />
        ))}
    </div>
  );
}
