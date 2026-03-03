import { select, input, password } from '@inquirer/prompts';

export async function askUser(
  question: string,
  choices?: string[],
  options?: { mask?: boolean },
): Promise<string> {
  if (choices && choices.length > 0) {
    return select({
      message: question,
      choices: choices.map(c => ({ name: c, value: c })),
    });
  }
  if (options?.mask) {
    return password({ message: question, mask: '*' });
  }
  return input({ message: question });
}
