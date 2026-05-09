import { route } from './router.js';
import { ApiError } from './errors/ApiError.js';

export const handler = awslambda.streamifyResponse(async (event, responseStream, _context) => {
  if (event.headers) {
    event.headers = Object.fromEntries(
      Object.entries(event.headers).map(([k, v]) => [k.toLowerCase(), v]),
    );
  }

  const method = (event.requestContext?.http?.method ?? event.httpMethod)?.toUpperCase();
  const path = event.rawPath ?? event.path;

  console.log('[handler] received', JSON.stringify(event));

  try {
    const controller = route(method, path);
    await controller.handle(event, responseStream);
    console.log('[handler] completed', { method, path });
  } catch (err) {
    const statusCode = err instanceof ApiError ? err.statusCode : 500;
    const message = err.message ?? 'Internal server error';

    if (!(err instanceof ApiError)) {
      console.error('[handler] unhandled error:', err);
    } else {
      console.warn('[handler] api error:', { statusCode, message });
    }

    try {
      const errStream = awslambda.HttpResponseStream.from(responseStream, {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
      });
      errStream.write(JSON.stringify({ error: message }));
      errStream.end();
      console.log('[handler] error response sent', { statusCode, message });
    } catch (innerErr) {
      console.error('[handler] could not write error response. Original error:', message, '| Stream error:', innerErr);
    }
  }
});
