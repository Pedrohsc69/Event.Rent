import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import { BusinessSessionGuard, SessionActor } from '../identity/session.guard';
import { AdditionalChargesService } from './additional-charges.service';
import { OperationsQuery, Reason } from './operations.dto';
@Controller('additional-charges')
@UseGuards(BusinessSessionGuard)
export class AdditionalChargesController {
  constructor(private readonly service: AdditionalChargesService) {}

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

  @Post(':id/cancel')
  @HttpCode(204)
  cancel(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Reason,
  ) {
    return this.service.cancel(actor, id, body.reason);
  }
}
