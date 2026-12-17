import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";
import { formatPromptCacheRemaining, resolvePromptCacheStatus } from "./promptCacheStatus.ts";

const NOW = Date.parse("2026-12-17T10:00:00.000Z");
const HOUR = 3_600_000;
const iso = (ms: number) => DateTime.formatIso(DateTime.makeUnsafe(ms));

describe("resolvePromptCacheStatus", () => {
  it("is unknown without an expiry", () => {
    expect(resolvePromptCacheStatus(null, NOW)).toEqual({ state: "unknown" });
    expect(resolvePromptCacheStatus({ promptCacheExpiresAt: null }, NOW)).toEqual({
      state: "unknown",
    });
  });

  it("reports the remaining share of the TTL while warm", () => {
    const status = resolvePromptCacheStatus(
      {
        promptCacheExpiresAt: iso(NOW + HOUR / 2),
        promptCacheTtlMs: HOUR,
      },
      NOW,
    );
    expect(status).toEqual({ state: "warm", fraction: 0.5, remainingMs: HOUR / 2 });
  });

  it("derives the TTL from updatedAt when the provider omits it", () => {
    const status = resolvePromptCacheStatus(
      {
        promptCacheExpiresAt: iso(NOW + HOUR / 3),
        updatedAt: iso(NOW - (2 * HOUR) / 3),
      },
      NOW,
    );
    expect(status.state).toBe("warm");
    if (status.state !== "warm") return;
    expect(status.fraction).toBeCloseTo(1 / 3, 5);
  });

  it("is cold once the expiry has passed", () => {
    const status = resolvePromptCacheStatus(
      { promptCacheExpiresAt: iso(NOW - 1), promptCacheTtlMs: HOUR },
      NOW,
    );
    expect(status).toEqual({ state: "cold", fraction: 0, remainingMs: 0 });
  });

  it("is unknown when no TTL can be determined", () => {
    expect(resolvePromptCacheStatus({ promptCacheExpiresAt: iso(NOW + 1000) }, NOW)).toEqual({
      state: "unknown",
    });
  });
});

describe("resolvePromptCacheStatus cache hit ratio", () => {
  it("reports the cached share of last turn's input when no expiry is reported", () => {
    expect(resolvePromptCacheStatus({ inputTokens: 1_000, cachedInputTokens: 800 }, NOW)).toEqual({
      state: "hit",
      fraction: 0.8,
    });
  });

  it("stays unknown without input counts", () => {
    expect(resolvePromptCacheStatus({ cachedInputTokens: 800 }, NOW)).toEqual({
      state: "unknown",
    });
    expect(resolvePromptCacheStatus({ inputTokens: 0, cachedInputTokens: 0 }, NOW)).toEqual({
      state: "unknown",
    });
  });
});

describe("formatPromptCacheRemaining", () => {
  it("rounds up to whole minutes, then seconds", () => {
    expect(formatPromptCacheRemaining(60 * 60_000)).toBe("60m");
    expect(formatPromptCacheRemaining(4 * 60_000 + 1)).toBe("5m");
    expect(formatPromptCacheRemaining(42_000)).toBe("42s");
  });
});
