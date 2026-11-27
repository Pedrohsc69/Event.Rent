import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Fragment } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const buttonStyle =
  'h-8 gap-1 bg-transparent px-2 text-landing-copy hover:bg-slate-100 focus-visible:ring-landing-blue';
const number = new Intl.NumberFormat('pt-BR');

export function DataPagination<PageSize extends number>({
  query,
  recordLabel,
  pageSizes,
  pageSizeDisabled,
  filteredTotal,
  length,
  onPage,
  onPageSize,
  busy,
}: {
  query: { page: number; pageSize: PageSize };
  recordLabel: string;
  pageSizes: readonly PageSize[];
  pageSizeDisabled?: boolean;
  filteredTotal?: number;
  length: number;
  onPage: (page: number) => void;
  onPageSize: (size: PageSize) => void;
  busy: boolean;
}) {
  const pageCount = Math.ceil((filteredTotal ?? 0) / query.pageSize);
  const { page } = query;
  const pages = [...new Set([1, page - 1, page, page + 1, pageCount])]
    .filter((value) => value >= 1 && value <= pageCount)
    .sort((a, b) => a - b);
  const first = length ? (page - 1) * query.pageSize + 1 : 0;
  const last = length ? first + length - 1 : 0;

  return (
    <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <p>
          {filteredTotal === undefined ? (
            busy ? (
              'Carregando resultados…'
            ) : (
              'Resultados indisponíveis'
            )
          ) : (
            <>
              Mostrando <strong>{number.format(first)}</strong> a{' '}
              <strong>{number.format(last)}</strong> de{' '}
              <strong>{number.format(filteredTotal)}</strong> {recordLabel}
            </>
          )}
        </p>
        <label className="flex items-center gap-2">
          <span className="font-semibold">Linhas:</span>
          <select
            aria-label="Linhas por página"
            disabled={pageSizeDisabled}
            value={query.pageSize}
            onChange={(event) =>
              onPageSize(Number(event.currentTarget.value) as PageSize)
            }
            className="h-8 rounded-sm bg-slate-100 px-2 focus-visible:outline-2 focus-visible:outline-landing-blue"
          >
            {pageSizes.map((size) => (
              <option key={size}>{size}</option>
            ))}
          </select>
        </label>
      </div>
      <nav
        aria-label={`Paginação de ${recordLabel}`}
        className="flex max-w-full flex-wrap items-center gap-1"
      >
        <Button
          type="button"
          disabled={busy || page <= 1 || !pageCount}
          onClick={() => onPage(page - 1)}
          className={buttonStyle}
        >
          <ChevronLeft aria-hidden="true" size={13} />
          Anterior
        </Button>
        {pages.map((value, index) => (
          <Fragment key={value}>
            {index > 0 && value - pages[index - 1] > 1 && (
              <span aria-hidden="true">…</span>
            )}
            <Button
              type="button"
              aria-current={value === page ? 'page' : undefined}
              aria-label={`Página ${value}`}
              disabled={busy}
              onClick={() => onPage(value)}
              className={cn(
                buttonStyle,
                'min-w-8',
                value === page &&
                  'bg-landing-blue text-white hover:bg-landing-link',
              )}
            >
              {value}
            </Button>
          </Fragment>
        ))}
        <Button
          type="button"
          disabled={busy || page >= pageCount}
          onClick={() => onPage(page + 1)}
          className={buttonStyle}
        >
          Próximo
          <ChevronRight aria-hidden="true" size={13} />
        </Button>
      </nav>
    </div>
  );
}
