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
import { IncidentsService } from './incidents.service';
import { AdditionalChargesService } from './additional-charges.service';
import { RegularizationsService } from './regularizations.service';
import {
  ComplementIncident,
  CreateCharge,
  CreatePreliminary,
  OperationsQuery,
  QuantityReason,
  Reason,
  RecoverLoss,
} from './operations.dto';
@Controller('incidents')
@UseGuards(BusinessSessionGuard)
export class IncidentsController {
  constructor(
    private readonly service: IncidentsService,
    private readonly charges: AdditionalChargesService,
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
  create(@SessionActor() actor: AuthContext, @Body() body: CreatePreliminary) {
    return this.service.preliminary(actor, body);
  }

  @Patch(':id')
  @HttpCode(204)
  update(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ComplementIncident,
  ) {
    return this.service.complement(actor, id, body);
  }

  @Post(':id/recover')
  recover(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RecoverLoss,
  ) {
    return this.regularizations.recover(actor, id, body);
  }

  @Post(':id/write-off')
  writeOff(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: QuantityReason,
  ) {
    return this.regularizations.writeOff(actor, 'incident', id, body);
  }

  @Post(':id/resolve')
  @HttpCode(204)
  resolve(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Reason,
  ) {
    return this.service.resolve(actor, id, body.reason);
  }

  @Post(':id/charges')
  createCharge(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateCharge,
  ) {
    return this.charges.create(actor, id, body);
  }
}
