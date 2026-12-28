import { describe, expect, it } from 'vitest';
import type { Expense, FixedCost } from './types';
import { yearBudgets } from './yearBudget';

// Made-up numbers.
const make = (id: string, cents: number, dueMonth: string, extra: Partial<Expense> = {}): Expense => ({ id, name: id, targetCents: cents, dueMonth, ...extra });
const fixed: FixedCost[] = [{ id: 'rent', name: 'Rent', amountCents: 150_000 }, { id: 'food', name: 'Food', amountCents: 60_000 }];

describe('the yearly budget', () => {
  it('is twelve times what your pay leaves after fixed costs, used by all expenses of the year', () => {
    const expenses = [make('trip', 80_000, '2027-01'), make('holiday', 140_000, '2027-07'), make('concert', 9_000, '2027-12', { fromPaycheck: true })];
    expect(yearBudgets(expenses, 250_000, fixed)).toEqual([{ year: '2027', usedCents: 229_000, budgetCents: 480_000 }]);
  });

  it('counts finished expenses at what they really cost', () => {
    const gift = make('gift', 10_000, '2027-02', { done: { date: '2027-02-03', costCents: 7_500 } });
    expect(yearBudgets([gift, make('trip', 80_000, '2027-05')], undefined, [])[0].usedCents).toBe(87_500);
  });

  it('keeps years apart and skips those with nothing left to pay', () => {
    const past = make('past', 5_000, '2026-03', { done: { date: '2026-03-01', costCents: 5_000 } });
    expect(yearBudgets([make('far', 30_000, '2028-01'), past, make('trip', 80_000, '2027-12')], undefined, []).map(({ year }) => year)).toEqual(['2027', '2028']);
  });

  it('has no budget without your pay, and never one below zero', () => {
    expect(yearBudgets([make('trip', 80_000, '2027-05')], undefined, fixed)[0]).not.toHaveProperty('budgetCents');
    expect(yearBudgets([make('trip', 80_000, '2027-05')], 100_000, fixed)[0].budgetCents).toBe(0);
  });
});

it('counts expenses without a date towards their year', () => {
  const japan = make('japan', 200_000, '2027-12', { undated: true });
  expect(yearBudgets([japan, make('trip', 80_000, '2027-05')], undefined, [])).toEqual([{ year: '2027', usedCents: 280_000 }]);
});
