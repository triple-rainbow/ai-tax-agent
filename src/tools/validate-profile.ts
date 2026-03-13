import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { getCurrentTaskInput } from '@langchain/langgraph';
import type { TaxpayerProfile } from '../models/taxpayer-profile.js';

export function validateProfileData(profile: Partial<TaxpayerProfile>): string[] {
  const errors: string[] = [];

  if (!profile.filingStatus) {
    errors.push('Missing filing status');
  }

  if (!profile.taxpayer) {
    errors.push('Missing taxpayer information');
  } else {
    if (!profile.taxpayer.firstName) errors.push('Missing taxpayer first name');
    if (!profile.taxpayer.lastName) errors.push('Missing taxpayer last name');
    if (!profile.taxpayer.dateOfBirth) errors.push('Missing taxpayer date of birth');
    if (!profile.taxpayer.address) errors.push('Missing taxpayer address');
  }

  if (profile.filingStatus === 'married-filing-jointly' || profile.filingStatus === 'married-filing-separately') {
    if (!profile.spouse) {
      errors.push(`Filing status is ${profile.filingStatus} but no spouse information provided`);
    }
  }

  if (profile.income?.wages) {
    for (const w2 of profile.income.wages) {
      if (w2.federalWithheld > w2.wages) {
        errors.push(`W-2 from ${w2.employer.name}: withholding ($${w2.federalWithheld}) exceeds wages ($${w2.wages})`);
      }
    }
  }

  return errors;
}

export const validateProfileTool = tool(
  async (): Promise<string> => {
    const state = getCurrentTaskInput<{ taxpayerProfile: Partial<TaxpayerProfile> }>();
    const profile = state?.taxpayerProfile ?? {};
    const errors = validateProfileData(profile);
    return JSON.stringify({ valid: errors.length === 0, errors });
  },
  {
    name: 'validateProfile',
    description: 'Check the TaxpayerProfile (from state) for data consistency errors. No arguments needed — reads the profile built up by updateProfile calls. Returns a list of validation errors, or an empty list if valid.',
    schema: z.object({}),
  },
);
