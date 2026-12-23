import { parseChatExport } from "@/lib/halden/import-chat";
import { isDeletedNotice } from "@/lib/halden/patterns";
import { audit, clampRate, limitedDetail, takeToken } from "@/lib/halden/rate";
import { localReceiptDecision } from "@/lib/halden/receipts";
import type {
  ActionResult,
  Message,
  PlatformKind,
  ReceiptPolicy,
  VaultData,
  ViewOnceItem,
} from "@/lib/halden/types";

const WINDOW_MS = 3 * 60 * 1000;

export function emptyVault(): VaultData {
  return {
    v: 1,
    acceptance: null,
    receiptPolicy: "never",
    rate: { perSecond: 2, perMinute: 30, secondMarks: [], minuteMarks: [] },
    chats: [],
    messages: [],
    viewOnce: [],
    statuses: [],
    events: [],
    audit: [],
  };
}

function nowIso(now: number): string {
  return new Date(now).toISOString();
}

function withEvent(data: VaultData, summary: string, now: number): VaultData {
  return {
    ...data,
    events: [{ id: crypto.randomUUID(), at: nowIso(now), summary }, ...data.events].slice(0, 40),
  };
}

function withAudit(
  data: VaultData,
  entry: ReturnType<typeof audit>,
): VaultData {
  return { ...data, audit: [entry, ...data.audit].slice(0, 60) };
}

export function acceptRisk(data: VaultData, now: number): VaultData {
  return withEvent(
    {
      ...data,
      acceptance: { version: "2026-12-22", acceptedAt: nowIso(now), spareAck: true },
    },
    "Risk notice accepted. Local daemon unlocked on this device.",
    now,
  );
}

export function recordMessage(
  data: VaultData,
  input: { chatId: string | null; chatTitle: string; sender: string; body: string },
  now: number,
): { data: VaultData; result: ActionResult } {
  const sender = input.sender.trim();
  const body = input.body.trim();
  const title = input.chatTitle.trim();
  if (!sender || !body || (!input.chatId && !title)) {
    return { data, result: { ok: false, code: "INVALID", detail: "Chat, sender, and message are required." } };
  }
  let chats = data.chats;
  let chatId = input.chatId;
  if (!chatId) {
    chatId = crypto.randomUUID();
    chats = [{ id: chatId, title, createdAt: nowIso(now) }, ...chats];
  }
  const chat = chats.find((item) => item.id === chatId);
  const message: Message = {
    id: crypto.randomUUID(),
    chatId,
    sender,
    body,
    kind: "text",
    receivedAt: nowIso(now),
    deleted: false,
    recoverySource: null,
  };
  return {
    data: withEvent(
      { ...data, chats, messages: [...data.messages, message] },
      `Archived a message from ${sender} in ${chat?.title ?? title} before any revoke.`,
      now,
    ),
    result: { ok: true, code: "ARCHIVED", detail: "Kept in the archive. A later revoke cannot erase it." },
  };
}

export function revokeMessage(data: VaultData, messageId: string, now: number): { data: VaultData; result: ActionResult } {
  const message = data.messages.find((item) => item.id === messageId);
  if (!message) {
    return { data, result: { ok: false, code: "MISSING", detail: "That message is not in the archive." } };
  }
  if (message.deleted && message.recoverySource === "protocol") {
    return { data, result: { ok: true, code: "ALREADY", detail: "Already marked deleted. The original is still here." } };
  }
  const messages = data.messages.map((item) =>
    item.id === messageId ? { ...item, deleted: true, recoverySource: "protocol" as const } : item,
  );
  return {
    data: withEvent(
      { ...data, messages },
      `Revoke for ${message.sender}. Original kept and marked deleted.`,
      now,
    ),
    result: { ok: true, code: "RECOVERED", detail: "Deleted on the wire. Recovered from the archive." },
  };
}

export function importExport(
  data: VaultData,
  raw: string,
  title: string,
  now: number,
): { data: VaultData; result: ActionResult } {
  const lines = parseChatExport(raw);
  if (!lines.length) {
    return {
      data,
      result: { ok: false, code: "EMPTY", detail: "No messages found. Use a WhatsApp chat export (.txt)." },
    };
  }
  const chatId = crypto.randomUUID();
  const chatTitle = title.trim() || "Imported chat";
  const messages: Message[] = lines.map((line) => ({
    id: crypto.randomUUID(),
    chatId,
    sender: line.sender,
    body: line.body,
    kind: line.kind,
    receivedAt: line.at,
    deleted: false,
    recoverySource: null,
  }));
  return {
    data: withEvent(
      {
        ...data,
        chats: [{ id: chatId, title: chatTitle, createdAt: nowIso(now) }, ...data.chats],
        messages: [...data.messages, ...messages],
      },
      `Imported ${messages.length} messages into ${chatTitle}. Written before any revoke.`,
      now,
    ),
    result: { ok: true, code: "IMPORTED", detail: `Kept ${messages.length} messages in ${chatTitle}.` },
  };
}

