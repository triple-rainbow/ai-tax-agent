import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Command, getCurrentTaskInput } from '@langchain/langgraph';
import type { RunnableConfig } from '@langchain/core/runnables';
import type { TaxpayerProfile, Income, ItemizedDeductions } from '../models/taxpayer-profile.js';
import {
  AddressSchema,
  PersonInfoSchema,
  FilingStatusSchema,
  DependentSchema,
  ItemizedDeductionsSchema,
  EstimatedPaymentsSchema,
} from '../models/taxpayer-profile.js';
import {
  W2DataSchema,
  Interest1099DataSchema,
  Dividend1099DataSchema,
  SelfEmploymentDataSchema,
  CapitalGainsDataSchema,
  Distribution1099RDataSchema,
  SSA1099DataSchema,
  Mortgage1098DataSchema,
  HSADataSchema,
  Section1256DataSchema,
  ChildCareDataSchema,
  DepreciationDataSchema,
  HomeOfficeDataSchema,
  SEHealthInsuranceDataSchema,
  Form8606DataSchema,
} from '../models/tax-documents.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getProfile(): Partial<TaxpayerProfile> {
  const state = getCurrentTaskInput<{ taxpayerProfile: Partial<TaxpayerProfile> }>();
  return state?.taxpayerProfile ?? {};
}

function ensureIncome(profile: Partial<TaxpayerProfile>): Income {
  return profile.income ?? {
    wages: [], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [],
  };
}

function mergeItemizedDeductions(
  profile: Partial<TaxpayerProfile>,
  itemized: ItemizedDeductions,
) {
  const existing = profile.deductions?.strategy === 'itemized'
    ? profile.deductions.itemized
    : {};

  return {
    ...existing,
    ...itemized,
  };
}

/** Build a Command that updates the taxpayer profile and sends a ToolMessage. */
function profileCommand(
  updated: Partial<TaxpayerProfile>,
  message: string,
  config: RunnableConfig,
): Command {
  return new Command({
    update: {
      taxpayerProfile: updated,
      messages: [{
        role: 'tool' as const,
        content: message,
        tool_call_id: (config as any).toolCall?.id,
      }],
    },
  });
}

// ---------------------------------------------------------------------------
// addW2
// ---------------------------------------------------------------------------

export const addW2Tool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const income = ensureIncome(profile);
    income.wages = [...income.wages, data];
    const updated = { ...profile, income };
    return profileCommand(updated, `Added W-2 from ${data.employer.name}: $${data.wages.toLocaleString()} wages, $${data.federalWithheld.toLocaleString()} withheld.`, config);
  },
  {
    name: 'addW2',
    description: 'Add a W-2 wage statement to the taxpayer profile.',
    schema: z.object({
      data: W2DataSchema.describe('W-2 data with employer, employee, wages, withholding, etc.'),
    }),
  },
);

// ---------------------------------------------------------------------------
// add1099INT
// ---------------------------------------------------------------------------

export const add1099INTTool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const income = ensureIncome(profile);
    income.interest = [...income.interest, data];
    const updated = { ...profile, income };
    return profileCommand(updated, `Added 1099-INT from ${data.payerName}: $${data.interestIncome.toLocaleString()} interest income.`, config);
  },
  {
    name: 'add1099INT',
    description: 'Add a 1099-INT interest income statement to the taxpayer profile.',
    schema: z.object({
      data: Interest1099DataSchema.describe('1099-INT data with payer name and interest income'),
    }),
  },
);

// ---------------------------------------------------------------------------
// add1099DIV
// ---------------------------------------------------------------------------

export const add1099DIVTool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const income = ensureIncome(profile);
    income.dividends = [...income.dividends, data];
    const updated = { ...profile, income };
    return profileCommand(updated, `Added 1099-DIV from ${data.payerName}: $${data.ordinaryDividends.toLocaleString()} ordinary dividends.`, config);
  },
  {
    name: 'add1099DIV',
    description: 'Add a 1099-DIV dividend income statement to the taxpayer profile.',
    schema: z.object({
      data: Dividend1099DataSchema.describe('1099-DIV data with payer name and dividend amounts'),
    }),
  },
);

