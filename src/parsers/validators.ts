/**
 * Pure validation functions for tax document data.
 * Each returns an array of error strings (empty if valid).
 */

import { SensitiveString } from '../security/sensitive-string.js';

const SSN_PATTERN = /^\d{3}-\d{2}-\d{4}$/;

export function validateSSN(ssn: string | SensitiveString): boolean {
  const raw = ssn instanceof SensitiveString ? ssn.decrypt() : ssn;
  if (!SSN_PATTERN.test(raw)) return false;
  // Reject all-zeros segments
  if (raw === '000-00-0000') return false;
  const [area, group, serial] = raw.split('-');
  if (area === '000' || group === '00' || serial === '0000') return false;
  return true;
}

export function validateW2(data: { wages: number; federalWithheld: number; [key: string]: unknown }): string[] {
  const errors: string[] = [];
  if (data.federalWithheld > data.wages) {
    errors.push('Federal withholding exceeds wages');
  }
  if (data.wages < 0) {
    errors.push('Wages must be non-negative');
  }
  if (data.federalWithheld < 0) {
    errors.push('Federal withholding must be non-negative');
  }
  return errors;
}

export function validateInterest1099(data: { interestIncome: number; federalWithheld?: number }): string[] {
  const errors: string[] = [];
  if (data.interestIncome < 0) {
    errors.push('Interest income must be non-negative');
  }
  if (data.federalWithheld !== undefined && data.federalWithheld < 0) {
    errors.push('Federal withholding must be non-negative');
  }
  if (data.federalWithheld !== undefined && data.federalWithheld > data.interestIncome) {
    errors.push('Federal withholding exceeds interest income');
  }
  return errors;
}

export function validateDividend1099(data: {
  ordinaryDividends: number;
  qualifiedDividends?: number;
  federalWithheld?: number;
}): string[] {
  const errors: string[] = [];
  if (data.ordinaryDividends < 0) {
    errors.push('Ordinary dividends must be non-negative');
  }
  if (data.qualifiedDividends !== undefined && data.qualifiedDividends < 0) {
    errors.push('Qualified dividends must be non-negative');
  }
  if (data.qualifiedDividends !== undefined && data.qualifiedDividends > data.ordinaryDividends) {
    errors.push('Qualified dividends cannot exceed ordinary dividends');
  }
  if (data.federalWithheld !== undefined && data.federalWithheld < 0) {
    errors.push('Federal withholding must be non-negative');
  }
  return errors;
}

export function validateSelfEmployment(data: {
  nonemployeeCompensation: number;
  federalWithheld?: number;
}): string[] {
  const errors: string[] = [];
  if (data.nonemployeeCompensation < 0) {
    errors.push('Nonemployee compensation must be non-negative');
  }
  if (data.federalWithheld !== undefined && data.federalWithheld < 0) {
    errors.push('Federal withholding must be non-negative');
  }
  return errors;
}
