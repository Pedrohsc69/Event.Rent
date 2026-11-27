'use client';

import { X } from 'lucide-react';
import { useEffect, useId, type ReactNode, type RefObject } from 'react';
import { Button } from './button';

export function ModalDialog({
  dialogRef,
  title,
  busy,
  onClose,
  children,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  title: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  useEffect(() => {
    dialogRef.current?.showModal();
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = original;
    };
  }, [dialogRef]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-landing-border bg-white p-5 text-landing-copy shadow-xl backdrop:bg-slate-950/45 sm:p-6"
    >
      <div className="mb-5 flex items-center justify-between gap-2">
        <h2 id={titleId} className="text-xl font-semibold text-landing-ink">
          {title}
        </h2>
        <Button
          type="button"
          aria-label="Fechar diálogo"
          disabled={busy}
          onClick={() => dialogRef.current?.close()}
          className="size-9 bg-slate-100 p-0 text-landing-copy hover:bg-slate-200"
        >
          <X aria-hidden="true" size={18} />
        </Button>
      </div>
      {children}
    </dialog>
  );
}
