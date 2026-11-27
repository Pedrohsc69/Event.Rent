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
  CreateDeliveryDto,
  UpdateDeliveryDto,
  HandoffQuery,
} from './handoffs.dto';
import { HandoffsService } from './handoffs.service';

@Controller('deliveries')
@UseGuards(BusinessSessionGuard)
export class DeliveriesController {
  constructor(private readonly service: HandoffsService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@SessionActor() actor: AuthContext, @Query() query: HandoffQuery) {
    return this.service.list(actor.companyId, 'delivery', query);
  }
  @Get('reservations/:id')
  @Header('Cache-Control', 'no-store')
  prepare(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(actor.companyId, 'delivery', id, true);
  }
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(actor.companyId, 'delivery', id);
  }
  @Post()
  create(@SessionActor() actor: AuthContext, @Body() input: CreateDeliveryDto) {
    return this.service.deliver(actor, input);
  }
  @Patch(':id')
  @HttpCode(204)
  update(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateDeliveryDto,
  ) {
    return this.service.update(actor, 'delivery', id, input);
  }
}
