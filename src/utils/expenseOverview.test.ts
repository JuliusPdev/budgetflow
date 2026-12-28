import { describe, expect, it } from 'vitest';
import type { Expense } from '../engine/types';
import { expenseCalendar, expenseLine, expensesOverview, expenseTable, finishedExpenses, openExpenses, shortDue } from './expenseOverview';

const TODAY = '2026-12-28';
const trip: Expense = { id: 'trip', name: 'Trip', targetCents: 80_000, dueMonth: '2027-01', dueDate: '2027-01-25' };
const laptop: Expense = { id: 'laptop', name: 'Laptop', targetCents: 60_000, dueMonth: '2027-04' };
const concert: Expense = { id: 'concert', name: 'Concert', targetCents: 9_000, dueMonth: '2027-01', dueDate: '2027-01-10', fromPaycheck: true };
const gift: Expense = { id: 'gift', name: 'Gift', targetCents: 5_000, dueMonth: '2026-12', done: { date: '2026-12-20', costCents: 4_000 } };
const all = [laptop, gift, trip, concert];

describe('the list order', () => {
  it('puts the soonest first, by day and not just by month, and finished ones apart', () => {
    expect(openExpenses(all).map((expense) => expense.id)).toEqual(['concert', 'trip', 'laptop']);
    expect(finishedExpenses(all).map((expense) => expense.id)).toEqual(['gift']);
  });
});

describe('the due date', () => {
  it('leaves the year out until a month name could mean two years', () => {
    expect(shortDue(trip, TODAY)).toBe('25 Jan');
    expect(shortDue(laptop, TODAY)).toBe('Apr');
    expect(shortDue({ ...laptop, dueMonth: '2027-12' }, TODAY)).toBe('Dec 2027');
  });
});

describe('the line under the name', () => {
  const line = (expense: Expense, paidCents: number, coveredCents: number) => expenseLine(expense, { paidCents, coveredCents }, TODAY);

  it('says what is still missing', () => {
    expect(line(trip, 0, 38_300)).toBe('25 Jan · €417 to go');
    expect(line(trip, 30_000, 50_000)).toBe('25 Jan · €300 paid · €300 to go');
    expect(line(trip, 0, 80_000)).toBe('25 Jan · fully covered');
    expect(expenseLine(laptop, undefined, TODAY)).toBe('Apr · €600 to go');
  });

  it('tells paid, paid early, from your pay and overdue apart', () => {
    expect(line(trip, 80_000, 80_000)).toBe('25 Jan · paid in full');
    expect(line(trip, 80_000, 38_300)).toBe('25 Jan · paid, €417 to put back');
    expect(expenseLine(concert, undefined, TODAY)).toBe('10 Jan · from your pay');
    expect(expenseLine({ ...trip, dueMonth: '2026-12', dueDate: '2026-12-20' }, undefined, TODAY)).toBe('was due 20 Dec · €800 to go');
  });
});

describe('the totals', () => {
  it('count only what is still open', () => {
    const overview = expensesOverview(all, { trip: { paidCents: 0, coveredCents: 38_300 }, gift: { paidCents: 4_000, coveredCents: 4_000 } });
    expect(overview).toEqual({ count: 3, totalCents: 149_000, coveredCents: 38_300, next: concert });
  });

  it('say nothing is next when all is finished', () => {
    expect(expensesOverview([gift], {})).toEqual({ count: 0, totalCents: 0, coveredCents: 0, next: undefined });
  });
});

describe('the table', () => {
  const dentist: Expense = { id: 'dentist', name: 'Dentist', targetCents: 12_000, dueMonth: '2027-01', dueDate: '2027-01-05' };
  const late: Expense = { id: 'late', name: 'Late', targetCents: 1_000, dueMonth: '2026-12', dueDate: '2026-12-20' };

  it('names each month and new year once', () => {
    const rows = expenseTable([laptop, trip, dentist, late], {}, TODAY);
    expect(rows.map(({ expense, newYear, newMonth, day }) => [expense.id, newYear, newMonth, day])).toEqual([
      ['late', undefined, 'Dec', '20'],
      ['dentist', '2027', 'Jan', '5'],
      ['trip', undefined, undefined, '25'],
      ['laptop', undefined, 'Apr', undefined],
    ]);
    expect(rows.map((row) => row.isOverdue)).toEqual([true, false, false, false]);
  });

  it('says what is to go, except for expenses paid from a paycheck', () => {
    const rows = expenseTable([trip, concert, gift], { trip: { paidCents: 0, coveredCents: 38_300 } }, TODAY);
    expect(rows.map((row) => row.toGoCents)).toEqual([undefined, 41_700]);
  });
});

describe('the calendar', () => {
  it('shows a full year from now, empty months too', () => {
    const years = expenseCalendar(all, TODAY);
    expect(years.map(({ year, months }) => [year, months.length])).toEqual([['2026', 1], ['2027', 11]]);
    expect(years[1].months[0].items).toEqual([{ id: 'concert', name: 'Concert', day: '10' }, { id: 'trip', name: 'Trip', day: '25' }]);
    expect(years[1].months[1].items).toEqual([]);
    // Only the month is known, so there is no day to show; finished ones are left out.
    expect(years[1].months[3].items).toEqual([{ id: 'laptop', name: 'Laptop' }]);
    expect(years[0].months[0].items).toEqual([]);
  });

  it('stretches to what is overdue and to what is far away', () => {
    const years = expenseCalendar([{ ...laptop, dueMonth: '2026-10' }, { ...trip, dueMonth: '2028-03', dueDate: undefined }], TODAY);
    expect(years.map(({ year, months }) => [year, months.length])).toEqual([['2026', 3], ['2027', 12], ['2028', 3]]);
  });
});
