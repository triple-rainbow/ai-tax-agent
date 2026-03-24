import { z } from 'zod';

// --- W-2 ---

export const W2Box12Schema = z.object({
  code: z.string(),   // e.g. "D", "W", "DD", "E", "G", "AA", "BB"
  amount: z.number(),
});

export const W2DataSchema = z.object({
  employer: z.object({
    name: z.string(),
    ein: z.string(),
    address: z.string(),
  }),
  employee: z.object({
    name: z.string(),
    ssn: z.string().optional(),
    address: z.string(),
  }),
  wages: z.number(),                 // Box 1
  federalWithheld: z.number(),      // Box 2
  socialSecurityWages: z.number(),   // Box 3
  socialSecurityTax: z.number(),     // Box 4
  medicareWages: z.number(),         // Box 5
  medicareTax: z.number(),           // Box 6
  socialSecurityTips: z.number().optional(),       // Box 7
  allocatedTips: z.number().optional(),            // Box 8
  dependentCareBenefits: z.number().optional(),    // Box 10
  nonqualifiedPlans: z.number().optional(),        // Box 11
  box12: z.array(W2Box12Schema).optional(),        // Box 12 (codes D, W, DD, etc.)
  statutoryEmployee: z.boolean().optional(),       // Box 13
  retirementPlan: z.boolean().optional(),          // Box 13
  thirdPartySickPay: z.boolean().optional(),       // Box 13
  other: z.string().optional(),                    // Box 14
  stateWages: z.number().optional(),
  stateWithheld: z.number().optional(),
  // Raw box-level scan: preserves everything the LLM reads from the form
  // so no data is lost even if a typed field is missing above.
  // Keys are box labels (e.g. "1", "2", "10", "12a", "12b", "13", "14").
  rawBoxes: z.object({}).catchall(z.string()).optional(),
});

export type W2Data = z.infer<typeof W2DataSchema>;

// --- 1099-INT ---

export const Interest1099DataSchema = z.object({
  payerName: z.string(),
  interestIncome: z.number(),
  earlyWithdrawalPenalty: z.number().optional(),
  federalWithheld: z.number().optional(),
  rawBoxes: z.object({}).catchall(z.string()).optional(),
});

export type Interest1099Data = z.infer<typeof Interest1099DataSchema>;

// --- 1099-DIV ---

export const Dividend1099DataSchema = z.object({
  payerName: z.string(),
  ordinaryDividends: z.number(),
  qualifiedDividends: z.number().optional(),
  capitalGainDistributions: z.number().optional(),
  federalWithheld: z.number().optional(),
  rawBoxes: z.object({}).catchall(z.string()).optional(),
});

export type Dividend1099Data = z.infer<typeof Dividend1099DataSchema>;

// --- 1099-NEC ---

export const SelfEmploymentDataSchema = z.object({
  payerName: z.string(),
  nonemployeeCompensation: z.number(),
  federalWithheld: z.number().optional(),
  rawBoxes: z.object({}).catchall(z.string()).optional(),
});

export type SelfEmploymentData = z.infer<typeof SelfEmploymentDataSchema>;

// --- 1099-B ---

export const CapitalGainTransactionSchema = z.object({
  description: z.string(),
  dateAcquired: z.string(),
  dateSold: z.string(),
  proceeds: z.number(),
  costBasis: z.number(),
  gainLoss: z.number(),
  shortOrLongTerm: z.enum(['short', 'long']),
});

export const CapitalGainsDataSchema = z.object({
  transactions: z.array(CapitalGainTransactionSchema),
  rawBoxes: z.object({}).catchall(z.string()).optional(),
});

export type CapitalGainsData = z.infer<typeof CapitalGainsDataSchema>;

// --- 1099-R (IRA/Pension Distributions) ---

export const Distribution1099RDataSchema = z.object({
  payerName: z.string(),
  recipientName: z.string().optional(),
  grossDistribution: z.number(),        // Box 1
  taxableAmount: z.number().optional(),  // Box 2a (if determined)
  taxableAmountNotDetermined: z.boolean().optional(), // Box 2b
  distributionCode: z.string().optional(), // Box 7
  isIRA: z.boolean().optional(),         // true for IRA, false for pension/annuity
  iraType: z.enum(['traditional', 'roth']).optional(), // When known, identify the IRA subtype
  convertedToRoth: z.boolean().optional(), // True if this IRA distribution was converted to a Roth IRA
  recipient: z.enum(['taxpayer', 'spouse']).optional(), // Use when the filer explicitly identifies which spouse owns the IRA
  employeeContributions: z.number().optional(), // Cost basis for simplified method
  federalWithheld: z.number().optional(),
  rawBoxes: z.object({}).catchall(z.string()).optional(),
});

