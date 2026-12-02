'use client';

import { Download, LoaderCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

export function QuotePdfDownload({ id }: { id: string }) {
  const inFlight = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function download() {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setError('');

    try {
      const response = await fetch(
        `/api/quotes/${encodeURIComponent(id)}/pdf`,
        {
          cache: 'no-store',
        },
      );
      if ([401, 403].includes(response.status)) {
        setError('Verifique sua sessão e tente novamente.');
        return;
      }
      if (
        !response.ok ||
        response.headers.get('content-type') !== 'application/pdf'
      )
        throw new Error('pdf-response-invalid');

      const disposition = response.headers.get('content-disposition') ?? '';
      const filename = /^attachment; filename="([a-z0-9-]{1,100}\.pdf)"$/.exec(
        disposition,
      )?.[1];
      const pdf = await response.blob();
      if (!filename || !pdf.size) throw new Error('pdf-response-invalid');

      const url = URL.createObjectURL(pdf);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.append(link);
      try {
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } catch {
      setError('Não foi possível exportar o PDF. Tente novamente.');
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="min-w-0 space-y-1">
      <Button
        type="button"
        disabled={loading}
        onClick={download}
        className="h-9 max-w-full border border-landing-border bg-white px-3 whitespace-nowrap text-landing-ink hover:bg-slate-50 focus-visible:ring-landing-blue"
      >
        {loading ? (
          <LoaderCircle
            aria-hidden="true"
            size={16}
            className="shrink-0 motion-safe:animate-spin"
          />
        ) : (
          <Download aria-hidden="true" size={16} className="shrink-0" />
        )}
        {loading ? 'Gerando PDF…' : 'Exportar PDF'}
      </Button>
      {loading && (
        <span role="status" className="sr-only">
          Gerando o PDF.
        </span>
      )}
      {error && (
        <p role="alert" className="max-w-64 text-left text-xs text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}
