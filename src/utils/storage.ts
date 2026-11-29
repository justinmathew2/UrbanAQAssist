/** Safely reads and parses JSON from browser localStorage when available. */
export function loadStoredValue<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'storage unavailable';
    console.warn(`[storage] Unable to read "${key}": ${reason}`);
    return fallback;
  }
}

/** Safely serializes a value to browser localStorage when available. */
export function saveStoredValue<T>(key: string, value: T): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'storage unavailable';
    console.warn(`[storage] Unable to write "${key}": ${reason}`);
  }
}

