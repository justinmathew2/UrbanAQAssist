export const SERVER_CONFIG = {
  port: Number.parseInt(process.env.PORT || '8080', 10) || 8080,
  nodeEnv: process.env.NODE_ENV || 'development',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  maxJsonBodyBytes: '32kb',
  upstreamTimeoutMs: 6500,
  airQualityCacheTtlMs: 15 * 60 * 1000, // 15 minutes
  geocodeCacheTtlMs: 60 * 60 * 1000, // 60 minutes
  maxCacheEntries: 250,
  rateLimitWindowMs: 60 * 1000,
  rateLimitMaxRequests: 90,
  allowedOutboundHosts: new Set([
    'air-quality-api.open-meteo.com',
    'api.open-meteo.com',
    'geocoding-api.open-meteo.com',
    'generativelanguage.googleapis.com',
  ]),
} as const;

