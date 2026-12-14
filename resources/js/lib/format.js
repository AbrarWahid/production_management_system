const EMPTY = '-';

const isEmpty = (value) => value === null || value === undefined || value === '';

/** Same output as the existing `Number(x).toLocaleString('id-ID')` calls. */
export function formatNumber(value) {
    if (isEmpty(value) || Number.isNaN(Number(value))) return EMPTY;
    return Number(value).toLocaleString('id-ID');
}

export function formatRupiah(value, { withPrefix = true } = {}) {
    const number = formatNumber(value);
    if (number === EMPTY) return EMPTY;
    return withPrefix ? `Rp ${number}` : number;
}

const DATE_STYLES = {
    short: { day: 'numeric', month: 'short', year: 'numeric' },
    long: { day: '2-digit', month: 'long', year: 'numeric' },
    numeric: { day: '2-digit', month: '2-digit', year: 'numeric' },
};

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Date-only strings ('yyyy-MM-dd', e.g. delivery dates) are calendar days, not instants: build them in local time.
 * `new Date('2027-01-15')` would be UTC midnight and show 14 Jan west of UTC (Phase 11, TD-13B2-2).
 */
export function toDate(value) {
    if (isEmpty(value)) return null;
    const dateOnly = typeof value === 'string' && DATE_ONLY.exec(value);
    const date = value instanceof Date ? value : dateOnly ? new Date(+dateOnly[1], dateOnly[2] - 1, +dateOnly[3]) : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value, style = 'short') {
    const date = toDate(value);
    if (!date) return EMPTY;
    return date.toLocaleDateString('id-ID', DATE_STYLES[style] ?? DATE_STYLES.short);
}

export function formatDateTime(value) {
    const date = toDate(value);
    if (!date) return EMPTY;
    return `${formatDate(date, 'short')}, ${date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
}

/** ISO string for <time dateTime>. */
export function isoDate(value) {
    const date = toDate(value);
    return date ? date.toISOString() : undefined;
}
