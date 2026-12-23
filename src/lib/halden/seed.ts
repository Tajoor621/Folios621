import type { VaultData } from "@/lib/halden/types";
import { emptyVault } from "@/lib/halden/reduce";

export const SAMPLE_RENT_ID = "msg-rent";
export const SAMPLE_BUILDING_ID = "chat-building";
export const SAMPLE_PLATE_ID = "once-plate";

export interface SeedBundle {
  data: VaultData;
  plate: Blob | null;
}

function iso(offsetMs: number, now: number): string {
  return new Date(now + offsetMs).toISOString();
}

async function plateBlob(): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 1200;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = "#221f19";
  context.fillRect(0, 0, 900, 1200);
  context.strokeStyle = "#c6a15b";
  context.lineWidth = 6;
  context.strokeRect(54, 54, 792, 1092);
  context.beginPath();
  context.arc(450, 690, 280, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = "#f4efe6";
  const colonies: Array<[number, number]> = [
    [390, 620],
    [500, 640],
    [450, 760],
    [360, 780],
    [540, 800],
    [470, 560],
    [410, 860],
  ];
  for (const [x, y] of colonies) {
    context.beginPath();
    context.arc(x, y, 14, 0, Math.PI * 2);
    context.fill();
  }
  context.font = "600 68px Georgia, serif";
  context.fillText("Plate 12", 110, 200);
  context.fillStyle = "#a89b8c";
  context.font = "400 32px sans-serif";
  context.fillText("Count kept before the seal.", 110, 270);
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), 400);
    canvas.toBlob((value) => {
      window.clearTimeout(timer);
      resolve(value);
    }, "image/jpeg", 0.86);
  });
}

export async function createSeed(now = Date.now()): Promise<SeedBundle> {
  const base = emptyVault();
  const data: VaultData = {
    ...base,
    chats: [
      { id: "chat-lab", title: "Lab group", createdAt: iso(-86_400_000, now) },
      { id: SAMPLE_BUILDING_ID, title: "Building desk", createdAt: iso(-50_000_000, now) },
      { id: "chat-hana", title: "Hana", createdAt: iso(-3_600_000, now) },
    ],
    messages: [
      {
        id: "msg-slides",
        chatId: "chat-lab",
        sender: "Dr. Farooq",
        body: "Friday’s slides are in the shared folder. Start with genome packaging.",
        kind: "text",
        receivedAt: iso(-86_000_000, now),
        deleted: false,
        recoverySource: null,
      },
      {
        id: "msg-plates",
        chatId: "chat-lab",
        sender: "Amina",
        body: "I’ll bring the Gram stain plates.",
        kind: "text",
        receivedAt: iso(-80_000_000, now),
        deleted: false,
        recoverySource: null,
      },
      {
        id: "msg-count",
        chatId: "chat-lab",
        sender: "Amina",
        body: "Ignore my last count — the colony number was 42, not 24.",
        kind: "text",
        receivedAt: iso(-79_000_000, now),
        deleted: true,
        recoverySource: "protocol",
      },
      {
        id: "msg-lift",
        chatId: SAMPLE_BUILDING_ID,
        sender: "Nadia",
        body: "The lift is down until Thursday.",
        kind: "text",
        receivedAt: iso(-48_000_000, now),
        deleted: false,
        recoverySource: null,
      },
      {
        id: SAMPLE_RENT_ID,
        chatId: SAMPLE_BUILDING_ID,
        sender: "Nadia",
        body: "The rent receipt is under the door.",
        kind: "text",
        receivedAt: iso(-47_900_000, now),
        deleted: true,
        recoverySource: "notification",
      },
      {
        id: "msg-meet",
        chatId: "chat-hana",
        sender: "Hana",
        body: "Are we still meeting at 6 by the marina?",
        kind: "text",
        receivedAt: iso(-3_000_000, now),
        deleted: false,
        recoverySource: null,
      },
      {
        id: "msg-spare",
        chatId: "chat-hana",
        sender: "Hana",
        body: "Use the spare number if you test anything unofficial.",
        kind: "text",
        receivedAt: iso(-2_400_000, now),
        deleted: false,
        recoverySource: null,
      },
    ],
    viewOnce: [
      {
        id: SAMPLE_PLATE_ID,
        chatTitle: "Lab group",
        sender: "Amina",
        savedAt: iso(-70_000_000, now),
        mime: "image/jpeg",
        fileName: "plate-12.jpg",
        byteLength: 0,
        purged: false,
        receipt: "not-sent",
        note: "Saved before any receipt. The seal was never confirmed to the sender.",
      },
      {
        id: "once-gone",
        chatTitle: "Hana",
        sender: "Hana",
        savedAt: iso(-1_800_000, now),
        mime: "video/mp4",
        fileName: "gone",
        byteLength: 0,
        purged: true,
        receipt: "not-sent",
        note: "CDN returned 410. No bytes were invented.",
      },
    ],
    statuses: [
      {
        id: "status-farooq",
        author: "Dr. Farooq",
        postedAt: iso(-5_000_000, now),
        text: "Journal club moved to 4pm. Same room.",
        mime: null,
        fileName: null,
        localSeen: false,
        downloaded: false,
      },
      {
        id: "status-nadia",
        author: "Nadia",
        postedAt: iso(-8_000_000, now),
        text: "Office closed Monday for maintenance.",
        mime: null,
        fileName: null,
        localSeen: true,
        downloaded: true,
      },
    ],
    events: [
      {
        id: "ev-revoke",
        at: iso(-78_900_000, now),
        summary: "Revoke arrived for Amina after the colony count was already archived.",
      },
      {
        id: "ev-note",
        at: iso(-47_800_000, now),
        summary: "Android supplement matched Nadia’s receipt note. The body was already on disk.",
      },
    ],
  };
  const plate = await plateBlob();
  if (plate) {
    data.viewOnce = data.viewOnce.map((item) =>
      item.id === SAMPLE_PLATE_ID ? { ...item, byteLength: plate.size } : item,
    );
  } else {
    data.viewOnce = data.viewOnce.map((item) =>
      item.id === SAMPLE_PLATE_ID
        ? {
            ...item,
            mime: "text/plain",
            fileName: "plate-12.txt",
            byteLength: 48,
            note: "Text stand-in kept before any receipt.",
          }
        : item,
    );
  }
  return { data, plate };
}

export function plateFallbackText(): string {
  return "Plate 12. Count kept before the seal closed.";
}
