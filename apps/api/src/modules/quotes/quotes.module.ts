import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { QuotesController } from './quotes.controller';
import { QuotesService } from './quotes.service';
import { QuotePdfService } from './quote-pdf.service';

@Module({
  imports: [IdentityModule, ReservationsModule],
  controllers: [QuotesController],
  providers: [QuotesService, QuotePdfService],
})
export class QuotesModule {}
