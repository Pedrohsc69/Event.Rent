import { validateSync } from 'class-validator';
import { DashboardQuery } from './dashboard.dto';

describe('Período civil do Dashboard', () => {
  it.each([undefined, '2026-01', '1000-12', '9999-12'])(
    'aceita %s',
    (month) => {
      expect(
        validateSync(Object.assign(new DashboardQuery(), { month })),
      ).toEqual([]);
    },
  );
  it.each([
    '2026-00',
    '2026-13',
    '2026-1',
    '2026-11-01',
    '0000-11',
    ['2026-11'],
  ])('rejeita %s', (month) => {
    expect(
      validateSync(Object.assign(new DashboardQuery(), { month })),
    ).toHaveLength(1);
  });
});
