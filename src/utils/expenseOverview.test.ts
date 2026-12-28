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
    const rows = expenseTable([laptop, trip, dentist, late], TODAY);
    expect(rows.map(({ expense, newYear, newMonth, day }) => [expense.id, newYear, newMonth, day])).toEqual([
      ['late', undefined, 'Dec', '20'],
      ['dentist', '2027', 'Jan', '5'],
      ['trip', undefined, undefined, '25'],
      ['laptop', undefined, 'Apr', undefined],
    ]);
    expect(rows.map((row) => row.isOverdue)).toEqual([true, false, false, false]);
  });
});

describe('the calendar', () => {
  const dayNumbers = (week: { day: string }[]) => week.map(({ day }) => Number(day.slice(8, 10)));

  it('runs from this week for a full year, in weeks from Monday to Sunday', () => {
    const months = expenseCalendar(all, TODAY);
    expect(months.map(({ month }) => month)).toHaveLength(12);
    expect(months[0].month).toBe('2026-12');
    // 28 Dec 2026 is a Monday: the weeks before it are over.
    expect(months[0].weeks.map(dayNumbers)).toEqual([[28, 29, 30, 31]]);
    // January starts on a Friday, the fifth column.
    expect(months[1].weeks[0].map(({ weekday }) => weekday)).toEqual([5, 6, 7]);
    expect(months[1].weeks.map(dayNumbers).at(-1)).toEqual([25, 26, 27, 28, 29, 30, 31]);
    expect(months[2].weeks.flat()).toHaveLength(28);
  });

  it('puts expenses on their day, or on the month when there is no day', () => {
    const months = expenseCalendar(all, TODAY);
    const onDays = months.flatMap(({ weeks }) => weeks.flat()).filter(({ expenses }) => expenses.length > 0);
    // The finished gift is left out.
    expect(onDays.map(({ day, expenses }) => [day, expenses.map(({ id }) => id)])).toEqual([['2027-01-10', ['concert']], ['2027-01-25', ['trip']]]);
    expect(months.filter(({ anyDay }) => anyDay.length > 0).map(({ month, anyDay }) => [month, anyDay.map(({ id }) => id)])).toEqual([['2027-04', ['laptop']]]);
  });

  it('reaches back to what is overdue and ahead to what is far away', () => {
    const late: Expense = { ...trip, id: 'late', dueMonth: '2026-12', dueDate: '2026-12-16' };
    expect(expenseCalendar([late], TODAY)[0].weeks.map(dayNumbers)[0]).toEqual([14, 15, 16, 17, 18, 19, 20]);
    const months = expenseCalendar([{ ...laptop, dueMonth: '2026-10' }, { ...laptop, id: 'far', dueMonth: '2028-03' }], TODAY);
    expect([months[0].month, months.at(-1)?.month]).toEqual(['2026-10', '2028-03']);
    expect(months[0].weeks.flat()).toHaveLength(31);
  });

  it('does not bring back past weeks for something due any day this month', () => {
    expect(expenseCalendar([{ ...laptop, dueMonth: '2026-12' }], TODAY)[0].weeks).toHaveLength(1);
  });
});

describe('expenses without a date', () => {
  const japan: Expense = { id: 'japan', name: 'Japan', targetCents: 200_000, dueMonth: '2027-12', undated: true };
  const december: Expense = { id: 'december', name: 'Zoo', targetCents: 2_000, dueMonth: '2027-12' };
  const far: Expense = { ...laptop, id: 'far', dueMonth: '2028-01' };

  it('come at the end of their year, under their own heading', () => {
    const rows = expenseTable([japan, far, december, trip], TODAY);
    expect(rows.map(({ expense, newYear, newMonth, undatedHeading }) => [expense.id, newYear, newMonth, undatedHeading])).toEqual([
      ['trip', '2027', 'Jan', undefined],
      ['december', undefined, 'Dec', undefined],
      ['japan', undefined, undefined, 'Sometime in 2027'],
      ['far', '2028', 'Jan', undefined],
    ]);
  });

  it('are on no day of the calendar', () => {
    const months = expenseCalendar([japan], TODAY);
    expect(months).toHaveLength(12);
    expect(months.every(({ anyDay, weeks }) => anyDay.length === 0 && weeks.flat().every(({ expenses }) => expenses.length === 0))).toBe(true);
  });
});

it('says what is saved and what comes from your pay when an expense is split', () => {
  const bike: Expense = { ...laptop, fromPayCents: 20_000 };
  expect(expenseLine(bike, undefined, TODAY)).toBe('Apr · €400 to save · €200 from your pay');
  expect(expenseLine(bike, { paidCents: 0, coveredCents: 40_000 }, TODAY)).toBe('Apr · savings ready · €200 from your pay');
});
