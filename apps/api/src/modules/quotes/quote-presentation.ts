import { Prisma, StatusOrcamento } from '../../generated/prisma/client';
import { toCents } from './quote-calculations';
import { itemSelect } from './quote-catalog';

const statusLabels = {
  RASCUNHO: 'draft',
  ENVIADO: 'sent',
  APROVADO: 'approved',
  RECUSADO: 'declined',
  CANCELADO: 'cancelled',
} as const;

export type QuoteTransition =
  'send' | 'revise' | 'approve' | 'reject' | 'cancel';
export const commercialTransitions: Record<
  QuoteTransition,
  { from: StatusOrcamento[]; to: StatusOrcamento }
> = {
  send: { from: [StatusOrcamento.RASCUNHO], to: StatusOrcamento.ENVIADO },
  revise: { from: [StatusOrcamento.ENVIADO], to: StatusOrcamento.RASCUNHO },
  approve: { from: [StatusOrcamento.ENVIADO], to: StatusOrcamento.APROVADO },
  reject: { from: [StatusOrcamento.ENVIADO], to: StatusOrcamento.RECUSADO },
  cancel: {
    from: [
      StatusOrcamento.RASCUNHO,
      StatusOrcamento.ENVIADO,
      StatusOrcamento.APROVADO,
    ],
    to: StatusOrcamento.CANCELADO,
  },
};

export function quoteEditable(status: StatusOrcamento) {
  return status === 'RASCUNHO' || status === 'ENVIADO';
}

export const rowSelect = {
  id: true,
  status: true,
  reserva: { select: { id: true } },
  revisao: true,
  numeroDiarias: true,
  valorTotal: true,
  dataInicioLocacao: true,
  dataFimLocacao: true,
  criadoEm: true,
  atualizadoEm: true,
  cliente: {
    select: {
      id: true,
      nome: true,
      documento: true,
      telefone: true,
      email: true,
      status: true,
    },
  },
  evento: {
    select: {
      id: true,
      nome: true,
      local: true,
      dataInicio: true,
      dataFim: true,
      status: true,
    },
  },
} satisfies Prisma.OrcamentoSelect;

export const detailSelect = {
  ...rowSelect,
  clienteId: true,
  eventoId: true,
  observacoes: true,
  itens: { select: itemSelect, orderBy: { id: 'asc' } },
} satisfies Prisma.OrcamentoSelect;

export type StoredQuote = Prisma.OrcamentoGetPayload<{
  select: typeof detailSelect;
}>;

export function quoteRow(
  row: Prisma.OrcamentoGetPayload<{ select: typeof rowSelect }>,
) {
  const status = row.status;
  return {
    id: row.id,
    reference: row.id.slice(0, 8).toUpperCase(),
    clientName: row.cliente.nome,
    clientDocumentLabel: row.cliente.documento,
    eventName: row.evento.nome,
    period: { startAt: row.dataInicioLocacao, endAt: row.dataFimLocacao },
    totalCents: toCents(row.valorTotal),
    billingUnits: row.numeroDiarias,
    revision: row.revisao,
    version: row.atualizadoEm.toISOString(),
    createdAt: row.criadoEm,
    status: statusLabels[status],
    reservationId: row.reserva?.id,
    actions: {
      view: true,
      edit: quoteEditable(status),
      refresh: quoteEditable(status),
      send: commercialTransitions.send.from.includes(status),
      revise: commercialTransitions.revise.from.includes(status),
      approve: commercialTransitions.approve.from.includes(status),
      reject: commercialTransitions.reject.from.includes(status),
      cancel:
        !row.reserva && commercialTransitions.cancel.from.includes(status),
      convert: status === 'APROVADO' && !row.reserva,
      duplicate: status === StatusOrcamento.RECUSADO,
    },
  };
}

export function quoteDetail(row: StoredQuote) {
  return {
    status: 'ready',
    details: {
      quote: quoteRow(row),
      client: {
        id: row.clienteId,
        name: row.cliente.nome,
        active: row.cliente.status === 'ATIVO',
      },
      event: {
        id: row.eventoId,
        clientId: row.clienteId,
        name: row.evento.nome,
        active: row.evento.status === 'ATIVO',
        startAt: row.evento.dataInicio,
        endAt: row.evento.dataFim,
      },
      clientContact: row.cliente.telefone ?? row.cliente.email ?? undefined,
      eventLocation: row.evento.local ?? undefined,
      updatedAt: row.atualizadoEm,
      versionLabel: 'Revisão ' + row.revisao,
      proposalTerms: row.observacoes ?? undefined,
      billing: {
        unitPriceLabel: 'Diária',
        unitsLabel: 'Diárias',
        lineBasis: 'quantity-times-unit-times-days',
        totalIsSumOfSubtotals: true,
      },
      items: row.itens.map((item) => ({
        id: item.id,
        itemId: item.equipamentoId ?? item.kitId,
        kind: item.tipoItem === 'KIT' ? 'kit' : 'equipment',
        name: item.descricaoItem,
        quantity: item.quantidade,
        unitPriceCents: toCents(item.valorDiaria),
        billingUnits: item.numeroDiarias,
        subtotalCents: toCents(item.valorTotal),
        components: item.componentes.map((part) => ({
          equipmentId: part.equipamentoId,
          name: part.nomeEquipamento,
          quantity: part.quantidadePorKit,
        })),
      })),
    },
  };
}
