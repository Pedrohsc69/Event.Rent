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
import { CreateReturnDto, HandoffUpdate, HandoffQuery } from './handoffs.dto';
import { HandoffsService } from './handoffs.service';

@Controller('returns')
@UseGuards(BusinessSessionGuard)
export class ReturnsController {
  constructor(private readonly service: HandoffsService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@SessionActor() actor: AuthContext, @Query() query: HandoffQuery) {
    return this.service.list(actor.companyId, 'return', query);
  }
  @Get('reservations/:id')
  @Header('Cache-Control', 'no-store')
  prepare(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(actor.companyId, 'return', id, true);
  }
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(actor.companyId, 'return', id);
  }
  @Post()
  create(@SessionActor() actor: AuthContext, @Body() input: CreateReturnDto) {
    return this.service.receive(actor, input);
  }
  @Patch(':id')
  @HttpCode(204)
  update(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: HandoffUpdate,
  ) {
    return this.service.update(actor, 'return', id, input);
  }
}
