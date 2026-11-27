import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';

@Module({
  imports: [IdentityModule],
  controllers: [EventsController],
  providers: [EventsService],
})
export class EventsModule {}
