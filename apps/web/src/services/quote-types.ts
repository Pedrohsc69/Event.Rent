export const quotePageSizes = [7, 15, 30] as const;
export type QuoteStatus =
  'draft' | 'sent' | 'approved' | 'declined' | 'cancelled';
export type QuotePeriod = { startDate: string; endDate: string };
export type QuoteInstants = { startAt: string; endAt: string };
export type QuoteTransition =
  'send' | 'revise' | 'approve' | 'reject' | 'cancel';
export type QuoteQuery = {
  search: string;
  status: 'all' | QuoteStatus;
  page: number;
  pageSize: (typeof quotePageSizes)[number];
};

export const initialQuoteQuery: QuoteQuery = {
  search: '',
  status: 'all',
  page: 1,
  pageSize: 7,
};

export type QuoteRow = {
  id: string;
  reference: string;
  clientName: string;
  clientDocumentLabel?: string;
  eventName: string;
  period: QuoteInstants;
  billingUnits: number;
  revision: number;
  version: string;
  totalCents?: number;
  status: QuoteStatus;
  reservationId?: string;
  actions: Record<
    QuoteTransition | 'view' | 'edit' | 'duplicate' | 'refresh' | 'convert',
    boolean
  >;
};

export type QuoteFailure = {
  status:
    | 'unavailable'
    | 'signed-out'
    | 'expired'
    | 'forbidden'
    | 'not-found'
    | 'conflict'
    | 'error';
};
export type QuotesResult =
  | QuoteFailure
  | {
      status: 'ready';
      quotes: QuoteRow[];
      filteredTotal: number;
      counts: { total: number; sent: number; approved: number; draft: number };
      canCreate: boolean;
    };

export type QuoteItemKind = 'equipment' | 'kit';
export type QuoteComponent = {
  equipmentId: string;
  name: string;
  quantity: number;
};
export type QuoteDetailItem = {
  id: string;
  itemId: string;
  kind: QuoteItemKind;
  name: string;
  technicalDescription?: string;
  quantity?: number;
  unitPriceCents?: number;
  billingUnits?: number;
  subtotalCents?: number;
  components: QuoteComponent[];
};

export type QuoteDetails = {
  quote: QuoteRow;
  client: QuoteOption;
  event: QuoteEventOption;
  clientContact?: string;
  eventLocation?: string;
  updatedAt?: string;
  updatedBy?: string;
  versionLabel?: string;
  proposalTerms?: string;
  items: QuoteDetailItem[];
  billing?: {
    unitPriceLabel?: string;
    unitsLabel?: string;
    lineBasis?: QuotePricing['basis'];
    totalIsSumOfSubtotals?: boolean;
  };
  financialMismatch?: boolean;
};

export type QuoteDetailsResult =
  QuoteFailure | { status: 'ready'; details: QuoteDetails };

export type QuoteOption = {
  id: string;
  name: string;
  reference?: string;
  active?: boolean;
};
export type QuoteEventOption = QuoteOption &
  QuoteInstants & { clientId: string };
export type QuoteItemOption = QuoteOption & {
  kind: QuoteItemKind;
  unitPriceCents?: number;
  physicalStock?: number;
  components?: QuoteComponent[];
};
export type QuoteOptions = {
  clients: QuoteOption[];
  items: QuoteItemOption[];
};
export type QuoteLine = {
  id?: string;
  itemId: string;
  kind: QuoteItemKind;
  quantity: number;
  unitPriceCents?: number;
};
export type QuoteFields = QuotePeriod & {
  clientId: string;
  eventId: string;
  lines: QuoteLine[];
  notes: string;
};
export type QuoteErrors = Partial<Record<keyof QuoteFields, string>>;

export type QuotePricing = {
  basis: 'quantity-times-unit-times-days';
  label: string;
};
export type QuoteEditorData = { options: QuoteOptions; pricing?: QuotePricing };
export type QuoteEditorResult =
  | QuoteFailure
  | ({ status: 'ready' } & QuoteEditorData &
      (
        | { mode: 'create' }
        | {
            mode: 'edit' | 'duplicate';
            quote: QuoteRow;
            client: QuoteOption;
            event: QuoteEventOption;
            fields: QuoteFields;
            items: QuoteItemOption[];
          }
      ));

export type QuoteChange =
  | {
      operation: 'create';
      fields: Omit<QuoteFields, keyof QuotePeriod> & QuoteInstants;
    }
  | {
      operation: 'update' | 'duplicate';
      id: string;
      version: string;
      fields: Omit<QuoteFields, keyof QuotePeriod> & QuoteInstants;
    }
  | { operation: QuoteTransition; id: string; version: string }
  | {
      operation: 'refresh';
      id: string;
      version: string;
      itemId: string;
      restorePrice: boolean;
    };

export type QuoteChangeResult =
  | QuoteFailure
  | { status: 'invalid'; errors: QuoteErrors; message?: string }
  | { status: 'success'; id: string };
