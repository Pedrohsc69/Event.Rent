import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { DashboardService } from '../src/modules/dashboard/dashboard.service';
import { SessionService } from '../src/modules/identity/session.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('API HTTP (banco substituído; persistência testada em test:db)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();
    app = module.createNestApplication();
    configureApp(app, 'http://localhost:3000');
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('inicializa o backend e responde em /api/health', async () => {
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({ status: 'ok', service: 'eventrent-api' });
  });
  it('permite a origem local configurada', async () => {
    await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', 'http://localhost:3000')
      .expect('Access-Control-Allow-Origin', 'http://localhost:3000');
  });
  it('não autoriza outra origem via CORS', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', 'https://example.org');
    expect(response.headers['access-control-allow-origin']).not.toBe(
      'https://example.org',
    );
  });
  it('retorna erro seguro para rota inexistente', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/missing')
      .expect(404);
    expect(response.body).toHaveProperty('statusCode', 404);
    expect(response.body).not.toHaveProperty('stack');
  });
  it.each(['/api/deliveries', '/api/returns', '/api/dashboard'])(
    'protege a listagem %s sem sessão',
    async (path) => {
      await request(app.getHttpServer()).get(path).expect(401);
    },
  );
  it.each(['/api/incidents', '/api/additional-charges', '/api/maintenance'])(
    'protege o recurso operacional %s sem sessão',
    async (path) => {
      await request(app.getHttpServer()).get(path).expect(401);
    },
  );

  it('responde com erro seguro quando a leitura do Dashboard falha', async () => {
    const id = '00000000-0000-4000-8000-000000000001';
    const session = jest
      .spyOn(app.get(SessionService), 'readAccess')
      .mockResolvedValue({
        id,
        actor: { companyId: id, userId: id, role: 'FUNCIONARIO' },
        name: 'Pessoa de teste',
        mustChangePassword: false,
      });
    const read = jest
      .spyOn(app.get(DashboardService), 'read')
      .mockRejectedValue(new Error('Consulta indisponível'));
    try {
      await request(app.getHttpServer())
        .get('/api/dashboard')
        .set('Authorization', 'Bearer token-sintetico')
        .expect(500)
        .expect({ statusCode: 500, message: 'Erro interno do servidor.' });
    } finally {
      session.mockRestore();
      read.mockRestore();
    }
  });
});
