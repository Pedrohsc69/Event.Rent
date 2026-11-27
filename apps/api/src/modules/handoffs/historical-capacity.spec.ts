import { minimumRemaining } from './historical-capacity';
import { equipmentOperatingSummary } from '../reservations/availability';

const time = (seconds: number) => new Date(seconds * 1000);
describe('Capacidade operacional e reconstrução histórica', () => {
  it('combina baixa, entrada e posse física nos instantes efetivos', () => {
    expect(
      minimumRemaining(
        10n,
        [{ start: time(0), end: time(5), quantity: 6n }],
        [
          { date: time(3), delta: -2n },
          { date: time(5), delta: 1n },
        ],
        time(1),
        time(9),
      ),
    ).toBe(2n);
  });
  it('não duplica ocupação quando fim e início coincidem', () => {
    expect(
      minimumRemaining(
        10n,
        [
          { start: time(1), end: time(5), quantity: 6n },
          { start: time(5), end: time(8), quantity: 6n },
        ],
        [],
        time(1),
        time(8),
      ),
    ).toBe(4n);
  });
  it('exibe zero locável e preserva o déficit operacional', () => {
    expect(
      equipmentOperatingSummary(10, true, {
        external: 8n,
        damaged: 2n,
        lost: 3n,
      }),
    ).toMatchObject({ immediateAvailable: 0, immediateDeficit: 3 });
    expect(
      equipmentOperatingSummary(20, true, {
        external: 0n,
        damaged: 2n,
        lost: 1n,
      }),
    ).toMatchObject({ immediateAvailable: 17 });
  });
});
