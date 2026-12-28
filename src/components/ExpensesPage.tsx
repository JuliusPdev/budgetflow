import { useEffect, useRef, useState } from 'react';
import type { ExpensePreview } from '../engine/expensePreview';
import type { ExpenseProgress } from '../engine/payments';
import type { Cents, Day, Expense, ExpenseFields, Month } from '../engine/types';
import { loadExpensesView, saveExpensesView, type ExpensesView } from '../storage/preferences';
import { expenseCalendar, expenseLine, expensesOverview, expenseTable, finishedExpenses, openExpenses, shortDue } from '../utils/expenseOverview';
import { formatEuros } from '../utils/format';
import { ExpenseForm } from './ExpenseForm';
import { DoneRow } from './ExpenseList';
import { ExpensesCalendar } from './ExpensesCalendar';

interface ExpensesPageProps {
  expenses: Expense[];
  progress: Record<string, ExpenseProgress>;
  today: Day;
  payday: number;
  onBack: () => void;
  onAdd: () => void;
  onPay: (id: string) => void;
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

/** Table columns are narrow, so no cents there; opening a row or editing shows exact amounts. */
function inWholeEuros(cents: Cents): string {
  return formatEuros(Math.round(cents / 100) * 100);
}

/** Whether opening the row has something to add: payments, where the money comes from, or exact cents. */
function tellsMore(expense: Expense, progress: ExpenseProgress | undefined): boolean {
  return expense.fromPaycheck === true || (progress?.paidCents ?? 0) > 0 || expense.targetCents % 100 !== 0;
}

/** The phone's own page for your expenses: when, what, how much, and what's still missing. */
export function ExpensesPage({
  expenses,
  progress,
  today,
  payday,
  onBack,
  onAdd,
  onPay,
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
  // The row whose Pay and Edit are showing. One at a time keeps the table calm.
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [view, setView] = useState<ExpensesView>(loadExpensesView);
  // The row to bring into sight after tapping its month in the calendar.
  const jumpTo = useRef<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const { count, totalCents, coveredCents } = expensesOverview(expenses, progress);
  const finished = finishedExpenses(expenses);

  // A new page: screen readers continue from its title, not from the tapped box.
  useEffect(() => title.current?.focus({ preventScroll: true }), []);

  useEffect(() => {
    if (view !== 'list' || jumpTo.current === null) return;
    const row = document.getElementById(`expense-row-${jumpTo.current}`);
    jumpTo.current = null;
    row?.scrollIntoView({ block: 'center' });
    row?.focus({ preventScroll: true });
  }, [view]);

  function changeView(next: ExpensesView): void {
    setView(next);
    saveExpensesView(next);
    onEditingChange(null);
  }

  function openMonth(month: Month): void {
    const inMonth = openExpenses(expenses).filter((expense) => expense.dueMonth === month);
    if (inMonth.length === 0) return;
    jumpTo.current = inMonth[0].id;
    // Only one it can be: show its Pay and Edit right away.
    setOpenRow(inMonth.length === 1 ? inMonth[0].id : null);
    changeView('list');
  }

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
        <div className="layout-toggle expenses-view-toggle" role="group" aria-label="Show your expenses as">
          {(['list', 'calendar'] as const).map((option) => (
            <button key={option} type="button" aria-pressed={view === option} onClick={() => changeView(option)}>
              {option === 'list' ? 'List' : 'Calendar'}
            </button>
          ))}
        </div>
      )}

      {count > 0 && view === 'calendar' && <ExpensesCalendar years={expenseCalendar(expenses, today)} onOpenMonth={openMonth} />}

      {count > 0 && view === 'list' && (
        <div className="expense-table">
          {/* The columns' names, for the eye; every row says its own amounts to screen readers. */}
          <p className="expense-table-row expense-table-head" aria-hidden="true">
            <span className="expense-table-when">When</span>
            <span>Expense</span>
            <span>Amount</span>
            <span>To go</span>
          </p>
          <ul>
            {expenseTable(expenses, progress, today).map(({ expense, newYear, newMonth, day, isOverdue, toGoCents }) => (
              <li key={expense.id} className={newMonth === undefined ? undefined : 'expense-table-month'}>
                {newYear !== undefined && <p className="expense-table-year">{newYear}</p>}
                {editing === expense.id ? (
                  <div className="expense-table-form">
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
                    <button type="button" className="button-text button-text--danger expense-table-delete" onClick={() => handleDelete(expense)}>
                      Delete this expense
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      id={`expense-row-${expense.id}`}
                      className="expense-table-row expense-table-button"
                      aria-expanded={openRow === expense.id}
                      onClick={() => setOpenRow(openRow === expense.id ? null : expense.id)}
                    >
                      <span aria-hidden="true">{newMonth}</span>
                      <span aria-hidden="true">{day}</span>
                      <span className="expense-table-name">
                        {expense.name}
                        <span className="sr-only">, {shortDue(expense, today)}, </span>
                        {isOverdue && <span className="expense-table-overdue">overdue</span>}
                      </span>
                      <span>{inWholeEuros(expense.targetCents)}</span>
                      <span className="expense-table-to-go">
                        {toGoCents === undefined ? <span aria-hidden="true">–</span> : inWholeEuros(toGoCents)}
                        {toGoCents !== undefined && <span className="sr-only"> to go</span>}
                      </span>
                    </button>
                    {openRow === expense.id && (
                      <div className="expense-table-open">
                        {tellsMore(expense, progress[expense.id]) && (
                          <p>
                            {formatEuros(expense.targetCents)} · {expenseLine(expense, progress[expense.id], today)}
                          </p>
                        )}
                        <div className="expense-table-actions">
                          <button type="button" className="button-text" onClick={() => onPay(expense.id)} aria-label={`Pay for ${expense.name}`}>
                            Pay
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
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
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
