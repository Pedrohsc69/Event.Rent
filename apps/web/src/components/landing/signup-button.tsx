import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function SignupButton({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <Button
      asChild
      className={cn(
        'bg-landing-blue text-white hover:bg-landing-link',
        className,
      )}
    >
      <Link href="/cadastro" prefetch={false}>
        {children}
      </Link>
    </Button>
  );
}
