import type { ExpenseFields, Month } from './types';

// Expenses you plan for a year without knowing when. The plan can't know how
// fast to save for them, so it leaves them out until they get a date.

/** What an undated expense stores as its month: the last of its year. */
export function undatedMonth(year: string): Month {
  return `${year}-12`;
}

/** Whether the plan puts money aside for it: not without a date, and not when a paycheck pays it directly. */
export function isSavedFor(expense: Pick<ExpenseFields, 'fromPaycheck' | 'undated'>): boolean {
  return expense.fromPaycheck !== true && expense.undated !== true;
}
