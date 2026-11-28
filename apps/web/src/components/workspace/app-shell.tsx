'use client';

import { Menu, UserRound, X } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { canManageEmployees } from '@/lib/workspace-access';
import type { WorkspaceSession } from '@/services/workspace-session';
import { AppSidebar, type LogoutAction } from './app-sidebar';
import { dashboardLink, workspacePageTitle } from './navigation';

const roles = { ADMINISTRADOR: 'Administrador', FUNCIONARIO: 'Funcionário' };

function UserProfile({ session }: { session: WorkspaceSession }) {
  if (session.status !== 'authenticated') {
    return (
      <div className="flex min-w-0 items-center justify-end gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-100 text-landing-muted">
          <UserRound aria-hidden="true" size={16} />
        </span>
        <p className="text-xs leading-tight">
          {session.status === 'expired'
            ? 'Sessão expirada'
            : session.status === 'signed-out'
              ? 'Sem sessão'
              : 'Sessão indisponível'}
        </p>
      </div>
    );
  }

  const { name, role, avatarUrl } = session.user;
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]);
  const avatarText = (
    initials.length > 1 ? `${initials[0]}${initials.at(-1)}` : initials[0]
  )?.toLocaleUpperCase('pt-BR');

  return (
    <div className="flex min-w-0 items-center justify-end gap-2.5">
      {avatarUrl ? (
        <Image
          src={avatarUrl}
          alt=""
          width={32}
          height={32}
          unoptimized
          className="size-8 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-blue-100 text-xs font-semibold text-landing-link"
        >
          {avatarText || <UserRound size={16} />}
        </span>
      )}
      <div className="min-w-0 text-xs">
        <p className="truncate font-medium" title={name}>
          {name}
        </p>
        <p className="w-fit rounded-full bg-blue-200 px-1.5 text-[10px] font-medium text-blue-950">
          {roles[role]}
        </p>
      </div>
    </div>
  );
}

export function AppShell({
  session,
  logoutAction,
  children,
}: {
  session: WorkspaceSession;
  logoutAction?: LogoutAction;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const currentPage = workspacePageTitle(pathname);

  useEffect(() => {
    if (!drawerOpen) return;
    const drawer = drawerRef.current;
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeOnDesktop = () => {
      if (desktop.matches) drawer?.close();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    desktop.addEventListener('change', closeOnDesktop);
    closeOnDesktop();

    return () => {
      document.body.style.overflow = previousOverflow;
      desktop.removeEventListener('change', closeOnDesktop);
    };
  }, [drawerOpen]);

  const sessionLogout =
    session.status === 'authenticated' ? logoutAction : undefined;

  return (
    <>
      <header className="sticky top-0 z-20 grid h-16 grid-cols-[auto_1fr] items-center gap-2 border-b border-slate-100 bg-white px-3 shadow-xs sm:grid-cols-[1fr_auto_1fr] sm:gap-4 sm:px-6 lg:px-8">
        <a
          href="#conteudo-painel"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-3 focus:z-10 focus:rounded-md focus:bg-white focus:p-3 focus:ring-2 focus:ring-landing-blue"
        >
          Pular para o conteúdo
        </a>
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            aria-label="Abrir menu"
            aria-haspopup="dialog"
            aria-expanded={drawerOpen}
            aria-controls="workspace-drawer"
            onClick={() => {
              drawerRef.current?.showModal();
              setDrawerOpen(true);
            }}
            className="size-10 shrink-0 bg-transparent p-0 text-landing-ink hover:bg-slate-100 focus-visible:ring-landing-blue lg:hidden"
          >
            <Menu aria-hidden="true" size={21} />
          </Button>
          <Link
            href={dashboardLink.href}
            aria-label="EventRent — Dashboard"
            className="block min-w-0 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue"
          >
            <Image
              src="/landing/eventrent-horizontal.webp"
              alt=""
              width={3542}
              height={787}
              unoptimized
              loading="eager"
              className="h-auto w-[106px] sm:h-8 sm:w-[145px]"
            />
          </Link>
        </div>
        <p className="hidden text-sm sm:block">{currentPage}</p>
        <UserProfile session={session} />
      </header>

      <aside
        aria-label="Navegação do EventRent"
        className="fixed inset-y-0 top-16 left-0 z-10 hidden w-64 lg:flex"
      >
        <AppSidebar
          key={pathname}
          pathname={pathname}
          canManageEmployees={canManageEmployees(session)}
          logoutAction={sessionLogout}
        />
      </aside>

      <dialog
        ref={drawerRef}
        id="workspace-drawer"
        aria-labelledby="workspace-drawer-title"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[calc(100%-2.5rem)] border-0 bg-white p-0 text-landing-copy shadow-xl backdrop:bg-slate-950/45 open:flex open:flex-col"
        onClose={() => setDrawerOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-landing-border px-4">
          <p
            id="workspace-drawer-title"
            className="text-sm font-semibold text-landing-ink"
          >
            Menu
          </p>
          <Button
            type="button"
            aria-label="Fechar menu"
            onClick={() => drawerRef.current?.close()}
            className="size-10 bg-transparent p-0 text-landing-ink hover:bg-slate-100 focus-visible:ring-landing-blue"
          >
            <X aria-hidden="true" size={20} />
          </Button>
        </div>
        <AppSidebar
          key={pathname}
          pathname={pathname}
          canManageEmployees={canManageEmployees(session)}
          logoutAction={sessionLogout}
          onSelect={() => drawerRef.current?.close()}
        />
      </dialog>

      <main
        id="conteudo-painel"
        tabIndex={-1}
        className="min-w-0 px-4 pt-7 pb-10 outline-none sm:px-8 lg:ml-64 lg:pt-[50px] lg:pb-[88px]"
      >
        {children}
      </main>
    </>
  );
}
