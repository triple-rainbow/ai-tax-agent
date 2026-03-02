import type { LLMProvider } from '../llm/provider.js';

export interface Question {
  field: string;
  question: string;
  choices?: string[];
}

/** Hardcoded questions for known fields */
const HARDCODED_QUESTIONS: Record<string, { question: string; choices?: string[] }> = {
  filingStatus: {
    question: 'What is your filing status?',
    choices: [
      'single',
      'married-filing-jointly',
      'married-filing-separately',
      'head-of-household',
      'qualifying-surviving-spouse',
    ],
  },
  'taxpayer.address': {
    question: 'What is your current mailing address? (street, city, state, zip)',
  },
  'taxpayer.dateOfBirth': {
    question: 'What is your date of birth? (YYYY-MM-DD)',
  },
  'taxpayer.firstName': {
    question: 'What is your first name?',
  },
  'taxpayer.lastName': {
    question: 'What is your last name?',
  },
  'taxpayer.ssn': {
    question: 'What is your Social Security Number? (XXX-XX-XXXX)',
  },
  taxpayer: {
    question: 'We could not find your personal information. What is your full name?',
  },
};

/**
 * Generates questions for each missing field.
 * Uses hardcoded questions for known fields, or the LLM for contextual questions.
 */
export async function generateQuestions(
  missingFields: string[],
  llm?: LLMProvider,
  context?: string,
): Promise<Question[]> {
  const questions: Question[] = [];

  for (const field of missingFields) {
    const hardcoded = HARDCODED_QUESTIONS[field];
    if (hardcoded) {
      questions.push({ field, ...hardcoded });
    } else if (llm) {
      // Use LLM to generate a contextual question
      const prompt = `Generate a clear, concise question to ask a taxpayer for the following missing tax field: "${field}".${context ? ` Context: ${context}` : ''} Reply with just the question text, nothing else.`;
      try {
        const question = await llm.complete(prompt);
        questions.push({ field, question: question.trim() });
      } catch {
        // Fallback to generic question
        questions.push({ field, question: `Please provide your ${field}:` });
      }
    } else {
      questions.push({ field, question: `Please provide your ${field}:` });
    }
  }

  return questions;
}
