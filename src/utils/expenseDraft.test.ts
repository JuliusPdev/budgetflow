import { describe, expect, it } from 'vitest';
import { centsToInputText, draftFrom, parseEurosToCents, validateDraft, type Draft } from './expenseDraft';

describe('parseEurosToCents', () => {
  it('reads whole euros, dot or comma decimals, and a euro sign', () => {
    expect(parseEurosToCents('1200')).toBe(120_000);
    expect(parseEurosToCents('899.5')).toBe(89_950);
    expect(parseEurosToCents('899,50')).toBe(89_950);
    expect(parseEurosToCents('€ 300')).toBe(30_000);
  });

  it('refuses ambiguous or non-amounts instead of guessing', () => {
    for (const text of ['1,200.50', '12.345', 'abc', '', '-5']) {
      expect(parseEurosToCents(text)).toBeNull();
    }
  });
});

describe('centsToInputText', () => {
  it('shows cents only when there are some', () => {
    expect(centsToInputText(90_000)).toBe('900');
    expect(centsToInputText(89_950)).toBe('899.50');
  });
});

describe('validateDraft', () => {
  const good: Draft = {
    name: '  Made-up concert ',
    amount: '250',
    dueMode: 'month',
    dueMonth: '2027-03',
    dueDate: '',
  dueYear: '',
    payment: 'ahead',
  };

  it('turns a good draft into clean fields', () => {
    expect(validateDraft(good)).toEqual({
      ok: true,
      fields: {
        name: 'Made-up concert',
        targetCents: 25_000,
        dueMonth: '2027-03',
        dueDate: undefined,
      },
    });
  });

  it('explains every problem, per field', () => {
    const result = validateDraft({ ...good, name: ' ', amount: '0', dueMonth: '' });
    expect(result).toEqual({
      ok: false,
      errors: {
        name: 'Give this expense a name',
        amount: 'Enter an amount like 900 or 899.50',
        dueMonth: "Pick the month it's due, like 2027-01",
      },
    });
  });

  it('round-trips an existing expense through the form unchanged', () => {
    const existing = {
      name: 'Made-up trip',
      targetCents: 89_950,
      dueMonth: '2027-01',
      dueDate: '2027-01-28',
    };
    expect(validateDraft(draftFrom(existing))).toEqual({ ok: true, fields: existing });
  });

  it('marks an expense paid straight from its paycheck, and keeps it so when edited', () => {
    const result = validateDraft({ ...good, payment: 'fromPaycheck' });
    expect(result.ok && result.fields.fromPaycheck).toBe(true);
    const existing = { name: 'Made-up concert', targetCents: 15_000, dueMonth: '2027-01', dueDate: '2027-01-15', fromPaycheck: true as const };
    expect(validateDraft(draftFrom(existing))).toEqual({ ok: true, fields: existing });
  });

  it('takes the month from an exact date, and clears the date in month mode', () => {
    const dated = validateDraft({ ...good, dueMode: 'date', dueDate: '2026-12-05', dueMonth: '' });
    expect(dated.ok && [dated.fields.dueMonth, dated.fields.dueDate]).toEqual(['2026-12', '2026-12-05']);

    const monthOnly = validateDraft({ ...good, dueMode: 'month', dueDate: '2026-12-05' });
    expect(monthOnly.ok && monthOnly.fields.dueDate).toBeUndefined();

    const missingDay = validateDraft({ ...good, dueMode: 'date', dueDate: '' });
    expect(!missingDay.ok && missingDay.errors.dueDate).toMatch(/Pick the day/);
  });

  it('without a date keeps only the year, and gives it back when edited', () => {
    const result = validateDraft({ ...good, dueMode: 'year', dueYear: '2027', dueMonth: '2027-03', payment: 'fromPaycheck' });
    // Which paycheck pays for it can't be known yet.
    expect(result.ok && [result.fields.dueMonth, result.fields.undated, result.fields.fromPaycheck]).toEqual(['2027-12', true, undefined]);
    if (!result.ok) return;
    expect(draftFrom(result.fields)).toMatchObject({ dueMode: 'year', dueYear: '2027', dueMonth: '' });
    expect(validateDraft({ ...good, dueMode: 'year', dueYear: '' })).toMatchObject({ ok: false, errors: { dueYear: 'Pick the year' } });
  });

  it('switches marks off when an edit is laid over the saved expense', () => {
    const saved = { name: 'Made-up', targetCents: 100, dueMonth: '2027-12', undated: true as const, fromPaycheck: true as const };
    const edit = validateDraft({ ...good, dueMode: 'month', dueMonth: '2027-05', payment: 'ahead' });
    expect(edit.ok && { ...saved, ...edit.fields }).toMatchObject({ dueMonth: '2027-05', undated: undefined, fromPaycheck: undefined });
  });
});
