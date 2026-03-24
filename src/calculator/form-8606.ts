import type { Distribution1099RData, Form8606Data } from '../models/tax-documents.js';
import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

export type Form8606Owner = 'taxpayer' | 'spouse';

function normalizeName(value: string | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function resolveDistributionOwner(
  distribution: Distribution1099RData,
  profile: TaxpayerProfile,
): Form8606Owner | 'unknown' {
  if (distribution.recipient) return distribution.recipient;
  if (!profile.spouse) return 'taxpayer';

  const recipientName = normalizeName(distribution.recipientName);
  if (!recipientName) return 'unknown';

  const taxpayerName = normalizeName(`${profile.taxpayer.firstName} ${profile.taxpayer.lastName}`);
  const spouseName = normalizeName(`${profile.spouse.firstName} ${profile.spouse.lastName}`);

  if (recipientName === taxpayerName) return 'taxpayer';
  if (recipientName === spouseName) return 'spouse';
  return 'unknown';
}

export function getOwnerSpecificIRADistributions(
  profile: TaxpayerProfile,
  owner: Form8606Owner,
): Distribution1099RData[] {
  const distributions = profile.income.iraDistributions ?? [];
  if (!profile.spouse) return distributions;

  const exactMatches = distributions.filter(d => resolveDistributionOwner(d, profile) === owner);
  if (exactMatches.length > 0) return exactMatches;

  // Backward-compatible fallback for older runs where owner data was never captured.
  return owner === 'taxpayer' ? distributions : [];
}

function sumTraditionalIRADistributions(distributions: Distribution1099RData[]): number {
  return distributions
    .filter(d => d.iraType !== 'roth' && !d.convertedToRoth)
    .reduce((sum, d) => sum + d.grossDistribution, 0);
}

function sumAllTraditionalIRADistributions(distributions: Distribution1099RData[]): number {
  return distributions
    .filter(d => d.iraType !== 'roth')
    .reduce((sum, d) => sum + d.grossDistribution, 0);
}

function sumTraditionalToRothConversions(distributions: Distribution1099RData[]): number {
  return distributions
    .filter(d => d.convertedToRoth)
    .reduce((sum, d) => sum + d.grossDistribution, 0);
}

function sumRothIRADistributions(distributions: Distribution1099RData[]): number {
  return distributions
    .filter(d => d.iraType === 'roth')
    .reduce((sum, d) => sum + d.grossDistribution, 0);
}

function hasForm8606Activity(
  data: Form8606Data | undefined,
  iraDistributions: Distribution1099RData[],
): boolean {
  if (data && Object.values(data).some(value => typeof value === 'number' && value !== 0)) {
    return true;
  }
  return iraDistributions.some(d => d.convertedToRoth || d.iraType === 'roth');
}

function amountsMatch(left: number, right: number, tolerance = 0.01): boolean {
  return Math.abs(left - right) <= tolerance;
}

function resolveTraditionalIRALine7And8(
  data: Form8606Data | undefined,
  iraDistributions: Distribution1099RData[],
): { line7: number; line8: number } {
  const totalTraditionalGross = sumAllTraditionalIRADistributions(iraDistributions);
  const line8 = data?.traditionalToRothConversions ?? sumTraditionalToRothConversions(iraDistributions);
  let line7 = data?.traditionalIRADistributions ?? sumTraditionalIRADistributions(iraDistributions);

  // IRS line 7 excludes amounts converted to Roth. If the override matches the raw 1099-R
  // gross total from traditional IRAs, treat it as a pre-exclusion total and back out line 8.
  if (
    data?.traditionalIRADistributions !== undefined &&
    line8 > 0 &&
    totalTraditionalGross > 0 &&
    amountsMatch(data.traditionalIRADistributions, totalTraditionalGross)
  ) {
    line7 = Math.max(0, data.traditionalIRADistributions - line8);
  }

  return { line7, line8 };
}

function calculateSingleForm8606(
  data: Form8606Data | undefined,
  owner: Form8606Owner,
  iraDistributions: Distribution1099RData[],
): FormResult {
  if (!hasForm8606Activity(data, iraDistributions)) {
    return { formId: 'form8606', owner, instanceKey: owner, lineItems: [] };
  }

  const items = [];

  const line1 = data?.nondeductibleTraditionalContributions ?? 0;
  const line2 = data?.priorTraditionalIRABasis ?? 0;
  const line3 = line1 + line2;
  const line4 = data?.postYearEndTraditionalContributions ?? 0;
  const line5 = Math.max(0, line3 - line4);
  const line6 = data?.yearEndTraditionalIRAValue ?? 0;
  const { line7, line8 } = resolveTraditionalIRALine7And8(data, iraDistributions);
  const line9 = line6 + line7 + line8;
  const line10 = line9 > 0 ? Math.min(1, line5 / line9) : 0;
  const line11 = line8 * line10;
  const line12 = line7 * line10;
  const line13 = line11 + line12;
  const line14 = Math.max(0, line3 - line13 + (data?.priorTraditionalRepaymentBasisAdjustment ?? 0));
  const line15a = Math.max(0, line7 - line12);
  const line15b = Math.min(line15a, data?.qualifiedDisasterTraditionalDistributions ?? 0);
  const line15c = Math.max(0, line15a - line15b);
  const line16 = line8;
  const line17 = line11;
  const line18 = Math.max(0, line16 - line17);

  if (line1 > 0) items.push(lineItem('form8606.line1', line1, 'Nondeductible traditional IRA contributions'));
  items.push(lineItem('form8606.line2', line2, 'Total basis in traditional IRAs'));
  items.push(lineItem('form8606.line3', line3, 'Add lines 1 and 2'));

  if (line7 === 0 && line8 === 0) {
    items.push(lineItem('form8606.line14', line14, 'Basis in traditional IRAs for future years'));
  } else {
    items.push(lineItem('form8606.line4', line4, '2026 contributions made for 2025'));
    items.push(lineItem('form8606.line5', line5, 'Subtract line 4 from line 3'));
    items.push(lineItem('form8606.line6', line6, 'Value of all traditional IRAs at year end'));
    items.push(lineItem('form8606.line7', line7, 'Traditional IRA distributions not converted to Roth'));
    items.push(lineItem('form8606.line8', line8, 'Traditional IRA amounts converted to Roth'));
    items.push(lineItem('form8606.line9', line9, 'Add lines 6, 7, and 8'));
    items.push(lineItem('form8606.line10', line10, 'Pro-rata basis percentage'));
    items.push(lineItem('form8606.line11', line11, 'Nontaxable portion of Roth conversions'));
    items.push(lineItem('form8606.line12', line12, 'Nontaxable portion of traditional IRA distributions'));
    items.push(lineItem('form8606.line13', line13, 'Nontaxable portion of all traditional IRA distributions'));
    items.push(lineItem('form8606.line14', line14, 'Basis in traditional IRAs for future years'));
    items.push(lineItem('form8606.line15a', line15a, 'Taxable traditional IRA distributions before disaster adjustment'));
    if (line15b > 0) {
      items.push(lineItem('form8606.line15b', line15b, 'Qualified disaster distributions from traditional IRAs'));
    }
    items.push(lineItem('form8606.line15c', line15c, 'Taxable traditional IRA distributions'));
    items.push(lineItem('form8606.line16', line16, 'Traditional IRA amounts converted to Roth'));
    items.push(lineItem('form8606.line17', line17, 'Nontaxable portion of conversions'));
    items.push(lineItem('form8606.line18', line18, 'Taxable Roth conversion amount'));
  }

  const line19 = data?.rothIRADistributions ?? sumRothIRADistributions(iraDistributions);
  if (line19 > 0) {
    const line20 = Math.min(10000, data?.qualifiedFirstTimeHomebuyerExpenses ?? 0);
    const line21 = Math.max(0, line19 - line20);
    const line22 = Math.max(0, (data?.rothContributionBasis ?? 0) + (data?.priorRothRepaymentBasisAdjustment ?? 0));
    const line23 = Math.max(0, line21 - line22);
    const line24 = Math.max(0, data?.rothConversionBasis ?? 0);
    const line25a = Math.max(0, line23 - line24);
    const line25b = Math.min(line25a, data?.qualifiedDisasterRothDistributions ?? 0);
    const line25c = Math.max(0, line25a - line25b);

    items.push(lineItem('form8606.line19', line19, 'Nonqualified Roth IRA distributions'));
    items.push(lineItem('form8606.line20', line20, 'Qualified first-time homebuyer expenses'));
    items.push(lineItem('form8606.line21', line21, 'Subtract line 20 from line 19'));
    items.push(lineItem('form8606.line22', line22, 'Basis in Roth IRA contributions'));
    items.push(lineItem('form8606.line23', line23, 'Amount remaining after Roth contribution basis'));
    items.push(lineItem('form8606.line24', line24, 'Basis in Roth conversions and rollovers'));
    items.push(lineItem('form8606.line25a', line25a, 'Amount remaining after Roth conversion basis'));
    if (line25b > 0) {
      items.push(lineItem('form8606.line25b', line25b, 'Qualified disaster distributions from Roth IRAs'));
    }
    items.push(lineItem('form8606.line25c', line25c, 'Taxable Roth IRA distributions'));
  }

  return { formId: 'form8606', owner, instanceKey: owner, lineItems: items };
}

export function calculateForm8606(profile: TaxpayerProfile, owner: Form8606Owner = 'taxpayer'): FormResult {
  const data = profile.form8606?.[owner];
  const iraDistributions = getOwnerSpecificIRADistributions(profile, owner);
  return calculateSingleForm8606(data, owner, iraDistributions);
}

export function calculateForm8606Forms(profile: TaxpayerProfile): FormResult[] {
  const taxpayerForm = calculateForm8606(profile, 'taxpayer');
  const forms = taxpayerForm.lineItems.length > 0 ? [taxpayerForm] : [];

  if (profile.spouse) {
    const spouseForm = calculateForm8606(profile, 'spouse');
    if (spouseForm.lineItems.length > 0) {
      forms.push(spouseForm);
    }
  }

  return forms;
}
