import {
  PRESET_LOCATIONS,
  buildWinterSmogSimulation,
  fetchOpenMeteoSnapshot,
  searchOpenMeteoLocations,
} from '@shared/airQuality';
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

const clientSnapshotCache = new Map<string, { value: AirQualitySnapshot; expiresAt: number }>();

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
  if (cached && Date.now() < cached.expiresAt) {
    return { ...cached.value, location };
  }
  try {
    const snapshot = await fetchOpenMeteoSnapshot(location, browserFetchJson);
    clientSnapshotCache.set(key, { value: snapshot, expiresAt: Date.now() + 15 * 60_000 });
    return snapshot;
  } catch {
    return buildWinterSmogSimulation(location);
  }
}

export async function fetchPresets(): Promise<PresetsPayload> {
  const apiResult = await tryApiJson<PresetsPayload>('/api/presets');
  if (apiResult) return apiResult;
  return {
    presets: PRESET_LOCATIONS,
    defaultProfile: DEFAULT_HOUSEHOLD_PROFILE,
  };
}

export async function searchLocationsApi(query: string): Promise<LocationInfo[]> {
  const apiResult = await tryApiJson<{ results: LocationInfo[] }>(
    `/api/locations?q=${encodeURIComponent(query)}`,
  );
  if (apiResult) return apiResult.results;
  return searchOpenMeteoLocations(query, browserFetchJson);
}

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

  // Static-host execution (e.g., Firebase Hosting)
  const snapshot = await getBrowserSnapshot(params.location, params.simulateSevereSmog);
  const plan = generateAssistantPlan(snapshot, params.profile);
  const { sanitized, flaggedInjection } = sanitizeUserPrompt(params.question);
  if (flaggedInjection) {
    return buildDeterministicGroundedResponse(sanitized, plan, params.profile, true);
  }

  const apiKey = params.optionalApiKey?.trim();
  if (apiKey) {
    try {
      const model = 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(
          buildGeminiRequestBody(sanitized, plan, params.profile, params.history),
        ),
      });
      if (res.ok) {
        const data = (await res.json()) as GeminiApiResponse;
        return parseGeminiApiResponse(data, model, plan);
      }
    } catch {
      // Fall through to deterministic grounded synthesizer
    }
  }

  return buildDeterministicGroundedResponse(sanitized, plan, params.profile, false);
}
