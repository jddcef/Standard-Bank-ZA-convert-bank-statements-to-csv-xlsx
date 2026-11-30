/**
 * valPattern picks the amount, the "MM DD" date and the running balance out of
 * a current-account line. It is unanchored, so whatever it accepts inside an
 * amount group also decides how far left it can reach into the description.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from '../helpers/load-app.js';

const { app } = loadApp();
const { valPattern } = app;

function groups(line) {
    const m = line.match(valPattern);
    assert.ok(m, `valPattern did not match: ${line}`);
    return m.slice(1, 4);
}

describe('valPattern', () => {
    test('extracts amount, date and balance from a plain line', () => {
        assert.deepEqual(
            groups('IB PAYMENT TO SUPPLIER 7,858.12 01 24 12,345.67'),
            ['7,858.12', '01 24', '12,345.67']
        );
    });

    test('does not absorb a reference number printed before the amount', () => {
        // Regression: PR #8 widened the amount groups to accept whitespace,
        // which turned "REF 90 7,858.12" into an amount of 907858.12.
        assert.deepEqual(
            groups('IB PAYMENT TO REF 90 7,858.12 01 24 12,345.67'),
            ['7,858.12', '01 24', '12,345.67']
        );
    });

    test('keeps trailing-minus debits intact', () => {
        assert.deepEqual(
            groups('DEBIT ORDER 123 1,250.75- 02 03 9,999.00'),
            ['1,250.75-', '02 03', '9,999.00']
        );
    });
});
