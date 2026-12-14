/**
 * Initial value of a list filter from the URL (`?status=…`), so dashboard KPIs can open a list already filtered
 * with exactly the KPI's criterion. Unknown values fall back to the default; the server still sends the full list.
 */
export function initialFilter(options, fallback = 'all', param = 'status') {
    if (typeof window === 'undefined') return fallback;
    const value = new URLSearchParams(window.location.search).get(param);
    return options.some((option) => option.value === value) ? value : fallback;
}
