import { useState } from 'react';
import { isOverdue } from '../engine/overdue';
import { isSavedFor } from '../engine/undated';
import type { DraftImpact } from '../engine/freeImpact';
import { ownerOf } from '../engine/payments';
import type { Cents, Day, Expense, ExpenseFields, Month } from '../engine/types';
import { expenseLine, openExpenses, shortDue } from '../utils/expenseOverview';
import { formatEuros } from '../utils/format';
import { paycheckRows, type DueInPaycheck, type PaycheckPart, type PaycheckRow, type PaycheckRowsInput } from '../utils/paycheckRows';
import { ExpenseActions } from './ExpenseActions';
import { ExpenseEditor } from './ExpenseEditor';

/** Where an undone action is shown when it wasn't in a paycheck: the expenses without a date. */
const NO_DATE = 'no-date';

interface PaycheckListProps extends Omit<PaycheckRowsInput, 'nameOf'> {
  /** The plan's parts, to name what the money is for. */
  parts: Expense[];
  isExample: boolean;
  today: Day;
  /** Pay from inside a paycheck's card; the card is where its Undo appears. */
  onPay: (id: string, card: string) => void;
  onUpdate: (id: string, fields: ExpenseFields) => void;
  onRemove: (id: string) => void;
  onRestore: (expense: Expense, index: number) => void;
  previewFor: (fields: ExpenseFields, replaceId: string) => DraftImpact;
  paycheckLabel: (month: Month) => string;
  /** The payment just made from this list, and the card it was made in. */
  lastAction: { card: string; text: string; onUndo: () => void } | null;
}

