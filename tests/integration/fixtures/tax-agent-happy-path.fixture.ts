import path from 'path';
import type { ParseDocumentResult } from '../../../src/parsers/index.js';
import type { CachedDocumentFixture } from '../harness/seeded-workspace.js';
import type { ReplayAssistantTurn } from '../harness/trace-replay-model.js';

export interface HappyPathScenario {
  initialMessage: string;
  replies: string[];
  checklistSelections: string[][];
  documents: CachedDocumentFixture[];
  assistantTurns: ReplayAssistantTurn[];
}

function cachedResult(
  documentType: string,
  confidence: number,
  data: Record<string, unknown>,
): ParseDocumentResult {
  return {
    documentType,
    confidence,
    data,
    validationErrors: [],
  };
}

export function buildHappyPathScenario(workspacePath: string): HappyPathScenario {
  const docsDir = path.join(workspacePath, 'documents');

  const documents: CachedDocumentFixture[] = [
    {
      fileName: '.DS_Store',
      content: 'fixture-ds-store',
      result: cachedResult('unknown', 0.08, { formTitle: 'Unknown file artifact' }),
    },
    {
      fileName: '2025-Primary-IRA-1234-Form-1099-R.pdf',
      content: 'fixture-1099r-taxpayer',
      result: cachedResult('1099-R', 0.99, { payerName: 'Fidelity', grossDistribution: 6997.92 }),
    },
    {
      fileName: 'April 8 - Pay1040 - IRS Authorized Payment Provider.pdf',
      content: 'fixture-estimated-q1',
      result: cachedResult('1040-ES', 0.95, { taxYear: 2025, paymentAmount: 29000 }),
    },
    {
      fileName: 'Acme Search-2025-W2.pdf',
      content: 'fixture-w2',
      result: cachedResult('W-2', 0.99, { employer: { name: 'Acme Search LLC' }, wages: 402100.13 }),
    },
    {
      fileName: 'July 3 - Pay1040 - IRS Authorized Payment Provider.pdf',
      content: 'fixture-estimated-q2',
      result: cachedResult('1040-ES', 0.96, { taxYear: 2025, paymentAmount: 29000 }),
    },
    {
      fileName: 'Sep 7 - IRS Authorized Payment Provider.pdf',
      content: 'fixture-estimated-q3',
      result: cachedResult('1040-ES', 0.98, { taxYear: 2025, paymentAmount: 38000 }),
    },
    {
      fileName: 'W-2_Form_2025_Carter_Employee_Copy.pdf',
      content: 'fixture-w2',
      result: cachedResult('W-2', 0.98, { employer: { name: 'Skyline Games Inc.' }, wages: 1302662.98 }),
    },
    {
      fileName: '2025-Spouse-IRA-5678-Form-1099-R.pdf',
      content: 'fixture-1099r-spouse',
      result: cachedResult('1099-R', 0.99, { payerName: 'Fidelity', grossDistribution: 7000 }),
    },
  ];

  const initialMessage = [
    `I'd like to file my 2025 tax return. My workspace is at ${workspacePath}.`,
    '',
    'I have the following documents in my workspace:',
    ...documents.map((document) => `- ${document.fileName}`),
    '',
    'Please start by parsing each document listed above using parseDocument, then proceed with the tax filing process.',
  ].join('\n');

  const assistantTurns: ReplayAssistantTurn[] = [
    {
      content: '',
      toolCalls: documents.map((document, index) => ({
        id: `parse-${index + 1}`,
        name: 'parseDocument',
        args: { filePath: path.join(docsDir, document.fileName) },
      })),
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'add-w2-g',
          name: 'addW2',
          args: {
            data: {
              employer: {
                name: 'Acme Search LLC',
                ein: '77-1493781',
                address: '500 Market Street, Redwood City, CA 94063, USA',
              },
              employee: {
                name: 'Sam Carter',
                address: '123 Example Street, Redwood City, CA 94063',
              },
              wages: 402100.13,
              federalWithheld: 98139.3,
              socialSecurityWages: 176100,
              socialSecurityTax: 10918.2,
              medicareWages: 415353.97,
              medicareTax: 7960.82,
              box12: [
                { code: 'D', amount: 23500 },
                { code: 'W', amount: 4300 },
              ],
              stateWithheld: 33164.54,
            },
          },
        },
        {
          id: 'add-w2-r',
          name: 'addW2',
          args: {
            data: {
              employer: {
                name: 'Skyline Games Inc.',
                ein: '20-1998364',
                address: '900 Harbor Boulevard, San Mateo, CA 94401',
              },
              employee: {
                name: 'Alex Carter',
                address: '123 Example Street, Redwood City, CA 94063',
              },
              wages: 1302662.98,
              federalWithheld: 306455.03,
              socialSecurityWages: 176100,
              socialSecurityTax: 10918.2,
              medicareWages: 1291983.3,
              medicareTax: 28561.61,
              dependentCareBenefits: 5000,
              box12: [{ code: 'D', amount: 23500 }],
              retirementPlan: true,
              stateWithheld: 125478.13,
            },
          },
        },
        {
          id: 'add-1099r-taxpayer',
          name: 'add1099R',
          args: {
            data: {
              payerName: 'National Financial Services LLC as agent for FIDELITY INVESTMENTS',
              recipientName: 'Alex Carter',
              grossDistribution: 6997.92,
              taxableAmount: 6997.92,
              distributionCode: '2',
              isIRA: true,
              recipient: 'taxpayer',
            },
          },
        },
        {
          id: 'add-1099r-spouse',
          name: 'add1099R',
          args: {
            data: {
              payerName: 'National Financial Services LLC as agent for FIDELITY INVESTMENTS',
              recipientName: 'Sam Carter',
              grossDistribution: 7000,
              taxableAmount: 7000,
              distributionCode: '2',
              isIRA: true,
              recipient: 'spouse',
            },
          },
        },
        {
          id: 'set-estimated-payments',
          name: 'setEstimatedPayments',
          args: {
            estimatedPayments: {
              q1: 29000,
              q2: 29000,
              q3: 38000,
            },
          },
        },
      ],
    },
    {
      content: 'I parsed the documents and captured the W-2s, two IRA conversions, and three estimated payments. Please confirm filing status, primary taxpayer, and whether there are dependents.',
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'set-filing-status',
          name: 'setFilingStatus',
          args: { filingStatus: 'married-filing-jointly' },
        },
      ],
    },
    {
      content: 'I have married filing jointly. Next I need dates of birth and dependent basics.',
    },
    {
      content: 'I have the dates of birth. Please confirm I should use the shared Redwood City home address from the tax documents.',
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'set-taxpayer-info',
          name: 'setTaxpayerInfo',
          args: {
            taxpayer: {
              firstName: 'Alex',
              lastName: 'Carter',
              dateOfBirth: '1988-02-14',
              address: {
                street: '123 Example Street',
                city: 'Redwood City',
                state: 'CA',
                zip: '94063',
              },
            },
            spouse: {
              firstName: 'Sam',
              lastName: 'Carter',
              dateOfBirth: '1990-06-03',
              address: {
                street: '123 Example Street',
                city: 'Redwood City',
                state: 'CA',
                zip: '94063',
              },
            },
          },
        },
        {
          id: 'set-dependents-initial',
          name: 'setDependents',
          args: {
            dependents: [
              {
                firstName: 'Maya',
                lastName: 'Carter',
                dateOfBirth: '2020-05-10',
                relationship: 'daughter',
              },
              {
                firstName: 'Noah',
                lastName: 'Carter',
                dateOfBirth: '2022-09-15',
                relationship: 'son',
              },
            ],
          },
        },
      ],
    },
    {
      content: '',
      toolCalls: [{ id: 'show-situations-1', name: 'showSituationChecklist', args: {} }],
    },
    {
      content: 'Household details are saved. I also showed the tax situation checklist so we can drive the remaining follow-up questions.',
    },
    {
      content: '',
      toolCalls: [{ id: 'show-situations-2', name: 'showSituationChecklist', args: {} }],
    },
    {
      content: 'The selected situations now include SALT, child care, HSA, mortgage interest, charitable gifts, IRA basis, and estimated payments. Let’s gather child care details first.',
    },
    {
      content: 'Please provide the child care provider name, address, and EIN.',
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'add-child-care',
          name: 'addChildCare',
          args: {
            data: {
              providers: [
                {
                  name: 'Happy Trails Child Care Center',
                  address: '77 Sample Avenue, Sunnyvale, CA',
                  ein: '12-3456789',
                  amountPaid: 12652,
                },
              ],
              qualifyingPersons: [
                {
                  name: 'Maya Carter',
                  qualifiedExpenses: 12652,
                },
              ],
              dependentCareBenefits: 5000,
            },
          },
        },
      ],
    },
    {
      content: 'Child care is saved. Next I need the dependent eligibility confirmations for both children.',
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'set-dependents-eligibility',
          name: 'setDependents',
          args: {
            dependents: [
              {
                firstName: 'Maya',
                lastName: 'Carter',
                dateOfBirth: '2020-05-10',
                relationship: 'daughter',
                hasRequiredSSN: true,
                livedWithTaxpayerMoreThanHalfYear: true,
                livedInUSMoreThanHalfYear: true,
              },
              {
                firstName: 'Noah',
                lastName: 'Carter',
                dateOfBirth: '2022-09-15',
                relationship: 'son',
                hasRequiredSSN: true,
                livedWithTaxpayerMoreThanHalfYear: true,
                livedInUSMoreThanHalfYear: true,
              },
            ],
          },
        },
      ],
    },
    {
      content: 'Dependent eligibility is saved. Next let’s capture HSA details.',
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'add-hsa',
          name: 'addHSA',
          args: {
            data: {
              coverageType: 'self-only',
              contributions: 0,
              employerContributions: 4300,
              distributions: 0,
              qualifiedExpenses: 0,
              isOver55: false,
            },
          },
        },
      ],
    },
    {
      content: 'HSA is saved. Now I need the Form 8606 details for Alex.',
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'add-8606-taxpayer',
          name: 'addForm8606Data',
          args: {
            person: 'taxpayer',
            data: {
              nondeductibleTraditionalContributions: 7000,
              traditionalToRothConversions: 6997.92,
              yearEndTraditionalIRAValue: 0,
              traditionalIRADistributions: 6997.92,
            },
          },
        },
      ],
    },
    {
      content: 'Taxpayer IRA basis is saved. Now the same Form 8606 questions for Sam.',
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'add-8606-spouse',
          name: 'addForm8606Data',
          args: {
            person: 'spouse',
            data: {
              nondeductibleTraditionalContributions: 7000,
              traditionalToRothConversions: 7000,
              yearEndTraditionalIRAValue: 0,
              traditionalIRADistributions: 7000,
            },
          },
        },
      ],
    },
    {
      content: 'Both IRA conversions are saved. Next let’s capture mortgage interest.',
    },
    {
      content: 'Please provide the current loan balance, origination date, and whether this loan is a refinance.',
    },
    {
      content: 'Because this was a refinance, I need the original acquisition debt date and prior balance as well.',
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'add-1098',
          name: 'add1098',
          args: {
            data: {
              lenderName: 'Example Home Lending',
              mortgageInterestReceived: 28597.08,
              outstandingPrincipal: 1006898.09,
              originationDate: '2020-09-23',
              isRefinance: true,
              refinancedFromOriginationDate: '2017-11-07',
              refinancedFromOutstandingPrincipal: 1100000,
              loanProceedsUsedToBuyBuildImprove: true,
            },
          },
        },
      ],
    },
    {
      content: 'Mortgage details are saved. Next let’s record charitable donations.',
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'set-itemized-deductions-charity',
          name: 'setItemizedDeductions',
          args: {
            itemized: {
              mortgages: [
                {
                  lenderName: 'Example Home Lending',
                  mortgageInterestReceived: 28597.08,
                  outstandingPrincipal: 1006898.09,
                  originationDate: '2020-09-23',
                  isRefinance: true,
                  refinancedFromOriginationDate: '2017-11-07',
                  refinancedFromOutstandingPrincipal: 1100000,
                  loanProceedsUsedToBuyBuildImprove: true,
                },
              ],
              mortgageInterest: 28597.08,
              charitableCash: 50,
              charitableNonCash: 500,
              charitableCarryover: 0,
              charitableContributions: 550,
            },
          },
        },
      ],
    },
    {
      content: 'Charitable donations are saved. For SALT, I need the real estate tax amounts so I can total them.',
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'calculate-line-salt',
          name: 'calculateLine',
          args: {
            label: 'Total real estate taxes paid in 2025',
            operations: [
              {
                op: 'add',
                values: [10285.7, 10209.4],
                decimals: 2,
              },
            ],
          },
        },
      ],
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'set-itemized-deductions-salt',
          name: 'setItemizedDeductions',
          args: {
            itemized: {
              stateIncomeTax: 158642.67,
              realEstateTaxes: 20495.1,
              personalPropertyTax: 0,
              stateAndLocalTaxes: 179137.77,
              mortgages: [
                {
                  lenderName: 'Example Home Lending',
                  mortgageInterestReceived: 28597.08,
                  outstandingPrincipal: 1006898.09,
                  originationDate: '2020-09-23',
                  isRefinance: true,
                  refinancedFromOriginationDate: '2017-11-07',
                  refinancedFromOutstandingPrincipal: 1100000,
                  loanProceedsUsedToBuyBuildImprove: true,
                },
              ],
              mortgageInterest: 28597.08,
              charitableCash: 50,
              charitableNonCash: 500,
              charitableCarryover: 0,
              charitableContributions: 550,
            },
          },
        },
      ],
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'calculate-taxes',
          name: 'calculateTaxes',
          args: { mode: 'compareDeductions' },
        },
      ],
    },
    {
      content: '',
      toolCalls: [{ id: 'validate-profile', name: 'validateProfile', args: {} }],
    },
    {
      content: 'Draft return is ready and the profile validates cleanly. Reply with APPROVE PDF FILL to generate the federal PDFs.',
    },
    {
      content: '',
      toolCalls: [
        {
          id: 'fill-pdf',
          name: 'fillPDF',
          args: { workspacePath },
        },
      ],
    },
    {
      content: 'Your filled federal forms have been generated in the workspace output folder.',
    },
    {
      content: 'Here is a short checklist for paying the balance due and filing the return.',
    },
    {
      content: 'Here is a line-by-line review of the Form 1040 and the key supporting forms that feed it.',
    },
  ];

  return {
    initialMessage,
    documents,
    assistantTurns,
    checklistSelections: [
      ['mortgage', 'donations'],
      ['mortgage', 'donations', 'salt', 'child_care', 'hsa', 'ira_401k', 'estimated_payments'],
    ],
    replies: [
      'Married filing jointly. Alex Carter is listed first. Two dependents.',
      'Alex Carter born 1988-02-14. Sam Carter born 1990-06-03. Maya Carter 2020-05-10 daughter. Noah Carter 2022-09-15 son.',
      'Yes, use the shared home address.',
      'Show me the tax situation list.',
      'Yes. 12652. One child.',
      'Happy Trails Child Care Center, 77 Sample Avenue, Sunnyvale, EIN 12-3456789.',
      'Yes, yes, yes.',
      'Self-only coverage. No additional contributions or distributions.',
      'Yes, 7000, no year-end balance.',
      'Yes, 7000, no year-end balance.',
      'Manual entry. Example Home Lending. 28597.08 interest.',
      '1006898.09 balance. 2020-09-23. Yes, refinance.',
      '2017-11-07 original date. 1100000 prior balance. Loan was used to buy/build/improve.',
      '50 cash. 500 non-cash. No carryover.',
      'No other SALT items. Real estate taxes were 10285.7 and 10209.4. No personal property tax.',
      'APPROVE PDF FILL',
      'Help me prepare for payment or e-filing steps.',
      'Review the 1040 line by line.',
    ],
  };
}
