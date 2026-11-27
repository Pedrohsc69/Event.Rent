import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { QuotesController } from './quotes.controller';
import { QuotesService } from './quotes.service';

@Module({
  imports: [IdentityModule, ReservationsModule],
  controllers: [QuotesController],
  providers: [QuotesService],
})
export class QuotesModule {}
