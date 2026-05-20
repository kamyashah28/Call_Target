import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import type { SortDir } from '../../lib/tableSort';

type Align = 'left' | 'center' | 'right';

const alignClass: Record<Align, string> = {
  left: 'justify-start text-left',
  center: 'justify-center text-center',
  right: 'justify-end text-right',
};

const stackedAlignClass: Record<Align, string> = {
  left: 'items-start text-left',
  center: 'items-center text-center',
  right: 'items-end text-right',
};

type SortableThProps<K extends string> = {
  label: string;
  columnKey: K;
  activeKey: K | null;
  direction: SortDir | null;
  onSort: (key: K) => void;
  className?: string;
  align?: Align;
  title?: string;
  stacked?: boolean;
  truncateLabel?: boolean;
};

export function SortableTh<K extends string>({
  label,
  columnKey,
  activeKey,
  direction,
  onSort,
  className = '',
  align = 'left',
  title,
  stacked = false,
  truncateLabel = false,
}: SortableThProps<K>) {
  const active = activeKey === columnKey;
  const dir = active ? direction : null;

  const sortIcon = (
    <span
      className={[
        'inline-flex shrink-0 text-slate-500 group-hover:text-slate-600',
        stacked ? 'mt-0.5' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
    >
      {active ? (
        dir === 'asc' ? (
          <ArrowUp size={12} className="text-primary shrink-0" strokeWidth={2.5} />
        ) : (
          <ArrowDown size={12} className="text-primary shrink-0" strokeWidth={2.5} />
        )
      ) : (
        <ChevronsUpDown size={12} className="shrink-0 opacity-55 group-hover:opacity-90" strokeWidth={2} />
      )}
    </span>
  );

  return (
    <th scope="col" className={className} title={title}>
      <button
        type="button"
        onClick={() => onSort(columnKey)}
        className={[
          stacked ? 'group w-full min-h-0 min-w-0 px-0 py-0' : 'group w-full min-h-9 min-w-0 px-0 py-0',
          'font-inherit text-inherit uppercase tracking-inherit',
          stacked
            ? 'rounded-lg mx-0 px-0 -my-1 py-1 max-w-full overflow-hidden'
            : truncateLabel
              ? 'rounded-lg mx-0 px-0.5 -my-1 py-1 max-w-full min-w-0 overflow-hidden'
              : 'rounded-lg mx-0 px-0.5 -my-1 py-1 min-w-0 max-w-full',
          'hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:ring-offset-2',
          stacked
            ? ['flex flex-col gap-1', stackedAlignClass[align]].join(' ')
            : truncateLabel
              ? 'grid w-full min-w-0 max-w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-0.5'
              : ['inline-flex items-center gap-1.5 whitespace-nowrap', alignClass[align]].join(' '),
        ].join(' ')}
        aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        <span
          className={
            stacked
              ? 'max-w-full whitespace-normal leading-snug [overflow-wrap:anywhere]'
              : truncateLabel
                ? [
                  'min-w-0 w-full truncate leading-tight',
                  align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left',
                ].join(' ')
                : ''
          }
        >
          {label}
        </span>
        {sortIcon}
      </button>
    </th>
  );
}