// ---------------------------------------------------------------------------
// add1099NEC
// ---------------------------------------------------------------------------

export const add1099NECTool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const income = ensureIncome(profile);
    income.selfEmployment = [...income.selfEmployment, data];
    const updated = { ...profile, income };
    return profileCommand(updated, `Added 1099-NEC from ${data.payerName}: $${data.nonemployeeCompensation.toLocaleString()} self-employment income.`, config);
  },
  {
    name: 'add1099NEC',
    description: 'Add a 1099-NEC self-employment income statement to the taxpayer profile.',
    schema: z.object({
      data: SelfEmploymentDataSchema.describe('1099-NEC data with payer name and compensation'),
    }),
  },
);

// ---------------------------------------------------------------------------
// add1099B
// ---------------------------------------------------------------------------

export const add1099BTool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const income = ensureIncome(profile);
    income.capitalGains = [...income.capitalGains, data];
    const updated = { ...profile, income };
    const txCount = data.transactions.length;
    return profileCommand(updated, `Added 1099-B with ${txCount} capital gain transaction(s).`, config);
  },
  {
    name: 'add1099B',
    description: 'Add a 1099-B capital gains statement to the taxpayer profile.',
    schema: z.object({
      data: CapitalGainsDataSchema.describe('1099-B data with array of capital gain transactions'),
    }),
  },
);

// ---------------------------------------------------------------------------
// add1099R
// ---------------------------------------------------------------------------

export const add1099RTool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const income = ensureIncome(profile);
    if (data.isIRA) {
      income.iraDistributions = [...(income.iraDistributions ?? []), data];
    } else {
      income.pensionAnnuities = [...(income.pensionAnnuities ?? []), data];
    }
    const updated = { ...profile, income };
    const kind = data.isIRA ? 'IRA distribution' : 'pension/annuity';
    return profileCommand(updated, `Added 1099-R from ${data.payerName}: $${data.grossDistribution.toLocaleString()} ${kind}.`, config);
  },
  {
    name: 'add1099R',
    description: 'Add a 1099-R distribution (IRA or pension/annuity) to the taxpayer profile.',
    schema: z.object({
      data: Distribution1099RDataSchema.describe('1099-R data with payer, distribution amount, and IRA flag'),
    }),
  },
);

// ---------------------------------------------------------------------------
// addSSA1099
// ---------------------------------------------------------------------------

export const addSSA1099Tool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const income = ensureIncome(profile);
    income.socialSecurity = [...(income.socialSecurity ?? []), data];
    const updated = { ...profile, income };
    return profileCommand(updated, `Added SSA-1099: $${data.totalBenefits.toLocaleString()} Social Security benefits.`, config);
  },
  {
    name: 'addSSA1099',
    description: 'Add an SSA-1099 Social Security benefits statement to the taxpayer profile.',
    schema: z.object({
      data: SSA1099DataSchema.describe('SSA-1099 data with total benefits and voluntary withholding'),
    }),
  },
);

// ---------------------------------------------------------------------------
// add1098 (Mortgage Interest Statement)
// ---------------------------------------------------------------------------

export const add1098Tool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const deductions = profile.deductions ?? { strategy: 'itemized' as const, itemized: {} };
    const itemized = deductions.strategy === 'itemized' ? deductions.itemized : {};
    const mortgages = [...(itemized.mortgages ?? []), data];
    const updated = {
      ...profile,
      deductions: {
        strategy: 'itemized' as const,
        itemized: { ...itemized, mortgages },
      },
    };
    return profileCommand(
      updated,
      `Added Form 1098 from ${data.lenderName}: $${data.mortgageInterestReceived.toLocaleString()} interest, $${data.outstandingPrincipal.toLocaleString()} outstanding principal (originated ${data.originationDate}).`,
      config,
    );
  },
  {
    name: 'add1098',
    description: 'Add a Form 1098 mortgage interest statement to the taxpayer profile. Include Box 1 (interest), Box 2 (outstanding principal), the loan origination date, and refinance history when relevant.',
    schema: z.object({
      data: Mortgage1098DataSchema.describe('Form 1098 data with lender, interest, principal, origination date, and optional refinance carryover details'),
    }),
  },
);

