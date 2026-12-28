import { describe, expect, it } from 'vitest';
import type { FreeBudgetRow } from '../engine/freeBudget';
import { paycheckRows } from './paycheckRows';

// Made-up: €2,500 pay, €1,800 fixed costs, payday on the 23rd.
function row(paycheck: string, putAsideCents: number, fromPayCents = 0): FreeBudgetRow {
  const loadCents = 180_000 + putAsideCents + fromPayCents;
  return { paycheck, putAsideCents, fixedCents: 180_000, fromPay: [], fromPayCents, loadCents, incomeCents: 250_000, incomeIsReal: false, freeCents: 250_000 - loadCents };
}
const free = [row('2026-12', 24_000), row('2027-01', 24_000, 9_000), row('2027-02', 0, 90_000)];
const plan = [{ month: '2026-12', totalCents: 24_000, byEnvelope: { gift: 4_000, trip: 20_000, laptop: 0 }, billsOut: {} }];
const input = { free, plan, nameOf: (id: string) => id, payday: 23 };

describe('the list of paychecks', () => {
  it('starts with the one you live on, from the day it really arrived', () => {
    const rows = paycheckRows({ ...input, currentStart: '2026-12-22' });
    expect(rows.map(({ label, isCurrent }) => [label, isCurrent])).toEqual([
      ['22 Dec – 22 Jan', true],
      ['23 Jan – 22 Feb', false],
      ['23 Feb – 22 Mar', false],
    ]);
  });

  it('waits for a late paycheck', () => {
    const labels = paycheckRows({ ...input, lateSince: '2027-01-23' }).map(({ label }) => label);
    expect(labels.slice(0, 2)).toEqual(['23 Dec – today', 'Expected 23 Jan']);
  });

  it('says what the money put aside is for, biggest first, adding up to it', () => {
    const [current] = paycheckRows(input);
    expect(current.putAsideFor.map(({ id, cents }) => [id, cents])).toEqual([['trip', 20_000], ['gift', 4_000]]);
    expect(current.putAsideFor.reduce((sum, part) => sum + part.cents, 0)).toBe(current.putAsideCents);
  });

  it('draws the bar over what is left after fixed costs, full when over', () => {
    const [current, , over] = paycheckRows(input);
    expect(current.bar?.putAside).toBeCloseTo(240 / 700);
    expect(over.bar).toEqual({ putAside: 0, fromPay: 1 });
    expect(paycheckRows({ ...input, free: [{ ...free[0], incomeCents: undefined }] })[0].bar).toBeUndefined();
  });
});
