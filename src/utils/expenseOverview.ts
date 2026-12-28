import { addMonths, monthRange } from '../engine/months';
import { isOverdue } from '../engine/overdue';
import { leftToPay } from '../engine/paySplit';
import type { ExpenseProgress } from '../engine/payments';
import { daysInMonth } from '../engine/timing';
import type { Cents, Day, Expense, Month } from '../engine/types';
import { formatDayShort, formatDue, formatEuros, formatMonthShort } from './format';

// What the phone says about your expenses: the short line under each name, and
// the totals for the whole list. Kept apart from the screens so it can be tested.

/** The day it counts from when sorting: a month on its own means its 1st, no date the end of its year. */
function sortDay(expense: Expense): Day {
  if (expense.undated === true) return `${expense.dueMonth}-99`;
  return expense.dueDate ?? `${expense.dueMonth}-01`;
}

/** Still to come, soonest first. */
export function openExpenses(expenses: Expense[]): Expense[] {
  return expenses
    .filter((expense) => expense.done === undefined)
    .sort((a, b) => sortDay(a).localeCompare(sortDay(b)) || a.name.localeCompare(b.name));
}

/** Finished, the latest first. */
export function finishedExpenses(expenses: Expense[]): Expense[] {
  return expenses
    .filter((expense) => expense.done !== undefined)
    .sort((a, b) => (b.done?.date ?? '').localeCompare(a.done?.date ?? ''));
}

/** "25 Jan" or "Apr"; with its year once the month's name alone could mean two different ones. */
export function shortDue(expense: Expense, today: Day): string {
  if (expense.undated === true) return formatDue(expense);
  const [year, month] = expense.dueMonth.split('-').map(Number);
  const [thisYear, thisMonth] = today.split('-').map(Number);
  const monthsAhead = (year - thisYear) * 12 + month - thisMonth;
  if (monthsAhead < 0 || monthsAhead > 11) return formatDue(expense);
  return expense.dueDate !== undefined ? formatDayShort(expense.dueDate) : formatMonthShort(expense.dueMonth).split(' ')[0];
}

/** The line under an expense's name: when it's due and what's still missing. */
export function expenseLine(expense: Expense, progress: ExpenseProgress | undefined, today: Day): string {
  const due = isOverdue(expense, today) ? `was due ${shortDue(expense, today)}` : shortDue(expense, today);
  if (expense.undated === true) return 'No date yet, so nothing is saved for it';
  if (expense.fromPaycheck === true) return `${due} · from your pay`;
  const paidCents = progress?.paidCents ?? 0;
  const spentCents = progress?.fromSpendingCents ?? 0;
  const { fromPayCents } = leftToPay(expense, paidCents - spentCents, spentCents);
  // Only what has to be saved: the paycheck's part never goes into the pot.
  const toGoCents = Math.max(0, expense.targetCents - fromPayCents - (progress?.coveredCents ?? 0));
  // Paid before the money was there: the plan is putting it back, not saving up.
  if (paidCents >= expense.targetCents) {
    return toGoCents === 0 ? `${due} · paid in full` : `${due} · paid, ${formatEuros(toGoCents)} to put back`;
  }
  const paid = paidCents > 0 ? [`${formatEuros(paidCents)} paid`] : [];
  if (fromPayCents > 0) {
    const saving = toGoCents === 0 ? 'savings ready' : `${formatEuros(toGoCents)} to save`;
    return [due, ...paid, saving, `${formatEuros(fromPayCents)} from your pay`].join(' · ');
  }
  return [due, ...paid, toGoCents === 0 ? 'fully covered' : `${formatEuros(toGoCents)} to go`].join(' · ');
}

export interface ExpensesOverview {
  count: number;
  /** What the open expenses cost together. */
  totalCents: Cents;
  /** How much of that is taken care of: in the pot, or paid. */
  coveredCents: Cents;
  /** The one due soonest. */
  next: Expense | undefined;
}

