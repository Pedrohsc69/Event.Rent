'use client';

import * as TabsPrimitive from '@radix-ui/react-tabs';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Tabs(props: ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root {...props} data-slot="tabs" />;
}

export function TabsList({
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      {...props}
      data-slot="tabs-list"
      className={cn('flex min-w-0 items-end gap-2', className)}
    />
  );
}

export function TabsTrigger({
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      {...props}
      data-slot="tabs-trigger"
      className={cn(
        'flex cursor-pointer items-center justify-center gap-2 rounded-t-lg text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-landing-blue',
        className,
      )}
    />
  );
}

export function TabsContent({
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      {...props}
      data-slot="tabs-content"
      className={cn(
        'min-w-0 focus-visible:outline-2 focus-visible:outline-landing-blue',
        className,
      )}
    />
  );
}
