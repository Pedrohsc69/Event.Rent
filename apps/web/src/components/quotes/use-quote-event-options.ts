'use client';

import { useEffect, useState } from 'react';
import type { EventOptionsResult } from '@/services/event-types';

export function useQuoteEventOptions(initialClientId: string) {
  const [query, setQuery] = useState({ clientId: initialClientId });
  const [loaded, setLoaded] = useState<{
    query: typeof query;
    result: EventOptionsResult;
  }>();

  useEffect(() => {
    if (!query.clientId) return;
    const controller = new AbortController();
    const params = new URLSearchParams(query);
    void fetch(`/api/quote-event-options?${params}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('event-options');
        const result = (await response.json()) as EventOptionsResult;
        if (!controller.signal.aborted) setLoaded({ query, result });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setLoaded({ query, result: { status: 'error' } });
      });
    return () => controller.abort();
  }, [query]);

  return {
    clientId: query.clientId,
    result: loaded?.query === query ? loaded.result : undefined,
    loadFor: (clientId: string) => setQuery({ clientId }),
  };
}
