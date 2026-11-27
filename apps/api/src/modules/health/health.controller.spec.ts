import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('identifica a API operacional', () => {
    expect(new HealthController().getHealth()).toEqual({
      status: 'ok',
      service: 'eventrent-api',
    });
  });
});
