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
import {
  ChangeEmployeeStatusDto,
  CreateEmployeeDto,
  ListEmployeesDto,
  UpdateEmployeeDto,
} from './identity.dto';
import { IdentityService } from './identity.service';
import { BusinessSessionGuard, SessionActor } from './session.guard';

@Controller('employees')
@UseGuards(BusinessSessionGuard)
export class EmployeesController {
  constructor(private readonly identity: IdentityService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@SessionActor() actor: AuthContext, @Query() query: ListEmployeesDto) {
    return this.identity.listEmployees(actor, query);
  }

  @Post()
  create(@SessionActor() actor: AuthContext, @Body() input: CreateEmployeeDto) {
    return this.identity.createEmployee(actor, input);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.identity.readEmployee(actor, id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  update(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateEmployeeDto,
  ) {
    return this.identity.updateEmployee(actor, id, input);
  }

  @Patch(':id/status')
  @HttpCode(HttpStatus.NO_CONTENT)
  changeStatus(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ChangeEmployeeStatusDto,
  ) {
    return this.identity.changeEmployeeStatus(actor, id, input.status);
  }
}
