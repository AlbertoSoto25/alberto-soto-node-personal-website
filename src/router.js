import * as askController from './controllers/askController.js';
import * as sessionController from './controllers/sessionController.js';
import { resolveOrigin } from './config/cors.js';
import { ApiError } from './errors/ApiError.js';

const routes = {
  'POST /ask': askController,
  'POST /session': sessionController,
};

const knownPaths = new Set(['/ask', '/session']);

const preflightController = {
  async handle(event, responseStream) {
    const origin = resolveOrigin(event.headers?.['origin'] ?? null);
    const headers = {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    };
    if (origin) headers['Access-Control-Allow-Origin'] = origin;

    const stream = awslambda.HttpResponseStream.from(responseStream, { statusCode: 204, headers });
    stream.end();
  },
};

export function route(method, path) {
  if (method === 'OPTIONS') return preflightController;

  const controller = routes[`${method} ${path}`];
  if (controller) return controller;

  if (knownPaths.has(path)) throw new ApiError(405, `Method not allowed: ${method} ${path}`);
  throw new ApiError(404, `Not found: ${path}`);
}