/** The phone's What's coming, paycheck by paycheck: what's free, the sum behind it, and what's due while you live on it. */
export function PaycheckList(props: PaycheckListProps) {
  const { parts, isExample, today, onPay, onUpdate, onRemove, onRestore, previewFor, paycheckLabel, lastAction, ...forecast } = props;
  const { expenses, progress, payday } = forecast;
  // The expense whose Pay and Edit are showing, and whether it's being edited. One at a time keeps the list calm.
  const [openId, setOpenId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [lastDeleted, setLastDeleted] = useState<{ expense: Expense; index: number; card: string } | null>(null);

  // The plan names an expense by its own id, also when only paid parts of it are left.
  const nameOf = (id: string) => parts.find((part) => ownerOf(part) === id)?.name ?? id;
  const rows = paycheckRows({ ...forecast, nameOf });
  const undated = openExpenses(expenses).filter((expense) => expense.undated === true);
  const payKnown = rows.some((row) => row.freeCents !== undefined);

  const undo =
    lastDeleted !== null
      ? {
          card: lastDeleted.card,
          text: `Deleted “${lastDeleted.expense.name}”`,
          onUndo: () => {
            onRestore(lastDeleted.expense, lastDeleted.index);
            setLastDeleted(null);
          },
        }
      : lastAction;
  // Deleting or paying the last expense can shorten the list: its Undo then moves above it.
  const undoHasCard = undo !== null && (rows.some((row) => row.paycheck === undo.card) || (undo.card === NO_DATE && undated.length > 0));

  function renderUndo() {
    return (
      undo !== null && (
        <p className="undo-bar" role="status">
          <span>{undo.text}</span>
          <button type="button" className="button-text" onClick={undo.onUndo}>
            Undo
          </button>
        </p>
      )
    );
  }

  function toggle(id: string): void {
    setOpenId(openId === id ? null : id);
    setIsEditing(false);
  }

  function handleDelete(expense: Expense, card: string): void {
    // Remember its position in the saved list, so Undo restores it exactly.
    setLastDeleted({ expense, index: expenses.findIndex((candidate) => candidate.id === expense.id), card });
    onRemove(expense.id);
    setOpenId(null);
    setIsEditing(false);
  }

  function renderExpense({ expense, paidWith }: DueInPaycheck, card: string) {
    const isOpen = openId === expense.id && !isExample;
    if (isOpen && isEditing) {
      return (
        <li key={expense.id}>
          <ExpenseEditor
            expense={expense}
            paidCents={progress[expense.id]?.paidCents ?? 0}
            payday={payday}
            previewFor={previewFor}
            paycheckLabel={paycheckLabel}
            onUpdate={onUpdate}
            onDelete={(deleted) => handleDelete(deleted, card)}
            onClose={() => setIsEditing(false)}
          />
        </li>
      );
    }
    // Opened, the note tells how far the saving is; only money that's saved has progress to tell.
    const line = (
      <>
        <span className="paycheck-due-when">{expense.undated === true ? expense.dueMonth.slice(0, 4) : shortDue(expense, today)}</span>
        <span className="paycheck-due-name">
          {expense.name}
          <span className="paycheck-due-note">
            {isOverdue(expense, today) && <b className="paycheck-due-overdue">Overdue · </b>}
            {isOpen && isSavedFor(expense) ? expenseLine(expense, progress[expense.id], today) : paidWith}
          </span>
        </span>
        <span>{formatEuros(expense.targetCents)}</span>
      </>
    );
    return (
      <li key={expense.id}>
        {isExample ? (
          <p className="paycheck-due-row">{line}</p>
        ) : (
          <button type="button" className="paycheck-due-row paycheck-due-button" aria-expanded={isOpen} onClick={() => toggle(expense.id)}>
            {line}
          </button>
        )}
        {isOpen && (
          <div className="paycheck-due-open">
            <div className="expense-table-actions">
              <ExpenseActions
                expense={expense}
                onPay={(id) => {
                  setLastDeleted(null);
                  onPay(id, card);
                }}
                onEdit={() => {
                  setLastDeleted(null);
                  setIsEditing(true);
                }}
              />
            </div>
          </div>
        )}
      </li>
    );
  }

  return (
    <div className="paychecks">
      {!payKnown && !isExample && <p className="field-hint">Enter your usual pay in Settings to see what's free to spend.</p>}
      {undo !== null && !undoHasCard && renderUndo()}
      {rows.map((row) => (
        <section key={row.paycheck} className="paychecks-card" aria-label={`Paycheck ${row.label}`}>
          <PaycheckSum row={row} />
          {row.due.length === 0 ? (
            <p className="paycheck-due-none">Nothing due</p>
          ) : (
            <ul className="paycheck-due">{row.due.map((due) => renderExpense(due, row.paycheck))}</ul>
          )}
          {undo?.card === row.paycheck && renderUndo()}
        </section>
      ))}
      {undated.length > 0 && (
        <>
          <h3 className="paychecks-heading">No date yet</h3>
          <div className="paychecks-card">
            <ul className="paycheck-due">
              {undated.map((expense) => renderExpense({ expense, paidWith: 'Nothing is saved for it yet' }, NO_DATE))}
            </ul>
            {undo?.card === NO_DATE && renderUndo()}
          </div>
        </>
      )}
      {payKnown && (
        <p className="paychecks-legend" aria-hidden="true">
          <span className="is-aside">Put aside</span>
          <span className="is-paid">Paid straight from it</span>
          <span>Free</span>
        </p>
      )}
    </div>
  );
}

function percent(share: number): string {
  return `${share * 100}%`;
}

/** A paycheck and what it leaves free; opened, the sum behind that number. */
function PaycheckSum({ row }: { row: PaycheckRow }) {
  const { label, isCurrent, bar, freeCents, incomeCents, incomeIsReal, fixedCents, putAsideCents, putAsideFor, fromPay, fromPayCents, loadCents } = row;
  const isOver = freeCents !== undefined && freeCents < 0;
  const word = freeCents === undefined ? 'to cover' : isOver ? 'over' : 'free';
  return (
    <details>
      <summary>
        <span className="paycheck-top">
          <span>
            {label}
            {isCurrent && <b className="lanes-now"> Now</b>}
          </span>
          <span>
            <span className={isOver ? 'paycheck-free is-over figures' : 'paycheck-free figures'}>{signed(freeCents ?? loadCents)}</span>{' '}
            <span className="paycheck-word">{word}</span>
          </span>
        </span>
        {bar !== undefined && (
          <span className="paycheck-bar" aria-hidden="true">
            <span className="is-aside" style={{ width: percent(bar.putAside) }} />
            <span className="is-paid" style={{ width: percent(bar.fromPay) }} />
          </span>
        )}
      </summary>
      <div className="paycheck-sum">
        {incomeCents !== undefined && <Line name={incomeIsReal ? 'Your pay' : 'Your usual pay'} cents={incomeCents} />}
        {fixedCents > 0 && <Line name="Fixed costs" cents={-fixedCents} />}
        <Line name="Put aside" cents={-putAsideCents} parts={putAsideFor} />
        {fromPayCents > 0 && <Line name="Paid straight from it" cents={-fromPayCents} parts={fromPay} />}
        <p className={isOver ? 'paycheck-line paycheck-result is-over' : 'paycheck-line paycheck-result'}>
          <span>{freeCents === undefined ? 'To cover' : isOver ? 'Over' : 'Free to spend'}</span>
          <span className="figures">{freeCents === undefined ? formatEuros(loadCents) : signed(freeCents)}</span>
        </p>
      </div>
    </details>
  );
}

function signed(cents: Cents): string {
  return cents < 0 ? `−${formatEuros(-cents)}` : formatEuros(cents);
}

/** A big number, and under it what it's made of: smaller and set in, so only the big ones line up to add. */
function Line({ name, cents, parts = [] }: { name: string; cents: Cents; parts?: PaycheckPart[] }) {
  return (
    <>
      <p className="paycheck-line">
        <span>{name}</span>
        <span className="figures">{signed(cents)}</span>
      </p>
      {parts.length > 0 && (
        <ul className="paycheck-parts">
          {parts.map((part) => (
            <li key={part.id}>
              <span>{part.name}</span>
              <span className="figures">{formatEuros(part.cents)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
