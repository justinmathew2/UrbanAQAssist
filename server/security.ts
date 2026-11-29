import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { SERVER_CONFIG } from './config.js';

export { sanitizeUserPrompt } from '../shared/copilot.js';

export const locationSchema = z.object({
  name: z.string().trim().min(1).max(80),
  country: z.string().trim().min(1).max(80),
  admin1: z.string().trim().max(80).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().trim().min(1).max(64),
});

export const householdProfileSchema = z.object({
  householdSize: z.number().int().min(1).max(15),
  hasChildren: z.boolean(),
  hasElderly: z.boolean(),
  hasRespiratoryCondition: z.boolean(),
  commuteMode: z.enum([
    'car_petrol',
    'two_wheeler',
    'public_transit',
    'walk_cycle',
    'wfh',
  ]),
  commuteKmRoundTrip: z.number().min(0).max(150),
  cookingFuel: z.enum(['gas_lpg', 'biomass_wood', 'induction_electric']),
  heatingSource: z.enum([
    'none',
    'electric_heat_pump',
    'space_heater_resistive',
    'wood_coal_stove',
    'gas_radiator',
  ]),
  housingSeal: z.enum(['drafty', 'standard', 'well_sealed']),
  roomAreaSqm: z.number().min(6).max(250),
  hasHepaPurifier: z.boolean(),
  budgetTier: z.enum(['zero_cost', 'low_cost', 'moderate_upgrade']),
});

export const planRequestSchema = z.object({
  location: locationSchema,
  profile: householdProfileSchema,
  communityFamilies: z.number().int().min(10).max(50000).optional(),
  simulateSevereSmog: z.boolean().optional(),
});

export const assistantRequestSchema = z.object({
  location: locationSchema,
  profile: householdProfileSchema,
  question: z.string().trim().min(2).max(600),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(1200),
      }),
    )
    .max(8)
    .optional(),
  simulateSevereSmog: z.boolean().optional(),
});

export const geocodeQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[\p{L}\p{N}\s,.-]+$/u, 'Query contains unsupported characters'),
});

const GEMINI_KEY_PATTERN = /^[A-Za-z0-9_-]{20,120}$/;

/** Validates an optional per-session Gemini API key header without logging or storing it. */
export function parseOptionalApiKeyHeader(rawHeader: string | undefined): string | undefined {
  if (!rawHeader) return undefined;
  const trimmed = rawHeader.trim();
  return GEMINI_KEY_PATTERN.test(trimmed) ? trimmed : undefined;
}

/** Validates outbound URLs against an explicit HTTPS host allowlist (SSRF protection). */
export function assertAllowedOutboundUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error(`Blocked non-HTTPS outbound URL: ${parsed.protocol}`);
  }
  if (!SERVER_CONFIG.allowedOutboundHosts.has(parsed.hostname)) {
    throw new Error(`Blocked non-allowlisted outbound host: ${parsed.hostname}`);
  }
  return parsed;
}

/** Applies strict defensive HTTP security headers to every response. */
export function securityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  );
  next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

/** Creates a bounded sliding-window rate limiter per client IP. */
export function createRateLimiter(
  windowMs: number = SERVER_CONFIG.rateLimitWindowMs,
  maxRequests: number = SERVER_CONFIG.rateLimitMaxRequests,
) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const current = buckets.get(key);

    if (!current || now > current.resetAt) {
      if (buckets.size > 1000) {
        buckets.clear();
      }
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (current.count >= maxRequests) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait a minute before trying again.',
      });
      return;
    }

    current.count += 1;
    next();
  };
}