// ---------------------------------------------------------------------------
// setFilingStatus
// ---------------------------------------------------------------------------

export const setFilingStatusTool = tool(
  async ({ filingStatus }, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = { ...profile, filingStatus };
    return profileCommand(updated, `Filing status set to "${filingStatus}".`, config);
  },
  {
    name: 'setFilingStatus',
    description: 'Set the filing status for the tax return.',
    schema: z.object({
      filingStatus: FilingStatusSchema.describe('Filing status: single, married-filing-jointly, married-filing-separately, head-of-household, or qualifying-surviving-spouse'),
    }),
  },
);

// ---------------------------------------------------------------------------
// setTaxpayerInfo
// ---------------------------------------------------------------------------

const TaxpayerInfoInputSchema = z.object({
  taxpayer: PersonInfoSchema.describe('Primary taxpayer: firstName, lastName, dateOfBirth, address, optional ssn/isOver65/isBlind'),
  spouse: PersonInfoSchema.optional().describe('Spouse info (required for married filing statuses)'),
});

export const setTaxpayerInfoTool = tool(
  async ({ taxpayer, spouse }, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = { ...profile, taxpayer, spouse };
    const names = [taxpayer.firstName];
    if (spouse) names.push(spouse.firstName);
    return profileCommand(updated, `Taxpayer info set for ${names.join(' and ')}.`, config);
  },
  {
    name: 'setTaxpayerInfo',
    description: 'Set the primary taxpayer (and optional spouse) personal information.',
    schema: TaxpayerInfoInputSchema,
  },
);

// ---------------------------------------------------------------------------
// setDependents
// ---------------------------------------------------------------------------

export const setDependentsTool = tool(
  async ({ dependents }, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = { ...profile, dependents };
    return profileCommand(updated, `Set ${dependents.length} dependent(s): ${dependents.map(d => d.firstName).join(', ') || 'none'}.`, config);
  },
  {
    name: 'setDependents',
    description: 'Set the list of dependents for the tax return. Replaces any previously set dependents.',
    schema: z.object({
      dependents: z.array(DependentSchema).describe('Array of dependents with firstName, lastName, dateOfBirth, relationship, hasRequiredSSN, and optional Form 1040 detail flags for whether they lived with the taxpayer more than half the year, lived in the U.S. more than half the year, were a full-time student, or were permanently and totally disabled'),
    }),
  },
);

// ---------------------------------------------------------------------------
// setStandardDeduction
// ---------------------------------------------------------------------------

export const setStandardDeductionTool = tool(
  async (_input, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = { ...profile, deductions: { strategy: 'standard' as const } };
    return profileCommand(updated, 'Deduction strategy set to standard deduction.', config);
  },
  {
    name: 'setStandardDeduction',
    description: 'Choose the standard deduction for the tax return.',
    schema: z.object({}),
  },
);

// ---------------------------------------------------------------------------
// setItemizedDeductions
// ---------------------------------------------------------------------------

