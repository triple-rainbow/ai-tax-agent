import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import type { TaxpayerProfile, Income } from '../models/taxpayer-profile.js';

function ensureIncome(profile: Partial<TaxpayerProfile>): Income {
  return profile.income ?? {
    wages: [], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [],
  };
}

export function mergeProfileData(
  profile: Partial<TaxpayerProfile>,
  documentType: string,
  data: Record<string, any>,
): Partial<TaxpayerProfile> {
  const updated = { ...profile };
  const income = ensureIncome(updated);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- data comes from LLM tool calls as untyped JSON
  const entry = data as any;

  switch (documentType) {
    case 'W-2':
      income.wages = [...income.wages, entry];
      break;
    case '1099-INT':
      income.interest = [...income.interest, entry];
      break;
    case '1099-DIV':
      income.dividends = [...income.dividends, entry];
      break;
    case '1099-NEC':
      income.selfEmployment = [...income.selfEmployment, entry];
      break;
    case '1099-B':
      income.capitalGains = [...income.capitalGains, entry];
      break;
    case '1099-R':
      if (data.isIRA) {
        income.iraDistributions = [...(income.iraDistributions ?? []), entry];
      } else {
        income.pensionAnnuities = [...(income.pensionAnnuities ?? []), entry];
      }
      break;
    case 'SSA-1099':
      income.socialSecurity = [...(income.socialSecurity ?? []), entry];
      break;
    case 'filingStatus':
      updated.filingStatus = data.filingStatus;
      return updated;
    case 'taxpayerInfo':
      updated.taxpayer = { ...updated.taxpayer, ...data } as any;
      return updated;
    case 'spouseInfo':
      updated.spouse = { ...updated.spouse, ...data } as any;
      return updated;
    case 'dependents':
      updated.dependents = data.dependents ?? [];
      return updated;
    case 'deductions':
      updated.deductions = data as any;
      return updated;
    case 'estimatedPayments':
      updated.estimatedPayments = data as any;
      return updated;
    default:
      break;
  }

  updated.income = income;
  return updated;
}

export const updateProfileTool = tool(
  async ({ documentType, data }): Promise<string> => {
    return JSON.stringify({ action: 'updateProfile', documentType, data });
  },
  {
    name: 'updateProfile',
    description: 'Merge extracted data into the TaxpayerProfile. Specify the documentType (W-2, 1099-INT, filingStatus, taxpayerInfo, etc.) and the data object to merge.',
    schema: z.object({
      documentType: z.string().describe('The type of data being merged (W-2, 1099-INT, filingStatus, taxpayerInfo, etc.)'),
      data: z.record(z.string(), z.any()).describe('The data object to merge into the profile'),
    }),
  },
);
