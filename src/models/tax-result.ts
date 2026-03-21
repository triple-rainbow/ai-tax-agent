import { z } from 'zod';

export const LineItemSchema = z.object({
  line: z.string(),
  value: z.number(),
  label: z.string(),
  derivedFrom: z.array(z.string()).optional(),
});

export const FormResultSchema = z.object({
  formId: z.string(),
  instanceKey: z.string().optional(),
  owner: z.enum(['taxpayer', 'spouse']).optional(),
  lineItems: z.array(LineItemSchema),
});

export const TaxResultSchema = z.object({
  forms: z.array(FormResultSchema),
  totalTax: z.number(),
  totalWithheld: z.number(),
  totalRefundOrOwed: z.number(),
  summary: z.string(),
});

export type LineItem = z.infer<typeof LineItemSchema>;
export type FormResult = z.infer<typeof FormResultSchema>;
export type TaxResult = z.infer<typeof TaxResultSchema>;
