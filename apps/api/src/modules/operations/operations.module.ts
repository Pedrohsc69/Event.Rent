import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { AdditionalChargesController } from './additional-charges.controller';
import { AdditionalChargesService } from './additional-charges.service';
import { IncidentsController } from './incidents.controller';
import { IncidentsService } from './incidents.service';
import { MaintenanceController } from './maintenance.controller';
import { MaintenanceService } from './maintenance.service';
import { RegularizationsService } from './regularizations.service';

@Module({
  imports: [IdentityModule],
  controllers: [
    IncidentsController,
    AdditionalChargesController,
    MaintenanceController,
  ],
  providers: [
    IncidentsService,
    AdditionalChargesService,
    MaintenanceService,
    RegularizationsService,
  ],
})
export class OperationsModule {}
