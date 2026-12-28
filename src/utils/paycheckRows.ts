import type { FreeBudgetRow } from '../engine/freeBudget';
import type { MonthPlan } from '../engine/plan';
import { DEFAULT_PAYDAY, paycheckRange } from '../engine/timing';
import type { Cents, Day, Month } from '../engine/types';
import { formatDayShort, formatMonthShort } from './format';

// The phone's list of paychecks: the free-to-spend forecast, plus what each
// amount is for.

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
}

export interface PaycheckRowsInput {
  free: FreeBudgetRow[];
  /** The plan with each paycheck's split in whole euros. */
  plan: MonthPlan[];
  nameOf: (id: string) => string;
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

export function paycheckRows(input: PaycheckRowsInput): PaycheckRow[] {
  const byMonth = new Map(input.plan.map((monthPlan) => [monthPlan.month, monthPlan.byEnvelope]));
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
  }));
}
