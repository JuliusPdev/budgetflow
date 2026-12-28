import { Fragment, useState, type ReactNode } from 'react';
import type { ExpenseProgress } from '../engine/payments';
import { isOverdue } from '../engine/overdue';
import type { Day, Expense, Month } from '../engine/types';
import { expenseLine, type CalendarMonth } from '../utils/expenseOverview';
import { formatDayLong, formatEuros, formatMonthLong, formatMonthShort } from '../utils/format';
import { ExpenseActions } from './ExpenseActions';

interface ExpensesCalendarProps {
  months: CalendarMonth[];
  /** Without a date, so not on any day: listed above the months. */
  undated: Expense[];
  progress: Record<string, ExpenseProgress>;
  today: Day;
  onPay: (id: string) => void;
  /** The expense being edited, if any: its form takes the place of its details. */
  editing: string | null;
  onEditingChange: (id: string | null) => void;
  renderForm: (expense: Expense) => ReactNode;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** More dots than this don't fit under a day; opening it shows them all. */
const MOST_DOTS = 4;

/** "February", and "Jan 2027" where a new year starts: short, because it may have only three columns. */
function monthTitle(month: Month): string {
  return month.endsWith('-01') ? formatMonthShort(month) : formatMonthLong(month).split(' ')[0];
}

/** Your expenses on their days, month after month. Tapping a day opens it below its week. */
export function ExpensesCalendar({ months, undated, progress, today, onPay, editing, onEditingChange, renderForm }: ExpensesCalendarProps) {
  // The open day ("2027-01-25"), or the open month's "Any day" line ("2027-04").
  const [open, setOpen] = useState<string | null>(null);

  function toggle(key: string): void {
    setOpen(open === key ? null : key);
    onEditingChange(null);
  }

  function renderDots(expenses: Expense[]) {
    return (
      <span className="calendar-dots" aria-hidden="true">
        {expenses.slice(0, MOST_DOTS).map((expense) => (
          <span key={expense.id} className={isOverdue(expense, today) ? 'calendar-dot calendar-dot--overdue' : 'calendar-dot'} />
        ))}
      </span>
    );
  }

  function renderDetails(expenses: Expense[]) {
    return (
      <ul className="calendar-details">
        {expenses.map((expense) => (
          <li key={expense.id}>
            {editing === expense.id ? (
              renderForm(expense)
            ) : (
              <>
                <p className="calendar-details-top">
                  <span>{expense.name}</span>
                  <span>{formatEuros(expense.targetCents)}</span>
                </p>
                <p className="calendar-details-line">{expenseLine(expense, progress[expense.id], today)}</p>
                <div className="expense-table-actions">
                  <ExpenseActions expense={expense} onPay={onPay} onEdit={onEditingChange} />
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    );
  }

  const undatedYears = [...new Set(undated.map((expense) => expense.dueMonth.slice(0, 4)))];

  /** A line for expenses that belong to no single day, and their details once opened. */
  function renderLine(key: string, label: string, expenses: Expense[]) {
    return (
      <div key={key}>
        <button type="button" className="calendar-any-day" aria-expanded={open === key} onClick={() => toggle(key)}>
          {renderDots(expenses)}
          <span>
            <span className="calendar-any-day-label">{label}</span> {expenses.map((expense) => expense.name).join(', ')}
          </span>
        </button>
        {open === key && renderDetails(expenses)}
      </div>
    );
  }

  return (
    <div className="calendar">
      {undatedYears.map((year) =>
        renderLine(
          `undated-${year}`,
          `Sometime in ${year}`,
          undated.filter((expense) => expense.dueMonth.startsWith(year)),
        ),
      )}
      <div className="calendar-week calendar-weekdays" aria-hidden="true">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>
      {months.map(({ month, anyDay, weeks }) => (
        <section key={month} aria-label={formatMonthLong(month)}>
          <div className="calendar-week">
            {/* Above the month's first day, but never so far right that the name doesn't fit. */}
            <h2 className="calendar-month" style={{ gridColumnStart: Math.min(weeks[0][0].weekday, 5) }}>
              {monthTitle(month)}
            </h2>
          </div>
          {anyDay.length > 0 && renderLine(month, 'Any day', anyDay)}
          {weeks.map((week) => {
            const openDay = week.find(({ day, expenses }) => day === open && expenses.length > 0);
            return (
              <Fragment key={week[0].day}>
                <div className="calendar-week calendar-days">
                  {week.map(({ day, weekday, expenses }) => {
                    const number = <span className="calendar-number">{Number(day.slice(8, 10))}</span>;
                    const classes = ['calendar-day'];
                    if (day === today) classes.push('calendar-day--today');
                    else if (day < today) classes.push('calendar-day--past');
                    else if (weekday > 5) classes.push('calendar-day--weekend');
                    const style = { gridColumnStart: weekday };
                    return expenses.length === 0 ? (
                      <span key={day} className={classes.join(' ')} style={style} aria-current={day === today ? 'date' : undefined}>
                        {number}
                      </span>
                    ) : (
                      <button
                        key={day}
                        type="button"
                        className={classes.join(' ')}
                        style={style}
                        aria-current={day === today ? 'date' : undefined}
                        aria-expanded={open === day}
                        aria-label={`${formatDayLong(day)}: ${expenses.map((expense) => expense.name).join(', ')}`}
                        onClick={() => toggle(day)}
                      >
                        {number}
                        {renderDots(expenses)}
                      </button>
                    );
                  })}
                </div>
                {openDay !== undefined && renderDetails(openDay.expenses)}
              </Fragment>
            );
          })}
        </section>
      ))}
    </div>
  );
}
