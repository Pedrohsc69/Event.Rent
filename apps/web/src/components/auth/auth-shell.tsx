import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { inter } from '@/lib/inter';
import { cn } from '@/lib/utils';

export function AuthShell({
  title,
  headerClassName,
  titleClassName,
  children,
}: {
  title: string;
  headerClassName?: string;
  titleClassName?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        inter.className,
        'flex min-h-dvh flex-col bg-landing-surface text-landing-copy',
      )}
    >
      <header
        className={cn(
          'flex min-h-[61px] items-center justify-between gap-3 border-b border-landing-border bg-white px-4 sm:px-6',
          headerClassName,
        )}
      >
        <Link
          href="/"
          className="shrink-0 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue"
        >
          <Image
            src="/landing/eventrent-horizontal.webp"
            alt="EventRent — início"
            width={3542}
            height={787}
            unoptimized
            loading="eager"
            className="h-auto w-32 sm:w-[145px]"
          />
        </Link>
        <p
          className={cn(
            'text-right text-sm font-medium text-landing-muted',
            titleClassName,
          )}
        >
          {title}
        </p>
      </header>
      {children}
    </div>
  );
}

export function EventRentSymbol({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('relative overflow-hidden', className)}
    >
      {/* Show only the monogram from the existing vertical brand asset. */}
      <Image
        src="/landing/eventrent-vertical.webp"
        alt=""
        width={1716}
        height={1400}
        unoptimized
        loading="eager"
        className="absolute -top-[12.82%] -left-[6.81%] h-auto w-[113.57%] max-w-none"
      />
    </div>
  );
}
