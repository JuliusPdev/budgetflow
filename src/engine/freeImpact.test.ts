import { describe, expect, it } from 'vitest';
import { previewExpense } from './expensePreview';
import { freeImpact } from './freeImpact';
import { paycheckShares } from './paycheckShares';
import { withPayments } from './payments';
import type { Expense } from './types';

// Made-up: €1,000 pay, €300 fixed costs, a €600 bike in June. Plain months, now March.
const forecast = { fixedCosts: [{ id: 'rent', name: 'Rent', amountCents: 30_000 }], log: [], usualPayCents: 100_000, payday: 1, currentPaycheck: '2027-03' };
const bike: Expense = { id: 'bike', name: 'Bike', targetCents: 60_000, dueMonth: '2027-06' };

function impact(draft: Expense, saved: Expense[] = []) {
  const planned = (expenses: Expense[]) => withPayments(expenses.filter((expense) => expense.fromPaycheck !== true), [], 1);
  const preview = previewExpense(planned(saved), [], '2027-03', '2027-03-01', planned([draft]), draft.id);
  const others = saved.filter((expense) => expense.id !== draft.id);
  return freeImpact(draft, preview, paycheckShares(saved, []), paycheckShares([...others, draft], []), forecast);
}

describe('what an expense leaves free in its own paycheck', () => {
  it('drops by what comes straight from it plus the last share put aside', () => {
    const split = impact({ ...bike, fromPayCents: 20_000 });
    expect(split).toEqual({ paycheck: '2027-06', free: { beforeCents: 70_000, afterCents: 40_000 }, fromPayChangeCents: 20_000, putAsideChangeCents: 10_000 });
    expect(impact(bike)?.free?.afterCents).toBe(55_000);
    expect(impact({ ...bike, fromPaycheck: true })?.free?.afterCents).toBe(10_000);
  });

  it('compares with the expense as it is saved now when you edit it', () => {
    expect(impact({ ...bike, fromPayCents: 20_000 }, [bike])).toEqual({
      paycheck: '2027-06',
      free: { beforeCents: 55_000, afterCents: 40_000 },
      fromPayChangeCents: 20_000,
      putAsideChangeCents: -5_000,
    });
  });

  it('explains the whole change, also when other expenses shift', () => {
    const trip: Expense = { id: 'trip', name: 'Trip', targetCents: 90_000, dueMonth: '2027-09' };
    const result = impact({ ...bike, fromPayCents: 20_000 }, [trip]);
    const { beforeCents = 0, afterCents = 0 } = result?.free ?? {};
    expect(beforeCents - afterCents).toBe((result?.fromPayChangeCents ?? 0) + (result?.putAsideChangeCents ?? 0));
  });

  it('can go below zero', () => {
    expect(impact({ ...bike, targetCents: 90_000, fromPaycheck: true })?.free?.afterCents).toBe(-20_000);
  });

  it('gives no amount without your pay, and nothing at all without a date or for a past paycheck', () => {
    const preview = previewExpense([], [], '2027-03', '2027-03-01', []);
    expect(freeImpact(bike, preview, [], [], { ...forecast, usualPayCents: undefined })?.free).toBeUndefined();
    expect(impact({ ...bike, dueMonth: '2027-12', undated: true })).toBeNull();
    expect(impact({ ...bike, dueMonth: '2027-02' })).toBeNull();
  });
});
