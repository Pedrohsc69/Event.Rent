import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import { BusinessSessionGuard, SessionActor } from '../identity/session.guard';
import { DashboardQuery } from './dashboard.dto';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
@UseGuards(BusinessSessionGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  read(@SessionActor() actor: AuthContext, @Query() query: DashboardQuery) {
    return this.dashboard.read(actor.companyId, query.month);
  }
}