export function applyNotification(
  data: VaultData,
  input: { platform: PlatformKind; chatId: string; at: string; text: string; removed: boolean; key: string },
  now: number,
): { data: VaultData; result: ActionResult } {
  if (input.platform === "ios") {
    return {
      data,
      result: {
        ok: false,
        code: "UNSUPPORTED_ON_IOS",
        detail: "iOS cannot read other apps’ notifications. Use the archive, which is the source of truth.",
      },
    };
  }
  if (!input.removed || !input.key.trim()) {
    return {
      data,
      result: { ok: false, code: "PAIR", detail: "A deletion signal needs the old alert removed and the same notification key." },
    };
  }
  if (!isDeletedNotice(input.text)) {
    return {
      data,
      result: { ok: false, code: "NOT_DELETED", detail: "That text is not a deletion notice, so nothing was marked." },
    };
  }
  const when = Date.parse(input.at);
  if (!Number.isFinite(when)) {
    return { data, result: { ok: false, code: "TIME", detail: "The notification time is not valid." } };
  }
  const candidates = data.messages
    .filter((message) => message.chatId === input.chatId && Math.abs(Date.parse(message.receivedAt) - when) <= WINDOW_MS)
    .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
  if (!candidates.length) {
    return {
      data: withEvent(data, "Notification supplement found no archived row in the 3-minute window.", now),
      result: {
        ok: false,
        code: "NO_ROW",
        detail: "No archive row in that window. A body is not invented from the notification.",
      },
    };
  }
  const hit = candidates[0];
  if (hit.deleted && hit.recoverySource === "protocol") {
    return {
      data: withEvent(data, `Notification agreed with a protocol revoke for ${hit.sender}. Archive unchanged.`, now),
      result: { ok: true, code: "AGREED", detail: "The protocol layer already kept this message. Notification was only a supplement." },
    };
  }
  const messages = data.messages.map((message) =>
    message.id === hit.id ? { ...message, deleted: true, recoverySource: "notification" as const } : message,
  );
  return {
    data: withEvent(
      { ...data, messages },
      `Android supplement marked ${hit.sender}’s message as deleted. Original kept.`,
      now,
    ),
    result: { ok: true, code: "MARKED", detail: "Matched one archived message. Marked deleted, body kept." },
  };
}

export function addViewOnce(
  data: VaultData,
  input: { id: string; chatTitle: string; sender: string; mime: string; fileName: string; byteLength: number; note: string },
  now: number,
): { data: VaultData; result: ActionResult } {
  const receipt = localReceiptDecision(data.receiptPolicy);
  const item: ViewOnceItem = {
    id: input.id,
    chatTitle: input.chatTitle.trim() || "View once",
    sender: input.sender.trim() || "Contact",
    savedAt: nowIso(now),
    mime: input.mime,
    fileName: input.fileName,
    byteLength: input.byteLength,
    purged: false,
    receipt,
    note: input.note,
  };
  const receiptNote = receipt === "local-ack" ? "Local ack recorded after the save." : "No receipt will be sent.";
  return {
    data: withEvent(
      { ...data, viewOnce: [item, ...data.viewOnce] },
      `View-once from ${item.sender} saved to the sandbox. ${receiptNote}`,
      now,
    ),
    result: { ok: true, code: "SAVED", detail: `Saved before any receipt. ${receiptNote}` },
  };
}

export function addPurgedViewOnce(
  data: VaultData,
  input: { chatTitle: string; sender: string },
  now: number,
): { data: VaultData; result: ActionResult } {
  const item: ViewOnceItem = {
    id: crypto.randomUUID(),
    chatTitle: input.chatTitle.trim() || "View once",
    sender: input.sender.trim() || "Contact",
    savedAt: nowIso(now),
    mime: "application/octet-stream",
    fileName: "gone",
    byteLength: 0,
    purged: true,
    receipt: "not-sent",
    note: "CDN returned 410 before a copy could be stored.",
  };
  return {
    data: withEvent(
      { ...data, viewOnce: [item, ...data.viewOnce] },
      `View-once from ${item.sender} was already purged. Nothing invented. Receipt not sent.`,
      now,
    ),
    result: { ok: true, code: "PURGED", detail: "Recorded as gone. Retry is manual and will not loop." },
  };
}

export function retryViewOnce(data: VaultData, id: string, now: number): { data: VaultData; result: ActionResult } {
  const item = data.viewOnce.find((entry) => entry.id === id);
  if (!item) {
    return { data, result: { ok: false, code: "MISSING", detail: "That view-once item is not in the sandbox." } };
  }
  if (!item.purged) {
    const entry = audit("media-retry", "ok", "Already in the sandbox. No outbound retry was sent.", nowIso(now));
    return {
      data: withAudit(data, entry),
      result: { ok: true, code: "LOCAL", detail: entry.detail },
    };
  }
  const decision = takeToken(data.rate, now);
  if (!decision.ok) {
    const entry = audit("media-retry", "limited", limitedDetail(decision.retryAfterMs), nowIso(now));
    return {
      data: withAudit({ ...data, rate: decision.rate }, entry),
      result: { ok: false, code: "RATE_LIMITED", detail: entry.detail },
    };
  }
  const entry = audit(
    "media-retry",
    "gone",
    "MEDIA_GONE. One manual retry found nothing to download. The sender was not asked again automatically.",
    nowIso(now),
  );
  return {
    data: withEvent(withAudit({ ...data, rate: decision.rate }, entry), `Manual media retry for ${item.sender}: MEDIA_GONE.`, now),
    result: { ok: false, code: "MEDIA_GONE", detail: entry.detail },
  };
}

