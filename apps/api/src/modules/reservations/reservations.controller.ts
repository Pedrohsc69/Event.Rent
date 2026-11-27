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
import {
  requireEmptyReservationCommand,
  ReservationQuery,
  UpdateReservationDto,
} from './reservations.dto';
import { ReservationsService } from './reservations.service';

@Controller('reservations')
@UseGuards(BusinessSessionGuard)
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@SessionActor() actor: AuthContext, @Query() query: ReservationQuery) {
    return this.reservations.list(actor.companyId, query);
  }
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reservations.detail(actor.companyId, id);
  }
  @Patch(':id')
  @HttpCode(204)
  update(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateReservationDto,
  ) {
    return this.reservations.update(actor.companyId, id, body.notes);
  }
  @Post(':id/cancel')
  @HttpCode(204)
  cancel(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    requireEmptyReservationCommand(body);
    return this.reservations.cancel(actor.companyId, id);
  }
}
