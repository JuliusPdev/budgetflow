import type { ExpensePreview } from './expensePreview';
import { freeBudget, type FreeBudgetInput, type FreeBudgetRow } from './freeBudget';
import { fundingMonth } from './timing';
import type { Cents, Expense, Month } from './types';

// What an expense does to the free budget of the paycheck you buy it with. The
// same forecast as "Free to spend", once without the draft and once with it.

export interface FreeImpact {
  paycheck: Month;
  /** Missing while your pay is unknown. */
  free?: { beforeCents: Cents; afterCents: Cents };
  /**
   * Why it changes, below zero for less. Together exactly the change in what's
   * free: a new expense also shifts what your other ones need from that paycheck.
   */
  fromPayChangeCents: Cents;
  putAsideChangeCents: Cents;
}

/** Everything the expense form shows before you save. */
export interface DraftImpact extends ExpensePreview {
  thatPaycheck: FreeImpact | null;
}

/**
 * @param sharesBefore what comes straight from your paychecks now (paycheckShares).
 * @param sharesAfter the same with the draft in place.
 * @returns null when no coming paycheck pays for it: without a date, or before the current one.
 */
export function freeImpact(
  draft: Expense,
  preview: ExpensePreview,
  sharesBefore: Expense[],
  sharesAfter: Expense[],
  forecast: Omit<FreeBudgetInput, 'plan' | 'fromPaycheck' | 'upTo'>,
): FreeImpact | null {
  if (draft.undated === true) return null;
  const paycheck = fundingMonth(draft, forecast.payday);
  if (paycheck < forecast.currentPaycheck) return null;

  function rowWith(plan: FreeBudgetInput['plan'], fromPaycheck: Expense[]): FreeBudgetRow | undefined {
    return freeBudget({ ...forecast, plan, fromPaycheck, upTo: paycheck }).find((row) => row.paycheck === paycheck);
  }
  const before = rowWith(preview.planBefore, sharesBefore);
  const after = rowWith(preview.planAfter, sharesAfter);
  if (before === undefined || after === undefined) return null;
  return {
    paycheck,
    ...(before.freeCents === undefined || after.freeCents === undefined
      ? {}
      : { free: { beforeCents: before.freeCents, afterCents: after.freeCents } }),
    fromPayChangeCents: after.fromPayCents - before.fromPayCents,
    putAsideChangeCents: after.putAsideCents - before.putAsideCents,
  };
}
