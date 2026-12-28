import { describe, expect, it } from 'vitest';
import type { BudgetData, Expense, LogEntry } from '../engine/types';
import {
  createLocalStore,
  parseBackup,
  serializeBackup,
  STARTING_BALANCE_ID,
  STORAGE_KEY,
  UNREADABLE_BACKUP_KEY,
  type KeyValueDrawer,
} from './envelopeStore';

// A pretend storage drawer, so the store can be tested outside a browser.
function fakeDrawer(initial: Record<string, string> = {}): KeyValueDrawer & { contents: Map<string, string> } {
  const contents = new Map(Object.entries(initial));
  return {
    contents,
    getItem: (key) => contents.get(key) ?? null,
    setItem: (key, value) => {
      contents.set(key, value);
    },
  };
}

// All data is made up.
const trip: Expense = { id: 'trip', name: 'Made-up trip', targetCents: 50_000, dueMonth: '2027-03' };
const EMPTY: BudgetData = { envelopes: [], log: [], settings: { payday: 1 } };
const setAside: LogEntry = { id: 'made-up-entry', kind: 'set-aside', date: '2026-11-16', month: '2026-11', amountCents: 10_000 };
const correction: LogEntry = { id: 'fix', kind: 'adjustment', amountCents: -2_500, date: '2026-11-17' };
const withdrawal: LogEntry = { id: 'out', kind: 'withdrawal', date: '2026-11-19', month: '2026-11', amountCents: 10_000, reason: 'Concert' };
const payment: LogEntry = { id: 'paid', kind: 'payment', date: '2026-11-20', envelopeId: 'trip', amountCents: 5_000, note: 'Deposit' };
const paycheck: LogEntry = { id: 'pay', kind: 'paycheck', date: '2026-11-19', month: '2026-11', amountCents: 240_000 };

/** Saved data in an older version, as text. */
function old(data: Record<string, unknown>): string {
  return JSON.stringify(data);
}

