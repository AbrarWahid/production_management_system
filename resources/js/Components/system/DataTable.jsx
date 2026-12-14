import { cn } from '@/lib/utils';

/**
 * PMS data table for operational lists: horizontally scrollable on narrow screens, hairline rows, muted 12 px headers,
 * row hover in canvas tone. `density="compact"` and `stickyHeader` (with a height-capped `containerClassName`) are for
 * long reference tables.
 *
 * <DataTable><DataTable.Header><DataTable.Row><DataTable.Head/></DataTable.Row></DataTable.Header>
 *   <DataTable.Body><DataTable.Row><DataTable.Cell/></DataTable.Row></DataTable.Body></DataTable>
 */
const DENSITY = {
    compact: '[&_td]:py-1.5 [&_th]:h-9',
    default: '[&_td]:py-2.5',
};

export default function DataTable({ className, density = 'default', stickyHeader = false, containerClassName, ...props }) {
    return (
        <div className={cn('relative w-full overflow-x-auto', containerClassName)}>
            <table
                className={cn(
                    'w-full caption-bottom text-sm text-ink',
                    DENSITY[density] ?? DENSITY.default,
                    stickyHeader && '[&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-surface',
                    className,
                )}
                {...props}
            />
        </div>
    );
}

DataTable.Header = function DataTableHeader({ className, ...props }) {
    return <thead className={cn('[&_tr]:border-b', className)} {...props} />;
};

DataTable.Body = function DataTableBody({ className, ...props }) {
    return <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />;
};

DataTable.Row = function DataTableRow({ className, ...props }) {
    return <tr className={cn('border-b border-line transition-colors hover:bg-canvas has-aria-expanded:bg-canvas', className)} {...props} />;
};

DataTable.Head = function DataTableHead({ className, ...props }) {
    return <th className={cn('h-10 px-3 text-left align-middle text-xs font-medium tracking-wide whitespace-nowrap text-ink-muted', className)} {...props} />;
};

DataTable.Cell = function DataTableCell({ className, ...props }) {
    return <td className={cn('px-3 py-2 align-middle whitespace-nowrap', className)} {...props} />;
};