export type Distribution1099RData = z.infer<typeof Distribution1099RDataSchema>;

// --- SSA-1099 (Social Security Benefits) ---

export const SSA1099DataSchema = z.object({
  totalBenefits: z.number(),             // Box 5: Net benefits
  voluntaryWithheld: z.number().optional(), // Box 6: Voluntary federal tax withheld
  rawBoxes: z.object({}).catchall(z.string()).optional(),
});

export type SSA1099Data = z.infer<typeof SSA1099DataSchema>;

// --- 1098 (Mortgage Interest Statement) ---

export const Mortgage1098DataSchema = z.object({
  lenderName: z.string(),
  mortgageInterestReceived: z.number(),     // Box 1
  outstandingPrincipal: z.number(),         // Box 2
  originationDate: z.string(),             // To determine $750K vs $1M limit
  mortgagePoints: z.number().optional(),   // Box 6
  isRefinance: z.boolean().optional(),
  refinancedFromOriginationDate: z.string().optional(), // Original acquisition debt date when current loan is a refinance
  refinancedFromOutstandingPrincipal: z.number().optional(), // Old loan payoff balance immediately before refinance
  propertyAddress: z.string().optional(),
  loanProceedsUsedToBuyBuildImprove: z.boolean().optional(), // For line 8 checkbox
  rawBoxes: z.object({}).catchall(z.string()).optional(),
});

export type Mortgage1098Data = z.infer<typeof Mortgage1098DataSchema>;

// --- 1098-T (Tuition Statement) ---

export const Tuition1098TDataSchema = z.object({
  institutionName: z.string(),
  qualifiedExpenses: z.number(),         // Box 1: Payments received
  scholarships: z.number().optional(),   // Box 5: Scholarships/grants
  studentName: z.string().optional(),
  yearOfStudy: z.number().optional(),    // 1-5 for AOTC eligibility
  isHalfTime: z.boolean().optional(),    // At least half-time student
  rawBoxes: z.object({}).catchall(z.string()).optional(),
});

export type Tuition1098TData = z.infer<typeof Tuition1098TDataSchema>;

// --- 1040-ES (Estimated Tax Payment Voucher) ---

export const EstimatedPayment1040ESDataSchema = z.object({
  taxYear: z.number(),
  quarter: z.number().min(1).max(4),            // Q1-Q4
  paymentAmount: z.number(),
  rawBoxes: z.object({}).catchall(z.string()).optional(),
});

export type EstimatedPayment1040ESData = z.infer<typeof EstimatedPayment1040ESDataSchema>;

// --- Prior Return ---

export const PriorReturnDataSchema = z.object({
  taxYear: z.number(),
  agi: z.number(),
  totalTax: z.number(),
  totalWithheld: z.number(),
  refundOrOwed: z.number(),
  rawBoxes: z.object({}).catchall(z.string()).optional(),
});

export type PriorReturnData = z.infer<typeof PriorReturnDataSchema>;

// --- Unknown / Unrecognized Form ---

export const UnknownFormDataSchema = z.object({
  formTitle: z.string(),             // Form name/number as printed on the document
  formYear: z.number().optional(),   // Tax year if visible
  rawBoxes: z.object({}).catchall(z.string()).optional(),
});

export type UnknownFormData = z.infer<typeof UnknownFormDataSchema>;

// --- Rental Property (Schedule E) ---

export const RentalPropertySchema = z.object({
  address: z.string(),
  propertyType: z.enum(['single-family', 'multi-family', 'vacation', 'commercial', 'land', 'royalties', 'self-rental', 'other']).optional(),
  fairRentalDays: z.number().optional(),
  personalUseDays: z.number().optional(),
  rentsReceived: z.number(),
  royaltiesReceived: z.number().optional(),
  expenses: z.object({
    advertising: z.number().optional(),
    auto: z.number().optional(),
    cleaning: z.number().optional(),
    commissions: z.number().optional(),
    insurance: z.number().optional(),
    legal: z.number().optional(),
    management: z.number().optional(),
    mortgageInterest: z.number().optional(),
    otherInterest: z.number().optional(),
    repairs: z.number().optional(),
    supplies: z.number().optional(),
    taxes: z.number().optional(),
    utilities: z.number().optional(),
    depreciation: z.number().optional(),
    other: z.number().optional(),
  }).optional(),
});

export type RentalProperty = z.infer<typeof RentalPropertySchema>;

// --- Farm Income (Schedule F) ---

export const FarmIncomeSchema = z.object({
  principalCropOrActivity: z.string().optional(),
  accountingMethod: z.enum(['cash', 'accrual']).optional(),
  grossIncome: z.number(),              // Schedule F line 9 (gross farm income)
  totalExpenses: z.number().optional(), // Schedule F line 33 (total farm expenses)
  netFarmProfit: z.number().optional(), // Schedule F line 34 (net profit/loss, if provided directly)
});

