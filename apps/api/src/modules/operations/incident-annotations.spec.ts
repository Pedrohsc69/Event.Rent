import type { Prisma } from '../../generated/prisma/client';
import { readIncidentAnnotations } from './incident-annotations';

describe('leitura tolerante das anotações', () => {
  const author = '00000000-0000-4000-8000-000000000001';
  const external = '00000000-0000-4000-8000-000000000002';
  const empresa = '00000000-0000-4000-8000-000000000003';
  const valid = {
    registeredById: author,
    createdAt: '2026-11-25T10:00:00.000Z',
    text: 'Texto original',
  };
  const emptyEstimate = {
    registeredById: author,
    createdAt: '2026-11-25T10:00:01.000Z',
    estimatedCostCents: null,
  };
  const cleared = { ...emptyEstimate, text: 'Estimativa retirada' };
  const zero = { ...emptyEstimate, estimatedCostCents: 0 };

  it('mantém os elementos válidos na ordem original e sinaliza as omissões', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: author }]);
    const tx = { usuario: { findMany } } as unknown as Prisma.TransactionClient;
    const legacy = [
      valid,
      null,
      { ...valid, registeredById: external },
      { ...valid, createdAt: '2026-02-30T12:00:00.000Z' },
      emptyEstimate,
      cleared,
      zero,
      { ...valid, text: ' ' },
    ];
    const result = await readIncidentAnnotations(tx, empresa, legacy);
    expect(result).toEqual({
      annotations: [valid, cleared, zero],
      annotationsIncomplete: true,
    });
    expect(findMany).toHaveBeenCalledWith({
      where: { empresaId: empresa, id: { in: [author, external] } },
      select: { id: true },
    });
  });

  it('distingue histórico vazio de um valor legado com formato incorreto', async () => {
    const tx = {} as Prisma.TransactionClient;
    expect(await readIncidentAnnotations(tx, empresa, [])).toEqual({
      annotations: [],
      annotationsIncomplete: false,
    });
    expect(await readIncidentAnnotations(tx, empresa, { legacy: 1 })).toEqual({
      annotations: [],
      annotationsIncomplete: true,
    });
  });
});
