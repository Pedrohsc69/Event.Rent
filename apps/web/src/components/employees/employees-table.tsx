import { Filter } from 'lucide-react';
import Image from 'next/image';
import {
  RecordActions,
  RecordTable,
  StatusBadge,
  type RecordAction,
} from '@/components/ui/record-table';
import { cn } from '@/lib/utils';
import type { EmployeeRow } from '@/services/employee-types';

function EmployeeAvatar({ name, avatarUrl }: EmployeeRow) {
  const parts = name.trim().split(/\s+/);
  const initials = [parts[0], parts.length > 1 ? parts.at(-1) : undefined]
    .map((part) => Array.from(part ?? '')[0])
    .join('')
    .toLocaleUpperCase('pt-BR');

  return avatarUrl ? (
    <Image
      alt=""
      src={avatarUrl}
      width={36}
      height={36}
      unoptimized
      className="size-9 shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      aria-hidden="true"
      className="grid size-9 shrink-0 place-items-center rounded-full bg-[#e5e7eb] text-xs font-semibold"
    >
      {initials}
    </span>
  );
}

export function EmployeesTable({
  employees,
  loading,
  message,
  onAction,
}: {
  employees: EmployeeRow[];
  loading: boolean;
  message?: string;
  onAction: (action: RecordAction, employee: EmployeeRow) => void;
}) {
  return (
    <RecordTable
      label="Tabela de funcionários"
      className="min-w-[38rem]"
      empty={!employees.length}
      loading={loading}
      message={message}
    >
      <thead className="bg-slate-100 text-xs font-semibold">
        <tr>
          <th scope="col" className="w-[33%] px-4 py-3 sm:px-6">
            Nome
          </th>
          <th scope="col" className="w-[39%] px-4 py-3 sm:px-6">
            E-mail
          </th>
          <th scope="col" className="px-4 py-3 sm:px-6">
            <span className="inline-flex items-center gap-1">
              Situação <Filter aria-hidden="true" size={12} />
            </span>
          </th>
          <th scope="col" className="px-4 py-3 text-right sm:px-6">
            Ações
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {employees.map((employee) => (
          <tr
            key={employee.id}
            className={cn(
              'even:bg-slate-50',
              employee.status === 'inactive' && 'text-slate-600',
            )}
          >
            <th
              scope="row"
              className="px-4 py-3 text-base/5 font-medium sm:px-6"
            >
              <div className="flex items-center gap-3 wrap-anywhere">
                <EmployeeAvatar {...employee} />
                {employee.name}
              </div>
            </th>
            <td className="px-4 py-3 wrap-anywhere sm:px-6">
              {employee.email}
            </td>
            <td className="px-4 py-3 sm:px-6">
              <StatusBadge status={employee.status} />
            </td>
            <td className="px-4 py-3 sm:px-6">
              <RecordActions
                label="funcionário"
                status={employee.status}
                permissions={employee.actions}
                hideUnavailableActivation
                onAction={(action) => onAction(action, employee)}
              />
            </td>
          </tr>
        ))}
      </tbody>
    </RecordTable>
  );
}
