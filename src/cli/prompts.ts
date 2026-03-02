import { select, input } from '@inquirer/prompts';

export async function askUser(question: string, choices?: string[]): Promise<string> {
  if (choices && choices.length > 0) {
    return select({
      message: question,
      choices: choices.map(c => ({ name: c, value: c })),
    });
  }
  return input({ message: question });
}