export type FarmIncome = z.infer<typeof FarmIncomeSchema>;

// --- Household Employee (Schedule H) ---

export const HouseholdEmployeeSchema = z.object({
  totalCashWages: z.number(),                       // Total cash wages paid
  socialSecurityWages: z.number().optional(),        // Wages subject to SS tax
  medicareWages: z.number().optional(),              // Wages subject to Medicare tax
  federalWithheld: z.number().optional(),            // Federal income tax withheld
  futaWages: z.number().optional(),                  // Wages subject to FUTA
  stateUnemploymentContributions: z.number().optional(),
});

export type HouseholdEmployee = z.infer<typeof HouseholdEmployeeSchema>;

// --- HSA (Form 8889) ---

export const HSADataSchema = z.object({
  coverageType: z.enum(['self-only', 'family']),
  contributions: z.number(),               // Your (non-employer) contributions
  employerContributions: z.number().optional(), // Employer contributions (incl. cafeteria plan / W-2 box 12 code W)
  distributions: z.number().optional(),     // Total distributions received (1099-SA box 1)
  qualifiedExpenses: z.number().optional(), // Qualified medical expenses paid from HSA
  isOver55: z.boolean().optional(),         // Eligible for $1,000 catch-up contribution
  priorYearContributions: z.number().optional(), // Contributions made in 2026 for 2025
  iraFundingDistribution: z.number().optional(), // Qualified HSA funding distribution from IRA
});

export type HSAData = z.infer<typeof HSADataSchema>;

// --- Section 1256 Contracts (Form 6781) ---

export const Section1256ContractSchema = z.object({
  description: z.string(),
  gainOrLoss: z.number(),
});

export const Section1256DataSchema = z.object({
  contracts: z.array(Section1256ContractSchema),
  form1099BAdjustment: z.number().optional(), // Line 5: Form 1099-B adjustments
  netSectionLossElection: z.number().optional(), // Line 7: net loss carryback election
});

export type Section1256Data = z.infer<typeof Section1256DataSchema>;

// --- Child/Dependent Care (Form 2441) ---

export const CareProviderSchema = z.object({
  name: z.string(),
  address: z.string().optional(),
  ein: z.string().optional(),           // EIN or SSN of the provider
  isHouseholdEmployee: z.boolean().optional(),
  amountPaid: z.number(),
});

export const QualifyingPersonSchema = z.object({
  name: z.string(),
  ssn: z.string().optional(),
  isDisabledOver12: z.boolean().optional(), // Over 12 and disabled
  qualifiedExpenses: z.number(),
});

export const ChildCareDataSchema = z.object({
  providers: z.array(CareProviderSchema),
  qualifyingPersons: z.array(QualifyingPersonSchema),
  dependentCareBenefits: z.number().optional(), // Employer-provided (W-2 box 10)
});

export type ChildCareData = z.infer<typeof ChildCareDataSchema>;

// --- Depreciation/Amortization (Form 4562) ---

export const DepreciationAssetSchema = z.object({
  description: z.string(),
  datePlacedInService: z.string(),         // MM/DD/YYYY or YYYY
  cost: z.number(),                        // Cost or other basis
  businessUsePercent: z.number().optional(), // 0-100, defaults to 100
  section179Deduction: z.number().optional(), // Section 179 elected amount
  depreciationMethod: z.enum(['MACRS-GDS', 'MACRS-ADS', 'SL', 'DB-150', 'DB-200']).optional(),
  recoveryPeriod: z.string().optional(),    // e.g., "5-year", "7-year", "27.5-year", "39-year"
  convention: z.enum(['HY', 'MM', 'MQ']).optional(), // Half-year, Mid-month, Mid-quarter
  priorDepreciation: z.number().optional(), // Accumulated depreciation from prior years
  currentYearDepreciation: z.number().optional(), // If already computed (e.g., from accountant)
  isListedProperty: z.boolean().optional(), // Vehicle, computer, etc. (Part V)
  propertyType: z.enum([
    'nonresidential-real', 'residential-rental', '5-year', '7-year',
    '15-year', '20-year', '25-year', '27.5-year', '39-year', 'other',
  ]).optional(),
});

export const AmortizationAssetSchema = z.object({
  description: z.string(),
  dateAmortizationBegins: z.string(),
  amortizableAmount: z.number(),
  codeSection: z.string().optional(),       // e.g., "195" for startup costs
  periodOrPercentage: z.string().optional(), // e.g., "15 years" or "180 months"
  currentYearAmortization: z.number(),
});

