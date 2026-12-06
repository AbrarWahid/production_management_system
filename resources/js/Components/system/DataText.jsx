import { formatDate, formatRupiah, isoDate } from '@/lib/format';
import { cn } from '@/lib/utils';

export function Money({ value, withPrefix = true, className }) {
    return <span className={cn('numeric whitespace-nowrap', className)}>{formatRupiah(value, { withPrefix })}</span>;
}

export function DateText({ value, format = 'short', className }) {
    const text = formatDate(value, format);
    return text === '-' ? <span className={className}>-</span> : <time dateTime={isoDate(value)} className={cn('whitespace-nowrap', className)}>{text}</time>;
}

export function DocNumber({ value, placeholder = '-', className }) {
    return value
        ? <span className={cn('doc-number whitespace-nowrap', className)}>{value}</span>
        : <span className={cn('text-ink-muted italic', className)}>{placeholder}</span>;
}
