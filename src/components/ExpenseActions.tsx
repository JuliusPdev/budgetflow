import type { Expense } from '../engine/types';

interface ExpenseActionsProps {
  expense: Expense;
  onPay: (id: string) => void;
  onEdit: (id: string) => void;
}

/** What you can do with an open expense. Without a date there is nothing to pay from yet, so that comes first. */
export function ExpenseActions({ expense, onPay, onEdit }: ExpenseActionsProps) {
  const { id, name } = expense;
  if (expense.undated === true) {
    return (
      <button type="button" className="button-text" onClick={() => onEdit(id)} aria-label={`Set a date for ${name}`}>
        Set a date
      </button>
    );
  }
  return (
    <>
      <button type="button" className="button-text" onClick={() => onPay(id)} aria-label={`Pay for ${name}`}>
        Pay
      </button>
      <button type="button" className="button-text" onClick={() => onEdit(id)} aria-label={`Edit ${name}`}>
        Edit
      </button>
    </>
  );
}
