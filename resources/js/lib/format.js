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

export function toDate(value) {
    if (isEmpty(value)) return null;
    const date = value instanceof Date ? value : new Date(value);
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
