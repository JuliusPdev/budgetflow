// Display preferences for this device — not financial data. They skip the
// envelope store on purpose: losing one costs nothing, and even with a server
// later you may want a different choice on each device.

const HIDE_EXAMPLES_KEY = 'budgetflow.hideExamples';

export function loadHideExamples(): boolean {
  try {
    return window.localStorage.getItem(HIDE_EXAMPLES_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveHideExamples(hide: boolean): void {
  try {
    window.localStorage.setItem(HIDE_EXAMPLES_KEY, String(hide));
  } catch {
    // Only a preference: if the browser blocks storage, it simply isn't remembered.
  }
}

/** How the phone shows your expenses: as a table, or as a calendar of months. */
export type ExpensesView = 'list' | 'calendar';

const EXPENSES_VIEW_KEY = 'budgetflow.expensesView';

export function loadExpensesView(): ExpensesView {
  try {
    return window.localStorage.getItem(EXPENSES_VIEW_KEY) === 'calendar' ? 'calendar' : 'list';
  } catch {
    return 'list';
  }
}

export function saveExpensesView(view: ExpensesView): void {
  try {
    window.localStorage.setItem(EXPENSES_VIEW_KEY, view);
  } catch {
    // Only a preference: if the browser blocks storage, it simply isn't remembered.
  }
}

/** How What's coming is shown: day by day, or paycheck by paycheck. */
export type ComingView = 'timeline' | 'columns';

const COMING_VIEW_KEY = 'budgetflow.comingView';

export function loadComingView(): ComingView {
  try {
    return window.localStorage.getItem(COMING_VIEW_KEY) === 'columns' ? 'columns' : 'timeline';
  } catch {
    return 'timeline';
  }
}

export function saveComingView(view: ComingView): void {
  try {
    window.localStorage.setItem(COMING_VIEW_KEY, view);
  } catch {
    // Only a preference: if the browser blocks storage, it simply isn't remembered.
  }
}