describe('envelope store', () => {
  it('starts empty when nothing has been saved', async () => {
    expect(await createLocalStore(fakeDrawer()).load()).toEqual(EMPTY);
  });

  it('gives back exactly what was saved', async () => {
    const store = createLocalStore(fakeDrawer());
    const datedTrip: Expense = { ...trip, id: 'dated', dueDate: '2027-03-14' };
    const doneTrip: Expense = { ...trip, id: 'done', done: { date: '2026-11-21', costCents: 45_000, paymentId: 'paid' } };
    const data: BudgetData = {
      envelopes: [trip, datedTrip, doneTrip, { ...trip, id: 'someday', dueMonth: '2027-12', undated: true }, { ...trip, id: 'split', fromPayCents: 20_000 }],
      log: [setAside, correction, paycheck, withdrawal, payment, { ...payment, id: 'spent', amountCents: 0, fromSpendingCents: 4_000 }],
      settings: { payday: 21 },
    };
    await store.save(data);
    expect(await store.load()).toEqual(data);
  });

  it('always saves the newest version', async () => {
    const drawer = fakeDrawer();
    await createLocalStore(drawer).save({ envelopes: [trip], log: [], settings: { payday: 1 } });
    expect(JSON.parse(drawer.contents.get(STORAGE_KEY) ?? '{}').version).toBe(10);
  });

  it('backs up unreadable data instead of crashing or losing it', async () => {
    const drawer = fakeDrawer({ [STORAGE_KEY]: '{half a save' });
    expect(await createLocalStore(drawer).load()).toEqual(EMPTY);
    expect(drawer.contents.get(UNREADABLE_BACKUP_KEY)).toBe('{half a save');
  });

  it('rejects an expense or log entry with a missing or malformed field', async () => {
    const bad = [
      { version: 4, envelopes: [{ id: 'x', name: 'x', targetCents: 100 }], log: [], settings: { payday: 1 } },
      { version: 4, envelopes: [{ ...trip, targetCents: 12.5 }], log: [], settings: { payday: 1 } },
      { version: 4, envelopes: [{ ...trip, dueDate: '2027-04-14' }], log: [], settings: { payday: 1 } },
      { version: 4, envelopes: [trip], log: [{ ...setAside, amountCents: -1 }], settings: { payday: 1 } },
      { version: 4, envelopes: [trip], log: [], settings: { payday: 32 } },
      { version: 5, envelopes: [trip], log: [{ ...paycheck, date: '19 Nov' }], settings: { payday: 1 } },
      { version: 6, envelopes: [trip], log: [{ ...withdrawal, amountCents: 0 }], settings: { payday: 1 } },
      { version: 7, envelopes: [trip], log: [{ ...payment, amountCents: 0 }], settings: { payday: 1 } },
      { version: 7, envelopes: [trip], log: [{ ...payment, envelopeId: undefined }], settings: { payday: 1 } },
      { version: 8, envelopes: [{ ...trip, done: { date: '21 Nov', costCents: 100 } }], log: [], settings: { payday: 1 } },
      { version: 8, envelopes: [trip], log: [{ ...payment, fromSpendingCents: -1 }], settings: { payday: 1 } },
      { version: 8, envelopes: [{ ...trip, done: { date: '2026-11-21', costCents: -1 } }], log: [], settings: { payday: 1 } },
      { version: 9, envelopes: [trip], log: [{ ...paycheck, closes: { paycheck: '2026-10', totalCents: 100, lines: [{ id: 'trip', cents: 100 }] } }], settings: { payday: 1 } },
      { version: 10, envelopes: [{ ...trip, fromPaycheck: 'yes' }], log: [], settings: { payday: 1 } },
      { version: 10, envelopes: [{ ...trip, fromPayCents: -5 }], log: [], settings: { payday: 1 } },
      { version: 10, envelopes: [{ ...trip, undated: true, dueDate: '2027-03-14' }], log: [], settings: { payday: 1 } },
      { version: 10, envelopes: [trip], log: [], settings: { payday: 1, usualPayCents: 2600.5 } },
      { version: 10, envelopes: [trip], log: [], settings: { payday: 1, fixedCosts: [{ id: 'r', name: 'Rent', amountCents: -1 }] } },
      { version: 10, envelopes: [trip], log: [], settings: { payday: 1, fixedCosts: 'rent' } },
    ];
    for (const data of bad) {
      const drawer = fakeDrawer({ [STORAGE_KEY]: JSON.stringify(data) });
      expect(await createLocalStore(drawer).load()).toEqual(EMPTY);
    }
  });

  it('keeps your usual pay and fixed costs', async () => {
    const settings = { payday: 21, usualPayCents: 250000, fixedCosts: [{ id: 'r', name: 'Rent', amountCents: 90000 }] };
    const data: BudgetData = { envelopes: [trip], log: [], settings };
    const drawer = fakeDrawer();
    await createLocalStore(drawer).save(data);
    expect(await createLocalStore(drawer).load()).toEqual(data);
  });

  it('keeps an expense paid straight from a paycheck', async () => {
    const data: BudgetData = { envelopes: [{ ...trip, fromPaycheck: true }], log: [], settings: { payday: 1 } };
    const drawer = fakeDrawer();
    await createLocalStore(drawer).save(data);
    expect(await createLocalStore(drawer).load()).toEqual(data);
  });

  it("keeps a paycheck's saved split", async () => {
    const closes = { paycheck: '2026-10', totalCents: 38_000, lines: [{ id: 'trip', name: 'Made-up trip', cents: 38_000 }] };
    const data: BudgetData = { envelopes: [trip], log: [{ ...paycheck, closes }], settings: { payday: 1 } };
    const drawer = fakeDrawer();
    await createLocalStore(drawer).save(data);
    expect(await createLocalStore(drawer).load()).toEqual(data);
  });

  it('ignores data saved by the old app', async () => {
    const drawer = fakeDrawer({ 'budgetflow-v1': '{"budget":{}}' });
    expect(await createLocalStore(drawer).load()).toEqual(EMPTY);
    expect(drawer.contents.get('budgetflow-v1')).toBe('{"budget":{}}');
  });
});

describe('payments instead of "Already paid" (from version 6 and older)', () => {
  it('turns each tick into one payment of the full amount', () => {
    const version6 = old({ version: 6, envelopes: [{ ...trip, paidMonth: '2026-10' }], log: [setAside], settings: { payday: 21 } });
    expect(parseBackup(version6)).toEqual({
      envelopes: [trip],
      log: [setAside, { id: 'paid-trip', kind: 'payment', date: '2026-10-01', envelopeId: trip.id, amountCents: trip.targetCents }],
      settings: { payday: 21 },
    });
  });
});

