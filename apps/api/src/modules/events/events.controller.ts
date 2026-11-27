import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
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
  CreateEventDto,
  EventOptionsQuery,
  EventsQuery,
  EventStatusDto,
  UpdateEventDto,
} from './events.dto';
import { EventsService } from './events.service';

@Controller('events')
@UseGuards(BusinessSessionGuard)
export class EventsController {
  constructor(private readonly service: EventsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@SessionActor() actor: AuthContext, @Query() query: EventsQuery) {
    return this.service.list(actor, query);
  }

  @Get('options')
  @Header('Cache-Control', 'no-store')
  options(
    @SessionActor() actor: AuthContext,
    @Query() query: EventOptionsQuery,
  ) {
    return this.service.options(actor, query.clientId);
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
  create(@SessionActor() actor: AuthContext, @Body() input: CreateEventDto) {
    return this.service.create(actor, input);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  update(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateEventDto,
  ) {
    return this.service.update(actor, id, input);
  }

  @Patch(':id/status')
  @HttpCode(HttpStatus.NO_CONTENT)
  status(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: EventStatusDto,
  ) {
    return this.service.changeStatus(actor, id, input.status);
  }
}