export function openStatus(data: VaultData, id: string, now: number): { data: VaultData; result: ActionResult } {
  const item = data.statuses.find((entry) => entry.id === id);
  if (!item) {
    return { data, result: { ok: false, code: "MISSING", detail: "That status is not stored here." } };
  }
  if (item.localSeen) {
    return { data, result: { ok: true, code: "SEEN", detail: "Already seen on this device. No receipt exists to send." } };
  }
  const statuses = data.statuses.map((entry) => (entry.id === id ? { ...entry, localSeen: true } : entry));
  return {
    data: withEvent(
      { ...data, statuses },
      `Opened ${item.author}’s status locally. Viewer list was not updated.`,
      now,
    ),
    result: { ok: true, code: "LOCAL", detail: "Seen only on this device. No read receipt was sent." },
  };
}

export function markStatusDownloaded(data: VaultData, id: string, now: number): VaultData {
  const statuses = data.statuses.map((entry) => (entry.id === id ? { ...entry, downloaded: true } : entry));
  const item = data.statuses.find((entry) => entry.id === id);
  return withEvent(
    { ...data, statuses },
    `Saved ${item?.author ?? "a"} status into the sandbox. No receipt sent.`,
    now,
  );
}

export function addStatus(
  data: VaultData,
  input: { id: string; author: string; text: string; mime: string | null; fileName: string | null },
  now: number,
): { data: VaultData; result: ActionResult } {
  const author = input.author.trim();
  const text = input.text.trim();
  if (!author || (!text && !input.mime)) {
    return { data, result: { ok: false, code: "INVALID", detail: "An author and some content are required." } };
  }
  return {
    data: withEvent(
      {
        ...data,
        statuses: [
          {
            id: input.id,
            author,
            postedAt: nowIso(now),
            text,
            mime: input.mime,
            fileName: input.fileName,
            localSeen: false,
            downloaded: Boolean(input.mime),
          },
          ...data.statuses,
        ],
      },
      `Stored a status from ${author}. It can be viewed here without a receipt.`,
      now,
    ),
    result: { ok: true, code: "STORED", detail: "Status kept locally. Opening it will not notify anyone." },
  };
}

export function setReceiptPolicy(data: VaultData, policy: ReceiptPolicy, now: number): VaultData {
  const label = policy === "never" ? "Never send a receipt." : "Record a local ack only after a file is saved.";
  const entry = audit("receipt", "forbidden", `Policy set: ${label} No server receipt method is available.`, nowIso(now));
  return withEvent(withAudit({ ...data, receiptPolicy: policy }, entry), `Receipt policy updated. ${label}`, now);
}

export function setRateLimits(
  data: VaultData,
  perSecond: number,
  perMinute: number,
  now: number,
): { data: VaultData; result: ActionResult } {
  const limits = clampRate(perSecond, perMinute);
  return {
    data: withEvent(
      { ...data, rate: { ...data.rate, ...limits } },
      `Rate limit set to ${limits.perSecond}/s and ${limits.perMinute}/min. It stays on.`,
      now,
    ),
    result: { ok: true, code: "SET", detail: `${limits.perSecond} per second, ${limits.perMinute} per minute. Cannot be disabled.` },
  };
}

export function historyCheck(data: VaultData, now: number): { data: VaultData; result: ActionResult } {
  const decision = takeToken(data.rate, now);
  if (!decision.ok) {
    const entry = audit("history-check", "limited", limitedDetail(decision.retryAfterMs), nowIso(now));
    return {
      data: withAudit({ ...data, rate: decision.rate }, entry),
      result: { ok: false, code: "RATE_LIMITED", detail: entry.detail },
    };
  }
  const broken = data.messages.filter((message) => !message.id || !message.chatId || !message.receivedAt || !message.body);
  if (broken.length) {
    const entry = audit("history-check", "failed", `${broken.length} rows failed the integrity check.`, nowIso(now));
    return {
      data: withAudit(withEvent({ ...data, rate: decision.rate }, entry.detail, now), entry),
      result: { ok: false, code: "ARCHIVE_WRITE_FAILED", detail: entry.detail },
    };
  }
  const entry = audit(
    "history-check",
    "ok",
    `Archive check passed for ${data.messages.length} messages. Nothing was requested from WhatsApp.`,
    nowIso(now),
  );
  return {
    data: withAudit(withEvent({ ...data, rate: decision.rate }, entry.detail, now), entry),
    result: { ok: true, code: "OK", detail: entry.detail },
  };
}

export function replaceContent(data: VaultData, sample: VaultData): VaultData {
  return {
    ...sample,
    acceptance: data.acceptance,
    receiptPolicy: data.receiptPolicy,
    rate: data.rate,
  };
}
