import { ConverseStreamCommand } from '@aws-sdk/client-bedrock-runtime';
import { bedrockClient, bedrockConfig } from '../config/bedrock.js';
import { getPrompt } from '../prompts/promptLibrary.js';
import { ApiError } from '../errors/ApiError.js';

export async function streamAnswer(question, responseStream) {
  const { systemPrompt, seedTurns } = getPrompt(bedrockConfig.systemPromptKey);

  const messages = [
    ...seedTurns.map((turn) => [
      { role: 'user', content: [{ text: turn.userContent }] },
      { role: 'assistant', content: [{ text: turn.assistantContent }] },
    ]).flat(),
    { role: 'user', content: [{ text: question }] },
  ];

  const inferenceConfig = { maxTokens: bedrockConfig.maxTokens };
  if (bedrockConfig.temperature !== undefined) {
    inferenceConfig.temperature = bedrockConfig.temperature;
  }

  console.log('[askService] calling Bedrock', {
    modelId: bedrockConfig.modelId,
    guardrailId: bedrockConfig.guardrailId,
    guardrailVersion: bedrockConfig.guardrailVersion,
    maxTokens: bedrockConfig.maxTokens,
    temperature: bedrockConfig.temperature,
    seedTurns: seedTurns.length,
  });

  const command = new ConverseStreamCommand({
    modelId: bedrockConfig.modelId,
    system: [{ text: systemPrompt }],
    messages,
    inferenceConfig,
    guardrailConfig: {
      guardrailIdentifier: bedrockConfig.guardrailId,
      guardrailVersion: bedrockConfig.guardrailVersion,
      streamProcessingMode: 'sync',
    },
  });

  let response;
  try {
    response = await bedrockClient.send(command);
    console.log('[askService] Bedrock stream opened');
  } catch (err) {
    console.error('[askService] Bedrock invocation failed:', err.message);
    throw new ApiError(502, `Bedrock invocation failed: ${err.message}`);
  }

  let chunks = 0;
  let totalChars = 0;
  try {
    for await (const event of response.stream) {
      const chunk = event.contentBlockDelta?.delta?.text;
      if (chunk) {
        responseStream.write(chunk);
        chunks++;
        totalChars += chunk.length;
      }
    }
  } catch (err) {
    console.error('[askService] Bedrock streaming failed:', err.message);
    throw new ApiError(502, `Bedrock streaming failed: ${err.message}`);
  }

  console.log('[askService] stream complete', { chunks, totalChars });
  responseStream.end();
}
