import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { PaymentPreview } from '../engine/paymentPreview';
import { splitPayment, type ExtraFrom, type PaymentSplit } from '../engine/payments';
import { groupChanges } from '../engine/takeOut';
import type { Cents, Day, Expense, Month } from '../engine/types';
import { centsToInputText, parseEurosToCents } from '../utils/expenseDraft';
import { formatEuros } from '../utils/format';
import { whoseMoney } from '../utils/whoseMoney';
import { ExtraQuestion } from './ExtraQuestion';

/** A payment as you confirm it: how it splits, and the expense's new planned amount if it went up. */
export interface PayDetails {
  split: PaymentSplit;
  date: Day;
  /** Set when paying more than planned out of the pot raises the expense to this. */
  targetAfterCents?: Cents;
}

/** The last payment as you confirm it: what the expense cost in the end. */
export interface FinishDetails {
  costCents: Cents;
  date: Day;
  extraFrom: ExtraFrom;
}

interface PayDialogProps {
  expense: Expense;
  /** Paid towards it so far: from the pot and from spending money. */
  paidCents: Cents;
  /** What's in the pot right now: it can't pay more than that. */
  potCents: Cents;
  /** The part of what's left that's planned to come straight from your paycheck. */
  fromPayLeftCents: Cents;
  today: Day;
  /** Opened from "is it over?": then it starts as finished. */
  startFinished: boolean;
  /** What paying like this would change, the same plan as the main screen. */
  previewPay: (details: PayDetails) => PaymentPreview;
  /** The same when this payment also finishes the expense. */
  previewFinish: (details: FinishDetails) => PaymentPreview;
  /** How a paycheck is named, e.g. "21 Dec". */
  paycheckLabel: (month: Month) => string;
  /** "paycheck" with a payday set, "month" without. */
  unit: 'paycheck' | 'month';
  onPay: (details: PayDetails, note: string | undefined) => void;
  onFinish: (details: FinishDetails, note: string | undefined) => void;
  onClose: () => void;
}

function range(from: string, to: string): string {
  return from === to ? from : `${from} – ${to}`;
}

/**
 * Paying for an expense: a part, all of it, or the last bit that finishes it.
 * One amount (what you paid now) and one tick: was that everything? Nothing
 * is saved until you confirm; what it changes is shown while you type.
 */
