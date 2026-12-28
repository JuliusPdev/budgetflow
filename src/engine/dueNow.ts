import { isOverdue } from './overdue';
import { leftToPay } from './paySplit';
import type { ExpenseProgress } from './payments';
import type { Cents, Day, Expense } from './types';

/** An expense to pay before the next paycheck. */
export interface DueExpense {
  expense: Expense;
  /** What's still to pay, whether or not the money is in the pot. */
  leftCents: Cents;
  /** Of that, what comes straight from your pay instead of the pot. */
  fromPayCents: Cents;
}

/** The day it counts from: a month on its own can be paid from its 1st. */
function firstDueDay(expense: Expense): Day {
  return expense.dueDate ?? `${expense.dueMonth}-01`;
}

/**
 * What you'll have to pay on this paycheck, soonest first. Overdue ones are
 * left out: they have their own note, which asks whether they're over.
 *
 * @param nextPaycheck the day the next paycheck is expected; it pays for that day itself.
 */
export function dueBeforeNextPaycheck(
  expenses: Expense[],
  progress: Record<string, ExpenseProgress>,
  today: Day,
  nextPaycheck: Day,
): DueExpense[] {
  return expenses
    .filter((expense) => expense.done === undefined && expense.undated !== true && !isOverdue(expense, today))
    .filter((expense) => {
      const day = firstDueDay(expense);
      // While a paycheck is late you still live on this one, so today counts too.
      return day < nextPaycheck || day <= today;
    })
    .map((expense) => {
      const { paidCents = 0, fromSpendingCents = 0 } = progress[expense.id] ?? {};
      const { fromPayCents } = leftToPay(expense, paidCents - fromSpendingCents, fromSpendingCents);
      return { expense, leftCents: expense.targetCents - paidCents, fromPayCents };
    })
    .filter(({ leftCents }) => leftCents > 0)
    .sort((a, b) => firstDueDay(a.expense).localeCompare(firstDueDay(b.expense)) || a.expense.name.localeCompare(b.expense.name));
}
