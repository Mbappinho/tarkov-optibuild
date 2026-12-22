import { JSON_TARKOV_DEV, USER_AGENT } from "../site";

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 4;

class NonRetryableHttpError extends Error {
  constructor(status: number, path: string) {
    super(`json.tarkov.dev HTTP ${status} (${path})`);
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function shouldRetryStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

export async function fetchTarkovJson<T>(path: string): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(`${JSON_TARKOV_DEV}${path}`, {
        headers: {
          accept: "application/json",
          "user-agent": USER_AGENT,
        },
        // Bypass Next.js's 2MB fetch cache limit on the ~17MB /regular/items dump.
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        if (!shouldRetryStatus(response.status)) {
          throw new NonRetryableHttpError(response.status, path);
        }
        throw new Error(`json.tarkov.dev HTTP ${response.status} (${path})`);
      }
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof NonRetryableHttpError) throw error;
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < MAX_ATTEMPTS) await sleep(400 * attempt);
    }
  }

  throw lastError ?? new Error("json.tarkov.dev unavailable");
}

export const JSON_PATHS = {
  items: "/regular/items",
  traders: "/regular/traders",
  localeFr: "/regular/items_fr",
  localeEn: "/regular/items_en",
} as const;
