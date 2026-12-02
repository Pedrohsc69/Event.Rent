import { resolve } from 'node:path';
import PDFDocument from 'pdfkit';
import type { QuotePdfData } from './quote-pdf-data';

const A4 = { width: 595.28, height: 841.89 };
const margin = 56;
const width = A4.width - margin * 2;
const bottom = A4.height - 70;
const ink = '#142541';
const muted = '#475569';
const blue = '#1d4ed8';
const line = '#dce5ef';
const maxPages = 200;
const maxBytes = 12 * 1024 * 1024;
const fontPath = resolve(__dirname, '../../../assets/quote-pdf');
const totalHeight = 73;
const quantityColumn = { key: 'quantity', label: 'Qtd.', width: 74 } as const;
const daysColumn = { key: 'days', label: 'Diárias', width: 66 } as const;
const amountColumns = [
  { key: 'daily', label: 'Diária unitária', width: 102 },
  { key: 'subtotal', label: 'Subtotal', width: 102 },
] as const;

function partText(part: QuotePdfData['rows'][number]['parts'][number]) {
  return `${part.name} · ${part.perKit} por kit · ${part.total} no total`;
}

export class QuotePdfLimitError extends Error {}

class QuotePdfLayout {
  private y = margin;
  private pages = 0;
  private readonly columns;
  private readonly descriptionWidth;

  constructor(
    private readonly doc: PDFKit.PDFDocument,
    private readonly quote: QuotePdfData,
  ) {
    const distinctDays = quote.rows.some(({ days }) => days !== quote.days);
    this.columns = [
      quantityColumn,
      ...(distinctDays ? [daysColumn] : []),
      ...amountColumns,
    ];
    this.descriptionWidth =
      width - this.columns.reduce((sum, column) => sum + column.width, 0);
    doc.registerFont('Text', resolve(fontPath, 'NotoSans-Regular.ttf'));
    doc.registerFont('Strong', resolve(fontPath, 'NotoSans-Bold.ttf'));
  }

  private textStyle(size: number, color: string, bold = false) {
    return this.doc
      .font(bold ? 'Strong' : 'Text')
      .fontSize(size)
      .fillColor(color);
  }

  private page() {
    if (this.pages >= maxPages)
      throw new QuotePdfLimitError('quote-pdf-page-limit');
    this.doc.addPage();
    this.pages++;
    this.y = margin;
    const { doc, quote } = this;
    doc.rect(margin, this.y, width, 3).fill(blue);
    this.y += 16;

    const first = this.pages === 1;
    const companyWidth = first ? 257 : 236;
    const companySize = first ? 18 : 12;
    const rightWidth = width - companyWidth - 15;
    const right = margin + companyWidth + 15;
    const top = this.y;
    const companyHeight = this.textStyle(companySize, ink, true).heightOfString(
      quote.company,
      {
        width: companyWidth,
      },
    );
    this.textStyle(companySize, ink, true).text(quote.company, margin, top, {
      width: companyWidth,
    });
    if (first)
      this.textStyle(9, muted).text(
        'CNPJ ' + quote.cnpj,
        margin,
        top + companyHeight + 4,
        { width: companyWidth },
      );
    const titleSize = first ? 22 : 12;
    const titleHeight = this.textStyle(titleSize, blue, true).heightOfString(
      'Orçamento',
      { width: rightWidth },
    );
    this.textStyle(titleSize, blue, true).text('Orçamento', right, top, {
      width: rightWidth,
      align: 'right',
    });
    const identityTop = top + titleHeight + 3;
    this.textStyle(8.5, ink).text(quote.reference, right, identityTop, {
      width: rightWidth,
      align: 'right',
    });
    this.textStyle(9, ink, true).text(
      'Revisão ' + quote.revision,
      right,
      this.doc.y + 2,
      { width: rightWidth, align: 'right' },
    );
    this.y = Math.max(this.doc.y, top + companyHeight + (first ? 20 : 0)) + 13;

    doc.roundedRect(margin, this.y, width, 23, 4).fill(quote.status.fill);
    this.textStyle(9, quote.status.ink, true).text(
      'Situação: ' + quote.status.label,
      margin + 9,
      this.y + 5,
      { width: 147 },
    );
    if (quote.status.notice) {
      this.textStyle(9, quote.status.ink, true).text(
        quote.status.notice,
        margin + 156,
        this.y + 5,
        {
          width: width - 165,
          align: 'right',
        },
      );
    }
    this.y += 38;
  }

