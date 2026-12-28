import type { Cents, Expense } from './types';

// An expense can be paid with two purses: the pot (saved ahead) and the
// paycheck you buy it with. This works out how much is left for each.

/** How much of an expense is planned to come straight from its paycheck. */
export function fromPayPart(expense: Pick<Expense, 'targetCents' | 'fromPaycheck' | 'fromPayCents'>): Cents {
  if (expense.fromPaycheck === true) return expense.targetCents;
  return Math.min(expense.targetCents, expense.fromPayCents ?? 0);
}

export interface LeftToPay {
  /** Still to come out of the pot: what the plan saves for. */
  savedCents: Cents;
  /** Still to come straight out of the paycheck. */
  fromPayCents: Cents;
}

/**
 * What's still to pay, per purse. Pot money counts towards the saved part and
 * spending money towards the paycheck's part, whichever was paid first.
 */
export function leftToPay(expense: Expense, paidFromPotCents: Cents, paidFromSpendingCents: Cents): LeftToPay {
  const leftCents = Math.max(0, expense.targetCents - paidFromPotCents - paidFromSpendingCents);
  const fromPayCents = Math.min(leftCents, Math.max(0, fromPayPart(expense) - paidFromSpendingCents));
  return { savedCents: leftCents - fromPayCents, fromPayCents };
}
