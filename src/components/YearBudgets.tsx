import type { YearBudget } from '../engine/yearBudget';
import { formatEuros } from '../utils/format';

/** At the top of your expenses: what each year's expenses add up to, and how much of its budget that is. */
export function YearBudgets({ years }: { years: YearBudget[] }) {
  const payIsUnknown = years.some(({ budgetCents }) => budgetCents === undefined);
  return (
    <section className="year-budgets" aria-label="Yearly budget">
      {years.map(({ year, usedCents, budgetCents }) => {
        const leftCents = budgetCents === undefined ? 0 : budgetCents - usedCents;
        const isOver = leftCents < 0;
        // Without any budget there is no share to give, only an amount too much.
        const percent = budgetCents === undefined || budgetCents === 0 ? null : Math.round((usedCents / budgetCents) * 100);
        return (
          <div key={year}>
            <p className="year-budget-label">Planned for {year}</p>
            <p className="year-budget-amount">
              {formatEuros(usedCents)}
              {budgetCents !== undefined && <span> of {formatEuros(budgetCents)}</span>}
            </p>
            {budgetCents !== undefined && (
              <>
                {/* The line below says the same in words, so screen readers skip the bar. */}
                <div className="year-budget-bar" aria-hidden="true">
                  <span className={isOver ? 'year-budget-fill year-budget-fill--over' : 'year-budget-fill'} style={{ width: `${Math.min(100, percent ?? 100)}%` }} />
                </div>
                <p className={isOver ? 'year-budget-detail year-budget-detail--over' : 'year-budget-detail'}>
                  {percent !== null && `${percent}% of your yearly budget · `}
                  {isOver ? `${formatEuros(-leftCents)} over` : `${formatEuros(leftCents)} left`}
                </p>
              </>
            )}
          </div>
        );
      })}
      {payIsUnknown && <p className="year-budget-detail">Enter your usual pay in Settings to see how much of your yearly budget this is.</p>}
    </section>
  );
}
