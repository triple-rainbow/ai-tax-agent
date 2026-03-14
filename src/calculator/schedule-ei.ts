import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * Schedule EIC: Earned Income Credit (Qualifying Child Information)
 *
 * Populates qualifying child data for the EIC.
 * A qualifying child must be under 19 (or under 24 if a student) at end of tax year.
 * Up to 3 qualifying children are reported.
 */
export function calculateScheduleEI(profile: TaxpayerProfile, eitcAmount: number): FormResult {
  if (eitcAmount <= 0) {
    return { formId: 'scheduleEI', lineItems: [] };
  }

  const items = [];
  const taxYear = profile.taxYear;

  // Filter dependents to qualifying children (under 19, or under 24 if student)
  const qualifyingChildren = profile.dependents.filter(d => {
    if (!d.dateOfBirth) return false;
    const birthYear = parseInt(d.dateOfBirth.split('-')[0], 10);
    const ageAtEndOfYear = taxYear - birthYear;
    // Under 19 at end of tax year qualifies; under 24 if student (not tracked, use 19)
    return ageAtEndOfYear < 19;
  });

  // Emit up to 3 qualifying children
  const childLabels = ['child1', 'child2', 'child3'] as const;

  for (let i = 0; i < Math.min(qualifyingChildren.length, 3); i++) {
    const child = qualifyingChildren[i];
    const prefix = `scheduleEI.${childLabels[i]}`;

    // Child's name
    const fullName = `${child.firstName} ${child.lastName}`;
    items.push(lineItem(`${prefix}.name`, 0, fullName));

    // Child's year of birth
    const birthYear = parseInt(child.dateOfBirth.split('-')[0], 10);
    items.push(lineItem(`${prefix}.year`, birthYear, 'Year of birth'));

    // Relationship
    items.push(lineItem(`${prefix}.relationship`, 0, child.relationship));

    // Months lived with taxpayer (assume 12 for full year)
    items.push(lineItem(`${prefix}.months`, 12, 'Months lived with you'));
  }

  return { formId: 'scheduleEI', lineItems: items };
}
