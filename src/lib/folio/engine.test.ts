import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  acceptRisk,
  beginPairing,
  blankState,
  capturePurgedViewOnce,
  captureViewOnce,
  clampRate,
  confirmPairing,
  historySync,
  ingestText,
  manualRetry,
  notificationSupplement,
  receiptsSent,
  releaseReceipt,
  revokeMessage,
  tryAcquire,
  viewStatus,
} from "./engine.ts";
import type { ArchivedMessage } from "./types.ts";

const at = "2026-12-23T12:00:00.000Z";

function message(over: Partial<ArchivedMessage> = {}): ArchivedMessage {
  return {
    id: "m1",
    chatLabel: "Weekend",
    senderLabel: "Maya",
    receivedAt: at,
    text: "Gate B. Don't tell the group.",
    deleted: false,
    recoverySource: null,
    ...over,
  };
}

describe("risk and session", () => {
  it("blocks pairing until the ban notice is accepted", () => {
    const state = blankState({
      riskAcceptedAt: null,
      spareNumberAcknowledged: false,
      phase: "offline",
      lockHeld: false,
      tokenHint: null,
    });
    assert.equal(beginPairing(state, at).error, "RISK_ACCEPTANCE_REQUIRED");
    assert.equal(acceptRisk(state, at, false).error, "SPARE_NUMBER_REQUIRED");
    const accepted = acceptRisk(state, at, true);
    assert.equal(accepted.error, null);
    assert.equal(beginPairing(accepted.state, at).error, null);
  });

  it("refuses a second lock and never stores the pairing code", () => {
    const offline = blankState({ phase: "offline", lockHeld: false, tokenHint: null });
    const started = beginPairing(offline, at);
    assert.ok(started.pairingCode);
    assert.equal(JSON.stringify(started.state).includes(started.pairingCode!), false);
    const confirmed = confirmPairing(started.state, at, started.pairingCode!);
    assert.equal(confirmed.state.phase, "connected");
    assert.equal(confirmed.state.lockHeld, true);
    assert.equal(confirmed.state.tokenHint, started.pairingCode!.slice(-4));
    assert.equal(JSON.stringify(confirmed.state).includes(started.pairingCode!), false);
    assert.equal(beginPairing(confirmed.state, at).error, "SESSION_LOCKED");
  });
});

describe("archive", () => {
  it("writes immediately, keeps the body on revoke, and alerts if the write fails", () => {
    const saved = ingestText(
      blankState(),
      { chatLabel: "Faculty", senderLabel: "Dr. Idris", text: "Use the new slides." },
      at,
    );
    assert.equal(saved.error, null);
    assert.equal(saved.state.messages[0].text, "Use the new slides.");
    const revoked = revokeMessage(saved.state, saved.state.messages[0].id, at);
    assert.equal(revoked.state.messages[0].deleted, true);
    assert.equal(revoked.state.messages[0].text, "Use the new slides.");
    assert.equal(revoked.state.messages[0].recoverySource, "protocol");

    const broken = ingestText(blankState({ archiveWritable: false }), {
      chatLabel: "Faculty",
      senderLabel: "Dr. Idris",
      text: "lost",
    }, at);
    assert.equal(broken.error, "ARCHIVE_WRITE_FAILED");
    assert.equal(broken.state.messages.length, 0);
    assert.ok(broken.state.alerts[0]?.includes("Archive write failed"));
  });

  it("loses a revoke that arrives while offline, and does not invent a body", () => {
    const offline = blankState({
      phase: "offline",
      lockHeld: false,
      messages: [message()],
    });
    const missed = revokeMessage(offline, "m1", at);
    assert.equal(missed.error, "DAEMON_OFFLINE");
    assert.equal(missed.state.messages[0].deleted, false);
    const unknown = revokeMessage(blankState(), "missing", at);
    assert.equal(unknown.error, "NOT_IN_ARCHIVE");
    assert.equal(unknown.state.messages.length, 0);
  });
});

describe("notification supplement", () => {
  it("is unsupported on iOS and does not change state", () => {
    const ios = blankState({ platform: "ios", messages: [message()] });
    const next = notificationSupplement(ios, "m1", at);
    assert.equal(next.error, "UNSUPPORTED_ON_IOS");
    assert.equal(next.state, ios);
  });

  it("marks an archived android row even if the session is offline", () => {
    const android = blankState({
      platform: "android",
      phase: "offline",
      lockHeld: false,
      messages: [message()],
    });
    const next = notificationSupplement(android, "m1", at);
    assert.equal(next.error, null);
    assert.equal(next.state.messages[0].deleted, true);
    assert.equal(next.state.messages[0].recoverySource, "notification-supplement");
    assert.equal(next.state.messages[0].text, message().text);
    const missing = notificationSupplement(android, "nope", at);
    assert.equal(missing.error, "NOT_IN_ARCHIVE");
    assert.equal(missing.state.messages.length, 1);
  });
});

