import { describe, expect, it } from 'vitest';
import { dueBeforeNextPaycheck } from './dueNow';
import { isOverdue } from './overdue';
import type { Expense } from './types';

// Made-up expenses; today is 28 Dec 2026 and the next paycheck comes on 23 Jan.
const TODAY = '2026-12-28';
const NEXT = '2027-01-23';
const make = (id: string, dueMonth: string, day?: string, extra: Partial<Expense> = {}): Expense => ({
  id,
  name: id,
  targetCents: 10_000,
  dueMonth,
  ...(day === undefined ? {} : { dueDate: `${dueMonth}-${day}` }),
  ...extra,
});
const ids = (expenses: Expense[], paidCents = 0, today = TODAY) =>
  dueBeforeNextPaycheck(expenses, Object.fromEntries(expenses.map(({ id }) => [id, { paidCents, coveredCents: paidCents }])), today, NEXT).map(
    ({ expense }) => expense.id,
  );

describe('due before the next paycheck', () => {
  it('shows today up to the day before payday, soonest first', () => {
    expect(ids([make('payday', '2027-01', '23'), make('last', '2027-01', '22'), make('today', '2026-12', '28')])).toEqual(['today', 'last']);
  });

  it('shows month-only expenses once their month is part of this paycheck', () => {
    expect(ids([make('feb', '2027-02'), make('jan', '2027-01'), make('dec', '2026-12')])).toEqual(['dec', 'jan']);
  });

  it('leaves out overdue, finished and fully paid ones', () => {
    expect(ids([make('overdue', '2026-12', '20'), make('done', '2027-01', '5', { done: { date: '2026-12-27', costCents: 0 } })])).toEqual([]);
    expect(ids([make('paid', '2027-01', '5')], 10_000)).toEqual([]);
  });

  it('includes ones paid straight from the paycheck, and says what is left to pay', () => {
    const concert = make('concert', '2027-01', '10', { fromPaycheck: true });
    expect(dueBeforeNextPaycheck([concert], { concert: { paidCents: 4_000, coveredCents: 4_000 } }, TODAY, NEXT)).toEqual([
      { expense: concert, leftCents: 6_000, fromPayCents: 6_000 },
    ]);
  });

  it('still shows what is due today while the next paycheck is late', () => {
    expect(ids([make('today', '2027-01', '25'), make('tomorrow', '2027-01', '26')], 0, '2027-01-25')).toEqual(['today']);
  });
});

it('never lists or calls overdue an expense without a date', () => {
  const someday = make('someday', '2026-12', undefined, { undated: true });
  expect(ids([someday])).toEqual([]);
  expect(isOverdue(someday, '2028-05-01')).toBe(false);
});
