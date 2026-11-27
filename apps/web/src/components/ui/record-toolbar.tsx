import { ChevronDown, FilterX, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function IconAction({
  label,
  disabled,
  onClick,
  href,
  children,
  className,
}: {
  label: string;
  disabled?: boolean;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  href?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const buttonStyle = cn(
    'size-8 bg-transparent p-0 text-landing-copy hover:bg-slate-200 focus-visible:ring-landing-blue',
    className,
  );
  return (
    <span className="group relative inline-flex">
      {href && !disabled ? (
        <Button asChild className={buttonStyle}>
          <Link href={href} aria-label={label}>
            {children}
          </Link>
        </Button>
      ) : (
        <Button
          type="button"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
          className={buttonStyle}
        >
          {children}
        </Button>
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-sm bg-slate-800 px-2 py-1 text-xs text-white group-hover:block group-focus-within:block"
      >
        {label}
      </span>
    </span>
  );
}

const defaultStatusOptions = [
  { value: 'active', label: 'Ativo' },
  { value: 'inactive', label: 'Inativo' },
];

export function RecordFilterSelect<Value extends string>({
  label,
  defaultLabel,
  options,
  disabled,
  value,
  onChange,
}: {
  label: string;
  defaultLabel: string;
  options: readonly { value: string; label: string }[];
  disabled?: boolean;
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value as Value)}
        className="h-10 cursor-pointer appearance-none rounded-lg bg-landing-surface pr-8 pl-3 text-sm focus-visible:outline-2 focus-visible:outline-landing-blue"
      >
        <option value="all">{defaultLabel}</option>
        {options.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        size={14}
        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2"
      />
    </label>
  );
}

export function RecordToolbar<Status extends string>({
  label,
  searchLabel,
  placeholder,
  createLabel,
  className,
  searchClassName,
  filtersDisabled,
  searchDisabled,
  statusDisabled,
  filterControls,
  statusOptions = defaultStatusOptions,
  statusLabel = 'Filtrar por situação',
  statusAllLabel = 'Todas as Situações',
  query,
  onSearch,
  onStatus,
  onClear,
  onCreate,
  createHref,
  createDisabled,
}: {
  label: string;
  searchLabel: string;
  placeholder: string;
  createLabel?: string;
  className?: string;
  searchClassName?: string;
  filtersDisabled?: boolean;
  searchDisabled?: boolean;
  statusDisabled?: boolean;
  filterControls?: React.ReactNode;
  query: { search: string; status: Status };
  statusOptions?: readonly { value: string; label: string }[];
  statusLabel?: string;
  statusAllLabel?: string;
  onSearch: (value: string) => void;
  onStatus: (value: Status) => void;
  onClear: () => void;
  onCreate?: () => void;
  createHref?: string;
  createDisabled?: boolean;
}) {
  const createClassName =
    'h-9 whitespace-nowrap bg-landing-blue px-3.5 text-white shadow-xs hover:bg-landing-link focus-visible:ring-landing-blue focus-visible:ring-offset-2';
  const createContent = (
    <>
      <Plus aria-hidden="true" size={16} />
      {createLabel}
    </>
  );
  return (
    <div
      role="search"
      aria-label={label}
      className={cn(
        'flex min-h-[88px] flex-wrap items-center gap-3 rounded-xl bg-white p-4 shadow-xs ring-1 ring-black/3',
        className,
      )}
    >
      <div
        className={cn(
          'relative min-w-0 basis-full xl:mr-auto xl:max-w-[464px] xl:flex-1 xl:basis-auto',
          searchClassName,
        )}
      >
        <Search
          aria-hidden="true"
          size={17}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
        />
        <input
          type="search"
          aria-label={searchLabel}
          disabled={filtersDisabled || searchDisabled}
          autoComplete="off"
          value={query.search}
          onChange={(event) => onSearch(event.currentTarget.value)}
          placeholder={placeholder}
          className="h-10 w-full rounded-lg bg-slate-100 pr-3 pl-10 text-base placeholder:text-landing-muted focus-visible:outline-2 focus-visible:outline-landing-blue sm:text-sm"
        />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-3 xl:justify-end">
        <RecordFilterSelect
          label={statusLabel}
          defaultLabel={statusAllLabel}
          options={statusOptions}
          disabled={filtersDisabled || statusDisabled}
          value={query.status}
          onChange={onStatus}
        />
        {filterControls}
        <IconAction
          label="Limpar filtros"
          disabled={filtersDisabled}
          onClick={onClear}
          className="h-10 bg-landing-surface"
        >
          <FilterX aria-hidden="true" size={17} />
        </IconAction>
        {createLabel &&
          (createHref && !createDisabled ? (
            <Button asChild className={createClassName}>
              <Link href={createHref}>{createContent}</Link>
            </Button>
          ) : (
            <Button
              type="button"
              disabled={createDisabled}
              onClick={onCreate}
              className={createClassName}
            >
              {createContent}
            </Button>
          ))}
      </div>
    </div>
  );
}
