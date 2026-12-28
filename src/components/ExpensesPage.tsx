import { useEffect, useRef, useState } from 'react';
import type { ExpensePreview } from '../engine/expensePreview';
import type { ExpenseProgress } from '../engine/payments';
import type { Day, Expense, ExpenseFields, Month } from '../engine/types';
import { expenseLine, expensesOverview, finishedExpenses, openExpenses } from '../utils/expenseOverview';
import { formatEuros } from '../utils/format';
import { ExpenseForm } from './ExpenseForm';
import { DoneRow } from './ExpenseList';

interface ExpensesPageProps {
  expenses: Expense[];
  progress: Record<string, ExpenseProgress>;
  today: Day;
  payday: number;
  onBack: () => void;
  onAdd: () => void;
  onPay: (id: string) => void;
  onDone: (id: string) => void;
  onReopen: (id: string) => void;
  onUpdate: (id: string, fields: ExpenseFields) => void;
  onRemove: (id: string) => void;
  onRestore: (expense: Expense, index: number) => void;
  /** The payment or Done just made, with a way to undo it. */
  lastAction: { text: string; onUndo: () => void } | null;
  /** The expense being edited, if any. */
  editing: string | null;
  onEditingChange: (id: string | null) => void;
  previewFor: (fields: ExpenseFields, replaceId: string) => ExpensePreview;
  paycheckLabel: (month: Month) => string;
}

/** The phone's own page for your expenses: name, amount, when, and what's still missing. */
export function ExpensesPage({
  expenses,
  progress,
  today,
  payday,
  onBack,
  onAdd,
  onPay,
  onDone,
  onReopen,
  onUpdate,
  onRemove,
  onRestore,
  lastAction,
  editing,
  onEditingChange,
  previewFor,
  paycheckLabel,
}: ExpensesPageProps) {
  const [lastDeleted, setLastDeleted] = useState<{ expense: Expense; index: number } | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const { count, totalCents, coveredCents } = expensesOverview(expenses, progress);
  const finished = finishedExpenses(expenses);

  // A new page: screen readers continue from its title, not from the tapped box.
  useEffect(() => title.current?.focus({ preventScroll: true }), []);

  function handleDelete(expense: Expense): void {
    // Remember its position in the saved list, so Undo restores it exactly.
    setLastDeleted({ expense, index: expenses.findIndex((candidate) => candidate.id === expense.id) });
    onRemove(expense.id);
    onEditingChange(null);
  }

  return (
    <section className="expenses-page" aria-labelledby="expenses-page-title">
      <button type="button" className="button-text page-back" onClick={onBack}>
        <span aria-hidden="true">‹ </span>Back
      </button>
      <div className="expenses-page-head">
        <div>
          <h1 id="expenses-page-title" ref={title} tabIndex={-1} className="expenses-page-title">
            Your expenses
          </h1>
          <p className="expenses-page-sum">
            {count === 0 ? 'Nothing planned right now' : `${formatEuros(totalCents)} in total · ${formatEuros(coveredCents)} covered`}
          </p>
        </div>
        <button type="button" className="button-primary" onClick={onAdd} aria-label="Add an expense">
          Add
        </button>
      </div>

      <div aria-live="polite">
        {lastAction !== null && (
          <p className="undo-bar">
            <span>{lastAction.text}</span>
            <button type="button" className="button-text" onClick={lastAction.onUndo}>
              Undo
            </button>
          </p>
        )}
        {lastDeleted !== null && (
          <p className="undo-bar">
            <span>Deleted “{lastDeleted.expense.name}”</span>
            <button
              type="button"
              className="button-text"
              onClick={() => {
                onRestore(lastDeleted.expense, lastDeleted.index);
                setLastDeleted(null);
              }}
            >
              Undo
            </button>
          </p>
        )}
      </div>

      {count > 0 && (
        <ul className="expense-cards">
          {openExpenses(expenses).map((expense) =>
            editing === expense.id ? (
              <li key={expense.id} className="expense-card expense-card--editing">
                <ExpenseForm
                  initial={expense}
                  paidCents={progress[expense.id]?.paidCents ?? 0}
                  payday={payday}
                  submitLabel="Save changes"
                  previewFor={(fields) => previewFor(fields, expense.id)}
                  paycheckLabel={paycheckLabel}
                  onSave={(fields) => {
                    onUpdate(expense.id, fields);
                    onEditingChange(null);
                  }}
                  onCancel={() => onEditingChange(null)}
                />
                <button type="button" className="button-text button-text--danger expense-card-delete" onClick={() => handleDelete(expense)}>
                  Delete this expense
                </button>
              </li>
            ) : (
              <li key={expense.id} className="expense-card">
                <p className="expense-card-top">
                  <span>{expense.name}</span>
                  <span>{formatEuros(expense.targetCents)}</span>
                </p>
                <div className="expense-card-bottom">
                  <p className="expense-card-line">{expenseLine(expense, progress[expense.id], today)}</p>
                  <div className="expense-card-actions">
                    {expense.fromPaycheck !== true && (progress[expense.id]?.paidCents ?? 0) < expense.targetCents && (
                      <button type="button" className="button-text" onClick={() => onPay(expense.id)} aria-label={`Pay towards ${expense.name}`}>
                        Pay
                      </button>
                    )}
                    <button type="button" className="button-text" onClick={() => onDone(expense.id)} aria-label={`Mark ${expense.name} as done`}>
                      Done
                    </button>
                    <button
                      type="button"
                      className="button-text"
                      onClick={() => {
                        setLastDeleted(null);
                        onEditingChange(expense.id);
                      }}
                      aria-label={`Edit ${expense.name}`}
                    >
                      Edit
                    </button>
                  </div>
                </div>
              </li>
            ),
          )}
        </ul>
      )}

      {finished.length > 0 && (
        <details className="expenses-finished">
          <summary>Finished · {finished.length}</summary>
          <ul>
            {finished.map((expense) => (
              <DoneRow
                key={expense.id}
                envelope={expense}
                done={expense.done!}
                paidCents={progress[expense.id]?.paidCents ?? 0}
                spentCents={progress[expense.id]?.fromSpendingCents ?? 0}
                withBar={false}
                onReopen={() => onReopen(expense.id)}
                onDelete={() => handleDelete(expense)}
              />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
