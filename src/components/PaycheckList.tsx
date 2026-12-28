import { ownerOf } from '../engine/payments';
import type { Cents, Expense } from '../engine/types';
import { formatEuros } from '../utils/format';
import { paycheckRows, type PaycheckPart, type PaycheckRow, type PaycheckRowsInput } from '../utils/paycheckRows';

function percent(share: number): string {
  return `${share * 100}%`;
}

interface PaycheckListProps extends Omit<PaycheckRowsInput, 'nameOf'> {
  envelopes: Expense[];
  isExample: boolean;
}

/** The phone's What's coming, paycheck by paycheck: what's free, and the sum behind it once opened. */
export function PaycheckList({ envelopes, isExample, ...forecast }: PaycheckListProps) {
  // The plan names an expense by its own id, also when only paid parts of it are left.
  const nameOf = (id: string) => envelopes.find((part) => ownerOf(part) === id)?.name ?? id;
  const rows = paycheckRows({ ...forecast, nameOf });
  const payKnown = rows.some((row) => row.freeCents !== undefined);
  return (
    <div className="paychecks">
      {!payKnown && !isExample && <p className="field-hint">Enter your usual pay in Settings to see what's free to spend.</p>}
      <p className="paychecks-head" aria-hidden="true">
        <span>Paycheck</span>
        <span>{payKnown ? 'Free to spend' : 'To cover'}</span>
      </p>
      <div className="paychecks-card">
        {rows.map((row) => (
          <PaycheckItem key={row.paycheck} row={row} />
        ))}
      </div>
      {payKnown && (
        <p className="paychecks-legend" aria-hidden="true">
          <span className="is-aside">Put aside</span>
          <span className="is-paid">Paid straight from it</span>
          <span>Free</span>
        </p>
      )}
    </div>
  );
}

function PaycheckItem({ row }: { row: PaycheckRow }) {
  const { label, isCurrent, bar, freeCents, incomeCents, incomeIsReal, fixedCents, putAsideCents, putAsideFor, fromPay, fromPayCents, loadCents } = row;
  const isOver = freeCents !== undefined && freeCents < 0;
  const result = freeCents === undefined ? formatEuros(loadCents) : isOver ? `−${formatEuros(-freeCents)} over` : formatEuros(freeCents);
  return (
    <details>
      <summary>
        <span className="paycheck-top">
          <span>
            {label}
            {isCurrent && <b className="lanes-now"> Now</b>}
          </span>
          <span className={isOver ? 'paycheck-free is-over figures' : 'paycheck-free figures'}>
            <span className="sr-only">{freeCents === undefined ? 'To cover: ' : 'Free to spend: '}</span>
            {result}
          </span>
        </span>
        {bar !== undefined && (
          <span className="paycheck-bar" aria-hidden="true">
            <span className="is-aside" style={{ width: percent(bar.putAside) }} />
            <span className="is-paid" style={{ width: percent(bar.fromPay) }} />
          </span>
        )}
      </summary>
      <div className="paycheck-sum">
        {incomeCents !== undefined && <Line name={incomeIsReal ? 'Your pay' : 'Your usual pay'} cents={incomeCents} />}
        {fixedCents > 0 && <Line name="Fixed costs" cents={-fixedCents} />}
        <Line name="Put aside" cents={-putAsideCents} parts={putAsideFor} />
        {fromPayCents > 0 && <Line name="Paid straight from it" cents={-fromPayCents} parts={fromPay} />}
        <p className={isOver ? 'paycheck-line paycheck-result is-over' : 'paycheck-line paycheck-result'}>
          <span>{freeCents === undefined ? 'To cover' : isOver ? 'Over' : 'Free to spend'}</span>
          <span className="figures">{freeCents === undefined ? formatEuros(loadCents) : signed(freeCents)}</span>
        </p>
      </div>
    </details>
  );
}

function signed(cents: Cents): string {
  return cents < 0 ? `−${formatEuros(-cents)}` : formatEuros(cents);
}

/** A big number, and under it what it's made of: smaller and set in, so only the big ones line up to add. */
function Line({ name, cents, parts = [] }: { name: string; cents: Cents; parts?: PaycheckPart[] }) {
  return (
    <>
      <p className="paycheck-line">
        <span>{name}</span>
        <span className="figures">{signed(cents)}</span>
      </p>
      {parts.length > 0 && (
        <ul className="paycheck-parts">
          {parts.map((part) => (
            <li key={part.id}>
              <span>{part.name}</span>
              <span className="figures">{formatEuros(part.cents)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
