import {
  equipmentAvailability,
  kitCapacity,
  peakCommitted,
} from './availability';

const time = (hour: number) => new Date(Date.UTC(2027, 0, 3, hour));
const window = (start: number, end: number, n: number) => ({
  start: time(start),
  end: time(end),
  quantity: BigInt(n),
});
const samples: [string, [number, number, number][], number][] = [
  ['sem reservas', [], 0],
  ['sobreposição parcial à esquerda', [[6, 10, 3]], 3],
  ['sobreposição parcial à direita', [[14, 20, 4]], 4],
  ['sobreposição total', [[8, 16, 5]], 5],
  ['reserva contida', [[10, 12, 2]], 2],
  ['período contido', [[0, 23, 7]], 7],
  ['termina no início', [[5, 8, 10]], 0],
  ['começa no fim', [[16, 18, 10]], 0],
  [
    'duas janelas encostadas',
    [
      [8, 12, 6],
      [12, 16, 6],
    ],
    6,
  ],
  [
    'consolida inícios e términos simultâneos',
    [
      [8, 12, 6],
      [10, 12, 4],
      [12, 16, 7],
    ],
    10,
  ],
  [
    'simultâneas',
    [
      [10, 12, 3],
      [11, 15, 5],
    ],
    8,
  ],
  [
    'vários picos',
    [
      [8, 9, 9],
      [10, 15, 4],
      [12, 14, 3],
      [13, 18, 5],
    ],
    12,
  ],
  [
    'duas encerradas',
    [
      [0, 4, 3],
      [4, 7, 9],
    ],
    0,
  ],
  [
    'restante do período vigente',
    [
      [4, 9, 2],
      [8, 10, 7],
    ],
    9,
  ],
];
describe('Disponibilidade por sobreposição semiaberta', () => {
  it.each(samples)('%s', (_name, rows, peak) => {
    expect(
      peakCommitted(
        rows.map(([a, b, n]) => window(a, b, n)),
        time(8),
        time(16),
      ),
    ).toBe(BigInt(peak));
  });
  it('analisa todo horizonte futuro, com reservas noturnas e múltiplos dias', () => {
    expect(
      peakCommitted(
        [window(19, 26, 6), window(25, 47, 3), window(31, 42, 4)],
        time(24),
      ),
    ).toBe(9n);
  });
  it.each([
    [0, 0, 1, 0, false],
    [10, 6, 4, 4, true],
    [10, 6, 5, 4, false],
    [7, 8, 2, 0, false],
  ])(
    'confere físico %d, pico %d e demanda %d',
    (stock, peak, requested, remaining, sufficient) => {
      expect(
        equipmentAvailability(
          { id: 'id', name: 'Caixa', status: 'ATIVO', stock },
          BigInt(peak),
          BigInt(requested),
        ),
      ).toMatchObject({
        availableQuantity: remaining,
        sufficient,
        shortageQuantity: Math.max(0, requested - remaining),
      });
    },
  );
  it('usa o componente limitante e conserva precisão inteira', () => {
    expect(
      kitCapacity([
        { available: 10n, perKit: 2 },
        { available: 12n, perKit: 3 },
        { available: 3n, perKit: 1 },
      ]),
    ).toBe(3n);
    expect(kitCapacity([])).toBe(0n);
    expect(
      peakCommitted(
        [{ ...window(8, 16, 1), quantity: 9007199254740993n }],
        time(8),
        time(16),
      ),
    ).toBe(9007199254740993n);
  });
});
