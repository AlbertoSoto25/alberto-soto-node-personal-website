const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim().toLowerCase())
  .filter(Boolean);

export function resolveOrigin(requestOrigin) {
  if (!requestOrigin) return null;
  const normalized = requestOrigin.toLowerCase();
  const match = allowedOrigins.find((o) => o === normalized);
  return match ? requestOrigin : null;
}
