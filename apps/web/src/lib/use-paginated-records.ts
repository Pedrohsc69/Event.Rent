'use client';

import { useCallback, useEffect, useState } from 'react';

type Query = { search: string; page: number; pageSize: number };
export function usePaginatedRecords<
  Q extends Query,
  R extends { status: string; filteredTotal?: number },
>({
  defaultQuery,
  initial,
  enabled,
  request,
}: {
  defaultQuery: Q;
  initial: R | { status: 'loading' };
  enabled: boolean;
  request: (query: Q) => Promise<R>;
}) {
  const [query, setQuery] = useState(defaultQuery);
  const [response, setResponse] = useState<{
    query: Q;
    result: R | { status: 'loading' } | { status: 'error' };
  }>({ query: defaultQuery, result: initial });
  const loading =
    initial.status === 'loading' || (enabled && response.query !== query);

  useEffect(() => {
    if (!enabled || response.query === query) return;
    let current = true;
    const timeout = window.setTimeout(
      async () => {
        const result = await request(query).catch(
          () => ({ status: 'error' }) as const,
        );
        if (!current) return;
        if (
          result.status === 'ready' &&
          'filteredTotal' in result &&
          typeof result.filteredTotal === 'number'
        ) {
          const last = Math.max(
            1,
            Math.ceil(result.filteredTotal / query.pageSize),
          );
          if (query.page > last) {
            setQuery({ ...query, page: last });
            return;
          }
        }
        setResponse({ query, result });
      },
      query.search === response.query.search ? 0 : 300,
    );
    return () => {
      current = false;
      window.clearTimeout(timeout);
    };
  }, [enabled, query, request, response.query]);

  return {
    query,
    loading,
    result: response.result,
    updateQuery: (changes: Partial<Q>) =>
      setQuery((current) => ({ ...current, ...changes })),
    replaceResult: useCallback(
      (result: R) => setResponse({ query, result }),
      [query],
    ),
  };
}
