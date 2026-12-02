import {
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  prepareQuotePdf,
  quotePdfComponentSelect,
  quotePdfHeaderSelect,
  quotePdfItemSelect,
} from './quote-pdf-data';
import { QuotePdfLimitError, renderQuotePdf } from './quote-pdf-layout';

const maxSnapshotRows = 6_000;
const maxConcurrentExports = 4;

@Injectable()
export class QuotePdfService {
  private readonly logger = new Logger(QuotePdfService.name);
  private activeExports = 0;

  constructor(private readonly prisma: PrismaService) {}

  async export(companyId: string, id: string) {
    if (this.activeExports >= maxConcurrentExports)
      throw new ServiceUnavailableException('quote-pdf-busy');
    this.activeExports++;
    try {
      const snapshot = await this.readSnapshot(companyId, id);
      let data;
      try {
        data = prepareQuotePdf(
          snapshot.header,
          snapshot.items,
          snapshot.components,
          new Date(),
        );
      } catch {
        this.logger.warn(
          'Snapshot incompatível com a exportação de orçamento.',
        );
        throw new UnprocessableEntityException('quote-pdf-inconsistent');
      }

      try {
        const bytes = await renderQuotePdf(data);
        return { bytes, filename: data.filename };
      } catch (error) {
        if (error instanceof QuotePdfLimitError) throw error;
        this.logger.error('Falha na renderização de orçamento em PDF.');
        throw new InternalServerErrorException('quote-pdf-unavailable');
      }
    } catch (error) {
      if (error instanceof QuotePdfLimitError)
        throw new UnprocessableEntityException('quote-pdf-limit');
      throw error;
    } finally {
      this.activeExports--;
    }
  }

  private readSnapshot(companyId: string, id: string) {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        const header = await tx.orcamento.findUnique({
          where: { empresaId: companyId, id },
          select: quotePdfHeaderSelect,
        });
        if (!header) throw new NotFoundException();

        const items = await tx.itemOrcamento.findMany({
          where: { empresaId: companyId, orcamentoId: id },
          select: quotePdfItemSelect,
          take: maxSnapshotRows + 1,
          orderBy: { id: 'asc' },
        });
        if (items.length > maxSnapshotRows)
          throw new QuotePdfLimitError('quote-pdf-item-limit');

        const remaining = maxSnapshotRows - items.length;
        const components = await tx.componenteItemOrcamento.findMany({
          where: { empresaId: companyId, item: { orcamentoId: id } },
          select: quotePdfComponentSelect,
          take: remaining + 1,
          orderBy: [{ itemOrcamentoId: 'asc' }, { equipamentoId: 'asc' }],
        });
        if (components.length > remaining)
          throw new QuotePdfLimitError('quote-pdf-component-limit');
        return { header, items, components };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
