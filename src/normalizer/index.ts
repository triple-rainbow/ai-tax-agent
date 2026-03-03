import type { LLMProvider } from '../llm/provider.js';
import type { TaxpayerProfile, FilingStatus } from '../models/taxpayer-profile.js';
import { buildInitialProfile, type ParsedDocument, type PartialProfile } from './profile-builder.js';
import { generateQuestions } from './questions.js';
import { compareFilingStatuses, compareDeductionStrategies } from './optimizer.js';

export { buildInitialProfile, type ParsedDocument, type PartialProfile } from './profile-builder.js';
export { generateQuestions, type Question } from './questions.js';
export { compareFilingStatuses, compareDeductionStrategies } from './optimizer.js';
export type { FilingStatusOption, DeductionOption } from './optimizer.js';

type AskUser = (question: string, choices?: string[]) => Promise<string>;

/**
 * Determines which filing statuses a taxpayer is eligible for.
 */
function getEligibleStatuses(profile: PartialProfile): FilingStatus[] {
  const hasSpouse = !!profile.spouse;
  if (hasSpouse) {
    return ['married-filing-jointly', 'married-filing-separately'];
  }
  // Single filer — could be single or head-of-household
  return ['single', 'head-of-household'];
}

/**
 * Orchestrates the full normalization pipeline:
 * 1. Build initial profile from parsed documents
 * 2. Ask user for missing fields
 * 3. If multiple filing statuses eligible, run optimizer and ask user
 * 4. Run deduction optimizer and ask user
 * 5. Return finalized TaxpayerProfile
 */
export async function normalizeProfile(
  parsedDocs: ParsedDocument[],
  llm: LLMProvider,
  askUser: AskUser,
): Promise<TaxpayerProfile> {
  // Step 1: Build initial profile
  const partial = buildInitialProfile(parsedDocs);
  const wageCount = partial.income.wages.length;
  const interestCount = partial.income.interest.length;
  const dividendCount = partial.income.dividends.length;
  const seCount = partial.income.selfEmployment.length;
  const cgCount = partial.income.capitalGains.length;
  const epCount = partial.estimatedPayments ? Object.values(partial.estimatedPayments).filter((v) => v !== undefined).length : 0;
  console.log(`  Income sources: ${wageCount} W-2(s), ${interestCount} 1099-INT(s), ${dividendCount} 1099-DIV(s), ${seCount} 1099-NEC(s), ${cgCount} 1099-B(s)`);
  if (epCount > 0) {
    const ep = partial.estimatedPayments!;
    const totalEP = (ep.q1 ?? 0) + (ep.q2 ?? 0) + (ep.q3 ?? 0) + (ep.q4 ?? 0);
    console.log(`  Estimated payments: ${epCount} quarter(s), total $${totalEP.toLocaleString()}`);
  }
  if (partial.taxpayer?.firstName) {
    console.log(`  Taxpayer name (from documents): ${partial.taxpayer.firstName} ${partial.taxpayer.lastName ?? ''}`);
  }
  if (partial.missingFields.length > 0) {
    console.log(`  Missing fields: ${partial.missingFields.join(', ')}`);
  }

  // Step 2: Generate questions and ask user for missing fields
  const questions = await generateQuestions(partial.missingFields, llm);
  console.log(`  Asking ${questions.length} question(s)...`);
  console.log('');

  for (const q of questions) {
    const answer = await askUser(q.question, q.choices);

    // Apply answer to the partial profile
    switch (q.field) {
      case 'filingStatus':
        partial.filingStatus = answer;
        break;
      case 'taxpayer.firstName':
        if (!partial.taxpayer) partial.taxpayer = {};
        partial.taxpayer.firstName = answer;
        break;
      case 'taxpayer.lastName':
        if (!partial.taxpayer) partial.taxpayer = {};
        partial.taxpayer.lastName = answer;
        break;
      case 'taxpayer': {
        const nameParts = answer.trim().split(/\s+/);
        partial.taxpayer = {
          firstName: nameParts[0] || '',
          lastName: nameParts.slice(1).join(' ') || '',
        };
        break;
      }
      default:
        break;
    }
  }

  // Step 3: If multiple filing statuses are eligible, run optimizer
  const eligibleStatuses = getEligibleStatuses(partial);
  if (partial.filingStatus) {
    console.log(`\n  Filing status selected: ${partial.filingStatus}`);
  }
  if (eligibleStatuses.length > 1 && !partial.filingStatus) {
    console.log(`\n  Running filing status optimizer (eligible: ${eligibleStatuses.join(', ')})...`);
    const comparison = compareFilingStatuses(partial as any, eligibleStatuses);
    const statusChoices = comparison.map(
      opt => `${opt.filingStatus} (tax: $${opt.totalTax.toLocaleString()}, ${opt.totalRefundOrOwed >= 0 ? 'refund' : 'owed'}: $${Math.abs(opt.totalRefundOrOwed).toLocaleString()})`,
    );
    const answer = await askUser(
      'Based on our analysis, here are your filing status options ranked by lowest tax. Which do you prefer?',
      statusChoices,
    );
    // Extract filing status from the answer
    const chosen = comparison.find(opt => answer.includes(opt.filingStatus));
    partial.filingStatus = chosen?.filingStatus ?? eligibleStatuses[0];
  }

  // Step 4: Run deduction optimizer if itemized data exists
  const profileForDeductions = {
    ...partial,
    filingStatus: partial.filingStatus ?? 'single',
    taxpayer: partial.taxpayer ?? { firstName: '', lastName: '', ssn: '', dateOfBirth: '', address: { street: '', city: '', state: '', zip: '' } },
  } as TaxpayerProfile & { deductions: { itemized?: Record<string, number> } };

  const hasItemizedData = (partial.deductions as any)?.itemized;
  if (hasItemizedData) {
    console.log(`  Running deduction optimizer (standard vs. itemized)...`);
    const deductionOptions = compareDeductionStrategies(profileForDeductions);
    const deductionChoices = deductionOptions.map(
      opt => `${opt.strategy} (tax: $${opt.totalTax.toLocaleString()}, ${opt.totalRefundOrOwed >= 0 ? 'refund' : 'owed'}: $${Math.abs(opt.totalRefundOrOwed).toLocaleString()})`,
    );
    const answer = await askUser(
      'Here are your deduction options ranked by lowest tax:',
      deductionChoices,
    );
    const chosen = deductionOptions.find(opt => answer.includes(opt.strategy));
    if (chosen?.strategy === 'itemized') {
      (partial as any).deductions = {
        strategy: 'itemized',
        itemized: hasItemizedData,
      };
    } else {
      partial.deductions = { strategy: 'standard' };
    }
  }

  console.log(`  Deduction strategy: ${partial.deductions.strategy}`);

  // Step 5: Return finalized profile
  return {
    taxYear: partial.taxYear,
    filingStatus: (partial.filingStatus ?? 'single') as FilingStatus,
    taxpayer: partial.taxpayer as any,
    spouse: partial.spouse as any,
    dependents: partial.dependents ?? [],
    income: partial.income,
    ...(partial.estimatedPayments ? { estimatedPayments: partial.estimatedPayments } : {}),
    deductions: partial.deductions as any,
  } as TaxpayerProfile;
}
