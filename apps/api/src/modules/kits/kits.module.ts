import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { KitsController } from './kits.controller';
import { KitsService } from './kits.service';

@Module({
  imports: [IdentityModule],
  controllers: [KitsController],
  providers: [KitsService],
})
export class KitsModule {}
