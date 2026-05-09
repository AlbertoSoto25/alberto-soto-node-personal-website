import { resolveOrigin } from '../config/cors.js';
import { isAllowed } from '../services/rateLimiter.js';
import { streamAnswer } from '../services/askService.js';
import { ApiError } from '../errors/ApiError.js';

export async function handle(event, responseStream) {
  console.log('[askController] parsing body');
  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf-8')
    : event.body;

  let questionB64, visitorId;
  try {
    ({ question: questionB64, visitorId } = JSON.parse(rawBody ?? ''));
  } catch {
    throw new ApiError(400, 'Invalid JSON body');
  }
  if (!questionB64 || !visitorId) throw new ApiError(400, 'Missing question or visitorId');

  const question = Buffer.from(questionB64, 'base64').toString('utf-8');
  console.log('[askController] question decoded', { visitorId, questionLength: question.length });

  const ip = (event.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim();
  if (!ip) throw new ApiError(400, 'Missing client IP');

  console.log('[askController] checking rate limit', { ip, visitorId });
  const allowed = await isAllowed(`${ip}:${visitorId}`);
  console.log('[askController] rate limit result', { allowed });
  if (!allowed) throw new ApiError(429, 'Rate limit exceeded');

  const origin = resolveOrigin(event.headers?.['origin'] ?? null);
  const headers = { 'Content-Type': 'text/plain; charset=utf-8' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;

  console.log('[askController] committing response headers', { statusCode: 200, headers });
  responseStream = awslambda.HttpResponseStream.from(responseStream, { statusCode: 200, headers });

  await streamAnswer(question, responseStream);
  console.log('[askController] stream finished');
}
