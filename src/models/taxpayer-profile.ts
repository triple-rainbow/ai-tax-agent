import { z } from 'zod';
import {
  W2DataSchema,
  Interest1099DataSchema,
  Dividend1099DataSchema,
  SelfEmploymentDataSchema,
  CapitalGainsDataSchema,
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
  ssn: z.string(),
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
  ssn: z.string(),
  dateOfBirth: z.string(),
  relationship: z.string(),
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
  stateAndLocalTaxes: z.number().optional(),
  mortgageInterest: z.number().optional(),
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
  otherIncome: z.array(OtherIncomeSchema),
});

export type Income = z.infer<typeof IncomeSchema>;

// --- Deductions ---

export const DeductionsSchema = z.discriminatedUnion('strategy', [
  z.object({ strategy: z.literal('standard') }),
  z.object({ strategy: z.literal('itemized'), itemized: ItemizedDeductionsSchema }),
]);

export type Deductions = z.infer<typeof DeductionsSchema>;

// --- Taxpayer Profile ---

export const TaxpayerProfileSchema = z.object({
  taxYear: z.number(),
  filingStatus: FilingStatusSchema,
  taxpayer: PersonInfoSchema,
  spouse: PersonInfoSchema.optional(),
  dependents: z.array(DependentSchema),
  income: IncomeSchema,
  deductions: DeductionsSchema,
});

export type TaxpayerProfile = z.infer<typeof TaxpayerProfileSchema>;
