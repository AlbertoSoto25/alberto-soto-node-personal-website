import { ApiError } from '../errors/ApiError.js';

export async function handle(_event, _responseStream) {
  throw new ApiError(501, 'Not implemented');
}
