import { z } from 'zod';
import {
  W2DataSchema,
  Interest1099DataSchema,
  Dividend1099DataSchema,
  SelfEmploymentDataSchema,
  CapitalGainsDataSchema,
  Distribution1099RDataSchema,
  SSA1099DataSchema,
  Tuition1098TDataSchema,
  Mortgage1098DataSchema,
  RentalPropertySchema,
  FarmIncomeSchema,
  HouseholdEmployeeSchema,
  HSADataSchema,
  Section1256DataSchema,
  ChildCareDataSchema,
  DepreciationDataSchema,
  HomeOfficeDataSchema,
  SEHealthInsuranceDataSchema,
  Form8606ProfileSchema,
} from './tax-documents.js';

// --- Address ---

export const AddressSchema = z.object({
  street: z.string(),
  city: z.string(),
  state: z.string(),
  zip: z.string(),
});

export type Address = z.infer<typeof AddressSchema>;

// --- Person Info ---

export const PersonInfoSchema = z.object({
  firstName: z.string(),
  lastName: z.string(),
  ssn: z.string().optional(),
  dateOfBirth: z.string(),
  address: AddressSchema,
  isOver65: z.boolean().optional(),
  isBlind: z.boolean().optional(),
});

export type PersonInfo = z.infer<typeof PersonInfoSchema>;

// --- Dependent ---

export const DependentSchema = z.object({
  firstName: z.string(),
  lastName: z.string(),
  ssn: z.string().optional(),
  dateOfBirth: z.string(),
  relationship: z.string(),
  hasRequiredSSN: z.boolean().optional(),
  livedWithTaxpayerMoreThanHalfYear: z.boolean().optional(),
  livedInUSMoreThanHalfYear: z.boolean().optional(),
  isFullTimeStudent: z.boolean().optional(),
  isPermanentlyTotallyDisabled: z.boolean().optional(),
});

export type Dependent = z.infer<typeof DependentSchema>;

// --- Filing Status ---

export const FilingStatusSchema = z.enum([
  'single',
  'married-filing-jointly',
  'married-filing-separately',
  'head-of-household',
  'qualifying-surviving-spouse',
]);

export type FilingStatus = z.infer<typeof FilingStatusSchema>;

// --- Itemized Deductions ---

export const ItemizedDeductionsSchema = z.object({
  medicalExpenses: z.number().optional(),
  // SALT breakdown for Schedule A lines 5a-5c
  stateIncomeTax: z.number().optional(),        // Line 5a: state/local income taxes
  realEstateTaxes: z.number().optional(),       // Line 5b: state/local real estate taxes
  personalPropertyTax: z.number().optional(),   // Line 5c: state/local personal property taxes
  // Aggregate fallback — used when breakdown is not available (defaults to line 5a)
  stateAndLocalTaxes: z.number().optional(),
  // Structured mortgage data from Form 1098(s) — used for proration logic
  mortgages: z.array(Mortgage1098DataSchema).optional(),
  // Legacy flat field — still accepted as fallback when no 1098 data is available
  mortgageInterest: z.number().optional(),
  // Charitable contribution breakdown (Schedule A lines 11-13)
  charitableCash: z.number().optional(),         // Line 11: cash/check
  charitableNonCash: z.number().optional(),      // Line 12: other than cash/check
  charitableCarryover: z.number().optional(),    // Line 13: carryover from prior year
  // Legacy flat field — still accepted as fallback
  charitableContributions: z.number().optional(),
  otherDeductions: z.number().optional(),
});

export type ItemizedDeductions = z.infer<typeof ItemizedDeductionsSchema>;

// --- Other Income ---

export const OtherIncomeSchema = z.object({
  description: z.string(),
  amount: z.number(),
});

export type OtherIncome = z.infer<typeof OtherIncomeSchema>;

// --- Income ---

