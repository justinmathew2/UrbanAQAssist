import type {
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

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Request failed with status ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function fetchPresets(): Promise<PresetsPayload> {
  const res = await fetch('/api/presets');
  return handleJson<PresetsPayload>(res);
}

export async function searchLocationsApi(query: string): Promise<LocationInfo[]> {
  const res = await fetch(`/api/locations?q=${encodeURIComponent(query)}`);
  const data = await handleJson<{ results: LocationInfo[] }>(res);
  return data.results;
}

export async function fetchPlanApi(params: {
  location: LocationInfo;
  profile: HouseholdProfile;
  communityFamilies: number;
  simulateSevereSmog: boolean;
}): Promise<AssistantPlan> {
  const res = await fetch('/api/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleJson<AssistantPlan>(res);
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
  const res = await fetch('/api/assistant', {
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
  return handleJson<CopilotResponse>(res);
}
