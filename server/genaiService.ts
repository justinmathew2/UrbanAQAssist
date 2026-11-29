import {
  type GeminiApiResponse,
  buildDeterministicGroundedResponse,
  buildGeminiRequestBody,
  parseGeminiApiResponse,
  sanitizeUserPrompt,
} from '../shared/copilot.js';
import type {
  AssistantPlan,
  ChatMessage,
  CopilotResponse,
  HouseholdProfile,
} from '../shared/types.js';
import { SERVER_CONFIG } from './config.js';
import { assertAllowedOutboundUrl } from './security.js';

export { buildDeterministicGroundedResponse };

/**
 * Generates a grounded GenAI copilot response via Gemini API when a key is available,
 * with automatic fallback to the deterministic grounded synthesizer.
 */
export async function generateCopilotResponse(
  rawQuestion: string,
  plan: AssistantPlan,
  profile: HouseholdProfile,
  history: ChatMessage[] = [],
  optionalRequestApiKey?: string,
): Promise<CopilotResponse> {
  const { sanitized, flaggedInjection } = sanitizeUserPrompt(rawQuestion);
  if (flaggedInjection) {
    return buildDeterministicGroundedResponse(sanitized, plan, profile, true);
  }

  const apiKey = (optionalRequestApiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return buildDeterministicGroundedResponse(sanitized, plan, profile, false);
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    SERVER_CONFIG.geminiModel,
  )}:generateContent`;

  try {
    const safeUrl = assertAllowedOutboundUrl(endpoint);
    const body = buildGeminiRequestBody(sanitized, plan, profile, history);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SERVER_CONFIG.upstreamTimeoutMs + 2500);

    try {
      const response = await fetch(safeUrl, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        throw new Error(`Gemini HTTP ${response.status}`);
      }

      const data = (await response.json()) as GeminiApiResponse;
      return parseGeminiApiResponse(data, SERVER_CONFIG.geminiModel, plan);
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'unknown error';
    console.warn(`[genaiService] Using deterministic fallback: ${reason}`);
    return buildDeterministicGroundedResponse(sanitized, plan, profile, false);
  }
}
