import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { ApiError } from '../errors/ApiError.js';

const PROMPTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../resources/prompts');

const KNOWN_KEYS = ['alberto_assistant'];

const cache = new Map(
  KNOWN_KEYS.map((key) => {
    const raw = readFileSync(join(PROMPTS_DIR, `${key}.json`), 'utf-8');
    const { systemPrompt, seedTurns } = JSON.parse(raw);
    return [key, { systemPrompt, seedTurns }];
  }),
);

export function getPrompt(key) {
  const prompt = cache.get(key);
  if (!prompt) throw new ApiError(500, `Unknown prompt key: ${key}`);
  return prompt;
}
