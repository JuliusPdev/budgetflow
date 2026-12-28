import type { Cents, ExpenseFields } from '../engine/types';
import { undatedMonth } from '../engine/undated';

// The expense form's logic, kept free of React so it can be tested on its own:
// turning typed text into cents, and checking a draft before it is saved.

/** Saved for over the coming paychecks, or paid straight from the paycheck it falls in. */
export type SplitBox = 'ahead' | 'fromPaycheck';

/** What the form holds while you type: plain text, exactly as entered. */
export interface Draft {
  name: string;
  amount: string;
  /** How precise the due timing is: just a month, an exact day, or only a year for now. */
  dueMode: 'month' | 'date' | 'year';
  dueMonth: string;
  dueDate: string;
  dueYear: string;
  /**
   * How it's split between saving ahead and the paycheck it falls in: which of
   * the two boxes you filled in, and with what. The other one is the rest, worked
   * out, so the two always add up to the full amount.
   */
  splitBox: SplitBox;
  splitAmount: string;
}

export type DraftField = keyof Draft;
export type DraftErrors = Partial<Record<DraftField, string>>;

/** Fields in screen order, so the first problem can receive focus. */
export const DRAFT_FIELD_ORDER: DraftField[] = ['name', 'amount', 'dueMonth', 'dueDate', 'dueYear', 'splitAmount'];

const AMOUNT_PATTERN = /^\d+([.,]\d{1,2})?$/;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/**
 * "899,50" or "899.50" or "€ 900" → cents. Uses whole-number math only, so no
 * decimal rounding errors. Returns null for anything ambiguous like "1,200.50".
 */
export function parseEurosToCents(text: string): Cents | null {
  const cleaned = text.replace(/[€\s]/g, '');
  if (!AMOUNT_PATTERN.test(cleaned)) return null;
  const [euros, cents = ''] = cleaned.split(/[.,]/);
  return Number(euros) * 100 + Number(cents.padEnd(2, '0'));
}

/** 89950 → "899.50", 90000 → "900" — how an amount appears when editing. */
export function centsToInputText(cents: Cents): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/** A fresh draft, or one filled in from an existing expense. `defaultYear` is offered for "No date yet". */
export function draftFrom(existing: ExpenseFields | undefined, defaultYear = ''): Draft {
  if (existing === undefined) {
    return {
      name: '',
      amount: '',
      dueMode: 'month',
      dueMonth: '',
      dueDate: '',
      dueYear: defaultYear,
      splitBox: 'fromPaycheck',
      splitAmount: '',
    };
  }
  return {
    name: existing.name,
    amount: centsToInputText(existing.targetCents),
    dueMode: existing.undated === true ? 'year' : existing.dueDate === undefined ? 'month' : 'date',
    // An undated one's month is only a stand-in: pick a real one yourself.
    dueMonth: existing.undated === true ? '' : existing.dueMonth,
    dueDate: existing.dueDate ?? '',
    dueYear: existing.dueMonth.slice(0, 4),
    // Kept as "nothing saved ahead" or "this much from the paycheck", so a new price changes the other box.
    splitBox: existing.fromPaycheck === true ? 'ahead' : 'fromPaycheck',
    splitAmount: existing.fromPaycheck === true || existing.fromPayCents === undefined ? '' : centsToInputText(existing.fromPayCents),
  };
}

/** What's in the box you filled in. Empty means nothing comes from there; null means it can't be read. */
function typedSplitCents(draft: Draft): Cents | null {
  return draft.splitAmount.trim() === '' ? 0 : parseEurosToCents(draft.splitAmount);
}

/** How much comes straight from the paycheck, or null while the boxes don't add up. */
export function draftFromPayCents(draft: Draft): Cents | null {
  const targetCents = parseEurosToCents(draft.amount);
  const typedCents = typedSplitCents(draft);
  if (targetCents === null || typedCents === null || typedCents > targetCents) return null;
  return draft.splitBox === 'fromPaycheck' ? typedCents : targetCents - typedCents;
}

/** The text in one of the two boxes: what you typed, or the rest. */
export function splitBoxText(draft: Draft, box: SplitBox): string {
  if (draft.splitBox === box) return draft.splitAmount;
  const targetCents = parseEurosToCents(draft.amount);
  const typedCents = typedSplitCents(draft);
  if (targetCents === null || typedCents === null || typedCents > targetCents) return '';
  return centsToInputText(targetCents - typedCents);
}

export type DraftResult = { ok: true; fields: ExpenseFields } | { ok: false; errors: DraftErrors };

/** Checks a draft. Either clean fields ready to save, or a message per problem field. */
export function validateDraft(draft: Draft): DraftResult {
  const errors: DraftErrors = {};

  const name = draft.name.trim();
  if (name === '') errors.name = 'Give this expense a name';

  const targetCents = parseEurosToCents(draft.amount);
  if (targetCents === null || targetCents === 0) {
    errors.amount = 'Enter an amount like 900 or 899.50';
  }

  if (draft.dueMode === 'month' && !MONTH_PATTERN.test(draft.dueMonth)) {
    errors.dueMonth = "Pick the month it's due, like 2027-01";
  }
  if (draft.dueMode === 'date' && !DAY_PATTERN.test(draft.dueDate)) {
    errors.dueDate = 'Pick the day it\'s due, like 2027-01-28';
  }

  if (draft.dueMode === 'year' && !/^\d{4}$/.test(draft.dueYear)) {
    errors.dueYear = 'Pick the year';
  }

  // Without a date there's no paycheck to take a part from.
  const fromPayCents = draft.dueMode === 'year' ? 0 : draftFromPayCents(draft);
  if (fromPayCents === null && errors.amount === undefined) {
    errors.splitAmount =
      typedSplitCents(draft) === null ? 'Enter an amount like 200 or 199.50' : "That's more than the whole expense costs";
  }

  if (Object.keys(errors).length > 0 || targetCents === null || fromPayCents === null) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    fields: {
      name,
      targetCents,
      // An exact date decides the month; "Month" mode clears any earlier date.
      dueMonth: draft.dueMode === 'date' ? draft.dueDate.slice(0, 7) : draft.dueMode === 'year' ? undatedMonth(draft.dueYear) : draft.dueMonth,
      dueDate: draft.dueMode === 'date' ? draft.dueDate : undefined,
      // All always named, even when off: an edit is laid over the saved expense,
      // so a mark that's merely left out would stay on.
      fromPaycheck: fromPayCents === targetCents ? true : undefined,
      fromPayCents: fromPayCents > 0 && fromPayCents < targetCents ? fromPayCents : undefined,
      undated: draft.dueMode === 'year' ? true : undefined,
    },
  };
}
