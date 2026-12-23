export type Platform = "android" | "ios";
export type TransportMode = "unix-socket" | "tunnel";
export type ReceiptPolicy = "never" | "after-download";
export type DaemonPhase = "offline" | "pairing" | "connected";
export type RecoverySource = "protocol" | "notification-supplement";

export type FolioError =
  | "RISK_ACCEPTANCE_REQUIRED"
  | "SPARE_NUMBER_REQUIRED"
  | "RATE_LIMITED"
  | "SESSION_LOCKED"
  | "UNSUPPORTED_ON_IOS"
  | "ARCHIVE_WRITE_FAILED"
  | "MEDIA_GONE"
  | "RECEIPT_FORBIDDEN"
  | "DAEMON_OFFLINE"
  | "NOT_IN_ARCHIVE"
  | "ALREADY_SAVED"
  | "EMPTY";

export interface RateConfig {
  perSecond: number;
  perMinute: number;
}

export interface ArchivedMessage {
  id: string;
  chatLabel: string;
  senderLabel: string;
  receivedAt: string;
  text: string;
  deleted: boolean;
  recoverySource: RecoverySource | null;
}

export interface ViewOnceItem {
  id: string;
  chatLabel: string;
  senderLabel: string;
  arrivedAt: string;
  mime: string;
  /** Bytes the sender could re-upload. Never rendered. */
  retainedUrl: string | null;
  /** Set only after a successful local save. */
  sandboxUrl: string | null;
  savedAt: string | null;
  /** Always false. This ledger never tells a server the item was seen. */
  receiptSent: boolean;
  receiptDecision: "withheld" | "released-local";
  purged: boolean;
}

export interface StatusItem {
  id: string;
  authorLabel: string;
  postedAt: string;
  caption: string;
  mediaUrl: string;
  sandboxUrl: string | null;
  localViewedAt: string | null;
  receiptSent: boolean;
}

export interface AuditEntry {
  id: string;
  at: string;
  action: string;
  result: string;
}

export interface EngineState {
  riskAcceptedAt: string | null;
  spareNumberAcknowledged: boolean;
  platform: Platform;
  transport: TransportMode;
  phase: DaemonPhase;
  lockHeld: boolean;
  tokenHint: string | null;
  receiptPolicy: ReceiptPolicy;
  rate: RateConfig;
  outboundStamps: number[];
  messages: ArchivedMessage[];
  viewOnce: ViewOnceItem[];
  statuses: StatusItem[];
  audit: AuditEntry[];
  alerts: string[];
  archiveWritable: boolean;
  senderCanReupload: boolean;
}

export interface StepResult {
  state: EngineState;
  error: FolioError | null;
  retryAfterMs?: number;
  /** Shown once. Never written into state or the audit log. */
  pairingCode?: string;
}