export const setItemizedDeductionsTool = tool(
  async ({ itemized }, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = {
      ...profile,
      deductions: {
        strategy: 'itemized' as const,
        itemized: mergeItemizedDeductions(profile, itemized),
      },
    };
    const parts: string[] = [];
    if (itemized.medicalExpenses) parts.push(`medical: $${itemized.medicalExpenses.toLocaleString()}`);
    if (itemized.stateAndLocalTaxes) parts.push(`SALT: $${itemized.stateAndLocalTaxes.toLocaleString()}`);
    if (itemized.mortgageInterest) parts.push(`mortgage: $${itemized.mortgageInterest.toLocaleString()}`);
    if (itemized.charitableContributions) parts.push(`charity: $${itemized.charitableContributions.toLocaleString()}`);
    if (itemized.otherDeductions) parts.push(`other: $${itemized.otherDeductions.toLocaleString()}`);
    return profileCommand(updated, `Itemized deductions set: ${parts.join(', ') || 'none'}.`, config);
  },
  {
    name: 'setItemizedDeductions',
    description: 'Choose itemized deductions and set the amounts. Use the canonical field names: medicalExpenses, stateAndLocalTaxes, mortgageInterest, charitableContributions, otherDeductions.',
    schema: z.object({
      itemized: ItemizedDeductionsSchema.describe('Itemized deduction amounts'),
    }),
  },
);

// ---------------------------------------------------------------------------
// setEstimatedPayments
// ---------------------------------------------------------------------------

export const setEstimatedPaymentsTool = tool(
  async ({ estimatedPayments }, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = { ...profile, estimatedPayments };
    const total = (estimatedPayments.q1 ?? 0) + (estimatedPayments.q2 ?? 0)
      + (estimatedPayments.q3 ?? 0) + (estimatedPayments.q4 ?? 0)
      + (estimatedPayments.priorYearOverpayment ?? 0);
    const parts = [`$${total.toLocaleString()} total payments/credits`];
    if (estimatedPayments.priorYearTax != null) {
      parts.push(`prior-year tax $${estimatedPayments.priorYearTax.toLocaleString()}`);
    }
    if (estimatedPayments.priorYearAGI != null) {
      parts.push(`prior-year AGI $${estimatedPayments.priorYearAGI.toLocaleString()}`);
    }
    if (estimatedPayments.priorYearReturnWasFullYear === false) {
      parts.push('prior-year return was not a full 12-month year');
    }
    return profileCommand(updated, `Estimated payments set: ${parts.join(', ')}.`, config);
  },
  {
    name: 'setEstimatedPayments',
    description: 'Set estimated tax payments and prior-year safe-harbor details used for the estimated tax penalty calculation.',
    schema: z.object({
      estimatedPayments: EstimatedPaymentsSchema.describe('Estimated payments: q1, q2, q3, q4, priorYearOverpayment, and optional priorYearTax / priorYearAGI / priorYearReturnWasFullYear for Form 2210 safe harbor'),
    }),
  },
);

// ---------------------------------------------------------------------------
// addHSA (Health Savings Account)
// ---------------------------------------------------------------------------

export const addHSATool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = { ...profile, hsa: data };
    const parts = [`${data.coverageType} coverage`, `$${data.contributions.toLocaleString()} your contributions`];
    if (data.employerContributions) parts.push(`$${data.employerContributions.toLocaleString()} employer contributions`);
    if (data.distributions) parts.push(`$${data.distributions.toLocaleString()} distributions`);
    return profileCommand(updated, `HSA data set: ${parts.join(', ')}.`, config);
  },
  {
    name: 'addHSA',
    description: 'Add Health Savings Account (HSA) data to the taxpayer profile. Include coverage type, contributions, employer contributions, distributions, and qualified expenses.',
    schema: z.object({
      data: HSADataSchema.describe('HSA data: coverageType (self-only/family), contributions, employerContributions, distributions, qualifiedExpenses, isOver55'),
    }),
  },
);

// ---------------------------------------------------------------------------
// addSection1256 (Section 1256 Contracts — Form 6781)
// ---------------------------------------------------------------------------

export const addSection1256Tool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = { ...profile, section1256: data };
    const totalGainLoss = data.contracts.reduce((sum, c) => sum + c.gainOrLoss, 0);
    return profileCommand(updated, `Section 1256 contracts added: ${data.contracts.length} contract(s), net gain/loss $${totalGainLoss.toLocaleString()}.`, config);
  },
  {
    name: 'addSection1256',
    description: 'Add Section 1256 contracts (regulated futures, foreign currency contracts, non-equity options) to the taxpayer profile for Form 6781. Gains are split 60% long-term / 40% short-term.',
    schema: z.object({
      data: Section1256DataSchema.describe('Section 1256 data: contracts array (description, gainOrLoss), optional form1099BAdjustment and netSectionLossElection'),
    }),
  },
);

