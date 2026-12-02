import type { Prisma, StatusOrcamento } from '../../generated/prisma/client';
import { componentSelect, itemSelect } from './quote-catalog';
import { lineTotal, quoteTotal, toCents } from './quote-calculations';

export const quotePdfHeaderSelect = {
  id: true,
  status: true,
  revisao: true,
  criadoEm: true,
  dataInicioLocacao: true,
  dataFimLocacao: true,
  numeroDiarias: true,
  valorTotal: true,
  empresa: { select: { nome: true, cnpj: true } },
  cliente: { select: { nome: true, telefone: true, email: true } },
  evento: {
    select: { nome: true, local: true, dataInicio: true, dataFim: true },
  },
} satisfies Prisma.OrcamentoSelect;

export const quotePdfItemSelect = {
  ...itemSelect,
  componentes: false,
} satisfies Prisma.ItemOrcamentoSelect;
export const quotePdfComponentSelect = {
  ...componentSelect,
  itemOrcamentoId: true,
} satisfies Prisma.ComponenteItemOrcamentoSelect;

type Header = Prisma.OrcamentoGetPayload<{
  select: typeof quotePdfHeaderSelect;
}>;
type Item = Prisma.ItemOrcamentoGetPayload<{
  select: typeof quotePdfItemSelect;
}>;
type Component = Prisma.ComponenteItemOrcamentoGetPayload<{
  select: typeof quotePdfComponentSelect;
}>;

const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const statusPresentation = {
  RASCUNHO: {
    label: 'Rascunho',
    notice: 'RASCUNHO · Documento não definitivo',
    ink: '#92400e',
    fill: '#fffbeb',
  },
  ENVIADO: { label: 'Enviado', notice: null, ink: '#1d4ed8', fill: '#eff6ff' },
  APROVADO: {
    label: 'Aprovado',
    notice: null,
    ink: '#166534',
    fill: '#f0fdf4',
  },
  RECUSADO: {
    label: 'Recusado',
    notice: 'RECUSADO',
    ink: '#9a3412',
    fill: '#fff7ed',
  },
  CANCELADO: {
    label: 'Cancelado',
    notice: 'CANCELADO',
    ink: '#991b1b',
    fill: '#fef2f2',
  },
} satisfies Record<
  StatusOrcamento,
  { label: string; notice: string | null; ink: string; fill: string }
>;

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});
const wholeNumber = new Intl.NumberFormat('pt-BR');

export function quotePdfReference(id: string) {
  let remaining = BigInt('0x' + id.replaceAll('-', ''));
  const digits = Array.from({ length: 26 }, () => {
    const digit = alphabet[Number(remaining & 31n)];
    remaining >>= 5n;
    return digit;
  })
    .reverse()
    .join('');
  return (
    'ORC-' + digits.replace(/(.{6})(.{5})(.{5})(.{5})(.{5})/, '$1-$2-$3-$4-$5')
  );
}

export function quotePdfMoney(cents: number) {
  const amount = BigInt(cents);
  return `R$ ${wholeNumber.format(amount / 100n)},${String(amount % 100n).padStart(2, '0')}`;
}

function commercialText(value: string) {
  return value
    .replace(/\s+/gu, ' ')
    .replace(/\p{Cc}/gu, '')
    .trim()
    .normalize('NFC');
}

function checkedAmount(value: Prisma.Decimal) {
  const cents = toCents(value);
  if (!Number.isSafeInteger(cents) || cents < 0)
    throw new Error('invalid-money');
  return cents;
}

export function prepareQuotePdf(
  header: Header,
  items: Item[],
  components: Component[],
  generatedAt: Date,
) {
  const reference = quotePdfReference(header.id);
  const revision = String(header.revisao).padStart(2, '0');
  const total = checkedAmount(header.valorTotal);
  const byItem = new Map<string, Component[]>();
  for (const part of components) {
    const existing = byItem.get(part.itemOrcamentoId);
    if (existing) existing.push(part);
    else byItem.set(part.itemOrcamentoId, [part]);
  }
  const rows = items.map((item) => {
    const daily = checkedAmount(item.valorDiaria);
    const subtotal = checkedAmount(item.valorTotal);
    const parts = byItem.get(item.id) ?? [];
    const kit = item.tipoItem === 'KIT';
    if (
      item.quantidade < 1 ||
      item.numeroDiarias < 1 ||
      lineTotal(item.quantidade, daily, item.numeroDiarias) !== subtotal ||
      kit !== parts.length > 0
    )
      throw new Error('invalid-item-snapshot');

    return {
      kind: kit ? 'Kit' : 'Equipamento',
      description: commercialText(item.descricaoItem),
      quantity: wholeNumber.format(item.quantidade),
      days: wholeNumber.format(item.numeroDiarias),
      daily: quotePdfMoney(daily),
      subtotal: quotePdfMoney(subtotal),
      subtotalCents: subtotal,
      parts: parts.map((part) => {
        const perKit = BigInt(part.quantidadePorKit);
        if (perKit < 1n) throw new Error('invalid-kit-snapshot');
        return {
          name: commercialText(part.nomeEquipamento),
          perKit: wholeNumber.format(perKit),
          total: wholeNumber.format(perKit * BigInt(item.quantidade)),
        };
      }),
    };
  });
  if (
    !rows.length ||
    quoteTotal(rows.map(({ subtotalCents }) => subtotalCents)) !== total
  )
    throw new Error('invalid-quote-total');

  return {
    reference,
    revision,
    filename: `${reference.toLowerCase()}-rev-${revision}.pdf`,
    status: statusPresentation[header.status],
    company: commercialText(header.empresa.nome),
    cnpj: header.empresa.cnpj.replace(
      /^(.{2})(.{3})(.{3})(.{4})(.{2})$/,
      '$1.$2.$3/$4-$5',
    ),
    client: commercialText(header.cliente.nome),
    contact: commercialText(
      header.cliente.telefone ?? header.cliente.email ?? '',
    ),
    event: commercialText(header.evento.nome),
    venue: commercialText(header.evento.local ?? ''),
    eventPeriod: [
      dateTime.format(header.evento.dataInicio),
      dateTime.format(header.evento.dataFim),
    ] as const,
    rentalPeriod: [
      dateTime.format(header.dataInicioLocacao),
      dateTime.format(header.dataFimLocacao),
    ] as const,
    days: wholeNumber.format(header.numeroDiarias),
    created: dateTime.format(header.criadoEm),
    generated: dateTime.format(generatedAt),
    generatedAt,
    rows,
    total: quotePdfMoney(total),
  };
}

export type QuotePdfData = ReturnType<typeof prepareQuotePdf>;
