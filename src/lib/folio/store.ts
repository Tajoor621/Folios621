import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  acceptRisk,
  beginPairing,
  capturePurgedViewOnce,
  captureViewOnce,
  confirmPairing,
  dismissAlert,
  endSession,
  historySync,
  ingestText,
  manualRetry,
  notificationSupplement,
  releaseReceipt,
  revokeMessage,
  saveStatus,
  setArchiveWritable,
  setPlatform,
  setRate,
  setReceiptPolicy,
  setSenderCanReupload,
  setTransport,
  viewStatus,
} from "./engine";
import { initialLedger } from "./seed";
import type { EngineState, FolioError, Platform, RateConfig, ReceiptPolicy, TransportMode } from "./types";

type Actions = {
  pairingCode: string | null;
  acceptRisk: (spare: boolean) => FolioError | null;
  beginPairing: () => FolioError | null;
  confirmPairing: () => FolioError | null;
  endSession: () => void;
  setTransport: (transport: TransportMode) => void;
  setPlatform: (platform: Platform) => void;
  setReceiptPolicy: (policy: ReceiptPolicy) => void;
  setRate: (rate: RateConfig) => void;
  setSenderCanReupload: (value: boolean) => void;
  setArchiveWritable: (value: boolean) => void;
  dismissAlert: (index: number) => void;
  ingestText: (input: { chatLabel: string; senderLabel: string; text: string }) => FolioError | null;
  revokeMessage: (id: string) => FolioError | null;
  notificationSupplement: (id: string) => FolioError | null;
  captureViewOnce: (input: { chatLabel: string; senderLabel: string; mime: string; url: string }) => FolioError | null;
  capturePurgedViewOnce: (input: {
    chatLabel: string;
    senderLabel: string;
    mime: string;
    url: string;
  }) => FolioError | null;
  manualRetry: (id: string) => { error: FolioError | null; retryAfterMs?: number };
  releaseReceipt: (id: string) => FolioError | null;
  viewStatus: (id: string) => FolioError | null;
  saveStatus: (id: string) => FolioError | null;
  historySync: () => { error: FolioError | null; retryAfterMs?: number };
  resetLedger: () => void;
};

export type FolioStore = EngineState & Actions;

const DATA_KEYS: (keyof EngineState)[] = [
  "riskAcceptedAt",
  "spareNumberAcknowledged",
  "platform",
  "transport",
  "phase",
  "lockHeld",
  "tokenHint",
  "receiptPolicy",
  "rate",
  "outboundStamps",
  "messages",
  "viewOnce",
  "statuses",
  "audit",
  "alerts",
  "archiveWritable",
  "senderCanReupload",
];

function pickData(state: EngineState): EngineState {
  const out = {} as EngineState;
  for (const key of DATA_KEYS) {
    (out[key] as EngineState[typeof key]) = state[key];
  }
  return out;
}

function nowIso() {
  return new Date().toISOString();
}

export const useFolio = create<FolioStore>()(
  persist(
    (set, get) => {
      const commit = (next: { state: EngineState; error: FolioError | null; retryAfterMs?: number }, pairingCode?: string | null) => {
        set((current) => ({
          ...current,
          ...next.state,
          pairingCode: pairingCode === undefined ? current.pairingCode : pairingCode,
        }));
        return next;
      };

      return {
        ...initialLedger(),
        pairingCode: null,
        acceptRisk: (spare) => commit(acceptRisk(get(), nowIso(), spare), null).error,
        beginPairing: () => {
          const next = beginPairing(get(), nowIso());
          return commit(next, next.pairingCode ?? null).error;
        },
        confirmPairing: () => {
          const code = get().pairingCode ?? "";
          return commit(confirmPairing(get(), nowIso(), code), null).error;
        },
        endSession: () => {
          commit(endSession(get(), nowIso()), null);
        },
        setTransport: (transport) => {
          commit(setTransport(get(), transport));
        },
        setPlatform: (platform) => {
          commit(setPlatform(get(), platform, nowIso()));
        },
        setReceiptPolicy: (policy) => {
          commit(setReceiptPolicy(get(), policy, nowIso()));
        },
        setRate: (rate) => {
          commit(setRate(get(), rate, nowIso()));
        },
        setSenderCanReupload: (value) => {
          commit(setSenderCanReupload(get(), value));
        },
        setArchiveWritable: (value) => {
          commit(setArchiveWritable(get(), value, nowIso()));
        },
        dismissAlert: (index) => {
          commit(dismissAlert(get(), index));
        },
        ingestText: (input) => commit(ingestText(get(), input, nowIso())).error,
        revokeMessage: (id) => commit(revokeMessage(get(), id, nowIso())).error,
        notificationSupplement: (id) => commit(notificationSupplement(get(), id, nowIso())).error,
        captureViewOnce: (input) => commit(captureViewOnce(get(), input, nowIso())).error,
        capturePurgedViewOnce: (input) => commit(capturePurgedViewOnce(get(), input, nowIso())).error,
        manualRetry: (id) => {
          const next = commit(manualRetry(get(), id, nowIso(), Date.now()));
          return { error: next.error, retryAfterMs: next.retryAfterMs };
        },
        releaseReceipt: (id) => commit(releaseReceipt(get(), id, nowIso())).error,
        viewStatus: (id) => commit(viewStatus(get(), id, nowIso())).error,
        saveStatus: (id) => commit(saveStatus(get(), id, nowIso())).error,
        historySync: () => {
          const next = commit(historySync(get(), nowIso(), Date.now()));
          return { error: next.error, retryAfterMs: next.retryAfterMs };
        },
        resetLedger: () => {
          set((current) => ({
            ...current,
            ...initialLedger(),
            pairingCode: null,
          }));
        },
      };
    },
    {
      name: "folio-ledger-v1",
      skipHydration: true,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => pickData(state),
    },
  ),
);
