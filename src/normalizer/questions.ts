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
  'taxpayer.firstName': {
    question: 'What is your first name?',
  },
  'taxpayer.lastName': {
    question: 'What is your last name?',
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
      console.log(`    "${field}" -> hardcoded question`);
      questions.push({ field, ...hardcoded });
    } else if (llm) {
      // Use LLM to generate a contextual question
      console.log(`    "${field}" -> generating question via LLM...`);
      const prompt = `Generate a clear, concise question to ask a taxpayer for the following missing tax field: "${field}".${context ? ` Context: ${context}` : ''} Reply with just the question text, nothing else.`;
      try {
        const question = await llm.complete(prompt);
        console.log(`    "${field}" -> LLM question: "${question.trim()}"`);
        questions.push({ field, question: question.trim() });
      } catch {
        console.log(`    "${field}" -> LLM failed, using fallback`);
        questions.push({ field, question: `Please provide your ${field}:` });
      }
    } else {
      console.log(`    "${field}" -> generic fallback question`);
      questions.push({ field, question: `Please provide your ${field}:` });
    }
  }

  return questions;
}
