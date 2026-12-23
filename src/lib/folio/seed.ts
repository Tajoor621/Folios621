import type { EngineState, StatusItem, ViewOnceItem } from "./types";

function swatch(title: string, ground: string, ink: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
  <rect width="800" height="1000" fill="${ground}"/>
  <circle cx="640" cy="210" r="150" fill="${accent}"/>
  <rect x="72" y="760" width="280" height="14" fill="${ink}"/>
  <rect x="72" y="792" width="180" height="8" fill="${ink}" opacity="0.45"/>
  <text x="72" y="700" fill="${ink}" font-family="Georgia, serif" font-size="54">${title}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const tide = swatch("Tide", "#d7ebe4", "#14332f", "#1a5f5a");
const clay = swatch("Kiln", "#f0ddd4", "#3d241c", "#8f3d32");
const brass = swatch("Brass", "#f3ead4", "#3a2e16", "#8a6a32");
const night = swatch("Night", "#d9d4cc", "#1c1915", "#6f675c");

const savedOnce: ViewOnceItem = {
  id: "once-tide",
  chatLabel: "Maya R.",
  senderLabel: "Maya R.",
  arrivedAt: "2026-12-22T08:05:00.000Z",
  mime: "image/svg+xml",
  retainedUrl: tide,
  sandboxUrl: tide,
  savedAt: "2026-12-22T08:05:01.000Z",
  receiptSent: false,
  receiptDecision: "withheld",
  purged: false,
};

const purgedOnce: ViewOnceItem = {
  id: "once-kiln",
  chatLabel: "Studio",
  senderLabel: "Lina Q.",
  arrivedAt: "2026-12-22T11:40:00.000Z",
  mime: "image/svg+xml",
  retainedUrl: clay,
  sandboxUrl: null,
  savedAt: null,
  receiptSent: false,
  receiptDecision: "withheld",
  purged: true,
};

function status(id: string, author: string, postedAt: string, caption: string, mediaUrl: string): StatusItem {
  return {
    id,
    authorLabel: author,
    postedAt,
    caption,
    mediaUrl,
    sandboxUrl: null,
    localViewedAt: null,
    receiptSent: false,
  };
}

export function initialLedger(): EngineState {
  return {
    riskAcceptedAt: null,
    spareNumberAcknowledged: false,
    platform: "android",
    transport: "unix-socket",
    phase: "offline",
    lockHeld: false,
    tokenHint: null,
    receiptPolicy: "never",
    rate: { perSecond: 2, perMinute: 30 },
    outboundStamps: [],
    messages: [
      {
        id: "msg-gate",
        chatLabel: "Weekend",
        senderLabel: "Maya R.",
        receivedAt: "2026-12-22T07:12:00.000Z",
        text: "Gate B. Don't put this in the group chat.",
        deleted: true,
        recoverySource: "protocol",
      },
      {
        id: "msg-slides",
        chatLabel: "Faculty",
        senderLabel: "Dr. Idris",
        receivedAt: "2026-12-22T09:26:00.000Z",
        text: "Ignore the earlier draft. The slides in the folder are the ones to teach from.",
        deleted: false,
        recoverySource: null,
      },
      {
        id: "msg-eight",
        chatLabel: "Lina Q.",
        senderLabel: "Lina Q.",
        receivedAt: "2026-12-22T13:02:00.000Z",
        text: "Running late — I'll be there at 8. Save me a seat by the window.",
        deleted: false,
        recoverySource: null,
      },
    ],
    viewOnce: [purgedOnce, savedOnce],
    statuses: [
      status("status-brass", "Omar S.", "2026-12-22T06:30:00.000Z", "Studio light, before anyone else arrives.", brass),
      status("status-night", "Hana V.", "2026-12-22T12:15:00.000Z", "The long way home.", night),
      status("status-tide", "Maya R.", "2026-12-22T15:48:00.000Z", "Water is up. Shoes stayed dry.", tide),
    ],
    audit: [
      {
        id: "audit-seed",
        at: "2026-12-22T07:12:02.000Z",
        action: "revoke",
        result: "marked deleted — body kept",
      },
    ],
    alerts: [],
    archiveWritable: true,
    senderCanReupload: true,
  };
}

export const SWATCHES = [
  { id: "tide", label: "Tide study", url: tide },
  { id: "clay", label: "Kiln study", url: clay },
  { id: "brass", label: "Brass study", url: brass },
  { id: "night", label: "Night study", url: night },
];
