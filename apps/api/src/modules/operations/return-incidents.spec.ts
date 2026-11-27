import { observations, reconciliationPlan } from './return-incidents';
import { treatmentBalance } from './regularizations.service';
import { validate } from 'class-validator';
import { CreateCharge } from './operations.dto';
import { cents, money, operationTotals } from './operations.store';
import {
  equipmentOperatingSummary,
  peakCommitted,
} from '../reservations/availability';

const item = {
  id: 'item',
  equipamentoId: 'equipamento',
  quantidadeAvariada: 2,
  quantidadePerdida: 1,
  descricaoAvaria: 'Avaria observada',
  descricaoPerda: 'Perda observada',
};
const actual = observations([item], true);
describe('valores operacionais', () => {
  it('soma cobranças ativas em centavos exatos acima do limite seguro de number', () => {
    const amount = 999999999999;
    const charges = Array.from({ length: 10000 }, () => ({
      status: 'ATIVA',
      valueCents: amount,
    }));
    charges.push({ status: 'CANCELADA', valueCents: 1785 });
    const totals = operationTotals(103, charges);
    expect(totals).toEqual({
      active: BigInt(amount) * 10000n,
      total: BigInt(amount) * 10000n + 103n,
    });
    expect(cents(money(amount))).toBe(amount);
  });
  it('rejeita cobrança zero, negativa, fracionária ou fora do Decimal(12,2)', async () => {
    const input = new CreateCharge();
    input.description = 'Cobrança registrada';
    for (const value of [0, -1, 1.5, 1000000000000, Infinity]) {
      input.valueCents = value;
      expect(await validate(input)).toHaveLength(1);
    }
    input.valueCents = 1;
    expect(await validate(input)).toEqual([]);
  });
});
describe('ocorrências da vistoria', () => {
  it('cria atraso somente para locação vencida e separa avaria e perda por equipamento', () => {
    expect(
      actual.map((row) => [
        row.tipo,
        row.quantidadeAfetada,
        row.itemDevolucaoId,
      ]),
    ).toEqual([
      ['ATRASO', null, null],
      ['AVARIA', 2, 'item'],
      ['PERDA', 1, 'item'],
    ]);
    expect(
      observations([item], false).some((row) => row.tipo === 'ATRASO'),
    ).toBe(false);
    expect(
      observations(
        [{ ...item, quantidadeAvariada: 0, quantidadePerdida: 0 }],
        false,
      ),
    ).toEqual([]);
  });
  it('confirma correspondência inequívoca, preservando o relato', () => {
    const plan = reconciliationPlan(
      [
        {
          id: 'a',
          tipo: 'AVARIA',
          equipamentoId: item.equipamentoId,
          quantidadeAfetada: 2,
        },
      ],
      actual,
      [],
    );
    expect(plan.confirm.get('a')?.descricao).toBe(item.descricaoAvaria);
    expect(plan.create.map((row) => row.tipo)).toEqual(['ATRASO', 'PERDA']);
  });
  it('rejeita divergência sem justificativa e cria a quantidade efetivamente verificada', () => {
    const source = [
      {
        id: 'a',
        tipo: 'PERDA' as const,
        equipamentoId: item.equipamentoId,
        quantidadeAfetada: 2,
      },
    ];
    expect(() => reconciliationPlan(source, actual, [])).toThrow(
      'incident-reconciliation-required',
    );
    const plan = reconciliationPlan(source, actual, [
      { incidentId: 'a', decision: 'discard', reason: 'Vistoria distinta' },
    ]);
    expect(plan.discard.get('a')).toBe('Vistoria distinta');
    expect(
      plan.create.find((row) => row.tipo === 'PERDA')?.quantidadeAfetada,
    ).toBe(1);
  });
  it('confirma atraso preliminar sem quantidade apenas se houve atraso efetivo', () => {
    const source = [
      {
        id: 'a',
        tipo: 'ATRASO' as const,
        equipamentoId: null,
        quantidadeAfetada: null,
      },
    ];
    expect(reconciliationPlan(source, actual, []).confirm.get('a')?.tipo).toBe(
      'ATRASO',
    );
    expect(() =>
      reconciliationPlan(source, observations([item], false), []),
    ).toThrow('incident-reconciliation-required');
  });
});
describe('saldos operacionais', () => {
  it('consome perda com recuperação, transferência e baixa', () => {
    expect(
      treatmentBalance({
        tipo: 'PERDA',
        quantidadeAfetada: 7,
        manutencoes: [],
        regularizacoes: [
          { tipo: 'RECUPERACAO', quantidade: 2 },
          { tipo: 'TRANSFERENCIA_AVARIA', quantidade: 3 },
          { tipo: 'BAIXA_DEFINITIVA', quantidade: 1 },
        ],
      }),
    ).toMatchObject({
      original: 7,
      pending: 1,
      recovered: 2,
      transferred: 3,
      writtenOff: 1,
    });
  });
  it('conta o reparo uma vez e distingue espera, manutenção e irrecuperáveis', () => {
    expect(
      treatmentBalance({
        tipo: 'AVARIA',
        quantidadeAfetada: 8,
        manutencoes: [
          {
            quantidade: 2,
            status: 'EM_ANDAMENTO',
            quantidadeRecuperada: null,
            quantidadeIrrecuperavel: null,
          },
          {
            quantidade: 4,
            status: 'CONCLUIDA',
            quantidadeRecuperada: 2,
            quantidadeIrrecuperavel: 2,
          },
        ],
        regularizacoes: [
          { tipo: 'REPARO', quantidade: 2 },
          { tipo: 'BAIXA_DEFINITIVA', quantidade: 1 },
        ],
      }),
    ).toMatchObject({
      awaiting: 2,
      maintenance: 2,
      unrecoverable: 1,
      pending: 5,
      recovered: 2,
      writtenOff: 1,
    });
  });
  it('expõe disponibilidade zero e déficit quando as categorias excedem o saldo', () => {
    expect(
      equipmentOperatingSummary(6, true, {
        external: 2n,
        damaged: 1n,
        lost: 1n,
        maintenance: 2n,
        unrecoverable: 2n,
      }),
    ).toMatchObject({
      immediateAvailable: 0,
      immediateDeficit: 2,
      maintenanceQuantity: 2,
      unrecoverableQuantity: 2,
    });
  });
  it('preserva o pico nos intervalos semiabertos de transferência', () => {
    const [a, b, c, d, e] = [0, 1, 2, 3, 4].map((x) => new Date(x));
    const blocks = [
      { start: a, end: e, quantity: 3n },
      { start: b, end: e, quantity: -2n },
      { start: b, end: c, quantity: 2n },
      { start: c, end: d, quantity: 1n },
    ];
    expect(peakCommitted(blocks, a, b)).toBe(3n);
    expect(peakCommitted(blocks, b, c)).toBe(3n);
    expect(peakCommitted(blocks, c, d)).toBe(2n);
    expect(peakCommitted(blocks, d, e)).toBe(1n);
  });
});
