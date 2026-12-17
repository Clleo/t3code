export interface PromptCacheUsageInput {
  readonly promptCacheExpiresAt?: string | null | undefined;
  readonly promptCacheTtlMs?: number | null | undefined;
  readonly updatedAt?: string | null | undefined;
  /** Last turn's input tokens and how many of them were read from cache (Codex reports these, not expiry). */
  readonly inputTokens?: number | null | undefined;
  readonly cachedInputTokens?: number | null | undefined;
}

export type PromptCacheStatus =
  | { readonly state: "unknown" }
  | {
      /** Provider reports no expiry; shows the share of last turn's input served from cache. */
      readonly state: "hit";
      /** Cached share of input tokens, 0..1. */
      readonly fraction: number;
    }
  | {
      readonly state: "warm" | "cold";
      /** Share of the cache lifetime still left, 0..1. Drives the ring fill. */
      readonly fraction: number;
      readonly remainingMs: number;
    };

function parseTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

/**
 * Remaining prompt-cache lifetime for the latest provider turn. Unknown when the provider
 * reported no expiry, so the UI can show a placeholder instead of a stale countdown.
 */
export function resolvePromptCacheStatus(
  usage: PromptCacheUsageInput | null | undefined,
  now: number,
): PromptCacheStatus {
  const expiresAt = parseTime(usage?.promptCacheExpiresAt);
  if (expiresAt === null) return resolveCacheHitRatio(usage);

  const remainingMs = Math.max(0, expiresAt - now);
  if (remainingMs === 0) return { state: "cold", fraction: 0, remainingMs: 0 };

  const ttlMs =
    typeof usage?.promptCacheTtlMs === "number" && usage.promptCacheTtlMs > 0
      ? usage.promptCacheTtlMs
      : (() => {
          const updatedAt = parseTime(usage?.updatedAt);
          return updatedAt === null ? null : expiresAt - updatedAt;
        })();
  if (ttlMs === null || ttlMs <= 0) return { state: "unknown" };

  return {
    state: "warm",
    fraction: Math.min(1, remainingMs / ttlMs),
    remainingMs,
  };
}

function resolveCacheHitRatio(usage: PromptCacheUsageInput | null | undefined): PromptCacheStatus {
  const input = usage?.inputTokens;
  const cached = usage?.cachedInputTokens;
  if (typeof input !== "number" || typeof cached !== "number" || input <= 0) {
    return { state: "unknown" };
  }
  return { state: "hit", fraction: Math.min(1, Math.max(0, cached / input)) };
}

/** Compact countdown label: "60m", "5m", "42s". */
export function formatPromptCacheRemaining(remainingMs: number): string {
  const totalSeconds = Math.ceil(remainingMs / 1_000);
  if (totalSeconds >= 60) return `${Math.ceil(totalSeconds / 60)}m`;
  return `${totalSeconds}s`;
}
