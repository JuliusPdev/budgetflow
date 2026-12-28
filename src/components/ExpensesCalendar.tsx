import type { Month } from '../engine/types';
import type { CalendarYear } from '../utils/expenseOverview';
import { formatMonthLong, formatMonthShort } from '../utils/format';

interface ExpensesCalendarProps {
  years: CalendarYear[];
  /** Goes to a month's expenses in the table. */
  onOpenMonth: (month: Month) => void;
}

/** One tile per month. Empty months stay visible: that's where there's room. */
export function ExpensesCalendar({ years, onOpenMonth }: ExpensesCalendarProps) {
  return (
    <div className="expenses-calendar">
      {years.map(({ year, months }) => (
        <section key={year} aria-label={year}>
          <h2 className="expenses-calendar-year">{year}</h2>
          <ul className="expenses-calendar-grid">
            {months.map(({ month, items }) => {
              const name = formatMonthShort(month).split(' ')[0];
              return (
                <li key={month}>
                  {items.length === 0 ? (
                    <p className="calendar-tile calendar-tile--empty">
                      {name}
                      <span className="sr-only">: nothing planned</span>
                    </p>
                  ) : (
                    <button type="button" className="calendar-tile" onClick={() => onOpenMonth(month)}>
                      <span className="calendar-tile-month">
                        <span aria-hidden="true">{name}</span>
                        <span className="sr-only">{formatMonthLong(month)}: </span>
                      </span>
                      {items.map(({ id, name: expenseName, day }) => (
                        <span key={id} className="calendar-tile-item">
                          {day !== undefined && <span className="calendar-tile-day">{day}</span>} {expenseName}
                        </span>
                      ))}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
