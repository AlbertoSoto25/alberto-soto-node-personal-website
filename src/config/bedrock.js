import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const bedrockConfig = {
  modelId: requireEnv('BEDROCK_MODEL_ID'),
  maxTokens: (() => {
    const val = parseInt(requireEnv('BEDROCK_MAX_TOKENS'), 10);
    if (isNaN(val) || val <= 0) throw new Error('BEDROCK_MAX_TOKENS must be a positive integer');
    return val;
  })(),
  systemPromptKey: requireEnv('BEDROCK_SYSTEM_PROMPT_KEY'),
  guardrailId: requireEnv('BEDROCK_GUARDRAIL_ID'),
  guardrailVersion: process.env.BEDROCK_GUARDRAIL_VERSION ?? 'DRAFT',
  temperature: (() => {
    const raw = process.env.BEDROCK_TEMPERATURE;
    if (!raw) return undefined;
    const val = parseFloat(raw);
    if (isNaN(val) || val < 0 || val > 1) throw new Error('BEDROCK_TEMPERATURE must be a float in [0, 1]');
    return val;
  })(),
};

export const bedrockClient = new BedrockRuntimeClient();
