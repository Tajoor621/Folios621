import type { AuditEntry, RateState } from "@/lib/halden/types";

export interface TokenDecision {
  ok: boolean;
  retryAfterMs: number;
  rate: RateState;
}

export function defaultRate(): RateState {
  return { perSecond: 2, perMinute: 30, secondMarks: [], minuteMarks: [] };
}

export function clampRate(perSecond: number, perMinute: number): Pick<RateState, "perSecond" | "perMinute"> {
  const second = Math.min(2, Math.max(1, Math.round(perSecond)));
  const minute = Math.min(30, Math.max(1, Math.round(perMinute)));
  return { perSecond: second, perMinute: minute };
}

export function takeToken(rate: RateState, now: number): TokenDecision {
  const limits = clampRate(rate.perSecond, rate.perMinute);
  const secondMarks = rate.secondMarks.filter((stamp) => now - stamp < 1000);
  const minuteMarks = rate.minuteMarks.filter((stamp) => now - stamp < 60_000);
  const base: RateState = { ...rate, ...limits, secondMarks, minuteMarks };
  if (secondMarks.length >= limits.perSecond) {
    return { ok: false, retryAfterMs: Math.max(0, secondMarks[0] + 1000 - now), rate: base };
  }
  if (minuteMarks.length >= limits.perMinute) {
    return { ok: false, retryAfterMs: Math.max(0, minuteMarks[0] + 60_000 - now), rate: base };
  }
  return {
    ok: true,
    retryAfterMs: 0,
    rate: {
      ...base,
      secondMarks: [...secondMarks, now].slice(-limits.perSecond),
      minuteMarks: [...minuteMarks, now].slice(-limits.perMinute),
    },
  };
}

export function rateUsage(rate: RateState, now: number): { second: number; minute: number } {
  return {
    second: rate.secondMarks.filter((stamp) => now - stamp < 1000).length,
    minute: rate.minuteMarks.filter((stamp) => now - stamp < 60_000).length,
  };
}

export function limitedDetail(retryAfterMs: number): string {
  const seconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return `Rate limit held this request. Try again in ${seconds}s. The limiter cannot be turned off.`;
}

export function audit(
  action: AuditEntry["action"],
  result: AuditEntry["result"],
  detail: string,
  at: string,
): AuditEntry {
  return { id: crypto.randomUUID(), at, action, result, detail };
}
