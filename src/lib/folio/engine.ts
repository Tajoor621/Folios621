import type {
  ArchivedMessage,
  EngineState,
  FolioError,
  RateConfig,
  ReceiptPolicy,
  StatusItem,
  StepResult,
  TransportMode,
  ViewOnceItem,
} from "./types";

const MAX_PER_SECOND = 2;
const MAX_PER_MINUTE = 30;
const AUDIT_CAP = 48;
const MESSAGE_CAP = 80;

export function clampRate(input: RateConfig): RateConfig {
  const perSecond = Math.min(
    MAX_PER_SECOND,
    Math.max(1, Math.round(Number(input.perSecond)) || 1),
  );
  const perMinute = Math.min(
    MAX_PER_MINUTE,
    Math.max(1, Math.round(Number(input.perMinute)) || 1),
  );
  return { perSecond, perMinute };
}

export function blankState(over: Partial<EngineState> = {}): EngineState {
  const base: EngineState = {
    riskAcceptedAt: "2026-12-22T00:00:00.000Z",
    spareNumberAcknowledged: true,
    platform: "android",
    transport: "unix-socket",
    phase: "connected",
    lockHeld: true,
    tokenHint: "ab12",
    receiptPolicy: "never",
    rate: { perSecond: MAX_PER_SECOND, perMinute: MAX_PER_MINUTE },
    outboundStamps: [],
    messages: [],
    viewOnce: [],
    statuses: [],
    audit: [],
    alerts: [],
    archiveWritable: true,
    senderCanReupload: true,
  };
  return { ...base, ...over, rate: clampRate({ ...base.rate, ...over.rate }) };
}

export function tryAcquire(
  stamps: number[],
  now: number,
  rate: RateConfig,
): { ok: true; stamps: number[] } | { ok: false; retryAfterMs: number; stamps: number[] } {
  const r = clampRate(rate);
  const windowed = stamps.filter((t) => now - t < 60_000);
  const recentSec = windowed.filter((t) => now - t < 1000);
  if (recentSec.length >= r.perSecond) {
    const oldest = Math.min(...recentSec);
    return { ok: false, retryAfterMs: Math.max(0, 1000 - (now - oldest)), stamps: windowed };
  }
  if (windowed.length >= r.perMinute) {
    const oldest = Math.min(...windowed);
    return { ok: false, retryAfterMs: Math.max(0, 60_000 - (now - oldest)), stamps: windowed };
  }
  return { ok: true, stamps: [...windowed, now] };
}

export function rateRemaining(stamps: number[], now: number, rate: RateConfig) {
  const r = clampRate(rate);
  const windowed = stamps.filter((t) => now - t < 60_000);
  const recentSec = windowed.filter((t) => now - t < 1000);
  return {
    secondLeft: Math.max(0, r.perSecond - recentSec.length),
    minuteLeft: Math.max(0, r.perMinute - windowed.length),
    perSecond: r.perSecond,
    perMinute: r.perMinute,
  };
}

