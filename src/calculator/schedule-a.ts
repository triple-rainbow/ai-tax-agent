import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { Mortgage1098Data } from '../models/tax-documents.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

const MEDICAL_THRESHOLD_RATE = 0.075;
const CUTOFF_DATE = '2017-12-15';

type MortgageDebtBucket = 'pre' | 'post';

type MortgageDebtSegment = {
  principal: number;
  interest: number;
  bucket: MortgageDebtBucket;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getSaltCap(filingStatus: string, agi: number): number {
  const saltConfig = taxRules.saltCap as Record<string, any>;
  const baseCap = saltConfig[filingStatus] ?? 40000;
  const phaseoutStart = saltConfig.phaseoutStart?.[filingStatus] ?? 500000;
  const isMFS = filingStatus === 'married-filing-separately';

  if (agi <= phaseoutStart) return baseCap;

  // SALT phaseout worksheet steps 6-9
  const reduction = (agi - phaseoutStart) * 0.30;
  const line9 = Math.max(10000, baseCap - reduction);

  // Step 10: half of line 9 if married filing separately
  return isMFS ? line9 / 2 : line9;
}

function getMortgageBucket(originationDate: string): MortgageDebtBucket {
  return originationDate <= CUTOFF_DATE ? 'pre' : 'post';
}

/**
 * Calculate deductible mortgage interest across all 1098s, applying
 * the debt limit proration from IRS Pub. 936 / Schedule A instructions.
 *
 * Rules:
 * - Loans originated on or before 12/15/2017: limit $1,000,000 ($500K MFS)
 * - Loans originated after 12/15/2017: limit $750,000 ($375K MFS), reduced
 *   by any grandfathered debt
 * - If total outstanding principal exceeds the applicable limit, interest
 *   is prorated: deductible = interest × (limit / principal)
 * - For a refinance with prior-loan metadata, the carried-over portion keeps
 *   the original debt bucket up to the old loan's unpaid principal balance
 */
function calculateMortgageInterest(
  mortgages: Mortgage1098Data[],
  filingStatus: string,
): { deductible: number; totalInterest: number; wasLimited: boolean } {
  if (mortgages.length === 0) return { deductible: 0, totalInterest: 0, wasLimited: false };

  const limits = taxRules.mortgageInterestLimits;
  const preLimitKey = filingStatus === 'married-filing-separately' ? 'married-filing-separately' : 'default';
  const postLimitKey = preLimitKey;
  const preLimit = (limits.preDec2017 as Record<string, number>)[preLimitKey];
  const postLimit = (limits.postDec2017 as Record<string, number>)[postLimitKey];

  const totalInterest = mortgages.reduce((s, m) => s + m.mortgageInterestReceived, 0);
  const segments: MortgageDebtSegment[] = [];
  let ignoredInterest = 0;

  for (const mortgage of mortgages) {
    const principal = Math.max(0, mortgage.outstandingPrincipal);
    const interest = Math.max(0, mortgage.mortgageInterestReceived);

    if (principal === 0 || interest === 0) continue;

    if (
      mortgage.isRefinance
      && mortgage.refinancedFromOutstandingPrincipal != null
      && mortgage.refinancedFromOriginationDate
    ) {
      const carriedPrincipal = Math.min(principal, Math.max(0, mortgage.refinancedFromOutstandingPrincipal));
      const carriedRatio = carriedPrincipal / principal;

      if (carriedPrincipal > 0) {
        segments.push({
          principal: carriedPrincipal,
          interest: interest * carriedRatio,
          bucket: getMortgageBucket(mortgage.refinancedFromOriginationDate),
        });
      }

      const excessPrincipal = Math.max(0, principal - carriedPrincipal);
      if (excessPrincipal > 0 && mortgage.loanProceedsUsedToBuyBuildImprove !== false) {
        segments.push({
          principal: excessPrincipal,
          interest: interest * (excessPrincipal / principal),
          bucket: getMortgageBucket(mortgage.originationDate),
        });
      } else if (excessPrincipal > 0) {
        ignoredInterest += interest * (excessPrincipal / principal);
      }

      continue;
    }

    if (mortgage.loanProceedsUsedToBuyBuildImprove === false) {
      ignoredInterest += interest;
      continue;
    }

    segments.push({
      principal,
      interest,
      bucket: getMortgageBucket(mortgage.originationDate),
    });
  }

  const preSegments = segments.filter(segment => segment.bucket === 'pre');
  const postSegments = segments.filter(segment => segment.bucket === 'post');
  const prePrincipal = preSegments.reduce((sum, segment) => sum + segment.principal, 0);
  const postPrincipal = postSegments.reduce((sum, segment) => sum + segment.principal, 0);

  let deductible = 0;
  let wasLimited = ignoredInterest > 0;

  // Pre-cutoff loans: prorate if principal exceeds $1M limit
  for (const segment of preSegments) {
    if (prePrincipal <= preLimit) {
      deductible += segment.interest;
    } else {
      wasLimited = true;
      deductible += segment.interest * (preLimit / prePrincipal);
    }
  }

  // Post-cutoff loans: limit is $750K minus any grandfathered principal
  const effectivePostLimit = Math.max(0, postLimit - Math.min(prePrincipal, preLimit));

  for (const m of postSegments) {
    if (postPrincipal <= effectivePostLimit) {
      deductible += m.interest;
    } else if (effectivePostLimit <= 0) {
      wasLimited = true;
      // No room left — grandfathered debt already fills the limit
    } else {
      wasLimited = true;
      deductible += m.interest * (effectivePostLimit / postPrincipal);
    }
  }

  // Add mortgage points
  for (const m of mortgages) {
    if (m.mortgagePoints) {
      deductible += m.mortgagePoints;
    }
  }

  return { deductible: Math.round(deductible * 100) / 100, totalInterest, wasLimited };
}

/**
 * Calculate charitable deduction with AGI-based limits.
 * - Cash contributions: 60% of AGI
 * - Non-cash contributions: 30% of AGI (simplified — IRS has more nuance)
 * - If limited, excess carries over to future years
 */
function calculateCharitableDeduction(
  charitableCash: number,
  charitableNonCash: number,
  charitableCarryover: number,
  agi: number,
): { deductible: number; carryover: number; wasLimited: boolean } {
  const limits = taxRules.charitableLimits;
  const cashLimit = agi * limits.cashPercentOfAGI;
  const nonCashLimit = agi * limits.capitalGainPropertyPercentOfAGI;

  let wasLimited = false;
  let carryover = 0;

  let deductibleCash = charitableCash;
  if (deductibleCash > cashLimit) {
    carryover += deductibleCash - cashLimit;
    deductibleCash = cashLimit;
    wasLimited = true;
  }

  let deductibleNonCash = charitableNonCash;
  if (deductibleNonCash > nonCashLimit) {
    carryover += deductibleNonCash - nonCashLimit;
    deductibleNonCash = nonCashLimit;
    wasLimited = true;
  }

  // Carryover from prior year is subject to the same limits as its original type.
  // Simplified: apply against remaining cash limit capacity.
  const remainingCashCapacity = Math.max(0, cashLimit - deductibleCash);
  let deductibleCarryover = Math.min(charitableCarryover, remainingCashCapacity);
  if (charitableCarryover > deductibleCarryover) {
    carryover += charitableCarryover - deductibleCarryover;
    wasLimited = true;
  }

  const deductible = deductibleCash + deductibleNonCash + deductibleCarryover;
  return {
    deductible: Math.round(deductible * 100) / 100,
    carryover: Math.round(carryover * 100) / 100,
    wasLimited,
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

/**
 * Schedule A: Itemized Deductions
 * Only computed when taxpayer elects itemized deductions.
 * AGI must be passed in for the medical expense threshold (7.5% of AGI),
 * SALT phaseout, and charitable contribution limits.
 */
export function calculateScheduleA(profile: TaxpayerProfile, agi: number = 0): FormResult {
  if (profile.deductions.strategy !== 'itemized') {
    return { formId: 'scheduleA', lineItems: [] };
  }

  const itemized = profile.deductions.itemized;
  const items = [];

  // --- Medical and Dental Expenses (Lines 1-4) ---

  const medicalExpenses = itemized.medicalExpenses ?? 0;
  items.push(lineItem('scheduleA.line1', medicalExpenses, 'Medical and dental expenses'));

  items.push(lineItem('scheduleA.line2', agi, 'AGI'));

  const medicalThreshold = agi * MEDICAL_THRESHOLD_RATE;
  items.push(lineItem('scheduleA.line3', medicalThreshold, '7.5% of AGI'));

  const deductibleMedical = Math.max(0, medicalExpenses - medicalThreshold);
  items.push(lineItem('scheduleA.line4', deductibleMedical, 'Deductible medical expenses', ['scheduleA.line1', 'scheduleA.line3']));

  // --- Taxes You Paid (Lines 5-7) ---

  // Prefer structured breakdown; fall back to aggregate on line 5a
  const hasBreakdown = itemized.stateIncomeTax != null || itemized.realEstateTaxes != null || itemized.personalPropertyTax != null;
  const line5a = hasBreakdown ? (itemized.stateIncomeTax ?? 0) : (itemized.stateAndLocalTaxes ?? 0);
  const line5b = hasBreakdown ? (itemized.realEstateTaxes ?? 0) : 0;
  const line5c = hasBreakdown ? (itemized.personalPropertyTax ?? 0) : 0;

  items.push(lineItem('scheduleA.line5a', line5a, 'State and local income taxes'));
  if (line5b > 0) {
    items.push(lineItem('scheduleA.line5b', line5b, 'State and local real estate taxes'));
  }
  if (line5c > 0) {
    items.push(lineItem('scheduleA.line5c', line5c, 'State and local personal property taxes'));
  }

  const saltTotal = line5a + line5b + line5c;
  items.push(lineItem('scheduleA.line5d', saltTotal, 'State and local taxes (total)', ['scheduleA.line5a', 'scheduleA.line5b', 'scheduleA.line5c']));

  const saltCap = getSaltCap(profile.filingStatus, agi);
  const saltDeductible = Math.min(saltTotal, saltCap);
  items.push(lineItem('scheduleA.line5e', saltDeductible, `State and local taxes (capped at ${saltCap.toLocaleString()})`));

  items.push(lineItem('scheduleA.line7', saltDeductible, 'Total taxes paid', ['scheduleA.line5e']));

  // --- Interest You Paid (Lines 8-10) ---

  let mortgageDeductible: number;
  let mortgageTotalInterest: number;
  let mortgageWasLimited = false;

  if (itemized.mortgages && itemized.mortgages.length > 0) {
    // Structured 1098 data — apply proration rules
    const result = calculateMortgageInterest(itemized.mortgages, profile.filingStatus);
    mortgageDeductible = result.deductible;
    mortgageTotalInterest = result.totalInterest;
    mortgageWasLimited = result.wasLimited;
  } else {
    // Legacy flat field — no proration possible
    mortgageDeductible = itemized.mortgageInterest ?? 0;
    mortgageTotalInterest = mortgageDeductible;
  }

  items.push(lineItem('scheduleA.line8a', mortgageDeductible, 'Home mortgage interest (Form 1098)'));

  if (mortgageWasLimited) {
    items.push(lineItem('scheduleA.line8a.note', mortgageTotalInterest - mortgageDeductible,
      'Mortgage interest disallowed (debt exceeds limit — see Pub. 936)'));
  }

  items.push(lineItem('scheduleA.line8e', mortgageDeductible, 'Total mortgage interest', ['scheduleA.line8a']));
  items.push(lineItem('scheduleA.line10', mortgageDeductible, 'Total interest paid', ['scheduleA.line8e']));

  // --- Gifts to Charity (Lines 11-14) ---

  // Resolve charitable amounts: prefer structured fields, fall back to legacy
  const charitableCash = itemized.charitableCash ?? itemized.charitableContributions ?? 0;
  const charitableNonCash = itemized.charitableNonCash ?? 0;
  const charitableCarryover = itemized.charitableCarryover ?? 0;

  const charResult = calculateCharitableDeduction(charitableCash, charitableNonCash, charitableCarryover, agi);

  items.push(lineItem('scheduleA.line11', Math.min(charitableCash, agi * taxRules.charitableLimits.cashPercentOfAGI),
    'Gifts by cash or check'));
  items.push(lineItem('scheduleA.line12', Math.min(charitableNonCash, agi * taxRules.charitableLimits.capitalGainPropertyPercentOfAGI),
    'Other than by cash or check'));
  if (charitableCarryover > 0) {
    items.push(lineItem('scheduleA.line13', Math.min(charitableCarryover, Math.max(0, agi * taxRules.charitableLimits.cashPercentOfAGI - charitableCash)),
      'Carryover from prior year'));
  }

  items.push(lineItem('scheduleA.line14', charResult.deductible, 'Total gifts to charity', ['scheduleA.line11', 'scheduleA.line12', 'scheduleA.line13']));

  if (charResult.wasLimited) {
    items.push(lineItem('scheduleA.line14.note', charResult.carryover,
      'Charitable contributions exceeding AGI limits — carryover to next year'));
  }

  // --- Other Itemized Deductions (Line 16) ---

  const otherDeductions = itemized.otherDeductions ?? 0;
  if (otherDeductions > 0) {
    items.push(lineItem('scheduleA.line16', otherDeductions, 'Other itemized deductions'));
  }

  // --- Total (Line 17) ---

  const total = deductibleMedical + saltDeductible + mortgageDeductible + charResult.deductible + otherDeductions;
  items.push(lineItem('scheduleA.line17', total, 'Total itemized deductions', ['scheduleA.line4', 'scheduleA.line7', 'scheduleA.line10', 'scheduleA.line14', 'scheduleA.line16']));

  return { formId: 'scheduleA', lineItems: items };
}
