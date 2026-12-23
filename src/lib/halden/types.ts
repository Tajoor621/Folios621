export type RecoverySource = "protocol" | "notification";
export type ReceiptMark = "not-sent" | "local-ack";
export type ReceiptPolicy = "never" | "after-download";
export type PlatformKind = "ios" | "android" | "desktop";

export interface Chat {
  id: string;
  title: string;
  createdAt: string;
}

export interface Message {
  id: string;
  chatId: string;
  sender: string;
  body: string;
  kind: "text" | "media";
  receivedAt: string;
  deleted: boolean;
  recoverySource: RecoverySource | null;
}

export interface ViewOnceItem {
  id: string;
  chatTitle: string;
  sender: string;
  savedAt: string;
  mime: string;
  fileName: string;
  byteLength: number;
  purged: boolean;
  receipt: ReceiptMark;
  note: string;
}

export interface StatusItem {
  id: string;
  author: string;
  postedAt: string;
  text: string;
  mime: string | null;
  fileName: string | null;
  localSeen: boolean;
  downloaded: boolean;
}

export interface ProtocolEvent {
  id: string;
  at: string;
  summary: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  action: "media-retry" | "history-check" | "receipt";
  result: "ok" | "limited" | "gone" | "forbidden" | "failed";
  detail: string;
}

export interface RateState {
  perSecond: number;
  perMinute: number;
  secondMarks: number[];
  minuteMarks: number[];
}

export interface VaultData {
  v: 1;
  acceptance: null | {
    version: "2026-12-22";
    acceptedAt: string;
    spareAck: true;
  };
  receiptPolicy: ReceiptPolicy;
  rate: RateState;
  chats: Chat[];
  messages: Message[];
  viewOnce: ViewOnceItem[];
  statuses: StatusItem[];
  events: ProtocolEvent[];
  audit: AuditEntry[];
}

export interface ActionResult {
  ok: boolean;
  code: string;
  detail: string;
}