describe('switching to one pot (from version 3 and older)', () => {
  // Version 3: €300 inside the trip, of which €100 came from a logged set-aside
  // that was €150 in total (€50 of it was extra nobody needed). Tyres paid in full.
  const version3 = old({
    version: 3,
    envelopes: [
      { ...trip, savedCents: 30_000 },
      { id: 'tyres', name: 'Made-up tyres', targetCents: 40_000, dueMonth: '2026-10', savedCents: 40_000, paidMonth: '2026-10' },
    ],
    log: [{ id: 'made-up-entry', kind: 'set-aside', date: '2026-11-16', month: '2026-11', amountCents: 15_000, split: { trip: 10_000 } }],
    settings: { payday: 21 },
  });

  it('turns the money inside expenses into a starting balance, without counting logged money twice', () => {
    expect(parseBackup(version3)).toEqual({
      envelopes: [trip, { id: 'tyres', name: 'Made-up tyres', targetCents: 40_000, dueMonth: '2026-10' }],
      log: [
        // 300 + 400 inside the expenses, minus the 100 the logged set-aside put in.
        { id: STARTING_BALANCE_ID, kind: 'adjustment', amountCents: 60_000, note: 'Starting balance' },
        { id: 'made-up-entry', kind: 'set-aside', date: '2026-11-16', month: '2026-11', amountCents: 15_000 },
        // The "Already paid" tick, now a payment.
        { id: 'paid-tyres', kind: 'payment', date: '2026-10-01', envelopeId: 'tyres', amountCents: 40_000 },
      ],
      settings: { payday: 21 },
    });
    // In the pot: 600 + 150 − 400 for the paid tyres = 350 — the old 300 plus the €50 extra.
  });

  it('converts to exactly the same data on every device, so sync agrees', () => {
    const first = parseBackup(version3);
    const second = parseBackup(version3);
    if (first === null || second === null) throw new Error('expected readable data');
    expect(serializeBackup(first)).toBe(serializeBackup(second));
  });

  it('reads version 1 (no log) and version 2 (payday on the 1st)', () => {
    expect(parseBackup(old({ version: 1, envelopes: [{ ...trip, savedCents: 10_000 }] }))).toEqual({
      envelopes: [trip],
      log: [{ id: STARTING_BALANCE_ID, kind: 'adjustment', amountCents: 10_000, note: 'Starting balance' }],
      settings: { payday: 1 },
    });
    expect(parseBackup(old({ version: 2, envelopes: [{ ...trip, savedCents: 0 }], log: [] }))).toEqual({
      envelopes: [trip],
      log: [],
      settings: { payday: 1 },
    });
  });

  it('still refuses broken old data', () => {
    const brokenSplit = { id: 'e', kind: 'set-aside', date: '2026-11-16', month: '2026-11', amountCents: 1, split: { trip: 0.5 } };
    expect(parseBackup(old({ version: 2, envelopes: [{ ...trip, savedCents: 0 }], log: [brokenSplit] }))).toBeNull();
    expect(parseBackup(old({ version: 3, envelopes: [trip], log: [], settings: { payday: 1 } }))).toBeNull();
  });
});

describe('version 4 (one pot, before paychecks)', () => {
  it('reads as it was', () => {
    const data = { envelopes: [trip], log: [setAside], settings: { payday: 21 } };
    expect(parseBackup(JSON.stringify({ version: 4, ...data }))).toEqual(data);
  });
});

describe('backup files', () => {
  it('reads back exactly what was written', () => {
    const data: BudgetData = { envelopes: [trip], log: [setAside, correction], settings: { payday: 21 } };
    expect(parseBackup(serializeBackup(data))).toEqual(data);
  });

  it('refuses files that are not BudgetFlow backups', () => {
    for (const text of ['', 'hello', '{"version":2,"envelopes":[]}', '{"envelopes":[{"id":"x"}],"version":1}']) {
      expect(parseBackup(text)).toBeNull();
    }
  });
});
