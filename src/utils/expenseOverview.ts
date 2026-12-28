import { isOverdue } from '../engine/overdue';
import type { ExpenseProgress } from '../engine/payments';
import type { Cents, Day, Expense } from '../engine/types';
import { formatDayShort, formatDue, formatEuros, formatMonthShort } from './format';

// What the phone says about your expenses: the short line under each name, and
// the totals for the whole list. Kept apart from the screens so it can be tested.

/** The day it counts from when sorting: a month on its own means its 1st. */
function sortDay(expense: Expense): Day {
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
  const [year, month] = expense.dueMonth.split('-').map(Number);
  const [thisYear, thisMonth] = today.split('-').map(Number);
  const monthsAhead = (year - thisYear) * 12 + month - thisMonth;
  if (monthsAhead < 0 || monthsAhead > 11) return formatDue(expense);
  return expense.dueDate !== undefined ? formatDayShort(expense.dueDate) : formatMonthShort(expense.dueMonth).split(' ')[0];
}

/** The line under an expense's name: when it's due and what's still missing. */
export function expenseLine(expense: Expense, progress: ExpenseProgress | undefined, today: Day): string {
  const due = isOverdue(expense, today) ? `was due ${shortDue(expense, today)}` : shortDue(expense, today);
  if (expense.fromPaycheck === true) return `${due} · from your pay`;
  const paidCents = progress?.paidCents ?? 0;
  const toGoCents = Math.max(0, expense.targetCents - (progress?.coveredCents ?? 0));
  // Paid before the money was there: the plan is putting it back, not saving up.
  if (paidCents >= expense.targetCents) {
    return toGoCents === 0 ? `${due} · paid in full` : `${due} · paid, ${formatEuros(toGoCents)} to put back`;
  }
  const paid = paidCents > 0 ? [`${formatEuros(paidCents)} paid`] : [];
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
