import { ConflictException } from '@nestjs/common';

export class ReservationConflict extends ConflictException {
  constructor(
    code: string,
    readonly details: object,
  ) {
    super(code);
  }
}
