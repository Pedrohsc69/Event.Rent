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
  CreateKitDto,
  KitsQuery,
  KitStatusDto,
  UpdateKitDto,
} from './kits.dto';
import { KitsService } from './kits.service';

@Controller('kits')
@UseGuards(BusinessSessionGuard)
export class KitsController {
  constructor(private readonly kits: KitsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@SessionActor() actor: AuthContext, @Query() query: KitsQuery) {
    return this.kits.list(actor, query);
  }

  @Get('equipment-options')
  @Header('Cache-Control', 'no-store')
  options(@SessionActor() actor: AuthContext) {
    return this.kits.options(actor);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.kits.detail(actor, id);
  }

  @Post()
  create(@SessionActor() actor: AuthContext, @Body() input: CreateKitDto) {
    return this.kits.create(actor, input);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  update(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateKitDto,
  ) {
    return this.kits.update(actor, id, input);
  }

  @Patch(':id/status')
  @HttpCode(HttpStatus.NO_CONTENT)
  status(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: KitStatusDto,
  ) {
    return this.kits.changeStatus(actor, id, input.status);
  }
}
