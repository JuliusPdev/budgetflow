import type { FreeBudgetRow } from '../engine/freeBudget';
import type { MonthPlan } from '../engine/plan';
import { leftToPay } from '../engine/paySplit';
import type { ExpenseProgress } from '../engine/payments';
import { DEFAULT_PAYDAY, fundingMonth, paycheckRange } from '../engine/timing';
import type { Cents, Day, Expense, Month } from '../engine/types';
import { openExpenses } from './expenseOverview';
import { formatDayShort, formatEuros, formatMonthShort } from './format';

// The phone's list of paychecks: the free-to-spend forecast, what each amount
// is for, and the expenses due while you live on it.

/** One thing a big number is made of. */
export interface PaycheckPart {
  id: string;
  name: string;
  cents: Cents;
}

export interface PaycheckRow extends FreeBudgetRow {
  /** Its days, or the month's name without a payday. */
  label: string;
  isCurrent: boolean;
  /** What the money put aside is for; adds up to it. */
  putAsideFor: PaycheckPart[];
  /** Shares of what's left after fixed costs, from 0 to 1. Missing while your pay is unknown. */
  bar?: { putAside: number; fromPay: number };
  /** Still open and due while you live on it, soonest first. */
  due: DueInPaycheck[];
}

export interface DueInPaycheck {
  expense: Expense;
  /** Which money pays for it: "From your pot". */
  paidWith: string;
}

export interface PaycheckRowsInput {
  free: FreeBudgetRow[];
  /** The plan with each paycheck's split in whole euros. */
  plan: MonthPlan[];
  nameOf: (id: string) => string;
  /** Your expenses, as you entered them. */
  expenses: Expense[];
  progress: Record<string, ExpenseProgress>;
  payday: number;
  /** The day the current paycheck really arrived, once logged. */
  currentStart?: Day;
  /** Set while the next paycheck is late: the day it was expected. */
  lateSince?: Day;
}

function labelOf(paycheck: Month, index: number, { payday, currentStart, lateSince }: PaycheckRowsInput): string {
  if (payday === DEFAULT_PAYDAY) return formatMonthShort(paycheck);
  const { from, to } = paycheckRange(paycheck, payday);
  // Late: you live on the current one until the next really arrives.
  if (index === 0) return `${formatDayShort(currentStart ?? from)} – ${lateSince === undefined ? formatDayShort(to) : 'today'}`;
  if (index === 1 && lateSince !== undefined) return `Expected ${formatDayShort(lateSince)}`;
  return `${formatDayShort(from)} – ${formatDayShort(to)}`;
}

function barOf({ incomeCents, fixedCents, putAsideCents, fromPayCents }: FreeBudgetRow): PaycheckRow['bar'] {
  if (incomeCents === undefined) return undefined;
  // Over the limit, the two parts fill the whole bar between them.
  const wholeCents = Math.max(incomeCents - fixedCents, putAsideCents + fromPayCents);
  if (wholeCents <= 0) return { putAside: 0, fromPay: 0 };
  return { putAside: putAsideCents / wholeCents, fromPay: fromPayCents / wholeCents };
}

/** The last paycheck that still has an open expense due, so the list can reach it. */
export function lastDuePaycheck(expenses: Expense[], payday: number, currentPaycheck: Month): Month {
  return openExpenses(expenses)
    .filter((expense) => expense.undated !== true)
    .map((expense) => fundingMonth(expense, payday))
    .reduce((latest, paycheck) => (paycheck > latest ? paycheck : latest), currentPaycheck);
}

/**
 * Which money pays for an expense. Said on every line, because an €800 trip under
 * a paycheck with €135 free looks wrong until you know it comes from your pot.
 */
export function paidWith(expense: Expense, progress: ExpenseProgress | undefined, payName = 'this paycheck'): string {
  const paidCents = progress?.paidCents ?? 0;
  const spentCents = progress?.fromSpendingCents ?? 0;
  const { savedCents, fromPayCents } = leftToPay(expense, paidCents - spentCents, spentCents);
  if (savedCents + fromPayCents === 0) return 'Paid in full';
  if (paidCents === 0 && fromPayCents === 0) return 'From your pot';
  if (paidCents === 0 && savedCents === 0) return `Straight from ${payName}`;
  return [
    ...(paidCents > 0 ? [`${formatEuros(paidCents)} paid`] : []),
    ...(savedCents > 0 ? [`${formatEuros(savedCents)} from your pot`] : []),
    ...(fromPayCents > 0 ? [`${formatEuros(fromPayCents)} from ${payName}`] : []),
  ].join(' · ');
}

function dueByPaycheck({ expenses, progress, payday }: PaycheckRowsInput, currentPaycheck: Month): Map<Month, DueInPaycheck[]> {
  const due = new Map<Month, DueInPaycheck[]>();
  for (const expense of openExpenses(expenses)) {
    if (expense.undated === true) continue;
    const paycheck = fundingMonth(expense, payday);
    // Not paid yet though its paycheck is over: it's waiting for you now. The
    // forecast no longer counts it, so it can't say "this paycheck".
    const isPast = paycheck < currentPaycheck;
    const key = isPast ? currentPaycheck : paycheck;
    due.set(key, [...(due.get(key) ?? []), { expense, paidWith: paidWith(expense, progress[expense.id], isPast ? 'your pay' : undefined) }]);
  }
  return due;
}

export function paycheckRows(input: PaycheckRowsInput): PaycheckRow[] {
  const byMonth = new Map(input.plan.map((monthPlan) => [monthPlan.month, monthPlan.byEnvelope]));
  if (input.free.length === 0) return [];
  const due = dueByPaycheck(input, input.free[0].paycheck);
  return input.free.map((row, index) => ({
    ...row,
    label: labelOf(row.paycheck, index, input),
    // The forecast always starts with the paycheck you're living on.
    isCurrent: index === 0,
    putAsideFor: Object.entries(byMonth.get(row.paycheck) ?? {})
      .filter(([, cents]) => cents > 0)
      .map(([id, cents]) => ({ id, name: input.nameOf(id), cents }))
      .sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name)),
    bar: barOf(row),
    due: due.get(row.paycheck) ?? [],
  }));
}
