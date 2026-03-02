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
    ssn: z.string(),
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

// --- Prior Return ---

export const PriorReturnDataSchema = z.object({
  taxYear: z.number(),
  agi: z.number(),
  totalTax: z.number(),
  totalWithheld: z.number(),
  refundOrOwed: z.number(),
});

export type PriorReturnData = z.infer<typeof PriorReturnDataSchema>;