  private reserve(height: number, continuation?: () => void) {
    if (this.y + height <= bottom) return;
    this.page();
    continuation?.();
    if (this.y + height > bottom)
      throw new QuotePdfLimitError('quote-pdf-block-limit');
  }

  private section(title: string) {
    this.textStyle(11, blue, true).text(title, margin, this.y, { width });
    this.y += 19;
  }

  private paragraph(
    text: string,
    options: {
      size?: number;
      bold?: boolean;
      color?: string;
      inset?: number;
    } = {},
  ) {
    const { size = 10, bold = false, color = ink, inset = 0 } = options;
    this.textStyle(size, color, bold).text(text, margin + inset, this.y, {
      width: width - inset,
    });
    this.y = this.doc.y + 3;
  }

  private meta() {
    const { quote } = this;
    this.section('Dados do cliente');
    this.paragraph(quote.client, { bold: true });
    if (quote.contact) this.paragraph('Contato: ' + quote.contact);
    this.paragraph(
      `Criação: ${quote.created}    ·    PDF gerado em: ${quote.generated}`,
      { size: 9, color: muted },
    );
    this.y += 10;

    this.section('Evento e locação');
    this.paragraph(quote.event, { bold: true });
    if (quote.venue) this.paragraph('Local: ' + quote.venue);
    this.paragraph('Período do evento: ' + quote.eventPeriod.join(' a '));
    this.paragraph('Período da locação: ' + quote.rentalPeriod.join(' a '));
    this.paragraph('Diárias consideradas: ' + quote.days);
    this.y += 13;
  }

  private tableHeader() {
    this.doc.roundedRect(margin, this.y, width, 23, 4).fill('#eaf1fb');
    this.textStyle(9, ink, true).text('Descrição', margin + 7, this.y + 5, {
      width: this.descriptionWidth - 14,
    });
    let x = margin + this.descriptionWidth;
    for (const column of this.columns) {
      this.textStyle(9, ink, true).text(column.label, x + 7, this.y + 5, {
        width: column.width - 14,
        align: 'right',
      });
      x += column.width;
    }
    this.y += 23;
  }

  private items(hasKits: boolean) {
    const { rows } = this.quote;
    for (const [index, item] of rows.entries()) {
      const titleHeight = this.textStyle(10, ink, true).heightOfString(
        item.description,
        {
          width: this.descriptionWidth - 14,
        },
      );
      const height = Math.max(37, titleHeight + 22);
      const keepTotal = index === rows.length - 1 && !hasKits ? totalHeight : 0;
      if (index === 0) {
        this.reserve(42 + height + keepTotal);
        this.section('Itens do orçamento');
        this.tableHeader();
      } else {
        this.reserve(height + keepTotal, () => {
          this.section('Itens do orçamento · continuação');
          this.tableHeader();
        });
      }
      this.textStyle(10, ink, true).text(
        item.description,
        margin + 7,
        this.y + 6,
        {
          width: this.descriptionWidth - 14,
        },
      );
      this.textStyle(8, muted).text(
        item.kind,
        margin + 7,
        this.y + 7 + titleHeight,
        {
          width: this.descriptionWidth - 14,
        },
      );
      let x = margin + this.descriptionWidth;
      for (const column of this.columns) {
        this.textStyle(9, ink, column.key === 'subtotal').text(
          item[column.key],
          x + 7,
          this.y + 6,
          {
            width: column.width - 14,
            align: 'right',
          },
        );
        x += column.width;
      }
      this.y += height;
      this.doc
        .strokeColor(line)
        .lineWidth(0.6)
        .moveTo(margin, this.y)
        .lineTo(margin + width, this.y)
        .stroke();
    }
  }

