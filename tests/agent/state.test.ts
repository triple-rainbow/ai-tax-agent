import { describe, it, expect } from 'vitest';
import {
  type TaxSituation,
  type FilingFormStatus,
  DEFAULT_TAX_SITUATIONS,
  createInitialFilingStatus,
  isComplete,
  allSituationsProcessed,
} from '../../src/agent/state.js';

describe('TaxSituation', () => {
  it('DEFAULT_TAX_SITUATIONS has all situations unselected and unprocessed', () => {
    for (const s of DEFAULT_TAX_SITUATIONS) {
      expect(s.selected).toBe(false);
      expect(s.processed).toBe(false);
      expect(s.id).toBeTruthy();
      expect(s.label).toBeTruthy();
    }
  });

  it('includes all 12 required situation IDs', () => {
    const ids = DEFAULT_TAX_SITUATIONS.map(s => s.id);
    expect(ids).toContain('mortgage');
    expect(ids).toContain('donations');
    expect(ids).toContain('salt');
    expect(ids).toContain('medical');
    expect(ids).toContain('student_loan');
    expect(ids).toContain('educator');
    expect(ids).toContain('hsa');
    expect(ids).toContain('ira_401k');
    expect(ids).toContain('estimated_payments');
    expect(ids).toContain('child_care');
    expect(ids).toContain('home_office');
    expect(ids).toContain('marketplace_insurance');
  });
});

describe('FilingFormStatus', () => {
  it('createInitialFilingStatus returns 0% completion', () => {
    const status = createInitialFilingStatus();
    expect(status.completionPct).toBe(0);
    expect(status.validationErrors).toEqual([]);
  });
});

describe('isComplete', () => {
  it('returns false when completionPct < 100', () => {
    const status = createInitialFilingStatus();
    expect(isComplete(status, [], false)).toBe(false);
  });

  it('returns false when there are validation errors', () => {
    const status: FilingFormStatus = { form1040: [], schedules: {}, completionPct: 100, validationErrors: ['error'] };
    expect(isComplete(status, [], false)).toBe(false);
  });

  it('returns false when selected situations are not all processed', () => {
    const status: FilingFormStatus = { form1040: [], schedules: {}, completionPct: 100, validationErrors: [] };
    const situations: TaxSituation[] = [{ id: 'mortgage', label: 'Mortgage interest', selected: true, processed: false }];
    expect(isComplete(status, situations, false)).toBe(false);
  });

  it('returns false when PDF has not been filled', () => {
    const status: FilingFormStatus = { form1040: [], schedules: {}, completionPct: 100, validationErrors: [] };
    expect(isComplete(status, [], false)).toBe(false);
  });

  it('returns true when all criteria are met', () => {
    const status: FilingFormStatus = { form1040: [], schedules: {}, completionPct: 100, validationErrors: [] };
    const situations: TaxSituation[] = [{ id: 'mortgage', label: 'Mortgage interest', selected: true, processed: true }];
    expect(isComplete(status, situations, true)).toBe(true);
  });

  it('ignores unselected situations', () => {
    const status: FilingFormStatus = { form1040: [], schedules: {}, completionPct: 100, validationErrors: [] };
    const situations: TaxSituation[] = [{ id: 'mortgage', label: 'Mortgage interest', selected: false, processed: false }];
    expect(isComplete(status, situations, true)).toBe(true);
  });
});

describe('allSituationsProcessed', () => {
  it('returns true when no situations are selected', () => {
    expect(allSituationsProcessed(DEFAULT_TAX_SITUATIONS)).toBe(true);
  });

  it('returns false when a selected situation is not processed', () => {
    const situations: TaxSituation[] = [{ id: 'a', label: 'A', selected: true, processed: false }];
    expect(allSituationsProcessed(situations)).toBe(false);
  });
});
