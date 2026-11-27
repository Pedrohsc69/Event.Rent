'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const inputClassName =
  'h-[42px] w-full rounded-[6px] border border-slate-300 bg-white px-3.5 text-base text-landing-ink placeholder:text-landing-muted focus-visible:border-landing-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue aria-invalid:border-red-600 sm:text-sm';

export function AuthInput({ className, ...props }: ComponentProps<'input'>) {
  return <input {...props} className={cn(inputClassName, className)} />;
}

export function PasswordInput({
  id,
  className,
  visibilityLabel = 'senha',
  ...props
}: Omit<ComponentProps<'input'>, 'type'> & {
  id: string;
  visibilityLabel?: string;
}) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <div className="relative">
      <AuthInput
        {...props}
        id={id}
        type={visible ? 'text' : 'password'}
        autoCapitalize="none"
        spellCheck={false}
        className={cn('pr-12 [&::-ms-reveal]:hidden', className)}
      />
      <button
        type="button"
        aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${visibilityLabel}`}
        aria-controls={id}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-md text-landing-muted hover:text-landing-blue focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-landing-blue"
        onClick={() => setVisible((current) => !current)}
      >
        <Icon size={20} aria-hidden="true" />
      </button>
    </div>
  );
}
