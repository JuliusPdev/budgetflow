import { useId, useState, type FormEvent } from 'react';
import { DEFAULT_PAYDAY } from '../engine/timing';
import type { BudgetSettings, Cents, FixedCost } from '../engine/types';
import { centsToInputText, parseEurosToCents } from '../utils/expenseDraft';
import { formatEuros, ordinal } from '../utils/format';

interface SettingsProps {
  settings: BudgetSettings;
  onChangePayday: (payday: number) => void;
  onChangeUsualPay: (usualPayCents: Cents | undefined) => void;
  onSaveFixedCost: (fields: Omit<FixedCost, 'id'>, id?: string) => void;
  onRemoveFixedCost: (id: string) => void;
}

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);
const AMOUNT_ERROR = 'Enter an amount in euros, like 2600 or 2600.50.';
/** Which fixed cost is open for editing: one by its id, a new one, or none. */
const NEW_COST = 'new';

/** Settings shared by all your devices: payday, usual pay and fixed costs. */
export function Settings({ settings, onChangePayday, onChangeUsualPay, onSaveFixedCost, onRemoveFixedCost }: SettingsProps) {
  const id = useId();
  const fixedCosts = settings.fixedCosts ?? [];
  const totalCents = fixedCosts.reduce((sum, cost) => sum + cost.amountCents, 0);
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <section className="settings" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="section-label">
        Settings
      </h2>
      <div className="field">
        <label htmlFor={`${id}-payday`}>Payday</label>
        {/* A list of real days can't hold an impossible value, so no error message is needed. */}
        <select
          id={`${id}-payday`}
          value={settings.payday}
          aria-describedby={`${id}-hint`}
          onChange={(event) => onChangePayday(Number(event.target.value))}
        >
          {DAYS.map((day) => (
            <option key={day} value={day}>
              {day === DEFAULT_PAYDAY ? '1st (plain calendar months)' : `${ordinal(day)} of the month`}
            </option>
          ))}
        </select>
        <p id={`${id}-hint`} className="field-hint">
          The day your pay usually arrives. BudgetFlow plans in paychecks: anything needed before payday is
          paid from the previous paycheck. In months without that day, payday moves to the last day.
        </p>
      </div>

      <UsualPay usualPayCents={settings.usualPayCents} onChange={onChangeUsualPay} />

      <div className="fixed-costs" role="group" aria-labelledby={`${id}-fixed`}>
        <h3 id={`${id}-fixed`} className="fixed-costs-title">
          Fixed costs
        </h3>
        <p className="field-hint">What leaves every paycheck anyway: rent, phone, insurance.</p>
        {fixedCosts.length > 0 && (
          <ul className="fixed-costs-list">
            {fixedCosts.map((cost) =>
              editing === cost.id ? (
                <li key={cost.id}>
                  <FixedCostForm
                    cost={cost}
                    onSave={(fields) => {
                      onSaveFixedCost(fields, cost.id);
                      setEditing(null);
                    }}
                    onDelete={() => {
                      onRemoveFixedCost(cost.id);
                      setEditing(null);
                    }}
                    onCancel={() => setEditing(null)}
                  />
                </li>
              ) : (
                <li key={cost.id} className="fixed-cost">
                  <span className="fixed-cost-name">{cost.name}</span>
                  <span className="figures">{formatEuros(cost.amountCents)}</span>
                  <button type="button" className="button-text" aria-label={`Edit ${cost.name}`} onClick={() => setEditing(cost.id)}>
                    Edit
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
        {fixedCosts.length > 0 && (
          <p className="fixed-costs-total">
            <span>Together</span>
            <span className="figures">{formatEuros(totalCents)} a month</span>
          </p>
        )}
        {editing === NEW_COST ? (
          <FixedCostForm
            onSave={(fields) => {
              onSaveFixedCost(fields);
              setEditing(null);
            }}
            onCancel={() => setEditing(null)}
          />
        ) : (
          <button type="button" className="button-secondary fixed-costs-add" onClick={() => setEditing(NEW_COST)}>
            + Add a fixed cost
          </button>
        )}
      </div>
    </section>
  );
}

/** The usual pay: typed in, saved with its own button so you see when it's kept. */
function UsualPay({ usualPayCents, onChange }: { usualPayCents: Cents | undefined; onChange: (cents: Cents | undefined) => void }) {
  const id = useId();
  const savedText = usualPayCents === undefined ? '' : centsToInputText(usualPayCents);
  const [text, setText] = useState(savedText);
  const [error, setError] = useState<string | null>(null);
  // Another device may change it while this one is open: follow it unless you're typing.
  const [lastSaved, setLastSaved] = useState(savedText);
  if (savedText !== lastSaved) {
    setLastSaved(savedText);
    setText(savedText);
  }
  const changed = text.trim() !== savedText;

  function save(event: FormEvent) {
    event.preventDefault();
    if (text.trim() === '') {
      setError(null);
      onChange(undefined);
      return;
    }
    const cents = parseEurosToCents(text);
    if (cents === null) {
      setError(AMOUNT_ERROR);
      return;
    }
    setError(null);
    onChange(cents);
  }

  return (
    <form className="field usual-pay" onSubmit={save} noValidate>
      <label htmlFor={`${id}-pay`}>Usual pay (after tax, €)</label>
      <div className="usual-pay-row">
        <input
          id={`${id}-pay`}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          placeholder="Not set"
          aria-invalid={error !== null}
          aria-describedby={`${id}-pay-hint${error !== null ? ` ${id}-pay-error` : ''}`}
          onChange={(event) => setText(event.target.value)}
        />
        {changed && (
          <button type="submit" className="button-primary">
            {text.trim() === '' ? 'Clear' : 'Save'}
          </button>
        )}
      </div>
      {error !== null && (
        <p id={`${id}-pay-error`} className="field-error" role="alert">
          {error}
        </p>
      )}
      <p id={`${id}-pay-hint`} className="field-hint">
        What usually arrives each payday. Used for paychecks that haven't arrived yet.
      </p>
    </form>
  );
}

interface FixedCostFormProps {
  /** Missing for a new fixed cost. */
  cost?: FixedCost;
  onSave: (fields: Omit<FixedCost, 'id'>) => void;
  /** Only for an existing one: deleting sits inside editing so it can't be tapped by accident. */
  onDelete?: () => void;
  onCancel: () => void;
}

function FixedCostForm({ cost, onSave, onDelete, onCancel }: FixedCostFormProps) {
  const id = useId();
  const [name, setName] = useState(cost?.name ?? '');
  const [amount, setAmount] = useState(cost === undefined ? '' : centsToInputText(cost.amountCents));
  const [errors, setErrors] = useState<{ name?: string; amount?: string }>({});

  function save(event: FormEvent) {
    event.preventDefault();
    const amountCents = parseEurosToCents(amount);
    const found = {
      ...(name.trim() === '' ? { name: 'Give it a name, like Rent.' } : {}),
      ...(amountCents === null ? { amount: AMOUNT_ERROR } : {}),
    };
    setErrors(found);
    if (found.name !== undefined) document.getElementById(`${id}-name`)?.focus();
    else if (found.amount !== undefined) document.getElementById(`${id}-amount`)?.focus();
    if (amountCents === null || found.name !== undefined) return;
    onSave({ name: name.trim(), amountCents });
  }

  return (
    <form className="fixed-cost-form" onSubmit={save} noValidate aria-label={cost === undefined ? 'New fixed cost' : `Edit ${cost.name}`}>
      <div className="field">
        <label htmlFor={`${id}-name`}>Name</label>
        <input
          id={`${id}-name`}
          type="text"
          autoComplete="off"
          // Opening the form means you want to type: start in the first field.
          autoFocus
          value={name}
          aria-invalid={errors.name !== undefined}
          aria-describedby={errors.name !== undefined ? `${id}-name-error` : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        {errors.name !== undefined && (
          <p id={`${id}-name-error`} className="field-error">
            {errors.name}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor={`${id}-amount`}>Per month (€)</label>
        <input
          id={`${id}-amount`}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          aria-invalid={errors.amount !== undefined}
          aria-describedby={errors.amount !== undefined ? `${id}-amount-error` : undefined}
          onChange={(event) => setAmount(event.target.value)}
        />
        {errors.amount !== undefined && (
          <p id={`${id}-amount-error`} className="field-error">
            {errors.amount}
          </p>
        )}
      </div>
      <div className="form-actions">
        <button type="submit" className="button-primary">
          {cost === undefined ? 'Add' : 'Save'}
        </button>
        <button type="button" className="button-secondary" onClick={onCancel}>
          Cancel
        </button>
        {onDelete !== undefined && (
          <button type="button" className="button-text button-text--danger fixed-cost-delete" onClick={onDelete}>
            Delete
          </button>
        )}
      </div>
    </form>
  );
}
