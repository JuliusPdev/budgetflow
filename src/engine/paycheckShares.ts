import { fromSpendingById, paidCentsById } from './payments';
import { fromPayPart, leftToPay } from './paySplit';
import type { Expense, LogEntry } from './types';

// The parts of your expenses that come straight out of a paycheck, each as an
// expense of its own, so the forecast and the timeline treat a part like a whole one.

function paidStraight(expenses: Expense[]): Expense[] {
  return expenses.filter((expense) => expense.undated !== true && fromPayPart(expense) > 0);
}

/** What each one takes out of its paycheck in total, for what's free to spend. */
export function paycheckShares(expenses: Expense[], log: LogEntry[]): Expense[] {
  const paid = paidCentsById(log);
  const spent = fromSpendingById(log);
  return paidStraight(expenses).flatMap((expense) => {
    if (expense.fromPaycheck === true) return [expense];
    if (expense.done === undefined) return [{ ...expense, targetCents: fromPayPart(expense) }];
    // Finished: whatever the pot didn't pay came out of your pay.
    const fromPotCents = (paid[expense.id] ?? 0) - (spent[expense.id] ?? 0);
    const costCents = Math.max(0, expense.done.costCents - fromPotCents);
    return costCents === 0 ? [] : [{ ...expense, targetCents: fromPayPart(expense), done: { ...expense.done, costCents } }];
  });
}

/** What's still to be paid straight from a paycheck, for the timeline. */
export function stillFromPaycheck(expenses: Expense[], log: LogEntry[]): Expense[] {
  const paid = paidCentsById(log);
  const spent = fromSpendingById(log);
  return paidStraight(expenses).flatMap((expense) => {
    if (expense.fromPaycheck === true) return [expense];
    const spentCents = spent[expense.id] ?? 0;
    const { fromPayCents } = leftToPay(expense, (paid[expense.id] ?? 0) - spentCents, spentCents);
    return fromPayCents === 0 || expense.done !== undefined ? [] : [{ ...expense, targetCents: fromPayCents }];
  });
}
