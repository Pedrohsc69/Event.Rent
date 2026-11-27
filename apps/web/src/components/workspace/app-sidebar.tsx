'use client';

import { ChevronDown, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useActionState, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { dashboardLink, isActiveRoute, navigationGroups } from './navigation';

export type LogoutAction = () => Promise<string>;

const idleLogout = async () => '';

const focusClass =
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-landing-blue';

function SidebarGroup({
  group: { label, Icon, items },
  pathname,
  onSelect,
}: {
  group: (typeof navigationGroups)[number];
  pathname: string;
  onSelect?: () => void;
}) {
  const id = useId();
  const hasActiveItem = items.some(
    ({ href }) => href && isActiveRoute(pathname, href),
  );
  const [expanded, setExpanded] = useState(hasActiveItem);

  return (
    <div
      className={cn(
        'border-b border-slate-400',
        hasActiveItem && 'bg-landing-surface',
      )}
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded((current) => !current)}
        className={cn(
          'flex min-h-14 w-full items-center gap-3 px-9 text-sm font-semibold tracking-[0.04em] uppercase hover:bg-slate-50',
          focusClass,
          hasActiveItem && expanded && 'border-b border-landing-border',
        )}
      >
        <Icon aria-hidden="true" size={18} className="shrink-0" />
        <span>{label}</span>
        <ChevronDown
          aria-hidden="true"
          size={16}
          className={cn(
            'ml-auto shrink-0 text-landing-ink',
            expanded && 'rotate-180',
          )}
        />
      </button>

      <ul
        id={id}
        hidden={!expanded}
        className={cn(
          'space-y-1 text-sm',
          hasActiveItem ? 'pt-1 pl-12' : 'px-3 pb-3',
        )}
      >
        {items.map(({ label, href }) => {
          const active = href ? isActiveRoute(pathname, href) : false;
          return (
            <li key={label}>
              {href ? (
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  onClick={onSelect}
                  className={cn(
                    'block rounded-md px-4 py-2.5 hover:bg-blue-50',
                    focusClass,
                    hasActiveItem && 'rounded-r-none px-3 py-2',
                    active &&
                      'bg-landing-blue text-white hover:bg-landing-link focus-visible:outline-white',
                  )}
                >
                  {label}
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className={cn(
                    'flex items-center gap-2 rounded-md px-4 py-2.5 text-landing-muted',
                    hasActiveItem && 'py-2 pr-3 pl-3',
                  )}
                >
                  <span className="flex-1">{label}</span>
                  <span className="shrink-0 text-[11px]">Em breve</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function AppSidebar({
  pathname,
  canManageEmployees,
  onSelect,
  logoutAction,
}: {
  pathname: string;
  canManageEmployees: boolean;
  onSelect?: () => void;
  logoutAction?: LogoutAction;
}) {
  const dashboardActive = isActiveRoute(pathname, dashboardLink.href);
  const [logoutError, submitLogout, loggingOut] = useActionState(
    logoutAction ?? idleLogout,
    '',
  );
  const logoutButton = (
    <Button
      type={logoutAction ? 'submit' : 'button'}
      disabled={!logoutAction || loggingOut}
      className="h-11 w-full justify-start bg-transparent pl-3 text-red-700 hover:bg-red-50 focus-visible:ring-red-700 disabled:opacity-100"
    >
      <LogOut aria-hidden="true" size={17} />
      {loggingOut ? 'Saindo…' : 'Sair'}
    </Button>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white">
      <nav
        aria-label="Menu principal"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="border-b border-slate-400 pt-2 pb-2 pl-3">
          <Link
            href={dashboardLink.href}
            onClick={onSelect}
            aria-current={dashboardActive ? 'page' : undefined}
            className={cn(
              'flex min-h-9 items-center gap-3 rounded-l-lg px-3 text-sm font-medium hover:bg-blue-50',
              focusClass,
              dashboardActive &&
                'bg-landing-blue text-white hover:bg-landing-link focus-visible:outline-white',
            )}
          >
            <dashboardLink.Icon aria-hidden="true" size={16} />
            {dashboardLink.label}
          </Link>
        </div>
        {navigationGroups.map((group) => (
          <SidebarGroup
            key={group.label}
            group={{
              ...group,
              items: group.items.filter(
                (item) => !item.administratorOnly || canManageEmployees,
              ),
            }}
            pathname={pathname}
            onSelect={onSelect}
          />
        ))}
      </nav>

      <div className="border-t border-slate-400 px-4 py-3">
        {logoutAction ? (
          <form action={submitLogout}>
            {logoutButton}
            {logoutError && (
              <p role="alert" className="px-3 text-xs text-red-700">
                {logoutError}
              </p>
            )}
          </form>
        ) : (
          logoutButton
        )}
      </div>
    </div>
  );
}
