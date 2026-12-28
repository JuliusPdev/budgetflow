import type { Cents, Expense, FixedCost } from './types';

// How much of a year's money your expenses already take. A year is a calendar
// year, and it doesn't matter when in the year something is due.

export interface YearBudget {
  /** "2027" */
  year: string;
  /** Everything due that year: what's planned, or what it really cost once finished. */
  usedCents: Cents;
  /** Twelve times your usual pay after fixed costs; missing while your pay is unknown. */
  budgetCents?: Cents;
}

/** One entry per year you still have open expenses in, the earliest first. */
export function yearBudgets(expenses: Expense[], usualPayCents: Cents | undefined, fixedCosts: FixedCost[]): YearBudget[] {
  const yearOf = (expense: Expense) => expense.dueMonth.slice(0, 4);
  const years = [...new Set(expenses.filter((expense) => expense.done === undefined).map(yearOf))].sort();
  const fixedCents = fixedCosts.reduce((sum, cost) => sum + cost.amountCents, 0);
  return years.map((year) => ({
    year,
    usedCents: expenses
      .filter((expense) => yearOf(expense) === year)
      .reduce((sum, expense) => sum + (expense.done?.costCents ?? expense.targetCents), 0),
    // Fixed costs above your pay leave nothing to plan with, not less than nothing.
    ...(usualPayCents === undefined ? {} : { budgetCents: Math.max(0, usualPayCents - fixedCents) * 12 }),
  }));
}
