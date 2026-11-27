import { eventDateTimeInput } from '@/lib/event-date-time';
import {
  inventoryId,
  inventoryRead,
  inventoryWrite,
} from './inventory-transport';
import type {
  QuoteChange,
  QuoteChangeResult,
  QuoteDetailsResult,
  QuoteEditorResult,
  QuoteOptions,
  QuotePricing,
  QuoteQuery,
  QuotesResult,
} from './quote-types';

const pricing: QuotePricing = {
  basis: 'quantity-times-unit-times-days',
  label:
    'Cada subtotal considera a quantidade, a diária negociada e as diárias da locação.',
};

export function readQuotes(query: QuoteQuery): Promise<QuotesResult> {
  const params = new URLSearchParams({
    search: query.search,
    status: query.status,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  return inventoryRead<QuotesResult>(`quotes?${params}`);
}

export function readQuoteDetails(id: string): Promise<QuoteDetailsResult> {
  return inventoryId(id)
    ? inventoryRead<QuoteDetailsResult>(`quotes/${id}`)
    : Promise.resolve({ status: 'not-found' });
}

export async function readQuoteEditor(
  id?: string,
  duplicate = false,
): Promise<QuoteEditorResult> {
  const options = await inventoryRead<{ status: 'ready' } & QuoteOptions>(
    'quotes/options',
  );
  if (options.status !== 'ready') return options;
  if (!id) return { status: 'ready', mode: 'create', options, pricing };
  const result = await readQuoteDetails(id);
  if (result.status !== 'ready') return result;
  const { quote, client, event, items, proposalTerms } = result.details;
  if (duplicate ? !quote.actions.duplicate : !quote.actions.edit)
    return { status: 'forbidden' };
  return {
    status: 'ready',
    mode: duplicate ? 'duplicate' : 'edit',
    quote,
    client,
    event,
    options,
    pricing,
    items: items.map((item) => ({
      id: item.itemId,
      kind: item.kind,
      name: item.name,
      components: item.components,
      unitPriceCents: item.unitPriceCents,
    })),
    fields: {
      clientId: client.id,
      eventId: event.id,
      notes: proposalTerms ?? '',
      startDate: eventDateTimeInput(quote.period.startAt),
      endDate: eventDateTimeInput(quote.period.endAt),
      lines: items.map((item) => ({
        id: item.id,
        itemId: item.itemId,
        kind: item.kind,
        quantity: item.quantity ?? 1,
        unitPriceCents: item.unitPriceCents,
      })),
    },
  };
}

const messages: Record<string, string> = {
  'event-client-mismatch':
    'Selecione um evento vinculado ao cliente do orçamento.',
  'invalid-rental-period': 'O término da locação deve ser posterior ao início.',
  'rental-must-cover-event':
    'O período da locação deve abranger todo o evento.',
  'quote-money-overflow':
    'O valor do item ou do orçamento ultrapassa o limite monetário.',
  'quote-client-inactive': 'Selecione um cliente ativo para continuar.',
  'quote-event-inactive': 'Selecione um evento ativo para continuar.',
  'quote-kit-inactive': 'O kit selecionado está inativo.',
  'quote-equipment-inactive': 'O equipamento selecionado está inativo.',
  'quote-kit-empty': 'O kit selecionado está sem componentes.',
  'quote-kit-components-invalid':
    'A composição do kit contém componentes indisponíveis para esta operação.',
  'quote-transition-invalid':
    'Esta ação não está disponível na situação atual do orçamento.',
  'quote-totals-inconsistent':
    'Confira os valores registrados antes de continuar.',
};

function stockMessage(value: unknown) {
  if (!Array.isArray(value))
    return 'A demanda acumulada ultrapassa o saldo físico.';
  return (
    'Estoque físico insuficiente. ' +
    value
      .map(
        (part: {
          name: string;
          requested: string;
          stock: number;
          excess: string;
        }) =>
          `${part.name} — demanda ${part.requested}, saldo físico ${part.stock}, excedente ${part.excess}.`,
      )
      .join(' ')
  );
}

const actions = ['send', 'approve', 'reject', 'revise', 'cancel'];

export async function changeQuote(
  change: QuoteChange,
): Promise<QuoteChangeResult> {
  const { operation } = change;
  const create = operation === 'create';
  if (!create && !inventoryId(change.id)) return { status: 'not-found' };
  const root = create ? 'quotes' : `quotes/${change.id}`;
  let path = root;
  let body: object;
  if ('fields' in change) {
    const { lines, ...fields } = change.fields;
    body = {
      ...fields,
      ...(!create && { version: change.version }),
      lines: lines.map(({ id, itemId, kind, quantity, unitPriceCents }) => ({
        ...(id
          ? { id }
          : kind === 'kit'
            ? { kitId: itemId }
            : { equipmentId: itemId }),
        quantity,
        unitPriceCents,
      })),
    };
    if (operation === 'duplicate') path += '/duplicate';
  } else if (operation === 'refresh' && inventoryId(change.itemId)) {
    path += `/items/${change.itemId}/refresh`;
    body = { version: change.version, restorePrice: change.restorePrice };
  } else if (actions.includes(operation)) {
    path += '/' + operation;
    body = { version: change.version };
  } else return { status: 'invalid', errors: {} };
  const result = await inventoryWrite(
    path,
    operation === 'update' ? 'PATCH' : 'POST',
    body,
  );
  if (result.status === 'ok') {
    const saved = (await result.response.json().catch(() => undefined)) as
      { id?: string } | undefined;
    return inventoryId(saved?.id) && saved?.id
      ? { status: 'success', id: saved.id }
      : { status: 'error' };
  }
  if (result.status === 'invalid' || result.status === 'conflict') {
    if (result.code === 'quote-stock-insufficient')
      return {
        status: 'invalid',
        errors: {},
        message: stockMessage(result.shortages),
      };
    const message =
      typeof result.code === 'string' ? messages[result.code] : undefined;
    if (message || result.status === 'invalid')
      return { status: 'invalid', errors: {}, message };
  }
  return { status: result.status };
}