export const DepreciationDataSchema = z.object({
  assets: z.array(DepreciationAssetSchema).optional(),
  amortization: z.array(AmortizationAssetSchema).optional(),
  /** Total Section 179 elected this year (Part I line 1) */
  totalSection179Elected: z.number().optional(),
  /** Bonus depreciation / special allowance (Part II line 14) */
  specialAllowance: z.number().optional(),
  /** Which schedule this depreciation supports */
  attachedTo: z.enum(['scheduleC', 'scheduleE', 'scheduleF', 'form4797', 'other']).optional(),
});

export type DepreciationData = z.infer<typeof DepreciationDataSchema>;

// --- Home Office (Form 8829) ---

export const HomeOfficeDataSchema = z.object({
  // Part I: Business use percentage
  homeOfficeSqFt: z.number(),             // Line 1: Area used for business
  totalHomeSqFt: z.number(),              // Line 2: Total area of home
  // Part II: Expenses
  grossIncome: z.number().optional(),     // Line 8: Gross income from business use of home
  // Direct expenses (column a) — benefit only the office
  directExpenses: z.object({
    mortgageInterest: z.number().optional(),
    realEstateTaxes: z.number().optional(),
    insurance: z.number().optional(),
    repairs: z.number().optional(),
    utilities: z.number().optional(),
    other: z.number().optional(),
  }).optional(),
  // Indirect expenses (column b) — whole-home expenses
  indirectExpenses: z.object({
    casualtyLosses: z.number().optional(),
    mortgageInterest: z.number().optional(),  // Line 10b
    realEstateTaxes: z.number().optional(),   // Line 11b
    insurance: z.number().optional(),         // Line 18b
    rent: z.number().optional(),              // Line 19b
    repairs: z.number().optional(),           // Line 20b
    utilities: z.number().optional(),         // Line 21b
    other: z.number().optional(),             // Line 22b
  }).optional(),
  // Part III: Depreciation
  homeCostOrBasis: z.number().optional(),         // Line 37
  landValue: z.number().optional(),               // Line 38
  dateFirstUsedForBusiness: z.string().optional(), // For depreciation % lookup
  // Part IV: Carryover
  priorYearOperatingCarryover: z.number().optional(),  // Line 25 (from prior year line 43)
  priorYearDepreciationCarryover: z.number().optional(), // Line 31 (from prior year line 44)
});

export type HomeOfficeData = z.infer<typeof HomeOfficeDataSchema>;

// --- Self-Employed Health Insurance (Form 7206) ---

export const SEHealthInsuranceDataSchema = z.object({
  premiumsPaid: z.number(),                       // Line 1: Health insurance premiums paid
  longTermCarePremiums: z.number().optional(),     // Line 2: Qualified long-term care premiums (age-limited)
  monthsEligible: z.number().optional(),           // Number of months eligible (1-12, default 12)
  monthsWithEmployerPlan: z.number().optional(),   // Months eligible for employer-subsidized plan (excluded)
  sCorpWages: z.number().optional(),               // Line 11: S corp wages (if >2% shareholder)
});

export type SEHealthInsuranceData = z.infer<typeof SEHealthInsuranceDataSchema>;

// --- Form 8606 (Nondeductible IRAs) ---

export const Form8606DataSchema = z.object({
  nondeductibleTraditionalContributions: z.number().optional(), // Line 1
  priorTraditionalIRABasis: z.number().optional(), // Line 2
  priorTraditionalRepaymentBasisAdjustment: z.number().optional(), // Prior-year worksheet carryforward into line 14
  postYearEndTraditionalContributions: z.number().optional(), // Line 4
  yearEndTraditionalIRAValue: z.number().optional(), // Line 6
  traditionalIRADistributions: z.number().optional(), // Line 7 override if not fully derivable from 1099-Rs
  traditionalToRothConversions: z.number().optional(), // Line 8 / 16 override if not fully derivable from 1099-Rs
  qualifiedDisasterTraditionalDistributions: z.number().optional(), // Line 15b
  rothIRADistributions: z.number().optional(), // Line 19 override if not fully derivable from 1099-Rs
  qualifiedFirstTimeHomebuyerExpenses: z.number().optional(), // Line 20
  rothContributionBasis: z.number().optional(), // Line 22
  priorRothRepaymentBasisAdjustment: z.number().optional(), // Prior-year worksheet carryforward into line 22
  rothConversionBasis: z.number().optional(), // Line 24
  qualifiedDisasterRothDistributions: z.number().optional(), // Line 25b
});

export type Form8606Data = z.infer<typeof Form8606DataSchema>;

export const Form8606ProfileSchema = z.object({
  taxpayer: Form8606DataSchema.optional(),
  spouse: Form8606DataSchema.optional(),
});

export type Form8606Profile = z.infer<typeof Form8606ProfileSchema>;
