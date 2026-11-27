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
import { EquipmentAvailabilityQuery } from '../reservations/reservations.dto';
import { CategoriesService } from './categories.service';
import { EquipmentService } from './equipment.service';
import {
  CategoriesQuery,
  CategoryStatusDto,
  CreateCategory,
  CreateEquipment,
  EquipmentQuery,
  EquipmentStatusDto,
  HistoryQuery,
  StockMovementDto,
  UpdateCategory,
  UpdateEquipment,
} from './inventory.dto';

@Controller('categories')
@UseGuards(BusinessSessionGuard)
export class CategoriesController {
  constructor(private readonly service: CategoriesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@SessionActor() actor: AuthContext, @Query() query: CategoriesQuery) {
    return this.service.list(actor, query);
  }

  @Get('options')
  @Header('Cache-Control', 'no-store')
  options(@SessionActor() actor: AuthContext) {
    return this.service.options(actor);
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
  create(@SessionActor() actor: AuthContext, @Body() input: CreateCategory) {
    return this.service.create(actor, input);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  update(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateCategory,
  ) {
    return this.service.update(actor, id, input);
  }

  @Patch(':id/status')
  @HttpCode(HttpStatus.NO_CONTENT)
  changeStatus(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CategoryStatusDto,
  ) {
    return this.service.changeStatus(actor, id, input.status);
  }
}

@Controller('equipment')
@UseGuards(BusinessSessionGuard)
export class EquipmentController {
  constructor(private readonly service: EquipmentService) {}

  @Get(':id/availability')
  @Header('Cache-Control', 'no-store')
  availability(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: EquipmentAvailabilityQuery,
  ) {
    return this.service.availability(
      actor,
      id,
      new Date(query.start),
      new Date(query.end),
    );
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@SessionActor() actor: AuthContext, @Query() query: EquipmentQuery) {
    return this.service.list(actor, query);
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
  create(@SessionActor() actor: AuthContext, @Body() input: CreateEquipment) {
    return this.service.create(actor, input);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  update(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateEquipment,
  ) {
    return this.service.update(actor, id, input);
  }

  @Patch(':id/status')
  @HttpCode(HttpStatus.NO_CONTENT)
  changeStatus(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: EquipmentStatusDto,
  ) {
    return this.service.changeStatus(actor, id, input.status);
  }

  @Get(':id/stock-movements')
  @Header('Cache-Control', 'no-store')
  history(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: HistoryQuery,
  ) {
    return this.service.history(actor, id, query);
  }

  @Post(':id/stock-movements')
  move(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: StockMovementDto,
  ) {
    return this.service.move(actor, id, input);
  }
}
