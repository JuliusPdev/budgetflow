import { describe, expect, it } from 'vitest';
import { dueBeforeNextPaycheck } from './dueNow';
import { freeBudget } from './freeBudget';
import { paycheckShares, stillFromPaycheck } from './paycheckShares';
import { finishSplit, splitPayment, withPayments } from './payments';
import { fromPayPart, leftToPay } from './paySplit';
import type { Expense, LogEntry } from './types';

// Made-up: a €600 bike, €400 saved ahead and €200 from the paycheck you buy it with.
const bike: Expense = { id: 'bike', name: 'Bike', targetCents: 60_000, dueMonth: '2027-06', fromPayCents: 20_000 };
const pay = (amountCents: number, fromSpendingCents = 0): LogEntry => ({ id: `p${amountCents}`, kind: 'payment', date: '2027-03-01', envelopeId: 'bike', amountCents, fromSpendingCents });
const savedFor = (log: LogEntry[]) => withPayments([bike], log, 1).find((part) => part.id === 'bike')?.targetCents;

describe('an expense paid partly from a paycheck', () => {
  it('never takes more from the paycheck than it costs', () => {
    expect(fromPayPart(bike)).toBe(20_000);
    expect(fromPayPart({ ...bike, targetCents: 15_000 })).toBe(15_000);
    expect(leftToPay(bike, 0, 0)).toEqual({ savedCents: 40_000, fromPayCents: 20_000 });
  });

  it('is only saved for up to the saved part', () => {
    expect(savedFor([])).toBe(40_000);
    expect(savedFor([pay(10_000)])).toBe(30_000);
    expect(savedFor([pay(0, 20_000)])).toBe(40_000);
    expect(savedFor([pay(40_000)])).toBeUndefined();
  });

  it('is paid from the pot first, then from your pay', () => {
    expect(splitPayment(30_000, 60_000, 90_000, 'pot', 20_000)).toMatchObject({ fromPotCents: 30_000, fromSpendingCents: 0 });
    expect(splitPayment(60_000, 60_000, 90_000, 'pot', 20_000)).toEqual({
      fromPotCents: 40_000,
      fromSpendingCents: 20_000,
      extraCents: 0,
      shortCents: 0,
      fromPayCents: 20_000,
    });
  });

  it('asks the pot for an extra only when you choose so', () => {
    expect(finishSplit(60_000, 0, 65_000, 'pot', 90_000, 20_000)).toEqual({ fromPotCents: 45_000, fromSpendingCents: 20_000 });
    expect(finishSplit(60_000, 0, 65_000, 'spending', 90_000, 20_000)).toEqual({ fromPotCents: 40_000, fromSpendingCents: 20_000 });
  });

  it('spares your pay first when it costs less', () => {
    expect(finishSplit(60_000, 0, 50_000, 'pot', 90_000, 20_000)).toEqual({ fromPotCents: 40_000, fromSpendingCents: 10_000 });
  });

  it("lowers what's free in its own paycheck only", () => {
    const rows = freeBudget({
      plan: [],
      fromPaycheck: paycheckShares([bike], []),
      fixedCosts: [],
      log: [],
      usualPayCents: 100_000,
      payday: 1,
      currentPaycheck: '2027-05',
    });
    expect(rows.map(({ paycheck, freeCents }) => [paycheck, freeCents])).toEqual([
      ['2027-05', 100_000],
      ['2027-06', 80_000],
    ]);
  });

  it('once finished, took from your pay whatever the pot did not pay', () => {
    const done: Expense = { ...bike, done: { date: '2027-06-02', costCents: 65_000 } };
    expect(paycheckShares([done], [pay(40_000, 20_000)])[0].done?.costCents).toBe(25_000);
    expect(stillFromPaycheck([done], [])).toEqual([]);
  });

  it('shows only what is still to pay in the timeline and on the due list', () => {
    expect(stillFromPaycheck([bike], [pay(40_000, 5_000)])[0].targetCents).toBe(15_000);
    const progress = { bike: { paidCents: 45_000, coveredCents: 45_000, fromSpendingCents: 5_000 } };
    expect(dueBeforeNextPaycheck([bike], progress, '2027-06-01', '2027-07-01')).toEqual([{ expense: bike, leftCents: 15_000, fromPayCents: 15_000 }]);
  });
});