export function PayDialog({
  expense,
  paidCents,
  potCents,
  fromPayLeftCents,
  today,
  startFinished,
  previewPay,
  previewFinish,
  paycheckLabel,
  unit,
  onPay,
  onFinish,
  onClose,
}: PayDialogProps) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { name, targetCents } = expense;
  // Paid straight from a paycheck: never in the pot, and always one payment.
  const fromPaycheck = expense.fromPaycheck === true;
  const leftCents = Math.max(0, targetCents - paidCents);
  // Already paid in full: all that's left to say is that it's over.
  const [amountText, setAmountText] = useState(leftCents === 0 ? '0' : '');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [extraFrom, setExtraFrom] = useState<ExtraFrom | null>(null);
  // Your own tick; until you touch it, the box follows the amount.
  const [finishedChoice, setFinishedChoice] = useState<boolean | null>(startFinished ? true : null);
  const [errors, setErrors] = useState<{ amount?: string; date?: string; extra?: string }>({});

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null || dialog.open) return;
    dialog.showModal();
    // showModal focuses the first button (Close); start in the amount instead.
    dialog.querySelector('input')?.focus();
  }, []);

  const amountCents = amountText.trim() === '' ? null : parseEurosToCents(amountText);
  const isFinished = fromPaycheck || (finishedChoice ?? (amountCents !== null && paidCents + amountCents >= targetCents));
  // Nothing more to pay only makes sense when it's over: cancelled, or paid before.
  const isAmountValid = amountCents !== null && (amountCents > 0 || isFinished);
  const isValidDay = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today;
  const extraCents = amountCents === null ? 0 : Math.max(0, amountCents - leftCents);
  // Where an extra came from only matters for money in the pot.
  const asksExtra = extraCents > 0 && !fromPaycheck;
  const choice: ExtraFrom = fromPaycheck ? 'spending' : (extraFrom ?? 'pot');
  const isReady = isAmountValid && isValidDay && (!asksExtra || extraFrom !== null);

  const split = isAmountValid ? splitPayment(amountCents, leftCents, potCents, choice, fromPayLeftCents) : null;
  const payDetails: PayDetails | null =
    split === null
      ? null
      : {
          split,
          date,
          // Paid from the pot, the extra is part of the plan now.
          ...(split.extraCents > 0 && choice === 'pot' ? { targetAfterCents: targetCents + split.extraCents } : {}),
        };
  const finishDetails: FinishDetails | null = isAmountValid ? { costCents: paidCents + amountCents, date, extraFrom: choice } : null;
  // Recalculated on every keystroke, only for an answer that could be saved.
  const preview =
    !isReady || payDetails === null || finishDetails === null ? null : isFinished ? previewFinish(finishDetails) : previewPay(payDetails);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const found: typeof errors = {};
    if (!isAmountValid) {
      found.amount = isFinished
        ? 'Enter what you paid, like 300 or 299.50. Enter 0 if there was nothing more to pay.'
        : amountCents === 0
          ? 'Enter more than 0, or tick that it\'s finished.'
          : 'Enter an amount like 300 or 299.50';
    }
    if (!isValidDay) found.date = 'Pick the day you paid: today or earlier';
    if (asksExtra && extraFrom === null) found.extra = 'Choose where the extra came from.';
    setErrors(found);
    const firstProblem = found.amount !== undefined ? 'amount' : found.date !== undefined ? 'date' : found.extra !== undefined ? 'extra-pot' : null;
    if (firstProblem !== null || payDetails === null || finishDetails === null) {
      if (firstProblem !== null) document.getElementById(`${id}-${firstProblem}`)?.focus();
      return;
    }
    const savedNote = note.trim() === '' ? undefined : note.trim();
    if (isFinished) onFinish(finishDetails, savedNote);
    else onPay(payDetails, savedNote);
    onClose();
  }

  /** The closing sentences of "What it changes": whose money it was, and what happens to the plan. */
  function summary(shown: PaymentPreview, paid: PaymentSplit, finish: FinishDetails): string {
    if (fromPaycheck) return "It came out of that paycheck's pay: your pot and your plan stay as they are.";
    const parts: string[] = [];
    if (paid.fromPayCents > 0) {
      const fromPay = formatEuros(paid.fromPayCents);
      parts.push(
        paid.fromPotCents > 0
          ? `${formatEuros(paid.fromPotCents)} comes from your pot and ${fromPay} from your pay.`
          : `${fromPay} comes from your pay, nothing from the pot.`,
      );
      if (shown.borrowedCents > 0) parts.push(whoseMoney(shown, name));
    } else parts.push(paid.fromPotCents > 0 ? whoseMoney(shown, name) : 'Nothing comes out of the pot.');
    // Said in the note above already when the pot was short.
    const unplannedCents = paid.fromSpendingCents - paid.fromPayCents;
    if (unplannedCents > 0 && paid.shortCents === 0) parts.push(`${formatEuros(unplannedCents)} counts as paid from your spending money.`);
    if (!isFinished) {
      if (paid.extraCents > 0 && choice === 'pot') parts.push(`${name} is now planned at ${formatEuros(targetCents + paid.extraCents)}.`);
      parts.push(shown.leftAfterCents === 0 ? `${name} is then fully paid.` : `Still to pay afterwards: ${formatEuros(shown.leftAfterCents)}.`);
      return parts.join(' ');
    }
    const { costCents } = finish;
    if (costCents === 0) {
      parts.push(`Nothing was spent: everything put aside for ${name} is free for your other expenses.`);
    } else if (costCents < targetCents) {
      const lessCents = formatEuros(targetCents - costCents);
      // The saved money goes first, so a lower price first spares your pay.
      if (fromPayLeftCents > 0) parts.push(`It cost ${lessCents} less than planned, so less comes from your pay.`);
      else parts.push(`It cost ${lessCents} less than planned, so your plan no longer asks for that ${lessCents}.`);
    } else if (paid.extraCents > 0 && choice === 'pot') {
      parts.push('The extra comes from the pot too, and your plan puts it back.');
    }
    return parts.join(' ');
  }

  const amountLabel = amountCents === null ? '' : ` ${formatEuros(amountCents)}`;

  return (
    <dialog
      ref={dialogRef}
      className="expense-dialog"
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        // Esc: we close it ourselves, so React's state and the dialog agree.
        event.preventDefault();
        onClose();
      }}
    >
      <div className="expense-dialog-head">
        <h2 id={`${id}-title`} className="expense-dialog-title">
          Pay for {name}
        </h2>
        <button type="button" className="button-text" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="field-hint">
        {formatEuros(targetCents)} planned · {paidCents === 0 ? 'nothing paid yet' : `${formatEuros(paidCents)} paid so far`}.{' '}
        {fromPaycheck ? 'Paid from your paycheck, not the pot.'
          : fromPayLeftCents === 0
            ? 'The money comes out of your pot.'
            : leftCents === fromPayLeftCents
              ? 'The rest comes from your pay.'
              : `Your pot pays the first ${formatEuros(leftCents - fromPayLeftCents)}, your pay the other ${formatEuros(fromPayLeftCents)}.`}
      </p>

      <form className="pay-form" onSubmit={handleSubmit} noValidate>
        <div className="pay-fields">
          <div className="field">
            <label htmlFor={`${id}-amount`}>How much did you pay{paidCents > 0 ? ' now' : ''}? (€)</label>
            <input
              id={`${id}-amount`}
              type="text"
              inputMode="decimal"
              placeholder={centsToInputText(leftCents)}
              value={amountText}
              aria-invalid={errors.amount !== undefined}
              aria-describedby={errors.amount !== undefined ? `${id}-amount-error` : undefined}
              onChange={(event) => {
                setAmountText(event.target.value);
                setErrors((current) => ({ ...current, amount: undefined }));
              }}
            />
            {errors.amount !== undefined ? (
              <p id={`${id}-amount-error`} className="field-error" role="alert">
                {errors.amount}
              </p>
            ) : (
              leftCents > 0 && (
                <button
                  type="button"
                  className="button-text pay-all"
                  onClick={() => {
                    setAmountText(centsToInputText(leftCents));
                    setErrors((current) => ({ ...current, amount: undefined }));
                  }}
                >
                  {paidCents > 0 ? 'The rest' : 'As planned'}: {formatEuros(leftCents)}
                </button>
              )
            )}
            {!fromPaycheck && (
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={isFinished}
                  onChange={(event) => {
                    setFinishedChoice(event.target.checked);
                    setErrors((current) => ({ ...current, amount: undefined }));
                  }}
                />
                That was everything, it's finished
              </label>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${id}-date`}>Paid on</label>
            <input
              id={`${id}-date`}
              type="date"
              max={today}
              value={date}
              aria-invalid={errors.date !== undefined}
              aria-describedby={errors.date !== undefined ? `${id}-date-error` : undefined}
              onChange={(event) => {
                setDate(event.target.value);
                setErrors((current) => ({ ...current, date: undefined }));
              }}
            />
            {errors.date !== undefined && (
              <p id={`${id}-date-error`} className="field-error" role="alert">
                {errors.date}
              </p>
            )}
          </div>

          {asksExtra && split !== null && (
            <ExtraQuestion
              id={`${id}-extra`}
              extraCents={extraCents}
              value={extraFrom}
              onChange={(value) => {
                setExtraFrom(value);
                setErrors((current) => ({ ...current, extra: undefined }));
              }}
              potHint={
                isFinished
                  ? `${fromPayLeftCents > 0 ? 'The extra' : 'It all'} comes out of the pot; your next ${unit}s put the extra back.`
                  : `${name} is then planned at ${formatEuros(targetCents + extraCents)}; your next ${unit}s put the extra back.`
              }
              spendingHint={leftCents === fromPayLeftCents ? 'The pot pays nothing more.' : `The pot pays only the ${formatEuros(leftCents - fromPayLeftCents)} still planned.`}
              error={errors.extra}
            />
          )}
          {!fromPaycheck && split !== null && split.shortCents > 0 && (!asksExtra || extraFrom !== null) && (
            <p className="field--wide pot-short" role="status">
              The pot holds only {formatEuros(Math.max(0, potCents))}, so it pays that. The other {formatEuros(split.shortCents)} came
              from your spending money.
            </p>
          )}

          <div className="field field--wide">
            <label htmlFor={`${id}-note`}>What for (optional)</label>
            <input
              id={`${id}-note`}
              type="text"
              placeholder="e.g. Accommodation"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
        </div>

        <PaymentImpact
          preview={preview}
          expenseName={name}
          paycheckLabel={paycheckLabel}
          unit={unit}
          emptyHint={
            asksExtra && extraFrom === null ? 'Choose where the extra came from to see how your pot and plan would change.' : undefined
          }
          summary={preview === null || split === null || finishDetails === null ? undefined : summary(preview, split, finishDetails)}
        />

        <div className="form-actions">
          <button type="submit" className="button-primary">
            {!isFinished ? `Pay${amountLabel}` : amountCents === 0 ? 'Mark as finished' : `Pay${amountLabel} and finish`}
          </button>
          <button type="button" className="button-secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}

interface PaymentImpactProps {
  preview: PaymentPreview | null;
  expenseName: string;
  paycheckLabel: (month: Month) => string;
  unit: 'paycheck' | 'month';
  /** Shown before there's anything to preview. */
  emptyHint?: string;
  /** The closing sentences; by default, whose money the payment was and what's left to pay. */
  summary?: string;
}

/** The "What it changes" box: the pot, this paycheck, later paychecks, and whose money it was. */
export function PaymentImpact({
  preview,
  expenseName,
  paycheckLabel,
  unit,
  emptyHint = 'Enter the amount you paid to see how your pot and plan would change.',
  summary,
}: PaymentImpactProps) {
  if (preview === null) {
    return (
      <section className="cost-preview expense-impact" aria-live="polite">
        <p className="cost-title">What it changes</p>
        <p className="field-hint">{emptyHint}</p>
      </section>
    );
  }

  const { potBeforeCents, potAfterCents, openBeforeCents, openAfterCents, laterChanges, leftAfterCents } = preview;

  return (
    <section className="cost-preview expense-impact" aria-live="polite">
      <p className="cost-title">What it changes</p>
      <p className="cost-row">
        <span>Your pot</span>
        <span className="figures">
          <span className="cost-before">{formatEuros(potBeforeCents)}</span>
          {' → '}
          <strong>{formatEuros(potAfterCents)}</strong>
        </span>
      </p>
      <p className="cost-row">
        <span>Still to put aside this {unit}</span>
        <span className="figures">
          {openBeforeCents === openAfterCents ? (
            <>{formatEuros(openAfterCents)} · no change</>
          ) : (
            <>
              <span className="cost-before">{formatEuros(openBeforeCents)}</span>
              {' → '}
              <strong>{formatEuros(openAfterCents)}</strong>
            </>
          )}
        </span>
      </p>
      {laterChanges.length > 0 && (
        <>
          <p className="cost-label">Later {unit}s:</p>
          <ul className="cost-list">
            {groupChanges(laterChanges).map((run) => (
              <li key={run.from} className="cost-row">
                <span>{range(paycheckLabel(run.from), paycheckLabel(run.to))}</span>
                <span className="figures">
                  <span className="cost-before">{formatEuros(run.beforeCents)}</span>
                  {' → '}
                  <strong>{formatEuros(run.afterCents)}</strong>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="cost-notes">
        {summary ??
          `${whoseMoney(preview, expenseName)} ${leftAfterCents === 0 ? `${expenseName} is then fully paid.` : `Still to pay afterwards: ${formatEuros(leftAfterCents)}.`}`}
      </p>
    </section>
  );
}
