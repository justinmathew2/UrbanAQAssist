import {
  PRESET_LOCATIONS,
  buildWinterSmogSimulation,
  fetchOpenMeteoSnapshot,
  searchOpenMeteoLocations,
} from '@shared/airQuality';
import { BoundedTtlCache } from '@shared/cache';
import {
  type GeminiApiResponse,
  buildDeterministicGroundedResponse,
  buildGeminiRequestBody,
  parseGeminiApiResponse,
  sanitizeUserPrompt,
} from '@shared/copilot';
import { DEFAULT_HOUSEHOLD_PROFILE, generateAssistantPlan } from '@shared/engine';
import type {
  AirQualitySnapshot,
  AssistantPlan,
  ChatMessage,
  CopilotResponse,
  HouseholdProfile,
  LocationInfo,
} from '@shared/types';

export interface PresetsPayload {
  presets: LocationInfo[];
  defaultProfile: HouseholdProfile;
}

const IS_STATIC_DEPLOY = import.meta.env.VITE_STATIC_MODE === 'true';
const clientSnapshotCache = new BoundedTtlCache<AirQualitySnapshot>(15 * 60_000, 60);

async function browserFetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function tryApiJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  if (IS_STATIC_DEPLOY) {
    return null;
  }
  try {
    const res = await fetch(url, init);
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return null;
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || `Request failed with status ${res.status}`);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Request failed')) {
      throw err;
    }
    return null;
  }
}

async function getBrowserSnapshot(
  location: LocationInfo,
  simulateSevereSmog: boolean,
): Promise<AirQualitySnapshot> {
  if (simulateSevereSmog) {
    return buildWinterSmogSimulation(location);
  }
  const key = `${location.latitude.toFixed(2)},${location.longitude.toFixed(2)}`;
  const cached = clientSnapshotCache.get(key);
  if (cached) {
    return { ...cached, location };
  }
  try {
    const snapshot = await fetchOpenMeteoSnapshot(location, browserFetchJson);
    clientSnapshotCache.set(key, snapshot);
    return snapshot;
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'network unavailable';
    console.warn(`[client] Using simulated winter-smog telemetry: ${reason}`);
    return buildWinterSmogSimulation(location);
  }
}

/** Loads preset winter-smog cities and default household profile. */
export async function fetchPresets(): Promise<PresetsPayload> {
  const apiResult = await tryApiJson<PresetsPayload>('/api/presets');
  if (apiResult) return apiResult;
  return {
    presets: PRESET_LOCATIONS,
    defaultProfile: DEFAULT_HOUSEHOLD_PROFILE,
  };
}

/** Searches matching urban locations via backend API or direct Open-Meteo geocoding. */
export async function searchLocationsApi(query: string): Promise<LocationInfo[]> {
  const apiResult = await tryApiJson<{ results: LocationInfo[] }>(
    `/api/locations?q=${encodeURIComponent(query)}`,
  );
  if (apiResult) return apiResult.results;
  return searchOpenMeteoLocations(query, browserFetchJson);
}

/** Fetches telemetry and computes the complete personalized AssistantPlan. */
export async function fetchPlanApi(params: {
  location: LocationInfo;
  profile: HouseholdProfile;
  communityFamilies: number;
  simulateSevereSmog: boolean;
}): Promise<AssistantPlan> {
  const apiResult = await tryApiJson<AssistantPlan>('/api/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (apiResult) return apiResult;

  const snapshot = await getBrowserSnapshot(params.location, params.simulateSevereSmog);
  return generateAssistantPlan(snapshot, params.profile, params.communityFamilies);
}

/** Queries the grounded GenAI copilot or falls back to deterministic grounded synthesis. */
export async function askCopilotApi(params: {
  location: LocationInfo;
  profile: HouseholdProfile;
  question: string;
  history: ChatMessage[];
  simulateSevereSmog: boolean;
  optionalApiKey?: string;
}): Promise<CopilotResponse> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.optionalApiKey?.trim()) {
    headers['x-gemini-api-key'] = params.optionalApiKey.trim();
  }
  const apiResult = await tryApiJson<CopilotResponse>('/api/assistant', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      location: params.location,
      profile: params.profile,
      question: params.question,
      history: params.history,
      simulateSevereSmog: params.simulateSevereSmog,
    }),
  });
  if (apiResult) return apiResult;

  const snapshot = await getBrowserSnapshot(params.location, params.simulateSevereSmog);
  const plan = generateAssistantPlan(snapshot, params.profile);
  const { sanitized, flaggedInjection } = sanitizeUserPrompt(params.question);
  if (flaggedInjection) {
    return buildDeterministicGroundedResponse(sanitized, plan, params.profile, true);
  }

  return requestClientGeminiOrFallback(
    sanitized,
    plan,
    params.profile,
    params.history,
    params.optionalApiKey?.trim(),
  );
}

async function requestClientGeminiOrFallback(
  sanitized: string,
  plan: AssistantPlan,
  profile: HouseholdProfile,
  history: ChatMessage[],
  apiKey?: string,
): Promise<CopilotResponse> {
  if (!apiKey) {
    return buildDeterministicGroundedResponse(sanitized, plan, profile, false);
  }
  try {
    const model = 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(buildGeminiRequestBody(sanitized, plan, profile, history)),
    });
    if (res.ok) {
      const data = (await res.json()) as GeminiApiResponse;
      return parseGeminiApiResponse(data, model, plan);
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'request failed';
    console.warn(`[client] Gemini request failed, using grounded fallback: ${reason}`);
  }
  return buildDeterministicGroundedResponse(sanitized, plan, profile, false);
}
