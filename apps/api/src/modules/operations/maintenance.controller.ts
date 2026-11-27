import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import { BusinessSessionGuard, SessionActor } from '../identity/session.guard';
import { MaintenanceService } from './maintenance.service';
import { RegularizationsService } from './regularizations.service';
import {
  CompleteMaintenance,
  CreateMaintenance,
  MaintenanceUpdate,
  OperationsQuery,
  QuantityReason,
} from './operations.dto';
@Controller('maintenance')
@UseGuards(BusinessSessionGuard)
export class MaintenanceController {
  constructor(
    private readonly service: MaintenanceService,
    private readonly regularizations: RegularizationsService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@SessionActor() actor: AuthContext, @Query() input: OperationsQuery) {
    return this.service.list(actor, input);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(actor, id);
  }

  @Post()
  create(@SessionActor() actor: AuthContext, @Body() body: CreateMaintenance) {
    return this.service.create(actor, body);
  }

  @Patch(':id')
  @HttpCode(204)
  update(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: MaintenanceUpdate,
  ) {
    return this.service.update(actor, id, body);
  }

  @Post(':id/complete')
  @HttpCode(200)
  complete(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CompleteMaintenance,
  ) {
    return this.service.complete(actor, id, body);
  }

  @Post(':id/write-off')
  writeOff(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: QuantityReason,
  ) {
    return this.regularizations.writeOff(actor, 'maintenance', id, body);
  }
}