// ---------------------------------------------------------------------------
// addChildCare (Form 2441)
// ---------------------------------------------------------------------------

export const addChildCareTool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = { ...profile, childCare: data };
    const totalExpenses = data.qualifyingPersons.reduce((sum, qp) => sum + qp.qualifiedExpenses, 0);
    const names = data.qualifyingPersons.map(qp => qp.name).join(', ');
    return profileCommand(updated, `Child/dependent care data set: ${data.qualifyingPersons.length} qualifying person(s) (${names}), $${totalExpenses.toLocaleString()} qualified expenses, ${data.providers.length} provider(s).`, config);
  },
  {
    name: 'addChildCare',
    description: 'Add child and dependent care expense data (Form 2441) to the taxpayer profile. Include care providers (name, address, EIN, amount paid) and qualifying persons (name, qualified expenses). Also include any employer-provided dependent care benefits (W-2 box 10).',
    schema: z.object({
      data: ChildCareDataSchema.describe('Child care data: providers array, qualifyingPersons array, optional dependentCareBenefits'),
    }),
  },
);

// ---------------------------------------------------------------------------
// addDepreciation (Form 4562)
// ---------------------------------------------------------------------------

export const addDepreciationTool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = { ...profile, depreciation: data };
    const assetCount = data.assets?.length ?? 0;
    const amortCount = data.amortization?.length ?? 0;
    const sec179 = data.totalSection179Elected ?? 0;
    const parts = [`${assetCount} asset(s)`];
    if (sec179 > 0) parts.push(`$${sec179.toLocaleString()} Section 179`);
    if (data.specialAllowance) parts.push(`$${data.specialAllowance.toLocaleString()} bonus depreciation`);
    if (amortCount > 0) parts.push(`${amortCount} amortization item(s)`);
    return profileCommand(updated, `Depreciation data set (Form 4562): ${parts.join(', ')}.`, config);
  },
  {
    name: 'addDepreciation',
    description: 'Add depreciation and amortization data (Form 4562) to the taxpayer profile. Include depreciable assets with cost, recovery period, method, and current year depreciation. Also include Section 179 elections, bonus depreciation, and amortization items.',
    schema: z.object({
      data: DepreciationDataSchema.describe('Depreciation data: assets array, amortization array, totalSection179Elected, specialAllowance, attachedTo'),
    }),
  },
);

// ---------------------------------------------------------------------------
// addHomeOffice (Form 8829)
// ---------------------------------------------------------------------------

export const addHomeOfficeTool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = { ...profile, homeOffice: data };
    const pct = Math.round(data.homeOfficeSqFt / data.totalHomeSqFt * 10000) / 100;
    return profileCommand(updated, `Home office data set (Form 8829): ${data.homeOfficeSqFt} sq ft of ${data.totalHomeSqFt} sq ft (${pct}% business use).`, config);
  },
  {
    name: 'addHomeOffice',
    description: 'Add home office expense data (Form 8829) to the taxpayer profile. Include square footage (office and total home), direct and indirect expenses (mortgage interest, taxes, insurance, utilities, rent, repairs), home cost/basis for depreciation, and any prior year carryovers.',
    schema: z.object({
      data: HomeOfficeDataSchema.describe('Home office data: homeOfficeSqFt, totalHomeSqFt, directExpenses, indirectExpenses, homeCostOrBasis, landValue, dateFirstUsedForBusiness'),
    }),
  },
);

// ---------------------------------------------------------------------------
// addSEHealthInsurance (Form 7206)
// ---------------------------------------------------------------------------

