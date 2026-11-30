/**
 * What the CSV and XLSX downloads actually contain: quoting, real dates and
 * real numbers. A spreadsheet that opens with shifted columns or text-typed
 * amounts is wrong even when every parsed figure is right.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from '../helpers/load-app.js';

const { app } = loadApp();
const { toIsoDate, csvCell, buildCsv, buildXlsxCells, escapeHtml } = app;

/** Minimal RFC 4180 reader, used only to count fields the way Excel would. */
function parseCsvLine(line) {
    const fields = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
            if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
            else if (ch === '"') inQuotes = false;
            else cur += ch;
        } else if (ch === '"') inQuotes = true;
        else if (ch === ',') { fields.push(cur); cur = ''; }
        else cur += ch;
    }
    fields.push(cur);
    return fields;
}

describe('toIsoDate', () => {
    test('reads current-account dates as "MM DD"', () => {
        assert.equal(toIsoDate('03 25', 2026), '2026-03-25');
        assert.equal(toIsoDate('12 01', '2025'), '2025-12-01');
    });

    test('reads credit-card and weekly dates as "DD Mon"', () => {
        assert.equal(toIsoDate('13 Nov', 2016), '2016-11-13');
        assert.equal(toIsoDate('1 Feb', 2026), '2026-02-01');
    });

    test('returns empty for impossible or missing dates', () => {
        assert.equal(toIsoDate('02 30', 2026), '');
        assert.equal(toIsoDate('13 Nov', ''), '');
        assert.equal(toIsoDate('', 2026), '');
        assert.equal(toIsoDate('garbage', 2026), '');
    });
});

describe('CSV export', () => {
    test('doubles embedded quotes so the column count stays fixed', () => {
        const rows = [{ Date: '2026-03-25', Details: 'REF "ABC", LTD', Amount: '-169.00' }];
        const lines = buildCsv(rows).split('\n');
        const fields = parseCsvLine(lines[1]);
        assert.equal(fields.length, 3);
        assert.equal(fields[1], 'REF "ABC", LTD');
    });

    test('neutralises text that a spreadsheet would run as a formula', () => {
        assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
        assert.equal(csvCell('@SUM(A1)'), '"\'@SUM(A1)"');
    });

    test('leaves negative amounts as numbers', () => {
        assert.equal(csvCell('-169.00'), '"-169.00"');
        assert.equal(csvCell('-5'), '"-5"');
    });

    test('writes empty strings for null and undefined', () => {
        assert.equal(csvCell(null), '""');
        assert.equal(csvCell(undefined), '""');
    });
});

describe('XLSX export cells', () => {
    const rows = [{
        Date: '2026-03-25', Year: '2026', 'Details 1 (Type)': 'FEE', Category: 'Bank Fees',
        Amount: '-169.00', Balance: '15449.04', Source: 'a.pdf'
    }];
    const [header, first] = buildXlsxCells(rows);

    test('header row is text', () => {
        assert.ok(header.every(c => c.t === 's'));
    });

    test('amounts and balances are numbers, not text', () => {
        const byName = Object.fromEntries(header.map((h, i) => [h.v, first[i]]));
        assert.deepEqual(byName.Amount, { t: 'n', v: -169, z: '#,##0.00' });
        assert.deepEqual(byName.Balance, { t: 'n', v: 15449.04, z: '#,##0.00' });
        assert.deepEqual(byName.Year, { t: 'n', v: 2026, z: '0' });
    });

    test('dates are real Excel dates', () => {
        // 2026-03-25 is Excel serial 46106.
        assert.deepEqual(first[0], { t: 'n', v: 46106, z: 'yyyy-mm-dd' });
    });

    test('a date that could not be resolved stays as text', () => {
        const [, row] = buildXlsxCells([{ Date: '03 25', Amount: '1.00' }]);
        assert.deepEqual(row[0], { t: 's', v: '03 25' });
    });

    test('descriptions stay text even when they look like formulas', () => {
        const [, row] = buildXlsxCells([{ Details: '=1+1' }]);
        assert.deepEqual(row[0], { t: 's', v: '=1+1' });
    });
});

describe('escapeHtml', () => {
    test('escapes markup taken from a PDF', () => {
        assert.equal(escapeHtml('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
        assert.equal(escapeHtml(`A & B "C" 'D'`), 'A &amp; B &quot;C&quot; &#39;D&#39;');
        assert.equal(escapeHtml(null), '');
    });
});
