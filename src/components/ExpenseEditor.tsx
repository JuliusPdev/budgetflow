import type { DraftImpact } from '../engine/freeImpact';
import type { Expense, ExpenseFields, Month } from '../engine/types';
import { ExpenseForm } from './ExpenseForm';

interface ExpenseEditorProps {
  expense: Expense;
  paidCents: number;
  payday: number;
  previewFor: (fields: ExpenseFields, replaceId: string) => DraftImpact;
  paycheckLabel: (month: Month) => string;
  onUpdate: (id: string, fields: ExpenseFields) => void;
  onDelete: (expense: Expense) => void;
  onClose: () => void;
}

/** Changing or deleting an expense, shown in its place in the phone's lists. */
export function ExpenseEditor({ expense, paidCents, payday, previewFor, paycheckLabel, onUpdate, onDelete, onClose }: ExpenseEditorProps) {
  return (
    <div className="expense-table-form">
      <ExpenseForm
        initial={expense}
        paidCents={paidCents}
        payday={payday}
        submitLabel="Save changes"
        previewFor={(fields) => previewFor(fields, expense.id)}
        paycheckLabel={paycheckLabel}
        onSave={(fields) => {
          onUpdate(expense.id, fields);
          onClose();
        }}
        onCancel={onClose}
      />
      <button type="button" className="button-text button-text--danger expense-table-delete" onClick={() => onDelete(expense)}>
        Delete this expense
      </button>
    </div>
  );
}
