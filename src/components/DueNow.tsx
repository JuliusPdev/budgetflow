import { useId } from 'react';
import type { DueExpense } from '../engine/dueNow';
import type { Day } from '../engine/types';
import { shortDue } from '../utils/expenseOverview';
import { formatEuros } from '../utils/format';

interface DueNowProps {
  due: DueExpense[];
  today: Day;
  /** "Due before 23 Jan" */
  title: string;
  onPay: (id: string) => void;
}

/** In the top card: what you'll pay on this paycheck, so paying takes one tap. */
export function DueNow({ due, today, title, onPay }: DueNowProps) {
  const id = useId();
  if (due.length === 0) return null;
  return (
    <section className="due-now" aria-labelledby={id}>
      <h2 id={id} className="due-now-title">
        {title}
      </h2>
      <ul>
        {due.map(({ expense, leftCents, fromPayCents }) => (
          <li key={expense.id}>
            <span className="due-now-text">
              <span className="due-now-name">{expense.name}</span>
              <span className="due-now-detail">
                {expense.dueDate === today ? 'today' : shortDue(expense, today)} · {formatEuros(leftCents)}
                {leftCents < expense.targetCents ? ' left to pay' : ''}
                {fromPayCents === 0 ? '' : fromPayCents === leftCents ? ' from your pay' : `, ${formatEuros(fromPayCents)} of it from your pay`}
              </span>
            </span>
            <button type="button" className="button-secondary" onClick={() => onPay(expense.id)} aria-label={`Pay for ${expense.name}`}>
              Pay
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
