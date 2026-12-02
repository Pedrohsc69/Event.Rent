import { randomUUID } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client';
import {
  prepareQuotePdf,
  quotePdfMoney,
  quotePdfReference,
} from './quote-pdf-data';
import { QuotePdfLimitError, renderQuotePdf } from './quote-pdf-layout';

const d = (amount: string) => new Prisma.Decimal(amount);
const generated = new Date('2026-12-12T14:30:00Z');
const header: Parameters<typeof prepareQuotePdf>[0] = {
  id: 'f2345678-1234-4567-8912-123456789abc',
  status: 'RASCUNHO',
  revisao: 3,
  criadoEm: new Date('2026-12-09T13:00:00Z'),
  dataInicioLocacao: new Date('2026-12-12T15:00:00Z'),
  dataFimLocacao: new Date('2026-12-13T21:00:00Z'),
  numeroDiarias: 2,
  valorTotal: d('1700.04'),
  empresa: { nome: 'Áudio & Locação São João', cnpj: 'A1234567890010' },
  cliente: { nome: 'Produções Łódź – Αθήνα', telefone: null, email: null },
  evento: {
    nome: 'Celebração Événement',
    local: null,
    dataInicio: new Date('2026-12-12T21:00:00Z'),
    dataFim: new Date('2026-12-13T00:00:00Z'),
  },
};
const items: Parameters<typeof prepareQuotePdf>[1] = [
  {
    id: randomUUID(),
    tipoItem: 'EQUIPAMENTO',
    equipamentoId: randomUUID(),
    kitId: null,
    descricaoItem: 'Caixa acústica',
    quantidade: 1,
    valorDiaria: d('150.02'),
    numeroDiarias: 2,
    valorTotal: d('300.04'),
  },
  {
    id: randomUUID(),
    tipoItem: 'KIT',
    equipamentoId: null,
    kitId: randomUUID(),
    descricaoItem: 'Kit de iluminação',
    quantidade: 2,
    valorDiaria: d('350.00'),
    numeroDiarias: 2,
    valorTotal: d('1400.00'),
  },
];
const parts = [
  {
    itemOrcamentoId: items[1].id,
    equipamentoId: randomUUID(),
    nomeEquipamento: 'Refletor cênico',
    quantidadePorKit: 4,
  },
];

describe('Documento comercial do orçamento', () => {
  it('preserva centavos, diárias, revisão, composição e horários de São Paulo', () => {
    const data = prepareQuotePdf(header, items, parts, generated);
    expect(data).toMatchObject({
      client: 'Produções Łódź – Αθήνα',
      company: 'Áudio & Locação São João',
      contact: '',
      venue: '',
      cnpj: 'A1.234.567/8900-10',
      revision: '03',
      created: '09/12/2026, 10:00',
      generated: '12/12/2026, 11:30',
      eventPeriod: ['12/12/2026, 18:00', '12/12/2026, 21:00'],
      rentalPeriod: ['12/12/2026, 12:00', '13/12/2026, 18:00'],
      days: '2',
      total: 'R$ 1.700,04',
      rows: [
        {
          description: 'Caixa acústica',
          quantity: '1',
          days: '2',
          daily: 'R$ 150,02',
          subtotal: 'R$ 300,04',
          parts: [],
        },
        {
          kind: 'Kit',
          quantity: '2',
          daily: 'R$ 350,00',
          subtotal: 'R$ 1.400,00',
          parts: [{ name: 'Refletor cênico', perKit: '4', total: '8' }],
        },
      ],
    });
    expect(quotePdfMoney(999999999999)).toBe('R$ 9.999.999.999,99');
  });

  it('preserva todos os bits do UUID na referência e gera nome seguro', () => {
    const first = prepareQuotePdf(header, items, parts, generated);
    expect(first.reference).toMatch(
      /^ORC-[0-7][0-9A-HJKMNP-TV-Z]{5}(?:-[0-9A-HJKMNP-TV-Z]{5}){4}$/,
    );
    expect(first.reference).not.toBe(
      quotePdfReference(header.id.replace(/c$/, 'd')),
    );
    expect(first.filename).toBe(first.reference.toLowerCase() + '-rev-03.pdf');
    expect(first.filename).not.toContain(header.id);
    expect(quotePdfReference('00000000-0000-0000-0000-000000000000')).toBe(
      'ORC-000000-00000-00000-00000-00000',
    );
  });

  it.each([
    ['RASCUNHO', 'Rascunho', 'Documento não definitivo'],
    ['ENVIADO', 'Enviado', null],
    ['APROVADO', 'Aprovado', null],
    ['RECUSADO', 'Recusado', 'RECUSADO'],
    ['CANCELADO', 'Cancelado', 'CANCELADO'],
  ] as const)('identifica visualmente %s', (status, label, notice) => {
    const data = prepareQuotePdf(
      { ...header, status },
      items,
      parts,
      generated,
    );
    expect(data.status.label).toBe(label);
    expect(data.status.notice).toEqual(
      notice ? expect.stringContaining(notice) : null,
    );
  });

  it('rejeita total, subtotal e composição inconsistentes', () => {
    expect(() =>
      prepareQuotePdf(
        { ...header, valorTotal: d('1.23') },
        items,
        parts,
        generated,
      ),
    ).toThrow('invalid-quote-total');
    expect(() =>
      prepareQuotePdf(
        header,
        [{ ...items[0], valorTotal: d('1.23') }, items[1]],
        parts,
        generated,
      ),
    ).toThrow('invalid-item-snapshot');
    expect(() => prepareQuotePdf(header, items, [], generated)).toThrow(
      'invalid-item-snapshot',
    );
  });

  it('gera páginas com nomes extensos e encerra em PDF válido estruturalmente', async () => {
    const data = prepareQuotePdf(header, items, parts, generated);
    const repeated = Array.from({ length: 31 }, (_, index) => ({
      ...data.rows[0],
      description: `${index} · ${'Locação especial de som e iluminação '.repeat(3)}`,
    }));
    const pdf = (
      await renderQuotePdf({ ...data, rows: [...repeated, data.rows[1]] })
    ).toString('latin1');
    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect(pdf.match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(1);
    expect(pdf).toMatch(/startxref\s+\d+\s+%%EOF\s*$/);
  });

  it('propaga um limite de layout em vez de liberar saída incompleta', async () => {
    const data = prepareQuotePdf(header, items, parts, generated);
    const row = { ...data.rows[0], description: 'Texto extenso '.repeat(1200) };
    await expect(
      renderQuotePdf({ ...data, rows: [row] }),
    ).rejects.toBeInstanceOf(QuotePdfLimitError);
  });
});