describe("view once and status", () => {
  it("saves before any receipt and refuses a receipt while policy is never", () => {
    const saved = captureViewOnce(
      blankState(),
      { chatLabel: "Maya", senderLabel: "Maya", mime: "image/svg+xml", url: "data:image/svg+xml,ok" },
      at,
    );
    const item = saved.state.viewOnce[0];
    assert.equal(item.sandboxUrl, "data:image/svg+xml,ok");
    assert.equal(item.receiptSent, false);
    assert.equal(item.receiptDecision, "withheld");
    assert.equal(releaseReceipt(saved.state, item.id, at).error, "RECEIPT_FORBIDDEN");

    const opted = releaseReceipt({ ...saved.state, receiptPolicy: "after-download" }, item.id, at);
    assert.equal(opted.error, null);
    assert.equal(opted.state.viewOnce[0].receiptDecision, "released-local");
    assert.equal(opted.state.viewOnce[0].receiptSent, false);
  });

  it("retries a purged item once, and reports media gone when the sender cannot re-upload", () => {
    const purged = capturePurgedViewOnce(
      blankState({ senderCanReupload: false }),
      { chatLabel: "Studio", senderLabel: "Lina", mime: "image/svg+xml", url: "data:image/svg+xml,kiln" },
      at,
    );
    const id = purged.state.viewOnce[0].id;
    assert.equal(purged.state.viewOnce[0].sandboxUrl, null);
    assert.equal(releaseReceipt(purged.state, id, at).error, "RECEIPT_FORBIDDEN");
    const gone = manualRetry(purged.state, id, at, 1_000);
    assert.equal(gone.error, "MEDIA_GONE");
    assert.equal(gone.state.viewOnce[0].receiptSent, false);

    const restored = manualRetry({ ...purged.state, senderCanReupload: true }, id, at, 5_000);
    assert.equal(restored.error, null);
    assert.equal(restored.state.viewOnce[0].sandboxUrl, "data:image/svg+xml,kiln");
    assert.equal(restored.state.viewOnce[0].receiptSent, false);
  });

  it("views status locally and never sets a receipt", () => {
    const state = blankState({
      statuses: [
        {
          id: "s1",
          authorLabel: "Omar",
          postedAt: at,
          caption: "Studio light",
          mediaUrl: "data:image/svg+xml,brass",
          sandboxUrl: null,
          localViewedAt: null,
          receiptSent: false,
        },
      ],
    });
    const next = viewStatus(state, "s1", at);
    assert.equal(next.state.statuses[0].localViewedAt, at);
    assert.equal(next.state.statuses[0].receiptSent, false);
    assert.equal(receiptsSent(next.state), 0);
  });
});

describe("rate limit", () => {
  it("cannot be disabled or raised past the hard cap", () => {
    assert.deepEqual(clampRate({ perSecond: 0, perMinute: 0 }), { perSecond: 1, perMinute: 1 });
    assert.deepEqual(clampRate({ perSecond: 9, perMinute: 500 }), { perSecond: 2, perMinute: 30 });
  });

  it("blocks the third outbound action in a second and the 31st in a minute", () => {
    const rate = { perSecond: 2, perMinute: 30 };
    let stamps: number[] = [];
    const first = tryAcquire(stamps, 1_000, rate);
    const second = tryAcquire(first.stamps, 1_100, rate);
    const third = tryAcquire(second.ok ? second.stamps : [], 1_200, rate);
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    assert.equal(third.ok, false);

    stamps = [];
    let cursor = 0;
    for (let i = 0; i < 30; i += 1) {
      const step = tryAcquire(stamps, cursor, rate);
      assert.equal(step.ok, true);
      stamps = step.stamps;
      cursor += 1_100;
    }
    const over = tryAcquire(stamps, cursor, rate);
    assert.equal(over.ok, false);

    const blocked = historySync(blankState({ outboundStamps: stamps, rate }), at, cursor);
    assert.equal(blocked.error, "RATE_LIMITED");
  });
});