export const IncomeSchema = z.object({
  wages: z.array(W2DataSchema),
  interest: z.array(Interest1099DataSchema),
  dividends: z.array(Dividend1099DataSchema),
  selfEmployment: z.array(SelfEmploymentDataSchema),
  capitalGains: z.array(CapitalGainsDataSchema),
  iraDistributions: z.array(Distribution1099RDataSchema).optional(),
  pensionAnnuities: z.array(Distribution1099RDataSchema).optional(),
  socialSecurity: z.array(SSA1099DataSchema).optional(),
  rentalProperties: z.array(RentalPropertySchema).optional(),
  farmIncome: z.array(FarmIncomeSchema).optional(),
  otherIncome: z.array(OtherIncomeSchema),
});

export type Income = z.infer<typeof IncomeSchema>;

// --- Deductions ---

export const DeductionsSchema = z.discriminatedUnion('strategy', [
  z.object({ strategy: z.literal('standard') }),
  z.object({ strategy: z.literal('itemized'), itemized: ItemizedDeductionsSchema }),
]);

export type Deductions = z.infer<typeof DeductionsSchema>;

// --- Estimated Tax Payments ---

export const EstimatedPaymentsSchema = z.object({
  q1: z.number().optional(),
  q2: z.number().optional(),
  q3: z.number().optional(),
  q4: z.number().optional(),
  priorYearOverpayment: z.number().optional(),
  priorYearTax: z.number().optional(),
  priorYearAGI: z.number().optional(),
  priorYearReturnWasFullYear: z.boolean().optional(),
});

export type EstimatedPayments = z.infer<typeof EstimatedPaymentsSchema>;

// --- Education Expenses ---

export const EducationExpenseSchema = z.object({
  studentName: z.string(),
  institution: z.string(),
  qualifiedExpenses: z.number(),
  scholarships: z.number().optional(),
  yearOfStudy: z.number().optional(), // 1-5 for AOTC
  isHalfTime: z.boolean().optional(),
  creditType: z.enum(['aotc', 'llc']).optional(),
});

export type EducationExpense = z.infer<typeof EducationExpenseSchema>;

// --- Schedule 1-A Data (OBBBA 2025 provisions) ---

export const Schedule1ADataSchema = z.object({
  qualifiedTips: z.number().optional(),
  qualifiedOvertime: z.number().optional(),
  carLoanInterest: z.number().optional(),
  isUSAssembledVehicle: z.boolean().optional(),
});

export type Schedule1AData = z.infer<typeof Schedule1ADataSchema>;

// --- Schedule 1 Adjustments ---

export const AdjustmentsDataSchema = z.object({
  educatorExpenses: z.number().optional(),
  studentLoanInterest: z.number().optional(),
});

export type AdjustmentsData = z.infer<typeof AdjustmentsDataSchema>;

// --- Taxpayer Profile ---

export const TaxpayerProfileSchema = z.object({
  taxYear: z.number(),
  filingStatus: FilingStatusSchema,
  taxpayer: PersonInfoSchema,
  spouse: PersonInfoSchema.optional(),
  dependents: z.array(DependentSchema),
  income: IncomeSchema,
  deductions: DeductionsSchema,
  estimatedPayments: EstimatedPaymentsSchema.optional(),
  educationExpenses: z.array(EducationExpenseSchema).optional(),
  adjustments: AdjustmentsDataSchema.optional(),
  schedule1A: Schedule1ADataSchema.optional(),
  householdEmployees: z.array(HouseholdEmployeeSchema).optional(),
  hsa: HSADataSchema.optional(),
  section1256: Section1256DataSchema.optional(),
  childCare: ChildCareDataSchema.optional(),
  depreciation: DepreciationDataSchema.optional(),
  homeOffice: HomeOfficeDataSchema.optional(),
  seHealthInsurance: SEHealthInsuranceDataSchema.optional(),
  form8606: Form8606ProfileSchema.optional(),
});

export type TaxpayerProfile = z.infer<typeof TaxpayerProfileSchema>;