  private kits(kits: QuotePdfData['rows']) {
    for (const [kitIndex, kit] of kits.entries()) {
      const title = `${kit.description} · Quantidade de kits: ${kit.quantity}`;
      const titleHeight =
        this.textStyle(10, ink, true).heightOfString(title, { width }) + 3;
      for (const [partIndex, part] of kit.parts.entries()) {
        const description = partText(part);
        const height =
          this.textStyle(9, muted).heightOfString(description, {
            width: width - 11,
          }) + 3;
        const lastPart =
          kitIndex === kits.length - 1 && partIndex === kit.parts.length - 1;
        const needed = height + (lastPart ? totalHeight + 6 : 0);
        if (kitIndex === 0 && partIndex === 0) {
          this.reserve(35 + titleHeight + needed);
          this.y += 16;
          this.section('Composição dos kits');
          this.paragraph(title, { bold: true });
        } else if (partIndex === 0) {
          this.reserve(titleHeight + needed, () =>
            this.section('Composição dos kits · continuação'),
          );
          this.paragraph(title, { bold: true });
        } else {
          this.reserve(needed, () => {
            this.section('Composição dos kits · continuação');
            this.paragraph(title, { bold: true });
          });
        }
        this.paragraph(description, { size: 9, color: muted, inset: 11 });
      }
      this.y += 6;
    }
  }

  private total() {
    this.reserve(totalHeight);
    const top = this.y + 13;
    this.doc.roundedRect(margin, top, width, 58, 5).fill('#eaf1fb');
    this.textStyle(9, blue, true).text(
      'Valor total do orçamento',
      margin + 12,
      top + 7,
      {
        width: width - 24,
        align: 'right',
      },
    );
    this.textStyle(20, ink, true).text(
      this.quote.total,
      margin + 12,
      top + 22,
      {
        width: width - 24,
        align: 'right',
      },
    );
  }

  private footers() {
    for (let index = 0; index < this.pages; index++) {
      this.doc.switchToPage(index);
      const top = A4.height - 49;
      this.doc
        .strokeColor(line)
        .lineWidth(0.6)
        .moveTo(margin, top)
        .lineTo(margin + width, top)
        .stroke();
      this.textStyle(8, muted).text(
        'Gerado pelo EventRent · ' + this.quote.generated,
        margin,
        top + 8,
        { width: width - 115 },
      );
      this.textStyle(8, muted).text(
        `Página ${index + 1} de ${this.pages}`,
        margin + width - 105,
        top + 8,
        { width: 105, align: 'right' },
      );
    }
  }

  draw() {
    const kits = this.quote.rows.filter(({ parts }) => parts.length > 0);
    this.page();
    this.meta();
    this.items(kits.length > 0);
    this.kits(kits);
    this.total();
    this.footers();
  }
}

export function renderQuotePdf(data: QuotePdfData) {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 0, right: 0, bottom: 0, left: 0 },
    autoFirstPage: false,
    bufferPages: true,
    info: {
      Title: 'Orçamento ' + data.reference,
      Creator: 'EventRent',
      CreationDate: data.generatedAt,
    },
  });
  return new Promise<Buffer>((resolvePdf, reject) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    doc.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        doc.destroy(new QuotePdfLimitError('quote-pdf-size-limit'));
        return;
      }
      chunks.push(chunk);
    });
    doc.once('error', reject);
    doc.once('end', () => resolvePdf(Buffer.concat(chunks, bytes)));
    try {
      new QuotePdfLayout(doc, data).draw();
      doc.end();
    } catch (error) {
      doc.destroy(
        error instanceof Error ? error : new Error('quote-pdf-render-failed'),
      );
    }
  });
}