export const addSEHealthInsuranceTool = tool(
  async ({ data }, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = { ...profile, seHealthInsurance: data };
    const total = data.premiumsPaid + (data.longTermCarePremiums ?? 0);
    return profileCommand(updated, `Self-employed health insurance data set (Form 7206): $${total.toLocaleString()} in premiums.`, config);
  },
  {
    name: 'addSEHealthInsurance',
    description: 'Add self-employed health insurance premium data (Form 7206) to the taxpayer profile. The deduction is limited to net self-employment income and flows to Schedule 1, line 17.',
    schema: z.object({
      data: SEHealthInsuranceDataSchema.describe('SE health insurance: premiumsPaid, optional longTermCarePremiums, monthsEligible, monthsWithEmployerPlan, sCorpWages'),
    }),
  },
);

// ---------------------------------------------------------------------------
// addForm8606Data (Nondeductible IRAs / Roth conversions / Roth distributions)
// ---------------------------------------------------------------------------

export const addForm8606DataTool = tool(
  async ({ person = 'taxpayer', data }, config: RunnableConfig) => {
    const profile = getProfile();
    const existingPersonData = profile.form8606?.[person] ?? {};
    const updated = {
      ...profile,
      form8606: {
        ...(profile.form8606 ?? {}),
        [person]: {
          ...existingPersonData,
          ...data,
        },
      },
    };
    const parts: string[] = [];
    if (data.nondeductibleTraditionalContributions) {
      parts.push(`$${data.nondeductibleTraditionalContributions.toLocaleString()} nondeductible traditional IRA contributions`);
    }
    if (data.traditionalToRothConversions) {
      parts.push(`$${data.traditionalToRothConversions.toLocaleString()} Roth conversions`);
    }
    if (data.rothIRADistributions) {
      parts.push(`$${data.rothIRADistributions.toLocaleString()} Roth IRA distributions`);
    }
    return profileCommand(
      updated,
      `Form 8606 data set for the ${person}: ${parts.join(', ') || 'IRA basis/distribution details saved'}.`,
      config,
    );
  },
  {
    name: 'addForm8606Data',
    description: 'Add Form 8606 data for one person at a time. For married filers, call separately for taxpayer and spouse because each spouse who needs Form 8606 must file their own copy.',
    schema: z.object({
      person: z.enum(['taxpayer', 'spouse']).optional().describe('Which person this Form 8606 data belongs to. Defaults to taxpayer.'),
      data: Form8606DataSchema.describe('Form 8606 data: nondeductible traditional IRA contributions, prior basis, year-end IRA value, conversions, Roth distribution basis, and related amounts'),
    }),
  },
);

// ---------------------------------------------------------------------------
// addMiscData — catch-all for less common document types
// ---------------------------------------------------------------------------

export const addMiscDataTool = tool(
  async ({ key, data }, config: RunnableConfig) => {
    const profile = getProfile();
    const updated = { ...profile, [key]: data };
    return profileCommand(updated, `Added miscellaneous data under key "${key}".`, config);
  },
  {
    name: 'addMiscData',
    description: 'Add miscellaneous data to the profile for document types not covered by other tools (e.g., educationExpenses, schedule1A). Use a descriptive key name.',
    schema: z.object({
      key: z.string().describe('Profile key to store data under (e.g., "educationExpenses", "schedule1A")'),
      data: z.any().describe('The data object to store'),
    }),
  },
);

// ---------------------------------------------------------------------------
// Export all profile tools as an array for easy registration
// ---------------------------------------------------------------------------

export const profileTools = [
  addW2Tool,
  add1099INTTool,
  add1099DIVTool,
  add1099NECTool,
  add1099BTool,
  add1099RTool,
  addSSA1099Tool,
  add1098Tool,
  setFilingStatusTool,
  setTaxpayerInfoTool,
  setDependentsTool,
  setStandardDeductionTool,
  setItemizedDeductionsTool,
  setEstimatedPaymentsTool,
  addHSATool,
  addSection1256Tool,
  addChildCareTool,
  addDepreciationTool,
  addHomeOfficeTool,
  addSEHealthInsuranceTool,
  addForm8606DataTool,
  addMiscDataTool,
];
