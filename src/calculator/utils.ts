import type { LineItem } from '../models/tax-result.js';

export interface TaxBracket {
  min: number;
  max: number;
  rate: number;
}

/**
 * Calculates tax using progressive bracket system.
 * Brackets must be continuous (no gaps) with max of Infinity for the last bracket.
 * Use normalizeBrackets() to convert raw JSON brackets.
 */
export function calculateBracketTax(taxableIncome: number, brackets: TaxBracket[]): number {
  if (taxableIncome <= 0) return 0;
  let tax = 0;
  for (const bracket of brackets) {
    if (taxableIncome <= bracket.min) break;
    const upper = bracket.max === null ? Infinity : bracket.max;
    const taxableInBracket = Math.min(taxableIncome, upper) - bracket.min;
    tax += taxableInBracket * bracket.rate;
  }
  return Math.round(tax * 100) / 100;
}

/**
 * Normalizes brackets from the JSON format (which has gaps like min=11926 after max=11925)
 * into continuous ranges suitable for calculateBracketTax.
 * Also converts null max to Infinity.
 */
export function normalizeBrackets(rawBrackets: Array<{ rate: number; min: number; max: number | null }>): TaxBracket[] {
  return rawBrackets.map((bracket, index) => {
    let min = bracket.min;
    const max = bracket.max === null ? Infinity : bracket.max;

    // For brackets after the first, close the gap by using the previous bracket's max
    if (index > 0) {
      const prevMax = rawBrackets[index - 1].max;
      if (prevMax !== null) {
        min = prevMax;
      }
    }

    return { rate: bracket.rate, min, max };
  });
}

/**
 * Creates a LineItem with the value rounded to 2 decimal places.
 */
export function lineItem(line: string, value: number, label: string, derivedFrom?: string[]): LineItem {
  return { line, value: Math.round(value * 100) / 100, label, derivedFrom };
}

export function fmtUSD(value: number): string {
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
}
