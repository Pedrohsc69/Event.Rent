import { ArgumentsHost, BadRequestException } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';

describe('HttpExceptionFilter', () => {
  function responseFor(error: unknown) {
    const response = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const host = {
      switchToHttp: () => ({ getResponse: () => response }),
    } as ArgumentsHost;
    new HttpExceptionFilter().catch(error, host);
    return response;
  }

  it('oculta detalhes internos de erros inesperados', () => {
    const response = responseFor(
      new Error('postgresql://private-credential SQL stack'),
    );
    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 500,
      message: 'Erro interno do servidor.',
    });
  });

  it('preserva mensagens públicas de validação', () => {
    const response = responseFor(new BadRequestException(['Campo inválido.']));
    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 400,
      message: ['Campo inválido.'],
    });
  });
});
