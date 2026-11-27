import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('PostgreSQL + Prisma reais', () => {
  let app: INestApplication;
  afterAll(async () => {
    await app?.close();
  });

  it('inicializa Nest/Prisma, consulta PostgreSQL e encerra conexões', async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const prisma = app.get(PrismaService);
    const result = await prisma.$queryRaw<
      Array<{ value: number }>
    >`SELECT 1::int AS value`;
    expect(result).toEqual([{ value: 1 }]);
  });
});
