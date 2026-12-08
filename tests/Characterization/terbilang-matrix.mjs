// Phase 9 · Checkpoint 6A (audit-only): runs the two legacy JS terbilang implementations verbatim
// from source and records their output for a fixed input matrix. Usage: node tests/Characterization/terbilang-matrix.mjs
import fs from 'node:fs';

import { execFileSync } from 'node:child_process';

// The receipt form stopped converting in the browser in CP6C; its legacy function is read from the
// last commit that still contained it, so the frozen matrix stays reproducible.
const LEGACY_RECEIPT_COMMIT = '1610434';
const source = (file) => (file.endsWith('Receipts/Create.jsx') ? execFileSync('git', ['show', `${LEGACY_RECEIPT_COMMIT}:${file}`], { encoding: 'utf8' }) : fs.readFileSync(file, 'utf8'));
const extract = (file, start, end) => { const s = source(file); return s.slice(s.indexOf(start), s.indexOf(end)); };
const receiptSrc = extract('resources/js/Pages/Finance/Receipts/Create.jsx', 'function terbilang', 'export default function');
const invoiceSrc = extract('resources/js/Pages/Finance/Invoices/Print.jsx', 'const terbilang', 'export default function');
const receipt = new Function(`${receiptSrc}; return (amountVal) => amountVal > 0 ? toTitleCase(terbilang(amountVal)) + " Rupiah" : "";`)();
const invoice = new Function(`${invoiceSrc}; return (gt) => capitalize(terbilang(Math.floor(Number(gt) || 0)).replace(/\\s+/g, ' ').trim()) + ' Rupiah';`)();

export const INPUTS = [-1500, -0.5, 0, 0.01, 0.5, 0.99, 1, 1.5, 12.34, 21, 100, 1000, 1001, 1500000, 20000000, 1000000000,
    1234567890123, 999999999999999, 1e15, 1e16, 1e21, 4110.89, 1933788.72, '4956250.00', NaN, Infinity, 'abc', null];

const run = (fn, v) => { try { return { text: fn(v) }; } catch (e) { return { error: `${e.constructor.name}: ${e.message}` }; } };
// The receipt page passes Number(invoice.grand_total); the invoice print passes the raw prop.
const rows = INPUTS.map((v) => ({ input: v === null ? null : (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v), receipt: run(receipt, Number(v)), invoice: run(invoice, v) }));
fs.writeFileSync('tests/Fixtures/terbilang-legacy-matrix-js.json', JSON.stringify(rows, null, 1));
for (const r of rows) console.log(JSON.stringify(r));
