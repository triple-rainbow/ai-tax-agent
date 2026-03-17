import { z } from 'zod';

// --- W-2 ---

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
  stateWages: z.number().optional(),
  stateWithheld: z.number().optional(),
});

export type W2Data = z.infer<typeof W2DataSchema>;

// --- 1099-INT ---

export const Interest1099DataSchema = z.object({
  payerName: z.string(),
  interestIncome: z.number(),
  earlyWithdrawalPenalty: z.number().optional(),
  federalWithheld: z.number().optional(),
});

export type Interest1099Data = z.infer<typeof Interest1099DataSchema>;

// --- 1099-DIV ---

export const Dividend1099DataSchema = z.object({
  payerName: z.string(),
  ordinaryDividends: z.number(),
  qualifiedDividends: z.number().optional(),
  capitalGainDistributions: z.number().optional(),
  federalWithheld: z.number().optional(),
});

export type Dividend1099Data = z.infer<typeof Dividend1099DataSchema>;

// --- 1099-NEC ---

export const SelfEmploymentDataSchema = z.object({
  payerName: z.string(),
  nonemployeeCompensation: z.number(),
  federalWithheld: z.number().optional(),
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
});

export type CapitalGainsData = z.infer<typeof CapitalGainsDataSchema>;

// --- 1099-R (IRA/Pension Distributions) ---

export const Distribution1099RDataSchema = z.object({
  payerName: z.string(),
  grossDistribution: z.number(),        // Box 1
  taxableAmount: z.number().optional(),  // Box 2a (if determined)
  taxableAmountNotDetermined: z.boolean().optional(), // Box 2b
  distributionCode: z.string().optional(), // Box 7
  isIRA: z.boolean().optional(),         // true for IRA, false for pension/annuity
  employeeContributions: z.number().optional(), // Cost basis for simplified method
  federalWithheld: z.number().optional(),
});

export type Distribution1099RData = z.infer<typeof Distribution1099RDataSchema>;

// --- SSA-1099 (Social Security Benefits) ---

export const SSA1099DataSchema = z.object({
  totalBenefits: z.number(),             // Box 5: Net benefits
  voluntaryWithheld: z.number().optional(), // Box 6: Voluntary federal tax withheld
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
  propertyAddress: z.string().optional(),
  loanProceedsUsedToBuyBuildImprove: z.boolean().optional(), // For line 8 checkbox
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
});

export type Tuition1098TData = z.infer<typeof Tuition1098TDataSchema>;

// --- 1040-ES (Estimated Tax Payment Voucher) ---

export const EstimatedPayment1040ESDataSchema = z.object({
  taxYear: z.number(),
  quarter: z.number().min(1).max(4),            // Q1-Q4
  paymentAmount: z.number(),
});

export type EstimatedPayment1040ESData = z.infer<typeof EstimatedPayment1040ESDataSchema>;

// --- Prior Return ---

export const PriorReturnDataSchema = z.object({
  taxYear: z.number(),
  agi: z.number(),
  totalTax: z.number(),
  totalWithheld: z.number(),
  refundOrOwed: z.number(),
});

export type PriorReturnData = z.infer<typeof PriorReturnDataSchema>;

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
