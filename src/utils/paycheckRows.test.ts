import { describe, expect, it } from 'vitest';
import type { FreeBudgetRow } from '../engine/freeBudget';
import type { Expense } from '../engine/types';
import { lastDuePaycheck, paidWith, paycheckRows } from './paycheckRows';

// Made-up: €2,500 pay, €1,800 fixed costs, payday on the 23rd.
function row(paycheck: string, putAsideCents: number, fromPayCents = 0): FreeBudgetRow {
  const loadCents = 180_000 + putAsideCents + fromPayCents;
  return { paycheck, putAsideCents, fixedCents: 180_000, fromPay: [], fromPayCents, loadCents, incomeCents: 250_000, incomeIsReal: false, freeCents: 250_000 - loadCents };
}
const free = [row('2026-12', 24_000), row('2027-01', 24_000, 9_000), row('2027-02', 0, 90_000)];
const plan = [{ month: '2026-12', totalCents: 24_000, byEnvelope: { gift: 4_000, trip: 20_000, laptop: 0 }, billsOut: {} }];
const input = { free, plan, nameOf: (id: string) => id, payday: 23, expenses: [], progress: {} };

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

function expense(id: string, dueMonth: string, dueDate?: string, extra: Partial<Expense> = {}): Expense {
  return { id, name: id, targetCents: 60_000, dueMonth, ...(dueDate === undefined ? {} : { dueDate }), ...extra };
}

describe('what is due in each paycheck', () => {
  const expenses = [
    expense('day-before-payday', '2027-01', '2027-01-22'),
    expense('on-payday', '2027-01', '2027-01-23'),
    expense('whole-month', '2027-02'),
    expense('overdue', '2026-11', '2026-11-05', { fromPaycheck: true }),
    expense('no-date', '2027-12', undefined, { undated: true }),
    expense('finished', '2027-01', '2027-01-10', { done: { date: '2026-12-27', costCents: 60_000 } }),
  ];

  it('puts each open expense under the paycheck you live on that day', () => {
    const rows = paycheckRows({ ...input, expenses });
    expect(rows.map(({ due }) => due.map(({ expense: { id } }) => id))).toEqual([
      ['overdue', 'day-before-payday'],
      ['on-payday', 'whole-month'],
      [],
    ]);
  });

  it("doesn't blame this paycheck for what an earlier one should have paid", () => {
    expect(paycheckRows({ ...input, expenses })[0].due[0].paidWith).toBe('Straight from your pay');
  });

  it('reaches the last paycheck with something due, but never ends before now', () => {
    expect(lastDuePaycheck([...expenses, expense('late', '2027-06')], 23, '2026-12')).toBe('2027-05');
    expect(lastDuePaycheck([expenses[3]], 23, '2026-12')).toBe('2026-12');
  });

  it('says which money pays for it', () => {
    const split = expense('bike', '2027-06', '2027-06-10', { fromPayCents: 20_000 });
    expect(paidWith(expenses[0], undefined)).toBe('From your pot');
    expect(paidWith(expense('a', '2027-02', undefined, { fromPaycheck: true }), undefined)).toBe('Straight from this paycheck');
    expect(paidWith(split, undefined)).toBe('€400 from your pot · €200 from this paycheck');
    expect(paidWith(split, { paidCents: 10_000, coveredCents: 0 })).toBe('€100 paid · €300 from your pot · €200 from this paycheck');
    expect(paidWith(split, { paidCents: 60_000, coveredCents: 0, fromSpendingCents: 20_000 })).toBe('Paid in full');
  });
});