let seq = 0;
function uid(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function audit(state: EngineState, action: string, result: string, at: string): EngineState {
  return {
    ...state,
    audit: [{ id: uid("audit"), at, action, result }, ...state.audit].slice(0, AUDIT_CAP),
  };
}

function alertOnce(state: EngineState, message: string): EngineState {
  if (state.alerts[0] === message) return state;
  return { ...state, alerts: [message, ...state.alerts].slice(0, 4) };
}

function fail(state: EngineState, error: FolioError, retryAfterMs?: number): StepResult {
  return retryAfterMs === undefined ? { state, error } : { state, error, retryAfterMs };
}

function requireSession(state: EngineState): FolioError | null {
  if (!state.riskAcceptedAt || !state.spareNumberAcknowledged) return "RISK_ACCEPTANCE_REQUIRED";
  if (state.phase !== "connected" || !state.lockHeld) return "DAEMON_OFFLINE";
  return null;
}

export function acceptRisk(state: EngineState, at: string, spareNumber: boolean): StepResult {
  if (!spareNumber) return fail(state, "SPARE_NUMBER_REQUIRED");
  const next = audit(
    {
      ...state,
      riskAcceptedAt: at,
      spareNumberAcknowledged: true,
    },
    "risk notice",
    "accepted — unofficial client can ban an account",
    at,
  );
  return { state: next, error: null };
}

export function beginPairing(state: EngineState, at: string): StepResult {
  if (!state.riskAcceptedAt || !state.spareNumberAcknowledged) {
    return fail(state, "RISK_ACCEPTANCE_REQUIRED");
  }
  if (state.lockHeld || state.phase === "connected") return fail(state, "SESSION_LOCKED");
  const pairingCode = `folio-${Math.random().toString(36).slice(2, 6)}-${Math.random().toString(36).slice(2, 6)}`;
  const next = audit(
    { ...state, phase: "pairing", lockHeld: false },
    "pairing",
    "code issued once — value redacted",
    at,
  );
  return { state: next, error: null, pairingCode };
}

export function confirmPairing(state: EngineState, at: string, pairingCode: string): StepResult {
  if (!state.riskAcceptedAt || !state.spareNumberAcknowledged) {
    return fail(state, "RISK_ACCEPTANCE_REQUIRED");
  }
  if (state.phase !== "pairing") return fail(state, "DAEMON_OFFLINE");
  if (!pairingCode || pairingCode.length < 8) return fail(state, "EMPTY");
  const hint = pairingCode.slice(-4);
  let next: EngineState = {
    ...state,
    phase: "connected",
    lockHeld: true,
    tokenHint: hint,
  };
  next = audit(next, "session", "lock acquired — token redacted", at);
  if (!next.archiveWritable) {
    next = alertOnce(
      audit(next, "archive probe", "failed", at),
      "Archive write failed. New messages are not being kept.",
    );
    return fail(next, "ARCHIVE_WRITE_FAILED");
  }
  next = audit(next, "archive probe", "ok", at);
  return { state: next, error: null };
}

export function endSession(state: EngineState, at: string): StepResult {
  const next = audit(
    { ...state, phase: "offline", lockHeld: false },
    "session",
    "lock released",
    at,
  );
  return { state: next, error: null };
}

export function setTransport(state: EngineState, transport: TransportMode): StepResult {
  return { state: { ...state, transport }, error: null };
}

export function setPlatform(state: EngineState, platform: EngineState["platform"], at: string): StepResult {
  const note =
    platform === "ios"
      ? "notification bridge removed — UNSUPPORTED_ON_IOS"
      : "notification bridge available as a supplement";
  return { state: audit({ ...state, platform }, "platform", note, at), error: null };
}

export function setReceiptPolicy(state: EngineState, policy: ReceiptPolicy, at: string): StepResult {
  return {
    state: audit({ ...state, receiptPolicy: policy }, "receipt policy", policy, at),
    error: null,
  };
}

export function setRate(state: EngineState, rate: RateConfig, at: string): StepResult {
  const clamped = clampRate(rate);
  return {
    state: audit(
      { ...state, rate: clamped },
      "rate limit",
      `${clamped.perSecond}/s · ${clamped.perMinute}/min — cannot disable`,
      at,
    ),
    error: null,
  };
}

export function setSenderCanReupload(state: EngineState, value: boolean): StepResult {
  return { state: { ...state, senderCanReupload: value }, error: null };
}

export function setArchiveWritable(state: EngineState, value: boolean, at: string): StepResult {
  let next: EngineState = { ...state, archiveWritable: value };
  if (!value) {
    next = alertOnce(
      audit(next, "archive", "marked read-only", at),
      "Archive write failed. New messages are not being kept.",
    );
  } else {
    next = audit({ ...next, alerts: next.alerts.filter((a) => !a.startsWith("Archive write")) }, "archive", "writable", at);
  }
  return { state: next, error: null };
}

export function dismissAlert(state: EngineState, index: number): StepResult {
  return {
    state: { ...state, alerts: state.alerts.filter((_, i) => i !== index) },
    error: null,
  };
}

export function ingestText(
  state: EngineState,
  input: { chatLabel: string; senderLabel: string; text: string },
  at: string,
): StepResult {
  const gate = requireSession(state);
  if (gate) return fail(state, gate);
  const text = input.text.trim();
  const chatLabel = input.chatLabel.trim();
  const senderLabel = input.senderLabel.trim();
  if (!text || !chatLabel || !senderLabel) return fail(state, "EMPTY");
  if (!state.archiveWritable) {
    const next = alertOnce(
      audit(state, "archive write", "failed", at),
      "Archive write failed. New messages are not being kept.",
    );
    return fail(next, "ARCHIVE_WRITE_FAILED");
  }
  const row: ArchivedMessage = {
    id: uid("msg"),
    chatLabel,
    senderLabel,
    receivedAt: at,
    text,
    deleted: false,
    recoverySource: null,
  };
  const next = audit(
    { ...state, messages: [row, ...state.messages].slice(0, MESSAGE_CAP) },
    "message archived",
    "written immediately",
    at,
  );
  return { state: next, error: null };
}

export function revokeMessage(state: EngineState, id: string, at: string): StepResult {
  const gate = requireSession(state);
  if (gate) return fail(state, gate);
  const existing = state.messages.find((m) => m.id === id);
  if (!existing) {
    return fail(audit(state, "revoke", "no archived body — nothing invented", at), "NOT_IN_ARCHIVE");
  }
  const messages = state.messages.map((m) =>
    m.id === id
      ? {
          ...m,
          deleted: true,
          recoverySource:
            m.recoverySource === "notification-supplement" ? m.recoverySource : ("protocol" as const),
        }
      : m,
  );
  return {
    state: audit({ ...state, messages }, "revoke", "marked deleted — body kept", at),
    error: null,
  };
}

export function notificationSupplement(state: EngineState, id: string, at: string): StepResult {
  if (state.platform === "ios") return fail(state, "UNSUPPORTED_ON_IOS");
  const existing = state.messages.find((m) => m.id === id);
  if (!existing) {
    return fail(
      audit(state, "notification supplement", "no archive row — body not invented", at),
      "NOT_IN_ARCHIVE",
    );
  }
  if (existing.deleted && existing.recoverySource === "protocol") {
    return {
      state: audit(state, "notification supplement", "already marked by protocol", at),
      error: null,
    };
  }
  const messages = state.messages.map((m) =>
    m.id === id ? { ...m, deleted: true, recoverySource: "notification-supplement" as const } : m,
  );
  return {
    state: audit({ ...state, messages }, "notification supplement", "marked deleted — body kept", at),
    error: null,
  };
}

export function captureViewOnce(
  state: EngineState,
  input: { chatLabel: string; senderLabel: string; mime: string; url: string },
  at: string,
): StepResult {
  const gate = requireSession(state);
  if (gate) return fail(state, gate);
  if (!input.url || !input.chatLabel.trim() || !input.senderLabel.trim()) return fail(state, "EMPTY");
  if (!state.archiveWritable) {
    const next = alertOnce(
      audit(state, "view-once write", "failed", at),
      "Archive write failed. New messages are not being kept.",
    );
    return fail(next, "ARCHIVE_WRITE_FAILED");
  }
  const item: ViewOnceItem = {
    id: uid("once"),
    chatLabel: input.chatLabel.trim(),
    senderLabel: input.senderLabel.trim(),
    arrivedAt: at,
    mime: input.mime || "image/svg+xml",
    retainedUrl: input.url,
    sandboxUrl: input.url,
    savedAt: at,
    receiptSent: false,
    receiptDecision: "withheld",
    purged: false,
  };
  return {
    state: audit(
      { ...state, viewOnce: [item, ...state.viewOnce].slice(0, 24) },
      "view-once",
      "saved to sandbox before any receipt",
      at,
    ),
    error: null,
  };
}

export function capturePurgedViewOnce(
  state: EngineState,
  input: { chatLabel: string; senderLabel: string; mime: string; url: string },
  at: string,
): StepResult {
  const gate = requireSession(state);
  if (gate) return fail(state, gate);
  if (!input.url) return fail(state, "EMPTY");
  if (!state.archiveWritable) {
    const next = alertOnce(
      audit(state, "view-once write", "failed", at),
      "Archive write failed. New messages are not being kept.",
    );
    return fail(next, "ARCHIVE_WRITE_FAILED");
  }
  const item: ViewOnceItem = {
    id: uid("once"),
    chatLabel: input.chatLabel.trim() || "Direct",
    senderLabel: input.senderLabel.trim() || "Unknown",
    arrivedAt: at,
    mime: input.mime || "image/svg+xml",
    retainedUrl: input.url,
    sandboxUrl: null,
    savedAt: null,
    receiptSent: false,
    receiptDecision: "withheld",
    purged: true,
  };
  return {
    state: audit(
      { ...state, viewOnce: [item, ...state.viewOnce].slice(0, 24) },
      "view-once",
      "CDN empty — receipt not sent",
      at,
    ),
    error: null,
  };
}

export function manualRetry(state: EngineState, id: string, at: string, nowMs: number): StepResult {
  const gate = requireSession(state);
  if (gate) return fail(state, gate);
  const item = state.viewOnce.find((v) => v.id === id);
  if (!item) return fail(state, "NOT_IN_ARCHIVE");
  if (item.sandboxUrl) {
    return fail(audit(state, "media retry", "skipped — already in sandbox", at), "ALREADY_SAVED");
  }
  const limited = tryAcquire(state.outboundStamps, nowMs, state.rate);
  if (!limited.ok) {
    return fail(
      audit({ ...state, outboundStamps: limited.stamps }, "media retry", "blocked by rate limit", at),
      "RATE_LIMITED",
      limited.retryAfterMs,
    );
  }
  const stamped = { ...state, outboundStamps: limited.stamps };
  if (!state.senderCanReupload || !item.retainedUrl) {
    return fail(
      audit(stamped, "media retry", "CDN 404 — sender did not re-upload", at),
      "MEDIA_GONE",
    );
  }
  const viewOnce = state.viewOnce.map((v) =>
    v.id === id
      ? {
          ...v,
          sandboxUrl: v.retainedUrl,
          savedAt: at,
          purged: false,
          receiptSent: false,
          receiptDecision: "withheld" as const,
        }
      : v,
  );
  return {
    state: audit(
      { ...stamped, viewOnce },
      "media retry",
      "one re-upload saved — receipt withheld",
      at,
    ),
    error: null,
  };
}

export function releaseReceipt(state: EngineState, id: string, at: string): StepResult {
  if (state.receiptPolicy === "never") return fail(state, "RECEIPT_FORBIDDEN");
  const item = state.viewOnce.find((v) => v.id === id);
  if (!item?.savedAt || !item.sandboxUrl) return fail(state, "RECEIPT_FORBIDDEN");
  const viewOnce = state.viewOnce.map((v) =>
    v.id === id ? { ...v, receiptDecision: "released-local" as const, receiptSent: false } : v,
  );
  return {
    state: audit(
      { ...state, viewOnce },
      "receipt",
      "local flag only — server was not told",
      at,
    ),
    error: null,
  };
}

export function viewStatus(state: EngineState, id: string, at: string): StepResult {
  const statuses = state.statuses.map((s) =>
    s.id === id ? { ...s, localViewedAt: s.localViewedAt ?? at, receiptSent: false } : s,
  );
  if (!state.statuses.some((s) => s.id === id)) return fail(state, "NOT_IN_ARCHIVE");
  return {
    state: audit({ ...state, statuses }, "status view", "local only — receipt not sent", at),
    error: null,
  };
}

export function saveStatus(state: EngineState, id: string, at: string): StepResult {
  const existing = state.statuses.find((s) => s.id === id);
  if (!existing) return fail(state, "NOT_IN_ARCHIVE");
  const statuses: StatusItem[] = state.statuses.map((s) =>
    s.id === id ? { ...s, sandboxUrl: s.mediaUrl, receiptSent: false } : s,
  );
  return {
    state: audit({ ...state, statuses }, "status save", "sandbox copy — receipt not sent", at),
    error: null,
  };
}

export function historySync(state: EngineState, at: string, nowMs: number): StepResult {
  const gate = requireSession(state);
  if (gate) return fail(state, gate);
  const limited = tryAcquire(state.outboundStamps, nowMs, state.rate);
  if (!limited.ok) {
    return fail(
      audit({ ...state, outboundStamps: limited.stamps }, "history sync", "blocked by rate limit", at),
      "RATE_LIMITED",
      limited.retryAfterMs,
    );
  }
  return {
    state: audit(
      { ...state, outboundStamps: limited.stamps },
      "history sync",
      "refused — no remote session, local archive unchanged",
      at,
    ),
    error: null,
  };
}

export function receiptsSent(state: EngineState): number {
  const once = state.viewOnce.filter((v) => v.receiptSent).length;
  const status = state.statuses.filter((s) => s.receiptSent).length;
  return once + status;
}
