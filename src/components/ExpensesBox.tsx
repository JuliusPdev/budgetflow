import { useId } from 'react';
import type { Day } from '../engine/types';
import { shortDue, type ExpensesOverview } from '../utils/expenseOverview';
import { formatEuros } from '../utils/format';

interface ExpensesBoxProps {
  overview: ExpensesOverview;
  today: Day;
  onOpen: () => void;
}

/** Your expenses in short, on the phone's main screen; tapping it opens the full list. */
export function ExpensesBox({ overview, today, onOpen }: ExpensesBoxProps) {
  const id = useId();
  const { count, totalCents, next } = overview;
  return (
    <section className="pot-box" aria-labelledby={`${id}-title`}>
      <button type="button" className="pot-box-toggle" onClick={onOpen}>
        <span className="pot-box-text">
          <span id={`${id}-title`} className="pot-box-label">
            Your expenses
          </span>
          <span className="pot-box-amount">{count === 0 ? 'None planned' : `${count} planned`}</span>
          <span className="pot-box-summary">
            {next === undefined ? 'Everything is finished' : `${formatEuros(totalCents)} in total · next: ${next.name}, ${shortDue(next, today)}`}
          </span>
        </span>
        <span className="pot-box-more">
          Details<span aria-hidden="true"> ›</span>
        </span>
      </button>
    </section>
  );
}
