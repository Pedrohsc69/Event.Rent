import { FileText, Info, LayoutDashboard, UsersRound } from 'lucide-react';

type WorkspaceDestination = {
  label: string;
  href?: string;
  administratorOnly?: boolean;
};

export const dashboardLink = {
  label: 'Dashboard',
  href: '/dashboard',
  Icon: LayoutDashboard,
};

export const navigationGroups: {
  label: string;
  Icon: typeof UsersRound;
  items: WorkspaceDestination[];
}[] = [
  {
    label: 'Cadastros',
    Icon: UsersRound,
    items: [
      { label: 'Clientes', href: '/clientes' },
      { label: 'Funcionários', href: '/funcionarios', administratorOnly: true },
      { label: 'Equipamentos', href: '/equipamentos' },
      { label: 'Categorias e Kits', href: '/categorias-kits' },
      { label: 'Eventos', href: '/eventos' },
    ],
  },
  {
    label: 'Locações',
    Icon: FileText,
    items: [
      { label: 'Orçamentos', href: '/orcamentos' },
      { label: 'Reservas e Locações', href: '/reservas' },
      { label: 'Entregas', href: '/entregas' },
      { label: 'Devoluções', href: '/devolucoes' },
    ],
  },
  {
    label: 'Controle',
    Icon: Info,
    items: [
      { label: 'Ocorrências e Cobranças', href: '/ocorrencias-cobrancas' },
      { label: 'Manutenção', href: '/manutencao' },
    ],
  },
];

export function isActiveRoute(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function workspacePageTitle(pathname: string) {
  if (isActiveRoute(pathname, '/reservas')) return 'Reservas / Locações';
  if (
    /^\/orcamentos\/[^/]+$/.test(pathname) &&
    pathname !== '/orcamentos/novo'
  ) {
    return 'Detalhes Orçamento';
  }
  return (
    [dashboardLink, ...navigationGroups.flatMap(({ items }) => items)].find(
      ({ href }) => href && isActiveRoute(pathname, href),
    )?.label ?? 'EventRent'
  );
}
