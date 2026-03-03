import type { TaxpayerProfile, FilingStatus } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

function getByStatus(obj: Record<string, number>, filingStatus: string): number {
  return obj[filingStatus] ?? 0;
}

/**
 * Form 6251: Alternative Minimum Tax — Individuals (simplified).
 *
 * Computes AMT by:
 * 1. Starting with taxable income
 * 2. Adding back preference items (SALT deduction, etc.)
 * 3. Subtracting AMT exemption (with phaseout)
 * 4. Applying AMT rates (26%/28%)
 * 5. Comparing to regular tax — AMT = excess over regular tax
 */
export function calculateForm6251(
  profile: TaxpayerProfile,
  taxableIncome: number,
  regularTax: number,
  saltDeducted: number,
): FormResult {
  const items = [];
  const fs = profile.filingStatus;

  // Line 1: Taxable income
  items.push(lineItem('form6251.line1', taxableIncome, 'Taxable income'));

  // Line 2a: Add back state/local tax deduction (main AMT adjustment for most taxpayers)
  const addBack = saltDeducted;
  items.push(lineItem('form6251.line2a', addBack, 'State and local taxes added back'));

  // Line 7: AMTI (Alternative Minimum Taxable Income)
  const amti = taxableIncome + addBack;
  items.push(lineItem('form6251.line7', amti, 'Alternative minimum taxable income'));

  // Exemption with phaseout
  const baseExemption = getByStatus(taxRules.amt.exemption, fs);
  const phaseoutStart = getByStatus(taxRules.amt.phaseoutStart, fs);
  let exemption = baseExemption;
  if (amti > phaseoutStart) {
    const reduction = (amti - phaseoutStart) * 0.25;
    exemption = Math.max(0, baseExemption - reduction);
  }
  items.push(lineItem('form6251.exemption', exemption, 'AMT exemption'));

  // AMTI minus exemption
  const amtBase = Math.max(0, amti - exemption);

  if (amtBase <= 0) {
    return { formId: 'form6251', lineItems: items };
  }

  // AMT rates: 26% up to threshold, 28% above
  const amtRates = taxRules.amt.rates;
  const threshold = amtRates[1].threshold;
  let tentativeMinTax = 0;
  if (amtBase <= threshold) {
    tentativeMinTax = amtBase * amtRates[0].rate;
  } else {
    tentativeMinTax = threshold * amtRates[0].rate + (amtBase - threshold) * amtRates[1].rate;
  }

  items.push(lineItem('form6251.tentativeMinTax', tentativeMinTax, 'Tentative minimum tax'));

  // AMT = tentative minimum tax - regular tax (if positive)
  const amt = Math.max(0, Math.round((tentativeMinTax - regularTax) * 100) / 100);
  items.push(lineItem('form6251.amt', amt, 'Alternative minimum tax'));

  return { formId: 'form6251', lineItems: items };
}
