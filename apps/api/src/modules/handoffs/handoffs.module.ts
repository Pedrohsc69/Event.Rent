import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { DeliveriesController } from './deliveries.controller';
import { ReturnsController } from './returns.controller';
import { HandoffsService } from './handoffs.service';

@Module({
  imports: [IdentityModule],
  controllers: [DeliveriesController, ReturnsController],
  providers: [HandoffsService],
})
export class HandoffsModule {}
