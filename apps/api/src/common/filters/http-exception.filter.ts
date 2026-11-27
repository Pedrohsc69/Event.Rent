import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { QuoteStockException } from './quote-stock.exception';
import { ReservationConflict } from './reservation-conflict.exception';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const detail =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const message =
      status >= 500
        ? 'Erro interno do servidor.'
        : typeof detail === 'object' && detail !== null && 'message' in detail
          ? detail.message
          : 'Requisição inválida.';
    response.status(status).json({
      statusCode: status,
      message,
      ...(exception instanceof QuoteStockException && {
        shortages: exception.shortages,
      }),
      ...(exception instanceof ReservationConflict && {
        details: exception.details,
      }),
    });
  }
}
