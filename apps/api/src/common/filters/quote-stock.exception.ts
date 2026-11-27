import { ConflictException } from '@nestjs/common';

export class QuoteStockException extends ConflictException {
  constructor(
    readonly shortages: {
      equipmentId: string;
      name: string;
      stock: number;
      requested: string;
      excess: string;
    }[],
  ) {
    super('quote-stock-insufficient');
  }
}
