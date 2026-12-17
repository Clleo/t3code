import { useEffect, useState } from "react";
import { useGT } from "gt-react";
import {
  formatPromptCacheRemaining,
  resolvePromptCacheStatus,
  type PromptCacheUsageInput,
} from "@t3tools/client-runtime/prompt-cache-status";

import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { useFormattingLocale } from "~/i18n/I18nProvider";
import { formatContextWindowTokens } from "~/lib/contextWindow";
import { cn } from "~/lib/utils";

const RING_RADIUS = 4.5;
const RING_CENTER = 6;

export interface ComposerContextUsage {
  readonly usedTokens: number | null;
  readonly maxTokens: number | null;
}

/** Filled wedge from 12 o'clock clockwise, covering `fraction` of the circle. */
function wedgePath(fraction: number): string {
  const c = RING_CENTER;
  const r = RING_RADIUS;
  if (fraction >= 0.999) {
    return `M${c} ${c - r} A${r} ${r} 0 1 1 ${c} ${c + r} A${r} ${r} 0 1 1 ${c} ${c - r} Z`;
  }
  const angle = fraction * 2 * Math.PI;
  const x = c + r * Math.sin(angle);
  const y = c - r * Math.cos(angle);
  const largeArc = fraction > 0.5 ? 1 : 0;
  return `M${c} ${c} L${c} ${c - r} A${r} ${r} 0 ${largeArc} 1 ${x.toFixed(3)} ${y.toFixed(3)} Z`;
}

/**
 * Prompt-cache state for the active thread: a filled blue disk that empties clockwise as the
 * cache cools, turning grey outline once cold. Shows the countdown (or the cached share for
 * providers without expiry) and context usage beside it.
 */
export function ComposerCacheStatus(props: {
  readonly usage: PromptCacheUsageInput | null;
  readonly context: ComposerContextUsage | null;
}) {
  const gt = useGT();
  const formattingLocale = useFormattingLocale();
  const [now, setNow] = useState(() => Date.now());
  const expiresAt = props.usage?.promptCacheExpiresAt ?? null;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the countdown ticking via a timer while mounted
  useEffect(() => {
    if (!expiresAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  const status = resolvePromptCacheStatus(props.usage, now);
  const usedTokens = props.context?.usedTokens ?? null;
  const maxTokens = props.context?.maxTokens ?? null;
  if (status.state === "unknown" && usedTokens === null) return null;

  const warm = status.state === "warm" || status.state === "hit";
  const fraction = status.state === "unknown" ? 0 : status.fraction;
  const countdown =
    status.state === "unknown"
      ? null
      : status.state === "hit"
        ? `${Math.round(status.fraction * 100)}%`
        : status.state === "cold"
          ? gt`Cold`
          : formatPromptCacheRemaining(status.remainingMs);
  const usedLabel =
    usedTokens === null ? null : formatContextWindowTokens(usedTokens, formattingLocale);
  const maxLabel =
    maxTokens === null ? null : formatContextWindowTokens(maxTokens, formattingLocale);

  const cacheTooltip =
    status.state === "hit"
      ? gt`Last turn: ${{ percent: `${Math.round(status.fraction * 100)}%` }} of input read from cache`
      : status.state === "warm"
        ? gt`Prompt cache warm for ${{ remaining: formatPromptCacheRemaining(status.remainingMs) }}`
        : status.state === "cold"
          ? gt`Prompt cache expired`
          : null;
  const contextTooltip =
    usedLabel === null
      ? null
      : maxLabel
        ? gt`Context ${{ used: usedLabel }} of ${{ max: maxLabel }} tokens`
        : gt`Context ${{ used: usedLabel }} tokens`;

  return (
    <span
      data-composer-control-label
      data-prompt-cache-state={status.state}
      className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground"
    >
      {status.state !== "unknown" ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <span className="flex items-center gap-1.5">
                <span className="text-muted-foreground/70">{gt`Cache`}</span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 12 12"
                  className={cn("size-3.5", warm ? "text-info" : "text-muted-foreground/60")}
                >
                  <circle
                    cx={RING_CENTER}
                    cy={RING_CENTER}
                    r={RING_RADIUS}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.25"
                  />
                  {warm && fraction > 0 ? (
                    <path d={wedgePath(fraction)} fill="currentColor" />
                  ) : null}
                </svg>
                <span
                  className={cn("tabular-nums", warm ? "text-info" : "text-muted-foreground/70")}
                >
                  {countdown}
                </span>
              </span>
            }
          />
          <TooltipPopup>{cacheTooltip}</TooltipPopup>
        </Tooltip>
      ) : null}
      {usedLabel !== null ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <span className="tabular-nums">
                {status.state !== "unknown" ? (
                  <span className="text-muted-foreground/50">· </span>
                ) : null}
                {gt`${{ used: usedLabel }} tok`}
              </span>
            }
          />
          <TooltipPopup>{contextTooltip}</TooltipPopup>
        </Tooltip>
      ) : null}
    </span>
  );
}