export function expensesOverview(expenses: Expense[], progress: Record<string, ExpenseProgress>): ExpensesOverview {
  const open = openExpenses(expenses);
  return {
    count: open.length,
    totalCents: open.reduce((sum, expense) => sum + expense.targetCents, 0),
    coveredCents: open.reduce((sum, expense) => sum + Math.min(expense.targetCents, progress[expense.id]?.coveredCents ?? 0), 0),
    next: open[0],
  };
}

/** One line of the phone's table. */
export interface ExpenseTableRow {
  expense: Expense;
  /** Set on a year's first line, when it isn't the year we're in. */
  newYear?: string;
  /** "Jan", only on a month's first line, so each month is named once. */
  newMonth?: string;
  /** "25"; missing when only the month is known. */
  day?: string;
  isOverdue: boolean;
  /** "Sometime in 2027", on the first of a year's expenses without a date. */
  undatedHeading?: string;
}

/** Your open expenses as table lines, soonest first. */
export function expenseTable(expenses: Expense[], today: Day): ExpenseTableRow[] {
  let month = '';
  let year = today.slice(0, 4);
  return openExpenses(expenses).map((expense) => {
    const { dueMonth, dueDate } = expense;
    const startsYear = dueMonth.slice(0, 4) !== year;
    const isUndated = expense.undated === true;
    // Told apart from that year's December, which it stands in for.
    const group = isUndated ? `${dueMonth} undated` : dueMonth;
    const startsMonth = group !== month;
    year = dueMonth.slice(0, 4);
    month = group;
    return {
      expense,
      // The heading below names the year already.
      ...(startsYear && !isUndated ? { newYear: year } : {}),
      ...(startsMonth && isUndated ? { undatedHeading: `Sometime in ${year}` } : {}),
      ...(startsMonth && !isUndated ? { newMonth: formatMonthShort(dueMonth).split(' ')[0] } : {}),
      ...(dueDate === undefined ? {} : { day: String(Number(dueDate.slice(8, 10))) }),
      isOverdue: isOverdue(expense, today),
    };
  });
}

export interface CalendarDay {
  day: Day;
  /** 1 for Monday to 7 for Sunday: its column. */
  weekday: number;
  /** What's due on it. */
  expenses: Expense[];
}

export interface CalendarMonth {
  month: Month;
  /** Due this month, without an exact day. */
  anyDay: Expense[];
  /** Its days in rows from Monday to Sunday; the first and last row can be shorter. */
  weeks: CalendarDay[][];
}

function weekdayOf(day: Day): number {
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  // JavaScript counts from Sunday = 0; the calendar's weeks start on Monday.
  return new Date(Date.UTC(year, month - 1, dayOfMonth)).getUTCDay() || 7;
}

/**
 * A calendar from this week to your last open expense, a full year at least.
 * It starts earlier when something overdue is still open.
 */
export function expenseCalendar(expenses: Expense[], today: Day): CalendarMonth[] {
  const open = openExpenses(expenses).filter((expense) => expense.undated !== true);
  const thisMonth = today.slice(0, 7);
  // An expense for this month as a whole isn't overdue: it doesn't bring back the past weeks.
  const start = open.filter((expense) => isOverdue(expense, today)).reduce((earliest, expense) => (sortDay(expense) < earliest ? sortDay(expense) : earliest), today);
  const last = open.reduce((latest, { dueMonth }) => (dueMonth > latest ? dueMonth : latest), addMonths(thisMonth, 11));

  return monthRange(start.slice(0, 7), last).map((month) => {
    const weeks: CalendarDay[][] = [];
    for (let dayOfMonth = 1; dayOfMonth <= daysInMonth(month); dayOfMonth++) {
      const day = `${month}-${String(dayOfMonth).padStart(2, '0')}`;
      const weekday = weekdayOf(day);
      if (weeks.length === 0 || weekday === 1) weeks.push([]);
      weeks[weeks.length - 1].push({ day, weekday, expenses: open.filter((expense) => expense.dueDate === day) });
    }
    return {
      month,
      anyDay: open.filter((expense) => expense.dueMonth === month && expense.dueDate === undefined),
      // Whole weeks that are over only push the coming ones down.
      weeks: weeks.filter((week) => week[week.length - 1].day >= start),
    };
  });
}
