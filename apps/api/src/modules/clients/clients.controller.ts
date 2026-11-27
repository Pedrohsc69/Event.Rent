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
  ChangeClientStatusDto,
  CreateClientDto,
  ListClientsDto,
  UpdateClientDto,
} from './clients.dto';
import { ClientsService } from './clients.service';

@Controller('clients')
@UseGuards(BusinessSessionGuard)
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@SessionActor() actor: AuthContext, @Query() query: ListClientsDto) {
    return this.clients.list(actor, query);
  }

  @Get('options')
  @Header('Cache-Control', 'no-store')
  options(@SessionActor() actor: AuthContext) {
    return this.clients.options(actor);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.clients.detail(actor, id);
  }

  @Post()
  create(@SessionActor() actor: AuthContext, @Body() input: CreateClientDto) {
    return this.clients.create(actor, input);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  update(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateClientDto,
  ) {
    return this.clients.update(actor, id, input);
  }

  @Patch(':id/status')
  @HttpCode(HttpStatus.NO_CONTENT)
  changeStatus(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ChangeClientStatusDto,
  ) {
    return this.clients.changeStatus(actor, id, input.status);
  }
}
