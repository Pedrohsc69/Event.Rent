import { Ban, CircleCheck, Eye, Pencil } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { IconAction } from './record-toolbar';

export type RecordStatus = 'active' | 'inactive';
export type RecordAction = 'view' | 'edit' | 'activate' | 'deactivate';

export function StatusBadge({ status }: { status: RecordStatus }) {
  return (
    <RecordBadge
      label={status === 'active' ? 'Ativo' : 'Inativo'}
      className={
        status === 'active'
          ? 'bg-emerald-100 text-emerald-800'
          : 'bg-slate-100 text-slate-600'
      }
    />
  );
}

export function RecordBadge({
  label,
  className,
  icon,
}: {
  label: string;
  className: string;
  icon?: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px]/4 font-semibold',
        className,
      )}
    >
      {icon ?? (
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      )}
      {label}
    </span>
  );
}

export function RecordActions({
  label,
  status,
  permissions,
  onAction,
  hideUnavailableActivation,
}: {
  label: string;
  status: RecordStatus;
  permissions: Record<RecordAction, boolean>;
  onAction: (action: RecordAction) => void;
  hideUnavailableActivation?: boolean;
}) {
  const statusAction = status === 'active' ? 'deactivate' : 'activate';
  const StatusIcon = statusAction === 'deactivate' ? Ban : CircleCheck;
  return (
    <div className="flex justify-end">
      <IconAction
        label={`Visualizar ${label}`}
        disabled={!permissions.view}
        onClick={() => onAction('view')}
      >
        <Eye aria-hidden="true" size={16} />
      </IconAction>
      <IconAction
        label={`Editar ${label}`}
        disabled={!permissions.edit}
        onClick={() => onAction('edit')}
      >
        <Pencil aria-hidden="true" size={16} />
      </IconAction>
      {(statusAction === 'deactivate' ||
        permissions.activate ||
        !hideUnavailableActivation) && (
        <IconAction
          label={`${statusAction === 'deactivate' ? 'Desativar' : 'Ativar'} ${label}`}
          disabled={!permissions[statusAction]}
          onClick={() => onAction(statusAction)}
        >
          <StatusIcon aria-hidden="true" size={16} />
        </IconAction>
      )}
    </div>
  );
}

export function RecordTable({
  label,
  className,
  empty,
  loading,
  message,
  children,
}: {
  label: string;
  className?: string;
  empty: boolean;
  loading: boolean;
  message?: string;
  children: ReactNode;
}) {
  return (
    <>
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        className="overflow-x-auto rounded-t-xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-landing-blue"
      >
        <table
          className={cn('w-full border-collapse text-left text-sm', className)}
        >
          {children}
        </table>
      </div>
      {empty && (
        <div className="grid min-h-44 place-items-center px-4 py-6 text-center text-sm text-landing-muted">
          {loading ? (
            <div
              aria-hidden="true"
              className="h-4 w-48 max-w-full rounded bg-slate-200 motion-safe:animate-pulse"
            />
          ) : (
            <p role="status">{message}</p>
          )}
        </div>
      )}
    </>
  );
}
