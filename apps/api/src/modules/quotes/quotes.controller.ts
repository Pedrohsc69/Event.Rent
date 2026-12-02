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
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import { BusinessSessionGuard, SessionActor } from '../identity/session.guard';
import { requireEmptyReservationCommand } from '../reservations/reservations.dto';
import { ReservationsService } from '../reservations/reservations.service';
import { QuotePdfService } from './quote-pdf.service';
import {
  CreateQuoteDto,
  QuoteVersionDto,
  QuotesQuery,
  RefreshQuoteDto,
  UpdateQuoteDto,
} from './quotes.dto';
import { QuotesService } from './quotes.service';

@Controller('quotes')
@UseGuards(BusinessSessionGuard)
export class QuotesController {
  constructor(
    private readonly service: QuotesService,
    private readonly reservations: ReservationsService,
    private readonly pdf: QuotePdfService,
  ) {}

  @Get(':id/availability')
  @Header('Cache-Control', 'no-store')
  availability(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reservations.availability(actor.companyId, id);
  }

  @Post(':id/convert-to-reservation')
  convert(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    requireEmptyReservationCommand(body);
    return this.reservations.convert(actor.companyId, id);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@SessionActor() actor: AuthContext, @Query() query: QuotesQuery) {
    return this.service.list(actor.companyId, query);
  }

  @Get('options')
  @Header('Cache-Control', 'no-store')
  options(@SessionActor() actor: AuthContext) {
    return this.service.options(actor.companyId);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(actor.companyId, id);
  }

  @Get(':id/pdf')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async exportPdf(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const { bytes, filename } = await this.pdf.export(actor.companyId, id);
    return new StreamableFile(bytes, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filename}"`,
      length: bytes.length,
    });
  }

  @Post()
  create(@SessionActor() actor: AuthContext, @Body() input: CreateQuoteDto) {
    return this.service.create(actor.companyId, input);
  }

  @Patch(':id')
  update(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateQuoteDto,
  ) {
    return this.service.update(actor.companyId, id, input);
  }

  @Post(':id/duplicate')
  duplicate(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateQuoteDto,
  ) {
    return this.service.duplicate(actor.companyId, id, input);
  }

  @Post(':id/items/:itemId/refresh')
  @HttpCode(200)
  refresh(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() input: RefreshQuoteDto,
  ) {
    return this.service.refresh(
      actor.companyId,
      id,
      itemId.toLowerCase(),
      input,
    );
  }

  @Post(':id/send')
  @HttpCode(200)
  send(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: QuoteVersionDto,
  ) {
    return this.service.transition(actor.companyId, id, input.version, 'send');
  }

  @Post(':id/revise')
  @HttpCode(200)
  revise(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: QuoteVersionDto,
  ) {
    return this.service.transition(
      actor.companyId,
      id,
      input.version,
      'revise',
    );
  }

  @Post(':id/approve')
  @HttpCode(200)
  approve(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: QuoteVersionDto,
  ) {
    return this.service.transition(
      actor.companyId,
      id,
      input.version,
      'approve',
    );
  }

  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: QuoteVersionDto,
  ) {
    return this.service.transition(
      actor.companyId,
      id,
      input.version,
      'reject',
    );
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @SessionActor() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: QuoteVersionDto,
  ) {
    return this.service.transition(
      actor.companyId,
      id,
      input.version,
      'cancel',
    );
  }
}
